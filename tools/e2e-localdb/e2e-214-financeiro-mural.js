// e2e-214-financeiro-mural.js — FASE 10, Financeiro (módulo 2), parte 10 (issue #127): A FOLHA DO MURAL e a CONFERÊNCIA PÚBLICA do recibo e da
// folha, contra o SQL Server de verdade. Tela aprovada: rodada 26, "r26-folha-mural", opção 1. Base: cenario-200, com a 207 a 213 aplicadas aqui de
// novo (idempotentes) e a 217 (o código próprio da folha) duas vezes, no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-214-financeiro-mural.js
// Cobre:
// - o caminho de verdade: os blocos entregues, as folhas do mês anterior lançadas (com o nome do cadastro, o digitado, a oferta sem nome, a arrancada,
//   a cancelada e as 2 marcadas "mês posterior"), o 1º repasse e o último aceitos pela Geral (o fechamento);
// - antes do fechamento, a folha não existe ({ vazio: true }); depois, as 2 folhas (50 + 5), sem valor, com o código próprio do mural (a 217, A8 do
//   portão de 09/12) e o número da folha, o QR, as contas do fechamento (provisório) e as 3 assinaturas;
// - a tesouraria que assina, no último dia do cargo (#168): às 12h, às 21h e às 23h59 em Belém ainda é a do cargo; à 00h00 do dia seguinte, a que ficou;
// - a congregação, a área (que escolhe; sem escolher, a 1ª), a Geral e o Conselho Fiscal; o mês pedido;
// - a conferência pública: o recibo (o último e o do meio), cada folha do mural (as contas só na última), nunca os nomes; o mesmo 404 para o que não
//   existe e para o lixo; o código da folha sem o número não abre recibo nenhum, e o do recibo com um número não abre folha (A8); o limitador (429);
// - a bateria de segurança: sem sessão 401, sem a permissão 403, outra congregação e a que não existe com o mesmo 404, lixo em cada campo, só GET.
// Dados de mentira.
// O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o mês de agora é março; o anterior, fevereiro). Com o
// relógio de verdade, em dezembro de 2026 o anterior era novembro, que a virada recusa desde a 1ª leva (o F1 do portão de 10/12).
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, chamar, GERAL, LIDER, API, path, LIXO, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const H = require(path.join(API, "FinMural/index.js"));
const HC = require(path.join(API, "ConferirDocumentoFin/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const conselho = GERAL(TESOUREIRO_GERAL, ["conselho_fiscal"]);
const semFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const MEMBROS = [[7921401, "Samuel Teste Mural"], [7921402, "Rebeca Teste Mural"], [7921403, "Joana Teste Mural"], [7921404, "Ivone Teste Mural"], [7921405, "Elias Teste Mural"]];
const DIRIGENTE = 7921406;

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), ano = anterior.slice(0, 4);
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const salvar = (token, congregacaoId, dia, linhas) => POST(HL, "salvar", token, { congregacaoId, dia, linhas });
const dizimo = (folha, membroId, valor = "100,00") => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa: { membroId } });
const mural = (token, query = {}) => GET(H, "", token, query);
// a rota pública: o código vem no caminho; a origem, no cabeçalho (o limitador conta por origem)
let origem = 10;
async function conferir(codigo, ip) {
  const ctx = { bindingData: { codigo }, log: { error() { }, info() { }, warn() { } } };
  await HC(ctx, { method: "GET", query: {}, headers: { "x-forwarded-for": ip || `203.0.113.${origem}, 10.0.0.1` } });
  return ctx.res || { status: 0, body: null };
}
async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const TABELAS = ["FinRepasses", "FinLancamentos", "FinFolhas", "FinRelatoriosMes", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}

