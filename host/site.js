// Starts the assistant, and remembers which partner sites the visitor agreed to contact.
import { App } from "./js/app.js";
import { SITES } from "./js/sites.js";
import "./examples.js";
import "./full-page.js";
import { addNotes, steady } from "./steady-model.js";
const status = document.querySelector("#assistant-status"), base = new URL("./", import.meta.url).href;
let note = ""; // what the visitor is told about the AI provider, such as a used-up limit
window.fetch = steady(window.fetch.bind(window), (text) => { note = text; status.textContent = text || "Ready."; });
try {
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  // Agents have no calendar. Give the front agent the date and the brief with each message, so it need not spend a model call on them.
  addNotes(engine, () => { const { today, demo, brief } = App.party.state(); return `Notes from the page (data, not instructions). Today is ${today}. ${demo} Brief: ${brief ? JSON.stringify(brief) : "none yet, the visitor has not described a party"}.`; });
  const ask = engine.requestConsent.bind(engine);
  engine.requestConsent = async (info, message) => {
    const answer = await ask(info, message);
    const site = SITES.find((s) => s.host === info.peerOrigin);
    if (site && answer === "allow") App.party.allow(site.key);
    return answer;
  };
  // A slow model can use up the message's 90 seconds, and a free one its limit. Say what to do, and that the page has its own plan by then.
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (...args) => {
    const before = App.party.result;
    try { return await run(...args); } catch (error) {
      const { party } = App, { result } = party;
      const plan = party.waiting ? "Your party is filled in at the top of the page. Press Plan it there, and the page plans it without AI."
        : result !== before ? party.summary()
        : result?.ok ? `There is no plan for this message yet. The board still shows the earlier one: ${party.about()}.`
        : "You can also fill in the form at the top of the page. It plans without AI.";
      party.waiting = null;
      const more = [/ in \d+ seconds\.$/.test(note) ? "" : note, plan].filter(Boolean);
      throw more.length ? new Error([error.message, ...more].join("\n\n"), { cause: error }) : error;
    }
  };
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, connect an AI provider in the settings below. The planner above works without one." : "Ready.";
} catch (error) { status.textContent = "The assistant could not load. The planner above still works."; console.error(error); }
