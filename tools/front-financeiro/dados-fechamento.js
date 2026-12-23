// dados-fechamento.js — a API simulada do Fechamento do mês (financeiro/fechamento, parte 11b, issue #135) para o navegador.js e as fotos do
// construído. Os dados são os do desenho aprovado (r28-fechamento, com o "reabrir" da r27), todos de mentira. As cenas (opcoes.fechamento):
// - "auditoria" (o Conselho Fiscal, quinta 19/11/2026, 20h10; Paulo Mendes é o conselheiro da sessão): 186 notas de novembro, 141 travadas, 23
//   esperando o Paulo; a conta de luz da Sede administrativa com o pedido de correção da Geral; outubro fechado;
// - "pedido" (a Tesouraria Geral, sexta 20/11, 10h30): a conta de luz travada (digitaram 1.248,60; a conta é de 1.284,60);
// - "correcao" (o Conselho Fiscal, sexta 20/11, 19h00): o pedido da conta de luz, com a Ana já de acordo;
// - "final" (o Conselho Fiscal, quinta 17/12, 19h30): novembro todo travado, a Ana votou pelo fechamento, a prestação de contas em 18/12;
// - "reabrir" (o Conselho Fiscal, terça 15/12, 20h10): o pedido de reabertura de outubro (a Ana e o Sérgio votaram), falta o Ministério;
// - "despesas" (#218, a r38 "depois"; o Conselho Fiscal ou a Geral, terça 16/02/2027): as 4 despesas de congregação na fila de fevereiro, uma
//   sem a nota, entre as 23 que esperam o Paulo;
// - "local" (Vila Nova, sexta 20/11) e "area" (a Área 2, sexta 20/11).
// O formato das respostas é o de api/shared/finFechamentoMesDb.js; a lista do voto final sai da REGRA DE VERDADE (api/shared/finFechamentoMes.js).
// Conferir, responder, pedir a correção e os votos mudam o estado da página (o que o servidor faria). opcoes.ataque: um título com HTML.
// opcoes.corrigidas: o mês reaberto, com as 2 folhas corrigidas na lista do voto; opcoes.corrigi: o conselheiro da sessão corrigiu uma delas e não vota.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finFechamentoMes.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
const CONSELHEIROS = [{ id: 701, nome: "Ana Lúcia Ramos" }, { id: 702, nome: "Paulo Mendes" }, { id: 703, nome: "Sérgio Lopes" }];
const GERAL = { id: 900, nome: "João da Silva", de: "Tesouraria Geral" };
// o mês reaberto (opcoes.corrigidas): as folhas que a Geral corrigiu depois da reabertura, a quem vota o novo fechamento (o I1 do portão da #159)
// o N1 da reconferência (LGPD): o servidor manda o dinheiro de cada lado, sem quem deu; só `mudouQuem` (a 70.054 trocou também o nome de quem deu)
const lado = (valor, tipo = "DIZIMO") => ({ tipo, forma: "ESPECIE", valor, voluntaria: null });
const CORRIGIDAS = [
  { folha: 70054, congregacao: "Vila Nova", antes: lado(20000), depois: lado(10000), mudouQuem: true, motivo: "o valor não confere com a folha", por: "João da Silva",
    em: "2026-12-12T13:05:00.000Z" },
  { folha: 70052, congregacao: "Bela Vista", antes: lado(100000, "OFERTA_CULTO"), depois: lado(100000), mudouQuem: false, motivo: "era dízimo, não oferta de culto",
    por: "João da Silva", em: "2026-12-12T13:20:00.000Z" }];
const NAO_VOTA = "Você corrigiu folha de novembro na reabertura: o novo fechamento é votado pelos outros conselheiros.";
/** o relógio de cada cena, em UTC (Brasília é UTC−3) */
const AGORA_FECHAMENTO = { auditoria: "2026-11-19T23:10:00Z", pedido: "2026-11-20T13:30:00Z", correcao: "2026-11-20T22:00:00Z", final: "2026-12-17T22:30:00Z",
  reabrir: "2026-12-15T23:10:00Z", despesas: "2027-02-16T14:00:00Z", local: "2026-11-20T12:00:00Z", area: "2026-11-20T12:00:00Z" };
