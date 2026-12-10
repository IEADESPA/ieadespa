// e2e-155-financeiro-lote.js — issue #155 (10/12/2026): o lote da gráfica de ponta a ponta contra o SQL Server de verdade, com o caso real da
// rodada 28 (aprovada sem mudança): o lote 2026 pedido da 60.001 à 70.000 (200 blocos); a gráfica fez da 60.001 à 65.000 e da 70.001 à 75.000.
// Cadastrar o lote → a chegada por faixas (os blocos 1.300 a 1.399 pulados não são criados; os 1.400 a 1.499, fora do pedido, são) → a entrega à
// congregação → o lançamento com a folha. Base: cenario-200m (a main com o Financeiro, 1ª leva), sem migração nova:
//   E2E_INSTANCIA=psc8 E2E_BANCO=<banco próprio> E2E_CS='Server=(localdb)\psc8;Database=<banco>;Integrated Security=true' BASE=cenario-200m bash rodar.sh roteiro e2e-155-financeiro-lote.js
// Cobre também a bateria de segurança das rotas novas (GET lotes e a chegada por faixas): sem sessão, cada nível (a área, a congregação, a Geral sem
// a permissão e quem só vê), o 403 igual para o lote que existe e o que não existe, o id torto, a injeção, o lixo em cada campo (nada gravado) e a
// corrida de duas chegadas iguais em processos separados (uma passa, a outra é recusada, nenhum bloco em dobro).
const { spawn } = require("child_process");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const VILA_NOVA = 2;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const soVer = GERAL(TESOUREIRO_GERAL, ["financeiro_ver"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const DIZIMISTA = 7155001;   // de mentira (a faixa 7.155.xxx não existe na base)
const CASO = [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }];

const TABELAS = ["FinLotesGrafica", "FinBlocos", "FinLivroBlocos", "FinFolhas", "FinLancamentos", "AuditLog"];
async function retratoFin() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const blocosEntre = (de, ate) => escalar(`SELECT COUNT(*) FROM FinBlocos WHERE Numero BETWEEN ${de} AND ${ate}`).then(Number);
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}

