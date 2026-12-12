# atelier nos projetos reais — design

> Como o atelier deixa de assumir o template web-foundation e passa a servir os projetos Nuxt + Drizzle do utilizador (eu-giro, eu-conto, mauricio): perfil do projeto, adaptador genérico, multi-empresa, permissões, colunas cifradas, migrações e estados na planta, regras do projeto na conferência, e uma crew sem testes assumidos, npm ou branch fixa.

Updated: 2026-12-12

Estado: aprovada pelo utilizador (2026-12-12). Fases 1 a 4 feitas (2026-12-12): spec implementada; plano em
`docs/superpowers/plans/2026-12-12-atelier-projetos-reais.md`.

## 1. Objetivo

Hoje a planta e a conferência funcionam só em projetos derivados do `templates/nuxt-base`. Nos três
projetos reais do utilizador, o `plan current`, o `plan diff` e o `plan verify` dizem "nenhum
adaptador reconhece este projeto", e a crew assume coisas que eles não têm (testes, npm,
`server/services`). O objetivo é que o atelier leia e confira estes projetos como eles são, e que
a planta mostre as peças que eles realmente decidem: âmbito por empresa, permissões, dados
cifrados, migrações e estados.

## 2. O que os projetos têm (levantamento de 2026-12-12)

| | eu-giro | eu-conto | mauricio |
|---|---|---|---|
| Domínio | obras, clientes, transações | stock: entradas, vendas, produtos | despesas e receitas de uma casa |
| Nuxt / Drizzle / BD | 4.3 / 0.45 / MySQL 8.4 | 4.3 / 0.45 / MySQL 8.4 | 4.4 / 0.45 / MySQL 8 |
| Schema | `server/db/schema.ts` | `server/db/schema.ts` | `server/db/schema.ts` |
| Lógica do servidor | `server/utils/*` | `server/utils/*` | `server/utils/*` |
| Rotas | `empresas/[empresaId]/obras/...` | `empresas/[empresaId]/vendas/...` | `<recurso>/index.get.ts` |
| Multi-empresa | `empresa_id`, `user_empresas`, `assertEmpresaAccess` | igual, mais `empresaScope` | não |
| Permissões | matriz em `server/utils/permissions.ts`, "ver como" | igual | `requireAdmin`, sem matriz |
| Dados cifrados | `encryptedText`/`encryptedNumber`, `nif_hash` | `encrypted()`, `lookupHash`, tabela no backup | não |
| Migrações | push + `migrations/NNN_*.sql` + `migrate.ts` | igual | `CREATE TABLE IF NOT EXISTS` no arranque |
| UI | shadcn-vue, Tailwind 3, componentes `App*` | igual | CSS próprio, primitivas próprias |
| Tema | tweakcn em `main.css` (`:root`, `.dark`) | igual | tokens próprios (`--bg`, `--ink`, `--accent-h`) |
| Package manager | bun | bun | npm |
| Testes | nenhum (`typecheck` + `build`) | nenhum | nenhum |
| Branches | integração `development`, base `main` | igual | — |
| Atelier | não | sim (`docs/mocks/_kit`) | não |

Nenhum deriva do `web-foundation`.

## 3. Decisões propostas

1. **O template deixa de ser a base.** O atelier passa a ter um adaptador genérico
   `nuxt-drizzle`; o `web-foundation` fica como um perfil dele (as suas pastas e convenções), não
   como a única forma reconhecida.
2. **Um perfil por projeto**, `docs/mocks/project.json` (decidido pelo utilizador, 2026-12-12), gerado por `init` a partir do que o
   adaptador deteta e editável pelo utilizador. É dele que saem o package manager, os checks, o
   âmbito por empresa, as permissões, as migrações, os componentes e as regras.
3. **A planta ganha** âmbito por empresa, colunas cifradas, migrações, estados e sequências, e uma
   vista de permissões.
4. **Regras do projeto na conferência:** o `plan check` e o `plan verify` aplicam as regras do
   perfil (permissão em cada handler, âmbito por empresa, cifrado no backup, migração para cada
   alteração de schema).
5. **A crew não assume testes, npm nem a branch atual:** checks e instalação vêm do perfil, e a
   execução parte da branch de integração quando existe.
6. **Ids das áreas em inglês** (`data`, `api`, `ui`, `shared`) com etiqueta na língua do
   utilizador; `dados` e `partilhado` continuam aceites.

## 4. Perfil do projeto

`docs/mocks/project.json`, escrito por `atelier.mjs init` (ou `project detect`) e revisto pelo
utilizador. Exemplo do eu-conto:

