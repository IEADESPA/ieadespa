// servidor-de-mentira.js — responde às rotas departamentos/* e financeiro/comprovantes-departamentos/* com dados inventados, para as provas das telas
// (#194). As REGRAS são as de verdade (api/shared/depRelatorios.js, depDinheiro.js e depConsolidado.js): aqui só há a memória no lugar do banco. Os
// formatos são os de depFichaDb.js, depPainelDb.js, depRegrasDb.js e depComprovantesDb.js (que o e2e-220 prova no SQL Server).
"use strict";
const path = require("path");
const api = path.join(__dirname, "..", "..", "api", "shared");
const L = require(path.join(api, "finLancamentos"));
const D = require(path.join(api, "depDinheiro"));
const R = require(path.join(api, "depRelatorios"));
const C = require(path.join(api, "depConsolidado"));
const { respostasDoPainel } = require("../front-financeiro/dados-painel.js");

// ---- a igreja de mentira: 4 áreas, 45 congregações e os 8 ----
const NOMES = ["Sede", "Alvorada", "Betel", "Campo Belo", "Esperança", "Filadélfia", "Galileia", "Hebrom", "Itamaraty", "Jordão", "Lírio dos Vales",
  "Vila Nova", "Cidade Jardim", "Bela Vista", "Jardim Ipê", "Monte Sião", "Monte Carmelo", "Boas Novas", "Nova Esperança", "Recanto", "Rosa de Sarom", "Shalom", "Sião",
  "Ebenézer", "Elim", "Getsêmani", "Gideões", "Maranata", "Monte Hermom", "Nova Jerusalém", "Peniel", "Primavera", "Renascer",
  "Rio Manso", "Salém", "Samaria", "Santa Fé", "São José", "Siloé", "Tabor", "Vale da Bênção", "Vila Rica", "Vitória", "Água Viva", "Bom Pastor"];
const AREA = (i) => (i < 11 ? 1 : i < 23 ? 2 : i < 33 ? 3 : 4);
const CONGS = NOMES.map((nome, i) => ({ id: i + 1, nome, areaId: AREA(i), area: `Área ${AREA(i)}` }));
const DEPS = [["UCADESPA", "União das Crianças"], ["UMADESPA", "União da Mocidade"], ["USADESPA", "União das Senhoras"], ["UHADESPA", "União dos Homens"], ["SEMIADESPA", "Secretaria de Missões"],
  ["ACAO_DA_FE", "Ação da Fé"], ["EBD", "Escola Bíblica Dominical"], ["FAMILIA", "Família"]].map(([sigla, nome], i) => ({ id: i + 1, sigla: { ACAO_DA_FE: "Ação da Fé", FAMILIA: "Família" }[sigla] || sigla, nome, tipo: i < 4 ? "DEPARTAMENTO" : "SECRETARIA" }));
const c = (nome, rotulo, grupo, comportamento = "FLUXO", tipo = "INTEIRO", mais = {}) => ({ nome, rotulo, grupo, comportamento, tipo, automatico: false, semanal: false, ...mais });
const DINHEIRO = [c("contribuintes", "Contribuintes", "FINANCEIRO", "ESTADO"), c("mensalidades", "Mensalidades", "FINANCEIRO", "FLUXO", "MOEDA"), c("ofertas", "Ofertas de culto", "FINANCEIRO", "FLUXO", "MOEDA"),
  c("campanhas", "Campanhas", "FINANCEIRO", "FLUXO", "MOEDA"), c("outros", "Outros", "FINANCEIRO", "FLUXO", "MOEDA")];
const CADASTRO = [["membrosEmComunhao", "Em comunhão"], ["membrosSemComunhao", "Sem comunhão"], ["congregados", "Congregados"]].map(([n, r]) => c(n, r, "CONTAGEM", "ESTADO", "INTEIRO", { automatico: true }));
const acoes = (evangelizados) => [c("casasVisitadas", "Casas visitadas", "ACOES"), c(evangelizados[0], evangelizados[1], "ACOES"), c("oracoesNormais", "Orações normais", "ACOES", "ESTADO"), c("extras", "Extras", "ACOES")];
const FORM = {
  1: [c("congregados", "Crianças", "CONTAGEM", "ESTADO", "INTEIRO", { automatico: true }), c("visitantes", "Visitantes", "CONTAGEM"), ...acoes(["criancasEvangelizadas", "Crianças evangelizadas"]), ...DINHEIRO],
  2: [...CADASTRO, ...acoes(["jovensEvangelizados", "Jovens evangelizados"]), ...DINHEIRO],
  3: [...CADASTRO, ...acoes(["pessoasEvangelizadas", "Pessoas evangelizadas"]), ...DINHEIRO],
  4: [...CADASTRO, ...acoes(["pessoasEvangelizadas", "Pessoas evangelizadas"]), ...DINHEIRO],
  5: [c("pessoasDiscipuladoI", "Pessoas no Discipulado I", "CONTAGEM", "ESTADO"), c("pessoasDiscipuladoII", "Pessoas no Discipulado II", "CONTAGEM", "ESTADO"), c("casasVisitadas", "Casas visitadas", "ACOES"), c("pessoasEvangelizadas", "Pessoas evangelizadas", "ACOES"),
    c("cultosEvangelisticos", "Cultos evangelísticos", "ACOES"), ...DINHEIRO],
  6: [c("cestas", "Cestas", "CONTAGEM"), c("saidaDeAlimentos", "Saída de Alimentos (KG)", "CONTAGEM"), ...DINHEIRO.slice(2)],
  7: [["alunosMatriculados", "Alunos matriculados", "ESTADO"], ["alunosPresentes", "Alunos presentes"], ["alunosAusentes", "Alunos ausentes"], ["visitantes", "Visitantes"], ["ebdsRealizadas", "EBDs realizadas"], ["alunosVisitados", "Alunos visitados"],
    ["biblias", "Bíblias"], ["revistas", "Revistas"]].map(([n, r, v]) => c(n, r, "CONTAGEM", v, "INTEIRO", { semanal: true })).concat([["acaoSocial", "Social"], ["acaoProEbd", "Ação Pró EBD"], ["acaoProIgreja", "Ação Pró Igreja"]]
    .map(([n, r]) => c(n, r, "ACOES", "FLUXO", "INTEIRO", { semanal: true })), [c("ofertas", "Ofertas", "FINANCEIRO", "FLUXO", "MOEDA")]),
  8: [c("familiasCrentes", "Famílias Crentes", "CONTAGEM", "ESTADO"), c("familiasComMembrosNaoCrentes", "Famílias com Membros Não Crentes", "CONTAGEM", "ESTADO"), c("casasVisitadas", "Casas visitadas", "ACOES"), ...DINHEIRO]
};
const PCT = (percentual) => ({ mensalidade: 1000, tipo: "PERCENTUAL", percentual, valorPorContribuinte: null });
const REGRAS = { 1: PCT(5000), 2: PCT(2500), 3: { mensalidade: 1000, tipo: "POR_CONTRIBUINTE", percentual: null, valorPorContribuinte: 500 }, 4: PCT(5000), 5: PCT(3000), 6: { mensalidade: 0, tipo: "TUDO_NO_LOCAL", percentual: null, valorPorContribuinte: null },
  7: { mensalidade: 0, tipo: "TUDO_NO_LOCAL", percentual: null, valorPorContribuinte: null }, 8: PCT(2500) };
