# front-configuracoes — a prova das telas das Configurações

O `prova-telas.js` abre a casca de `app/` e o build de `app/svelte` no Edge sem tela (sempre com `--disable-gpu`), com a CSP
final, pelo equipamento de `tools/front-estrutura`, a 1280, 360, 390 e 412 px, só com dados de mentira.

Prova os vínculos de família até o 2º grau (#245, rodada 41): a Geral entra pelo cartão e vê as 8 linhas, com os dois lados, o
grau e as ligações; a falha do servidor vira recado com "tentar de novo"; a congregação e a área não têm o cartão nem veem a
lista; na ficha, o parentesco (e o rótulo neutro, sem sinal seguro) e o grau de cada parente, e o ligar com o nome das opções; nada cortado e nenhum erro de script.

```bash
PUPPETEER_CORE=<pasta do puppeteer-core> node tools/front-configuracoes/prova-telas.js   # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos
```

Resultado de referência (28/12/2026): **93/93**.