const HOJE = { auditoria: "2026-11-19", pedido: "2026-11-20", correcao: "2026-11-20", final: "2026-12-17", reabrir: "2026-12-15", despesas: "2027-02-16", local: "2026-11-20", area: "2026-11-20" };
// a Área 2 do desenho: as 6 da tabela somam os números do alto (51, 41, 8, 2); as outras 6 ainda sem nota em novembro
const AREA2 = [["Vila Nova", 14, 11, 2, 1, 0], ["Cidade Jardim", 9, 9, 0, 0, 0], ["Bela Vista", 11, 8, 3, 0, 1], ["Jardim das Oliveiras", 7, 7, 0, 0, 0], ["Monte Sião", 6, 4, 2, 0, 0],
  ["Boa Esperança", 4, 2, 1, 1, 0], ["Getsêmani", 0, 0, 0, 0, 0], ["Nova Canaã", 0, 0, 0, 0, 0], ["Monte Moriá", 0, 0, 0, 0, 0], ["Esmirna", 0, 0, 0, 0, 0],
  ["Filadélfia", 0, 0, 0, 0, 0], ["Siloé", 0, 0, 0, 0, 0]];

/** os votos de uma nota na rodada de agora: [membro, voto, instante] */
function votosDe(lista, eu) {
  return CONSELHEIROS.map((x) => { const v = lista.find((y) => y[0] === x.id); return { id: x.id, nome: x.nome, eu: x.id === eu, voto: v ? v[1] : null, em: v ? v[2] : null }; });
}
/** uma nota como o servidor manda (paraATela), com o que a pessoa pode fazer */
function nota(o, { eu, nivel, fechado = false }) {
  const votos = o.votos || [];
  const confere = votos.filter((v) => v[1] === "CONFERE").length;
  const prob = votos.find((v) => v[1] === "PROBLEMA");
  const estado = confere >= 2 ? "travada" : prob ? "problema" : "conferencia";
  const travadaEm = estado === "travada" ? votos.filter((v) => v[1] === "CONFERE")[1][2] : null;
  const lancada = o.lancadaPor || GERAL;
  const souConselheiro = CONSELHEIROS.some((x) => x.id === eu);
  const correcao = o.correcao || null;
  return { id: o.id, tipo: o.tipo || "MOVIMENTO", tipoMovimento: o.tipo === "REPASSE" ? null : o.tipoMovimento || "SAIDA", natureza: o.natureza || "despesa", dia: o.dia,
    titulo: o.titulo, valor: c(o.valor), lancadaPor: lancada, centro: o.centro || o.titulo.split(" · ")[0], categoria: o.categoria || null,
    congregacaoId: o.congregacaoId || null, comprovante: o.arquivo !== undefined, arquivo: o.arquivo || null, estornada: false, recibo: o.recibo || null, conta: o.conta !== false,
    estado, confere, travadaEm, problema: prob ? { membro: prob[0], nome: CONSELHEIROS.find((x) => x.id === prob[0]).nome, motivo: prob[3], em: prob[2] } : null,
    votos: votosDe(votos, eu), correcao, correcoes: correcao ? 1 : 0,
    despesa: o.despesa || null, ...(() => {
      const vez = !fechado && souConselheiro && estado === "conferencia" && lancada.id !== eu && !votos.some((v) => v[0] === eu), sem = !!o.despesa && !o.despesa.nota;
      return { possoConferir: vez && !sem, esperaNota: vez && sem, semNota: sem };
    })(),
    possoResponder: !fechado && estado === "problema" && (nivel === "geral" || (nivel === "local" && o.tipo === "REPASSE")),
    possoPedirCorrecao: !fechado && nivel === "geral" && estado === "travada" && (o.tipo || "MOVIMENTO") === "MOVIMENTO" && !correcao };
}

// ---- as notas de novembro de 2026 ----
const BELA_VISTA = { id: "M233", dia: "2026-11-18", titulo: "Bela Vista · conserto do portão", valor: 680, arquivo: "recibo-portao-233.pdf",
  lancadaPor: { id: 811, nome: "Márcia Lopes", de: "tesouraria de Bela Vista" }, votos: [[701, "CONFERE", "2026-11-19T00:40:00.000Z"]] };
const LUZ = { id: "M9", dia: "2026-11-16", titulo: "Sede administrativa · conta de luz", valor: 1248.6, arquivo: "conta-luz-novembro.pdf",
  votos: [[701, "CONFERE", "2026-11-18T23:02:00.000Z"], [703, "CONFERE", "2026-11-20T00:15:00.000Z"]] };