const PRAZO = { local: 10, area: 15, geral: 20, secretaria: 25 };

// ---- quem pergunta ----
const nomeDe = (id) => CONGS[id - 1].nome;
const naArea = (n) => CONGS.filter((x) => x.areaId === n).map((x) => x.nome);
const concessao = (nivel, departamentoId, escopo) => ({ nivel, departamentoId, escopoCongregacoes: escopo, escopoExtensaoNome: null });
const PERFIS = {
  lucas: { nome: "Lucas Moreira", cargo: "LOCAL", concessoes: [concessao("CONGREGACAO", 2, ["Vila Nova"])] },
  davi: { nome: "Davi Araújo", cargo: "LOCAL", concessoes: [concessao("CONGREGACAO", 2, ["Monte Sião"])] },
  sara: { nome: "Sara Lima", cargo: "LOCAL", concessoes: [concessao("CONGREGACAO", 7, ["Vila Nova"])] },
  abel: { nome: "Pr. Abel Nunes", cargo: "LOCAL", concessoes: [concessao("CONGREGACAO", null, ["Vila Nova"])] },
  tiago: { nome: "Ev. Tiago Barros", cargo: "AREA", concessoes: [concessao("AREA", 2, naArea(2))] },
  jonas: { nome: "Pr. Jonas Ribeiro", cargo: "AREA", concessoes: [concessao("AREA", null, naArea(2))] },
  daniel: { nome: "Pr. Daniel Rocha", cargo: "GERAL", concessoes: [concessao("DEPARTAMENTO", 2, "TODAS")] },
  miriam: { nome: "Miriam Costa", cargo: "SECRETARIA", concessoes: [concessao("GLOBAL", null, "TODAS")] },
  joao: { nome: "João da Silva", cargo: "SECRETARIA", concessoes: [concessao("GLOBAL", null, "TODAS")] }
};
const LIDERES = ["Lucas Moreira", "Davi Araújo", "Sara Lima", "Rute Alves", "Paulo Dias", "Ester Reis", "Marcos Leal", "Joana Prado", "Tito Nery", "Lia Campos"];

// ---- a memória ----
const chaveDe = (dep, cong, mes) => `${dep}/${cong}/${mes}`;
const vazio = () => ({ status: "RASCUNHO", preenchidoNivel: null, devolvidoAte: null, naConta: false, enviadoEm: null, guardadoEm: null, conta: null, valores: {}, domingos: {}, extras: {}, comprovantes: [], trilha: [] });
/** o número inventado de sempre, sem sorteio: o mesmo a cada prova */
const inventa = (n, de, ate) => de + ((n * 7919 + 104729) % 9973) % (ate - de + 1);
const utc = (dia, hora) => new Date(`${dia}T${hora}:00-03:00`).toISOString();

function novoEstado({ hoje = "2027-03-09", perfil = "lucas" } = {}) {
  const e = { hoje, perfil, papeis: R.papeisDe(PERFIS[perfil].concessoes), relatorios: new Map(), pedidos: [], proximo: 9000, forms: structuredClone(FORM), regras: structuredClone(REGRAS), prazo: { ...PRAZO }, prazos: [{ valeDesde: "2027-01", ...PRAZO }],
    rateios: Object.fromEntries(Object.entries(REGRAS).map(([k, r]) => [k, [{ id: Number(k), valeDesde: "2027-01", ...r }]])) };
  return e;
}
const contagens = (dep, cong) => (dep <= 4 ? { membrosEmComunhao: dep === 2 && cong === 12 ? 31 : inventa(dep * 100 + cong, 12, 44), membrosSemComunhao: dep === 2 && cong === 12 ? 2 : inventa(cong * 3 + dep, 0, 4), congregados: dep === 2 && cong === 12 ? 7 : inventa(cong * 5 + dep, 2, 9) } : null);
const anteriorDe = (e, dep, cong, mes) => { const r = e.relatorios.get(chaveDe(dep, cong, L.mesAnterior(`${mes}-01`).slice(0, 7))); return r && r.status !== "RASCUNHO" ? r.valores : null; };
const fechar = (e, dep, cong, mes, r) => R.fecharMes({ campos: e.forms[dep], valores: r.valores, domingos: r.domingos, anteriores: r.status === "RASCUNHO" ? anteriorDe(e, dep, cong, mes) : null,
  contagens: r.status === "RASCUNHO" ? contagens(dep, cong) : r.valores, regra: e.regras[dep], mes: `${mes}-01` });
const partesDe = (r, conta) => Object.fromEntries([["GERAL", conta.geral || 0], ["LOCAL", r.naConta ? conta.local || 0 : 0]].map(([d, v]) => [d, D.situacaoDaParte(v, r.comprovantes.filter((k) => k.destino === d))]));
const limitesDe = (e, mes) => R.limites(`${mes}-01`, e.prazo);
const paraAsAcoes = (r) => ({ status: r.status, preenchidoNivel: r.preenchidoNivel, devolvidoAte: r.devolvidoAte, naoBate: r.status !== "RASCUNHO" && Object.values(partesDe(r, r.conta)).some((s) => s === "NAO_BATE" || s === "FALTA") });

