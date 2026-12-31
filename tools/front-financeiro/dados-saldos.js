// dados-saldos.js — a API simulada do saldo de cada congregação na Geral (financeiro/saldo-congregacoes) e, na parte 7 D, dos saldos de abertura,
// para o navegador.js e as fotos do construído. Os dados são os do desenho aprovado, todos de mentira:
// - "r26" (quinta, 03/12/2026, r26-saldo-congregacoes): as 12 congregações da Área 2 do desenho (6 à vista e 6 numa linha), com o Pix, a espécie
//   entregue e a parte da Geral de cada repasse conferido (a decisão de 11/12/2026: uma linha por repasse, no lugar do relatório de novembro do
//   desenho; os valores do desenho, repartidos pelos repasses) de cada uma (sem o "Já era de Vila Nova": dali em diante é o saldo de abertura do r27; sem a conta de luz e a de água: a despesa
//   paga pela Geral é da parte 8);
// - "r27" (terça, 12/01/2027, r27-saldos-abertura, a congregação): Vila Nova com o saldo de abertura que vale (R$ 2.450,00) e o mês de janeiro.
// - "r339" (domingo, 31/01/2027; a issue #339): a Área 2 do r26 com as datas em janeiro, onde a Geral lança o saldo anterior no caixa (e o estorna).
// O extrato, a lista e os números saem da REGRA DE VERDADE (api/shared/finSaldos.js e finAbertura.js); o formato das respostas é o de
// api/shared/finSaldosDb.js. opcoes.ataque: um nome com HTML (a tela escapa). opcoes.departamentos (em reais, com sinal; issue #86): o livro dos
// departamentos e das secretarias, que também está na conta geral (o 1º número da Geral; negativo: eles devem à conta geral).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finSaldos.js"));
const abertura = require(path.join(__dirname, "..", "..", "api", "shared", "finAbertura.js"));

