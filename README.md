# agent-skills

A Claude Code plugin marketplace with six plugins, installed separately:

| Plugin | What it is |
|---|---|
| `web-foundation` | Build websites quickly on one consistent Nuxt 4 base (this page) |
| `atelier` | See a change before building it: interactive mocks with no build (Vue 3 + Tailwind by CDN), themes tried live, a blueprint of data, flows, API, permissions and code symbols decided piece by piece, and a crew of subagents that builds from it; works on any Nuxt + Drizzle project through a project profile. See `plugins/atelier/README.md` |
| `docs-keeper` | Keeps `docs/` as one folder per category and one file per topic (business rules in `domain/`, a log in `changes/`), updated as the code changes and always listed in `CLAUDE.md`; see `plugins/docs-keeper/README.md` |
| `concluir` | Closes the cycle of parallel sessions (forks): checks with the user what is done, reviews, merges into the integration branch, runs the full suite until green, atomic commits, push, PR, cleanup; see `plugins/concluir/README.md` |
| `lapidar` | Refines an idea for a change in rounds until nothing is open: what exists vs what is wanted, contradictions (docs vs code, earlier requests, past decisions), alternatives and forgotten pieces, explained questions with a visual; every decision kept in a register the agent recalls, docs fixed on close; see `plugins/lapidar/README.md` |
| `fatiar` | Cuts a task into vertical, incremental phases (database, logic, API and UI together, the app working after each; expand/contract migrations, one PR per phase), tracks them, and only after asking puts them on a Trello board; see `plugins/fatiar/README.md` |

## Install

Ask Claude Code to do it. Paste this in a session (any folder):

```text
Install the plugins from the GitHub marketplace gabriel20vieira/agent-skills:
add the marketplace with `claude plugin marketplace add gabriel20vieira/agent-skills`, then
install atelier, docs-keeper, concluir, lapidar and fatiar (and web-foundation only if I build sites on its
Nuxt template) with `claude plugin install <name>@gv-agent-skills`. If mock-kit or dev-crew
from this marketplace are installed, uninstall them first: atelier replaces both. Finish with
`claude plugin list` and tell me what is installed and its version. I will run
/reload-plugins after.
```

Or by hand:

```bash
claude plugin marketplace add gabriel20vieira/agent-skills
claude plugin install atelier@gv-agent-skills
claude plugin install docs-keeper@gv-agent-skills
claude plugin install concluir@gv-agent-skills
claude plugin install lapidar@gv-agent-skills
claude plugin install fatiar@gv-agent-skills
claude plugin install web-foundation@gv-agent-skills
```

To update later: `claude plugin marketplace update gv-agent-skills`, then
`claude plugin update <name>@gv-agent-skills`, and `/reload-plugins` (or a new session).

The marketplace is `gv-agent-skills`, not `agent-skills`: that name is reserved for
Anthropic's own marketplaces. To try the plugins without installing, start
`claude --plugin-dir <repo> --plugin-dir <repo>/plugins/atelier --plugin-dir <repo>/plugins/docs-keeper --plugin-dir <repo>/plugins/concluir --plugin-dir <repo>/plugins/lapidar --plugin-dir <repo>/plugins/fatiar`.

### First use in a project

Once installed, ask in plain words; the skill loads by itself. For example:

```text
Use the atelier on this project: run init, show me the project profile it detected
(docs/mocks/project.json) and fix what is wrong with me before anything else.
```

```text
I want to add invoices per company. Show me the screens as mocks and the blueprint
(tables, endpoints, permissions, migrations) before writing any code.
```

## web-foundation

- `templates/nuxt-base/` — runnable Nuxt 4 app with the core: accounts with revocable
  sessions, roles and a shared permission matrix, realtime over WebSocket, dialogs and
  confirmations, themes, i18n (pt-PT/en-US), settings, audit log, MySQL migrations, Docker
  and no-Docker deploy, unit and API tests.
- `skills/` — skills that scaffold a project from the template and extend it.
- `modules/` — optional features (assistant, PWA, tenancy, public site) applied by skills.
- `docs/superpowers/` — design specs and implementation plans (all plugins).

After installing, ask Claude for what you want ("start a new site called parish-site", "add a
products resource", "deploy this with Caddy"); the matching skill loads by itself.

## Skills

| Skill | Use it to |
|---|---|
| `web-foundation` | learn the architecture and rules; routes to the other skills |
| `web-new-project` | copy the template into a new project with fresh secrets |
| `web-crud-resource` | add an entity end to end (table, API, permissions, page, tests) |
| `web-realtime-event` | push a server change to open tabs |
| `web-theme` | add a colour theme (tweakcn or any shadcn tokens) |
| `web-deploy` | Docker or plain Node, proxy, backups, go-live checklist |
| `web-audit` | security review before going live |
| `web-assistant` / `web-assistant-tool` | chat assistant with permission-aware tools |
| `web-pwa` | installable app with an offline page |
| `web-tenancy` | organisations and per-organisation data |
| `web-public-site` | public pages, SEO, sitemap, robots, llms.txt, cookie notice |

## Work on this repo

```bash
cd templates/nuxt-base
npm install
docker compose up -d db
npm run check          # lint + typecheck + unit tests
npm run test:api       # builds and runs API/realtime tests against <db>_test
```

Skill scripts have their own tests (all plugins):

```bash
node --test skills/*/scripts/*.test.mjs plugins/*/skills/*/scripts/*.test.mjs
```
See `templates/nuxt-base/README.md` for running the template.

## License

MIT. See [LICENSE](LICENSE).