/** põe um relatório na memória, já no passo pedido ("rascunho", "NA_AREA", "NA_GERAL", "NA_SECRETARIA", "ACEITO") */
function por(e, dep, cong, mes, d = {}, passo = "rascunho", { conferido = false, lider = LIDERES[(cong + dep) % LIDERES.length], dia = 9, nivel = "LOCAL", corrigiu = null } = {}) {
  const r = vazio();
  Object.assign(r.valores, d.valores); Object.assign(r.domingos, d.domingos); Object.assign(r.extras, d.extras);
  r.naConta = d.naConta ?? true;
  r.guardadoEm = utc(`${L.mesSeguinte(`${mes}-01`).slice(0, 7)}-0${Math.min(dia, 9)}`, "21:10");
  e.relatorios.set(chaveDe(dep, cong, mes), r);
  const foto = (destino, valor, situacao = "PENDENTE") => r.comprovantes.push({ id: ++e.proximo, destino, situacao, valor: situacao === "CONFERIDO" ? valor : null, valorVisto: null, motivo: null, arquivo: destino === "GERAL" ? "pix-geral.jpg" : "pix-local.jpg",
    enviadoEm: utc(`${L.mesSeguinte(`${mes}-01`).slice(0, 7)}-05`, destino === "GERAL" ? "19:40" : "19:44"), conferidoEm: situacao === "CONFERIDO" ? utc(`${L.mesSeguinte(`${mes}-01`).slice(0, 7)}-11`, "10:00") : null });
  const m = fechar(e, dep, cong, mes, r);
  if (d.fotos !== false) { if (m.conta.geral) foto("GERAL", m.conta.geral, conferido ? "CONFERIDO" : "PENDENTE"); if (r.naConta && m.conta.local) foto("LOCAL", m.conta.local, conferido ? "CONFERIDO" : "PENDENTE"); }
  if (passo === "rascunho") return r;
  const abre = L.mesSeguinte(`${mes}-01`).slice(0, 7), em = (n, h) => utc(`${abre}-${String(n).padStart(2, "0")}`, h);
  Object.assign(r, { status: passo, preenchidoNivel: nivel, valores: m.valores, conta: m.conta, enviadoEm: em(dia, "21:14") });
  r.trilha.push({ nivel, acao: "ENVIOU", comentario: null, quando: r.enviadoEm, quem: nivel === "AREA" ? "Ev. Tiago Barros" : lider, correcoes: [] });
  if (conferido) for (const k of r.comprovantes) r.trilha.push({ nivel: "TESOURARIA", acao: "CONFERIU", comentario: `Comprovante conferido e lançado: ${k.destino === "GERAL" ? "a parte da Geral" : "o que ficou no local"}, ${L.reaisTexto ? L.reaisTexto(k.valor) : reais(k.valor)}`, quando: k.conferidoEm, quem: "João da Silva", correcoes: [] });
  if (corrigiu) {
    r.trilha.push({ nivel: "AREA", acao: "CORRIGIU", comentario: corrigiu.motivo, quando: em(12, "19:02"), quem: "Ev. Tiago Barros", correcoes: [{ campo: corrigiu.campo, domingo: null, antes: r.valores[corrigiu.campo], depois: corrigiu.para }] });
    r.valores[corrigiu.campo] = corrigiu.para;
  } else if (passo !== "NA_AREA" && nivel === "LOCAL") r.trilha.push({ nivel: "AREA", acao: "CONFIRMOU", comentario: null, quando: em(12, "19:02"), quem: "Ev. Tiago Barros", correcoes: [] });
  if (passo === "NA_SECRETARIA" || passo === "ACEITO") r.trilha.push({ nivel: "GERAL", acao: "CONFIRMOU", comentario: null, quando: em(17, "10:30"), quem: "Pr. Daniel Rocha", correcoes: [] });
  if (passo === "ACEITO") r.trilha.push({ nivel: "SECRETARIA", acao: "ACEITOU", comentario: null, quando: em(22, "15:48"), quem: "Miriam Costa", correcoes: [] });
  return r;
}
const reais = (v) => `R$ ${Math.trunc(v / 100).toLocaleString("pt-BR")},${String(v % 100).padStart(2, "0")}`;
/** os números de sempre da UMADESPA de Vila Nova em fevereiro (os do desenho aprovado) */
const VILA_NOVA = { valores: { casasVisitadas: 12, jovensEvangelizados: 9, oracoesNormais: 4, extras: 1, contribuintes: 14, ofertas: 6000, campanhas: 0, outros: 0 }, extras: { eventosLocal: 1, eventosArea: 0, eventosGeral: 1, integracaoConversao: 2, integracaoReconciliacao: 1, integracaoDeOutraIgreja: 0 } };
function numerosInventados(e, dep, cong, mes) {
  const n = dep * 97 + cong * 13 + Number(mes.slice(5)) * 31, valores = {}, domingos = {};
  for (const x of e.forms[dep]) if (!x.automatico && !x.semanal && x.nome !== "mensalidades") valores[x.nome] = x.tipo === "MOEDA" ? inventa(n + x.nome.length, 0, 9) * 1000 : inventa(n + x.nome.length * 3, 1, 14);
  if (dep === 7) R.domingosDoMes(`${mes}-01`).forEach((_, i) => { const m = 40 + (cong % 9), p = m - 6 - ((n + i) % 8); domingos[i + 1] = { alunosMatriculados: m, alunosPresentes: p, visitantes: 2, alunosVisitados: 1, biblias: p - 4, revistas: p - 9, acaoSocial: 0, acaoProEbd: 0, acaoProIgreja: 0, alunosAusentes: m - p, ebdsRealizadas: 1 }; });
  return { valores, domingos, extras: { eventosLocal: inventa(n, 0, 3), eventosArea: n % 2, eventosGeral: n % 3 === 0 ? 1 : 0, integracaoConversao: n % 3, integracaoReconciliacao: n % 4 === 0 ? 1 : 0, integracaoDeOutraIgreja: n % 5 === 0 ? 1 : 0 } };
}
/** um mês inteiro da igreja, no passo pedido, sem mexer no que já está posto */
function encher(e, mes, passo, { so = () => true, ...mais } = {}) {
  for (const d of DEPS) for (const g of CONGS) if (!e.relatorios.has(chaveDe(d.id, g.id, mes)) && so(d.id, g.id)) por(e, d.id, g.id, mes, numerosInventados(e, d.id, g.id, mes), typeof passo === "function" ? passo(d.id, g.id) : passo, { conferido: true, dia: 3 + (g.id % 7), ...mais });
}

