import partner from "./partners/partner.js";
import { offersAction } from "./partners/ask.js";
export const registerActions = (actions) => actions.register(offersAction(partner));
