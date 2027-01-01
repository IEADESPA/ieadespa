// e2e-137-financeiro-despesas.js — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #137: AS DESPESAS DA CONGREGAÇÃO (a migração 219, a regra em
// shared/finDespesas.js, as consultas e os atos em shared/finDespesasDb.js e a rota FinDespesas) contra o SQL Server de verdade. Desenho: r38
// (aprovado em 18/12/2026). O exemplo é o dele: a luz de Vila Nova, R$ 180,00, com R$ 150,00 no caixa.
// Base: cenario-200, numa instância própria (dados de mentira):
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_d137 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_d137;Integrated Security=true' BASE=cenario-200 \
//     bash rodar.sh roteiro e2e-137-financeiro-despesas.js
// Cobre:
// - a migração 219 (sobre a 207 a 218), três vezes: as 3 tabelas, os índices, os 10 tipos semeados uma vez só; as CHECKs recusam o que não pode
//   (o jeito antes do aceite, a paga sem quem pagou, a nota sem o lugar dela, a série sem o mês, o "não houve" sem série, o mesmo mês duas vezes
//   na série); a volta (VOLTA-219) desfaz sem despesa e para sem mexer em nada com uma;
// - o caminho inteiro: cadastrar (a congregação e a área por ela; com e sem a nota; o prazo do dia 5), aceitar comum ou fixa, o Presidente acima
//   do valor (autorizar com a confirmação reforçada, não autorizar com o motivo), pagar e repor do caixa (que fica negativo, a recompor; zerado ou
//   negativo, a comum espera), a fixa que não mexe no caixa, o mês fechado, a nota depois, a que repete (nasce, conferir, "não houve", tirar);
// - o caixa da congregação (o extrato do "Caixa da congregação") com a despesa paga;
// - a permissão própria das despesas (a migração 507, três vezes; a resposta de 18/12): as caixinhas, a CHECK do perfil que cresce uma vez só com as
//   marcas de partida, o que a Geral muda que a reexecução não desfaz, a volta; o dirigente só com as despesas cadastra; o tesoureiro só com o
//   Financeiro não entra; quem só vê as despesas lê e não grava;
// - em espécie, do caixa único da Geral (a resposta de 18/12): a espécie desce, a linha no livro do dia, a recusa sem espécie bastante e a corrida
//   de dois pagamentos em espécie de congregações diferentes com espécie para um só;
// - as corridas de verdade (cada uma em dois processos, com a conexão própria, com o READ_COMMITTED_SNAPSHOT do Azure SQL): dois pagamentos do mesmo caixa, o mesmo pagamento duas vezes, dois
//   "mandar" da mesma série, aceitar × não aceitar;
// - a bateria de segurança: 401, 403 até em ação que não existe, o só ver, quem pode cada ato (congregação, área, Geral, Presidente), o mesmo
//   404 para fora do escopo e o que não existe, o lixo em cada campo (nunca 500, nada gravado, nada de texto interno), e nada do contador.
// O relógio (relogio.js) anda em 2027: 16/02 (fevereiro), 02/03 e 02/04.
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, sessao } = L;
const fs = require("fs");
const { spawn } = require("child_process");

RELOGIO.fixar("2027-02-16T15:00:00Z");
// a nota e o comprovante: no LocalDB o Blob não existe (o armazém de mentira dos outros roteiros do Financeiro)
const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarNotaDespesa = async (buffer, tipo) => { const nome = `dsn-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.salvarComprovanteDespesa = async (buffer, tipo) => { const nome = `dsc-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;
const H = require(path.join(API, "FinDespesas/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const HC = require(path.join(API, "FinCaixa/index.js"));
const FL = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const PRESIDENTE = 7913701, DA_AREA = 7913702, DE_CENTRAL = 7913703, DIRIGENTE = 7913704;
const CENTRAL = 1, VILA_NOVA = 2;
// as sessões nascem com o relógio de agora (valem 12 horas): refeitas a cada salto do relógio
let s = {};
const naGeralE = (chave) => sessao(DIRIGENTE, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: [chave, "pessoas", "despesas"], concessoes: [
  { origem: "PROPRIA", permissoes: [chave, "pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" },
  { origem: "CARGO", permissoes: ["despesas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova E2E"] }] });
const sessoes = () => (s = {
  local: LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]),
  localVer: LIDER(TESOUREIRA_LOCAL, ["despesas_ver"], ["Vila Nova E2E"]),
  // o tesoureiro com o perfil sem as despesas, e o dirigente só com elas (sem o Financeiro: não lança dízimo)
  soFinanceiro: LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]),
  dirigente: LIDER(DIRIGENTE, ["pessoas", "estrutura", "despesas"], ["Vila Nova E2E"]),
  semNada: LIDER(TESOUREIRA_LOCAL, ["pessoas"], ["Vila Nova E2E"]),
  central: LIDER(DE_CENTRAL, ["financeiro", "despesas"], ["Central E2E"]),
  area: LIDER(DA_AREA, ["financeiro", "despesas"], ["Central E2E", "Vila Nova E2E"], "AREA"),
  regiao: LIDER(DA_AREA, ["financeiro", "despesas"], ["Central E2E", "Vila Nova E2E"], "REGIAO"),
  geral: GERAL(TESOUREIRO_GERAL, ["financeiro"]),
  // o I-1 do portão (22/12): o Secretário Geral, que só vê o Financeiro na Geral, e é também o dirigente de Vila Nova; e a mesma pessoa com o Financeiro
  geralVer: naGeralE("financeiro_ver"), geralAge: naGeralE("financeiro"),
  pres: GERAL(PRESIDENTE, ["financeiro"]),
  presSemFator: sessao(PRESIDENTE, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] })
});
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const PNG = { tipo: "image/png", nome: "boleto-luz-janeiro.png",
  base64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString("base64") };
