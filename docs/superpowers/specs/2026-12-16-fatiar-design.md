# fatiar — design

> Plugin que corta uma tarefa em fases verticais e incrementais: cada fase mexe ao mesmo tempo na base de dados, na lógica, na API e no visual e deixa a app a funcionar. Guarda o plano e o estado de cada fase no projeto, desenha a matriz fase × camada, e, só depois de perguntar, cria ou atualiza um quadro no Trello com as listas Info, Ideias, Deadlines, Fases ou Plataformas, Todo, Doing, Review e Done.

Updated: 2026-12-16

Estado: aprovada pelo utilizador (2026-12-16), com as opções recomendadas. Fases 1 a 3 feitas
(2026-12-16); plano em `docs/superpowers/plans/2026-12-16-fatiar.md`.

## 1. Objetivo

Com IA, o trabalho deixou de ser «primeiro a fundação, depois o resto» e passou a ser progressão
por atualizações diferenciais: cada passo muda um bocado da base de dados, do código, da lógica e
do visual ao mesmo tempo, e a app continua a funcionar entre passos. Falta uma forma de cortar uma
tarefa nestes passos, com regras que evitem partir dados ou deixar a app a meio, e de acompanhar o
estado de cada um, no projeto e, quando se quer, num quadro do Trello.

## 2. Decisões do utilizador (2026-12-16)

1. **Nome:** `fatiar`.
2. **Lugar:** plugin próprio.
3. **Lista 4 do Trello:** «Fases» por omissão; «Plataformas» (web, mobile, API...) quando o projeto
   tem várias apps. Pergunta por projeto e guarda a resposta.
4. **Cartões:** um cartão por fase, com uma checklist por camada.
5. **Sincronização:** envia o plano para o Trello e lê de volta o estado dos cartões.
6. **Crew do atelier por fase:** fica para depois, num PR próprio (secção 10).
7. **Trello:** opcional; pergunta sempre antes de criar ou mudar o que quer que seja.

## 3. Onde encaixa

```
lapidar (decidir) → atelier (ver: mocks e planta) → fatiar (cortar em fases) → construir fase a fase → concluir
```

Funciona sozinho, a partir de uma ideia em texto. Quando há mais contexto, usa-o:

- **lapidação fechada:** `lapidar.mjs brief <slug>` dá as decisões e as peças por estado;
- **planta do atelier:** as tabelas, endpoints, serviços, ecrãs e símbolos a criar, mudar ou
  remover;
- **perfil do atelier** (`docs/mocks/project.json`): migrações, permissões, âmbito por empresa,
  componentes e os checks do projeto.

## 4. A fase

Uma fase é a mudança mais pequena que deixa a app a funcionar e com algo que se vê ou se faz.

```json
{
    "id": "F2",
    "title": "Operador anula vendas do próprio dia",
    "goal": "O operador vê o botão Anular nas vendas de hoje e a venda passa a anulada.",
    "layers": {
        "db": [{ "task": "migração 007: vendas.anulada_por, anulada_em (nullable)", "kind": "expand" }],
        "logic": [{ "task": "anularVenda(): devolve stock, regista quem anulou" }],
        "api": [{ "task": "POST /api/empresas/:empresaId/vendas/:id/anular com vendas:update e data de hoje" }],
        "ui": [{ "task": "botão Anular na lista e no detalhe, confirmação, estado anulada" }],
        "permissions": [{ "task": "operador: vendas:update" }],
        "i18n": [{ "task": "textos pt-PT e en-US" }],
        "docs": [{ "task": "docs/domain/vendas.md: regra da anulação no dia" }]
    },
    "doneWhen": ["um operador anula uma venda de hoje e o stock volta", "uma venda de ontem não mostra o botão"],
    "verify": ["bun run typecheck", "bun run build", "à mão: anular como operador e como admin"],
    "dependsOn": ["F1"],
    "risk": "médio: mexe no stock",
    "rollback": "esconder o botão (permissão); a coluna nova fica, vazia",
    "flag": null,
    "platform": null,
    "status": "todo",
    "due": "2026-12-20"
}
```

- **Camadas:** `db`, `logic`, `api`, `ui`, `permissions`, `i18n`, `tests`, `docs`. Só aparecem as
  que a fase toca. `tests` só quando o projeto tem testes (perfil ou `package.json`).
- **Estado:** `todo`, `doing`, `review`, `done`, na fase e em cada tarefa. Uma fase passa a `done`
  só com todas as tarefas em `done` e o `verify` feito.
