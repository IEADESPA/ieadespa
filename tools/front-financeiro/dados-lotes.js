// dados-lotes.js — a API simulada do lote da gráfica (#155: financeiro/blocos/lotes, lote e chegada), para o navegador.js e as fotos do construído.
// Os dados são os do desenho aprovado, todos de mentira: o caso real da r28 (o lote 2026 pedido da 60.001 à 70.000; a gráfica fez da 60.001 à 65.000 e
// da 70.001 à 75.000) e o cadastro da r27 (o lote 2027, 200 blocos a partir da 80.001). As recusas e os textos saem da REGRA DE VERDADE
// (api/shared/finBlocos.js: blocosDoLote, faixasDaChegada, textoDasFaixas); o formato das respostas é o de api/shared/finBlocosDb.js.
// Os casos (opcoes.lote): sem nada, o lote 2026 esperando a gráfica; "chegou", o lote 2026 depois da chegada com os pulados; "metade", o lote 2026
// com a 1ª remessa (60.001 a 65.000), um bloco entregue e uma chegada desfeita antes, na trilha (o I3 e o m8 da reconferência). Como no servidor
// (LINHA_DO_LOTE): "criados" são os blocos que chegaram; "esperando", os que existem e ainda não chegaram. O desfazer da chegada (decisão dele de
// 11/12/2026) volta o lote a esperar a gráfica; com opcoes.recusarDesfazer, o servidor recusa (um bloco do lote já tem folha registrada).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finBlocos.js"));

const POR = 50;
const blocoDe = (f) => Math.floor((f - 1) / POR);
const milhar = (n) => Number(n).toLocaleString("pt-BR");

