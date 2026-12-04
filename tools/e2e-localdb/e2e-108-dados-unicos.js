// e2e-108-dados-unicos.js — e-mail, celular, CPF e nome completo NÃO repetem entre as fichas (FASE 10, Membros, #124, migração 190), contra o SQL Server
// de verdade. Só dados de mentira. Roda sobre a base cenario-190 (`BASE=cenario-190 bash rodar.sh roteiro e2e-108-dados-unicos.js`).
//  Parte 1 — o banco (a migração 190):
//   - as colunas calculadas e guardadas (EmailChave, TelefoneChave, NomeChave) e os índices (os únicos do e-mail e do celular; o do nome, não único);
//   - o e-mail repetido com outra caixa e outros espaços: o banco recusa (2601); vazio, nulo e o valor que não é e-mail nunca colidem;
//   - o celular repetido com outra pontuação: o banco recusa; o vazio e o com letras nunca colidem;
//   - a chave do nome junta os espaços e compara sem acento e sem maiúscula (o índice do nome é usado na procura);
//   - a migração com repetidos de antes: não cria o índice, não falha e não mexe em nada; resolvidos, a próxima aplicação cria sozinha.
//  Parte 2 — as rotas (a régua de shared/dadosUnicos.js): ver principal(), a partir da seção 6.
const fs = require("fs");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;

const B = 1080000;   // as matrículas deste roteiro: 1080001 em diante
const ID = (n) => B + n;

async function erroDe(fn) {
  try { await fn(); return 0; } catch (e) { return (e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number))) || -1; }
}
async function ficha(n, { nome, email = null, telefone = null, cpf = null, congregacaoId = null } = {}) {
  const pool = await obterPool();
  await pool.request().input("id", L.sql.Int, ID(n)).input("nome", L.sql.NVarChar(200), nome || `Pessoa E2E108 nº ${n}`).input("e", L.sql.NVarChar(150), email)
    .input("t", L.sql.NVarChar(20), telefone).input("cpf", L.sql.Char(11), cpf).input("c", L.sql.Int, congregacaoId)
    .query(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Email, Telefone, Cpf) VALUES (@id, @nome, N'ATIVO', N'CONGREGADO', @c, @e, @t, @cpf)`);
}
async function aplicar190(vezes = 1) {
  const pasta = L.path.join(L.API, "..", "sql", "migrations");
  const arquivo = fs.readdirSync(pasta).find((n) => n.startsWith("190_"));
  const lotes = fs.readFileSync(L.path.join(pasta, arquivo), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
  const pool = await obterPool();
  for (let i = 0; i < vezes; i++) for (const lote of lotes) await pool.request().query(lote);
}
const indice = async (nome) => Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = @n AND object_id = OBJECT_ID(N'dbo.MembroReferencia')`, { n: nome }));
const limpar = () => q(`DELETE FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`);