```json
{
    "adapter": "nuxt-drizzle",
    "packageManager": "bun",
    "install": "bun install --frozen-lockfile",
    "checks": ["bunx nuxi typecheck", "bun run build"],
    "schema": ["server/db/schema.ts"],
    "dialect": "mysql",
    "logic": ["server/utils"],
    "tenant": { "table": "empresas", "column": "empresa_id", "routeParam": "empresaId", "guard": ["empresaScope", "assertEmpresaAccess"] },
    "permissions": { "file": "server/utils/permissions.ts", "roles": ["admin", "operador"], "guard": "assertPermission" },
    "encryption": { "types": ["encrypted"], "lookup": "lookupHash", "backupList": "server/utils/backup.ts#TABLES" },
    "migrations": { "kind": "push+sql", "dir": "server/db/migrations", "pattern": "NNN_<slug>.sql", "runner": "scripts/migrate.ts" },
    "components": { "dir": "app/components", "prefix": "App", "ui": "app/components/ui" },
    "ports": { "app": 3007, "mocks": 8765 },
    "rules": [
        { "id": "endpoint-permission" },
        { "id": "tenant-scope" },
        { "id": "encrypted-in-backup" },
        { "id": "migration-for-schema" },
        { "text": "Custos e margens só para admin (seeCustos)." }
    ]
}
```

- A deteção preenche o que consegue ler: o lockfile dá o package manager e o `install`; o
  `docs/settings.md` (`checks.beforeCommit`) ou os scripts do `package.json` dão os checks; o
  `drizzle.config.ts` dá o dialeto e o schema; a coluna repetida com FK para a tabela de topo dá o
  âmbito; o ficheiro com `assertPermission` dá as permissões; tipos custom no schema dão a cifra.
- O que não consegue ler fica vazio e é perguntado uma vez, como no `settings.md`.
- O `web-foundation` é um perfil pré-preenchido (`server/db/schema/`, `server/services`,
  `shared/utils/permissions.ts`, `/_ws`).
- `init` escreve também as entradas `mocks` e `app` no `.claude/launch.json` quando faltam (o
  eu-conto fê-lo à mão).

## 5. Adaptador `nuxt-drizzle`

Reconhece um projeto com `nuxt.config.*` e `drizzle.config.*`. Lê, guiado pelo perfil:

- **Tabelas** de um ou mais ficheiros de schema, em `mysqlTable`, `pgTable` e `sqliteTable`, com
  colunas, PK, únicos, FKs, índices compostos (`uniqueIndex(empresaId, slug)`), tipos custom
  (marcados `encrypted` quando estão em `encryption.types`) e o âmbito (`tenant.column`).
- **Endpoints** de `server/api` e `server/routes`, incluindo parâmetros aninhados
  (`/api/empresas/:empresaId/vendas/:id`); para cada handler, as chamadas de guarda que faz
  (`requireUserSession`, `assertPermission(...)` com recurso e ação, `empresaScope(...)`).
- **Permissões**: a matriz papel × recurso × ação do ficheiro do perfil.
- **Lógica**: os `export` das pastas `logic` (símbolos, como hoje).
- **Migrações**: os ficheiros do `migrations.dir` e o último número.
- **Eventos** só quando o perfil diz onde estão (realtime do `web-foundation` ou o `ws` próprio).

O adaptador `web-foundation` atual passa a ser este adaptador com o perfil do template; os testes
do adaptador continuam a passar sobre um projeto do template.

## 6. A planta

Campos novos no modelo (`references/plan.md`):

- **tables[].scope**: `"tenant"` quando a tabela pertence a uma empresa (tem `tenant.column`).
  Uma tabela nova sem `scope` num projeto com âmbito gera um aviso no `plan check`.
- **columns[].encrypted** e **columns[].lookup**: coluna cifrada e o hash de pesquisa. O impacto
  avisa que somas e ordenações passam a ser feitas em JS, e a conferência exige a tabela na lista
  do backup (`encryption.backupList`).
- **endpoints[].scope**: `"tenant"` quando a rota está sob `routeParam`; o `permission`
  (`recurso:ação`) já existe e passa a ser conferido contra a matriz.
- **migrations[]**: `{ "id": "014_vendas_anulada", "kind": "sql", "status": "new", "for": ["column:vendas.anulada"] }`.
  Uma alteração de tabela ou coluna sem migração, num projeto com `kind` que inclua `sql`, é um
  aviso. Uma migração já aplicada (o ficheiro existe) nunca pode ter `status: "change"`.
- **tables[].states**: estados de uma coluna e as transições
  (`{ "column": "status", "values": ["planned", "in_progress", "completed", "cancelled"], "transitions": [{ "from": "planned", "to": "in_progress", "by": "endpoint:PATCH /api/.../status" }] }`).
  Na página, um diagrama de estados (Mermaid `stateDiagram`).
- **sequences[]**: numeração por empresa e ano (`{ "id": "venda", "format": "VD AAAA/NNNN", "table": "numeracao" }`).
- **roles[]** (opcional): papéis novos ou alterados, para a vista de permissões.

Vista nova **Permissões** na página da planta: a matriz atual (do adaptador) com as células novas,
alteradas e removidas pela planta, e a lista de endpoints sem permissão ou sem âmbito. Remover um
papel ou um recurso mostra o impacto como as outras peças.

