// e2e-338-centro-zerado.js — FASE 10, Financeiro (módulo 2), 30/12/2026: a tela "Saldos de abertura" saiu do sistema (decisão dele: sem saldo, o centro
// começa zerado). A prova de que NADA depende dela, com todos os centros em zero e nenhuma linha em FinSaldosAbertura do começo ao fim: a congregação
// lança e manda o repasse; a Geral aceita e rateia; o tesouro, o departamento e a congregação pagam; o Conselho Fiscal fecha janeiro. Na PRODUÇÃO (o banco
// sem "homolog" no nome). Base: cenario-200, com as migrações 207 a 219, a 235, a 236 e a 237 aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-338-centro-zerado.js
// No meio, onde a Tesouraria Geral já consegue (e onde ainda não) lançar uma entrada comum com o motivo "Saldo anterior". Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { q, escalar, ok, fim, GET, POST, chamar, GERAL, LIDER, API, path, hojeBr } = L;

// o armazém de mentira (no LocalDB o Blob não existe)
const st = require(path.join(API, "shared/storage.js"));
let subidas = 0;
const guardar = (prefixo) => async () => `${prefixo}-${Date.now()}-e2e${subidas++}`;
Object.assign(st, { salvarComprovanteCentro: guardar("ccm"), salvarNotaDespesa: guardar("dsn"), salvarComprovanteDespesa: guardar("dsc"), excluirDocumento: async () => true,
  urlDocumentoComSas: (nome) => `https://blob.e2e/documentos/${nome}?sas=teste` });

const rota = (nome) => require(path.join(API, nome, "index.js"));
const HB = rota("FinBlocos"), HL = rota("FinLancamentos"), HR = rota("FinRepasses"), HS = rota("FinSaldoCongregacoes"), HC = rota("FinCentrosCusto"), HD = rota("FinDespesas"),
  HF = rota("FinFechamento"), HT = rota("FinTesouro"), HRat = rota("FinRateio"), HK = rota("FinContador");

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const ANA = 7900201, CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const PNG = { tipo: "image/png", nome: "nota.png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==" };

let geral, local, conselheiro;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]);
  conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const linha = (folha, tipo, forma, valor) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(tipo === "DIZIMO" ? { pessoa: { membroId: ANA } } : {}) });
const salvar = (dia, linhas) => POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia, linhas });
const nenhumSaldo = async (rotulo) => ok(Number(await escalar("SELECT COUNT(*) FROM FinSaldosAbertura")) === 0
  && Number(await escalar("SELECT COUNT(*) FROM FinMovimentosCentro WHERE Tipo = 'ABERTURA'")) === 0, `${rotulo}: nenhum saldo de abertura no banco`);
