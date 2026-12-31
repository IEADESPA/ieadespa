// dados-repasses.js — a API simulada do repasse e do recibo do repasse (financeiro/repasses/*), para o navegador.js e as fotos do construído.
// Os dados são os do desenho aprovado (r27-repasse: Vila Nova repassa a cada 10 dias em novembro de 2026), todos de mentira. As contas, as
// recusas e os textos saem da REGRA DE VERDADE (api/shared/finRepasses.js: validarMandar, validarAceitar, fechamentoDoMes, mensagemDoAceite, periodoTexto,
// numeroDoRecibo) e o QR do recibo do mesmo certificadoQr do servidor; o formato das respostas é o de api/shared/finRepassesDb.js.
// Os casos (opcoes.repasse): "semana" (a Geral recebe o 2º, 20/11), "fim" (a Geral recebe o 3º, o último, 03/12), "local" (Vila Nova manda o 3º,
// 03/12) e "area" (a tabela da Área 2, 03/12). As despesas congregacionais são 0, e com
// opcoes.fixa (em reais) a Geral pagou uma despesa fixa que ainda não foi coberta: ela sai do repasse que espera, antes de dividir (#217).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finRepasses.js"));
const { parteDoRepasse } = require(path.join(__dirname, "..", "..", "api", "shared", "finRateio.js"));
const { gerarMatriz, caminhoDoQr } = require(path.join(__dirname, "..", "..", "api", "shared", "certificadoQr.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const MES = "2026-11-01";
const VN = { id: 2, nome: "Vila Nova", area: "Área 2" };
const c = (reais) => Math.round(reais * 100);

// um repasse no formato de repasseDaLinha
function repasse(o) {
  const lancado = o.dizimos + o.ofertaCulto + o.ofertaVoluntaria;
  return {
    id: o.id, numero: o.numero, mes: MES, de: o.de, ate: o.ate, periodo: regra.periodoTexto(o.de, o.ate), dizimos: o.dizimos, ofertaCulto: o.ofertaCulto,
    ofertaVoluntaria: o.ofertaVoluntaria, lancado, pix: o.pix, nPix: o.nPix, especie: lancado - o.pix, nFolhas: o.nFolhas, primeiraFolha: o.primeiraFolha, ultimaFolha: o.ultimaFolha,
    vaiLevar: o.vaiLevar ?? lancado - o.pix, ultimo: !!o.ultimo, situacao: o.situacao || "ACEITO", mandadoPor: "Rute Santos", mandadoEm: o.mandadoEm || `${o.ate}T18:00:00.000Z`,
    pelaGeral: false, entregue: o.situacao === "MANDADO" ? null : (o.entregue ?? lancado - o.pix), recebido: o.situacao === "MANDADO" ? null : o.pix + (o.entregue ?? lancado - o.pix),
    recibo: o.recibo || null, aceitoPor: o.situacao === "MANDADO" ? null : "João da Silva", aceitoEm: o.situacao === "MANDADO" ? null : (o.aceitoEm || `${o.ate}T18:51:00.000Z`),
    fixas: o.fixas || 0, fechamento: o.fechamento || null
  };
}
// os três repasses de novembro do desenho (o 1º e o 2º aceitos; o 3º, o último)
const PRIMEIRO = { id: 41, numero: 1, de: "2026-11-01", ate: "2026-11-10", dizimos: c(5160), ofertaCulto: c(460), ofertaVoluntaria: c(80), pix: c(2600), nPix: 11, nFolhas: 30,
  primeiraFolha: 70066, ultimaFolha: 70095, recibo: "2026-0412", aceitoEm: "2026-11-10T18:51:00.000Z" };
const SEGUNDO = { id: 42, numero: 2, de: "2026-11-11", ate: "2026-11-20", dizimos: c(5360), ofertaCulto: c(480), ofertaVoluntaria: c(80), pix: c(2820), nPix: 13, nFolhas: 32,
  primeiraFolha: 70096, ultimaFolha: 70127, recibo: "2026-0438", mandadoEm: "2026-11-20T18:30:00.000Z", aceitoEm: "2026-11-20T18:51:00.000Z" };
const TERCEIRO = { id: 43, numero: 3, de: "2026-11-21", ate: "2026-11-30", dizimos: c(4420), ofertaCulto: c(400), ofertaVoluntaria: c(80), pix: c(3380), nPix: 12, nFolhas: 35,
  primeiraFolha: 70128, ultimaFolha: 70164, vaiLevar: c(1110), ultimo: true, recibo: "2026-0461", mandadoEm: "2026-12-03T11:40:00.000Z", aceitoEm: "2026-12-03T13:31:00.000Z" };
const PIX = {
  42: [{ dia: "2026-11-11", quem: "Joana Pereira", valor: c(150), folha: 70098 }, { dia: "2026-11-14", quem: "Carlos Souza", valor: c(300), folha: 70104 },
    { dia: "2026-11-17", quem: `Débora Alves ${ATAQUE}`, valor: c(90), folha: 70115 }, { dia: "2026-11-19", quem: "Elias Lima", valor: c(260), folha: 70124 }],
  43: [{ dia: "2026-11-21", quem: "Dalva Ribeiro", valor: c(120), folha: 70131 }, { dia: "2026-11-23", quem: "Gabriel Nunes", valor: c(420), folha: 70136 },
    { dia: "2026-11-27", quem: "Edson Mota", valor: c(75), folha: 70149 }, { dia: "2026-11-30", quem: "Hilda Paiva", valor: c(210), folha: 70158 }]
};
// a tabela da Área 2 do desenho (na ordem do desenho), com as 6 fechadas a mais
const AREA = [
  [2, "Vila Nova", "a cada 10 dias", "3 de 3", ["fechado em 03/12", "verde"], 16110, 410], [3, "Cidade Jardim", "uma vez no mês", "1 de 1", ["fechado em 30/11", "verde"], 11040, 0],
  [5, "Bela Vista", "toda semana", "4 de 4", ["fechado em 02/12", "verde"], 7720, 380], [6, "Jardim das Oliveiras", "uma vez no mês", "1 de 1", ["esperando a Geral", "ouro"], 6480, 120],
  [4, "Monte Sião", "a cada 15 dias", "1 de 2", ["falta o último", "azul"], 2360, 1150], [9, `Boa Esperança ${ATAQUE}`, "uma vez no mês", "0 de 1", ["atrasado", "verm"], 850, 640],
  [8, "Betel", "uma vez no mês", "1 de 1", ["fechado em 01/12", "verde"], 5100, 0], [7, "Nova Esperança", "a cada 15 dias", "2 de 2", ["fechado em 01/12", "verde"], 4300, 0],
  [21, "Bom Pastor", "uma vez no mês", "1 de 1", ["fechado em 30/11", "verde"], 3900, 0], [22, "Vale de Bênçãos", "uma vez no mês", "1 de 1", ["fechado em 02/12", "verde"], 2800, 0],
  [23, "Rosa de Saron", "uma vez no mês", "1 de 1", ["fechado em 01/12", "verde"], 2500, 0], [24, "Filadélfia", "uma vez no mês", "1 de 1", ["fechado em 30/11", "verde"], 2100, 0]
].map(([id, nome, como, rep, sit, rec, com]) => ({ id, nome, comoRepassa: como, repasses: rep, situacao: { texto: sit[0], tom: sit[1] }, recebidoNoMes: c(rec), ficouNoMes: c(id === 4 ? 900 : 0), comEla: c(com), aConferir: sit[1] === "ouro" }));

function apiRepasses(nivel, opcoes = {}) {
  // #265: quem é da área e também é o tesoureiro de uma congregação dela manda o repasse dessa, e só o dela
  const mandaPor = (id) => nivel !== "area" || (!!opcoes.tesoureiroDe && Number(id) === opcoes.tesoureiroDe);
  const caso = opcoes.repasse || "fim";
  const hoje = caso === "semana" ? "2026-11-20" : "2026-12-03";
  // o estado de Vila Nova no caso: os repasses do mês e o saldo
  const estado = { pedidos: [], repasses: [], naGeral: 0, comEla: 0, proximo: null, recibos: {} };
  const fixasDe = (trouxe) => regra.cobrirFixas({ trouxe, pendentes: opcoes.fixa ? [{ id: 1, falta: c(opcoes.fixa) }] : [] }).total;
  if (caso === "semana") {
    estado.repasses = [repasse(PRIMEIRO), repasse({ ...SEGUNDO, situacao: "MANDADO" })];
    // o saldo na Geral já sem a parte da Geral dos repasses conferidos antes (a decisão de 11/12/2026: o desenho tinha R$ 10.970,00 − R$ 3.420,00 do 1º)
    estado.naGeral = c(7550); estado.comEla = c(3100);
  } else if (caso === "local") {
    estado.repasses = [repasse(PRIMEIRO), repasse(SEGUNDO)];
    estado.naGeral = c(6718); estado.comEla = c(1520);   // o desenho: R$ 13.690,00, menos as partes do 1º e do 2º (R$ 6.972,00), que já saíram
    const t = repasse({ ...TERCEIRO, situacao: "MANDADO" });
    estado.proximo = { numero: 3, de: t.de, ate: t.ate, periodo: t.periodo, dizimos: t.dizimos, ofertaCulto: t.ofertaCulto, ofertaVoluntaria: t.ofertaVoluntaria, lancado: t.lancado,
      pix: t.pix, nPix: t.nPix, especie: t.especie, nFolhas: t.nFolhas, primeiraFolha: t.primeiraFolha, ultimaFolha: t.ultimaFolha,
      seUltimo: regra.fechamentoDoMes(c(16520), fixasDe(t.lancado)) };
  } else {
    estado.repasses = [repasse(PRIMEIRO), repasse(SEGUNDO), repasse({ ...TERCEIRO, situacao: "MANDADO" })];
    estado.naGeral = c(10098); estado.comEla = c(1520);   // o desenho: R$ 17.070,00, menos as partes do 1º e do 2º (R$ 6.972,00): o que fica no fim é o mesmo
  }
  const esperando = () => estado.repasses.find((r) => r.situacao === "MANDADO") || null;
  const doMesLancado = () => estado.repasses.reduce((t, r) => t + r.lancado, 0);
  // a parte da Geral do repasse que espera (a regra de verdade: finRateio.parteDoRepasse, a decisão de 11/12/2026)
  const parteDeste = (e) => parteDoRepasse({ antes: estado.repasses.filter((r) => r.numero < e.numero).reduce((t, r) => t + r.lancado, 0), trouxe: e.lancado - fixasDe(e.lancado) });
  const geral = nivel === "geral";

  function painel(congregacaoId) {
    if (congregacaoId !== 2) {
      const cg = AREA.find((x) => x.id === congregacaoId);
      if (!cg) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
      const zero = { numero: 1, de: "2026-12-01", ate: hoje, periodo: regra.periodoTexto("2026-12-01", hoje), dizimos: 0, ofertaCulto: 0, ofertaVoluntaria: 0, lancado: 0, pix: 0,
        nPix: 0, especie: 0, nFolhas: 0, primeiraFolha: null, ultimaFolha: null, seUltimo: regra.fechamentoDoMes(0) };
      return { corpo: { sucesso: true, congregacao: { id: cg.id, nome: cg.nome, area: "Área 2" }, hoje, mes: "2026-12-01", podeMandar: mandaPor(cg.id), podeReceber: geral,
        paraLigar: 0, naGeral: 0, comEla: 0, comoRepassa: cg.comoRepassa, repasses: [], fechado: false, esperando: null, proximo: zero } };
    }
    const e = esperando();
    const corpo = { sucesso: true, congregacao: VN, hoje, mes: MES, podeMandar: mandaPor(2), podeReceber: geral, paraLigar: opcoes.paraLigar || 0, naGeral: estado.naGeral,
      comEla: estado.comEla, comoRepassa: "a cada 10 dias", repasses: estado.repasses, fechado: estado.repasses.some((r) => r.ultimo && r.situacao === "ACEITO"),
      esperando: null, proximo: null };
    if (e) {
      corpo.esperando = { ...e, fixas: fixasDe(e.lancado), pixes: PIX[e.id] || [], fechamento: e.ultimo ? regra.fechamentoDoMes(doMesLancado(), fixasDe(e.lancado)) : null, parteGeral: parteDeste(e),
        reciboPrevisto: geral ? e.recibo || regra.numeroDoRecibo(2026, 500) : null };
    } else if (!corpo.fechado) corpo.proximo = estado.proximo;
    return { corpo };
  }

  const responder = (metodo, u, corpo) => {
    const p = u.pathname, q = u.searchParams;
    if (!p.startsWith("/api/financeiro/repasses")) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (p === "/api/financeiro/repasses" && metodo === "GET") {
      const id = q.get("congregacaoId") ? Number(q.get("congregacaoId")) : nivel === "local" ? 2 : null;
      if (!id) return { corpo: { sucesso: true, congregacao: null, podeMandar: geral || nivel === "local", podeReceber: geral } };
      return painel(id);
    }
    if (p === "/api/financeiro/repasses/area" && metodo === "GET") return { corpo: { sucesso: true, mes: MES, hoje, congregacoes: AREA } };
    if (p === "/api/financeiro/repasses/recibo" && metodo === "GET") {
      const r = estado.repasses.find((x) => x.id === Number(q.get("id")) && x.situacao === "ACEITO");
      if (!r) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      const codigo = r.id === 43 ? "R4VN-27KD" : "R4VN-27HB";
      const url = `https://app.ieadespa.exemplo/conferir-financeiro.html?c=${codigo}`;
      return { corpo: { sucesso: true, congregacao: { nome: VN.nome, area: VN.area }, repasse: r, codigo, url, qr: caminhoDoQr(gerarMatriz(url)),
        doMes: estado.repasses.map((x) => ({ numero: x.numero, periodo: x.periodo, recebido: x.recebido, recibo: x.recibo, situacao: x.situacao, ultimo: x.ultimo })) } };
    }
    if (p === "/api/financeiro/repasses/mandar" && metodo === "POST") {
      if (!mandaPor(corpo.congregacaoId)) return { status: 403, corpo: { sucesso: false, mensagem: "Quem manda o repasse é a congregação (ou a Tesouraria Geral por ela); a área acompanha." } };
      if (!estado.proximo) return { status: 409, corpo: { sucesso: false, mensagem: "O repasse anterior ainda espera a Tesouraria Geral conferir: o próximo vai depois que ele for aceito." } };
      const v = regra.validarMandar(corpo, { comEla: estado.comEla, congregacao: VN.nome });
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const t = repasse({ ...TERCEIRO, situacao: "MANDADO", vaiLevar: v.vaiLevar, ultimo: v.ultimo });
      estado.repasses = [...estado.repasses, t];
      estado.proximo = null;
      return { corpo: { sucesso: true, id: t.id, mensagem: `3º repasse de novembro mandado: a Tesouraria Geral confere e dá o recibo.` } };
    }
    if (p === "/api/financeiro/repasses/aceitar" && metodo === "POST") {
      if (!geral) return { status: 403, corpo: { sucesso: false, mensagem: "Quem recebe o repasse e dá o recibo é a Tesouraria Geral." } };
      const e = esperando();
      if (!e || Number(corpo && corpo.id) !== e.id) return { status: 409, corpo: { sucesso: false, mensagem: "Este repasse já foi aceito." } };
      const v = regra.validarAceitar(corpo, { comEla: estado.comEla, congregacao: VN.nome });
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const fixas = fixasDe(e.lancado), f = e.ultimo ? regra.fechamentoDoMes(doMesLancado(), fixas) : null;
      const aceito = { ...e, situacao: "ACEITO", entregue: v.entregue, recebido: e.pix + v.entregue, aceitoPor: "João da Silva", aceitoEm: `${hoje}T13:31:00.000Z`, fixas, fechamento: f };
      estado.repasses = estado.repasses.map((r) => (r.id === e.id ? aceito : r));
      const parte = parteDeste(e);
      estado.naGeral += v.entregue - fixas - parte;
      estado.comEla -= v.entregue;
      return { corpo: { sucesso: true, id: e.id, recibo: e.recibo, mensagem: regra.mensagemDoAceite({ recibo: e.recibo, mes: "2026-11-01", congregacao: "Vila Nova", fechamento: f, parte, fixas }) } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
  };
  return { estado, responder };
}

module.exports = { apiRepasses, AREA };
