# atelier: a crew segue o perfil do projeto

> Fase 4 (a última) da spec dos projetos reais. A crew passa a partir da branch de integração, a instalar e verificar com os comandos do perfil e a copiar o `.env` para as worktrees com `--env`. Só pede testes quando o projeto os tem.

Updated: 2026-12-12
Sources: plugins/atelier/skills/atelier/scripts/worktrees.mjs, plugins/atelier/skills/atelier/scripts/worktrees.test.mjs, plugins/atelier/skills/atelier/references/crew.md, plugins/atelier/skills/atelier/references/crew-brief.md, plugins/atelier/agents/developer.md, plugins/atelier/README.md

## What changed

- **`worktrees.mjs base`.** Diz de que branch parte a execução: `git.integrationBranch` do `docs/settings.md`, senão `git.baseBranch`, senão a branch atual. Devolve `ask: true` quando a branch atual é outra, e nesse caso o coordenador pergunta ao utilizador.
- **`worktrees.mjs start`.**
  - `--from <branch>` faz a execução partir dessa branch.
  - `--env <ficheiro...>` copia para cada worktree (incluindo a do run) ficheiros que o git ignora, como o `.env`. Recusa um ficheiro que o git não ignore, porque podia acabar num commit. O `cleanup` apaga as cópias junto com a worktree.
  - Sem `--install`, corre o `install` do perfil (por exemplo `bun install --frozen-lockfile`). `--no-install` salta a instalação.
- **`crew.md`.**
  - O perfil (`install`, `checks`, `rules`) conduz a execução.
  - Os briefs passam a ter `Tests: write | none`. Só se pedem testes quando o projeto tem um framework de testes ou a planta tem uma peça de teste. Nos outros casos, os checks do perfil (typecheck, build) são a verificação.
  - Nenhum agente corre `dev` numa worktree. O check final usa `checks.full` quando existe.
- **Developer.**
  - Escreve testes só com `Tests: write`, e nunca acrescenta um framework de testes.
  - Segue as regras do projeto.
  - Não liga servidores de dev e nunca mostra, copia ou commita o `.env`.

## Why

Nenhum dos eu-* nem o mauricio tem testes: a verificação é `typecheck` e `build`. Dois deles usam bun, não npm. O trabalho é integrado na branch `development`, e as worktrees não tinham o `.env`, por isso os checks que precisam da base de dados não corriam. O utilizador decidiu usar `--env` (2026-12-12).

## Docs updated

- `references/crew.md`, `references/crew-brief.md`, `agents/developer.md`, README do atelier.
- O plano, com a fase 4 marcada como feita, e o estado da spec (implementada).

## Follow-ups

- Mocks sem Tailwind, para projetos com CSS próprio como o mauricio, ficam fora desta spec (secção 12).
