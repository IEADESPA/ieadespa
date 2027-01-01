// dados-tesouro.js — a API simulada do TESOURO (parte 9, issue #126; tela da rodada 21, "r21-tesouro", opção 1; financeiro/tesouro: o painel, o livro,
// a entrada (#339), a saída, o estorno e o comprovante) para o navegador.js (prova-tesouro.js) e as fotos do construído. Tudo de mentira, os números do desenho
// aprovado (sexta, 20/11/2026, 16h40): o rateio R-2026-0412 de hoje (os 60% dos 8 repasses conferidos hoje, R$ 17.454,00, divididos pela regra de
// verdade de api/shared/finRateio.js), o R-2026-0398 de 12/11, as duas saídas de hoje do Tesouro Geral (R$ 1.280,00) e os saldos do desenho
// (R$ 295.616,74 nos 3 centros). Os textos e as recusas saem da REGRA DE VERDADE (api/shared/finTesouro.js e finCentros.js); o formato das
// respostas é o de api/shared/finTesouroDb.js e finCentrosDb.js (o conjunto "tesouro"). Lançar e estornar mudam o estado da página. Só a Geral e o
// Conselho Fiscal veem; só a Geral lança (os outros: 403, como a rota FinTesouro). opcoes.tesouroSemRateio: nenhum rateio hoje; opcoes.tesouroFalha:
// a falha do servidor; opcoes.tesouroJaneiro: o começo do sistema (sexta, 15/01/2027), o saldo anterior já lançado e as primeiras entradas (#339); opcoes.ataque: uma descrição com HTML (a tela escapa); opcoes.tesouroMuitas: 52 saídas hoje (o painel mostra as 50 mais novas).
"use strict";
const path = require("path");
const API = path.join(__dirname, "..", "..", "api", "shared");
const tesouro = require(path.join(API, "finTesouro.js"));
const centrosRegra = require(path.join(API, "finCentros.js"));
const rateio = require(path.join(API, "finRateio.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
const AGORA_TESOURO = "2026-11-20T19:40:00Z";   // sexta, 20/11/2026, 16h40 em Brasília (o exemplo do desenho)
const AGORA_TESOURO_JANEIRO = "2027-01-15T19:40:00Z";   // opcoes.tesouroJaneiro
const POR_PAGINA = 40;
const NAS_SAIDAS = 50;
const IDS = { GERAL_PRESIDENTE: 901, GERAL_TESOURO: 902, GERAL_CONVENCAO: 903 };
// os saldos do desenho (o "Cada centro de custo" do r21-tesouro)
const SALDO_DO_DESENHO = { 901: c(58430.12), 902: c(216112.40), 903: c(21074.22) };
// os 60% dos 8 repasses conferidos hoje, com o período de cada um (os mesmos de dados-rateio.js), e os 3 do rateio de 12/11 (R$ 25.670,00: com os
// de hoje, a Convenção do desenho em novembro, o fundo R$ 4.312,40 e o dízimo do pastor R$ 1.293,72). O rateio é por repasse (ele, 10/12/2026).
const DE_HOJE = [["Cidade Jardim", 2160, "16 a 19/11"], ["Jardim das Oliveiras", 990, "01 a 19/11"], ["Congregação Sede", 5916, "15 a 20/11"],
  ["Bela Vista", 2370, "01 a 19/11"], ["Betel", 1440, "01 a 20/11"], ["Peniel", 990, "09 a 20/11"], ["Vila Nova", 3000, "11 a 20/11"], ["Canaã", 588, "16 a 20/11"]];
const DE_12_11 = [["Vila Nova", 9994, "01 a 10/11"], ["Peniel", 6080, "01 a 08/11"], ["Cidade Jardim", 9596, "01 a 10/11"]];

function apiTesouro(perfil, opcoes = {}) {
  const janeiro = !!opcoes.tesouroJaneiro, HOJE = janeiro ? "2027-01-15" : "2026-11-20", MES = `${HOJE.slice(0, 7)}-01`;
  const estado = { pedidos: [] };
  const centros = new Map(Object.entries(IDS).map(([codigo, id]) => [id, { id, tipo: "GERAL", codigo, ativo: true, nome: tesouro.nomeDoCentro({ codigo }).nome }]));
  let proximo = 7000;
  const mov = (centro, dia, tipo, valor, extra = {}) => ({ id: proximo++, centro, dia, tipo, valor, descricao: null, arquivo: null, estornoDe: null, rateio: null, ...extra });
  const movimentos = [];
  // as linhas de um rateio: uma por parte de cada repasse (o fundo e o dízimo do pastor são duas linhas na Convenção), como finRateioDb
  function ratear(numero, dia, lista) {
    for (const [cong, reais, periodo] of lista) {
      const d = rateio.dividir(c(reais));
      for (const m of rateio.movimentosDaDivisao(d)) {
        movimentos.push(mov(IDS[m.centro], dia, "RATEIO", m.valor, { rateio: numero, parte: m.parte,
          descricao: rateio.descricaoDoMovimento({ parte: m.parte, numero, congregacao: cong, periodo }) }));
      }
    }
  }
  if (janeiro) {
    for (const [id, reais] of [[901, 8420], [902, 12000], [903, 3150]]) movimentos.push(mov(id, "2027-01-04", "ENTRADA", c(reais), { categoria: "ANTERIOR", arquivo: "cct-extrato-dezembro.pdf" }));
    movimentos.push(mov(902, "2027-01-08", "ENTRADA", c(85), { categoria: "OUTRA", descricao: "devolução da conta de energia" }));
    ratear(rateio.numeroDoRateio(2027, 1), "2027-01-12", [["Vila Nova", 1980, "01 a 11/01"], ["Peniel", 1140, "01 a 10/01"]]);
    movimentos.push(mov(902, "2027-01-13", "SAIDA", -c(312.4), { descricao: "Internet da Sede administrativa", arquivo: "cct-internet.jpg" }));
  } else novembro();
  function novembro() {
    ratear(rateio.numeroDoRateio(2026, 398), "2026-11-12", DE_12_11);
    if (!opcoes.tesouroSemRateio) ratear(rateio.numeroDoRateio(2026, 412), HOJE, DE_HOJE);
    // as saídas de hoje (o desenho: a energia, a mais nova, e o material de escritório, do Tesouro Geral)
    movimentos.push(mov(902, HOJE, "SAIDA", -c(500), { descricao: "Material de escritório", arquivo: "cct-material.jpg" }));
    movimentos.push(mov(902, HOJE, "SAIDA", -c(780), { descricao: opcoes.ataque ? `Energia ${ATAQUE}` : "Energia da Sede administrativa", arquivo: "cct-energia.jpg" }));
    if (opcoes.tesouroMuitas) for (let i = 0; i < 50; i++) movimentos.push(mov(901, HOJE, "SAIDA", -c(1 + i), { descricao: `tarifa ${i + 1}`, arquivo: "cct-tarifa.jpg" }));
    // o saldo anterior (#339): o que falta para os saldos do desenho (a 1ª linha do livro, em 01/11)
    for (const id of Object.values(IDS)) {
      const resto = movimentos.filter((m) => m.centro === id).reduce((t, m) => t + m.valor, 0);
      movimentos.unshift(mov(id, "2026-11-01", "ENTRADA", SALDO_DO_DESENHO[id] - resto, { categoria: "ANTERIOR" }));
    }
  }

  const estornado = (m) => movimentos.some((x) => x.tipo === "ESTORNO" && x.estornoDe === m.id);
  const doCentro = (id) => movimentos.filter((m) => m.centro === id).sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.id - b.id));
  const saldoDe = (id) => doCentro(id).reduce((t, m) => t + m.valor, 0);
  const soma = (lista) => lista.reduce((t, m) => t + m.valor, 0);

  // como finTesouroDb.painel: os 3 números, o rateio de hoje (as linhas que valem), as 50 saídas mais novas de hoje e a Convenção (hoje e no mês)
  function painel() {
    const doRateio = (filtro) => movimentos.filter((m) => m.tipo === "RATEIO" && filtro(m));
    const parte = (lista, p) => soma(lista.filter((m) => m.parte === p));
    const hojeR = doRateio((m) => m.dia === HOJE), mesR = doRateio((m) => m.dia.startsWith(MES.slice(0, 7)));
    const hojeD = { presidente: parte(hojeR, "PRESIDENTE"), tesouro: parte(hojeR, "TESOURO"), fundo: parte(hojeR, "FUNDO"), dizimoPastor: parte(hojeR, "DIZIMO_PASTOR") };
    const total = { parteGeral: hojeD.presidente + hojeD.dizimoPastor + hojeD.tesouro + hojeD.fundo, ...hojeD, convencao: hojeD.fundo + hojeD.dizimoPastor };
    const parteDeHoje = { GERAL_PRESIDENTE: hojeD.presidente, GERAL_TESOURO: hojeD.tesouro, GERAL_CONVENCAO: total.convencao };
    const lista = [...centros.values()].map((x) => ({ id: x.id, codigo: x.codigo, ativo: x.ativo, nome: x.nome,
      sub: x.codigo === "GERAL_CONVENCAO" ? tesouro.subDaConvencao({ fundo: hojeD.fundo, dizimoPastor: hojeD.dizimoPastor }) : tesouro.nomeDoCentro(x).sub,
      saldo: saldoDe(x.id), hoje: parteDeHoje[x.codigo] || 0 }));
    const saidasHoje = movimentos.filter((m) => m.tipo === "SAIDA" && m.dia === HOJE).sort((a, b) => b.id - a.id);
    const valem = saidasHoje.filter((m) => !estornado(m));
    const repasses = hojeR.length ? DE_HOJE.length : 0;
    return {
      sucesso: true, hoje: HOJE, mes: MES,
      numeros: tesouro.numerosDoTesouro({ saldo: lista.reduce((t, x) => t + x.saldo, 0), entrouHoje: total.parteGeral, repassesHoje: repasses, saiuHoje: -soma(valem),
        saidasHoje: valem.map((m) => centros.get(m.centro).codigo) }),
      percentuais: rateio.PERCENTUAIS, centros: lista,
      rateioHoje: hojeR.length ? { id: 412, numero: rateio.numeroDoRateio(2026, 412), quantos: 1, repasses, total } : null,
      saidas: saidasHoje.slice(0, NAS_SAIDAS).map((m) => ({ id: m.id, codigo: centros.get(m.centro).codigo, centro: tesouro.curto(centros.get(m.centro).codigo), valor: m.valor,
        descricao: m.descricao, estornado: estornado(m) })),
      totalSaidas: saidasHoje.length,
      convencao: { fundo: { hoje: hojeD.fundo, mes: parte(mesR, "FUNDO") }, dizimoPastor: { hoje: hojeD.dizimoPastor, mes: parte(mesR, "DIZIMO_PASTOR") } }
    };
  }
  // #339: o saldo anterior que vale no centro (o servidor devolve para o aviso)
  const anterior = (id) => { const m = doCentro(id).filter((x) => (x.tipo === "ABERTURA" || x.categoria === "ANTERIOR") && !estornado(x)).sort((a, b) => a.id - b.id).pop(); return m ? { dia: m.dia, valor: m.valor } : null; };
  function livro(id, paginaPedida) {
    const x = centros.get(id);
    if (!x) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    let saldo = 0;
    const todas = doCentro(id).map((m) => {
      saldo += m.valor;
      const est = estornado(m);
      return { id: m.id, dia: m.dia, tipo: m.tipo, ...centrosRegra.linhaDoLivro({ tipo: m.tipo, categoria: m.categoria || null, descricao: m.descricao }), valor: m.valor, saldo,
        arquivo: m.arquivo, estornado: est, estornoDe: m.estornoDe, estornavel: (m.tipo === "ENTRADA" || m.tipo === "SAIDA") && !est };
    });
    const total = todas.length, paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const pagina = Number.isInteger(paginaPedida) && paginaPedida >= 1 && paginaPedida <= paginas ? paginaPedida : paginas;
    return { corpo: { sucesso: true, hoje: HOJE, centro: { id: x.id, tipo: x.tipo, ativo: x.ativo, ...tesouro.nomeDoCentro(x) }, saldo, pagina, paginas, total, anterior: anterior(id),
      linhas: todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA) } };
  }

  const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "O tesouro, só a Tesouraria Geral e o Conselho Fiscal veem." } };
  const SO_GERAL = { status: 403, corpo: { sucesso: false, mensagem: "Quem lança no tesouro é a Tesouraria Geral." } };
  const NAO_EXISTE = { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  const RAIZ = "/api/financeiro/tesouro";

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ && !p.startsWith(`${RAIZ}/`)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (opcoes.tesouroFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    const ve = perfil === "geral" || perfil === "conselho" || perfil === "localConselho";
    if (!ve) return NEGADO;
    const acao = p.slice(RAIZ.length + 1);
    if (metodo === "GET" && !acao) return { corpo: painel() };
    if (metodo === "GET" && acao === "livro") return livro(Number(q.get("centro")), q.has("pagina") ? Number(q.get("pagina")) : null);
    if (metodo === "GET" && acao === "comprovante-movimento") {
      const m = movimentos.find((x) => String(x.id) === q.get("id") && x.arquivo);
      return m ? { corpo: { sucesso: true, url: "about:blank", tipo: "image/jpeg" } } : NAO_EXISTE;
    }
    if (metodo !== "POST" || !["entrada", "saida", "estornar"].includes(acao)) return NAO_EXISTE;
    if (perfil !== "geral") return SO_GERAL;
    if (acao === "entrada") {
      const v = tesouro.validarEntrada(corpo, { centros, hoje: HOJE, homologacao: true });
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const m = mov(v.centro, v.dia, "ENTRADA", v.valor, { categoria: v.categoria, descricao: v.descricao, arquivo: corpo.comprovante ? `cct-${corpo.comprovante.nome}` : null });
      movimentos.push(m);
      return { status: 201, corpo: { sucesso: true, id: m.id, mensagem: `Entrada lançada no livro ${tesouro.doCentro(centros.get(v.centro).codigo)}.` } };
    }
    if (acao === "saida") {
      if (!corpo.comprovante) return { status: 422, corpo: { sucesso: false, mensagem: "Anexe a foto da nota ou do recibo." } };
      const v = tesouro.validarSaida(corpo, { centros, hoje: HOJE, homologacao: true });
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const m = mov(v.centro, v.dia, "SAIDA", v.valor, { descricao: v.descricao, arquivo: `cct-${corpo.comprovante.nome}` });
      movimentos.push(m);
      return { status: 201, corpo: { sucesso: true, id: m.id, mensagem: `Saída lançada no livro ${tesouro.doCentro(centros.get(v.centro).codigo)}.` } };
    }
    const m = movimentos.find((x) => x.id === corpo.movimento);
    const v = tesouro.validarEstorno(corpo, { movimento: m ? { tipo: m.tipo, valor: m.valor, estornado: estornado(m) } : null });
    if (v.naoExiste) return NAO_EXISTE;
    if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
    const e = mov(m.centro, HOJE, "ESTORNO", v.valor, { descricao: v.motivo, estornoDe: m.id });
    movimentos.push(e);
    return { status: 201, corpo: { sucesso: true, id: e.id, mensagem: `Estornado no livro ${tesouro.doCentro(centros.get(m.centro).codigo)}, com o motivo.` } };
  }
  return { estado, responder, movimentos };
}

module.exports = { apiTesouro, AGORA_TESOURO, AGORA_TESOURO_JANEIRO, IDS_DO_TESOURO: IDS };