const centrosRegra = require(path.join(__dirname, "..", "..", "api", "shared", "finCentros.js"));
const { caixaDoExtrato } = require(path.join(__dirname, "..", "..", "api", "shared", "finDespesas.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
const pix = (dia, valor, n) => ({ dia, valor: c(valor), n });
const esp = (id, dia, valor, n, quem = "Rute Santos", ano = 2026) => ({ id, dia, valor: c(valor), recibo: `${ano}-${String(n).padStart(4, "0")}`, quem });
const parte = (id, dia, de, ate, n, valor) => ({ id, dia, de, ate, recibo: `2026-${String(n).padStart(4, "0")}`, parteGeral: c(valor), fixas: 0 });

// a Área 2 do desenho (r26): o livro de cada uma, a espécie com ela e o relatório atrasado
const AREA2 = [
  { id: 12, nome: "Vila Nova", comEla: c(410), atrasado: false, livro: {
    abertura: null,
    pix: [pix("2026-11-01", 1200, 6), pix("2026-11-09", 1100, 5), pix("2026-11-11", 1500, 7), pix("2026-11-19", 1320, 6), pix("2026-11-21", 1400, 5),
      pix("2026-11-30", 1260, 4), pix("2026-12-01", 500, 2), pix("2026-12-03", 500, 2)],
    entregas: [esp(1, "2026-11-10", 3400, 412), esp(2, "2026-11-20", 3100, 438), esp(3, "2026-11-30", 1110, 461)],
    partes: [parte(1, "2026-11-10", "2026-11-01", "2026-11-09", 412, 3420), parte(2, "2026-11-20", "2026-11-10", "2026-11-19", 438, 3552),
      parte(3, "2026-11-30", "2026-11-20", "2026-11-30", 461, 2190)] } },
  { id: 13, nome: "Cidade Jardim", comEla: 0, atrasado: false, livro: {
    abertura: null, pix: [pix("2026-11-01", 2000, 8), pix("2026-11-20", 5860, 20)], entregas: [esp(5, "2026-11-15", 3500, 430, "Marcos Lima")],
    partes: [parte(6, "2026-11-30", "2026-11-15", "2026-11-30", 452, 6020)] } },
  { id: 14, nome: "Bela Vista", comEla: c(380), atrasado: false, livro: {
    abertura: null, pix: [pix("2026-11-05", 1500, 6)], entregas: [esp(7, "2026-11-12", 3040, 420, "Sandra Melo")], partes: [parte(8, "2026-12-02", "2026-11-12", "2026-11-30", 455, 4860)] } },
  { id: 15, nome: "Jardim das Oliveiras", comEla: c(120), atrasado: false, livro: {
    abertura: null, pix: [pix("2026-11-03", 2000, 9)], entregas: [esp(9, "2026-11-18", 4000, 441, "Lídia Costa")], partes: [parte(10, "2026-12-01", "2026-11-18", "2026-11-30", 450, 2140)] } },
  { id: 16, nome: "Monte Sião", comEla: c(1150), atrasado: false, livro: {
    abertura: null, pix: [pix("2026-11-05", 900, 3), pix("2026-11-28", 300, 1)], entregas: [], partes: [] } },
  { id: 17, nome: "Boa Esperança", comEla: c(640), atrasado: true, livro: {
    abertura: null, pix: [pix("2026-12-01", 850, 3)], entregas: [esp(11, "2026-10-25", 7130, 390, "Ester Moura")], partes: [] } },
  // as outras 6 da área, em dia e sem espécie parada: "+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie parada"
  ...[["Getsêmani", "03", 3200, 11, "27", 800], ["Nova Canaã", "04", 4000, 14, "26", 850], ["Monte Moriá", "02", 2600, 9, "25", 620],
    ["Esmirna", "06", 3500, 12, "24", 778], ["Filadélfia", "05", 2700, 9, "23", 650], ["Siloé", "07", 2500, 8, "21", 500]]
    .map(([nome, diaPix, valor, n, diaRel, valorParte], i) => ({ id: 20 + i, nome, comEla: 0, atrasado: false, livro: {
      abertura: null, pix: [pix(`2026-11-${diaPix}`, valor, n)], entregas: [], partes: [parte(30 + i, `2026-11-${diaRel}`, "2026-11-01", `2026-11-${String(Number(diaRel) - 1).padStart(2, "0")}`, 470 + i, valorParte)] } }))
];
// a Área 1 (só para trocar de área no seletor): sem movimento
const AREA1 = [{ id: 1, nome: "Congregação Sede" }, { id: 2, nome: "Betel" }, { id: 3, nome: "Peniel" }]
  .map((x) => ({ ...x, comEla: 0, atrasado: false, livro: { abertura: null, pix: [], entregas: [], partes: [] } }));
const AREAS = [{ id: 1, nome: "Área 1", lista: AREA1 }, { id: 2, nome: "Área 2", lista: AREA2 }];

// o r27 (a congregação, janeiro de 2027): o saldo de abertura que vale é a 1ª linha
const ABERTURA_VILA = { situacao: "VALE", valor: c(2450), arquivo: "planilha-2026-vila-nova.pdf", lancadoEm: "2027-01-05", estornadoEm: null,
  devolvidoEm: null, motivo: null };
const VILA_R27 = { id: 12, nome: "Vila Nova", comEla: c(260), atrasado: false, livro: {
  abertura: { valor: c(2450), dia: abertura.DIA_DA_ABERTURA },
  pix: [pix("2027-01-02", 1100, 5), pix("2027-01-08", 1040, 4), pix("2027-01-11", 400, 2), pix("2027-01-12", 210, 1)],
  entregas: [esp(21, "2027-01-10", 2980, 7, "Rute Santos", 2027)], partes: [] } };

// "r38" (terça, 16/02/2027, r38-depois, a tesoureira de Vila Nova): o caixa tinha R$ 7.140,00 em 01/02; a reforma, os produtos e a luz saem dele e o
// aluguel, fixo, sai do repasse; a água espera a Geral
const VILA_R38 = { id: 12, nome: "Vila Nova", comEla: 0, atrasado: false, livro: {
  abertura: { valor: c(2450), dia: abertura.DIA_DA_ABERTURA }, pix: [pix("2027-01-10", 4690, 12)], entregas: [], partes: [],
  despesas: [{ id: 101, dia: "2027-02-03", valor: c(6940), tipo: "Manutenção", detalhe: "reforma do banheiro", quemPaga: "GERAL" },
    { id: 103, dia: "2027-02-10", valor: c(50), tipo: "Limpeza", detalhe: "produtos", quemPaga: "CONGREGACAO" },
    { id: 104, dia: "2027-02-12", valor: c(180), tipo: "Luz", detalhe: "conta de janeiro", quemPaga: "GERAL" }] } };
const FIXAS_R38 = [{ id: 102, dia: "2027-02-05", valor: c(900), tipo: "Aluguel", detalhe: "salão de fevereiro", quemPaga: "GERAL", mes: "2027-02-01" }];
// "r339": as mesmas congregações do r26, com os dias e os recibos em janeiro de 2027
const AREA2_JANEIRO = JSON.parse(JSON.stringify(AREA2).replace(/2026-1[0-2]-/g, "2027-01-").replace(/2026-0/g, "2027-0"));
const HOJE = { r26: "2026-12-03", r27: "2027-01-12", r38: "2027-02-16", r339: "2027-01-31" };

/** o "agora" de cada caso (em UTC; Brasília é 3 horas antes): o r26 às 10h40 de 03/12/2026, o r27 às 11h00 de 12/01/2027 */
const AGORA_SALDOS = { r26: "2026-12-03T13:40:00Z", r27: "2027-01-12T14:00:00Z", r38: "2027-02-16T14:00:00Z", r339: "2027-01-31T14:00:00Z" };

function apiSaldos(nivel, opcoes = {}) {
  const caso = opcoes.saldos || "r26";
  const hoje = HOJE[caso];
  const estado = { pedidos: [] };
  const nomeDe = (x) => (opcoes.ataque && x.id === 14 ? `Bela ${ATAQUE}` : x.nome);
  const todas = AREAS.flatMap((a) => (caso === "r339" && a.id === 2 ? AREA2_JANEIRO : a.lista).map((x) => ({ ...x, areaId: a.id, area: a.nome })));
  // opcoes.acerto (#159): novembro reaberto e fechado de novo em 02/12, com a folha de Vila Nova corrigida para menos: a parte da Geral caiu
  // R$ 60,00, que voltam ao saldo dela no acerto da reabertura. A folha era em espécie e já tinha ido à Geral: a espécie com ela fica em
  // − R$ 100,00, o que falta acertar (o M1 do portão)
  const ACERTO_VILA = { ...AREA2[0], comEla: -c(100), livro: { ...AREA2[0].livro, acertos: [{ id: 1, dia: "2026-12-02", mes: "2026-11", valor: c(60) }] } };
  // opcoes.fixa (#217): a Geral pagou o aluguel de Vila Nova (R$ 900,00) e ele saiu do 3º repasse, antes de dividir
  const FIXA_VILA = { ...AREA2[0], livro: { ...AREA2[0].livro, partes: AREA2[0].livro.partes.map((p, i) => (i === 2 ? { ...p, fixas: c(900), parteGeral: p.parteGeral - c(540) } : p)) } };
  const daCongregacao = (x) => (caso === "r27" && x.id === 12 ? VILA_R27 : caso === "r38" && x.id === 12 ? VILA_R38 : opcoes.acerto && x.id === 12 ? ACERTO_VILA : opcoes.fixa && x.id === 12 ? FIXA_VILA : x);
  const item = (x) => regra.itemDaLista({ id: x.id, nome: nomeDe(x), extrato: regra.extrato(livroDe(x)), comEla: daCongregacao(x).comEla, atrasado: x.atrasado });
  // #339: o que a Geral lançou à mão no caixa de cada uma (muda com o entrada e o estornar), como finSaldosDb.livros; opcoes.entradas: as de partida
  const entradas = (opcoes.entradas || []).map((x) => ({ estornado: false, arquivo: null, detalhe: "", ...x }));
  let proximo = 9000;
  const livroDe = (x) => ({ ...daCongregacao(x).livro, entradas: entradas.filter((m) => m.congregacao === x.id).map((m) => ({ ...m, estornavel: m.tipo === "ENTRADA" && !m.estornado })) });
  const centroDe = (x) => {
    const a = entradas.filter((m) => m.congregacao === x.id && m.categoria === "ANTERIOR" && !m.estornado).pop();
    return { id: 5000 + x.id, ativo: true, anterior: a ? { dia: a.dia, valor: a.valor } : null };
  };
  const seletor = (lista) => lista.map((x) => ({ id: x.id, nome: nomeDe(x), area: x.area }));
  function extrato(x) {
    const y = daCongregacao(x);
    const e = regra.extrato(livroDe(x));
    const ab = !["r26", "r339"].includes(caso) && x.id === 12 ? { ...ABERTURA_VILA, ...abertura.situacaoTexto(ABERTURA_VILA) } : null;
    return { id: x.id, nome: nomeDe(x), area: x.area, naGeral: e.saldo, comEla: y.comEla, abertura: ab,
      linhas: nivel === "geral" ? e.linhas : e.linhas.map((l) => (l.movimento ? { ...l, movimento: { ...l.movimento, estornavel: false, arquivo: null } } : l)),
      ...(nivel === "geral" ? { centro: centroDe(x) } : {}) };
  }
  // a tela da própria congregação (o comDespesas de finSaldosDb.js)
  function despesas(x) {
    const livro = livroDe(x);
    const mes = `${hoje.slice(0, 7)}-01`;
    return { mes, caixa: caixaDoExtrato(regra.extrato(livro)), ...regra.despesasNoMes(livro, caso === "r38" ? FIXAS_R38 : [], mes),
      esperando: caso === "r38" ? { n: 1, valor: c(64.2), tipo: "Água" } : { n: 0, valor: 0, tipo: null } };
  }
  const minhas = nivel === "local" ? todas.filter((x) => x.id === 12) : nivel === "area" ? todas.filter((x) => x.areaId === 2) : todas;

  // lançar e estornar (#339), com a regra de verdade: só a Geral
  function gravar(acao, corpo) {
    if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança no caixa da congregação é a Tesouraria Geral." } };
    const recusa = (status, mensagem) => ({ status, corpo: { sucesso: false, mensagem } });
    const novo = (x) => { entradas.push({ id: proximo++, estornado: false, arquivo: null, categoria: null, ...x }); return entradas[entradas.length - 1].id; };
    if (acao === "entrada") {
      const v = centrosRegra.validarEntradaDaCongregacao(corpo, { hoje, centros: new Map(todas.map((x) => [5000 + x.id, { id: 5000 + x.id, tipo: "CONGREGACAO", ativo: true }])) });
      if (!v.ok) return recusa(422, v.mensagem);
      const l = centrosRegra.linhaDoLivro({ tipo: "ENTRADA", categoria: v.categoria, descricao: v.descricao }), x = todas.find((y) => 5000 + y.id === v.centro);
      const id = novo({ congregacao: x.id, tipo: "ENTRADA", categoria: v.categoria, dia: v.dia, titulo: l.titulo, detalhe: l.sub, valor: v.valor, arquivo: corpo.comprovante ? corpo.comprovante.nome : null });
      return { status: 201, corpo: { sucesso: true, id, mensagem: `Entrada lançada no caixa de ${nomeDe(x)}.` } };
    }
    const m = entradas.find((x) => x.id === corpo.movimento);
    const v = centrosRegra.validarEstorno(corpo, { movimento: m ? { tipo: m.tipo, valor: m.valor, estornado: m.estornado } : null });
    if (v.naoExiste) return recusa(404, "Registro não encontrado.");
    if (!v.ok) return recusa(v.conflito ? 409 : 422, v.mensagem);
    m.estornado = true;
    const l = centrosRegra.linhaDoLivro({ tipo: "ESTORNO", categoria: null, descricao: v.motivo });
    const id = novo({ congregacao: m.congregacao, tipo: "ESTORNO", dia: hoje, titulo: l.titulo, detalhe: l.sub, valor: v.valor });
    return { status: 201, corpo: { sucesso: true, id, mensagem: `Estornado no caixa de ${nomeDe(todas.find((y) => y.id === m.congregacao))}, com o motivo.` } };
  }

  function responder(metodo, u, corpo) {
    const RAIZ = "/api/financeiro/saldo-congregacoes";
    if (u.pathname !== RAIZ && !u.pathname.startsWith(`${RAIZ}/`)) return null;
    const acao = u.pathname.slice(RAIZ.length + 1);
    estado.pedidos.push({ metodo, busca: Object.fromEntries(u.searchParams.entries()) });
    if (metodo === "POST" && (acao === "entrada" || acao === "estornar")) return gravar(acao, corpo);
    if (metodo === "GET" && acao === "comprovante-movimento" && nivel === "geral") return { corpo: { sucesso: true, url: "about:blank", tipo: "image/jpeg" } };
    if (metodo !== "GET" || acao) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    if (opcoes.saldosFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    const q = u.searchParams;
    if (q.get("congregacao")) {
      const x = minhas.find((y) => String(y.id) === q.get("congregacao"));
      if (!x) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
      return { corpo: { sucesso: true, hoje, congregacao: extrato(x) } };
    }
    if (nivel === "local") return { corpo: { sucesso: true, hoje, congregacao: { ...extrato(minhas[0]), despesas: despesas(minhas[0]) }, nivel: "local" } };
    if (nivel === "area") {
      const lista = regra.ordenarLista(minhas.map(item));
      const quantas = `As ${minhas.length}`;
      return { corpo: { sucesso: true, nivel: "area", hoje, quantas, numeros: regra.numerosDaArea(lista, quantas), lista, congregacoes: seletor(minhas) } };
    }
    const area = AREAS.find((a) => String(a.id) === q.get("area")) || AREAS[1];
    const lista = regra.ordenarLista(todas.filter((x) => x.areaId === area.id).map(item));
    const dosDepartamentos = c(opcoes.departamentos || 0);
    return { corpo: { sucesso: true, nivel: "geral", hoje, numeros: regra.numerosDaGeral({ dasCongregacoes: c(112870) + entradas.reduce((t, x) => t + x.valor, 0), nCongregacoes: 48, daGeral: c(73670), dosDepartamentos }),
      areas: AREAS.map((a) => ({ id: a.id, nome: a.nome, quantas: a.lista.length })), area: area.id, lista, congregacoes: seletor(todas) } };
  }
  return { estado, responder };
}

module.exports = { apiSaldos, AGORA_SALDOS };