function apiLotes(nivel, opcoes) {
  const L2025 = { id: 6, serie: 2025, primeiraFolha: 50001, ultimaFolha: 60000, pedidos: 200, criados: 200, esperando: 0, pulados: 0, jaEstavam: 0, entregues: 186, menorFolha: 50001,
    maiorFolha: 60000, chegadas: 1, cadastro: "2025-01-09" };
  const CADASTRO = { tipo: "cadastro", quantidade: 200, quando: "2026-01-10T12:05:00.000Z", por: "João da Silva", faixas: null };
  const estado = {
    lotes: [{ id: 7, serie: 2026, primeiraFolha: 60001, ultimaFolha: 70000, pedidos: 200, criados: 0, esperando: 200, pulados: 0, jaEstavam: 0, entregues: 0, menorFolha: 60001,
      maiorFolha: 70000, chegadas: 0, cadastro: "2026-01-10" }, L2025],
    ilhas: { 7: [{ primeiraFolha: 60001, ultimaFolha: 70000, chegou: false }], 6: [{ primeiraFolha: 50001, ultimaFolha: 60000, chegou: true }] },
    trilha: { 7: [CADASTRO], 6: [{ ...CADASTRO, quando: "2025-01-09T12:00:00.000Z" }, { tipo: "chegada", quantidade: 200, quando: "2025-02-03T13:00:00.000Z", por: "João da Silva", faixas: null }] },
    cadastros: [], chegadas: [], desfeitas: []
  };

  // a chegada por faixas (a mesma conta de chegadaPorFaixas, sem banco): os blocos das faixas chegam, somados aos que já tinham chegado (a 2ª
  // remessa, a nota (2) da r28); os que esperavam e não vieram somem
  function chegar(lote, faixas, data) {
    const ilhas = [...estado.ilhas[lote.id].filter((i) => i.chegou), ...faixas.map((f) => ({ primeiraFolha: f.primeiraFolha, ultimaFolha: f.ultimaFolha, chegou: true }))]
      .sort((a, b) => a.primeiraFolha - b.primeiraFolha);
    const novos = faixas.reduce((s, f) => s + (f.ultimaFolha - f.primeiraFolha + 1) / POR, 0);
    const noPedido = ilhas.reduce((s, f) => s + Math.max(0, (Math.min(f.ultimaFolha, lote.ultimaFolha) - Math.max(f.primeiraFolha, lote.primeiraFolha) + 1) / POR), 0);
    Object.assign(lote, { criados: lote.criados + novos, esperando: 0, pulados: lote.pedidos - noPedido, menorFolha: Math.min(...ilhas.map((f) => f.primeiraFolha)),
      maiorFolha: Math.max(...ilhas.map((f) => f.ultimaFolha)), chegadas: lote.chegadas + 1 });
    estado.ilhas[lote.id] = ilhas;
    estado.trilha[lote.id] = [...estado.trilha[lote.id], { tipo: "chegada", quantidade: novos, quando: `${data}T13:20:00.000Z`, por: "João da Silva", faixas: regra.textoDasFaixas(faixas) }];
    return { criados: novos, pulados: lote.pedidos - noPedido };
  }
  if (opcoes.lote === "chegou") chegar(estado.lotes[0], [{ primeiraFolha: 60001, ultimaFolha: 65000 }, { primeiraFolha: 70001, ultimaFolha: 75000 }], "2026-02-05");
  if (opcoes.lote === "metade") {
    estado.trilha[7].push({ tipo: "desfeita", quantidade: 200, quando: "2026-02-04T13:00:00.000Z", por: "João da Silva", faixas: "60.001 a 70.000" });
    chegar(estado.lotes[0], [{ primeiraFolha: 60001, ultimaFolha: 65000 }], "2026-02-05");
    estado.lotes[0].entregues = 1;
  }

  const proximaFolha = () => Math.max(...estado.lotes.map((l) => Math.max(l.ultimaFolha, l.maiorFolha))) + 1;
  // as pontas de cada trecho que chegou (os dois primeiros e os dois últimos blocos), todos na Tesouraria Geral
  function borda(id) {
    const numeros = new Set();
    for (const i of estado.ilhas[id].filter((x) => x.chegou)) {
      const a = blocoDe(i.primeiraFolha), b = blocoDe(i.ultimaFolha);
      [a, a + 1, b - 1, b].filter((n) => n >= a && n <= b).forEach((n) => numeros.add(n));
    }
    return [...numeros].sort((x, y) => x - y).map((n) => ({ numero: n, primeiraFolha: n * POR + 1, ultimaFolha: n * POR + POR, situacao: "na-geral", congregacao: null }));
  }

  function responder(metodo, u, corpo) {
    const p = u.pathname;
    if (!["/api/financeiro/blocos/lotes", "/api/financeiro/blocos/lote", "/api/financeiro/blocos/chegada", "/api/financeiro/blocos/desfazer-chegada"].includes(p)) return null;
    // só a Tesouraria Geral (a área e a congregação recebem o 403 antes de tudo, como no servidor)
    if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Acesso negado." } };
    if (p.endsWith("/lotes") && metodo === "GET") {
      const id = u.searchParams.get("id");
      if (!id) return { corpo: { sucesso: true, lotes: estado.lotes, proximaFolha: proximaFolha() } };
      const lote = estado.lotes.find((l) => String(l.id) === id);
      if (!lote) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      return { corpo: { sucesso: true, lote, proximaFolha: proximaFolha(), ilhas: estado.ilhas[lote.id] || [], borda: borda(lote.id), jaEstavam: [], trilha: estado.trilha[lote.id] || [] } };
    }
    if (p.endsWith("/lote") && metodo === "POST") {
      estado.cadastros.push(corpo);
      const v = regra.blocosDoLote(corpo || {});
      if (v.erro) return { status: 422, corpo: { sucesso: false, mensagem: v.erro } };
      const { lote, blocos } = v;
      const id = 8 + estado.cadastros.length;
      estado.lotes.unshift({ id, serie: lote.serie, primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha, pedidos: blocos.length, criados: 0,
        esperando: blocos.length, pulados: 0, jaEstavam: 0, entregues: 0, menorFolha: lote.primeiraFolha, maiorFolha: lote.ultimaFolha, chegadas: 0, cadastro: "2026-12-15" });
      estado.ilhas[id] = [{ primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha, chegou: false }];
      estado.trilha[id] = [{ ...CADASTRO, quantidade: blocos.length, quando: "2026-12-15T12:41:00.000Z" }];
      return { corpo: { sucesso: true, loteId: id, blocos: blocos.length, mensagem: `Lote da série ${lote.serie} cadastrado: ${milhar(blocos.length)} blocos, folhas ${milhar(lote.primeiraFolha)} a ${milhar(lote.ultimaFolha)}.` } };
    }
    if (p.endsWith("/chegada") && metodo === "POST") {
      estado.chegadas.push(corpo);
      const lote = estado.lotes.find((l) => l.id === (corpo && corpo.loteId));
      if (!lote) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      const v = regra.faixasDaChegada(corpo.faixas);
      if (v.erro) return { status: 422, corpo: { sucesso: false, mensagem: v.erro } };
      // a trava do pedido, a mesma regra do servidor (com o que o lote já recebeu)
      const trava = regra.travaDoPedido({ pedido: { primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha }, faixas: v.faixas, blocos: v.blocos,
        chegaram: lote.criados, chegaramNoPedido: lote.pedidos - lote.pulados - lote.esperando });
      if (trava) return { status: 422, corpo: { sucesso: false, mensagem: trava } };
      const r = chegar(lote, v.faixas, corpo.data);
      const pul = r.pulados ? ` ${r.pulados === 1 ? "1 bloco do pedido foi pulado: não foi criado." : `${milhar(r.pulados)} blocos do pedido foram pulados: não foram criados.`}` : "";
      return { corpo: { sucesso: true, blocos: r.criados, pulados: r.pulados, mensagem: `Chegaram ${milhar(r.criados)} blocos da gráfica.${pul}` } };
    }
    if (p.endsWith("/desfazer-chegada") && metodo === "POST") {
      estado.desfeitas.push(corpo);
      const lote = estado.lotes.find((l) => l.id === (corpo && corpo.loteId));
      if (!lote) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      const usado = "a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada.";
      if (opcoes.recusarDesfazer) return { status: 422, corpo: { sucesso: false, mensagem: `O bloco ${milhar(blocoDe(lote.menorFolha))} já tem folha registrada: ${usado}` } };
      if (!lote.chegadas && !lote.criados) return { status: 422, corpo: { sucesso: false, mensagem: "A chegada deste lote ainda não foi marcada: não há o que desfazer." } };
      const chegaram = lote.criados;
      Object.assign(lote, { criados: 0, esperando: lote.pedidos, pulados: 0, menorFolha: lote.primeiraFolha, maiorFolha: lote.ultimaFolha, chegadas: 0 });
      estado.ilhas[lote.id] = [{ primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha, chegou: false }];
      // a trilha perde as chegadas e ganha a chegada desfeita, com as faixas que saíram (o m8 da reconferência)
      const saiu = estado.trilha[lote.id].filter((x) => x.tipo === "chegada");
      estado.trilha[lote.id] = [...estado.trilha[lote.id].filter((x) => x.tipo !== "chegada"), { tipo: "desfeita", quantidade: chegaram, quando: "2026-12-15T12:45:00.000Z",
        por: "João da Silva", faixas: saiu.map((x) => x.faixas).filter(Boolean).join("; ") || null }];
      return { corpo: { sucesso: true, blocos: lote.pedidos, mensagem: `Chegada desfeita: os ${milhar(lote.pedidos)} blocos do lote ${lote.serie} voltaram a esperar a gráfica.` } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
  }
  return { estado, responder };
}

module.exports = { apiLotes };
