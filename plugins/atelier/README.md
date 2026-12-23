# atelier

See a change whole before building it, decide it piece by piece, then build exactly that. One
plugin, one skill (`atelier`), in phases: brief, screens (mocks), theme, blueprint, approval,
build and check. Claude uses only the phases a task needs.

## The blueprint

A blueprint ("planta") is the whole change as one JSON model, drawn in the browser
(`<slug>.plan.html`):

- **Map:** screens and jobs, API, services, data and events, with the links between them.
- **Data:** the ER diagram as it will be, and every table with its new and removed columns.
- **Flows:** one sequence diagram per backend path, error branches included.
- **API:** endpoints with permission, body, response and errors.
- **Code:** every file to create or change, with its symbols in the file's language:
  functions, classes, interfaces, traits, enums, components, with members, signatures, steps,
  what each one calls and who calls it.
- **Decisions:** every piece can be kept, changed (with a note) or removed. Before a removal
  the page shows what falls with it, what needs adjusting and which mock options turn off.
  Decisions are saved in `mocks.json`; Claude reads them with `plan decisions`.

The approved blueprint is the build's specification: `plan briefs` turns it into one brief
per area for the crew, and `plan verify` checks the code against it after the merge. Each
project gets a profile (`docs/mocks/project.json`, written by `init`, yours to edit): package
manager and checks, schema, tenant scope, permissions, encrypted columns, migrations and
components. Through it the `nuxt-drizzle` adapter reads any Nuxt + Drizzle project (tables with
tenant scope and encrypted columns, routes with the permission and scope each handler checks,
logic files, migrations, exported symbols), and the web-foundation template is one profile of
it, with its realtime events, so `plan diff` and `plan verify` compare with the real code.
The blueprint also holds tenant scope, encrypted columns, migrations and the role × resource
permission matrix (its own tab), and the profile's rules (every endpoint checks a permission,
tenant routes and tables are scoped, encrypted tables are in the backup, every schema change has
a migration) are checked by `plan check`, `plan diff` and `plan verify` and go into the briefs.
State machines of a column are drawn as state diagrams, numbering formats are listed, mock
components named like the project's (`AppTable`) point the `ui` brief at the project's file, and
`theme export` writes the project's own token names (`theme.map`).

## With refine and slice

- What you decide on a mock or a blueprint goes to the project's decision register
  (`docs/decisions/register.json`), the one `refine` uses, so a later request that goes against it
  is caught (`atelier.mjs recall`, `decide`).
- A blueprint cut by `slice` is built one phase at a time: `plan phases` checks that every piece
  has a phase and nothing is built before what it needs, `plan briefs --phase F2` and
  `plan verify --phase F2` work on that phase only.

## Mocks and themes

- **One HTML file per mock, no build.** Vue 3, Tailwind v4 and Lucide icons by CDN, with
  versions pinned in one place (`_kit/versions.json`).
- **Always white, in your project's style.** Colours, fonts and radii come from your web theme
  (`--from-css`) or your app's tokens (`--from-tokens`).
- **Always interactive.** The bar's first row shows desktop, tablet and mobile with "State" (the
  simulated state as a searchable, collapsible JSON tree) and "Reset"; the second row shows
  variants A/B/C with the selected variant's options next to it (A with X and Y, B with Y and Z,
  each with its own on/off state), and "Where": where each option acts, with "Go" to get there. Modals and toasts. `check` fails on a mock with nothing to click.
- **Responsive.** The frame is a container: mocks use container variants (`@3xl:`), so the
  layout follows the chosen device. `check` warns about viewport breakpoints.
- **The choice is recorded.** What is selected in the bar is saved in `mocks.json`; the user
  can also say it in the chat. `choice <slug>` reads or sets it.
- **A component library that grows.** Reusable pieces become components in
  `_kit/components/`, registered in `components.json` with where they are used.
