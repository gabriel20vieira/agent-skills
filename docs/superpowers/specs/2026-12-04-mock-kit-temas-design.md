# mock-kit: temas — design

> Temas no mock-kit como eixo próprio, independente das variantes: experimentar cores, tipografia, cantos, espaçamento, sombras, movimento e layout ao vivo nas mocks, com dados e regras de design embutidos, para que o mock-kit seja o único plugin a instalar.

Updated: 2026-12-04
Sources: plugins/mock-kit/

- **Data:** 2026-12-04
- **Estado:** aprovado pelo utilizador (2026-12-04), com as decisões da secção 13; o modelo do
  tema como par (características + cores) foi fixado depois, na mesma data (secção 4.1)
- **Âmbito:** plugin `mock-kit` (shell, scripts, dados, referências) e uma segunda skill
  `theme-lab` no mesmo plugin. Liga-se à skill `web-theme` do `web-foundation` pelo formato de
  exportação.

## 1. Objetivo

Experimentar e fixar temas depressa: animações, transições, cores, tipografia, cantos,
espaçamento, sombras e posicionamento dos elementos. O tema escolhido passa a ser o das mocks e
pode ser exportado para o projeto. As regras e os dados de design (paletas, pares de fontes,
movimento) vêm no plugin. Não é preciso instalar outras skills.

## 2. Decisões do utilizador

- **Dentro do mock-kit**, não num plugin novo: reutiliza o frame, a barra, o `serve`, as
  `shots`, o `check`, a escolha gravada e o `theme.mjs`.
- **Temas independentes das variantes.** As variantes são formas diferentes de implementar. Os
  temas aplicam-se por cima de cada variante. Qualquer combinação variante × opções × tema pode
  ser vista.
- **Mocks só de temas.** Uma mock pode não ter variantes e servir só para comparar temas.
- **Trazer o que há de bom noutras skills**: ideias, regras e dados com licença permissiva,
  reescritos por nós e com atribuição.

## 3. Fontes de referência

Resultado da pesquisa de 2026-12-04. As licenças têm de ser confirmadas de novo antes de copiar
dados (secção 10).

| Fonte | Licença | O que trazemos |
|---|---|---|
| tweakcn (jnsahaj/tweakcn) | Apache-2.0 | Presets de tema shadcn completos (claro e escuro); ideia do verificador de contraste. |
| ui-ux-pro-max (nextlevelbuilder) | MIT | Pares de fontes com URL do Google Fonts; paletas por tipo de produto; presets de movimento (adaptados para CSS); pesquisa local em dados em vez de pôr tudo no prompt. |
| Impeccable (pbakaus/impeccable) | Apache-2.0 | Modos por tipo de superfície (app vs site); tabela de durações; regras determinísticas de "UI genérica" para o `check`. |
| emilkowalski/skills | MIT | Decidir a animação pela frequência e pelo propósito; nunca inventar curvas; reduced-motion sempre. |
| oklch-skill (jakubkrehel) | MIT | Algoritmo de paletas em oklch (escala de luminosidade, croma em % do máximo, escuro espelhado). |
| hue (dominikmartn/hue) | MIT | Contrato do tema: primitivos → tokens semânticos → saídas. |
| frontend-design (Anthropic) | Apache-2.0 | Brief antes de construir (paleta com nome, papéis das fontes, conceito de layout) e revisão no fim. |
| taste-skill (Leonxlnx) | MIT | Valores concretos para hover e elevação; verificação no browser a várias larguras (já temos as `shots`). |

Fora: GSAP, plugins presos a Figma ou a APIs externas, vídeo e ajuste de curvas por vídeo,
bibliotecas de efeitos para landing pages, e conteúdo de livros comerciais (refactoring-ui).

## 4. Modelo: variantes × opções × tema

- **Tema** = um ficheiro `_kit/themes/<nome>.css` e uma entrada em `_kit/themes.json`:

  ```json
  { "themes": [
      { "name": "atual", "label": "Atual", "source": "css:app/assets/css/main.css", "dark": true,
        "fonts": [], "layout": { "nav": "side", "density": "normal", "content": "wide", "align": "start" } },
      { "name": "oceano", "label": "Oceano", "source": "preset:ocean-breeze", "dark": true,
        "fonts": ["https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap"],
        "layout": { "nav": "top", "density": "compact", "content": "narrow", "align": "center" } }
  ] }
  ```

