# Typography

## Families

- At most two families, three with a monospace (`check` warns above three).
- `font-heading` for titles, `font-sans` for text, `font-mono` for code and figures in tables.
  When titles and text share a family, `font-heading` is `var(--font-sans)`.
- Web fonts come from Google Fonts by CDN: a theme lists its font links, and the head block of
  every mock loads them. A system stack (`ui-sans-serif, system-ui, sans-serif`) needs nothing.
- `theme fonts --search "editorial"` lists 74 tested pairs with their mood and best uses; the
  characteristics sets in `data/styles.json` each point at one.

## Scale

A base size (14–18px; 16px for most apps, 14–15px for dense back offices) times a ratio per step:
1.125 or 1.2 for apps, 1.25–1.333 for sites and editorial. "Afinar" › Tipografia writes
`text-xs` … `text-4xl` from those two numbers.

## Text

- Body line length 60–75 characters (`max-w-prose`); line height 1.5–1.7 for body,
  1.1–1.3 for titles.
- Letter spacing: slightly negative on large titles (`tracking-tight`), normal on text, a
  little positive on small caps and labels (`tracking-wide`, uppercase).
- Weights: 400 text, 500–600 labels and buttons, 600–700 titles. Not more than three weights.
- Numbers in tables and KPIs: `tabular-nums`.

## Pairing

Contrast one property, keep the rest: serif titles with sans text (editorial, classic), a
geometric sans with a humanist sans (startup), one family in several weights (neutral, SaaS).
Avoid two display faces together, and decorative or script faces for text.
