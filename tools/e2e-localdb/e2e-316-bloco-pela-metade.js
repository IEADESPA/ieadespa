// e2e-316-bloco-pela-metade.js — issue #316 (a decisão dele de 30/12/2026, sem tela à parte): o bloco pela metade, na entrega de sempre, contra o SQL
// Server de verdade. A Geral cadastra o lote, marca a chegada e entrega digitando o primeiro recibo em branco; no meio do bloco, as folhas de antes já
// foram usadas no papel. Base: cenario-200, com a 207 a 219, a 235, a 236, a 237 e a 238 (três vezes) aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-316-bloco-pela-metade.js
// Cobre: o lote e a chegada, a entrega inteira, pela metade, no último recibo e fora de sequência, o bloco sem lote e o que não chegou, desfazer a entrega,
// a segurança (quem pode, o lixo, a injeção, a corrida), lançar e mandar o repasse a partir do recibo do meio, escolher o bloco, o bloco começado que muda
// de congregação, as leituras (folhas, livro, rastreio, painel da área), a devolução e o fechamento do mês.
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
// como a tela: a primeira folha do bloco e o recibo digitado
const entregar = (folha, congregacaoId = VILA_NOVA, data = "2026-12-30", token = geral) =>
  POST(HB, "entregar", token, { primeiraFolha: folha - ((folha - 1) % 50), folha, congregacaoId, pessoa, data });
