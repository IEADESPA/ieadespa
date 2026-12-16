// dados-caixa.js — a API simulada do caixa único (financeiro/caixa/*), para o navegador.js e as fotos do construído. Os dados são os do desenho
// aprovado (r21-caixa: sexta, 20/11/2026, a Tesouraria Geral recebe 8 repasses; a espécie da manhã virou Pix às 12h05 e a de Vila Nova às 16h20),
// todos de mentira. O livro, as contas, o passo e as recusas saem da REGRA DE VERDADE (api/shared/finCaixa.js); o formato das respostas é o de
// api/shared/finCaixaDb.js e as recusas da porta e do comprovante, as de api/FinCaixa.
// Os casos (opcoes.caixa): "p3" (16h19: a espécie de Vila Nova esperando virar Pix), "p2" (15h42: Vila Nova acabou de repassar), "p4" (18h00: o fim do dia), "p1" (15h40: antes de Vila
// Nova chegar) e "vazio" (o dia sem nada). opcoes.caixaMudou: outro repasse entra antes de anotar (a tela velha leva 409). opcoes.ataque: um nome
// com HTML (a tela escapa).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finCaixa.js"));
const repRegra = require(path.join(__dirname, "..", "..", "api", "shared", "finRepasses.js"));
const L = require(path.join(__dirname, "..", "..", "api", "shared", "finLancamentos.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const HOJE = "2026-11-20";
const c = (reais) => Math.round(reais * 100);
const em = (hora) => { const [h, m] = hora.split("h").map(Number); return new Date(Date.UTC(2026, 10, 20, h + 3, m)).toISOString(); };
// os repasses do dia (o R20_CXG do desenho, mais Vila Nova e Canaã): a hora, a congregação, quem trouxe, o recibo, a espécie entregue, o Pix e a
// espécie lançada (o retido é a diferença)
const REPASSES = [
  ["09h10", "Cidade Jardim", "Marcos Lima", 1185, 3440, 1260, 3440], ["09h45", "Jardim das Oliveiras", "Lídia Costa", 1186, 1500, 600, 1500],
  ["10h30", "Congregação Sede", "Paulo Reis", 1187, 5120, 4740, 5120], ["11h20", "Bela Vista", "Sandra Melo", 1188, 1800, 1150, 2800],
  ["14h05", "Betel", "Ana Ribeiro", 1189, 0, 2400, 0], ["14h30", "Peniel", "Davi Lopes", 1190, 0, 1650, 0],
  ["15h42", "Vila Nova", "Rute Santos", 1191, 1100, 1900, 3100], ["16h10", "Canaã", "Ester Moura", 1192, 0, 980, 0]
].map(([hora, congregacao, quem, n, entregue, pix, especie], i) => ({ id: 41 + i, em: em(hora), congregacao, quem, recibo: repRegra.numeroDoRecibo(2026, n),
  entregue: c(entregue), pix: c(pix), especie: c(especie) }));
const VIRADAS = [{ id: 1, em: em("12h05"), como: "BANCO", valor: c(11860) }, { id: 2, em: em("16h20"), como: "BANCO", valor: c(1100) }];
const AGORA = { p1: em("15h40"), p2: em("15h42"), p3: em("16h19"), p4: em("18h00"), vazio: em("08h00") };
const MSG_SO_GERAL = "O caixa único é da Tesouraria Geral.";
const TIPOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function apiCaixa(nivel, opcoes = {}) {
  const caso = opcoes.caixa || "p3";
  const ate = AGORA[caso] || AGORA.p3;
  const estado = {
    agora: ate,
    repasses: caso === "vazio" ? [] : REPASSES.filter((r) => r.em <= ate).map((r) => (opcoes.ataque && r.congregacao === "Bela Vista" ? { ...r, quem: `Sandra ${ATAQUE}` } : r)),
    viradas: caso === "vazio" ? [] : VIRADAS.filter((v) => v.em <= ate),
    pedidos: [], guardados: []
  };
  const especie = () => estado.repasses.reduce((t, r) => t + r.entregue, 0) - estado.viradas.reduce((t, v) => t + v.valor, 0);
  const painel = () => {
    const linhas = regra.livro(estado.repasses, estado.viradas);
    const e = especie();
    return { corpo: { sucesso: true, hoje: HOJE, agora: estado.agora, passo: regra.passo({ especie: e, linhas }), contas: regra.contas({ especieNoCaixa: e, linhas }), livro: linhas } };
  };

  const responder = (metodo, u, corpo) => {
    const p = u.pathname, q = u.searchParams;
    if (!p.startsWith("/api/financeiro/caixa")) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: MSG_SO_GERAL } };
    if (p === "/api/financeiro/caixa" && metodo === "GET") return painel();
    if (p === "/api/financeiro/caixa/comprovante" && metodo === "GET") {
      const v = estado.viradas.find((x) => x.id === Number(q.get("id")));
      return v ? { corpo: { sucesso: true, url: `about:blank#comprovante-${v.id}`, tipo: "image/png" } } : { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    }
    if (p === "/api/financeiro/caixa/virar" && metodo === "POST") {
      const k = corpo && typeof corpo === "object" ? corpo : {};
      if (!k.comprovante) return { status: 422, corpo: { sucesso: false, mensagem: "Anexe a foto do comprovante do depósito ou do Pix." } };
      if (!TIPOS.includes(k.comprovante.tipo) || typeof k.comprovante.base64 !== "string" || !k.comprovante.base64) {
        return { status: 422, corpo: { sucesso: false, mensagem: "O anexo precisa ser uma foto (JPEG, PNG ou WebP) ou um PDF." } };
      }
      // a tela velha: outro repasse entrou antes de anotar (Jardim Esperança trouxe R$ 500,00)
      if (opcoes.caixaMudou && !estado.mudou) {
        estado.mudou = true;
        estado.repasses = [...estado.repasses, { id: 60, em: estado.agora, congregacao: "Jardim Esperança", quem: "Lia Prado", recibo: repRegra.numeroDoRecibo(2026, 1193),
          entregue: c(500), pix: 0, especie: c(500) }];
      }
      const v = regra.validarVirada(k, { especie: especie() });
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      estado.guardados.push({ tipo: k.comprovante.tipo, bytes: Buffer.from(k.comprovante.base64, "base64").length });
      const id = 3 + estado.viradas.length;
      estado.viradas = [...estado.viradas, { id, em: estado.agora, como: v.como, valor: v.valor }];
      return { status: 201, corpo: { sucesso: true, id, mensagem: `Anotado: R$ ${L.reais(v.valor)} da espécie viraram Pix na conta geral.` } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  };
  return { estado, responder };
}

module.exports = { apiCaixa, AGORA_CAIXA: AGORA };
