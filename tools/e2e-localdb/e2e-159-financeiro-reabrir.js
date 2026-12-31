// e2e-159-financeiro-reabrir.js — FASE 10, Financeiro (módulo 2), issue #159: O MÊS REABERTO PELO CONSELHO FISCAL (a correção da folha pela
// Tesouraria Geral, o relatório refeito e o acerto da parte da Geral no novo fechamento; a migração 218) contra o SQL Server de verdade. O plano
// aprovado: docs/plano/fin-reabrir-159-plano.md (a decisão dele de 16/12/2026: basta o voto do Conselho no novo fechamento).
// Base: cenario-200 (a 200 a 206), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-159-financeiro-reabrir.js
// Cobre:
// - a migração 218 (sobre a 207 a 217), três vezes: a tabela dos acertos, o tipo ACERTO no livro dos centros, o banco recusa o ACERTO sem a linha
//   do acerto e a linha com a diferença que não confere; a volta (VOLTA-218) desfaz sem acerto e para sem mexer em nada depois de um;
// - antes da reabertura: a folha do repasse aceito não se corrige (nem pela Geral, nem pela congregação), e a planilha não oferece "Corrigir";
// - com janeiro reaberto: só a Geral corrige (a planilha marca as folhas dela; a congregação e a área, não); o recibo dado não muda;
// - o voto do novo fechamento (o I1 do portão e o resto dele, da reconferência): o painel lista as folhas corrigidas; a correção zera os votos já
//   dados na rodada aberta, com a trilha (nas duas ordens: um vota, a Geral corrige, outro vota; e quem votou e depois corrige), e quem corrigiu
//   não vota;
// - o novo fechamento (o voto do Conselho, sem nova conferência): o relatório refeito pelas folhas, a linha do acerto e a diferença nos 3 centros
//   da Geral na proporção do rateio, no dia do voto; a outra congregação fica como estava; depois de fechado, a folha não se corrige mais;
// - quem lê o mês refeito, pelas rotas: o relatório (a marca, os números das folhas, os recibos iguais; a lista), o extrato do saldo (a linha do
//   acerto), os 3 números (o total não muda), o livro do Tesouro Geral (a linha do acerto, sem estorno) e o pacote do contador (a marca, o diário
//   e o resultado);
// - a 2ª reabertura: a folha corrigida sem mudar a parte da Geral (o tipo) tem a linha do acerto com diferença zero e nenhum movimento;
// - a corrida da correção com o voto que fecha: a correção espera a trava do fechamento e não cai no mês que fechou;
// - a bateria de segurança: sem sessão 401; sem a permissão 403; a área 403; a congregação não vê a folha de outra (o mesmo 404 da que não existe);
//   o lixo na folha (nunca 500); a recusa não grava.
// O relógio (relogio.js, a issue #152) anda em 2027: o 1º fechamento em 17/02, a 1ª reabertura em 12/03 e a 2ª em 20/03.
// Dados de mentira.
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO } = L;
const fs = require("fs");
const { spawn } = require("child_process");

RELOGIO.fixar("2027-02-17T15:00:00Z");
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HF = require(path.join(API, "FinFechamento/index.js"));
const HB = require(path.join(API, "FinBlocos/index.js"));
const HR = require(path.join(API, "FinRelatorioMes/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const HT = require(path.join(API, "FinTesouro/index.js"));
const HK = require(path.join(API, "FinContador/index.js"));
const HM = require(path.join(API, "FinMural/index.js"));
const HC = require(path.join(API, "ConferirDocumentoFin/index.js"));
const HG = require(path.join(API, "FinGraficos/index.js"));
const HP = require(path.join(API, "FinRepasses/index.js"));
const FDB = require(path.join(API, "shared/finFechamentoMesDb.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const { getPool } = require(path.join(API, "shared/db.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
// as sessões nascem com o relógio de agora (a confirmação recente do Conselho): refeitas a cada salto do relógio
let S = {};
function sessoes() {
  S = {
    geral: GERAL(TESOUREIRO_GERAL, ["financeiro"]),
    geralSemNada: GERAL(TESOUREIRO_GERAL, ["pessoas"]),
    geralSoVe: GERAL(TESOUREIRO_GERAL, ["financeiro_ver"]),
    local: LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]),
    area: LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA"),
    ana: LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]),
    paulo: LIDER(CF_PAULO, ["conselho_fiscal"], ["Central E2E"]),
    sergio: LIDER(CF_SERGIO, ["conselho_fiscal"], ["Central E2E"]),
    // o conselheiro que também tem o financeiro da Geral (o I1 do portão: quem corrige não vota o novo fechamento)
    pauloGeral: GERAL(CF_PAULO, ["financeiro", "conselho_fiscal"]),
  };
}
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
// a rota pública da conferência (o código no caminho; a origem no cabeçalho, como em e2e-214)
async function conferirPublico(codigo) {
  const ctx = { bindingData: { codigo }, log: { error() { }, info() { }, warn() { } } };
  await HC(ctx, { method: "GET", query: {}, headers: { "x-forwarded-for": "203.0.113.59, 10.0.0.1" } });
  return ctx.res || { status: 0, body: null };
}
const planilha = (token, congregacaoId) => GET(HL, "", token, { mes: "2027-01", congregacaoId: String(congregacaoId) });
const corrigir = (token, corpo) => POST(HL, "corrigir", token, corpo);
const correcao = (folha, extra = {}) => ({ folha, motivo: "o valor digitado não confere com a folha", tipo: "DIZIMO", forma: "ESPECIE", valor: "100,00",
  pessoa: { nome: "Fulano Teste" }, ...extra });
