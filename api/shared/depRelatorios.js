// shared/depRelatorios.js (#194, 22/12/2026) — a REGRA PURA dos relatórios dos departamentos e das secretarias (r39, aprovada em 18/12/2026; P1 a P7 na
// issue): os limites, as chancelas, os papéis, o que se digita, a EBD domingo a domingo e o fechamento dos números do mês. O dinheiro: depDinheiro.js.
//
// - Os dias são LIMITES, não esperas: cada um age assim que o passo de antes acontece. O local até o dia 10; se não mandou, a área preenche até o 15 e vai
//   direto à Geral do departamento; depois a Geral, até o 20; depois a Secretaria Geral, que aceita, corrige e trava, ou devolve com 3 dias.
// - Quem confere e passa do limite não segura o relatório: ele segue sozinho. Isso é conta na leitura (situacaoEfetiva), sem robô.
// - Quem enviou não edita mais. Toda correção pede o motivo e guarda o número antigo. Aceito, ninguém muda.
const L = require("./finLancamentos");
const dinheiro = require("./depDinheiro");
const { CAMPOS_EVENTOS, CAMPOS_INTEGRACAO } = require("./relatoriosDepartamentais");

const COMECO = "2027-01-01";   // os relatórios começam do zero em 2027 (decisão de 18/12/2026)
const SITUACOES = ["RASCUNHO", "NA_AREA", "NA_GERAL", "NA_SECRETARIA", "DEVOLVIDO", "ACEITO"];
const PAPEIS = ["SECRETARIA", "GERAL", "AREA", "LOCAL"];   // do mais alto ao mais baixo; "VE" (o pastor de área) só vê
const DIAS_DA_DEVOLUCAO = 3;
const MAX_NUMERO = 999999;
const MAX_MOTIVO = 300;
const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// ---- os limites ----

/** a regra (campos, rateio ou prazo) que vale no mês: a mais nova que já tinha começado; null se nenhuma */
const vigente = (lista, mes) => lista.reduce((m, x) => (x.valeDesde <= mes && (!m || x.valeDesde > m.valeDesde) ? x : m), null);

/** os dias do relatório do mês: começa a se preencher no dia 1º do próprio mês e se envia a partir do dia 1º do seguinte (`abre`) */
function limites(mes, prazo) {
  const seguinte = L.mesSeguinte(mes);
  const dia = (n) => `${seguinte.slice(0, 7)}-${String(n).padStart(2, "0")}`;
  return { comeca: mes, abre: seguinte, local: dia(prazo.local), area: dia(prazo.area), geral: dia(prazo.geral), secretaria: dia(prazo.secretaria) };
}

function lerPrazos(d) {
  const p = {};
  let antes = 0;
  for (const k of ["local", "area", "geral", "secretaria"]) {
    const n = objeto(d) ? d[k] : null;
    if (!Number.isInteger(n) || n <= antes || n > 28) return { ok: false, mensagem: "Os quatro dias vão de 1 a 28, um depois do outro: o local, a área, a Geral do departamento e a Secretaria Geral." };
    p[k] = antes = n;
  }
  return { ok: true, prazos: p };
}

function somarDias(dia, n) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const devolvidoAte = (hoje) => somarDias(hoje, DIAS_DA_DEVOLUCAO);

/** onde o relatório está hoje, contando os limites que já passaram */
function situacaoEfetiva(r, lim, hoje) {
  let s = r.status;
  if (s === "DEVOLVIDO" && r.devolvidoAte && hoje > r.devolvidoAte) return "NA_SECRETARIA";
  if (s === "NA_AREA" && hoje > lim.area) s = "NA_GERAL";
  if (s === "NA_GERAL" && hoje > lim.geral) s = "NA_SECRETARIA";
  return s;
}
/** de quem é a vez de preencher o relatório que ninguém enviou */
const vezDePreencher = (lim, hoje) => (hoje <= lim.local ? "LOCAL" : hoje <= lim.area ? "AREA" : hoje <= lim.geral ? "GERAL" : "SECRETARIA");

