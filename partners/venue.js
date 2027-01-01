// Brickyard Rooms: what this venue offers, and its own rules. Sample data.
import { hm, weekday } from "./time.js";
const weekend = (d) => [5, 6].includes(weekday(d));
const ROOMS = [
  { id: "VENUE-LOFT", title: "Brick Loft", seats: 80, areaM2: 160, accessFrom: 840, musicUntil: 1440, emptyBy: 1560, kitchen: true, price: [650, 950], text: "Old pattern shop with tall windows and a full kitchen." },
  { id: "VENUE-COURT", title: "Glass Courtyard", seats: 120, areaM2: 220, accessFrom: 720, musicUntil: 1320, emptyBy: 1440, kitchen: false, price: [480, 700], text: "Covered yard with string lights. Neighbours sleep close by, so music stops early." },
  { id: "VENUE-BOILER", title: "Boiler Room", seats: 45, areaM2: 90, accessFrom: 960, musicUntil: 1560, emptyBy: 2040, kitchen: true, price: [380, 560], text: "Small brick cellar with its own bar. Nobody uses it the next morning." },
];
export default {
  key: "venue", role: "Room", name: "Brickyard Rooms", network: "brickyard_rooms", agent: "brickyard_host",
  tagline: "Three rooms in an old brickworks",
  about: "three rooms for parties, with their sizes, prices, opening hours, music curfews and kitchens",
  prompts: ["Which room suits 60 guests on Friday 12 February from 6 to 11 pm, and how late can the music play?",
    "We need a kitchen for 40 people on Saturday 13 February, 7 pm to midnight. What does the room cost?"],
  needs: ["date", "guests", "start", "end"],
  theme: { bg: "#c8472f", ink: "#fff6ee", ribbon: "#e4573d" },
  items: ROOMS.map((r) => ({ title: r.title, text: r.text, meta: [`Up to ${r.seats} guests`, `${r.areaM2} m²`, `Music until ${hm(r.musicUntil)}`, `€${r.price[0]}, or €${r.price[1]} on Friday and Saturday`] })),
  offers(ask) {
    const offers = [], refused = [];
    for (const r of ROOMS) {
      if (ask.guests > r.seats) { refused.push({ title: r.title, reason: `${r.title} holds ${r.seats} guests, not ${ask.guests}.` }); continue; }
      offers.push({
        id: r.id, title: r.title, cost: { base: r.price[weekend(ask.date) ? 1 : 0] },
        rules: { accessFrom: r.accessFrom, musicUntil: r.musicUntil, emptyBy: r.emptyBy, kitchen: r.kitchen, areaM2: r.areaM2 },
        facts: `Access from ${hm(r.accessFrom)}. Music stops at ${hm(r.musicUntil)}. Must be empty and clean by ${hm(r.emptyBy)}. ${r.kitchen ? "Has a kitchen" : "No kitchen"}. ${r.areaM2} m².`,
        tags: r.id === "VENUE-COURT" ? ["airy", "light", "large"] : r.id === "VENUE-LOFT" ? ["classic", "smart"] : ["cosy", "late", "intimate"],
      });
    }
    return { offers, refused };
  },
};
