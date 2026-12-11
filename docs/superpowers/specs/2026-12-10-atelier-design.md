# atelier — design

> Plugin único que junta o mock-kit, a theme-lab e a dev-crew numa só skill, e acrescenta a planta: uma vista global no browser dos dados, fluxos de backend, API e código de uma funcionalidade, onde cada peça é mantida, alterada ou removida antes de se implementar, e a partir da qual a crew constrói e confere.

Updated: 2026-12-10
Sources: plugins/mock-kit/, plugins/dev-crew/

- **Data:** 2026-12-10
- **Estado:** aprovado pelo utilizador (2026-12-10), com as opções recomendadas (secção 2)
- **Âmbito:** plugin novo `atelier` (substitui `mock-kit` e `dev-crew` no marketplace), uma skill
  `atelier`, os agentes da crew, o kit de mocks e temas, e a planta (nova).

## 1. Objetivo

Ver a funcionalidade inteira antes de escrever código: os ecrãs (mocks), o tema, e agora também
o backend (fluxos), a base de dados, a API e os ficheiros a criar ou mudar. O utilizador decide
peça a peça (manter, alterar, remover) e vê logo o impacto de cada remoção. A planta aprovada é
a especificação da construção: a crew implementa a partir dela e, no fim, confere o código contra
ela.

## 2. Decisões do utilizador (2026-12-10)

1. **Plugin novo `atelier`** que junta `mock-kit` e `dev-crew`. Os dois saem do marketplace.
2. **Uma só skill**, `atelier`, que conduz o ciclo por fases e lê só a referência da fase em
   curso. A `theme-lab` passa a ser a fase Tema; a skill `dev-crew` passa a ser a fase
   Construção (e o modo análise).
3. **Código na planta: símbolos por linguagem**, não código completo. Cada ficheiro lista o que
   declara: funções, classes, interfaces, tipos, traits, enums, componentes, handlers e os seus
   membros, com assinatura, documentação, passos, chamadas e exceções (secção 5.5). Um esqueleto
   de texto continua possível para ficheiros sem símbolos (rotas, traduções). Pedido do utilizador
   depois do protótipo, 2026-12-10.
4. **Modelo genérico com adaptador `web-foundation`**: qualquer projeto descreve tabelas,
   endpoints, serviços, eventos e ficheiros; nos projetos do template, o adaptador lê o estado
   atual e conhece as pastas.
5. **Diagramas com Mermaid por CDN** (versão fixada em `versions.json`) para entidades e fluxos;
   mapa, painéis e decisões em Vue.
6. **Construção:** a crew quando a planta tem mais de uma área; uma só área é feita na sessão
   (ou por um developer com brief).
7. **O chat é o coordenador** (2026-12-11). A sessão com que o utilizador fala divide o
   trabalho, lança os developers, revê e faz os commits do que aceita, no modelo que o
   utilizador escolheu. Pode recomendar uma vez um modelo mais forte (`/model`), nunca o troca.
   O agente `atelier:coordinator` sai; ficam `developer`, `checker` e `scribe`, e
   `crew.models`/`crew.limits` deixam de ter `principal` e `coordinator`.

## 3. Plugin e migração

```
plugins/atelier/
  .claude-plugin/plugin.json        name "atelier", version 0.1.0
  agents/developer.md, checker.md, scribe.md     (da dev-crew; o coordenador é o chat)
  skills/atelier/
    SKILL.md                        a skill única (secção 4)
    references/                     brief.md, mocks.md, theme-lab.md, plan.md, flows.md, crew.md (+ crew-brief.md,
                                    crew-docs.md) e as do mock-kit (tema, cores, componentes, checklist)
    assets/kit/                     o kit do mock-kit, mais plan.js (modelo e grafo, partilhado com o Node)
                                    e plan-page.js (a página da planta)
    templates/                      mock.html, specimen.html, component.js, plan.html
    scripts/
      atelier.mjs                   CLI única (os comandos do mock-kit.mjs, mais plan ...)
      kit.mjs, theme.mjs, themes.mjs, serve.mjs, shots.mjs    (do mock-kit)
      plan.mjs                      a planta em ficheiros: criar, verificar, decisões, resolve, briefs, verify
      adapters/web-foundation.mjs   estado atual a partir do template
      worktrees.mjs                 (da dev-crew)
      *.test.mjs
```

- Os agentes passam de `dev-crew:<cargo>` a `atelier:<cargo>`. Os textos dos agentes e os testes
  que fixam modelo e esforço (`plugin.test.mjs`) acompanham.
- **Projetos:** a pasta continua a ser `docs/mocks/` e o `_kit/` mantém a forma. `init
  --update-shell` atualiza um kit do mock-kit para o do atelier sem perder temas, componentes
  nem escolhas.
