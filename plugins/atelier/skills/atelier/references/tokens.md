# Tokens

Every theme sets the same tokens. Mocks and components use them through Tailwind classes, so a
theme change reaches everything. Missing tokens fall back to neutral defaults.

## Colours (the "colors" part)

| Token | Class | Use |
|---|---|---|
| `background` / `foreground` | `bg-background` / `text-foreground` | page surface and its text |
| `card` / `card-foreground` | `bg-card` / `text-card-foreground` | cards, panels |
| `popover` / `popover-foreground` | `bg-popover` | modals, menus, popovers |
| `primary` / `primary-foreground` | `bg-primary text-primary-foreground` | main actions, selection |
| `secondary` / `secondary-foreground` | `bg-secondary` | secondary actions |
| `muted` / `muted-foreground` | `bg-muted`, `text-muted-foreground` | quiet surfaces, secondary text |
| `accent` / `accent-foreground` | `bg-accent` | hover, active navigation |
| `destructive` / `destructive-foreground` | `bg-destructive` | delete, errors |
| `success`, `warning` | `text-success`, `bg-warning/15` | states |
| `border`, `input`, `ring` | `border-border`, `border-input`, `ring-ring` | lines, fields, focus |
| `chart-1` … `chart-5` | `bg-chart-1`, `fill-chart-2` | data series |

Opacity works on any of them: `bg-success/15`, `bg-black/40` for overlays.

## Characteristics (the "style" part)

| Token | Class | Use |
|---|---|---|
| `font-sans`, `font-heading`, `font-mono` | `font-sans`, `font-heading`, `font-mono` | text, titles, code |
| `tracking-normal` | (the frame sets it) | letter spacing |
| `text-xs` … `text-4xl` | `text-sm`, `text-2xl` | type scale (when the theme sets one) |
| `radius` | `rounded-(--radius)`, `rounded-lg`, `rounded-md` | corners |
| `shadow-sm`, `shadow-md`, `shadow-lg` | `shadow-sm` … | elevation |
| `spacing` | every `p-`, `gap-`, `m-` | base step of the spacing scale (density) |
| `motion-fast`, `motion-normal`, `motion-slow`, `motion-overlay` | `duration-(--motion-fast)` | durations |
| `ease-out`, `ease-in`, `ease-in-out`, `ease-emphasized` | `ease-out` … | curves |

Animations: `animate-fade-in`, `animate-scale-in`, `animate-slide-up`, `animate-sheet-up`, and
`-out` versions. They use the motion tokens and stop when motion is reduced.

Layout is part of the characteristics too, but not a token: `mock.layout` in the mock
(`nav: side|top`, `density: compact|normal|comfortable`, `content: narrow|wide|full`,
`align: start|center`).

## What `check` looks for

- raw colours: `bg-blue-600`, `text-[#333]`, `style="color: #333"`;
- literal motion: `duration-300`, `ease-[cubic-bezier(...)]`, `delay-150`,
  `style="transition: 200ms"`;
- `@keyframes` with no `prefers-reduced-motion` rule;
- themes: missing files, contrast pairs below AA, more than three font families.

They are warnings; `check --strict` turns them into failures.
