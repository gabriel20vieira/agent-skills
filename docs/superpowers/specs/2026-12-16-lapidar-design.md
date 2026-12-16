# lapidar — design

> Plugin que lapida uma ideia de alteração em rondas até não sobrarem dúvidas nem contradições. Compara o que a app tem com o que se pretende, aponta contradições (incluindo docs errados), propõe alternativas e lembra o que costuma ficar esquecido. Cada pergunta vem explicada e com um visual. Por omissão trabalha em texto; abre o browser só quando o utilizador pede. As decisões ficam guardadas para serem lembradas mais tarde, e no fim os docs são corrigidos.

Updated: 2026-12-16

Estado: aprovada pelo utilizador (2026-12-16), com as propostas da secção 12. Fases 1 a 3 feitas
(2026-12-16). Plano em `docs/superpowers/plans/2026-12-16-lapidar.md`.

## 1. Objetivo

Hoje uma alteração longa ou que precisa de verificação faz-se num ciclo manual com o agente:

1. o utilizador propõe a alteração;
2. o agente vê o que existe na app e o que é para mudar;
3. o utilizador pede alternativas, sugestões e outras visões;
4. o agente faz perguntas e o utilizador responde;
5. repete-se até não haver colisões nem contradições.

No caminho a ideia evolui, os docs podem estar errados (e induzem o agente em erro), as decisões ficam espalhadas pela conversa e perdem-se numa compactação, e o mesmo tema volta noutra sessão sem ninguém lembrar o que já se decidiu. O `lapidar` dá forma a este ciclo: cada ronda tem sempre a mesma estrutura, fica gravada, e as decisões ficam num registo que o agente consulta.

## 2. Decisões do utilizador (2026-12-16)

1. **Nome:** `lapidar`.
2. **Lugar:** plugin próprio, à parte do atelier.
3. **Interface:** texto por omissão; browser só quando o utilizador pede. As duas formas leem e escrevem o mesmo estado.
4. **Docs errados:** no fim, com tudo esclarecido, o agente corrige os docs sem pedir permissão, para que fique tudo registado como está decidido.
5. **Memória:** as decisões tomadas ao longo do tempo ficam guardadas, para o agente poder dizer «antes disseste isto, agora queres aquilo» e perguntar qual fica.
6. **Visuais:** um esquema ou sugestão desenhado inline no chat (SVG, widget) e escolhas clicáveis, sempre que ajudem; o texto fica para quando a sessão não desenha.
7. **Onde corre:** no Claude Code e também no chat normal (claude.ai, app Claude), com a skill carregada em zip (secção 5.3).

## 3. Como se usa

O utilizador descreve a ideia em palavras suas, por exemplo «quero que as vendas possam ser anuladas pelo operador, mas só no próprio dia». A skill carrega sozinha quando o pedido é uma alteração longa, ambígua ou que precisa de verificação; também pode ser pedida pelo nome («lapida isto»).

Cada lapidação tem um slug e vive em `docs/lapidar/<aaaa-mm-dd>-<slug>.json`. Pode ser retomada noutra sessão («continua a lapidação das vendas»).

## 4. A ronda

Cada ronda tem quatro blocos, sempre pela mesma ordem. Um bloco sem nada a dizer é omitido.

### 4.1 O que há e o que se quer

Uma tabela por peça tocada: ecrã, regra de negócio, endpoint, tabela ou coluna, permissão, job. Cada linha diz o que existe hoje, o que se pretende e o estado: **existe** (fica igual), **muda**, **nova** ou **sai**.

O «o que existe» vem do código e dos `docs/`, nunca de memória, com o ficheiro de onde veio. Quando o atelier está instalado e o projeto tem perfil (`docs/mocks/project.json`), usa o `atelier.mjs plan current` para ler tabelas, endpoints e permissões; senão lê o código diretamente.

### 4.2 Contradições

Cada contradição mostra as duas fontes, com `ficheiro:linha` ou a ronda e a decisão, e diz qual parece certa e porquê. Há quatro tipos:

- **docs × código**: o docs-keeper (ou outra pessoa) escreveu algo que o código não faz;
- **pedido × pedido**: o que o utilizador disse nesta ronda contraria uma ronda anterior;
- **pedido × registo**: contraria uma decisão guardada de outra altura (secção 6);
- **decisão × decisão**: duas decisões que não podem ser verdade ao mesmo tempo.

Uma contradição só fica resolvida com uma resposta. Nunca é resolvida em silêncio.

### 4.3 Alternativas e esquecidos

- **Alternativas:** outras formas de chegar ao mesmo resultado, cada uma com prós, contras e custo.
- **Esquecidos:** uma lista de verificação do que costuma faltar, adaptada ao projeto: permissões e papéis, âmbito por empresa, migrações, dados cifrados, estados e transições, estados vazios e erros, auditoria, i18n, tempo real, testes (só se o projeto os tem), documentação. Com o atelier e um perfil, usa as regras do perfil. Só aparece o que se aplica.
- **Vizinhos:** funcionalidades próximas que beneficiam da mudança ou que ela pode partir.

### 4.4 Perguntas

