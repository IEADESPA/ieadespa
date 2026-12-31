// e2e-155-financeiro-lote.js — issue #155 (10/12/2026): o lote da gráfica de ponta a ponta contra o SQL Server de verdade, com o caso real da
// rodada 28 (aprovada sem mudança): o lote 2026 pedido da 60.001 à 70.000 (200 blocos); a gráfica fez da 60.001 à 65.000 e da 70.001 à 75.000.
// Cadastrar o lote → a chegada por faixas (os blocos 1.300 a 1.399 pulados não são criados; os 1.400 a 1.499, fora do pedido, são) → a entrega à
// congregação → o lançamento com a folha. Base: cenario-200m (a main com o Financeiro, 1ª leva), sem migração nova:
//   E2E_INSTANCIA=psc8 E2E_BANCO=<banco próprio> E2E_CS='Server=(localdb)\psc8;Database=<banco>;Integrated Security=true' BASE=cenario-200m bash rodar.sh roteiro e2e-155-financeiro-lote.js
// Cobre também a bateria de segurança das rotas novas (GET lotes e a chegada por faixas): sem sessão, cada nível (a área, a congregação, a Geral sem
// a permissão e quem só vê), o 403 igual para o lote que existe e o que não existe, o id torto, a injeção, o lixo em cada campo (nada gravado) e a
// corrida de duas chegadas iguais em processos separados (uma passa, a outra é recusada, nenhum bloco em dobro).
// O portão de 11/12/2026 (m7 e a decisão dele, "travar e ter o desfazer"): o método errado nas gravações, a trava presa por outro processo (409),
// a trava do pedido (a data antes do cadastro, antes do pedido, acima do tanto pedido, longe do pedido, o bloco 0, o zero à esquerda), a chegada
// fora do pedido × o cadastro de um lote nas mesmas folhas (nos dois sentidos) e o desfazer da chegada (a porta, a recusa depois da entrega e da
// folha registrada, o desfazer certo com a auditoria e a trilha, a corrida com a entrega e o marcar de novo). A reconferência de 11/12/2026 (o I3):
// o pedido entregue em duas remessas, com um bloco entregue no meio: a 2ª remessa entra no mesmo lote (a nota (2) da r28), até o tanto pedido.
// O relógio é fixo (relogio.js, a issue #152), como nos outros roteiros do Financeiro: o roteiro anda em 15/03/2027, na produção, depois da virada
// (o m9 da reconferência de 11/12/2026: com o relógio de verdade, em dezembro de 2026 o lançamento de 2026 é recusado na produção).
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const { spawn } = require("child_process");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr, chamar } = L;

// "--segurar <ms>": o processo filho que segura a trava dos lotes da gráfica numa transação própria e desfaz (a trava presa por outro processo)
if (process.argv[2] === "--segurar") {
  const sql = require("mssql");
  (async () => {
    const pool = await sql.connect("x");
    const t = new sql.Transaction(pool);
    await t.begin();
    const r = await new sql.Request(t).query("DECLARE @r INT; EXEC @r = sp_getapplock @Resource = N'fin_lotes_grafica', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 0; SELECT @r AS r");
    console.log(`@@PRESA@@ ${r.recordset[0].r}`);
    await new Promise((res) => setTimeout(res, Number(process.argv[3] || 16000)));
    await t.rollback();
    console.log("@@SOLTA@@");
    L.shimEncerrar();
  })().catch((e) => { console.error(`ERRO ${e.message}`); process.exit(2); });
  return;
}
// "--segurar-livro <loteId> <ms>": o processo filho que segura a linha da chegada do lote no livro (uma mudança que ele desfaz no fim). O desfazer
// da chegada para nela DEPOIS de prender os blocos do lote: é o "no meio do desfazer" em que a entrega chega, sem depender da sorte da corrida
if (process.argv[2] === "--segurar-livro") {
  const sql = require("mssql");
  (async () => {
    const pool = await sql.connect("x");
    const t = new sql.Transaction(pool);
    await t.begin();
    const r = await new sql.Request(t).query(`UPDATE FinLivroBlocos SET Quantidade = Quantidade + 1 WHERE LoteId = ${Number(process.argv[3])} AND Tipo = 'CHEGADA'; SELECT @@ROWCOUNT AS n`);
    console.log(`@@PRESA@@ ${r.recordset[0].n}`);
    await new Promise((res) => setTimeout(res, Number(process.argv[4] || 14000)));
    await t.rollback();
    console.log("@@SOLTA@@");
    L.shimEncerrar();
  })().catch((e) => { console.error(`ERRO ${e.message}`); process.exit(2); });
  return;
}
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
// outro processo segura a trava dos lotes por `ms` (este mesmo arquivo, com "--segurar"); devolve o que ele disse
function segurarTrava(ms) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "--segurar", String(ms)], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
    p.on("exit", () => resolve(saida));
  });
}
// outro processo segura a linha da chegada do lote no livro por `ms`: `presa` quando ele pegou (o que ele disse), `fim` quando saiu
function segurarLivro(loteId, ms) {
  let disse = "", avisar;
  const presa = new Promise((res) => { avisar = res; });
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "--segurar-livro", String(loteId), String(ms)], { env: process.env });
  const ouvir = (d) => { disse += d; if (/@@PRESA@@|ERRO/.test(disse)) avisar(disse.trim()); };
  p.stdout.on("data", ouvir); p.stderr.on("data", ouvir);
  return { presa, fim: new Promise((res) => p.on("exit", () => { avisar(disse.trim()); res(disse.trim()); })) };
}
const dataBr = (d) => d.split("-").reverse().join("/");
const USADO = "a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada.";

