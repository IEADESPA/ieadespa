// e2e-208-financeiro-caixa.js — FASE 10, Financeiro (módulo 2), parte 6: O CAIXA ÚNICO (tela r21-caixa, opção 1, só da Tesouraria Geral), contra o
// SQL Server de verdade. Base: cenario-200, com a 207 e a 208 aplicadas aqui (a 208 duas vezes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-208-financeiro-caixa.js
// Cobre:
// - a migração 208: a tabela, os CHECKs (o valor, o como, o nome do comprovante) e a 208 rodada de novo sobre dados;
// - o dia: o livro de hoje (o repasse aceito com a espécie e o Pix, o "repassou por Pix", a espécie que virou Pix), as duas contas e o passo;
// - virar Pix: a espécie toda do caixa, com a foto do comprovante (guardada no armazém de mentira), a auditoria, o comprovante assinado;
// - a bateria de segurança: cada nível, o "403 igual" em qualquer ação, o 404 do comprovante que não existe, lixo em cada campo (nada gravado e
//   nenhuma foto guardada) e a corrida (duas viradas juntas: uma vence, a espécie nunca fica negativa).
// O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o mês de agora é março; o anterior, fevereiro). Com o
// relógio de verdade, em janeiro de 2027 o anterior seria dezembro de 2026, que a virada recusa.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr } = L;