## 7. Regras do projeto

As regras do perfil com `id` são verificações que o atelier sabe fazer:

| Regra | `plan check` (planta) | `plan verify` (código) |
|---|---|---|
| `endpoint-permission` | cada endpoint novo tem `permission` | o handler chama o guarda com esse recurso e ação |
| `tenant-scope` | cada endpoint sob o parâmetro de empresa tem `scope: "tenant"`; cada tabela com a coluna tem `scope` | o handler chama um dos guardas de âmbito |
| `encrypted-in-backup` | uma tabela com coluna `encrypted` está marcada para o backup | a tabela está na lista do backup |
| `migration-for-schema` | cada alteração de schema tem a sua migração | o ficheiro de migração existe e não altera um já aplicado |
| `unique-per-tenant` | um `slug` ou código único tem índice com a coluna de âmbito | o índice existe |

As regras só com `text` não são verificadas: entram nos briefs da crew (`Read first`) e na lista
de conferência que o checker lê.

## 8. Mocks e temas

- **Componentes com os nomes do projeto.** A biblioteca das mocks aceita um mapa
  (`components.prefix`): uma mock que usa `AppTable` ou `AppStatCard` aponta para o componente do
  projeto, e o brief da área `ui` cita esse ficheiro. Os componentes do shell continuam, com o
  nome do projeto quando há correspondência.
- **Temas.** O `theme export --format css` (`:root` e `.dark`) já serve os projetos shadcn com
  Tailwind 3 (eu-giro e eu-conto). Para projetos com tokens próprios (mauricio), o perfil pode ter
  `theme.map` (`{ "--background": "--bg", "--foreground": "--ink" }`) e o export escreve os nomes
  do projeto.
- Mocks sem Tailwind (projetos que não o usam) ficam fora desta fase (secção 12).

## 9. A crew

- **Checks** do perfil (`checks`), que vêm do `checks.beforeCommit`; os testes só são pedidos ao
  developer quando o projeto tem um framework de testes ou a planta tem uma peça de teste. O
  developer escreve "código e testes" apenas nesses casos; caso contrário, o check é o do perfil.
- **Instalação** do perfil (`install`), não `npm ci`.
- **Branch de partida:** `git.integrationBranch` do `settings.md` quando existe (o `concluir` já
  a usa), senão `git.baseBranch`, senão a branch atual. A pergunta ao utilizador continua quando a
  branch atual é outra.
- **Ambiente nas worktrees:** uma worktree não leva `.env`, `data/` nem base de dados. O
  `worktrees.mjs start` passa a aceitar `--env <ficheiro...>` para copiar ficheiros não
  versionados (o `.env`) para cada worktree; nunca são commitados (já estão no `.gitignore`), e são
  apagados com a worktree. Sem `--env`, os checks são só os que não precisam de ambiente
  (`typecheck`, `build`). Decidido pelo utilizador (2026-12-12): a crew usa `--env` com o
  `.env` do projeto; os checks com base de dados correm nas worktrees.
- **Portas:** nenhum agente corre `dev` numa worktree; a verificação no browser é feita pelo
  coordenador no checkout principal, depois do merge da execução.

## 10. Testes

- Adaptador `nuxt-drizzle` sobre projetos mínimos em pasta temporária: schema num ficheiro e em
  pasta, MySQL e Postgres, rotas aninhadas, guardas, tipos custom, migrações numeradas.
- Perfil: deteção por lockfile, checks a partir do `settings.md`, âmbito pela FK repetida.
- Planta: `scope`, `encrypted`, `migrations`, `states` e `sequences` no `validatePlan`, no
  impacto e no `diffPlan`; vista de permissões.
- Regras: cada `id` da secção 7 com um caso que passa e um que falha.
- Crew: `--env` copia e apaga; a branch de partida segue `integrationBranch`.
- O projeto do template continua reconhecido e os testes atuais continuam verdes.

## 11. Decisões do utilizador

1. ~~Onde vive o perfil~~: decidido, `docs/mocks/project.json` (2026-12-12).
2. ~~Ambiente nas worktrees~~: decidido, copiar o `.env` com `--env` (2026-12-12).
3. ~~Ordem das fases~~: decidido, a ordem da secção 12 (2026-12-12).

## 12. Fases e fora de âmbito

1. Perfil e adaptador `nuxt-drizzle`; `web-foundation` como perfil; ids das áreas em inglês.
2. Planta: `scope`, `encrypted`, `migrations`, vista de permissões; regras da secção 7.
3. Estados e sequências; componentes `App*` nas mocks; `theme.map`.
4. Crew: checks e instalação do perfil, branch de integração, `--env`.

Fora de âmbito por agora: mocks em CSS por tokens para projetos sem Tailwind; o assistente de IA,
o realtime com `ws` próprio e a cobrança de IA como peças da planta; IVA e PDFs (nenhum dos três
os tem).
