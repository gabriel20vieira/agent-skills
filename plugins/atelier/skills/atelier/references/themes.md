# Themes in mocks

Themes are their own axis, independent of variants: variants are ways to build the thing,
themes are how it looks. Every theme applies to every variant, and a mock can also be only about
themes (a specimen).

## What a theme is

A theme is a pair:

- **Characteristics** (`style`): fonts, letter spacing, corners, shadows, spacing, motion and
  layout (navigation side or top, density, content width, alignment). No colours.
- **Colours** (`colors`): the colour roles (`background`, `primary`, `muted-foreground`...),
  light and, when there is one, dark. Nothing else.

The mock always shows one of each, and the pair in use is the theme. Its name in the bar is a
theme's own name when both parts come from it ("Terra"), otherwise "Editorial + Claude".

Where each comes from:

| | Characteristics | Colours | Whole themes |
|---|---|---|---|
| Project themes (`_kit/themes.json`) | yes | yes | yes |
| Presets (`data/presets.json`, 42) | fonts and corners | yes | yes |
| Kit sets (`data/styles.json`, 16) | yes | | |
| Palettes (`data/palettes.json`, 194) | | yes | |

Ids: `theme:<name>`, `preset:<id>`, `style:<id>`, `palette:<id>`.

## In the bar

`Características ‹ Editorial ˅ ›  ·  Cores ‹ Claude ˅ ›  ·  = Tema: Editorial + Claude ˅`

- ‹ › steps through one part; the middle opens its list (search, groups, ↑ ↓, "Só AA" for
  colours, with the number of failing contrast pairs on each row).
- "= Tema" opens the whole themes: picking one sets both parts.
- Claro/Escuro appears when the colours have a dark set (palettes get one generated from their
  primary). Only the frame turns dark; the page and the bar stay white.
- "Reduzir movimento" shows the mock as a user with `prefers-reduced-motion` sees it.
- "Afinar" edits the theme live: colours in OKLCH with contrast, typography, shape, motion and
  layout. "Guardar como tema" saves the pair and the edits as a new project theme; "Guardar
  <name>" appears when the pair is exactly a project theme.

The choice is recorded with the variant: `choice <slug>` prints
`{"theme":"oceano","mode":"light","picks":{"style":"style:editorial","colors":"palette:fintech"}}`.
Set it from the chat with `choice <slug> --style style:editorial --colors palette:fintech`
(`none` goes back to the theme's own part; `--theme name` picks a project theme).

## Commands

```
node "$MOCK" theme list                               # project themes
node "$MOCK" theme new oceano --preset ocean-breeze   # from a preset (presets list them)
node "$MOCK" theme new marca --brand "#e11d48"        # generated from a brand colour, AA checked
node "$MOCK" theme new fintech --palette fintech      # from a palette (palettes list them)
node "$MOCK" theme new copia --from-theme atual       # a copy to change
node "$MOCK" theme presets|palettes|fonts --search "calm health"
node "$MOCK" theme palette --brand "#2563eb"          # the 50-950 scale of a colour
node "$MOCK" theme contrast oceano                    # every text/surface pair, AA and AAA
node "$MOCK" theme apply oceano                       # make it the base (_kit/theme.css)
node "$MOCK" theme export oceano --format web-theme   # for the app (also css, tokens)
```

`atual` is the project's own theme (from `--from-css` / `--from-tokens`). Theme files live in
`_kit/themes/<name>.css`, scoped to the frame (`[data-mock-theme="name"]` and its `.dark`).

## Mocks with themes

- Variants and themes: `new <slug> --title "..." --variants A,B --themes "atual,oceano"`
  (`"*"` for every project theme). The user compares each variant in each theme.
- Only themes (a specimen): `new <slug> --title "..." --themes "*"` with no variants writes a
  sample app page (navigation, KPIs, buttons, form, chart, table, empty state, modal, toasts,
  typography) that uses tokens only and follows the layout.
- Screenshots: `shots <slug> --themes "atual,oceano" --mode dark`, or a pair with
  `--style style:editorial --colors palette:fintech`.

## Writing mocks that follow the theme

Everything visual comes from tokens, or switching theme changes nothing:

- colours: `bg-primary`, `text-muted-foreground`, `border-border`, `bg-chart-1`; never
  `bg-blue-600` or `#hex` (`check` warns; `check --strict` fails);
- fonts: `font-heading` for titles, `font-sans` for text, `font-mono` for code;
- corners and shadows: `rounded-(--radius)`, `rounded-lg`, `shadow-sm`, `shadow-md`;
- motion: `duration-(--motion-fast)`, `ease-out`, `animate-fade-in`, `animate-slide-up`;
  never `duration-300` or `ease-[...]` (`check` warns);
- layout: read `mock.layout` (`nav`, `density`, `content`, `align`) for the navigation position,
  content width and alignment (`references/layout.md`).

See `references/tokens.md` for the full list, and `references/design-brief.md` to choose a look.