// o armazém de mentira (no LocalDB o Blob não existe): conta o que subiu e o que saiu
const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarComprovanteCaixa = async (buffer, tipo) => { const nome = `cxa-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const H = require(path.join(API, "FinCaixa/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const ANA = 7900201, BRUNO = 7900202;
// uma foto de verdade (PNG de 1 ponto): o conteúdo é conferido pela assinatura
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const FOTO = { tipo: "image/png", base64: PNG };

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), ano = Number(hoje.slice(0, 4));
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted/i.test(String(e.message)); }
}
const TABELAS = ["FinCaixaViradas", "FinRepasses", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const salvar = (token, congregacaoId, dia, linhas) => POST(HL, "salvar", token, { congregacaoId, dia, linhas });
const linha = (folha, tipo, forma, valor, membroId, extra = {}) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}), ...extra });
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const virar = (token, corpo) => POST(H, "virar", token, corpo);
const painel = () => GET(H, "", geral, {});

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

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);

  console.log("== a migração 208 (sobre a 207) ==");
  await aplicarMigracao(207);
  await aplicarMigracao(208);
  await aplicarMigracao(208);
  // o deploy roda todas antes do código: a 219 (as despesas pagas no caixa, #137) e a 235 (a fixa sai antes de dividir, #217)
  for (const n of [209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await aplicarMigracao(n);
  ok(!!(await escalar(`SELECT OBJECT_ID(N'dbo.FinCaixaViradas', N'U')`)), "a tabela FinCaixaViradas existe (a 208 rodou duas vezes)");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN ('IX_FinCaixaViradas_AnotadoEm', 'IX_FinRepasses_AceitoEm')`)) === 2, "os 2 índices do livro do dia");
  const ins = (v, como, nome, tipo) => `INSERT INTO FinCaixaViradas (Valor, Como, ComprovanteNome, ComprovanteTipo, AnotadoPor) VALUES (${v}, N'${como}', N'${nome}', N'${tipo}', ${TESOUREIRO_GERAL})`;
  ok(await recusaNoBanco(ins(0, "BANCO", "cxa-1", "image/png")), "valor zero é recusado");
  ok(await recusaNoBanco(ins(-5, "BANCO", "cxa-1", "image/png")), "valor negativo é recusado");
  ok(await recusaNoBanco(ins(5, "COFRE", "cxa-1", "image/png")), "um \"como\" fora de BANCO e PIX é recusado (pelo CHECK)");
  ok(await recusaNoBanco(ins(5, "PIX", "sug-1", "image/png")), "um comprovante de outro módulo (sem \"cxa-\") é recusado");
  ok(await recusaNoBanco(ins(5, "PIX", "cxa-1", "text/html")), "um tipo de arquivo fora de foto e PDF é recusado");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinCaixaViradas`)) === 0, "nada ficou gravado");

  console.log("== a porta: só a Tesouraria Geral ==");
  const proibidos = [];
  for (const [quem, tok] of [["a congregação", local], ["a área", area], ["a Geral sem financeiro", geralSemFinanceiro]]) {
    for (const [m, acao, corpo] of [["GET", "", null], ["POST", "virar", { como: "BANCO", valor: 1, comprovante: FOTO }], ["GET", "comprovante", null], ["GET", "nao-existe", null], ["POST", "", {}]]) {
      const r = m === "GET" ? await GET(H, acao, tok, acao === "comprovante" ? { id: "1" } : {}) : await POST(H, acao, tok, corpo);
      proibidos.push({ quem, acao: `${m} ${acao}`, status: r.status, body: r.body });
    }
  }
  ok(proibidos.every((x) => x.status === 403), "a congregação, a área e quem não tem financeiro: 403 em toda ação (até a que não existe)", proibidos.filter((x) => x.status !== 403));
  const corpos403 = new Set(proibidos.filter((x) => x.quem !== "a Geral sem financeiro").map((x) => JSON.stringify(x.body)));
  ok(corpos403.size === 1, "o mesmo 403 para o que existe e o que não existe", [...corpos403]);
  ok((await GET(H, "", null, {})).status === 401 && (await virar(null, { como: "BANCO" })).status === 401, "sem sessão: 401");
  ok((await GET(H, "nao-existe", geral, {})).status === 404 && (await POST(H, "", geral, {})).status === 404, "a Geral numa ação que não existe: 404");
  ok(guardadas.length === 0, "nenhuma foto subiu");

  console.log("== o dia sem nada ==");
  let r = await painel();
  ok(r.status === 200 && r.body.hoje === hoje && r.body.passo === 1 && r.body.livro.length === 0
    && JSON.stringify(r.body.contas) === JSON.stringify({ especie: 0, pixHoje: 0, pixDireto: 0, especieVirou: 0, recibos: 0, congregacoes: 0, viradas: 0, horasViradas: [] }),
    "o caixa vazio: o passo 1, as contas em zero, o livro vazio", r.body);
  r = await virar(geral, { como: "BANCO", valor: 0, comprovante: FOTO });
  ok(r.status === 422 && r.body.mensagem === "Não há espécie no caixa para virar Pix." && guardadas.length === 0, "sem espécie, nada a virar (e a foto não sobe)", r.body);

  // o F1 do portão de 10/12/2026: o roteiro roda na PRODUÇÃO, com o relógio em março de 2027 (a issue #152), onde o mês de agora e o anterior já
  // são depois da virada (a recusa do que é de 2026 está provada no e2e-204, 206, 207 e 212)
  console.log("== o cenário: Vila Nova repassa (espécie e Pix) e a Central só por Pix ==");
  r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: diaAnt("02") })).status === 200, "o 1.401 entregue a Vila Nova");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { nome: "Rute Santos" }, data: diaAnt("02") })).status === 200, "o 1.402 entregue à Central");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Caixa', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Caixa', ${VILA_NOVA}, 'ATIVO')`);
  r = await salvar(local, VILA_NOVA, diaAnt("05"), [
    linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA, { voluntaria: "20,00" }), linha(70052, "DIZIMO", "PIX", "50,00", BRUNO), linha(70053, "OFERTA_CULTO", "ESPECIE", "30,00")]);
  ok(r.status === 200, `Vila Nova lançou 3 folhas em ${diaAnt("05")} (espécie R$ 150,00, Pix R$ 50,00)`, r.body);
  r = await POST(HR, "mandar", local, { vaiLevar: "100,00", ultimo: true });
  ok(r.status === 200, "Vila Nova manda o último de " + R.nomeDoMes(anterior) + ", levando R$ 100,00", r.body);
  const idVila = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${VILA_NOVA}`));
  r = await POST(HR, "aceitar", geral, { id: idVila, entregue: "100,00" });
  ok(r.status === 200 && r.body.recibo === `${ano}-0001`, "a Geral aceita: recibo 0001", r.body);
  r = await salvar(geral, CENTRAL, hoje, [linha(70101, "OFERTA_CULTO", "PIX", "70,00")]);
  ok(r.status === 200, "a Central lança uma oferta por Pix hoje", r.body);
  r = await POST(HR, "mandar", geral, { congregacaoId: CENTRAL, vaiLevar: "0,00", ultimo: false });
  ok(r.status === 200, "a Geral manda pela Central (tudo em Pix)", r.body);
  const idCentral = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${CENTRAL}`));
  ok((await POST(HR, "aceitar", geral, { id: idCentral, entregue: "0,00" })).status === 200, "e aceita: recibo 0002");

  console.log("== o livro de hoje e as contas ==");
  const quemVila = await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${TESOUREIRA_LOCAL}`);
  r = await painel();
  let lv = r.body.livro;
  ok(r.status === 200 && r.body.passo === 3 && lv.length === 2, "com espécie no caixa: o passo 3 e 2 linhas no livro", r.body);
  ok(lv[0].tipo === "repasse" && lv[0].id === idVila && lv[0].titulo === `Vila Nova E2E · ${quemVila}` && lv[0].sub === `recibo nº ${ano}-0001 · retido R$ 50,00`
    && lv[0].especie === 10000 && lv[0].pix === 5000 && /^\d{2}h\d{2}$/.test(lv[0].hora), "Vila Nova: quem trouxe, o recibo, o retido, a espécie e o Pix", lv[0]);
  ok(lv[1].titulo === "Central E2E · repassou por Pix" && lv[1].sub === `recibo nº ${ano}-0002` && lv[1].especie === null && lv[1].pix === 7000, "a Central: repassou por Pix", lv[1]);
  ok(JSON.stringify(r.body.contas) === JSON.stringify({ especie: 10000, pixHoje: 12000, pixDireto: 12000, especieVirou: 0, recibos: 2, congregacoes: 2, viradas: 0, horasViradas: [] }),
    "a espécie no caixa R$ 100,00; o Pix de hoje R$ 120,00", r.body.contas);

  console.log("== virar Pix: as recusas (nada gravado, nenhuma foto) ==");
  let antes = await retrato();
  ok((await virar(geral, { como: "BANCO", valor: 10000 })).body.mensagem === "Anexe a foto do comprovante do depósito ou do Pix.", "sem a foto: 422");
  ok((await virar(geral, { como: "BANCO", valor: 10000, comprovante: { tipo: "text/html", base64: PNG } })).body.mensagem === "O anexo precisa ser uma foto (JPEG, PNG ou WebP) ou um PDF.", "um HTML: 422");
  ok((await virar(geral, { como: "BANCO", valor: 10000, comprovante: { tipo: "image/jpeg", base64: PNG } })).status === 422, "um PNG dizendo que é JPEG: 422 (o conteúdo é conferido)");
  r = await virar(geral, { como: "MALOTE", valor: 10000, comprovante: FOTO });
  ok(r.status === 422 && r.body.mensagem === "Escolha como a espécie virou Pix: levou ao banco ou fez um Pix com ela.", "um \"como\" que não existe: 422", r.body);
  r = await virar(geral, { como: "BANCO", valor: 9999, comprovante: FOTO });
  ok(r.status === 409 && r.body.mensagem === "A espécie do caixa mudou: agora são R$ 100,00. Confira e anote de novo.", "a tela velha (outro valor): 409 com o de agora", r.body);
  const lixo = [];
  for (const v of LIXO) {
    for (const corpo of [{ como: v, valor: 10000, comprovante: FOTO }, { como: "PIX", valor: v, comprovante: FOTO }, { como: "PIX", valor: 10000, comprovante: v }, v]) {
      const x = await virar(geral, corpo);
      if (![409, 422].includes(x.status)) lixo.push({ corpo: JSON.stringify(corpo).slice(0, 80), status: x.status, body: x.body });
    }
  }
  ok(lixo.length === 0, `lixo em cada campo (${LIXO.length * 4} chamadas): só 409 ou 422`, lixo.slice(0, 5));
  ok((await retrato()) === antes && guardadas.length === 0, "nenhuma recusa gravou nada nem subiu foto", guardadas);

  console.log("== virar Pix: a espécie de Vila Nova foi ao banco ==");
  r = await virar(geral, { como: "BANCO", valor: 10000, comprovante: FOTO });
  ok(r.status === 201 && r.body.sucesso === true && r.body.mensagem === "Anotado: R$ 100,00 da espécie viraram Pix na conta geral.", "201, anotado", r.body);
  const vir = await um(`SELECT * FROM FinCaixaViradas WHERE ViradaId = ${Number(r.body.id)}`);
  ok(vir && Math.round(Number(vir.Valor) * 100) === 10000 && vir.Como === "BANCO" && vir.ComprovanteNome === guardadas[0].nome && vir.ComprovanteTipo === "image/png"
    && Number(vir.AnotadoPor) === TESOUREIRO_GERAL && guardadas.length === 1 && guardadas[0].bytes > 60 && apagadas.length === 0,
    "a linha com o valor, o como, a foto guardada e quem anotou", { vir, guardadas });
  r = await painel();
  lv = r.body.livro;
  ok(r.body.passo === 4 && lv.length === 3 && lv[2].tipo === "virada" && lv[2].titulo === "A espécie virou Pix" && lv[2].sub === "na conta geral"
    && lv[2].especie === -10000 && lv[2].pix === 10000, "o livro: a espécie desce e o Pix sobe; o passo 4 (o fim do dia)", lv[2]);
  ok(JSON.stringify(r.body.contas) === JSON.stringify({ especie: 0, pixHoje: 22000, pixDireto: 12000, especieVirou: 10000, recibos: 2, congregacoes: 2, viradas: 1, horasViradas: [lv[2].hora] }),
    "a espécie no caixa R$ 0,00; no banco R$ 220,00", r.body.contas);
  r = await virar(geral, { como: "PIX", valor: 0, comprovante: FOTO });
  ok(r.status === 422 && r.body.mensagem === "Não há espécie no caixa para virar Pix." && guardadas.length === 1, "de novo: não há espécie (nada sobe)", r.body);

  console.log("== o comprovante ==");
  r = await GET(H, "comprovante", geral, { id: String(vir.ViradaId) });
  ok(r.status === 200 && r.body.url === `https://blob.e2e/documentos/${vir.ComprovanteNome}?sas=teste` && r.body.tipo === "image/png", "o endereço assinado da foto", r.body);
  const nada = await GET(H, "comprovante", geral, { id: "999999" });
  ok(nada.status === 404 && igual(nada, await GET(H, "comprovante", geral, { id: "abc" })) && igual(nada, await GET(H, "comprovante", geral, { id: "1 OR 1=1" }))
    && igual(nada, await GET(H, "comprovante", geral, {})), "o que não existe, o lixo e a injeção: o mesmo 404", nada);

  console.log("== a corrida: duas viradas juntas ==");
  r = await salvar(local, VILA_NOVA, hoje, [linha(70054, "OFERTA_CULTO", "ESPECIE", "40,00")]);
  ok(r.status === 200, "Vila Nova lança R$ 40,00 em espécie hoje", r.body);
  ok((await POST(HR, "mandar", local, { vaiLevar: "40,00", ultimo: false })).status === 200, "e manda");
  const id2 = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${VILA_NOVA} AND Situacao = 'MANDADO'`));
  ok((await POST(HR, "aceitar", geral, { id: id2, entregue: "40,00" })).status === 200, "a Geral aceita: R$ 40,00 no caixa");
  const [v1, v2] = await disparar([{ handler: "finCaixa", acao: "virar", token: TOK_GERAL, corpo: { como: "BANCO", valor: 4000, comprovante: FOTO } },
    { handler: "finCaixa", acao: "virar", token: TOK_GERAL, corpo: { como: "PIX", valor: 4000, comprovante: FOTO } }]);
  const soma = Math.round(Number(await escalar(`SELECT SUM(Valor) FROM FinCaixaViradas`)) * 100);
  ok([v1.status, v2.status].sort().join(",") === "201,422" && Number(await escalar(`SELECT COUNT(*) FROM FinCaixaViradas`)) === 2 && soma === 14000,
    "duas viradas juntas: uma vence, a outra 422 (não há mais espécie); a espécie nunca fica negativa", [v1, v2, soma]);
  r = await painel();
  ok(r.body.contas.especie === 0 && r.body.contas.viradas === 2 && r.body.contas.especieVirou === 14000, "o caixa em zero depois da corrida", r.body.contas);

  console.log("== a 208 de novo, sobre os dados ==");
  antes = await retrato();
  await aplicarMigracao(208);
  ok((await retrato()) === antes, "a 208 rodada de novo não muda nada");

  console.log("== a trilha da auditoria ==");
  const aud = await q(`SELECT Acao, DadosDepois FROM AuditLog WHERE Acao = 'FIN_CAIXA_VIROU_PIX'`);
  ok(aud.length === 2 && aud.every((a) => !/cxa-/.test(String(a.DadosDepois))), "2 viradas na auditoria, sem o nome do arquivo", aud);

  fim("e2e-208 (o caixa único)");
})().catch((e) => { console.error("ERRO", e); process.exit(1); });
