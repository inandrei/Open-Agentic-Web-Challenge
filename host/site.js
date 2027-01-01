// Starts the assistant, and remembers which partner sites the visitor agreed to contact.
import { App } from "./js/app.js";
import { SITES } from "./js/sites.js";
import "./examples.js";
import "./full-screen.js";
import { addNotes, steady } from "./steady-model.js";
const status = document.querySelector("#assistant-status"), base = new URL("./", import.meta.url).href;
window.fetch = steady(window.fetch.bind(window), (text) => { status.textContent = text || "Ready."; });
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
  // A slow model can use up the message's 90 seconds. The page has its own plan by then, so say so.
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (...args) => {
    const before = App.party.result;
    try { return await run(...args); } catch (error) {
      const plan = App.party.result !== before && App.party.summary();
      throw plan ? new Error(`${error.message}\n\n${plan}`, { cause: error }) : error;
    }
  };
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, connect an AI provider in the settings below. The planner above works without one." : "Ready.";
} catch (error) { status.textContent = "The assistant could not load. The planner above still works."; console.error(error); }
