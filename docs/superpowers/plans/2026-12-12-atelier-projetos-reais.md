# Plano — atelier nos projetos reais

> Plano de implementação da spec «atelier nos projetos reais»: perfil do projeto, adaptador nuxt-drizzle, planta com âmbito, cifra, migrações e permissões, regras na conferência, estados e componentes, e a crew com checks, instalação, branch e `--env` do perfil.

Updated: 2026-12-12

Spec: `docs/superpowers/specs/2026-12-12-atelier-projetos-reais-design.md`. Quatro fases pela
ordem aprovada; cada uma termina com a suite verde, os docs atualizados, uma entrada em
`docs/changes/` e a verificação nos três projetos (só leitura, numa cópia quando escreve).

Caminhos relativos a `plugins/atelier/skills/atelier/`.

## Fase 1 — Perfil e adaptador (feita, 2026-12-12)

1. **Áreas em inglês.** `assets/kit/plan.js`: `AREA_RULES` passa a `data`, `api`, `ui`,
   `shared`; `AREA_ALIASES` aceita `dados` e `partilhado` num `file.area`. Testes de
   `plan.test.mjs` atualizados; `references/plan.md` com os nomes novos.
2. **Adaptador `nuxt-drizzle`** (`scripts/adapters/nuxt-drizzle.mjs`), guiado por um perfil:
   - `detect(root)`: `nuxt.config.*` e `drizzle.config.*`.
   - `readTables(root, profile)`: ficheiros ou pastas de `profile.schema`, `mysqlTable`,
     `pgTable` e `sqliteTable`, qualquer indentação; colunas com `encrypted` (tipos de
     `profile.encryption.types`); `scope: "tenant"` quando a tabela tem `profile.tenant.column`;
     índices únicos do terceiro argumento (`uniqueIndex(...).on(t.a, t.b)`).
   - `readEndpoints(root, profile)`: rotas com parâmetros aninhados; por handler, a permissão
     (`assertPermission(..., "rec", "acao")` ou um guarda do perfil com `(event, "rec", "acao")`)
     e o âmbito (rota sob `:routeParam` ou chamada a um guarda de âmbito).
   - `readLogic` (ficheiros das pastas `profile.logic` como `services`), `readResources` e
     `readRoles` (do ficheiro de permissões), `readMigrations`, `readFiles` (símbolos).
   - `currentState(root, profile)`.
3. **`web-foundation` como perfil.** `adapters/web-foundation.mjs` mantém `detect` e as funções
   exportadas (os testes usam-nas), passa a delegar no `nuxt-drizzle` com `PROFILE` (pastas do
   template) e junta os eventos de realtime.
4. **Perfil do projeto** (`scripts/project.mjs`):
   - `detectProfile(root)`: adaptador; package manager pelo lockfile (bun > pnpm > yarn > npm) e
     `install`; checks pelos scripts do `package.json` (`typecheck`, `lint`, `test`, `build`),
     com `nuxi typecheck` quando não há script; schema e dialeto do `drizzle.config.*`; pastas de
     lógica; âmbito pela coluna `*_id` com FK para a mesma tabela em mais tabelas, parâmetro de
     rota e guardas; ficheiro de permissões e papéis; tipos cifrados importados no schema e lista
     do backup (`TABLES`); migrações (`push+sql`, `drizzle-kit`, `push` ou `none`); componentes
     (pasta, prefixo mais comum, pasta `ui`); porta da app do `.claude/launch.json`; regras por
     omissão conforme o que foi detetado.
   - `readProfile`, `writeProfile` em `<dir>/project.json`; o perfil escrito ganha à deteção.
   - `ensureLaunch(root, profile)`: entradas `mocks` e `app` no `.claude/launch.json` quando
     faltam, sem tocar nas outras.
5. **Ligação.** `plan.mjs` `currentState({ root, dir })` usa o perfil (escrito ou detetado) e o
   adaptador dele. `atelier.mjs`: `project detect` (imprime), `project write` (grava, mantendo o
   que já existe), e `init` grava o perfil e as entradas do `launch.json` quando faltam.
6. **Testes:** `project.test.mjs` (deteção sobre projetos mínimos: bun e npm, schema em ficheiro
   e em pasta, âmbito, permissões, cifra, migrações SQL, componentes, `launch.json`) e
   `adapter.test.mjs` (`nuxt-drizzle` sobre um projeto mínimo; o template continua reconhecido e
   com o mesmo estado).
7. **Docs:** `references/plan.md` (perfil, `project detect|write`), `README.md`, spec, entrada em
   `docs/changes/`.
8. **Verificação** nos três projetos: `project detect` e `plan current` (só leitura); comparar
   com o levantamento da spec.

## Fase 2 — Planta e regras (feita, 2026-12-12)

