# Phase: screens (mocks)

Read from the atelier skill when the phase needs screens. A single small piece with 2 to 4 alternatives (a button, a badge, an empty state) is shown inline in the chat instead (`references/inline.md`). Before building something large, show it first. The user gets a short summary with numbered
decisions and a mock they can click through, sees screenshots of it, and says yes before any
app code is written. Speak to the user in their language; mock texts follow `mocks.json`
(`lang`, pt-PT by default).

```
MOCK="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/atelier.mjs"
```

Every mock is one HTML file in the project's mocks folder (`docs/mocks/` unless `--dir` says
otherwise), with Vue 3, Tailwind v4 and Lucide icons by CDN, opened through a local server. It
reuses the project's component library in `_kit/components/` and the shell in `_kit/shell/`.
Versions live in `_kit/versions.json`; the project's theme in `_kit/theme.css`, other themes in
`_kit/themes/`.

## Flow

1. **Summary first.** A few lines on what will be built, and the decisions as a numbered list
   (Decision 1, 2, 3...). No app code yet. The decisions, variants and options are written in
   your message, never inside the mock.
2. **Kit.** If the mocks folder has no `_kit/`, run `node "$MOCK" init`. When the project has a
   theme, use it (`references/theme.md`): web CSS with `--from-css <file>`, an app's theme as a
   tokens JSON with `--from-tokens <file>`. The page and the bar are always white; the frame
   takes colours, fonts, radii and motion from the theme. After a plugin update, `init --update-shell` refreshes `kit.js` and
   the shell (and removes shell files no longer shipped); components and versions stay.
3. **Reuse before writing.** Read `_kit/components.json`. Use what exists. Anything new that
   another mock could use (a list with actions, a stepped form, a status card, the project's
   navigation bar) becomes a component: `node "$MOCK" component <Name> --desc "..."`, then
   write it (`references/components.md`). Never paste a reusable block straight into a mock.
   When the project has its own component for it, give the mock component the same name
   (`node "$MOCK" project components` lists them, e.g. `AppTable`): the index links it to the
   project's file and the `ui` brief says to use that file, not to build a new one. A new
   component takes the project's prefix (`components.prefix` in `project.json`).
4. **Write the mock.** `node "$MOCK" new <slug> --title "..." --variants A,B --options "A:X,Y;B:Y,Z"`
   (`--decisions "a|b|c"` keeps them in `mocks.json` for the record), then replace the
   placeholder content:
   - realistic data in the project's language (names, amounts, dates, states);
   - an AI assistant that proposes changes: start from the agreed design in
     `references/assistant.md` (proposals in a side panel that opens and closes), do not invent one;
   - simulated state in `state: () => ({ ... })`, so "Reset" restores it;
   - every interaction clickable: buttons, filters, forms, tabs, confirmations, empty and error
     states. A mock that cannot be clicked is not a mock (`check` fails without interactions);
   - variants (A, B, C...) when there is a choice of approach, and per-variant options (X, Y,
     Z...) for independent pieces that can be built or left out (`references/variants.md`):
     whether to add them depends on what the user asked, case by case. Every option says
     where it acts (`where: "Page > Section > Element"`) and, when that is not the first
     screen, how to get there (`go`), so the bar's "Onde" panel can take the user to it;
   - layout and responsive behaviour planned for each screen: the bar always offers desktop,
     tablet and mobile and the mock must be right on all three. The frame is a container, so
     use container variants (`@md:`, `@3xl:`, `@5xl:`), never viewport ones (`md:`), which
     follow the browser window instead of the chosen device (`references/layout.md`);
   - themes, when the look is part of the question (`references/themes.md`): `--themes
     "atual,oceano"` (or `"*"`) shows every variant in each theme. Write the mock with token
     classes only (`references/tokens.md`) or switching theme changes nothing.
5. **Index.** `node "$MOCK" index` (head blocks, `index.html`, which mock uses which component),
   then `node "$MOCK" check`.
6. **Verify in the browser.** Serve the folder: add the entry `serve` prints to
   `.claude/launch.json` and open it in the browser pane (or run `node "$MOCK" serve` in the
   background). The root `http://127.0.0.1:8765/` lists every mock in the folder; a mock is at
   `/<slug>.html`. Go through
   `references/mock-checklist.md`: main paths clicked, console without errors, desktop, tablet
   and mobile, every variant and option. Fix and repeat until it passes.
