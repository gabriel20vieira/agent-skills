# atelier: planta com permissões, migrações e regras do projeto

> Fase 2 da spec dos projetos reais: a planta passa a ter âmbito por empresa, colunas cifradas, migrações e a matriz de permissões, e as regras do projeto são verificadas no `plan check`, `plan diff` e `plan verify` e entram nos briefs.

Updated: 2026-12-12
Sources: plugins/atelier/skills/atelier/assets/kit/plan.js, plugins/atelier/skills/atelier/assets/kit/plan-page.js, plugins/atelier/skills/atelier/templates/plan.html, plugins/atelier/skills/atelier/scripts/plan.mjs, plugins/atelier/skills/atelier/scripts/project.mjs, plugins/atelier/skills/atelier/scripts/adapters/nuxt-drizzle.mjs, plugins/atelier/skills/atelier/scripts/rules.test.mjs, plugins/atelier/skills/atelier/references/plan.md

## What changed

- **Modelo da planta.** Campos e listas novos:
  - `scope: "tenant"` em tabelas e endpoints;
  - `encrypted` e `lookup` nas colunas, e `backup` nas tabelas;
  - `roles` e `permissions` (células papel × recurso com as ações);
  - `migrations`, cada uma com `for` (as tabelas e colunas que leva).

  Uma célula cai com o papel ou com a funcionalidade. Uma migração cai quando cai tudo aquilo para que é.
- **Regras do projeto** (`checkRules`): `endpoint-permission`, `tenant-scope`, `encrypted-in-backup`, `migration-for-schema` e `unique-per-tenant`.
  - Cada regra aceita `except` com globs de caminhos.
  - O `plan check` verifica-as só na planta. O `plan diff` e o `plan verify` comparam também com o código: a permissão que cada handler verifica, o guarda do âmbito, a lista do backup e as migrações já aplicadas.
  - O `plan briefs` acrescenta as regras a cada brief, incluindo as que só têm texto.
- **Adaptador `nuxt-drizzle`.** Passa a ler a matriz de permissões (com listas com nome, como `CRUD`) e a lista do backup. Nos eu-* encontra 18 células (eu-conto), 14 (eu-giro) e a lista `TABLES` completa.
- **Perfil.** O `init` liga as regras que o código mostra. A `endpoint-permission` deixa de fora as áreas onde hoje nenhum endpoint verifica permissão (nos eu-*: `analytics`, `conta`, `maintenance`, `settings` e `uploads`).
- **Página.**
  - Separador novo **Permissões**: a matriz, e para cada recurso os endpoints que o verificam.
  - Em Dados: o âmbito e o backup nas tabelas, a marca «cifrada» nas colunas, e a lista de migrações.
  - Em API: uma coluna Âmbito.

## Why

Os projetos reais (eu-giro, eu-conto) têm multi-empresa, colunas cifradas, migrações em SQL e uma matriz de permissões. Uma planta que não mostra estas peças deixa escapar exatamente os erros que custam caro: um endpoint sem permissão, uma tabela sem `empresa_id`, uma coluna cifrada fora do backup, ou uma alteração ao schema sem migração.

## Docs updated

- `plugins/atelier/skills/atelier/references/plan.md`: os campos novos do modelo e uma secção sobre as regras.
- `plugins/atelier/README.md`.
- O plano (fase 2 marcada como feita) e o estado da spec.

## Follow-ups

- Fase 3: estados e sequências, componentes `App*` nas mocks, e `theme.map`.
- Fase 4: crew com os checks e a instalação do perfil, a branch de integração e `--env`.