`scope`, `encrypted`/`lookup`, `migrations[]` e `roles[]` no modelo (`validatePlan`, impacto,
`diffPlan`, `verifyPlan`); matriz papel × recurso × ação no adaptador; vista Permissões na página;
regras da secção 7 da spec no `plan check` e no `plan verify`; regras de texto nos briefs.

Feito assim:

1. `assets/kit/plan.js`: `roles`, `permissions` (células `permission:<papel>.<recurso>`, caem com
   o papel ou a funcionalidade) e `migrations` (caem quando cai tudo aquilo para que são) no grafo;
   `validatePlan` valida `scope`, `lookup` e as células; `diffPlan` e `verifyPlan` contam as
   migrações.
2. `checkRules(plan, profile, current, review, phase)` com as cinco regras da spec
   (`endpoint-permission`, `tenant-scope`, `encrypted-in-backup`, `migration-for-schema`,
   `unique-per-tenant`), cada uma com `except` por glob de caminho. Sem `current` olha só para a
   planta; com ele compara com o código.
3. Adaptador: `readMatrix` (objeto papel → recurso → ações, com listas nomeadas como `CRUD`) e
   `readBackupList` (`ficheiro#NOME`). O estado atual passa a ter `permissions` e `backup`.
4. `plan check`, `plan diff` e `plan verify` correm as regras do perfil; `plan briefs` junta-as a
   cada brief, as de texto incluídas.
5. O `init` liga as regras que o código mostra; `endpoint-permission` deixa de fora as áreas de
   rotas onde hoje nenhum endpoint verifica permissão (nos eu-*: analytics, conta, maintenance,
   settings, uploads).
6. Página: separador Permissões (matriz com os endpoints que verificam cada recurso), âmbito e
   backup nas tabelas, colunas cifradas, lista de migrações nos Dados, coluna Âmbito na API.
7. Testes em `scripts/rules.test.mjs`; verificado no browser numa planta de faturas.

## Fase 3 — Estados, sequências, componentes e temas (feita, 2026-12-12)

`tables[].states` com diagrama de estados na página; `sequences[]`; mapa de componentes
(`components.prefix`) nas mocks e nos briefs da área `ui`; `theme.map` no `theme export`.

Feito assim:

1. `assets/kit/plan.js`: `state:<tabela>.<coluna>` cai com a coluna; o endpoint de uma transição
   (`by`) que cai só pede ajuste. `sequence:<id>` cai com a tabela. `validatePlan` confere a
   coluna, os valores, o estado inicial, as pontas das transições (`*` = qualquer), os `by`, e
   avisa de estados a que nenhuma transição chega.
2. Página: um diagrama de estados (`stateDiagram-v2`) por coluna e a lista de numerações nos
   Dados; os dois no painel. Os dois pontos dos parâmetros de rota trocam por um sinal parecido,
   porque terminam a etiqueta no Mermaid.
3. `project.mjs`: `projectComponents` lista os componentes do projeto (prefixo, pastas aninhadas
   como no Nuxt, sem a pasta `ui`); `atelier.mjs project components` mostra-os.
4. `kit.mjs`: um componente das mocks com o nome de um do projeto ganha `project` (o ficheiro) no
   `components.json` e no índice. `plan briefs`, na área `ui`, cita os componentes do projeto que
   as mocks da planta usam e pede os novos com o prefixo do projeto.
5. `themes.mjs`: `renameTokens` e `exportTheme({ map })`; o `theme export` usa `theme.map` do
   perfil (`--raw` exporta os nomes do atelier).
6. Testes em `scripts/states.test.mjs`; verificado no browser na planta de faturas.

## Fase 4 — Crew (feita, 2026-12-12)

Checks e `install` do perfil no `crew.md` e no `worktrees.mjs start`; branch de partida
`git.integrationBranch`; `worktrees.mjs start --env <ficheiro...>` copia para cada worktree e o
`cleanup` apaga; testes no `worktrees.test.mjs`.

Feito assim:

1. `worktrees.mjs base`: de onde parte a execução (`git.integrationBranch`, senão
   `git.baseBranch`, senão a branch atual) e `ask: true` quando a branch atual é outra.
2. `start --from <branch>` parte dessa branch; `--env <ficheiro...>` copia ficheiros que o git
   ignora para cada worktree (e a do run), e recusa os que o git não ignora (podiam ir num
   commit); o `cleanup` leva-os com a worktree. Sem `--install` corre o `install` do perfil;
   `--no-install` salta-o.
3. `crew.md`: passo 1 com `base` e a pergunta; o perfil (`install`, `checks`, `rules`) conduz a
   execução; testes só quando o projeto os tem (`Tests: write | none` no brief); nenhum agente
   corre `dev` numa worktree; check final com `checks.full`.
4. `developer.md`: testes só com `Tests: write`, nunca um framework novo, regras do projeto, sem
   servidor de dev nem mexer no `.env`.
5. Testes novos em `worktrees.test.mjs` (env, recusa, `--from`, `base`, `install` do perfil).