// ---- as respostas ----
const itemDe = (e, d, g, mes) => {
  const r = e.relatorios.get(chaveDe(d.id, g.id, mes)), v = r || vazio(), lim = limitesDe(e, mes), meus = R.papeisNoRelatorio(e.papeis, { departamentoId: d.id, congregacaoNome: g.nome });
  const partes = v.conta ? partesDe(v, v.conta) : {};
  return { d, g, r, lim, meus, item: { departamento: d.id, sigla: d.sigla, congregacao: g.id, congregacaoNome: g.nome, areaId: g.areaId, area: g.area, comecou: !!r, situacao: R.situacaoEfetiva(v, lim, e.hoje),
    lider: (d.id === 2 && g.id === 14) || (d.id * 7 + g.id) % 11 === 0 ? null : d.id === 2 && g.id === 12 ? "Lucas Moreira" : LIDERES[(d.id + g.id) % LIDERES.length], enviadoEm: v.enviadoEm, preenchidoPor: v.preenchidoNivel,
    total: v.conta ? v.conta.total : 0, paraGeral: v.conta ? v.conta.geral || 0 : 0, naoBate: Object.values(partes).some((s) => s === "NAO_BATE" || s === "FALTA"), acoes: Object.keys(R.acoesDe(meus, paraAsAcoes(v), lim, e.hoje)) } };
};
const comLembrete = (e, x, mes) => ({ ...x.item, rascunho: rascunhoDe(e, x.d, x.r, mes), podeLembrar: !!x.item.lider && x.item.lider !== PERFIS[e.perfil].nome && x.meus[0].papel !== "VE" && R.podeLembrar(x.r || vazio(), x.lim, e.hoje) });
function alcance(e, q, mes) {
  const lista = [];
  for (const d of DEPS) for (const g of CONGS) {
    if ((q.departamento && Number(q.departamento) !== d.id) || (q.congregacao && Number(q.congregacao) !== g.id) || (q.area && Number(q.area) !== g.areaId)) continue;
    const x = itemDe(e, d, g, mes);
    if (x.meus.length) lista.push(x);
  }
  const unicos = (k) => [...new Map(lista.map((x) => [x[k].id, x[k]])).values()];
  return { lista, departamentos: unicos("d"), congregacoes: unicos("g").sort((a, b) => a.area.localeCompare(b.area) || a.nome.localeCompare(b.nome, "pt-BR")) };
}
const contar = (itens) => ({ de: itens.length, enviados: itens.filter((x) => x.situacao !== "RASCUNHO").length, rascunhos: itens.filter((x) => x.comecou && x.situacao === "RASCUNHO").length, naoComecaram: itens.filter((x) => !x.comecou).length,
  semLider: itens.filter((x) => !x.lider).length, aceitos: itens.filter((x) => x.situacao === "ACEITO").length, naoBatem: itens.filter((x) => x.naoBate).length, paraGeral: itens.reduce((s, x) => s + x.paraGeral, 0) });
/** o que falta num rascunho, pela regra de verdade (depPainelDb.rascunhos soma o mesmo no banco) */
const rascunhoDe = (e, d, r, mes) => {
  if (!r || r.status !== "RASCUNHO") return null;
  const soma = (grupo) => e.forms[d.id].filter((x) => x.grupo === grupo).reduce((s, x) => s + (r.valores[x.nome] || 0), 0), g = e.regras[d.id];
  return R.faltaNoRascunho({ porDomingo: e.forms[d.id].some((x) => x.semanal), domingos: Object.keys(r.domingos).length, temAcoes: e.forms[d.id].some((x) => x.grupo === "ACOES"), acoes: soma("ACOES"), dinheiro: soma("FINANCEIRO"), naConta: r.naConta, rateio: g && g.tipo,
    contribuintes: r.valores.contribuintes || 0, percentual: g && g.percentual / 100, comprovantes: new Set(r.comprovantes.map((x) => x.destino)).size }, `${mes}-01`);
};
const porGrupo = (itens, id, nome) => [...new Set(itens.map(id))].map((k) => ({ id: k, nome: nome(itens.find((x) => id(x) === k)), ...contar(itens.filter((x) => id(x) === k)) }));

function relatorio(e, dep, cong, mes) {
  const d = DEPS[dep - 1], g = CONGS[cong - 1], r = e.relatorios.get(chaveDe(dep, cong, mes)) || vazio(), lim = limitesDe(e, mes);
  const meus = R.papeisNoRelatorio(e.papeis, { departamentoId: dep, congregacaoNome: g.nome });
  if (!meus.length) return null;
  const enviado = r.status !== "RASCUNHO", m = fechar(e, dep, cong, mes, r), conta = r.conta ? { ...r.conta, mensalidades: r.valores.mensalidades || 0, semRegra: false } : m.conta, regra = e.regras[dep], antes = anteriorDe(e, dep, cong, mes);
  const origem = (x) => (x.automatico ? "CADASTRO" : !R.digitavel(x) ? "CONTA" : x.comportamento === "ESTADO" ? "MES_ANTERIOR" : "ANOTA");
  return { sucesso: true, hoje: e.hoje, mes, departamento: d, congregacao: { id: cong, nome: g.nome }, area: { id: g.areaId, nome: g.area }, limites: lim, situacao: R.situacaoEfetiva(r, lim, e.hoje), vezDe: enviado ? null : R.vezDePreencher(lim, e.hoje),
    preenchidoPor: r.preenchidoNivel, enviadoEm: r.enviadoEm, guardadoEm: r.guardadoEm, devolvidoAte: r.devolvidoAte, papel: meus[0].papel, acoes: Object.keys(R.acoesDe(meus, paraAsAcoes(r), lim, e.hoje)),
    campos: e.forms[dep].filter((x) => !(regra && !regra.mensalidade && ["contribuintes", "mensalidades"].includes(x.nome))).map((x) => ({ nome: x.nome, rotulo: x.rotulo, grupo: x.grupo, tipo: x.tipo, porDomingo: x.semanal, origem: origem(x), valor: m.valores[x.nome],
      anterior: antes && antes[x.nome] !== undefined ? antes[x.nome] : null })),
    eventosEIntegracao: R.EXTRAS.map((x) => ({ nome: x.nome, rotulo: x.rotulo, valor: r.extras[x.nome] || 0 })),
    domingos: e.forms[dep].some((x) => x.semanal) ? R.domingosDoMes(`${mes}-01`).map((dia, i) => ({ numero: i + 1, dia, valores: r.domingos[i + 1] || null, naoTeve: !!r.domingos[i + 1] && r.domingos[i + 1].ebdsRealizadas === 0 })) : null,
    emBranco: enviado ? [] : m.emBranco, domingosQueFaltam: enviado ? [] : m.domingosQueFaltam,
    dinheiro: { ...conta, regra: D.textoDaRegra(regra), mensalidade: regra ? regra.mensalidade : null, rateio: regra ? { tipo: regra.tipo, percentual: regra.percentual, valorPorContribuinte: regra.valorPorContribuinte } : null, naContaDaIgreja: r.naConta,
      partes: partesDe(r, conta), comprovantes: r.comprovantes },
    trilha: r.trilha };
}
const nao = (mensagem, status = 422) => ({ status, corpo: { sucesso: false, mensagem } });
const NOME_DO_DESTINO = { GERAL: "o que foi para a Geral", LOCAL: "o que ficou no local" };

