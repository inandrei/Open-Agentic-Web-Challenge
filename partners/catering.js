// Salt & Fennel: menus and the kitchen's own rules. Sample data.
import { DIETS, weekday } from "./time.js";
const MENUS = [
  { id: "FOOD-SUPPER", title: "Long Table Supper", perGuest: 34, kitchen: true, setup: 120, service: 150, min: 20, off: [0], covers: ["vegetarian", "nut_free", "gluten_free"], tags: ["smart", "seated", "warm"], text: "Three courses served at one long table. Cooked on site, so it needs a kitchen. Not on Sundays." },
  { id: "FOOD-STREET", title: "Street Food Stalls", perGuest: 24, kitchen: false, setup: 90, service: 180, min: 30, off: [0], covers: ["vegetarian", "vegan"], tags: ["casual", "lively"], text: "Three stalls with bao, tacos and satay. The satay has peanuts. Not on Sundays." },
  { id: "FOOD-BOARDS", title: "Grazing Boards", perGuest: 19, kitchen: false, setup: 45, service: 120, min: 10, covers: ["vegetarian", "gluten_free", "nut_free"], tags: ["light", "casual", "quick"], text: "Cheese, pickles, cold cuts and fruit on big boards. Nothing vegan." },
  { id: "FOOD-GREEN", title: "Green Feast", perGuest: 27, kitchen: false, setup: 75, service: 150, min: 15, covers: ["vegetarian", "vegan", "gluten_free", "nut_free"], tags: ["relaxed", "sharing"], text: "Roasted vegetables, grains and dips to share. Safe for every diet on our list." },
];
export default {
  key: "catering", role: "Food", name: "Salt & Fennel", network: "salt_and_fennel", agent: "fennel_host",
  tagline: "Party food, cooked by people who ask about allergies first",
  about: "four party menus, with their prices per guest, set-up times and the diets each one is safe for",
  prompts: ["What can you serve 40 guests on Friday 12 February from 6 pm, with two vegans and a nut allergy?",
    "Something light for 30 people on Sunday 14 February from 3 pm. One guest can't have gluten."],
  needs: ["date", "guests", "start", "diets"],
  theme: { bg: "#f2b632", ink: "#2b2208", ribbon: "#f2b632" },
  items: MENUS.map((m) => ({ title: m.title, text: m.text, meta: [`€${m.perGuest} a guest`, `From ${m.min} guests`, `Safe for: ${m.covers.map((c) => DIETS[c]).join(", ")}`] })),
  offers(ask) {
    const offers = [], refused = [];
    for (const m of MENUS) {
      const missing = (ask.diets || []).filter((d) => !m.covers.includes(d));
      if (m.off?.includes(weekday(ask.date))) refused.push({ title: m.title, reason: `${m.title} is not served on Sundays.` });
      else if (missing.length) refused.push({ title: m.title, reason: `${m.title} is not ${missing.map((d) => DIETS[d]).join(" or ")}.` });
      else if (ask.guests < m.min) refused.push({ title: m.title, reason: `${m.title} starts at ${m.min} guests.` });
      else offers.push({
        id: m.id, title: m.title, cost: { perGuest: m.perGuest },
        rules: { setup: m.setup, service: m.service, clear: 45, needsKitchen: m.kitchen },
        facts: `€${m.perGuest} a guest. Needs ${m.setup} minutes to set up before guests arrive${m.kitchen ? " and a kitchen" : ""}. Serves for ${m.service} minutes. Safe for ${m.covers.map((c) => DIETS[c]).join(", ")}.`,
        tags: m.tags,
      });
    }
    return { offers, refused };
  },
};