- **Tarefas de BD** têm `kind`: `expand` (acrescentar), `migrate` (preencher, mudar dados) ou
  `contract` (remover o antigo).

## 5. Regras do corte

1. **Cada fase deixa a app a funcionar** e entregável: os checks do projeto passam no fim de cada
   uma.
2. **Base de dados em expandir/contrair:** primeiro acrescenta (colunas que aceitam vazio, tabelas
   novas), depois preenche e passa a usar, e só numa fase posterior remove o antigo. Um
   `contract` nunca vem na mesma fase que o `expand` correspondente, nem antes de todas as fases
   que deixam de usar o antigo.
3. **Vertical:** nenhuma fase fica só numa camada, exceto quando é inevitável (uma migração de
   dados, uma limpeza), e o motivo fica escrito.
4. **O que está a meio fica escondido:** atrás de uma flag ou de uma permissão, nunca exposto a
   meio.
5. **Ordem:** primeiro o que dá mais valor e reduz mais risco (o caminho principal de ponta a
   ponta, mesmo que simples), depois os casos à volta, e por fim o polimento.
6. **Migrações** seguem o padrão do projeto (perfil: `pattern`, numeração); duas fases nunca usam
   o mesmo número.
7. **Do tamanho de um PR:** uma fase grande demais para se rever de uma vez parte-se em duas.

O `check` do script valida as regras que se conseguem ver nos dados: dependências que existem e
sem ciclos, `contract` depois do `expand` e de quem usa o antigo, fases só numa camada sem motivo,
números de migração repetidos, `done` com tarefas por fazer.

## 6. Como se usa

1. O utilizador pede («fatia isto», «divide em fases», «plano incremental para X»), ou o fecho do
   `lapidar` ou a aprovação da planta do atelier sugerem o passo.
2. O agente lê o que existe (código, `docs/`, a lapidação, a planta, o perfil) e propõe as fases.
3. Mostra o plano:
   - **matriz fase × camada**: em cada célula o que a fase faz nessa camada;
   - **linha do tempo** com as dependências e os prazos;
   - desenhados inline quando a sessão o permite (SVG, widget); em texto noutro caso (tabela
     Markdown e `F1 → F2 → F3`).
4. O utilizador ajusta (juntar, partir, reordenar, mudar o «feito quando») e aprova. As escolhas
   com 2 a 4 opções curtas vão pela ferramenta de perguntas clicáveis.
5. **Trello:** pergunta se quer o plano num quadro (secção 7). Só avança com um sim.
6. Durante a construção, o estado avança com `fatiar.mjs move`, e a lista do Trello acompanha
   quando está ligado.

## 7. Trello

### 7.1 Listas por omissão

| # | Lista | O que leva |
|---|---|---|
| 1 | Info | um cartão com o resumo, o objetivo, os links da spec, da lapidação e da planta, e as decisões |
| 2 | Ideias | alternativas não escolhidas e ideias para depois (da lapidação ou ditas pelo caminho) |
| 3 | Deadlines | um cartão por prazo, com a data e as fases que dependem dele |
| 4 | Fases (backlogs) ou Plataformas | um cartão por fase, com uma checklist por camada; com plataformas, um cartão por plataforma com as fases dela |
| 5 | Todo | as fases prontas a começar (dependências feitas) |
| 6 | Doing | a fase em curso |
| 7 | Review | a fase à espera de revisão ou do PR |
| 8 | Done | as fases fechadas |

- O cartão de uma fase sai da lista 4 para Todo quando as dependências estão feitas, e depois anda
  de lista em lista com o estado.
- As **etiquetas** dizem as camadas que a fase toca: BD, Lógica, API, UI, Permissões, i18n,
  Testes, Docs.
- **Data** do cartão: o `due` da fase. A descrição tem o objetivo, o «feito quando», o `verify`,
  o risco e como desfazer.
- **Fases ou Plataformas:** na primeira vez num projeto, pergunta qual (com «Fases» recomendado
  quando há uma só app) e guarda em `docs/fases/trello.json`.

### 7.2 Perguntar sempre

Criar ou mudar um quadro é uma ação para fora do projeto. Antes de qualquer escrita no Trello, o
agente mostra exatamente o que vai fazer e espera por um sim:

- quadro novo ou um quadro existente (qual, pelo nome);
- as listas a criar, e as que já existem e se reaproveitam (pelo nome, sem duplicar);
- os cartões, as checklists e as etiquetas a criar ou mudar.

Um sim vale só para o que foi mostrado. Cada sincronização seguinte que escreve volta a mostrar o
que muda e a perguntar. Nunca apaga cartões nem listas: o que sai do plano é arquivado, e só com
um sim.

