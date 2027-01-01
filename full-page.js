// The chat's full-page button: the section fills the browser tab, and Escape or the same button brings the page back.
const section = document.querySelector("#assistant"), button = document.querySelector("#full");
const show = (on) => {
  section.classList.toggle("full", on); document.documentElement.classList.toggle("has-full", on);
  button.textContent = on ? "Back to the page" : "Open on the full page";
  if (!on) section.scrollIntoView({ block: "start" });
};
button.addEventListener("click", () => show(!section.classList.contains("full")));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && section.classList.contains("full") && ![...document.querySelectorAll("dialog[open], .ns-modal")].some((m) => m.checkVisibility())) show(false); });
