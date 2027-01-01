// Morning After: cleaning crews, priced by floor area. Sample data.
import { hm } from "./time.js";
const CREWS = [
  { id: "CLEAN-NIGHT", title: "Night Crew of Four", perM2: 2.1, min: 180, pace: 30, from: 1200, until: 1680, tags: ["fast", "same night"], text: "Arrives as the music stops and is gone within the hour." },
  { id: "CLEAN-LATE", title: "Late Shift for Two", perM2: 1.3, min: 120, pace: 75, from: 1080, until: 1560, tags: ["same night"], text: "Two people, steady pace, last bus at 02:00." },
  { id: "CLEAN-EARLY", title: "Early Birds", perM2: 1.1, min: 95, pace: 50, from: 1800, until: 2160, tags: ["next morning"], text: "Starts at 06:00 the next morning. Only works if the room is free until then." },
];
export default {
  key: "cleaning", role: "Cleaning", name: "Morning After", network: "morning_after", agent: "morning_after_host",
  tagline: "You dance, we sweep",
  about: "three cleaning crews, with their working hours, speed and prices by floor area",
  prompts: ["The party ends at midnight on Friday 12 February. Who can clean up the same night?",
    "Who can come the morning after a party on Saturday 13 February, and what do they charge?"],
  needs: ["date"],
  theme: { bg: "#bfe3d0", ink: "#12352a", ribbon: "#8fd0b0" },
  items: CREWS.map((c) => ({ title: c.title, text: c.text, meta: [`€${c.perM2.toFixed(2)} a m², at least €${c.min}`, `${c.pace} minutes for 100 m²`, `${hm(c.from)} to ${hm(c.until)}`] })),
  offers() {
    return { refused: [], offers: CREWS.map((c) => ({
      id: c.id, title: c.title, cost: { perM2: c.perM2, min: c.min },
      rules: { from: c.from, until: c.until, pace: c.pace },
      facts: `€${c.perM2.toFixed(2)} a m², at least €${c.min}. Works between ${hm(c.from)} and ${hm(c.until)}. Cleans 100 m² in ${c.pace} minutes.`,
      tags: c.tags,
    })) };
  },
};