- **Âmbito no frame.** As variáveis de cada tema ficam em `[data-mock-theme="<nome>"]` (claro)
  e `[data-mock-theme="<nome>"].dark` (escuro). O `MockFrame` põe esses atributos em si mesmo.
  Assim o tema muda só o frame e o que está dentro dele (incluindo a camada de popups). A barra
  e a página à volta ficam no estilo neutro do kit.
- **Tema base.** O que o `init` / `theme --from-css|--from-tokens` já escreve passa a ser o tema
  `atual` (o do projeto), e é o tema por defeito. Mocks sem `themes` não mudam de
  comportamento.
- **Na mock:** `createMock({ themes: ["atual", "oceano", "terra"] })`. Omitido: só o tema
  base. `"*"`: todos os temas de `themes.json`.
- **Mock só de temas:** `new <slug> --title "…" --themes "atual,oceano,terra"` sem
  `--variants` usa o modelo `templates/specimen.html`: uma página de amostra com navegação,
  cabeçalho, botões em todos os tons, formulário com estados de erro, tabela/lista, cards,
  badges, modal, toast, estado vazio e um gráfico simples. A amostra usa os componentes da
  biblioteca do projeto quando existem.
- **URL e capturas:** `?theme=oceano&mode=dark&motion=reduced`.
  `shots <slug> --themes "atual,oceano"` captura cada tema (× variantes × dispositivos, com as
  opções por defeito). `--mode dark` captura o modo escuro.
- **Escolha:** passa a `{ variant, options, theme, mode, picks: { style, colors } }`. A barra
  grava-a como hoje (`POST /_kit/choice`). `choice <slug> --theme oceano --style style:editorial
  --colors palette:saas-general` regista-a a partir do chat (`none` limpa uma parte; um
  `--theme` novo limpa as duas).

### 4.1 Tema = características + cores

Três coisas distintas, decididas com o utilizador:

- **Características** (`style`): fontes, tracking, cantos, sombras, espaçamento, movimento e
  layout. Sem cores.
- **Cores** (`colors`): o esquema claro e escuro. Mais nada.
- **Tema**: o par das duas. Escolher um tema escolhe as duas partes; mudar uma parte faz um
  par novo, que se chama «A + B» até ser gravado.

A mock mostra uma de cada parte de cada vez. De onde vêm:

| Origem | Características | Cores | Tema |
|---|---|---|---|
| Temas do projeto (`themes.json`) | sim | sim | sim |
| Presets (tweakcn) | sim (fontes, raio; sombras suaves, movimento normal) | sim | sim |
| Conjuntos do kit (`data/styles.json`) | sim | | |
| Paletas (ui-ux-pro-max) | | sim (escuro gerado pela cor de marca) | |

Ids das escolhas: `theme:<nome>`, `preset:<id>`, `style:<id>`, `palette:<id>`. Na página, o
CSS das escolhas ganha ao ficheiro do tema (`[data-mock-frame][data-mock-frame]`), e o rascunho
do painel «Afinar» ganha às escolhas.

## 5. Barra

Uma linha própria para o tema, por baixo das variantes:

```
Características ‹ Editorial ˅ ›  ·  Cores ‹ ▮▮▮ Oceano ˅ ›  ·  = Tema: Editorial + Oceano ˅  ·  Claro | Escuro  ·  Reduzir movimento  ·  Afinar
```

- **‹ ›** passam à anterior e à seguinte da lista; o botão do meio abre a lista com pesquisa,
  grupos (Do projeto, Presets, Do kit, Paletas), «Só AA» nas cores e ↑↓. Cada linha mostra
  uma amostra: cores, «Aa» na fonte dos títulos, o raio e um resumo.
- **= Tema** abre a lista dos temas inteiros (do projeto e presets) e mostra o nome do par em
  uso.
- **Claro | Escuro** só quando as cores em uso têm escuro.
- **Reduzir movimento** simula `prefers-reduced-motion`.
- **Afinar** abre o painel (secção 6).

Com uma mock só de temas, não há linha de variantes.

## 6. Painel «Afinar» (theme lab)

