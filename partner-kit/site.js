// Starts the assistant. The page works without it.
const status = document.querySelector("#assistant-status"), base = new URL("./", import.meta.url).href;
try {
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, connect an AI provider in the settings below. Everything else on this page works without one." : "Ready.";
} catch (error) { status.textContent = "The assistant could not load. The rest of the page still works."; console.error(error); }