const FILA = [
  { id: "R412", tipo: "REPASSE", natureza: "entrada", dia: "2026-11-19", titulo: "Cidade Jardim · 2º repasse: dízimos e ofertas", valor: 4310, recibo: "0412",
    lancadaPor: { id: 812, nome: "Davi Rocha", de: "tesouraria de Cidade Jardim" }, votos: [[703, "CONFERE", "2026-11-19T22:10:00.000Z"]] },
  { id: "M240", dia: "2026-11-19", titulo: "Monte Sião · conta de água", valor: 145, arquivo: "conta-agua-ms.pdf", lancadaPor: { id: 813, nome: "Ester Nunes", de: "tesouraria de Monte Sião" } },
  BELA_VISTA,
  { id: "M231", tipoMovimento: "ENTRADA", natureza: "entrada", categoria: "outra entrada", dia: "2026-11-18", titulo: "Inscrições do encontro de jovens", centro: "UMADESPA",
    valor: 1840, arquivo: "lista-inscricoes.pdf", votos: [[701, "CONFERE", "2026-11-18T22:00:00.000Z"]] },
  { id: "M230", dia: "2026-11-18", titulo: "Sede administrativa · material de escritório", valor: 312.4, arquivo: "nota-papelaria.pdf" },
  { id: "M228", dia: "2026-11-17", titulo: "Jardim das Oliveiras · gás de cozinha", valor: 120, arquivo: "recibo-gas.jpg",
    lancadaPor: { id: 814, nome: "Lia Souza", de: "tesouraria de Jardim das Oliveiras" }, votos: [[703, "CONFERE", "2026-11-17T23:00:00.000Z"]] }];
const CONGS = ["Betel", "Getsêmani", "Nova Canaã", "Monte Moriá", "Esmirna", "Filadélfia", "Siloé", "Boa Esperança", "Vila Nova"];
const dia = (n) => `2026-11-${String(Math.max(1, n)).padStart(2, "0")}`;
/** as 186 notas da auditoria: as 6 da fila do desenho, mais 17 esperando o Paulo, 22 em que ele já conferiu e 141 travadas */
function notasDaAuditoria(cena) {
  const L = structuredClone(FILA); // cada sessão com as suas notas: os votos de uma prova não passam para a outra
  for (let i = 0; i < 17; i++) L.push({ id: `M${300 + i}`, dia: dia(16 - Math.floor(i / 2)), titulo: `${CONGS[i % CONGS.length]} · ${i % 2 ? "conta de luz" : "material de limpeza"}`, valor: 80 + i * 7, arquivo: `nota-${300 + i}.jpg` });
  for (let i = 0; i < 22; i++) L.push({ id: `M${400 + i}`, dia: dia(12 - Math.floor(i / 3)), titulo: `${CONGS[i % CONGS.length]} · conserto ${i + 1}`, valor: 150 + i * 11, arquivo: `nota-${400 + i}.jpg`,
    votos: [[702, "CONFERE", "2026-11-14T22:00:00.000Z"]] });
  L.push({ ...structuredClone(LUZ), correcao: cena === "auditoria" || cena === "correcao" ? { id: 51, antes: c(1248.6), depois: c(1284.6), aceitas: cena === "correcao" ? 1 : 0 } : null });
  for (let i = 0; i < 140; i++) L.push({ id: `R${500 + i}`, tipo: "REPASSE", natureza: "entrada", dia: dia(10 - Math.floor(i / 16)), titulo: `${CONGS[i % CONGS.length]} · 1º repasse: dízimos e ofertas`,
    valor: 2000 + i * 13, recibo: String(500 + i).padStart(4, "0"), votos: [[701, "CONFERE", "2026-11-10T22:00:00.000Z"], [703, "CONFERE", "2026-11-11T22:00:00.000Z"]] });
  return L;
}
// #218 (r38, "depois"): as despesas de congregação que a Geral pagou ou repôs em fevereiro de 2027
const JOAO_ACEITA = (em) => ({ em, por: "João da Silva" });
const desp = (id, dia, cong, tipo, detalhe, valor, o) => ({ id, tipo: "DESPESA", dia, titulo: regra.tituloDaDespesa({ congregacao: cong, tipo, detalhe }), valor, arquivo: o.arquivo, votos: o.votos,
  lancadaPor: { id: 601, nome: "Rute Santos", de: `tesouraria de ${cong}` },
  despesa: { congregacao: cong, tipo, detalhe, jeito: o.jeito || "COMUM", quemPaga: o.quemPaga || "GERAL", de: o.de || "CONTA_GERAL", nota: o.nota || null, aceita: JOAO_ACEITA(o.aceita),
    caixa: o.caixa ? { antes: c(o.caixa[0]), depois: c(o.caixa[1]) } : null } });