Painel lateral da barra, fora do frame. Edita ao vivo as variáveis do tema ativo; as mudanças
aplicam-se logo no frame.

- **Cores:** cada token semântico (`background`, `foreground`, `primary`,
  `primary-foreground`, `muted`, `accent`, `destructive`, `border`, `ring`, `chart-1..5`,
  `success`, `warning`) com seletor oklch (L, C, H). Pode gerar a paleta a partir de uma cor
  de marca (algoritmo da secção 8). Junto de cada par texto/fundo mostra a razão de contraste e
  AA/AAA.
- **Tipografia:** família sans, serif e mono (pares do catálogo ou qualquer fonte do Google
  Fonts), escala (base e razão: 1.125, 1.2, 1.25, 1.333), pesos, `tracking`, altura de linha.
- **Forma:** `--radius` (0 a 1.5rem), espaçamento base (`--spacing`), sombras (nenhuma, suaves,
  marcadas), espessura das bordas.
- **Movimento:** durações (`--motion-fast`, `--motion-normal`, `--motion-slow`,
  `--motion-overlay`), curvas (`--ease-out`, `--ease-in`, `--ease-in-out`, `--ease-emphasized`)
  e entradas dos popups (fade, scale, slide, sheet). Botão «Repetir animações» para rever as
  entradas.
- **Layout:** navegação (lateral, topo, inferior em mobile), densidade (compacta, normal,
  confortável: muda `--spacing`), largura do conteúdo (estreita, larga, total), alinhamento
  (início, centro).
- Os presets, as paletas e os conjuntos ficam nas listas da barra (secção 5), não no painel.
- **Guardar como tema** grava o par em uso com as afinações como tema novo
  (`_kit/themes/<nome>.css` e `themes.json`, `POST /_kit/theme` no `serve`) e passa a usá-lo.
  **Guardar <nome>** só aparece quando o par em uso é um tema do projeto inteiro. **Repor** volta ao que está gravado. Sem
  servidor (ficheiro aberto diretamente), o painel funciona ao vivo mas não grava, e diz isso.

## 7. Tokens de movimento e de layout

Hoje o tema só tem cores, fonte e raio. Passa a ter:

- **Movimento.** `--motion-fast` 120ms, `--motion-normal` 200ms, `--motion-slow` 320ms,
  `--motion-overlay` 260ms; `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`,
  `--ease-in: cubic-bezier(0.7, 0, 0.84, 0)`, `--ease-in-out`, `--ease-emphasized`. Mapeados no
  `@theme inline` (`ease-*` do Tailwind v4) e usados como `duration-(--motion-normal)`.
  Keyframes de entrada (`fade-in`, `scale-in`, `slide-up`, `sheet-up`) em `--animate-*`. As
  saídas usam ~70% da duração da entrada.
- **Reduced motion.** O `theme.css` traz uma regra global: com `prefers-reduced-motion` ou
  `[data-mock-motion="reduced"]` no frame, as animações de deslocamento passam a fade curto.
- **Layout.** `themes.json` `layout` vira atributos no frame (`data-nav`, `data-density`,
  `data-content`, `data-align`) e `mock.layout` em JS. O modelo de amostra e os componentes
  leem-nos com variantes de dados (`group-data-[nav=top]/frame:`) ou `v-if`. A densidade
  ajusta `--spacing`.
- **Shell e biblioteca.** `MockModal`, `MockToast`, `MockVariant` e o modelo de componente
  passam a usar os tokens de movimento (entrada e saída), para as animações se verem nas mocks.

## 8. Dados embutidos (`assets/kit/data/`)

Cortados ao útil, em JSON, cada entrada com `source`:

- `presets.json`: 42 temas shadcn completos (claro e escuro, cores, raio, fontes, sombras), a
  partir do tweakcn.
- `fonts.json`: 74 pares (títulos/corpo, ambiente, bom para, URL do Google Fonts), a partir do
  ui-ux-pro-max.
- `palettes.json`: 194 paletas por tipo de produto, a partir do ui-ux-pro-max. O escuro e as
  escalas são gerados, não guardados.