- `docs/settings.md` mantém as chaves `crew.*`.
- `plugins/mock-kit` e `plugins/dev-crew` são removidos do repo; o README do atelier diz como
  trocar (`claude plugin uninstall mock-kit@gv-agent-skills dev-crew@gv-agent-skills` e
  `claude plugin install atelier@gv-agent-skills`). `CLAUDE.md`, `overview.md` e
  `plugin-development.md` passam a falar do atelier.

## 4. A skill `atelier`

Descrição: dispara antes de uma funcionalidade grande, de um ecrã ou fluxo novo, de mudanças de
dados ou de API, para experimentar temas, e para trabalho grande que se divide por agentes
(código ou análise de muito código ou docs).

O corpo é um encaminhador curto. Cada fase tem a sua referência:

| Fase | O que faz | Referência |
|---|---|---|
| 1. Brief | o que se quer, decisões numeradas, que fases fazem falta | `brief.md` |
| 2. Ecrãs | mocks interativas (hoje: mock-kit) | `mocks.md` + as atuais |
| 3. Tema | características + cores (hoje: theme-lab) | `themes.md` + as atuais |
| 4. Planta | dados, fluxos, API, código | `plan.md`, `flows.md` |
| 5. Aprovação | o utilizador decide na planta e nas mocks; o Claude atualiza até "sim" | `plan.md` |
| 6. Construção | crew ou sessão, a partir da planta | `crew.md` (o SKILL.md da dev-crew), `brief-agents.md` |
| 7. Conferência | código contra planta; estados "implementada" | `plan.md` |

As fases são opcionais e o brief diz quais fazem falta: só backend salta Ecrãs e Tema; só tema
salta o resto; análise de um corpo grande vai direto ao modo análise da crew.

## 5. A planta

### 5.1 Ficheiros

- `docs/mocks/<slug>.plan.json`: o modelo, escrito pelo Claude.
- `docs/mocks/<slug>.plan.html`: página fina (bloco de cabeçalho do kit + `_kit/plan-page.js`),
  criada por `plan new` (`plan page <slug>` reescreve-a).
- `mocks.json`: uma lista `plans` ao lado de `mocks`, com `{ file, model, title, date, status,
  mock, review: { <id>: { action, note } } }`. O índice mostra plantas e mocks juntas, nos mesmos
  separadores.
- O estado atual do projeto (secção 6) não se guarda: o adaptador lê-o de cada vez.

### 5.2 Modelo

```json
{
  "title": "Cupões no checkout",
  "features": [{ "id": "cupoes", "label": "Cupões", "mockOption": "checkout:Cupões" }],
  "tables": [{
    "id": "coupons", "status": "new", "feature": "cupoes",
    "columns": [
      { "name": "id", "type": "int", "pk": true },
      { "name": "code", "type": "varchar(40)", "unique": true },
      { "name": "percent", "type": "int" }
    ],
    "indexes": ["code"]
  }, {
    "id": "orders", "status": "change",
    "columns": [{ "name": "coupon_id", "type": "int", "ref": "coupons.id", "status": "new", "feature": "cupoes" }]
  }],
  "endpoints": [{
    "id": "POST /api/orders/:id/coupon", "status": "new", "feature": "cupoes",
    "permission": "orders.update", "body": "{ code: string }", "returns": "Order",
    "errors": ["404 coupon not found", "409 coupon expired"], "uses": ["service:orders.applyCoupon"]
  }],
  "services": [{ "id": "orders.applyCoupon", "status": "new", "uses": ["table:coupons", "table:orders", "event:orders.updated"] }],
  "events": [{ "id": "orders.updated", "status": "same", "topic": "orders/:id" }],
  "jobs": [],
  "flows": [{
    "id": "aplicar-cupao", "label": "Aplicar cupão", "feature": "cupoes",
    "steps": [
      { "from": "screen:checkout", "to": "endpoint:POST /api/orders/:id/coupon", "label": "código" },
      { "from": "endpoint:POST /api/orders/:id/coupon", "to": "permission", "label": "orders.update" },
      { "from": "endpoint:POST /api/orders/:id/coupon", "to": "service:orders.applyCoupon" },
      { "from": "service:orders.applyCoupon", "to": "table:coupons", "label": "procura por code" },
      { "alt": "cupão inválido", "steps": [{ "from": "service:orders.applyCoupon", "to": "screen:checkout", "label": "404" }] },
      { "from": "service:orders.applyCoupon", "to": "table:orders", "label": "grava coupon_id" },
      { "from": "service:orders.applyCoupon", "to": "event:orders.updated", "label": "depois do commit" }
    ]
  }],
  "screens": [{ "id": "checkout", "mock": "checkout" }],
  "files": [{
    "path": "server/api/orders/[id]/coupon.post.ts", "action": "create", "feature": "cupoes",
    "implements": ["endpoint:POST /api/orders/:id/coupon"],
    "skeleton": "export default defineEventHandler(async (event) => {\n    // 1. assertPermission(orders, update)\n    // 2. validate body { code }\n    // 3. return applyCoupon(id, code)\n})"
  }]
}
```

