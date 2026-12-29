// dados-graficos.js — a API simulada de "MONTE O SEU GRÁFICO" (parte 12, issue #128; tela da rodada 20, "r20-relatorios", opção 3; financeiro/graficos)
// para o navegador.js (prova-graficos.js) e as fotos do construído. Tudo de mentira, com os números do desenho aprovado (R20_IND e R20_FORMA): a
// Igreja toda em 3 áreas de 12 congregações, a Área 2 (as 12 dela) e Vila Nova; o mês de saída é outubro de 2026. Os valores de cada mês saem do
// total do desenho, repartido entre as congregações. Guardar e apagar usam a REGRA DE VERDADE do servidor (api/shared/finGraficos.js: o nome, a
// montagem, até 8, o nome repetido). O formato da resposta é o da rota FinGraficos.
// opcoes.graficosFalha: a falha do servidor; opcoes.graficosVazio: nenhum repasse aceito; opcoes.ataque: um nome com HTML (a tela escapa);
// opcoes.graficosCheio: a pessoa já tem 8 guardados.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finGraficos.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const RAIZ = "/api/financeiro/graficos";
const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão para isso. Fale com quem administra as Permissões." } };
const NAO_EXISTE = { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
const PADRAO_ATE = "2026-10-01";

// as formas do desenho (R20_FORMA): o fator de cada um dos 13 meses até o mês escolhido
const FORMA = { sobe: [0.933, 0.936, 1.114, 0.951, 0.913, 0.946, 0.962, 0.973, 0.982, 0.956, 0.986, 0.992, 1], cai: [1.354, 1.318, 1.534, 1.299, 1.255, 1.255, 1.209, 1.177, 1.160, 1.109, 1.087, 1.051, 1],
  lenta: [0.935, 0.935, 0.956, 0.964, 0.964, 0.979, 0.979, 0.987, 0.987, 0.987, 0.995, 0.995, 1] };
// os totais do último mês de cada nível (R20_IND, em reais) e a forma
const TOTAIS = {
  geral: { tesouro: [278568, "sobe"], presidente: [125355.6, "sobe"], convencao: [60356.4, "sobe"], retido: [41200, "cai"], arrecadado: [812400, "sobe"], chegou: [771200, "sobe"],
    despesas: [38600, "lenta"], dizimos: [788000, "sobe"], ofertas: [24400, "sobe"] },
  area: { arrecadado: [168900, "sobe"], chegou: [162000, "sobe"], retido: [6900, "cai"], despesas: [9400, "lenta"], dizimos: [162400, "sobe"], ofertas: [6500, "sobe"] },
  local: { arrecadado: [17780, "sobe"], chegou: [15780, "sobe"], retido: [2000, "cai"], despesas: [1250, "lenta"], dizimos: [17290, "sobe"], ofertas: [490, "sobe"] }
};
const NOMES_AREA2 = ["Vila Nova", "Boa Esperança", "Bela Vista", "Cidade Nova", "Monte Sião", "Jardim das Flores", "Nova Canaã", "Betel", "Sião", "Getsêmani", "Filadélfia", "Shalom"];
const congregacoes = (area, nomes, base) => nomes.map((nome, i) => ({ id: base + i, nome, area }));
const AREA2 = congregacoes("Área 2", NOMES_AREA2, 1);
const AREA1 = congregacoes("Área 1", ["Central", "Marambaia", "Pedreira", "Sacramenta", "Telégrafo", "Umarizal", "Cremação", "Guamá", "Jurunas", "Condor", "Batista Campos", "Reduto"], 101);
const AREA5 = congregacoes("Área 5", ["Ananindeua", "Coqueiro", "Icuí", "Águas Lindas", "Guajará", "Jaderlândia", "Atalaia", "Maguari", "Curuçambá", "Distrito", "Aurá", "Levilândia"], 201);
const ESCOPO = { geral: [...AREA1, ...AREA2, ...AREA5], area: AREA2, local: AREA2.slice(0, 1) };
const ROTULO = { geral: "Igreja toda", area: "Área 2", local: "Vila Nova" };
// a parte de cada congregação no total (a 1ª de cada área é a maior); na Igreja toda, a Área 1 pesa mais
const PESOS = (lista) => {
  const brutos = lista.map((c, i) => (c.area === "Área 1" ? 1.5 : c.area === "Área 5" ? 0.6 : 1) * (i % 12 === 0 ? 3 : 1 + ((i * 7) % 5) / 4));
  const s = brutos.reduce((a, x) => a + x, 0);
  return brutos.map((x) => x / s);
};
const janela = (ate) => regra.janela(ate);

function linhas(nivel, ate) {
  const lista = ESCOPO[nivel], pesos = PESOS(lista), meses = janela(ate), totais = TOTAIS[nivel], r = [];
  meses.forEach((mes, j) => {
    const porCongregacao = lista.map((c) => ({ congregacaoId: c.id, mes }));
    for (const [chave, [ultimo, forma]] of Object.entries(totais)) {
      const total = Math.round(ultimo * FORMA[forma][j] * 100);
      let resto = total;
      porCongregacao.forEach((l, i) => { const v = i === lista.length - 1 ? resto : Math.round(total * pesos[i]); l[chave] = v; resto -= v; });
    }
    r.push(...porCongregacao);
  });
  return r;
}

const GUARDADOS = {
  geral: [["Os 60% da Geral", { numeros: ["tesouro", "presidente", "convencao"], jeito: "barras", periodo: "ano", por: "total" }],
    ["Retido por área", { numeros: ["retido"], jeito: "barras", periodo: "ano", por: "area" }],
    ["Arrecadado × chegou", { numeros: ["arrecadado", "chegou"], jeito: "linhas", periodo: "ano", por: "total" }]],
  area: [["Retido por congregação", { numeros: ["retido"], jeito: "barras", periodo: "6meses", por: "congregacao" }],
    ["Despesas da área", { numeros: ["despesas"], jeito: "faixas", periodo: "ano", por: "total" }]],
  local: [["O meu mês", { numeros: ["arrecadado", "chegou", "despesas"], jeito: "barras", periodo: "mes", por: "total" }],
    ["Retido × entregue", { numeros: ["retido", "chegou"], jeito: "linhas", periodo: "ano", por: "total" }]]
};

function apiGraficos(perfil, opcoes = {}) {
  const nivel = perfil === "geral" || perfil === "conselho" || perfil === "localConselho" ? "geral" : perfil === "area" ? "area" : perfil === "local" ? "local" : null;
  const estado = { pedidos: [], guardados: [] };
  let proximo = 1;
  if (nivel) {
    const base = opcoes.graficosCheio ? Array.from({ length: 8 }, (_, i) => [`Gráfico ${i + 1}`, GUARDADOS[nivel][0][1]]) : GUARDADOS[nivel];
    estado.guardados = base.map(([nome, montagem]) => ({ id: proximo++, nome, montagem }));
    if (opcoes.ataque) estado.guardados.push({ id: proximo++, nome: ATAQUE, montagem: GUARDADOS[nivel][0][1] });
  }

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ && !p.startsWith(`${RAIZ}/`)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (opcoes.graficosFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    if (!nivel) return NEGADO;
    const acao = p.slice(RAIZ.length + 1);
    if (metodo === "GET" && p === RAIZ) {
      const pedido = q.get("ate");
      const ate = pedido ? regra.mesPedido(pedido, "2026-12-08") : PADRAO_ATE;
      if (!ate) return { status: 422, corpo: { sucesso: false, mensagem: "Mês inválido." } };
      let cs = ESCOPO[nivel];
      if (opcoes.ataque) cs = cs.map((c, i) => (i === 1 ? { ...c, nome: ATAQUE } : c));
      return { corpo: { sucesso: true, nivel, rotulo: ROTULO[nivel], ate, meses: janela(ate), numeros: regra.numerosDo(nivel), padrao: regra.PADRAO[nivel], por: regra.POR[nivel],
        congregacoes: cs, linhas: opcoes.graficosVazio ? [] : linhas(nivel, ate), guardados: estado.guardados, maxGuardados: regra.MAX_GUARDADOS } };
    }
    if (metodo === "POST" && acao === "guardar") {
      const nome = regra.lerNome(corpo && corpo.nome);
      if (!nome) return { status: 422, corpo: { sucesso: false, mensagem: `Dê um nome ao gráfico (até ${regra.MAX_NOME} letras).` } };
      const m = regra.lerMontagem(corpo && corpo.montagem, nivel);
      if (!m.ok) return { status: 422, corpo: { sucesso: false, mensagem: m.mensagem } };
      if (estado.guardados.length >= regra.MAX_GUARDADOS) return { status: 422, corpo: { sucesso: false, mensagem: `Você já tem ${regra.MAX_GUARDADOS} gráficos guardados: apague um antes de guardar outro.` } };
      if (estado.guardados.some((g) => g.nome === nome)) return { status: 422, corpo: { sucesso: false, mensagem: `Você já tem um gráfico chamado "${nome}". Dê outro nome.` } };
      const guardado = { id: proximo++, nome, montagem: m.montagem };
      estado.guardados = [...estado.guardados, guardado];
      return { status: 201, corpo: { sucesso: true, guardado, guardados: estado.guardados, mensagem: `"${nome}" está em Meus gráficos.` } };
    }
    if (metodo === "POST" && acao === "apagar") {
      const id = Number(corpo && corpo.id);
      if (!estado.guardados.some((g) => g.id === id)) return NAO_EXISTE;
      estado.guardados = estado.guardados.filter((g) => g.id !== id);
      return { corpo: { sucesso: true, guardados: estado.guardados, mensagem: "O gráfico saiu de Meus gráficos." } };
    }
    return { status: 405, corpo: { sucesso: false, mensagem: "Método não permitido." } };
  }
  return { estado, responder };
}

module.exports = { apiGraficos, ATAQUE, TOTAIS, ESCOPO };
