import test from "node:test";
import assert from "node:assert/strict";
import { plan, KEYS, hours } from "../host/js/planner.js";
import { openHours } from "../open-hours.mjs";
import { answer, askFor } from "../partners/ask.js";
const P = Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, (await import(`../partners/${k}.js`)).default])));
const ask = (b) => Object.fromEntries(KEYS.map((k) => [k, answer(P[k], askFor(P[k], b))]));
const base = { date: "2027-02-12", guests: 45, start: "18:00", end: "23:00", budget: 3000, diets: ["vegan", "nut_free"], style: "soul" };
const run = (o = {}, dropped) => { const b = { ...base, ...o }; return plan(b, ask(b), dropped); };
const ids = (r) => KEYS.map((k) => r.pick[k].id).join();
test("a Friday party gets the cheapest plan that fits", () => {
  const r = run();
  assert.equal(ids(r), "VENUE-BOILER,FOOD-GREEN,MUSIC-TOM,CLEAN-EARLY");
  assert.equal(r.total, 560 + 1215 + 350 + 99);
  assert.match(r.others.find((o) => o.id === "VENUE-COURT").why, /stops at 22:00/);
  assert.match(r.others.find((o) => o.id === "MUSIC-MARA").why, /18:30/);
});
test("losing the room moves the cleaning to the same night", () => {
  const r = run({}, ["VENUE-BOILER"]);
  assert.equal(ids(r), "VENUE-LOFT,FOOD-GREEN,MUSIC-TOM,CLEAN-LATE");
  assert.ok(r.total <= base.budget);
});
test("a children's birthday in the afternoon fits, and the tries are counted", () => {
  const r = run({ date: "2027-02-13", guests: 20, start: "14:00", end: "17:00", budget: 2000, diets: ["nut_free"], style: "pop" });
  assert.equal(r.pick.venue.id, "VENUE-COURT"); assert.ok(r.fitting > 0 && r.fitting < r.tried);
});
test("a named offer wins over a cheaper one, when it fits", () => assert.equal(run({ preferred: ["VENUE-LOFT"] }).pick.venue.id, "VENUE-LOFT"));
test("no fit gives the nearest hours", () => {
  const r = run({ guests: 100, end: "23:30", budget: 6000 });
  assert.equal(r.ok, false); assert.deepEqual(r.nearest.change, { start: "18:00", end: "22:00" });
});
test("too little money says what it would cost", () => assert.match(run({ budget: 900 }).nearest.text, /budget of €\d+/));
test("a dish that is off on Sundays gives its reason", () => assert.ok(run({ date: "2027-02-21", diets: [] }).others.some((o) => /not served on Sundays/.test(o.why))));
test("every hour the form offers works, on every day of the demo month", () => {
  const open = openHours(P);
  const problems = [];
  for (const [size, week] of Object.entries(open)) for (let d = 1; d <= 28; d++) {
    const date = `2027-02-${String(d).padStart(2, "0")}`, day = week[new Date(`${date}T12:00Z`).getUTCDay()];
    if (!Object.keys(day).length) problems.push(`${date} ${size}: no hours`);
    for (const [start, ends] of Object.entries(day)) for (const end of ends) for (const guests of [15, Number(size)]) {
      if (!run({ date, start, end, guests, budget: 20000, diets: ["vegan", "vegetarian", "gluten_free", "nut_free"] }).ok) problems.push(`${date} ${start} ${end} ${guests}`);
    }
  }
  assert.deepEqual(problems, []);
});
test("another month is refused with the month that works", () => assert.match(answer(P.venue, { date: "2027-03-12", guests: 40, start: "18:00", end: "22:00" }).reason, /February 2027/));
test("after midnight", () => assert.equal(hours({ start: "20:00", end: "01:00" }).end, 1500));
test("each partner gets only what it needs", () => {
  assert.deepEqual(Object.keys(askFor(P.cleaning, base)), ["date"]);
  for (const k of KEYS) assert.ok(!("budget" in askFor(P[k], base)));
});
