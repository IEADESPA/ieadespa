// e2e-332-ordem-congregacoes.js — a issue #332 (30/12/2026): toda lista de congregações e de áreas sai pelo número (1, 2, 3 ... 40), contra o SQL
// Server de verdade. Base: uma com o esquema de hoje (a 509). Cobre:
// - a regra no banco: o Numero vale sobre o nome; sem ele, o número antes do traço no nome (a "3ª Igreja" não tem); sem nenhum, no fim; a Área 2 antes da 10;
// - as listas principais, pelas rotas de verdade (Financeiro, Membros, Estrutura, Órgãos, pública), na ordem 1, 2, 3, 5, 10, 11, 20 e a sem número no fim;
// - cada consulta que usa a regra roda no SQL Server: a regra sai com uma etiqueta do arquivo e da linha, e o roteiro lista as que não rodaram.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const path = require("path"), fs = require("fs");
const API = path.resolve(__dirname, "..", "..", "api");
const O = require(path.join(API, "shared/ordemCongregacoes.js"));

// a etiqueta: antes de carregar as rotas, a regra passa a levar o lugar de onde foi chamada
const rodou = new Set();
const lugar = () => { const l = new Error().stack.split("\n")[3].replace(/\\/g, "/"); const m = /api\/(.+?\.js):(\d+)/.exec(l); return m ? `${m[1]}:${m[2]}` : "?"; };
for (const nome of ["ordemPorNumero", "chaveDoNumero"]) { const de = O[nome]; O[nome] = (apelido) => `/*O332 ${lugar()}*/ ${de(apelido)}`; }
const sql = require("mssql");
const consultar = sql.Request.prototype.query;
sql.Request.prototype.query = async function (texto) {
  const r = await consultar.call(this, texto);
  for (const m of String(texto).matchAll(/\/\*O332 (.+?)\*\//g)) rodou.add(m[1]);
  return r;
};

const L = require("./lib");
const { q, escalar, ok, fim, chamar, GERAL, LIDER, obterPool } = L;
const H = (nome) => require(path.join(API, nome, "index.js"));
const LUGARES = [["11 - Nova Jerusalém", null, 1], ["Monte Sião", 5, 1], ["2 - Cristo Rei", null, 1], ["20 - Maranata", 20, 2], ["1 - Sede", 1, 1], ["Sem Número", null, 2], ["3ª Igreja", null, 2],
  ["10 - Filadélfia", null, 2], ["3 - Betel", 3, 1]];
const NA_ORDEM = ["1 - Sede", "2 - Cristo Rei", "3 - Betel", "Monte Sião", "10 - Filadélfia", "11 - Nova Jerusalém", "20 - Maranata", "3ª Igreja", "Sem Número"];

const db = (nome) => require(path.join(API, "shared", nome));
const id = {};
async function cenario() {
  await q("UPDATE Congregacoes SET Ativa = 0");
  const areas = [];
  for (const nome of ["Área 10", "Área 2"]) {
    await q("IF NOT EXISTS (SELECT 1 FROM Areas WHERE Nome = @n) INSERT INTO Areas (Nome) VALUES (@n); UPDATE Areas SET Numero = NULL WHERE Nome = @n", { n: nome });
    areas.push(Number(await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: nome })));
  }
  for (const [nome, numero, area] of LUGARES) {
    await q("UPDATE Congregacoes SET Numero = NULL WHERE Numero = @n", { n: numero ?? -1 });
    await q("UPDATE Congregacoes SET Nome = LEFT(Nome, 100) + N' antiga ' + CAST(CongregacaoId AS NVARCHAR(10)) WHERE Nome = @n", { n: nome });
    await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, ${numero ?? "NULL"})`, { n: nome, a: areas[2 - area] });
    id[nome] = Number(await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: nome }));
  }
}
const soNossas = (nomes) => nomes.filter((n) => NA_ORDEM.includes(n));
// a lista que mostra o nome sem o número ("Sede"): volta ao nome inteiro para conferir
const comNumero = (lista) => (lista || []).map((x) => NA_ORDEM.find((n) => n.replace(/^\d+ - /, "") === x.nome) || "");
const conferir = (rotulo, lista, campo = "nome", esperado = NA_ORDEM) => {
  const nomes = soNossas((lista || []).map((x) => (typeof x === "string" ? x : x[campo])));
  ok(JSON.stringify(nomes) === JSON.stringify(esperado), `${rotulo}: na ordem do número`, nomes);
};

(async () => {
  await cenario();
  const pool = await obterPool();
  const DONO = Number(await escalar("SELECT TOP 1 MembroId FROM MembroReferencia WHERE Status = 'ATIVO' ORDER BY MembroId"));
  // todas as permissões dos papéis do banco: aqui se mede a ordem, não o acesso
  const TODAS_AS_PERMISSOES = [...new Set((await q("SELECT Permissoes FROM Papeis")).flatMap((x) => String(x.Permissoes || "").split(",")).map((x) => x.trim()).filter(Boolean)
    .concat("financeiro", "despesas", "conselho_fiscal", "pessoas", "ebd_gestao", "psc_gestao", "psc_homologacao", "missoes", "expansao", "distritos", "escalas", "crise_gestao", "seguranca_congregacao"))];
  const geral = GERAL(DONO, TODAS_AS_PERMISSOES);
  const area = LIDER(DONO, TODAS_AS_PERMISSOES, NA_ORDEM, "AREA");
  const nivel = { membroId: DONO, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: TODAS_AS_PERMISSOES };

  // a regra, direto no banco
  conferir("a regra no SQL Server", await q(`SELECT c.Nome AS nome FROM Congregacoes c WHERE c.Ativa = 1 ORDER BY ${O.ordemPorNumero("c")}`));
  const areas = (await q(`SELECT a.Nome FROM Areas a ORDER BY ${O.ordemPorNumero("a")}`)).map((x) => x.Nome);
  ok(areas.indexOf("Área 2") < areas.indexOf("Área 10"), "a Área 2 antes da Área 10", areas);
  const NOMES = ["11 - Nova Jerusalém", " 7 - H", "8-I", "0 - G", "3ª Igreja", "3ª - Igreja", "12 Tribos", "12345 - F", "1 2 - X", "- X", "", "40", "Sede - 2", "Área 2", "área 10 - Sul", "Área Sul", "Área 0"];
  const doSql = [];
  for (const n of NOMES) doSql.push(Number(await escalar(`SELECT ${O.chaveDoNumero("c")} FROM (SELECT CAST(NULL AS INT) AS Numero, CAST(@n AS NVARCHAR(150)) AS Nome) c`, { n })));
  ok(JSON.stringify(doSql) === JSON.stringify(NOMES.map((nome) => O.numeroDe({ nome }) ?? 2147483647)), "o número do nome é o mesmo no SQL Server e no JavaScript", doSql);
  const antigos = soNossas((await q("SELECT Nome FROM Congregacoes WHERE Ativa = 1 ORDER BY Nome")).map((x) => x.Nome));
  ok(JSON.stringify(antigos) !== JSON.stringify(NA_ORDEM), "a ordem antiga, pelo nome, era outra (o defeito)", antigos);

  const pedir = async (nome, opcoes, token = geral) => {
    try { const r = await chamar(H(nome), { token, ...opcoes }); if (r.status >= 500) ok(false, `${nome} ${JSON.stringify(opcoes)}: sem erro 500`, r.body); else if (process.env.E2E_VER) console.log(`   ${nome} ${opcoes.acao || ""}: ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`); return r.body || {}; }
    catch (e) { ok(false, `${nome} ${JSON.stringify(opcoes)}: não quebra`, e.message); return {}; }
  };

  process.env.CHAVE_SITE_SISTEMA = "chave-de-mentira";

  // Financeiro
  const M = "2027-03";
  conferir("Financeiro, o seletor (Lançamentos)", (await pedir("FinLancamentos", { acao: "congregacoes" })).congregacoes);
  conferir("Financeiro, o seletor da área", (await pedir("FinLancamentos", { acao: "congregacoes" }, area)).congregacoes);
  conferir("Financeiro, os lançamentos da área", (await pedir("FinLancamentos", { acao: "area" }, area)).congregacoes);
  conferir("Financeiro, as despesas da área", (await pedir("FinDespesas", { acao: "area" }, area)).congregacoes);
  conferir("Financeiro, o mural", (await pedir("FinMural", {})).congregacoes);
  conferir("Financeiro, o relatório do mês", (await pedir("FinRelatorioMes", { query: { mes: M } })).itens);
  conferir("Financeiro, o fechamento da área", (await pedir("FinFechamento", {}, area)).congregacoes);
  const aberturas = db("finAberturaDb.js");
  conferir("Financeiro, as aberturas da área", (await aberturas.painelArea(pool, { ...nivel, nivel: "AREA", escopoCongregacoes: NA_ORDEM })).congregacoes);
  for (const x of Object.values(id)) await db("finCentrosDb.js").criarDaCongregacao(() => pool.request(), x);
  conferir("Financeiro, as aberturas da Geral", (await aberturas.painelGeral(pool)).opcoes);
  const saldos = require(path.join(API, "shared/finSaldosDb.js"));
  if (saldos.congregacoes) conferir("Financeiro, os saldos (a área e depois a congregação)", await saldos.congregacoes(pool, nivel), "nome",
    ["1 - Sede", "2 - Cristo Rei", "3 - Betel", "Monte Sião", "11 - Nova Jerusalém", "10 - Filadélfia", "20 - Maranata", "3ª Igreja", "Sem Número"]);

  // Membros, Estrutura, Órgãos, o cadastro e a lista pública
  conferir("o cadastro das congregações", await pedir("GestaoCongregacoes", {}));
  conferir("o catálogo das telas antigas (Saídas, fundo fixo e outras)", await pedir("GestaoCatalogos", { catalogo: "congregacoes" }));
  conferir("o território, por unidade", (await pedir("GestaoTerritorio", { acao: "mapa" })).densidade);
  conferir("os destinos da transferência", (await pedir("GestaoTransferencias", { query: { destinos: "1" } })).congregacoes);
  conferir("a lista pública (o site, sem o número no nome)", comNumero(await require(path.join(API, "shared/congregacoesPublicas.js")).listar(pool)));
  conferir("os canais, as escolhas", comNumero((await pedir("GestaoCanais", { acao: "referencias" })).congregacoes));
  conferir("o calendário, as escolhas", comNumero((await pedir("GestaoCalendario", { acao: "referencias" })).congregacoes));
  conferir("a comunicação, as escolhas", (await pedir("GestaoComunicacao", { acao: "opcoes" })).congregacoes);
  conferir("o cuidado pastoral, as escolhas", (await pedir("GestaoCuidadoPastoral", { acao: "congregacoes" })).congregacoes);
  conferir("o pré-cadastro do site", (await pedir("PreCadastroSite", { headers: { "x-site-key": "chave-de-mentira" } })).congregacoes);

  // o resto das consultas com a regra: cada uma tem de rodar no SQL Server
  // o mínimo para as consultas que só rodam com alguma linha gravada
  const campanhaId = Number(await escalar("INSERT INTO Campanhas (Nome, DataInicio, CriadoPor) OUTPUT INSERTED.CampanhaId VALUES (N'Campanha de mentira', '2027-01-01', @m)", { m: DONO }));
  const rateioId = Number(await escalar("INSERT INTO RateiosGerais (MesReferencia, TotalBase, ValorTesouroGeral, TotalItens, FechadoPor) OUTPUT INSERTED.RateioGeralId VALUES ('2026-10', 0, 0, 0, @m)", { m: DONO }));
  const cargoId = Number(await escalar("SELECT MIN(CargoId) FROM EstruturaCargos"));
  const modeloId = Number(await escalar(`INSERT INTO ComunicacaoModelos (Chave, Versao, Categoria, Titulo, Corpo, CriadoPorMembroId) OUTPUT INSERTED.ModeloId
    VALUES (N'e2e-332', 1, N'CONVOCACAO', N'Convocação de mentira', N'Texto', @m)`, { m: DONO }));
  const envioId = Number(await escalar(`INSERT INTO ComunicacaoEnvios (ModeloId, Categoria, CriteriosJson, GrupoDescricao, EnviadoPorMembroId, Total) OUTPUT INSERTED.EnvioId
    VALUES (@x, N'CONVOCACAO', N'{}', N'Todos', @m, 0)`, { x: modeloId, m: DONO }));
  await L.importacaoConcluida();
  const daSede = LIDER(DONO, TODAS_AS_PERMISSOES, ["1 - Sede"]);
  const ANO = 2027, MES = 3, TRI = "2027-T1";
  for (const [nome, opcoes, token] of [["GestaoCatalogos", { catalogo: "areas" }], ["GestaoFundoFixoCaixa", {}], ["GestaoPrestacoesContas", {}], ["GestaoRateioGeral", {}], ["GestaoRateioGeral", { id: "pendentes" }], ["GestaoRateioGeral", { id: rateioId }], ["GestaoCampanhas", { id: campanhaId }],
    ["GestaoPrestacoesContas", { query: { mesReferencia: "2027-03" } }], ["FinRateio", {}, daSede], ["Estrutura", { acao: "perfis", id: cargoId }],
    ["ListarFechamentosTesouraria", { query: { mes: MES, ano: ANO } }], ["MeusOrgaosLocais", {}], ["MeusOrgaosLocais", {}, area], ["RelatorioSituacaoTesouro", { query: { mes: MES, ano: ANO } }], ["GestaoPessoas", { query: { ordem: "congregacao" } }],
    ["GestaoPessoas", { query: { ordem: "area", direcao: "desc" } }], ["GestaoConsolidadoDepartamental", { query: { mes: MES, ano: ANO, nivel: "GERAL" } }], ["GestaoCriseSeguranca", { acao: "seguranca" }],
    ["GestaoCuidadoPastoral", { acao: "boletim" }], ["GestaoCuidadoPastoral", { acao: "painel" }], ["GestaoDiscipulado", { acao: "funil" }], ["GestaoEbdCaderneta", { acao: "fechamentos", query: { trimestre: TRI } }],
    ["GestaoEbdCaderneta", { acao: "relatorio", query: { trimestre: TRI } }], ["GestaoEbdRevistas", { acao: "consolidado", query: { trimestre: TRI } }], ["GestaoEbdTurmas", { acao: "minhas-turmas" }],
    ["GestaoEbdTurmas", { acao: "visao-agrupada" }], ["GestaoExpansao", { acao: "catalogos" }], ["GestaoExpansao", { acao: "extensoes" }], ["GestaoTerritorio", { acao: "extensoes" }], ["GestaoTerritorio", { acao: "simulacao" }],
    ["GestaoMissoes", { acao: "catalogos" }], ["GestaoPsc", { acao: "painel", query: { ano: ANO } }], ["GestaoPsc", { acao: "avaliacoes", query: { ano: ANO } }], ["GestaoVoluntariado", { acao: "minhas-equipes" }],
    ["GestaoMinisterioMenores", { acao: "painel" }], ["GestaoMinisterioMenores", { acao: "painel-geral" }], ["FinDizimoDigital", { acao: "area" }, area], ["FinBlocos", { acao: "para-saida", query: { congregacaoId: id["1 - Sede"] } }],
    ["FinRateio", {}], ["FinRateio", {}, area], ["FinRepasses", { acao: "area" }, area], ["FinFechamento", {}]]) await pedir(nome, opcoes, token);
  const direto = async (rotulo, fn) => { try { await fn(); } catch (e) { ok(false, `${rotulo}: roda no SQL Server`, e.message); } };
  const rq = () => pool.request();
  await direto("o resultado da importação", () => db("importacaoMembrosDb.js").estado(pool));
  await direto("o relatório do comunicado", () => db("comunicacaoDb.js").relatorio(pool, { ver: { geral: true, membroId: DONO }, envioId }));
  await direto("o território do distrito", () => db("distritosDb.js").territorio(rq, 1));
  const cd = db("consolidadoDepartamental.js"), ids = Object.values(id);
  await direto("o consolidado por departamento", () => cd.consolidarPorDepartamento(pool, ids, MES, ANO));
  await direto("a comparação por porte", async () => conferir("a comparação por porte", (await cd.compararPorPorte(pool, ids, MES, ANO)).flatMap((g) => g.congregacoes || []).map((x) => x.nome || x.congregacaoNome)));
  const todas = [];
  (function varrer(pasta) {
    for (const x of fs.readdirSync(pasta, { withFileTypes: true })) {
      if (["node_modules", "__tests__"].includes(x.name)) continue;
      const c = path.join(pasta, x.name);
      if (x.isDirectory()) varrer(c);
      else if (x.name.endsWith(".js") && x.name !== "ordemCongregacoes.js") fs.readFileSync(c, "utf8").split("\n").forEach((l, i) => { if (/\b(?:ordemPorNumero|chaveDoNumero)\("/.test(l)) todas.push(`${path.relative(API, c).replace(/\\/g, "/")}:${i + 1}`); });
    }
  })(API);
  const faltam = todas.filter((x) => !rodou.has(x));
  console.log(`consultas com a regra que rodaram no SQL Server: ${todas.length - faltam.length} de ${todas.length}`);
  for (const x of faltam) console.log(`   não rodou: ${x}`);
  fim("e2e-332");
})().catch((e) => { console.error(e); L.shimEncerrar(); process.exit(1); });