Numeradas pela ronda (`P2.3` é a terceira pergunta da ronda 2). Cada uma tem:

- **pergunta**, curta;
- **porquê**: o que muda consoante a resposta, em linguagem simples;
- **opções**, com a recomendada marcada e a razão;
- **impacto**: o que cada opção decide ou invalida (outras decisões, peças da tabela 4.1);
- **visual**: um antes/depois, uma tabela comparativa ou um fluxo.

O utilizador responde a todas, a algumas («P2.1 a, P2.3 b, o resto como recomendas») ou com texto livre. Cada resposta passa a decisão (secção 6). Uma resposta que abre dúvidas novas gera perguntas na ronda seguinte.

## 5. Texto e browser

### 5.1 Texto (por omissão)

A ronda vai no chat, em Markdown que se lê bem num terminal e no telemóvel:

- a tabela 4.1 como tabela Markdown;
- as contradições como lista, com as fontes em código;
- os visuais em texto: tabelas antes/depois, fluxos numa linha (`rascunho → emitida → paga`), árvores curtas;
- as perguntas numeradas, cada uma com o porquê e as opções.

As respostas vêm no chat. O agente grava-as com o script (secção 8) antes de preparar a ronda seguinte.

### 5.2 Browser (só a pedido)

Quando o utilizador pede («mostra no browser», «abre a lapidação»), `lapidar.mjs serve` abre uma página com o mesmo estado:

- separador por ronda, e um separador Decisões com o registo;
- visuais desenhados: Mermaid para fluxos, estados e antes/depois; tabelas com as linhas marcadas por estado;
- perguntas com as opções clicáveis e um campo de nota; a resposta grava-se no JSON (POST ao servidor local, só da mesma origem, como no atelier);
- as contradições lado a lado, com as duas fontes.

A página é HTML sem build: Vue 3 e Tailwind por CDN, com as versões fixadas, e não depende do atelier. O que se responde no browser aparece ao agente na mensagem seguinte (`lapidar.mjs status` mostra as respostas novas). O chat continua a ter o resumo em texto.

### 5.3 No chat (claude.ai, app Claude)

A mesma skill, carregada como zip nas definições de skills da app. Não há pasta do projeto nem
servidor local, por isso:

- **O que há** vem do que o utilizador cola ou carrega (ficheiros, docs, capturas) ou de um
  repositório ligado; as peças que não deu para confirmar ficam ditas na ronda, com o pedido do
  ficheiro.
- **Estado:** o agente trabalha numa pasta sua (`docs/lapidar/`, `docs/decisions/`) e corre o
  script quando há Node; sem Node, mantém o mesmo JSON à mão.
- **Memória entre conversas:** no fim de cada ronda o utilizador recebe o JSON da lapidação e o
  `register.json` como ficheiros. Na conversa seguinte volta a carregá-los, ou guarda o
  `register.json` no conhecimento de um Project para todas as conversas o terem.
- **A página** é a mesma, num só ficheiro HTML com os dados lá dentro (`lapidar.mjs page`),
  mostrada como artifact; as respostas dadas nela juntam-se num texto para colar no chat.
- **No fecho**, os docs corrigidos e a spec são ficheiros para descarregar, com a indicação de
  que ficheiro substituem.

## 6. Memória de decisões

### 6.1 O registo

`docs/decisions/register.json` é a fonte, com uma entrada por decisão:

```json
{
    "id": "D-2026-12-16-03",
    "date": "2026-12-16",
    "topic": ["vendas", "anular", "permissões"],
    "statement": "O operador pode anular vendas, só no próprio dia.",
    "why": "Erros de caixa são corrigidos no dia; depois disso é o admin.",
    "source": "docs/lapidar/2026-12-16-anular-vendas.json#P2.1",
    "status": "active",
    "supersedes": ["D-2026-11-02-07"]
}
```

`status` é `active` ou `superseded` (com `supersededBy`). Uma decisão nunca é apagada: quando muda, a antiga fica marcada e aponta para a nova, para se ver a história.

`docs/decisions/register.md` é gerado a partir do JSON (uma tabela por tema, só com as ativas, e uma secção com as substituídas). É ele que o docs-keeper indexa no `CLAUDE.md`. As decisões grandes, que mudam a arquitetura ou uma regra de negócio, ganham também o ficheiro próprio do docs-keeper (`docs/decisions/<aaaa-mm-dd>-<slug>.md`: contexto, decisão, consequências, alternativas).

### 6.2 Lembrar

No início de cada ronda, o agente procura no registo as decisões dos temas tocados (`lapidar.mjs recall <palavras>`). Quando o pedido contraria uma decisão ativa, diz-o assim, como contradição do tipo pedido × registo:

> Em 2026-11-02 (D-2026-11-02-07, vendas) ficou decidido «só o admin anula vendas», porque «a anulação mexe no stock e na faturação». Agora pedes que o operador também anule. Fica o novo (substitui a D-2026-11-02-07) ou mantém-se o antigo?

A resposta atualiza o registo: a decisão nova com `supersedes`, a antiga como `superseded`.

## 7. Fecho