const PDF = { tipo: "application/pdf", nome: "nota-mercado.pdf", base64: Buffer.from("%PDF-1.4 nota de mentira").toString("base64") };

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
function blocoDaVolta(arquivo = "219_financeiro_despesas.sql", marca = "VOLTA-219") {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", arquivo), "utf8");
  return texto.slice(texto.indexOf(`/* ${marca}`) + `/* ${marca}`.length, texto.indexOf(`${marca} */`)).trim();
}
const blocoDaVolta507 = () => blocoDaVolta("507_permissao_despesas.sql", "VOLTA-507");
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key|UNIQUE/i.test(String(e.message)); }
}
const TABELAS = ["FinDespesas", "FinDespesaTipos", "FinDespesasLimites", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
let recibo = 1370;
/** um repasse aceito pela Geral (a espécie entregue entra no caixa e a parte da Geral, os 60%, sai): o caixa ganha 40% do que ele trouxe */
async function repasse(congregacaoId, mes, numero, dizimos, aceitoEm) {
  recibo += 1;
  const de = String(numero * 10 - 9).padStart(2, "0"), ate = String(numero * 10).padStart(2, "0");
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, PrimeiraFolha, UltimaFolha,
      VaiLevar, Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo)
    OUTPUT INSERTED.RepasseId VALUES (${congregacaoId}, '${mes}', ${numero}, '${mes.slice(0, 8)}${de}', '${mes.slice(0, 8)}${ate}', ${dizimos.toFixed(2)}, 0, 0,
      0, 0, ${dizimos.toFixed(2)}, 0, NULL, NULL, 0, 0, ${TESOUREIRA_LOCAL}, N'ACEITO', ${dizimos.toFixed(2)},
      ${TESOUREIRO_GERAL}, '${aceitoEm}', 2027, ${recibo}, N'D${recibo}')`));
}
const despesa = (id) => um(`SELECT * FROM FinDespesas WHERE DespesaId = ${Number(id)}`);
const auditou = async (acao, id) => Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinDespesas' AND Acao = N'${acao}' AND RegistroId = ${Number(id)}`));
const caixaDe = async (congregacaoId) => {
  const r = await GET(H, "", congregacaoId === VILA_NOVA ? s.local : s.central);
  return r.body && r.body.caixa ? r.body.caixa.saldo : null;
};
// a corrida de verdade: cada chamada num processo, com a conexão própria, no mesmo instante
const operario = (spec) => new Promise((resolve) => {
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
  let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
  p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida: saida.slice(-400) }); });
});
const corrida = (chamadas) => { const t0 = Date.now() + 6000; return Promise.all(chamadas.map(([nome, args]) => operario({ funcao: { modulo: "finDespesasDb", nome, args }, t0 }))); };
const GERAL_USUARIO = { membroId: TESOUREIRO_GERAL, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] };
const LOCAL_USUARIO = { membroId: TESOUREIRA_LOCAL, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova E2E"], permissoes: ["financeiro"] };

(async () => {
  sessoes();
  console.log(`== hoje (Belém, o relógio do roteiro): ${L.hojeBr()} ==`);
  console.log("== a migração 219 (sobre a 207 a 218), três vezes ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(219);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN ('FinDespesas', 'FinDespesaTipos', 'FinDespesasLimites')`)) === 3, "as 3 tabelas da 219 existem");
  const indices = await q(`SELECT name FROM sys.indexes WHERE name IN ('UX_FinDespesas_Serie', 'IX_FinDespesas_Congregacao', 'IX_FinDespesas_Fila', 'IX_FinDespesas_Tipo')`);
  ok(indices.length === 4, "os 4 índices da 219 existem", indices.map((x) => x.name));
  const tipos0 = await q(`SELECT Nome FROM FinDespesaTipos ORDER BY TipoId`);
  ok(tipos0.length === 10 && tipos0[0].Nome === "Luz" && tipos0[9].Nome === "Outras", "os 10 tipos da r38, semeados uma vez só (a 219 rodou 3 vezes)", tipos0.map((x) => x.Nome));
  const partida = await q(`SELECT Valor, MudadoPor FROM FinDespesasLimites`);
  ok(partida.length === 1 && Number(partida[0].Valor) === 5000 && partida[0].MudadoPor === null, "o valor do Presidente começa em R$ 5.000,00 (a decisão dele de 18/12), uma linha só", partida);

  // o M-1 do portão (23/12): num banco que já tem a tabela sem a trava "quem autorizou não paga", a 219 de novo a põe (ligada e conferida), uma vez só
  const trava = async () => JSON.stringify(await q(`SELECT is_disabled AS d, is_not_trusted AS n FROM sys.check_constraints WHERE name = 'CK_FinDespesas_QuemAutorizouNaoPaga'`));
  const NASCEU = JSON.stringify([{ d: false, n: false }]);
  ok(await trava() === NASCEU, "a trava \"quem autorizou não paga\" nasce com a 219 (que rodou 3 vezes)", await trava());
  await q(`ALTER TABLE FinDespesas DROP CONSTRAINT CK_FinDespesas_QuemAutorizouNaoPaga`);
  ok(await trava() === "[]", "tirada a trava, a tabela fica sem ela");
  await aplicarMigracao(219);
  ok(await trava() === NASCEU, "a 219 de novo, com a tabela já criada: a trava volta", await trava());
  await aplicarMigracao(219);
  ok(await trava() === NASCEU, "e mais uma vez: a mesma trava, sem erro", await trava());

  console.log("== a volta da 219 sem despesa: desfaz, e a 219 volta ==");
  await q(blocoDaVolta());
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN ('FinDespesas', 'FinDespesaTipos', 'FinDespesasLimites')`)) === 0, "a volta tirou as 3 tabelas");
  await aplicarMigracao(219);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinDespesaTipos`)) === 10, "a 219 voltou, com os 10 tipos");
  for (const n of [235, 236, 237]) await aplicarMigracao(n);   // a 235 (a fixa sai antes de dividir, #217) e a 236 (a despesa no Conselho Fiscal, #218)

  console.log("== a migração 507 (a permissão própria das despesas), três vezes ==");
  // o perfil do cargo (a 430, sobre a 400) entra se a base for de antes da Estrutura
  if (!Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'EstruturaPerfis'`))) for (const n of [400, 430]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(507);
  ok(Number(await escalar(`SELECT COUNT(*) FROM Funcionalidades WHERE Chave IN (N'despesas', N'despesas_ver')`)) === 2, "as duas caixinhas (despesas e despesas_ver), uma vez cada");
  const marcas = async () => (await q(`SELECT c.Nivel + ':' + c.Nome AS x FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId
    WHERE p.Modulo IN (N'despesas', N'despesas_ver') ORDER BY c.Nivel, c.Nome`)).map((l) => l.x);
  const MARCAS = ["AREA:Tesoureiro da área", "CONGREGACAO:Dirigente", "CONGREGACAO:Secretário", "CONGREGACAO:Tesoureiro"];
  ok(JSON.stringify(await marcas()) === JSON.stringify(MARCAS), "as marcas de partida: o dirigente, a secretaria e a tesouraria da congregação, e a tesouraria da área", await marcas());
  ok(await recusaNoBanco(`INSERT INTO EstruturaPerfis (CargoId, Modulo) SELECT TOP 1 CargoId, N'despesas_x' FROM EstruturaCargos`), "a CHECK do perfil recusa um módulo inventado");
  // a Geral muda pela tela (o secretário passa a só ver; o tesoureiro da área sai): a reexecução não desfaz
  await q(`UPDATE p SET Modulo = N'despesas_ver' FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId WHERE c.Nivel = N'CONGREGACAO' AND c.Nome = N'Secretário' AND p.Modulo = N'despesas';
    DELETE p FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId WHERE c.Nivel = N'AREA' AND c.Nome = N'Tesoureiro da área' AND p.Modulo = N'despesas'`);
  await aplicarMigracao(507);
  ok(JSON.stringify(await marcas()) === JSON.stringify(["CONGREGACAO:Dirigente", "CONGREGACAO:Secretário", "CONGREGACAO:Tesoureiro"])
    && Number(await escalar(`SELECT COUNT(*) FROM EstruturaPerfis WHERE Modulo = N'despesas_ver'`)) === 1, "o que a Geral mudou fica (a 507 de novo não devolve)", await marcas());
  // a volta (VOLTA-507): tira as linhas, devolve a CHECK dos três e as caixinhas; a 507 de novo põe tudo como na primeira vez
  await q(blocoDaVolta507());
  ok(Number(await escalar(`SELECT COUNT(*) FROM Funcionalidades WHERE Chave IN (N'despesas', N'despesas_ver')`)) === 0 && (await marcas()).length === 0
    && await recusaNoBanco(`INSERT INTO EstruturaPerfis (CargoId, Modulo) SELECT TOP 1 CargoId, N'despesas' FROM EstruturaCargos`), "a volta da 507 desfaz (a CHECK dos três)");
  await aplicarMigracao(507);
  ok(JSON.stringify(await marcas()) === JSON.stringify(MARCAS), "a 507 depois da volta: como na primeira vez");

  console.log("== as pessoas e o caixa (dados de mentira) ==");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${PRESIDENTE}, N'Pr. Samuel Araújo E2E', ${CENTRAL}, 'ATIVO'),
    (${DA_AREA}, N'Marcos da Área E2E', ${CENTRAL}, 'ATIVO'), (${DE_CENTRAL}, N'Lia de Central E2E', ${CENTRAL}, 'ATIVO'),
    (${DIRIGENTE}, N'Pb. Davi Dirigente E2E', ${VILA_NOVA}, 'ATIVO')`);
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE CargoOuFuncao = 'PRESIDENTE' AND DataFim IS NULL
      AND OrgaoId = (SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'DIRETORIA_EXECUTIVA');
    INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) SELECT TOP 1 OrgaoId, ${PRESIDENTE}, 'FUNCAO', 'PRESIDENTE', '2025-01-01'
      FROM Orgaos WHERE Sigla = 'DIRETORIA_EXECUTIVA'`);
  // Vila Nova: um repasse de R$ 375,00 aceito em 01/02 (entra a espécie, sai a parte da Geral, R$ 225,00): o caixa fica em R$ 150,00
  await repasse(VILA_NOVA, "2027-01-01", 1, 375, "2027-02-01T13:00:00");
  // Central: R$ 2.500,00 (o caixa fica em R$ 1.000,00)
  await repasse(CENTRAL, "2027-01-01", 1, 2500, "2027-02-01T13:00:00");
  ok(await caixaDe(VILA_NOVA) === 15000, "o caixa de Vila Nova: R$ 150,00", await caixaDe(VILA_NOVA));
  ok(await caixaDe(CENTRAL) === 100000, "o caixa de Central: R$ 1.000,00");

  console.log("== as CHECKs da 219 recusam o que não pode ==");
  const tipoLuz = Number(await escalar(`SELECT TipoId FROM FinDespesaTipos WHERE Nome = N'Luz'`));
  const base = (extra) => `INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, QuemPaga, CriadoPor${extra[0]})
    VALUES (${VILA_NOVA}, ${tipoLuz}, N'x', 10, '2027-02-10', '2027-02-01', N'GERAL', ${TESOUREIRA_LOCAL}${extra[1]})`;
  ok(await recusaNoBanco(base([", Jeito", ", N'COMUM'"])), "o jeito antes do aceite (esperando a Geral)");
  ok(await recusaNoBanco(base([", Situacao, Jeito, DecididoPor, DecididoEm", ", N'PAGA', N'COMUM', 1002, SYSUTCDATETIME()"])), "a paga sem quem pagou, o dia e de onde");
  ok(await recusaNoBanco(base([", NotaNome, NotaTipo, NotaArquivo, NotaPor, NotaEm", ", N'abr-1-x', N'image/png', N'x.png', 1003, SYSUTCDATETIME()"])),
    "a nota fora do lugar dela (o nome sem \"dsn-\")");
  ok(await recusaNoBanco(base([", Repete", ", 1"])), "repetir sem a série");
  ok(await recusaNoBanco(base([", Situacao", ", N'NAO_HOUVE'"])), "o \"não houve\" sem a série");
  ok(await recusaNoBanco(base(["", ""]).replace("'2027-02-10', '2027-02-01'", "'2027-02-10', '2027-02-15'")), "o mês do relatório fora do dia 1º");
  ok(await recusaNoBanco(base([", Situacao, Jeito, DecididoPor, DecididoEm, Motivo", ", N'ACEITA', N'COMUM', 1002, SYSUTCDATETIME(), N'x'"])), "a aceita com o motivo da recusa");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinDespesas`)) === 0, "nada foi gravado pelas recusas");

  console.log("== a congregação cadastra (a luz, a limpeza já paga, o conserto fora do prazo) ==");
  let r = await GET(H, "tipos", s.local);
  ok(r.status === 200 && r.body.tipos.length === 10 && r.body.tipos[9].nome === "Outras" && r.body.tipos[0].exemplo, "a lista de tipos para escolher (\"Outras\" no fim, com o exemplo)", r.body);
  ok(r.body.tipos.slice(0, 5).map((t) => t.nome).join(",") === "Luz,Água,Aluguel,Internet e telefone,Gás",
    "na ordem do desenho r38 (a da semente: Luz, Água, Aluguel...), não a do alfabeto", r.body.tipos.map((t) => t.nome));
  const T = Object.fromEntries(r.body.tipos.map((t) => [t.nome, t.id]));
  let antes = await retrato();
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Luz"], detalhe: "conta de janeiro", valor: "180,00", dia: "2027-02-15", quemPaga: "GERAL", repete: true, nota: PNG });
  ok(r.status === 201 && r.body.id, "a luz de Vila Nova (R$ 180,00, a Geral paga, repete, com a foto do boleto): 201", r.body);
  const LUZ = r.body.id;
  let d = await despesa(LUZ);
  ok(d.Situacao === "ESPERA" && d.CongregacaoId === VILA_NOVA && Number(d.Valor) === 180 && d.Mes.toISOString().slice(0, 10) === "2027-02-01" && !d.ForaDoPrazo
    && d.Repete && d.SerieId === LUZ && d.SerieMes.toISOString().slice(0, 10) === "2027-02-01" && /^dsn-/.test(d.NotaNome) && d.NotaArquivo === "boleto-luz-janeiro.png"
    && d.NotaPor === TESOUREIRA_LOCAL && d.CriadoPor === TESOUREIRA_LOCAL && !d.PelaArea, "no banco: esperando a Geral, fevereiro, a série começa nela, a nota com quem mandou", d);
  ok(await auditou("FIN_DESPESA_CADASTRAR", LUZ) === 1, "a trilha do cadastro");
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Limpeza"], detalhe: "produtos de limpeza", valor: "50,00", dia: "2027-02-08", quemPaga: "CONGREGACAO" });
  ok(r.status === 201 && /falta a nota/.test(r.body.mensagem), "a limpeza que Vila Nova já pagou, sem a nota: 201, \"falta a nota\"", r.body);
  const LIMPEZA = r.body.id;
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Manutenção"], detalhe: "conserto da fechadura", valor: "85,00", dia: "2027-01-28", quemPaga: "CONGREGACAO" });
  ok(r.status === 201 && /Passou do dia 5: entra em fevereiro/.test(r.body.mensagem), "o conserto de 28/01 cadastrado em 16/02: entra em fevereiro, com advertência", r.body);
  const CONSERTO = r.body.id;
  d = await despesa(CONSERTO);
  ok(d.ForaDoPrazo === true && d.Mes.toISOString().slice(0, 10) === "2027-02-01", "no banco: fora do prazo, no mês de fevereiro", d);

  console.log("== a área cadastra por uma congregação dela ==");
  r = await POST(H, "cadastrar", s.area, { tipoId: T["Aluguel"], detalhe: "salão de fevereiro", valor: "900,00", dia: "2027-02-10", quemPaga: "GERAL", repete: true });
  ok(r.status === 422 && r.body.mensagem === "Escolha a congregação.", "a área sem dizer a congregação: 422", r.body);
  r = await POST(H, "cadastrar", s.area, { congregacaoId: CENTRAL, tipoId: T["Aluguel"], detalhe: "salão de fevereiro", valor: "900,00", dia: "2027-02-10", quemPaga: "GERAL", repete: true });
  ok(r.status === 201, "o aluguel de Central, pela área: 201", r.body);
  const ALUGUEL = r.body.id;
  d = await despesa(ALUGUEL);
  ok(d.PelaArea === true && d.CongregacaoId === CENTRAL && d.CriadoPor === DA_AREA, "no banco: pela área, em nome de Central, com quem fez", d);

  console.log("== o cadastro recusado não grava nada ==");
  antes = await retrato();
  const recusas = [
    [{ tipoId: 99999, detalhe: "x", valor: "1,00", dia: "2027-02-10", quemPaga: "GERAL" }, "Escolha o tipo na lista."],
    [{ tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2026-12-20", quemPaga: "GERAL" }, "O que é de 2026 não se lança aqui: cadastre a despesa a partir de 01/01/2027."],
    [{ tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-02-20", quemPaga: "CONGREGACAO" }, "O dia do pagamento é depois de hoje: confira a data."],
    [{ tipoId: T["Luz"], detalhe: "x", valor: "0", dia: "2027-02-10", quemPaga: "GERAL" }, "Confira o valor: maior que zero, com até 2 casas."],
    [{ tipoId: T["Luz"], detalhe: "  ", valor: "1,00", dia: "2027-02-10", quemPaga: "GERAL" }, "Escreva o detalhe (até 120 letras)."],
    [{ tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2028-03-01", quemPaga: "GERAL" }, "Confira a data: mais de um ano à frente."],
    [{ tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-02-10", quemPaga: "GERAL", nota: { tipo: "image/png", base64: "aGVsbG8=", nome: "x.png" } }, null]
  ];
  for (const [corpo, msg] of recusas) {
    r = await POST(H, "cadastrar", s.local, corpo);
    ok(r.status === 422 && (msg === null || r.body.mensagem === msg), `recusado: ${msg || "o anexo que não é o que diz"}`, r.body);
  }
  ok((await retrato()) === antes, "as recusas não gravaram nada (nem a trilha)");
  const guardadasAntes = guardadas.length;

  console.log("== o Presidente define o valor (só ele, com a confirmação reforçada) ==");
  r = await GET(H, "fila", s.geral);
  ok(r.status === 200 && r.body.limite === 500000 && r.body.aceitar.length === 4 && r.body.aceitar.every((x) => !x.vaiAoPresidente),
    "a fila: 4 para aceitar, todas abaixo de R$ 5.000,00 (o valor de partida)", r.body);
  const luzNaFila = r.body.aceitar.find((x) => x.id === LUZ);
  ok(luzNaFila && luzNaFila.caixa === 15000 && luzNaFila.area !== undefined && luzNaFila.temNota && luzNaFila.situacaoTexto === "esperando a Geral",
    "a luz na fila: o caixa de Vila Nova (R$ 150,00), a nota, a etiqueta", luzNaFila);
  ok((await POST(H, "limite", s.geral, { valor: "2.000,00" })).status === 403, "a Tesouraria Geral não muda o valor (403)");
  r = await POST(H, "limite", s.presSemFator, { valor: "2.000,00" });
  ok(r.status === 428 && r.body.precisaFator, "o Presidente sem a confirmação recente: 428", r.body);
  r = await POST(H, "limite", s.pres, { valor: "2.000,00" });
  ok(r.status === 200 && r.body.valor === 200000, "o Presidente guarda R$ 2.000,00", r.body);
  r = await GET(H, "limite", s.geral);
  ok(r.status === 200 && r.body.valor === 200000 && r.body.mudancas[0].por === "Pr. Samuel Araújo E2E" && r.body.mudancas[1].valor === 500000
    && r.body.mudancas[1].inicial, "a Geral vê o valor, quem mudou e o de partida", r.body);
  ok((await GET(H, "limite", s.local)).status === 403, "a congregação não vê o valor do Presidente (403)");
  r = await GET(H, "", s.local);
  ok(r.status === 200 && r.body.limite === 200000, "mas o painel dela traz o valor, para o \"Como fica\" do cadastro (o desenho: acima dele, decide o Presidente)", r.body.limite);
  ok((await GET(H, "fila", s.geral)).body.ehPresidente === false && (await GET(H, "fila", s.pres)).body.ehPresidente === true,
    "a fila diz se quem vê é o Presidente (a tela dele) ou a Tesouraria Geral");
  ok(r.status === 200 && (await GET(H, "limite", s.geral)).body.ehPresidente === false && (await GET(H, "limite", s.pres)).body.ehPresidente === true,
    "a tela de Parâmetros sabe se quem vê é o Presidente (ele muda) ou a Tesouraria Geral (só vê)");

  console.log("== a Tesouraria Geral aceita (comum ou fixa) ou não aceita ==");
  ok((await POST(H, "aceitar", s.local, { id: LUZ, jeito: "COMUM" })).status === 403, "a congregação não aceita (403)");
  ok((await POST(H, "aceitar", s.area, { id: LUZ, jeito: "COMUM" })).status === 403, "a área não aceita (403)");
  ok((await POST(H, "aceitar", s.geral, { id: LUZ, jeito: "OUTRO" })).status === 422, "o jeito que não existe: 422");
  r = await POST(H, "aceitar", s.geral, { id: LUZ, jeito: "COMUM" });
  ok(r.status === 200 && r.body.situacao === "ACEITA", "a luz aceita como comum (abaixo de R$ 2.000,00: não vai ao Presidente)", r.body);
  d = await despesa(LUZ);
  ok(d.Situacao === "ACEITA" && d.Jeito === "COMUM" && d.DecididoPor === TESOUREIRO_GERAL && !d.PeloPresidente, "no banco: aceita, comum, quem decidiu", d);
  r = await POST(H, "aceitar", s.geral, { id: LUZ, jeito: "FIXA" });
  ok(r.status === 409 && r.body.mensagem === "A Tesouraria Geral já decidiu esta despesa.", "aceitar de novo: 409", r.body);
  ok((await POST(H, "aceitar", s.geral, { id: LIMPEZA, jeito: "COMUM" })).status === 200, "a limpeza aceita como comum");
  ok((await POST(H, "aceitar", s.geral, { id: ALUGUEL, jeito: "FIXA" })).status === 200, "o aluguel de Central aceito como fixa");
  ok((await POST(H, "nao-aceitar", s.geral, { id: CONSERTO })).status === 422, "não aceitar sem o motivo: 422");
  r = await POST(H, "nao-aceitar", s.geral, { id: CONSERTO, motivo: "o conserto foi pago pelo dono do salão" });
  ok(r.status === 200 && (await despesa(CONSERTO)).Situacao === "NAO_ACEITA", "o conserto não aceito, com o motivo", r.body);
  r = await GET(H, "", s.local);
  const consertoNaLista = r.body.despesas.find((x) => x.id === CONSERTO);
  ok(consertoNaLista && consertoNaLista.motivo === "o conserto foi pago pelo dono do salão" && consertoNaLista.situacaoTexto === "não aceita" && !consertoNaLista.faltaNota,
    "Vila Nova vê o motivo (e a recusada não pede nota)", consertoNaLista);

  console.log("== acima do valor: o Presidente autoriza ou não ==");
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Manutenção"], detalhe: "reforma do banheiro", valor: "6.940,00", dia: "2027-02-14", quemPaga: "GERAL", nota: PDF });
  const REFORMA = r.body.id;
  r = await POST(H, "aceitar", s.geral, { id: REFORMA, jeito: "COMUM" });
  ok(r.status === 200 && r.body.situacao === "PRESIDENTE" && /Acima de R\$ 2\.000,00: vai ao Presidente/.test(r.body.mensagem), "a reforma (R$ 6.940,00) aceita vai ao Presidente", r.body);
  ok((await POST(H, "autorizar", s.geral, { id: REFORMA })).status === 403, "a Tesouraria Geral não autoriza (403)");
  ok((await POST(H, "autorizar", s.presSemFator, { id: REFORMA })).status === 428, "o Presidente sem a confirmação recente: 428");
  ok((await POST(H, "pagar", s.geral, { id: REFORMA, de: "CONTA_GERAL" })).status === 409, "a que espera o Presidente não se paga (409)");
  r = await POST(H, "autorizar", s.pres, { id: REFORMA });
  d = await despesa(REFORMA);
  ok(r.status === 200 && d.Situacao === "ACEITA" && d.PeloPresidente && d.PresidentePor === PRESIDENTE, "o Presidente autorizou: aceita, com quem", d);
  ok((await POST(H, "autorizar", s.pres, { id: REFORMA })).status === 409, "autorizar de novo: 409");
  // acima do valor, ele autoriza e OUTRA pessoa paga (a regra dele de 22/12/2026)
  let antesDoPagar = await retrato();
  const arquivosAntes = guardadas.length;
  for (const de of ["CONTA_GERAL", "ESPECIE"]) {
    r = await POST(H, "pagar", s.pres, { id: REFORMA, de, dia: "2027-02-16", comprovante: PNG });
    ok(r.status === 409 && r.body.mensagem === "Quem autorizou esta despesa não anota o pagamento dela: outra pessoa da Tesouraria Geral anota."
      && await retrato() === antesDoPagar && guardadas.length === arquivosAntes, `o Presidente não paga a que ele autorizou (${de}): 409, nada gravado e nenhum arquivo`, r.body);
  }
  const pagarNoBanco = (quem) => `UPDATE FinDespesas SET Situacao = N'PAGA', PagoPor = ${quem}, PagoEm = SYSUTCDATETIME(), PagoDia = '2027-02-16', PagoDe = N'CONTA_GERAL' WHERE DespesaId = ${REFORMA}`;
  ok(await recusaNoBanco(pagarNoBanco(PRESIDENTE)) && (await despesa(REFORMA)).Situacao === "ACEITA", "o banco também recusa: quem autorizou não paga");
  ok(!(await recusaNoBanco(`BEGIN TRAN; ${pagarNoBanco(TESOUREIRO_GERAL)}; ROLLBACK;`)) && await retrato() === antesDoPagar, "e aceita outra pessoa (desfeito: a reforma se paga adiante, pela rota)");
  const naFilaDe = async (quem) => (await GET(H, "fila", quem)).body.pagar.find((x) => x.id === REFORMA).autorizeiEu;
  ok(await naFilaDe(s.pres) === true && await naFilaDe(s.geral) === false, "a fila diz a quem autorizou que a despesa não é dele para pagar; à Tesouraria Geral, não");
  r = await GET(H, "", s.local);
  const reformaNaLista = r.body.despesas.find((x) => x.id === REFORMA);
  ok(reformaNaLista && reformaNaLista.peloPresidente && typeof reformaNaLista.presidenteEm === "string" && !Number.isNaN(Date.parse(reformaNaLista.presidenteEm)),
    "na lista de Vila Nova, quando o Presidente autorizou (\"o Presidente autorizou em 02/02\")", reformaNaLista);
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Som e instrumentos"], detalhe: "mesa de som nova", valor: "3.200,00", dia: "2027-02-14", quemPaga: "GERAL" });
  const SOM = r.body.id;
  await POST(H, "aceitar", s.geral, { id: SOM, jeito: "COMUM" });
  ok((await POST(H, "nao-autorizar", s.pres, { id: SOM })).status === 422, "não autorizar sem o motivo: 422");
  r = await POST(H, "nao-autorizar", s.pres, { id: SOM, motivo: "esperar o orçamento de março" });
  d = await despesa(SOM);
  ok(r.status === 200 && d.Situacao === "NAO_AUTORIZADA" && d.MotivoPresidente === "esperar o orçamento de março", "o Presidente não autorizou, com o motivo", d);

  console.log("== a Geral paga e repõe do caixa (que fica negativo, a recompor) ==");
  ok((await POST(H, "pagar", s.local, { id: LUZ, de: "CONTA_GERAL" })).status === 403, "a congregação não paga (403)");
  ok((await POST(H, "pagar", s.geral, { id: LUZ, de: "CONTA_GERAL", dia: "2027-02-20" })).status === 422, "o dia do pagamento depois de hoje: 422");
  ok((await POST(H, "pagar", s.geral, { id: LUZ })).status === 422, "sem dizer de onde: 422");
  r = await POST(H, "pagar", s.geral, { id: LUZ, de: "CONTA_GERAL", dia: "2027-02-12", comprovante: PNG });
  ok(r.status === 200 && r.body.caixa === -3000 && r.body.aRecompor === 3000 && /ficou em −R\$ 30,00, a recompor/.test(r.body.mensagem),
    "a luz paga inteira: o caixa de Vila Nova vai de R$ 150,00 a −R$ 30,00, a recompor", r.body);
  d = await despesa(LUZ);
  ok(d.Situacao === "PAGA" && d.PagoPor === TESOUREIRO_GERAL && d.PagoDia.toISOString().slice(0, 10) === "2027-02-12" && d.PagoDe === "CONTA_GERAL" && /^dsc-/.test(d.ComprovanteNome),
    "no banco: paga, por quem, o dia, de onde e o comprovante", d);
  ok(await auditou("FIN_DESPESA_PAGAR", LUZ) === 1, "a trilha do pagamento");
  r = await GET(H, "", s.local);
  ok(r.body.caixa.saldo === -3000 && r.body.caixa.aRecompor === 3000 && r.body.caixa.ultimaDespesa && r.body.caixa.ultimaDespesa.valor === 18000
    && r.body.caixa.ultimaDespesa.antes === 15000 && r.body.caixa.ultimaDespesa.depois === -3000, "o painel de Vila Nova: tinha R$ 150,00, a luz tirou R$ 180,00, está em −R$ 30,00", r.body.caixa);
  ok(r.body.caixa.ultimaDespesa.titulo === "A luz, paga inteira pela Geral" && r.body.despesas.find((x) => x.id === LUZ).inteira === true
    && r.body.despesas.filter((x) => x.inteira).length === 1, "a luz \"paga inteira\" (deixou o caixa negativo): na lista e no cartão do caixa; as outras não", r.body.caixa);
  r = await GET(HS, "", s.local, { congregacao: String(VILA_NOVA) });
  const linhaLuz = r.body && r.body.congregacao && (r.body.congregacao.linhas || []).find((l) => l.tipo === "despesa");
  ok(r.status === 200 && linhaLuz && linhaLuz.valor === -18000 && linhaLuz.saldo === -3000 && /Luz · conta de janeiro/.test(linhaLuz.titulo)
    && linhaLuz.despesa && linhaLuz.despesa.id === LUZ && linhaLuz.despesa.quemPaga === "GERAL",
    "o extrato do Caixa da congregação tem a linha da luz (−R$ 180,00, o saldo −R$ 30,00)", r.body && r.body.congregacao);
  // a tela da própria congregação (a r38): as despesas do mês no caixa, as que esperam e o cartão do caixa; quem abre pelo número não as recebe
  ok(r.body.congregacao.despesas === undefined, "o extrato aberto pelo número da congregação (a Geral e a área) segue sem as despesas do mês");
  r = await GET(HS, "", s.local);
  let noMes = r.body && r.body.congregacao && r.body.congregacao.despesas;
  const esperam = await um(`SELECT COUNT(*) n, SUM(Valor) v FROM FinDespesas WHERE CongregacaoId = ${VILA_NOVA} AND Situacao IN (N'ESPERA', N'PRESIDENTE')`);
  ok(r.status === 200 && r.body.nivel === "local" && noMes && noMes.mes === "2027-02-01" && noMes.linhas.length === 1 && noMes.linhas[0].id === LUZ
    && noMes.linhas[0].jeito === "COMUM" && noMes.linhas[0].fica === -3000 && noMes.caixa.aRecompor === 3000, "o Caixa da congregação: a luz no mês, com o caixa depois dela", noMes);
  ok(noMes.esperando.n === Number(esperam.n) && noMes.esperando.valor === Math.round(Number(esperam.v || 0) * 100), "e quantas esperam a Geral ou o Presidente, com a soma", { noMes: noMes.esperando, esperam });
  ok((await POST(H, "pagar", s.geral, { id: LUZ, de: "CONTA_GERAL" })).status === 409, "pagar de novo: 409");
  const semNota = await retrato();
  r = await POST(H, "pagar", s.geral, { id: LIMPEZA, de: "CONTA_GERAL", comprovante: PNG });
  ok(r.status === 422 && /^Falta a nota: .*a Geral não repõe\./.test(r.body.mensagem) && await retrato() === semNota && apagadas.length === 0,
    "repor a limpeza sem a nota: 422, nada gravado, e o comprovante nem sobe (#354)", r.body);

  console.log("== a nota que chega depois, antes de a Geral repor (#354: sem ela o dinheiro não sai) ==");
  r = await GET(H, "", s.local);
  const limp = r.body.despesas.find((x) => x.id === LIMPEZA);
  ok(limp && limp.faltaNota && limp.situacaoTexto === "caixa negativo: espera dinheiro" && r.body.numeros.faltaNota >= 1, "a limpeza que espera aparece com \"falta a nota\"", limp);
  ok((await POST(H, "anexar-nota", s.local, { id: LIMPEZA })).status === 422, "anexar sem a foto: 422");
  const doCentral = await POST(H, "anexar-nota", s.central, { id: LIMPEZA, nota: PDF });
  const naoExiste = await POST(H, "anexar-nota", s.central, { id: 999999, nota: PDF });
  ok(doCentral.status === 404 && igual(doCentral, naoExiste), "Central não anexa na despesa de Vila Nova: o mesmo 404 da que não existe", [doCentral, naoExiste]);
  r = await POST(H, "anexar-nota", s.local, { id: LIMPEZA, nota: PDF });
  d = await despesa(LIMPEZA);
  ok(r.status === 200 && /^dsn-/.test(d.NotaNome) && d.NotaArquivo === "nota-mercado.pdf" && d.NotaPor === TESOUREIRA_LOCAL, "a nota guardada, com quem mandou", d);
  ok((await POST(H, "anexar-nota", s.local, { id: LIMPEZA, nota: PDF })).status === 409, "a nota de novo: 409");
  ok((await POST(H, "anexar-nota", s.local, { id: CONSERTO, nota: PDF })).status === 409, "a recusada não recebe nota: 409");
  ok(apagadas.length === 0, "os 3 atos recusados (Central, a nota repetida e a recusada) nem subiram o arquivo", apagadas);

  r = await POST(H, "pagar", s.geral, { id: LIMPEZA, de: "CONTA_GERAL" });
  ok(r.status === 409 && r.body.mensagem === "O caixa da congregação está negativo, a recompor: a despesa comum espera entrar dinheiro.",
    "a limpeza (comum) com o caixa negativo: espera entrar dinheiro (409)", r.body);
  r = await GET(H, "fila", s.geral);
  const limpezaNaFila = r.body.pagar.find((x) => x.id === LIMPEZA);
  ok(limpezaNaFila && limpezaNaFila.podePagar === false && limpezaNaFila.situacaoTexto === "caixa negativo: espera dinheiro", "na fila: a limpeza espera o caixa", limpezaNaFila);
  r = await POST(H, "pagar", s.geral, { id: ALUGUEL, de: "CONTA_GERAL", dia: "2027-02-10" });
  ok(r.status === 200 && r.body.caixa === null && /A fixa sai do próximo repasse da congregação, antes de dividir\./.test(r.body.mensagem), "o aluguel (fixa) de Central pago: não passa pelo caixa", r.body);
  ok(await caixaDe(CENTRAL) === 100000, "o caixa de Central continua em R$ 1.000,00");
  noMes = (await GET(HS, "", s.central)).body.congregacao.despesas;
  ok(noMes.linhas.length === 1 && noMes.linhas[0].id === ALUGUEL && noMes.linhas[0].jeito === "FIXA" && noMes.linhas[0].dia === "2027-02-10" && noMes.linhas[0].fica === 100000
    && noMes.linhas[0].mes === "2027-02-01" && noMes.caixa.ultimaDespesa === null, "o Caixa de Central: o aluguel aparece e não mexe no caixa", noMes);
  // o mês fechado pelo Conselho Fiscal: o pagamento não cai nele
  await q(`INSERT INTO FinMesesFechamento (Mes, Rodada, FechadoEm) VALUES ('2027-01-01', 1, '2027-02-15T12:00:00')`);
  await repasse(VILA_NOVA, "2027-02-01", 1, 20000, "2027-02-16T13:00:00");
  ok(await caixaDe(VILA_NOVA) === 797000, "entrou dinheiro (um repasse de R$ 20.000,00): o caixa se recompõe sozinho, R$ 7.970,00");
  r = await POST(H, "pagar", s.geral, { id: LIMPEZA, de: "ESPECIE", dia: "2027-01-30" });
  ok(r.status === 409 && /já foi fechado pelo Conselho Fiscal/.test(r.body.mensagem), "repor com um dia de janeiro (fechado): 409", r.body);
  const especieAntes = (await GET(HC, "", s.geral)).body.contas.especie;
  r = await POST(H, "pagar", s.geral, { id: LIMPEZA, de: "ESPECIE", dia: "2027-02-16" });
  ok(r.status === 200 && r.body.caixa === 792000 && /Reposição anotada: R\$ 50,00 a Vila Nova E2E/.test(r.body.mensagem), "a limpeza reposta em espécie: o caixa fica em R$ 7.920,00", r.body);
  ok(await auditou("FIN_DESPESA_REPOR", LIMPEZA) === 1, "a trilha da reposição");
  ok(/em espécie, do caixa da Geral/.test(r.body.mensagem), "a mensagem diz que saiu do caixa da Geral", r.body.mensagem);
  console.log("== em espécie, do caixa único da Geral (a resposta de 18/12) ==");
  r = await GET(HC, "", s.geral);
  const linhaLimp = r.body && (r.body.livro || []).find((l) => l.tipo === "despesa" && l.id === LIMPEZA);
  ok(r.status === 200 && r.body.contas.especie === especieAntes - 5000 && linhaLimp && linhaLimp.especie === -5000 && linhaLimp.pix === null
    && linhaLimp.titulo === "Despesa de Vila Nova E2E · Limpeza" && linhaLimp.sub === "reposta em espécie à congregação" && !("congregacao" in linhaLimp),
    "a espécie do caixa único desceu R$ 50,00, e a linha da limpeza está no livro de hoje", { especieAntes, contas: r.body.contas, linhaLimp });
  // sobra na espécie R$ 0,01 a menos que a reforma (a espécie virou Pix): a reforma em espécie é recusada, e nada muda
  const valorReforma = Math.round(Number((await despesa(REFORMA)).Valor) * 100);
  const sobra = valorReforma - 1;
  await q(`INSERT INTO FinCaixaViradas (Valor, Como, ComprovanteNome, ComprovanteTipo, AnotadoPor)
    VALUES (${((r.body.contas.especie - sobra) / 100).toFixed(2)}, N'BANCO', N'cxa-1797600000000-e2e', N'image/png', ${TESOUREIRO_GERAL})`);
  ok((await GET(HC, "", s.geral)).body.contas.especie === sobra, "a espécie do caixa ficou R$ 0,01 abaixo da reforma");
  const antesDaRecusa = await retrato();
  r = await POST(H, "pagar", s.geral, { id: REFORMA, de: "ESPECIE", dia: "2027-02-16" });
  ok(r.status === 422 && r.body.mensagem === `No caixa da Geral há R$ ${FL.reais(sobra)} em espécie: não dá para pagar R$ ${FL.reais(valorReforma)} em espécie. Pague pela conta geral (Pix).`
    && await retrato() === antesDaRecusa, "a reforma em espécie sem espécie bastante: recusada (422), nada gravado", r.body);
  r = await POST(H, "pagar", s.geral, { id: REFORMA, de: "CONTA_GERAL", dia: "2027-02-16" });
  ok(r.status === 200 && r.body.caixa === 98000, "a reforma autorizada paga: o caixa fica em R$ 980,00", r.body);

  console.log("== ver, a nota e o comprovante: quem vê a despesa, e o mesmo 404 para os outros ==");
  r = await GET(H, "ver", s.local, { id: String(LUZ) });
  ok(r.status === 200 && typeof r.body.despesa.cadastrada.por === "string" && r.body.despesa.decidida.por && r.body.despesa.paga.por, "Vila Nova vê a luz, com a trilha (quem cadastrou, decidiu e pagou)", r.body.despesa);
  ok(r.body.despesa.paga && r.body.despesa.paga.de === "CONTA_GERAL" && r.body.despesa.comprovante && r.body.despesa.nota.arquivo === "boleto-luz-janeiro.png", "o pagamento, a nota e o comprovante", r.body.despesa);
  ok(r.body.despesa.serie && r.body.despesa.serie.por === r.body.despesa.cadastrada.por && r.body.despesa.serie.desde === r.body.despesa.cadastrada.em,
    "a luz repete: desde quando e por quem (a primeira da série, que é ela)", r.body.despesa.serie);
  r = await GET(H, "ver", s.local, { id: String(REFORMA) });
  ok(r.status === 200 && r.body.despesa.serie === null, "a reforma não repete: sem a série", r.body.despesa.serie);
  for (const acao of ["ver", "nota", "comprovante"]) {
    const a = await GET(H, acao, s.central, { id: String(LUZ) }), b = await GET(H, acao, s.central, { id: "999999" });
    ok(a.status === 404 && igual(a, b), `${acao}: Central e a que não existe têm o mesmo 404`, [a.body, b.body]);
  }
  r = await GET(H, "nota", s.local, { id: String(LUZ) });
  ok(r.status === 200 && /^https:\/\/blob\.e2e\/documentos\/dsn-/.test(r.body.url), "o endereço curto da nota", r.body);
  ok((await GET(H, "comprovante", s.local, { id: String(CONSERTO) })).status === 404, "a despesa sem comprovante: 404");

  console.log("== a que repete: nasce no mês seguinte, conferir e mandar, \"não houve\", tirar ==");
  RELOGIO.fixar("2027-03-02T15:00:00Z");
  sessoes();
  r = await GET(H, "", s.local);
  const nasceu = r.body.nasceram.find((x) => x.serieId === LUZ);
  ok(nasceu && nasceu.serieMes === "2027-03-01" && nasceu.valor === 18000 && nasceu.dia === "2027-03-15" && r.body.numeros.conferir === 1 && nasceu.ultimaId === LUZ,
    "em 02/03, a luz de março nasceu com o último valor (R$ 180,00) e vence em 15/03", r.body.nasceram);
  ok(r.body.repetem.length === 1 && r.body.repetem[0].serieId === LUZ, "Vila Nova vê a luz entre as que repetem", r.body.repetem);
  antes = await retrato();
  ok((await POST(H, "conferir", s.central, { serieId: LUZ, valor: "192,30" })).status === 404, "Central não confere a série de Vila Nova (404)");
  ok((await POST(H, "conferir", s.local, { serieId: LUZ, valor: "0" })).status === 422, "o valor zero: 422");
  ok((await retrato()) === antes, "nada gravado");
  r = await POST(H, "conferir", s.local, { serieId: LUZ, valor: "192,30", nota: PNG });
  ok(r.status === 201 && /Despesa de março mandada/.test(r.body.mensagem), "a luz de março conferida (R$ 192,30) e mandada", r.body);
  const LUZ_MARCO = r.body.id;
  d = await despesa(LUZ_MARCO);
  ok(d.SerieId === LUZ && d.SerieMes.toISOString().slice(0, 10) === "2027-03-01" && d.Repete && d.Situacao === "ESPERA" && Number(d.Valor) === 192.3 && /^dsn-/.test(d.NotaNome),
    "no banco: a de março na série, esperando a Geral", d);
  r = await POST(H, "conferir", s.local, { serieId: LUZ, valor: "192,30" });
  ok(r.status === 409, "mandar de novo: 409 (a de abril ainda não nasceu)", r.body);
  // o aluguel de Central (pela área): em março, "não houve"
  r = await POST(H, "nao-houve", s.area, { serieId: ALUGUEL });
  d = await um(`SELECT * FROM FinDespesas WHERE SerieId = ${ALUGUEL} AND SerieMes = '2027-03-01'`);
  ok(r.status === 200 && d && d.Situacao === "NAO_HOUVE" && d.Repete, "a área diz \"não houve\" o aluguel de março: a série anda", d);
  ok((await GET(H, "", s.central)).body.nasceram.length === 0, "Central não tem mais o que conferir em março");
  r = await POST(H, "tirar-repeticao", s.local, { id: LUZ });
  ok(r.status === 200 && !(await despesa(LUZ_MARCO)).Repete, "tirar a repetição da luz (pelo id de fevereiro): a de março para de repetir", r.body);
  ok((await POST(H, "tirar-repeticao", s.local, { id: LUZ })).status === 409, "tirar de novo: 409");
  ok((await POST(H, "tirar-repeticao", s.local, { id: LIMPEZA })).status === 409, "a que não repete: 409");
  RELOGIO.fixar("2027-04-02T15:00:00Z");
  sessoes();
  ok((await GET(H, "", s.local)).body.nasceram.length === 0, "em abril, a luz não nasce mais");

  console.log("== os tipos: a Geral mantém a lista ==");
  ok((await POST(H, "tipo-novo", s.local, { nome: "Dedetização" })).status === 403, "a congregação não cria tipo (403)");
  r = await POST(H, "tipo-novo", s.geral, { nome: "Dedetização", exemplo: "a visita do mês" });
  ok(r.status === 201, "a Geral cria \"Dedetização\"", r.body);
  ok((await POST(H, "tipo-novo", s.geral, { nome: "dedetização" })).status === 422, "o mesmo nome, com outra letra: 422");
  ok((await POST(H, "tipo-desligar", s.geral, { id: T["Gás"] })).status === 422, "desligar sem o motivo: 422");
  ok((await POST(H, "tipo-desligar", s.geral, { id: T["Gás"], motivo: "a cozinha é elétrica agora" })).status === 200, "a Geral desliga o Gás");
  r = await GET(H, "tipos", s.local);
  ok(!r.body.tipos.some((t) => t.nome === "Gás") && r.body.tipos.some((t) => t.nome === "Dedetização"), "a congregação não vê o Gás; vê a Dedetização", r.body.tipos.map((t) => t.nome));
  ok(r.body.tipos.slice(-2).map((t) => t.nome).join(",") === "Dedetização,Outras", "o tipo novo entra no fim da lista, antes de \"Outras\"", r.body.tipos.map((t) => t.nome));
  r = await GET(H, "tipos", s.geral);
  const gas = r.body.tipos.find((t) => t.nome === "Gás");
  ok(gas && gas.ativo === false && gas.desligado.motivo === "a cozinha é elétrica agora" && r.body.tipos.find((t) => t.nome === "Luz").noAno >= 2,
    "a Geral vê o Gás desligado, com o motivo, e o uso no ano", gas);
  ok((await POST(H, "cadastrar", s.local, { tipoId: T["Gás"], detalhe: "botijão", valor: "120,00", dia: "2027-04-01", quemPaga: "GERAL" })).status === 422,
    "o tipo desligado não se escolhe (422)");
  ok((await POST(H, "tipo-desligar", s.geral, { id: T["Gás"], motivo: "de novo" })).status === 409, "desligar de novo: 409");
  ok((await POST(H, "tipo-ligar", s.geral, { id: T["Gás"] })).status === 200, "ligar de novo");

  console.log("== quem só vê a Geral e cadastra numa congregação: a leitura e o ato dizem o mesmo (o I-1 do portão) ==");
  r = await GET(H, "fila", s.geralVer);
  ok(r.status === 200 && JSON.stringify(r.body.minhas) === JSON.stringify({ pelaArea: false, congregacoes: [{ id: VILA_NOVA, nome: "Vila Nova E2E" }] }), "a fila da Geral, com o caminho para Vila Nova", r.body.minhas);
  r = await GET(H, "", s.geralVer, { minhas: "1" });
  ok(r.status === 200 && r.body.congregacao.id === VILA_NOVA && r.body.cadastra === true, "a leitura de Vila Nova diz que ele cadastra", [r.status, r.body.congregacao, r.body.cadastra]);
  ok((await GET(H, "", s.geralVer, { congregacaoId: String(CENTRAL) })).body.cadastra === false, "a de Central, pela visão da Geral, ele só lê");
  const deFora = await GET(H, "", s.geralVer, { minhas: "1", congregacaoId: String(CENTRAL) }), naoHa = await GET(H, "", s.geralVer, { minhas: "1", congregacaoId: "999999" });
  ok(deFora.status === 404 && igual(deFora, naoHa), "na visão da congregação, Central e a que não existe têm o mesmo 404", [deFora, naoHa]);
  const LIMPAR = { tipoId: T["Limpeza"], detalhe: "sabão do dirigente", valor: "20,00", dia: "2027-04-01", quemPaga: "GERAL" };
  r = await POST(H, "cadastrar", s.geralVer, LIMPAR);
  d = r.body.id && await despesa(r.body.id);
  ok(r.status === 201 && d.CongregacaoId === VILA_NOVA && d.CriadoPor === DIRIGENTE && !d.PelaArea, "o ato: cadastra em Vila Nova (201)", r.body);
  const SABAO = r.body.id;
  antes = await retrato();
  ok((await POST(H, "cadastrar", s.geralVer, { ...LIMPAR, congregacaoId: CENTRAL })).status === 404, "em Central: 404");
  for (const acao of ["aceitar", "nao-aceitar", "pagar", "autorizar", "nao-autorizar", "tipo-novo", "tipo-desligar", "limite"]) {
    r = await POST(H, acao, s.geralVer, { id: SABAO, jeito: "COMUM", motivo: "x", nome: "x", valor: "1,00", dia: "2027-04-01", de: "CONTA_GERAL" });
    ok(r.status === 403, `${acao}: 403 (nenhum poder a mais na Geral)`, r.body);
  }
  ok((await GET(H, "fila", s.geralAge)).body.minhas === null && (await GET(H, "", s.geralAge, { congregacaoId: String(VILA_NOVA) })).body.cadastra === false
    && (await POST(H, "cadastrar", s.geralAge, LIMPAR)).status === 403, "com o Financeiro de verdade na Geral (aceita e paga): não cadastra, na leitura e no ato");
  ok((await retrato()) === antes, "nada gravado");
  // o cargo ao lado do nome de quem cadastrou (o desenho: "Pr. Abel Nogueira (dirigente)"), o que valia no dia
  ok((await GET(H, "ver", s.local, { id: String(SABAO) })).body.despesa.cadastrada.cargo === null, "sem cargo em Vila Nova: só o nome");
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim)
    SELECT c.CargoId, 1, N'CONGREGACAO', x.Cong, ${DIRIGENTE}, DATEFROMPARTS(a.Ano, 1, 1), DATEFROMPARTS(a.Ano, 12, 31) FROM EstruturaCargos c
    CROSS JOIN (SELECT DISTINCT YEAR(DATEADD(HOUR, -3, CriadoEm)) AS Ano FROM FinDespesas WHERE DespesaId = ${SABAO}) a
    JOIN (VALUES (N'Dirigente', ${VILA_NOVA}), (N'Tesoureiro', ${CENTRAL})) x(Cargo, Cong) ON x.Cargo = c.Nome WHERE c.Nivel = N'CONGREGACAO'`);
  r = await GET(H, "ver", s.local, { id: String(SABAO) });
  ok(r.body.despesa.cadastrada.cargo === "dirigente", "com o mandato do dia: dirigente (o cargo na congregação da despesa, não o de outra)", r.body.despesa.cadastrada);
  ok((await POST(H, "nao-aceitar", s.geral, { id: SABAO, motivo: "fica para maio" })).status === 200, "a Geral não aceita (fora das contas de baixo)");

  console.log("== as corridas de verdade (dois processos, a conexão própria de cada um), com o READ_COMMITTED_SNAPSHOT do Azure SQL ==");
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  ok(Number(await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "o READ_COMMITTED_SNAPSHOT ligado (o padrão do Azure SQL)");
  // dois pagamentos do mesmo caixa: R$ 980,00 e duas despesas comuns de R$ 600,00. Uma paga (o caixa fica em R$ 380,00, ainda com saldo) e a
  // outra também (fica em −R$ 220,00); a 3ª, não. Os dois ao mesmo tempo nunca leem o mesmo caixa: com o caixa em R$ 500,00, só um paga.
  const comuns = [];
  for (let i = 0; i < 2; i++) {
    r = await POST(H, "cadastrar", s.local, { tipoId: T["Limpeza"], detalhe: `mutirão ${i + 1}`, valor: "600,00", dia: "2027-04-01", quemPaga: "GERAL", nota: PNG });
    comuns.push(r.body.id);
    await POST(H, "aceitar", s.geral, { id: r.body.id, jeito: "COMUM" });
  }
  // o caixa de Vila Nova em R$ 500,00: uma despesa comum de R$ 480,00 paga antes
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Limpeza"], detalhe: "ajuste do caixa", valor: "480,00", dia: "2027-04-01", quemPaga: "GERAL", nota: PNG });
  await POST(H, "aceitar", s.geral, { id: r.body.id, jeito: "COMUM" });
  await POST(H, "pagar", s.geral, { id: r.body.id, de: "CONTA_GERAL" });
  ok(await caixaDe(VILA_NOVA) === 50000, "o caixa de Vila Nova em R$ 500,00");
  const pagos = await corrida(comuns.map((id) => ["pagar", [{ id, dados: { de: "CONTA_GERAL" }, por: TESOUREIRO_GERAL }]]));
  ok(pagos.filter((x) => x && x.sucesso).length === 1 && pagos.filter((x) => x && x.sucesso === false && /negativo/.test(x.mensagem)).length === 1,
    "dois pagamentos de R$ 600,00 ao mesmo tempo com R$ 500,00 no caixa: um paga, o outro espera o caixa", pagos);
  ok(await caixaDe(VILA_NOVA) === -10000, "o caixa ficou em −R$ 100,00 (só um saiu)");
  // o mesmo pagamento duas vezes (Central tem R$ 1.000,00)
  r = await POST(H, "cadastrar", s.central, { tipoId: T["Água"], detalhe: "conta de março", valor: "96,40", dia: "2027-04-01", quemPaga: "GERAL", nota: PNG });
  const AGUA = r.body.id;
  await POST(H, "aceitar", s.geral, { id: AGUA, jeito: "COMUM" });
  const dobro = await corrida([["pagar", [{ id: AGUA, dados: { de: "CONTA_GERAL" }, por: TESOUREIRO_GERAL }]], ["pagar", [{ id: AGUA, dados: { de: "ESPECIE" }, por: TESOUREIRO_GERAL }]]]);
  ok(dobro.filter((x) => x && x.sucesso).length === 1 && dobro.filter((x) => x && x.sucesso === false).length === 1, "o mesmo pagamento duas vezes ao mesmo tempo: um só", dobro);
  ok(await caixaDe(CENTRAL) === 100000 - 9640, "o caixa de Central perdeu R$ 96,40 uma vez só");
  // dois pagamentos em espécie de congregações diferentes (as travas do caixa delas são outras), com espécie no caixa da Geral para um só: a trava
  // "fin-caixa" segura, e a espécie nunca fica negativa
  const fixas = [];
  for (const sess of [s.central, s.local]) {
    r = await POST(H, "cadastrar", sess, { tipoId: T["Aluguel"], detalhe: "sala de abril", valor: "300,00", dia: "2027-04-01", quemPaga: "GERAL" });
    fixas.push(r.body.id);
    await POST(H, "aceitar", s.geral, { id: r.body.id, jeito: "FIXA" });
  }
  const espAgora = (await GET(HC, "", s.geral)).body.contas.especie;
  await q(`INSERT INTO FinCaixaViradas (Valor, Como, ComprovanteNome, ComprovanteTipo, AnotadoPor)
    VALUES (${((espAgora - 40000) / 100).toFixed(2)}, N'BANCO', N'cxa-1797600000001-e2e', N'image/png', ${TESOUREIRO_GERAL})`);
  ok((await GET(HC, "", s.geral)).body.contas.especie === 40000, "a espécie do caixa da Geral em R$ 400,00");
  const emEspecie = await corrida(fixas.map((id) => ["pagar", [{ id, dados: { de: "ESPECIE" }, por: TESOUREIRO_GERAL }]]));
  ok(emEspecie.filter((x) => x && x.sucesso).length === 1
    && emEspecie.filter((x) => x && x.sucesso === false && x.mensagem === "No caixa da Geral há R$ 100,00 em espécie: não dá para pagar R$ 300,00 em espécie. Pague pela conta geral (Pix).").length === 1,
    "dois aluguéis de R$ 300,00 em espécie ao mesmo tempo com R$ 400,00 no caixa da Geral: um paga, o outro vê os R$ 100,00 que sobraram", emEspecie);
  ok((await GET(HC, "", s.geral)).body.contas.especie === 10000, "a espécie ficou em R$ 100,00 (só um saiu)");
  // aceitar × não aceitar
  r = await POST(H, "cadastrar", s.central, { tipoId: T["Internet e telefone"], detalhe: "plano de abril", valor: "99,90", dia: "2027-04-01", quemPaga: "GERAL", repete: true });
  const NET = r.body.id;
  const decisao = await corrida([["aceitar", [{ id: NET, dados: { jeito: "COMUM" }, por: TESOUREIRO_GERAL }]], ["naoAceitar", [{ id: NET, dados: { motivo: "repetida" }, por: TESOUREIRO_GERAL }]]]);
  ok(decisao.filter((x) => x && x.sucesso).length === 1 && decisao.filter((x) => x && x.conflito).length === 1, "aceitar × não aceitar ao mesmo tempo: só um decide", decisao);
  // dois "mandar" da mesma série: o aluguel de Central em abril (a área)
  const usuarioArea = { membroId: DA_AREA, nivel: "AREA", escopoCongregacoes: ["Central E2E", "Vila Nova E2E"], permissoes: ["financeiro"] };
  const mandar = await corrida([0, 1].map(() => ["conferir", [usuarioArea, { serieId: ALUGUEL, dados: { valor: "900,00" }, por: DA_AREA, pelaArea: true }]]));
  ok(mandar.filter((x) => x && x.sucesso).length === 1 && Number(await escalar(`SELECT COUNT(*) FROM FinDespesas WHERE SerieId = ${ALUGUEL} AND SerieMes = '2027-04-01'`)) === 1,
    "dois \"mandar\" do aluguel de abril ao mesmo tempo: uma linha só", mandar);
  ok(await recusaNoBanco(`INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, QuemPaga, Repete, SerieId, SerieMes, CriadoPor)
    VALUES (${CENTRAL}, ${T["Aluguel"]}, N'x', 900, '2027-04-10', '2027-04-01', N'GERAL', 1, ${ALUGUEL}, '2027-04-01', ${DA_AREA})`),
    "o banco recusa o mesmo mês duas vezes na série (UX_FinDespesas_Serie)");

  console.log("== a bateria de segurança ==");
  ok((await GET(H, "", null)).status === 401 && (await POST(H, "nao-existe", null, {})).status === 401, "sem sessão: 401, até na ação que não existe");
  for (const [m, a] of [["GET", ""], ["GET", "fila"], ["POST", "cadastrar"], ["POST", "pagar"], ["POST", "nao-existe"]]) {
    const x = m === "GET" ? await GET(H, a, s.semNada) : await POST(H, a, s.semNada, {});
    ok(x.status === 403, `sem o Financeiro nem as despesas: ${m} ${a || "(painel)"} 403`);
    // o tesoureiro com o perfil sem as despesas: o mesmo 403
    const y = m === "GET" ? await GET(H, a, s.soFinanceiro) : await POST(H, a, s.soFinanceiro, {});
    ok(y.status === 403, `o tesoureiro só com o Financeiro: ${m} ${a || "(painel)"} 403`);
  }
  r = await GET(H, "", s.dirigente);
  ok(r.status === 200 && r.body.cadastra === true, "o dirigente só com as despesas (sem o Financeiro) lê o painel, com o cadastrar", r.body && r.body.cadastra);
  r = await POST(H, "cadastrar", s.dirigente, { tipoId: T["Água"], detalhe: "conta de abril", valor: "88,10", dia: "2027-04-01", quemPaga: "CONGREGACAO" });
  ok(r.status === 201 && (await despesa(r.body.id)).CriadoPor === DIRIGENTE, "o dirigente cadastra a água que pagou (201), com o nome dele", r.body);
  ok((await GET(H, "nao-existe", s.local)).status === 404 && (await GET(H, "contador", s.local)).status === 404, "a ação que não existe (e o contador): 404");
  r = await GET(H, "", s.localVer);
  ok(r.status === 200 && r.body.cadastra === false, "quem só vê as despesas lê o painel, sem o cadastrar", r.body && r.body.cadastra);
  ok((await POST(H, "cadastrar", s.localVer, { tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-04-01", quemPaga: "GERAL" })).status === 403, "e não cadastra (403)");
  ok((await POST(H, "cadastrar", s.geral, { congregacaoId: VILA_NOVA, tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-04-01", quemPaga: "GERAL" })).status === 403,
    "a Geral não cadastra (403)");
  ok((await POST(H, "cadastrar", s.regiao, { congregacaoId: VILA_NOVA, tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-04-01", quemPaga: "GERAL" })).status === 403,
    "a região acompanha, não cadastra (403)");
  r = await GET(H, "area", s.regiao);
  ok(r.status === 200 && r.body.congregacoes.length === 2 && r.body.congregacoes.find((c) => c.id === VILA_NOVA).caixa === -10000, "a região acompanha as congregações dela, com o caixa", r.body);
  const fora = await POST(H, "cadastrar", s.central, { congregacaoId: VILA_NOVA, tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-04-01", quemPaga: "GERAL" });
  const inexistente = await POST(H, "cadastrar", s.central, { congregacaoId: 999999, tipoId: T["Luz"], detalhe: "x", valor: "1,00", dia: "2027-04-01", quemPaga: "GERAL" });
  ok(fora.status === 404 && igual(fora, inexistente), "Central cadastrando em Vila Nova: o mesmo 404 da congregação que não existe");
  const painelFora = await GET(H, "", s.central, { congregacaoId: String(VILA_NOVA) }), painelNada = await GET(H, "", s.central, { congregacaoId: "999999" });
  ok(painelFora.status === 404 && igual(painelFora, painelNada), "o painel de outra congregação: o mesmo 404");
  for (const [a, corpo] of [["conferir", { serieId: LUZ, valor: "1,00" }], ["nao-houve", { serieId: LUZ }], ["tirar-repeticao", { id: LUZ }]]) {
    const x = await POST(H, a, s.central, corpo), y = await POST(H, a, s.central, { ...corpo, ...(corpo.serieId ? { serieId: 999999 } : { id: 999999 }) });
    ok(x.status === 404 && igual(x, y), `${a} na série de outra congregação: o mesmo 404`, [x.body, y.body]);
  }
  // o lixo em cada campo: nunca 500, nada de texto interno, e a recusa não grava nada
  async function lixoEm(rotulo, acao, token, corpoBase, campos) {
    const quebras = [], mudancas = [];
    let n = 0;
    for (const campo of campos) for (const lixo of LIXO) {
      const corpo = { ...corpoBase };
      if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
      const a = await retrato();
      const x = await POST(H, acao, token, corpo);
      n++;
      if (x.status === 500 || ![200, 201, 403, 404, 409, 422, 428].includes(x.status)) quebras.push(`${campo}=${JSON.stringify(lixo).slice(0, 30)} -> ${x.status}`);
      else if (x.status >= 400 && (await retrato()) !== a) mudancas.push(`${campo}=${JSON.stringify(lixo).slice(0, 30)} (${x.status}) mexeu no banco`);
      if (x.body && /SELECT |INSERT |UPDATE |ConnectionError|mssql|tedious|at Object|node_modules/i.test(JSON.stringify(x.body))) quebras.push(`${campo} vazou: ${JSON.stringify(x.body).slice(0, 120)}`);
    }
    ok(quebras.length === 0, `${rotulo}: ${n} chamadas com lixo, nenhuma 500 nem vazamento`, quebras.slice(0, 5));
    ok(mudancas.length === 0, `${rotulo}: a recusa nunca grava`, mudancas.slice(0, 5));
  }
  await lixoEm("cadastrar", "cadastrar", s.local, { tipoId: T["Luz"], detalhe: "conta", valor: "10,00", dia: "2027-04-01", quemPaga: "GERAL" },
    ["tipoId", "detalhe", "valor", "dia", "quemPaga", "repete", "nota", "congregacaoId"]);
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Água"], detalhe: "conta de abril", valor: "70,00", dia: "2027-04-01", quemPaga: "GERAL" });
  const AGUA_VN = r.body.id;
  await lixoEm("aceitar", "aceitar", s.geral, { id: AGUA_VN, jeito: "COMUM" }, ["id", "jeito"]);
  r = await POST(H, "cadastrar", s.local, { tipoId: T["Outras"], detalhe: "para o lixo do não aceitar", valor: "5,00", dia: "2027-04-01", quemPaga: "GERAL" });
  await lixoEm("nao-aceitar", "nao-aceitar", s.geral, { id: r.body.id, motivo: "x" }, ["id", "motivo"]);
  const AGUA_ACEITA = (await POST(H, "aceitar", s.geral, { id: AGUA_VN, jeito: "FIXA" })).status === 200;
  ok(AGUA_ACEITA, "a água de Vila Nova aceita como fixa (para o lixo no pagar)");
  await lixoEm("pagar", "pagar", s.geral, { id: AGUA_VN, de: "CONTA_GERAL", dia: "2027-04-01", nota: PNG }, ["id", "de", "dia", "comprovante", "nota"]);
  await lixoEm("conferir", "conferir", s.area, { serieId: ALUGUEL, valor: "900,00" }, ["serieId", "valor", "dia", "repete", "nota"]);
  await lixoEm("limite", "limite", s.pres, { valor: "2.500,00" }, ["valor"]);
  await lixoEm("tipo-novo", "tipo-novo", s.geral, { nome: "Tipo de teste" }, ["nome", "exemplo"]);

  console.log("== a volta da 219 com despesa: para sem mexer em nada ==");
  const antesVolta = await retrato();
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50219|já há despesa gravada/.test(String(e.message)); }
  ok(parou && (await retrato()) === antesVolta, "a volta parou (THROW 50219) e não mexeu em nada");
  ok(guardadas.length >= guardadasAntes, "o armazém de mentira recebeu as notas e os comprovantes", guardadas.length);
  fim("e2e-137 (as despesas da congregação)");
})().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(1); });