function gravar(e, acao, b) {
  const dep = Number(b.departamento), cong = Number(b.congregacao), mes = b.mes, k = chaveDe(dep, cong, mes), lim = limitesDe(e, mes);
  const r = e.relatorios.get(k) || vazio(), meus = R.papeisNoRelatorio(e.papeis, { departamentoId: dep, congregacaoNome: nomeDe(cong) }), pode = R.acoesDe(meus, paraAsAcoes(r), lim, e.hoje);
  const agora = utc(e.hoje, "21:14"), passo = (qual, papel, mais = {}) => r.trilha.push({ nivel: papel, acao: qual, comentario: null, quando: agora, quem: PERFIS[e.perfil].nome, correcoes: [], ...mais });
  const pronto = (mensagem) => { r.guardadoEm = agora; e.relatorios.set(k, r); return { corpo: { sucesso: true, mensagem, relatorio: relatorio(e, dep, cong, mes) } }; };
  const ler = () => {
    const v = b.valores ? R.lerValores(e.forms[dep], b.valores) : { ok: true, valores: {} }, s = b.domingos && Object.keys(b.domingos).length ? R.lerDomingos(e.forms[dep], b.domingos, `${mes}-01`, e.hoje) : { ok: true, domingos: {} };
    if (!v.ok) return v; if (!s.ok) return s;
    const extras = {}, valores = {};
    for (const [n, x] of Object.entries(v.valores)) (R.EXTRAS.some((y) => y.nome === n) ? extras : valores)[n] = x;
    return { ok: true, valores, extras, domingos: s.domingos };
  };
  if (acao === "guardar") {
    if (!pode.GUARDAR) return nao("Este relatório já não se preenche aqui.", 409);
    const x = ler(); if (!x.ok) return nao(x.mensagem);
    Object.assign(r.valores, x.valores); Object.assign(r.extras, x.extras); Object.assign(r.domingos, x.domingos);
    if (b.naContaDaIgreja !== undefined) r.naConta = b.naContaDaIgreja;
    return pronto("Guardado.");
  }
  if (acao === "comprovante") {
    if (!pode.GUARDAR && !pode.CORRIGIR && !pode.CORRIGIR_DINHEIRO) return nao("Agora não se manda comprovante.", 409);
    for (const x of r.comprovantes.filter((y) => y.destino === b.destino)) if (b.completa && x.situacao === "NAO_BATE") Object.assign(x, { situacao: "PENDENTE", valor: x.valorVisto }); else if (x.situacao !== "CONFERIDO" && !b.completa) x.fora = true;
    r.comprovantes = r.comprovantes.filter((x) => !x.fora);
    r.comprovantes.push({ id: ++e.proximo, destino: b.destino, situacao: "PENDENTE", valor: null, valorVisto: null, motivo: null, arquivo: b.comprovante.nome || "foto.jpg", enviadoEm: agora, conferidoEm: null });
    if (r.status !== "RASCUNHO") passo("ANEXOU", (pode.CORRIGIR || pode.CORRIGIR_DINHEIRO) ? meus[0].papel : "LOCAL", { comentario: `Comprovante: ${NOME_DO_DESTINO[b.destino]}${b.completa ? " (o que faltava)" : ""}` });
    return pronto("Comprovante anexado.");
  }
  if (acao === "enviar") {
    if (!pode.ENVIAR) return nao("Ainda não se envia.", 409);
    const m = fechar(e, dep, cong, mes, r), partes = partesDe(r, m.conta);
    if (m.domingosQueFaltam.length) return nao("Falta lançar os domingos.");
    for (const d of ["GERAL", "LOCAL"]) if (partes[d] === "FALTA") return nao(`Falta a foto do comprovante: ${NOME_DO_DESTINO[d]}.`);
    Object.assign(r, { status: pode.ENVIAR.vai, preenchidoNivel: pode.ENVIAR.papel, enviadoEm: agora, valores: m.valores, conta: m.conta });
    passo("ENVIOU", pode.ENVIAR.papel);
    return pronto("Relatório enviado.");
  }
  if (acao === "confirmar" || acao === "aceitar") {
    const p = pode[acao === "confirmar" ? "CONFIRMAR" : "ACEITAR"];
    if (!p) return nao("Este relatório já andou.", 409);
    r.status = p.vai; passo(acao === "confirmar" ? "CONFIRMOU" : "ACEITOU", p.papel);
    return pronto(acao === "confirmar" ? "Relatório confirmado." : "Aceito: ninguém muda mais.");
  }
  if (acao === "devolver") {
    if (!pode.DEVOLVER) return nao("Este relatório já andou.", 409);
    if (!R.lerMotivo(b.motivo)) return nao("Escreva o motivo da devolução (até 300 letras).");
    Object.assign(r, { status: "DEVOLVIDO", devolvidoAte: R.devolvidoAte(e.hoje) }); passo("DEVOLVEU", "SECRETARIA", { comentario: b.motivo });
    return pronto(`Devolvido à Geral do departamento, até ${r.devolvidoAte.slice(8)}/${r.devolvidoAte.slice(5, 7)}.`);
  }
  if (acao === "corrigir") {
    const p = pode.CORRIGIR || pode.CORRIGIR_DINHEIRO, x = ler();
    if (!p) return nao("Este relatório já andou.", 409);
    if (!R.lerMotivo(b.motivo)) return nao("Escreva o motivo da correção (até 300 letras).");
    if (!x.ok) return nao(x.mensagem);
    const correcoes = [], ver = (campo, domingo, antes, depois, moeda) => { if (antes !== depois) correcoes.push({ campo, domingo, antes: moeda ? antes / 100 : antes, depois: moeda ? depois / 100 : depois }); };
    for (const [n, v] of Object.entries(x.valores)) ver(n, null, r.valores[n] || 0, v, e.forms[dep].find((y) => y.nome === n).tipo === "MOEDA");
    for (const [n, v] of Object.entries(x.extras)) ver(n, null, r.extras[n] || 0, v);
    for (const [n, v] of Object.entries(x.domingos)) for (const y of Object.keys(v)) ver(y, Number(n), (r.domingos[n] || {})[y] || 0, v[y]);
    if (!correcoes.length) return nao("Nada mudou: corrija pelo menos um número.");
    Object.assign(r.valores, x.valores); Object.assign(r.extras, x.extras); Object.assign(r.domingos, x.domingos);
    const m = fechar(e, dep, cong, mes, r);
    r.valores = m.valores; r.conta = m.conta;
    for (const y of r.comprovantes) if (y.situacao === "NAO_BATE" && y.valorVisto === (y.destino === "GERAL" ? m.conta.geral : m.conta.local)) Object.assign(y, { situacao: "PENDENTE", valor: y.valorVisto });
    passo("CORRIGIU", p.papel, { comentario: b.motivo, correcoes });
    r.status = p.vai; if (p.vai === "ACEITO") passo("ACEITOU", "SECRETARIA");
    return pronto(p.vai === "ACEITO" ? "Corrigido e aceito." : "Corrigido, com o motivo.");
  }
  return null;
}

