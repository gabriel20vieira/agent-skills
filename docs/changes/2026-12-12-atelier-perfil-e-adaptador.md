# atelier: perfil do projeto e adaptador nuxt-drizzle

> Fase 1 da spec dos projetos reais: cada projeto tem um perfil em `docs/mocks/project.json`, o adaptador `nuxt-drizzle` lê qualquer projeto Nuxt + Drizzle, o web-foundation passa a perfil dele e as áreas da crew têm ids em inglês.

Updated: 2026-12-12
Sources: plugins/atelier/skills/atelier/scripts/project.mjs, plugins/atelier/skills/atelier/scripts/adapters/, plugins/atelier/skills/atelier/assets/kit/plan.js

## O que mudou

- **Perfil** (`scripts/project.mjs`): detetado dos ficheiros do projeto e gravado em
  `docs/mocks/project.json`. O que está gravado ganha à deteção, chave a chave. Inclui:
  - o package manager, pelo lockfile, com o bun à frente quando há dois;
  - os checks: primeiro `checks.beforeCommit` ou `checks.full` do `docs/settings.md`, depois os
    scripts, depois `nuxi typecheck`;
  - o schema e o dialeto do `drizzle.config`;
  - as pastas de lógica;
  - o âmbito por empresa (tabela, coluna, parâmetro de rota e guardas);
  - as permissões (ficheiro, guarda e papéis);
  - os tipos cifrados e a lista do backup;
  - as migrações, os componentes (prefixo `App`), as portas e as regras por omissão.
- **Comandos:** `atelier.mjs project detect | write | launch`. O `init` grava o perfil e acrescenta
  `mocks` e `app` ao `.claude/launch.json` quando faltam.
- **Adaptador `nuxt-drizzle`:**
  - lê `mysqlTable`, `pgTable` e `sqliteTable` com qualquer indentação e cadeias em várias linhas;
  - marca as colunas cifradas, os índices únicos e o `scope: "tenant"`;
  - dá a `permission` e o `scope` de cada handler;
  - lê a lógica como serviços, os recursos e os papéis, as migrações e os símbolos.
- **O `web-foundation`** passa a ser o `nuxt-drizzle` com o perfil do template, mais os eventos de
  realtime.
- **Áreas** `data`, `api`, `ui` e `shared`; `dados` e `partilhado` continuam aceites.
- atelier 0.3.0.

## Porquê

Nenhum dos projetos reais (eu-giro, eu-conto, mauricio) deriva do template, por isso o
`plan current`, o `plan diff` e o `plan verify` não liam nada neles.

## Verificação nos projetos (só leitura)

| | tabelas | endpoints | com permissão | com âmbito | colunas cifradas | migrações |
|---|---|---|---|---|---|---|
| eu-giro | 12 | 60 | 44 | 24 | 10 | 3 (`push+sql`) |
| eu-conto | 16 | 63 | 42 | 23 | 12 | 2 (`push+sql`) |
| mauricio | 10 | 48 | 0 | 0 | 0 | `none` |

Nos eu-*, os endpoints sem permissão de matriz são de autenticação e conta (`auth/*`, `conta/*`),
públicos (`analytics/track`, `settings/registration`, `uploads/**`) e outras que verificam a sessão por outra via
(`admin/maintenance`, `admin/stats`). A regra `endpoint-permission` da fase 2 vai precisar de
exceções por prefixo ou por guarda.

## Docs atualizados

- `plugins/atelier/skills/atelier/references/plan.md` e `SKILL.md`
- `plugins/atelier/README.md`, `CLAUDE.md` e `docs/architecture/overview.md`
- a spec e o plano de 2026-12-12

## Seguimento

Fases 2 a 4 do plano: planta e regras; estados, componentes e temas; crew.
