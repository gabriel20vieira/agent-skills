# fatiar: fases verticais e incrementais

> Plugin novo, `fatiar`: corta uma tarefa em fases verticais (BD, lógica, API e UI juntas, a app a funcionar no fim de cada uma), guarda o estado de cada fase e, só depois de perguntar, põe o plano num quadro do Trello e lê-o de volta.

Updated: 2026-12-16
Sources: plugins/fatiar/, .claude-plugin/marketplace.json, README.md, CLAUDE.md, docs/architecture/overview.md

## O que mudou

- Plugin `plugins/fatiar/` (0.1.0) com a skill `fatiar` e o script `fatiar.mjs`, sem
  dependências.
- O plano fica em `docs/fases/<data>-<slug>.json`, com um `.md` gerado; cada fase e cada tarefa
  passam por `todo → doing → review → done`.
- O `check` aplica as regras do corte: fase vertical, BD em expandir/migrar/contrair na ordem
  certa, migrações sem números repetidos, dependências sem ciclos, `done` só com tudo feito.
- Trello opcional: listas Info, Ideias, Deadlines, Fases ou Plataformas, Todo, Doing, Review e
  Done; um cartão por fase com uma checklist por camada. O script diz o que vai mudar, o agente
  mostra e pergunta, e só então escreve pelo conector. Nunca apaga.
- Parte de uma lapidação (`--from-lapidar`) ou de uma planta do atelier (`--from-plan`), e usa o
  perfil do atelier. Funciona também no chat (`pack-skill.mjs`).

## Porquê

O desenvolvimento com IA avança por atualizações diferenciais, em que cada passo mexe na base de
dados, no código, na lógica e no visual ao mesmo tempo. Faltava cortar uma tarefa nesses passos
com regras que não partem dados nem deixam a app a meio, e acompanhá-los. Spec:
`docs/superpowers/specs/2026-12-16-fatiar-design.md`.

## Docs atualizados

README da raiz, `CLAUDE.md`, `docs/architecture/overview.md`, spec e plano
(`docs/superpowers/plans/2026-12-16-fatiar.md`).

## Seguimento

- A crew do atelier a construir uma fase de cada vez, num PR próprio.
- Por experimentar: a sincronização com um quadro real do Trello.
