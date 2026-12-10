# Motion

Motion explains change: where something came from, what it became, that an action worked.
Everything else stays still.

## Tokens

| Token | Typical | Use |
|---|---|---|
| `motion-fast` | 100–150ms | hover, press, toggles, small feedback |
| `motion-normal` | 150–250ms | menus, tabs, cards, toasts |
| `motion-slow` | 250–400ms | page sections, large panels |
| `motion-overlay` | 200–300ms | modals, drawers, sheets |
| `ease-out` | | things entering |
| `ease-in` | | things leaving (shorter than entering) |
| `ease-in-out` | | things moving on screen |
| `ease-emphasized` | | one important entrance |

Profiles in `data/motion.json`: **Sóbrio** (dense daily apps), **Normal**, **Expressivo**
(consumer, marketing). Each characteristics set picks one; "Afinar" › Movimento changes the
profile, the durations and the curves, and "Repetir animações" replays the entrances.

## In mocks

```html
<button class="transition-colors duration-(--motion-fast) ease-out hover:bg-muted">...</button>
<div class="animate-slide-up">...</div>
<transition enter-active-class="animate-fade-in" leave-active-class="animate-fade-out">...</transition>
```

Never literal values (`duration-300`, `ease-[...]`, `style="transition: 200ms"`): `check`
warns, and the theme could not change them.

## Rules

- Animate `transform` and `opacity`; not `width`, `height`, `top` or `left`.
- Exits shorter than entrances; nothing longer than 400ms in an app.
- Lists: stagger at most 30–50ms per item, and only the first few.
- Nothing that loops or moves on its own, except progress and loading.
- Keyboard and repeated actions (typing, arrow keys, frequent toggles): no animation.
- Reduced motion: the kit turns animations and transitions off when the user asks
  (`prefers-reduced-motion`) and when the bar's "Reduzir movimento" is on. Your own
  `@keyframes` need a `@media (prefers-reduced-motion: reduce)` rule (`check` warns).