function fila(e, q, mes) {
  const a = alcance(e, q, mes), itens = a.lista.flatMap(({ d, g, r, item }) => {
    const acao = ["ACEITAR", "CONFIRMAR"].find((x) => item.acoes.includes(x));
    if (!acao) return [];
    const pontos = R.pontosParaOlhar({ campos: e.forms[d.id], partes: partesDe(r, r.conta), corrigidoPeloLocal: r.trilha.some((p) => p.nivel === "LOCAL" && p.acao === "CORRIGIU"), valores: r.valores, anteriores: anteriorDe(e, d.id, g.id, mes) });
    return [{ departamento: d.id, sigla: d.sigla, congregacao: g.id, congregacaoNome: g.nome, area: g.area, situacao: item.situacao, acao, preenchidoPor: r.preenchidoNivel, enviadoEm: r.enviadoEm, total: r.conta.total, paraGeral: r.conta.geral,
      mudancasDaArea: r.trilha.filter((p) => p.nivel === "AREA").reduce((s, p) => s + p.correcoes.length, 0), pontos }];
  });
  return { sucesso: true, hoje: e.hoje, mes, limites: limitesDe(e, mes), departamentos: a.departamentos, de: a.lista.length, aceitos: a.lista.filter((x) => x.item.situacao === "ACEITO").length, semNadaParaOlhar: itens.filter((x) => x.acao === "ACEITAR" && !x.pontos.length).length, itens };
}
/** uma linha por relatório aceito do mês, como depPainelDb.aceitos */
const linhasDe = (e, a, mes) => a.lista.flatMap(({ d, g }) => {
  const r = e.relatorios.get(chaveDe(d.id, g.id, mes));
  if (!r || r.status !== "ACEITO") return [];
  const v = r.valores, x = r.extras;
  return [{ mes, departamentoId: d.id, sigla: d.sigla, congregacaoId: g.id, congregacao: g.nome, areaId: g.areaId, area: g.area, emComunhao: v.membrosEmComunhao || 0, semComunhao: v.membrosSemComunhao || 0, congregados: v.congregados || 0, casas: v.casasVisitadas || 0,
    evangelizados: (v.criancasEvangelizadas || 0) + (v.jovensEvangelizados || 0) + (v.pessoasEvangelizadas || 0), presentes: v.alunosPresentes || 0, aulas: v.ebdsRealizadas || 0, integracao: (x.integracaoConversao || 0) + (x.integracaoReconciliacao || 0) + (x.integracaoDeOutraIgreja || 0),
    eventosLocal: x.eventosLocal || 0, eventosArea: x.eventosArea || 0, eventosGeral: x.eventosGeral || 0, total: r.conta.total, geral: r.conta.geral || 0, local: r.conta.local || 0, valores: v }];
});
function consolidado(e, q, mes) {
  const a = alcance(e, q, mes), antes = L.mesAnterior(`${mes}-01`).slice(0, 7), agora = linhasDe(e, a, mes), velhas = linhasDe(e, a, antes), soma = (l, d, n) => l.filter((x) => x.departamentoId === d).reduce((s, x) => s + (x.valores[n] || 0), 0);
  return { sucesso: true, mes, mesAnterior: antes, departamentos: a.departamentos, congregacoes: a.congregacoes, de: a.lista.length, ...C.consolidar({ agora, antes: velhas, nivel: C.nivelDaVista(a.congregacoes) }),
    contam: a.departamentos.map((d) => ({ departamento: d.id, sigla: d.sigla, campos: agora.some((x) => x.departamentoId === d.id) ? e.forms[d.id].map((x) => ({ nome: x.nome, rotulo: x.rotulo, grupo: x.grupo, tipo: x.tipo, agora: soma(agora, d.id, x.nome),
      antes: velhas.some((y) => y.departamentoId === d.id) ? soma(velhas, d.id, x.nome) : null })) : [] })) };
}
function meses(e, q, ate) {
  const a = alcance(e, q, ate), lista = [];
  for (let m = "2027-01"; m <= ate; m = L.mesSeguinte(`${m}-01`).slice(0, 7)) lista.push({ mes: m, ...C.somar(linhasDe(e, a, m)) });
  return { sucesso: true, nivel: C.nivelDaVista(a.congregacoes), departamentos: a.departamentos, congregacoes: a.congregacoes, de: a.lista.length, meses: lista.slice(-12) };
}