async function parteBanco() {
  await limpar();
  // 1. as colunas e os índices
  const cols = await q(`SELECT c.name, CAST(c.is_computed AS INT) AS calc, CAST(cc.is_persisted AS INT) AS guardada FROM sys.columns c
    LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
    WHERE c.object_id = OBJECT_ID(N'dbo.MembroReferencia') AND c.name IN (N'EmailChave', N'TelefoneChave', N'NomeChave')`);
  ok(cols.length === 3 && cols.every((c) => c.calc === 1 && c.guardada === 1), "as três chaves são colunas calculadas e guardadas (PERSISTED)", cols);
  ok((await indice("UX_MembroReferencia_EmailChave")) === 1, "o índice único do e-mail existe");
  ok((await indice("UX_MembroReferencia_TelefoneChave")) === 1, "o índice único do celular existe");
  ok((await indice("IX_MembroReferencia_NomeChave")) === 1, "o índice do nome existe");
  ok(Number(await escalar("SELECT CAST(is_unique AS INT) FROM sys.indexes WHERE name = N'IX_MembroReferencia_NomeChave'")) === 0, "o índice do nome NÃO é único (a regra do nome mora na API)");

  // 2. o e-mail
  await ficha(1, { email: "fulana.teste@exemplo.com" });
  ok((await erroDe(() => ficha(2, { email: "  Fulana.Teste@EXEMPLO.com " }))) === 2601, "o mesmo e-mail com outra caixa e espaços: o banco recusa (2601)");
  ok((await erroDe(() => ficha(3, { email: "fulana . teste@exemplo.com" }))) === 2601, "o mesmo e-mail com espaço no meio: o banco recusa");
  ok((await erroDe(() => ficha(4, { email: null }))) === 0 && (await erroDe(() => ficha(5, { email: null }))) === 0, "duas fichas sem e-mail: gravam");
  ok((await erroDe(() => ficha(6, { email: "" }))) === 0 && (await erroDe(() => ficha(7, { email: "   " }))) === 0, "o e-mail vazio (ou só espaço) não colide");
  ok((await erroDe(() => ficha(8, { email: "nao tem" }))) === 0 && (await erroDe(() => ficha(9, { email: "naotem" }))) === 0, "o valor que não é e-mail (sem @) não colide");
  ok((await erroDe(() => q(`UPDATE MembroReferencia SET Email = N'FULANA.TESTE@exemplo.com' WHERE MembroId = ${ID(4)}`))) === 2601, "trocar o e-mail para um que já existe: o banco recusa");
  ok((await escalar(`SELECT EmailChave FROM MembroReferencia WHERE MembroId = ${ID(4)}`)) === `#${ID(4)}`, "a ficha sem e-mail tem a chave própria (#matrícula)");

  // 3. o celular
  await ficha(10, { telefone: "91988887777" });
  ok((await erroDe(() => ficha(11, { telefone: "(91) 98888-7777" }))) === 2601, "o mesmo celular com parênteses e traço: o banco recusa (2601)");
  ok((await erroDe(() => ficha(12, { telefone: "+91 9.8888/7777" }))) === 2601, "o mesmo celular com +, ponto e barra: o banco recusa");
  ok((await erroDe(() => ficha(13, { telefone: "91988880000" }))) === 0, "outro celular: grava");
  ok((await erroDe(() => ficha(14, { telefone: "não tem" }))) === 0 && (await erroDe(() => ficha(15, { telefone: "não tem" }))) === 0, "o valor com letras não colide");
  ok((await erroDe(() => ficha(16, { telefone: "" }))) === 0 && (await erroDe(() => ficha(17, { telefone: "" }))) === 0, "o celular vazio não colide");

  // 4. o nome
  await ficha(20, { nome: "  José   da  Conceição Teste " });
  const chave = await escalar(`SELECT NomeChave FROM MembroReferencia WHERE MembroId = ${ID(20)}`);
  ok(chave === "José da Conceição Teste", "a chave do nome tira as pontas e junta os espaços", chave);
  const achou = await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE NomeChave = @n`, { n: "JOSE DA CONCEICAO TESTE" });
  ok(Number(achou) === 1, "a chave do nome compara sem acento e sem maiúscula");
  ok((await erroDe(() => ficha(21, { nome: "José da Conceição Teste" }))) === 0, "o banco não recusa o nome repetido (a regra é da API: o índice não é único)");

  // 5. a migração com repetidos de antes: não cria o índice, não falha, não mexe; resolvidos, cria sozinha
  await q(`DROP INDEX UX_MembroReferencia_EmailChave ON dbo.MembroReferencia; DROP INDEX UX_MembroReferencia_TelefoneChave ON dbo.MembroReferencia;`);
  await ficha(30, { email: "repetido.antes@exemplo.com", telefone: "91977776666" });
  await ficha(31, { email: "REPETIDO.ANTES@exemplo.com", telefone: "(91) 97777-6666" });
  const antes = await escalar(`SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`);
  ok((await erroDe(() => aplicar190(2))) === 0, "a 190 com e-mail e celular repetidos de antes roda sem falhar (duas vezes)");
  ok((await indice("UX_MembroReferencia_EmailChave")) === 0 && (await indice("UX_MembroReferencia_TelefoneChave")) === 0, "com repetidos, os índices únicos NÃO nascem");
  ok((await escalar(`SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`)) === antes, "a migração não mexe em ficha nenhuma");
  await q(`UPDATE MembroReferencia SET Email = NULL, Telefone = NULL WHERE MembroId = ${ID(31)}`);
  await aplicar190(1);
  ok((await indice("UX_MembroReferencia_EmailChave")) === 1 && (await indice("UX_MembroReferencia_TelefoneChave")) === 1, "resolvidos os repetidos, a próxima aplicação cria os índices sozinha");
}

async function principal() {
  await parteBanco();
  await limpar();
  fim("e2e-108 dados que não repetem");
}
principal().catch((e) => { console.log("ERRO no roteiro:", e && e.stack ? e.stack : e); L.shimEncerrar(); process.exitCode = 1; });