(async () => {
  const hoje = hojeBr();
  console.log(`== hoje (Belém): ${hoje} ==`);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinBlocos WHERE PrimeiraFolha <= 112500 AND UltimaFolha >= 60001`)) === 0
    && Number(await escalar(`SELECT COUNT(*) FROM FinLotesGrafica WHERE PrimeiraFolha <= 112500 AND UltimaFolha >= 60001`)) === 0, "a base não tem bloco nem lote nas folhas do roteiro (60.001 a 112.500)");

  console.log("== 1. cadastrar o lote 2026 (o pedido: 60.001 a 70.000) ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 60001, totalFolhas: 10000 });
  ok(r.status === 201 && r.body.blocos === 200, "a Tesouraria Geral cadastra o lote 2026: 200 blocos", r.body);
  const loteId = r.body.loteId;
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 80000, totalFolhas: 50 });
  ok(r.status === 422 && r.body.mensagem === "A folha 80.000 não começa um bloco: é a 50ª folha do bloco 1.599. O bloco 1.600 começa na 80.001.", "o lote que não começa num bloco é recusado (o aviso da r28)", r.body);
  // m5 do portão: a folha 1 (o bloco 0, que não existe) e o zero à esquerda (engano de digitação)
  const antesCadastro = await retratoFin();
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 1, totalFolhas: 50 });
  ok(r.status === 422 && r.body.mensagem === "As folhas 1 a 50 seriam o bloco 0, que não existe: o bloco 1 começa na folha 51.", "o lote na folha 1 (o bloco 0) é recusado", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: "080001", totalFolhas: 50 });
  ok(r.status === 422 && r.body.mensagem === "Informe o número da primeira folha do lote." && (await retratoFin()) === antesCadastro, "o lote com zero à esquerda (\"080001\") é recusado; nada gravado", r.body);

  console.log("== a bateria de segurança das rotas novas ==");
  const outroLote = 999999;
  ok((await GET(HB, "lotes", null, {})).status === 401, "GET lotes sem sessão: 401");
  ok((await POST(HB, "desfazer-chegada", null, { loteId })).status === 401, "desfazer a chegada sem sessão: 401");
  for (const [nome, tok] of [["a área", area], ["a congregação", local], ["a Geral sem financeiro", geralSemFinanceiro]]) {
    const a = await GET(HB, "lotes", tok, { id: loteId }), b = await GET(HB, "lotes", tok, { id: outroLote }), c = await GET(HB, "lotes", tok, {});
    ok(a.status === 403 && igual(a, b) && igual(a, c), `${nome}: 403 igual para o lote que existe, o que não existe e a lista`, [a, b]);
    const ch1 = await POST(HB, "chegada", tok, { loteId, faixas: CASO }), ch2 = await POST(HB, "chegada", tok, { loteId: outroLote, faixas: CASO });
    ok(ch1.status === 403 && igual(ch1, ch2), `${nome}: a chegada por faixas, 403 igual para o lote que existe e o que não existe`, [ch1, ch2]);
    const d1 = await POST(HB, "desfazer-chegada", tok, { loteId }), d2 = await POST(HB, "desfazer-chegada", tok, { loteId: outroLote });
    ok(d1.status === 403 && igual(d1, d2), `${nome}: desfazer a chegada, 403 igual para o lote que existe e o que não existe`, [d1, d2]);
  }
  r = await GET(HB, "lotes", soVer, {});
  ok(r.status === 200 && r.body.lotes.some((l) => l.id === loteId), "quem só vê (financeiro_ver) lê os lotes", r.status);
  const antesSoVer = await retratoFin();
  const sv1 = await POST(HB, "chegada", soVer, { loteId, faixas: CASO }), sv2 = await POST(HB, "chegada", soVer, { loteId: outroLote, faixas: CASO });
  ok(sv1.status === 403 && igual(sv1, sv2) && (await retratoFin()) === antesSoVer, "quem só vê não marca a chegada (403 igual, nada gravado)", sv1);
  const sd1 = await POST(HB, "desfazer-chegada", soVer, { loteId }), sd2 = await POST(HB, "desfazer-chegada", soVer, { loteId: outroLote });
  ok(sd1.status === 403 && igual(sd1, sd2) && (await retratoFin()) === antesSoVer, "quem só vê não desfaz a chegada (403 igual, nada gravado)", sd1);
  // o método errado nas gravações: só o POST grava (HEAD, GET, PUT e DELETE dão 404, sem tocar em nada)
  let errados = 0;
  for (const metodo of ["HEAD", "GET", "PUT", "DELETE"]) for (const acao of ["lote", "chegada", "desfazer-chegada"]) {
    const x = await chamar(HB, { acao, metodo, token: geral, corpo: { loteId, faixas: CASO, serie: 2030, primeiraFolha: 300001, totalFolhas: 50 } });
    if (x.status !== 404) { errados++; console.log("   método errado aceito?", metodo, acao, x.status); }
  }
  ok(errados === 0 && (await retratoFin()) === antesSoVer, "o método errado (HEAD, GET, PUT, DELETE) no lote, na chegada e no desfazer: 404, nada gravado", errados);
  for (const id of ["abc", "1 OR 1=1", "-1", "0", "1.5", "99999999999", "'; DROP TABLE FinBlocos; --", null, [], {}]) {
    r = await POST(HB, "desfazer-chegada", geral, { loteId: id });
    if (r.status !== 404) ok(false, `desfazer com o lote torto ${JSON.stringify(id)}: esperado 404`, r);
  }
  ok(igual(await POST(HB, "desfazer-chegada", geral, { loteId: outroLote }), await POST(HB, "desfazer-chegada", geral, { loteId: "abc" })) && (await retratoFin()) === antesSoVer,
    "desfazer: o lote que não existe e o id torto (lixo, injeção) têm a mesma resposta, nada gravado");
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

  console.log("== a trava do pedido (decisão dele de 11/12/2026: travar e ter o desfazer), nada gravado ==");
  const antesTrava = await retratoFin();
  const recusa = async (corpo, mensagem, descricao) => {
    const x = await POST(HB, "chegada", geral, { loteId, data: hoje, ...corpo });
    ok(x.status === 422 && x.body.mensagem === mensagem, descricao, x.body);
  };
  await recusa({ faixas: CASO, data: "2000-01-01" }, `A chegada não pode ser antes do cadastro do lote (${dataBr(hoje)}).`, "a chegada antes do dia do cadastro do lote é recusada");
  await recusa({ faixas: [{ primeiraFolha: 59001, ultimaFolha: 65000 }] }, "A folha 59.001 vem antes do pedido do lote (60.001 a 70.000): confira as faixas.", "a faixa que começa antes do pedido é recusada");
  await recusa({ faixas: [{ primeiraFolha: 60001, ultimaFolha: 70050 }] }, "O pedido do lote foi de 200 blocos; com estas faixas, chegariam 201: confira as faixas.", "mais blocos do que o pedido é recusado");
  await recusa({ faixas: [{ primeiraFolha: 600001, ultimaFolha: 605000 }] },
    "As folhas 600.001 a 605.000 ficam longe do pedido do lote (60.001 a 70.000): fora dele, só vale o que continua logo depois, até a folha 80.000 (o tanto que a gráfica pulou).",
    "um zero a mais (a faixa longe do pedido) é recusado");
  await recusa({ faixas: [{ primeiraFolha: 1, ultimaFolha: 50 }] }, "As folhas 1 a 50 seriam o bloco 0, que não existe: o bloco 1 começa na folha 51.", "a faixa do bloco 0 é recusada");
  await recusa({ faixas: [{ primeiraFolha: "060001", ultimaFolha: "65000" }] }, "Confira os números da faixa: da folha e até a folha.", "a faixa com zero à esquerda é recusada");
  ok((await retratoFin()) === antesTrava, "nenhuma das recusas gravou nada");
  r = await POST(HB, "desfazer-chegada", geral, { loteId });
  ok(r.status === 422 && r.body.mensagem === "A chegada deste lote ainda não foi marcada: não há o que desfazer." && (await retratoFin()) === antesTrava, "desfazer antes da chegada: recusado, nada gravado", r.body);

  console.log("== a trava presa por outro processo: 409 depois de ~10 s, nada gravado ==");
  const segura = segurarTrava(26000);
  await new Promise((res) => setTimeout(res, 3500));
  let t0 = Date.now();
  r = await POST(HB, "chegada", geral, { loteId, faixas: CASO, data: hoje });
  const levouChegada = Date.now() - t0;
  t0 = Date.now();
  const rd = await POST(HB, "desfazer-chegada", geral, { loteId });
  const levouDesfazer = Date.now() - t0;
  const disse = (await segura).trim();
  ok(/@@PRESA@@ 0/.test(disse) && r.status === 409 && rd.status === 409 && levouChegada >= 9000 && levouDesfazer >= 9000 && (await retratoFin()) === antesTrava,
    "com a trava presa, a chegada e o desfazer: 409 depois de ~10 s, nada gravado", [r.status, levouChegada, rd.status, levouDesfazer, disse.slice(0, 80)]);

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
  ok(lote && lote.cadastro === hoje, "a lista dos lotes traz o dia do cadastro (em Belém): a tela não deixa a data da chegada vir antes dele", lote && lote.cadastro);
  ok(r.body.proximaFolha === 75001, "o próximo lote começa na 75.001", r.body.proximaFolha);
  // m1 do portão: o quadro do lote na lista dos blocos conta o pedido, o que chegou, o que espera e os pulados
  r = await GET(HB, undefined, geral, {});
  ok(JSON.stringify(r.body.resumo) === JSON.stringify({ tipo: "lote", lote: { id: loteId, serie: 2026, primeiraFolha: 60001, ultimaFolha: 70000, folhasPorBloco: 50, blocos: 200, folhas: 10000,
    folhasChegaram: 10000, blocosChegaram: 200, folhasFaltam: 0, pulados: 100 } }), "o quadro do lote: 200 blocos pedidos, 10.000 folhas chegaram, nenhuma falta, 100 pulados", r.body.resumo);
  r = await GET(HB, "lotes", geral, { id: loteId });
  ok(r.status === 200 && JSON.stringify(r.body.ilhas) === JSON.stringify([{ primeiraFolha: 60001, ultimaFolha: 65000, chegou: true }, { primeiraFolha: 70001, ultimaFolha: 75000, chegou: true }])
    && r.body.trilha.map((x) => x.tipo).join(",") === "cadastro,chegada" && r.body.trilha[1].faixas === "60.001 a 65.000 e 70.001 a 75.000", "um lote: os trechos que existem e a trilha", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 422 && r.body.mensagem === "As folhas 70.001 a 80.000 cruzam o lote da série 2026 (60.001 a 75.000).", "um lote novo nas folhas que vieram fora do pedido é recusado (a faixa de verdade do lote)", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 80001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 2027 da r27 (80.001 a 90.000) passa", r.body);
  const lote2027 = r.body.loteId;
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 80001, ultimaFolha: 80050 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "As folhas 80.001 a 80.050 cruzam o lote da série 2027: uma folha nunca repete de um lote para outro.", "a chegada nas folhas de outro lote é recusada", r.body);

  console.log("== 3. a entrega à congregação ==");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status === 200 && r.body.mensagem === "Bloco 70.001 a 70.050 entregue a Vila Nova E2E. Está no livro.", "o bloco 70.001 a 70.050 (fora do pedido) entregue a Vila Nova", r.body);
  const antesPulado = await retratoFin();
  r = await POST(HB, "entregar", geral, { primeiraFolha: 65001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status !== 200 && (await retratoFin()) === antesPulado, "o bloco 65.001 a 65.050 (pulado) não se entrega: não existe", r);

  console.log("== 4. o lançamento com a folha ==");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${DIZIMISTA}, N'Dizimista Teste Lote', ${VILA_NOVA}, 'ATIVO')`);
  const linha = (folha) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "PIX", valor: "150,00", pessoa: { membroId: DIZIMISTA } });
  r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: hoje, linhas: [linha(70001)] });
  ok(r.status === 200, "Vila Nova lança o dízimo na folha 70.001 do bloco 70.001 a 70.050", r.body);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos WHERE Folha = 70001 AND CongregacaoId = ${VILA_NOVA} AND MembroId = ${DIZIMISTA}`)) === 1, "o lançamento está gravado com a folha 70.001");
  const antes66200 = await retratoFin();
  r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: hoje, linhas: [linha(66200)] });
  ok(r.status !== 200 && (await retratoFin()) === antes66200, "a folha 66.200 (de um bloco pulado) é recusada no lançamento: não existe", r);

  console.log("== 5. no caso real, os pulados que viessem depois passariam do pedido (recusado); e o desfazer, recusado depois da entrega ==");
  const antes5 = await retratoFin();
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 65001, ultimaFolha: 70000 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "O pedido do lote foi de 200 blocos; com estas faixas, chegariam 300: confira as faixas.",
    "os 100 de fora já ocuparam o lugar dos pulados: os pulados que viessem depois levariam o lote a 300 blocos (o lote nunca passa do pedido)", r.body);
  r = await POST(HB, "desfazer-chegada", geral, { loteId });
  ok(r.status === 422 && r.body.mensagem === `O bloco 1.400 já foi entregue a Vila Nova E2E: ${USADO}`, "o desfazer do lote 2026 é recusado: o bloco 1.400 já foi entregue", r.body);
  ok((await retratoFin()) === antes5 && await blocosEntre(1300, 1399) === 0, "nada gravado; os blocos 1.300 a 1.399 continuam sem existir");

  console.log("== 6. o lote 2028: a chegada × o cadastro nas mesmas folhas, o desfazer e o marcar de novo ==");
  // o lote 2028 pede 100 blocos (100.001 a 105.000, os blocos 2.000 a 2.099); o 2029 já está cadastrado nas folhas 107.501 a 110.000
  r = await POST(HB, "lote", geral, { serie: 2028, primeiraFolha: 100001, totalFolhas: 5000 });
  ok(r.status === 201 && r.body.blocos === 100, "o lote 2028 (100.001 a 105.000) é cadastrado", r.body);
  const l28 = r.body.loteId;
  r = await POST(HB, "lote", geral, { serie: 2029, primeiraFolha: 107501, totalFolhas: 2500 });
  ok(r.status === 201, "o lote 2029 (107.501 a 110.000) é cadastrado", r.body);
  r = await POST(HB, "chegada", geral, { loteId: l28, faixas: [{ primeiraFolha: 100001, ultimaFolha: 102500 }, { primeiraFolha: 107501, ultimaFolha: 110000 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "As folhas 107.501 a 110.000 cruzam o lote da série 2029: uma folha nunca repete de um lote para outro.", "a chegada fora do pedido nas folhas de um lote já cadastrado é recusada (com a faixa inteira, como a tela)", r.body);
  // a gráfica fez a 1ª metade do pedido e, fora dele, a 106.251 à 107.500 (25 blocos): até a 107.500 (105.000 + os 50 blocos pulados), passa
  const VEIO28 = [{ primeiraFolha: 100001, ultimaFolha: 102500 }, { primeiraFolha: 106251, ultimaFolha: 107500 }];
  r = await POST(HB, "chegada", geral, { loteId: l28, faixas: VEIO28, data: hoje });
  ok(r.status === 200 && r.body.blocos === 75 && r.body.pulados === 50, "a chegada do lote 2028: 75 blocos, 50 pulados", r.body);
  // m2 do portão: o lote novo no vão entre o pedido e o que veio fora dele (105.001 a 106.250) cruza a faixa de verdade do 2028
  r = await POST(HB, "lote", geral, { serie: 2030, primeiraFolha: 105001, totalFolhas: 1250 });
  ok(r.status === 422 && r.body.mensagem === "As folhas 105.001 a 106.250 cruzam o lote da série 2028 (100.001 a 107.500).", "o lote novo no vão do 2028 é recusado (a faixa de verdade, como a tela)", r.body);
  r = await POST(HB, "chegada", geral, { loteId: l28, faixas: [{ primeiraFolha: 102501, ultimaFolha: 105000 }], data: hoje });
  ok(r.status === 422 && r.body.mensagem === "O pedido do lote foi de 100 blocos; com estas faixas, chegariam 125: confira as faixas.",
    "os pulados do 2028 que viessem depois passariam do pedido (os 25 de fora já ocuparam o lugar): recusados", r.body);
  const auditAntes = Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Acao = 'FIN_LOTE_CHEGADA_DESFEITA' AND RegistroId = ${l28}`));
  r = await POST(HB, "desfazer-chegada", geral, { loteId: l28 });
  ok(r.status === 200 && r.body.blocos === 100 && r.body.mensagem === "Chegada desfeita: os 100 blocos do lote 2028 voltaram a esperar a gráfica.", "o desfazer da chegada do lote 2028", r.body);
  const b28 = await um(`SELECT COUNT(*) AS n, MIN(Numero) AS de, MAX(Numero) AS ate, SUM(CASE WHEN ChegouEm IS NULL THEN 1 ELSE 0 END) AS esperando FROM FinBlocos WHERE LoteId = ${l28}`);
  ok(Number(b28.n) === 100 && Number(b28.de) === 2000 && Number(b28.ate) === 2099 && Number(b28.esperando) === 100 && await blocosEntre(2125, 2149) === 0,
    "os blocos do pedido (2.000 a 2.099) voltaram, todos esperando; os que vieram fora do pedido (2.125 a 2.149) saíram", b28);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLivroBlocos WHERE LoteId = ${l28} AND Tipo = 'CHEGADA'`)) === 0, "a linha da chegada saiu do livro");
  const aud = await q(`SELECT UsuarioId, DadosAntes, DadosDepois FROM AuditLog WHERE Acao = 'FIN_LOTE_CHEGADA_DESFEITA' AND RegistroId = ${l28}`);
  ok(aud.length === auditAntes + 1 && aud[0].UsuarioId === TESOUREIRO_GERAL && /100\.001 a 102\.500 e 106\.251 a 107\.500/.test(aud[0].DadosAntes || "") && /"blocosQueChegaram":75/.test(aud[0].DadosAntes || "")
    && /"esperando":100/.test(aud[0].DadosDepois || ""), "a auditoria guarda quem desfez e o que foi desfeito (as faixas, os blocos e o dia)", aud);
  r = await GET(HB, "lotes", geral, {});
  const d28 = r.body.lotes.find((l) => l.id === l28);
  ok(d28 && d28.criados === 0 && d28.esperando === 100 && d28.pulados === 0 && d28.chegadas === 0 && d28.menorFolha === 100001 && d28.maiorFolha === 105000, "o lote 2028 de volta: esperando a gráfica, como no cadastro", d28);
  r = await POST(HB, "desfazer-chegada", geral, { loteId: l28 });
  ok(r.status === 422 && r.body.mensagem === "A chegada deste lote ainda não foi marcada: não há o que desfazer.", "desfazer de novo: não há o que desfazer", r.body);
  r = await POST(HB, "chegada", geral, { loteId: l28, faixas: [{ primeiraFolha: 100001, ultimaFolha: 105000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 100 && r.body.pulados === 0 && r.body.mensagem === "Chegaram 100 blocos da gráfica.", "marcar de novo, com todas as faixas: os 100 blocos chegam", r.body);
  // o m8 da reconferência: o desfazer tira a linha da chegada do livro, e a trilha do lote mostra quem desfez e as faixas que saíram (da auditoria)
  r = await GET(HB, "lotes", geral, { id: l28 });
  const trilha28 = (r.body && r.body.trilha) || [];
  ok(r.status === 200 && trilha28.map((x) => x.tipo).join(",") === "cadastro,desfeita,chegada" && trilha28[1].faixas === "100.001 a 102.500 e 106.251 a 107.500"
    && trilha28[1].quantidade === 75 && trilha28[1].por !== "" && trilha28[1].por === trilha28[0].por && trilha28[2].faixas === "100.001 a 105.000",
  "a trilha do lote 2028: o cadastro, a chegada desfeita (quem desfez e as faixas) e a chegada marcada de novo", trilha28);
  // a folha registrada: o bloco 2.000 sai, a congregação marca uma folha e ele volta em parte (de novo na Geral, com a folha)
  r = await POST(HB, "entregar", geral, { primeiraFolha: 100001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status === 200, "o bloco 100.001 a 100.050 entregue a Vila Nova", r.body);
  r = await POST(HB, "folha", local, { folha: 100010, oQueAconteceu: "cancelada", observacao: "Rasgou na hora de preencher" });
  ok(r.status === 200, "Vila Nova marca a folha 100.010 (cancelada)", r.body);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 100001, pessoa: { nome: "Lia Fontes" }, parcial: true, primeiraEmBranco: 100011 });
  ok(r.status === 200 && Number(await escalar(`SELECT COUNT(*) FROM FinBlocos WHERE Numero = 2000 AND Situacao = 'NA_GERAL'`)) === 1, "o bloco 100.001 a 100.050 volta em parte: está na Geral de novo", r.body);
  const antesFolha = await retratoFin();
  r = await POST(HB, "desfazer-chegada", geral, { loteId: l28 });
  ok(r.status === 422 && r.body.mensagem === `O bloco 2.000 já tem folha registrada: ${USADO}` && (await retratoFin()) === antesFolha, "o desfazer é recusado: o bloco 100.001 a 100.050 tem folha registrada; nada gravado", r.body);

  console.log("== 7. o desfazer × a entrega ao mesmo tempo (o lote 2027): só um passa ==");
  const entrega1600 = { handler: "finBlocos", acao: "entregar", token: tok, corpo: { primeiraFolha: 80001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } } };
  r = await POST(HB, "chegada", geral, { loteId: lote2027, faixas: [{ primeiraFolha: 80001, ultimaFolha: 90000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 200, "o lote 2027 chega inteiro", r.body);
  // sem sorte: o desfazer começa e para no meio (outro processo segura a linha da chegada no livro, que ele lê depois de prender os blocos); a
  // entrega chega 1,5 s depois. Os blocos já estão presos: a entrega espera o desfazer acabar e acha o bloco esperando a gráfica (o defeito visto no
  // e2e-155 de 11/12: a trava ficava só no índice do lote, a entrega passava no meio e o desfazer batia no CK_FinBlocos_Chegou, erro 500)
  const rcsi = Number(await escalar(`SELECT CAST(is_read_committed_snapshot_on AS int) FROM sys.databases WHERE name = DB_NAME()`));
  const livro27 = segurarLivro(lote2027, 14000);
  const presa27 = await livro27.presa;
  const pd = disparar([{ handler: "finBlocos", acao: "desfazer-chegada", token: tok, corpo: { loteId: lote2027 } }]);
  await new Promise((res) => setTimeout(res, 1500));
  const [[md], [me]] = await Promise.all([pd, disparar([entrega1600])]);
  const solta27 = await livro27.fim;
  const m27 = await um(`SELECT SUM(CASE WHEN ChegouEm IS NULL THEN 1 ELSE 0 END) AS esperando, SUM(CASE WHEN Situacao <> 'NA_GERAL' THEN 1 ELSE 0 END) AS saiu FROM FinBlocos WHERE LoteId = ${lote2027}`);
  ok(rcsi === 0 && /@@PRESA@@ 1/.test(presa27) && /@@SOLTA@@/.test(solta27)
    && md.status === 200 && md.mensagem === "Chegada desfeita: os 200 blocos do lote 2027 voltaram a esperar a gráfica."
    && me.status === 422 && me.mensagem === "O bloco 80.001 a 80.050 ainda não chegou da gráfica: marque a chegada dele no lote." && Number(m27.esperando) === 200 && Number(m27.saiu) === 0,
  "a entrega que chega no meio do desfazer espera e é recusada (o bloco voltou a esperar a gráfica); nenhum 500", { rcsi, presa27, solta27, md, me, m27 });
  r = await POST(HB, "chegada", geral, { loteId: lote2027, faixas: [{ primeiraFolha: 80001, ultimaFolha: 90000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 200, "o lote 2027 chega inteiro de novo, para a corrida", r.body);
  const c7 = await disparar([{ handler: "finBlocos", acao: "desfazer-chegada", token: tok, corpo: { loteId: lote2027 } }, entrega1600]);
  const [cd, ce] = c7;
  ok((cd.status === 200) !== (ce.status === 200) && c7.every((x) => [200, 409, 422].includes(x.status)), "desfazer e entregar ao mesmo tempo: um passa, o outro é recusado (nenhum 500)", c7);
  const e27 = await um(`SELECT SUM(CASE WHEN ChegouEm IS NULL THEN 1 ELSE 0 END) AS esperando, SUM(CASE WHEN Situacao <> 'NA_GERAL' THEN 1 ELSE 0 END) AS saiu,
    SUM(CASE WHEN Situacao <> 'NA_GERAL' AND ChegouEm IS NULL THEN 1 ELSE 0 END) AS torto FROM FinBlocos WHERE LoteId = ${lote2027}`);
  ok(Number(e27.torto) === 0 && (cd.status === 200 ? Number(e27.esperando) === 200 && Number(e27.saiu) === 0 : Number(e27.esperando) === 0 && Number(e27.saiu) === 1),
    "o lote 2027 fecha: ou tudo esperando a gráfica e nada entregue, ou chegou e o bloco 80.001 a 80.050 entregue (nunca um bloco entregue que não chegou)", e27);
  console.log("== 8. o pedido entregue em duas remessas (o lote 2031, 90.001 a 100.000): a 2ª chega depois de um bloco entregue (a nota (2) da r28) ==");
  r = await POST(HB, "lote", geral, { serie: 2031, primeiraFolha: 90001, totalFolhas: 10000 });
  ok(r.status === 201 && r.body.blocos === 200, "o lote 2031 (90.001 a 100.000, os blocos 1.800 a 1.999) é cadastrado", r.body);
  const l31 = r.body.loteId;
  r = await POST(HB, "chegada", geral, { loteId: l31, faixas: [{ primeiraFolha: 90001, ultimaFolha: 95000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 100 && r.body.pulados === 100, "a 1ª remessa (90.001 a 95.000): 100 blocos chegam; os outros 100 do pedido ainda não vieram", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 90001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status === 200, "o bloco 90.001 a 90.050 é entregue a Vila Nova entre as remessas (o uso normal)", r.body);
  r = await POST(HB, "chegada", geral, { loteId: l31, faixas: [{ primeiraFolha: 95001, ultimaFolha: 100000 }], data: hoje });
  ok(r.status === 200 && r.body.blocos === 100 && r.body.pulados === 0 && r.body.mensagem === "Chegaram 100 blocos da gráfica.",
    "a 2ª remessa (95.001 a 100.000): a chegada é marcada de novo no mesmo lote e os 100 blocos são criados", r.body);
  const b31 = await um(`SELECT COUNT(*) AS n, SUM(CASE WHEN ChegouEm IS NULL THEN 1 ELSE 0 END) AS esperando, MIN(Numero) AS de, MAX(Numero) AS ate FROM FinBlocos WHERE LoteId = ${l31}`);
  ok(Number(b31.n) === 200 && Number(b31.esperando) === 0 && Number(b31.de) === 1800 && Number(b31.ate) === 1999, "o lote 2031 tem os 200 blocos (1.800 a 1.999), todos chegados", b31);
  const livro31 = await q(`SELECT Quantidade, Observacao FROM FinLivroBlocos WHERE LoteId = ${l31} AND Tipo = 'CHEGADA' ORDER BY RegistroId`);
  ok(JSON.stringify(livro31.map((x) => [x.Quantidade, x.Observacao])) === JSON.stringify([[100, "90.001 a 95.000"], [100, "95.001 a 100.000"]]), "o livro tem as duas chegadas, cada uma com a sua faixa", livro31);
  r = await GET(HB, "lotes", geral, {});
  const d31 = r.body.lotes.find((l) => l.id === l31);
  ok(d31 && d31.pedidos === 200 && d31.criados === 200 && d31.esperando === 0 && d31.pulados === 0 && d31.entregues === 1 && d31.chegadas === 2 && d31.menorFolha === 90001 && d31.maiorFolha === 100000,
    "a lista dos lotes: o 2031 com os 200 blocos, nenhum pulado, duas chegadas", d31);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 95001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL } });
  ok(r.status === 200 && r.body.mensagem === "Bloco 95.001 a 95.050 entregue a Vila Nova E2E. Está no livro.", "o bloco 95.001 a 95.050, da 2ª remessa, sai para Vila Nova", r.body);
  const antes8 = await retratoFin();
  r = await POST(HB, "chegada", geral, { loteId: l31, faixas: [{ primeiraFolha: 95001, ultimaFolha: 100000 }], data: hoje });
  ok(r.status === 422 && /^O bloco 1\.900 já tinha chegado em \d{2}\/\d{2}\/\d{4}: confira as faixas\.$/.test(r.body.mensagem) && (await retratoFin()) === antes8,
    "a mesma remessa de novo: recusada (já tinha chegado), nada gravado", r.body);
  fim("e2e-155 (Financeiro: o lote da gráfica, a trava e o desfazer)");
})().catch((e) => { console.error(e); process.exit(2); });
