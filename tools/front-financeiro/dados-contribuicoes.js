// dados-contribuicoes.js — a API simulada de "MINHAS CONTRIBUIÇÕES" (parte 11a, issue #134; tela da rodada 37, "r37-contribuicoes", opção 1;
// front/src/membros/minha-vida/MinhasContribuicoes.svelte) para o navegador.js (prova-contribuicoes.js) e as fotos do construído. Tudo de mentira, com
// os números do desenho aprovado: a Márcia Alves, de Vila Nova, em 22/02/2027 (janeiro fechado pelo Conselho Fiscal em 17/02, fevereiro aberto, um
// Pix esperando e um não confirmado). A resposta sai da REGRA DE VERDADE do servidor (api/shared/finContribuicoes.js); informar um Pix usa a regra do
// informe (api/shared/finDizimoDigital.js, validarInforme). O formato é o da rota MinhasContribuicoes.
// opcoes.contribuicoes: "r37" (o desenho; o padrão), "antes" (o mesmo, em 08/12/2026: a lista ainda não começou) ou "vazio" (nada no nome dela);
// opcoes.ataque: o motivo e a congregação com HTML (a tela escapa); opcoes.contribuicoesFalha: a falha do servidor.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finContribuicoes.js"));
const regraPix = require(path.join(__dirname, "..", "..", "api", "shared", "finDizimoDigital.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const MARCIA = { matricula: "700501", nome: "Márcia Alves", congregacao: "Vila Nova", sexo: "F" };
const CONTA = "Conta geral da Igreja (Pix pelo CNPJ)";
const bloco = (folha) => Math.floor((folha - 1) / 50);
// os recibos do desenho (R37_JAN e R37_FEV): o dia, o tipo, a folha, o valor (o dízimo) e a voluntária
const lanc = (id, dia, tipo, folha, valor, extra = {}) => ({ id, dia, referente: "ESTE_MES", mesSoma: `${dia.slice(0, 7)}-01`, tipo, forma: "ESPECIE", valor, voluntaria: null,
  folha, bloco: bloco(folha), ...extra });
const LANCAMENTOS = [
  lanc(1, "2027-01-05", "DIZIMO", 70064, 30000, { voluntaria: 2000 }),
  lanc(2, "2027-01-15", "DIZIMO", 70131, 20000, { forma: "PIX" }),
  lanc(3, "2027-01-28", "DIZIMO", 70198, 16000),
  lanc(4, "2027-01-30", "DIZIMO", 70205, 30000, { referente: "MES_POSTERIOR", mesSoma: "2027-02-01" }),
  lanc(5, "2027-02-10", "OFERTA_VOLUNTARIA", 70251, 4000)
];
const MOTIVO = "o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262";
const DIGITAIS = [
  { id: 31, valor: 20000, pixEm: "2027-01-15T09:10", situacao: "LIGADO", folha: 70131, bloco: bloco(70131), motivo: null, excluidoEm: null },
  { id: 33, valor: 20000, pixEm: "2027-02-14T20:05", situacao: "INFORMADO", folha: null, bloco: null, motivo: null, excluidoEm: null },
  { id: 32, valor: 20000, pixEm: "2027-02-14T08:00", situacao: "EXCLUIDO", folha: null, bloco: null, motivo: MOTIVO, excluidoEm: "2027-02-16" }
];
const FECHAMENTOS = { "2027-01": "2027-02-17" };
const ROTAS = ["/api/minhas-contribuicoes/", "/api/meu-dizimo-digital/", "/api/meus-dados/", "/api/minha-linha-do-tempo/", "/api/solicitacoes-edicao/", "/api/minha-transferencia/"];

function apiContribuicoes(opcoes = {}) {
  const tipo = opcoes.contribuicoes || "r37";
  const hoje = tipo === "antes" ? "2026-12-08" : "2027-02-22";
  const estado = { pedidos: [], digitais: tipo === "vazio" ? [] : DIGITAIS.map((d) => ({ ...d, motivo: d.motivo && opcoes.ataque ? `${d.motivo} ${ATAQUE}` : d.motivo })) };
  const lancamentos = tipo === "vazio" ? [] : LANCAMENTOS;
  const congregacao = opcoes.ataque ? `Vila ${ATAQUE}` : MARCIA.congregacao;
  const atende = (p) => ROTAS.some((r) => p.startsWith(r));
  function responder(metodo, u, corpo) {
    const p = u.pathname;
    estado.pedidos.push({ metodo, caminho: p, corpo });
    const mat = decodeURIComponent(p.slice(p.lastIndexOf("/") + 1));
    // o exigirTitular do servidor: a matrícula da rota é a da sessão (o 403 é o mesmo para quem existe e quem não existe)
    if (mat !== MARCIA.matricula) return { status: 403, corpo: { sucesso: false, mensagem: "Você só pode acessar os seus próprios dados." } };
    if (p.startsWith("/api/minhas-contribuicoes/")) {
      if (opcoes.contribuicoesFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
      if (metodo !== "GET") return { status: 405, corpo: { sucesso: false, mensagem: "Método não permitido." } };
      const r = regra.montar({ hoje, lancamentos, digitais: estado.digitais, fechamentos: FECHAMENTOS });
      return { corpo: { sucesso: true, congregacao, sexo: MARCIA.sexo, conta: CONTA, ...r } };
    }
    if (p.startsWith("/api/meu-dizimo-digital/")) {
      if (metodo !== "POST") return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
      const v = regraPix.validarInforme(corpo, hoje);
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const id = 40 + estado.digitais.length;
      estado.digitais.push({ id, valor: v.valor, pixEm: v.pixEm.slice(0, 16), situacao: "INFORMADO", folha: null, bloco: null, motivo: null, excluidoEm: null });
      return { status: 201, corpo: { sucesso: true, id, mensagem: `Informado à tesouraria de ${MARCIA.congregacao}. Ela escreve o recibo de papel e você recebe o número aqui.` } };
    }
    if (p.startsWith("/api/meus-dados/")) return { corpo: { dados: { nome: MARCIA.nome }, campos: [] } };
    if (p.startsWith("/api/minha-linha-do-tempo/")) return { corpo: { nome: MARCIA.nome, situacao: null, status: "ATIVO", congregacao: MARCIA.congregacao, dataAdmissao: null, vidaEspiritual: null, eventos: [] } };
    if (p.startsWith("/api/solicitacoes-edicao/")) return { corpo: [] };
    return { corpo: { congregacaoAtual: MARCIA.congregacao, pedidos: [], congregacoes: [] } };
  }
  return { estado, atende, responder };
}

module.exports = { apiContribuicoes, ATAQUE, MARCIA };
