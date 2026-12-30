// dados-ja-entregues.js — a API simulada dos blocos que já estavam com as congregações (#316: ja-entregues e corrigir-ja-entregue), para o
// navegador.js. Tudo de mentira. As recusas e os textos das linhas saem da REGRA DE VERDADE (api/shared/finBlocos.js); o formato das respostas é o
// de api/shared/finBlocosDb.js. Bela Vista já tem o bloco 60.201 a 60.250. Com opcoes.jaEntregues, as folhas, o livro e o lote de um bloco assim.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finBlocos.js"));

const HOJE = "2026-10-04";
function apiJaEntregues(nivel, opcoes, { congregacoes, lideres, escopo }) {
  const blocos = [
    { id: 50, congregacaoId: 2, primeiraFolha: 70051, ultimaFolha: 70100, inicio: 70051, jaEstava: false, pessoa: "Rute Santos", entregueEm: "2026-09-20", corrigivel: false },
    { id: 51, congregacaoId: 2, primeiraFolha: 60501, ultimaFolha: 60550, inicio: 60511, jaEstava: true, pessoa: "Paulo Reis", entregueEm: HOJE, corrigivel: false },
    { id: 52, congregacaoId: 3, primeiraFolha: 60201, ultimaFolha: 60250, inicio: 60201, jaEstava: true, pessoa: "Lia Fontes", entregueEm: HOJE, corrigivel: true }
  ];
  const nomeDa = (id) => (congregacoes.find((c) => c.id === id) || { nome: "Bela Vista" }).nome;
  const recusa = (mensagem, extra = {}) => ({ status: 422, corpo: { sucesso: false, mensagem, ...extra } });

  // um bloco que já estava com Vila Nova: as folhas (29 usadas antes; a 30ª e a 31ª lançadas), a linha do livro e o lote novo que o cerca
  function exemplo(p, metodo, q) {
    if (!opcoes.jaEntregues || metodo !== "GET") return null;
    if (p.endsWith("/financeiro/blocos")) {
      return { corpo: { sucesso: true, blocos: [{ id: 60, numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, congregacao: { id: 2, nome: "Vila Nova" }, situacao: "esperando", usadas: 0, livres: 21,
        chegouEm: HOJE, entregueEm: HOJE, devolvidoEm: null }], total: 1, pagina: 1, porPagina: 40, resumo: { tipo: "lote", lote: null }, escopo } };
    }
    if (p.endsWith("/blocos/folhas")) {
      return { corpo: { sucesso: true, bloco: { id: 60, numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, congregacao: { id: 2, nome: "Vila Nova" }, situacao: "em-uso", entregueEm: HOJE,
        devolvidoEm: null, usadas: 2, livres: 19, parcial: false, faixa: { primeiraFolha: 60180, ultimaFolha: 60200 }, volta: null, usadosAntes: { primeiraFolha: 60151, ultimaFolha: 60179 } },
      folhas: [60180, 60181].map((folha) => ({ folha, destino: "lancada", observacao: null })), comHistorico: [],
      opcoes: [{ id: 60, numero: 1203, congregacao: "Vila Nova", situacao: "em-uso", entregueEm: HOJE, devolvidoEm: null, parcial: false, faixa: { primeiraFolha: 60180, ultimaFolha: 60200 }, usadas: 2 }], escopo } };
    }
    if (p.endsWith("/blocos/livro")) {
      return { corpo: { sucesso: true, registros: [{ id: 9, tipo: "saida", data: HOJE, registradoPor: "João da Silva", bloco: 1203, congregacao: "Vila Nova", pessoa: "Rute Santos", levadoPelaArea: false,
        contagem: null, folhas: { primeiraFolha: 60180, ultimaFolha: 60200 }, blocoPrimeiraFolha: 60151, jaEstava: true }], total: 1, pagina: 1, porPagina: 5,
      agora: nivel === "geral" ? null : { emUso: 1, esperando: 0, aDevolver: 0 }, escopo } };
    }
    if (p.endsWith("/blocos/lotes") && nivel === "geral") {
      const lote = { id: 9, serie: 2027, primeiraFolha: 60001, ultimaFolha: 60500, pedidos: 10, criados: 0, esperando: 9, pulados: 0, jaEstavam: 1, entregues: 0, menorFolha: 60001, maiorFolha: 60500,
        chegadas: 0, cadastro: "2026-10-01" };
      if (!q.get("id")) return { corpo: { sucesso: true, lotes: [lote], proximaFolha: 60501 } };
      return { corpo: { sucesso: true, lote, proximaFolha: 60501, ilhas: [{ primeiraFolha: 60001, ultimaFolha: 60150, chegou: false }, { primeiraFolha: 60201, ultimaFolha: 60500, chegou: false }], borda: [],
        jaEstavam: [{ numero: 1203, primeiraFolha: 60151, ultimaFolha: 60200, situacao: "entregue", congregacao: "Vila Nova" }], trilha: [] } };
    }
    return null;
  }

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    const e = exemplo(p, metodo, q);
    if (e) return e;
    if (!p.endsWith("/financeiro/blocos/ja-entregues") && !p.endsWith("/financeiro/blocos/corrigir-ja-entregue")) return null;
    if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Acesso negado." } };
    if (metodo === "GET") {
      const id = Number(q.get("congregacaoId"));
      return { corpo: { sucesso: true, congregacao: { id, nome: nomeDa(id) },
        blocos: blocos.filter((b) => b.congregacaoId === id).sort((a, b) => a.primeiraFolha - b.primeiraFolha).map(({ congregacaoId, ...b }) => b) } };
    }
    if (p.endsWith("/corrigir-ja-entregue")) {
      const i = blocos.findIndex((b) => b.id === corpo.blocoId);
      if (i < 0) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      const [b] = blocos.splice(i, 1);
      return { corpo: { sucesso: true, mensagem: `O registro do bloco ${b.primeiraFolha.toLocaleString("pt-BR")} a ${b.ultimaFolha.toLocaleString("pt-BR")} saiu. Registre de novo com os números certos.` } };
    }
    const v = regra.blocosJaEntregues(corpo.linhas);
    if (v.erro) return recusa(v.erro, { linha: v.linha });
    for (const b of v.blocos) {
      const ja = blocos.find((x) => x.primeiraFolha === b.primeiraFolha);
      if (ja) return recusa(regra.recusaDoJaEntregue({ primeiraFolha: b.primeiraFolha, ultimaFolha: b.ultimaFolha, situacao: "ENTREGUE", congregacao: nomeDa(ja.congregacaoId), entregueEm: ja.entregueEm }), { linha: b.linha });
    }
    const pessoa = corpo.pessoa.nome || (lideres[corpo.congregacaoId] || []).find((x) => x.membroId === corpo.pessoa.membroId).nome;
    for (const b of v.blocos) {
      blocos.push({ id: 100 + blocos.length, congregacaoId: corpo.congregacaoId, primeiraFolha: b.primeiraFolha, ultimaFolha: b.ultimaFolha, inicio: b.inicio, jaEstava: true, pessoa, entregueEm: HOJE, corrigivel: true });
    }
    const n = v.blocos.length;
    return { corpo: { sucesso: true, blocos: n, mensagem: `${n === 1 ? "1 bloco registrado" : `${n} blocos registrados`} com ${nomeDa(corpo.congregacaoId)}. Está no livro.` } };
  }
  return { responder };
}

module.exports = { apiJaEntregues };
