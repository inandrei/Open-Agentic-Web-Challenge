// Puts the five sites on Cloudflare Pages, each on its own pages.dev address.
//   CLOUDFLARE_API_TOKEN=... node deploy.mjs          creates missing projects, builds and uploads
//   CLOUDFLARE_API_TOKEN=... node deploy.mjs --plan   only says which projects exist; changes nothing
// The token needs the account permission "Cloudflare Pages: Edit".
// Set CLOUDFLARE_ACCOUNT_ID when the token can see several accounts, or none.
// Behind a proxy, also set NODE_USE_ENV_PROXY=1.
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const PROJECTS = { host: "clink-party", venue: "brickyard-rooms", catering: "salt-and-fennel", dj: "night-bus-djs", cleaning: "morning-after-crew" };
const planOnly = process.argv.includes("--plan");
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error("Set CLOUDFLARE_API_TOKEN.");

async function api(path, body) {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const data = await r.json();
  if (r.status === 404) return null;
  if (!data.success) throw new Error(`Cloudflare answered ${r.status} for ${path}: ${data.errors?.map((e) => e.message).join(" ")}`);
  return data.result;
}

let account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!account) {
  const accounts = await api("/accounts");
  if (accounts?.length !== 1) throw new Error(`The token sees ${accounts?.length ?? 0} accounts. Set CLOUDFLARE_ACCOUNT_ID.`);
  account = accounts[0].id;
}
const config = JSON.parse(await readFile("config.json", "utf8"));
// Look at all five before changing anything: a project that is live and not in config.json is somebody else's.
const existing = {};
for (const [key, name] of Object.entries(PROJECTS)) {
  const project = existing[key] = await api(`/accounts/${account}/pages/projects/${name}`);
  const live = project?.canonical_deployment || project?.latest_deployment;
  if (live && config.prod?.[key] !== `https://${project.subdomain}/`) throw new Error(`The account already has a live project "${name}" that config.json doesn't list. Nothing was changed.`);
}
const addresses = {};
for (const [key, name] of Object.entries(PROJECTS)) {
  let project = existing[key];
  console.log(`${name}: ${project ? "exists" : planOnly ? "would be created" : "creating"}`);
  if (planOnly) continue;
  project ||= await api(`/accounts/${account}/pages/projects`, { name, production_branch: "main" });
  addresses[key] = `https://${project.subdomain}/`; // Cloudflare adds a suffix when the name is taken
}
if (!planOnly) {
  await writeFile("config.json", `${JSON.stringify({ ...config, prod: addresses }, null, 2)}\n`);
  execFileSync("node", ["build.mjs", "prod"], { stdio: "inherit" });
  for (const [key, name] of Object.entries(PROJECTS)) {
    execFileSync("npx", ["--yes", "wrangler@4", "pages", "deploy", `dist/prod/${key}`, "--project-name", name, "--branch", "main", "--commit-dirty=true"],
      { stdio: "inherit", env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account } });
  }
  console.log(addresses);
}
