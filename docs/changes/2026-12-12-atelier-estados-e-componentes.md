# atelier: estados, numerações, componentes do projeto e theme.map

> Fase 3 da spec dos projetos reais: a planta passa a desenhar os estados de uma coluna e as numerações. As mocks usam os componentes do projeto e o brief de `ui` aponta para eles. O `theme export` escreve os nomes de tokens do projeto.

Updated: 2026-12-12
Sources: plugins/atelier/skills/atelier/assets/kit/plan.js, plugins/atelier/skills/atelier/assets/kit/plan-page.js, plugins/atelier/skills/atelier/templates/plan.html, plugins/atelier/skills/atelier/scripts/plan.mjs, plugins/atelier/skills/atelier/scripts/project.mjs, plugins/atelier/skills/atelier/scripts/kit.mjs, plugins/atelier/skills/atelier/scripts/themes.mjs, plugins/atelier/skills/atelier/scripts/atelier.mjs, plugins/atelier/skills/atelier/scripts/states.test.mjs, plugins/atelier/skills/atelier/references/plan.md, plugins/atelier/skills/atelier/references/mocks.md, plugins/atelier/skills/atelier/references/theme-lab.md

## What changed

- **Estados.** `tables[].states` guarda os valores de uma coluna, o estado inicial, os finais e as transições. Cada transição pode ter um `by` (o endpoint que a faz), e `from: "*"` significa qualquer estado.
  - Nos Dados aparece um diagrama de estados.
  - Os estados caem com a coluna.
  - Se o endpoint de uma transição cair, os estados não caem: ficam marcados para ajustar.
- **Numerações.** `sequences[]` guarda o formato (por exemplo `FT AAAA/NNNN`), a tabela, o âmbito e quando reinicia. Aparecem listadas nos Dados.
- **Componentes do projeto.**
  - Comando novo: `atelier.mjs project components` lista os componentes do projeto. Usa o prefixo `App` quando o projeto o tem e segue as pastas aninhadas, como o Nuxt faz.
  - Um componente das mocks com o mesmo nome de um do projeto fica ligado ao ficheiro do projeto, no `components.json` e no índice.
  - Na área `ui`, o `plan briefs` diz para usar esses ficheiros e para criar os componentes novos com o prefixo do projeto.
  - Nos eu-* o comando encontra 12 componentes (eu-conto) e 11 (eu-giro). No mauricio encontra 9, em `App/`.
- **Temas.** `theme.map` no `project.json` renomeia os tokens no `theme export`. Um nome vazio deixa o token de fora, e `--raw` exporta com os nomes do atelier.

## Why

Os projetos reais têm estados com regras (obras, vendas, faturas) e numerações por empresa e por ano. Têm também os seus próprios componentes `App*`, e no mauricio os seus próprios tokens. Sem isto, a planta não mostrava como uma linha muda de estado, e a crew acabava por refazer componentes que o projeto já tem.

## Docs updated

- `references/plan.md`: estados e numerações.
- `references/mocks.md`: dar às mocks o nome do componente do projeto.
- `references/theme-lab.md`: `theme.map` e `--raw`.
- README do atelier, plano (fase 3 marcada como feita) e estado da spec.

## Follow-ups

- Fase 4: a crew passa a usar os checks e a instalação do perfil, a branch de integração e `--env`.
