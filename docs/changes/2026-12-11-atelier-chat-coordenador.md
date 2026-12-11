# atelier: o chat é o coordenador

> Na crew do atelier, a sessão com que o utilizador fala passa a coordenar, no modelo que o utilizador escolheu; o agente `atelier:coordinator` sai.

Updated: 2026-12-11
Sources: plugins/atelier/, docs/settings.md, docs/superpowers/specs/2026-12-10-atelier-design.md

## O que mudou

- O chat divide o trabalho, lança um developer por peça, revê o diff e faz o commit do que
  aceita na branch da área. Uma peça volta no máximo 2 vezes; depois o chat decide ou pergunta.
- O modelo do coordenador é o que o utilizador escolheu. Numa execução grande o chat pode
  recomendar uma vez um modelo mais forte (`/model`), mas nunca o troca nem para à espera.
- O agente `atelier:coordinator` foi removido. Ficam `developer`, `checker` e `scribe`.
- `crew.models` passa a `developer sonnet, checker haiku, scribe opus` e `crew.limits` a
  `developer N, checker N`.
- Briefs sem `Branch:` nem `Quota:`. A crew fica com dois níveis (developer e o seu checker).
- atelier 0.2.0.

## Porquê

O utilizador quer acompanhar a coordenação no chat em que está, e o modelo é escolha dele.
Um coordenador num subagente escondia a divisão e a revisão do trabalho.

## Docs atualizados

- `plugins/atelier/skills/atelier/references/crew.md`, `crew-brief.md` e `crew-docs.md`
- `plugins/atelier/README.md` e as descrições de `developer` e `scribe`
- `docs/settings.md`, `docs/architecture/overview.md`
- `docs/superpowers/specs/2026-12-10-atelier-design.md` (decisão 7)

## Seguimento

Nenhum.
