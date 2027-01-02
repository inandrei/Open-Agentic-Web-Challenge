// The page: a brief, four partner answers and one evening. The assistant and the buttons call the same methods.
import { plan, fit, cost, hours, briefProblem, KEYS } from "./planner.js";
import { askPartner } from "./ask-partner.js";
import { SITES, HOURS } from "./sites.js";
import { DEMO } from "../partners/ask.js";
import { clock, hm, weekday, DIETS } from "../partners/time.js";

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const euro = (n) => `€${n.toLocaleString("en-GB")}`;
const site = (key) => SITES.find((s) => s.key === key);
/** What is missing from the brief, or what the sample data does not cover. */
const wrong = (b) => briefProblem(b)
  || (b.date < DEMO.from || b.date > DEMO.to ? `This is a demo with sample data for ${DEMO.month} only. Pick a date in that month.` : "")
  || (b.guests < DEMO.least || b.guests > DEMO.most ? `The sample businesses take parties of ${DEMO.least} to ${DEMO.most} guests.` : "");
const PRESETS = {
  office: { date: "2027-02-12", guests: 45, start: "18:00", end: "23:00", budget: 3000, style: "soul", diets: ["vegan", "nut_free"] },
  birthday: { date: "2027-02-13", guests: 20, start: "14:00", end: "17:00", budget: 2000, style: "pop", diets: ["nut_free"] },
  late: { date: "2027-02-20", guests: 70, start: "20:00", end: "00:00", budget: 4500, style: "disco", diets: ["vegetarian"] },
};

class Party {
  brief = { ...PRESETS.office, preferred: [] };
  answers = {};
  asked = {};
  dropped = [];
  allowed = new Set();
  result = null;
  from = "form"; // where the party on the board comes from: the form or the chat
  trying = false; // the visitor is matching the offers by hand, so Clink's answer stays hidden
  own = false; // the page opens with an example; it becomes the visitor's own party once they send the form or say theirs

