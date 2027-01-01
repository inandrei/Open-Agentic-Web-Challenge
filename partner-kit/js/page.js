// Draws this partner's offers and lets a visitor check a date with the same rules the agent uses.
import partner from "../partners/partner.js";
import { answer, askFor } from "../partners/ask.js";
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
document.querySelector("#offers").replaceChildren(...partner.items.map((i) => el("article", {}, el("h2", { textContent: i.title }), el("p", { textContent: i.text }), el("ul", {}, ...i.meta.map((m) => el("li", { textContent: m }))))));
const form = document.querySelector("#check"), out = document.querySelector("#answer");
for (const f of form.querySelectorAll("[data-field]")) f.hidden = !partner.needs.includes(f.dataset.field);
const d = new Date(); d.setDate(d.getDate() + 14); while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
form.elements.date.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = form.elements;
  const r = answer(partner, askFor(partner, { date: f.date.value, guests: Number(f.guests.value), start: f.start.value, end: f.end.value, diets: [...form.querySelectorAll("[name=diets]:checked")].map((c) => c.value) }));
  out.replaceChildren(...(r.ok ? [...r.offers.map((o) => el("li", {}, el("b", { textContent: o.title }), ` ${o.facts}`)), ...r.refused.map((o) => el("li", { className: "no", textContent: o.reason }))] : [el("li", { textContent: r.reason })]));
});
