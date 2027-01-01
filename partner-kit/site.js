// Starts the assistant. The page works without it.
import { DEMO } from "./partners/ask.js";
import "./examples.js";
import "./full-screen.js";
import { addNotes, steady, today } from "./steady-model.js";
const status = document.querySelector("#assistant-status"), base = new URL("./", import.meta.url).href;
window.fetch = steady(window.fetch.bind(window), (text) => { status.textContent = text || "Ready."; });
try {
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  addNotes(engine, () => `Notes from the page: today is ${today()}. This is a demo: the sample data covers ${DEMO.from} to ${DEMO.to} only.`);
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, connect an AI provider in the settings below. Everything else on this page works without one." : "Ready.";
} catch (error) { status.textContent = "The assistant could not load. The rest of the page still works."; console.error(error); }
