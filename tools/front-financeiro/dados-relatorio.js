// dados-relatorio.js — a API de mentira do relatório do mês fechado, a aba "Relatório do sistema" do Relatório do mês (parte 11b, issue #135; rodada
// 37, "r37-relatorio"), nos formatos da rota de verdade (api/FinRelatorioMes/index.js e api/shared/finRelatorioMesDb.js): a congregação recebe o
// relatório dela; a área e a Geral, a lista das congregações (e o relatório de cada uma, com congregacao=); o Conselho Fiscal, a lista de todas
// (nivel "conselho") e o relatório de cada uma, com o caminho para pedir a reabertura. Os números são os do desenho (janeiro de 2027, fechado pelo
// Conselho Fiscal em 17/02). Nomes e valores de mentira.
"use strict";

const RAIZ = "/api/financeiro/relatorio-mes";
const ATAQUE = '<img src=x onerror="__xss(1)">';
const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão para isso. Fale com quem administra as Permissões." } };
const NAO_ACHOU = { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
const c = (reais) => Math.round(reais * 100);
const MES = "2027-01";
const HOJE = "2027-02-22";
const CONSELHO = { estado: "fechado", fechadoEm: "2027-02-17", prestacaoEm: "2027-02-18" };

// as congregações: as 6 do desenho de cada lista, e as outras de mentira (a ordem é o número de abertura)
const DA_AREA = [[2, "Vila Nova", 16920, 15670, 9402, "2027-02-01"], [3, "Cidade Jardim", 12480, 11880, 7128, "2027-01-31"], [5, "Bela Vista", 10950, 10950, 6570, "2027-02-01"],
  [6, "Jardim Ipê", 8730, 8280, 4968, "2027-01-31"], [4, "Monte Sião", 6210, 6210, 3726, "2027-02-02"], [7, "Nova Esperança", null, null, null, null],
  [8, "Betel", 5400, 5400, 3240, "2027-01-31"], [21, "Bom Pastor", 4980, 4980, 2988, "2027-02-01"], [22, "Vale de Bênçãos", 4120, 4120, 2472, "2027-01-30"],
  [23, "Rosa de Saron", 3870, 3870, 2322, "2027-02-01"], [24, "Filadélfia", 3310, 3310, 1986, "2027-01-31"], [25, "Novo Horizonte", 2950, 2950, 1770, "2027-02-02"]]
  .map(([id, nome, a, l, g, f]) => ({ id, nome, area: "Área 2", v: a === null ? null : [a, l, g], fechouEm: f }));
const DA_GERAL = [{ id: 1, nome: "Cristo Rei", area: "Área 1", v: [14650, 13850, 8310], fechouEm: "2027-01-31" }, DA_AREA[0],
  { id: 31, nome: "Primavera", area: "Área 5", v: [11340, 10440, 6264], fechouEm: "2027-02-01" }, { id: 32, nome: "Liberdade", area: "Área 4", v: [9870, 9570, 5742], fechouEm: "2027-01-31" },
  DA_AREA[5], { id: 33, nome: "Esperança", area: "Área 11", v: [7420, 7420, 4452], fechouEm: "2027-02-02" }];
const NOMES = ["Betânia", "Canaã", "Sião", "Getsêmani", "Monte Moriá", "Siloé", "Esmirna", "Filadélfia do Norte", "Jerusalém", "Belém", "Nazaré", "Ebenézer", "Shalom"];
for (let i = 0; DA_GERAL.length < 45; i++) {
  const a = 4000 + ((i * 731) % 6000);
  DA_GERAL.push({ id: 40 + i, nome: `${NOMES[i % NOMES.length]}${i >= NOMES.length ? ` ${Math.floor(i / NOMES.length) + 1}` : ""}`, area: `Área ${1 + (i % 11)}`,
    v: [a, a - 200, Math.round((a - 200) * 0.6)], fechouEm: i % 2 ? "2027-01-31" : "2027-02-01" });
}

function item(x, ataque) {
  return { id: x.id, nome: ataque && x.id === 3 ? `Cidade Jardim ${ATAQUE}` : x.nome, area: x.area, arrecadado: x.v ? c(x.v[0]) : null, liquido: x.v ? c(x.v[1]) : null,
    parteGeral: x.v ? c(x.v[2]) : null, fechouEm: x.fechouEm, vaiCom: x.v ? null : "2027-02", refeitoEm: x.refeitoEm || null };
}
function lista(nivel, todas, ataque) {
  const itens = todas.map((x) => item(x, ataque));
  const aceitos = itens.map((x) => x.fechouEm).filter(Boolean).sort();
  return { sucesso: true, hoje: HOJE, mes: MES, nivel, itens,
    numeros: { fechados: aceitos.length, total: itens.length, ultimoAceito: aceitos[aceitos.length - 1] || null,
      vaiCom: itens.filter((x) => !x.fechouEm).map((x) => ({ nome: x.nome, area: x.area })) },
    conselho: { ...CONSELHO } };
}

// o relatório de Vila Nova (o desenho); as outras, com os números da lista repartidos em 3 repasses
const REPASSES_VN = [{ numero: 1, de: "2027-01-01", ate: "2027-01-10", aceitoEm: "2027-01-11", recibo: "0512", valor: c(5840) },
  { numero: 2, de: "2027-01-11", ate: "2027-01-20", aceitoEm: "2027-01-21", recibo: "0538", valor: c(6110) },
  { numero: 3, de: "2027-01-21", ate: "2027-01-31", aceitoEm: "2027-02-01", recibo: "0571", valor: c(4970) }];
function relatorio(x, nivel, opcoes) {
  const base = { sucesso: true, hoje: HOJE, mes: MES, nivel, lista: nivel !== "local", vaiCom: null,
    congregacao: { id: x.id, nome: opcoes.ataque && x.id === 2 ? `Vila Nova ${ATAQUE}` : x.nome, area: x.area },
    conselho: { ...CONSELHO, votos: ["Ana Lúcia Ramos", "Paulo Mendes"], notas: 41, travadas: 41 },
    reabrir: nivel === "conselho" ? { podePedir: !opcoes.reaberturaPedida, pedido: !!opcoes.reaberturaPedida } : null };
  if (!x.v) {
    // não fechou o relatório de janeiro: vai junto com o de fevereiro
    return { ...base, repasses: REPASSES_VN.slice(0, 2).map((r) => ({ ...r, recibo: String(Number(r.recibo) + 100).padStart(4, "0") })), fechou: null, dinheiro: null,
      folhas: { primeira: 71001, ultima: 71088, posterior: 0 }, vaiCom: "2027-02", conselho: { ...base.conselho, notas: 12, travadas: 12 } };
  }
  if (x.id === 2) {
    return { ...base, repasses: REPASSES_VN, fechou: { dia: "2027-02-01", numero: 3, recibo: "0571" },
      dinheiro: { dizimos: c(15380 - (16920 - x.v[0])), ofertaCulto: c(1260), ofertaVoluntaria: c(280), nDizimos: 158, nCulto: 9, nVoluntaria: 14, nRepasses: 3,
        arrecadado: c(x.v[0]), despesas: c(1250), liquido: c(x.v[1]), parteGeral: c(x.v[2]), provisorio: false, refeitoEm: x.refeitoEm || null },
      folhas: { primeira: 70051, ultima: 70212, posterior: 3 } };
  }
  const [a, l, g] = x.v.map(c);
  const terco = Math.floor(a / 3);
  return { ...base, repasses: [1, 2, 3].map((n) => ({ numero: n, de: `2027-01-${["01", "11", "21"][n - 1]}`, ate: `2027-01-${["10", "20", "31"][n - 1]}`,
    aceitoEm: n === 3 ? x.fechouEm : `2027-01-${["11", "21"][n - 1]}`, recibo: String(600 + x.id * 3 + n).padStart(4, "0"), valor: n === 3 ? a - 2 * terco : terco })),
    fechou: { dia: x.fechouEm, numero: 3, recibo: String(603 + x.id * 3).padStart(4, "0") },
    dinheiro: { dizimos: Math.round(a * 0.9), ofertaCulto: a - Math.round(a * 0.9) - Math.round(a * 0.02), ofertaVoluntaria: Math.round(a * 0.02), nDizimos: 90, nCulto: 8,
      nVoluntaria: 6, nRepasses: 3, arrecadado: a, despesas: a - l, liquido: l, parteGeral: g, provisorio: false },
    folhas: { primeira: 72001, ultima: 72090, posterior: 0 }, conselho: { ...base.conselho, notas: 20, travadas: 20 } };
}

// #159: janeiro reaberto e fechado de novo em 12/03; a folha 70.054 de Vila Nova corrigida de R$ 260,00 para R$ 200,00 (o recibo de cada repasse não muda)
const REFEITA = { ...DA_AREA[0], v: [16860, 15610, 9366], refeitoEm: "2027-03-12" };
const refazer = (L) => L.map((x) => (x.id === 2 ? REFEITA : x));

/** perfil: geral, area, local, conselho, localConselho (a congregação), membro (sem permissão); opcoes.refeito: Vila Nova refeita na reabertura (#159) */
function apiRelatorioSistema(perfil, opcoes = {}) {
  const estado = { pedidos: [] };
  const nivel = perfil === "localConselho" ? "local" : perfil;
  const todas = nivel === "geral" || nivel === "conselho" ? DA_GERAL : nivel === "area" ? DA_AREA : nivel === "local" ? [DA_AREA[0]] : null;
  const escopo = todas && opcoes.refeito ? refazer(todas) : todas;
  function responder(metodo, u) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()) });
    if (!escopo) return NEGADO;
    if (metodo !== "GET") return { status: 405, corpo: { sucesso: false, mensagem: "Método não permitido." } };
    if (opcoes.relatorioFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    const mes = q.get("mes");
    if (mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { status: 422, corpo: { sucesso: false, mensagem: "Mês inválido." } };
    const pedida = q.get("congregacao");
    if (pedida) {
      const x = escopo.find((y) => String(y.id) === pedida);
      return x ? { corpo: relatorio(x, nivel, opcoes) } : NAO_ACHOU;
    }
    if (nivel === "local") return { corpo: relatorio(escopo[0], "local", opcoes) };
    return { corpo: lista(nivel, opcoes.listaVazia ? [] : escopo, opcoes.ataque) };
  }
  return { estado, responder };
}

module.exports = { apiRelatorioSistema, ATAQUE };
