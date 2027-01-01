import test from "node:test";
import assert from "node:assert/strict";
import { addNotes, steady } from "../steady-model.js";
const OR = "https://openrouter.ai/api/v1/chat/completions", post = (model = "google/gemma-4-31b-it:free") => ({ method: "POST", body: JSON.stringify({ model }) });
const reply = (status, text = "", headers = {}) => new Response(text, { status, headers });
const setup = (...replies) => { const sent = [], waits = []; const f = steady(async (u, i) => { sent.push(JSON.parse(i.body)); return replies.shift(); }, () => {}, async (s) => waits.push(s)); return { f, sent, waits }; };
test("a busy provider is asked again, with free spares that don't collect prompts", async () => {
  const { f, sent, waits } = setup(reply(429, "Provider returned error"), reply(200));
  assert.equal((await f(OR, post())).status, 200);
  assert.deepEqual(waits, [2]); 
  assert.ok(sent[0].models.every((m) => m.endsWith(":free"))); assert.equal(sent[0].provider.data_collection, "deny");
});
test("refused spares go back to the visitor's own model", async () => {
  const { f, sent } = setup(reply(404), reply(200), reply(200));
  assert.equal((await f(OR, post())).status, 200); assert.equal(sent[1].models, undefined);
  await f(OR, post()); assert.equal(sent[2].models, undefined);
});
test("a model the visitor chose is never swapped", async () => { const { f, sent } = setup(reply(429), reply(200)); await f(OR, post("qwen/x")); assert.equal(sent[1].models, undefined); });
test("a used-up day is not retried", async () => { const { f, waits } = setup(reply(429, "openrouter_free_tier_daily")); assert.equal((await f(OR, post())).status, 429); assert.equal(waits.length, 0); });
test("a wrong key is not retried", async () => { const { f, sent } = setup(reply(401)); await f(OR, post()); assert.equal(sent.length, 1); });
test("it gives up after four waits", async () => { const { f, sent } = setup(...Array.from({ length: 5 }, () => reply(429))); assert.equal((await f(OR, post("a"))).status, 429); assert.equal(sent.length, 5); });
test("Retry-After is respected", async () => { const { f, waits } = setup(reply(429, "", { "Retry-After": "9" }), reply(200)); await f(OR, post()); assert.deepEqual(waits, [9]); });
test("four calls at a time, two after a refusal, and a waiting call blocks nobody", async () => {
  let now = 0, most = 0, refuse = false;
  const f = steady(async () => { if (refuse) { refuse = false; return reply(429); } most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; return reply(200); }, () => {}, () => new Promise((r) => setTimeout(r, 20)));
  const many = () => Promise.all(Array.from({ length: 8 }, () => f(OR, post())));
  await many(); assert.equal(most, 4);
  refuse = true; await f(OR, post()); most = 0; await many(); assert.equal(most, 2);
});
test("a provider's shared pool is retried, whatever its hint says", async () => {
  const { f, sent } = setup(reply(429, '{"limit_source":"upstream_provider_shared_pool","raw":"You exceeded your current quota. Add credits."}'), reply(200));
  assert.equal((await f(OR, post())).status, 200); assert.equal(sent.length, 2);
});
test("no credit left is not retried, and the visitor is told what to do", async () => {
  const said = []; let n = 0; const f = steady(async () => (n++, reply(402, "Your free first turn is used.")), (t) => said.push(t), async () => {});
  assert.equal((await f(OR, post())).status, 402); assert.equal(n, 1); assert.match(said.at(-1), /no credit left/);
  const lines = [], h = steady(async (u, i) => [reply(402), reply(200)][lines.calls++], (t) => lines.push(t)); lines.calls = 0;
  await h(OR, post()); await h(OR, post()); assert.equal(lines.at(-1), "");
});
test("notes reach the front agent only, fresh each time", () => {
  let n = 0; const network = { findFrontMan: () => "a", getAgentSpec: (name) => ({ instructions: name }) };
  addNotes({ top: { network } }, () => `note ${++n}`);
  assert.equal(network.getAgentSpec("a").instructions, "a\n\nnote 1"); assert.equal(network.getAgentSpec("a").instructions, "a\n\nnote 2"); assert.equal(network.getAgentSpec("b").instructions, "b");
});