- **Themes, tried live.** A theme is a pair: characteristics (fonts, corners, shadows, spacing,
  motion, layout) and colours (light and dark). The bar steps through each part on its own (16
  characteristics sets, 42 presets, 194 palettes, 74 font pairs) or picks a whole theme; "Afinar"
  tunes it and "Guardar como tema" saves it. Only the frame takes the theme. A specimen page
  (`new <slug> --themes "*"`) shows a look on a full sample screen; `theme export` hands it to
  the app.
- **Assistants that propose changes.** A chat whose suggestions the user accepts starts from an
  agreed design (`references/assistant.md`): the proposals are in a side panel that opens and
  closes, never cards inside the messages, and the assistant corrects a waiting one in place.
- **Small changes, inline.** One button, badge, empty state or label with 2 to 4 alternatives
  needs no page: Claude draws them side by side in the chat, in your project's tokens, and asks
  one clickable question. Nothing is written under `docs/mocks/`.
- **Screenshots.** `shots` captures every variant on desktop, tablet and mobile with your
  Chrome or Edge, headless.

## The crew

For a build with more than one area (or any big task that splits, including analysing a large
body of code or docs), a crew of subagents, each role on the model suited to it. The chat you are talking to is
the coordinator, on the model you chose; for a large run it may recommend a stronger one
once, never switch it:

| Role | Agent | Default model | Function |
|---|---|---|---|
| coordinator | this chat | the one you chose | understand, decompose, decide what runs in parallel, brief, review, commit accepted work, merge, verdict |
| developer | `atelier:developer` | Sonnet | one concrete task: code (with tests when the project has them), or one slice of a corpus read and reported with citations |
| checker | `atelier:checker` | Haiku | runs checks, locates code, confirms claims against sources |
| scribe | `atelier:scribe` | Opus | writes every decision and the run log to `docs/*.md`; creates `CLAUDE.md` if missing |

