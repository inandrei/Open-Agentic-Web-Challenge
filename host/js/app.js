// The page: a brief, four partner answers and one evening. The assistant and the buttons call the same methods.
import { plan, briefProblem, KEYS } from "./planner.js";
import { askPartner } from "./ask-partner.js";
import { SITES } from "./sites.js";
import { clock, hm, DIETS } from "../partners/time.js";

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const euro = (n) => `€${n.toLocaleString("en-GB")}`;
const site = (key) => SITES.find((s) => s.key === key);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The given weekday, at least two weeks from today. */
const soon = (day) => { const d = new Date(); d.setDate(d.getDate() + 14); while (d.getDay() !== day) d.setDate(d.getDate() + 1); return iso(d); };
const PRESETS = {
  office: { date: soon(5), guests: 45, start: "18:00", end: "23:00", budget: 3000, style: "soul", diets: ["vegan", "nut_free"] },
  birthday: { date: soon(6), guests: 20, start: "14:00", end: "17:00", budget: 2000, style: "pop", diets: ["nut_free"] },
  late: { date: soon(6), guests: 70, start: "20:00", end: "00:30", budget: 4500, style: "disco", diets: ["vegetarian"] },
};

class Party {
  brief = { ...PRESETS.office, preferred: [] };
  answers = {};
  asked = {};
  dropped = [];
  allowed = new Set();
  result = null;
  own = false; // the page opens with an example; it becomes the visitor's own party once they send the form or say theirs

  /** The sites the visitor has agreed to contact, by key. */
  allow(key) { this.allowed.add(key); }

  /** Ask each partner its own short question, then put the answers together. */
  async build(change = {}) {
    const next = { ...(this.own ? this.brief : { diets: [], preferred: [] }), ...change };
    const problem = briefProblem(next);
    if (problem) return { ok: false, reason: problem };
    const missing = SITES.filter((s) => !this.allowed.has(s.key));
    if (missing.length) return { ok: false, reason: `The visitor has not agreed to contact ${missing.map((s) => s.name).join(", ")} yet. Ask those sites first.` };
    if (next.date !== this.brief.date) this.dropped = [];
    this.brief = next; this.own = true;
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
    return this.solve();
  }
  solve(compare = false) {
    const before = compare && this.result?.ok ? this.result.pick : null;
    this.result = plan(this.brief, this.answers, this.dropped);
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
    return this.own ? { today, ...this.report() } : { today, ok: true, brief: null, plan: null, note: "The visitor has not described a party yet. Ask what they are planning." };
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
    for (const k of ["date", "guests", "start", "end", "budget", "style"]) f[k].value = b[k] ?? "";
    for (const c of document.querySelectorAll("[name=diets]")) c.checked = (b.diets || []).includes(c.value);
  }

  draw() {
    const r = this.result, ok = r?.ok;
    $("#evening").classList.toggle("empty", !ok);
    $("#total").textContent = ok ? euro(r.total) : "";
    $("#left").textContent = ok ? `${euro(r.left)} under budget` : "";
    say(!r ? "" : ok
      ? `${r.tried} combinations checked, ${r.fitting} ${r.fitting === 1 ? "fits" : "fit"}. ${this.changed.length ? `Changed: ${this.changed.map((k) => site(k).role.toLowerCase()).join(", ")}.` : this.brief.preferred?.length ? "This one has the most of what you asked for." : "This is the cheapest in your style."}`
      : r.reason);
    const fix = $("#fix"); fix.hidden = !r?.nearest;
    if (r?.nearest) { fix.textContent = `${r.nearest.text} Use that`; fix.onclick = () => this.build(r.nearest.change); }
    this.drawLanes(ok ? r : null);
    $("#dropped").replaceChildren(...this.dropped.map((id) => {
      const o = KEYS.flatMap((k) => this.answers[k]?.offers || []).find((x) => x.id === id);
      return el("button", { type: "button", className: "chip", textContent: `${o?.title || id} fell through. Bring back`, onclick: () => this.drop(id, false) });
    }));
    $("#why").hidden = !r || (!ok && !r.others);
    $("#losers").replaceChildren(...(ok ? KEYS.map((k) => el("div", { className: `col ${k}` }, el("h3", { textContent: site(k).role }),
      el("ul", {}, ...r.others.filter((o) => o.lane === k).map((o) => el("li", {}, el("b", { textContent: o.title }), ` ${o.why}`))))) : []));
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
const say = (t) => { $("#verdict").textContent = t; };

export class App { static party = new Party(); }
const party = App.party;
party.fillForm(); party.draw();

const DIET = (d) => d.map((k) => DIETS[k]).join(", ");
const WORDS = { date: (v) => new Date(`${v}T12:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), guests: (v) => `${v} guests`, start: (v) => `from ${v}`, end: (v) => `until ${v}`, diets: (v) => (v.length ? `diets: ${DIET(v)}` : "no diets") };
$("#brief").addEventListener("submit", (e) => {
  e.preventDefault();
  const brief = { ...party.brief, ...party.readForm(), preferred: [] };
  const problem = briefProblem(brief);
  if (problem) return say(problem);
  if (SITES.every((s) => party.allowed.has(s.key))) return void party.build(brief);
  $("#ask-list").replaceChildren(...SITES.map((s) => el("li", {}, el("b", { textContent: s.name }), el("span", { textContent: s.host }),
    el("p", { textContent: `Learns: ${Object.entries(s.question(brief)).map(([k, v]) => WORDS[k](v)).join(", ")}.` }))));
  const d = $("#ask"); d.returnValue = ""; d.showModal();
  d.onclose = () => {
    if (d.returnValue !== "yes") return say("No site was contacted.");
    SITES.forEach((s) => party.allow(s.key)); party.build(brief);
  };
});
for (const b of document.querySelectorAll("[data-preset]")) b.addEventListener("click", () => {
  Object.assign(party.brief, PRESETS[b.dataset.preset], { preferred: [] });
  party.fillForm(); $("#brief").requestSubmit();
});
