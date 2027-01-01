// Reads one partner's offers from the partner's own origin, through its action bridge.
// The caller has already asked the visitor.
import { ActionBridgeClient } from "../runtime/action-transport.js";

export async function askPartner(site, question) {
  const client = new ActionBridgeClient(`${site.base}bridge/action-bridge.html`, site.name);
  try {
    await client.connect();
    return await client.request("execute", { name: "find_offers", args: question, requestId: crypto.randomUUID(), slyData: {} });
  } finally { client.dispose(); }
}
