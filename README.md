# Clink

A party planner for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

**Try it: https://clink-party.pages.dev/**

Its partners: [Brickyard Rooms](https://brickyard-rooms.pages.dev/), [Salt & Fennel](https://salt-and-fennel.pages.dev/), [Night Bus DJs](https://night-bus-djs.pages.dev/) and [Morning After](https://morning-after-crew.pages.dev/).

A room, food, a DJ and a cleaning crew come from four separate businesses, and each has its own conditions. One DJ has to leave by 23:30, the courtyard goes quiet at 22:00, the kitchen needs two hours. Clink is a fifth site. It asks the other four, after the visitor agrees, and finds the combination that works.

- **Agents talk.** Each site publishes its own agent network. Clink's agent loads the partners' networks in the visitor's browser and asks them in plain language.
- **Code counts.** `host/js/planner.js` checks every combination of offers for times, costs and rules, and says why each other offer lost.
- **Each site learns only what it needs.** The cleaners get the date. The caterer gets the diets, without names. Nobody gets the budget.
- **It works without an AI key.** The form asks the same four sites through the same bridge. The chat needs the visitor's own key.

All businesses and prices are invented, and the sample data covers February 2027 only. Nothing gets booked.

## Run it

Needs Node.js 22 or newer and nothing to install.

```shell
node --test "tests/*.test.mjs"
node build.mjs local
./serve.sh            # http://127.0.0.1:8100/ and the partners on 8101 to 8104
```

## Put it online

`node deploy.mjs` creates five Cloudflare Pages projects, writes their addresses to `config.json`, builds and uploads. The top of the file says what it needs. `--plan` only reports.

`.github/workflows/deploy.yml` does the same on every push to `main` and then runs the organisers' check on the live sites. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Files

| Path | What it is |
| --- | --- |
| `host/` | Clink itself: page, planner, actions and agent network |
| `partners/` | One file per business: its offers and its rules |
| `partner-kit/` | The page, agent and bridge every partner site is built from |
| `examples.js` | Example messages that copy with one click. The texts are in `partners/*.js` and `host/clink.hocon` |
| `full-page.js` | The chat's full-page button |
| `open-hours.mjs` | Works out which hours can fit, so the form can grey out the rest |
| `config.json` | The address of each site. Every site needs its own origin |
| `steady-model.js` | Waits and tries again when the AI provider is busy |
| `build.mjs` | Writes the five ready-to-serve folders to `dist/` |
| `vendor/agentify/` | The challenge's browser runtime and build script, unchanged (Apache 2.0) |

To add a business of a kind Clink already knows, copy a file in `partners/` and change its offers.

## License

[Apache 2.0](LICENSE). The challenge's runtime in `vendor/agentify/` is also Apache 2.0, by its own authors. The Gabarito and Figtree fonts keep their own licenses, which are in `fonts/`.
