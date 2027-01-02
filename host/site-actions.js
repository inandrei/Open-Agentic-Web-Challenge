// The page's operations, offered to this site's agents as website_* tools.
import { App } from "./js/app.js";
import { DEMO } from "./partners/ask.js";
const party = App.party;
const time = { type: "string", maxLength: 5 };
const brief = {
  date: { type: "string", format: "date", description: "YYYY-MM-DD, in February 2027" },
  guests: { type: "integer", minimum: DEMO.least, maximum: DEMO.most },
  start: { ...time, description: "Guests arrive, HH:MM" }, end: { ...time, description: "Party ends, HH:MM" },
  budget: { type: "integer", minimum: 1, maximum: 1000000, description: "Euros for everything" },
  style: { type: "string", enum: ["soul", "funk", "disco", "house", "pop", "nineties"] },
  diets: { type: "array", maxItems: 4, items: { type: "string", enum: ["vegetarian", "vegan", "gluten_free", "nut_free"] }, description: "What the food must be safe for. An empty list means none." },
};
export const registerActions = (actions) => {
  actions.register({
    name: "get_party_state", effect: "read",
    description: "Read the party brief on the page, the current plan with its schedule, costs and reasons, and the partners' page links. Call it before answering about the plan.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => party.state(),
  });
  actions.register({
    name: "set_brief", effect: "write",
    description: "Note the visitor's party on the page, before the partner sites are asked. It needs date, guests, start, end and budget as the visitor gave them. Contacts nobody. Call it alone, then ask the four partner sites in the next step.",
    inputSchema: { type: "object", additionalProperties: false, properties: brief },
    execute: (args) => party.setBrief(args),
  });
  actions.register({
    name: "plan_party", effect: "write",
    description: "Put the evening together on the page. Call it once all four partner sites have answered. Code reads each partner's real offers again, checks every combination of room, menu, DJ and crew, and draws the plan. The first time, it needs date, guests, start, end and budget as the visitor gave them. Later, give only what changed. Returns the plan, or ok false with the reason and the nearest change that works. Books nothing.",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        ...brief,
        preferred: { type: "array", maxItems: 4, items: { type: "string", maxLength: 40 }, description: "Offer ids, such as VENUE-LOFT, that suit the visitor's wishes best, from the partners' answers. They win over cheaper ones when they fit." },
      },
    },
    execute: (args) => party.build(args, false, "chat"),
  });
  actions.register({
    name: "mark_unavailable", effect: "write",
    description: "Something fell through, such as a DJ who is ill. Takes that offer out and plans again. With available true, brings it back.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["offerId"],
      properties: { offerId: { type: "string", maxLength: 40, description: "The offer id from website_get_party_state." }, available: { type: "boolean" } },
    },
    execute: ({ offerId, available }) => party.drop(offerId, !available),
  });
};