// ---- as regras da Secretaria Geral, como depRegrasDb ----
const mudavel = (x) => R.digitavel(x) && !x.semanal && x.nome !== "contribuintes";
const versaoDe = (valeDesde, campos) => ({ valeDesde, campos: campos.map((x) => ({ nome: x.nome, rotulo: x.rotulo, grupo: x.grupo, tipo: x.tipo, porDomingo: x.semanal, vem: x.automatico ? "CADASTRO" : !R.digitavel(x) ? "CONTA" : x.comportamento === "ESTADO" ? "MES_ANTERIOR" : "ANOTA", mudavel: mudavel(x) })) });
const camposDe = (e, dep) => R.mesDaMudanca(e.hoje, [...e.relatorios.keys()].some((k) => k.startsWith(`${dep}/`) && k.endsWith(e.hoje.slice(0, 7)))).slice(0, 7);
const rateioDe = (e, dep) => (!e.rateios[dep].length ? "2027-01" : [...e.relatorios].some(([k, r]) => k.startsWith(`${dep}/`) && r.status !== "RASCUNHO") ? e.hoje.slice(0, 7) : e.rateios[dep][0].valeDesde);
function regras(e) {
  const a = alcance(e, {}, "2027-01");
  return { sucesso: true, editar: e.papeis.some((p) => p.papel === "SECRETARIA"), prazosDe: R.mesDaMudanca(e.hoje, false).slice(0, 7), prazos: e.prazos, departamentos: a.departamentos.map((d) => ({ ...d, formulario: versaoDe("2027-01", e.forms[d.id]),
    depois: e.depois && e.depois[d.id] ? versaoDe(e.depois[d.id].valeDesde, e.depois[d.id].campos) : null, camposDe: camposDe(e, d.id), rateioDe: rateioDe(e, d.id), rateios: e.rateios[d.id].map((r) => ({ ...r, texto: D.textoDaRegra(r) })) })) };
}
function mudarRegra(e, acao, b) {
  if (!e.papeis.some((p) => p.papel === "SECRETARIA")) return nao("Só a Secretaria Geral muda as regras.", 403);
  const feito = (mes) => ({ corpo: { sucesso: true, valeDesde: mes, mensagem: `Vale a partir do relatório de ${L.nomeDoMes(`${mes}-01`)} de ${mes.slice(0, 4)}.` } });
  if (acao === "prazos") {
    const l = R.lerPrazos(b), mes = R.mesDaMudanca(e.hoje, false).slice(0, 7);
    if (!l.ok) return nao(l.mensagem);
    e.prazos = [{ valeDesde: mes, ...l.prazos }, ...e.prazos.filter((p) => p.valeDesde !== mes)];
    return feito(mes);
  }
  if (acao === "rateio") {
    const l = D.lerRegra(b), mes = rateioDe(e, b.departamento);
    if (!l.ok) return nao(l.mensagem);
    e.rateios[b.departamento] = [{ id: ++e.proximo, valeDesde: mes, ...l.regra }, ...e.rateios[b.departamento].filter((r) => r.valeDesde !== mes)];
    return feito(mes);
  }
  const mes = camposDe(e, b.departamento), campos = ((e.depois = e.depois || {})[b.departamento] || { campos: e.forms[b.departamento] }).campos.map((x) => ({ ...x }));
  if (!b.campo) { const l = R.lerCampoNovo(b, campos.map((x) => x.nome)); if (!l.ok) return nao(l.mensagem); const i = campos.map((x) => x.grupo).lastIndexOf(l.campo.grupo); campos.splice(i < 0 ? campos.length : i + 1, 0, { ...l.campo, automatico: false, semanal: false }); }
  else {
    const i = campos.findIndex((x) => x.nome === b.campo);
    if (i < 0 || !mudavel(campos[i])) return nao("Este campo vem do cadastro ou da conta: não se muda aqui.");
    if (b.retirar) campos.splice(i, 1); else Object.assign(campos[i], { rotulo: R.lerRotulo(b.rotulo), comportamento: R.lerOrigem(b.vem) });
  }
  e.depois[b.departamento] = { valeDesde: mes, campos };
  return feito(mes);
}

// ---- a Tesouraria Geral: os comprovantes, como depComprovantesDb.painel ----
const fotoFalsa = (valor, dia) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="190" font-family="sans-serif"><rect width="300" height="190" fill="#fff"/><text x="18" y="34" font-size="14" font-weight="bold" fill="#0F766E">Banco · Pix enviado</text><text x="18" y="74" font-size="26" font-weight="bold" fill="#0A2342">${valor}</text><text x="18" y="102" font-size="13" fill="#555">${dia}/2027, 19h40</text><text x="18" y="160" font-size="13" fill="#555">para IEADESPA (conta geral)</text></svg>`)}`;
function comprovantes(e, mes) {
  const fila = [], lancados = [];
  for (const [k, r] of [...e.relatorios].sort((a, b) => a[0].slice(-7).localeCompare(b[0].slice(-7)))) {
    if (r.status === "RASCUNHO") continue;
    const [dep, cong, doMes] = k.split("/"), d = DEPS[dep - 1], g = CONGS[cong - 1], regra = e.regras[dep], envio = r.trilha.find((p) => p.acao === "ENVIOU");
    for (const destino of ["GERAL", "LOCAL"]) {
      const fotos = r.comprovantes.filter((x) => x.destino === destino), parte = destino === "GERAL" ? r.conta.geral || 0 : r.naConta ? r.conta.local || 0 : 0;
      if (!fotos.length) continue;
      const v = D.valoresParaLancar(parte, fotos), pronta = { mes: doMes, destino, departamento: { id: d.id, nome: d.nome, sigla: d.sigla }, congregacao: { id: g.id, nome: g.nome }, total: r.conta.total, parte,
        conta: D.textoDaConta(destino, { total: r.conta.total, geral: r.conta.geral || 0, contribuintes: r.valores.contribuintes || 0, regra }), enviado: { em: envio.quando, por: envio.quem, nivel: envio.nivel }, limiteDoLocal: limitesDe(e, doMes).local,
        situacao: D.situacaoDaParte(parte, fotos), comprovantes: fotos.map((x) => ({ ...x, tipoDoArquivo: "image/jpeg", conferidoPor: x.conferidoEm ? "João da Silva" : null, esperado: (v.itens.find((i) => i.id === x.id) || {}).valor || x.valor })) };
      if (fotos.some((x) => x.situacao !== "CONFERIDO")) fila.push(pronta);
      if (doMes === mes && fotos.some((x) => x.situacao === "CONFERIDO")) lancados.push({ ...pronta, comprovantes: pronta.comprovantes.filter((x) => x.situacao === "CONFERIDO") });
    }
  }
  const conta = (l, s) => l.flatMap((p) => p.comprovantes).filter((x) => x.situacao === s).length, soma = (q) => lancados.filter((p) => p.destino === q).reduce((t, p) => t + p.comprovantes.reduce((u, x) => u + x.valor, 0), 0);
  return { sucesso: true, hoje: e.hoje, mes, fila, lancados, numeros: { esperam: conta(fila, "PENDENTE"), naoBatem: conta(fila, "NAO_BATE"), lancados: conta(lancados, "CONFERIDO"), nosGerais: soma("GERAL"), nosLocais: soma("LOCAL") } };
}
function tesouraria(e, metodo, acao, q, b, mes) {
  if (metodo === "GET" && !acao) return { corpo: comprovantes(e, mes) };
  const id = Number(metodo === "GET" ? q.id : b.id), r = [...e.relatorios.values()].find((x) => x.comprovantes.some((k) => k.id === id)), k = r && r.comprovantes.find((x) => x.id === id);
  if (!k) return nao("Registro não encontrado.", 404);
  const parte = k.destino === "GERAL" ? r.conta.geral : r.conta.local, irmaos = r.comprovantes.filter((x) => x.destino === k.destino), v = D.valoresParaLancar(parte, irmaos), agora = utc(e.hoje, "15:00");
  if (acao === "foto") return { corpo: { sucesso: true, url: fotoFalsa(reais(k.naFoto ?? k.valorVisto ?? k.valor ?? parte), "05/03"), tipo: "image/jpeg", arquivo: k.arquivo } };
  if (acao === "conferir") {
    if (k.situacao !== "PENDENTE") return nao("Este comprovante já foi conferido.", 409);
    if (!v.ok) return nao("Os comprovantes desta parte não somam a conta do relatório. Marque o que não bate.", 409);
    for (const i of v.itens) Object.assign(irmaos.find((x) => x.id === i.id), { situacao: "CONFERIDO", valor: i.valor, conferidoEm: agora });
    return { corpo: { sucesso: true, mensagem: `Conferido: ${reais(parte)} no centro de custo.` } };
  }
  if (acao === "nao-bate") {
    if (!R.lerMotivo(b.motivo)) return nao("Escreva o que não bateu (até 300 letras).");
    Object.assign(k, { situacao: "NAO_BATE", motivo: b.motivo, valorVisto: D.lerDinheiro(b.valorVisto), conferidoEm: agora });
    return { corpo: { sucesso: true, avisados: 4, mensagem: "Marcado: nada foi lançado, e a congregação foi avisada." } };
  }
  if (acao === "estornar") {
    if (!R.lerMotivo(b.motivo)) return nao("Escreva o motivo do estorno.");
    Object.assign(k, { situacao: "PENDENTE", valor: null, conferidoEm: null });
    return { corpo: { sucesso: true, mensagem: "Estornado." } };
  }
  return null;
}

