# docs-keeper: domínio e registo de alterações

> O docs-keeper passa a ter `domain/` para a lógica de negócio e `changes/` com um ficheiro por alteração, criado por `docs-index.mjs change`.

Updated: 2026-12-10
Sources: plugins/docs-keeper/, plugins/atelier/skills/atelier/references/crew-docs.md, docs/superpowers/specs/2026-10-22-docs-keeper-design.md

## O que mudou

- Categoria `domain/`: regras e invariantes, estados e transições, cálculos e glossário do
  domínio. `features/` diz o que o utilizador faz; `domain/` diz que regras o sistema garante.
- Categoria `changes/`: um ficheiro `<yyyy-mm-dd>-<slug>.md` por alteração, com O que mudou,
  Porquê, Docs atualizados e Seguimento.
- `docs-index.mjs change <slug> [título]` cria o ficheiro a partir do modelo e não escreve por
  cima de um que já exista.
- O índice no `CLAUDE.md` mostra só as cinco alterações mais recentes, da mais nova para a mais
  antiga, e conta as restantes. `stale` ignora `changes/`, porque é histórico.
- O scribe do atelier, quando o docs-keeper está instalado, regista cada execução da crew em
  `changes/`.
- docs-keeper 0.2.0.

## Porquê

A lógica de negócio não tinha lugar próprio e ficava espalhada pelas funcionalidades. Faltava
também uma pasta que acompanhasse as alterações ao projeto ao longo do tempo.

## Docs atualizados

- `plugins/docs-keeper/skills/docs-keeper/references/categories.md` e `format.md`
- `plugins/docs-keeper/skills/docs-keeper/SKILL.md` e `plugins/docs-keeper/README.md`
- `docs/superpowers/specs/2026-10-22-docs-keeper-design.md`
- `plugins/atelier/skills/atelier/references/crew-docs.md`

## Seguimento

Nenhum.