A lapidação fecha quando não há perguntas abertas, contradições por resolver nem colisões entre decisões. Antes de fechar, o agente mostra o resultado final (a tabela 4.1 com as decisões, sem perguntas) e o utilizador diz que está bem. Depois, sem mais pedidos de permissão:

1. **Decisões:** grava as decisões no registo e gera o `register.md`; cria os ficheiros de decisão das grandes.
2. **Docs:** corrige os `docs/` que estavam errados ou desatualizados face ao que ficou decidido, seguindo a organização do docs-keeper quando o projeto a usa (categorias, `Updated:`, índice no `CLAUDE.md`).
3. **Spec:** escreve a spec da alteração (`docs/superpowers/specs/` quando o projeto usa essa pasta, senão `docs/`), na língua dos docs do projeto.
4. **Registo de alterações:** uma entrada em `docs/changes/` quando o projeto a tem.
5. **Próximo passo:** diz o que se segue: implementar, ou passar ao atelier (mocks e planta) quando está instalado e a alteração tem ecrãs ou dados.

Não faz commit nem push: isso segue o `git.pushAndPr` do `docs/settings.md`, como o resto do trabalho.

## 8. Ficheiros e comandos

```
plugins/lapidar/
  .claude-plugin/plugin.json
  README.md
  skills/lapidar/
    SKILL.md                     a ronda, texto e browser, memória, fecho
    references/round.md          formato de cada bloco, com um exemplo completo em texto
    references/forgotten.md      a lista de esquecidos, por tipo de projeto
    references/decisions.md      o registo, como lembrar e substituir
    references/close.md          o fecho, docs e spec
    scripts/lapidar.mjs          comandos abaixo, sem dependências
    scripts/page.mjs             a página num só ficheiro HTML, com os dados embutidos
    scripts/serve.mjs            servidor local da página
    scripts/*.test.mjs
  pack-skill.mjs                 o zip da skill para o chat (claude.ai)
```

`lapidar.mjs`:

| Comando | Faz |
|---|---|
| `new <slug> --title "..."` | cria `docs/lapidar/<data>-<slug>.json` |
| `round <slug>` | abre uma ronda nova (o agente escreve os blocos no JSON) |
| `answer <slug> P2.1 --option a [--note "..."]` | grava uma resposta e cria a decisão |
| `status <slug>` | perguntas abertas, contradições por resolver, respostas novas vindas do browser |
| `recall <palavras>` | decisões ativas e substituídas sobre esses temas |
| `register` | gera `docs/decisions/register.md` a partir do JSON |
| `check [<slug>]` | valida o JSON: ids, opções, decisões que se contradizem, `supersedes` partidos |
| `close <slug>` | recusa se houver algo aberto; senão marca fechada e grava as decisões |
| `serve <slug>` | abre a página no browser, com as respostas a voltar ao JSON |
| `page <slug> [--out]` | escreve a página num só ficheiro HTML (para o chat) |
| `hints` | o que não esquecer neste projeto, a partir do perfil do atelier |
| `brief <slug> [--out]` | o brief para as mocks e a planta do atelier |
| `list` | lapidações abertas e fechadas |

## 9. Relação com o resto

- **atelier:** independente. Quando está instalado, o `lapidar` usa o `plan current` e as regras do perfil para o «o que há» e os esquecidos, e no fim sugere o atelier para mocks e planta. O brief do atelier pode partir de uma lapidação fechada.
- **docs-keeper:** o fecho segue as suas categorias e índice. O registo de decisões vive em `docs/decisions/`, a categoria que o docs-keeper já tem.
- **superpowers:brainstorming:** faz uma pergunta de cada vez para uma ideia nova e acaba numa spec. O `lapidar` serve para mudar o que já existe: lê o estado atual, deteta contradições, guarda decisões entre sessões e corrige os docs.
- **concluir:** nada muda.

## 10. Testes

Testes Node, como nos outros plugins:

- `new`, `round`, `answer`, `close` sobre um projeto temporário;
- o registo: substituir uma decisão marca a antiga, nunca apaga, e o `recall` encontra as duas;
- o `check` deteta ids repetidos, respostas a opções inexistentes, contradições que apontam para perguntas que não existem, uma decisão substituída que continua ativa e `supersedes` para decisões que não existem;
- o `close` recusa com perguntas abertas;
- `register.md` gerado com as ativas e as substituídas;
- o servidor aceita só POST da mesma origem e em JSON;
- `plugin.test.mjs`: o SKILL.md cita só ficheiros que existem, e a versão.

## 11. Fases

1. Plugin, skill em modo texto, JSON da lapidação, registo de decisões com `recall`, `check` e `close`, e o fecho que corrige docs.
2. Página no browser (`serve`), com as respostas a voltar para o JSON.
3. Integração com o atelier quando instalado (`plan current`, regras do perfil, passagem para mocks e planta).

## 12. Decisões do utilizador (secção 12, 2026-12-16)

1. **Onde fica a lapidação:** `docs/lapidar/`, no repo e com histórico no git.
2. **Registo de decisões:** um só por projeto, em `docs/decisions/register.json`.
3. **Ordem das fases:** a da secção 11, com o browser na fase 2.
