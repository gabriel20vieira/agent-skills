# Plugins com nomes em inglês: converge, refine, slice

> Três plugins mudam de nome para inglês: `concluir` passa a `converge`, `lapidar` a `refine` e `fatiar` a `slice`. As pastas que criam nos projetos passam a `docs/refine/` e `docs/slices/`, e as antigas continuam a ser lidas.

Updated: 2026-12-16
Sources: plugins/converge/, plugins/refine/, plugins/slice/, .claude-plugin/marketplace.json, README.md, CLAUDE.md, docs/architecture/overview.md, docs/guides/plugin-development.md

## O que mudou

- `plugins/concluir` → `plugins/converge` (skill `converge`).
- `plugins/lapidar` → `plugins/refine` (skill `refine`, script `refine.mjs`). As sessões ficam em
  `docs/refine/`; num projeto que só tem `docs/lapidar/`, o script continua a usá-la.
- `plugins/fatiar` → `plugins/slice` (skill `slice`, script `slice.mjs`). Os planos ficam em
  `docs/slices/`; num projeto que só tem `docs/fases/`, o script continua a usá-la.
  `--from-refine` substitui `--from-lapidar`, que continua aceite.
- As skills continuam a reconhecer os pedidos em português («concluir», «lapida isto», «fatia
  isto»). As listas do Trello mantêm os nomes em português.
- Marketplace, README, `CLAUDE.md`, overview e guia atualizados.

## Porquê

Nomes em inglês, como os outros plugins e o código do repo.

## Docs atualizados

README da raiz e dos três plugins, `CLAUDE.md`, `docs/architecture/overview.md`,
`docs/guides/plugin-development.md`. As specs, planos e entradas anteriores ficam com os nomes
antigos: são histórico.

## Seguimento

Na instalação local, desinstalar `concluir`, `lapidar` e `fatiar` e instalar `converge`, `refine`
e `slice`.