(async () => {
  const hoje = hojeBr();
  console.log(`== hoje (Belém): ${hoje} ==`);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinBlocos WHERE PrimeiraFolha <= 90000 AND UltimaFolha >= 60001`)) === 0, "a base não tem bloco nas folhas do caso real (60.001 a 90.000)");

  console.log("== 1. cadastrar o lote 2026 (o pedido: 60.001 a 70.000) ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 60001, totalFolhas: 10000 });
  ok(r.status === 201 && r.body.blocos === 200, "a Tesouraria Geral cadastra o lote 2026: 200 blocos", r.body);
  const loteId = r.body.loteId;
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 80000, totalFolhas: 50 });
  ok(r.status === 422 && r.body.mensagem === "A folha 80.000 não começa um bloco: é a 50ª folha do bloco 1.599. O bloco 1.600 começa na 80.001.", "o lote que não começa num bloco é recusado (o aviso da r28)", r.body);

  console.log("== a bateria de segurança das rotas novas ==");
  const outroLote = 999999;
  ok((await GET(HB, "lotes", null, {})).status === 401, "GET lotes sem sessão: 401");
  for (const [nome, tok] of [["a área", area], ["a congregação", local], ["a Geral sem financeiro", geralSemFinanceiro]]) {
    const a = await GET(HB, "lotes", tok, { id: loteId }), b = await GET(HB, "lotes", tok, { id: outroLote }), c = await GET(HB, "lotes", tok, {});
    ok(a.status === 403 && igual(a, b) && igual(a, c), `${nome}: 403 igual para o lote que existe, o que não existe e a lista`, [a, b]);
    const ch1 = await POST(HB, "chegada", tok, { loteId, faixas: CASO }), ch2 = await POST(HB, "chegada", tok, { loteId: outroLote, faixas: CASO });
    ok(ch1.status === 403 && igual(ch1, ch2), `${nome}: a chegada por faixas, 403 igual para o lote que existe e o que não existe`, [ch1, ch2]);
  }
  r = await GET(HB, "lotes", soVer, {});
  ok(r.status === 200 && r.body.lotes.some((l) => l.id === loteId), "quem só vê (financeiro_ver) lê os lotes", r.status);
  const antesSoVer = await retratoFin();
  const sv1 = await POST(HB, "chegada", soVer, { loteId, faixas: CASO }), sv2 = await POST(HB, "chegada", soVer, { loteId: outroLote, faixas: CASO });
  ok(sv1.status === 403 && igual(sv1, sv2) && (await retratoFin()) === antesSoVer, "quem só vê não marca a chegada (403 igual, nada gravado)", sv1);
  for (const id of ["abc", "1 OR 1=1", "-1", "0", "1.5", "99999999999", "'; DROP TABLE FinBlocos; --"]) {
    r = await GET(HB, "lotes", geral, { id });
    ok(r.status === 404 && r.body.mensagem === "Registro não encontrado.", `o id torto ${JSON.stringify(id)} é 404 (sem ir ao banco)`, r);
  }
  ok(igual(await GET(HB, "lotes", geral, { id: outroLote }), await GET(HB, "lotes", geral, { id: "abc" })), "o lote que não existe e o id torto: a mesma resposta");
  const antesLixo = await retratoFin();
  let quebras = 0;
  for (const campo of ["loteId", "faixas", "data"]) for (const lixo of LIXO) {
    // a data ausente (null, undefined ou vazia) vale hoje, como em todas as rotas dos blocos: não é lixo
    if (campo === "data" && (lixo === null || lixo === undefined || lixo === "")) continue;
    const corpo = { loteId, faixas: CASO, data: hoje };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    r = await POST(HB, "chegada", geral, corpo);
    if (![400, 404, 422].includes(r.status)) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), r.status); }
  }
  for (const faixas of [[{ primeiraFolha: "60001; DROP TABLE FinBlocos", ultimaFolha: 65000 }], [{ primeiraFolha: 60001 }], [CASO[0], CASO[0]], Array(11).fill(CASO[0]),
    [{ primeiraFolha: 1, ultimaFolha: 50050 }], [{ primeiraFolha: 65000, ultimaFolha: 60001 }], [{ primeiraFolha: 1e12, ultimaFolha: 1e12 + 49 }], "60001-65000", { 0: CASO[0] }]) {
    r = await POST(HB, "chegada", geral, { loteId, faixas, data: hoje });
    if (![400, 422].includes(r.status)) { quebras++; console.log("   faixas aceitas?", JSON.stringify(faixas).slice(0, 60), r.status); }
  }
  ok(quebras === 0 && (await retratoFin()) === antesLixo, "lixo e injeção em cada campo da chegada: recusados, nada gravado", quebras);
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 70000, ultimaFolha: 75000 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "A folha 70.000 não começa um bloco: é a 50ª folha do bloco 1.399. O bloco 1.400 começa na 70.001.", "a faixa da 70.000 é recusada com o texto da r28", r.body);
  r = await POST(HB, "chegada", geral, { loteId, faixas: CASO, data: "2099-01-01" });
  ok(r.status === 422, "a chegada depois de hoje é recusada", r.body);

  console.log("== 2. a chegada por faixas: o caso real (corrida de duas chegadas iguais) ==");
  const tok = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };
  const corrida = await disparar([1, 2].map(() => ({ handler: "finBlocos", acao: "chegada", token: tok, corpo: { loteId, faixas: CASO, data: hoje } })));
  const passou = corrida.filter((x) => x.status === 200), recusada = corrida.filter((x) => x.status === 422);
  ok(passou.length === 1 && recusada.length === 1 && /já tinha chegado|cruzam/.test(recusada[0].mensagem || ""), "duas chegadas iguais ao mesmo tempo: uma passa, a outra é recusada", corrida);
  ok(passou[0] && /^Chegaram 200 blocos da gráfica\. 100 blocos do pedido foram pulados: não foram criados\.$/.test(passou[0].mensagem || ""), "a mensagem da chegada com os pulados", passou[0]);
  ok(await blocosEntre(1200, 1299) === 100 && await blocosEntre(1300, 1399) === 0 && await blocosEntre(1400, 1499) === 100, "os blocos 1.200 a 1.299 e 1.400 a 1.499 existem; os 1.300 a 1.399 (pulados) não");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinBlocos WHERE LoteId = ${loteId} AND ChegouEm IS NOT NULL`)) === 200, "os 200 blocos do lote chegaram (nenhum em dobro)");
  const livro = await q(`SELECT Quantidade, Observacao FROM FinLivroBlocos WHERE LoteId = ${loteId} AND Tipo = 'CHEGADA'`);
  ok(livro.length === 1 && livro[0].Quantidade === 200 && livro[0].Observacao === "60.001 a 65.000 e 70.001 a 75.000", "o livro registra a chegada uma vez, com as faixas", livro);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Acao = 'FIN_LOTE_CHEGADA' AND RegistroId = ${loteId}`)) === 1, "a trilha registra a chegada uma vez");
  r = await GET(HB, "lotes", geral, {});
  const lote = r.body.lotes.find((l) => l.id === loteId);
  ok(lote && lote.pedidos === 200 && lote.criados === 200 && lote.esperando === 0 && lote.pulados === 100 && lote.menorFolha === 60001 && lote.maiorFolha === 75000 && lote.chegadas === 1,
    "a lista dos lotes: 200 pedidos, 200 criados, 100 pulados, da 60.001 à 75.000", lote);
  ok(r.body.proximaFolha === 75001, "o próximo lote começa na 75.001", r.body.proximaFolha);
  r = await GET(HB, "lotes", geral, { id: loteId });
  ok(r.status === 200 && JSON.stringify(r.body.ilhas) === JSON.stringify([{ primeiraFolha: 60001, ultimaFolha: 65000, chegou: true }, { primeiraFolha: 70001, ultimaFolha: 75000, chegou: true }])
    && r.body.trilha.map((x) => x.tipo).join(",") === "cadastro,chegada" && r.body.trilha[1].faixas === "60.001 a 65.000 e 70.001 a 75.000", "um lote: os trechos que existem e a trilha", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 422 && /cruzam o lote da série 2026|O bloco 1\.400 já existe/.test(r.body.mensagem), "um lote novo nas folhas que vieram fora do pedido é recusado", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 80001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 2027 da r27 (80.001 a 90.000) passa", r.body);
  const lote2027 = r.body.loteId;
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 80001, ultimaFolha: 80050 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "As folhas 80.001 a 80.050 cruzam o lote da série 2027: uma folha nunca repete de um lote para outro.", "a chegada nas folhas de outro lote é recusada", r.body);

  console.log("== 3. a entrega à congregação ==");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status === 200 && r.body.mensagem === "Bloco 1.400 entregue a Vila Nova E2E. Está no livro.", "o bloco 1.400 (fora do pedido) entregue a Vila Nova", r.body);
  const antesPulado = await retratoFin();
  r = await POST(HB, "entregar", geral, { primeiraFolha: 65001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status !== 200 && (await retratoFin()) === antesPulado, "o bloco 1.300 (pulado) não se entrega: não existe", r);

  console.log("== 4. o lançamento com a folha ==");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${DIZIMISTA}, N'Dizimista Teste Lote', ${VILA_NOVA}, 'ATIVO')`);
  const linha = (folha) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "PIX", valor: "150,00", pessoa: { membroId: DIZIMISTA } });
  // na produção, nada de 2026 se lança (a regra da virada); daqui em diante o roteiro roda como a HOMOLOGAÇÃO, onde o de 2026 vale até a virada
  if (hoje < "2027-01-01") {
    r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: hoje, linhas: [linha(70001)] });
    ok(r.status === 422 && /já está no saldo de abertura/.test(r.body.mensagem), "na produção, o lançamento de 2026 é recusado (a regra da virada)", r.body);
    L.comoHomologacao();
  }
  r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: hoje, linhas: [linha(70001)] });
  ok(r.status === 200, "Vila Nova lança o dízimo na folha 70.001 do bloco 1.400", r.body);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos WHERE Folha = 70001 AND CongregacaoId = ${VILA_NOVA} AND MembroId = ${DIZIMISTA}`)) === 1, "o lançamento está gravado com a folha 70.001");
  const antes66200 = await retratoFin();
  r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: hoje, linhas: [linha(66200)] });
  ok(r.status !== 200 && (await retratoFin()) === antes66200, "a folha 66.200 (de um bloco pulado) é recusada no lançamento: não existe", r);

  console.log("== 5. a gráfica manda os pulados depois: a chegada de novo no mesmo lote ==");
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 65001, ultimaFolha: 70000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 100 && r.body.pulados === 0 && r.body.mensagem === "Chegaram 100 blocos da gráfica.", "os 100 blocos pulados chegam depois e são criados", r.body);
  ok(await blocosEntre(1300, 1399) === 100, "os blocos 1.300 a 1.399 existem agora");
  r = await GET(HB, "lotes", geral, {});
  const depois = r.body.lotes.find((l) => l.id === loteId);
  ok(depois && depois.criados === 300 && depois.pulados === 0 && depois.chegadas === 2, "o lote 2026: 300 blocos, nenhum pulado, duas chegadas", depois);
  ok(r.body.lotes.find((l) => l.id === lote2027).esperando === 200, "o lote 2027 continua esperando a gráfica");
  fim();
})().catch((e) => { console.error(e); process.exit(2); });