const DESTINO_DO_ENVIO = Object.freeze({ LOCAL: "NA_AREA", AREA: "NA_GERAL", GERAL: "NA_SECRETARIA", SECRETARIA: "NA_SECRETARIA" });

/** o que o papel pode agora: { ação: a situação para onde o relatório vai }.
 *  r = { status, preenchidoNivel, devolvidoAte, naoBate (há comprovante que não bate, ou que falta depois de enviado) } */
function acoesDoPapel(papel, r, lim, hoje) {
  if (!PAPEIS.includes(papel)) return {};
  const s = situacaoEfetiva(r, lim, hoje);
  if (s === "RASCUNHO") {
    if (hoje < lim.comeca || vezDePreencher(lim, hoje) !== papel) return {};
    return hoje < lim.abre ? { GUARDAR: s } : { GUARDAR: s, ENVIAR: DESTINO_DO_ENVIO[papel] };
  }
  if (s === "ACEITO") return {};
  if (papel === "SECRETARIA") return s === "NA_SECRETARIA" ? { ACEITAR: "ACEITO", CORRIGIR: "ACEITO", DEVOLVER: "DEVOLVIDO" } : {};
  if (papel === "GERAL") {
    if (s === "NA_GERAL" || s === "DEVOLVIDO") return { CONFIRMAR: "NA_SECRETARIA", CORRIGIR: "NA_SECRETARIA" };
    return s === "NA_SECRETARIA" && hoje <= lim.geral && ["LOCAL", "AREA"].includes(r.preenchidoNivel) ? { CORRIGIR: "NA_SECRETARIA" } : {};
  }
  if (papel === "AREA") {
    if (hoje > lim.area || !["LOCAL", "AREA"].includes(r.preenchidoNivel)) return {};
    if (s === "NA_AREA") return { CONFIRMAR: "NA_GERAL", CORRIGIR: "NA_GERAL" };
    return s === "NA_GERAL" ? { CORRIGIR: "NA_GERAL" } : {};
  }
  return r.naoBate && r.preenchidoNivel === "LOCAL" && hoje <= lim.local ? { CORRIGIR_DINHEIRO: s } : {};
}

/** o motivo da correção ou da devolução, aparado; null se faltou ou passou do tamanho */
function lerMotivo(v) {
  const t = typeof v === "string" ? v.trim() : "";
  return t && t.length <= MAX_MOTIVO ? t : null;
}

// ---- os papéis: do cargo posto na Estrutura (a concessão da sessão), nunca de uma lista de nomes; uma concessão nunca empresta alcance à outra ----

function papelDaConcessao(c) {
  const todas = c.escopoCongregacoes === "TODAS", dep = Number(c.departamentoId) || null;
  if (c.escopoExtensaoNome || (!todas && !Array.isArray(c.escopoCongregacoes))) return null;
  let papel = null;
  if (c.nivel === "GLOBAL" && todas && !dep) papel = "SECRETARIA";
  else if (c.nivel === "DEPARTAMENTO" && todas && dep) papel = "GERAL";
  else if (c.nivel === "AREA" && !todas) papel = dep ? "AREA" : "VE";
  else if (c.nivel === "CONGREGACAO" && !todas) papel = "LOCAL";
  return papel && { papel, departamentoId: dep, congregacoes: c.escopoCongregacoes };
}
/** os papéis de quem pergunta: as concessões da visão da permissão "relatorios_departamentais" (auth.concessoesDaVisao) */
const papeisDe = (concessoes) => concessoes.map(papelDaConcessao).filter(Boolean);
/** os papéis que alcançam este relatório, do mais alto ao mais baixo */
function papeisNoRelatorio(papeis, { departamentoId, congregacaoNome }) {
  const ordem = [...PAPEIS, "VE"];
  return papeis.filter((p) => (!p.departamentoId || p.departamentoId === Number(departamentoId)) && (p.congregacoes === "TODAS" || p.congregacoes.includes(congregacaoNome)))
    .sort((a, b) => ordem.indexOf(a.papel) - ordem.indexOf(b.papel));
}
/** as ações de quem alcança o relatório por um ou mais papéis: { ação: { papel, vai } } (vale o papel mais alto que pode) */
function acoesDe(papeis, r, lim, hoje) {
  const todas = {};
  for (const p of papeis) for (const [acao, vai] of Object.entries(acoesDoPapel(p.papel, r, lim, hoje))) if (!tem(todas, acao)) todas[acao] = { papel: p.papel, vai };
  return todas;
}

