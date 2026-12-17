// e2e-216-financeiro-contribuicoes.js — FASE 10, Financeiro (módulo 2), parte 11a (issue #134): "MINHAS CONTRIBUIÇÕES" (a rota MinhasContribuicoes,
// minhas-contribuicoes/{matricula}) contra o SQL Server de verdade. Tela aprovada: rodada 37, "r37-contribuicoes", opção 1.
// Base: cenario-200 (a 200 a 212 e a 217; o roteiro aplica a 213 a 215, as que o código de hoje lê), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-216-financeiro-contribuicoes.js
// Cobre:
// - o que a tesouraria lançou no nome do membro (FinLancamentos.MembroId): o dízimo (com a oferta voluntária junto) e a oferta voluntária; a oferta de
//   culto, o nome só digitado e a folha sem valor ficam de fora; mês a mês pelo mês em que soma (o dízimo de fevereiro entregue em 30/01);
// - desde 01/01/2027 (decisão de 08/12): o entregue em dezembro de 2026 não aparece; antes de 01/01/2027 a lista não começou (nada aparece);
// - os Pix dele: o ligado a um recibo lançado (marca o recibo, conta uma vez), o ligado com a folha ainda não lançada (já é o recibo de papel), o
//   esperando (no mês do Pix, fora do total), o não confirmado (o dia em Brasília e o motivo); o Pix de outra pessoa não aparece;
// - a bateria de segurança: só a própria matrícula (a tesoureira, a Geral e outro membro: 403, igual para quem existe e quem não existe), sem sessão
//   401, a matrícula malformada e o lixo (400/403, nunca 200 nem 500), o método errado 405; a leitura não grava nada.
// Os dias de 2027 são conferidos pela consulta de verdade (finContribuicoesDb.contribuicoes, com o dia de hoje dado); a rota usa o dia de agora.
// Dados de mentira.
const fs = require("fs");
const L = require("./lib");
const { q, escalar, ok, fim, POST, GERAL, LIDER, PIN, API, path, LIXO, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const H = require(path.join(API, "MinhasContribuicoes/index.js"));
const DB = require(path.join(API, "shared/finContribuicoesDb.js"));
const { getPool } = require(path.join(API, "shared/db.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);

// os membros de mentira (a faixa 7.900.2xx não existe na base)
const MARCIA = 7900201, PEDRO = 7900202, CLARA = 7900203, NINGUEM = 7999999;
const hoje = hojeBr(), anterior = R.mesAnterior(R.mesDe(hoje));
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const idDo = (numero) => escalar(`SELECT BlocoId FROM FinBlocos WHERE Numero = ${numero}`);
const saidaDo = (blocoId) => escalar(`SELECT RegistroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = ${blocoId}`);

// a página do membro: a rota minhas-contribuicoes/{matricula} (a matrícula chega em texto, como no HTTP)
async function ver(token, matricula, metodo = "GET") {
  const ctx = { bindingData: { matricula: matricula == null ? matricula : String(matricula) }, log: { error() { }, info() { }, warn() { }, verbose() { } } };
  await H(ctx, { method: metodo, query: {}, body: metodo === "GET" ? undefined : { membroId: CLARA }, headers: token ? { "x-auth-token": token } : {} });
  return ctx.res || { status: 0, body: null };
}
// uma migração (sql/migrations/NNN_*.sql), lote a lote, como o executor do deploy (o mesmo ajudante dos roteiros 212 a 219)
async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
// a consulta de verdade num dia dado
const naData = async (membroId, dia) => DB.contribuicoes(await getPool(), { membroId, hoje: dia });

const TABELAS = ["FinLancamentos", "FinFolhas", "FinDizimosDigitais", "Notificacoes", "AuditLog"];
async function retratoFin() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await q(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}

// um lançamento direto no banco (o salvar da planilha só aceita o mês aberto de agora; aqui o dia é de 2027): a folha lançada e a linha
async function lancar({ folha, bloco, saida, congregacao, dia, referente = "ESTE_MES", tipo, forma = "ESPECIE", valor, voluntaria = null, membro = null, nome = null }) {
  const soma = referente === "ESTE_MES" ? `${dia.slice(0, 8)}01` : R.mesSeguinte(`${dia.slice(0, 8)}01`);
  await q(`INSERT INTO FinFolhas (BlocoId, Folha, Destino, RegistradoPor, SaidaId) VALUES (${bloco}, ${folha}, 'LANCADA', ${TESOUREIRA_LOCAL}, ${saida});
    INSERT INTO FinLancamentos (CongregacaoId, BlocoId, Folha, SaidaId, Dia, Referente, MesSoma, Tipo, Forma, Valor, Voluntaria, MembroId, NomeDigitado, RegistradoPor)
    VALUES (${congregacao}, ${bloco}, ${folha}, ${saida}, '${dia}', '${referente}', '${soma}', ${tipo ? `'${tipo}'` : "NULL"}, ${tipo ? `'${forma}'` : "NULL"},
      ${valor === null ? "NULL" : valor}, ${voluntaria === null ? "NULL" : voluntaria}, ${membro === null ? "NULL" : membro}, ${nome === null ? "NULL" : `N'${nome}'`}, ${TESOUREIRA_LOCAL})`);
  return Number(await escalar(`SELECT LancamentoId FROM FinLancamentos WHERE Folha = ${folha}`));
}
// um Pix direto no banco, em cada situação
async function pix({ membro, congregacao = VILA_NOVA, valor, pixEm, situacao = "INFORMADO", folha = null, bloco = null, saida = null, motivo = null, excluidoEm = null }) {
  const ligado = situacao === "LIGADO", excluido = situacao === "EXCLUIDO";
  return Number(await escalar(`INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm, Situacao, Folha, BlocoId, SaidaId, LigadoPor, LigadoEm, LigadoPelaGeral, Motivo, ExcluidoPor, ExcluidoEm)
    OUTPUT INSERTED.DizimoDigitalId
    VALUES (${membro}, ${congregacao}, ${valor}, '${pixEm}', N'${situacao}', ${ligado ? folha : "NULL"}, ${ligado ? bloco : "NULL"}, ${ligado ? saida : "NULL"},
      ${ligado ? TESOUREIRA_LOCAL : "NULL"}, ${ligado ? "SYSUTCDATETIME()" : "NULL"}, ${ligado ? 0 : "NULL"}, ${excluido ? `N'${motivo}'` : "NULL"}, ${excluido ? TESOUREIRA_LOCAL : "NULL"},
      ${excluido ? `'${excluidoEm}'` : "NULL"})`));
}

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);
  // o deploy roda todas as migrações antes do código: a página lê os meses fechados pelo Conselho (FinMesesFechamento, da 215). Sem elas o roteiro
  // parava na 7ª verificação com o erro 208 (a issue #181)
  console.log("== as migrações 213 a 215 ==");
  for (const n of [213, 214, 215]) await aplicarMigracao(n);

  console.log("== o cenário: o lote, os blocos de Vila Nova e da Central, os membros ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: `${anterior.slice(0, 8)}01` })).status === 200, "chegaram os blocos até a 75.000");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: `${anterior.slice(0, 8)}02` })).status === 200,
    "o 1.401 (70.051 a 70.100) entregue a Vila Nova");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { nome: "Rute Santos" }, data: `${anterior.slice(0, 8)}02` })).status === 200,
    "o 1.402 (70.101 a 70.150) entregue à Central");
  const b1401 = await idDo(1401), b1402 = await idDo(1402), s1401 = await saidaDo(b1401), s1402 = await saidaDo(b1402);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, Sexo) VALUES
    (${MARCIA}, N'Márcia Alves Teste', ${VILA_NOVA}, 'ATIVO', N'F'), (${PEDRO}, N'Pedro Rocha Teste', ${VILA_NOVA}, 'ATIVO', N'M'), (${CLARA}, N'Clara Nunes Teste', ${CENTRAL}, 'ATIVO', NULL)`);

  const vn = { bloco: b1401, saida: s1401, congregacao: VILA_NOVA };
  const ids = {};
  ids.dezembro = await lancar({ ...vn, folha: 70051, dia: "2026-12-20", tipo: "DIZIMO", valor: 100, membro: MARCIA });
  ids.jan5 = await lancar({ ...vn, folha: 70052, dia: "2027-01-05", tipo: "DIZIMO", valor: 300, voluntaria: 20, membro: MARCIA });
  ids.jan15 = await lancar({ ...vn, folha: 70053, dia: "2027-01-15", tipo: "DIZIMO", forma: "PIX", valor: 200, membro: MARCIA });
  ids.jan28 = await lancar({ ...vn, folha: 70054, dia: "2027-01-28", tipo: "DIZIMO", valor: 160, membro: MARCIA });
  ids.jan30 = await lancar({ ...vn, folha: 70055, dia: "2027-01-30", referente: "MES_POSTERIOR", tipo: "DIZIMO", valor: 300, membro: MARCIA });
  ids.fev10 = await lancar({ ...vn, folha: 70056, dia: "2027-02-10", tipo: "OFERTA_VOLUNTARIA", valor: 40, membro: MARCIA });
  ids.culto = await lancar({ ...vn, folha: 70057, dia: "2027-01-12", tipo: "OFERTA_CULTO", valor: 50, membro: MARCIA });
  ids.digitado = await lancar({ ...vn, folha: 70058, dia: "2027-01-12", tipo: "OFERTA_VOLUNTARIA", valor: 25, nome: "Márcia Alves Teste" });
  ids.marca = await lancar({ ...vn, folha: 70059, dia: "2027-02-01", referente: "MES_POSTERIOR", tipo: null, valor: null });
  ids.clara = await lancar({ bloco: b1402, saida: s1402, congregacao: CENTRAL, folha: 70101, dia: "2027-01-07", tipo: "DIZIMO", valor: 999, membro: CLARA });
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos`)) === 10, "10 lançamentos de mentira (8 de Vila Nova em nome da Márcia ou sem nome, 1 da Clara, 1 só a marca)");

  const pixLigado = await pix({ membro: MARCIA, valor: 200, pixEm: "2027-01-15T09:10:00", situacao: "LIGADO", folha: 70053, bloco: b1401, saida: s1401 });
  const pixSoPapel = await pix({ membro: MARCIA, valor: 75, pixEm: "2027-02-03T19:00:00", situacao: "LIGADO", folha: 70060, bloco: b1401, saida: s1401 });
  const pixEsperando = await pix({ membro: MARCIA, valor: 200, pixEm: "2027-02-14T20:05:00" });
  const MOTIVO = "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.062";
  // não confirmado às 22h30 de 16/02 em Brasília (01h30 de 17/02 em UTC, como o SYSUTCDATETIME grava)
  const pixNao = await pix({ membro: MARCIA, valor: 200, pixEm: "2027-02-14T08:00:00", situacao: "EXCLUIDO", motivo: MOTIVO, excluidoEm: "2027-02-17T01:30:00" });
  await pix({ membro: MARCIA, valor: 90, pixEm: "2026-12-20T10:00:00" });
  await pix({ membro: MARCIA, valor: 91, pixEm: "2026-12-21T10:00:00", situacao: "EXCLUIDO", motivo: "antigo", excluidoEm: "2026-12-22T12:00:00" });
  const pixClara = await pix({ membro: CLARA, congregacao: CENTRAL, valor: 55, pixEm: "2027-02-01T10:00:00" });
  ok(pixLigado > 0 && pixSoPapel > 0 && pixEsperando > 0 && pixNao > 0 && pixClara > 0, "7 Pix de mentira (5 da Márcia de 2027 e de 2026, 1 da Clara)");

  console.log("== a Márcia em 22/02/2027 (o dia do desenho) ==");
  let m = await naData(MARCIA, "2027-02-22");
  ok(m.sucesso === true && m.comecou === true && m.ano === 2027 && m.inicio === "2027-01-01" && m.hoje === "2027-02-22", "começou: o ano de 2027, desde 01/01/2027", m);
  ok(m.congregacao === "Vila Nova E2E" && m.sexo === "F" && m.conta === "Conta geral da Igreja (Pix pelo CNPJ)", "a congregação e o sexo do cadastro, a conta do Pix", m);
  ok(JSON.stringify(m.meses.map((x) => [x.mes, x.recibos.length, x.total, x.fechadoEm])) === JSON.stringify([["2027-02", 3, 41500, null], ["2027-01", 3, 68000, null]]),
    "fevereiro (3 recibos, R$ 415,00) e janeiro (3, R$ 680,00), os dois abertos (o fechamento do Conselho vem na 11b)", m.meses.map((x) => [x.mes, x.recibos.length, x.total]));
  const jan = m.meses[1], fev = m.meses[0];
  ok(JSON.stringify(jan.recibos.map((x) => [x.id, x.dia, x.folha, x.bloco, x.valor, x.dizimo, x.voluntaria, x.forma, x.pixInformado])) === JSON.stringify([
    [ids.jan5, "2027-01-05", 70052, 1401, 32000, 30000, 2000, "ESPECIE", false], [ids.jan15, "2027-01-15", 70053, 1401, 20000, 20000, 0, "PIX", true],
    [ids.jan28, "2027-01-28", 70054, 1401, 16000, 16000, 0, "ESPECIE", false]]),
    "janeiro: o dízimo com a oferta voluntária (R$ 320,00), o dízimo por Pix ligado ao Pix dela (conta uma vez), o dízimo de 28/01; no bloco 1.401", jan.recibos);
  ok(JSON.stringify(fev.recibos.map((x) => [x.id, x.dia, x.referente, x.mesSoma, x.folha, x.valor, x.tipo, x.pixInformado])) === JSON.stringify([
    [ids.jan30, "2027-01-30", "MES_POSTERIOR", "2027-02", 70055, 30000, "DIZIMO", false], [`p${pixSoPapel}`, "2027-02-03", "ESTE_MES", "2027-02", 70060, 7500, "DIZIMO", true],
    [ids.fev10, "2027-02-10", "ESTE_MES", "2027-02", 70056, 4000, "OFERTA_VOLUNTARIA", false]]),
    "fevereiro: o dízimo de fevereiro entregue em 30/01, o Pix ligado à folha 70.060 ainda não lançada (já é o recibo de papel), a oferta voluntária", fev.recibos);
  ok(JSON.stringify(fev.pix) === JSON.stringify([{ id: pixEsperando, valor: 20000, pixEm: "2027-02-14T20:05" }]) && jan.pix.length === 0 && m.esperando === 1,
    "o Pix esperando o recibo, em fevereiro (fora do total); 1 esperando", { fev: fev.pix, esperando: m.esperando });
  ok(JSON.stringify(m.naoConfirmados) === JSON.stringify([{ id: pixNao, valor: 20000, pixEm: "2027-02-14T08:00", excluidoEm: "2027-02-16", motivo: MOTIVO }]),
    "o Pix não confirmado: o dia em Brasília (16/02, não o 17/02 do UTC) e o motivo; o de dezembro de 2026 fica de fora", m.naoConfirmados);
  ok(JSON.stringify(m.noAno) === JSON.stringify({ total: 109500, recibos: 6, ate: "2027-02" }), "o ano: R$ 1.095,00 em 6 recibos, até fevereiro", m.noAno);
  const todos = m.meses.flatMap((x) => x.recibos.map((y) => y.id));
  ok(![ids.dezembro, ids.culto, ids.digitado, ids.marca, ids.clara].some((id) => todos.includes(id)),
    "de fora: o dízimo de 20/12/2026, a oferta de culto, o nome só digitado, a folha sem valor e o dízimo da Clara", todos);
  ok(!m.meses.some((x) => x.pix.some((p) => p.id === pixClara)), "o Pix da Clara não aparece para a Márcia");

  console.log("== outros dias e outras pessoas ==");
  m = await naData(MARCIA, "2027-03-05");
  ok(JSON.stringify(m.meses.map((x) => [x.mes, x.recibos.length])) === JSON.stringify([["2027-03", 0], ["2027-02", 3], ["2027-01", 3]]), "em março, o mês de agora aparece vazio no alto", m.meses.map((x) => x.mes));
  m = await naData(MARCIA, "2026-12-08");
  ok(m.comecou === false && m.meses.length === 0 && m.esperando === 0 && m.naoConfirmados.length === 0 && m.noAno.total === 0,
    "antes de 01/01/2027 a lista não começou: nada aparece (nem o que tem data de 2027)", m);
  m = await naData(PEDRO, "2027-02-22");
  ok(m.sexo === "M" && JSON.stringify(m.meses.map((x) => [x.mes, x.recibos.length, x.total])) === JSON.stringify([["2027-02", 0, 0]]) && m.noAno.recibos === 0,
    "o Pedro, sem nada no nome: só o mês de agora, vazio", m);
  m = await naData(CLARA, "2027-02-22");
  ok(m.sexo === null && m.congregacao === "Central E2E" && JSON.stringify(m.meses.map((x) => [x.mes, x.recibos.map((y) => y.id), x.pix.map((p) => p.id)])) === JSON.stringify([["2027-02", [], [pixClara]], ["2027-01", [ids.clara], []]]),
    "a Clara vê só o dela (o dízimo de 07/01 na Central e o Pix esperando)", m.meses);

  console.log("== a rota (o dia de agora) e a bateria de segurança ==");
  const antes = await retratoFin();
  r = await ver(PIN(MARCIA), MARCIA);
  const pelaConsulta = await DB.contribuicoes(await getPool(), { membroId: MARCIA });
  ok(r.status === 200 && r.headers["Cache-Control"] === "no-store" && JSON.stringify(r.body) === JSON.stringify(pelaConsulta), "a Márcia vê a página dela (200, sem cache, a consulta do dia de agora)", r.status);
  if (hoje < "2027-01-01") ok(r.body.comecou === false && r.body.meses.length === 0, `hoje (${hoje}) a lista ainda não começou: nada aparece`, r.body);
  ok((await ver(null, MARCIA)).status === 401, "sem sessão: 401");
  const outra = await ver(PIN(MARCIA), CLARA), ninguem = await ver(PIN(MARCIA), NINGUEM);
  ok(outra.status === 403 && igual(outra, ninguem), "a matrícula de outra pessoa: 403, igual para quem existe e quem não existe", [outra.body, ninguem.body]);
  ok((await ver(local, MARCIA)).status === 403 && (await ver(geral, MARCIA)).status === 403, "nem a tesoureira de Vila Nova nem a Tesouraria Geral veem a página da Márcia");
  ok((await ver(PIN(MARCIA), "abc")).status === 400 && (await ver(PIN(MARCIA), "")).status === 400, "a matrícula malformada: 400");
  for (const metodo of ["POST", "PUT", "DELETE", "PATCH"]) ok((await ver(PIN(MARCIA), MARCIA, metodo)).status === 405, `o método ${metodo}: 405`);
  ok((await ver(PIN(MARCIA), CLARA, "POST")).status === 403, "outra pessoa com outro método: 403 antes (a porta primeiro)");
  let pior = null;
  for (const lixo of LIXO) {
    const x = await ver(PIN(MARCIA), lixo);
    if (!(x.status === 400 || x.status === 403)) { pior = { lixo: String(lixo).slice(0, 30), status: x.status }; break; }
  }
  ok(pior === null, "o lixo na matrícula: só 400 ou 403 (nunca 200 nem 500)", pior);
  ok((await retratoFin()) === antes, "a leitura não gravou nada (lançamentos, folhas, Pix, avisos, auditoria)");

  await fim("e2e-216 financeiro: Minhas contribuições");
// o roteiro que para no meio conta como falha (antes, o fim() devolvia o código 0 e dizia "6/6 ok": a issue #181)
})().catch(async (e) => { console.error(e); ok(false, "o roteiro parou no meio", String(e && e.message)); await fim("e2e-216 financeiro: Minhas contribuições"); });
