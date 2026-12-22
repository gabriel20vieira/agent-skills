# Phase: blueprint, approval and check

The blueprint ("planta") is the whole change in one JSON model, drawn in the browser: the data
(tables and columns), the backend flows, the API, and the code (files with their symbols:
functions, classes, interfaces, traits...). The user keeps, changes or removes each piece and sees
what else goes with it. The approved blueprint is what gets built.

```
ATELIER="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/atelier.mjs"
```

## 1. Create

0. **The project's profile.** `<mocks>/project.json` says how the project is built: adapter,
   package manager and `install`, `checks`, schema files and dialect, logic folders, tenant scope
   (`tenant`: table, column, route parameter, guards), permissions (file, guard, roles),
   encrypted column types and the backup list, migrations (`push+sql`, `sql`, `drizzle-kit`,
   `push`, `none`), components (folder, prefix such as `App`, `ui` folder), ports and rules.
   `init` writes it from what it detects (and adds `mocks` and `app` to `.claude/launch.json`);
   `node "$ATELIER" project detect` prints it, `project write` fills in what is missing and keeps
   what is written. Read it, fix what detection got wrong, and ask the user once for what stays
   empty. What is written wins over detection.
1. Read the current state first. `node "$ATELIER" plan current` prints it in the model's shape
   through the profile's adapter: `nuxt-drizzle` for any Nuxt + Drizzle project (tables with
   their tenant `scope`, `encrypted` columns and unique indexes, `server/api` routes with the
   `permission` and `scope` each handler checks, logic files as services, resources and roles,
   migrations, exported symbols) and `web-foundation`, the same with the template's folders and
   its `realtime.publish` events. Otherwise read the code the change touches.
2. `node "$ATELIER" plan new <slug> --title "..." [--mock <mock-slug>]` writes `<slug>.plan.json`,
   `<slug>.plan.html` and its entry in `mocks.json`. With `--mock`, the mock's options become the
   features, each linked to its option (`mockOption`).
3. Write the model (below). Mark what exists as `same`, and only list what the change touches or
   needs to explain.
4. `node "$ATELIER" plan check <slug>` until it has no problems; read the warnings. It also runs
   the project's rules (section 4) on the blueprint.
5. `node "$ATELIER" plan diff <slug>`: what the blueprint says exists must exist, and what it
   marks new must not; and the rules against the code (a migration that is already applied).
6. Open `<slug>.plan.html` through `node "$ATELIER" serve`, check every tab (Permissions shows
   when the blueprint has roles or permissions) in the browser
   (`references/mock-checklist.md`: no console errors, diagrams drawn), then send the link, the
   screenshots and a numbered summary of the decisions in your message.

## 2. The model

```json
{
    "title": "Checkout",
    "summary": "One or two lines on the change.",
    "mock": "checkout",
    "features": [{ "id": "cupoes", "label": "Cupões", "mockOption": "Cupões" }],
    "screens": [{ "id": "checkout", "label": "Checkout", "mock": "checkout", "status": "change" }],
    "tables": [{
        "id": "coupons", "status": "new", "feature": "cupoes", "scope": "tenant", "backup": true,
        "columns": [
            { "name": "id", "type": "int", "pk": true },
            { "name": "empresa_id", "type": "int", "ref": "empresas.id" },
            { "name": "code", "type": "varchar(40)" },
            { "name": "owner_nif", "type": "varchar(255)", "encrypted": true, "lookup": "owner_nif_hash" },
            { "name": "owner_nif_hash", "type": "char(64)" },
            { "name": "order_id", "type": "int", "ref": "orders.id" }
        ],
        "indexes": ["coupons_empresa_code_uq"]
    }],
    "endpoints": [{
        "id": "POST /api/empresas/:empresaId/orders/:id/coupon", "status": "new", "feature": "cupoes",
        "permission": "orders:update", "scope": "tenant", "body": "{ code }", "returns": "Order",
        "errors": ["404 coupon.not_found"], "uses": ["service:coupons.apply"]
    }],
    "roles": [{ "id": "admin" }, { "id": "operador", "doc": "Sells, cannot see costs." }],
    "permissions": [{ "role": "operador", "resource": "coupons", "actions": ["read"], "status": "new", "feature": "cupoes" }],
    "migrations": [{
        "id": "004_coupons", "file": "server/db/migrations/004_coupons.sql", "status": "new",
        "feature": "cupoes", "for": ["table:coupons"], "sql": "CREATE TABLE coupons (...)"
    }],
    "services": [{ "id": "coupons.apply", "status": "new", "feature": "cupoes", "uses": ["table:coupons", "event:orders.updated"] }],
    "events": [{ "id": "orders.updated", "topic": "orders:<id>", "status": "same" }],
    "jobs": [{ "id": "coupons.expire", "schedule": "daily 03:00", "uses": ["table:coupons"] }],
    "flows": [{ "id": "aplicar-cupao", "label": "Aplicar cupão", "feature": "cupoes", "steps": [] }],
    "files": [{
        "path": "server/services/coupons.ts", "action": "create", "feature": "cupoes",
        "symbols": [{
            "name": "applyCoupon", "kind": "function",
            "signature": "applyCoupon(orderId: number, code: string, ctx: ServiceContext): Promise<Order>",
            "doc": "Validates the code and applies the discount.",
            "steps": ["Find the coupon by code", "Check it is active", "Update the order", "Publish orders.updated"],
            "throws": ["404 coupon.not_found"],
            "calls": ["findCoupon", "discountFor"], "types": ["Order"],
            "for": ["service:coupons.apply"]
        }]
    }]
}
```