const DESPESAS_FEV = [
  desp("D5", "2027-02-12", "Vila Nova", "Luz", "conta de janeiro", 180, { nota: "boleto-luz-janeiro.jpg", arquivo: "comprovante-pagamento-luz.jpg", aceita: "2027-02-09T13:00:00.000Z", caixa: [150, -30],
    votos: [[701, "CONFERE", "2027-02-13T22:00:00.000Z"]] }),
  desp("D4", "2027-02-12", "Monte Sião", "Aluguel", "aluguel do salão", 900, { jeito: "FIXA", nota: "recibo-aluguel.pdf", arquivo: "comprovante-aluguel.pdf", aceita: "2027-02-08T13:00:00.000Z" }),
  desp("D3", "2027-02-10", "Vila Nova", "Limpeza", "produtos de limpeza", 50, { quemPaga: "CONGREGACAO", arquivo: "comprovante-reposicao.jpg", aceita: "2027-02-09T14:00:00.000Z", caixa: [200, 150] }),
  desp("D2", "2027-02-10", "Cidade Jardim", "Água", "conta de janeiro", 96.4, { quemPaga: "CONGREGACAO", de: "ESPECIE", nota: "conta-agua.jpg", aceita: "2027-02-09T15:00:00.000Z", caixa: [60, -36.4] })];
function notasDeFevereiro(opcoes) {
  const L = structuredClone(DESPESAS_FEV);
  if (opcoes.ataque) { L[0].titulo += ` ${ATAQUE}`; L[0].despesa.detalhe += ` ${ATAQUE}`; L[0].despesa.nota = ATAQUE; }
  if (opcoes.todasComNota) L[2].despesa.nota = "nota-limpeza.jpg";
  for (let i = 0; i < 19; i++) L.push({ id: `R${700 + i}`, tipo: "REPASSE", natureza: "entrada", dia: `2027-02-${String(11 - Math.floor(i / 4)).padStart(2, "0")}`,
    titulo: `${CONGS[i % CONGS.length]} · 1º repasse: dízimos e ofertas`, valor: 4310 + i * 20, recibo: String(700 + i).padStart(4, "0"), votos: i ? [] : [[703, "CONFERE", "2027-02-12T22:00:00.000Z"]] });
  return L;
}
/** o pedido de correção da conta de luz (a Geral, 20/11 10h32), com os votos da cena */
const pedidoLuz = (aceites) => ({ id: 51, antes: c(1248.6), depois: c(1284.6), justificativa: "Erro de digitação: trocamos o 4 e o 8. A conta de luz é de R$ 1.284,60, como mostra a conta anexada à nota.",
  pedidaPor: { id: GERAL.id, nome: GERAL.nome }, pedidaEm: "2026-11-20T13:32:00.000Z", situacao: "PEDIDA", decididaEm: null,
  votos: aceites ? [{ membro: 701, nome: "Ana Lúcia Ramos", voto: "ACEITA", motivo: null, em: "2026-11-20T21:12:00.000Z" }] : [] });
const TRILHA_LUZ = [{ em: "2026-11-16T12:20:00.000Z", quem: "João da Silva", texto: "João da Silva lançou: R$ 1.248,60" },
  { em: "2026-11-18T23:02:00.000Z", quem: "Ana Lúcia Ramos", texto: "Ana Lúcia Ramos conferiu" },
  { em: "2026-11-20T00:15:00.000Z", quem: "Sérgio Lopes", texto: "Sérgio Lopes conferiu. Travada (2 de 3)" }];
const OUTUBRO = { mes: "2026-10", fechadoEm: "2026-11-11T00:30:00.000Z" };
const REABERTURA = { id: 4, motivo: "o relatório de outubro de Monte Sião somou o mesmo bloco duas vezes, e a correção muda a parte da Geral.",
  pedidaPor: { id: 701, nome: "Ana Lúcia Ramos" }, pedidaEm: "2026-12-12T21:40:00.000Z", situacao: "PEDIDA", decididaEm: null, ministerio: null, ata: null, ministerioEm: null,
  votos: [{ membro: 701, nome: "Ana Lúcia Ramos", voto: "REABRIR", em: "2026-12-12T21:41:00.000Z" }, { membro: 703, nome: "Sérgio Lopes", voto: "REABRIR", em: "2026-12-12T23:55:00.000Z" }] };

