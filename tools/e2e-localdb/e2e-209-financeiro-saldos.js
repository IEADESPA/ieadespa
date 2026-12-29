// e2e-209-financeiro-saldos.js — FASE 10, Financeiro (módulo 2), parte 7: O SALDO DE CADA CONGREGAÇÃO NA GERAL (r26-saldo-congregacoes) e OS
// SALDOS DE ABERTURA (r27-saldos-abertura), contra o SQL Server de verdade. Base: cenario-200, com a 207, a 208 e a 209 aplicadas aqui (a 209 duas
// vezes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-209-financeiro-saldos.js
// Cobre:
// - a migração 209: as tabelas, os índices, a funcionalidade conselho_fiscal, os CHECKs e o "um saldo por centro";
// - o extrato sem mês: o Pix lançado (por dia), a espécie entregue (o recibo), a parte da Geral de cada repasse conferido (a decisão de 11/12/2026), o "com ela", o faltou
//   e o relatório atrasado; os números da Geral (a soma dos livros), a lista de uma área e a da área; a congregação vê o próprio extrato;
// - o saldo de abertura: a Tesouraria Geral lança (com o comprovante no armazém de mentira), o Conselho Fiscal confere (2 de 3 valem e nasce o
//   movimento ABERTURA; uma devolução volta à Geral), quem lançou não vota, o suplente e o mandato encerrado não votam, o zero vale sem movimento;
//   o saldo que vale é a 1ª linha do extrato da congregação e o cartão dela;
// - a bateria de segurança: cada nível, o "403 igual" em qualquer ação, a confirmação recente (428), o 404 igual fora do escopo, lixo em cada
//   campo (nada gravado e nenhum comprovante guardado) e as corridas (dois lançamentos do mesmo centro; o 2º e o 3º voto juntos).
// O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o mês de agora é março; o anterior, fevereiro). Com o
// relógio de verdade, em janeiro de 2027 o anterior seria dezembro de 2026, que a virada recusa.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;