// ---- o que se digita ----

const EXTRAS = [...CAMPOS_EVENTOS, ...CAMPOS_INTEGRACAO].map((c) => ({ nome: c.nomeCampo, rotulo: c.rotulo, coluna: c.coluna, tipo: "INTEIRO" }));
const SO_CONTA = new Set(["mensalidades", "alunosAusentes", "ebdsRealizadas"]);
const digitavel = (c) => !c.automatico && !SO_CONTA.has(c.nome);

function lerNumero(v) {
  if (v === "" || v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,6}$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= MAX_NUMERO ? n : null;
}

function lerCampos(aceitos, corpo) {
  if (!objeto(corpo)) return { ok: false, mensagem: "Confira os números do relatório." };
  const valores = {};
  for (const k of Object.keys(corpo)) {
    const c = aceitos.find((x) => x.nome === k);
    if (!c) return { ok: false, mensagem: "Um dos números não se digita: ele vem do cadastro ou da conta." };
    const v = c.tipo === "MOEDA" ? dinheiro.lerDinheiro(corpo[k]) : lerNumero(corpo[k]);
    if (v === null) return { ok: false, mensagem: `Confira “${c.rotulo}”.`, campo: c.nome };
    valores[k] = v;
  }
  return { ok: true, valores };
}
/** os números do mês (sem os de cada domingo), os eventos e a integração; só entra o que veio */
const lerValores = (campos, corpo) => lerCampos([...campos.filter((c) => digitavel(c) && !c.semanal), ...EXTRAS], corpo);

// ---- a EBD: cada domingo tem os SEUS matriculados ----

function domingosDoMes(mes) {
  const lista = [];
  for (let d = mes; d < L.mesSeguinte(mes); d = somarDias(d, 1)) if (new Date(`${d}T00:00:00Z`).getUTCDay() === 0) lista.push(d);
  return lista;
}
/** { "1": { alunosMatriculados, alunosPresentes, ... }, "2": { naoTeve: true } } → os valores de cada domingo, com os ausentes e as EBDs por conta */
function lerDomingos(campos, corpo, mes, hoje) {
  const nao = (mensagem) => ({ ok: false, mensagem });
  const semanais = campos.filter((c) => c.semanal);
  if (!semanais.length) return nao("Este relatório não é por domingo.");
  if (!objeto(corpo)) return nao("Confira os números dos domingos.");
  const dias = domingosDoMes(mes), domingos = {};
  for (const n of Object.keys(corpo)) {
    const dia = /^[1-5]$/.test(n) ? dias[Number(n) - 1] : null;
    if (!dia) return nao("Este mês não tem esse domingo.");
    if (dia > hoje) return nao(`O domingo ${dia.slice(8)}/${dia.slice(5, 7)} ainda não chegou.`);
    if (objeto(corpo[n]) && corpo[n].naoTeve === true) { domingos[n] = { ebdsRealizadas: 0 }; continue; }
    const r = lerCampos(semanais.filter(digitavel), corpo[n]);
    if (!r.ok) return r;
    const { alunosMatriculados: m, alunosPresentes: p } = r.valores;
    if (m === undefined || p === undefined) return nao("Cada domingo tem os matriculados e os presentes.");
    if (p > m) return nao(`No domingo ${dia.slice(8)}/${dia.slice(5, 7)}, os presentes passam dos matriculados.`);
    domingos[n] = { ...r.valores, alunosAusentes: m - p, ebdsRealizadas: 1 };
  }
  return { ok: true, domingos };
}
/** o mês de um campo semanal: os matriculados do último domingo com aula; os outros, somados */
function mesDoSemanal(nome, domingos) {
  const v = Object.keys(domingos).sort().map((n) => domingos[n][nome]).filter((x) => x !== undefined);
  return nome === "alunosMatriculados" ? v[v.length - 1] || 0 : v.reduce((s, x) => s + x, 0);
}

