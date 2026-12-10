# Choosing a look

Use this when the user wants to try themes, or when a project has no theme yet.

## 1. Brief (from the chat and the project; ask only what is missing)

- **Product and audience:** what it is, who uses it, how often (daily tool or occasional visit).
- **Mood:** three words (for example calm, precise, warm).
- **Constraints:** brand colour, existing fonts, accessibility needs, light or dark use.
- **Density:** how much per screen (back office) or how much air (consumer, editorial).

## 2. Candidates

Pick two to four, different from each other, each with a reason:

- characteristics: a kit set (`data/styles.json`: Neutro, Corporativo, SaaS amigável, Denso de
  dados, Técnico, Startup, Editorial, Clássico, Luxo, Calmo, Lúdico, Suave e arredondado,
  Comércio, Brutalista, Acessível, Futurista) or a preset's;
- colours: a brand colour (`theme new <name> --brand`), a palette for the product type
  (`theme palettes --search "..."`) or a preset's;
- whole themes from presets when one already fits (`theme presets`).

Make the candidates project themes (`theme new`), then a specimen
(`new <slug> --title "..." --themes "*"`), or add `--themes` to the feature's mock so every
variant is seen in each.

## 3. Compare

In the bar the user steps through characteristics and colours separately, opens whole themes,
switches dark and reduced motion, and tunes in "Afinar". Shots for the message:
`shots <slug> --themes "a,b,c"` (and `--mode dark`).

## 4. Decide and hand over

Save the chosen pair as a theme ("Guardar como tema" or `theme new`). `theme export <name>
--format web-theme` gives the app's CSS (web-foundation's theme format), `--format css` plain
custom properties, `--format tokens` a tokens JSON for mobile apps. `theme apply <name>` makes
it the base of every mock.

## Avoid

- Many accents, gradients and glows with no reason; every colour should mean something.
- Purple-to-blue gradients, glassmorphism and other defaults that make every product look alike,
  unless the brief asks for them.
- Fonts chosen for novelty; decorative faces for body text.
- Contrast failures "for the look": fix them or pick another scheme.
- Motion everywhere: see `references/motion.md`.