// o armazém de mentira (no LocalDB o Blob não existe): conta o que subiu e o que saiu
const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarComprovanteAbertura = async (buffer, tipo) => { const nome = `abr-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const HC = require(path.join(API, "FinCentrosCusto/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913, CF_SUPLENTE = 7900914, CF_ANTIGO = 7900915;
const ANA = 7900201, BRUNO = 7900202;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const geralSemFator = sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
const ana = conselheiro(CF_ANA), paulo = conselheiro(CF_PAULO), sergio = conselheiro(CF_SERGIO), suplente = conselheiro(CF_SUPLENTE), antigo = conselheiro(CF_ANTIGO);
const anaSemFator = sessao(CF_ANA, { via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: ["Central E2E"], permissoes: ["conselho_fiscal"] });
// a conselheira que também é da Tesouraria Geral (as duas permissões): a tela é a da Geral; ela não confere o que ela mesma lançou
const anaNaGeral = GERAL(CF_ANA, ["financeiro", "conselho_fiscal"]);
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PDF = { tipo: "application/pdf", base64: Buffer.from("%PDF-1.4\n% planilha de mentira do fechamento de 2026\n%%EOF").toString("base64"), nome: "planilha-2026.pdf" };
const arq = (nome) => ({ ...PDF, nome });

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), ano = Number(hoje.slice(0, 4));
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key/i.test(String(e.message)); }
}
const TABELAS = ["FinSaldosAbertura", "FinSaldosAberturaVotos", "FinMovimentosCentro", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const salvar = (token, congregacaoId, dia, linhas) => POST(HL, "salvar", token, { congregacaoId, dia, linhas });
const linha = (folha, tipo, forma, valor, membroId, extra = {}) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}), ...extra });
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const saldo = (token, query = {}) => GET(HS, "", token, query);
const aberturas = (token) => GET(HC, "", token, {});
const lancar = (token, corpo) => POST(HC, "lancar", token, corpo);
const votar = (token, corpo) => POST(HC, "votar", token, corpo);
const centro = async (codigo) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'${codigo}'`));
const centroDa = async (congregacaoId) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = ${congregacaoId}`));
const saldoId = async (centroId) => Number(await escalar(`SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE CentroCustoId = ${centroId} AND Situacao <> N'DEVOLVIDO'`));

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

  console.log("== a migração 209 (sobre a 207 e a 208) ==");
  await aplicarMigracao(207);
  await aplicarMigracao(208);
  await aplicarMigracao(209);
  await aplicarMigracao(209);
  // o I3 do portão da #159: o extrato de hoje lê os acertos da reabertura (a 218, sobre a 215); o deploy roda todas as migrações antes do código
  for (const n of [210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236]) await aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137); a 235: a fixa sai antes de dividir (#217)
  ok(!!(await escalar(`SELECT OBJECT_ID(N'dbo.FinSaldosAbertura', N'U')`)) && !!(await escalar(`SELECT OBJECT_ID(N'dbo.FinSaldosAberturaVotos', N'U')`)),
    "as tabelas FinSaldosAbertura e FinSaldosAberturaVotos existem (a 209 rodou duas vezes)");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN ('UX_FinSaldosAbertura_Centro', 'IX_FinSaldosAbertura_CentroTodos', 'UX_FinSaldosAbertura_Movimento',
    'IX_FinSaldosAberturaVotos_Membro', 'IX_FinLancamentos_PixDia', 'IX_FinRepasses_CongregacaoAceito')`)) === 6, "os 6 índices");
  ok(Number(await escalar(`SELECT COUNT(*) FROM Funcionalidades WHERE Chave = 'conselho_fiscal' AND LEN(Nome) <= 100`)) === 1, "a permissão conselho_fiscal existe (uma vez)");
  const TESOURO = await centro("GERAL_TESOURO"), CONVENCAO = await centro("GERAL_CONVENCAO"), PRESIDENTE = await centro("GERAL_PRESIDENTE");
  ok(TESOURO > 0 && CONVENCAO > 0 && PRESIDENTE > 0, "os 3 centros gerais (a 200)");
  const ins = (cc, v, sit, nome) => `INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, Situacao, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor)
    VALUES (${cc}, ${v}, N'${sit}', N'${nome}', N'application/pdf', N'x.pdf', ${TESOUREIRO_GERAL})`;
  ok(await recusaNoBanco(ins(TESOURO, 1, "CONSELHO", "cxa-1-x")), "o banco recusa o comprovante que não começa por abr-");
  ok(await recusaNoBanco(ins(TESOURO, 1, "TALVEZ", "abr-1-x")), "o banco recusa a situação que não existe");
  ok(await recusaNoBanco(ins(TESOURO, 1, "VALE", "abr-1-x")), "o banco recusa o VALE sem a data e sem o movimento");
  ok(await recusaNoBanco(ins(TESOURO, 1, "DEVOLVIDO", "abr-1-x")), "o banco recusa o DEVOLVIDO sem a data e o motivo");
  ok(await recusaNoBanco(`INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, Situacao, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor, DevolvidoEm)
    VALUES (${TESOURO}, 1, N'DEVOLVIDO', N'abr-1-x', N'application/pdf', N'x.pdf', ${TESOUREIRO_GERAL}, SYSUTCDATETIME())`), "o banco recusa o DEVOLVIDO com a data e sem o motivo");
  await q(ins(TESOURO, 1, "CONSELHO", "abr-1-x"));
  ok(await recusaNoBanco(ins(TESOURO, 2, "CONSELHO", "abr-2-x")), "o banco recusa o 2º saldo do mesmo centro (um por centro)");
  const idTeste = Number(await escalar(`SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE CentroCustoId = ${TESOURO}`));
  ok(await recusaNoBanco(`INSERT INTO FinSaldosAberturaVotos (SaldoAberturaId, MembroId, Voto) VALUES (${idTeste}, ${TESOUREIRO_GERAL}, N'DEVOLVE')`), "o banco recusa a devolução sem o motivo");
  ok(await recusaNoBanco(`INSERT INTO FinSaldosAberturaVotos (SaldoAberturaId, MembroId, Voto) VALUES (${idTeste}, ${TESOUREIRO_GERAL}, N'TALVEZ')`), "o banco recusa o voto que não existe");
  await q(`DELETE FROM FinSaldosAberturaVotos WHERE SaldoAberturaId = ${idTeste}; DELETE FROM FinSaldosAbertura WHERE SaldoAberturaId = ${idTeste}`);

  console.log("== o Conselho Fiscal: 3 titulares, um suplente e um mandato encerrado (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  ok(orgao > 0, "o órgão Conselho Fiscal existe");
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SUPLENTE}, N'Suplente Teste E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_ANTIGO}, N'Conselheiro Antigo E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01'), (${orgao}, ${CF_SUPLENTE}, 'FUNCAO', 'SUPLENTE_1', '2025-01-01')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio, DataFim) VALUES (${orgao}, ${CF_ANTIGO}, 'FUNCAO', 'TITULAR_1', '2023-01-01', '2024-12-31')`);

  console.log("== a porta (nada lançado ainda) ==");
  ok((await saldo(null)).status === 401 && (await aberturas(null)).status === 401 && (await lancar(null, {})).status === 401, "sem sessão: 401");
  let a = await saldo(geralSemFinanceiro), b = await aberturas(geralSemFinanceiro);
  ok(a.status === 403 && b.status === 403 && (await GET(HC, "nao-existe", geralSemFinanceiro, {})).status === 403, "sem financeiro nem conselho_fiscal: 403 (mesmo na ação que não existe)");
  ok((await GET(HC, "nao-existe", geral, {})).status === 404 && (await POST(HC, "", geral, {})).status === 404 && (await POST(HS, "", geral, {})).status === 404,
    "uma ação que não existe: 404");

  // o F1 do portão de 10/12/2026: o roteiro roda na PRODUÇÃO, com o relógio em março de 2027 (a issue #152), onde o mês de agora e o anterior já
  // são depois da virada (a recusa do que é de 2026 está provada no e2e-204, 206, 207 e 212)
  console.log("== o cenário: Vila Nova repassa (espécie e Pix) e fecha o mês anterior; a Central só por Pix; Beta lançou e não fechou ==");
  const BETA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Beta E2E'`));
  const AREA_ALFA = Number(await escalar(`SELECT AreaId FROM Congregacoes WHERE CongregacaoId = ${VILA_NOVA}`));
  const AREA_BETA = Number(await escalar(`SELECT AreaId FROM Congregacoes WHERE CongregacaoId = ${BETA}`));
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: diaAnt("02") })).status === 200, "o 1.401 entregue a Vila Nova");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { nome: "Rute Santos" }, data: diaAnt("02") })).status === 200, "o 1.402 entregue à Central");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70151, congregacaoId: BETA, pessoa: { nome: "Hilda Paiva" }, data: diaAnt("02") })).status === 200, "o 1.403 entregue a Beta");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Saldo', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Saldo', ${VILA_NOVA}, 'ATIVO')`);
  r = await salvar(local, VILA_NOVA, diaAnt("05"), [
    linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA, { voluntaria: "20,00" }), linha(70052, "DIZIMO", "PIX", "50,00", BRUNO), linha(70053, "OFERTA_CULTO", "ESPECIE", "30,00")]);
  ok(r.status === 200, `Vila Nova lançou em ${diaAnt("05")}: espécie R$ 150,00, Pix R$ 50,00`, r.body);
  ok((await POST(HR, "mandar", local, { vaiLevar: "60,00", ultimo: true })).status === 200, "Vila Nova manda o último de " + R.nomeDoMes(anterior) + ", levando R$ 60,00");
  const idVila = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${VILA_NOVA}`));
  r = await POST(HR, "aceitar", geral, { id: idVila, entregue: "60,00" });
  ok(r.status === 200 && r.body.recibo === `${ano}-0001`, "a Geral aceita: recibo 0001", r.body);
  const parteGeral = Math.round(Number(await escalar(`SELECT ParteGeral FROM FinRepasses WHERE RepasseId = ${idVila}`)) * 100);
  ok(parteGeral === 12000, "o relatório fechou: a parte da Geral é R$ 120,00 (60% do líquido de R$ 200,00)", parteGeral);
  ok((await salvar(geral, CENTRAL, hoje, [linha(70101, "OFERTA_CULTO", "PIX", "70,00")])).status === 200, "a Central lança uma oferta por Pix hoje");
  ok((await POST(HR, "mandar", geral, { congregacaoId: CENTRAL, vaiLevar: "0,00", ultimo: false })).status === 200, "a Geral manda pela Central (tudo em Pix)");
  const idCentral = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${CENTRAL}`));
  ok((await POST(HR, "aceitar", geral, { id: idCentral, entregue: "0,00" })).status === 200, "e aceita (sem espécie)");
  ok((await salvar(geral, BETA, diaAnt("06"), [linha(70151, "OFERTA_CULTO", "ESPECIE", "40,00")])).status === 200, `Beta lança R$ 40,00 em espécie em ${diaAnt("06")} e não fecha o mês`);

  console.log("== o extrato de Vila Nova (a congregação vê o dela) ==");
  const quemVila = await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${TESOUREIRA_LOCAL}`);
  const pv = await um(`SELECT CONVERT(char(10), De, 23) AS De, CONVERT(char(10), Ate, 23) AS Ate FROM FinRepasses WHERE RepasseId = ${idVila}`);
  const periodoVila = require(path.join(API, "shared/finSaldos.js")).diaTexto(pv.De, pv.Ate);
  r = await saldo(local);
  let cg = r.body.congregacao;
  ok(r.status === 200 && r.body.nivel === "local" && cg.id === VILA_NOVA && cg.naGeral === -1000 && cg.comEla === 9000 && cg.abertura === null,
    "a congregação: o extrato dela, − R$ 10,00 na Geral (faltou), R$ 90,00 com ela, sem saldo de abertura", r.body);
  ok(JSON.stringify(cg.linhas) === JSON.stringify([
    { tipo: "pix", de: diaAnt("05"), ate: diaAnt("05"), titulo: "Pix na conta geral", valor: 5000, saldo: 5000, dia: dm(diaAnt("05")), detalhe: "1 Pix lançado", detalheLocal: "1 Pix lançado" },
    { tipo: "especie", de: hoje, ate: hoje, titulo: "Espécie entregue", detalhe: `recibo ${ano}-0001`, detalheLocal: `${quemVila} · recibo ${ano}-0001`, valor: 6000, saldo: 11000, dia: dm(hoje) },
    { tipo: "parte", de: hoje, ate: hoje, titulo: `Parte da Geral · repasse ${periodoVila}`, detalhe: `recibo nº ${ano}-0001`, detalheLocal: `recibo nº ${ano}-0001`,
      valor: -12000, saldo: -1000, dia: dm(hoje) }]),
  "as 3 linhas: o Pix pelo dia lançado, a espécie e a parte da Geral do repasse no dia do aceite (a decisão de 11/12/2026: no lugar do relatório do mês)", cg.linhas);
  a = await saldo(local, { congregacao: CENTRAL });
  b = await saldo(local, { congregacao: 999999 });
  ok(a.status === 404 && igual(a, b) && igual(a, await saldo(local, { congregacao: "1 OR 1=1" })), "outra congregação, a que não existe e a injeção: o MESMO 404", [a, b]);

  console.log("== a área (Central e Vila Nova) ==");
  r = await saldo(area);
  ok(r.status === 200 && r.body.nivel === "area" && r.body.quantas === "As 2" && r.body.lista.length === 2
    && r.body.congregacoes.map((x) => `${x.nome}/${x.area}`).join() === "Central E2E/Área Alfa E2E,Vila Nova E2E/Área Alfa E2E", "a área: as 2 dela (e o seletor)", r.body);
  const vila = r.body.lista.find((x) => x.id === VILA_NOVA), central = r.body.lista.find((x) => x.id === CENTRAL);
  ok(vila && vila.naGeral === -1000 && vila.comEla === 9000 && vila.falta === true && vila.sub === "faltou: cobre com a espécie" && vila.obs === "faltou: cobre com a espécie"
    && vila.ultimo === `${dm(hoje)} · parte da Geral: − R$ 120,00`, "Vila Nova: faltou, o último movimento é a parte da Geral do repasse", vila);
  ok(central && central.naGeral === 2800 && central.comEla === 0 && central.sub === `parte da Geral em ${dm(hoje)}` && central.obs === ""
    && central.ultimo === `${dm(hoje)} · parte da Geral: − R$ 42,00`, "a Central: R$ 70,00 de Pix hoje, menos a parte da Geral do repasse conferido (R$ 42,00)", central);
  ok(JSON.stringify(r.body.numeros) === JSON.stringify([
    { valor: 1800, rotulo: "É das 2, na Geral", sub: "o que cada uma tem lá", tom: "" },
    { valor: 9000, rotulo: "Com as congregações", sub: "espécie lançada e não entregue", tom: "" },
    { valor: -1000, rotulo: "Falta cobrir", sub: "Vila Nova E2E · cobre com a espécie", tom: "verm" }]), "os 3 números da área", r.body.numeros);
  ok((await saldo(area, { congregacao: VILA_NOVA })).body.congregacao.naGeral === -1000, "a área abre o extrato de uma das suas");
  a = await saldo(area, { congregacao: BETA });
  ok(a.status === 404 && igual(a, await saldo(area, { congregacao: 999999 })), "a congregação de outra área: o MESMO 404 da que não existe");

  console.log("== a Geral: os números da Igreja toda e a lista de uma área ==");
  const nAtivas = Number(await escalar(`SELECT COUNT(*) FROM Congregacoes WHERE Ativa = 1`));
  r = await saldo(geral, { area: AREA_ALFA });
  ok(r.status === 200 && r.body.nivel === "geral" && r.body.area === AREA_ALFA && [CENTRAL, VILA_NOVA].every((id) => r.body.lista.some((x) => x.id === id))
    && !r.body.lista.some((x) => x.id === BETA),
    "a Geral escolheu a Área Alfa: Central e Vila Nova", r.body);
  ok(JSON.stringify(r.body.numeros) === JSON.stringify([
    { valor: 18000, rotulo: "Conta geral e caixa", sub: "a conta na Cora e o caixa da Geral", tom: "" },
    { valor: 1800, rotulo: "É das congregações", sub: `${nAtivas === 1 ? "a única" : `as ${nAtivas}`} · a Geral não pode gastar`, tom: "" },
    { valor: 16200, rotulo: "É da Geral", sub: "o que a Geral pode usar", tom: "verde" }]),
  "os 3 números: R$ 180,00 = R$ 18,00 das congregações + R$ 162,00 da Geral (a parte de Vila Nova e a do repasse da Central)", r.body.numeros);
  ok(r.body.areas.some((x) => x.id === AREA_ALFA && x.quantas >= 2) && r.body.areas.some((x) => x.id === AREA_BETA), "as áreas para trocar", r.body.areas);
  ok(r.body.congregacoes.length === nAtivas && r.body.congregacoes.some((x) => x.id === BETA && x.nome === "Beta E2E" && x.area === "Área Beta E2E"),
    "o seletor: todas as congregações, com a área", r.body.congregacoes.slice(0, 3));
  r = await saldo(geral, { area: AREA_BETA });
  const beta = r.body.lista.find((x) => x.id === BETA);
  ok(beta && beta.naGeral === 0 && beta.comEla === 4000 && beta.sub === "nenhum movimento" && beta.obs === "relatório atrasado em aberto" && beta.ultimo === "—",
    "Beta: nada na Geral, R$ 40,00 com ela, o relatório atrasado em aberto", beta);
  ok((await saldo(geral, { area: "abc" })).body.area === r.body.areas[0].id, "a área que não vale: a primeira");
  ok((await saldo(geral, { congregacao: BETA })).body.congregacao.comEla === 4000, "a Geral abre o extrato de qualquer uma");

  console.log("== os saldos de abertura: a tela da Geral antes de lançar ==");
  r = await aberturas(geral);
  ok(r.status === 200 && r.body.nivel === "geral" && r.body.saldoEm === "31/12/2026" && r.body.gerais.map((x) => x.nome).join() === "Tesouro Geral,Convenção,Presidente"
    && r.body.gerais.every((x) => x.saldo === null) && r.body.congregacoes.length === 0 && r.body.faltam === nAtivas
    && r.body.opcoes.length === nAtivas + 3 + r.body.departamentos.length && r.body.departamentos.length === 8, "na escolha, os 3 gerais (o Tesouro Geral e a Convenção primeiro), as congregações e os 8 departamentos e secretarias (#313); nenhuma congregação começou", r.body);

  console.log("== lançar: as recusas (nada gravado, nenhum comprovante) ==");
  let antes = await retrato();
  ok((await lancar(geralSemFator, { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: PDF })).status === 428, "sem a confirmação recente: 428");
  a = await lancar(local, { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: PDF });
  b = await lancar(ana, { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: PDF });
  ok(a.status === 403 && igual(a, b) && a.body.mensagem === "Quem lança o saldo de abertura é a Tesouraria Geral.", "a congregação e o conselheiro: o mesmo 403", [a, b]);
  r = await lancar(geral, { centro: TESOURO, valor: "48.320,00", sinal: "POSITIVO" });
  ok(r.status === 422 && r.body.mensagem === "Anexe o comprovante (o extrato ou a planilha do fechamento de 2026).", "sem o comprovante: 422", r.body);
  ok((await lancar(geral, { centro: TESOURO, valor: "48.320,00", sinal: "POSITIVO", comprovante: { tipo: "image/jpeg", base64: PNG, nome: "x.jpg" } })).status === 422,
    "um PNG dizendo que é JPEG: 422 (o conteúdo é conferido)");
  r = await lancar(geral, { centro: TESOURO, valor: "48.320,00", sinal: "POSITIVO", comprovante: arq("   ") });
  ok(r.status === 422 && r.body.mensagem === "O comprovante veio sem o nome do arquivo: anexe de novo.", "sem o nome do arquivo: 422", r.body);
  r = await lancar(geral, { centro: 999999, valor: "48.320,00", sinal: "POSITIVO", comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "Escolha o centro de custo.", "o centro que não existe: 422", r.body);
  r = await lancar(geral, { centro: TESOURO, valor: "-5,00", sinal: "POSITIVO", comprovante: PDF });
  ok(r.status === 422 && r.body.mensagem === "Digite quanto tinha em 31/12/2026, como 2.450,00.", "o valor com sinal no texto: 422", r.body);
  ok((await retrato()) === antes && guardadas.length === 0, "nenhuma recusa gravou nada nem guardou comprovante", guardadas);

  console.log("== lançar: o Tesouro Geral, a Convenção (negativo), o Presidente (zero) e Vila Nova ==");
  r = await lancar(geral, { centro: TESOURO, valor: "48.320,00", sinal: "POSITIVO", comprovante: arq("C:\\Tesouraria\\extrato da Cora de 31-12-2026.pdf") });
  ok(r.status === 201 && r.body.mensagem === "Lançado: o saldo de Tesouro Geral foi ao Conselho Fiscal. Só vale depois que a maioria confirmar.", "201, lançado e mandado", r.body);
  const sTes = await um(`SELECT * FROM FinSaldosAbertura WHERE SaldoAberturaId = ${Number(r.body.id)}`);
  ok(sTes && Math.round(Number(sTes.Valor) * 100) === 4832000 && sTes.Situacao === "CONSELHO" && sTes.ComprovanteNome === guardadas[0].nome && sTes.ComprovanteTipo === "application/pdf"
    && sTes.ComprovanteArquivo === "extrato da Cora de 31-12-2026.pdf" && Number(sTes.LancadoPor) === TESOUREIRO_GERAL && sTes.ValeEm === null && sTes.MovimentoId === null,
  "a linha: o valor, no Conselho Fiscal, o comprovante guardado com o nome do arquivo (sem a pasta) e quem lançou", sTes);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinSaldosAbertura' AND RegistroId = ${sTes.SaldoAberturaId} AND Acao = 'FIN_ABERTURA_LANCADA'`)) === 1, "a auditoria do lançamento");
  r = await lancar(geral, { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: PDF });
  ok(r.status === 409 && r.body.mensagem === "Este centro de custo já tem o saldo de abertura lançado." && guardadas.length === 1, "o 2º saldo do Tesouro: 409 (e nada sobe)", r.body);
  antes = await retrato();
  const lixo = [];
  for (const v of LIXO) {
    for (const corpo of [{ centro: v, valor: "1,00", sinal: "POSITIVO", comprovante: PDF }, { centro: TESOURO, valor: v, sinal: "POSITIVO", comprovante: PDF },
      { centro: TESOURO, valor: "1,00", sinal: v, comprovante: PDF }, { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: v },
      { centro: TESOURO, valor: "1,00", sinal: "POSITIVO", comprovante: { ...PDF, nome: v } }, v]) {
      const x = await lancar(geral, corpo);
      if (![409, 422].includes(x.status)) lixo.push({ corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
  }
  ok(lixo.length === 0, `lixo em cada campo (${LIXO.length * 6} chamadas): só 409 ou 422`, lixo.slice(0, 5));
  ok((await retrato()) === antes && guardadas.length === 1, "o lixo não gravou nada nem guardou comprovante");
  ok((await lancar(geral, { centro: CONVENCAO, valor: "2.150,00", sinal: "NEGATIVO", comprovante: arq("planilha do fechamento de 2026.pdf") })).status === 201, "a Convenção: − R$ 2.150,00");
  ok(Math.round(Number(await escalar(`SELECT Valor FROM FinSaldosAbertura WHERE CentroCustoId = ${CONVENCAO}`)) * 100) === -215000, "guardado com o sinal");
  ok((await lancar(geral, { centro: PRESIDENTE, valor: "0,00", sinal: "POSITIVO", comprovante: arq("declaracao.pdf") })).status === 201, "o Presidente: zero");
  const CC_VILA = await centroDa(VILA_NOVA), CC_CENTRAL = await centroDa(CENTRAL), CC_BETA = await centroDa(BETA);
  ok((await lancar(geral, { centro: CC_VILA, valor: "2.450,00", sinal: "POSITIVO", comprovante: arq("planilha-2026-vila-nova.pdf") })).status === 201, "Vila Nova: R$ 2.450,00");
  ok((await lancar(anaNaGeral, { centro: CC_CENTRAL, valor: "300,00", sinal: "POSITIVO", comprovante: arq("central.pdf") })).status === 201,
    "a conselheira que também é da Tesouraria Geral lança a Central");

  console.log("== o Conselho Fiscal confere ==");
  r = await aberturas(paulo);
  ok(r.status === 200 && r.body.nivel === "conselho" && r.body.souConselheiro === true && r.body.paraConferir.length === 5 && r.body.jaValem.length === 0, "o conselheiro: 5 para conferir", r.body);
  let tes = r.body.paraConferir[0];
  ok(tes.nome === "Tesouro Geral" && tes.tipo === "geral" && /^lançado hoje, \d{2}h\d{2}$/.test(tes.lancado) && tes.quem === "ninguém conferiu ainda" && tes.valor === 4832000
    && tes.arquivo === "extrato da Cora de 31-12-2026.pdf" && tes.sinal === "positivo: o Tesouro Geral tinha este valor em 31/12/2026" && tes.possoVotar === true
    && JSON.stringify(tes.votos.map((v) => [v.nome, v.estado])) === JSON.stringify([["Ana Lúcia Ramos E2E", "falta"], ["Paulo Mendes E2E (você)", "voce"], ["Sérgio Lopes E2E", "falta"]]),
  "o Tesouro Geral no cartão: o tipo, quando, quem conferiu, o comprovante, a frase do sinal e os 3 votos (o encerrado e o suplente não entram)", tes);
  const conv = r.body.paraConferir.find((x) => x.nome === "Convenção");
  ok(conv && conv.tipo === "fundo convencional" && conv.sinal === "negativo: em 2026, a Convenção pagou mais do que recebeu" && conv.valor === -215000, "a Convenção: negativa", conv);
  const ID_TES = tes.id, ID_CONV = conv.id, ID_PRES = await saldoId(PRESIDENTE), ID_VILA = await saldoId(CC_VILA), ID_CENTRAL = await saldoId(CC_CENTRAL);
  ok((await votar(anaSemFator, { id: ID_TES, voto: "CONFIRMA" })).status === 428, "votar sem a confirmação recente: 428");
  antes = await retrato();
  a = await votar(suplente, { id: ID_TES, voto: "CONFIRMA" });
  b = await votar(suplente, { id: 999999, voto: "CONFIRMA" });
  ok(a.status === 403 && igual(a, b) && a.body.mensagem === "Só o Conselho Fiscal confere o saldo de abertura.", "o suplente: o MESMO 403, exista o saldo ou não", [a, b]);
  ok(igual(a, await votar(antigo, { id: ID_TES, voto: "CONFIRMA" })) && igual(a, await votar(geral, { id: ID_TES, voto: "CONFIRMA" })),
    "o mandato encerrado e a Tesouraria Geral sem a permissão: o mesmo 403");
  ok((await votar(paulo, { id: 999999, voto: "CONFIRMA" })).status === 404, "o conselheiro e o saldo que não existe: 404");
  r = await votar(paulo, { id: ID_TES, voto: "DEVOLVE", motivo: "   " });
  ok(r.status === 422 && r.body.mensagem === "Diga o motivo para devolver à Tesouraria Geral.", "devolver sem o motivo: 422", r.body);
  const lixoVoto = [];
  for (const v of LIXO) {
    for (const corpo of [{ id: v, voto: "CONFIRMA" }, { id: ID_TES, voto: v }, { id: ID_TES, voto: "DEVOLVE", motivo: v }, v]) {
      // um motivo que vale devolveria de verdade: fica de fora do lixo
      if (corpo && corpo.voto === "DEVOLVE" && typeof v === "string" && v.trim() && v.trim().length <= 300) continue;
      const x = await votar(paulo, corpo);
      if (![404, 409, 422].includes(x.status)) lixoVoto.push({ corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
  }
  ok(lixoVoto.length === 0, "lixo no voto: só 404, 409 ou 422", lixoVoto.slice(0, 5));
  ok((await retrato()) === antes, "nenhuma recusa gravou voto");
  r = await votar(paulo, { id: ID_TES, voto: "CONFIRMA" });
  ok(r.status === 200 && r.body.situacao === "CONSELHO" && r.body.mensagem === "Confirmado. Falta 1 voto para o saldo valer.", "Paulo confirma: falta 1 voto", r.body);
  r = await votar(paulo, { id: ID_TES, voto: "CONFIRMA" });
  ok(r.status === 409 && r.body.mensagem === "Você já conferiu este saldo.", "Paulo de novo: 409", r.body);
  tes = (await aberturas(ana)).body.paraConferir.find((x) => x.id === ID_TES);
  ok(tes.quem === "Paulo confirmou · falta você" && tes.confirmacoes === 1 && tes.votos[1].estado === "sim" && tes.votos[1].texto === `confirmou · ${dm(hoje)}`,
    "a Ana vê: Paulo confirmou, falta ela", tes);
  r = await votar(ana, { id: ID_TES, voto: "CONFIRMA" });
  ok(r.status === 200 && r.body.situacao === "VALE" && r.body.mensagem === "Confirmado: o saldo vale e entra no livro do centro de custo.", "Ana confirma: 2 de 3, vale", r.body);
  const valeu = await um(`SELECT s.Situacao, s.ValeEm, s.MovimentoId, m.CentroCustoId, m.Tipo, m.Valor, CONVERT(char(10), m.DataMovimento, 23) AS Dia, m.CriadoPor, m.Descricao
    FROM FinSaldosAbertura s JOIN FinMovimentosCentro m ON m.MovimentoId = s.MovimentoId WHERE s.SaldoAberturaId = ${ID_TES}`);
  ok(valeu && valeu.Situacao === "VALE" && valeu.ValeEm && Number(valeu.CentroCustoId) === TESOURO && valeu.Tipo === "ABERTURA" && Math.round(Number(valeu.Valor) * 100) === 4832000
    && valeu.Dia === "2027-01-01" && Number(valeu.CriadoPor) === CF_ANA && valeu.Descricao === "Saldo de abertura (31/12/2026), conferido pelo Conselho Fiscal",
  "valeu: o movimento ABERTURA no livro do Tesouro, em 01/01/2027", valeu);
  r = await votar(sergio, { id: ID_TES, voto: "CONFIRMA" });
  ok(r.status === 409 && r.body.mensagem === "Este saldo já não espera o Conselho Fiscal.", "o 3º voto depois de valer: 409", r.body);
  r = await votar(ana, { id: ID_CONV, voto: "DEVOLVE", motivo: " a planilha é de 2025 " });
  ok(r.status === 200 && r.body.situacao === "DEVOLVIDO" && r.body.mensagem === "Devolvido à Tesouraria Geral, com o motivo.", "Ana devolve a Convenção", r.body);
  ok((await um(`SELECT Situacao, Motivo, MovimentoId FROM FinSaldosAbertura WHERE SaldoAberturaId = ${ID_CONV}`)).Motivo === "a planilha é de 2025", "guardado o motivo (sem espaços)");
  ok((await votar(paulo, { id: ID_CONV, voto: "CONFIRMA" })).status === 409, "o devolvido não recebe voto");
  ok((await votar(ana, { id: ID_PRES, voto: "CONFIRMA" })).status === 200 && (await votar(sergio, { id: ID_PRES, voto: "CONFIRMA" })).body.situacao === "VALE", "o Presidente (zero) vale");
  ok((await um(`SELECT MovimentoId FROM FinSaldosAbertura WHERE SaldoAberturaId = ${ID_PRES}`)).MovimentoId === null, "o zero vale sem movimento no livro");
  r = await votar(anaNaGeral, { id: ID_CENTRAL, voto: "CONFIRMA" });
  ok(r.status === 422 && r.body.mensagem === "Quem lançou o saldo não confere o próprio lançamento.", "quem lançou não confere o próprio lançamento", r.body);
  ok((await votar(paulo, { id: ID_VILA, voto: "CONFIRMA" })).status === 200 && (await votar(sergio, { id: ID_VILA, voto: "CONFIRMA" })).body.situacao === "VALE", "Vila Nova vale");
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinSaldosAbertura' AND Acao = 'FIN_ABERTURA_VOTO'`)) === 7, "a auditoria de cada voto (7)");

  console.log("== a Geral depois dos votos: devolvido, lança de novo ==");
  r = await aberturas(geral);
  const gConv = r.body.gerais.find((x) => x.centro === CONVENCAO), gTes = r.body.gerais.find((x) => x.centro === TESOURO);
  ok(gTes.saldo.etiqueta === "Vale" && gTes.saldo.detalhe === `confirmado em ${dm(hoje)} (2 de 3)` && gTes.saldo.arquivo === "extrato da Cora de 31-12-2026.pdf",
    "o Tesouro Geral: Vale, confirmado hoje (2 de 3)", gTes);
  ok(gConv.saldo.etiqueta === "Devolvido" && gConv.saldo.tom === "verm" && gConv.saldo.detalhe === `devolvido em ${dm(hoje)}: a planilha é de 2025`
    && r.body.opcoes.some((x) => x.centro === CONVENCAO) && !r.body.opcoes.some((x) => x.centro === TESOURO), "a Convenção: devolvida, pode lançar de novo", gConv);
  ok(r.body.congregacoes.map((x) => x.centro).join() === [CC_CENTRAL, CC_VILA].join() && r.body.faltam === nAtivas - 2, "as congregações que começaram (a mais nova em cima) e quantas faltam", r.body.congregacoes);
  ok((await lancar(geral, { centro: CONVENCAO, valor: "2.150,50", sinal: "NEGATIVO", comprovante: arq("planilha do fechamento de 2026 (certa).pdf") })).status === 201,
    "a Convenção lançada de novo, − R$ 2.150,50 (o devolvido fica guardado)");
  // o C1 do portão de 10/12/2026: o negativo com centavos ia ao banco como "-2150.-50" e ficava − R$ 2.150,00
  ok(Math.round(Number(await escalar(`SELECT Valor FROM FinSaldosAbertura WHERE CentroCustoId = ${CONVENCAO} AND Situacao = N'CONSELHO'`)) * 100) === -215050,
    "guardado com o sinal E os centavos: − R$ 2.150,50");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAbertura WHERE CentroCustoId = ${CONVENCAO}`)) === 2, "2 linhas da Convenção: a devolvida e a nova");
  r = await aberturas(paulo);
  ok(r.body.paraConferir.map((x) => x.nome).join() === "Central E2E,Convenção" && r.body.jaValem.map((x) => x.nome).join() === "Tesouro Geral,Presidente,Vila Nova E2E",
    "o conselheiro: 2 para conferir e 3 que já valem", r.body);
  ok(r.body.jaValem[0].detalhe === `confirmado em ${dm(hoje)} (2 de 3)` && r.body.jaValem[0].arquivo === "extrato da Cora de 31-12-2026.pdf", "o que já vale: quando e o comprovante");

  console.log("== o comprovante ==");
  r = await GET(HC, "comprovante", geral, { id: ID_TES });
  ok(r.status === 200 && r.body.url === `https://blob.e2e/documentos/${sTes.ComprovanteNome}?sas=teste` && r.body.arquivo === "extrato da Cora de 31-12-2026.pdf", "a Geral abre o comprovante", r.body);
  ok((await GET(HC, "comprovante", paulo, { id: ID_TES })).status === 200, "o conselheiro abre o comprovante");
  a = await GET(HC, "comprovante", area, { id: ID_TES });
  ok(a.status === 403 && igual(a, await GET(HC, "comprovante", area, { id: 999999 })), "a área: o mesmo 403, exista ou não");
  ok((await GET(HC, "comprovante", geral, { id: 999999 })).status === 404 && (await GET(HC, "comprovante", geral, { id: "abc" })).status === 404, "o que não existe: 404");

  console.log("== a área acompanha (Central e Vila Nova) ==");
  r = await aberturas(area);
  ok(r.status === 200 && r.body.nivel === "area" && JSON.stringify(r.body.lista.map((x) => [x.nome, x.noSistema, x.valor, x.etiqueta])) === JSON.stringify([
    ["Central E2E", `começou em ${dm(hoje)}`, 30000, "Conselho Fiscal: 0 de 3"], ["Vila Nova E2E", `começou em ${dm(hoje)}`, 245000, "Vale"]]),
  "a lista da área (as duas começaram hoje: pelo nome)", r.body.lista);
  ok(r.body.congregacoes.length === 2 && r.body.congregacoes.every((x) => typeof x.id === "number" && x.area === r.body.area) && typeof r.body.area === "string"
    && !("area" in r.body.lista[0]), "a área: o nome dela (o título) e as congregações do seletor", { area: r.body.area, c: r.body.congregacoes });
  ok(JSON.stringify(r.body.numeros) === JSON.stringify([
    { valor: "2 de 2", rotulo: "Já começaram no sistema", sub: "com o saldo de abertura lançado" },
    { valor: "1", rotulo: "No Conselho Fiscal", sub: "Central E2E: faltam 2 votos" },
    { valor: "0", rotulo: "Ainda não começaram", sub: "sem o saldo de abertura" }]), "os 3 números da área", r.body.numeros);
  r = await aberturas(local);
  ok(r.body.nivel === "area" && r.body.lista.length === 1 && r.body.lista[0].nome === "Vila Nova E2E", "a congregação vê só a dela");

  console.log("== o saldo de abertura no extrato de Vila Nova ==");
  r = await saldo(local);
  cg = r.body.congregacao;
  // o extrato vai do mais antigo ao mais novo: na produção nada de 2026 entra, então o saldo de abertura (01/01/2027) é a 1ª linha
  const pri = cg.linhas[0];
  ok(cg.linhas.length === 4 && pri.tipo === "abertura" && pri.dia === "01/01" && pri.titulo === "Saldo de abertura" && pri.detalhe === "conferido pelo Conselho Fiscal"
    && pri.valor === 245000 && cg.naGeral === 244000, "a 1ª linha é o saldo de abertura (01/01/2027); o saldo: R$ 2.440,00", cg.linhas);
  ok(cg.abertura && cg.abertura.situacao === "VALE" && cg.abertura.valor === 245000 && cg.abertura.arquivo === "planilha-2026-vila-nova.pdf" && cg.abertura.confirmacoes === 2
    && cg.abertura.lancadoEm === hoje && cg.abertura.valeEm === hoje && cg.abertura.etiqueta === "Vale" && cg.abertura.tom === "verde", "o cartão do saldo de abertura", cg.abertura);
  ok((await saldo(area, { congregacao: CENTRAL })).body.congregacao.linhas.every((x) => x.tipo !== "abertura"), "a Central (ainda no Conselho Fiscal): sem a linha");
  // o I4 do portão de 03/12: a tela do repasse mostra o MESMO saldo na Geral que a tela do saldo (com o saldo de abertura que vale)
  r = await GET(HR, "", local, { congregacaoId: VILA_NOVA });
  ok(r.status === 200 && r.body.naGeral === cg.naGeral && r.body.comEla === cg.comEla, "a tela do repasse: o mesmo saldo na Geral (com o saldo de abertura) e a mesma espécie",
    { repasse: [r.body.naGeral, r.body.comEla], saldo: [cg.naGeral, cg.comEla] });

  console.log("== as corridas ==");
  const [l1, l2] = await disparar([{ handler: "finCentrosCusto", acao: "lancar", token: TOK_GERAL, corpo: { centro: CC_BETA, valor: "300,00", sinal: "POSITIVO", comprovante: PDF } },
    { handler: "finCentrosCusto", acao: "lancar", token: TOK_GERAL, corpo: { centro: CC_BETA, valor: "310,00", sinal: "POSITIVO", comprovante: PDF } }]);
  ok([l1.status, l2.status].sort().join() === "201,409" && Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAbertura WHERE CentroCustoId = ${CC_BETA}`)) === 1,
    "dois lançamentos de Beta juntos: um vence, o outro 409", [l1, l2]);
  const ID_BETA = await saldoId(CC_BETA);
  ok((await votar(paulo, { id: ID_BETA, voto: "CONFIRMA" })).status === 200, "Paulo confirma Beta");
  const [v1, v2] = await disparar([{ handler: "finCentrosCusto", acao: "votar", token: TOK_CF(CF_ANA), corpo: { id: ID_BETA, voto: "CONFIRMA" } },
    { handler: "finCentrosCusto", acao: "votar", token: TOK_CF(CF_SERGIO), corpo: { id: ID_BETA, voto: "CONFIRMA" } }]);
  ok([v1.status, v2.status].sort().join() === "200,409" && Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE CentroCustoId = ${CC_BETA} AND Tipo = 'ABERTURA'`)) === 1
    && Number(await escalar(`SELECT COUNT(*) FROM FinSaldosAberturaVotos WHERE SaldoAberturaId = ${ID_BETA}`)) === 2, "o 2º e o 3º voto juntos: um vale, o outro 409; um só movimento", [v1, v2]);

  console.log("== os números da Geral com os saldos de abertura ==");
  const valorBeta = Math.round(Number(await escalar(`SELECT Valor FROM FinSaldosAbertura WHERE SaldoAberturaId = ${ID_BETA}`)) * 100);
  r = await saldo(geral, { area: AREA_ALFA });
  ok(r.body.numeros[1].valor === 1800 + 245000 + valorBeta && r.body.numeros[2].valor === 4832000 + 16200 && r.body.numeros[0].valor === r.body.numeros[1].valor + r.body.numeros[2].valor,
    "das congregações + Vila Nova e Beta; da Geral + o Tesouro (a Convenção no Conselho e o Presidente zero não mudam)", r.body.numeros);

  console.log("== o saldo NEGATIVO com centavos vale inteiro (o C1 do portão de 10/12/2026): a Convenção (− R$ 2.150,50) e a Central (− R$ 0,50) ==");
  // a Central (R$ 300,00, ainda no Conselho Fiscal) volta à Geral e é lançada de novo com − R$ 0,50
  ok((await votar(paulo, { id: ID_CENTRAL, voto: "DEVOLVE", motivo: "o saldo certo é negativo" })).body.situacao === "DEVOLVIDO", "Paulo devolve a Central");
  ok((await lancar(geral, { centro: CC_CENTRAL, valor: "0,50", sinal: "NEGATIVO", comprovante: arq("planilha-2026-central.pdf") })).status === 201, "a Central lançada de novo: − R$ 0,50");
  const ID_CENTRAL2 = await saldoId(CC_CENTRAL);
  ok(Math.round(Number(await escalar(`SELECT Valor FROM FinSaldosAbertura WHERE SaldoAberturaId = ${ID_CENTRAL2}`)) * 100) === -50, "guardado − R$ 0,50 (antes: zero)");
  ok((await aberturas(paulo)).body.paraConferir.find((x) => x.id === ID_CENTRAL2).valor === -50, "o conselheiro vê − R$ 0,50");
  const ID_CONV2 = await saldoId(CONVENCAO);
  for (const id of [ID_CONV2, ID_CENTRAL2]) {
    ok((await votar(paulo, { id, voto: "CONFIRMA" })).status === 200 && (await votar(sergio, { id, voto: "CONFIRMA" })).body.situacao === "VALE", `o saldo ${id} vale (2 de 3)`);
  }
  const movimento = async (id) => Math.round(Number(await escalar(`SELECT m.Valor FROM FinSaldosAbertura s JOIN FinMovimentosCentro m ON m.MovimentoId = s.MovimentoId
    WHERE s.SaldoAberturaId = ${id} AND m.Tipo = 'ABERTURA'`)) * 100);
  ok((await movimento(ID_CONV2)) === -215050, "o movimento ABERTURA da Convenção no livro: − R$ 2.150,50", await movimento(ID_CONV2));
  ok((await movimento(ID_CENTRAL2)) === -50, "o movimento ABERTURA da Central no livro: − R$ 0,50", await movimento(ID_CENTRAL2));
  cg = (await saldo(geral, { congregacao: CENTRAL })).body.congregacao;
  ok(cg.abertura && cg.abertura.valor === -50 && cg.naGeral === 2800 - 50 && cg.linhas[0].tipo === "abertura" && cg.linhas[0].valor === -50,
    "o extrato da Central: a 1ª linha é o saldo de abertura (− R$ 0,50) e R$ 27,50 na Geral (o Pix de R$ 70,00 menos a parte da Geral, R$ 42,00, e R$ 0,50)", { abertura: cg.abertura, naGeral: cg.naGeral, linhas: cg.linhas });

  fim("e2e-209 (o saldo de cada congregação e os saldos de abertura)");
})().catch((e) => { console.error(e); process.exit(1); });
