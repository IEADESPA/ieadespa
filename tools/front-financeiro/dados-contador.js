// dados-contador.js — a API de mentira de "Para o contador" (parte 13, issue #129; rodada 21, "r21-contador", com as respostas dele de 08/12/2026), nos
// formatos da rota de verdade (api/FinContador/index.js e api/shared/finContadorDb.js): a Tesouraria Geral recebe o ano numa linha (o pacote, o
// escritório e as entregas), o resumo e o pacote inteiro, e anota o envio, o escritório e as entregas; a área recebe o que falta de cada congregação
// (com congregacao=, de uma só); a congregação, o que falta dela. O ano é 2027 (o sistema começa em janeiro de 2027): 10 meses fechados pelo Conselho
// Fiscal, como o desenho. Nomes e valores de mentira.
"use strict";

const RAIZ = "/api/financeiro/contador";
const ATAQUE = '<img src=x onerror="__xss(1)">';
const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão para isso. Fale com quem administra as Permissões." } };
const SO_GERAL = { status: 403, corpo: { sucesso: false, mensagem: "O pacote do contador é da Tesouraria Geral." } };
const NAO_ACHOU = { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
const c = (reais) => Math.round(reais * 100);
const HOJE = "2027-11-24";
const ANO = 2027;

const MESES = (n) => Array.from({ length: 12 }, (_, i) => ({ mes: `${ANO}-${String(i + 1).padStart(2, "0")}`, estado: i < n ? "fechado" : i === n ? "agora" : "depois" }));
const PACOTE = (ate) => ({ itens: [["diario", ate ? "pronto" : "nenhum"], ["razao", ate ? "pronto" : "nenhum"], ["balancetes", ate ? "pronto" : "nenhum"],
  ["base", ate === 12 ? "pronto" : "depois"], ["extratos", "ainda-nao"], ["comprovantes", "ainda-nao"], ["patrimonio", "ainda-nao"]].map(([chave, estado]) => ({ chave, estado })),
emDia: ate ? (ate === 12 ? 4 : 3) : 0 });
const PRAZOS = { pacote: "2028-01", ecd: "2028-06-30", ecf: "2028-07-31" };
const RESULTADO = (() => {
  const receitas = [["Dízimos", 7964200], ["Oferta de culto e oferta voluntária", 159800], ["Departamentos e secretarias", 941300]].map(([rotulo, v]) => ({ rotulo, valor: c(v) }));
  const despesas = [["Despesas das congregações", 2981400], ["Presidente", 1228900], ["Tesouro Geral", 1862300], ["Convenção", 591700], ["Departamentos e secretarias", 902600]]
    .map(([rotulo, v]) => ({ rotulo, valor: c(v) }));
  const tr = receitas.reduce((a, x) => a + x.valor, 0), td = despesas.reduce((a, x) => a + x.valor, 0);
  return { receitas, despesas, totalReceitas: tr, totalDespesas: td, superavit: tr - td };
})();
const DIARIO = [
  { dia: "2027-01-11", tipo: "Repasse", historico: "Repasse nº 1 de Vila Nova (01/01 a 10/01), recibo 0512", onde: "Vila Nova", entrada: c(5840), saida: 0, entreCentros: 0 },
  { dia: "2027-01-12", tipo: "Rateio", historico: "Rateio dos repasses de 11/01", onde: "Tesouro Geral", entrada: 0, saida: 0, entreCentros: c(2102.4) },
  { dia: "2027-01-20", tipo: "Saída", historico: "Conta de luz da Sede", onde: "Tesouro Geral", entrada: 0, saida: c(845.5), entreCentros: 0 },
  { dia: "2027-02-01", tipo: "Despesas congregacionais", historico: "Despesas congregacionais de Vila Nova (janeiro de 2027)", onde: "Vila Nova", entrada: 0, saida: c(1250), entreCentros: 0 }
];
const RAZAO = [{ centro: "Tesouro Geral", saldoInicial: 0, saldoFinal: c(11256.9), linhas: [
  { dia: "2027-01-01", tipo: "Saldo de abertura", historico: "Saldo de abertura", valor: c(10000), saldo: c(10000) },
  { dia: "2027-01-12", tipo: "Rateio", historico: "Rateio dos repasses de 11/01", valor: c(2102.4), saldo: c(12102.4) },
  { dia: "2027-01-20", tipo: "Saída", historico: "Conta de luz da Sede", valor: -c(845.5), saldo: c(11256.9) }] }];

// as 12 da Área 2: as que faltam e as em dia (a ordem do servidor: a área, depois o nome)
const DA_AREA = [
  [2, "Vila Nova", [["2027-10", null]], 31, 9], [5, "Bela Vista", [["2027-09", "2027-10"], ["2027-10", null]], 27, 8], [4, "Monte Sião", [["2027-08", "2027-09"]], 30, 9],
  [3, "Cidade Jardim", [], 30, 10], [9, "Jardim das Oliveiras", [], 22, 10], [8, "Betel", [], 20, 10], [6, "Jardim Ipê", [], 25, 10], [7, "Nova Esperança", [], 18, 10],
  [21, "Bom Pastor", [], 19, 10], [22, "Vale de Bênçãos", [], 17, 10], [23, "Rosa de Saron", [], 16, 10], [24, "Filadélfia", [], 15, 10]
].map(([id, nome, p, repasses, relatorios]) => ({ id, nome, area: "Área 2", repasses, relatorios, ate: "2027-10", pendentes: p.map(([mes, vaiCom]) => ({ mes, vaiCom })) }));

/** perfil: geral, area, local, conselho e membro (sem o financeiro: 403) */
function apiContador(perfil, opcoes = {}) {
  const estado = { pedidos: [], mandados: [], escritorios: [], anotados: [] };
  const nivel = perfil === "localConselho" ? "local" : perfil;
  const ate = opcoes.contadorSemMes ? 0 : 10;
  const ano = () => ({ hoje: HOJE, ano: ANO, anos: [ANO], meses: MESES(ate), ateMes: ate, fechados: ate, prazos: PRAZOS });
  let escritorio = opcoes.semEscritorio ? null : { escritorio: opcoes.ataque ? `Escritório ${ATAQUE}` : "Escritório Contábil Boa Fé", contador: "Ricardo Lemos" };
  const entregas = { [ANO]: {}, [ANO - 1]: { ECD: { dia: "2027-06-26", por: "João da Silva" }, ECF: { dia: "2027-07-29", por: "João da Silva" } } };
  // opcoes.refeito também: o pacote já tinha sido mandado em 10/03, e janeiro mudou depois do envio (o M4 do portão: mande de novo)
  if (opcoes.refeito) entregas[ANO] = { PACOTE: { dia: "2027-03-10", por: "João da Silva", ateMes: 10 } };
  const daGeral = () => ({ sucesso: true, nivel: "geral", ...ano(), pacote: PACOTE(ate), escritorio, entregas: entregas[ANO], anoPassado: { ano: ANO - 1, entregas: entregas[ANO - 1] },
    mudouDepoisDoEnvio: opcoes.refeito ? [{ mes: "2027-01", dia: "2027-03-12" }] : [] });
  // opcoes.refeito (#159): janeiro reaberto e fechado de novo em 12/03/2027 (a folha de Vila Nova corrigida em R$ 60,00): a nota no resumo, a capa e
  // o balancete de janeiro com a marca, e o acerto no diário
  const refeitos = opcoes.refeito ? { refeitos: [{ mes: "2027-01", dia: "2027-03-12" }] } : {};
  const resumo = () => ({ sucesso: true, ...ano(), mesesDoPacote: MESES(ate).filter((x) => x.estado === "fechado").map((x) => x.mes), pacote: PACOTE(ate), escritorio, resultado: RESULTADO,
    ...refeitos });
  const ACERTO = { dia: "2027-03-12", tipo: "Acerto da reabertura", historico: "Acerto da reabertura: o relatório de janeiro de 2027 de Vila Nova refeito pelas folhas", onde: "Vila Nova",
    entrada: -c(60), saida: 0, entreCentros: 0 };
  const doEscopo = nivel === "area" ? DA_AREA : nivel === "local" ? [DA_AREA[0]] : [];
  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ && !p.startsWith(`${RAIZ}/`)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (nivel === "membro" || nivel === "conselho") return NEGADO;
    const acao = p.slice(RAIZ.length + 1);
    const METODO = { "": "GET", resumo: "GET", pacote: "GET", mandar: "POST", escritorio: "POST", anotar: "POST" };
    if (!(acao in METODO)) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    if (METODO[acao] !== metodo) return { status: 405, corpo: { sucesso: false, mensagem: "Método não permitido." } };
    if (opcoes.contadorFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    if (q.get("ano") && q.get("ano") !== String(ANO)) return { status: 422, corpo: { sucesso: false, mensagem: "Ano inválido." } };
    if (!acao) {
      if (nivel === "geral") return { corpo: daGeral() };
      const pedida = q.get("congregacao");
      let alvo = doEscopo;
      if (pedida) {
        alvo = doEscopo.filter((x) => String(x.id) === pedida);
        if (!alvo.length) return NAO_ACHOU;
      }
      return { corpo: { sucesso: true, ...ano(), prazos: PRAZOS, congregacoes: alvo, nivel: nivel === "local" ? "local" : "area", area: nivel === "local" ? null : "Área 2",
        total: doEscopo.length, umaSo: nivel !== "local" && alvo.length === 1, todas: nivel === "local" ? [] : doEscopo.map((x) => ({ id: x.id, nome: x.nome, area: x.area })) } };
    }
    if (nivel !== "geral") return SO_GERAL;
    if (acao === "resumo") return { corpo: resumo() };
    if (acao === "pacote") return { corpo: { ...resumo(), diario: opcoes.refeito ? [...DIARIO, ACERTO] : DIARIO, razao: RAZAO, balancetes: [{ mes: "2027-01", resultado: RESULTADO, saldos: [{ centro: "Tesouro Geral", saldo: c(11256.9) }] }] } };
    if (acao === "mandar") {
      if (!ate) return { status: 422, corpo: { sucesso: false, mensagem: "Nenhum mês deste ano foi fechado pelo Conselho Fiscal: ainda não há pacote para mandar." } };
      if (opcoes.mandarFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada ao anotar." } };
      const e = { dia: HOJE, por: "João da Silva", ateMes: ate };
      estado.mandados.push({ ...corpo });
      entregas[ANO] = { ...entregas[ANO], PACOTE: e };
      return { status: 201, corpo: { sucesso: true, entrega: e } };
    }
    if (acao === "escritorio") {
      const nome = String((corpo && corpo.escritorio) || "").trim();
      if (nome.length < 2) return { status: 422, corpo: { sucesso: false, mensagem: "Escreva o nome do escritório (de 2 a 120 letras)." } };
      const contador = String((corpo && corpo.contador) || "").trim() || null;
      escritorio = { escritorio: nome, contador };
      estado.escritorios.push({ ...corpo });
      return { status: 201, corpo: { sucesso: true, escritorio } };
    }
    // anotar
    const d = corpo || {};
    if (!["ECD", "ECF", "DEMONSTRACOES"].includes(d.item) || d.ano !== ANO - 1 || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dia)) || d.dia > HOJE) {
      return { status: 422, corpo: { sucesso: false, mensagem: "Confira o dia: do ano da entrega até hoje." } };
    }
    estado.anotados.push({ ...d });
    entregas[ANO - 1] = { ...entregas[ANO - 1], [d.item]: { dia: d.dia, por: "João da Silva" } };
    return { status: 201, corpo: { sucesso: true, ano: d.ano, entregas: entregas[ANO - 1] } };
  }
  return { estado, responder };
}

module.exports = { apiContador, ATAQUE };
