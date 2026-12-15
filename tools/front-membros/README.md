# front-membros — a prova das telas do Membros novo (Svelte) no navegador

O `prova-fila.js` abre a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela (sempre com
`--disable-gpu`), com a CSP final, como a Secretaria Geral de mentira, no notebook (1280 px) e no celular (390 px). A rota
`/api/pre-cadastros` responde com dados de mentira nos formatos reais (`api/shared/preCadastroDb.js`) e cada pedido fica
gravado; o resto da casca usa a API simulada do equipamento da CSP (`tools/csp-e2e`).

## O que prova (a fila de cadastros depois do 409, issues #156 e #157, 11/12/2026)

- **"Já foi resolvido"** (outra pessoa aceitou ou descartou no meio): o cartão sai da fila, o painel fecha e o recado
  fica à vista no lugar dele, fora do cartão, com o nome da pessoa, até abrir outro (o portão de 11/12/2026, M-4: antes, o
  recado sumia junto com o cartão).
- **"Os dados foram guardados"** (#156, a trava presa): o cartão continua aberto com o recado; o "Completar e aceitar" de
  novo manda a versão **nova** da lista e entra no rol (o aviso da matrícula).
- Nenhum erro de script da fila em diante.

## Como rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:

```powershell
$env:PUPPETEER_CORE = "<a pasta do puppeteer-core>"   # sem ela, tools/csp-e2e/node_modules
node tools/front-membros/prova-fila.js                 # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda a foto do recado
```

Resultado de referência (11/12/2026): **32/32**. No build de antes da correção do M-4, 28/32: caem os 4 casos do recado
"já foi resolvido" (2 no notebook e 2 no celular).
