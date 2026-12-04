---
name: theme-lab
description: Use when the user wants to try, compare, create or change a visual theme (colours, fonts, corners, spacing, shadows, motion, layout, dark mode) - quickly, live in the browser, before or apart from a feature - or when a project has no theme yet. Builds candidate themes from presets, palettes, font pairs or a brand colour, shows them on a sample page or on existing mocks with mock-kit, lets the user mix characteristics and colours and tune them, and exports the chosen theme for the app.
---

# Theme lab

Try looks fast and decide with the user in the browser. This skill drives mock-kit's theme
tools; mocks, the bar and the server are mock-kit's. Speak to the user in their language.

```
MOCK="${CLAUDE_PLUGIN_ROOT}/skills/mock-kit/scripts/mock-kit.mjs"
REF="${CLAUDE_PLUGIN_ROOT}/skills/mock-kit/references"
```

A theme is a pair: **characteristics** (fonts, letter spacing, corners, shadows, spacing,
motion, layout) and **colours** (light and dark). The user can switch either part on its own,
or pick a whole theme. Details: `$REF/themes.md`.

## Flow

1. **Kit.** If the mocks folder (`docs/mocks/`) has no `_kit/`, `node "$MOCK" init`, with
   `--from-css` or `--from-tokens` when the project already has a theme (`$REF/theme.md`). It
   becomes the theme `atual`.
2. **Brief.** Product, audience, mood in three words, constraints (brand colour, fonts,
   accessibility, dark use), density. Take what the chat and the project already say; ask only
   what is missing (`$REF/design-brief.md`).
3. **Candidates.** Two to four distinct looks, each with a reason. Search the data:
   `theme presets --search "..."`, `theme palettes --search "..."`, `theme fonts --search "..."`.
   Make them project themes:
   - `theme new <name> --preset <id>` (a whole preset);
   - `theme new <name> --brand "#hex"` (generated from a colour, AA checked);
   - `theme new <name> --palette <id>`; `theme new <name> --from-theme atual` (a copy to change).
   The kit's characteristics sets (Editorial, Corporativo, Calmo, Denso de dados...) are in the
   bar's "Características" list and can be paired with any colours there.
4. **Show.** A specimen when the look is the question:
   `node "$MOCK" new <slug> --title "..." --themes "*"` (a sample app page that uses tokens only).
   For a feature mock, add `--themes "atual,<a>,<b>"` so every variant is seen in each theme.
   Then `node "$MOCK" index`, `node "$MOCK" check`, and serve it (`.claude/launch.json` entry
   from `serve`, or `node "$MOCK" serve` in the background).
5. **Verify** in the browser: each theme in light and dark, "Reduzir movimento", a modal open
   while switching, no console errors. `theme contrast <name>` for every candidate; fix
   failures before showing them (`$REF/color.md`).
6. **Screenshots.** `node "$MOCK" shots <slug> --themes "atual,<a>,<b>"` (and `--mode dark`);
   look at them, then send them with the link.
7. **Present:** each candidate with its reason, its characteristics and colours, contrast, and
   your recommendation. Tell the user how to explore: ‹ › on Características and Cores, the
   "= Tema" list for whole themes, Claro/Escuro, "Afinar" to tune and "Guardar como tema".
8. **Iterate** until the user picks. Read the choice with `node "$MOCK" choice <slug>` (theme,
   mode and the picked characteristics and colours) and say it in the chat before acting. When
   the pick is a mix not yet saved, save it: "Guardar como tema" in the bar, or
   `theme new <name> --from-theme <base>` and adjust.
9. **Hand over.** `theme apply <name>` makes it the base of every mock. For the app:
   `theme export <name> --format web-theme` (web-foundation projects: then follow the
   `web-theme` skill), `--format css` (custom properties), or `--format tokens` (mobile apps).

## Rules

- Mock pages are always white; only the frame takes the theme and its dark mode.
- Every text/surface pair at least AA (4.5:1) unless the user accepts a failure knowingly.
- At most two font families plus a mono (`$REF/typography.md`); motion by tokens, short, and
  off when reduced (`$REF/motion.md`).
- Mocks use token classes only (`$REF/tokens.md`); `check --strict` before presenting.
- Presets and palettes come from tweakcn (Apache-2.0) and ui-ux-pro-max (MIT); keep
  `assets/kit/data/NOTICE.md` with them.