const centro = async (onde) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE ${onde}`));
const saldoDoCentro = async (id) => Number(await escalar(`SELECT ISNULL(SUM(Valor), 0) FROM FinMovimentosCentro WHERE CentroCustoId = ${id}`));

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await L.aplicarMigracao(n);

  irPara("2026-12-30T15:00:00Z", "30/12/2026: o bloco entregue e o Conselho Fiscal");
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
  const TESOURO = await centro("Codigo = N'GERAL_TESOURO'"), CONVENCAO = await centro("Codigo = N'GERAL_CONVENCAO'"), PRESIDENTE = await centro("Codigo = N'GERAL_PRESIDENTE'");
  const VILA = await centro(`Tipo = 'CONGREGACAO' AND CongregacaoId = ${VILA_NOVA}`);
  const UMA = Number(await escalar(`SELECT cc.CentroCustoId FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId WHERE d.Sigla = N'UMADESPA' AND cc.CongregacaoId IS NULL AND cc.AreaId IS NULL`));

  irPara("2027-01-05T15:00:00Z", "05/01/2027: todos os centros começam em zero");
  await nenhumSaldo("no começo");
  ok(Number(await escalar("SELECT COUNT(*) FROM FinMovimentosCentro")) === 0, "nenhum movimento em nenhum centro");
  for (const [nome, h, token, acao, busca] of [["a congregação", HS, local, "", {}], ["a Geral, a lista das congregações", HS, geral, "", {}], ["o tesouro", HT, geral, "", {}],
    ["os departamentos", HC, geral, "departamentos", {}], ["o livro de um departamento", HC, geral, "livro", { centro: UMA }], ["o livro do Tesouro Geral", HT, geral, "livro", { centro: TESOURO }],
    ["o rateio", HRat, geral, "", {}], ["os repasses", HR, geral, "area", {}], ["os lançamentos", HL, geral, "area", {}]]) {
    const x = await GET(h, acao, token, busca);
    ok(x.status === 200, `com tudo zerado, abre: ${nome}`, x.body);
  }
  ok((await GET(HS, "", local, {})).body.congregacao.naGeral === 0, "o caixa da congregação: R$ 0,00");

  r = await salvar("2027-01-03", [linha(70051, "DIZIMO", "ESPECIE", "100,00"), linha(70052, "OFERTA_CULTO", "ESPECIE", "50,00")]);
  ok(r.status === 200, "LANÇAR: a congregação lança o dízimo e a oferta", r.body);
  // a despesa fixa não espera caixa; a comum espera entrar dinheiro (a regra dele, que não muda)
  const tipo = async (nome) => Number(await escalar(`SELECT TipoId FROM FinDespesaTipos WHERE Nome = N'${nome}'`));
  const cadastrar = async (jeito, detalhe, valor) => {
    const x = await POST(HD, "cadastrar", local, { tipoId: await tipo("Luz"), detalhe, valor, dia: "2027-01-05", quemPaga: "GERAL", nota: PNG });
    const y = await POST(HD, "aceitar", geral, { id: x.body.id, jeito });
    ok(x.status === 201 && y.status === 200, `a despesa ${jeito.toLowerCase()} cadastrada e aceita com o caixa zerado`, [x.body, y.body]);
    return x.body.id;
  };
  const COMUM = await cadastrar("COMUM", "conta de janeiro", "40,00");
  const pagar = () => POST(HD, "pagar", geral, { id: COMUM, de: "CONTA_GERAL", comprovante: PNG });
  r = await pagar();
  ok(r.status === 409 && r.body.mensagem === "O caixa da congregação está zerado: a despesa comum espera entrar dinheiro.", "a comum com o caixa em zero: espera o primeiro dinheiro, sem falar em saldo de abertura", r.body);

  r = await POST(HR, "mandar", local, { vaiLevar: "150,00", ultimo: false });
  ok(r.status === 200, "REPASSAR: a congregação manda o repasse", r.body);
  const REP = r.body.id;
  r = await POST(HR, "aceitar", geral, { id: REP, entregue: "150,00" });
  ok(r.status === 200 && r.body.recibo === "2027-0001", "a Geral aceita e dá o recibo", r.body);
  ok((await GET(HS, "", local, {})).body.congregacao.naGeral === 6000, "o caixa da congregação: os 40% de R$ 150,00, R$ 60,00");
  r = await pagar();
  ok(r.status === 200 && (await GET(HS, "", local, {})).body.congregacao.naGeral === 2000, "PAGAR: a despesa comum da congregação sai do caixa dela (sobra R$ 20,00)", r.body);
  r = await POST(HT, "saida", geral, { centro: TESOURO, valor: "30,00", descricao: "material de limpeza", comprovante: PNG });
  ok(r.status === 201 && (await saldoDoCentro(TESOURO)) === -30, "PAGAR: o Tesouro Geral, ainda em zero, paga (fica R$ 30,00 negativo até o rateio)", r.body);
  r = await POST(HC, "saida", geral, { centro: UMA, valor: "10,00", descricao: "lanche do ensaio", comprovante: PNG });
  ok(r.status === 201 && (await saldoDoCentro(UMA)) === -10, "PAGAR: o departamento em zero paga", r.body);
  r = await POST(HRat, "ratear", geral, { repasses: [REP] });
  ok(r.status < 300, "RATEAR: os 60% da Geral entram nos 3 centros", r.body);
  ok(Math.round((await saldoDoCentro(TESOURO) + await saldoDoCentro(CONVENCAO) + await saldoDoCentro(PRESIDENTE)) * 100) === 9000 - 3000, "os 3 centros somam os R$ 90,00 menos o que o Tesouro pagou");

  irPara("2027-01-31T15:00:00Z", "31/01/2027: o último domingo");
  ok((await salvar("2027-01-31", [linha(70053, "DIZIMO", "PIX", "400,00")])).status === 200, "a congregação lança em 31/01");

  console.log("== a entrada comum \"Saldo anterior\": onde já dá e onde ainda não ==");
  const entradaDe = (id, dia) => ({ centro: id, dia, categoria: "OUTRA", valor: "500,00", descricao: "Saldo anterior" });
  r = await POST(HC, "entrada", geral, entradaDe(UMA, "2027-01-01"));
  ok(r.status === 201 && (await saldoDoCentro(UMA)) === 490, "o departamento: \"Outra entrada\", com o motivo \"Saldo anterior\", no dia 01/01 e sem foto: entra", r.body);
  ok((await POST(HC, "entrada", geral, entradaDe(UMA, "2026-12-31"))).body.mensagem === "O que é de 2026 não se lança aqui: lance a partir de 01/01/2027.", "com o dia 31/12/2026: a recusa, sem falar em saldo de abertura");
  for (const [nome, id] of [["o Tesouro Geral", TESOURO], ["a Convenção", CONVENCAO], ["a congregação", VILA]]) {
    const corpo = entradaDe(id, "2027-01-01");
    const noTesouro = await chamar(HT, { acao: "entrada", metodo: "POST", token: geral, corpo }), nosDeptos = await POST(HC, "entrada", geral, corpo);
    ok(noTesouro.status === 404 && nosDeptos.status >= 400, `${nome}: ainda não há entrada à mão (fica para a tarefa de janeiro)`, [noTesouro.status, nosDeptos.status, nosDeptos.body]);
  }

  irPara("2027-02-03T15:00:00Z", "03/02/2027: janeiro fecha");
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true });
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "0,00" });
  ok(r.status === 200 && /O relatório de janeiro fechou/.test(r.body.mensagem), "o último repasse aceito: o relatório de janeiro fecha", r.body);
  const notas = (await GET(HF, "", conselheiro(CF_ANA), { mes: "2027-01" })).body.notas.filter((n) => n.possoConferir).map((n) => n.id);
  ok(notas.length >= 5 && notas.includes(`D${COMUM}`), "as notas de janeiro: os repasses, a despesa, as saídas dos centros e a entrada do departamento", notas);
  for (const nota of notas) {
    const a = await POST(HF, "conferir", conselheiro(CF_ANA), { nota, voto: "CONFERE" }), b = await POST(HF, "conferir", conselheiro(CF_PAULO), { nota, voto: "CONFERE" });
    ok(a.status < 300 && b.status < 300, `a nota ${nota} conferida por 2`, [a.body, b.body]);
  }
  for (const id of [CF_ANA, CF_PAULO]) r = await POST(HF, "votar", conselheiro(id), { mes: "2027-01", voto: "FECHAR" });
  ok(r.status < 300 && Number(await escalar("SELECT COUNT(*) FROM FinMesesFechamento WHERE Mes = '2027-01-01' AND FechadoEm IS NOT NULL")) === 1, "FECHAR: o Conselho Fiscal fecha janeiro", r.body);
  await nenhumSaldo("no fim");

  const doContador = (await GET(HK, "pacote", geral, { ano: "2027" })).body.resultado;
  ok(JSON.stringify(doContador).includes("50000"), "no pacote do contador, o \"Saldo anterior\" conta hoje como entrada do ano (a tarefa de janeiro decide se separa)", doContador);
  r = await POST(HC, "entrada", geral, entradaDe(UMA, "2027-01-01"));
  ok(r.status === 409, "com janeiro fechado, a entrada com o dia 01/01 é recusada: tem de ser num mês aberto", r.body);
  fim("e2e-338 (o Financeiro inteiro com os centros zerados)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-338 (o Financeiro inteiro com os centros zerados)"); });
