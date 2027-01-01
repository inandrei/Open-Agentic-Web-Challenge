// Builds the five sites into dist/<env>/, each ready to serve from its own origin.
//   node build.mjs local      addresses from config.json
//   node build.mjs preview    one folder, with the partners' rules run inside the page
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { KEYS } from "./host/js/planner.js";
import { openHours } from "./open-hours.mjs";

const env = process.argv[2] || "local", preview = env === "preview", out = `dist/${env}`;
const addresses = JSON.parse(await readFile("config.json", "utf8"))[preview ? "local" : env];
if (!addresses) throw new Error(`config.json has no "${env}".`);
const partners = Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, (await import(`./partners/${k}.js`)).default])));
const fill = (text, values) => text.replace(/@(\w+)@/g, (all, k) => values[k] ?? all);
const html = (s) => s.replaceAll("&", "&amp;");
const read = (f) => readFile(f, "utf8");
const hostPrompts = [...(await read("host/clink.hocon")).match(/"sample_queries": \[([\s\S]*?)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const examples = (list) => list.map((q) => `<li><button type="button">${html(q)}</button></li>`).join("");
const section = await read("assistant.html"), css = await read("shared.css");
const icon = (bg, ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${bg}"/><path d="M8 7h16l-7 9v7h4v2H11v-2h4v-7z" fill="${ink}"/></svg>`;

async function network(dir, { name, agent, brand, description, hocon, tools, peers, primary, queries }) {
  await writeFile(`${dir}/${name}.hocon`, hocon);
  const manifest = {
    brand, networks: [{ name, front_man: agent, hocon: `./${name}.network.json`, description, tags: ["events", "sample-data"], sample_queries: queries }],
    llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
    allowed_peers: peers, peer_policy: { mode: "closed", deny_origins: [], note: peers.length ? "Calls only the partner sites in allowed_peers, after the visitor agrees." : "Calls no other site." },
    agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network: name, front_man: agent, available: false, reason: "This is a static site; an MCP endpoint needs a server." },
    theme: { primary },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network: name, front_man: agent, aliases: [name, agent], url: name }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: tools },
  };
  await writeFile(`${dir}/agent-manifest.json`, JSON.stringify(manifest, null, 2));
  await writeFile(`${dir}/links.json`, JSON.stringify({ version: 1, networks: { [name]: {} } }, null, 2));
  const cors = ["agent-manifest.json", `${name}.network.json`, "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  await writeFile(`${dir}/_headers`, `${cors.map((f) => `/${f}\n  Access-Control-Allow-Origin: *`).join("\n")}\n/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'\n`);
  process.stdout.write(execFileSync("node", ["vendor/agentify/scripts/build_network.mjs", `${dir}/${name}.hocon`, "--manifest", `${dir}/agent-manifest.json`], { encoding: "utf8" }));
}
const common = async (dir) => { await mkdir(dir, { recursive: true }); await cp("fonts", `${dir}/fonts`, { recursive: true }); if (!preview) for (const f of ["steady-model.js", "examples.js", "full-screen.js"]) await cp(f, `${dir}/${f}`); if (!preview) await cp("vendor/agentify/runtime", `${dir}/runtime`, { recursive: true }); };

await rm(out, { recursive: true, force: true });
const host = preview ? out : `${out}/host`;
await common(host);
await cp("host", host, { recursive: true, filter: (f) => !/preview\.js$|host\.css$|\.hocon$|host\/partners/.test(f) });
await mkdir(`${host}/partners`, { recursive: true });
for (const f of preview ? [...KEYS, "ask", "time"] : ["ask", "time"]) await cp(`partners/${f}.js`, `${host}/partners/${f}.js`);
if (preview) await cp("host/js/ask-partner.preview.js", `${host}/js/ask-partner.js`);
const sites = KEYS.map((k) => { const p = partners[k], u = new URL(addresses[k]); return { key: k, role: p.role, name: p.name, base: u.href, page: u.href, origin: u.origin, host: preview ? "runs inside this page in the preview" : u.host, needs: p.needs }; });
await writeFile(`${host}/js/sites.js`, `// Written by build.mjs: the partner sites and what each one is told.\nimport { askFor } from "../partners/ask.js";\nexport const SITES = ${JSON.stringify(sites, null, 2)}.map((s) => ({ ...s, question: (brief) => askFor(s, brief) }));\n// Hours that can work on each weekday: { weekday: { start: [ends] } }.\nexport const HOURS = ${JSON.stringify(openHours(partners))};\n`);
await writeFile(`${host}/styles.css`, css + await read("host/host.css"));
await writeFile(`${host}/favicon.svg`, icon("#0f2f38", "#f9b4c6"));
// The bar on top of every site, with a link to each of the five. Clink opens the others in a new tab, so the plan stays.
const bar = (here) => `<nav id="network" aria-label="The five sites"><b>One network, five sites</b><ul>${[{ key: "host", role: "Planner", name: "Clink", page: addresses.host }, ...sites].map((s) => `<li>${s.key === here ? `<a aria-current="page" href="./">` : `<a href="${s.page}"${here === "host" ? ` target="_blank" rel="noopener"` : ""}>`}<i class="${s.key}"></i>${html(s.name)} <small>${s.role}</small></a></li>`).join("")}</ul></nav>\n`;
let page = await read("host/index.html");
page = preview ? page.replace(/<!--live-->.*?<!--\/live-->/g, "").replace("@assistant@", "").replace("@network@", "") : fill(page.replace(/<!--\/?live-->/g, ""), { network: bar("host"), assistant: fill(section, { examples: examples(hostPrompts), more: " The last two need a plan first.", heading: "Or just say it", tag: "AI agents do the work", lead: "Ask in your own words: “Forty people, a Friday in February, something relaxed, two vegans and a nut allergy.” Clink’s agent asks the four sites’ own agents, and puts the answer on the board above. One party takes about twelve calls to the model, so connect an account with a little credit. Free turns and free models run out quickly." }) });
await writeFile(`${host}/index.html`, page);
if (!preview) {
  await network(host, {
    name: "clink", agent: "party_host", brand: "Clink", primary: "#0f4a57", queries: hostPrompts, description: "Plan a party with a room, food, music and cleaning from four independent sites.",
    hocon: fill(await read("host/clink.hocon"), Object.fromEntries(KEYS.map((k) => [k, addresses[k] + partners[k].network]))),
    tools: ["get_party_state", "set_brief", "plan_party", "mark_unavailable"], peers: sites.map((s) => s.origin),
  });
  for (const k of KEYS) {
    const p = partners[k], dir = `${out}/${k}`;
    await common(dir);
    await cp("partner-kit", dir, { recursive: true, filter: (f) => !/partner\.css$|\.hocon$/.test(f) });
    await mkdir(`${dir}/partners`, { recursive: true });
    await cp(`partners/${k}.js`, `${dir}/partners/partner.js`);
    for (const f of ["ask", "time"]) await cp(`partners/${f}.js`, `${dir}/partners/${f}.js`);
    await writeFile(`${dir}/styles.css`, css + await read("partner-kit/partner.css"));
    await writeFile(`${dir}/favicon.svg`, icon(p.theme.bg, p.theme.ink));
    await writeFile(`${dir}/index.html`, fill(fill(await read("partner-kit/index.html"), { assistant: fill(section, { examples: examples(p.prompts), more: "" }), network: bar(k) }), { name: html(p.name), tagline: html(p.tagline), bg: p.theme.bg, ink: p.theme.ink, heading: `Ask ${html(p.name)}`, tag: "AI agent", lead: "Other sites’ agents can ask the same questions you can." }));
    await network(dir, {
      name: p.network, agent: p.agent, brand: p.name, primary: "#0f4a57", tools: ["find_offers"], peers: [], description: `Ask ${p.name} what it can offer for your party.`,
      queries: p.prompts,
      hocon: fill(await read("partner-kit/network.hocon"), { name: p.name, agent: p.agent, about: p.about, prompts: JSON.stringify(p.prompts) }),
    });
  }
}
console.log(`Built ${out}`);
