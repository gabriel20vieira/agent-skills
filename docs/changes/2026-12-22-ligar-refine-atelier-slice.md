# refine, atelier e slice ligados

> As três skills passam a partilhar o registo de decisões e as fases: o que se decide numa mock ou numa planta é lembrado pelo `refine`, e o atelier constrói e confere uma planta fase a fase, segundo o corte do `slice`.

Updated: 2026-12-22
Sources: plugins/atelier/skills/atelier/scripts/phases.mjs, plugins/atelier/skills/atelier/scripts/register.mjs, plugins/atelier/skills/atelier/scripts/plan.mjs, plugins/refine/skills/refine/scripts/register.mjs, plugins/slice/skills/slice/scripts/slice.mjs

## O que mudou

- **Um só registo de decisões** (`docs/decisions/register.json`). O atelier grava nele a escolha de
  uma mock aprovada e o que o utilizador remove ou altera na planta (no `plan resolve` e ao
  aprovar). Símbolos, ficheiros e migrações ficam de fora: são construção. Comandos novos:
  `atelier.mjs recall` e `atelier.mjs decide`.
- **Fases na planta.** Cada fase do `slice` diz as peças que constrói (`items`). `plan phases`
  recusa um corte que deixe peças de fora, que construa uma peça antes daquilo de que precisa ou
  que parta uma migração por duas fases. `plan briefs --phase F2` e `plan verify --phase F2`
  trabalham só com essa fase.
- **Passagem entre skills.** O fecho do `refine` propõe o atelier, o `slice` ou construir já; o
  atelier diz quando vir do `refine` e quando passar ao `slice`; o `converge` fecha as fases dos
  forks que juntou.
- Versões: atelier 0.5.0, refine 0.2.0, slice 0.2.0, docs-keeper 0.2.1, converge 0.1.1.

## Porquê

As decisões tomadas numa mock ou na planta não apareciam no `recall`, por isso um pedido que as
contrariasse passava despercebido. E o atelier só sabia construir a planta inteira, mesmo depois
de o `slice` a cortar em fases.

## Docs atualizados

`docs/architecture/overview.md`, `docs/guides/plugin-development.md`, os README dos três plugins.

## Seguimento

Por experimentar: uma tarefa real, do `refine` ao código, com a crew a construir por fases.