- **Ids.** Every piece is `type:id` in decisions and links: `feature:cupoes`, `table:coupons`,
  `column:coupons.code`, `endpoint:POST /api/orders/:id/coupon`, `service:coupons.apply`,
  `event:orders.updated`, `job:coupons.expire`, `flow:aplicar-cupao`, `file:<path>`,
  `symbol:<Name>` and `symbol:<Parent>.<member>`. Symbol names are unique in a blueprint.
- **status** (`new`, `change`, `remove`, `same`; default `same`): what the change does to it.
  Columns of a new table are new; a file's `action` (`create`, `change`, `delete`) gives its
  status, and its symbols follow it unless they say otherwise.
- **feature**: the piece exists for that feature. Removing the feature removes it.
- **uses** (endpoints, services, jobs): what it needs. It falls when one of them falls.
- **scope** (tables, endpoints): `tenant` when the rows or the route belong to one tenant (the
  profile's `tenant`: the table has its column, the route has its parameter and checks its guard).
- **Columns**: `encrypted` for a column stored encrypted (its value cannot be summed, sorted or
  searched in SQL), `lookup` for the column with its hash when rows are found by it. A table with
  encrypted columns says `backup: true` when it must be in the backup list.
- **permission** (endpoints): `resource:action` of the matrix, the one the handler checks.
- **roles** and **permissions**: the matrix cells the change adds or changes (`role`,
  `resource`, `actions`, empty for none). Cells left out stay as they are in the code. Ids:
  `role:<id>`, `permission:<role>.<resource>`. A cell falls with its role or its feature.
- **states** (tables): the values of a column and how one becomes another, drawn as a state
  diagram in Data: `{ "column": "status", "values": ["planned", "in_progress", "completed",
  "cancelled"], "initial": "planned", "final": ["completed", "cancelled"], "transitions": [{
  "from": "planned", "to": "in_progress", "by": "endpoint:PATCH /api/obras/:id/status" }, {
  "from": "*", "to": "cancelled", "label": "anular" }] }`. Id `state:<table>.<column>`; it falls
  with its column, and when the endpoint in `by` falls it is marked to adjust.
- **sequences**: numbering such as `{ "id": "venda", "format": "VD AAAA/NNNN", "table":
  "numeracao", "scope": "tenant", "reset": "yearly" }`. Id `sequence:<id>`; it falls with its table.
- **migrations**: one per schema change (`file`, `for`: the tables and columns it carries, and
  optionally `sql`). It falls when everything it is for falls. A migration that is already
  applied is never changed: add a new one. Id: `migration:<id>`, the file name without `.sql`.
- **Symbols**, in the file's language (by extension: `.ts`, `.vue`, `.php`, `.py`, `.rs`...).
  `kind` is what the language has: `interface`, `trait`, `protocol`, `class`, `struct`, `impl`,
  `type`, `enum` (with `case` members), `function`, `handler`, `component`, `composable`, `const`,
  and members `constructor`, `method`, `property`, `prop`, `emit`, `slot`. Write the `signature`
  in the language's own syntax (`public function __invoke(Order $order): Order`,
  `fn apply(&self, total: u32) -> u32`). Optional: `doc`, `steps`, `throws`, `visibility`,
  `extends`, `implements`, `members`.
  - `for`: the blueprint items it builds. It falls when all of them fall.
  - `calls` and `types`, `extends`, `implements`: other symbols it uses. When one falls, this one
    is marked to adjust, not removed. Names not in the blueprint show as external.
  - A file falls when all its symbols fall. A file without symbols lists `implements` (item ids)
    instead; give it a `skeleton` only when symbols cannot say it.
