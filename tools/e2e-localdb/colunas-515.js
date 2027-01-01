// colunas-515.js — as bases guardadas são de antes da 515 (#338): a fila e o cadastro pelo site leem e gravam PreCadastros.ConferirAtencao. Nas bases que
// têm a tabela (da 177 em diante), a coluna; a migração inteira, só no e2e-338. O rodar.sh chama antes de todo roteiro.
const L = require("./lib");
L.q(`IF OBJECT_ID(N'dbo.PreCadastros') IS NOT NULL AND COL_LENGTH(N'dbo.PreCadastros', N'ConferirAtencao') IS NULL
  ALTER TABLE dbo.PreCadastros ADD ConferirAtencao BIT NOT NULL CONSTRAINT DF_PreCadastros_ConferirAtencao DEFAULT 0`)
  .then(() => { console.log("coluna da 515: ok"); L.shimEncerrar(); }).catch((e) => { console.error(e.message); process.exit(1); });