const saidaDe = async (primeira) => Number(await escalar(`SELECT MAX(l.RegistroId) FROM FinLivroBlocos l JOIN FinBlocos b ON b.BlocoId = l.BlocoId WHERE l.Tipo = 'SAIDA' AND b.PrimeiraFolha = ${primeira}`));
const desfazer = (registroId, motivo = "número trocado", token = geral) => POST(HB, "desfazer-entrega", token, { registroId, motivo });
const livroInteiro = async () => {   // o livro anda de 5 em 5
  let l = [], r;
  for (let p = 1; p === 1 || r.body.registros.length === 5; p++) { r = await GET(HB, "livro", geral, { pagina: p }); l = l.concat(r.body.registros); }
  return l;
};
const linha = (folha, valor) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa: { membroId: DIZIMISTA } });
const bloco = (primeira) => um(`SELECT * FROM FinBlocos WHERE PrimeiraFolha = ${primeira}`);

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await L.aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await L.aplicarMigracao(238);
  const indice = await escalar(`SELECT STRING_AGG(CONCAT(c.name, CASE WHEN ic.is_included_column = 1 THEN '+' ELSE '' END), ',') WITHIN GROUP (ORDER BY ic.is_included_column, ic.key_ordinal)
    FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.name = 'IX_FinBlocos_Lote'`);
  ok(indice === "LoteId,UltimaFolha,ChegouEm+", "a 238 três vezes: a coluna aceita o bloco sem lote, e o índice voltou igual", indice);
  irPara("2026-12-30T15:00:00Z");
  await q("DELETE FROM FinFolhasDesfeitas; DELETE FROM FinFolhas; DELETE FROM FinLivroBlocos; DELETE FROM FinBlocos; DELETE FROM FinLotesGrafica");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${DIZIMISTA}, N'Ana Teste dos Blocos', ${VILA_NOVA}, 'ATIVO')`);

  console.log("== 1. o lote, a chegada e as entregas ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 60001, totalFolhas: 5000 });
  ok(r.status === 201 && r.body.blocos === 100, "o lote da gráfica: 100 blocos, 60.001 a 65.000", r.body);
  const loteId = r.body.loteId;
  r = await entregar(60180);
  ok(r.status === 422 && r.body.mensagem === "O bloco 60.151 a 60.200 ainda não chegou da gráfica: marque a chegada dele no lote.", "antes da chegada: diz para marcar a chegada", r.body);
  r = await POST(HB, "chegada", geral, { loteId, faixas: [{ primeiraFolha: 60001, ultimaFolha: 64000 }], data: "2026-12-30" });
  ok(r.status === 200 && r.body.blocos === 80, "chegaram 80 blocos", r.body);
  // fora de sequência: o 61.001 inteiro, o 60.501 no 30º recibo e o 60.151 no último
  r = await entregar(61001);
  ok(r.status === 200 && r.body.mensagem === "Bloco 61.001 a 61.050 entregue a Vila Nova E2E. Está no livro.", "o primeiro do bloco: o bloco inteiro, como sempre", r.body);
  r = await entregar(60530);
  ok(r.status === 200 && r.body.mensagem === "Bloco 60.501 a 60.550, pela metade, entregue a Vila Nova E2E: começa no 60.530. Está no livro.", "no meio: pela metade", r.body);
  ok((await entregar(60200)).status === 200, "e no último recibo do bloco");
  const marcas = await q("SELECT PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha, JaEstava FROM FinLivroBlocos WHERE Tipo = 'SAIDA' ORDER BY RegistroId");
  ok(JSON.stringify(marcas.map((x) => [x.PrimeiraFolha, x.UltimaFolha, x.BlocoPrimeiraFolha, x.JaEstava].map(Number))) === JSON.stringify([[61001, 61050, 61001, 0], [60530, 60550, 60501, 1], [60200, 60200, 60151, 1]]),
    "o livro guarda onde cada um começa, e a marca só nos pela metade", marcas);
  ok(Number(await escalar("SELECT COUNT(*) FROM FinFolhas")) === 0, "as folhas de antes não ganham linha: nem lançadas, nem canceladas");
  ok(Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinBlocos' AND Acao = 'FIN_BLOCO_ENTREGUE'")) >= 3, "a auditoria de cada entrega");
  let b = await bloco(60501);
  const id = Number(b.BlocoId), registro = await saidaDe(60501);
  ok(Number(b.LoteId) === loteId && b.Situacao === "ENTREGUE" && Number(b.CongregacaoId) === VILA_NOVA, "o bloco do meio é o do lote, entregue a Vila Nova", b);

  console.log("== 2. as recusas: nada gravado ==");
  const antes = await retratoFin();
  for (const [folha, cong, texto, nome] of [
    [90130, CENTRAL, "O bloco 90.101 a 90.150 não está em nenhum lote: cadastre o lote da gráfica com as folhas 90.101 a 90.150 e marque a chegada.", "o bloco sem lote: o que cadastrar, com os números"],
    [64030, CENTRAL, "O bloco 64.001 a 64.050 é do lote da série 2026 (60.001 a 65.000), mas ainda não chegou: marque a chegada dele no lote.", "o bloco do lote que não veio na chegada"],
    [62001, 999999, "Escolha a congregação.", "a congregação que não existe"]]) {
    r = await entregar(folha, cong);
    ok(r.status === 422 && r.body.mensagem === texto, nome, r.body);
  }
  r = await entregar(60510, CENTRAL);
  ok([409, 422].includes(r.status) && r.body.sucesso === false, "o que já está com outra congregação", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 62001, folha: 62051, congregacaoId: CENTRAL, pessoa });
  ok(r.status === 422 && /não é do bloco 62\.001 a 62\.050/.test(r.body.mensagem), "o recibo de outro bloco (a resposta velha da tela)", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 62001, folha: 62030, congregacaoId: CENTRAL, pessoa: { membroId: 99999999 } });
  ok(r.status === 422 && r.body.mensagem === "A pessoa escolhida não confere.", "a pessoa de fora da liderança", r.body);
  ok((await retratoFin()) === antes, "nada gravado em nenhuma das recusas");
  for (const metodo of ["GET", "POST"]) for (const acao of ["ja-entregues", "corrigir-ja-entregue"]) {
    ok((await chamar(HB, { acao, metodo, token: geral, corpo: {} })).status === 404, `a rota da tela reprovada não existe mais (${metodo} ${acao})`);
  }

  console.log("== 3. a segurança ==");
  for (const [nome, tok, st] of [["sem sessão", null, 401], ["a congregação", local, 403], ["a área", area, 403], ["quem só vê", soVer, 403]]) {
    const e1 = await entregar(62030, CENTRAL, "2026-12-30", tok), e2 = await entregar(90130, CENTRAL, "2026-12-30", tok);
    const d1 = await desfazer(registro, "x", tok), d2 = await desfazer(999999, "x", tok);
    ok(e1.status === st && igual(e1, e2) && d1.status === st && igual(d1, d2), `${nome}: ${st} igual para o que existe e o que não existe`, [e1, e2, d1, d2]);
  }
  let quebras = 0;
  const certo = { primeiraFolha: 62001, folha: 62030, congregacaoId: CENTRAL, pessoa: { membroId: 99999999 } };   // a pessoa não confere: nem o campo ausente que vale grava
  for (const campo of ["primeiraFolha", "folha", "congregacaoId", "pessoa"]) for (const lixo of LIXO) {
    const x = await POST(HB, "entregar", geral, { ...certo, [campo]: lixo });
    if (![404, 422].includes(x.status)) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), x.status); }
  }
  for (const campo of ["registroId", "motivo"]) for (const lixo of LIXO) {
    if (campo === "motivo" && typeof lixo === "string" && lixo.trim() && lixo.length <= 300) continue;   // texto é motivo
    const x = await POST(HB, "desfazer-entrega", geral, { registroId: registro, motivo: "x", [campo]: lixo });
    if (![404, 422].includes(x.status)) { quebras++; console.log("   lixo aceito?", campo, JSON.stringify(lixo).slice(0, 40), x.status); }
  }
  for (const metodo of ["GET", "PUT", "DELETE", "PATCH"]) if ((await chamar(HB, { acao: "desfazer-entrega", metodo, token: geral, corpo: { registroId: registro, motivo: "x" } })).status !== 404) quebras++;
  ok(quebras === 0 && (await retratoFin()) === antes, "o lixo em cada campo e o método errado: recusados, nada gravado", quebras);
  const tok = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };
  const corrida = await disparar([[VILA_NOVA, 63010], [CENTRAL, 63020]].map(([c, folha]) => ({ handler: "finBlocos", acao: "entregar", token: tok, corpo: { primeiraFolha: 63001, folha, congregacaoId: c, pessoa } })));
  ok(corrida.filter((x) => x.status === 200).length === 1 && corrida.filter((x) => [409, 422].includes(x.status)).length === 1 && Number(await escalar("SELECT COUNT(*) FROM FinLivroBlocos l JOIN FinBlocos b ON b.BlocoId = l.BlocoId WHERE b.PrimeiraFolha = 63001 AND l.Tipo = 'SAIDA'")) === 1,
    "o mesmo bloco para duas congregações ao mesmo tempo: uma passa, a outra é recusada", corrida);

  console.log("== 4. desfazer a entrega errada ==");
  let reg = await saidaDe(63001);
  r = await desfazer(reg, " ");
  ok(r.status === 422 && r.body.mensagem === "Escreva o motivo para desfazer.", "sem motivo não desfaz", r.body);
  r = await desfazer(reg);
  b = await bloco(63001);
  ok(r.status === 200 && r.body.mensagem === "Entrega desfeita: o bloco 63.001 a 63.050 voltou para a Tesouraria Geral." && b.Situacao === "NA_GERAL" && b.CongregacaoId === null && b.EntregueEm === null && b.ChegouEm,
    "o bloco volta para a Geral, chegado", [r.body, b]);
  const aud = await um(`SELECT TOP 1 DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = 'FinBlocos' AND Acao = 'FIN_BLOCO_ENTREGA_DESFEITA' ORDER BY AuditId DESC`);
  ok(/"primeiraFolha":630[12]0/.test(aud.DadosAntes) && !aud.DadosAntes.includes(pessoa.nome) && /número trocado/.test(aud.DadosDepois), "a auditoria guarda o que dizia e o motivo, sem o nome digitado", aud);
  ok((await desfazer(reg)).status === 404, "desfazer de novo: não existe mais");
  r = await entregar(63040, CENTRAL);
  ok(r.status === 200 && /começa no 63\.040/.test(r.body.mensagem), "e sai de novo, com o número certo", r.body);
  ok((await desfazer(0)).status !== 200, "o registro 0: recusado");
  reg = await saidaDe(63001);
  const dupla = await disparar([0, 1].map(() => ({ handler: "finBlocos", acao: "desfazer-entrega", token: tok, corpo: { registroId: reg, motivo: "x" } })));
  ok(dupla.filter((x) => x.status === 200).length === 1 && dupla.filter((x) => [404, 422].includes(x.status)).length === 1 && (await bloco(63001)).Situacao === "NA_GERAL", "dois desfazendo ao mesmo tempo: um só", dupla);
  let lv = await livroInteiro();
  const meia = lv.find((x) => x.id === registro);
  ok(meia && meia.pelaMetade === true && meia.desfaz === true && meia.folhas.primeiraFolha === 60530 && lv.filter((x) => x.pelaMetade).length === 2, "o livro: a linha diz \"pela metade\" e oferece o desfazer", lv);

  console.log("== 5. lançar e mandar o repasse a partir do recibo do meio ==");
  irPara("2027-01-05T15:00:00Z");
  await desfazer(await saidaDe(60151));   // ficam o inteiro e o do meio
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
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "0,00" });
  ok(r.status === 200, "e aceito, com o recibo", r.body);
  r = await desfazer(registro);
  ok(r.status === 422 && /já tem recibo lançado/.test(r.body.mensagem), "depois de lançar, a entrega não se desfaz mais", r.body);
  ok((await livroInteiro()).find((x) => x.id === registro).desfaz === false, "e o livro já não oferece");

  console.log("== 6. mais de um bloco com recibo em branco: a tesouraria escolhe ==");
  const pl = async (busca = {}, tok = local) => (await GET(HL, "", tok, busca)).body;
  const agoraDaArea = async () => (await GET(HL, "area", area, {})).body.congregacoes.find((c) => c.id === VILA_NOVA).agora.folha;
  await entregar(63060, VILA_NOVA, "2027-01-05");   // no meio do uso do 60.501, um maior e um menor
  r = await entregar(60060, VILA_NOVA, "2027-01-05");
  let p = await pl();
  ok(r.status === 200 && p.proxima.folha === 60532 && p.tira.primeiraFolha === 60501 && (await agoraDaArea()) === 60532, "receber outros dois começados não muda o bloco em uso (nem no painel da área)", p.proxima);
  ok(JSON.stringify(p.blocos) === JSON.stringify([[60051, 60100, 60060], [60501, 60550, 60532], [61001, 61050, 61001], [63051, 63100, 63060]].map(([a, u, x]) => ({ primeiraFolha: a, ultimaFolha: u, proxima: x }))),
    "a planilha traz os blocos com recibo em branco e o próximo de cada um", p.blocos);
  p = await pl({ bloco: 63051 });
  ok(p.proxima.folha === 63060 && p.tira.primeiraFolha === 63051 && p.tira.posicoes.filter((x) => x === "antes-do-sistema").length === 9, "escolhido o 63.051: a próxima e a tira são dele", p.proxima);
  for (const lixo of ["abc", "-1", "0", "1 OR 1=1", "64001", "99999951"]) ok((await pl({ bloco: lixo })).proxima.folha === 60532, `um bloco que não é dela (${lixo}): fica o de agora`);
  r = await salvar([linha(63061, "10,00")]);
  ok(r.status === 422 && /a próxima folha deste bloco é a 63\.060/.test(r.body.mensagem), "no bloco escolhido, a ordem dos recibos continua obrigatória", r.body);
  r = await salvar([linha(63060, "30,00")]);
  p = await pl();
  ok(r.status === 200 && p.proxima.folha === 63061 && (await agoraDaArea()) === 63061, "lançado nele, ele passa a ser o de agora, na planilha e no painel da área", p.proxima);
  ok((await pl({ congregacaoId: VILA_NOVA, bloco: 60501 }, geral)).proxima.folha === 60532, "a Geral, lançando pela congregação, também escolhe");
  r = await salvar([linha(60532, "20,00")]);
  p = await pl();
  ok(r.status === 200 && p.proxima.folha === 60533, "de volta ao 60.501: vale o usado por último", p.proxima);
  r = await POST(HB, "folha", geral, { folha: 60533, oQueAconteceu: "cancelada", observacao: "x" });
  ok(r.status === 200 && r.body.mensagem === "Folha 60.533 (33ª do bloco 60.501 a 60.550) registrada como cancelada.", "a mensagem diz a faixa do bloco", r.body);
  await entregar(62030, CENTRAL, "2027-01-05");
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
  r = await GET(HB, "rastreio", geral, { folha: 60505 });
  ok(r.body.contagem.lancadas === 3 && r.body.contagem.livres === 17 && r.body.primeiraEmBranco === 60534, "o rastreio conta só a parte do sistema", r.body);

  console.log("== 8. a devolução ==");
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: true, primeiraEmBranco: 60520 });
  ok(r.status === 422, "devolver a partir de um recibo de antes do sistema: recusado", r.body);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: true, primeiraEmBranco: 60534 });
  ok(r.status === 200, "volta em parte, com o 60.534 em branco", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 60540, congregacaoId: CENTRAL, pessoa, data: "2027-01-05" });
  ok(r.status === 422 && /volta a sair pela folha 60\.534/.test(r.body.mensagem), "o que voltou em parte só sai pela primeira livre", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 60534, congregacaoId: CENTRAL, pessoa, data: "2027-01-05" });
  ok(r.status === 200, "e sai de novo para outra congregação", r.body);
  r = await GET(HB, "folhas", geral, { bloco: id });
  ok(r.body.bloco.usadosAntes.ultimaFolha === 60529 && r.body.bloco.livres === 17, "os de antes continuam os 29, na entrega nova também", r.body.bloco);
  r = await POST(HB, "devolver", geral, { primeiraFolha: 60501, pessoa, parcial: false });
  ok(r.status === 200 && (await bloco(60501)).Situacao === "DEVOLVIDO", "a devolução completa fecha o bloco", r.body);
  r = await entregar(60520, VILA_NOVA, "2027-01-05");
  ok(r.status === 422 && /voltou completo/.test(r.body.mensagem), "o bloco fechado não sai de novo", r.body);

  console.log("== 9. o mês fecha ==");
  irPara("2027-01-31T15:00:00Z");
  r = await GET(HR, "", local, {});
  const doMes = r.body.proximo;
  ok(r.status === 200 && doMes.lancado === 5000, "o 2º repasse: os R$ 30,00 e os R$ 20,00 lançados depois do 1º", r.body);
  irPara("2027-02-03T15:00:00Z");
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 200, "o último de janeiro mandado: as folhas de antes não pedem lançamento", r.body);
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "0,00" });
  ok(r.status === 200 && /O relatório de janeiro fechou/.test(r.body.mensagem), "o relatório de janeiro fechou", r.body);
  r = await GET(HL, "area", area, {});
  const fev = r.body.congregacoes.find((c) => c.id === VILA_NOVA);
  ok(!fev.precisa.some((p) => /sem destino/.test(p)), "em fevereiro, nada sem destino no painel da área", fev);
  fim("e2e-316 (o bloco pela metade, na entrega)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-316"); });