(async () => {
  console.log(`== hoje (Belém): ${hoje}; o mês do mural: ${R.nomeDoMes(anterior)} de ${ano} ==`);
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 217, 219]) await aplicarMigracao(n);   // até a 218 (a #159 lê o mês refeito); a 219 (#137)
  const CENTRAL = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Central E2E'`));
  const VILA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`));
  ok(CENTRAL > 0 && VILA > 0, "as congregações do cenário");
  const nomeGeral = await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${TESOUREIRO_GERAL}`);
  const nomeLocal = await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${TESOUREIRA_LOCAL}`);
  const sexoLocal = await escalar(`SELECT Sexo FROM MembroReferencia WHERE MembroId = ${TESOUREIRA_LOCAL}`);
  const papelLocal = sexoLocal === "F" ? "tesoureira" : sexoLocal === "M" ? "tesoureiro" : "tesouraria";

  console.log("== o cenário: os blocos, as folhas do mês anterior, o 1º repasse ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA);
  for (const primeira of [70051, 70101]) {
    ok((await POST(HB, "entregar", geral, { primeiraFolha: primeira, congregacaoId: VILA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: diaAnt("02") })).status === 200,
      `o bloco da ${primeira} entregue a Vila Nova`);
  }
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES ${MEMBROS.map(([id, nome]) => `(${id}, N'${nome}', ${VILA}, 'ATIVO')`).join(", ")},
    (${DIRIGENTE}, N'Daniel Teste Dirigente', ${VILA}, 'ATIVO')`);
  await q(`UPDATE MembroReferencia SET CargoMinisterial = N'PASTOR' WHERE MembroId = ${DIRIGENTE}`);
  const papelDirigente = await escalar(`SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Dirigente de Congregação'`);
  if (papelDirigente) await q(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (${DIRIGENTE}, ${papelDirigente}, 'CONGREGACAO', ${VILA})`);
  // 70.051 a 70.080: dízimos com o nome do cadastro; a 70.055 é oferta de culto sem nome; a 70.056, o nome digitado; a 70.060 arrancada, a 70.061 cancelada
  const parte1 = [];
  for (let f = 70051; f <= 70080; f++) {
    if (f === 70055) parte1.push({ folha: f, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma: "ESPECIE", valor: "37,50" });
    else if (f === 70056) parte1.push({ folha: f, referente: "ESTE_MES", tipo: "DIZIMO", forma: "PIX", valor: "80,00", pessoa: { nome: "Visitante Digitado Mural" } });
    else if (f === 70060) parte1.push({ folha: f, excecao: { oQueAconteceu: "arrancada", observacao: "rasgou" } });
    else if (f === 70061) parte1.push({ folha: f, excecao: { oQueAconteceu: "cancelada", observacao: "errou o valor" } });
    else parte1.push(dizimo(f, MEMBROS[f % MEMBROS.length][0]));
  }
  r = await salvar(local, VILA, diaAnt("05"), parte1);
  ok(r.status === 200, "Vila Nova lançou da 70.051 à 70.080", r.body);
  r = await POST(HR, "mandar", local, { vaiLevar: "500,00", ultimo: false });
  ok(r.status === 200, "o 1º repasse mandado", r.body);
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "500,00" });
  ok(r.status === 200, "a Geral aceita o 1º (o recibo do meio)", r.body);
  const codigoDoMeio = await escalar(`SELECT Codigo FROM FinRepasses WHERE CongregacaoId = ${VILA} AND Mes = '${anterior}' AND Numero = 1`);
  ok(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(codigoDoMeio), "o recibo do meio tem o código", codigoDoMeio);

  console.log("== antes do fechamento, a folha do mural não existe ==");
  r = await mural(local);
  ok(r.status === 200 && r.body.vazio === true && r.body.mural === null && r.body.congregacao.nome === "Vila Nova E2E" && r.body.congregacoes.length === 0,
    "a congregação: { vazio: true }, sem seletor (uma congregação só)", r.body);
  // o resto do mês: 70.081 a 70.103 com o nome; a 70.104 e a 70.105 marcadas "mês posterior" (somam no mês de agora)
  const parte2 = [];
  for (let f = 70081; f <= 70103; f++) parte2.push(dizimo(f, MEMBROS[f % MEMBROS.length][0], "50,00"));
  parte2.push({ folha: 70104, referente: "MES_POSTERIOR" }, { folha: 70105, referente: "MES_POSTERIOR" });
  r = await salvar(local, VILA, diaAnt("20"), parte2);
  ok(r.status === 200, "Vila Nova lançou da 70.081 à 70.103 e marcou a 70.104 e a 70.105 \"mês posterior\"", r.body);
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 200, "o último repasse mandado", r.body);
  const idUltimo = r.body.id;
  r = await mural(local);
  ok(r.status === 200 && r.body.vazio === true, "mandado e ainda não aceito: a folha ainda não existe", r.body);
  r = await POST(HR, "aceitar", geral, { id: idUltimo, entregue: "0,00" });
  ok(r.status === 200, `a Geral aceita o último: ${R.nomeDoMes(anterior)} fechou`, r.body);
  const ult = await um(`SELECT Codigo, Arrecadado, ParteGeral, FechamentoProvisorio FROM FinRepasses WHERE RepasseId = ${idUltimo}`);
  const COD = ult.Codigo, arrecadado = Math.round(Number(ult.Arrecadado) * 100), parteGeral = Math.round(Number(ult.ParteGeral) * 100);
  ok(arrecadado === 26 * 10000 + 3750 + 8000 + 23 * 5000 && ult.FechamentoProvisorio === true, "o fechamento: o arrecadado do mês (sem as 2 marcadas), provisório", ult);

  console.log("== a folha do mural: a congregação ==");
  const antes = await retrato();
  r = await mural(local);
  const m = r.body.mural;
  ok(r.status === 200 && r.body.vazio === false && r.body.mes === anterior && m && m.total === 2, "2 folhas: 55 linhas, 50 + 5 (a última com as contas)", r.body);
  ok(m.cabecalho.titulo === `Congregação Vila Nova E2E · relatório de ${R.nomeDoMes(anterior)} de ${ano}` && m.cabecalho.sub === "blocos 1.401 e 1.402 · folhas 70.051 a 70.105",
    "o cabeçalho do r26: a congregação, o mês, os blocos e as folhas", m.cabecalho);
  const MURAL = String(m.folhas[0].codigo).replace(/-1$/, "");
  ok(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(MURAL) && MURAL !== COD, "A8: a folha do mural tem o código próprio, não o do recibo que fechou o mês", { MURAL, COD });
  ok(m.folhas.map((f) => [f.n, f.codigo, f.quantas, f.primeira, f.ultima].join()).join("|") === `1,${MURAL}-1,50,70.051,70.100|2,${MURAL}-2,5,70.101,70.105`,
    "cada folha: o código do mural com o número, quantas linhas e de qual a qual", m.folhas.map((f) => [f.n, f.codigo, f.quantas, f.primeira, f.ultima]));
  const linhas = m.folhas.flatMap((f) => f.linhas), porFolha = new Map(linhas.map((l) => [l.folha, l]));
  ok(porFolha.get("70.051").texto === MEMBROS[70051 % 5][1] && porFolha.get("70.051").marca === "nome" && porFolha.get("70.051").bloco === "1.401",
    "a 70.051: o nome do cadastro, o bloco 1.401", porFolha.get("70.051"));
  ok(porFolha.get("70.055").texto === "Oferta de culto (sem nome)" && porFolha.get("70.056").texto === "Visitante Digitado Mural", "a oferta sem nome e o nome digitado");
  ok(porFolha.get("70.060").texto === "folha arrancada" && porFolha.get("70.061").texto === "folha cancelada", "a arrancada e a cancelada, só a linha");
  ok(porFolha.get("70.104").texto === "referente ao mês posterior" && porFolha.get("70.105").marca === "posterior", "as 2 marcadas \"mês posterior\": só a linha, sem nome");
  ok(linhas.every((l) => Object.keys(l).join() === "bloco,folha,texto,marca"), "nenhuma linha leva valor (só o bloco, a folha, o texto e a marca)");
  const f1 = m.folhas[0];
  ok(f1.url.endsWith(`/conferir-financeiro.html?c=${encodeURIComponent(`${MURAL}-1`)}`) && f1.qr && f1.qr.lado > 20 && /^M/.test(f1.qr.caminho) && r.body.endereco.endsWith("/conferir-financeiro.html"),
    "o QR de cada folha abre a página pública com o código; o endereço que o papel mostra", { url: f1.url, endereco: r.body.endereco });
  ok(JSON.stringify(m.contas) === JSON.stringify({ titulo: `As contas de ${R.nomeDoMes(anterior)}`, linhas: [
    { rotulo: "Total arrecadado (dízimos e ofertas)", valor: arrecadado, forte: true },
    { rotulo: "(−) Despesas congregacionais: ainda não entram no sistema", valor: 0, forte: false },
    { rotulo: "(=) Líquido, para dividir", valor: arrecadado, forte: true },
    { rotulo: "Geral (60%)", valor: parteGeral, forte: false },
    { rotulo: "Congregação (40%): vai para o centro de custo de Vila Nova E2E", valor: arrecadado - parteGeral, forte: false }], refeito: null }),
  "as contas do fechamento (provisório; sem a marca do mês refeito da #159)", m.contas);
  ok(m.assinaturas[0].nome === nomeGeral && m.assinaturas[0].papel === "Tesoureiro Geral" && m.assinaturas[1].nome === nomeLocal && m.assinaturas[1].papel === `${papelLocal} · Vila Nova E2E`
    && m.assinaturas[2].nome === (papelDirigente ? "Pr. Daniel Teste Dirigente" : "") && m.assinaturas[2].papel === "dirigente · Vila Nova E2E",
    "as 3 assinaturas: quem aceitou o último, a tesouraria de hoje (pelo sexo do cadastro) e o dirigente, com o \"Pr.\"", m.assinaturas);
  ok(JSON.stringify(m.marcas) === JSON.stringify({ veio: [], posterior: ["70.104", "70.105"], anterior: [] }), "as folhas de outro mês, para o quadro da tela", m.marcas);
  ok((await retrato()) === antes, "ver o mural não grava nada");

  console.log("== a tesouraria do mural no último dia do cargo, no relógio de Belém (#168) ==");
  // A Marta entra na tesouraria com o cargo até 31/03/2027 (a mais nova assina). Às 21h e às 23h59 desse dia em Belém o servidor já está em 01/04
  // (UTC), e o cargo ainda vale, como no login (shared/finMuralDb.tesourariaDa, com o dataBrasilia.acessoVigente da #157); à 00h00 de 01/04 em Belém
  // acabou, e a assinatura volta para a tesouraria que ficou. A sessão nasce dentro de cada hora (o relógio anda 16 dias).
  const MARTA = 7921407, ULTIMO_DIA = "2027-03-31";
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, Sexo) VALUES (${MARTA}, N'Marta Teste Mural', ${VILA}, 'ATIVO', 'F')`);
  await q(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte)
           SELECT TOP 1 ${MARTA}, PapelId, 'CONGREGACAO', ${VILA}, '${ULTIMO_DIA}' FROM Papeis WHERE Nome = 'Tesoureiro'`);
  const tesourariaDoMural = (iso) => RELOGIO.em(iso, async () => {
    const x = await mural(LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]));
    return x.status === 200 && x.body.mural ? x.body.mural.assinaturas[1] : { status: x.status, body: x.body };
  });
  for (const [iso, hora] of [["2027-03-31T15:00:00Z", "12h00"], ["2027-04-01T00:00:00Z", "21h00"], ["2027-04-01T02:59:00Z", "23h59"]]) {
    const a = await tesourariaDoMural(iso);
    ok(a.nome === "Marta Teste Mural" && a.papel === "tesoureira · Vila Nova E2E", `às ${hora} de 31/03 em Belém (o último dia do cargo), a tesouraria do mural ainda é a Marta`, a);
  }
  const aMeiaNoite = await tesourariaDoMural("2027-04-01T03:00:00Z");
  ok(aMeiaNoite.nome === nomeLocal && aMeiaNoite.papel === `${papelLocal} · Vila Nova E2E`, "à 00h00 de 01/04 em Belém o cargo acabou: assina a tesouraria que ficou", aMeiaNoite);
  await q(`DELETE FROM Lideranca WHERE MembroId = ${MARTA}`);   // o resto do roteiro segue com a tesouraria de antes

  console.log("== o mês pedido, a área, a Geral e o Conselho Fiscal ==");
  r = await mural(local, { mes: anterior.slice(0, 7) });
  ok(r.status === 200 && r.body.mural && r.body.mural.total === 2, "o mês pedido (o anterior): o mesmo mural");
  r = await mural(local, { mes: agora.slice(0, 7) });
  ok(r.status === 200 && r.body.vazio === true && r.body.mes === agora && r.body.mural === null, "o mês de agora, ainda aberto: { vazio: true }", r.body);
  r = await mural(central);
  ok(r.status === 200 && r.body.vazio === true && r.body.congregacao.nome === "Central E2E", "a Central, sem mês fechado: { vazio: true }", r.body);
  r = await mural(area);
  ok(r.status === 200 && r.body.congregacoes.map((x) => x.nome).sort().join() === "Central E2E,Vila Nova E2E" && r.body.congregacao.id === r.body.congregacoes[0].id,
    "a área: o seletor com as 2 e, sem escolher, a 1ª da lista", r.body);
  r = await mural(area, { congregacaoId: VILA });
  ok(r.status === 200 && r.body.mural && r.body.mural.folhas[1].codigo === `${MURAL}-2`, "a área escolhe Vila Nova: o mesmo mural");
  r = await mural(geral, { congregacaoId: VILA });
  ok(r.status === 200 && r.body.mural && r.body.mural.total === 2 && r.body.congregacoes.length > 1, "a Geral escolhe Vila Nova (e tem o seletor)");
  r = await mural(conselho, { congregacaoId: VILA });
  ok(r.status === 200 && r.body.mural && r.body.mural.total === 2, "o Conselho Fiscal vê");

  console.log("== a bateria de segurança da rota ==");
  ok((await mural(null)).status === 401, "sem sessão: 401");
  r = await mural(semFinanceiro, { congregacaoId: VILA });
  ok(r.status === 403, "sem \"financeiro\" nem \"conselho_fiscal\": 403", r.body);
  const fora = await mural(local, { congregacaoId: CENTRAL }), naoExiste = await mural(local, { congregacaoId: 999999 });
  ok(fora.status === 404 && igual(fora, naoExiste), "outra congregação e a que não existe: o mesmo 404", [fora.body, naoExiste.body]);
  const daGeral = await mural(geral, { congregacaoId: 999999 });
  ok(daGeral.status === 404 && igual(daGeral, naoExiste), "a Geral pedindo a que não existe: o mesmo 404");
  let lixoOk = true;
  for (const x of LIXO) {
    if (x === undefined || x === null || x === "") continue;
    const rr = await mural(local, { congregacaoId: typeof x === "object" ? JSON.stringify(x) : x });
    if (!(rr.status === 404 && igual(rr, naoExiste))) { lixoOk = false; console.log("  lixo na congregação:", JSON.stringify(x).slice(0, 60), rr.status); }
    const rm = await mural(local, { mes: typeof x === "object" ? JSON.stringify(x) : x });
    if (!(rm.status === 422 && rm.body.mensagem === "Mês inválido.")) { lixoOk = false; console.log("  lixo no mês:", JSON.stringify(x).slice(0, 60), rm.status); }
  }
  for (const mes of ["2026-11-15", "2026-13", anterior, "2019-12", "2999-01", "2026-11'; DROP TABLE FinRepasses; --"]) {
    const rm = await mural(local, { mes });
    if (rm.status !== 422) { lixoOk = false; console.log("  mês:", mes, rm.status); }
  }
  ok(lixoOk, "lixo na congregação: o mesmo 404; lixo no mês: 422 \"Mês inválido.\"");
  r = await chamar(H, { metodo: "POST", token: local, corpo: {} });
  ok(r.status === 405, "só GET: POST é 405", r.body);
  ok((await retrato()) === antes, "nenhuma chamada da bateria gravou nada");

  console.log("== a conferência pública ==");
  r = await conferir(COD);
  ok(r.status === 200 && r.body.tipo === "recibo" && r.body.codigo === COD && r.body.congregacao === "Vila Nova E2E" && r.body.mes === anterior
    && r.body.mesNome === `${R.nomeDoMes(anterior)} de ${ano}` && /^\d{2}\/\d{2}\/\d{4}$/.test(r.body.aceitoEm) && r.body.entregue === 0 && r.body.fechouOMes === true
    && /^\d{4}-\d{4}$/.test(r.body.numero), "o recibo do último: o número, a congregação, o mês, o dia do aceite, a espécie e que fechou o mês", r.body);
  r = await conferir(codigoDoMeio.toLowerCase());
  ok(r.status === 200 && r.body.tipo === "recibo" && r.body.entregue === 50000 && r.body.fechouOMes === false, "o recibo do meio (em minúsculas): não fechou o mês", r.body);
  r = await conferir(`${MURAL}-1`);
  ok(r.status === 200 && r.body.tipo === "mural" && r.body.folha === 1 && r.body.de === 2 && r.body.quantas === 50 && r.body.primeira === "70.051" && r.body.ultima === "70.100"
    && r.body.contas === null && r.body.congregacao === "Vila Nova E2E", "a folha 1 de 2: quantas linhas e de qual a qual, sem as contas", r.body);
  r = await conferir(`${MURAL.replace("-", "")}-2`);
  ok(r.status === 200 && r.body.folha === 2 && r.body.quantas === 5 && JSON.stringify(r.body.contas) === JSON.stringify(m.contas), "a folha 2 de 2 (sem o traço do meio): com as contas", r.body);
  const todos = JSON.stringify([await conferir(`${MURAL}-1`), await conferir(`${MURAL}-2`), await conferir(COD)]);
  ok(!MEMBROS.some(([, nome]) => todos.includes(nome)) && !todos.includes("Visitante") && !todos.includes(nomeGeral) && !todos.includes(nomeLocal) && !todos.includes("Daniel"),
    "a conferência nunca mostra os nomes (os dizimistas nem quem assina)");
  origem = 11;
  const n404 = await conferir("ZZZZ-ZZZZ");
  ok(n404.status === 404 && n404.body.situacao === "NAO_ENCONTRADO", "o código que não existe: 404", n404.body);
  let iguais = true;
  for (const x of [MURAL, MURAL.replace("-", "").toLowerCase(), `${COD}-1`, `${COD}-2`, `${MURAL}-3`, `${codigoDoMeio}-1`, `${COD}-0`, "abc", "'; DROP TABLE FinRepasses; --", "x".repeat(5000), "<script>", `${COD}-1-1`, "ZZZZ-ZZZ1"]) {
    const rr = await conferir(x);
    if (!igual(rr, n404)) { iguais = false; console.log("  diferente:", x.slice(0, 40), rr.status); }
  }
  ok(iguais, "A8: o código da folha sem o número e o do recibo com um número, a folha que não existe, o lixo e o formato errado: o mesmo 404 do que não existe");
  let limitado = false;
  for (let i = 0; i < 40 && !limitado; i++) limitado = (await conferir(COD, "198.51.100.77, 10.0.0.1")).status === 429;
  ok(limitado, "muitas leituras seguidas da mesma origem: 429");
  ok((await retrato()) === antes, "a conferência não grava nada");

  console.log("== a 217: o fechamento de antes dela ganha o código do mural, uma vez ==");
  ok((await escalar(`SELECT CodigoMural FROM FinRepasses WHERE RepasseId = ${idUltimo}`)) === MURAL, "o aceite do último gravou o código do mural");
  await q(`UPDATE FinRepasses SET CodigoMural = NULL WHERE RepasseId = ${idUltimo}`);
  await aplicarMigracao(217);
  const novo = await escalar(`SELECT CodigoMural FROM FinRepasses WHERE RepasseId = ${idUltimo}`);
  ok(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(novo) && novo !== COD && novo !== MURAL, "a 217 sorteia o código do fechamento que não tinha", { novo, COD });
  await aplicarMigracao(217);
  ok((await escalar(`SELECT CodigoMural FROM FinRepasses WHERE RepasseId = ${idUltimo}`)) === novo, "de novo, não muda o que já tem");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRepasses WHERE CodigoMural IS NOT NULL AND (Ultimo = 0 OR Situacao <> N'ACEITO')`)) === 0, "só o último aceito tem o código do mural");
  origem = 12;
  r = await conferir(`${novo}-1`);
  ok(r.status === 200 && r.body.tipo === "mural" && r.body.folha === 1, "a folha confere pelo código sorteado", r.body);

  fim("e2e-214 financeiro: a folha do mural e a conferência pelo QR");
})().catch((e) => { console.error(e); process.exit(1); });