### 7.3 Sincronização

- **Enviar:** cria ou atualiza listas, cartões, checklists e etiquetas a partir de
  `docs/fases/<slug>.json`. Os ids do Trello ficam em `docs/fases/trello.json` (quadro, listas,
  cartão por fase), para as sincronizações seguintes atualizarem em vez de duplicarem.
- **Ler de volta:** a lista onde cada cartão de fase está e as checklists marcadas passam para o
  estado das fases e tarefas no JSON. Quando o JSON e o Trello discordam (moveste um cartão à
  mão e o agente avançou a fase), mostra a diferença e pergunta qual fica.
- Usa o conector do Trello da sessão (Claude Code ou chat). Sem conector: diz que não está ligado
  e fica só no projeto.

## 8. Ficheiros e comandos

```
plugins/fatiar/
  .claude-plugin/plugin.json
  README.md
  pack-skill.mjs                 o zip da skill para o chat (como o lapidar)
  skills/fatiar/
    SKILL.md                     cortar, mostrar, aprovar, acompanhar, Trello
    references/rules.md          as regras do corte, com exemplos de expandir/contrair
    references/phase.md          o formato da fase e um plano completo de exemplo
    references/trello.md         listas, cartões, etiquetas, perguntar, sincronizar
    scripts/fatiar.mjs           comandos abaixo, sem dependências
    scripts/*.test.mjs
```

No projeto: `docs/fases/<data>-<slug>.json` (o plano), `docs/fases/<data>-<slug>.md` (gerado) e
`docs/fases/trello.json` (a ligação ao Trello, quando existe).

| Comando | Faz |
|---|---|
| `new <slug> --title "..." [--from-lapidar <slug>]` | cria o plano, com as decisões e peças da lapidação quando dada |
| `set <slug> --file <plano.json>` | grava as fases propostas (validadas) |
| `check [<slug>]` | as regras da secção 5 |
| `status <slug>` | a matriz fase × camada e o estado, em texto |
| `move <slug> <F2> <todo\|doing\|review\|done> [--task <camada>:<n>]` | avança uma fase ou tarefa; recusa `done` com tarefas por fazer |
| `next <slug>` | as fases prontas a começar |
| `md <slug>` | gera o `.md` |
| `mode [phases\|platforms]` | a escolha da lista 4 para o projeto |
| `trello-plan <slug> [--board] [--json]` | o que a sincronização vai criar ou mudar (para mostrar antes de perguntar), ou as operações |
| `trello-apply <slug> --ids <ficheiro>` | grava os ids devolvidos pelo conector em `trello.json` |
| `trello-read <slug> --file <estado.json> [--take trello\|local]` | mostra as diferenças com o estado lido do Trello e, com `--take`, decide qual fica |
| `list` | planos abertos e fechados |

O script não fala com o Trello: prepara o que mostrar e o que enviar, e o agente usa o conector.
Assim o mesmo script serve no Claude Code e no chat.

## 9. No chat

Como o `lapidar`: a skill em zip nas definições da app; sem pasta do projeto, o plano é um
ficheiro para descarregar em cada mudança; o conector do Trello funciona igual.

## 10. Depois deste plugin

- **Crew do atelier por fase:** hoje a crew divide por camada (`data`, `api`, `ui`). Num PR
  próprio, passa a construir uma fase de cada vez, a partir de `docs/fases/<slug>.json`, com as
  camadas dessa fase.
- **`concluir`:** pode mover a fase para Review e Done quando o PR abre e faz merge.

## 11. Testes

- `set` e `check`: dependências inexistentes e ciclos, `contract` antes do `expand` ou na mesma
  fase, fase só numa camada sem motivo, migrações repetidas, `tests` num projeto sem testes;
- `move`: `done` recusado com tarefas por fazer; `next` só com dependências feitas;
- `trello-plan`: listas por omissão, reaproveitar listas existentes pelo nome, Fases ou
  Plataformas, etiquetas por camada, nada apagado;
- `trello-read`: estado vindo do Trello, diferenças mostradas;
- `md` gerado; `plugin.test.mjs` com o SKILL.md, as referências e o zip.

## 12. Fases

1. Plugin, skill, script (`new`, `set`, `check`, `status`, `move`, `next`, `md`, `list`), regras e
   visual em texto e inline.
2. Trello: `trello-plan`, `trello-apply`, `trello-read`, a referência e o fluxo de perguntar.
3. Integrações: `--from-lapidar`, a planta e o perfil do atelier; o zip para o chat.
