// The one read this site shares with other agent sites. It returns what the public page shows.
import partner from "../partners/partner.js";
import { offersAction } from "../partners/ask.js";
export const registerActions = (actions) => actions.register(offersAction(partner, { availability: "bridge", callerOrigins: ["*"] }));
