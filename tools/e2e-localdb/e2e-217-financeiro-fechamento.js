// e2e-217-financeiro-fechamento.js — FASE 10, Financeiro (módulo 2), parte 11b (issue #135): O FECHAMENTO DO MÊS PELO CONSELHO FISCAL (a rota
// FinFechamento, financeiro/fechamento, e a migração 215) contra o SQL Server de verdade. Telas aprovadas: rodada 28, "r28-fechamento", com o
// "reabrir" da r27.
// Base: cenario-200 (a 200 a 206), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-217-financeiro-fechamento.js
// Cobre:
// - a migração 215 (sobre a 207 a 214), três vezes: as tabelas, os índices, o banco recusa o voto sem motivo, a nota que é repasse e movimento, a
//   reabertura sem o Ministério; a volta (VOLTA-215) desfaz sem votos e para sem mexer em nada depois de um voto;
// - a auditoria: as notas de janeiro de 2027 (os repasses aceitos e as entradas e as saídas da Geral), a conferência 2 de 3 trava, o problema e a
//   resposta da tesouraria (a rodada nova), quem lançou não confere, a nota travada não se estorna;
// - o pedido de correção (a Geral): o Conselho confere (2 aceites): a própria saída fica com o valor novo, sem estorno; a trilha guarda o antes;
// - o voto final: só depois do fim do mês e com tudo travado; o voto muda; 2 pelo fechamento fecham; o retrato dos relatórios; o repasse da
//   congregação que não fechou vai com fevereiro (a regra 2 de 08/12); a trava do mês fechado; Minhas contribuições vê o mês fechado;
// - a reabertura: a maioria e o Ministério, com a data; o mês reabre e fecha de novo (outra rodada, sem acerto quando nada mudou);
// - a bateria de segurança: sem sessão 401; sem as permissões 403; a Geral e a congregação não conferem (o mesmo 403, exista a nota ou não); a
//   congregação só vê os repasses dela (a nota de fora é o mesmo 404 da que não existe); o lixo (nunca 200 nem 500); a leitura não grava;
// - as corridas: dois conselheiros conferindo a mesma nota e votando o fechamento ao mesmo tempo (uma trava, um retrato).
// Os dias de 2027 são conferidos pela consulta de verdade (finFechamentoMesDb, com o dia de hoje dado); a rota usa o dia de agora.
// - a corrida do lançar com o voto que fecha o mês (A1 do portão de 09/12): o lançar espera a trava do fechamento e não cai no mês que fechou.
// Dados de mentira.
// o relógio (relogio.js, a issue #152): só o trecho da corrida do lançar anda em março de 2027 (RELOGIO.em); o resto, no dia de hoje
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;
const fs = require("fs");

