# Visão geral do repo

> Como o repo está organizado: um marketplace com seis plugins (web-foundation, atelier, docs-keeper, converge, refine, slice), o que cada um traz e onde vive.

Updated: 2026-12-23
Sources: .claude-plugin/, skills/, templates/, modules/, plugins/

## O que é

Um marketplace de plugins do Claude Code, `gv-agent-skills` (`.claude-plugin/marketplace.json`).
O nome não pode ser `agent-skills`, que está reservado para os marketplaces da Anthropic.

| Plugin | Onde | O que traz |
|---|---|---|
| `web-foundation` | raiz do repo | o template Nuxt 4 em `templates/nuxt-base/`, os módulos opcionais em `modules/` e as skills `web-*` em `skills/` |
| `atelier` | `plugins/atelier/` | uma skill `atelier` por fases (brief, ecrãs, tema, planta, aprovação, construção, conferência); o kit para o browser (Vue 3, Tailwind, Lucide e Mermaid por CDN), o shell de componentes, a página da planta, os dados de temas; `atelier.mjs` (mocks, temas, `plan` e `project`), o perfil do projeto e o adaptador `nuxt-drizzle` (com o web-foundation como perfil); três agentes (`developer`, `checker`, `scribe`), com o chat como coordenador, e `worktrees.mjs` |
| `docs-keeper` | `plugins/docs-keeper/` | a skill `docs-keeper`, as categorias e o formato dos docs, e `docs-index.mjs` |
| `converge` | `plugins/converge/` | a skill `converge`: a sessão coordenadora recolhe os forks, confirma com o utilizador o que está feito, revê, junta na branch de integração, corre a suite completa, faz push, abre o PR e limpa forks, worktrees e branches |
| `refine` | `plugins/refine/` | a skill `refine`: lapida uma ideia em rondas (o que há e o que se quer, contradições, alternativas e esquecidos, perguntas explicadas com um visual) até nada ficar aberto; `refine.mjs` guarda cada refine session em `docs/refine/` e as decisões em `docs/decisions/register.json`, e no fecho os docs são corrigidos |
| `slice` | `plugins/slice/` | a skill `slice`: corta uma tarefa em fases verticais e incrementais (BD, lógica, API e UI juntas, a app a funcionar no fim de cada uma, migrações em expandir/contrair); `slice.mjs` guarda o plano e o estado em `docs/slices/` e prepara o quadro do Trello, que só é escrito depois de perguntar |

## Onde vive cada coisa

- `templates/nuxt-base/`: a app de referência. É a fonte de verdade: as skills apontam para os
  seus ficheiros e nunca copiam código.
- `modules/<nome>/files`: ficheiros que `skills/web-foundation/scripts/apply-module.mjs` copia
  para um projeto; as edições ao núcleo estão na skill do módulo.
- `skills/<nome>/SKILL.md` e `scripts/`: as skills do `web-foundation`.
- `plugins/<plugin>/`: os outros plugins, cada um com o seu `.claude-plugin/plugin.json`,
  `skills/` e, no atelier, `agents/`.
- `docs/`: as preferências (`settings.md`), a arquitetura e os guias, e em `superpowers/` os
  specs e planos de cada funcionalidade.

## Como as peças se ligam

- `docs/settings.md` guarda as preferências de trabalho; as skills dos plugins leem-no e
  perguntam uma vez o que estiver vazio.
- O scribe do atelier segue o layout do docs-keeper quando este está instalado.
- A planta do atelier lê o estado atual de qualquer projeto Nuxt + Drizzle (schema, âmbito por
  empresa, colunas cifradas, rotas com permissão, lógica, migrações) pelo adaptador
  `scripts/adapters/nuxt-drizzle.mjs`, guiado pelo perfil `docs/mocks/project.json`
  (`scripts/project.mjs`); o web-foundation é um perfil dele.
- `refine`, `atelier` e `slice` passam o trabalho uns aos outros: o `refine` esclarece a ideia, o
  `atelier` mostra-a e desenha a planta, o `slice` corta-a em fases, e o atelier constrói e
  confere uma fase de cada vez (`plan phases`, `plan briefs --phase`, `plan verify --phase`, em
  `scripts/phases.mjs`). Cada fase diz as peças da planta que constrói (`items`).
- As decisões do `refine` e do `atelier` ficam num só registo por projeto,
  `docs/decisions/register.json`. Cada plugin instala-se sozinho, por isso leva a sua cópia de
  `scripts/register.mjs`; um teste garante que são iguais.
- O assistente com propostas tem um só desenho: o módulo `modules/assistant` constrói-o nos
  projetos do template, e `references/assistant.md` do atelier descreve-o para as mocks, as
  plantas e os projetos com outra base. A mock aprovada está em
  `docs/mocks/assistente-propostas.html`. Quem mudar um muda o outro.
- O índice de `docs/` no `CLAUDE.md` é escrito por `docs-index.mjs index`, nunca à mão.
