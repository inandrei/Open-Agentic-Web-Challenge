// Which hours can work on each weekday of the demo month, so that the form can grey out the rest.
// Worked out at build time from the partners' own rules, for the largest party of each size and every diet, so a smaller one works too.
import { fit, KEYS } from "./host/js/planner.js";
import { answer, askFor, DEMO } from "./partners/ask.js";
import { weekday } from "./partners/time.js";

const text = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** { size: { weekday: { start: [ends] } } }, in half hours. A party lasts at least two hours. */
export const openHours = (partners) => Object.fromEntries(DEMO.sizes.map((size) => [size, week(partners, size)]));
function week(partners, guests) {
  const open = {};
  for (let day = 1; day <= 7; day++) {
    const date = `${DEMO.from.slice(0, 8)}0${day}`, hours = (open[weekday(date)] = {});
    for (let s = 600; s <= 1320; s += 30) for (let e = s + 120; e <= 1560; e += 30) {
      const brief = { date, guests, start: text(s), end: text(e), diets: ["vegetarian", "vegan", "gluten_free", "nut_free"] };
      const [rooms, menus, djs, crews] = KEYS.map((k) => answer(partners[k], askFor(partners[k], brief)).offers);
      if (rooms.some((venue) => menus.some((catering) => djs.some((dj) => crews.some((cleaning) => !fit({ venue, catering, dj, cleaning }, brief).problems.length))))) (hours[text(s)] ??= []).push(text(e));
    }
  }
  return open;
}
