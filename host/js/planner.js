// Joins four partners' offers into one evening. Plain arithmetic, no model.
import { hm } from "../partners/time.js";

export const KEYS = ["venue", "catering", "dj", "cleaning"];
const NEXT = 10 * 60; // an end before 10:00 means the next day
export const minutes = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

/** The brief's start and end in minutes, with the end after midnight when it has to be. */
export function hours(brief) {
  const start = minutes(brief.start);
  let end = minutes(brief.end);
  if (end <= start && end <= NEXT) end += 1440;
  return { start, end };
}
export function briefProblem(b) {
  for (const t of [b.start, b.end]) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t || "")) return "Give the hours as HH:MM.";
  const { start, end } = hours(b);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) return "Pick a date.";
  if (!(Number.isInteger(b.guests) && b.guests > 0)) return "Say how many guests are coming.";
  if (!(b.budget > 0)) return "Give a budget in euros.";
  if (!(end - start >= 60)) return "The party has to last at least an hour and end by 10:00.";
  return "";
}

/** What one offer costs for this party, rounded up to whole euros. */
export function cost(offer, ctx) {
  const c = offer.cost;
  const sum = (c.base || 0) + (c.perGuest || 0) * ctx.guests + (c.perHour || 0) * ((ctx.end - ctx.start) / 60) + (c.perM2 || 0) * ctx.areaM2;
  return Math.ceil(Math.max(sum, c.min || 0) - 1e-9);
}

/** Put four offers on one clock. Returns the blocks, the total and every rule that breaks. */
export function fit(pick, brief) {
  const { start, end } = hours(brief);
  const { venue, catering, dj, cleaning } = pick;
  const v = venue.rules, f = catering.rules, d = dj.rules, c = cleaning.rules;
  const ctx = { guests: brief.guests, start, end, areaM2: v.areaM2 };
  const served = Math.min(start + f.service, end);
  const foodIn = start - f.setup, foodOut = served + f.clear;
  const djIn = start - d.setup, djOut = end + d.pack;
  const swept = Math.ceil((v.areaM2 * c.pace) / 100 / 5) * 5;
  const cleanIn = Math.max(djOut, foodOut, c.from), cleanOut = cleanIn + swept;
  const problems = [];
  const no = (who, text) => problems.push({ who, text });
  if (foodIn < v.accessFrom) no("venue", `${venue.title} opens at ${hm(v.accessFrom)}, but ${catering.title} has to start setting up at ${hm(foodIn)}.`);
  if (djIn < v.accessFrom) no("venue", `${venue.title} opens at ${hm(v.accessFrom)}, but ${dj.title} has to start setting up at ${hm(djIn)}.`);
  if (f.needsKitchen && !v.kitchen) no("venue", `${catering.title} needs a kitchen, and ${venue.title} has none.`);
  if (end > v.musicUntil) no("venue", `Music in ${venue.title} stops at ${hm(v.musicUntil)}, before the party ends.`);
  if (djIn < d.freeFrom) no("dj", `${dj.title} is free from ${hm(d.freeFrom)}, too late to set up before guests arrive.`);
  if (djOut > d.freeUntil) no("dj", `${dj.title} has to leave by ${hm(d.freeUntil)}, before packing up would be done.`);
  if (cleanOut > c.until) no("cleaning", `${cleaning.title} stops work at ${hm(c.until)}, before the room would be clean.`);
  if (cleanOut > v.emptyBy) no("cleaning", `${venue.title} must be clean by ${hm(v.emptyBy)}, and ${cleaning.title} would finish at ${hm(cleanOut)}.`);
  const costs = Object.fromEntries(KEYS.map((k) => [k, cost(pick[k], ctx)]));
  const total = KEYS.reduce((s, k) => s + costs[k], 0);
  return {
    problems, costs, total, start, end,
    blocks: [
      { lane: "venue", from: Math.min(foodIn, djIn), to: cleanOut > 1800 ? Math.max(djOut, foodOut) : cleanOut, label: venue.title, kind: "main" },
      { lane: "catering", from: foodIn, to: start, label: "Set-up", kind: "side" },
      { lane: "catering", from: start, to: served, label: catering.title, kind: "main" },
      { lane: "catering", from: served, to: foodOut, label: "Clear", kind: "side" },
      { lane: "dj", from: djIn, to: start, label: "Sound check", kind: "side" },
      { lane: "dj", from: start, to: end, label: dj.title, kind: "main" },
      { lane: "dj", from: end, to: djOut, label: "Pack", kind: "side" },
      { lane: "cleaning", from: cleanIn, to: cleanOut, label: cleaning.title, kind: "main" },
    ],
  };
}