- `styles.json`: 16 conjuntos de características escritos por nós (Neutro, Corporativo, SaaS
  amigável, Denso de dados, Técnico, Startup, Editorial, Clássico, Luxo, Calmo, Lúdico, Suave e
  arredondado, Comércio, Brutalista, Acessível, Futurista): par de fontes, raio, sombras, perfil
  de movimento, tracking e layout.
- `motion.json`: durações, curvas e entradas da secção 7, mais 3 perfis («Sóbrio», «Normal»,
  «Expressivo»). Escritos por nós.
- `NOTICE.md`: atribuição e texto da licença de cada fonte.

Pesquisa local (`theme presets --search "calmo"`, `theme fonts --search serif`), para o agente
não ter de ler os ficheiros inteiros.

## 9. Scripts (`node`, sem dependências)

Em `theme.mjs` e `mock-kit.mjs theme …`. O `theme --from-css|--from-tokens` atual mantém-se e
atualiza o tema `atual`.

- `theme list`: temas de `themes.json`, com a origem e se têm modo escuro.
- `theme new <nome> [--label] [--from-preset p | --from-theme t | --from-css f | --from-tokens f | --brand "oklch(…)"|#hex]`:
  cria o tema. `--brand` gera a paleta a partir de uma cor.
- `theme presets|fonts|palettes [--search texto]`: pesquisa nos dados.
- `theme palette --brand <cor> [--steps 50..950]`: escala oklch. Luminosidade de 0.05 a 0.95
  repartida pelos passos, croma em % do máximo dentro do gamut sRGB, e o escuro espelha a
  luminosidade.
- `theme contrast <nome> [--mode light|dark]`: razão WCAG 2 dos pares texto/fundo do tema, com
  AA/AAA.
- `theme apply <nome>`: torna-o o tema base das mocks (`theme.css`) e reescreve os blocos de
  cabeçalho.
- `theme export <nome> --format web-theme|tokens|css [--out f]`:
  - `web-theme`: o formato da skill `web-theme` do `web-foundation`, ou seja
    `:root[data-theme="<nome>"]` e `:root[data-theme="<nome>"].dark`, com o que um tema
    tweakcn traz (cores, raio, fontes, tracking, espaçamento, sombras) e os tokens de movimento;
  - `tokens`: JSON de design tokens (W3C), para apps;
  - `css`: variáveis em `:root` e `.dark`.
- `index` e `check` passam a cobrir `themes.json` e os ficheiros de tema.
- `serve` aceita `POST /_kit/theme` (nome validado, escreve só em `_kit/themes/`).

## 10. Referências e skills

Referências novas ou alteradas em `references/`, escritas por nós:

- `design-brief.md`: antes de uma mock ou de um tema, um brief curto: superfície (app ou
  site), ambiente em 3 palavras, paleta com nome (4–6 cores e papéis), papéis das fontes,
  conceito de layout em ASCII, princípios. No fim, revisão contra o brief e contra os sinais
  de UI genérica.
- `color.md`: oklch, papéis semânticos, contraste (AA 4.5:1 texto, 3:1 texto grande e UI),
  menos croma perto do branco e do preto, cor como sinal e não como decoração.
- `typography.md`: no máximo 2 famílias mais mono, escala modular, comprimento de linha
  (60–75 caracteres), números tabulares em dados.
- `motion.md`: decidir pela frequência (ações muito usadas não animam, ações de teclado nunca
  animam), nomear o propósito (feedback, espacial, estado, evitar salto), depois escolher a
  propriedade (transform e opacity), a duração da tabela, a curva dos tokens e a saída mais
  curta. Reduced motion sempre.
- `layout.md` (alargado): posicionamento, alinhamento a uma grelha, densidade, largura de
  conteúdo, hierarquia por espaço antes de cor.
- `tokens.md`: primitivos → semânticos → componentes; nunca cores cruas nos componentes.
- `themes.md`: o fluxo dos temas (secção 11).
- **Modos:** cada referência separa **app** (densidade, consistência, movimento sóbrio) de
  **site** (impacto, movimento de entrada, tipografia expressiva). O modo vem do brief.

Skills:

- `mock-kit` (atual): passa a conhecer o eixo tema, o brief e as novas referências.
- `theme-lab` (nova, mesmo plugin, usa os scripts do `mock-kit`): dispara quando o utilizador
  quer experimentar, criar ou afinar um tema ("experimentar temas", "cores", "tipografia",
  "animações", "mudar o look").