const corrigiveis = (r) => ((r.body && r.body.linhas) || []).filter((l) => l.corrigivel).map((l) => l.folha);

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
function blocoDaVolta() {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "218_financeiro_reabertura_acerto.sql"), "utf8");
  return texto.slice(texto.indexOf("/* VOLTA-218") + "/* VOLTA-218".length, texto.indexOf("VOLTA-218 */")).trim();
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key/i.test(String(e.message)); }
}
const TABELAS = ["FinLancamentos", "FinLancamentosCorrecoes", "FinRepasses", "FinMesesFechamento", "FinMesesRelatorios", "FinMovimentosCentro", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  if (Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`))) {
    partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM FinMesesAcertos`)));
  }
  return partes.join("|");
}
const idDo = (numero) => escalar(`SELECT BlocoId FROM FinBlocos WHERE Numero = ${numero}`);
const saidaDo = (blocoId) => escalar(`SELECT RegistroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = ${blocoId}`);
async function lancar({ folha, bloco, saida, congregacao, dia, tipo, valor }) {
  await q(`INSERT INTO FinFolhas (BlocoId, Folha, Destino, RegistradoPor, SaidaId) VALUES (${bloco}, ${folha}, 'LANCADA', ${TESOUREIRA_LOCAL}, ${saida});
    INSERT INTO FinLancamentos (CongregacaoId, BlocoId, Folha, SaidaId, Dia, Referente, MesSoma, Tipo, Forma, Valor, Voluntaria, NomeDigitado, RegistradoPor)
    VALUES (${congregacao}, ${bloco}, ${folha}, ${saida}, '${dia}', 'ESTE_MES', '2027-01-01', N'${tipo}', N'ESPECIE', ${valor}, NULL, N'Fulano Teste', ${TESOUREIRA_LOCAL})`);
  return Number(await escalar(`SELECT LancamentoId FROM FinLancamentos WHERE Folha = ${folha}`));
}
let recibo = 1590;
// o último do mês fecha o relatório com o arrecadado do mês inteiro (`doMes`: a soma dos repasses do mês, como no aceite de verdade)
async function repasse(congregacaoId, numero, { dizimos, culto = 0, primeira, ultima, nFolhas, ultimo = 0, doMes = dizimos + culto }) {
  const total = dizimos + culto, pg = Math.floor((Math.round(doMes * 100) * 60 + 50) / 100) / 100;
  recibo += 1;
  const fecha = ultimo ? ", Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio" : "";
  const vals = ultimo ? `, ${doMes.toFixed(2)}, 0, ${doMes.toFixed(2)}, ${pg.toFixed(2)}, 1` : "";
  const de = String(numero * 10 - 9).padStart(2, "0"), ate = ultimo ? "31" : String(numero * 10).padStart(2, "0");
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, PrimeiraFolha, UltimaFolha,
      VaiLevar, Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo${fecha})
    OUTPUT INSERTED.RepasseId VALUES (${congregacaoId}, '2027-01-01', ${numero}, '2027-01-${de}', '2027-01-${ate}', ${dizimos.toFixed(2)}, ${culto.toFixed(2)}, 0,
      0, 0, ${total.toFixed(2)}, ${nFolhas}, ${primeira}, ${ultima}, 0, ${ultimo}, ${TESOUREIRA_LOCAL}, N'ACEITO', ${total.toFixed(2)},
      ${TESOUREIRO_GERAL}, '2027-02-01T13:00:00', 2027, ${recibo}, N'H${recibo}'${vals})`));
}
// janeiro reaberto pela rota (a maioria e o Ministério, no dia de agora do relógio)
async function reabrir(motivo) {
  let r = await POST(HF, "pedir-reabertura", S.ana, { mes: "2027-01", motivo });
  ok(r.status === 201, `Ana pediu a reabertura de janeiro (${motivo})`, r.body);
  const id = Number(r.body.id);
  r = await POST(HF, "votar-reabertura", S.ana, { id, voto: "REABRIR" });
  r = await POST(HF, "votar-reabertura", S.sergio, { id, voto: "REABRIR" });
  r = await POST(HF, "ministerio", S.paulo, { id, data: L.hojeBr().split("-").reverse().join("/") });
  ok(r.status === 201 && r.body.situacao === "REABERTA", "a maioria e o Ministério: janeiro reaberto", r.body);
}
const retratoDe = async (rodada) => q(`SELECT mr.CongregacaoId, mr.Arrecadado, mr.Liquido, mr.ParteGeral FROM FinMesesRelatorios mr
  JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId WHERE f.Mes = '2027-01-01' AND f.Rodada = ${rodada} ORDER BY mr.CongregacaoId`);
const reais = (v) => Number(v).toFixed(2);

(async () => {
  sessoes();
  console.log(`== hoje (Belém, o relógio do roteiro): ${L.hojeBr()} ==`);
  console.log("== a migração 218 (sobre a 207 a 217), três vezes ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(218);
  await aplicarMigracao(219);   // o caixa (único e das congregações) lê as despesas pagas (#137)
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`)) === 1, "a tabela FinMesesAcertos existe");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID('dbo.FinMovimentosCentro') AND name = 'AcertoId'`)) === 1,
    "o livro dos centros tem a coluna AcertoId");
  const indices = await q(`SELECT name FROM sys.indexes WHERE name IN ('IX_FinMesesAcertos_Congregacao', 'IX_FinMovimentosCentro_Acerto')`);
  ok(indices.length === 2, "os índices da 218 existem", indices.map((x) => x.name));
  const tipo = await um(`SELECT definition FROM sys.check_constraints WHERE name = 'CK_FinMovimentosCentro_Tipo'`);
  ok(/'ACERTO'/.test(tipo.definition) && /'ENTRADA'/.test(tipo.definition) && /'RATEIO'/.test(tipo.definition), "o tipo ACERTO entrou no CHECK do livro (os outros ficam)", tipo);

  console.log("== a volta da 218 sem acerto: desfaz, e a 218 volta ==");
  await q(blocoDaVolta());
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`)) === 0, "a volta tirou a tabela dos acertos");
  ok(!/'ACERTO'/.test((await um(`SELECT definition FROM sys.check_constraints WHERE name = 'CK_FinMovimentosCentro_Tipo'`)).definition),
    "a volta tirou o tipo ACERTO do CHECK");
  await aplicarMigracao(218);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = 'FinMesesAcertos'`)) === 1, "a 218 voltou");
  await aplicarMigracao(235);   // a fixa sai antes de dividir (#217): depois da volta da 218, que ela usa (o desfazer é na ordem inversa)
  await aplicarMigracao(236);   // a despesa no Conselho Fiscal (#218)
  await aplicarMigracao(237);   // o saldo de abertura vale direto (#313)

  console.log("== o Conselho Fiscal e os blocos (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);
  let r = await POST(HB, "lote", S.geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", S.geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2027-01-01" })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, CENTRAL);
  ok((await POST(HB, "entregar", S.geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2027-01-02" })).status === 200,
    "o 1.402 entregue a Central");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", S.geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2027-01-02" })).status === 200,
    "o 1.401 entregue a Vila Nova");
  const bv = await idDo(1401), bc = await idDo(1402);
  const vn = { bloco: bv, saida: await saidaDo(bv), congregacao: VILA_NOVA }, ce = { bloco: bc, saida: await saidaDo(bc), congregacao: CENTRAL };

  console.log("== janeiro de 2027: Vila Nova (2 repasses, 4 folhas, R$ 5.000,00) e Central (1 repasse, 1 folha, R$ 2.000,00) ==");
  const r1 = await repasse(VILA_NOVA, 1, { dizimos: 3000, culto: 1000, primeira: 70051, ultima: 70052, nFolhas: 2 });
  const r2 = await repasse(VILA_NOVA, 2, { dizimos: 1000, primeira: 70053, ultima: 70054, nFolhas: 2, ultimo: 1, doMes: 5000 });
  const rc = await repasse(CENTRAL, 1, { dizimos: 2000, primeira: 70101, ultima: 70101, nFolhas: 1, ultimo: 1 });
  const l1 = await lancar({ ...vn, folha: 70051, dia: "2027-01-05", tipo: "DIZIMO", valor: 3000 });
  const l2 = await lancar({ ...vn, folha: 70052, dia: "2027-01-09", tipo: "OFERTA_CULTO", valor: 1000 });
  const l3 = await lancar({ ...vn, folha: 70053, dia: "2027-01-15", tipo: "DIZIMO", valor: 800 });
  const l4 = await lancar({ ...vn, folha: 70054, dia: "2027-01-28", tipo: "DIZIMO", valor: 200 });
  const lc = await lancar({ ...ce, folha: 70101, dia: "2027-01-20", tipo: "DIZIMO", valor: 2000 });
  await q(`UPDATE FinLancamentos SET RepasseId = ${r1} WHERE LancamentoId IN (${l1}, ${l2}); UPDATE FinLancamentos SET RepasseId = ${r2} WHERE LancamentoId IN (${l3}, ${l4});
    UPDATE FinLancamentos SET RepasseId = ${rc} WHERE LancamentoId = ${lc}`);

  console.log("== o Conselho fecha janeiro em 17/02/2027 (1ª rodada) ==");
  const pool = await getPool();
  for (const ref of [`R${r1}`, `R${r2}`, `R${rc}`]) for (const eu of [CF_ANA, CF_PAULO]) await FDB.conferir(pool, { ref, dados: { voto: "CONFERE" }, eu });
  await FDB.prestacao(pool, { mes: "2027-01", dados: { prestacao: "18/02/2027" }, eu: CF_ANA, hoje: "2027-02-17" });
  await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-02-17" });
  let v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-02-17" });
  ok(v.sucesso && v.fechou, "janeiro fechado pela maioria (1ª rodada)", v);
  const ret1 = await retratoDe(1);
  ok(ret1.length === 2 && reais(ret1.find((x) => x.CongregacaoId === VILA_NOVA).ParteGeral) === "3000.00" && reais(ret1.find((x) => x.CongregacaoId === CENTRAL).ParteGeral) === "1200.00",
    "o retrato: Vila Nova com a parte da Geral de R$ 3.000,00 e Central com R$ 1.200,00", ret1);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMesesAcertos`)) === 0, "o 1º fechamento não tem acerto");
  // o pacote do contador mandado em 17/02, até janeiro (o M4 do portão: depois do refeito, a tela pede para mandar de novo)
  r = await POST(HK, "mandar", S.geral, { ano: 2027 });
  ok(r.status === 201 && r.body.sucesso && r.body.entrega && r.body.entrega.ateMes === 1, "o pacote de 2027 mandado em 17/02, até janeiro", r.body);
  r = await GET(HK, "", S.geral, { ano: "2027" });
  ok(r.status === 200 && JSON.stringify(r.body.mudouDepoisDoEnvio) === "[]", "logo depois do envio, nada mudou", r.body.mudouDepoisDoEnvio);

  console.log("== antes da reabertura: a folha do repasse aceito não se corrige ==");
  let antes = await retrato();
  ok(corrigiveis(await planilha(S.geral, VILA_NOVA)).length === 0, "a planilha da Geral não oferece Corrigir no mês fechado");
  r = await corrigir(S.geral, correcao(70054));
  ok(r.status === 422 && /só se corrige com o mês reaberto/.test(r.body.mensagem), "a Geral: só com o mês reaberto (422)", r.body);
  r = await corrigir(S.local, correcao(70054));
  ok(r.status === 422 && /não se corrige mais por aqui/.test(r.body.mensagem), "a congregação: não se corrige mais por aqui (422)", r.body);
  ok((await retrato()) === antes, "as recusas não gravaram nada");

  console.log("== 12/03/2027: o Conselho reabre janeiro ==");
  RELOGIO.fixar("2027-03-12T15:00:00Z");
  sessoes();
  await reabrir("A folha 70.054 de Vila Nova foi digitada com R$ 200,00; o certo é R$ 100,00.");

  console.log("== com janeiro reaberto: só a Geral corrige ==");
  ok(JSON.stringify(corrigiveis(await planilha(S.geral, VILA_NOVA))) === JSON.stringify([70051, 70052, 70053, 70054]),
    "a planilha da Geral marca as 4 folhas de Vila Nova (Corrigir)", corrigiveis(await planilha(S.geral, VILA_NOVA)));
  ok(corrigiveis(await planilha(S.local, VILA_NOVA)).length === 0, "a planilha da congregação não marca nenhuma");
  ok(corrigiveis(await planilha(S.area, VILA_NOVA)).length === 0, "a planilha da área não marca nenhuma");
  const soVe = await planilha(S.geralSoVe, VILA_NOVA);
  ok(soVe.status === 200 && (soVe.body.linhas || []).length > 0 && corrigiveis(soVe).length === 0, "a planilha da Geral que só vê (financeiro_ver) não marca nenhuma (o M8 do portão)",
    corrigiveis(soVe));
  ok((await corrigir(S.geralSoVe, correcao(70054))).status === 403, "a Geral que só vê não corrige: 403");
  antes = await retrato();
  r = await corrigir(S.local, correcao(70054));
  ok(r.status === 422 && /não se corrige mais por aqui/.test(r.body.mensagem), "a congregação ainda não corrige (422)", r.body);
  ok((await corrigir(S.area, correcao(70054))).status === 403, "a área: 403");
  ok((await corrigir(null, correcao(70054))).status === 401, "sem sessão: 401");
  ok((await corrigir(S.geralSemNada, correcao(70054))).status === 403, "sem a permissão do financeiro: 403");
  const deFora = await corrigir(S.local, correcao(70101));
  ok(deFora.status === 404 && igual(deFora, await corrigir(S.local, correcao(79999))), "a congregação: a folha de outra é o mesmo 404 da que não existe");
  let quebrou = null;
  for (const lixo of LIXO) {
    const x = await corrigir(S.geral, correcao(lixo));
    if (x.status === 500 || x.status === 200) { quebrou = { lixo, status: x.status }; break; }
  }
  ok(quebrou === null, "o lixo na folha: nunca 500 nem 200", quebrou);
  // o lixo e o texto de ataque no motivo, com a folha como está (nada muda): nunca 500 nem 200
  for (const lixo of LIXO) {
    const x = await corrigir(S.geral, correcao(70053, { valor: "800,00", motivo: lixo }));
    if (x.status === 500 || x.status === 200) { quebrou = { lixo, status: x.status }; break; }
  }
  ok(quebrou === null, "o lixo no motivo: nunca 500 nem 200", quebrou);
  ok((await retrato()) === antes, "as recusas não gravaram nada");
  // o resto do I1 (a reconferência de 16/12): o voto dado ANTES da correção não vale. A correção zera os votos da rodada aberta, com a trilha, e
  // todos votam de novo, vendo a correção. A ordem do revisor: um vota, a Geral corrige, outro vota
  const votosDaRodada = async () => (await q(`SELECT v.MembroId, v.Voto FROM FinMesesFechamentoVotos v JOIN FinMesesFechamento f ON f.FechamentoId = v.FechamentoId
    WHERE f.Mes = '2027-01-01' AND f.FechadoEm IS NULL ORDER BY v.MembroId`)).map((x) => `${x.MembroId}=${x.Voto}`).join(",");
  v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_SERGIO, hoje: "2027-03-12" });
  ok(v.sucesso && !v.fechou && (await votosDaRodada()) === `${CF_SERGIO}=FECHAR`, "o Sérgio vota FECHAR antes de qualquer correção (a lista vazia)", v);
  r = await corrigir(S.geral, correcao(70054));
  ok(r.status === 200 && r.body.sucesso, "a Geral corrigiu a folha 70.054 (R$ 200,00 → R$ 100,00)", r.body);
  ok((await votosDaRodada()) === "" && r.body.mensagem === "Folha 70.054 corrigida. O voto já dado no novo fechamento de janeiro foi zerado: o Conselho Fiscal vota de novo, vendo a correção.",
    "a correção zerou o voto do Sérgio, dado antes dela, e a frase diz (o resto do I1)", { mensagem: r.body.mensagem, votos: await votosDaRodada() });
  const zerou = await um(`SELECT TOP 1 DadosAntes, DadosDepois FROM AuditLog WHERE Acao = 'FIN_MES_VOTOS_ZERADOS' ORDER BY AuditId DESC`);
  ok(zerou && new RegExp(`"membro":${CF_SERGIO},"voto":"FECHAR"`).test(zerou.DadosAntes) && /"folha":70054/.test(zerou.DadosDepois),
    "a trilha: a auditoria guarda o voto zerado e a folha corrigida", zerou);
  ok(reais(await escalar(`SELECT Valor FROM FinLancamentos WHERE Folha = 70054`)) === "100.00", "a folha ficou com R$ 100,00");
  const rep2 = await um(`SELECT Dizimos, Arrecadado, ParteGeral FROM FinRepasses WHERE RepasseId = ${r2}`);
  ok(reais(rep2.Dizimos) === "1000.00" && reais(rep2.Arrecadado) === "5000.00" && reais(rep2.ParteGeral) === "3000.00", "o recibo dado não muda (o repasse fica como foi aceito)", rep2);

  console.log("== quem vota vê as folhas corrigidas; quem corrigiu uma folha do mês não vota o novo fechamento (o I1 do portão) ==");
  let pn = await GET(HF, "", S.ana, { mes: "2027-01" });
  let cs = (pn.body.final && pn.body.final.corrigidas) || [];
  ok(pn.status === 200 && cs.length === 1 && cs[0].folha === 70054 && cs[0].congregacao === "Vila Nova E2E" && cs[0].antes.valor === 20000 && cs[0].depois.valor === 10000
    && cs[0].motivo === "o valor digitado não confere com a folha" && typeof cs[0].por === "string" && /^2027-03-12T/.test(cs[0].em) && !("porId" in cs[0])
    && pn.body.final.corrigiNaReabertura === false && pn.body.final.possoVotar === true,
    "o painel da Ana: a folha 70.054 de Vila Nova, R$ 200,00 → R$ 100,00, o motivo, quem e quando (sem o número de quem corrigiu); ela vota", pn.body.final);
  ok((pn.body.final.votos || []).every((x) => x.voto === null), "o painel da Ana: nenhum voto dado (o do Sérgio foi zerado)", pn.body.final.votos);
  v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-03-12" });
  ok(v.sucesso && !v.fechou, "o Paulo vota FECHAR vendo a correção: o voto do Sérgio, dado antes dela, não conta e janeiro não fecha", v);
  // a outra ordem do revisor: quem votou e depois corrige
  r = await corrigir(S.pauloGeral, correcao(70054, { pessoa: { nome: "Beltrano Teste" }, motivo: "o nome de quem deu estava errado" }));
  ok(r.status === 200 && r.body.sucesso, "o Paulo (conselheiro com o financeiro da Geral) corrigiu o nome na folha 70.054 (sem mudar dinheiro)", r.body);
  ok((await votosDaRodada()) === "", "o Paulo votou e depois corrigiu: o voto dele foi zerado com a correção", await votosDaRodada());
  pn = await GET(HF, "", S.paulo, { mes: "2027-01" });
  cs = (pn.body.final && pn.body.final.corrigidas) || [];
  ok(cs.length === 2 && pn.body.final.corrigiNaReabertura === true && pn.body.final.possoVotar === false,
    "o painel do Paulo: as 2 correções, e ele não vota (corrigiNaReabertura)", pn.body.final);
  // o N1 da reconferência (LGPD): o painel não manda quem deu o dízimo, nem o número da ficha nem o nome; só que o nome mudou
  const ladosLimpos = cs.every((x) => ["antes", "depois"].every((k) => x[k] && !("membroId" in x[k]) && !("quem" in x[k])));
  ok(ladosLimpos && cs[0].mudouQuem === false && cs[1].mudouQuem === true && !/Fulano|Beltrano|membroId|"quem"/.test(JSON.stringify(cs)),
    "o painel: sem a ficha e o nome de quem deu (só \"o nome mudou\" na 2ª correção; o N1)", cs);
  antes = await retrato();
  r = await POST(HF, "votar", S.paulo, { mes: "2027-01", voto: "FECHAR" });
  ok(r.status === 422 && r.body.mensagem === "Você corrigiu folha de janeiro na reabertura: o novo fechamento é votado pelos outros conselheiros.",
    "o voto do Paulo é recusado com a frase clara", r.body);
  v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "AINDA_NAO", motivo: "quero ver de novo" }, eu: CF_PAULO, hoje: "2027-03-12" });
  ok(!v.sucesso && (await retrato()) === antes, "nem o \"ainda não\" do Paulo: nada gravado", v);

  // os 3 números da Igreja toda antes do novo fechamento (o acerto muda o dinheiro de lado, sem mudar o total)
  const numerosAntes = (await GET(HS, "", S.geral, {})).body.numeros.map((x) => x.valor);

  console.log("== o novo fechamento: o voto do Conselho, sem nova conferência ==");
  await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-03-12" });
  v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_SERGIO, hoje: "2027-03-12" });
  ok(v.sucesso && v.fechou, "janeiro fechado de novo (2ª rodada)", v);
  const ret2 = await retratoDe(2);
  const vn2 = ret2.find((x) => x.CongregacaoId === VILA_NOVA), ce2 = ret2.find((x) => x.CongregacaoId === CENTRAL);
  ok(vn2 && reais(vn2.Arrecadado) === "4900.00" && reais(vn2.Liquido) === "4900.00" && reais(vn2.ParteGeral) === "2940.00",
    "o relatório de Vila Nova refeito pelas folhas: R$ 4.900,00, a parte da Geral R$ 2.940,00", vn2);
  ok(ce2 && reais(ce2.Arrecadado) === "2000.00" && reais(ce2.ParteGeral) === "1200.00", "Central fica como estava", ce2);
  const acertos = await q(`SELECT AcertoId, CongregacaoId, CONVERT(char(10), Mes, 126) AS Mes, Dizimos, OfertaCulto, OfertaVoluntaria, ParteAntes, ParteDepois, Diferenca,
    CONVERT(char(10), Dia, 126) AS Dia FROM FinMesesAcertos ORDER BY AcertoId`);
  const a1 = acertos[0];
  ok(acertos.length === 1 && a1.CongregacaoId === VILA_NOVA && a1.Mes === "2027-01-01" && reais(a1.Dizimos) === "3900.00" && reais(a1.OfertaCulto) === "1000.00"
    && reais(a1.OfertaVoluntaria) === "0.00" && reais(a1.ParteAntes) === "3000.00" && reais(a1.ParteDepois) === "2940.00" && reais(a1.Diferenca) === "-60.00"
    && a1.Dia === "2027-03-12", "a linha do acerto: Vila Nova, janeiro, R$ 3.000,00 → R$ 2.940,00 (− R$ 60,00), no dia do voto", acertos);
  const movs = await q(`SELECT cc.Codigo, m.Valor, CONVERT(char(10), m.DataMovimento, 126) AS Dia, m.Descricao, m.AcertoId FROM FinMovimentosCentro m
    JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId WHERE m.Tipo = 'ACERTO' ORDER BY cc.Codigo`);
  const doCentro = (cod) => movs.find((m) => m.Codigo === cod);
  ok(movs.length === 3 && reais(doCentro("GERAL_PRESIDENTE").Valor) === "-16.20" && reais(doCentro("GERAL_TESOURO").Valor) === "-36.00"
    && reais(doCentro("GERAL_CONVENCAO").Valor) === "-7.80", "a diferença nos 3 centros da Geral, na proporção do rateio (− 16,20, − 36,00, − 7,80)", movs);
  ok(movs.every((m) => m.Dia === "2027-03-12" && m.AcertoId === a1.AcertoId && m.Descricao === "Acerto da reabertura de janeiro · Vila Nova E2E"),
    "os movimentos no dia do voto, ligados à linha do acerto, com a descrição", movs);
  const audit = await um(`SELECT TOP 1 DadosDepois FROM AuditLog WHERE Acao = 'FIN_MES_VOTO' ORDER BY AuditId DESC`);
  ok(audit && /"acertos":\[\{"congregacaoId":2,"mes":"2027-01","antes":300000,"depois":294000,"diferenca":-6000\}\]/.test(audit.DadosDepois),
    "a auditoria do voto guarda o acerto", audit);
  ok(corrigiveis(await planilha(S.geral, VILA_NOVA)).length === 0, "fechado de novo: a planilha da Geral não marca mais nenhuma");
  r = await corrigir(S.geral, correcao(70053, { valor: "700,00" }));
  ok(r.status === 422 && /só se corrige com o mês reaberto/.test(r.body.mensagem), "fechado de novo: a Geral não corrige mais (422)", r.body);
  ok(await recusaNoBanco(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, CriadoPor)
    SELECT CentroCustoId, 'ACERTO', 1, '2027-03-12', ${TESOUREIRO_GERAL} FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'`), "o banco recusa o ACERTO sem a linha do acerto");
  ok(await recusaNoBanco(`INSERT INTO FinMesesAcertos (FechamentoId, CongregacaoId, Mes, Dizimos, OfertaCulto, OfertaVoluntaria, ParteAntes, ParteDepois, Diferenca, Dia)
    SELECT TOP 1 FechamentoId, ${CENTRAL}, '2027-01-01', 0, 0, 0, 10, 20, 5, '2027-03-12' FROM FinMesesFechamento ORDER BY FechamentoId DESC`),
    "o banco recusa a linha com a diferença que não confere");

  console.log("== quem lê o mês refeito: o relatório, o saldo, os 3 números, o livro do Tesouro Geral e o pacote do contador ==");
  r = await GET(HR, "", S.local, { mes: "2027-01" });
  let d = r.body.dinheiro || {};
  ok(r.status === 200 && d.refeitoEm === "2027-03-12" && d.dizimos === 390000 && d.ofertaCulto === 100000 && d.ofertaVoluntaria === 0 && d.arrecadado === 490000
    && d.liquido === 490000 && d.parteGeral === 294000, "o relatório de Vila Nova: refeito em 12/03, com os números das folhas", d);
  ok((r.body.repasses || []).map((x) => x.valor).join(",") === "400000,100000", "o relatório: o valor de cada repasse (o recibo) não muda", r.body.repasses);
  r = await GET(HR, "", S.geral, { mes: "2027-01" });
  const itemDe = (id) => (r.body.itens || []).find((x) => x.id === id) || {};
  ok(itemDe(VILA_NOVA).refeitoEm === "2027-03-12" && itemDe(VILA_NOVA).arrecadado === 490000 && itemDe(VILA_NOVA).parteGeral === 294000
    && itemDe(CENTRAL).refeitoEm === null && itemDe(CENTRAL).arrecadado === 200000, "a lista da Geral: Vila Nova refeita; Central, não", r.body.itens);
  r = await GET(HR, "", S.geral, { mes: "2027-01", congregacao: String(CENTRAL) });
  ok(r.status === 200 && r.body.dinheiro && r.body.dinheiro.refeitoEm === null && r.body.dinheiro.arrecadado === 200000, "o relatório de Central sem a marca", r.body.dinheiro);
  // o I2 do portão: a folha do mural, a conferência pública pelo QR e os gráficos leem o mês refeito, com a marca, como o relatório
  const REFEITO = "Refeito em 12/03/2027, depois da reabertura";
  const valoresDas = (contas) => ((contas && contas.linhas) || []).map((x) => x.valor).join(",");
  r = await GET(HM, "", S.local, { mes: "2027-01" });
  let contas = r.body.mural && r.body.mural.contas;
  ok(r.status === 200 && contas && valoresDas(contas) === "490000,0,490000,294000,196000" && contas.refeito === REFEITO,
    "a folha do mural de Vila Nova: as contas refeitas (R$ 4.900,00; a Geral R$ 2.940,00), com a marca", contas);
  r = await GET(HM, "", S.geral, { mes: "2027-01", congregacaoId: String(CENTRAL) });
  contas = r.body.mural && r.body.mural.contas;
  ok(r.status === 200 && contas && valoresDas(contas) === "200000,0,200000,120000,80000" && contas.refeito === null, "a folha do mural de Central, sem a marca", contas);
  await q(`UPDATE FinRepasses SET CodigoMural = N'M4VN-27KD' WHERE RepasseId = ${r2}`);
  const pub = await conferirPublico("M4VN-27KD-1");
  ok(pub.status === 200 && pub.body.tipo === "mural" && valoresDas(pub.body.contas) === "490000,0,490000,294000,196000" && pub.body.contas.refeito === REFEITO,
    "a conferência pública da folha do mural (o QR): as contas refeitas, com a marca", pub.body);
  r = await GET(HG, "", S.local, {});
  const gLocal = ((r.body && r.body.linhas) || []).find((x) => x.congregacaoId === VILA_NOVA && x.mes === "2027-01-01") || {};
  ok(r.status === 200 && gLocal.dizimos === 390000 && gLocal.ofertas === 100000 && gLocal.arrecadado === 490000 && gLocal.chegou === 500000 && gLocal.retido === 0,
    "os gráficos de Vila Nova: janeiro com os números refeitos (o que chegou não muda)", gLocal);
  const rateio = await um(`SELECT ISNULL(SUM(Presidente), 0) AS P, ISNULL(SUM(Tesouro), 0) AS T, ISNULL(SUM(Fundo + DizimoPastor), 0) AS C FROM FinRateioRepasses
    WHERE EstornadoEm IS NULL AND CongregacaoId = ${VILA_NOVA} AND Mes = '2027-01-01'`);
  r = await GET(HG, "", S.geral, {});
  const gGeral = ((r.body && r.body.linhas) || []).find((x) => x.congregacaoId === VILA_NOVA && x.mes === "2027-01-01") || {};
  const cent = (v) => Math.round(Number(v) * 100);
  ok(r.status === 200 && gGeral.arrecadado === 490000 && gGeral.presidente === cent(rateio.P) - 1620 && gGeral.tesouro === cent(rateio.T) - 3600
    && gGeral.convencao === cent(rateio.C) - 780, "os gráficos da Geral: os 3 centros de janeiro de Vila Nova com o acerto (− 16,20, − 36,00, − 7,80)", { gGeral, rateio });
  r = await GET(HS, "", S.local, {});
  const linhasVN = (r.body.congregacao && r.body.congregacao.linhas) || [];
  const iAcerto = linhasVN.findIndex((x) => x.tipo === "acerto");
  const acertoVN = linhasVN[iAcerto] || {};
  ok(linhasVN.filter((x) => x.tipo === "acerto").length === 1 && acertoVN.titulo === "Acerto da reabertura de janeiro" && acertoVN.detalhe === "o relatório refeito"
    && acertoVN.valor === 6000 && acertoVN.dia === "12/03" && acertoVN.saldo === (iAcerto > 0 ? linhasVN[iAcerto - 1].saldo : 0) + 6000,
  "o extrato de Vila Nova: os R$ 60,00 voltam no acerto da reabertura, no dia do voto", acertoVN);
  const numerosDepois = (await GET(HS, "", S.geral, {})).body.numeros.map((x) => x.valor);
  ok(numerosDepois[0] === numerosAntes[0] && numerosDepois[1] === numerosAntes[1] + 6000 && numerosDepois[2] === numerosAntes[2] - 6000,
    "os 3 números: o total da conta não muda; R$ 60,00 passam da Geral para as congregações", { numerosAntes, numerosDepois });
  const tesouro = await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'`);
  r = await GET(HT, "livro", S.geral, { centro: String(tesouro) });
  const doLivro = ((r.body && r.body.linhas) || []).filter((x) => x.tipo === "ACERTO");
  ok(r.status === 200 && doLivro.length === 1 && doLivro[0].titulo === "Acerto da reabertura de janeiro · Vila Nova E2E" && doLivro[0].valor === -3600
    && doLivro[0].dia === "2027-03-12" && doLivro[0].sub === "o relatório refeito, na proporção do rateio", "o livro do Tesouro Geral: a linha do acerto (− R$ 36,00)", doLivro);
  ok(!(doLivro[0] || {}).estornavel, "a linha do acerto não se estorna pelo livro", doLivro[0]);
  r = await GET(HK, "", S.geral, { ano: "2027" });
  ok(r.status === 200 && JSON.stringify(r.body.mudouDepoisDoEnvio) === JSON.stringify([{ mes: "2027-01", dia: "2027-03-12" }]),
    "o pacote mandado em 17/02 mudou: janeiro refeito em 12/03 (a tela pede para mandar de novo; o M4 do portão)", r.body.mudouDepoisDoEnvio);
  r = await GET(HK, "pacote", S.geral, { ano: "2027" });
  const doDiario =((r.body && r.body.diario) || []).filter((x) => x.tipo === "Acerto da reabertura");
  ok(r.status === 200 && JSON.stringify(r.body.refeitos) === JSON.stringify([{ mes: "2027-01", dia: "2027-03-12" }]), "o pacote do contador: janeiro refeito em 12/03", r.body.refeitos);
  ok(doDiario.length === 1 && doDiario[0].dia === "2027-03-12" && doDiario[0].entrada === -10000 && doDiario[0].onde === "Vila Nova E2E"
    && doDiario[0].historico === "Acerto da reabertura: o relatório de janeiro de 2027 de Vila Nova E2E refeito pelas folhas", "o livro diário: o acerto do relatório refeito (− R$ 100,00 de dízimo)", doDiario);
  const diz = ((r.body.resultado && r.body.resultado.receitas) || []).find((x) => x.rotulo === "Dízimos");
  ok(diz && diz.valor === 590000, "o resultado do pacote: os dízimos de janeiro com o acerto (R$ 6.000,00 − R$ 100,00 = R$ 5.900,00)", r.body.resultado);
  ok((await GET(HK, "pacote", S.local, { ano: "2027" })).status === 403, "o pacote é só da Geral (a congregação: 403)");

  console.log("== 20/03/2027: a 2ª reabertura; a correção que não muda a parte da Geral ==");
  RELOGIO.fixar("2027-03-20T15:00:00Z");
  sessoes();
  // o N2 da reconferência: o pacote mandado no MESMO dia do novo fechamento, antes dele, também pede para mandar de novo
  r = await POST(HK, "mandar", S.geral, { ano: 2027 });
  ok(r.status === 201 && r.body.entrega && r.body.entrega.dia === "2027-03-20" && r.body.entrega.ateMes === 1, "o pacote de 2027 mandado de novo em 20/03, até janeiro", r.body);
  r = await GET(HK, "", S.geral, { ano: "2027" });
  ok(r.status === 200 && JSON.stringify(r.body.mudouDepoisDoEnvio) === "[]", "mandado de novo depois do refeito de 12/03: nada a avisar", r.body.mudouDepoisDoEnvio);
  await reabrir("A folha 70.052 de Vila Nova era dízimo, não oferta de culto.");

  console.log("== a corrida: a correção espera o voto que fecha e não cai no mês fechado ==");
  // o voto que fecha em andamento: a transação dele pega a trava do fechamento e grava o retrato; aqui o roteiro faz o papel do voto (a mesma
  // trava, na mesma ordem) e a correção da Geral corre num processo próprio
  {
    const { sql } = L;
    const voto = new sql.Transaction(pool);
    await voto.begin();
    const tr = await new sql.Request(voto).query(`DECLARE @r INT; EXEC @r = sp_getapplock @Resource = N'fin-fechamento', @LockMode = 'Exclusive',
      @LockOwner = 'Transaction', @LockTimeout = 5000; SELECT @r AS r`);
    ok(Number(tr.recordset[0].r) >= 0, "o voto pegou a trava do fechamento");
    const usuario = { membroId: TESOUREIRO_GERAL, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] };
    const spec = { funcao: { modulo: "finLancamentosDb", nome: "corrigir", args: [usuario, { geral: true, dados: correcao(70053, { valor: "700,00" }), por: TESOUREIRO_GERAL }] },
      t0: Date.now() };
    let respondeu = false;
    const corrigindo = new Promise((resolve) => {
      const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
      let saida = ""; p.stdout.on("data", (d) => { saida += d; });
      p.on("exit", () => { respondeu = true; const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida }); });
    });
    await new Promise((res) => setTimeout(res, 6000));
    const durante = reais((await new sql.Request(voto).query(`SELECT Valor FROM FinLancamentos WHERE Folha = 70053`)).recordset[0].Valor);
    ok(!respondeu && durante === "800.00", "com o voto em andamento, a correção espera a trava (não respondeu; a folha não mudou)", { respondeu, durante });
    const f3 = Number((await new sql.Request(voto).query(`INSERT INTO FinMesesFechamento (Mes, Rodada, FechadoEm) OUTPUT INSERTED.FechamentoId
      VALUES ('2027-01-01', 99, SYSUTCDATETIME())`)).recordset[0].FechamentoId);
    await new sql.Request(voto).query(`INSERT INTO FinMesesRelatorios (FechamentoId, RepasseId, CongregacaoId, Mes, Arrecadado, Despesas, Liquido, ParteGeral)
      VALUES (${f3}, ${r2}, ${VILA_NOVA}, '2027-01-01', 4900, 0, 4900, 2940)`);
    await voto.commit();
    const res = await corrigindo;
    ok(res.sucesso === false && /só se corrige com o mês reaberto/.test(res.mensagem || ""), "o voto fechou janeiro: a correção que esperava é recusada", res);
    ok(reais(await escalar(`SELECT Valor FROM FinLancamentos WHERE Folha = 70053`)) === "800.00", "a folha não mudou no mês fechado");
    // a sobra do caso sai (o fechamento da corrida era de mentira): janeiro volta a estar reaberto
    await q(`DELETE FROM FinMesesRelatorios WHERE FechamentoId = ${f3}; DELETE FROM FinMesesFechamento WHERE FechamentoId = ${f3}`);
  }

  r = await corrigir(S.geral, correcao(70052, { valor: "1000,00" }));
  ok(r.status === 200 && r.body.sucesso && r.body.mensagem === "Folha 70.052 corrigida.",
    "a Geral corrigiu a folha 70.052 (oferta de culto → dízimo, o mesmo valor); sem voto dado, a frase é só a da correção", r.body);
  await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-03-20" });
  v = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-03-20" });
  ok(v.sucesso && v.fechou, "janeiro fechado de novo (3ª rodada)", v);
  r = await GET(HK, "", S.geral, { ano: "2027" });
  ok(r.status === 200 && JSON.stringify(r.body.mudouDepoisDoEnvio) === JSON.stringify([{ mes: "2027-01", dia: "2027-03-20" }]),
    "o pacote mandado em 20/03 e janeiro refeito no mesmo dia, depois: o aviso sai (o N2)", r.body.mudouDepoisDoEnvio);
  r = await POST(HK, "mandar", S.geral, { ano: 2027 });
  ok(r.status === 201 && JSON.stringify((await GET(HK, "", S.geral, { ano: "2027" })).body.mudouDepoisDoEnvio) === "[]",
    "mandado de novo no mesmo dia, depois do refeito: o aviso some", r.body);
  const ret3 = await retratoDe(3);
  const vn3 = ret3.find((x) => x.CongregacaoId === VILA_NOVA);
  ok(vn3 && reais(vn3.Arrecadado) === "4900.00" && reais(vn3.ParteGeral) === "2940.00", "o relatório refeito parte do refeito antes (R$ 4.900,00; R$ 2.940,00)", vn3);
  const a2 = (await q(`SELECT Dizimos, OfertaCulto, ParteAntes, ParteDepois, Diferenca, CONVERT(char(10), Dia, 126) AS Dia FROM FinMesesAcertos ORDER BY AcertoId`))[1];
  ok(a2 && reais(a2.Dizimos) === "4900.00" && reais(a2.OfertaCulto) === "0.00" && reais(a2.ParteAntes) === "2940.00" && reais(a2.Diferenca) === "0.00" && a2.Dia === "2027-03-20",
    "a folha corrigida sem mudar a parte da Geral: a linha do acerto com diferença zero", a2);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE Tipo = 'ACERTO'`)) === 3, "a diferença zero não lança movimento");
  r = await GET(HR, "", S.local, { mes: "2027-01" });
  d = r.body.dinheiro || {};
  ok(d.refeitoEm === "2027-03-20" && d.dizimos === 490000 && d.ofertaCulto === 0 && d.parteGeral === 294000, "o relatório: refeito de novo em 20/03 (o dízimo no lugar da oferta)", d);
  r = await GET(HS, "", S.local, {});
  ok(((r.body.congregacao && r.body.congregacao.linhas) || []).filter((x) => x.tipo === "acerto").length === 1, "o extrato: a diferença zero não faz linha");
  r = await GET(HK, "pacote", S.geral, { ano: "2027" });
  ok(JSON.stringify(r.body.refeitos) === JSON.stringify([{ mes: "2027-01", dia: "2027-03-20" }]), "o pacote: janeiro refeito de novo em 20/03", r.body.refeitos);
  const acertosDoDiario = (r.body.diario || []).filter((x) => x.tipo === "Acerto da reabertura").map((x) => `${x.dia} ${x.entrada}`).join("|");
  ok(acertosDoDiario === "2027-03-12 -10000|2027-03-20 0", "o diário: o 2º acerto só troca a oferta pelo dízimo (entrada zero)", acertosDoDiario);
  const rec = ((r.body.resultado && r.body.resultado.receitas) || []).slice(0, 2).map((x) => `${x.rotulo} ${x.valor}`).join("|");
  ok(rec === "Dízimos 690000|Oferta de culto e oferta voluntária 0", "o resultado: R$ 1.000,00 da oferta de culto passam ao dízimo", rec);

  console.log("== a espécie com Vila Nova negativa (a folha corrigida para menos já tinha ido à Geral) não trava o próximo repasse (o M1 do portão) ==");
  r = await GET(HS, "", S.local, {});
  const comElaVN = r.body.congregacao && r.body.congregacao.comEla;
  ok(r.status === 200 && comElaVN === -10000, "o saldo de Vila Nova: R$ 100,00 a acertar em espécie (− 10000)", r.body.congregacao);
  r = await POST(HP, "mandar", S.local, { congregacaoId: VILA_NOVA, vaiLevar: "0,01", ultimo: false });
  ok(r.status === 422 && r.body.mensagem === "Em espécie, Vila Nova E2E tem R$ 0,00 para levar: confira o valor.", "levar espécie que ela não tem: recusado, com R$ 0,00", r.body);
  r = await POST(HP, "mandar", S.local, { congregacaoId: VILA_NOVA, vaiLevar: "0,00", ultimo: false });
  // sem folha nova, o mandar passa da espécie e para no "nada lançado" (antes, parava na espécie)
  ok(r.status === 422 && /^Nada lançado em janeiro desde o último repasse/.test(r.body.mensagem),
    "o repasse sem espécie passa da espécie (antes: 422 \"tem R$ -100,00 para levar\"); sem folha nova, para no \"nada lançado\"", r.body);
  await lancar({ folha: 70055, ...vn, dia: "2027-01-20", tipo: "DIZIMO", valor: 50 });
  r = await POST(HP, "mandar", S.local, { congregacaoId: VILA_NOVA, vaiLevar: "0,00", ultimo: false });
  ok(r.status === 200 && r.body.sucesso, "com a folha 70.055 lançada, o repasse vai sem espécie (a espécie com ela ainda negativa)", r.body);
  // o M6 do portão: a folha de um repasse só mandado (ainda sem o aceite) diz isso, não "repasse aceito"
  r = await corrigir(S.geral, correcao(70055, { valor: "40,00" }));
  ok(r.status === 422 && r.body.mensagem === "A folha 70.055 está num repasse que ainda espera o aceite da Tesouraria Geral: confira no aceite; depois, ela só se corrige com o mês reaberto pelo Conselho Fiscal.",
    "a Geral, na folha do repasse só mandado: a frase certa (o M6 do portão)", r.body);

  // o M5 do portão: a corrida DE VERDADE (o votarFechamento × o corrigir, cada um num processo, com a conexão própria), nas duas ordens, sem e com o
  // READ_COMMITTED_SNAPSHOT (o padrão do Azure SQL). Em toda rodada o retrato que fecha é a soma das folhas, e os acertos e os movimentos somam a diferença
  console.log("== a corrida de verdade: o voto que fecha × a correção da Geral, nas duas ordens, sem e com o READ_COMMITTED_SNAPSHOT ==");
  {
    const operario = (spec) => new Promise((resolve) => {
      const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
      let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
      p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida: saida.slice(-400) }); });
    });
    const usuario = { membroId: TESOUREIRO_GERAL, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] };
    const somaVN = async () => cent(await escalar(`SELECT SUM(l.Valor + ISNULL(l.Voluntaria, 0)) FROM FinLancamentos l JOIN FinRepasses r ON r.RepasseId = l.RepasseId
      WHERE r.CongregacaoId = ${VILA_NOVA} AND r.Mes = '2027-01-01' AND r.Situacao = N'ACEITO'`));
    const retratoVN = async () => um(`SELECT TOP 1 mr.Arrecadado, mr.ParteGeral FROM FinMesesRelatorios mr JOIN FinMesesFechamento f ON f.FechamentoId = mr.FechamentoId
      WHERE f.Mes = '2027-01-01' AND f.FechadoEm IS NOT NULL AND f.ReabertoEm IS NULL AND mr.CongregacaoId = ${VILA_NOVA} ORDER BY f.FechamentoId DESC`);
    // as rodadas: [o atraso da correção em ms (negativo: ela sai antes), o RCSI]; a correção antes (aplicada e vista pelo voto) e depois (recusada)
    // (a correção faz mais idas ao banco antes da trava que o voto: com 60 ms de vantagem, o voto ainda chegava antes, e com
    // 300 ms também, no computador carregado: a vantagem é a mesma dos dois lados, 1,5 s)
    const RODADAS = [[-1500, false], [1500, false], [-1500, true], [1500, true]];
    const vistas = { aplicada: 0, recusada: 0 };
    for (let k = 0; k < RODADAS.length; k++) {
      const [desvio, rcsi] = RODADAS[k];
      if (rcsi && k === 2) {
        await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
        ok(Number(await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "o READ_COMMITTED_SNAPSHOT ligado");
      }
      const dia = `2027-03-${String(25 + k).padStart(2, "0")}`;
      RELOGIO.fixar(`${dia}T15:00:00Z`);
      sessoes();
      await reabrir(`A corrida ${k + 1}: a folha 70.051 de Vila Nova.`);
      await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: dia });
      const antesFolha = cent(await escalar(`SELECT Valor FROM FinLancamentos WHERE Folha = 70051`));
      const novo = antesFolha - 137 * (k + 1);
      const valor = `${Math.floor(novo / 100)},${String(novo % 100).padStart(2, "0")}`;
      const t0 = Date.now() + 10000;
      const [c1, v2] = await Promise.all([
        operario({ funcao: { modulo: "finLancamentosDb", nome: "corrigir", args: [usuario, { geral: true, dados: correcao(70051, { valor }), por: TESOUREIRO_GERAL }] }, t0: t0 + desvio }),
        operario({ funcao: { modulo: "finFechamentoMesDb", nome: "votarFechamento", args: [{ mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_SERGIO, hoje: dia }] }, t0 })]);
      // a correção que vem antes do voto zera o voto da Ana (o resto do I1): o do Sérgio sozinho não fecha, e os dois votam de novo, vendo a correção
      const fechouNaCorrida = !!(v2 && v2.sucesso && v2.fechou);
      let fechou = fechouNaCorrida;
      for (const eu of [CF_ANA, CF_SERGIO]) {
        if (!fechou) { const de = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu, hoje: dia }); fechou = !!(de && de.sucesso && de.fechou); }
      }
      const folhaAgora = cent(await escalar(`SELECT Valor FROM FinLancamentos WHERE Folha = 70051`));
      const ret = await retratoVN(), soma = await somaVN();
      const somaAcertos = cent(await escalar(`SELECT ISNULL(SUM(Diferenca), 0) FROM FinMesesAcertos WHERE CongregacaoId = ${VILA_NOVA}`));
      const somaMovs = cent(await escalar(`SELECT ISNULL(SUM(m.Valor), 0) FROM FinMovimentosCentro m JOIN FinMesesAcertos a ON a.AcertoId = m.AcertoId
        WHERE a.CongregacaoId = ${VILA_NOVA}`));
      const aplicada = !!(c1 && c1.sucesso === true) && folhaAgora === novo;
      const recusada = !!(c1 && c1.sucesso === false) && folhaAgora === antesFolha && /só se corrige com o mês reaberto|está gravando um voto agora/.test(c1.mensagem || "");
      if (aplicada) vistas.aplicada += 1; else if (recusada) vistas.recusada += 1;
      ok(fechou && ret && cent(ret.Arrecadado) === soma && cent(ret.ParteGeral) === Math.floor((soma * 60 + 50) / 100) && 300000 + somaAcertos === cent(ret.ParteGeral)
        && somaMovs === somaAcertos && (aplicada || recusada) && !(aplicada && fechouNaCorrida),
      `rodada ${k + 1} (a correção ${desvio < 0 ? "antes" : "depois"} do voto${rcsi ? ", RCSI" : ""}): ${aplicada ? "aplicada, zera o voto da Ana e é vista no voto de novo" : `recusada ("${(c1 && c1.mensagem) || ""}")`}; o retrato é a soma das folhas`,
      { c1, v2, antesFolha, folhaAgora, novo, ret, soma, somaAcertos, somaMovs });
    }
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT OFF WITH ROLLBACK IMMEDIATE");
    ok(vistas.aplicada >= 1 && vistas.recusada >= 1, "as duas ordens aconteceram (a correção aplicada antes do voto e recusada depois dele)", vistas);
  }

  console.log("== a volta da 218 com acerto: para sem mexer em nada ==");
  const antesVolta = await retrato();
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50218|parou sem mexer/.test(String(e.message)); }
  ok(parou && (await retrato()) === antesVolta, "a volta parou: já há acerto");
  fim("e2e-159 financeiro: o mês reaberto, a correção da Geral e o acerto no novo fechamento");
})().catch((e) => { console.error(e); process.exit(1); });
