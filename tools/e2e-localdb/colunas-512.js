// colunas-512.js — as bases guardadas são de antes da 512 (#333): o código de hoje lê Congregacoes.ExcluidaEm nas listas (calendário, canais, comunicação,
// importação...). Só as colunas, porque a trava da 512 pede a FechadaEm da 412, que as bases antigas não têm. O rodar.sh chama antes de todo roteiro.
const L = require("./lib");
L.q("IF COL_LENGTH(N'dbo.Congregacoes', N'ExcluidaEm') IS NULL ALTER TABLE dbo.Congregacoes ADD ExcluidaEm DATE NULL, ExcluidaPor INT NULL")
  .then(() => { console.log("colunas da 512: ok"); L.shimEncerrar(); }).catch((e) => { console.error(e.message); process.exit(1); });
