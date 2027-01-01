// Night Bus: three DJs and the hours they can really work. Sample data.
import { hm, weekday } from "./time.js";
const DJS = [
  { id: "MUSIC-MARA", title: "Mara Voss", styles: ["disco", "house"], rate: 90, setup: 60, pack: 45, from: (d) => ([5, 6].includes(weekday(d)) ? 1110 : 840), until: 1620, off: [], text: "Disco and house. On Fridays and Saturdays she has a radio show and is free from 18:30." },
  { id: "MUSIC-TOM", title: "Old Tom", styles: ["soul", "funk"], rate: 70, setup: 45, pack: 30, from: () => 720, until: 1410, off: [3], text: "Soul and funk on vinyl. Leaves by 23:30 for the last train. Not on Wednesdays." },
  { id: "MUSIC-CLIP", title: "DJ Paperclip", styles: ["pop", "nineties"], rate: 80, setup: 45, pack: 30, from: () => 720, until: 1560, off: [0], text: "Pop and nineties hits that whole offices sing along to. Not on Sundays." },
];
export default {
  key: "dj", role: "Music", name: "Night Bus DJs", network: "night_bus_djs", agent: "night_bus_host",
  tagline: "Three DJs, one van, no bagpipes",
  about: "three DJs, with their styles, hourly rates and the hours each is free",
  prompts: ["Who plays soul on Saturday 13 February from 7 to 11 pm, and what does it cost an hour?",
    "Who suits a children's party on Saturday 13 February, 2 to 5 pm?"],
  needs: ["date", "start", "end"],
  theme: { bg: "#12606b", ink: "#effcf9", ribbon: "#1f8c99" },
  items: DJS.map((d) => ({ title: d.title, text: d.text, meta: [d.styles.join(", "), `€${d.rate} an hour`, `${d.setup} minutes to set up`] })),
  offers(ask) {
    const offers = [], refused = [];
    for (const d of DJS) {
      if (d.off.includes(weekday(ask.date))) { refused.push({ title: d.title, reason: `${d.title} does not play on that weekday.` }); continue; }
      const freeFrom = d.from(ask.date);
      offers.push({
        id: d.id, title: d.title, cost: { perHour: d.rate },
        rules: { freeFrom, freeUntil: d.until, setup: d.setup, pack: d.pack },
        facts: `Plays ${d.styles.join(" and ")}. €${d.rate} an hour. Free from ${hm(freeFrom)}, must leave by ${hm(d.until)}. Sets up in ${d.setup} minutes, packs up in ${d.pack}.`,
        tags: d.styles,
      });
    }
    return { offers, refused };
  },
};