function* combos(offers) {
  for (const venue of offers.venue) for (const catering of offers.catering) for (const dj of offers.dj) for (const cleaning of offers.cleaning) yield { venue, catering, dj, cleaning };
}
/** How many of the visitor's wishes a pick meets: named offers first, then the music style. */
const wishes = (pick, brief) => KEYS.filter((k) => (brief.preferred || []).includes(pick[k].id)).length * 10 + (brief.style && pick.dj.tags.includes(brief.style) ? 1 : 0);

function search(offers, brief) {
  let best = null, cheapest = null, fitting = 0;
  for (const pick of combos(offers)) {
    const result = { pick, ...fit(pick, brief) };
    if (result.problems.length) continue;
    if (!cheapest || result.total < cheapest.total) cheapest = result;
    if (result.total > brief.budget) continue;
    fitting++;
    result.wishes = wishes(pick, brief);
    if (!best || result.wishes > best.wishes || (result.wishes === best.wishes && result.total < best.total)) best = result;
  }
  return { best, cheapest, fitting };
}
const text = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The smallest change to the brief that would work, if any. */
function nearest(offers, brief, cheapest) {
  const { start, end } = hours(brief);
  const tries = [];
  for (let s = -120; s <= 300; s += 30) for (let e = 300; e >= -240; e -= 30) if ((s || e) && start + s >= 360 && end + e <= 1560 && end + e - start - s >= 120) tries.push([s, e]);
  tries.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
  const byTime = tries.map(([s, e]) => ({ start: text(start + s), end: text(end + e) })).find((t) => search(offers, { ...brief, ...t }).best);
  if (byTime) return { change: byTime, text: `It works from ${byTime.start} to ${byTime.end}.` };
  if (cheapest) return { change: { budget: cheapest.total }, text: `It works with a budget of €${cheapest.total}.` };
  return null;
}

/**
 * Find the plan: meet every rule and the budget, then as many wishes as possible, then the lowest price.
 * `answers` holds each partner's reply, and `dropped` the offer ids that fell through.
 */
export function plan(brief, answers, dropped = []) {
  const offers = {};
  for (const k of KEYS) {
    offers[k] = (answers[k]?.offers || []).filter((o) => !dropped.includes(o.id));
    if (!offers[k].length) {
      const why = (answers[k]?.refused || []).map((r) => r.reason).join(" ") || "Nothing is left on offer.";
      return { ok: false, reason: `No ${{ venue: "room", catering: "menu", dj: "DJ", cleaning: "cleaning crew" }[k]} fits. ${why}`, nearest: null };
    }
  }
  // Every offer counts as a try, also the ones a partner already ruled out.
  const tried = KEYS.reduce((n, k) => n * (offers[k].length + (answers[k].refused || []).length), 1);
  const { best, cheapest, fitting } = search(offers, brief);
  if (!best) {
    return { ok: false, tried, fitting, nearest: nearest(offers, brief, cheapest),
      reason: cheapest ? `The cheapest plan that fits these hours costs €${cheapest.total}, over the budget of €${brief.budget}.` : "No room, menu, DJ and crew fit together at these hours." };
  }
  // Swap in each other offer on its own, and keep the first reason it loses.
  const others = [];
  for (const k of KEYS) {
    for (const o of offers[k]) if (o.id !== best.pick[k].id) {
      const swapped = fit({ ...best.pick, [k]: o }, brief);
      const diff = swapped.total - best.total;
      let why = swapped.problems[0]?.text;
      if (!why && swapped.total > brief.budget) why = `It would take the total to €${swapped.total}.`;
      if (!why) why = diff > 0 ? `It fits, but costs €${diff} more.` : diff < 0 ? `It saves €${-diff}, but meets fewer of your wishes.` : "It fits at the same price.";
      others.push({ lane: k, id: o.id, title: o.title, why });
    }
    for (const r of answers[k].refused || []) others.push({ lane: k, title: r.title, why: r.reason });
  }
  const { wishes: _, problems: __, ...rest } = best;
  return { ok: true, tried, fitting, ...rest, left: brief.budget - best.total, others };
}