In `code` mode each area works in its own git worktree and branch (`crew/<runId>/<area>`),
merged into `crew/<runId>/run`; the crew never pushes, opens PRs or merges into your branch.
Models and limits are `crew.models` and `crew.limits` in the project's `docs/settings.md`;
merged branches are deleted according to `git.deleteMergedBranches`. Claude Code caps
concurrent subagents at 20 (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`); the crew nests two
levels (developer, then its checker).

## Install

Paste this in a Claude Code session:

```text
Install the atelier plugin: `claude plugin marketplace add gabriel20vieira/agent-skills`
(skip if gv-agent-skills is already there), then
`claude plugin install atelier@gv-agent-skills`. If mock-kit or dev-crew from gv-agent-skills
are installed, uninstall them first. Show me `claude plugin list` at the end.
```

Or by hand:

```bash
claude plugin marketplace add gabriel20vieira/agent-skills
claude plugin install atelier@gv-agent-skills
```

Then `/reload-plugins` (or a new session). In a project, start with "use the atelier on this
project": `init` writes the kit and the project profile (`docs/mocks/project.json`); review
what it detected before the first blueprint.

Coming from `mock-kit` or `dev-crew`: uninstall them (`claude plugin uninstall mock-kit@gv-agent-skills`,
`claude plugin uninstall dev-crew@gv-agent-skills`) and install `atelier`. Existing `docs/mocks/`
folders keep working; run `atelier.mjs init --update-shell` once to get the new shell files
(the blueprint page). The agents are now `atelier:*`.

The skill loads by itself before large features. In a project it creates:

```
docs/mocks/
  index.html          mocks with thumbnails in two tabs: Propostas (active) and Implementadas (implemented or archived)
  mocks.json          lang; each mock (file, title, date, status, decisions, variants, options, choice); each blueprint (file, model, status, review)
  _kit/               kit.js, plan.js, plan-page.js, versions.json, theme.css, components.json, components/, shell/
  _shots/             screenshots
  <slug>.html         one mock
  <slug>.plan.json    one blueprint's model (written by Claude)
  <slug>.plan.html    its page
```

Script, from the project root:

```bash
node <plugin>/skills/atelier/scripts/atelier.mjs init --from-css app/assets/css/main.css
node <plugin>/skills/atelier/scripts/atelier.mjs component OrderList --desc "Orders with actions"
node <plugin>/skills/atelier/scripts/atelier.mjs new checkout --title "Checkout" --variants A,B --options "A:Coupons,Gift wrap;B:Gift wrap,Express"
node <plugin>/skills/atelier/scripts/atelier.mjs index      # head blocks, index.html, component use
node <plugin>/skills/atelier/scripts/atelier.mjs check      # exit 1 on problems
node <plugin>/skills/atelier/scripts/atelier.mjs serve      # http://127.0.0.1:8765/ lists every mock
node <plugin>/skills/atelier/scripts/atelier.mjs choice checkout                         # what to implement
node <plugin>/skills/atelier/scripts/atelier.mjs choice checkout --variant B --options "Express"
node <plugin>/skills/atelier/scripts/atelier.mjs shots checkout
node <plugin>/skills/atelier/scripts/atelier.mjs shots checkout --variants B --options "Express"
node <plugin>/skills/atelier/scripts/atelier.mjs theme presets --search "calm"
node <plugin>/skills/atelier/scripts/atelier.mjs theme new oceano --brand "#0e7490"
node <plugin>/skills/atelier/scripts/atelier.mjs new amostra --title "Amostra" --themes "*"
node <plugin>/skills/atelier/scripts/atelier.mjs theme export oceano --format web-theme
node <plugin>/skills/atelier/scripts/atelier.mjs status checkout aprovada    # proposta > aprovada > implementada | arquivada
node <plugin>/skills/atelier/scripts/atelier.mjs project detect               # the project's profile (project write saves it)
node <plugin>/skills/atelier/scripts/atelier.mjs plan current                 # the project's state, through the profile's adapter
node <plugin>/skills/atelier/scripts/atelier.mjs plan new checkout --title "Checkout" --mock checkout
node <plugin>/skills/atelier/scripts/atelier.mjs plan check checkout
node <plugin>/skills/atelier/scripts/atelier.mjs plan diff checkout
node <plugin>/skills/atelier/scripts/atelier.mjs plan decisions checkout      # what the user decided on the page
node <plugin>/skills/atelier/scripts/atelier.mjs plan impact checkout --id table:coupons
node <plugin>/skills/atelier/scripts/atelier.mjs plan resolve checkout        # apply the removals to the model
node <plugin>/skills/atelier/scripts/atelier.mjs plan briefs checkout         # one brief per build area
node <plugin>/skills/atelier/scripts/atelier.mjs plan verify checkout         # the code against the blueprint
node <plugin>/skills/atelier/scripts/worktrees.mjs base                       # where a run starts (integration branch, base branch or current)
node <plugin>/skills/atelier/scripts/worktrees.mjs start <runId> <area...> --from <branch> --env .env   # the crew's worktrees, with the profile's install (merge, cleanup, finish)
```

Shell components: `MockBar`, `MockFrame`, `MockVariant`, `MockOption`, `MockToast`, `MockModal`, `MockJson`,
`MockStepper`, `MockIcon`, `MockAspectPanel`, `MockThemePanel`. Mock texts are pt-PT by default (`init --lang en-US`
for English). The decisions are written in Claude's message, not in the mock. Set `MOCK_KIT_BROWSER` if your Chrome, Edge or Chromium is not in the usual place.

Design: `docs/superpowers/specs/2026-12-10-atelier-design.md`, building on
`2026-11-13-mock-kit-design.md`, `2026-12-04-mock-kit-temas-design.md` (themes) and
`2026-10-17-dev-crew-design.md` (the crew).

Theme data (presets, palettes, font pairs) comes from tweakcn (Apache-2.0) and ui-ux-pro-max
(MIT): see `skills/atelier/assets/kit/data/NOTICE.md`.

## License

MIT. See [LICENSE](LICENSE).