- **Ids:** `<tipo>:<id>` (`table:`, `column:<tabela>.<coluna>`, `endpoint:`, `service:`,
  `event:`, `job:`, `flow:`, `screen:`, `file:`, `feature:`).
- **`status`** (intenção da planta): `new`, `change`, `remove`, `same`. Com estado atual
  (secção 6), o `plan diff` confirma ou corrige: um `new` que já existe é aviso, um `same` que
  não existe é problema.
- **Dependências:** `uses`, `ref`, `implements`, `feature` e os passos dos fluxos formam o grafo.

### 5.5 Símbolos

Cada ficheiro tem `symbols`, na linguagem do ficheiro (detetada pela extensão, ou `lang`):

```json
{ "path": "server/services/coupons.ts", "action": "create", "feature": "cupoes", "symbols": [
    { "kind": "function", "name": "applyCoupon",
      "signature": "export async function applyCoupon(orderId: number, code: string): Promise<Order>",
      "for": ["service:coupons.apply"], "calls": ["findActiveCoupon", "discountFor", "recomputeTotal"],
      "types": ["Order"], "throws": ["CouponNotFoundError (404)"],
      "steps": ["findActiveCoupon(code)", "transação: orders.coupon_id", "recomputeTotal", "audit e publish"] },
    { "kind": "class", "name": "PercentDiscount", "signature": "export class PercentDiscount implements DiscountRule",
      "implements": ["DiscountRule"], "members": [
        { "kind": "constructor", "name": "constructor", "signature": "constructor(private readonly percent: number)" },
        { "kind": "method", "name": "apply", "signature": "apply(subtotalCents: number): number" }
    ] }
] }
```

- **Tipos de símbolo** conforme a linguagem: `function`, `class`, `interface`, `type`, `enum` (com
  `case`), `trait`, `protocol`, `struct`, `impl`, `const`, `handler`, `component` (com `prop`,
  `emit`, `slot`), `composable`; membros `constructor`, `method`, `property`. A assinatura é
  escrita na sintaxe da linguagem; a página não a interpreta.
- **Campos:** `for` (os itens da planta que o símbolo realiza), `calls`, `types`, `extends`,
  `implements` (nomes de outros símbolos; os que não estão na planta aparecem como externos),
  `throws`, `steps`, `doc`, `visibility`, `status`, `feature`, `members`.
- **Ids:** `symbol:<nome>` e `symbol:<Pai>.<membro>`; os nomes são únicos na planta.
- **Impacto:** um símbolo cai quando caem todos os itens do seu `for`, ou a sua funcionalidade;
  os membros caem com o pai; um ficheiro cai quando caem todos os seus símbolos. Quem chama ou
  referencia um símbolo que caiu fica **ajustar** (não cai).
- **Vista Código:** "Ficheiros" (árvore por pasta, cada ficheiro com o contorno dos símbolos e
  membros, como o outline de um editor) e "Símbolos" (todos por tipo: interfaces, traits, classes,
  tipos, enums, funções...), filtro por linguagem, esqueletos opcionais. O painel de um símbolo
  mostra a assinatura, a documentação, os passos, os membros, o que chama e quem o chama.

### 5.3 Vistas da página

Barra do kit (a mesma das mocks, com as decisões em vez das variantes) e cinco separadores:

- **Mapa:** grafo de tudo, por colunas (ecrãs → endpoints → serviços → tabelas/eventos/jobs),
  cada nó com a cor do estado. Filtro por funcionalidade.
- **Dados:** diagrama de entidades (Mermaid `erDiagram`) e lista de tabelas com colunas, tipos,
  relações e índices; colunas novas, alteradas e removidas marcadas.
- **Fluxos:** um diagrama de sequência por fluxo (Mermaid `sequenceDiagram`), com ramos `alt`
  para erros.
- **API:** tabela de endpoints: método, caminho, permissão, corpo, resposta, erros.
- **Código:** árvore de ficheiros (criar, alterar, apagar), cada um com o esqueleto e o que
  implementa.

Clicar num item (em qualquer vista) abre o painel: detalhes, "usado por" e "usa", e as decisões.

### 5.4 Decisões e impacto

- **Manter / Alterar (com nota) / Remover** em cada item; gravadas em `mocks.json` `review` por
  `POST /_kit/review` (mesmas regras do `/_kit/choice`: mesma origem, JSON, 64 KB).
