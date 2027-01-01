// The one question every partner answers. Each partner gets only the fields it needs.
/** The sample data covers one month and ordinary party sizes. */
export const DEMO = { from: "2027-02-01", to: "2027-02-28", month: "February 2027", least: 15, sizes: [45, 80, 120], most: 120 };
const FIELDS = {
  date: { type: "string", format: "date", description: "The party's date, as YYYY-MM-DD. The sample data covers February 2027 only." },
  guests: { type: "integer", minimum: 1, maximum: 500, description: "How many guests." },
  start: { type: "string", description: "When guests arrive, as HH:MM." },
  end: { type: "string", description: "When the party ends, as HH:MM. It may be after midnight." },
  diets: { type: "array", maxItems: 4, items: { type: "string", enum: ["vegetarian", "vegan", "gluten_free", "nut_free"] }, description: "Diets the food must be safe for. Never names." },
};
export const askSchema = (partner) => ({
  type: "object", additionalProperties: false,
  required: partner.needs.filter((f) => f !== "diets"),
  properties: Object.fromEntries(partner.needs.map((f) => [f, FIELDS[f]])),
});
/** Keep only what this partner needs to know. */
export const askFor = (partner, brief) => Object.fromEntries(partner.needs.filter((f) => brief[f] !== undefined).map((f) => [f, brief[f]]));
/** Answer with this partner's own rules. */
export function answer(partner, ask) {
  const day = new Date(`${ask.date}T12:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== ask.date) return { ok: false, reason: `${ask.date} is not a date.` };
  if (ask.date < DEMO.from || ask.date > DEMO.to) return { ok: false, reason: `This is a demo with sample data for ${DEMO.month} only. Ask for a date in that month.` };
  for (const f of ["start", "end"]) if (ask[f] !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ask[f])) return { ok: false, reason: `${ask[f]} is not a time. Use HH:MM.` };
  return { ok: true, partner: partner.name, date: ask.date, sampleData: true, ...partner.offers(ask) };
}
export const offersAction = (partner, extra = {}) => ({
  name: "find_offers",
  description: `Read what ${partner.name} can offer for one party: ${partner.about}. Returns offers with their ids, costs and facts, and the ones it refuses with the reason. Changes nothing. Call it before answering about prices, times or what is possible.`,
  effect: "read", inputSchema: askSchema(partner), execute: (ask) => answer(partner, ask), ...extra,
});
