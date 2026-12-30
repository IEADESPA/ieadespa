// e2e-412b-estrutura-centro-custo.js — a issue #257: A CONGREGAÇÃO NOVA JÁ NASCE COM O CENTRO DE CUSTO, contra o SQL Server de verdade (base
// cenario-prod: a Estrutura e o Financeiro juntos). Só dados de mentira. Prova, pelas rotas, em 05/01/2027:
//  - abrir a congregação cria o centro de custo dela na mesma gravação, como a migração 200 o criaria; a 200 de novo (o deploy) não repete;
//  - o saldo de abertura dela é lançado logo em seguida;
//  - ou grava tudo, ou nada: se o centro não puder nascer, a congregação também não nasce.
// `BASE=cenario-prod bash rodar.sh roteiro e2e-412b-estrutura-centro-custo.js`.
process.env.AUTH_SECRET = "segredo-do-centro-da-congregacao-" + "x".repeat(24);
const RELOGIO = require("./relogio");
const fs = require("fs");
const crypto = require("crypto");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, path, API } = L;

RELOGIO.fixar("2027-01-05T15:00:00Z");
// o Blob não existe no LocalDB: o armazém de mentira dos roteiros do Financeiro
require(path.join(API, "shared/storage.js")).salvarComprovanteAbertura = async () => `abr-${Date.now()}-e2e412b`;
const HC = require(path.join(API, "FinCentrosCusto/index.js"));
const { chamarRota } = require("./lib-afm");

const JOAO = 997401, NOVA = "Nova Carajás E2E412B", SEM = "Sem Centro E2E412B", SENHA = "Joao-Senha-412B";
const PDF = { tipo: "application/pdf", nome: "planilha-2026.pdf", base64: Buffer.from("%PDF-1.4 planilha de mentira").toString("base64") };

async function aplicarMigracao200() {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "200_financeiro_base.sql"), "utf8");
  for (const lote of texto.split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const retrato = async () => JSON.stringify(await Promise.all(["Congregacoes", "FinCentrosCusto", "OrgaosLocais", "VinculoCongregacaoArea", "EstruturaNumeroPeriodos", "AuditLog"]
  .map((t) => um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`))));

(async () => {
  const pool = await L.obterPool();
  await q("INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área E2E412B', 1, 941)");
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E412B'");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) SELECT TOP 1 ${JOAO}, N'João Silva E2E412B', 'ATIVO', 'EM_COMUNHAO', CongregacaoId FROM Congregacoes`);
  await require(path.join(API, "shared/senhaPessoa")).gravarSenha(pool, JOAO, SENHA);
  const token = L.sessao(JOAO, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], sid: crypto.randomUUID() });
  const abrir = (nome) => chamarRota("EstruturaIgrejas/index.js", { metodo: "POST", binding: { acao: "nova" }, token, corpo: { nome, areaId: area, abertaEm: "2027-01-05", senha: SENHA } });
  await aplicarMigracao200();   // o deploy: as congregações que já existem têm o centro
  await L.aplicarMigracao(237);   // o saldo de abertura vale direto (#313)

  console.log("== abrir a congregação cria o centro de custo dela ==");
  let r = await abrir(NOVA);
  ok(r.status === 201, "a Geral abre a congregação: 201", r.body);
  const id = r.body.congregacaoId;
  const centros = () => q("SELECT CentroCustoId, Codigo, Nome, Tipo, Ativo, AreaId, DepartamentoId, CentroPaiId FROM FinCentrosCusto WHERE CongregacaoId = @c", { c: id });
  const lista = await centros(), cc = lista[0] || {};
  ok(lista.length === 1 && cc.Codigo === `CONG_${id}` && cc.Nome === NOVA && cc.Tipo === "CONGREGACAO" && cc.Ativo && cc.AreaId === null && cc.DepartamentoId === null && cc.CentroPaiId === null,
    "um centro só, com o código, o nome e o tipo da migração 200", lista);

  console.log("== o deploy de novo não repete ==");
  const total = await escalar("SELECT COUNT(*) FROM FinCentrosCusto");
  for (let i = 0; i < 2; i++) await aplicarMigracao200();
  ok(JSON.stringify(await centros()) === JSON.stringify(lista) && (await escalar("SELECT COUNT(*) FROM FinCentrosCusto")) === total, "a migração 200, mais duas vezes: o mesmo centro, nenhum a mais", await centros());

  console.log("== o saldo de abertura, logo em seguida ==");
  const geral = GERAL(1002, ["financeiro"]);
  r = await GET(HC, "", geral, {});
  ok(r.status === 200 && JSON.stringify(r.body).includes(NOVA), "a congregação nova está entre as que podem receber o saldo");
  r = await POST(HC, "lancar", geral, { centro: cc.CentroCustoId, valor: "1.250,00", sinal: "POSITIVO", comprovante: PDF });
  ok(r.status === 201 && Number(await escalar("SELECT Valor FROM FinSaldosAbertura WHERE CentroCustoId = @c", { c: cc.CentroCustoId || 0 })) === 1250, "a Tesouraria Geral lança R$ 1.250,00 (201)", r.body);

  console.log("== ou grava tudo, ou nada ==");
  await q(`ALTER TABLE FinCentrosCusto WITH NOCHECK ADD CONSTRAINT CK_E2E412B CHECK (Nome <> N'${SEM}')`);
  const antes = await retrato();
  let status;
  try { status = (await abrir(SEM)).status; } catch (e) { status = 500; }
  ok(status === 500, "o centro que não pode nascer derruba o cadastro (500)", status);
  ok((await retrato()) === antes && (await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Nome = @n", { n: SEM })) === 0, "e nada fica gravado: nem a congregação, nem o órgão, nem a trilha");
  await q("ALTER TABLE FinCentrosCusto DROP CONSTRAINT CK_E2E412B");
  ok((await abrir(SEM)).status === 201 && (await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE Nome = @n", { n: SEM })) === 1, "sem o defeito, a mesma congregação nasce com o centro");
  await fim("e2e-412b (a congregação nova com o centro de custo)");
})().catch((e) => { console.error(e); process.exit(1); });
