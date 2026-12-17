# atelier: mudanças pequenas mostradas inline

> Uma mudança pequena (um botão, um badge, um estado vazio, um texto) já não precisa de uma mock inteira: o atelier desenha as alternativas lado a lado no chat, com os tokens do projeto, e pede uma escolha clicável.

Updated: 2026-12-17
Sources: plugins/atelier/skills/atelier/SKILL.md, plugins/atelier/skills/atelier/references/inline.md, plugins/atelier/skills/atelier/references/brief.md, plugins/atelier/skills/atelier/references/mocks.md, plugins/atelier/README.md

## O que mudou

- Referência nova `references/inline.md`: quando usar (uma peça, 2 a 4 alternativas que mudam o
  aspeto, o texto ou o sítio, sem ecrã, fluxo, dados ou API novos), como (ler o código e os
  tokens do tema, desenhar A, B, C no chat, uma linha de prós e contras por alternativa, uma
  pergunta com escolhas clicáveis e a recomendada em primeiro) e o que fazer sem ferramenta de
  desenho (esboço em texto ou tabela).
- A skill passa a ter este caminho na lista dos casos, e o brief e a fase dos ecrãs apontam para
  ele.
- Nada é escrito em `docs/mocks/` nem no `mocks.json`.
- atelier 0.4.0.

## Porquê

Para uma peça pequena, montar uma mock, servir, verificar no browser e tirar capturas custa mais
do que a decisão vale. O desenho inline chega para escolher.

## Docs atualizados

README do atelier.
