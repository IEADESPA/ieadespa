// colunas-512.js — as bases guardadas são de antes da 512 (#333): o código de hoje lê Congregacoes.ExcluidaEm nas listas (calendário, canais, comunicação,
// importação...). Só as colunas, porque a trava da 512 pede a FechadaEm da 412, que as bases antigas não têm. O rodar.sh chama antes de todo roteiro.
// E de antes da 513 (#340): a importação e a rotina da guarda leem ImportacoesMembrosLinhas.SituacaoMembro e Endereco (só nas bases que têm a tabela, da 185).
const L = require("./lib");
L.q("IF COL_LENGTH(N'dbo.Congregacoes', N'ExcluidaEm') IS NULL ALTER TABLE dbo.Congregacoes ADD ExcluidaEm DATE NULL, ExcluidaPor INT NULL")
  .then(() => L.q("IF OBJECT_ID(N'dbo.ImportacoesMembrosLinhas', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.ImportacoesMembrosLinhas', N'SituacaoMembro') IS NULL ALTER TABLE dbo.ImportacoesMembrosLinhas ADD SituacaoMembro NVARCHAR(30) NULL, Endereco NVARCHAR(2000) NULL"))
  .then(() => { console.log("colunas da 512 e da 513: ok"); L.shimEncerrar(); }).catch((e) => { console.error(e.message); process.exit(1); });
