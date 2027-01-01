// Starts the assistant, and remembers which partner sites the visitor agreed to contact.
import { App } from "./js/app.js";
import { SITES } from "./js/sites.js";
import { steady } from "./steady-model.js";
const status = document.querySelector("#assistant-status"), base = new URL("./", import.meta.url).href;
window.fetch = steady(window.fetch.bind(window), (text) => { status.textContent = text || "Ready."; });
try {
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  const ask = engine.onConsent;
  engine.onConsent = async (info) => {
    const answer = await ask(info);
    const site = SITES.find((s) => s.host === info.peerOrigin);
    if (site && (answer === "allow" || answer === "always")) App.party.allow(site.key);
    return answer;
  };
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, connect an AI provider in the settings below. The planner above works without one." : "Ready.";
} catch (error) { status.textContent = "The assistant could not load. The planner above still works."; console.error(error); }