- **area** (files, optional): the build area. By default it comes from the path: `data`
  (schema, migrations), `api` (server, routes, controllers, actions), `ui` (pages, components,
  i18n), `shared` (the rest). The older names `dados` and `partilhado` still work.
- Flows: `references/flows.md`.

## 3. Decisions (approval)

On the page, every piece has Keep / Change (with a note) / Remove, with the impact shown before
the click (what falls with it, what needs adjusting, which mock options turn off). The decisions
are saved in `mocks.json` (`plans[].review`) while the page is served by `atelier.mjs serve`.

1. `node "$ATELIER" plan decisions <slug>` prints them, with what fell and what to adjust. Say
   them back in the chat in your own words. The user may also decide in the chat:
   `plan decisions <slug> --id <id> --action remove` (`keep`, `change --note "..."`, `none`).
   `plan impact <slug> --id <id>` says what a removal would take before it is made.
2. `node "$ATELIER" plan resolve <slug>` takes what was removed out of the model and lists the
   changes still to make. Edit the model for each change (and for each "adjust"), clear those
   decisions (`--action none`), run `plan check`, and reload the page.
   It also writes the user's removals and changes to the project's decision register
   (`docs/decisions/register.json`), except those on code symbols, files and migrations; say
   which ids it recorded. Deciding the same piece differently later supersedes the first.
3. Repeat until the user approves. Then `plan status <slug> --status aprovada`, and when there
   is a mock, its choice must agree with the features still standing (`choice <slug>`).

## 4. Project rules

The profile's `rules` are checked by `plan check` (on the blueprint), `plan diff` (before the
build) and `plan verify` (after it), and go into every brief. `init` turns on the ones the
project's code shows; edit them in `project.json`. Each rule may have `except` (path globs, such
as `/api/auth/**`); a rule with only `text` goes into the briefs and is checked by reading.

| Rule | Checks |
|---|---|
| `endpoint-permission` | a new or changed endpoint has `permission`; in the code it checks that one; its resource is in the matrix |
| `tenant-scope` | an endpoint under the tenant parameter and a table with the tenant column have `scope: "tenant"`; in the code the handler checks the guard |
| `encrypted-in-backup` | a table with new encrypted columns has `backup: true` and is in the backup list; an encrypted column without `lookup` is a warning |
| `migration-for-schema` | every new, changed or removed table and column has a migration; an applied one is never edited |
| `unique-per-tenant` | a unique column of a tenant table is a warning: make the index unique with the tenant column |

## 5. Build and check

- `node "$ATELIER" plan briefs <slug>` prints one brief body per area: what it builds, its files
  with every symbol, signature and step, and the user's notes. With more than one area, run the
  crew (`references/crew.md`) with these as the briefs' task; with one, build it here.
- **Phase by phase**, when the blueprint is more than one PR (the slice plugin's plan,
  `docs/slices/`, made with `slice.mjs new <slug> --from-plan <slug>`). Each phase lists the
  blueprint ids it builds in `items`; what hangs from them follows (a feature's pieces, a table's
  columns, the migrations, symbols and files that build them).
  1. `node "$ATELIER" plan phases <slug>` shows each phase's pieces and refuses a cut that leaves
     a piece out, builds one before what it needs, or shares a migration between phases.
  2. `plan briefs <slug> --phase F2` gives the briefs of that phase only, with its goal, "done
     when" and tasks. A file written in two phases is created in the first, changed in the next.
  3. Build it (crew or this session), then `plan verify <slug> --phase F2`: only what that phase
     and the ones before it build is expected; pieces of later phases already there are a warning.
  4. Move the phase in the slice plan (`slice.mjs move`): its tasks to `done`, the phase to
     `review`, and to `done` once its PR is merged. Then the next phase.

  `--slices <slug>` names the plan when several come from the same blueprint.
- During the build the blueprint is the specification. If something has to change, change the
  blueprint first (and tell the user), then the code.
- `node "$ATELIER" plan verify <slug>` after the merge: what the blueprint expects and is missing,
  what should be gone and is still there, and the rules against the code. With no adapter, the checker verifies by reading
  (mode `verify`, with the blueprint as the source). Fix until it passes, then,
  after the last phase when built in phases, `plan status <slug> --status implementada` (and the mock's `status`).
