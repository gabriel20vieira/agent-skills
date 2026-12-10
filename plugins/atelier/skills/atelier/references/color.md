# Colour

## Roles, not colours

A theme names roles (`primary`, `muted-foreground`, `destructive`...), and every role has its
pair: the text that sits on it (`primary-foreground` on `primary`). Pick the roles first, then
the values. See `references/tokens.md`.

## OKLCH

Write new colours in OKLCH: `oklch(L C H)`, lightness 0–1, chroma 0–~0.37, hue 0–360. Equal
steps of L look equally lighter, unlike HSL, so scales and dark sets come out even. The
"Afinar" panel edits colours this way (L, C, H sliders) and keeps them inside sRGB.

## Contrast

Text must reach WCAG AA: 4.5:1 for body text, 3:1 for large text (24px, or 19px bold) and for
icons and field borders. The pairs checked on every theme:

`foreground/background`, `card-foreground/card`, `popover-foreground/popover`,
`primary-foreground/primary`, `secondary-foreground/secondary`, `muted-foreground/background`,
`muted-foreground/muted`, `accent-foreground/accent`, `destructive-foreground/destructive`.

`theme contrast <name>` lists them; the bar's colour list shows how many fail on each scheme;
"Só AA" hides those. A preset or palette that fails can still be a starting point: fix the
pair in "Afinar" and save it as a theme.

## From a brand colour

`theme new <name> --brand "#hex"` (or "Gerar" in "Afinar") builds a whole scheme from one
colour: neutral surfaces tinted with its hue, `primary` adjusted until its text passes AA, a
matching dark set, and `chart-1..5` around the hue. `theme palette --brand "#hex"` prints the
50–950 scale.

## Dark mode

Only through themes: the colours part has a `dark` set, the bar shows Claro/Escuro, and only the
frame turns dark. Dark is not inverted light: surfaces around L 0.15–0.25, text around L 0.9,
`primary` a little lighter and less saturated than in light, borders at low contrast. Check the
contrast pairs again in dark.

## Choosing

- One accent colour does most of the work; `secondary` and `accent` stay quiet.
- Status colours mean status only (`destructive` is not decoration).
- Many palettes by product type: `theme palettes --search "health"`, or the colour list in the
  bar with its search.
- Charts: `chart-1..5` in order; never reuse `destructive` for a series.
