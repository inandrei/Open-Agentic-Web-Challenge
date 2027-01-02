// Keeps the chat going when a model provider says "too many requests" (HTTP 429) or is briefly down.
// A party takes about twelve model calls, and free models share a small pool, so a refusal is common and short.
// It sends four calls at a time, and two once the provider has refused one. It waits and tries again, and gives up when waiting can't help.

const MANY = 4, FEW = 2, WAITS = [3, 8, 15], LONGEST = 25; // seconds
// OpenRouter allows an account 20 requests a minute to all its free models together. Refused ones may count too,
// so stay a little below, and ask once more only when the minute is over.
const PER_MINUTE = 18, MINUTE = 60_000;
const isFree = (url, body) => new URL(url).host === "openrouter.ai" && /:free$/.test(JSON.parse(body).model || "");
const minuteIsFull = (text) => /free-models-per-min|free_tier_per_minute/i.test(text);
const dayIsFull = (text) => /free-models-per-day|free_tier_daily/i.test(text);
// OpenRouter's free default may fall back to these, also free, and only at providers that don't collect prompts.
const FREE = "google/gemma-4-31b-it:free", SPARES = ["google/gemma-4-26b-a4b-it:free", "z-ai/glm-5.3:free"];

const SPENT = "Your AI provider has no credit left. Add some on its site, or pick another provider in the AI model settings. The rest of this page works without one.";

const FULL_MINUTE = "OpenRouter allows 20 requests a minute to its free models, and one party takes about 12. Wait a minute and send it again, or pick a paid model in the AI model settings.";
const FULL_DAY = "You have used today's free requests at OpenRouter. They come back at midnight UTC. Until then, add credit there and pick a paid model in the AI model settings.";
/** The moments of this browser's recent free requests, kept over a reload. */
const memory = {
  read: () => { try { return JSON.parse(localStorage.getItem("free-model-calls")) || []; } catch { return []; } },
  write: (times) => { try { localStorage.setItem("free-model-calls", JSON.stringify(times)); } catch { /* private window */ } },
};

const sleep = (s, signal) => new Promise((done, stop) => {
  if (signal?.aborted) return stop(signal.reason);
  const end = () => { clearTimeout(timer); stop(signal.reason); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", end); done(); }, s * 1000);
  signal?.addEventListener("abort", end, { once: true });
});

/** Seconds to wait before the next try, or null when another try can't help. */
export function wait(response, text, tried, now = Date.now()) {
  if (dayIsFull(text)) return null;
  if (minuteIsFull(text)) {
    if (tried) return null;
    // Pages can't always read the reset header, so OpenRouter repeats it in the reply.
    let at = Number(response.headers.get("X-RateLimit-Reset"));
    try { at ||= Number(JSON.parse(text).error.metadata.headers["X-RateLimit-Reset"]); } catch { /* not in this reply */ }
    return at > now ? Math.min(60, (at - now) / 1000 + 1) : 30;
  }
  if (![429, 502, 503, 529].includes(response.status) || tried >= WAITS.length) return null;
  // A used-up day or balance won't come back soon. A provider's own shared pool (OpenRouter's "upstream") will.
  if (!/upstream/i.test(text) && /daily|per[-_ ]?day|insufficient[-_ ](quota|credits?|balance)/i.test(text)) return null;
  const after = Number(response.headers.get("Retry-After"));
  const reset = (Number(response.headers.get("X-RateLimit-Reset")) - Date.now()) / 1000;
  const asked = after > 0 ? after : reset > 0 ? reset : 0;
  return asked > LONGEST ? null : Math.max(asked, WAITS[tried]);
}
/** The same request, allowed to use a spare free model. Only for OpenRouter's free default. */
export function withSpares(url, body) {
  if (new URL(url).host !== "openrouter.ai") return null;
  const q = JSON.parse(body);
  if (q.model !== FREE) return null;
  return JSON.stringify({ ...q, models: [FREE, ...SPARES], provider: { ...q.provider, data_collection: "deny" } });
}

/** Add a line of notes to the front agent's instructions, fresh for every message. */
export function addNotes(engine, notes) {
  const network = engine.top?.network;
  if (!network) return;
  const read = network.getAgentSpec.bind(network), front = network.findFrontMan();
  network.getAgentSpec = (name) => { const spec = read(name); return spec && name === front ? { ...spec, instructions: `${spec.instructions}\n\n${notes()}` } : spec; };
}
export const today = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Wrap a fetch. `say` gets a short line while the visitor waits, and "" when it is over. */
export function steady(fetch, say = () => {}, pause = sleep, now = Date.now, calls = memory) {
  let hold = 0; // no free request before this moment
  const pace = async (signal) => {
    for (let waited = false; ; waited = true) {
      const times = calls.read().filter((t) => t > now() - MINUTE && t <= now());
      const until = Math.max(hold, times.length < PER_MINUTE ? 0 : times[times.length - PER_MINUTE] + MINUTE);
      if (until <= now()) { calls.write([...times, now()]); if (waited) say(""); return; }
      const s = (until - now()) / 1000;
      say(`Free models take 20 requests a minute. Going on in ${Math.ceil(s)} seconds.`);
      await pause(s, signal);
    }
  };
  let busy = 0, limit = MANY, spent = false, spares = true; const line = [];
  const enter = () => (busy < limit ? void busy++ : new Promise((go) => line.push(go)));
  const leave = () => { busy--; while (busy < limit && line.length) { busy++; line.shift()(); } };
  return async function (input, init = {}) {
    const url = typeof input === "string" ? input : input?.url || String(input);
    if (init.method !== "POST" || typeof init.body !== "string" || !/^https?:.*\/chat\/completions$/.test(url)) return fetch(input, init);
    const free = isFree(url, init.body);
    if (free) await pace(init.signal);
    await enter();
    let waited = false;
    try {
      let spare = spares && withSpares(url, init.body), body = spare || init.body;
      for (let tried = 0; ; tried++) {
        init.signal?.throwIfAborted();
        let response = await fetch(input, { ...init, body });
        if (!response.ok && body === spare && [400, 404, 422].includes(response.status)) {
          body = init.body; spare = null; spares = false; // the spares aren't available to this visitor
          response = await fetch(input, { ...init, body });
        }
        if (response.ok) { if (spent) { spent = false; say(""); } return response; }
        if (response.status === 402) { spent = true; say(SPENT); return response; }
        const text = await response.clone().text().catch(() => "");
        const s = wait(response, text, tried, now());
        if (s === null) {
          if (dayIsFull(text) || minuteIsFull(text)) { spent = true; say(dayIsFull(text) ? FULL_DAY : FULL_MINUTE); }
          return response;
        }
        if (minuteIsFull(text)) hold = Math.max(hold, now() + s * 1000);
        waited = true; say(`The AI provider is busy. Trying again in ${Math.ceil(s)} seconds.`);
        limit = FEW; leave(); // let the others go on meanwhile
        try { await pause(s, init.signal); if (free) await pace(init.signal); } finally { await enter(); }
      }
    } finally { if (waited && !spent) say(""); leave(); }
  };
}
