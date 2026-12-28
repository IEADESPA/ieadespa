// e2e-212-financeiro-centros-departamentos.js — FASE 10, Financeiro (módulo 2), issue #86 (aprovado por ele em 03/12/2026): OS CENTROS DE CUSTO
// GERAIS DOS DEPARTAMENTOS E DAS SECRETARIAS, contra o SQL Server de verdade. Base: cenario-200 (com a 212 desde 03/12/2026), com a 207 a 211
// aplicadas aqui de novo (idempotentes) e a 212 três vezes, no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-212-financeiro-centros-departamentos.js
// Cobre:
// - a migração 212: os 8 centros gerais (um por departamento e secretaria do catálogo), a secretaria nova que nasce no deploy seguinte, o
//   ministério e a inativa que não ganham centro; os CHECKs da entrada, da saída e do comprovante; o grupo do saldo de abertura;
// - o saldo de abertura em GRUPO: a Tesouraria Geral lança os 8 juntos, com um comprovante; o Conselho Fiscal confere numa conferência só (uma
//   devolução volta o grupo inteiro; 2 confirmações valem e nasce o ABERTURA de cada um que não é zero);
// - o livro de cada centro: a entrada (com ou sem comprovante), a saída (sempre com a foto), o saldo negativo, o estorno com o motivo (uma vez só),
//   as páginas e o painel do mês (o que foi estornado não conta);
// - a bateria de segurança: só a Geral e o Conselho Fiscal veem; só a Geral lança; a área e a congregação recebem o MESMO 403, exista o centro ou
//   não; a confirmação recente (428); o 404 igual; lixo em cada campo (nada gravado e nenhum comprovante guardado); as corridas (dois grupos
//   juntos; o 2º e o 3º voto juntos; dois estornos juntos).
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;

