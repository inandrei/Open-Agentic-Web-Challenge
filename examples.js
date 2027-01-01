// Example messages: one click copies the text and puts it in the chat's message box, without sending it.
const list = document.querySelector("#examples ul"), said = document.querySelector("#copied");
list.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const text = button.textContent, box = document.querySelector("#ns-input");
  const copied = await navigator.clipboard.writeText(text).then(() => true, () => false);
  const free = box && !box.disabled;
  if (free) { box.value = text; box.dispatchEvent(new Event("input", { bubbles: true })); box.focus({ preventScroll: true }); }
  for (const b of list.querySelectorAll("button")) b.classList.toggle("done", b === button);
  said.textContent = free ? `${copied ? "Copied, and it" : "It"} is in the message box. Press Send.` : copied ? "Copied." : "Could not copy. Select the text instead.";
});