function apiFechamento(perfil, opcoes = {}) {
  const cena = opcoes.fechamento || (perfil === "geral" ? "pedido" : perfil === "area" ? "area" : perfil === "conselho" || perfil === "localConselho" ? "auditoria" : "local");
  const nivel = perfil === "conselho" || perfil === "localConselho" ? "conselho" : perfil;
  const eu = nivel === "conselho" ? 702 : nivel === "geral" ? GERAL.id : 601;
  const hoje = HOJE[cena] || "2026-11-20", mes = cena === "despesas" ? "2027-02" : "2026-11";
  const estado = { pedidos: [], cena,
    brutas: nivel === "local" ? [
      { id: "R601", tipo: "REPASSE", natureza: "entrada", dia: "2026-11-03", titulo: "Vila Nova · 1º repasse: dízimos e ofertas", valor: 5700, recibo: "0601", congregacaoId: 2,
        lancadaPor: { id: 601, nome: "Rute Santos", de: "tesouraria de Vila Nova" }, votos: [[701, "CONFERE", "2026-11-04T22:00:00.000Z"], [703, "CONFERE", "2026-11-05T22:00:00.000Z"]] },
      { id: "R602", tipo: "REPASSE", natureza: "entrada", dia: "2026-11-10", titulo: `Vila Nova · 2º repasse: dízimos e ofertas${opcoes.ataque ? ` ${ATAQUE}` : ""}`, valor: 4180, recibo: "0602", congregacaoId: 2,
        lancadaPor: { id: 601, nome: "Rute Santos", de: "tesouraria de Vila Nova" }, votos: [[703, "PROBLEMA", "2026-11-20T01:10:00.000Z", "Falta a foto do comprovante do Pix."]] },
      { id: "R603", tipo: "REPASSE", natureza: "entrada", dia: "2026-11-20", titulo: "Vila Nova · 3º repasse: dízimos e ofertas", valor: 5920, recibo: "0603", congregacaoId: 2,
        lancadaPor: { id: 601, nome: "Rute Santos", de: "tesouraria de Vila Nova" } }]
      : nivel === "area" ? [] : cena === "despesas" ? notasDeFevereiro(opcoes) : notasDaAuditoria(cena),
    correcao: cena === "correcao" ? pedidoLuz(true) : cena === "auditoria" ? pedidoLuz(false) : null,
    final: cena === "final" ? { votos: [[701, "FECHAR", null, "2026-12-17T21:40:00.000Z"]], prestacaoEm: opcoes.semPrestacao ? null : "2026-12-18" } : { votos: [], prestacaoEm: null },
    reabertura: cena === "reabrir" ? JSON.parse(JSON.stringify(REABERTURA)) : null,
    respostas: [], estado: "aberto" };
  if (cena === "final") for (const n of estado.brutas) if ((n.votos || []).filter((v) => v[1] === "CONFERE").length < 2) n.votos = [[701, "CONFERE", "2026-12-01T22:00:00.000Z"], [703, "CONFERE", "2026-12-02T22:00:00.000Z"]];
  if (cena === "final") estado.brutas.find((n) => n.id === "M9").correcao = null;

  const notasDaTela = () => estado.brutas.map((o) => nota(o, { eu, nivel, fechado: estado.estado === "fechado" }))
    .sort((a, b) => (b.dia || "").localeCompare(a.dia || "") || b.id.localeCompare(a.id));
  const correcoesPedidas = () => (estado.correcao && estado.correcao.situacao === "PEDIDA" && nivel !== "local" && nivel !== "area" ? [{ ...estado.correcao, nota: "M9", titulo: LUZ.titulo,
    possoVotar: nivel === "conselho" && !estado.correcao.votos.some((v) => v.membro === eu) }] : []);
  function painel() {
    const notas = notasDaTela();
    const base = { sucesso: true, nivel, hoje, mes, estado: estado.estado, fechadoEm: estado.estado === "fechado" ? hoje : null, rodada: 1, maioria: 2,
      conselheiros: CONSELHEIROS, souConselheiro: CONSELHEIROS.some((x) => x.id === eu), notas, correcoesPedidas: correcoesPedidas() };
    if (nivel === "local") { base.area = "Área 2"; base.congregacao = "Vila Nova"; }
    if (nivel === "area") {
      base.area = "Área 2"; base.congregacao = null;
      base.congregacoes = AREA2.map(([nome, n, t, conf, p, corr], i) => ({ id: i + 2, nome, area: "Área 2", notas: n, travadas: t, conferencia: conf, problema: p, correcoes: corr }));
    }
    if (nivel === "conselho" || nivel === "geral") {
      const acabou = hoje >= "2026-12-01" && cena !== "despesas";
      const correcoes = cena === "final" ? [{ situacao: "ACEITA" }, { situacao: "RECUSADA" }] : estado.correcao ? [estado.correcao] : [];
      const lista = regra.listaDoFechamento({ mes, notas, correcoes, relatorios: { total: 45, fechados: 44, faltam: ["Boa Esperança"] } });
      base.final = { acabou, anteriorFechado: true, prestacaoEm: estado.final.prestacaoEm, lista,
        votos: CONSELHEIROS.map((x) => { const v = estado.final.votos.find((y) => y[0] === x.id); return { id: x.id, nome: x.nome, eu: x.id === eu, voto: v ? v[1] : null, motivo: v ? v[2] : null, em: v ? v[3] : null }; }),
        possoVotar: estado.estado !== "fechado" && base.souConselheiro && acabou && !opcoes.corrigi };
      if (opcoes.corrigidas) { base.final.corrigidas = CORRIGIDAS; base.final.corrigiNaReabertura = !!opcoes.corrigi && estado.estado !== "fechado"; }
      base.ultimoFechado = { ...OUTUBRO, reabertura: estado.reabertura };
    }
    return base;
  }
  function notaComTrilha(id) {
    const o = estado.brutas.find((n) => n.id === id);
    if (!o) return null;
    const n = nota(o, { eu, nivel });
    const trilha = id === "M9" ? TRILHA_LUZ.slice() : [{ em: `${o.dia}T12:00:00.000Z`, quem: n.lancadaPor.nome, texto: `${n.lancadaPor.nome} lançou: R$ ${(n.valor / 100).toFixed(2).replace(".", ",")}` }];
    let corr = null;
    if (id === "M9" && estado.correcao) {
      const x = estado.correcao;
      trilha.push({ em: x.pedidaEm, quem: x.pedidaPor.nome, texto: `${x.pedidaPor.nome} pediu a correção: R$ 1.248,60 → R$ 1.284,60. Motivo: erro de digitação` });
      for (const v of x.votos) trilha.push({ em: v.em, quem: v.nome, texto: v.voto === "ACEITA" ? `${v.nome} aceitou a correção` : `${v.nome} não aceitou a correção: ${v.motivo}` });
      if (x.situacao === "PEDIDA") corr = { ...x, possoVotar: nivel === "conselho" && !x.votos.some((v) => v.membro === eu),
        votos: CONSELHEIROS.map((cc) => { const v = x.votos.find((y) => y.membro === cc.id); return { id: cc.id, nome: cc.nome, eu: cc.id === eu, voto: v ? v.voto : null, motivo: v ? v.motivo : null, em: v ? v.em : null }; }) };
    }
    return { sucesso: true, hoje, mes, mesFechado: false, conselheiros: CONSELHEIROS, nota: n, trilha, correcao: corr };
  }
  const instante = () => new Date(Date.parse(AGORA_FECHAMENTO[cena] || "2026-11-20T12:00:00Z") + estado.pedidos.length * 60000).toISOString();
  const recusa = (status, mensagem) => ({ status, corpo: { sucesso: false, mensagem } });

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (!p.startsWith("/api/financeiro/fechamento")) return null;
    const acao = p.slice("/api/financeiro/fechamento".length).replace(/^\//, "");
    estado.pedidos.push({ metodo, acao, busca: Object.fromEntries(q.entries()), corpo });
    if (metodo === "GET" && !acao) return { corpo: painel() };
    if (metodo === "GET" && acao === "nota") { const r = notaComTrilha(q.get("id")); return r ? { corpo: r } : recusa(404, "Registro não encontrado."); }
    if (metodo === "GET" && (acao === "comprovante" || acao === "ata")) return { corpo: { sucesso: true, url: "about:blank" } };
    if (metodo !== "POST") return recusa(404, "Registro não encontrado.");
    const b = corpo || {};
    const achar = (id) => estado.brutas.find((n) => n.id === id);
    if (acao === "conferir") {
      if (nivel !== "conselho") return recusa(403, "Só os titulares do Conselho Fiscal votam no fechamento do mês.");
      const o = achar(b.nota);
      if (!o) return recusa(404, "Registro não encontrado.");
      if (b.voto === "PROBLEMA" && !String(b.motivo || "").trim()) return recusa(422, "Escreva qual é o problema: a tesouraria corrige antes de travar.");
      o.votos = [...(o.votos || []), [eu, b.voto, instante(), b.motivo || null]];
      return { status: 201, corpo: { sucesso: true, estado: nota(o, { eu, nivel }).estado } };
    }
    if (acao === "responder") {
      const o = achar(b.nota);
      if (!o) return recusa(404, "Registro não encontrado.");
      o.votos = [];
      estado.respostas.push({ nota: b.nota, texto: b.texto });
      return { status: 201, corpo: { sucesso: true } };
    }
    if (acao === "pedir-correcao") {
      if (nivel !== "geral") return recusa(403, "Quem pede a correção de uma nota é a Tesouraria Geral.");
      const o = achar(b.nota);
      if (!o) return recusa(404, "Registro não encontrado.");
      const depois = Math.round(Number(String(b.valor).replace(/\./g, "").replace(",", ".")) * 100);
      estado.correcao = { ...pedidoLuz(false), depois, justificativa: b.justificativa, pedidaEm: instante() };
      o.correcao = { id: 51, antes: c(o.valor), depois, aceitas: 0 };
      return { status: 201, corpo: { sucesso: true, id: 51 } };
    }
    if (acao === "votar-correcao") {
      if (nivel !== "conselho") return recusa(403, "Só os titulares do Conselho Fiscal votam no fechamento do mês.");
      const x = estado.correcao;
      if (!x) return recusa(404, "Registro não encontrado.");
      x.votos.push({ membro: eu, nome: "Paulo Mendes", voto: b.voto, motivo: b.motivo || null, em: instante() });
      const aceites = x.votos.filter((v) => v.voto === "ACEITA").length;
      if (aceites >= 2) { x.situacao = "ACEITA"; const o = achar("M9"); o.valor = x.depois / 100; o.correcao = null; }
      return { status: 201, corpo: { sucesso: true, situacao: x.situacao } };
    }
    if (acao === "votar") {
      if (nivel !== "conselho") return recusa(403, "Só os titulares do Conselho Fiscal votam no fechamento do mês.");
      if (opcoes.corrigi) return recusa(400, NAO_VOTA);
      estado.final.votos = estado.final.votos.filter((v) => v[0] !== eu).concat([[eu, b.voto, b.motivo || null, instante()]]);
      const fechou = estado.final.votos.filter((v) => v[1] === "FECHAR").length >= 2;
      if (fechou) estado.estado = "fechado";
      return { status: 201, corpo: { sucesso: true, fechou } };
    }
    if (acao === "prestacao") { estado.final.prestacaoEm = b.prestacao; return { corpo: { sucesso: true } }; }
    if (acao === "pedir-reabertura") {
      estado.reabertura = { ...JSON.parse(JSON.stringify(REABERTURA)), motivo: b.motivo, pedidaPor: { id: eu, nome: "Paulo Mendes" }, pedidaEm: instante(), votos: [] };
      return { status: 201, corpo: { sucesso: true, id: 4 } };
    }
    if (acao === "votar-reabertura") {
      const r = estado.reabertura;
      if (!r) return recusa(404, "Registro não encontrado.");
      r.votos.push({ membro: eu, nome: "Paulo Mendes", voto: b.voto, em: instante() });
      return { status: 201, corpo: { sucesso: true, situacao: r.situacao } };
    }
    if (acao === "ministerio") {
      const r = estado.reabertura;
      if (!r) return recusa(404, "Registro não encontrado.");
      r.ministerio = b.data; r.ministerioEm = instante(); r.ata = b.ata ? { arquivo: b.ata.nome } : null;
      return { status: 201, corpo: { sucesso: true, situacao: r.situacao } };
    }
    return recusa(404, "Registro não encontrado.");
  }
  return { estado, responder };
}

module.exports = { apiFechamento, AGORA_FECHAMENTO };
