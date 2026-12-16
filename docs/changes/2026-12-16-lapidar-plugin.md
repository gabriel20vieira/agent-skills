# lapidar: lapidar uma ideia em rondas

> Plugin novo, `lapidar`: lapida uma alteração em rondas (o que há e o que se quer, contradições, alternativas e esquecidos, perguntas explicadas com um visual) até nada ficar aberto, guarda cada decisão num registo que o agente lembra mais tarde e corrige os docs no fecho.

Updated: 2026-12-16
Sources: plugins/lapidar/, .claude-plugin/marketplace.json, README.md, CLAUDE.md, docs/architecture/overview.md

## O que mudou

- Plugin `plugins/lapidar/` (0.1.0) com a skill `lapidar` e o script `lapidar.mjs` (`new`,
  `round`, `answer`, `status`, `recall`, `register`, `check`, `close`, `list`), sem dependências.
- Cada lapidação fica em `docs/lapidar/<data>-<slug>.json` no projeto; as decisões num registo
  único, `docs/decisions/register.json`, com o `register.md` gerado. Nada se apaga: uma decisão
  nova substitui a antiga, que fica marcada.
- A ronda mostra-se em texto por omissão, com os visuais desenhados inline quando a sessão o
  permite e as escolhas curtas pela ferramenta de perguntas.
- No fecho, sem pedir permissão: decisões gravadas, docs errados corrigidos, spec e entrada em
  `docs/changes/` escritas.
- A pedido, uma página no browser (`lapidar.mjs serve`): uma aba por ronda e outra de decisões,
  diagramas Mermaid e respostas que voltam ao JSON. `lapidar.mjs page` escreve a mesma página
  num só ficheiro, para o chat.
- Funciona também no chat normal (claude.ai, app Claude), com a skill em zip: lê o que o
  utilizador cola ou carrega e entrega a lapidação e o registo como ficheiros.
- Com o perfil do atelier: `lapidar.mjs hints` (o que não esquecer neste projeto) e
  `lapidar.mjs brief` (o ponto de partida das mocks e da planta).

## Porquê

As alterações longas faziam-se num ciclo manual com o agente, em que as decisões se perdiam
numa compactação, os docs errados induziam o agente em erro e o mesmo tema voltava sem ninguém
lembrar o que já estava decidido. Spec: `docs/superpowers/specs/2026-12-16-lapidar-design.md`.

## Docs atualizados

README da raiz, `CLAUDE.md`, `docs/architecture/overview.md`, spec e plano
(`docs/superpowers/plans/2026-12-16-lapidar.md`).

## Seguimento

Nada pendente da spec. Por experimentar: a skill carregada no claude.ai.