## 11. Fluxo da `theme-lab`

1. Brief (`design-brief.md`) e modo (app ou site).
2. `init` se faltar o kit; o tema do projeto vira `atual`.
3. 2–4 temas candidatos com direções diferentes, a partir de presets, da cor de marca ou do
   tema atual (`theme new`).
4. Mock só de temas (`new --themes`) ou temas numa mock existente (`themes: [...]`).
5. Verificar no browser: cada tema em claro e escuro, movimento normal e reduzido, os três
   dispositivos; `theme contrast` sem falhas AA; `check` limpo.
6. `shots --themes …` e apresentar: o brief, cada tema com prós e contras, a recomendação, as
   capturas e o link.
7. Iterar. O utilizador pode afinar no painel e gravar, ou pedir no chat.
8. Aprovado: `theme apply <nome>` (as mocks passam a usá-lo) e, quando o projeto é web,
   `theme export <nome> --format web-theme` entregue à skill `web-theme`.

## 12. `check`

Avisos novos. `check --strict` torna-os erros.

- Contraste abaixo de AA nos pares de tokens de cada tema (claro e escuro).
- Cores cruas em mocks e componentes (`bg-blue-500`, `text-[#123456]`, `style="color:…"`) em
  vez de tokens.
- Durações e curvas literais (`duration-300`, `ease-[cubic-bezier(…)]`, `transition: … 0.3s`)
  em vez dos tokens de movimento.
- `@keyframes` próprios sem caminho para reduced motion.
- Mais de 3 famílias de fontes num tema.
- Tema em `themes.json` sem ficheiro, ou ficheiro sem entrada.

## 13. Decisões (aprovadas pelo utilizador em 2026-12-04)

1. **Modo escuro.** Permitido só através dos temas (Claro | Escuro na barra). A página e a
   barra continuam sempre claras, e o modo por defeito é sempre o claro. A regra «mocks sempre
   brancas» do mock-kit passa a ser «página e barra sempre claras; o frame segue o tema».
2. **Fundo do frame.** Segue o `--background` do tema (pode não ser branco puro). A página à
   volta continua branca.
3. **Gravidade do `check`.** Avisos por defeito e `--strict` para falhar.
4. **Modos app e site.** Os dois, escolhidos no brief, com app por defeito.
5. **Fontes externas.** Google Fonts pelo CDN, como já acontece com o Vue e o Tailwind. Fontes
   do projeto por `@import` no tema.

6. **Cores independentes do resto** (pedido depois da aprovação): manter os temas, mas poder
   alternar entre o maior número possível de combinações de cores; a personalização total vem
   depois («Afinar»).
7. **Um de cada tipo de cada vez.** A barra alterna cada aspeto (características, cores) com
   ‹ ›, sem misturar dois do mesmo tipo.
8. **Tema = o par.** Tema, características e cores são três coisas distintas; o tema é a
   escolha das duas (secção 4.1). «Guardar como tema» grava o par.

## 14. Testes

Em Node, como os atuais:

- oklch ↔ sRGB, gamut, geração de escalas e contraste (valores conhecidos);
- `theme new|list|apply|export` (formato `web-theme` lido pelo leitor de CSS do próprio
  `theme.mjs`);
- `themes.json` no `index` e no `check`;
- os avisos novos do `check`;
- `POST /_kit/theme` (nome inválido recusado, escrita só em `_kit/themes/`);
- o plugin tem a skill `theme-lab` e os dados com `NOTICE.md`;
- `aspects.js` em Node: ler o ficheiro do tema, separar as partes, nome do par;
- a escolha com `picks` (`setChoice`, `choice`, `shots` com `--style`/`--colors`).

No browser, numa pasta descartável:

- mock com variantes e temas: trocar tema com um modal aberto;
- claro e escuro;
- movimento reduzido;
- gravar no painel e recarregar;
- `shots --themes`.

## 15. Fora de âmbito

- Mudar o `main.css` do `nuxt-base` para ter tokens de movimento. Fica como follow-up no
  `web-foundation`; a exportação já os inclui.
- Editor visual de componentes.
- Sincronizar com Figma.
- GSAP e bibliotecas de animação.
- Efeitos de fundo para landing pages.