/** a resposta de um pedido; null = não é daqui */
function responder(e, metodo, url, corpo) {
  const t = /^\/api\/financeiro\/comprovantes-departamentos(?:\/([a-z-]+))?$/.exec(url.pathname);
  if (t) {
    const q = Object.fromEntries(url.searchParams);
    e.pedidos.push({ metodo, caminho: `comprovantes/${t[1] || ""}`, q, corpo });
    return e.falhar === "comprovantes" ? nao("Não deu para ler agora.", 500) : tesouraria(e, metodo, t[1] || "", q, corpo || {}, q.mes || "2027-02");
  }
  // o módulo Financeiro abre no Painel: as leituras dele, zeradas, e nenhum bloco de recibo
  const doPainel = respostasDoPainel("geral", "zerado")[url.pathname];
  if (doPainel) return doPainel;
  if (url.pathname === "/api/financeiro/blocos") return { corpo: { sucesso: true, blocos: [], total: 0, pagina: 1, porPagina: 50, resumo: { tipo: "lote", lote: null }, escopo: { geral: true, congregacoes: CONGS.length, area: null, congregacao: null } } };
  const m = /^\/api\/departamentos\/([a-z-]+)$/.exec(url.pathname);
  if (!m) return null;
  const q = Object.fromEntries(url.searchParams), acao = m[1], hojeMes = e.hoje.slice(0, 7), mes = q.mes || (Number(e.hoje.slice(8)) <= 25 && hojeMes > "2027-01" ? L.mesAnterior(`${hojeMes}-01`).slice(0, 7) : hojeMes);
  e.pedidos.push({ metodo, caminho: `departamentos/${acao}`, q, corpo });
  if (e.falhar === acao) return nao("Não deu para ler agora.", 500);
  if (metodo === "GET") {
    if (acao === "painel") {
      const a = alcance(e, q, mes), itens = a.lista.map((x) => x.item), lim = limitesDe(e, mes);
      return { corpo: { sucesso: true, hoje: e.hoje, mes, papel: [...R.PAPEIS, "VE"].find((p) => a.lista.some((x) => x.meus[0].papel === p)) || null, limites: lim, vezDe: R.vezDePreencher(lim, e.hoje), departamentos: a.departamentos, congregacoes: a.congregacoes,
        numeros: contar(itens), porDepartamento: porGrupo(itens, (x) => x.departamento, (x) => x.sigla), porArea: porGrupo(itens, (x) => x.areaId, (x) => x.area), pessoas: a.departamentos.length === 1 && a.departamentos[0].tipo === "DEPARTAMENTO" ? a.lista.reduce((s, x) => s + Object.values(contagens(x.d.id, x.g.id)).reduce((t, v) => t + v, 0), 0) : null,
        ...(q.itens ? { itens: a.lista.map((x) => comLembrete(e, x, mes)) } : {}) } };
    }
    if (acao === "relatorio") { const r = relatorio(e, Number(q.departamento), Number(q.congregacao), q.mes); return r ? { corpo: r } : nao("Registro não encontrado.", 404); }
    if (acao === "foto") return { corpo: { sucesso: true, url: "/icons/icon-192.png" } };
    if (acao === "regras") return { corpo: regras(e) };
    if (acao === "fila") return { corpo: fila(e, q, mes) };
    if (acao === "consolidado") return { corpo: consolidado(e, q, mes) };
    if (acao === "meses") return { corpo: meses(e, q, q.ate || mes) };
    return null;
  }
  if (["campo", "rateio", "prazos"].includes(acao)) return mudarRegra(e, acao, corpo || {});
  if (acao === "aceitar-lote") {
    const itens = fila(e, corpo, corpo.mes).itens.filter((x) => x.acao === "ACEITAR" && !x.pontos.length);
    for (const i of itens) { const r = e.relatorios.get(chaveDe(i.departamento, i.congregacao, corpo.mes)); r.status = "ACEITO"; r.trilha.push({ nivel: "SECRETARIA", acao: "ACEITOU", comentario: null, quando: utc(e.hoje, "15:48"), quem: PERFIS[e.perfil].nome, correcoes: [] }); }
    return { corpo: { sucesso: true, aceitos: itens.length, mensagem: itens.length === 1 ? "1 relatório aceito." : `${itens.length} relatórios aceitos.` } };
  }
  if (acao === "lembrar") {
    const x = itemDe(e, DEPS[corpo.departamento - 1], CONGS[corpo.congregacao - 1], corpo.mes), k = JSON.stringify(corpo), antes = (e.lembrados = e.lembrados || new Set()).has(k);
    if (!comLembrete(e, x, corpo.mes).podeLembrar) return nao("Este relatório não espera mais o líder local.", 409);
    e.lembrados.add(k);
    return { corpo: { sucesso: true, mensagem: antes ? `${x.item.lider} já recebeu o lembrete hoje.` : `Lembrete enviado: ${x.item.lider}.` } };
  }
  return gravar(e, acao, corpo || {});
}

module.exports = { novoEstado, por, encher, responder, VILA_NOVA, PERFIS, CONGS, DEPS, reais, chaveDe, utc };