const H = require(path.join(API, "FinFechamento/index.js"));
const DB = require(path.join(API, "shared/finFechamentoMesDb.js"));
const TRAVA = require(path.join(API, "shared/finTravaMes.js"));
const LIVROS = require(path.join(API, "shared/finCentrosDb.js"));
const { getPool } = require(path.join(API, "shared/db.js"));
// o Blob não existe no LocalDB: o endereço assinado é de mentira (o "Abrir" do comprovante da nota)
require(path.join(API, "shared/storage.js")).urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas`;

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemNada = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const ana = LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]);
const paulo = LIDER(CF_PAULO, ["conselho_fiscal"], ["Central E2E"]);
const sergio = LIDER(CF_SERGIO, ["conselho_fiscal"], ["Central E2E"]);
const anaSemFator = sessao(CF_ANA, { via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: ["Central E2E"], permissoes: ["conselho_fiscal"] });
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
// o bloco de volta escrito na migração (/* VOLTA-215 ... VOLTA-215 */ na 215; /* VOLTA-218 ... VOLTA-218 */ na 218)
function blocoDaVolta(numero = 215) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const texto = fs.readFileSync(path.join(pasta, fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"))), "utf8");
  return texto.slice(texto.indexOf(`/* VOLTA-${numero}`) + `/* VOLTA-${numero}`.length, texto.indexOf(`VOLTA-${numero} */`)).trim();
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key/i.test(String(e.message)); }
}
const TABELAS = ["FinNotas", "FinNotasVotos", "FinNotasRespostas", "FinNotasCorrecoes", "FinMesesFechamento", "FinMesesFechamentoVotos", "FinMesesRelatorios",
  "FinMesesReaberturas", "FinMovimentosCentro", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const painel = (token, query = {}) => GET(H, "", token, query);
const verNota = (token, id) => GET(H, "nota", token, { id });
const acao = (token, a, corpo) => POST(H, a, token, corpo);
const pool = async () => getPool();
// as corridas: cada chamada num processo próprio (uma conexão própria, como duas pessoas de verdade), no mesmo instante (o worker.js do e2e-209)
const { spawn } = require("child_process");
async function aoMesmoTempo(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  const rs = await Promise.all(chamadas.map(([nome, args]) => new Promise((resolve) => {
    const spec = { funcao: { modulo: "finFechamentoMesDb", nome, args: [args] }, t0 };
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
  return rs.map((r) => r.resultado || { sucesso: false, mensagem: `o processo falhou (${r.status})` });
}

// um repasse aceito de janeiro de 2027 (o último fecha o relatório: a parte da Geral é 60% do arrecadado, sem despesas, provisório)
let recibo = 7000;
async function repasse(congregacaoId, numero, reais, { ultimo = 0 } = {}) {
  const v = reais.toFixed(2), pg = (Math.floor((Math.round(reais * 100) * 60 + 50) / 100) / 100).toFixed(2);
  recibo += 1;
  const fecha = ultimo ? `, Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio` : "";
  const valores = ultimo ? `, ${v}, 0, ${v}, ${pg}, 1` : "";
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar,
      Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo${fecha})
    OUTPUT INSERTED.RepasseId VALUES (${congregacaoId}, '2027-01-01', ${numero}, '2027-01-${String(numero * 10 - 9).padStart(2, "0")}', '2027-01-${numero === 3 || ultimo ? "31" : String(numero * 10).padStart(2, "0")}',
      ${v}, 0, 0, ${v}, 1, 0, 0, 0, ${ultimo}, ${TESOUREIRA_LOCAL}, N'ACEITO', 0, ${TESOUREIRO_GERAL}, SYSUTCDATETIME(), 2027, ${recibo}, N'F${recibo}'${valores})`));
}
// uma entrada ou uma saída da Geral em janeiro de 2027 (direto no banco: a rota só aceita até hoje)
async function movimento(tipo, dia, reais, descricao, por = TESOUREIRO_GERAL) {
  const centro = Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'`));
  const valor = tipo === "SAIDA" ? -reais : reais;
  return Number(await escalar(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, Categoria, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, CriadoPor)
    OUTPUT INSERTED.MovimentoId VALUES (${centro}, N'${tipo}', ${valor.toFixed(2)}, '${dia}', N'${descricao}', ${tipo === "ENTRADA" ? "N'OUTRA'" : "NULL"},
      N'ccm-1700000000-e2e${tipo.toLowerCase()}', N'application/pdf', N'conta-e2e.pdf', ${por})`));
}

(async () => {
  console.log(`== hoje (Belém): ${hojeBr()} ==`);
  console.log("== a migração 215 (sobre a 207 a 214), três vezes ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 219]) await aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137)
  for (let i = 0; i < 3; i++) await aplicarMigracao(215);
  const tabelas = ["FinNotas", "FinNotasVotos", "FinNotasRespostas", "FinNotasCorrecoes", "FinNotasCorrecoesVotos", "FinMesesFechamento", "FinMesesFechamentoVotos",
    "FinMesesRelatorios", "FinMesesReaberturas", "FinMesesReaberturaVotos"];
  const existem = await q(`SELECT name FROM sys.tables WHERE name IN (${tabelas.map((t) => `'${t}'`).join(", ")})`);
  ok(existem.length === tabelas.length, "as 10 tabelas da 215 existem", existem.map((x) => x.name));
  const indices = await q(`SELECT name FROM sys.indexes WHERE name IN ('UX_FinNotas_Repasse', 'UX_FinNotas_Movimento', 'UX_FinNotasCorrecoes_Pedida', 'UX_FinMesesFechamento_Vale',
    'UX_FinMesesReaberturas_Pedida', 'IX_FinMesesRelatorios_CongregacaoMes', 'IX_FinNotasVotos_Membro', 'IX_FinMesesFechamentoVotos_Membro')`);
  ok(indices.length === 8, "os índices da 215 existem (um pedido esperando por nota, uma rodada que vale por mês)", indices.map((x) => x.name));

  // A base da main tem a 218 (o acerto da reabertura, #159), que aponta para a FinMesesFechamento: com ela, a VOLTA-215 para no erro 3726. A ordem que a
  // 218 escreve no plano de volta: a VOLTA-218 ANTES da VOLTA-215; depois, as duas voltam (a #205: o roteiro é de antes da 218)
  console.log("== a volta da 215 sem votos: a VOLTA-218 e a VOLTA-215 desfazem, e a 215 e a 218 voltam ==");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`)) === 1, "a base tem a 218, como a main");
  await q(blocoDaVolta(218));
  await q(blocoDaVolta(215));
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN ('FinNotas', 'FinMesesAcertos')`)) === 0, "a volta tirou as tabelas da 215 (e a da 218)");
  await aplicarMigracao(215);
  await aplicarMigracao(218);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinNotas'`)) === 1, "a 215 voltou");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`)) === 1, "e a 218 também");
  for (const n of [216, 217, 235, 236, 237]) await aplicarMigracao(n);   // o deploy roda todas antes do código: a 235 (a fixa sai antes de dividir, #217)

  console.log("== o Conselho Fiscal: 3 titulares (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`DELETE FROM Assentos WHERE MembroId IN (${CF_ANA}, ${CF_PAULO}, ${CF_SERGIO}); DELETE FROM MembroReferencia WHERE MembroId IN (${CF_ANA}, ${CF_PAULO}, ${CF_SERGIO})`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);

  console.log("== janeiro de 2027: Vila Nova fechou (2 repasses), Central não (1 parcial); a Geral: uma conta de luz e uma entrada ==");
  const vn1 = await repasse(VILA_NOVA, 1, 5840), vn2 = await repasse(VILA_NOVA, 2, 6110, { ultimo: 1 }), ce1 = await repasse(CENTRAL, 1, 4310);
  const luz = await movimento("SAIDA", "2027-01-16", 1248.6, "conta de luz"), insc = await movimento("ENTRADA", "2027-01-18", 1840, "inscrições do encontro de jovens");

  console.log("== o banco recusa o que não vale ==");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (RepasseId, MovimentoId) VALUES (${vn1}, ${luz})`), "o banco recusa a nota que é repasse e movimento");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (RepasseId, MovimentoId) VALUES (NULL, NULL)`), "o banco recusa a nota sem nada");
  await q(`INSERT INTO FinNotas (RepasseId) VALUES (${vn1})`);
  const notaTeste = Number(await escalar(`SELECT NotaId FROM FinNotas WHERE RepasseId = ${vn1}`));
  ok(await recusaNoBanco(`INSERT INTO FinNotas (RepasseId) VALUES (${vn1})`), "o banco recusa a 2ª nota do mesmo repasse");
  ok(await recusaNoBanco(`INSERT INTO FinNotasVotos (NotaId, Rodada, MembroId, Voto) VALUES (${notaTeste}, 1, ${CF_ANA}, N'PROBLEMA')`), "o banco recusa o problema sem o motivo");
  ok(await recusaNoBanco(`INSERT INTO FinNotasCorrecoes (NotaId, Antes, Depois, Justificativa, PedidaPor) VALUES (${notaTeste}, 10, 10, N'x', ${TESOUREIRO_GERAL})`), "o banco recusa a correção sem mudar o valor");
  ok(await recusaNoBanco(`INSERT INTO FinMesesFechamento (Mes, Rodada) VALUES ('2027-01-15', 1)`), "o banco recusa o mês que não é o dia 1º");
  ok(await recusaNoBanco(`INSERT INTO FinMesesFechamento (Mes, Rodada, ReabertoEm) VALUES ('2027-01-01', 1, SYSUTCDATETIME())`), "o banco recusa reabrir o que não fechou");
  await q(`DELETE FROM FinNotas WHERE NotaId = ${notaTeste}`);

  console.log("== a porta e o escopo ==");
  ok((await painel(null)).status === 401, "sem sessão: 401");
  ok((await painel(geralSemNada)).status === 403, "sem o financeiro nem o conselho fiscal: 403");
  const antesLer = await retrato();
  const pc = await painel(ana, { nivel: "conselho" });
  ok(pc.status === 200 && pc.body.nivel === "conselho" && pc.body.mes === "2027-01", "o Conselho Fiscal vê janeiro de 2027 (o 1º mês do sistema)", pc.body && pc.body.mes);
  const ids = (pc.body.notas || []).map((n) => n.id).sort();
  ok(JSON.stringify(ids) === JSON.stringify([`M${insc}`, `M${luz}`, `R${ce1}`, `R${vn1}`, `R${vn2}`].sort()), "as 5 notas de janeiro: os 3 repasses e as 2 da Geral", ids);
  const nLuz = pc.body.notas.find((n) => n.id === `M${luz}`);
  ok(nLuz.natureza === "despesa" && nLuz.valor === 124860 && nLuz.titulo.includes("conta de luz") && nLuz.possoConferir === true && nLuz.comprovante === true,
    "a conta de luz: despesa, R$ 1.248,60, com o comprovante, e a Ana pode conferir", nLuz);
  const nVn2 = pc.body.notas.find((n) => n.id === `R${vn2}`);
  ok(nVn2.natureza === "entrada" && nVn2.titulo === "Vila Nova E2E · 2º repasse: dízimos e ofertas" && nVn2.conta === true, "o 2º repasse de Vila Nova: entrada, conta no fechamento", nVn2);
  ok(pc.body.notas.find((n) => n.id === `R${ce1}`).conta === false, "o repasse de Central (o relatório não fechou) não segura o fechamento");
  const pl = await painel(local);
  ok(pl.status === 200 && pl.body.nivel === "local" && pl.body.notas.every((n) => n.tipo === "REPASSE" && n.congregacaoId === VILA_NOVA) && pl.body.notas.length === 2,
    "a congregação vê só os 2 repasses dela", pl.body.notas && pl.body.notas.map((n) => n.id));
  const pa = await painel(area);
  ok(pa.status === 200 && pa.body.nivel === "area" && pa.body.congregacoes.length === 2 && pa.body.notas.every((n) => n.tipo === "REPASSE"),
    "a área vê as congregações dela, em números", pa.body.congregacoes);
  const pg = await painel(geral);
  ok(pg.status === 200 && pg.body.nivel === "geral" && pg.body.notas.length === 5, "a Geral vê todas as notas");
  const areaDb = (await q(`SELECT DISTINCT ar.Nome FROM Congregacoes cg LEFT JOIN Areas ar ON ar.AreaId = cg.AreaId WHERE cg.CongregacaoId IN (${CENTRAL}, ${VILA_NOVA})`)).map((x) => x.Nome);
  ok(pl.body.congregacao === "Vila Nova E2E" && pa.body.area === (areaDb.length === 1 ? areaDb[0] : null), "o nome no título: a congregação e a área", { c: pl.body.congregacao, a: pa.body.area, areaDb });
  const cpL = await GET(H, "comprovante", geral, { id: `M${luz}` });
  ok(cpL.status === 200 && cpL.body.url === "https://blob.e2e/documentos/ccm-1700000000-e2esaida?sas", "a Geral abre o comprovante da conta de luz", cpL.body);
  ok((await GET(H, "comprovante", ana, { id: `M${luz}` })).status === 200, "o Conselho Fiscal também abre");
  const cpX = await GET(H, "comprovante", ana, { id: "M999999" });
  ok(cpX.status === 404 && igual(cpX, await GET(H, "comprovante", ana, { id: `R${vn1}` })) && (await GET(H, "comprovante", ana, { id: "lixo" })).status === 404,
    "o comprovante que não existe, o do repasse e o lixo: o mesmo 404");
  ok((await GET(H, "comprovante", local, { id: `M${luz}` })).status === 403 && (await GET(H, "comprovante", area, { id: "M999999" })).status === 403,
    "a congregação e a área não abrem o comprovante da Geral (o mesmo 403, exista ou não)");
  ok((await retrato()) === antesLer, "a leitura não grava nada");
  ok((await verNota(local, `R${ce1}`)).status === 404 && igual(await verNota(local, `R${ce1}`), await verNota(local, "R999999")) && (await verNota(local, `M${luz}`)).status === 404,
    "a congregação não vê a nota de outra (o mesmo 404 da que não existe) nem a da Geral");
  ok((await verNota(ana, "X1")).status === 404 && (await verNota(ana, "R0")).status === 404, "a nota malformada: 404");

  console.log("== conferir: só o Conselho Fiscal ==");
  const cg = await acao(geral, "conferir", { nota: `M${luz}`, voto: "CONFERE" });
  const cgx = await acao(geral, "conferir", { nota: "M999999", voto: "CONFERE" });
  ok(cg.status === 403 && igual(cg, cgx), "a Geral não confere (o mesmo 403, exista a nota ou não)");
  const cl = await acao(local, "conferir", { nota: `R${vn1}`, voto: "CONFERE" });
  ok(cl.status === 403, "a congregação não confere");
  ok((await acao(anaSemFator, "conferir", { nota: `M${luz}`, voto: "CONFERE" })).status !== 201, "sem a confirmação recente, não confere");
  ok((await acao(ana, "conferir", { nota: "M999999", voto: "CONFERE" })).status === 404, "a nota que não existe: 404");
  for (const lixo of LIXO) {
    const r = await acao(ana, "conferir", { nota: lixo, voto: lixo, motivo: lixo });
    if (![400, 403, 404, 409, 422].includes(r.status)) { ok(false, "o lixo no conferir nunca dá 200 nem 500", { lixo, r }); break; }
  }
  ok(true, "o lixo no conferir: só 404/422");
  const semVoto = await retrato();

  console.log("== a conta de luz: Ana e Paulo conferem, trava ==");
  let r = await acao(ana, "conferir", { nota: `M${luz}`, voto: "CONFERE" });
  ok(r.status === 201 && r.body.estado === "conferencia", "Ana conferiu: 1 de 3", r.body);
  ok((await acao(ana, "conferir", { nota: `M${luz}`, voto: "CONFERE" })).status === 409, "Ana de novo: 409");
  r = await acao(paulo, "conferir", { nota: `M${luz}`, voto: "CONFERE" });
  ok(r.status === 201 && r.body.estado === "travada", "Paulo conferiu: 2 de 3, travada", r.body);
  ok((await acao(sergio, "conferir", { nota: `M${luz}`, voto: "CONFERE" })).status === 409, "a nota travada não se confere mais");
  const est = await LIVROS.estornar(await pool(), { id: luz, dados: { motivo: "teste do estorno da nota travada" }, por: TESOUREIRO_GERAL }, "tesouro");
  ok(est.sucesso === false && est.conflito === true && /travada/.test(est.mensagem), "a nota travada não se estorna (só pelo pedido de correção)", est);

  console.log("== as inscrições: Sérgio vê um problema; a Geral corrige; volta para a conferência ==");
  r = await acao(sergio, "conferir", { nota: `M${insc}`, voto: "PROBLEMA", motivo: "Falta a lista dos inscritos." });
  ok(r.status === 201 && r.body.estado === "problema", "Sérgio: com problema", r.body);
  ok((await acao(ana, "conferir", { nota: `M${insc}`, voto: "CONFERE" })).status === 409, "a nota com problema espera a tesouraria");
  ok((await acao(local, "responder", { nota: `M${insc}`, texto: "x" })).status === 404, "a congregação não corrige a nota da Geral (404)");
  ok((await acao(ana, "responder", { nota: `M${insc}`, texto: "x" })).status === 403, "o Conselho Fiscal não responde ao problema");
  r = await acao(geral, "responder", { nota: `M${insc}`, texto: "Anexei a lista dos inscritos." });
  ok(r.status === 201, "a Geral respondeu: a nota voltou para a conferência", r.body);
  ok((await acao(geral, "responder", { nota: `M${insc}`, texto: "de novo" })).status === 409, "responder de novo: 409 (não está mais com problema)");
  r = await acao(sergio, "conferir", { nota: `M${insc}`, voto: "CONFERE" });
  ok(r.status === 201 && r.body.estado === "conferencia", "na rodada nova, Sérgio confere (1 de 3)");
  r = await acao(ana, "conferir", { nota: `M${insc}`, voto: "CONFERE" });
  ok(r.status === 201 && r.body.estado === "travada", "Ana confere: travada");
  const tr = await verNota(ana, `M${insc}`);
  ok(tr.status === 200 && tr.body.trilha.some((t) => /viu um problema: Falta a lista/.test(t.texto)) && tr.body.trilha.some((t) => /corrigiu: Anexei/.test(t.texto)),
    "a trilha guarda o problema e a resposta", tr.body && tr.body.trilha);

  console.log("== os repasses de Vila Nova: Ana e Paulo, ao mesmo tempo, no 1º (uma trava) ==");
  const [x1, x2] = await aoMesmoTempo([["conferir", { ref: `R${vn1}`, dados: { voto: "CONFERE" }, eu: CF_ANA }],
    ["conferir", { ref: `R${vn1}`, dados: { voto: "CONFERE" }, eu: CF_PAULO }]]);
  ok(x1.sucesso && x2.sucesso && [x1.estado, x2.estado].sort().join() === "conferencia,travada", "as duas conferências ao mesmo tempo: uma de cada vez, e travou", [x1, x2]);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinNotas WHERE RepasseId = ${vn1}`)) === 1, "uma nota só para o repasse");
  await acao(ana, "conferir", { nota: `R${vn2}`, voto: "CONFERE" });
  await acao(sergio, "conferir", { nota: `R${vn2}`, voto: "CONFERE" });

  console.log("== o pedido de correção da conta de luz (a Geral) ==");
  ok((await acao(ana, "pedir-correcao", { nota: `M${luz}`, campo: "VALOR", valor: "1.284,60", justificativa: "x" })).status === 403, "o Conselho não pede correção");
  ok((await acao(geral, "pedir-correcao", { nota: `R${vn1}`, campo: "VALOR", valor: "1,00", justificativa: "x" })).status === 422, "o repasse não se corrige por pedido");
  ok((await acao(geral, "pedir-correcao", { nota: `M${luz}`, campo: "VALOR", valor: "1.248,60", justificativa: "x" })).status === 422, "o mesmo valor: 422");
  r = await acao(geral, "pedir-correcao", { nota: `M${luz}`, campo: "VALOR", valor: "1.284,60", justificativa: "Erro de digitação: trocamos o 4 e o 8." });
  ok(r.status === 201, "o pedido foi ao Conselho Fiscal", r.body);
  const corr = Number(r.body.id);
  ok((await acao(geral, "pedir-correcao", { nota: `M${luz}`, campo: "VALOR", valor: "1.300,00", justificativa: "outro" })).status === 409, "um pedido esperando por nota");
  ok((await acao(geral, "votar-correcao", { id: corr, voto: "ACEITA" })).status === 403, "a Geral não confere o próprio pedido");
  r = await acao(ana, "votar-correcao", { id: corr, voto: "ACEITA" });
  ok(r.status === 201 && r.body.situacao === "PEDIDA", "Ana aceitou: 1 de 3");
  r = await acao(sergio, "votar-correcao", { id: corr, voto: "RECUSA", motivo: "Quero ver a conta." });
  ok(r.status === 201 && r.body.situacao === "PEDIDA", "Sérgio não aceitou: ainda esperando");
  r = await acao(paulo, "votar-correcao", { id: corr, voto: "ACEITA" });
  ok(r.status === 201 && r.body.situacao === "ACEITA", "Paulo aceitou: 2 de 3, aceita", r.body);
  const valorLuz = Number(await escalar(`SELECT Valor FROM FinMovimentosCentro WHERE MovimentoId = ${luz}`));
  const estornos = Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE EstornoDeId = ${luz}`));
  ok(valorLuz === -1284.6 && estornos === 0, "a própria saída ficou com R$ 1.284,60, sem estorno", { valorLuz, estornos });
  const trl = await verNota(geral, `M${luz}`);
  ok(trl.body.trilha.some((t) => /pediu a correção: R\$ 1\.248,60 → R\$ 1\.284,60/.test(t.texto)) && trl.body.trilha.some((t) => /Paulo Mendes E2E aceitou a correção/.test(t.texto)),
    "a trilha guarda o antes, o depois, quem pediu e quem aceitou", trl.body.trilha);
  ok(trl.body.trilha.filter((t) => /conferiu\. Travada \(2 de 3\)$/.test(t.texto)).length === 1 && trl.body.trilha.every((t) => t.quem && t.texto.startsWith(t.quem)),
    "a conferência que travou leva a marca (\"conferiu. Travada (2 de 3)\"), e cada linha diz quem", trl.body.trilha);

  console.log("== quem LANÇOU a nota não confere a correção dela (A4 do portão de 09/12: a mesma pessoa não lança e aprova) ==");
  // um titular do Conselho Fiscal que também lança pela Geral: o Sérgio lançou a conta de água
  const agua = await movimento("SAIDA", "2027-01-20", 310.4, "conta de água", CF_SERGIO);
  ok((await acao(sergio, "conferir", { nota: `M${agua}`, voto: "CONFERE" })).status === 422, "o Sérgio não confere a nota que lançou (como sempre)");
  await acao(ana, "conferir", { nota: `M${agua}`, voto: "CONFERE" });
  r = await acao(paulo, "conferir", { nota: `M${agua}`, voto: "CONFERE" });
  ok(r.status === 201 && r.body.estado === "travada", "Ana e Paulo conferiram a conta de água: travada", r.body);
  r = await acao(geral, "pedir-correcao", { nota: `M${agua}`, campo: "VALOR", valor: "9.999.999,00", justificativa: "Teste: o valor da conta de água." });
  ok(r.status === 201, "a Geral pediu a correção da conta de água", r.body);
  const corrAgua = Number(r.body.id);
  const vNota = await verNota(sergio, `M${agua}`);
  ok(vNota.status === 200 && vNota.body.correcao && vNota.body.correcao.possoVotar === false, "a tela não oferece o voto ao Sérgio, que lançou", vNota.body && vNota.body.correcao);
  ok((await verNota(ana, `M${agua}`)).body.correcao.possoVotar === true, "a Ana, que não lançou, vota");
  const antesA4 = await retrato();
  r = await acao(sergio, "votar-correcao", { id: corrAgua, voto: "ACEITA" });
  ok(r.status === 422 && r.body.mensagem === "Quem lançou a nota não confere a correção dela." && (await retrato()) === antesA4,
    "o voto do Sérgio na correção da nota que ele lançou: 422, sem gravar nada", r.body);
  await acao(ana, "votar-correcao", { id: corrAgua, voto: "ACEITA" });
  r = await acao(paulo, "votar-correcao", { id: corrAgua, voto: "RECUSA", motivo: "Valor fora da conta anexada." });
  ok(r.status === 201 && r.body.situacao === "PEDIDA", "Ana e Paulo votam; sem o Sérgio, a correção segue esperando (1 a 1)", r.body);
  ok(Number(await escalar(`SELECT Valor FROM FinMovimentosCentro WHERE MovimentoId = ${agua}`)) === -310.4, "a conta de água continua com R$ 310,40");
  // a sobra do caso sai do banco: o resto do roteiro conta as notas de janeiro (4 e 5)
  await q(`DELETE v FROM FinNotasCorrecoesVotos v JOIN FinNotasCorrecoes c ON c.CorrecaoId = v.CorrecaoId JOIN FinNotas n ON n.NotaId = c.NotaId WHERE n.MovimentoId = ${agua};
    DELETE c FROM FinNotasCorrecoes c JOIN FinNotas n ON n.NotaId = c.NotaId WHERE n.MovimentoId = ${agua};
    DELETE v FROM FinNotasVotos v JOIN FinNotas n ON n.NotaId = v.NotaId WHERE n.MovimentoId = ${agua};
    DELETE FROM FinNotas WHERE MovimentoId = ${agua}; DELETE FROM FinMovimentosCentro WHERE MovimentoId = ${agua}`);

  console.log("== o voto final (o dia de 2027 dado à consulta de verdade) ==");
  let v = await DB.votarFechamento(await pool(), { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-01-31" });
  ok(v.sucesso === false && /ainda não acabou/.test(v.mensagem), "janeiro ainda não acabou: não vota", v);
  ok((await acao(geral, "votar", { mes: "2027-01", voto: "FECHAR" })).status === 403, "a Geral não vota o fechamento");
  const p1 = await DB.painel(await pool(), { nivel: "conselho", eu: CF_ANA, hoje: "2027-02-17" });
  ok(p1.final.acabou === true && p1.final.lista.pronto === true && p1.final.possoVotar === true, "em 17/02: tudo travado, pronto para fechar", p1.final.lista);
  ok(p1.final.lista.itens[1].detalhe.includes("Central E2E") && /vai com fevereiro|vão com fevereiro/.test(p1.final.lista.itens[1].detalhe), "Central atrasada: vai com fevereiro", p1.final.lista.itens[1]);
  const pr = await DB.prestacao(await pool(), { mes: "2027-01", dados: { prestacao: "18/02/2027" }, eu: CF_ANA, hoje: "2027-02-17" });
  ok(pr.sucesso === true, "a data da prestação de contas: 18/02/2027", pr);
  v = await DB.votarFechamento(await pool(), { mes: "2027-01", dados: { voto: "AINDA_NAO", motivo: "Quero ver o extrato." }, eu: CF_PAULO, hoje: "2027-02-17" });
  ok(v.sucesso && !v.fechou, "Paulo: ainda não, com o motivo");
  const [f1, f2] = await aoMesmoTempo([["votarFechamento", { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-02-17" }],
    ["votarFechamento", { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-02-17" }]]);
  ok(f1.sucesso && f2.sucesso && [f1.fechou, f2.fechou].filter(Boolean).length === 1, "Ana e Paulo pelo fechamento, ao mesmo tempo (Paulo mudou o voto): fechou uma vez", [f1, f2]);
  const fech = await um(`SELECT FechamentoId, Rodada, FechadoEm, PrestacaoEm FROM FinMesesFechamento WHERE Mes = '2027-01-01' AND ReabertoEm IS NULL`);
  ok(fech && fech.FechadoEm && Number(fech.Rodada) === 1, "janeiro fechado na 1ª rodada", fech);
  const ret = await q(`SELECT RepasseId, CongregacaoId FROM FinMesesRelatorios WHERE FechamentoId = ${fech.FechamentoId}`);
  ok(ret.length === 1 && Number(ret[0].RepasseId) === vn2, "o retrato guardou o relatório de Vila Nova (Central não fechou)", ret);
  v = await DB.votarFechamento(await pool(), { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_SERGIO, hoje: "2027-02-17" });
  ok(v.sucesso === false && v.conflito === true, "o mês fechado não recebe mais voto");

  console.log("== depois de fechado ==");
  const pFev = await DB.painel(await pool(), { nivel: "conselho", eu: CF_ANA, hoje: "2027-02-17" });
  ok(pFev.mes === "2027-02" && pFev.notas.map((n) => n.id).join() === `R${ce1}`, "a tela vai para fevereiro, e o repasse de Central vai junto", pFev.notas.map((n) => n.id));
  const pJan = await DB.painel(await pool(), { nivel: "conselho", eu: CF_ANA, mes: "2027-01", hoje: "2027-02-17" });
  ok(pJan.estado === "fechado" && pJan.notas.length === 4 && pJan.notas.every((n) => !n.possoConferir), "janeiro: fechado, as 4 notas dele, nada a conferir");
  const pp = await pool();
  ok((await TRAVA.mesFechadoNoDia(() => pp.request(), "2027-01-20")) === true && (await TRAVA.mesFechadoNoDia(() => pp.request(), "2027-02-01")) === false,
    "a trava: janeiro fechado não recebe mais lançamento; fevereiro, sim");
  ok((await acao(geral, "responder", { nota: `M${insc}`, texto: "x" })).status === 409, "a nota do mês fechado não muda");
  const cont = await DB.painel(await pool(), { nivel: "geral", eu: TESOUREIRO_GERAL, mes: "2027-01", hoje: "2027-02-17" });
  ok(cont.notas.every((n) => !n.possoPedirCorrecao), "o mês fechado não recebe pedido de correção");
  const fm = await DB.fechamentosDosMeses(() => pp.request());
  ok(fm["2027-01"] === hojeBr(), "Minhas contribuições vê janeiro fechado pelo Conselho Fiscal (o dia de hoje, em Belém)", fm);

  console.log("== a reabertura: a maioria e o Ministério ==");
  ok((await acao(geral, "pedir-reabertura", { mes: "2027-01", motivo: "x" })).status === 403, "a Geral não pede a reabertura");
  ok((await acao(ana, "pedir-reabertura", { mes: "2027-02", motivo: "x" })).status === 409, "fevereiro não está fechado: 409");
  r = await acao(ana, "pedir-reabertura", { mes: "2027-01", motivo: "Monte Sião somou o mesmo bloco duas vezes." });
  ok(r.status === 201, "Ana pediu a reabertura de janeiro, com o motivo", r.body);
  const reab = Number(r.body.id);
  ok((await acao(paulo, "pedir-reabertura", { mes: "2027-01", motivo: "outro" })).status === 409, "um pedido esperando por mês");
  r = await acao(ana, "votar-reabertura", { id: reab, voto: "REABRIR" });
  ok(r.status === 201 && r.body.situacao === "PEDIDA", "Ana: reabrir");
  r = await acao(sergio, "votar-reabertura", { id: reab, voto: "REABRIR" });
  ok(r.status === 201 && r.body.situacao === "PEDIDA", "Sérgio: reabrir; maioria, mas falta o Ministério");
  ok((await acao(ana, "votar-reabertura", { id: reab, voto: "NAO" })).status === 409, "votar de novo: 409");
  ok((await acao(ana, "ministerio", { id: reab, data: "01/01/2020" })).status === 422, "a reunião antes do fechamento: 422");
  ok((await acao(geral, "ministerio", { id: reab, data: "01/01/2020" })).status === 403, "a Geral não registra o Ministério");
  r = await acao(paulo, "ministerio", { id: reab, data: hojeBr().split("-").reverse().join("/") });
  ok(r.status === 201 && r.body.situacao === "REABERTA", "o Ministério registrado: janeiro reaberto", r.body);
  const reaberto = await um(`SELECT ReabertoEm FROM FinMesesFechamento WHERE FechamentoId = ${fech.FechamentoId}`);
  ok(!!reaberto.ReabertoEm, "a rodada 1 ficou reaberta (o retrato antigo fica guardado)");
  ok(!(Object.keys(await DB.fechamentosDosMeses(() => pp.request())).includes("2027-01")), "Minhas contribuições vê janeiro aberto de novo");
  const pR = await DB.painel(await pool(), { nivel: "conselho", eu: CF_ANA, hoje: "2027-03-12" });
  ok(pR.mes === "2027-01" && pR.estado === "reaberto" && pR.rodada === 2 && pR.notas.length === 5, "a tela volta para janeiro (a 2ª rodada), com o repasse de Central de volta", pR.notas.map((n) => n.id));
  await DB.conferir(await pool(), { ref: `R${ce1}`, dados: { voto: "CONFERE" }, eu: CF_ANA });
  await DB.conferir(await pool(), { ref: `R${ce1}`, dados: { voto: "CONFERE" }, eu: CF_SERGIO });
  await DB.votarFechamento(await pool(), { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-03-12" });
  v = await DB.votarFechamento(await pool(), { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_SERGIO, hoje: "2027-03-12" });
  ok(v.sucesso && v.fechou, "janeiro fechado de novo, na 2ª rodada");
  const rod2 = await um(`SELECT FechamentoId, Rodada FROM FinMesesFechamento WHERE Mes = '2027-01-01' AND ReabertoEm IS NULL`);
  const ret2 = await q(`SELECT RepasseId, ParteGeral FROM FinMesesRelatorios WHERE FechamentoId = ${rod2.FechamentoId}`);
  ok(Number(rod2.Rodada) === 2 && ret2.length === 1 && Number(ret2[0].RepasseId) === vn2, "o novo retrato tem o mesmo relatório (nada mudou: sem acerto)", ret2);

  console.log("== a corrida do lançar com o voto que fecha o mês (A1 do portão de 09/12), com o relógio em 10/03/2027 ==");
  // um voto que fecha fevereiro em andamento: a transação dele pega a trava do fechamento, lê as notas e só depois grava o FechadoEm. Aqui o
  // roteiro faz o papel do voto (a mesma trava, na mesma ordem); o lançar da Tesouraria Geral num dia de fevereiro corre num processo próprio
  await RELOGIO.em("2027-03-10T15:00:00Z", async () => {
    const DEP = Number(await escalar(`SELECT TOP 1 CentroCustoId FROM FinCentrosCusto WHERE Tipo = N'DEPARTAMENTO' AND Ativo = 1 ORDER BY CentroCustoId`));
    const DESC = "corrida do fechamento (e2e-217)";
    const { sql } = L;
    const voto = new sql.Transaction(await pool());
    await voto.begin();
    const tr = await new sql.Request(voto).query(`DECLARE @r INT; EXEC @r = sp_getapplock @Resource = N'fin-fechamento', @LockMode = 'Exclusive',
      @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @r AS r`);
    ok(Number(tr.recordset[0].r) >= 0, "o voto pegou a trava do fechamento");
    const spec = { funcao: { modulo: "finCentrosDb", nome: "lancar", args: ["ENTRADA",
      { dados: { centro: DEP, categoria: "OUTRA", descricao: DESC, valor: "75,00", dia: "2027-02-20" }, por: TESOUREIRO_GERAL }, "departamentos"] }, t0: Date.now() };
    const lancando = new Promise((resolve) => {
      const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
      let saida = ""; p.stdout.on("data", (d) => { saida += d; });
      p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida }); });
    });
    await new Promise((r) => setTimeout(r, 5000));
    const durante = Number((await new sql.Request(voto).query(`SELECT COUNT(*) AS n FROM FinMovimentosCentro WHERE Descricao = N'${DESC}'`)).recordset[0].n);
    ok(durante === 0, "com o voto em andamento, o lançar espera a trava (nada entrou em fevereiro)", { durante });
    await new sql.Request(voto).query(`INSERT INTO FinMesesFechamento (Mes, Rodada, FechadoEm) VALUES ('2027-02-01', 1, SYSUTCDATETIME())`);
    await voto.commit();
    const res = await lancando;
    ok(res.sucesso === false && res.conflito === true && /já foi fechado pelo Conselho Fiscal/.test(res.mensagem || ""),
      "o voto fechou fevereiro: o lançar que esperava é recusado (não cai no mês fechado)", res);
    ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE Descricao = N'${DESC}'`)) === 0, "nada entrou no mês fechado");
    // a sobra do caso sai (o fevereiro fechado era de mentira)
    await q(`DELETE FROM FinMovimentosCentro WHERE Descricao = N'${DESC}'; DELETE FROM FinMesesFechamento WHERE Mes = '2027-02-01' AND Rodada = 1 AND NOT EXISTS
      (SELECT 1 FROM FinMesesFechamentoVotos v WHERE v.FechamentoId = FinMesesFechamento.FechamentoId)`);
  });

  console.log("== a volta da 215 com votos: para sem mexer em nada ==");
  const antesVolta = await retrato();
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50215|parou sem mexer/.test(String(e.message)); }
  ok(parou && (await retrato()) === antesVolta, "a volta parou: o Conselho Fiscal já votou");
  ok(semVoto !== antesVolta, "(o retrato mudou com os votos)");
  fim("e2e-217 financeiro: o fechamento do mês pelo Conselho Fiscal");
})().catch((e) => { console.error(e); process.exit(1); });