// ---- o mês fechado ----

/** todos os números do relatório: o que se digitou, o do mês anterior (o que é ESTADO), o do cadastro e a conta do dinheiro.
 *  `emBranco`: o que ninguém preencheu (vale zero; a tela avisa); `domingosQueFaltam`: na EBD, os que impedem o envio */
function fecharMes({ campos, valores = {}, domingos = {}, anteriores = null, contagens = null, regra, mes }) {
  const fim = {}, emBranco = [];
  const semMensalidade = !!regra && !regra.mensalidade;
  for (const c of campos) {
    if (c.automatico) fim[c.nome] = (contagens && contagens[c.nome]) || 0;
    else if (c.semanal) fim[c.nome] = mesDoSemanal(c.nome, domingos);
    else if (c.nome === "contribuintes" && semMensalidade) fim[c.nome] = 0;
    else if (valores[c.nome] !== undefined) fim[c.nome] = valores[c.nome];
    else if (c.comportamento === "ESTADO" && anteriores && anteriores[c.nome] !== undefined) fim[c.nome] = anteriores[c.nome];
    else { fim[c.nome] = 0; if (digitavel(c)) emBranco.push(c.nome); }
  }
  const entradas = campos.filter((c) => c.grupo === "FINANCEIRO" && c.tipo === "MOEDA" && c.nome !== "mensalidades").reduce((s, c) => s + fim[c.nome], 0);
  const conta = dinheiro.contaDoMes({ entradas, contribuintes: fim.contribuintes || 0, regra });
  if (tem(fim, "mensalidades")) fim.mensalidades = conta.mensalidades;
  const semanal = campos.some((c) => c.semanal);
  return { valores: fim, conta, emBranco, domingosQueFaltam: semanal ? domingosDoMes(mes).map((_, i) => i + 1).filter((n) => !domingos[n]) : [] };
}

// ---- o painel do mês ----

/** a sigla como a tela mostra: o código do catálogo ("ACAO_DA_FE") nunca aparece */
const SIGLAS = new Map([["ACAO_DA_FE", "Ação da Fé"], ["FAMILIA", "Família"]]);
const siglaNaTela = (sigla, nome) => SIGLAS.get(sigla) || (sigla && !sigla.includes("_") ? sigla : nome);
/** o que ainda falta num rascunho (os totais que o banco soma): os domingos lançados, as ações e a foto de cada parte a comprovar (a da Geral; e a do local,
 *  quando ele fica na conta da igreja). `comprovantes`: em quantas das duas partes já há foto */
function faltaNoRascunho(x, mes) {
  const daGeral = x.rateio === "PERCENTUAL" || (x.rateio === "POR_CONTRIBUINTE" && x.contribuintes > 0), doLocal = x.naConta && !(x.rateio === "PERCENTUAL" && x.percentual === 100);
  return { domingos: x.porDomingo ? [x.domingos, domingosDoMes(mes).length] : null, semAcoes: !!x.temAcoes && !x.acoes, semFoto: x.dinheiro > 0 && x.comprovantes < Number(daGeral) + Number(!!doLocal) };
}
/** lembrar o líder local: o mês já abriu, ninguém enviou e o prazo dele não passou */
const podeLembrar = (r, lim, hoje) => r.status === "RASCUNHO" && hoje >= lim.abre && hoje <= lim.local;

// ---- o que a Secretaria Geral olha antes de aceitar ----

