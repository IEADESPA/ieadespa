# A entrada no navegador: a senha basta, a chave de acesso é opcional

A prova da issue #320 (29/12/2026), num Edge ou Chrome de verdade, sem tela. Ela troca a prova de antes, em que a Geral só entrava com a
chave.

- `servidor-local.js`: o sistema inteiro neste computador, com a pasta `app/` (e a CSP de verdade), as rotas reais de `api/` e o SQL Server
  local do [`e2e-localdb`](../e2e-localdb/README.md). Semeia 4 pessoas de mentira. Não toca a homologação nem a produção.
- `prova-chave-acesso.js`: abre aparelhos novos, no tamanho do notebook e do celular, e conta cada vez que a página chama a chave. Na
  entrada, tem de ser zero.

## Uso

Com a trava do LocalDB e a base `cenario-509` (`bash rodar.sh preparar-509`, em `tools/e2e-localdb`):

```bash
cd tools/vd4
node -r ../e2e-localdb/shim-mssql.js servidor-local.js 4280   # numa janela
FOTOS=C:/tmp/fotos node prova-chave-acesso.js                 # noutra
```

Contra a homologação, só a parte da chave: o fluxo **Sistema - prova em navegador**, roteiro `chave-acesso`.

Resultado de referência (29/12/2026): **29/29**.
