// e2e-339-saldo-anterior.js — FASE 10, Financeiro (módulo 2), issue #339 (31/12/2026): O SALDO ANTERIOR COMO ENTRADA COMUM em todo centro de custo (os 3
// do tesouro, os departamentos e o caixa de cada congregação), contra o SQL Server de verdade e na PRODUÇÃO (o banco sem "homolog" no nome). Base:
// cenario-200, com as migrações 207 a 219, a 235, a 236, a 237 e a 239 aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-339-saldo-anterior.js
// Cobre:
// - a 239: antes dela o banco recusa a categoria; duas vezes não muda nada; a volta anda sem saldo lançado e para (50239) com saldo lançado;
// - a entrada nos 5 centros, sem escrever de onde veio; o segundo não é travado (o livro devolve o que já há, para o aviso);
// - o dinheiro: soma no caixa, no repasse, no "É das congregações" e no "É da Geral"; o 60/40, o rateio, o relatório do mês, as folhas e o "Entrou em
//   janeiro" não mudam; o repasse mandado depois continua dividido só pelo que trouxe;
// - as recusas (valor vazio, zero ou negativo, dia de 2026, futuro, categoria, centro de outro conjunto, lixo) e quem não pode (a área, a congregação,
//   o Conselho Fiscal, sem permissão, sem sessão), sem gravar nada; o estorno (motivo, 428, uma vez só) e o comprovante;
// - o Conselho Fiscal confere as notas e fecha janeiro: depois nada entra nem se estorna; o contador: separado, fora das receitas e do diário.
// - o portão: a "Outra entrada" escrita "Saldo anterior" (nos 3 conjuntos) entra como saldo anterior, fora do "Entrou em janeiro" e da receita do
//   contador; a devolução de saldo não; o aviso olha o saldo antigo; o estorno que deixa negativo passa; quem só vê não recebe a linha estornável.
// Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const fs = require("fs");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;

// o armazém de mentira (no LocalDB o Blob não existe)
const st = require(path.join(API, "shared/storage.js"));
let subidas = 0;
const guardar = (prefixo) => async () => `${prefixo}-${Date.now()}-e2e${subidas++}`;
Object.assign(st, { salvarComprovanteCentro: guardar("ccm"), salvarNotaDespesa: guardar("dsn"), salvarComprovanteDespesa: guardar("dsc"), excluirDocumento: async () => true,
  urlDocumentoComSas: (nome) => `https://blob.e2e/documentos/${nome}?sas=teste` });

const rota = (nome) => require(path.join(API, nome, "index.js"));
const HB = rota("FinBlocos"), HL = rota("FinLancamentos"), HR = rota("FinRepasses"), HS = rota("FinSaldoCongregacoes"), HC = rota("FinCentrosCusto"),
  HF = rota("FinFechamento"), HT = rota("FinTesouro"), HRat = rota("FinRateio"), HK = rota("FinContador"), HM = rota("FinRelatorioMes");

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const ANA = 7900201, CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const PNG = { tipo: "image/png", nome: "extrato.png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==" };

let geral, soVe, semFator, local, area, semPermissao, conselheiro;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  soVe = GERAL(TESOUREIRO_GERAL, ["financeiro_ver"]);
  semFator = sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
  semPermissao = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
  conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const linha = (folha, tipo, forma, valor) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(tipo === "DIZIMO" ? { pessoa: { membroId: ANA } } : {}) });
