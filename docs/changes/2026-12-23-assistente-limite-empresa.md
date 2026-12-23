# Assistente: limite mensal de IA por empresa

> Cada empresa tem um limite de gasto com IA por mês, 20 € por defeito. As pessoas da empresa veem o uso e o limite na página do assistente; o administrador vê todas as empresas e dá limites próprios.

Updated: 2026-12-23
Sources: modules/assistant/, skills/web-assistant/SKILL.md, skills/web-tenancy/SKILL.md, plugins/atelier/skills/atelier/references/assistant.md

## O que mudou

- **Registo do uso**: cada chamada ao modelo fica em `assistant_usage` com a empresa, a pessoa, o
  mês, o modelo, os tokens e o custo em euros. Conta também os títulos e as chamadas que falham ou
  são paradas a meio. Apagar conversas não devolve saldo.
- **Limite**: verificado antes de cada chamada, também a meio de uma resposta. Ao atingi-lo, 429
  `assistant.limit_reached`, sem guardar a mensagem. Um mês só passa do limite pelas chamadas que
  já estavam a correr.
- **Quem vê**: toda a gente da empresa vê o uso e o limite em euros, com aviso a partir de 80%.
- **Quem muda**: só o administrador, em Definições › Assistente: limite por defeito, câmbio USD/EUR
  e limite próprio por empresa (vazio usa o de defeito, 0 desliga). Mostra o uso por mês.
- **Com e sem empresas**: sem o módulo tenancy, a aplicação toda partilha um limite. Com ele,
  `modules/assistant/with-tenancy` liga cada custo à organização ativa.
- Versões: web-foundation 0.3.0, atelier 0.6.1.

## Decisões

- O limite é em euros de custo real, e não em número de usos (como no eu-giro e no eu-conto): uma
  resposta longa custa muitas vezes mais do que uma curta. Não há margem nem cobrança.
- Os preços por modelo estão em `server/assistant/pricing.ts`, porque a API não os dá. Um modelo
  desconhecido conta pelo preço mais caro. O Ollama conta tokens, mas custa 0.

## Atenção

Quem pode criar organizações recebe o limite por defeito em cada uma. Num site com registo aberto,
pôr o limite por defeito a 0 ou tirar essa permissão.
