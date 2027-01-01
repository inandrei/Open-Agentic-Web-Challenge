// The chat's full-screen button. The section fills the window, and the browser goes full screen where it can (not on an iPhone).
const section = document.querySelector("#assistant"), button = document.querySelector("#full"), page = document.documentElement;
const show = (on) => {
  section.classList.toggle("full", on); page.classList.toggle("has-full", on);
  button.textContent = on ? "Exit full screen" : "Full screen";
};
button.addEventListener("click", async () => {
  const on = !section.classList.contains("full");
  show(on);
  if (on) await page.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
});
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) show(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.fullscreenElement && !document.querySelector("dialog[open], .ns-modal")) show(false); });
