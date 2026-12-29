// e2e-316-blocos-ja-entregues.js — issue #316 (29/12/2026): os blocos de recibo que já estavam com as congregações quando o sistema começou, contra o
// SQL Server de verdade. A Tesouraria Geral registra pelo número do recibo, sem lote nem chegada; no bloco pela metade, o sistema começa no próximo
// recibo em branco. Base: cenario-200, com a 207 a 219, a 235, a 236 e a 238 (três vezes) aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-316-blocos-ja-entregues.js
// Cobre: fora de sequência, pela metade, o último recibo, o bloco 1 a 50, dois blocos da mesma congregação, o repetido, o de outra congregação, o do lote
// que já chegou, corrigir, o lote novo e o lote que cerca os blocos, a chegada e o desfazer dela, lançar e mandar o repasse a partir do recibo do meio,
// escolher o bloco (dois começados, o usado por último, um registrado no meio do uso), devolver (em parte e completo), as leituras (folhas, livro, rastreio, painel da área, quadro) e a segurança (quem pode, o lixo, a injeção, a corrida).
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-29T15:00:00Z");
const { spawn } = require("child_process");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, chamar } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const HD = require(path.join(API, "FinDizimoDigital/index.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2, DIZIMISTA = 7316001;
let geral, soVer, local, area;
function irPara(iso) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  soVer = GERAL(TESOUREIRO_GERAL, ["financeiro_ver"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
}
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const TABELAS = ["FinLotesGrafica", "FinBlocos", "FinLivroBlocos", "FinFolhas", "FinLancamentos", "AuditLog"];
async function retratoFin() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const pessoa = { nome: "Lia Teste Fontes" };
const registrar = (congregacaoId, linhas, quem = pessoa, token = geral) => POST(HB, "ja-entregues", token, { congregacaoId, pessoa: quem, linhas });
const daCongregacao = async (id) => (await GET(HB, "ja-entregues", geral, { congregacaoId: id })).body.blocos;
const corrigir = (blocoId, motivo = "número trocado") => POST(HB, "corrigir-ja-entregue", geral, { blocoId, motivo });
const linha = (folha, valor) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa: { membroId: DIZIMISTA } });
const bloco = (primeira) => um(`SELECT * FROM FinBlocos WHERE PrimeiraFolha = ${primeira}`);

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236]) await L.aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await L.aplicarMigracao(238);
  const indice = await escalar(`SELECT STRING_AGG(CONCAT(c.name, CASE WHEN ic.is_included_column = 1 THEN '+' ELSE '' END), ',') WITHIN GROUP (ORDER BY ic.is_included_column, ic.key_ordinal)
    FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.name = 'IX_FinBlocos_Lote'`);
  ok(indice === "LoteId,UltimaFolha,ChegouEm+", "a 238 três vezes: a coluna aceita o bloco sem lote, e o índice voltou igual", indice);
  irPara("2026-12-29T15:00:00Z");
  await q("DELETE FROM FinFolhasDesfeitas; DELETE FROM FinFolhas; DELETE FROM FinLivroBlocos; DELETE FROM FinBlocos; DELETE FROM FinLotesGrafica");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${DIZIMISTA}, N'Ana Teste dos Blocos', ${VILA_NOVA}, 'ATIVO')`);

  console.log("== 1. registrar: fora de sequência, inteiro, pela metade e no último recibo ==");
  // Vila Nova: o 61.001 inteiro, o 60.501 no 30º recibo e o 60.151 no último
  let r = await registrar(VILA_NOVA, [{ recibo: "61.020" }, { recibo: 60505, proximo: "60.530" }, { recibo: 60151, proximo: 60200 }], { membroId: TESOUREIRA_LOCAL });
  ok(r.status === 200 && r.body.blocos === 3 && r.body.mensagem === "3 blocos registrados com Vila Nova E2E. Está no livro.", "três blocos de Vila Nova de uma vez, fora de ordem", r.body);
  let b = await bloco(60501);
  ok(b.LoteId === null && b.Situacao === "ENTREGUE" && Number(b.CongregacaoId) === VILA_NOVA && b.ChegouEm && Number(b.UltimaFolha) === 60550, "o bloco do meio: sem lote, entregue a Vila Nova", b);
  let lista = await daCongregacao(VILA_NOVA);
  ok(JSON.stringify(lista.map((x) => [x.primeiraFolha, x.inicio, x.jaEstava, x.corrigivel])) === JSON.stringify([[60151, 60200, true, true], [60501, 60530, true, true], [61001, 61001, true, true]]),
    "a lista da congregação: cada faixa e onde começa, todas ainda corrigíveis", lista);
  ok(Number(await escalar("SELECT COUNT(*) FROM FinFolhas")) === 0, "os recibos de antes não ganham linha: nem lançados, nem cancelados");
  ok(Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinBlocos' AND Acao = 'FIN_BLOCO_JA_ENTREGUE'")) === 3, "a auditoria de cada bloco");
  r = await registrar(CENTRAL, [{ recibo: 30, proximo: 41 }]);
  ok(r.status === 200 && (await daCongregacao(CENTRAL))[0].inicio === 41, "o bloco dos recibos 1 a 50 também se registra", r.body);
  ok(!JSON.stringify([r.body, lista]).includes("numero"), "nenhuma resposta traz o número da capa nem o calculado");

  console.log("== 2. as recusas: nada gravado, com a linha errada ==");
  const antes = await retratoFin();
  r = await registrar(CENTRAL, [{ recibo: 62001 }, { recibo: 60510 }]);
  ok(r.status === 422 && r.body.linha === 1 && r.body.mensagem === "O bloco 60.501 a 60.550 já está registrado com Vila Nova E2E, desde 29/12/2026.", "o que já está com outra congregação", r.body);
  r = await registrar(VILA_NOVA, [{ recibo: 60510 }]);
  ok(r.status === 422 && r.body.linha === 0, "o que já está com a mesma congregação", r.body);
  r = await registrar(CENTRAL, [{ recibo: 62001 }, { recibo: 62050 }]);
  ok(r.status === 422 && r.body.linha === 1 && /está repetido: é o mesmo da linha 1/.test(r.body.mensagem), "o mesmo bloco duas vezes na lista", r.body);
  r = await registrar(CENTRAL, [{ recibo: 62001, proximo: 62051 }]);
  ok(r.status === 422 && /não precisa ser registrado/.test(r.body.mensagem), "o próximo em branco de outro bloco", r.body);
  r = await registrar(CENTRAL, [{ recibo: 62001 }], { membroId: 99999999 });
  ok(r.status === 422 && r.body.mensagem === "A pessoa escolhida não confere.", "a pessoa de fora da liderança", r.body);
  r = await registrar(999999, [{ recibo: 62001 }]);
  ok(r.status === 422 && r.body.mensagem === "Escolha a congregação.", "a congregação que não existe", r.body);
  ok((await retratoFin()) === antes, "nada gravado em nenhuma das recusas (tudo ou nada)");

  console.log("== 3. a segurança ==");
  const id = lista[1].id;
  for (const [nome, tok, st] of [["sem sessão", null, 401], ["a congregação", local, 403], ["a área", area, 403]]) {
    const g1 = await GET(HB, "ja-entregues", tok, { congregacaoId: VILA_NOVA }), g2 = await GET(HB, "ja-entregues", tok, { congregacaoId: 999999 });
    const p1 = await registrar(VILA_NOVA, [{ recibo: 62001 }], pessoa, tok);
    const c1 = await POST(HB, "corrigir-ja-entregue", tok, { blocoId: id, motivo: "x" }), c2 = await POST(HB, "corrigir-ja-entregue", tok, { blocoId: 999999, motivo: "x" });
    ok(g1.status === st && igual(g1, g2) && p1.status === st && c1.status === st && igual(c1, c2), `${nome}: ${st} igual para o que existe e o que não existe`, [g1, p1, c1]);
  }
  ok((await GET(HB, "ja-entregues", soVer, { congregacaoId: VILA_NOVA })).status === 200 && (await registrar(VILA_NOVA, [{ recibo: 62001 }], pessoa, soVer)).status === 403
    && (await POST(HB, "corrigir-ja-entregue", soVer, { blocoId: id, motivo: "x" })).status === 403, "quem só vê o Financeiro consulta e não grava");
  ok(igual(await GET(HB, "ja-entregues", geral, { congregacaoId: 999999 }), await GET(HB, "ja-entregues", geral, { congregacaoId: "1 OR 1=1" })), "a congregação que não existe e a injeção: a mesma resposta");
  let quebras = 0;
  const certo = { congregacaoId: CENTRAL, pessoa: { membroId: 99999999 }, linhas: [{ recibo: 62001 }] };   // a pessoa não confere: nem o campo ausente que vale grava
  for (const campo of ["congregacaoId", "pessoa", "linhas"]) for (const lixo of LIXO) {
    const x = await POST(HB, "ja-entregues", geral, { ...certo, [campo]: lixo });
    if (![404, 422].includes(x.status)) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), x.status); }
  }
  for (const campo of ["recibo", "proximo"]) for (const lixo of LIXO) {
    const x = await POST(HB, "ja-entregues", geral, { ...certo, linhas: [{ ...certo.linhas[0], [campo]: lixo }] });
    if (x.status !== 422) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), x.status); }
  }
  for (const campo of ["blocoId", "motivo"]) for (const lixo of LIXO) {
    if (campo === "motivo" && typeof lixo === "string" && lixo.trim() && lixo.length <= 300) continue;   // texto é motivo
    const x = await POST(HB, "corrigir-ja-entregue", geral, { blocoId: id, motivo: "x", [campo]: lixo });
    if (![404, 422].includes(x.status) && !(campo === "blocoId" && Number(lixo) === 1)) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), x.status); }
  }
  for (const metodo of ["PUT", "DELETE", "PATCH"]) if ((await chamar(HB, { acao: "ja-entregues", metodo, token: geral, corpo: certo })).status !== 404) quebras++;
  ok(quebras === 0 && (await retratoFin()) === antes, "o lixo em cada campo e o método errado: recusados, nada gravado", quebras);
  const corrida = await disparar([VILA_NOVA, CENTRAL].map((c) => ({ handler: "finBlocos", acao: "ja-entregues", token: { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] }, corpo: { congregacaoId: c, pessoa, linhas: [{ recibo: 63001 + c * 50 }, { recibo: 63001 }] } })));
  const passou = corrida.filter((x) => x.status === 200), parou = corrida.filter((x) => x.status === 422);
  ok(passou.length === 1 && parou.length === 1 && /^O bloco 63\.001 a 63\.050 já está registrado com/.test(parou[0].mensagem),
    "o mesmo bloco para duas congregações ao mesmo tempo: uma passa, a outra é recusada", corrida);
  ok(Number(await escalar("SELECT COUNT(*) FROM FinBlocos WHERE PrimeiraFolha BETWEEN 63001 AND 63150")) === 2, "e o outro bloco da recusada não ficou");

  console.log("== 4. corrigir o registro errado ==");
  r = await registrar(CENTRAL, [{ recibo: 64001, proximo: 64010 }]);
  const errado = Number((await bloco(64001)).BlocoId);
  r = await corrigir(errado, " ");
  ok(r.status === 422 && r.body.mensagem === "Escreva o motivo da correção.", "sem motivo não corrige", r.body);
  r = await corrigir(errado);
  ok(r.status === 200 && r.body.mensagem === "O registro do bloco 64.001 a 64.050 saiu. Registre de novo com os números certos." && !(await bloco(64001)), "o registro sai, com o motivo", r.body);
  const aud = await um(`SELECT TOP 1 DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = 'FinBlocos' AND RegistroId = ${errado} ORDER BY AuditId DESC`);
  ok(/"primeiraFolha":64010/.test(aud.DadosAntes) && /"comNomeDigitado":true/.test(aud.DadosAntes) && !aud.DadosAntes.includes(pessoa.nome) && /número trocado/.test(aud.DadosDepois),
    "a auditoria guarda o que dizia e o motivo, sem o nome digitado", aud);
  ok((await corrigir(errado)).status === 404, "corrigir de novo: não existe mais");
  ok((await registrar(VILA_NOVA, [{ recibo: 64001 }])).status === 200, "e o bloco se registra com a congregação certa");

  console.log("== 5. o lote da gráfica que cerca os blocos, a chegada e o desfazer ==");
  r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 60001, totalFolhas: 1000 });   // 20 blocos: o 60.151 e o 60.501 já estão com Vila Nova
  ok(r.status === 201 && r.body.blocos === 18 && r.body.mensagem === "Lote da série 2026 cadastrado: 18 blocos, folhas 60.001 a 61.000. 2 blocos já estavam com as congregações e ficam como estão.", "o lote cadastra os outros 18", r.body);
  const loteId = r.body.loteId;
  r = await registrar(CENTRAL, [{ recibo: 60020 }]);
  ok(r.status === 422 && /ainda espera a gráfica: marque a chegada/.test(r.body.mensagem), "o bloco de um lote que espera a gráfica: diz para marcar a chegada", r.body);
  let lt = (await GET(HB, "lotes", geral, { id: loteId })).body;
  ok(lt.lote.pedidos === 20 && lt.lote.esperando === 18 && lt.lote.pulados === 0 && lt.lote.jaEstavam === 2 && JSON.stringify(lt.jaEstavam.map((x) => [x.primeiraFolha, x.congregacao])) === JSON.stringify([[60151, "Vila Nova E2E"], [60501, "Vila Nova E2E"], [61001, "Vila Nova E2E"]]),
    "o lote: 18 esperando, 2 já estavam, nenhum pulado", lt);
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 60151, ultimaFolha: 60200 }] });
  ok(r.status === 422 && /já estavam com as congregações/.test(r.body.mensagem), "a chegada só do que já estava: não há o que marcar", r.body);
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 60001, ultimaFolha: 60950 }] });
  ok(r.status === 200 && r.body.blocos === 17 && r.body.pulados === 1 && r.body.mensagem === "Chegaram 17 blocos da gráfica. 2 blocos já estavam com as congregações e ficam como estão. 1 bloco do pedido foi pulado: não foi criado.", "a chegada por cima dos que já estavam: chegam os outros", r.body);
  let quadro = (await GET(HB, "", geral, {})).body.resumo.lote;
  ok(quadro.blocos === 20 && quadro.blocosChegaram === 17 && quadro.pulados === 1 && quadro.jaEstavam === 2 && quadro.folhasFaltam === 0, "o quadro da lista fecha: 17 + 1 + 2 = 20", quadro);
  r = await POST(HB, "desfazer-chegada", geral, { loteId });
  ok(r.status === 200 && r.body.blocos === 18 && Number(await escalar(`SELECT COUNT(*) FROM FinBlocos WHERE LoteId = ${loteId} AND ChegouEm IS NULL`)) === 18 && (await bloco(60501)).Situacao === "ENTREGUE", "desfazer a chegada: os 18 voltam a esperar, os que já estavam não mudam", r.body);
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 60001, ultimaFolha: 61000 }] });
  ok(r.status === 200 && r.body.blocos === 18 && r.body.pulados === 0, "a chegada inteira", r.body);
  r = await registrar(CENTRAL, [{ recibo: 60020, proximo: 60030 }]);
  ok(r.status === 200 && Number((await bloco(60001)).LoteId) === loteId, "o bloco do lote que chegou também se registra (sai da Geral)", r.body);
  r = await corrigir(Number((await bloco(60001)).BlocoId));
  b = await bloco(60001);
  ok(r.status === 200 && b.Situacao === "NA_GERAL" && b.ChegouEm && b.CongregacaoId === null, "corrigido, o bloco de lote volta para a Tesouraria Geral", b);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 61001, totalFolhas: 50 });
  ok(r.status === 422 && /já estão registrados com as congregações/.test(r.body.mensagem), "o lote só de blocos que já estavam: nada a cadastrar", r.body);
  r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 80001, totalFolhas: 1000 });
  ok(r.status === 201 && r.body.blocos === 20 && Number(await escalar("SELECT COUNT(*) - COUNT(DISTINCT PrimeiraFolha) FROM FinBlocos")) === 0, "o lote novo da gráfica: 20 blocos, nenhum recibo repetido", r.body);
  await registrar(CENTRAL, [{ recibo: 90101 }]);
  r = await POST(HB, "lote", geral, { serie: 2028, primeiraFolha: 90001, totalFolhas: 500 });
  const cercado = r.body.loteId;
  await corrigir(Number((await bloco(90101)).BlocoId));
  lt = (await GET(HB, "lotes", geral, { id: cercado })).body.lote;
  quadro = (await GET(HB, "", geral, {})).body.resumo.lote;
  ok(r.body.blocos === 9 && lt.esperando === 10 && lt.pulados === 0 && lt.jaEstavam === 0 && quadro.pulados === 0 && quadro.folhasFaltam === 500, "corrigido antes de qualquer chegada, o do meio espera a gráfica: nada \"pulado\"", [lt, quadro]);
  ok((await registrar(CENTRAL, [{ recibo: 90101, proximo: 90110 }])).status === 200, "e se registra de novo com o número certo");
  await corrigir(Number((await bloco(90101)).BlocoId));
  r = await POST(HB, "chegada", geral, { loteId: cercado, faixas: [{ primeiraFolha: 90001, ultimaFolha: 90450 }] });
  lt = (await GET(HB, "lotes", geral, { id: cercado })).body.lote;
  ok(r.status === 200 && r.body.blocos === 9 && lt.esperando === 0 && lt.pulados === 1 && Number((await bloco(90101)).LoteId) === cercado, "a chegada cria o do meio; aí sim, o que não veio é pulado", [r.body, lt]);

  console.log("== 6. lançar e mandar o repasse a partir do recibo do meio ==");
  irPara("2027-01-05T15:00:00Z");
  const tresBlocos = await daCongregacao(VILA_NOVA);
  for (const x of tresBlocos.filter((y) => ![60501, 61001].includes(y.primeiraFolha))) await corrigir(x.id);   // ficam o inteiro e o do meio
  r = await GET(HL, "", local, {});
  ok(r.status === 200 && r.body.proxima.folha === 60530 && r.body.linhas.length === 0, "a planilha começa no 60.530, sem folha pendente", r.body);
  ok(r.body.tira.posicoes.filter((x) => x === "antes-do-sistema").length === 29 && r.body.tira.legenda[0].texto === "usados antes do sistema: 1ª a 29ª", "a tira: 29 usados antes do sistema", r.body.tira);
  const salvar = (linhas) => POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: "2027-01-05", linhas });
  r = await salvar([linha(60529, "10,00")]);
  ok(r.status === 422 && r.body.mensagem === "O recibo 60.529 foi usado antes do sistema: neste bloco, o sistema começa no 60.530.", "o recibo de antes não se lança, com a explicação", r.body);
  r = await salvar([linha(60531, "10,00")]);
  ok(r.status === 422 && /a próxima folha deste bloco é a 60\.530/.test(r.body.mensagem), "nem se pula o primeiro", r.body);
  r = await POST(HB, "folha", local, { folha: 60510, oQueAconteceu: "cancelada", observacao: "x" });
  ok(r.status === 422 && /foi usado antes do sistema/.test(r.body.mensagem), "nem se marca como cancelado", r.body);
  r = await GET(HD, "folha", local, { congregacaoId: VILA_NOVA, folha: 60510 });
  ok(r.status === 200 && r.body.livre === false && /foi usado antes do sistema/.test(r.body.mensagem), "nem se liga a um Pix", r.body);
  r = await salvar([linha(60530, "100,00"), linha(60531, "50,00")]);
  ok(r.status === 200, "o 60.530 e o 60.531 lançados", r.body);
  r = await GET(HL, "area", area, {});
  const vn = r.body.congregacoes.find((c) => c.id === VILA_NOVA);
  ok(vn.agora.folha === 60532 && !vn.precisa.some((p) => /sem destino/.test(p)) && vn.lancadoNoMes === 15000, "o painel da área: a próxima é a 60.532, nada sem destino, R$ 150,00", vn);
  r = await GET(HR, "", local, {});
  ok(r.status === 200 && r.body.proximo.lancado === 15000, "o repasse soma só o lançado no sistema", r.body.proximo);
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: false });
  ok(r.status === 200, "o repasse mandado", r.body);
  r = await corrigir(id);
  ok(r.status === 422 && /já tem recibo lançado/.test(r.body.mensagem), "depois de lançar, o registro não se corrige mais", r.body);
  ok((await daCongregacao(VILA_NOVA)).find((x) => x.id === id).corrigivel === false, "e a lista já não oferece");

  console.log("== 6b. mais de um bloco com recibo em branco: a tesouraria escolhe ==");
  const pl = async (busca = {}, tok = local) => (await GET(HL, "", tok, busca)).body;
  const agoraDaArea = async () => (await GET(HL, "area", area, {})).body.congregacoes.find((c) => c.id === VILA_NOVA).agora.folha;
  r = await registrar(VILA_NOVA, [{ recibo: 65051, proximo: 65060 }, { recibo: 58051, proximo: 58060 }]);   // no meio do uso do 60.501, um maior e um menor
  let p = await pl();
  ok(r.status === 200 && p.proxima.folha === 60532 && p.tira.primeiraFolha === 60501 && (await agoraDaArea()) === 60532, "registrar outros dois começados não muda o bloco em uso (nem no painel da área)", p.proxima);
  ok(JSON.stringify(p.blocos) === JSON.stringify([[58051, 58100, 58060], [60501, 60550, 60532], [61001, 61050, 61001], [65051, 65100, 65060]].map(([a, u, x]) => ({ primeiraFolha: a, ultimaFolha: u, proxima: x }))),
    "a planilha traz os blocos com recibo em branco e o próximo de cada um", p.blocos);
  p = await pl({ bloco: 65051 });
  ok(p.proxima.folha === 65060 && p.tira.primeiraFolha === 65051 && p.tira.posicoes.filter((x) => x === "antes-do-sistema").length === 9, "escolhido o 65.051: a próxima e a tira são dele", p.proxima);
  for (const lixo of ["abc", "-1", "0", "1 OR 1=1", "64001", "99999951"]) ok((await pl({ bloco: lixo })).proxima.folha === 60532, `um bloco que não é dela (${lixo}): fica o de agora`);
  r = await salvar([linha(65061, "10,00")]);
  ok(r.status === 422 && /a próxima folha deste bloco é a 65\.060/.test(r.body.mensagem), "no bloco escolhido, a ordem dos recibos continua obrigatória", r.body);
  r = await salvar([linha(65060, "30,00")]);
  p = await pl();
  ok(r.status === 200 && p.proxima.folha === 65061 && (await agoraDaArea()) === 65061, "lançado nele, ele passa a ser o de agora, na planilha e no painel da área", p.proxima);
  ok((await pl({ congregacaoId: VILA_NOVA, bloco: 60501 }, geral)).proxima.folha === 60532, "a Geral, lançando pela congregação, também escolhe");
  r = await salvar([linha(60532, "20,00")]);
  p = await pl();
  ok(r.status === 200 && p.proxima.folha === 60533, "de volta ao 60.501: vale o usado por último", p.proxima);
  r = await POST(HB, "folha", geral, { folha: 60533, oQueAconteceu: "cancelada", observacao: "x" });
  ok(r.status === 200 && r.body.mensagem === "Folha 60.533 (33ª do bloco 60.501 a 60.550) registrada como cancelada.", "a mensagem diz a faixa do bloco", r.body);
  await registrar(CENTRAL, [{ recibo: 62001, proximo: 62030 }]);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 62001, pessoa, parcial: true, primeiraEmBranco: 62030 });
  ok(r.status === 200 && r.body.mensagem === "Bloco 62.001 a 62.050 de volta, parcial: as folhas 62.030 a 62.050 estão livres para outra entrega.", "a volta em parte, pela faixa", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 62030, congregacaoId: VILA_NOVA, pessoa, data: "2027-01-05" });
  p = await pl({ bloco: 62001 });
  ok(r.status === 200 && p.proxima.folha === 62030 && p.tira.posicoes.filter((x) => x === "antes-do-sistema").length === 29, "o bloco começado que mudou de congregação: a tira dela mostra os 29 de antes, não livres", [r.body, p.tira]);

  console.log("== 7. as leituras: as folhas, o livro e o rastreio ==");
  for (const [nome, tok] of [["a Geral", geral], ["a congregação", local]]) {
    r = await GET(HB, "folhas", tok, { bloco: id });
    const f = r.body.bloco;
    ok(r.status === 200 && f.usadosAntes.primeiraFolha === 60501 && f.usadosAntes.ultimaFolha === 60529 && f.usadas === 4 && f.livres === 17 && f.pendentes === 0, `as folhas para ${nome}: 29 de antes, 4 usadas, 17 livres`, f);
  }
  let livro = [];   // o livro anda de 5 em 5
  for (let p = 1; p === 1 || r.body.registros.length === 5; p++) { r = await GET(HB, "livro", geral, { pagina: p }); livro = livro.concat(r.body.registros); }
  ok(livro.some((x) => x.tipo === "saida" && x.jaEstava === true && x.folhas.primeiraFolha === 60530), "o livro mostra o registro como \"já estava\"", livro);
  r = await GET(HB, "rastreio", geral, { folha: 60505 });
  ok(r.body.contagem.lancadas === 3 && r.body.contagem.livres === 17 && r.body.primeiraEmBranco === 60534, "o rastreio conta só a parte do sistema", r.body);

  console.log("== 8. a devolução ==");
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: true, primeiraEmBranco: 60520 });
  ok(r.status === 422, "devolver a partir de um recibo de antes do sistema: recusado", r.body);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: true, primeiraEmBranco: 60534 });
  ok(r.status === 200, "volta em parte, com o 60.534 em branco", r.body);
  r = await registrar(CENTRAL, [{ recibo: 60501, proximo: 60534 }]);
  ok(r.status === 422 && /use “Registrar saída”, no livro/.test(r.body.mensagem), "o que voltou sai pelo livro, não por aqui", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 60534, congregacaoId: CENTRAL, pessoa, data: "2027-01-05" });
  ok(r.status === 200, "e sai de novo para outra congregação", r.body);
  r = await GET(HB, "folhas", geral, { bloco: id });
  ok(r.body.bloco.usadosAntes.ultimaFolha === 60529 && r.body.bloco.livres === 17, "os de antes continuam os 29, na entrega nova também", r.body.bloco);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: false });
  ok(r.status === 200 && (await bloco(60501)).Situacao === "DEVOLVIDO", "a devolução completa fecha o bloco", r.body);
  r = await registrar(VILA_NOVA, [{ recibo: 60501 }]);
  ok(r.status === 422 && /já foi devolvido por Central E2E/.test(r.body.mensagem), "o bloco fechado não se registra de novo", r.body);
  fim("e2e-316 (os blocos que já estavam com as congregações)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-316"); });