function pontosParaOlhar({ campos, partes, corrigidoPeloLocal, valores, anteriores }) {
  const pontos = [];
  for (const [destino, s] of Object.entries(partes)) if (!["CONFERIDO", "NAO_PRECISA"].includes(s)) pontos.push({ tipo: "COMPROVANTE", destino, situacao: s });
  if (corrigidoPeloLocal) pontos.push({ tipo: "CORRIGIDO" });
  for (const c of campos) {
    const agora = valores[c.nome], antes = anteriores ? anteriores[c.nome] : undefined;
    if (c.tipo === "MOEDA" || agora === undefined || antes === undefined) continue;
    const maior = Math.max(agora, antes), menor = Math.min(agora, antes);
    if (maior - menor >= 10 && maior >= 3 * menor) pontos.push({ tipo: "FORA_DO_COMUM", campo: c.nome, rotulo: c.rotulo, antes, agora });
  }
  return pontos;
}

// ---- o que a Secretaria Geral muda pela tela ----

const GRUPOS_NOVOS = Object.freeze({ __proto__: null, ACOES: 1, CONTAGEM: 1 });
const ORIGENS = Object.freeze({ __proto__: null, MES_ANTERIOR: "ESTADO", ANOTA: "FLUXO" });
const TIPOS_DE_CAMPO = Object.freeze({ __proto__: null, NUMERO: "INTEIRO", DINHEIRO: "MOEDA" });
const MAX_ROTULO = 80;

const lerRotulo = (v) => { const t = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : ""; return t && t.length <= MAX_ROTULO && /[\p{L}\d]/u.test(t) ? t : null; };
const lerOrigem = (v) => (typeof v === "string" && ORIGENS[v]) || null;
/** o nome interno de um campo novo: começa por "c_", para nunca bater com os campos da casa; `usados`: os nomes que o formulário já teve */
function nomeDoCampo(rotulo, usados) {
  const palavras = rotulo.normalize("NFD").replace(/[^\w\s]|_/g, "").toLowerCase().split(/\s+/).filter(Boolean);
  const base = `c_${palavras.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1) : x)).join("")}`.slice(0, 50);
  let nome = base;
  for (let n = 2; usados.includes(nome); n++) nome = `${base}${n}`;
  return nome;
}
function lerCampoNovo(d, usados) {
  const nao = (mensagem) => ({ ok: false, mensagem });
  const rotulo = lerRotulo(d.rotulo), comportamento = lerOrigem(d.vem), tipo = typeof d.tipo === "string" ? TIPOS_DE_CAMPO[d.tipo] : null;
  if (!rotulo) return nao(`Escreva o nome do campo (até ${MAX_ROTULO} letras).`);
  if (typeof d.grupo !== "string" || !GRUPOS_NOVOS[d.grupo]) return nao("Escolha o grupo: Ações ou Quantos são.");
  if (!comportamento) return nao("Escolha de onde vem: do mês anterior ou anota todo mês.");
  if (!tipo) return nao("Escolha o tipo: número ou dinheiro.");
  return { ok: true, campo: { nome: nomeDoCampo(rotulo, usados), rotulo, grupo: d.grupo, comportamento, tipo } };
}
/** desde que mês vale a mudança: o de agora; se alguém já começou o relatório dele, o seguinte (o que começou fica como está) */
function mesDaMudanca(hoje, jaComecou) {
  const mes = L.mesDe(hoje) < COMECO ? COMECO : L.mesDe(hoje);
  return jaComecou ? L.mesSeguinte(mes) : mes;
}

module.exports = { COMECO, SITUACOES, PAPEIS, EXTRAS, vigente, limites, lerPrazos, devolvidoAte, situacaoEfetiva, vezDePreencher, acoesDoPapel, lerMotivo, papeisDe, papeisNoRelatorio,
  acoesDe, digitavel, lerValores, domingosDoMes, lerDomingos, fecharMes, siglaNaTela, faltaNoRascunho, podeLembrar, pontosParaOlhar, lerRotulo, lerOrigem, lerCampoNovo, mesDaMudanca };
