// dados-pela-metade.js — com opcoes.pelaMetade, a lista e as folhas de um bloco entregue pela metade (#316) a Vila Nova, para o navegador.js: 29
// usadas antes do sistema, a 30ª e a 31ª lançadas. Tudo de mentira; o formato das respostas é o de api/shared/finBlocosDb.js.
"use strict";

const HOJE = "2026-10-04";
const VILA_NOVA = { id: 2, nome: "Vila Nova" };
const FAIXA = { primeiraFolha: 60180, ultimaFolha: 60200 };
function apiPelaMetade(opcoes, escopo) {
  function responder(metodo, u) {
    if (!opcoes.pelaMetade || metodo !== "GET") return null;
    if (u.pathname.endsWith("/financeiro/blocos")) {
      return { corpo: { sucesso: true, blocos: [{ id: 60, numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, congregacao: VILA_NOVA, situacao: "esperando", usadas: 0, livres: 21,
        chegouEm: HOJE, entregueEm: HOJE, devolvidoEm: null }], total: 1, pagina: 1, porPagina: 40, resumo: { tipo: "lote", lote: null }, escopo } };
    }
    if (u.pathname.endsWith("/blocos/folhas")) {
      return { corpo: { sucesso: true, bloco: { id: 60, numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, congregacao: VILA_NOVA, situacao: "em-uso", entregueEm: HOJE,
        devolvidoEm: null, usadas: 2, livres: 19, parcial: false, faixa: FAIXA, volta: null, usadosAntes: { primeiraFolha: 60151, ultimaFolha: 60179 } },
      folhas: [60180, 60181].map((folha) => ({ folha, destino: "lancada", observacao: null })), comHistorico: [],
      opcoes: [{ id: 60, numero: 1203, congregacao: "Vila Nova", situacao: "em-uso", entregueEm: HOJE, devolvidoEm: null, parcial: false, faixa: FAIXA, usadas: 2 }], escopo } };
    }
    return null;
  }
  return { responder };
}

module.exports = { apiPelaMetade };
