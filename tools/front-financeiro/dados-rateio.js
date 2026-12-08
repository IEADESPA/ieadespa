// dados-rateio.js — a API simulada do RATEIO (parte 8, issue #125; tela da rodada 21, "r21-rateio", opção 1) para a prova no Edge sem tela
// (prova-rateio.js) e para as fotos do construído. Os dados são de mentira, os do desenho aprovado (sexta, 20/11/2026: os 8 relatórios
// conferidos hoje, R$ 17.454,00), e a conta é a regra de verdade do servidor (api/shared/finRateio.js): a divisão, a validação do ratear e do
// estorno, o período, o número do rateio, as mensagens e o "Não aparecem". As respostas têm a forma das de api/shared/finRateioDb.js.
// Pelo modelo da r27, o que se rateia é o FECHAMENTO do mês (o último repasse aceito), por isso o período é o mês fechado ("01 a 31/10").
"use strict";
const path = require("path");
const API = path.join(__dirname, "..", "..", "api", "shared");
const regra = require(path.join(API, "finRateio.js"));
const RP = require(path.join(API, "finRepasses.js"));

const AGORA_RATEIO = "2026-11-20T19:30:00Z"; // sexta, 20/11/2026, às 16h30 em Brasília (o exemplo do desenho)
const HOJE = "2026-11-20";
const ATAQUE = '<img src=x onerror="__xss(1)">';
const centavos = (reais) => Math.round(reais * 100);

// as congregações (de mentira): as 12 da Área 2 (4 com rateio no desenho) e as outras do exemplo
const CONGREGACOES = [
  [1, "Congregação Sede", "Área 1"], [2, "Vila Nova", "Área 2"], [3, "Cidade Jardim", "Área 2"], [4, "Jardim das Oliveiras", "Área 2"],
  [5, "Bela Vista", "Área 2"], [6, "Betel", "Área 1"], [7, "Peniel", "Área 3"], [8, "Canaã", "Área 3"], [9, "Monte Hermon", "Área 1"],
  [10, "Monte Sião", "Área 2"], [11, "Boa Esperança", "Área 2"], [12, "Nova Jerusalém", "Área 2"], [13, "Shalom", "Área 2"], [14, "Getsêmani", "Área 2"],
  [15, "Siloé", "Área 2"], [16, "Filadélfia", "Área 2"], [17, "Esmirna", "Área 2"]
].map(([id, nome, area]) => ({ id, nome, area }));
const AREA = "Área 2";
const LOCAL = 2; // a Rute Santos é tesoureira de Vila Nova

// os fechamentos de outubro conferidos (aceitos) pela Geral: os 8 do desenho, hoje, e um da semana (terça, 17/11), fora do "hoje"
const FECHAMENTOS = [
  [501, 3, 2160.00, "2026-11-20T09:10", 1185], [502, 4, 990.00, "2026-11-20T09:45", 1186], [503, 1, 5916.00, "2026-11-20T10:30", 1187],
  [504, 5, 2370.00, "2026-11-20T11:20", 1188], [505, 6, 1440.00, "2026-11-20T14:05", 1189], [506, 7, 990.00, "2026-11-20T14:30", 1190],
  [507, 2, 3000.00, "2026-11-20T15:40", 1191], [508, 8, 588.00, "2026-11-20T16:10", 1192], [509, 10, 1200.00, "2026-11-17T10:00", 1180]
].map(([id, cg, valor, aceito, recibo]) => ({ id, congregacao: cg, mes: "2026-10-01", ate: "2026-10-31", aceitoEm: aceito, recibo: RP.numeroDoRecibo(2026, recibo),
  parteGeral: centavos(valor), provisorio: true }));