- **Impacto:** remover um item risca o que depende dele (fecho transitivo pelo grafo), marca
  "ajustar" o que só o chamava ou referenciava, e conta-o
  ("Remover coupons risca 1 fluxo, 1 endpoint, 1 serviço, 1 ficheiro e a opção Cupões da
  mock"). Remover uma funcionalidade risca tudo o que é dela.
- **Ligação às mocks:** `features[].mockOption` liga a funcionalidade a uma opção de uma mock.
  Remover a funcionalidade na planta desliga e marca a opção na mock; a escolha da mock (opções
  ligadas) aparece na planta.
- **No chat:** `plan decisions <slug>` lista o que o utilizador decidiu; o Claude atualiza o
  modelo, aplica as remoções (`plan resolve <slug>`), trata as alterações e limpa-as (`plan decisions <slug> --id <id> --action none`) e volta a mostrar. Ciclo
  igual ao das variantes.

## 6. Estado atual e adaptador

- `plan current` imprime o estado atual no modelo da planta.
- **Adaptador `web-foundation`** (deteta `server/db/schema/` e `shared/utils/permissions.ts`):
  tabelas e colunas de `mysqlTable(...)` (tipos, `primaryKey`, `references`, `index`),
  endpoints dos nomes de ficheiro em `server/api/**` (`index.post.ts`, `[id].patch.ts`),
  serviços e símbolos dos `export` de `server/**/*.ts` e `shared/**/*.ts` (funções, classes,
  interfaces, tipos, com a assinatura da linha), eventos de `realtime.publish`,
  recursos e ações da matriz de permissões. Leitura por expressões regulares, sem dependências;
  o que não percebe fica de fora e é dito.
- **Outros projetos:** sem adaptador, o Claude lê o código para escrever a planta, e `plan verify`
  passa para um checker em modo `verify`.
- Com estado atual, a vista Dados mostra as tabelas existentes que a planta toca, e o Mapa pode
  mostrar o projeto inteiro esbatido à volta da planta.

## 7. Scripts

`atelier.mjs plan ...`:

- `plan new <slug> --title "…" [--mock <slug>]`: cria o `.plan.json` mínimo (as opções da mock
  viram funcionalidades) e a página, regista.
- `plan check [<slug>]`: valida o modelo (ids únicos, referências que existem, `status`
  válidos, ficheiros com `implements`, fluxos com nós conhecidos); entra no `check` geral.
- `plan current`: imprime o estado atual com o adaptador.
- `plan diff <slug>`: planta contra estado atual.
- `plan impact <slug> --id <id>`: o que cai com a remoção.
- `plan decisions <slug> [--id <id> --action keep|change|remove|none --note "…"]` e
  `plan resolve <slug>`.
- `plan status <slug> --status <estado>` e `plan page <slug>`.
- `plan briefs <slug>`: as áreas e um brief por área para a construção (secção 8).
- `plan verify <slug>`: depois da construção, o que da planta não está no código (com o
  adaptador, ou a lista para um checker).

## 8. Construção e conferência

- **Áreas** saem da planta: `dados` (tabelas e migrações), `api` (endpoints e serviços),
  `ui` (ecrãs das mocks), ou uma por funcionalidade quando são independentes. Duas áreas nunca
  partilham ficheiros (`files[].path`); `plan briefs` recusa uma divisão que partilhe.
- Mais de uma área: crew (worktrees, `worktrees.mjs`, como hoje). Uma área: a sessão faz, ou um
  developer com o brief.
- Cada brief leva os itens da área com os esqueletos, as decisões, as mocks e o tema escolhidos.
- **Conferência:** `plan verify` e um checker confirmam cada item contra o código; o veredicto
  cita o que falta ou o que foi removido e ficou. A planta e as mocks ligadas passam a
  `implementada`.

## 9. Testes

Node, como os atuais:

- `plan.mjs`: validação (nomes de símbolos únicos, `for`/`calls` que existem ou são externos),
  grafo, impacto transitivo e "ajustar", diff, decisões, divisão em áreas.
- Adaptador: ler o `templates/nuxt-base` real (tabelas `notes`, `users`; endpoints de
  `server/api/notes`; eventos `notes.*`).
- `serve`: `POST /_kit/review`.
- Plugin: agentes `atelier:*` com modelo e esforço; a skill cita ficheiros que existem;
  `mock-kit` e `dev-crew` fora do marketplace.

No browser, numa pasta descartável: as cinco vistas, remover com impacto, ligação a uma mock,
gravar decisões e recarregar.

## 10. Fora de âmbito

- Gerar código completo a partir da planta.
- Editar a planta à mão no browser (o modelo é escrito pelo Claude; o browser decide).
- Adaptadores para outros stacks (ficam para depois, um ficheiro cada).
- Migrações de BD geradas pela planta (a construção usa as ferramentas do projeto, por exemplo
  `npm run db:generate`).
