// dados-totais-area.js — a resposta de mentira de financeiro/totais-area (#330), no formato de api/shared/finTotaisAreaDb.js: só somas, em centavos. Como no servidor de
// verdade, quem só tem os totais recebe 403 em qualquer outra leitura do Financeiro (a prova confere que a tela não pede nenhuma).
"use strict";
const AGORA_TOTAIS = "2027-02-09T12:00:00Z";
const NOMES = [["Vila Nova", 7], ["Cidade Jardim", 12], ["Monte Sião", 23], ["Betel", 31], ["Filadélfia", 38], ["Jardim das Oliveiras do Norte", 44], ["Ponto <img src=x onerror=__xss()>", 52]];
const MESES = {
  "2027-02": [[318000, 0], [96050, 0], [0, 0], [12000, 0], [45500, 0], [7000, 0], [0, 0]],
  "2027-01": [[1187040, 245000], [843100, 96000], [12345678, 9876543], [212050, 0], [455500, 118990], [98000, 33000], [0, 0]],
  "2026-12": [[1009800, 210000], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]
};

function apiTotaisArea(perfil, opcoes = {}) {
  return (metodo, u) => {
    if (u.pathname !== "/api/financeiro/totais-area") return perfil === "areaTotais" ? { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão pra isso." } } : null;
    if (opcoes.totaisFalha) return { status: 500, corpo: { sucesso: false, mensagem: "O servidor teve um problema agora." } };
    const mes = u.searchParams.get("mes") || "2027-02";
    const congregacoes = opcoes.semCongregacao ? [] : NOMES.map(([nome, numero], i) => ({ nome: opcoes.paraAprovar ? nome.replace(/ <.*/, " do Lago") : nome, numero, entrou: MESES[mes][i][0], saiu: MESES[mes][i][1] }));
    const soma = (campo) => congregacoes.reduce((a, c) => a + c[campo], 0);
    return { corpo: { sucesso: true, hoje: "2027-02-09", mes: `${mes}-01`, area: congregacoes.length ? "Área 2" : null, desde: "2026-12-01", congregacoes, total: { entrou: soma("entrou"), saiu: soma("saiu") } } };
  };
}
module.exports = { apiTotaisArea, AGORA_TOTAIS, NOMES };
