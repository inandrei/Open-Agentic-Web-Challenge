// Preview only: the four partners' rules run inside this page instead of on their own sites.
import { answer } from "../partners/ask.js";
import venue from "../partners/venue.js";
import catering from "../partners/catering.js";
import dj from "../partners/dj.js";
import cleaning from "../partners/cleaning.js";
const ALL = { venue, catering, dj, cleaning };
export const askPartner = async (site, question) => answer(ALL[site.key], question);