const salvar = (dia, linhas) => POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia, linhas });
const centro = async (onde) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE ${onde}`));
const saldoDoCentro = async (id) => Math.round(Number(await escalar(`SELECT ISNULL(SUM(Valor), 0) FROM FinMovimentosCentro WHERE CentroCustoId = ${id}`)) * 100);
const caixa = async () => (await GET(HS, "", local, {})).body.congregacao.naGeral;
const numeros = async () => (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor);
const extrato = (token) => GET(HS, "", token, { congregacao: VILA_NOVA });
const marca = async (tabelas) => (await Promise.all(tabelas.map(async (t) => JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`))))).join("|");
const retrato = () => marca(["FinMovimentosCentro", "AuditLog"]);
// o que a entrada à mão nunca pode mexer: as folhas, os repasses e a divisão deles
const DIVISAO = ["FinLancamentos", "FinRepasses", "FinRateioRepasses"];
const janeiro = { mes: "2027-01" };
const relatorios = async () => JSON.stringify([(await GET(HM, "", local, janeiro)).body, (await GET(HM, "", geral, janeiro)).body, (await GET(HRat, "", geral, {})).body]);
const MIGRACAO = fs.readFileSync(path.join(API, "..", "sql", "migrations", "239_financeiro_saldo_anterior.sql"), "utf8");
const VOLTA = /\/\* VOLTA-239[^\n]*\n([\s\S]*?)VOLTA-239 \*\//.exec(MIGRACAO)[1];
const trava = () => escalar("SELECT definition FROM sys.check_constraints WHERE name = 'CK_FinMovimentosCentro_Entrada'");
const erroDe = async (texto) => { try { await q(texto); return null; } catch (e) { return e.message; } };

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 235, 236, 237]) await L.aplicarMigracao(n);
  irPara("2026-12-30T15:00:00Z", "30/12/2026: a migração 239, o bloco e o Conselho Fiscal");
  const TESOURO = await centro("Codigo = N'GERAL_TESOURO'"), CONVENCAO = await centro("Codigo = N'GERAL_CONVENCAO'"), PRESIDENTE = await centro("Codigo = N'GERAL_PRESIDENTE'");
  const VILA = await centro(`Tipo = 'CONGREGACAO' AND CongregacaoId = ${VILA_NOVA}`), CENTRAL_CC = await centro(`Tipo = 'CONGREGACAO' AND CongregacaoId = ${CENTRAL}`);
  const UMA = Number(await escalar(`SELECT cc.CentroCustoId FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId WHERE d.Sigla = N'UMADESPA' AND cc.CongregacaoId IS NULL AND cc.AreaId IS NULL`));
  ok([TESOURO, CONVENCAO, PRESIDENTE, VILA, CENTRAL_CC, UMA].every((x) => x > 0), "os centros do cenário");

  const antiga = await trava();
  const NO_BANCO = `INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Categoria, CriadoPor) VALUES (${UMA}, 'ENTRADA', 1, '2027-01-01', 'ANTERIOR', 1002)`;
  ok(!antiga.includes("ANTERIOR") && /CK_FinMovimentosCentro_Entrada/.test(await erroDe(NO_BANCO) || ""), "antes da 239, o banco recusa a categoria do saldo anterior");
  await L.aplicarMigracao(239);
  const nova = await trava();
  await L.aplicarMigracao(239);
  ok(nova.includes("ANTERIOR") && (await trava()) === nova, "a 239 duas vezes: a trava aceita o saldo anterior e a segunda não muda nada");
  ok((await erroDe(VOLTA)) === null && (await trava()) === antiga, "a volta B, sem nenhum saldo lançado: a trava volta a ser a de antes");
  await L.aplicarMigracao(239);
  ok((await trava()) === nova, "e a 239 entra de novo");
  ok(/CK_|CHECK/.test(await erroDe(NO_BANCO.replace("', 1, '", "', -1, '")) || ""), "o banco recusa o saldo anterior negativo");

  let r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2026-12-28" });
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" });
  ok(r.status === 200, "o bloco de Vila Nova", r.body);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Janeiro', ${VILA_NOVA}, 'ATIVO'),
    (${CF_ANA}, N'Lúcia Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_PAULO}, N'Paulo Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Fiscal E2E', ${CENTRAL}, 'ATIVO')`);
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  for (const [i, id] of [CF_ANA, CF_PAULO, CF_SERGIO].entries()) {
    await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${id}, 'FUNCAO', 'TITULAR_${i + 1}', '2025-01-01')`);
  }

  irPara("2027-01-05T15:00:00Z", "05/01/2027: a congregação lança, repassa e a Geral divide");
  r = await salvar("2027-01-03", [linha(70051, "DIZIMO", "ESPECIE", "100,00"), linha(70052, "OFERTA_CULTO", "ESPECIE", "50,00")]);
  ok(r.status === 200, "o dízimo e a oferta", r.body);
  r = await POST(HR, "mandar", local, { vaiLevar: "150,00", ultimo: false });
  const REP = r.body.id;
  r = await POST(HR, "aceitar", geral, { id: REP, entregue: "150,00" });
  ok(r.status === 200, "o repasse aceito", r.body);
  r = await POST(HRat, "ratear", geral, { repasses: [REP] });
  ok(r.status === 201 && (await caixa()) === 6000, "o rateio dos 60%; a congregação com os 40%, R$ 60,00", r.body);
  r = await POST(HC, "entrada", geral, { centro: UMA, dia: "2027-01-05", categoria: "OFERTA_CULTO", valor: "300,00" });
  ok(r.status === 201, "uma oferta de culto no departamento", r.body);

  irPara("2027-01-25T15:00:00Z", "25/01/2027: a Geral lança o saldo anterior nos 5 centros");
  const divisaoAntes = await marca(DIVISAO), relatoriosAntes = await relatorios(), numerosAntes = await numeros();
  const tesouroAntes = new Map();
  for (const id of [TESOURO, PRESIDENTE, CONVENCAO]) tesouroAntes.set(id, await saldoDoCentro(id));
  const saldo = (id, valor, resto = {}) => ({ centro: id, dia: "2027-01-25", categoria: "ANTERIOR", valor, ...resto });
  const CASOS = [["o Tesouro Geral", HT, TESOURO, "1.000,00", 100000], ["o Presidente", HT, PRESIDENTE, "200,00", 20000], ["a Convenção", HT, CONVENCAO, "50,00", 5000],
    ["o departamento", HC, UMA, "850,00", 85000], ["a congregação", HS, VILA, "500,00", 50000]];
  ok((await GET(HT, "livro", geral, { centro: TESOURO })).body.anterior === null && (await extrato(geral)).body.congregacao.centro.anterior === null, "antes: nenhum aviso de saldo anterior");
  const MOV = {};
  for (const [nome, h, id, valor, cent] of CASOS) {
    const antes = await saldoDoCentro(id);
    r = await POST(h, "entrada", geral, saldo(id, valor, id === VILA || id === TESOURO ? { comprovante: PNG } : {}));
    ok(r.status === 201 && (await saldoDoCentro(id)) === antes + cent, `${nome}: o saldo anterior entra, sem escrever de onde veio`, r.body);
    MOV[id] = r.body.id;
  }
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Acao = 'FIN_CENTRO_ENTRADA' AND RegistroId IN (${Object.values(MOV).join()})`)) === 5, "as 5 na auditoria");
  ok((await caixa()) === 56000 && (await GET(HR, "", local, {})).status === 200, "o caixa da congregação: R$ 60,00 + R$ 500,00");
  const depois = await numeros();
  ok(depois[0] === numerosAntes[0] + 260000 && depois[1] === numerosAntes[1] + 50000 && depois[2] === numerosAntes[2] + 125000,
    "a Geral: a conta geral + 2.600,00 (com os 850,00 do departamento); é das congregações + 500,00; é da Geral + 1.250,00", [numerosAntes, depois]);
  const e = (await extrato(geral)).body.congregacao, minha = (await GET(HS, "", local, {})).body.congregacao, daArea = (await extrato(area)).body.congregacao;
  const naLinha = (x) => x.linhas.find((l) => l.movimento && l.movimento.id === MOV[VILA]);
  ok(naLinha(e) && naLinha(e).titulo === "Saldo anterior" && naLinha(e).valor === 50000 && naLinha(e).movimento.estornavel === true && naLinha(e).movimento.arquivo
    && e.centro.id === VILA && e.centro.anterior.valor === 50000, "o extrato na Geral: a linha, o estornar, o comprovante e o aviso do que já há", e);
  ok([minha, daArea].every((x) => naLinha(x).valor === 50000 && !naLinha(x).movimento.estornavel && naLinha(x).movimento.arquivo === null && x.centro === undefined),
    "a congregação e a área veem a linha, sem o estornar, o comprovante nem o centro", [naLinha(minha), naLinha(daArea)]);
  ok((await marca(DIVISAO)) === divisaoAntes, "as folhas, os repasses e a divisão não mudaram no banco");
  ok((await relatorios()) === relatoriosAntes, "o relatório do mês (da congregação e da Geral) e o rateio: iguais aos de antes");
  const painel = (await GET(HC, "departamentos", geral, {})).body;
  ok(painel.numeros[1].valor === 30000 && painel.numeros[1].sub === "1 entrada, fora o saldo anterior" && painel.centros.find((x) => x.id === UMA).entrou === 30000
    && painel.centros.find((x) => x.id === UMA).saldo === 115000, "os departamentos: \"Entrou em janeiro\" só com a oferta; o saldo com tudo", painel.numeros);
  const oTesouro = (await GET(HT, "", geral, {})).body;
  ok(oTesouro.centros.find((x) => x.id === TESOURO).saldo === tesouroAntes.get(TESOURO) + 100000 && oTesouro.numeros[1].valor === 0,
    "o tesouro: o saldo com ele; \"entrou hoje pelo rateio\" sem ele", oTesouro.numeros);

  console.log("== o segundo não é travado; a outra entrada ==");
  ok((await GET(HC, "livro", geral, { centro: UMA })).body.anterior.valor === 85000 && (await GET(HT, "livro", geral, { centro: TESOURO })).body.anterior.dia === "2027-01-25", "o livro diz o que já há");
  r = await POST(HT, "entrada", geral, saldo(CONVENCAO, "10,00"));
  const SEGUNDO = r.body.id;
  ok(r.status === 201 && (await GET(HT, "livro", geral, { centro: CONVENCAO })).body.anterior.valor === 1000, "o segundo saldo anterior entra", r.body);
  r = await POST(HS, "entrada", geral, saldo(VILA, "25,00", { categoria: "OUTRA", descricao: "devolução da loja" }));
  const OUTRA = r.body.id;
  ok(r.status === 201 && (await caixa()) === 58500, "a outra entrada no caixa da congregação, com de onde veio", r.body);

  console.log("== o repasse de depois: a divisão só do que ele trouxe ==");
  ok((await salvar("2027-01-24", [linha(70053, "DIZIMO", "PIX", "400,00")])).status === 200, "R$ 400,00 de Pix");
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: false });
  const REP2 = r.body.id;
  r = await POST(HR, "aceitar", geral, { id: REP2, entregue: "0,00" });
  ok(r.status === 200 && (await caixa()) === 58500 + 16000, "aceito: a congregação fica com os 40% dos R$ 400,00 e o saldo anterior inteiro", r.body);
  const somaDosTres = async () => (await saldoDoCentro(TESOURO)) + (await saldoDoCentro(PRESIDENTE)) + (await saldoDoCentro(CONVENCAO));
  const tresAntes = await somaDosTres();
  r = await POST(HRat, "ratear", geral, { repasses: [REP2] });
  ok(r.status === 201 && (await somaDosTres()) === tresAntes + 24000, "o rateio leva aos 3 centros os 60% dos R$ 400,00, e só", r.body);

  console.log("== as recusas: nada gravado ==");
  let antes = await retrato();
  const recusas = [];
  for (const [nome, h, id] of CASOS) {
    for (const [oque, troca] of [["vazio", { valor: "" }], ["zero", { valor: "0,00" }], ["negativo", { valor: "-850,00" }], ["o dia 31/12/2026", { dia: "2026-12-31" }],
      ["amanhã", { dia: "2027-01-26" }], ["outra sem de onde veio", { categoria: "OUTRA" }], ["dízimo", { categoria: "DIZIMO" }], ["foto que não é foto", { comprovante: { tipo: "text/html", base64: "PGI+", nome: "x.html" } }]]) {
      const x = await POST(h, "entrada", geral, { ...saldo(id, "10,00"), ...troca });
      if (x.status !== 422) recusas.push([nome, oque, x.status, x.body]);
    }
  }
  for (const [h, id] of [[HT, VILA], [HT, UMA], [HC, TESOURO], [HC, VILA], [HS, TESOURO], [HS, UMA], [HS, 999999], [HT, 999999]]) {
    const x = await POST(h, "entrada", geral, saldo(id, "10,00"));
    if (x.status !== 422) recusas.push(["centro de outro conjunto", id, x.status, x.body]);
  }
  ok(recusas.length === 0, "vazio, zero, negativo, 2026, futuro, categoria, foto e centro de outro conjunto: 422", recusas);
  const quebras = [], eValor = (v) => v === 1.5 || (typeof v === "string" && /^\d+$/.test(v) && Number(v) > 0);
  for (const [h, id] of [[HT, TESOURO], [HS, VILA]]) for (const campo of ["centro", "dia", "categoria", "valor", "comprovante"]) for (const v of LIXO) {
    if (campo === "comprovante" && (v === null || v === undefined || v === "" || v === false || v === 0)) continue;   // sem foto: vale
    if (campo === "dia" && (v === null || v === undefined || v === "")) continue;   // sem dia: hoje
    if (campo === "valor" && eValor(v)) continue;   // um número positivo é um valor
    const corpo = { ...saldo(id, "10,00"), [campo]: v };
    if (v === undefined) delete corpo[campo];
    const x = await POST(h, "entrada", geral, corpo);
    if (x.status !== 422 || /SELECT |mssql|node_modules/i.test(JSON.stringify(x.body))) quebras.push([campo, JSON.stringify(v === undefined ? "sem" : v).slice(0, 40), x.status, x.body]);
  }
  for (const v of LIXO) for (const h of [HT, HS]) {
    const a = await POST(h, "estornar", geral, { movimento: v, motivo: "teste de lixo" }), b = await GET(h, "comprovante-movimento", geral, { id: v });
    if (a.status !== 404 || b.status !== 404) quebras.push(["movimento", JSON.stringify(v === undefined ? "sem" : v).slice(0, 40), a.status, b.status]);
  }
  ok(quebras.length === 0, "lixo e injeção em cada campo: recusa limpa", quebras.slice(0, 6));
  ok((await retrato()) === antes, "nenhuma recusa gravou nada");

  console.log("== quem não pode ==");
  antes = await retrato();
  const furos = [];
  for (const [quem, token, espera] of [["a área", area, 403], ["a congregação", local, 403], ["o Conselho Fiscal", conselheiro(CF_ANA), 403], ["sem a permissão", semPermissao, 403], ["sem sessão", undefined, 401]]) {
    for (const [nome, h, id] of CASOS) for (const centroId of [id, 999999]) {
      const x = await POST(h, "entrada", token, saldo(centroId, "10,00"));
      if (x.status !== espera) furos.push([quem, nome, "entrada", x.status]);
    }
    for (const h of [HT, HS]) for (const mov of [MOV[VILA], MOV[TESOURO], 999999]) {
      const x = await POST(h, "estornar", token, { movimento: mov, motivo: "não posso" });
      if (x.status !== espera) furos.push([quem, "estornar", x.status]);
    }
    for (const mov of [MOV[VILA], 999999]) {
      const x = await GET(HS, "comprovante-movimento", token, { id: mov });
      if (x.status !== espera) furos.push([quem, "comprovante", x.status]);
    }
  }
  ok(furos.length === 0, "a área, a congregação, o Conselho Fiscal, sem permissão e sem sessão: 403 (ou 401) igual, exista ou não", furos.slice(0, 6));
  ok((await retrato()) === antes, "e nada foi gravado");

  console.log("== o comprovante e o estorno ==");
  ok(/^https:\/\/blob\.e2e\/documentos\/ccm-/.test((await GET(HS, "comprovante-movimento", geral, { id: MOV[VILA] })).body.url || ""), "a Geral abre o comprovante da congregação");
  ok((await GET(HS, "comprovante-movimento", geral, { id: MOV[TESOURO] })).status === 404 && (await GET(HT, "comprovante-movimento", geral, { id: MOV[VILA] })).status === 404
    && (await POST(HS, "estornar", geral, { movimento: MOV[TESOURO], motivo: "não é daqui" })).status === 404, "um conjunto não abre nem estorna o do outro: 404");
  ok((await POST(HS, "estornar", semFator, { movimento: OUTRA, motivo: "lançada errada" })).status === 428, "sem a confirmação recente: 428");
  ok((await POST(HS, "estornar", geral, { movimento: OUTRA, motivo: "" })).status === 422, "sem o motivo: 422");
  const cx = await caixa();
  r = await POST(HS, "estornar", geral, { movimento: OUTRA, motivo: "era de outra congregação" });
  ok(r.status === 201 && (await caixa()) === cx - 2500, "estornada: o caixa volta", r.body);
  ok((await POST(HS, "estornar", geral, { movimento: OUTRA, motivo: "de novo" })).status === 409, "a segunda vez: 409");
  r = await POST(HT, "estornar", geral, { movimento: SEGUNDO, motivo: "lançado duas vezes" });
  ok(r.status === 201 && (await GET(HT, "livro", geral, { centro: CONVENCAO })).body.anterior.valor === 5000, "o segundo da Convenção estornado: o aviso volta ao primeiro", r.body);
  ok(/50239|já há saldo anterior/.test(await erroDe(VOLTA) || "") && (await trava()) === nova, "a volta B com saldo anterior lançado: para sem mexer em nada");

  console.log("== o portão: a outra entrada escrita saldo anterior; o saldo antigo; o estorno negativo; quem só vê ==");
  const noDepto = async () => (await GET(HC, "departamentos", geral, {})).body;
  const entrouAntes = (await noDepto()).numeros[1].valor;   // o contador só soma o mês fechado: as contas dele estão no fim
  for (const [nome, h, id, descricao, valor, cent, fica] of [["o tesouro", HT, TESOURO, "Saldo de 2026", "100,00", 10000, "Saldo de 2026"],
    ["o departamento", HC, UMA, "  SÁLDO   anterior ", "40,00", 4000, null], ["a congregação", HS, VILA, "o saldo do ano anterior", "60,00", 6000, "o saldo do ano anterior"]]) {
    r = await POST(h, "entrada", geral, saldo(id, valor, { categoria: "OUTRA", descricao }));
    const g = await um(`SELECT Tipo, Categoria, Descricao, Valor FROM FinMovimentosCentro WHERE MovimentoId = ${Number(r.body.id)}`);
    ok(r.status === 201 && g.Tipo === "ENTRADA" && g.Categoria === "ANTERIOR" && g.Descricao === fica && Math.round(Number(g.Valor) * 100) === cent, `${nome}: "Outra entrada" escrita "${descricao}" grava como saldo anterior`, [r.body, g]);
  }
  ok((await noDepto()).numeros[1].valor === entrouAntes, "\"Entrou em janeiro\" não muda");
  r = await POST(HC, "entrada", geral, saldo(UMA, "1,00", { categoria: "OUTRA", descricao: "devolução de saldo da loja" }));
  ok(r.status === 201 && (await noDepto()).numeros[1].valor === entrouAntes + 100, "a devolução de saldo continua outra entrada: conta no \"Entrou em janeiro\"", r.body);
  ok((await POST(HC, "estornar", geral, { movimento: r.body.id, motivo: "só para a prova" })).status === 201, "e se estorna");
  // o saldo antigo (o movimento ABERTURA), gravado direto: o aviso olha, e o estornado não conta
  await q(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor) VALUES (${CENTRAL_CC}, 'ABERTURA', -380, '2027-01-01', N'Saldo de abertura (31/12/2026)', 1002)`);
  const antigo = Number(await escalar(`SELECT MAX(MovimentoId) FROM FinMovimentosCentro WHERE CentroCustoId = ${CENTRAL_CC} AND Tipo = 'ABERTURA'`));
  const avisoDaCentral = async () => (await GET(HS, "", geral, { congregacao: CENTRAL })).body.congregacao.centro.anterior;
  ok(JSON.stringify(await avisoDaCentral()) === JSON.stringify({ dia: "2027-01-01", valor: -38000 }), "o aviso olha também o saldo antigo", await avisoDaCentral());
  await q(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, EstornoDeId, CriadoPor) VALUES (${CENTRAL_CC}, 'ESTORNO', 380, '2027-01-25', N'teste', ${antigo}, 1002)`);
  ok((await avisoDaCentral()) === null, "estornado, o saldo antigo não avisa");
  await q(`DELETE FROM FinMovimentosCentro WHERE EstornoDeId = ${antigo}; DELETE FROM FinMovimentosCentro WHERE MovimentoId = ${antigo}`);
  // o estorno que deixa o centro no vermelho: a tela avisa, o servidor não trava
  const noPresidente = await saldoDoCentro(PRESIDENTE);
  r = await POST(HT, "saida", geral, { centro: PRESIDENTE, dia: "2027-01-25", valor: (noPresidente / 100).toFixed(2).replace(".", ","), descricao: "a prova do estorno", comprovante: PNG });
  const PAGO = r.body.id;
  ok(r.status === 201 && (await saldoDoCentro(PRESIDENTE)) === 0, "o Presidente gasta tudo o que tinha", r.body);
  r = await POST(HT, "estornar", geral, { movimento: MOV[PRESIDENTE], motivo: "valor errado" });
  ok(r.status === 201 && (await saldoDoCentro(PRESIDENTE)) === -20000, "o estorno do saldo anterior passa e o centro fica em − R$ 200,00", r.body);
  ok((await POST(HT, "estornar", geral, { movimento: PAGO, motivo: "só para a prova" })).status === 201, "a saída da prova estornada");
  r = await POST(HT, "entrada", geral, saldo(PRESIDENTE, "200,00"));
  ok(r.status === 201 && (await saldoDoCentro(PRESIDENTE)) === noPresidente, "lançado de novo: o centro volta ao que tinha", r.body);
  // quem só vê, o Conselho Fiscal e a Geral
  const estornaveis = async (token) => [(await GET(HT, "livro", token, { centro: TESOURO })).body, (await GET(HC, "livro", token, { centro: UMA })).body]
    .map((x) => x.linhas.filter((l) => l.estornavel).length);
  const daGeral = await estornaveis(geral);
  ok(daGeral.every((x) => x > 0) && (await estornaveis(soVe)).join() === "0,0" && (await estornaveis(conselheiro(CF_ANA))).join() === "0,0", "os livros: estornável só para a Geral que lança", daGeral);
  const xVe = (await extrato(soVe)).body.congregacao, xGeral = (await extrato(geral)).body.congregacao, estornaNoExtrato = (x) => x.linhas.filter((l) => l.movimento && l.movimento.estornavel).length;
  ok(estornaNoExtrato(xGeral) > 0 && estornaNoExtrato(xVe) === 0 && xVe.linhas.length === xGeral.linhas.length, "o extrato da congregação: quem só vê recebe as mesmas linhas, nenhuma estornável", xVe);

  irPara("2027-02-03T15:00:00Z", "03/02/2027: o Conselho Fiscal confere e fecha janeiro");
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true });
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "0,00" });
  ok(r.status === 200, "o último repasse aceito", r.body);
  const rel = (await GET(HM, "", local, janeiro)).body;
  ok(rel.dinheiro && rel.dinheiro.arrecadado === 55000 && rel.dinheiro.parteGeral === 33000, "o relatório de janeiro: arrecadado R$ 550,00 e 60% deles, sem o saldo anterior", rel.dinheiro);
  const notas = (await GET(HF, "", conselheiro(CF_ANA), janeiro)).body.notas;
  const doSaldo = notas.find((n) => n.id === `M${MOV[VILA]}`);
  ok(doSaldo && /saldo anterior/i.test(JSON.stringify(doSaldo)) && /Vila Nova/.test(JSON.stringify(doSaldo)), "a nota do saldo da congregação, com o nome dela", doSaldo);
  ok((await GET(HF, "comprovante", conselheiro(CF_ANA), { id: `M${MOV[VILA]}` })).status === 200, "o Conselho Fiscal abre o comprovante dela");
  for (const n of notas.filter((x) => x.possoConferir)) {
    const a = await POST(HF, "conferir", conselheiro(CF_ANA), { nota: n.id, voto: "CONFERE" }), b = await POST(HF, "conferir", conselheiro(CF_PAULO), { nota: n.id, voto: "CONFERE" });
    if (a.status >= 300 || b.status >= 300) ok(false, `a nota ${n.id} conferida por 2`, [a.body, b.body]);
  }
  r = await POST(HS, "estornar", geral, { movimento: MOV[VILA], motivo: "depois de conferida" });
  ok(r.status === 409 && /travada/.test(r.body.mensagem), "a nota conferida não se estorna", r.body);
  for (const id of [CF_ANA, CF_PAULO]) r = await POST(HF, "votar", conselheiro(id), { mes: "2027-01", voto: "FECHAR" });
  ok(r.status < 300 && Number(await escalar("SELECT COUNT(*) FROM FinMesesFechamento WHERE Mes = '2027-01-01' AND FechadoEm IS NOT NULL")) === 1, "janeiro fechado", r.body);
  antes = await retrato();
  for (const [nome, h, id] of CASOS) {
    r = await POST(h, "entrada", geral, saldo(id, "10,00"));
    ok(r.status === 409 && /já foi fechado/.test(r.body.mensagem), `${nome}: janeiro fechado não recebe nada`, r.body);
  }
  ok((await retrato()) === antes, "e nada foi gravado");

  console.log("== o contador ==");
  const pacote = (await GET(HK, "pacote", geral, { ano: "2027" })).body, res = pacote.resultado;
  ok(res.saldoAnterior === 280000, "o saldo anterior separado: os 5 e os 3 da outra entrada, já sem os estornados (R$ 2.800,00)", res);
  const daOutra = pacote.razao.flatMap((z) => z.linhas).filter((x) => x.tipo === "Saldo anterior" && [10000, 4000, 6000].includes(x.valor)).map((x) => x.valor).sort((a, b) => a - b);
  ok(daOutra.join() === "4000,6000,10000" && !pacote.diario.some((x) => /saldo de 2026|saldo do ano/i.test(x.historico)), "as 3 da outra entrada, com janeiro fechado: no razão como saldo anterior, fora do diário", daOutra);
  ok(res.totalReceitas === 55000 + 30000 && !JSON.stringify(res.receitas).includes("anterior"), "as receitas do ano: os recibos e a oferta do departamento, sem ele", res);
  ok(!pacote.diario.some((x) => /saldo anterior/i.test(`${x.tipo} ${x.historico}`)), "o livro diário não o traz");
  ok(JSON.stringify(pacote.razao).includes("Saldo anterior") && pacote.balancetes[0].resultado.saldoAnterior === 280000, "o razão e o balancete de janeiro trazem");
  fim("e2e-339 (o saldo anterior como entrada comum)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-339 (o saldo anterior como entrada comum)"); });
