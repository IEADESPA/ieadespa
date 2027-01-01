// e2e-321-busca-do-lancamento.js — a busca do alto acha o lançamento do Financeiro novo (issue #321, 01/01/2027), contra o SQL Server de verdade.
// Base: cenario-200, com as migrações do Financeiro aplicadas aqui de novo (idempotentes).
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-321-busca-do-lancamento.js
// Cobre:
// - as folhas lançadas pelas rotas em duas congregações e em dois meses, com o nome do cadastro, o digitado, a oferta sem nome e a marcada "mês posterior";
// - o achado pelo número do recibo ("70051" e "70.051"), pelo nome do cadastro e pelo digitado, com a congregação, o mês, o valor e a folha;
// - o que a busca devolve abre a folha certa: a planilha pedida com a congregação e o mês do achado traz a folha, com a mesma sessão;
// - cada nível só acha o que a planilha dele abre (a congregação, a área, a Geral, quem só vê; sem o Financeiro, nada), e o limite de 5 vale depois do
//   escopo; o lixo e a injeção não quebram, e a busca não grava nada.
// Dados de mentira. O relógio é fixo em 15/03/2027 (relogio.js).
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, PIN, API, path, LIXO, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const BUSCA = require(path.join(API, "BuscaGlobal/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const soVe = GERAL(TESOUREIRO_GERAL, ["financeiro_ver"]);
const vila = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const [ANA, BRUNO] = [[7932101, "Anabela Teste Busca"], [7932102, "Bruno Teste Busca"]];

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora);
const buscar = async (token, termo) => { const r = await GET(BUSCA, "", token, { q: termo }); return { status: r.status, todos: r.body, novos: Array.isArray(r.body) ? r.body.filter((x) => x.folha) : [] }; };
const folhas = (r) => r.novos.map((x) => x.folha).join();
const dizimo = (folha, pessoa, valor, extra = {}) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa, ...extra });
const retrato = async () => JSON.stringify(await um(`SELECT (SELECT COUNT(*) FROM FinLancamentos) l, (SELECT COUNT(*) FROM FinFolhas) f, (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM FinLancamentos) c`));

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237, 239]) await L.aplicarMigracao(n);
  const CENTRAL = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Central E2E'`));
  const VILA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`));
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA[0]}, N'${ANA[1]}', ${VILA}, 'ATIVO'), (${BRUNO[0]}, N'${BRUNO[1]}', ${CENTRAL}, 'ATIVO')`);
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: `${anterior.slice(0, 8)}01` })).status === 200, "chegaram os blocos");
  for (const [primeiraFolha, congregacaoId] of [[70051, VILA], [70101, CENTRAL]]) {
    await L.naLiderancaDe(TESOUREIRA_LOCAL, congregacaoId);
    r = await POST(HB, "entregar", geral, { primeiraFolha, congregacaoId, pessoa: { membroId: TESOUREIRA_LOCAL }, data: `${anterior.slice(0, 8)}02` });
    ok(r.status === 200, `o bloco da ${primeiraFolha} entregue`, r.body);
  }
  // Vila Nova: fevereiro (70.051 a 70.053) e março (70.054; a 70.055 marcada para abril). Central: seis de fevereiro, para o limite de 5
  const grava = async (congregacaoId, dia, linhas) => { const x = await POST(HL, "salvar", geral, { congregacaoId, dia, linhas }); ok(x.status === 200, `lançadas: ${linhas.map((l) => l.folha).join(", ")}`, x.body); };
  await grava(VILA, `${anterior.slice(0, 8)}05`, [dizimo(70051, { membroId: ANA[0] }, "320,00", { voluntaria: "30,00" }), dizimo(70052, { nome: "Visitante Digitado Busca" }, "1.080,50"),
    { folha: 70053, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma: "ESPECIE", valor: "37,50" }]);
  await grava(VILA, `${agora.slice(0, 8)}07`, [dizimo(70054, { membroId: ANA[0] }, "200,00"), { folha: 70055, referente: "MES_POSTERIOR" }]);
  await grava(CENTRAL, `${anterior.slice(0, 8)}06`, [70101, 70102, 70103, 70104, 70105, 70106].map((f) => dizimo(f, { membroId: BRUNO[0] }, "10,00")));
  const antes = await retrato();

  console.log("== pelo número do recibo ==");
  for (const termo of ["70051", "70.051", " 70.051 "]) {
    r = await buscar(vila, termo);
    ok(r.status === 200 && r.novos.length === 1 && JSON.stringify(r.novos[0]) === JSON.stringify({ tipo: "Lançamento", titulo: "Recibo nº 70.051",
      subtitulo: `${ANA[1]} · Vila Nova E2E · fevereiro de 2027 · R$ 320,00 + R$ 30,00`, aba: "financeiro", tela: "lancamentos", congregacaoId: VILA, mes: "2027-02", folha: 70051 }),
      `"${termo}": o recibo, quem deu, a congregação, o mês e o valor`, r.novos);
  }
  r = await buscar(vila, "70053");
  ok(r.novos.length === 1 && r.novos[0].subtitulo === "Vila Nova E2E · fevereiro de 2027 · R$ 37,50", "a oferta sem nome, pelo número", r.novos);
  r = await buscar(vila, "70055");
  ok(r.novos.length === 1 && r.novos[0].mes === "2027-03" && r.novos[0].subtitulo.endsWith("falta o nome e o valor"), "a marcada para abril abre em março, onde foi marcada", r.novos);
  for (const termo of ["70056", "7005", "70,051", "70.05", "99999999999999"]) ok((await buscar(geral, termo)).novos.length === 0, `"${termo}" não é recibo lançado: nada`);

  console.log("== pelo nome ==");
  r = await buscar(vila, "anabela teste");
  ok(folhas(r) === "70054,70051", "o nome do cadastro: os recibos da pessoa, o mais novo primeiro", r.novos);
  r = await buscar(vila, "Digitado Busca");
  ok(folhas(r) === "70052" && r.novos[0].subtitulo.includes("Visitante Digitado Busca") && r.novos[0].subtitulo.endsWith("R$ 1.080,50"), "o nome digitado no recibo", r.novos);

  console.log("== o achado abre a folha certa, e cada nível só acha o que a planilha dele abre ==");
  const abre = async (token, x) => { const p = await GET(HL, "", token, { congregacaoId: String(x.congregacaoId), mes: x.mes }); return p.status === 200 && p.body.linhas.some((l) => l.folha === x.folha); };
  const TODAS = [70051, 70052, 70053, 70054, 70055, 70101, 70106];
  for (const [nome, token, dela] of [["a congregação", vila, TODAS.slice(0, 5)], ["a outra congregação", central, [70101, 70106]], ["a área", area, TODAS], ["a Geral", geral, TODAS], ["quem só vê", soVe, TODAS]]) {
    const achadas = [];
    let abriu = true;
    for (const f of TODAS) for (const x of (await buscar(token, String(f))).novos) { achadas.push(x.folha); abriu = abriu && (await abre(token, x)); }
    ok(achadas.join() === dela.join() && abriu, `${nome}: acha ${dela.length} de ${TODAS.length}, e cada uma abre na planilha`, achadas);
  }
  r = await GET(HL, "", central, { congregacaoId: String(VILA), mes: "2027-02" });
  ok(r.status === 404 && (await buscar(central, "Anabela")).novos.length === 0, "pelo nome também: a Central não acha o que é de Vila Nova");
  ok((await buscar(geral, "Teste Busca")).novos.length === 5, "no máximo 5 por busca");
  r = await buscar(vila, "Teste Busca");
  ok(folhas(r) === "70054,70051", "o limite vale depois do escopo: as 6 da Central não escondem as de Vila Nova", r.novos);
  for (const [nome, permissoes] of [["só o cadastro", ["pessoas"]], ["só as despesas (o dirigente)", ["despesas"]], ["só os totais (o pastor de área)", ["financeiro_totais"]], ["o Conselho Fiscal", ["conselho_fiscal"]]]) {
    ok((await buscar(GERAL(TESOUREIRO_GERAL, permissoes), "70051")).novos.length === 0 && (await buscar(LIDER(TESOUREIRA_LOCAL, permissoes, ["Vila Nova E2E"]), "Anabela")).novos.length === 0, `${nome}: nenhum recibo`);
  }
  r = await buscar(PIN(ANA[0]), "70051");
  ok(r.status === 200 && r.todos.length === 0, "o membro: lista vazia, nem o recibo dele");
  ok((await GET(BUSCA, "", null, { q: "70051" })).status === 401, "sem entrar no sistema: 401");

  console.log("== o lixo ==");
  let ruim = null;
  for (const lixo of LIXO) { const x = await buscar(vila, lixo); if (![200, 400].includes(x.status) || x.novos.some((y) => y.congregacaoId !== VILA)) ruim = ruim || { lixo: String(lixo).slice(0, 40), x }; }
  ok(!ruim, `${LIXO.length} entradas ruins: 200 ou 400, nunca de outra congregação`, ruim);
  ok((await retrato()) === antes, "a busca não grava nada");
  fim("e2e-321 (a busca do lançamento)");
})().catch((e) => { ok(false, "o roteiro parou no meio", e.message); fim("e2e-321 (a busca do lançamento)"); });