7. **Screenshots.** `node "$MOCK" shots <slug>` writes desktop, tablet and mobile shots of
   every variant to `_shots/`, with each variant's default options. For a specific
   combination: `shots <slug> --variants B --options "Y,Z"` (`--options ""` for none); with
   themes: `--themes "atual,oceano"`, `--mode dark`, or a pair with `--style` and `--colors`. Look at
   them, then show them to the user with the summary and the link: send the PNG files
   (SendUserFile when available) or show them inline. Always include screenshots when
   presenting a mock.
8. **Present** in your message: the summary, the numbered decisions, each variant and its
   options with pros and cons and your recommendation, the screenshots and the local link.
9. **Iterate** with the user until they say yes. Then `node "$MOCK" status <slug> aprovada`.
   After the feature is built, `node "$MOCK" status <slug> implementada`. A mock that is
   dropped or replaced: `status <slug> arquivada`.

Statuses: `proposta` > `aprovada` > `implementada` or `arquivada`. The index (`/`) has two
tabs: **Propostas**, the active ones (proposta and aprovada), and **Implementadas**, the closed
ones (implementada and arquivada; `/#implementadas` opens it).

## Choice: which variant and options to implement

The user can say in the chat which variant and options to build ("B with Y"). Record it:
`node "$MOCK" choice <slug> --variant B --options "Y"` (`--options ""` for none).

With themes, the choice also says which: `choice <slug> --theme oceano --mode dark`, or a pair
with `--style style:editorial --colors palette:fintech`.

When they do not say it, the choice is what is selected in the mock: the bar records every
change of variant, option or theme in `mocks.json` while the page is served. Read it with
`node "$MOCK" choice <slug>` (`{"variant":"B","options":["Y"],"source":"mock"}`; `"default"`
when nothing was ever selected: the first variant with its options). Before implementing, say
it in the chat, for example: "Vou implementar o que está selecionado na mock: variante B com
Y. Se preferires outra combinação, diz-me." Then build exactly that combination.

## Themes

A theme is a pair: characteristics (fonts, corners, shadows, motion, layout) and colours. Themes
are independent of variants. In the bar the user steps through characteristics and colours
separately, picks whole themes (the project's and 42 presets), switches dark mode and reduced
motion, and tunes the theme in "Afinar" (colours in OKLCH with contrast, typography, shape,
motion, layout) and saves it. To only compare looks, make a specimen: `new <slug> --title "..."
--themes "*"`. Commands, sources and the choice: `references/themes.md`; choosing a look:
`references/design-brief.md`; colour, type and motion rules: `references/color.md`,
`references/typography.md`, `references/motion.md`. To hand a theme to the app:
`theme export <name>`.

## Rules

- Never `alert()`, `confirm()` or `prompt()`: use `<mock-modal>` and `toast()`.
- Popups, modals, drawers, sheets and menus stay inside the frame, never over the whole page,
  so the bar stays usable while one is open: switch variant, option or screen and see the
  popup in each. `<mock-modal>` and `toast()` already do it. For your own: `absolute` inside
  the frame, or `<teleport defer to="[data-mock-layer]">` (the frame's layer); never `fixed`
  or `<teleport to="body">` (`check` warns).
- A mock is for deciding, not production code. When implementing, rewrite in the project's
  conventions; never copy mock code into the app.
- Mock texts in the project's language (`mocks.json` `lang`).
- Components follow the theme: use the token classes (`bg-primary`, `text-muted-foreground`,
  `border-border`, `rounded-lg`, `font-heading`, `duration-(--motion-fast)`, `animate-fade-in`),
  never raw colours or literal durations (`check` warns; `check --strict` fails), and read the
  project's UI guide (for example `docs/ui/`) when there is one.
- The page and the bar are always white. Dark mode exists only through themes, in the frame;
  never write a dark mode into a mock by hand.
- No decision list inside the mock: what the mock decides is written in your message.
- The simulated state is in the bar ("Estado", next to the screens: a JSON tree with search
  and collapsible objects and arrays); never add a state panel
  to the page.
- In HTML files, components are written in kebab-case with a closing tag
  (`<order-list></order-list>`), never self-closing.
- Cleaning up: a mock the user no longer wants in view is archived (`status <slug> arquivada`),
  which keeps the file and moves it out of Propostas into Implementadas. When the user asks to delete mocks,
  delete the files they named, then
  `node "$MOCK" index` so `mocks.json`, `index.html` and the components' use stay right.
  Components without use are kept and marked `unused`; delete one only when the user asks.
