# Assistente: propostas num painel ao lado

> As propostas do assistente saem da conversa para um painel lateral que abre e fecha, e o assistente corrige uma proposta pendente no mesmo cartão. O módulo `assistant` já nasce assim, e o atelier parte deste desenho em qualquer mock ou planta com assistente.

Updated: 2026-12-23
Sources: modules/assistant/, skills/web-assistant/SKILL.md, skills/web-assistant-tool/SKILL.md, plugins/atelier/skills/atelier/references/assistant.md, docs/mocks/assistente-propostas.html

## O que mudou

- **Painel lateral** que abre e fecha (a escolha fica guardada); em ecrã pequeno é uma gaveta. O
  botão mostra sempre quantas propostas estão pendentes. Na conversa fica uma linha por proposta.
- **Cartão com campos** («Preço: 10 € → 12 €»): as ferramentas `propose_*` podem devolver `title` e
  `fields`. Sem campos, o cartão mostra a frase (`summary`).
- **`revise_proposal`**: o assistente corrige uma proposta pendente no mesmo cartão, com o valor
  anterior riscado. Uma já aceite ou recusada não muda.
- **Aceitar leva a versão do ecrã** (`{ version }` no `claim`). Se o assistente a mudou entretanto,
  nada é gravado (409 `assistant.proposal_changed`) e o cartão mostra os valores novos.
- **«Aceitar todas»**, pela ordem em que foram feitas; para na primeira que não fique feita.
- Números por conversa (#1, #2), iguais na página e para o modelo. O motivo de uma falha fica no
  cartão.
- Colunas novas em `assistant_proposals`: `title`, `fields`, `version`, `previous_summary`, `error`.
- Corrigido: os erros do chat apareciam sempre como falha de rede ou erro desconhecido, porque o
  código do erro era lido no sítio errado.
- Atelier: referência `assistant.md`, usada nas mocks, plantas e conferência.
- Versões: web-foundation 0.2.0, atelier 0.6.0.

## Porquê

O eu-modelo e o eu-giro redesenharam os dois a mesma coisa, porque o módulo punha os cartões
dentro das mensagens. Junta o melhor de cada um: o painel e a revisão do eu-modelo, os campos e a
proteção da versão do eu-giro.

## Projetos que já têm o assistente

Não mudam sozinhos: os ficheiros do módulo são copiados. Os passos estão na skill `web-assistant`
(«Updating a project that already has it»).
