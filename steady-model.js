// Keeps the chat going when a model provider says "too many requests" (HTTP 429) or is briefly down.
// A party takes about twelve model calls, and free models share a small pool, so a refusal is common and short.
// It sends four calls at a time, and two once the provider has refused one. It waits and tries again, and gives up when waiting can't help.

const MANY = 4, FEW = 2, WAITS = [2, 5, 10, 15], LONGEST = 25; // seconds
// OpenRouter's free default may fall back to these, also free, and only at providers that don't collect prompts.
const FREE = "google/gemma-4-31b-it:free", SPARES = ["google/gemma-4-26b-a4b-it:free", "z-ai/glm-5.3:free"];

const SPENT = "Your AI provider has no credit left. Add some on its site, or pick another provider in the AI model settings. The rest of this page works without one.";

const sleep = (s, signal) => new Promise((done, stop) => {
  if (signal?.aborted) return stop(signal.reason);
  const end = () => { clearTimeout(timer); stop(signal.reason); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", end); done(); }, s * 1000);
  signal?.addEventListener("abort", end, { once: true });
});

/** Seconds to wait before the next try, or null when another try can't help. */
export function wait(response, text, tried) {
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
export function steady(fetch, say = () => {}, pause = sleep) {
  let busy = 0, limit = MANY, spent = false, spares = true; const line = [];
  const enter = () => (busy < limit ? void busy++ : new Promise((go) => line.push(go)));
  const leave = () => { busy--; while (busy < limit && line.length) { busy++; line.shift()(); } };
  return async function (input, init = {}) {
    const url = typeof input === "string" ? input : input?.url || String(input);
    if (init.method !== "POST" || typeof init.body !== "string" || !/^https?:.*\/chat\/completions$/.test(url)) return fetch(input, init);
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
        const s = wait(response, await response.clone().text().catch(() => ""), tried);
        if (s === null) return response;
        waited = true; say(`The AI provider is busy. Trying again in ${Math.ceil(s)} seconds.`);
        limit = FEW; leave(); // let the others go on meanwhile
        try { await pause(s, init.signal); } finally { await enter(); }
      }
    } finally { if (waited && !spent) say(""); leave(); }
  };
}