// o armazém de mentira (no LocalDB o Blob não existe): conta o que subiu e o que saiu
const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarComprovanteAbertura = async (buffer, tipo) => { const nome = `abr-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.salvarComprovanteCentro = async (buffer, tipo) => { const nome = `ccm-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const HC = require(path.join(API, "FinCentrosCusto/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const RA = require(path.join(API, "shared/finAbertura.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const geralSemFator = sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
const ana = conselheiro(CF_ANA), paulo = conselheiro(CF_PAULO);
const PNG = { tipo: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", nome: "nota.png" };
const PDF = { tipo: "application/pdf", base64: Buffer.from("%PDF-1.4\n% planilha de mentira dos departamentos\n%%EOF").toString("base64"), nome: "planilha.pdf" };
const arq = (base, nome) => ({ ...base, nome });

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora);
const ABERTURA = "2027-01-01";
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = NOMES_MES[Number(agora.slice(5, 7)) - 1];

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key/i.test(String(e.message)); }
}
const TABELAS = ["FinCentrosCusto", "FinSaldosAbertura", "FinSaldosAberturaVotos", "FinMovimentosCentro", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const painelAbertura = (token) => GET(HC, "", token, {});
const departamentos = (token) => GET(HC, "departamentos", token, {});
const livro = (token, query) => GET(HC, "livro", token, query);
const entrada = (token, corpo) => POST(HC, "entrada", token, corpo);
const saida = (token, corpo) => POST(HC, "saida", token, corpo);
const estornar = (token, corpo) => POST(HC, "estornar", token, corpo);
const lancarGrupo = (token, corpo) => POST(HC, "lancar-grupo", token, corpo);
const votar = (token, corpo) => POST(HC, "votar", token, corpo);
const centro = async (codigo) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'${codigo}'`));
const centroDe = async (sigla) => Number(await escalar(`SELECT cc.CentroCustoId FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
  WHERE d.Sigla = N'${sigla}' AND cc.CongregacaoId IS NULL AND cc.AreaId IS NULL`));
const centavos = (v) => Math.round(Number(v) * 100);

const { spawn } = require("child_process");
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const TOK_GERAL = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };
const TOK_CF = (id) => ({ tipo: "LIDER", membroId: id, permissoes: ["conselho_fiscal"], escopo: ["Central E2E"], nivel: "CONGREGACAO" });

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);

  console.log("== a migração 212 (sobre a 207 a 211), três vezes ==");
  for (const n of [207, 208, 209, 210, 211, 219]) await aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137)
  await aplicarMigracao(212);
  await aplicarMigracao(212);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE (object_id = OBJECT_ID(N'dbo.FinCentrosCusto') AND name = N'DepartamentoId')
    OR (object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND name IN (N'Categoria', N'ComprovanteNome', N'ComprovanteTipo', N'ComprovanteArquivo'))
    OR (object_id = OBJECT_ID(N'dbo.FinSaldosAbertura') AND name = N'GrupoId')`)) === 6, "as 6 colunas novas");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.check_constraints WHERE name IN (N'CK_FinCentrosCusto_Departamento', N'CK_FinCentrosCusto_Lugar',
    N'CK_FinMovimentosCentro_Entrada', N'CK_FinMovimentosCentro_Saida', N'CK_FinMovimentosCentro_Comprovante')`)) === 5, "os 5 CHECKs novos");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'IX_FinCentrosCusto_Departamento', N'UX_FinCentrosCusto_DepartamentoGeral', N'IX_FinSaldosAbertura_Grupo')`)) === 3,
    "os 3 índices novos");
  const gerados = (await q(`SELECT cc.Codigo, cc.Nome, cc.Tipo, d.DepartamentoId, d.Sigla, d.Tipo AS TipoCatalogo FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
    WHERE cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA') ORDER BY d.Numero`));
  ok(gerados.length === 8 && gerados.every((x) => x.Codigo === `DEP_${x.DepartamentoId}` && x.Tipo === (x.TipoCatalogo === "DEPARTAMENTO" ? "DEPARTAMENTO" : "SECRETARIA"))
    && gerados.filter((x) => x.Tipo === "DEPARTAMENTO").length === 4 && gerados.find((x) => x.Sigla === "SEMIADESPA").Tipo === "SECRETARIA",
  "os 8 centros gerais, uma vez só (a 212 rodou duas vezes): 4 departamentos e 4 secretarias, Missões entre elas", gerados);
  // a secretaria nova nasce no deploy seguinte; o ministério (outro tipo no catálogo) e a secretaria inativa não ganham centro
  await q(`INSERT INTO Departamentos (Sigla, Nome, Numero, Ativo, Tipo) VALUES (N'SEC_E2E', N'Secretaria Nova E2E', NULL, 1, N'SECRETARIA_ADJUNTA'),
    (N'MIN_E2E', N'Ministério de Louvor E2E', NULL, 1, N'MINISTERIO'), (N'INAT_E2E', N'Secretaria Inativa E2E', NULL, 0, N'SECRETARIA_ADJUNTA')`);
  await aplicarMigracao(212);
  const novos = (await q(`SELECT d.Sigla FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId WHERE d.Sigla LIKE N'%E2E'`)).map((x) => x.Sigla);
  ok(novos.join() === "SEC_E2E" && Number(await escalar(`SELECT COUNT(*) FROM FinCentrosCusto WHERE Tipo IN ('DEPARTAMENTO', 'SECRETARIA')`)) === 9,
    "a 3ª vez: só a secretaria nova e ativa ganhou centro", novos);
  const SEC_NOVA = await centroDe("SEC_E2E");
  // o centro da secretaria nova fica inativo neste roteiro (o grupo do saldo de abertura é dos 8 do catálogo de hoje)
  await q(`UPDATE FinCentrosCusto SET Ativo = 0 WHERE CentroCustoId = ${SEC_NOVA}`);
  // a 213 a 215 da 2ª leva (T1 do portão de 09/12): desde a 2ª leva o lançar e o estornar consultam a trava do mês fechado (finTravaMes, a
  // FinMesesFechamento da 215); o deploy aplica todas, em ordem. Até a 218 (o I3 do portão da #159): o saldo das congregações lê a FinMesesAcertos
  // e a 220 a 222 (#194): o estorno do centro devolve o comprovante do relatório do departamento à fila
  for (const n of [213, 214, 215, 216, 217, 218, 220, 221, 222, 235, 236]) await aplicarMigracao(n);   // e a 235 (a fixa sai antes de dividir, #217)

  const UCA = await centroDe("UCADESPA"), UMA = await centroDe("UMADESPA"), USA = await centroDe("USADESPA"), UHA = await centroDe("UHADESPA");
  const MISSOES = await centroDe("SEMIADESPA"), ACAO = await centroDe("ACAO_DA_FE"), EBD = await centroDe("EBD"), FAMILIA = await centroDe("FAMILIA");
  const TESOURO = await centro("GERAL_TESOURO");
  const OITO = [UCA, UMA, USA, UHA, MISSOES, ACAO, EBD, FAMILIA];
  ok(OITO.every((x) => x > 0) && TESOURO > 0, "os 8 centros e o Tesouro Geral");
  const depId = Number(await escalar(`SELECT DepartamentoId FROM Departamentos WHERE Sigla = N'UMADESPA'`));
  const areaId = Number(await escalar(`SELECT TOP 1 AreaId FROM Areas ORDER BY AreaId`));
  ok(await recusaNoBanco(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo) VALUES (N'DEP_X1', N'Sem catálogo', 'DEPARTAMENTO')`), "o banco recusa o departamento sem o catálogo");
  ok(await recusaNoBanco(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId) VALUES (N'GER_X1', N'Geral com catálogo', 'GERAL', ${depId})`), "o banco recusa o geral com o catálogo");
  ok(await recusaNoBanco(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId) VALUES (N'DEP_X2', N'Outro geral', 'DEPARTAMENTO', ${depId})`), "o banco recusa o 2º centro geral do mesmo departamento");
  ok(await recusaNoBanco(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId, CongregacaoId, AreaId) VALUES (N'DEP_X3', N'Dois lugares', 'DEPARTAMENTO', ${depId}, ${CENTRAL}, ${areaId})`),
    "o banco recusa o centro da congregação e da área ao mesmo tempo");
  const mov = (tipo, valor, extra = {}) => {
    const cols = { CentroCustoId: UMA, Tipo: `'${tipo}'`, Valor: valor, DataMovimento: `'${hoje}'`, Descricao: "N'teste'", CriadoPor: TESOUREIRO_GERAL, ...extra };
    return `INSERT INTO FinMovimentosCentro (${Object.keys(cols).join(", ")}) VALUES (${Object.values(cols).join(", ")})`;
  };
  const COMP = { ComprovanteNome: "N'ccm-1234567890-x'", ComprovanteTipo: "N'image/png'", ComprovanteArquivo: "N'nota.png'" };
  ok(await recusaNoBanco(mov("ENTRADA", -10, { Categoria: "N'OUTRA'" })), "o banco recusa a entrada negativa");
  ok(await recusaNoBanco(mov("ENTRADA", 10)), "o banco recusa a entrada sem o tipo (a categoria)");
  ok(await recusaNoBanco(mov("ENTRADA", 10, { Categoria: "N'DOACAO'" })), "o banco recusa a categoria que não existe");
  ok(await recusaNoBanco(mov("SAIDA", -10, { Categoria: "N'OUTRA'", ...COMP })), "o banco recusa a saída com a categoria");
  ok(await recusaNoBanco(mov("SAIDA", -10)), "o banco recusa a saída sem o comprovante");
  ok(await recusaNoBanco(mov("SAIDA", 10, COMP)), "o banco recusa a saída positiva");
  ok(await recusaNoBanco(mov("SAIDA", -10, { ...COMP, Descricao: "N'   '" })), "o banco recusa a saída sem dizer o que foi pago");
  ok(await recusaNoBanco(mov("SAIDA", -10, { ...COMP, ComprovanteNome: "N'abr-1234567890-x'" })), "o banco recusa o comprovante que não começa por ccm-");
  ok(await recusaNoBanco(mov("SAIDA", -10, { ...COMP, ComprovanteTipo: "N'text/html'" })), "o banco recusa o comprovante que não é foto nem PDF");
  ok(await recusaNoBanco(mov("SAIDA", -10, { ComprovanteNome: COMP.ComprovanteNome })), "o banco recusa o comprovante pela metade");
  ok(await recusaNoBanco(mov("ABERTURA", 10, COMP)), "o banco recusa o comprovante no saldo de abertura");
  ok(await recusaNoBanco(`INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor, GrupoId)
    VALUES (${UMA}, 1, N'abr-1234567890-x', N'application/pdf', N'x.pdf', ${TESOUREIRO_GERAL}, 999999)`), "o banco recusa o grupo que não existe");
  // a prova de que os CHECKs não recusam tudo: a entrada e a saída certas entram (e saem)
  await q(mov("ENTRADA", 10, { Categoria: "N'OUTRA'" }));
  await q(mov("SAIDA", -10, COMP));
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE CentroCustoId = ${UMA}`)) === 2, "a entrada e a saída certas o banco aceita");
  await q(`DELETE FROM FinMovimentosCentro WHERE CentroCustoId = ${UMA}`);

  console.log("== o Conselho Fiscal: 3 titulares (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);

  console.log("== a porta: só a Geral e o Conselho Fiscal veem; só a Geral lança ==");
  for (const [rot, f] of [["painel", () => departamentos(null)], ["livro", () => livro(null, { centro: UMA })], ["entrada", () => entrada(null, {})],
    ["saída", () => saida(null, {})], ["estorno", () => estornar(null, {})], ["grupo", () => lancarGrupo(null, {})],
    ["comprovante", () => GET(HC, "comprovante-movimento", null, { id: 1 })]]) {
    ok((await f()).status === 401, `sem sessão: 401 (${rot})`);
  }
  ok((await departamentos(geralSemFinanceiro)).status === 403 && (await livro(geralSemFinanceiro, { centro: UMA })).status === 403, "sem financeiro nem conselho_fiscal: 403");
  for (const [rot, tok] of [["a congregação", local], ["a área", area]]) {
    const a = await departamentos(tok), b = await livro(tok, { centro: UMA }), c = await livro(tok, { centro: 999999 }), d = await GET(HC, "comprovante-movimento", tok, { id: 999999 });
    ok(a.status === 403 && igual(a, b) && igual(b, c) && igual(c, d) && a.body.mensagem === "Os livros dos departamentos e das secretarias, só a Tesouraria Geral e o Conselho Fiscal veem.",
      `${rot}: o MESMO 403 para ver, exista o centro ou não`, [a, b, c, d]);
    const e = await entrada(tok, { centro: UMA, categoria: "OFERTA_CULTO", valor: "10,00" }), f = await entrada(tok, { centro: 999999 }), g = await saida(tok, { centro: UMA });
    const h = await estornar(tok, { movimento: 1, motivo: "x" }), i = await estornar(tok, { movimento: 999999, motivo: "x" });
    ok(e.status === 403 && igual(e, f) && igual(f, g) && igual(g, h) && igual(h, i) && e.body.mensagem === "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral.",
      `${rot}: o MESMO 403 para lançar e estornar, exista ou não`, [e, f, h]);
    ok((await lancarGrupo(tok, { valores: [] })).status === 403, `${rot}: o grupo do saldo de abertura, 403`);
    const p = await painelAbertura(tok);
    ok(p.status === 200 && p.body.nivel === "area" && !("departamentos" in p.body) && !("livresDoGrupo" in p.body), `${rot}: a tela dos saldos de abertura sem os departamentos`);
  }
  ok((await departamentos(paulo)).status === 200 && (await livro(paulo, { centro: UMA })).status === 200, "o Conselho Fiscal vê o painel e o livro");
  {
    const a = await entrada(paulo, { centro: UMA }), b = await entrada(paulo, { centro: 999999 }), c = await estornar(paulo, { movimento: 999999, motivo: "x" });
    ok(a.status === 403 && igual(a, b) && igual(b, c), "o Conselho Fiscal não lança nem estorna: o mesmo 403", [a, c]);
    ok((await lancarGrupo(paulo, { valores: [] })).status === 403, "o Conselho Fiscal não lança o grupo");
  }
  ok((await GET(HC, "nao-existe", geral, {})).status === 404, "a ação que não existe: 404");

  // o r26 antes de qualquer dinheiro dos departamentos (para comparar no fim)
  const r26antes = await GET(HS, "", geral, {}), r26areaAntes = await GET(HS, "", area, {});
  ok(r26antes.status === 200 && r26antes.body.numeros[0].sub === "a conta na Cora e o caixa da Geral", "o r26 antes: a conta geral sem departamentos", r26antes.body.numeros);

  console.log("== o saldo de abertura em grupo: a Tesouraria Geral lança os 8 juntos ==");
  // o nome do catálogo, lido na hora: a Ação Social muda de nome e a tela mostra o de agora
  await q(`UPDATE Departamentos SET Nome = N'Ação Social E2E' WHERE Sigla = N'ACAO_DA_FE'`);
  let r = await painelAbertura(geral);
  ok(r.status === 200 && r.body.departamentos.length === 8 && r.body.livresDoGrupo.map((x) => x.centro).join() === OITO.join()
    && r.body.livresDoGrupo[0].nome === "União de Crianças" && r.body.livresDoGrupo[0].sub === "UCADESPA · departamento"
    && r.body.livresDoGrupo[4].nome === "Missões" && r.body.livresDoGrupo[4].sub === "SEMIADESPA · secretaria" && r.body.livresDoGrupo[5].nome === "Ação Social E2E"
    && !r.body.opcoes.some((x) => OITO.includes(x.centro)), "a Geral: os 8, na ordem do catálogo, com o nome de agora; fora das opções de um por um", r.body.livresDoGrupo);
  let a = await POST(HC, "lancar", geral, { centro: UMA, valor: "10,00", sinal: "POSITIVO", comprovante: PDF });
  let b = await POST(HC, "lancar", geral, { centro: 999999, valor: "10,00", sinal: "POSITIVO", comprovante: PDF });
  ok(a.status === 422 && igual(a, b), "o departamento não se lança sozinho: o mesmo 422 do centro que não existe", a.body);
  const V = (valores) => OITO.map((c, i) => ({ centro: c, ...valores[i] }));
  const CERTO = V([{ valor: "1.250,00", sinal: "POSITIVO" }, { valor: "3.400,50", sinal: "POSITIVO" }, { valor: "0,00", sinal: "POSITIVO" }, { valor: "0,00", sinal: "POSITIVO" },
    { valor: "12.800,00", sinal: "POSITIVO" }, { valor: "350,00", sinal: "NEGATIVO" }, { valor: "0,00", sinal: "POSITIVO" }, { valor: "0,00", sinal: "POSITIVO" }]);
  const TOTAL = 125000 + 340050 + 1280000 - 35000;
  let antes = await retrato();
  ok((await lancarGrupo(geralSemFator, { valores: CERTO, comprovante: PDF })).status === 428, "sem a confirmação recente: 428");
  r = await lancarGrupo(geral, { valores: CERTO });
  ok(r.status === 422 && r.body.mensagem === "Anexe o comprovante (a planilha do fechamento de 2026 dos departamentos e das secretarias).", "sem o comprovante: 422", r.body);
  r = await lancarGrupo(geral, { valores: CERTO.slice(1), comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "Lance o saldo de cada um dos 8 departamentos e secretarias.", "faltou um: 422", r.body);
  r = await lancarGrupo(geral, { valores: [...CERTO.slice(0, 7), CERTO[0]], comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "Lance o saldo de cada um dos 8 departamentos e secretarias.", "um repetido no lugar de outro: 422", r.body);
  r = await lancarGrupo(geral, { valores: CERTO.map((x, i) => (i === 1 ? { ...x, valor: "três mil" } : x)), comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "União de Mocidade: digite quanto tinha em 31/12/2026, como 2.450,00.", "o valor errado diz de quem é: 422", r.body);
  r = await lancarGrupo(geral, { valores: CERTO.map((x, i) => (i === 5 ? { ...x, sinal: "TALVEZ" } : x)), comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "Ação Social E2E: diga se o saldo é positivo (tinha) ou negativo (devia).", "o sinal errado: 422", r.body);
  const lixoGrupo = [];
  for (const v of LIXO) {
    for (const corpo of [{ valores: v, comprovante: PDF }, { valores: [v, ...CERTO.slice(1)], comprovante: PDF }, { valores: CERTO.map((x, i) => (i === 2 ? { ...x, centro: v } : x)), comprovante: PDF },
      // o valor que vale de verdade ("20261008" é R$ 20.261.008,00) lançaria: fica de fora do lixo
      ...(typeof v === "string" && R.lerValor(v) !== null ? [] : [{ valores: CERTO.map((x, i) => (i === 3 ? { ...x, valor: v } : x)), comprovante: PDF }]),
      { valores: CERTO.map((x, i) => (i === 4 ? { ...x, sinal: v } : x)), comprovante: PDF },
      { valores: CERTO, comprovante: v }, v, ...(RA.nomeDoArquivo(v) ? [] : [{ valores: CERTO, comprovante: { ...PDF, nome: v } }])]) {
      const x = await lancarGrupo(geral, corpo);
      if (![409, 422].includes(x.status)) lixoGrupo.push({ corpo: JSON.stringify(corpo).slice(0, 90), status: x.status, body: x.body });
    }
  }
  ok(lixoGrupo.length === 0, "lixo em cada campo do grupo: só 409 ou 422", lixoGrupo.slice(0, 5));
  ok((await retrato()) === antes && guardadas.length === 0, "nenhuma recusa gravou nada nem guardou comprovante", guardadas);
  r = await lancarGrupo(geral, { valores: CERTO, comprovante: arq(PDF, "C:\\Tesouraria\\fechamento dos departamentos 2026.pdf") });
  ok(r.status === 201 && r.body.mensagem === "Lançado: os saldos dos 8 departamentos e secretarias foram ao Conselho Fiscal, numa conferência só. Só valem depois que a maioria confirmar.",
    "201: os 8 juntos, ao Conselho Fiscal", r.body);
  const G1 = Number(r.body.id);
  const linhasG1 = (await q(`SELECT SaldoAberturaId, CentroCustoId, Valor, Situacao, GrupoId, ComprovanteNome, ComprovanteArquivo FROM FinSaldosAbertura WHERE GrupoId = ${G1} ORDER BY SaldoAberturaId`));
  ok(linhasG1.length === 8 && Number(linhasG1[0].SaldoAberturaId) === G1 && linhasG1.map((x) => Number(x.CentroCustoId)).join() === OITO.join()
    && linhasG1.every((x) => x.Situacao === "CONSELHO" && x.ComprovanteNome === guardadas[0].nome && x.ComprovanteArquivo === "fechamento dos departamentos 2026.pdf")
    && linhasG1.map((x) => centavos(x.Valor)).join() === "125000,340050,0,0,1280000,-35000,0,0" && guardadas.length === 1,
  "8 linhas, o mesmo grupo (o 1º aponta para si), o mesmo comprovante (um só guardado) e os valores com o sinal", linhasG1);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinSaldosAbertura' AND RegistroId = ${G1} AND Acao = 'FIN_ABERTURA_GRUPO_LANCADO'`)) === 1, "a auditoria do grupo");
  r = await lancarGrupo(geral, { valores: CERTO, comprovante: PDF });
  ok(r.status === 409 && r.body.mensagem === "Os departamentos e as secretarias já têm o saldo de abertura lançado." && guardadas.length === 1, "o 2º grupo: 409 (e nada sobe)", r.body);
  r = await painelAbertura(geral);
  ok(r.body.livresDoGrupo.length === 0 && r.body.departamentos.every((x) => x.saldo && x.saldo.situacao === "CONSELHO"), "a Geral: nenhum livre, os 8 no Conselho Fiscal");

  console.log("== o Conselho Fiscal confere o grupo numa conferência só ==");
  r = await painelAbertura(paulo);
  let card = r.body.paraConferir.find((x) => x.grupo);
  ok(r.body.paraConferir.length === 1 && card && card.id === G1 && card.nome === "Os departamentos e as secretarias" && card.tipo === "8 centros gerais · uma conferência só"
    && card.valor === TOTAL && card.sinal === "3 tinham saldo, 1 devia e 4 não tinham nada em 31/12/2026"
    && JSON.stringify(card.itens.map((x) => [x.nome, x.valor])) === JSON.stringify([["União de Crianças", 125000], ["União de Mocidade", 340050], ["União de Senhoras", 0],
      ["União de Homens", 0], ["Missões", 1280000], ["Ação Social E2E", -35000], ["Escola Bíblica Dominical", 0], ["Ministério de Família", 0]])
    && card.possoVotar === true && card.quem === "ninguém conferiu ainda" && card.arquivo === "fechamento dos departamentos 2026.pdf" && card.votos.length === 3,
  "um cartão só: os 8 itens, o total, a frase do sinal e os 3 votos", card);
  r = await votar(paulo, { id: G1, voto: "DEVOLVE", motivo: " a planilha da Ação Social é de 2025 " });
  ok(r.status === 200 && r.body.situacao === "DEVOLVIDO" && r.body.mensagem === "Devolvido à Tesouraria Geral, com o motivo: o grupo inteiro volta.", "Paulo devolve: o grupo inteiro volta", r.body);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAbertura WHERE GrupoId = ${G1} AND Situacao = N'DEVOLVIDO' AND Motivo = N'a planilha da Ação Social é de 2025'`)) === 8
    && Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAberturaVotos v JOIN FinSaldosAbertura s ON s.SaldoAberturaId = v.SaldoAberturaId WHERE s.GrupoId = ${G1}`)) === 8
    && Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE CentroCustoId IN (${OITO.join()})`)) === 0, "os 8 devolvidos, com o motivo e o voto de cada um; nenhum movimento");
  ok((await votar(ana, { id: linhasG1[3].SaldoAberturaId, voto: "CONFIRMA" })).status === 409, "o grupo devolvido não recebe voto (nem por outro do grupo)");
  r = await painelAbertura(geral);
  ok(r.body.livresDoGrupo.length === 8 && r.body.departamentos[5].saldo.etiqueta === "Devolvido", "a Geral: os 8 livres de novo; a Ação Social mostra o devolvido", r.body.departamentos[5]);
  console.log("== dois grupos lançados juntos: um vence, o outro 409 ==");
  const CERTO2 = CERTO.map((x, i) => (i === 5 ? { ...x, valor: "320,00" } : x));
  const [g1, g2] = await disparar([{ handler: "finCentrosCusto", acao: "lancar-grupo", token: TOK_GERAL, corpo: { valores: CERTO2, comprovante: PDF } },
    { handler: "finCentrosCusto", acao: "lancar-grupo", token: TOK_GERAL, corpo: { valores: CERTO2, comprovante: PDF } }]);
  ok([g1.status, g2.status].sort().join() === "201,409" && Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAbertura WHERE CentroCustoId IN (${OITO.join()}) AND Situacao = N'CONSELHO'`)) === 8,
    "os dois juntos: um grupo só (8 linhas)", [g1, g2]);
  const G2 = Number(await escalar(`SELECT MIN(SaldoAberturaId) FROM FinSaldosAbertura WHERE CentroCustoId IN (${OITO.join()}) AND Situacao = N'CONSELHO'`));
  const linhasG2 = (await q(`SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE GrupoId = ${G2} ORDER BY SaldoAberturaId`)).map((x) => Number(x.SaldoAberturaId));
  ok(linhasG2.length === 8, "o grupo novo tem os 8", linhasG2);
  r = await votar(paulo, { id: G2, voto: "CONFIRMA" });
  ok(r.status === 200 && r.body.situacao === "CONSELHO" && r.body.mensagem === "Confirmado. Falta 1 voto para os saldos do grupo valerem.", "Paulo confirma: falta 1 voto", r.body);
  r = await votar(paulo, { id: linhasG2[6], voto: "CONFIRMA" });
  ok(r.status === 409 && r.body.mensagem === "Você já conferiu este saldo.", "Paulo de novo, por outro do grupo: 409", r.body);
  card = (await painelAbertura(ana)).body.paraConferir.find((x) => x.grupo);
  ok(card.id === G2 && card.confirmacoes === 1 && card.quem === "Paulo confirmou · falta você" && card.valor === TOTAL + 3000, "a Ana vê o grupo: Paulo confirmou", card);
  const [v1, v2] = await disparar([{ handler: "finCentrosCusto", acao: "votar", token: TOK_CF(CF_ANA), corpo: { id: G2, voto: "CONFIRMA" } },
    { handler: "finCentrosCusto", acao: "votar", token: TOK_CF(CF_SERGIO), corpo: { id: G2, voto: "CONFIRMA" } }]);
  ok([v1.status, v2.status].sort().join() === "200,409", "o 2º e o 3º voto juntos: um vale, o outro 409", [v1, v2]);
  const valeram = (await q(`SELECT s.CentroCustoId, s.Valor, s.Situacao, s.MovimentoId, m.Tipo, m.Valor AS ValorMov, CONVERT(char(10), m.DataMovimento, 23) AS Dia, m.Descricao
    FROM FinSaldosAbertura s LEFT JOIN FinMovimentosCentro m ON m.MovimentoId = s.MovimentoId WHERE s.GrupoId = ${G2} ORDER BY s.SaldoAberturaId`));
  ok(valeram.every((x) => x.Situacao === "VALE") && valeram.filter((x) => x.MovimentoId !== null).length === 4
    && valeram.every((x) => (centavos(x.Valor) === 0 ? x.MovimentoId === null : x.Tipo === "ABERTURA" && centavos(x.ValorMov) === centavos(x.Valor) && x.Dia === ABERTURA
      && x.Descricao === "Saldo de abertura (31/12/2026), conferido pelo Conselho Fiscal")),
  "valeram os 8: o ABERTURA de cada um que não é zero (4), em 01/01/2027; o zero vale sem movimento", valeram);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE CentroCustoId IN (${OITO.join()}) AND Tipo = 'ABERTURA'`)) === 4
    && Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAberturaVotos v JOIN FinSaldosAbertura s ON s.SaldoAberturaId = v.SaldoAberturaId WHERE s.GrupoId = ${G2}`)) === 16,
  "um só ABERTURA por centro; 2 votos em cada um dos 8");
  r = await painelAbertura(paulo);
  ok(r.body.paraConferir.length === 0 && r.body.jaValem.length === 8, "o Conselho Fiscal: nada a conferir, os 8 já valem", r.body.jaValem);
  ok((await GET(HC, "comprovante", geral, { id: G2 })).status === 200, "o comprovante do grupo abre");

  console.log("== o livro: a entrada, a saída e o saldo negativo ==");
  const TOTAL2 = TOTAL + 3000;
  r = await departamentos(geral);
  ok(r.status === 200 && r.body.mes === agora && r.body.centros.length === 8 && r.body.centros.map((x) => x.id).join() === OITO.join()
    && r.body.centros[1].nome === "União de Mocidade" && r.body.centros[1].sub === "UMADESPA · departamento" && r.body.centros[1].saldo === 340050
    && JSON.stringify(r.body.numeros) === JSON.stringify([{ valor: TOTAL2, rotulo: "Nos departamentos e secretarias", sub: "na conta geral, agora", tom: "verde" },
      { valor: 0, rotulo: `Entrou em ${nomeMes}`, sub: "nenhuma entrada", tom: "azul" }, { valor: 0, rotulo: `Saiu em ${nomeMes}`, sub: "nenhuma saída", tom: "ouro" }])
    && JSON.stringify(r.body.categorias.map((x) => x.chave)) === JSON.stringify(["OFERTA_CULTO", "MENSALIDADES", "OUTRA"]),
  "o painel: os 8 (sem a inativa), os 3 números e as categorias", r.body);
  // I1 do portão (03/12/2026): o ambiente é o do NOME DO BANCO (shared/ambiente.js, como o semear-homologacao.js). O LocalDB do roteiro
  // ("ieadespa_fin") é a PRODUÇÃO: nada de 2026, nem em dezembro (o que é de 2026 está no saldo de abertura). Daqui em diante o roteiro roda como a
  // HOMOLOGAÇÃO (o banco "homolog"), onde o de 2026 vale até a virada, para ele testar em dezembro.
  const AMB = require(path.join(API, "shared/ambiente.js"));
  ok((await AMB.ehHomologacao(await require(path.join(API, "shared/db.js")).getPool())) === false, "o LocalDB do roteiro é a produção (o nome do banco não tem \"homolog\")");
  if (hoje < ABERTURA) {
    antes = await retrato();
    const n0 = guardadas.length;
    r = await entrada(geral, { centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00" });
    ok(r.status === 422 && r.body.mensagem === "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027.", "na produção, a entrada de hoje (dezembro de 2026) não vale: 422", r.body);
    r = await saida(geral, { centro: UMA, valor: "120,00", descricao: "lanche", comprovante: arq(PNG, "nota.png") });
    ok(r.status === 422 && r.body.mensagem === "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027.", "na produção, a saída de hoje também não: 422", r.body);
    ok((await retrato()) === antes && guardadas.length === n0, "na produção, nada gravado e nenhuma foto guardada");
  }
  AMB.ehHomologacao = async () => true;
  antes = await retrato();
  const recusas = [
    [{ categoria: "OFERTA_CULTO", valor: "300,00" }, "Escolha o departamento ou a secretaria."],
    [{ centro: TESOURO, categoria: "OFERTA_CULTO", valor: "300,00" }, "Escolha o departamento ou a secretaria."],
    [{ centro: SEC_NOVA, categoria: "OFERTA_CULTO", valor: "300,00" }, "Escolha o departamento ou a secretaria."],
    [{ centro: UMA, valor: "300,00" }, "Escolha o tipo da entrada: oferta de culto, mensalidades ou outra."],
    [{ centro: UMA, categoria: "OFERTA_CULTO", valor: "-300,00" }, "Digite o valor da entrada, como 300,00."],
    [{ centro: UMA, categoria: "OUTRA", valor: "300,00" }, "Diga de onde veio a entrada."],
    [{ centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00", descricao: "x".repeat(301) }, "A descrição passa de 300 letras."],
    [{ centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00", dia: "2099-01-01" }, "Depois de hoje: confira a data."],
    [{ centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00", dia: "2026-02-30" }, "Confira o dia."]];
  for (const [corpo, msg] of recusas) {
    r = await entrada(geral, corpo);
    ok(r.status === 422 && r.body.mensagem === msg, `a entrada recusada: ${msg}`, r.body);
  }
  r = await entrada(geral, { centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00", comprovante: { ...PNG, tipo: "text/html" } });
  ok(r.status === 422, "o comprovante que não é foto nem PDF: 422", r.body);
  r = await saida(geral, { centro: UMA, valor: "120,00", descricao: "lanche" });
  ok(r.status === 422 && r.body.mensagem === "Anexe a foto da nota ou do recibo.", "a saída sem a foto: 422", r.body);
  r = await saida(geral, { centro: UMA, valor: "120,00", comprovante: PNG });
  ok(r.status === 422 && r.body.mensagem === "Diga o que foi pago (a nota ou o recibo).", "a saída sem dizer o que foi pago: 422 (e a foto não sobe)", r.body);
  ok((await retrato()) === antes && guardadas.length === 1, "nenhuma recusa gravou nada nem guardou comprovante", guardadas.length);
  r = await entrada(geral, { centro: UMA, categoria: "OFERTA_CULTO", valor: "300,00", descricao: " culto da mocidade de sábado " });
  ok(r.status === 201 && r.body.mensagem === "Entrada lançada no livro de União de Mocidade.", "201: a oferta do culto, sem comprovante, hoje", r.body);
  const E1 = Number(r.body.id);
  const e1 = await um(`SELECT * FROM FinMovimentosCentro WHERE MovimentoId = ${E1}`);
  ok(e1.Tipo === "ENTRADA" && centavos(e1.Valor) === 30000 && e1.Categoria === "OFERTA_CULTO" && e1.Descricao === "culto da mocidade de sábado" && e1.ComprovanteNome === null
    && new Date(e1.DataMovimento).toISOString().slice(0, 10) === hoje && Number(e1.CriadoPor) === TESOUREIRO_GERAL && guardadas.length === 1, "a linha da entrada", e1);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinMovimentosCentro' AND RegistroId = ${E1} AND Acao = 'FIN_CENTRO_ENTRADA'`)) === 1, "a auditoria da entrada");
  r = await entrada(geral, { centro: UMA, categoria: "MENSALIDADES", valor: "150,00", dia: agora, comprovante: arq(PDF, "mensalidades da mocidade.pdf") });
  ok(r.status === 201, "201: as mensalidades, no 1º dia do mês, com o comprovante", r.body);
  const E2 = Number(r.body.id);
  const e2 = await um(`SELECT * FROM FinMovimentosCentro WHERE MovimentoId = ${E2}`);
  ok(e2.ComprovanteNome === guardadas[1].nome && guardadas[1].nome.startsWith("ccm-") && e2.ComprovanteTipo === "application/pdf" && e2.ComprovanteArquivo === "mensalidades da mocidade.pdf",
    "o comprovante da entrada guardado (ccm-)", e2);
  // o mês anterior: vale antes do lançamento (a homologação); desde 01/01/2027, o que é de 2026 já está no saldo de abertura
  const diaAnterior = `${anterior.slice(0, 8)}15`;
  r = await entrada(geral, { centro: EBD, categoria: "OUTRA", valor: "80,00", dia: diaAnterior, descricao: "venda de revistas" });
  const anteriorVale = !(hoje >= ABERTURA && diaAnterior < ABERTURA);
  ok(anteriorVale ? r.status === 201 : r.status === 422 && r.body.mensagem === "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027.",
    `o mês anterior (${diaAnterior}): ${anteriorVale ? "vale" : "o de 2026 não vale"}`, r.body);
  const E3 = anteriorVale ? Number(r.body.id) : null;
  r = await saida(geral, { centro: UMA, valor: "4.000,00", descricao: " aluguel do ônibus do congresso ", comprovante: arq(PNG, "recibo ônibus.png") });
  ok(r.status === 201 && r.body.mensagem === "Saída lançada no livro de União de Mocidade.", "201: a saída com a foto, maior que o saldo", r.body);
  const S1 = Number(r.body.id);
  const s1 = await um(`SELECT * FROM FinMovimentosCentro WHERE MovimentoId = ${S1}`);
  ok(s1.Tipo === "SAIDA" && centavos(s1.Valor) === -400000 && s1.Categoria === null && s1.Descricao === "aluguel do ônibus do congresso" && s1.ComprovanteTipo === "image/png"
    && s1.ComprovanteArquivo === "recibo ônibus.png" && s1.ComprovanteNome.startsWith("ccm-"), "a linha da saída: negativa, com a foto", s1);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinMovimentosCentro' AND RegistroId = ${S1} AND Acao = 'FIN_CENTRO_SAIDA'`)) === 1, "a auditoria da saída");
  const SALDO_UMA = 340050 + 30000 + 15000 - 400000;
  r = await livro(geral, { centro: UMA });
  ok(r.status === 200 && r.body.saldo === SALDO_UMA && r.body.total === 4 && r.body.pagina === 1 && r.body.paginas === 1 && r.body.centro.nome === "União de Mocidade"
    && r.body.linhas[r.body.linhas.length - 1].saldo === SALDO_UMA, "o livro da União de Mocidade: negativo, R$ −149,50", r.body);
  const lAb = r.body.linhas.find((x) => x.tipo === "ABERTURA"), lE1 = r.body.linhas.find((x) => x.id === E1), lS1 = r.body.linhas.find((x) => x.id === S1);
  ok(lAb && lAb.titulo === "Saldo de abertura" && lAb.sub === "conferido pelo Conselho Fiscal" && lAb.dia === ABERTURA && lAb.valor === 340050 && lAb.estornavel === false,
    "a linha do saldo de abertura (01/01/2027, não se estorna aqui)", lAb);
  ok(lE1.titulo === "Oferta de culto" && lE1.sub === "culto da mocidade de sábado" && lE1.valor === 30000 && lE1.estornavel === true && !("por" in lE1) && lE1.arquivo === null,
    "a linha da entrada", lE1);
  ok(lS1.titulo === "aluguel do ônibus do congresso" && lS1.sub === "saída · com o comprovante" && lS1.valor === -400000 && lS1.arquivo === "recibo ônibus.png", "a linha da saída", lS1);
  const porDia = r.body.linhas.slice(1).map((x) => `${x.dia}#${String(x.id).padStart(9, "0")}`);
  let corrido = 0;
  ok(r.body.linhas[0].tipo === "ABERTURA" && porDia.join() === [...porDia].sort().join() && r.body.linhas.every((x) => (corrido += x.valor) === x.saldo) && corrido === r.body.saldo,
    "o livro começa no saldo de abertura (mesmo com as linhas de 2026 da homologação); depois, em ordem de dia; o saldo corrido fecha", r.body.linhas.map((x) => `${x.dia} ${x.tipo} ${x.saldo}`));
  ok(igual(r, await livro(paulo, { centro: UMA })), "o Conselho Fiscal vê o mesmo livro");
  r = await departamentos(geral);
  const uma = r.body.centros.find((x) => x.id === UMA);
  ok(uma.saldo === SALDO_UMA && uma.entrou === 45000 && uma.nEntradas === 2 && uma.saiu === 400000 && uma.nSaidas === 1, "o painel: a União de Mocidade no mês", uma);
  ok(r.body.numeros[0].valor === TOTAL2 + 45000 + (E3 ? 8000 : 0) - 400000 && r.body.numeros[1].valor === 45000 && r.body.numeros[1].sub === "2 entradas"
    && r.body.numeros[2].valor === 400000 && r.body.numeros[2].sub === "1 saída", "os 3 números (a entrada do mês anterior não conta no mês)", r.body.numeros);
  ok(r.body.entradas.map((x) => x.id).join() === (hoje === agora ? [E2, E1] : [E1, E2]).join() && r.body.entradas[0].centroNome === "União de Mocidade",
    "as entradas do mês (a mais nova em cima; a do mês anterior não entra)", r.body.entradas);
  ok(r.body.saidas.length === 1 && r.body.saidas[0].id === S1 && r.body.saidas[0].centroNome === "União de Mocidade", "as saídas do mês", r.body.saidas);

  console.log("== o lixo na entrada e na saída ==");
  antes = await retrato();
  const nGuardadas = guardadas.length;
  const BASE_E = { centro: UMA, categoria: "OFERTA_CULTO", valor: "1,00", descricao: "x" };
  const valeDia = (v) => v === undefined || v === null || v === "";
  const valeDescricaoEntrada = (v) => v === undefined || v === null || (typeof v === "string" && v.trim().length <= 300);
  const lixoMov = [];
  for (const v of LIXO) {
    // o que vale de verdade (o dia vazio é hoje, a descrição da oferta é livre, o nome de arquivo bom) lançaria: fica de fora do lixo
    const nomeRuim = !RA.nomeDoArquivo(v);
    const casos = [{ ...BASE_E, centro: v }, { ...BASE_E, categoria: v }, v, ...(nomeRuim ? [{ ...BASE_E, comprovante: { ...PNG, nome: v } }] : [])];
    if (R.lerValor(v) === null) casos.push({ ...BASE_E, valor: v });
    if (!valeDia(v)) casos.push({ ...BASE_E, dia: v });
    if (!valeDescricaoEntrada(v)) casos.push({ ...BASE_E, descricao: v });
    if (v !== undefined && v !== null) casos.push({ ...BASE_E, comprovante: v });
    for (const corpo of casos) {
      const x = await entrada(geral, corpo);
      if (x.status !== 422) lixoMov.push({ acao: "entrada", corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
    const BASE_S = { centro: UMA, valor: "1,00", descricao: "x", comprovante: PNG };
    const casosS = [{ ...BASE_S, centro: v }, { ...BASE_S, comprovante: v }, v, ...(nomeRuim ? [{ ...BASE_S, comprovante: { ...PNG, nome: v } }] : [])];
    if (R.lerValor(v) === null) casosS.push({ ...BASE_S, valor: v });
    if (!valeDia(v)) casosS.push({ ...BASE_S, dia: v });
    if (!(typeof v === "string" && v.trim() && v.trim().length <= 300)) casosS.push({ ...BASE_S, descricao: v });
    for (const corpo of casosS) {
      const x = await saida(geral, corpo);
      if (x.status !== 422) lixoMov.push({ acao: "saída", corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
  }
  ok(lixoMov.length === 0, "lixo em cada campo da entrada e da saída: só 422", lixoMov.slice(0, 5));
  ok((await retrato()) === antes && guardadas.length === nGuardadas, "o lixo não gravou nada nem guardou comprovante", guardadas.length - nGuardadas);

  console.log("== o comprovante de uma entrada ou de uma saída ==");
  r = await GET(HC, "comprovante-movimento", geral, { id: S1 });
  ok(r.status === 200 && r.body.url === `https://blob.e2e/documentos/${s1.ComprovanteNome}?sas=teste` && r.body.arquivo === "recibo ônibus.png" && r.body.tipo === "image/png",
    "a Geral abre a foto da saída", r.body);
  ok((await GET(HC, "comprovante-movimento", paulo, { id: E2 })).status === 200, "o Conselho Fiscal abre o comprovante da entrada");
  const MOV_ABERTURA = Number(await escalar(`SELECT MovimentoId FROM FinMovimentosCentro WHERE CentroCustoId = ${UMA} AND Tipo = 'ABERTURA'`));
  a = await GET(HC, "comprovante-movimento", geral, { id: E1 });
  ok(a.status === 404 && igual(a, await GET(HC, "comprovante-movimento", geral, { id: MOV_ABERTURA })) && igual(a, await GET(HC, "comprovante-movimento", geral, { id: 999999 }))
    && igual(a, await GET(HC, "comprovante-movimento", geral, { id: "1 OR 1=1" })), "sem comprovante, o saldo de abertura, o que não existe e a injeção: o mesmo 404");
  a = await GET(HC, "comprovante-movimento", area, { id: S1 });
  ok(a.status === 403 && igual(a, await GET(HC, "comprovante-movimento", area, { id: 999999 })), "a área: o mesmo 403, exista ou não");

  console.log("== o livro que não é de departamento: 404 igual ==");
  a = await livro(geral, { centro: TESOURO });
  ok(a.status === 404 && igual(a, await livro(geral, { centro: 999999 })) && igual(a, await livro(geral, { centro: "abc" })) && igual(a, await livro(geral, { centro: "1; DROP TABLE FinMovimentosCentro" }))
    && igual(a, await livro(geral, {})) && a.body.mensagem === "Registro não encontrado.", "o Tesouro Geral, o que não existe, o lixo e a injeção: o mesmo 404");
  ok((await livro(geral, { centro: SEC_NOVA })).status === 200, "o centro inativo ainda mostra o livro (só não recebe lançamento)");

  console.log("== as páginas do livro (45 entradas pequenas na EBD) ==");
  await q(`;WITH n AS (SELECT TOP 45 ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS i FROM sys.objects)
    INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, Categoria, CriadoPor)
    SELECT ${EBD}, 'ENTRADA', 1.00, '${agora}', CONCAT(N'oferta ', i), 'OUTRA', ${TESOUREIRO_GERAL} FROM n`);
  const totalEbd = 45 + (E3 ? 1 : 0);
  r = await livro(geral, { centro: EBD });
  ok(r.body.total === totalEbd && r.body.paginas === 2 && r.body.pagina === 2 && r.body.linhas.length === totalEbd - 40 && r.body.linhas[r.body.linhas.length - 1].saldo === r.body.saldo
    && r.body.saldo === 4500 + (E3 ? 8000 : 0), "sem página: a última (a de agora), com o saldo certo no fim", { total: r.body.total, pagina: r.body.pagina, saldo: r.body.saldo });
  const p1 = await livro(geral, { centro: EBD, pagina: "1" });
  ok(p1.body.pagina === 1 && p1.body.linhas.length === 40 && p1.body.linhas[39].saldo + r.body.linhas.reduce((t, x) => t + x.valor, 0) === r.body.saldo,
    "a página 1: 40 linhas; o saldo continua na página 2");
  for (const p of ["99", "0", "abc", "-1", "1.5"]) ok((await livro(geral, { centro: EBD, pagina: p })).body.pagina === 2, `a página "${p}": a última`);
  // M5 do portão: o painel lista as 20 mais novas do mês e diz quantas são; "todas=1" traz todas (até 1.000)
  const doMesSql = (tipo) => `SELECT COUNT(*) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
    WHERE cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA') AND m.Tipo = '${tipo}' AND m.DataMovimento >= '${agora}' AND m.DataMovimento < '${R.mesSeguinte(agora)}'`;
  const nEnt = Number(await escalar(doMesSql("ENTRADA"))), nSai = Number(await escalar(doMesSql("SAIDA")));
  r = await departamentos(geral);
  const datas = r.body.entradas.map((x) => `${x.dia}#${String(x.id).padStart(9, "0")}`);
  ok(nEnt > 20 && r.body.entradas.length === 20 && r.body.totais && r.body.totais.entradas === nEnt && r.body.totais.saidas === nSai && r.body.saidas.length === Math.min(20, nSai)
    && datas.join() === [...datas].sort().reverse().join(), "M5: o painel mostra as 20 entradas mais novas e diz quantas há no mês", { n: r.body.entradas.length, totais: r.body.totais, nEnt });
  const todas = await GET(HC, "departamentos", geral, { todas: "1" });
  ok(todas.status === 200 && todas.body.entradas.length === nEnt && todas.body.totais.entradas === nEnt && JSON.stringify(todas.body.numeros) === JSON.stringify(r.body.numeros),
    "M5: \"todas=1\" traz todas as do mês (os números não mudam)", { n: todas.body.entradas.length, nEnt });
  for (const lixo of ["abc", "0", "1 OR 1=1", "2"]) ok((await GET(HC, "departamentos", geral, { todas: lixo })).body.entradas.length === 20, `M5: "todas=${lixo}" é o padrão (as 20)`);
  ok((await GET(HC, "departamentos", area, { todas: "1" })).status === 403, "M5: a área com \"todas=1\": o mesmo 403");

  console.log("== o estorno, com o motivo, uma vez só ==");
  ok((await POST(HC, "estornar", geralSemFator, { movimento: S1, motivo: "x" })).status === 428, "sem a confirmação recente: 428");
  r = await estornar(geral, { movimento: S1, motivo: "   " });
  ok(r.status === 422 && r.body.mensagem === "Diga o motivo do estorno.", "sem o motivo: 422", r.body);
  r = await estornar(geral, { movimento: S1, motivo: "x".repeat(301) });
  ok(r.status === 422 && r.body.mensagem === "O motivo passa de 300 letras.", "o motivo longo: 422", r.body);
  r = await estornar(geral, { movimento: MOV_ABERTURA, motivo: "errado" });
  ok(r.status === 422 && r.body.mensagem === "Só se estorna aqui uma entrada ou uma saída.", "o saldo de abertura não se estorna aqui: 422", r.body);
  await q(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor) VALUES (${TESOURO}, 'ABERTURA', 10, '${ABERTURA}', N'teste', ${TESOUREIRO_GERAL})`);
  const MOV_TESOURO = Number(await escalar(`SELECT MAX(MovimentoId) FROM FinMovimentosCentro WHERE CentroCustoId = ${TESOURO}`));
  a = await estornar(geral, { movimento: MOV_TESOURO, motivo: "errado" });
  ok(a.status === 404 && igual(a, await estornar(geral, { movimento: 999999, motivo: "errado" })) && igual(a, await estornar(geral, { movimento: "abc", motivo: "errado" })),
    "o movimento do Tesouro Geral, o que não existe e o lixo: o mesmo 404");
  antes = await retrato();
  const lixoEst = [];
  for (const v of LIXO) {
    const casos = [{ movimento: v, motivo: "errado" }, v];
    if (!(typeof v === "string" && v.trim() && v.trim().length <= 300)) casos.push({ movimento: S1, motivo: v });
    for (const corpo of casos) {
      const x = await estornar(geral, corpo);
      if (![404, 409, 422].includes(x.status)) lixoEst.push({ corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
  }
  ok(lixoEst.length === 0, "lixo no estorno: só 404, 409 ou 422", lixoEst.slice(0, 5));
  ok((await retrato()) === antes, "o lixo não estornou nada");
  r = await estornar(geral, { movimento: S1, motivo: " a nota era da União de Homens " });
  ok(r.status === 201 && r.body.mensagem === "Estornado no livro de União de Mocidade, com o motivo.", "201: a saída estornada", r.body);
  const est = await um(`SELECT * FROM FinMovimentosCentro WHERE MovimentoId = ${Number(r.body.id)}`);
  ok(est.Tipo === "ESTORNO" && centavos(est.Valor) === 400000 && Number(est.EstornoDeId) === S1 && est.Descricao === "a nota era da União de Homens"
    && new Date(est.DataMovimento).toISOString().slice(0, 10) === hoje && est.ComprovanteNome === null && est.Categoria === null, "o estorno: o valor contrário, hoje, com o motivo", est);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinMovimentosCentro' AND RegistroId = ${est.MovimentoId} AND Acao = 'FIN_CENTRO_ESTORNO'`)) === 1, "a auditoria do estorno");
  r = await estornar(geral, { movimento: S1, motivo: "de novo" });
  ok(r.status === 409 && r.body.mensagem === "Este movimento já foi estornado.", "o 2º estorno: 409", r.body);
  r = await estornar(geral, { movimento: Number(est.MovimentoId), motivo: "estornar o estorno" });
  ok(r.status === 422 && r.body.mensagem === "Só se estorna aqui uma entrada ou uma saída.", "o estorno não se estorna: 422", r.body);
  const [x1, x2] = await disparar([{ handler: "finCentrosCusto", acao: "estornar", token: TOK_GERAL, corpo: { movimento: E1, motivo: "lançada em dobro" } },
    { handler: "finCentrosCusto", acao: "estornar", token: TOK_GERAL, corpo: { movimento: E1, motivo: "lançada em dobro" } }]);
  ok([x1.status, x2.status].sort().join() === "201,409" && Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE EstornoDeId = ${E1}`)) === 1,
    "dois estornos juntos: um vence, o outro 409", [x1, x2]);
  r = await livro(geral, { centro: UMA });
  const ls = r.body.linhas.find((x) => x.id === S1), le = r.body.linhas.find((x) => x.estornoDe === S1);
  ok(r.body.saldo === SALDO_UMA + 400000 - 30000 && ls.estornado === true && ls.estornavel === false && le.titulo === "Estorno" && le.sub === "a nota era da União de Homens"
    && le.estornavel === false, "o livro: a saída estornada, a linha do estorno e o saldo de volta", r.body.linhas);
  r = await departamentos(geral);
  const uma2 = r.body.centros.find((x) => x.id === UMA);
  ok(uma2.entrou === 15000 && uma2.nEntradas === 1 && uma2.saiu === 0 && uma2.nSaidas === 0 && r.body.numeros[2].sub === "nenhuma saída"
    && r.body.saidas[0].estornado === true && r.body.entradas.find((x) => x.id === E1).estornado === true, "o painel: o estornado não conta no mês (e aparece marcado)", uma2);

  console.log("== o r26: a conta geral conta o dinheiro dos departamentos, à parte (a Geral não gasta) ==");
  const dos = centavos(await escalar(`SELECT SUM(m.Valor) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
    WHERE cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA')`));
  r = await GET(HS, "", geral, {});
  const [n0, n1, n2] = r.body.numeros, [a0, a1, a2] = r26antes.body.numeros;
  ok(r.status === 200 && dos > 0 && n0.valor === a0.valor + dos && n1.valor === a1.valor && n2.valor === a2.valor
    && n0.sub === `R$ ${R.reais(dos)} é dos departamentos e secretarias: a Geral não pode gastar`,
  "a conta geral cresce com o dinheiro dos departamentos; o que é das congregações e o que é da Geral não mudam", { antes: r26antes.body.numeros, depois: r.body.numeros, dos });
  ok(r26areaAntes.status === 200 && JSON.stringify((await GET(HS, "", area, {})).body.numeros) === JSON.stringify(r26areaAntes.body.numeros),
    "a área: os números dela não mudam com o dinheiro dos departamentos");

  console.log("== o catálogo muda e o centro acompanha (M2); o fechado com saldo segue contado igual (M3); excluir não dá 500 (M1) ==");
  // M2: a Missões vira departamento no catálogo: o centro acompanha na hora (o tipo e o "aberto" vêm do catálogo de agora)
  await q(`UPDATE Departamentos SET Tipo = N'DEPARTAMENTO' WHERE Sigla = N'SEMIADESPA'`);
  r = await departamentos(geral);
  let mi = r.body.centros.find((x) => x.id === MISSOES);
  ok(mi && mi.sub === "SEMIADESPA · departamento" && mi.ativo === true && (await livro(geral, { centro: MISSOES })).body.centro.tipo === "DEPARTAMENTO",
    "M2: a Missões que virou departamento no catálogo aparece como departamento (no painel e no livro)", mi);
  // ... e sai do catálogo (inativa): o centro fecha; não recebe lançamento; o livro e o saldo ficam, e continuam contados
  await q(`UPDATE Departamentos SET Ativo = 0 WHERE Sigla = N'SEMIADESPA'`);
  antes = await retrato();
  r = await entrada(geral, { centro: MISSOES, categoria: "OFERTA_CULTO", valor: "10,00" });
  ok(r.status === 422 && r.body.mensagem === "Escolha o departamento ou a secretaria." && (await retrato()) === antes, "M2: a Missões inativa no catálogo não recebe lançamento (nada gravado)", r.body);
  r = await livro(geral, { centro: MISSOES });
  const saldoMissoes = r.body.saldo;
  ok(r.status === 200 && r.body.centro.ativo === false && saldoMissoes !== 0 && r.body.centro.sub === "SEMIADESPA · departamento · fechado", "M2: o livro da Missões fica, fechado", r.body.centro);
  // M3: um centro fechado direto no banco (como a sonda do revisor), com saldo: o painel e o r26 contam igual
  await q(`UPDATE FinCentrosCusto SET Ativo = 0 WHERE CentroCustoId = ${UMA}`);
  r = await departamentos(geral);
  const r26 = await GET(HS, "", geral, {});
  const dosAgora = centavos(await escalar(`SELECT SUM(m.Valor) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
    WHERE cc.Tipo IN ('DEPARTAMENTO', 'SECRETARIA')`));
  const ids = r.body.centros.map((x) => x.id);
  ok(r.body.numeros[0].valor === dosAgora && r.body.centros.reduce((t, x) => t + x.saldo, 0) === dosAgora
    && r26.body.numeros[0].sub === `R$ ${R.reais(dosAgora)} é dos departamentos e secretarias: a Geral não pode gastar`,
  "M3: o painel e o r26 contam o mesmo dinheiro dos departamentos, com os fechados que têm saldo (e a soma das linhas fecha com o número)", { painel: r.body.numeros[0].valor, dosAgora, sub: r26.body.numeros[0].sub });
  const umaF = r.body.centros.find((x) => x.id === UMA), miF = r.body.centros.find((x) => x.id === MISSOES);
  ok(umaF && miF && umaF.ativo === false && umaF.sub === "UMADESPA · departamento · fechado" && miF.ativo === false && !ids.includes(SEC_NOVA),
    "M3: os fechados com saldo ficam na lista, marcados \"fechado\"; o fechado sem saldo nem movimento no mês (a secretaria nova) não", { umaF, miF, ids });
  // M1: excluir no catálogo o departamento que tem o centro de custo: a recusa clara, não 500; nada excluído (desde a #244, o catálogo só muda o nome)
  const HCat = require(path.join(API, "GestaoCatalogos/index.js"));
  const depAcao = Number(await escalar(`SELECT DepartamentoId FROM Departamentos WHERE Sigla = N'ACAO_DA_FE'`));
  const ctx = { bindingData: { catalogo: "departamentos", id: String(depAcao) }, log: Object.assign(() => {}, { error() {}, warn() {}, info() {} }) };
  await HCat(ctx, { method: "DELETE", query: {}, body: {}, headers: { "x-auth-token": geralSemFinanceiro } });
  ok(ctx.res && ctx.res.status === 409 && ctx.res.body.sucesso === false && /em Configurações › Departamentos/.test(ctx.res.body.mensagem)
    && Number(await escalar(`SELECT COUNT(*) FROM Departamentos WHERE DepartamentoId = ${depAcao}`)) === 1
    && Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'Departamentos' AND RegistroId = ${depAcao} AND Acao = N'Excluiu registro'`)) === 0,
  "M1: excluir a secretaria que tem o centro de custo: a recusa clara (não 500), nada excluído nem auditado como excluído", ctx.res);

  fim("e2e-212 (os centros de custo dos departamentos e das secretarias)");
})().catch((e) => { console.error(e); process.exit(1); });
