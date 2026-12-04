# Plano — mock-kit: temas

> Plano de implementação dos temas no mock-kit: dados e cor, temas do projeto, par características + cores na barra, painel Afinar, amostra, escolha, capturas, skill theme-lab e testes.

Spec: `docs/superpowers/specs/2026-12-04-mock-kit-temas-design.md`. Executado inline, na branch
`feat/mock-kit-themes`.

## Ficheiros

```
plugins/mock-kit/skills/
  mock-kit/
    assets/kit/
      color.js            oklch, contraste WCAG, escalas, themeFromBrand, googleFontsUrl (browser e Node)
      aspects.js          o par: características (style) e cores (colors), listas, ids, nome do par
      data/               presets.json, palettes.json, fonts.json, styles.json, motion.json, NOTICE.md
      shell/MockAspectPanel.js   listas de características, cores e temas
      shell/MockThemePanel.js    Afinar: cores, tipografia, forma, movimento, layout; Guardar como tema
      kit.js, shell/MockBar.js, MockFrame.js, MockModal.js, MockToast.js   eixo do tema e movimento
    scripts/
      themes.mjs          themes.json e _kit/themes/<nome>.css: new, save, export, contrast, problems
      kit.mjs, theme.mjs, mock-kit.mjs, serve.mjs, shots.mjs   tema base, amostra, check, choice, POST /_kit/theme
      color.test.mjs, themes.test.mjs, aspects.test.mjs (novos)
    templates/specimen.html   página de amostra só com tokens
    references/themes.md, tokens.md, color.md, typography.md, motion.md, design-brief.md (novas)
  theme-lab/SKILL.md      a skill que conduz o fluxo dos temas
```

## Tarefas

1. **Cor** (`color.js`): ler hex, rgb, hsl e oklch; oklch ↔ sRGB com gamut; contraste e nível;
   pares verificados; escala 50–950; `themeFromBrand` com AA garantido; URL do Google Fonts.
2. **Dados**: presets (tweakcn, 42), paletas (194) e pares de fontes (74) do ui-ux-pro-max,
   conjuntos de características (16) e perfis de movimento escritos por nós; `NOTICE.md` com
   as licenças.
3. **Temas do projeto** (`themes.mjs`): registo, ficheiro por tema com âmbito no frame, tema
   base `atual` no `init`, `theme new|apply|export|contrast|presets|fonts|palettes|palette`.
4. **Head block e check**: links dos temas e das fontes, keyframes de movimento; avisos de
   cores cruas, movimento literal, keyframes sem reduced motion, contraste, famílias a mais,
   ficheiros de tema em falta ou soltos; `check --strict`.
5. **Kit no browser**: o par características + cores (`aspects.js`), escolhas sobre o tema,
   CSS das escolhas e do rascunho com a força certa, fontes carregadas a pedido, Claro/Escuro,
   Reduzir movimento, `mock.layout`.
6. **Barra e painéis**: linha do tema (‹ › por parte, «= Tema»), listas com pesquisa, grupos e
   «Só AA», Afinar com «Guardar como tema»; popups dentro do frame, barra por cima dos modais.
7. **Amostra**: `new <slug> --themes "*"` usa `templates/specimen.html` (navegação lateral ou
   no topo, KPIs, botões, formulário, gráfico, tabela, modal, toasts).
8. **Escolha e capturas**: `picks` na escolha (`setChoice`, `choice --style/--colors`), `shots`
   com `--themes`, `--mode dark` e as escolhas no nome do ficheiro.
9. **Docs e skill**: referências novas, `SKILL.md` do mock-kit, `theme-lab`, README,
   `plugin.json`, spec com o modelo final.
10. **Testes**: os de cima em Node; no browser, numa pasta descartável, trocar características,
    cores e temas com um modal aberto, claro e escuro, gravar um par como tema e recarregar.

## Verificação

- `node --test skills/*/scripts/*.test.mjs plugins/*/skills/*/scripts/*.test.mjs`: 148 a passar.
- Browser (pasta descartável `themes-demo`): listas com 67 características, 245 cores e 51
  temas; «Terra» para um tema inteiro e «Terra + Marca (rosa)» para um par misto; a escolha
  fica em `mocks.json`; «Guardar como tema» cria o tema com os tokens juntos; o modal fica no
  frame ao trocar de tema.

## Por fazer

- `init --update-shell` não apaga ficheiros do kit que deixaram de existir (só importa se um
  ficheiro for retirado depois de publicado).
- Tokens de movimento no `main.css` do `nuxt-base` (follow-up no `web-foundation`).