  /** The sites the visitor has agreed to contact, by key. */
  allow(key) {
    this.allowed.add(key); this.waiting?.sites.delete(key);
    if (this.waiting && !this.waiting.sites.size) { const { brief } = this.waiting; this.waiting = null; this.build(brief, false, "chat").catch(console.error); }
  }
  /** The chat's brief. The page plans by itself once the visitor has agreed to all four sites, so a slow model never leaves an empty board. */
  setBrief(change) {
    const brief = { diets: [], preferred: [], ...change }, problem = wrong(brief);
    if (problem) return { ok: false, reason: problem };
    this.waiting = { brief, sites: new Set(KEYS) };
    // The new party goes in the form, and an earlier plan leaves the board, so it can't pass for the answer to this message.
    if (brief.date !== this.brief.date) this.dropped = [];
    this.brief = brief; this.own = true; this.from = "chat"; this.result = null; this.trying = false;
    this.fillForm(); this.draw(); say("New party from your chat message. It needs your OK to ask the four sites.");
    return { ok: true, brief, next: "Now ask all four partner sites in one step." };
  }
  /** Whose plan is on the board: the day, the guests, the hours and the budget. */
  about() {
    const b = this.brief, day = new Date(`${b.date}T12:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    return `${day}, ${b.guests} guests, ${b.start} to ${b.end}, up to ${euro(b.budget)}`;
  }
  /** The plan in a few words, for when the agents could not finish. */
  summary() {
    const r = this.result;
    if (!r) return "";
    if (!r.ok) return `The page checked the four sites' offers by itself: ${r.reason} ${r.nearest?.text || ""}`.trim();
    return `Your plan is on the board: ${KEYS.map((k) => r.pick[k].title).join(", ")}, ${euro(r.total)} in all. The page put it together from the four sites' offers, without the agents' advice.`;
  }

  /** Ask each partner its own short question, then put the answers together. */
  async build(change = {}, trying = false, from = this.from) {
    const next = { ...(this.own ? this.brief : { diets: [], preferred: [] }), ...change };
    const problem = wrong(next);
    if (problem) return { ok: false, reason: problem };
    const missing = SITES.filter((s) => !this.allowed.has(s.key));
    if (missing.length) return { ok: false, reason: `The visitor has not agreed to contact ${missing.map((s) => s.name).join(", ")} yet. Ask those sites first.` };
    if (next.date !== this.brief.date) this.dropped = [];
    this.brief = next; this.own = true; this.trying = false; this.from = from;
    this.fillForm();
    const wanted = SITES.filter((s) => JSON.stringify(s.question(next)) !== this.asked[s.key]);
    const run = this.run = Symbol("run");
    say(wanted.length ? `Asking ${wanted.map((s) => s.name).join(", ")}…` : "Putting the evening together…");
    const replies = await Promise.allSettled(wanted.map((s) => askPartner(s, s.question(next))));
    if (run !== this.run) return { ok: false, reason: "A newer request replaced this one." };
    for (const [i, s] of wanted.entries()) {
      const r = replies[i];
      if (r.status === "rejected" || !r.value?.ok) {
        delete this.asked[s.key]; delete this.answers[s.key];
        this.result = null; this.draw();
        const reason = r.reason?.message || r.value?.reason || "no answer";
        return say(`${s.name} did not answer: ${reason}`), { ok: false, reason: `${s.name} did not answer: ${reason}` };
      }
      this.answers[s.key] = r.value; this.asked[s.key] = JSON.stringify(s.question(next));
    }
    return this.solve(false, trying);
  }
  solve(compare = false, trying = false) {
    const before = compare && this.result?.ok ? this.result.pick : null;
    this.result = plan(this.brief, this.answers, this.dropped);
    this.trying = trying && this.result.ok;
    this.changed = before && this.result.ok ? KEYS.filter((k) => before[k].id !== this.result.pick[k].id) : [];
    this.draw();
    return this.state();
  }
  /** An offer falls through, or comes back. */
  drop(id, gone = true) {
    const known = KEYS.some((k) => this.answers[k]?.offers.some((o) => o.id === id));
    if (!known) return { ok: false, reason: `No partner has offered ${id}. Build a plan first.` };
    this.dropped = this.dropped.filter((d) => d !== id);
    if (gone) this.dropped.push(id);
    return this.solve(true);
  }
  /** What the agents read: the brief and the plan, without anything personal. */
  state() {
    const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const demo = `The sample data covers ${DEMO.from} to ${DEMO.to} only, for ${DEMO.least} to ${DEMO.most} guests.`;
    return this.own ? { today, demo, ...this.report() } : { today, demo, ok: true, brief: null, plan: null, note: "The visitor has not described a party yet. Ask what they are planning." };
  }
  report() {
    const r = this.result;
    const links = SITES.map((s) => ({ name: s.name, offers: s.role, page: s.page }));
    if (!r) return { ok: true, brief: this.brief, plan: null, partners: links, note: "No plan yet." };
    if (!r.ok) return { ok: false, reason: r.reason, nearest: r.nearest?.text || null, brief: this.brief, notAvailable: this.dropped };
    return {
      ok: true, brief: this.brief, notAvailable: this.dropped, changed: this.changed.map((k) => site(k).role), partners: links,
      plan: {
        combinationsTried: r.tried, combinationsThatFit: r.fitting, totalEuros: r.total, leftInBudget: r.left,
        picks: KEYS.map((k) => ({ role: site(k).role, from: site(k).name, id: r.pick[k].id, title: r.pick[k].title, euros: r.costs[k], facts: r.pick[k].facts })),
        schedule: r.blocks.map((b) => `${hm(b.from)} to ${hm(b.to)}: ${site(b.lane).role}, ${b.label}`),
        notChosen: r.others.map((o) => `${o.title}: ${o.why}`),
      },
      note: "Nothing is booked. This is a plan.",
    };
  }

  readForm() {
    const f = $("#brief").elements;
    return { date: f.date.value, guests: Number(f.guests.value), start: f.start.value, end: f.end.value, budget: Number(f.budget.value), style: f.style.value, diets: [...document.querySelectorAll("[name=diets]:checked")].map((c) => c.value) };
  }
  fillForm() {
    const f = $("#brief").elements, b = this.brief;
    offerHours(b.date, b.guests, b.start, b.end); $("#f-many").value = b.guests;
    for (const k of ["date", "guests", "start", "end", "budget", "style"]) f[k].value = b[k] ?? "";
    for (const c of document.querySelectorAll("[name=diets]")) c.checked = (b.diets || []).includes(c.value);
  }

  draw() {
    const r = this.trying ? null : this.result, ok = r?.ok;
    $("#evening").hidden = this.trying; $("#try").hidden = !this.trying;
    if (this.trying) return this.drawTry();
    $("#evening").classList.toggle("empty", !ok);
    $("#total").textContent = ok ? euro(r.total) : "";
    $("#left").textContent = ok ? `${euro(r.left)} under budget` : "";
    say(!r ? "" : ok
      ? `${r.tried} combinations checked, ${r.fitting} ${r.fitting === 1 ? "fits" : "fit"}. ${this.changed.length ? `Changed: ${this.changed.map((k) => site(k).role.toLowerCase()).join(", ")}.` : this.brief.preferred?.length ? "This one has the most of what you asked for." : this.brief.style ? "This is the cheapest in your style." : "This is the cheapest."}`
      : r.reason);
    const fix = $("#fix"); fix.hidden = !r?.nearest;
    if (r?.nearest) { fix.textContent = `${r.nearest.text} Use that`; fix.onclick = () => this.build(r.nearest.change); }
    $("#about").hidden = !ok;
    $("#about").textContent = ok ? `From ${this.from === "chat" ? "your chat message" : "the form"}: ${this.about()}.` : "";
    this.drawLanes(ok ? r : null);
    $("#dropped").replaceChildren(...this.dropped.map((id) => {
      const o = KEYS.flatMap((k) => this.answers[k]?.offers || []).find((x) => x.id === id);
      return el("button", { type: "button", className: "chip", textContent: `${o?.title || id} fell through. Bring back`, onclick: () => this.drop(id, false) });
    }));
    $("#why").hidden = !r || (!ok && !r.others);
    $("#losers").replaceChildren(...(ok ? KEYS.map((k) => el("div", { className: `col ${k}` }, el("h3", { textContent: site(k).role }),
      el("ul", {}, ...r.others.filter((o) => o.lane === k).map((o) => el("li", {}, el("b", { textContent: o.title }), ` ${o.why}`))))) : []));
  }
  /** Every offer as a card to choose from, checked by the same rules the planner uses. */
  drawTry() {
    const { start, end } = hours(this.brief), out = $("#try-verdict");
    const picked = {}; let tries = 0;
    $("#why").hidden = true; out.textContent = "";
    const check = () => {
      if (KEYS.some((k) => !picked[k])) return;
      const r = fit(picked, this.brief), over = r.total - this.brief.budget; tries++;
      const no = r.problems[0]?.text || (over > 0 ? `It costs ${euro(r.total)}, ${euro(over)} over the budget.` : "");
      out.textContent = no ? `Try ${tries}: no. ${no}` : `Try ${tries}: it works, for ${euro(r.total)}.`;
    };
    $("#picks").replaceChildren(...KEYS.map((k) => el("fieldset", { className: `col ${k}` }, el("legend", { textContent: site(k).role }),
      ...this.answers[k].offers.map((o) => {
        const price = o.cost.perM2 ? "" : ` ${euro(cost(o, { guests: this.brief.guests, start, end, areaM2: 0 }))} for this party.`;
        return el("label", {}, el("input", { type: "radio", name: `try-${k}`, onchange: () => { picked[k] = o; check(); } }), el("span", {}, el("b", { textContent: o.title }), ` ${o.facts}${price}`));
      }),
      ...(this.answers[k].refused || []).map((o) => el("p", { textContent: o.reason })))));
  }
  /** Lay the blocks on the night's clock. Cleaning the next morning gets its own short panel. */
  drawLanes(r) {
    const blocks = r?.blocks || [];
    const night = blocks.filter((b) => b.from < 1800), morning = blocks.filter((b) => b.from >= 1800);
    const a = r ? Math.floor(Math.min(...night.map((b) => b.from)) / 60) * 60 : 960;
    const z = r ? Math.ceil(Math.max(...night.map((b) => b.to)) / 60) * 60 : 1440;
    const m0 = 1800, m1 = morning.length ? Math.ceil(Math.max(...morning.map((b) => b.to)) / 60) * 60 : m0;
    const w = morning.length ? 81 : 100;
    const x = (m) => (m >= 1800 ? w + 2 + ((m - m0) / (m1 - m0)) * (98 - w) : ((m - a) / (z - a)) * w);
    const ticks = []; for (let m = a; m <= z; m += 60) ticks.push(m);
    $("#sky").style.setProperty("--dusk", `${Math.max(0, Math.min(100, x(1170)))}%`);
    $("#sky").style.setProperty("--night", `${Math.max(12, Math.min(130, x(Math.min(1380, 1799))))}%`);
    $("#clock").replaceChildren(...ticks.slice(0, -1).map((m) => { const s = el("span", { textContent: clock(m) }); s.style.left = `${x(m)}%`; return s; }),
      ...(morning.length ? [(() => { const s = el("span", { textContent: "06:00 next day", className: "morning" }); s.style.left = `${w + 2}%`; return s; })()] : []));
    const party = $("#party"); party.hidden = !r;
    if (r) { party.style.left = `${x(r.start)}%`; party.style.width = `${x(r.end) - x(r.start)}%`; }
    $("#dawn").hidden = !morning.length; $("#dawn").style.left = `${w + 1}%`;
    for (const k of KEYS) {
      const lane = $(`#lane-${k}`), o = r?.pick[k];
      lane.querySelector(".blocks").replaceChildren(...blocks.filter((b) => b.lane === k).map((b) => {
        const n = el("div", { className: `block ${b.kind}`, title: `${b.label}: ${hm(b.from)} to ${hm(b.to)}` }, el("span", { textContent: b.kind === "main" ? b.label : "" }));
        n.style.left = `${x(b.from)}%`; n.style.width = `${x(b.to) - x(b.from)}%`;
        return n;
      }));
      lane.querySelector(".name").textContent = o?.title || site(k).role;
      lane.querySelector(".cost").textContent = o ? `${euro(r.costs[k])}, ${site(k).name}` : site(k).name;
      const b = lane.querySelector("button"); b.hidden = !o;
      if (o) { b.setAttribute("aria-label", `${o.title} cancels`); b.onclick = () => this.drop(o.id); }
      lane.classList.toggle("changed", this.changed?.includes(k) || false);
    }
  }
}
/** List the half hours, with those that cannot work that day greyed out. Moves a choice that became impossible. */
const hoursFor = (date, guests) => HOURS[DEMO.sizes.find((n) => guests <= n) || DEMO.most][weekday(date)];
function offerHours(date, guests, start, end) {
  const f = $("#brief").elements, open = hoursFor(date, guests) || {}, late = (t) => (t < "10:00" ? `1${t}` : `0${t}`);
  const all = [...new Set([start, end, ...Object.values(HOURS).flatMap(Object.values).flatMap((h) => [...Object.keys(h), ...Object.values(h).flat()])])].sort((a, b) => late(a).localeCompare(late(b)));
  const fill = (select, times, works, value) => {
    select.replaceChildren(...times.map((t) => el("option", { value: t, textContent: t, disabled: !works.includes(t) })));
    select.value = value;
  };
  const starts = Object.keys(open);
  fill(f.start, all.filter((t) => t === start || (t >= "10:00" && t <= "22:00")), starts, start);
  fill(f.end, all.filter((t) => late(t) > late(start)), open[start] || [], end);
}
/** After a change of date or start, keep the choice if it still works, or take the closest that does. */
function keepPossible() {
  const f = $("#brief").elements, guests = Number(f.guests.value), open = hoursFor(f.date.value, guests);
  if (!open) return;
  const at = (t) => { const [h, m] = t.split(":"); return (h < 10 ? +h + 24 : +h) * 60 + +m; };
  const near = (list, t) => (list.includes(t) ? t : [...list].sort((a, b) => Math.abs(at(a) - at(t)) - Math.abs(at(b) - at(t)))[0]);
  const start = near(Object.keys(open), f.start.value);
  offerHours(f.date.value, guests, start, near(open[start], f.end.value));
}
const say = (t) => { $("#verdict").textContent = t; };

export class App { static party = new Party(); }
const party = App.party;
Object.assign($("#f-date"), { min: DEMO.from, max: DEMO.to }); for (const id of ["#f-guests", "#f-many"]) Object.assign($(id), { min: DEMO.least, max: DEMO.most });
$("#sizes").replaceChildren(...DEMO.sizes.map((n) => el("option", { value: n })));
$("#marks").replaceChildren(...[DEMO.least, ...DEMO.sizes].map((n) => { const m = el("span", { textContent: n }); m.style.setProperty("--at", (n - DEMO.least) / (DEMO.most - DEMO.least)); return m; }));
$("#f-many").addEventListener("input", (e) => { $("#f-guests").value = e.target.value; keepPossible(); });
$("#f-guests").addEventListener("change", (e) => {
  e.target.value = Math.min(DEMO.most, Math.max(DEMO.least, Math.round(Number(e.target.value)) || DEMO.least));
  $("#f-many").value = e.target.value; keepPossible();
});
$("#demo").textContent = `Demo data: ${DEMO.month} only, for ${DEMO.least} to ${DEMO.most} guests. Hours in grey don’t work for a party of that size on that day.`;
for (const id of ["#f-date", "#f-start"]) $(id).addEventListener("change", keepPossible);
party.fillForm(); party.draw();
$("#reveal").onclick = () => { party.trying = false; party.draw(); $("#evening").scrollIntoView({ block: "nearest" }); };

const DIET = (d) => d.map((k) => DIETS[k]).join(", ");
const WORDS = { date: (v) => new Date(`${v}T12:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), guests: (v) => `${v} guests`, start: (v) => `from ${v}`, end: (v) => `until ${v}`, diets: (v) => (v.length ? `diets: ${DIET(v)}` : "no diets") };
$("#brief").addEventListener("submit", (e) => {
  e.preventDefault();
  const brief = { ...party.brief, ...party.readForm(), preferred: [] };
  const problem = wrong(brief), self = e.submitter?.value === "self";
  if (problem) { party.trying = false; party.draw(); return say(problem); }
  if (SITES.every((s) => party.allowed.has(s.key))) return void party.build(brief, self, "form");
  $("#ask-list").replaceChildren(...SITES.map((s) => el("li", {}, el("b", { textContent: s.name }), el("span", { textContent: s.host }),
    el("p", { textContent: `Learns: ${Object.entries(s.question(brief)).map(([k, v]) => WORDS[k](v)).join(", ")}.` }))));
  const d = $("#ask"); d.returnValue = ""; d.showModal();
  d.onclose = () => {
    if (d.returnValue !== "yes") return say("No site was contacted.");
    SITES.forEach((s) => party.allow(s.key)); party.build(brief, self, "form");
  };
});
for (const b of document.querySelectorAll("[data-preset]")) b.addEventListener("click", () => {
  Object.assign(party.brief, PRESETS[b.dataset.preset], { preferred: [] });
  party.fillForm(); $("#brief").requestSubmit();
});