function apiRateio(nivel, opcoes = {}) {
  const estado = { pedidos: [] };
  const geral = nivel === "geral";
  const nomeDe = (id) => {
    const c = CONGREGACOES.find((x) => x.id === id);
    return opcoes.rateioAtaque && id === 8 ? `Canaã ${ATAQUE}` : c.nome;
  };
  const fechamentos = FECHAMENTOS.map((x) => ({ ...x }));
  // muitos relatórios (o "aparecem os N mais antigos"): o servidor manda no máximo 500; aqui, 3 a mais que o limite simulado
  const LIMITE = opcoes.rateioLimite || regra.MAX_REPASSES;
  // os rateios: o 398 (12/11, com o estorno de Peniel do desenho) e, se pedido, o 412 já feito com os 8 de hoje
  const rateios = new Map();
  let linhaId = 9000;
  function novaLinha(f) {
    const d = regra.dividir(f.parteGeral);
    return { id: ++linhaId, repasse: f.id, congregacaoId: f.congregacao, mes: f.mes, ate: f.ate, aceitoEm: f.aceitoEm, recibo: f.recibo, parteGeral: f.parteGeral,
      ...d, provisorio: f.provisorio, estornadoEm: null, estornadoPor: null, motivo: null };
  }
  function novoRateio(id, numero, feitoEm, lista) {
    const r = { id, numero, dia: feitoEm.slice(0, 10), feitoEm, feitoPor: "João da Silva", percentuais: { ...regra.PERCENTUAIS }, linhas: lista.map(novaLinha) };
    rateios.set(id, r);
    return r;
  }
  // setembro (rateado em 12/10) e o 398 de 12/11: os 60% de setembro de Vila Nova e o estorno de Peniel (R$ 90,00 digitados a mais)
  const SETEMBRO = (id, cg, valor, aceito, recibo) => ({ id, congregacao: cg, mes: "2026-09-01", ate: "2026-09-30", aceitoEm: aceito, recibo: RP.numeroDoRecibo(2026, recibo),
    parteGeral: centavos(valor), provisorio: true });
  novoRateio(398, regra.numeroDoRateio(2026, 398), "2026-11-12T10:05", [SETEMBRO(401, 2, 2994.00, "2026-11-11T15:00", 1101), SETEMBRO(402, 7, 1080.00, "2026-11-11T16:00", 1102),
    SETEMBRO(403, 3, 2050.00, "2026-11-11T16:20", 1103)]);
  const r398 = rateios.get(398);
  Object.assign(r398.linhas[1], { estornadoEm: "2026-11-12T14:00", estornadoPor: "João da Silva", motivo: "R$ 90,00 digitados a mais" });
  let proximoNumero = 412;
  if (opcoes.rateioFeito) {
    novoRateio(412, regra.numeroDoRateio(2026, proximoNumero++), "2026-11-20T16:32", fechamentos.filter((f) => f.aceitoEm.startsWith(HOJE)));
  }
  if (opcoes.rateioEstornado) {
    const r = rateios.get(412);
    Object.assign(r.linhas.find((x) => x.congregacaoId === 7), { estornadoEm: "2026-11-20T16:40", estornadoPor: "João da Silva", motivo: "R$ 90,00 digitados a mais no relatório" });
  }

  const linhasQueValem = () => [...rateios.values()].flatMap((r) => r.linhas.filter((l) => !l.estornadoEm).map((l) => ({ ...l, rateio: r })));
  const rateado = (f) => linhasQueValem().some((l) => l.repasse === f.id);
  const candidatoDe = (f) => ({ id: f.id, congregacao: nomeDe(f.congregacao), mes: f.mes, periodo: RP.periodoTexto(f.mes, f.ate), conferidoEm: f.aceitoEm,
    recibo: f.recibo, parteGeral: f.parteGeral, provisorio: f.provisorio });
  const candidatos = (de, ate) => fechamentos.filter((f) => f.aceitoEm.slice(0, 10) >= de && f.aceitoEm.slice(0, 10) <= ate && !rateado(f))
    .sort((a, b) => (a.aceitoEm < b.aceitoEm ? -1 : a.aceitoEm > b.aceitoEm ? 1 : a.id - b.id));

  function paginaUm(de, ate) {
    const todos = candidatos(de, ate);
    const repasses = todos.slice(0, LIMITE).map(candidatoDe);
    const ultimo = rateios.size ? Math.max(...rateios.keys()) : null;
    return { sucesso: true, hoje: HOJE, de, ate, percentuais: regra.PERCENTUAIS, repasses, quantos: todos.length, alem: Math.max(0, todos.length - repasses.length),
      naoAparecem: regra.naoAparecem({ aConferir: ["Monte Hermon"], semFechar: 22, mes: regra.mesQueFecha(ate) }), ultimo };
  }
  const linhaDoRateio = (l) => ({ id: l.id, repasse: l.repasse, congregacao: nomeDe(l.congregacaoId), mes: l.mes, periodo: RP.periodoTexto(l.mes, l.ate), recibo: l.recibo,
    parteGeral: l.parteGeral, presidente: l.presidente, dizimoPastor: l.dizimoPastor, tesouro: l.tesouro, fundo: l.fundo, convencao: l.convencao, provisorio: l.provisorio,
    estornado: !!l.estornadoEm, estornadoEm: l.estornadoEm, estornadoPor: l.estornadoPor, motivo: l.motivo });
  function ver(id) {
    const r = rateios.get(id);
    if (!r) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    const linhas = r.linhas.map(linhaDoRateio);
    const ativas = linhas.filter((x) => !x.estornado);
    const estornos = [...rateios.values()].flatMap((x) => x.linhas.filter((l) => l.estornadoEm).map((l) => ({ l, rateio: x.id })))
      .sort((a, b) => (a.l.estornadoEm < b.l.estornadoEm ? 1 : a.l.estornadoEm > b.l.estornadoEm ? -1 : b.l.id - a.l.id));
    const ue = estornos[0];
    return { corpo: { sucesso: true, hoje: HOJE, rateio: { id: r.id, numero: r.numero, dia: r.dia, feitoEm: r.feitoEm, feitoPor: r.feitoPor, percentuais: r.percentuais },
      total: regra.somar(ativas), ativas: ativas.length, linhas,
      ultimoEstorno: ue ? { rateio: ue.rateio, texto: regra.ultimoEstornoTexto({ dia: ue.l.estornadoEm.slice(0, 10), congregacao: nomeDe(ue.l.congregacaoId),
        motivo: ue.l.motivo, quem: ue.l.estornadoPor }) } : null } };
  }
  // a congregação e a área: para onde foram os 60% num mês (sem mês: o último com rateio)
  function daCongregacoes(mesPedido, congregacaoId) {
    const minhas = nivel === "local" ? CONGREGACOES.filter((x) => x.id === LOCAL) : CONGREGACOES.filter((x) => x.area === AREA);
    const ids = new Set(congregacaoId ? [congregacaoId] : minhas.map((x) => x.id));
    const valem = linhasQueValem().filter((l) => ids.has(l.congregacaoId));
    const meses = [...new Set(valem.map((l) => l.mes))].sort().reverse().slice(0, 24);
    const mes = mesPedido || meses[0] || "2026-11-01";
    const linhas = valem.filter((l) => l.mes === mes).sort((a, b) => nomeDe(a.congregacaoId).localeCompare(nomeDe(b.congregacaoId), "pt-BR") || a.id - b.id)
      .map((l) => ({ id: l.id, congregacao: nomeDe(l.congregacaoId), periodo: RP.periodoTexto(l.mes, l.ate), conferido: l.aceitoEm.slice(0, 10), rateio: l.rateio.numero,
        rateioDia: l.rateio.dia, parteGeral: l.parteGeral, presidente: l.presidente, dizimoPastor: l.dizimoPastor, tesouro: l.tesouro, fundo: l.fundo, convencao: l.convencao,
        provisorio: l.provisorio }));
    const local = nivel === "local";
    return { sucesso: true, hoje: HOJE, mes, meses, total: regra.somar(linhas), linhas, nivel: local ? "local" : "area", congregacao: local ? minhas[0].nome : null,
      congregacaoId: local ? minhas[0].id : null, area: local ? null : AREA, congregacoes: local ? [] : minhas.map((x) => ({ id: x.id, nome: x.nome })) };
  }

  const SO_GERAL = { status: 403, corpo: { sucesso: false, mensagem: "O rateio é da Tesouraria Geral." } };
  const NAO_EXISTE = { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  const RAIZ = "/api/financeiro/rateio";

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ && !p.startsWith(`${RAIZ}/`)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (opcoes.rateioFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    if (nivel === "membro") return { status: 403, corpo: { sucesso: false, mensagem: "Sem permissão." } };
    const acao = p.slice(RAIZ.length + 1);
    if (metodo === "GET" && !acao) {
      if (geral) {
        const per = regra.lerPeriodo({ de: q.get("de") || "", ate: q.get("ate") || "" }, HOJE);
        if (!per.ok) return { status: 422, corpo: { sucesso: false, mensagem: per.mensagem } };
        return { corpo: paginaUm(per.de, per.ate) };
      }
      const mes = q.get("mes") || null;
      if (mes && !/^\d{4}-\d{2}-01$/.test(mes)) return { status: 422, corpo: { sucesso: false, mensagem: "Confira o mês." } };
      let cong = null;
      if (q.get("congregacao")) {
        cong = Number(q.get("congregacao"));
        const minhas = nivel === "local" ? [LOCAL] : CONGREGACOES.filter((x) => x.area === AREA).map((x) => x.id);
        if (!minhas.includes(cong)) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
      }
      return { corpo: daCongregacoes(mes, cong) };
    }
    if (metodo === "GET" && acao === "ver") {
      if (!geral) return SO_GERAL;
      const id = Number(q.get("id"));
      return Number.isInteger(id) && id > 0 ? ver(id) : NAO_EXISTE;
    }
    if (metodo === "POST" && acao === "ratear") {
      if (!geral) return SO_GERAL;
      if (opcoes.rateioConflito) return { status: 409, corpo: { sucesso: false, mensagem: "Um dos repasses marcados já foi rateado ou mudou. Confira a lista de novo." } };
      const abertos = new Map(fechamentos.filter((f) => !rateado(f)).map((f) => [f.id, f]));
      const v = regra.validarRatear(corpo || {}, { candidatos: abertos });
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const id = proximoNumero;
      const r = novoRateio(id, regra.numeroDoRateio(2026, proximoNumero++), "2026-11-20T16:32", v.repasses.map((x) => abertos.get(x)));
      const total = regra.somar(r.linhas);
      return { status: 201, corpo: { sucesso: true, id, numero: r.numero, mensagem: regra.mensagemDoRateio({ numero: r.numero, total: total.parteGeral, n: r.linhas.length }) } };
    }
    if (metodo === "POST" && acao === "estornar") {
      if (!geral) return SO_GERAL;
      const r = rateios.get(Number(corpo && corpo.rateio));
      if (!r) return NAO_EXISTE;
      const v = regra.validarEstorno(corpo, { linhas: new Map(r.linhas.map((l) => [l.id, { estornado: !!l.estornadoEm }])) });
      if (v.naoExiste) return NAO_EXISTE;
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      for (const id of v.linhas) Object.assign(r.linhas.find((l) => l.id === id), { estornadoEm: "2026-11-20T16:45", estornadoPor: "João da Silva", motivo: v.motivo });
      return { status: 201, corpo: { sucesso: true, mensagem: regra.mensagemDoEstorno({ numero: r.numero, n: v.linhas.length }) } };
    }
    return NAO_EXISTE;
  }
  return { estado, responder, rateios };
}

module.exports = { apiRateio, AGORA_RATEIO, ATAQUE_RATEIO: ATAQUE };
