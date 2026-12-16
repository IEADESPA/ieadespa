// shared/finAbertura.js (FASE 10, Financeiro, parte 7, 03/12/2026) — a REGRA PURA dos SALDOS DE ABERTURA (migração 209; as consultas em
// shared/finAberturaDb.js, a rota FinCentrosCusto). Tela aprovada: rodada 27, "r27-saldos-abertura", opção 1 (versão única).
//
// - O ano de 2026 não vem para o sistema: entra só o que cada centro de custo tinha em 31/12/2026 (positivo: tinha; negativo: devia).
// - A Tesouraria Geral lança, com o comprovante anexado, e manda ao Conselho Fiscal. Até ele confirmar, o saldo não vale: não entra no tesouro
//   nem no extrato da congregação (a 1ª linha do extrato, a tela da 26).
// - O Conselho Fiscal confere com o próprio acesso: vale quando a maioria confirma (2 de 3, como no fechamento do mês). Quem não confere devolve à
//   Tesouraria Geral com o motivo; uma devolução basta, e a Geral lança de novo. Quem lançou não confere o próprio lançamento.
// - Um saldo por centro de custo (o que espera o Conselho ou o que já vale). Depois de valer, um erro só se corrige com estorno (fora desta tela).
// Valores em centavos.
const L = require("./finLancamentos");

const SALDO_EM = "31/12/2026";
/** o dia em que o saldo de abertura entra no extrato (o 1º do ano novo): o da virada, em shared/finLancamentos.js */
const { DIA_DA_ABERTURA } = L;
/** quantos conselheiros têm de confirmar (a maioria dos 3 titulares) */
const MAIORIA = 2;
const CONSELHEIROS = 3;
const SINAIS = ["POSITIVO", "NEGATIVO"];
const ZERO = /^\s*(R\$\s*)?0+(,0{1,2})?\s*$/;
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const inteiro = (v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

/** lançar: o centro de custo (ativo e ainda sem saldo lançado), o valor (zero vale) e o sinal */
function validarLancamento(d, { centros, comAbertura }) {
  const id = inteiro(d.centro);
  const centro = id ? centros.get(id) : null;
  if (!centro || !centro.ativo) return { ok: false, mensagem: "Escolha o centro de custo." };
  const v = typeof d.valor === "string" && ZERO.test(d.valor) ? 0 : typeof d.valor === "string" ? L.lerValor(d.valor) : null;
  if (v === null) return { ok: false, mensagem: `Digite quanto tinha em ${SALDO_EM}, como 2.450,00.` };
  if (!SINAIS.includes(d.sinal)) return { ok: false, mensagem: "Diga se o saldo é positivo (tinha) ou negativo (devia)." };
  if (comAbertura.has(id)) return { ok: false, conflito: true, mensagem: "Este centro de custo já tem o saldo de abertura lançado." };
  return { ok: true, centro: id, valor: d.sinal === "NEGATIVO" && v ? -v : v };
}

/** issue #86 (aprovado por ele em 03/12/2026): os centros gerais dos departamentos e das secretarias lançam juntos, num grupo, com um comprovante.
 *  livres: os que ainda não têm o saldo (o que espera ou vale), na ordem da lista. Cada um com o valor (zero vale) e o sinal; todos, uma vez cada. */
function validarGrupo(d, { livres }) {
  if (!livres.length) return { ok: false, conflito: true, mensagem: "Os departamentos e as secretarias já têm o saldo de abertura lançado." };
  const todos = { ok: false, mensagem: `Lance o saldo de cada um dos ${livres.length} departamentos e secretarias.` };
  const valores = Array.isArray(d.valores) ? d.valores : null;
  if (!valores || valores.length !== livres.length) return todos;
  const porCentro = new Map();
  for (const x of valores) {
    if (!x || typeof x !== "object" || Array.isArray(x)) return todos;
    const id = inteiro(x.centro);
    if (!id || porCentro.has(id) || !livres.some((l) => l.id === id)) return todos;
    porCentro.set(id, x);
  }
  const itens = [];
  for (const l of livres) {
    const x = porCentro.get(l.id);
    const v = typeof x.valor === "string" && ZERO.test(x.valor) ? 0 : typeof x.valor === "string" ? L.lerValor(x.valor) : null;
    if (v === null) return { ok: false, mensagem: `${l.nome}: digite quanto tinha em ${SALDO_EM}, como 2.450,00.` };
    if (!SINAIS.includes(x.sinal)) return { ok: false, mensagem: `${l.nome}: diga se o saldo é positivo (tinha) ou negativo (devia).` };
    itens.push({ centro: l.id, valor: x.sinal === "NEGATIVO" && v ? -v : v });
  }
  return { ok: true, itens };
}

/** o voto do conselheiro: confirmar, ou devolver com o motivo */
function validarVoto(d, { abertura, eu, conselheiros, votos }) {
  if (!conselheiros.some((x) => x.id === eu)) return { ok: false, proibido: true, mensagem: "Só o Conselho Fiscal confere o saldo de abertura." };
  if (abertura.situacao !== "CONSELHO") return { ok: false, conflito: true, mensagem: "Este saldo já não espera o Conselho Fiscal." };
  if (abertura.lancadoPor === eu) return { ok: false, mensagem: "Quem lançou o saldo não confere o próprio lançamento." };
  if (votos.some((x) => x.membro === eu)) return { ok: false, conflito: true, mensagem: "Você já conferiu este saldo." };
  if (d.voto === "CONFIRMA") return { ok: true, voto: "CONFIRMA", motivo: null };
  if (d.voto !== "DEVOLVE") return { ok: false, mensagem: "Confirme ou devolva o saldo." };
  const motivo = typeof d.motivo === "string" ? d.motivo.trim() : "";
  if (!motivo) return { ok: false, mensagem: "Diga o motivo para devolver à Tesouraria Geral." };
  if (motivo.length > 300) return { ok: false, mensagem: "O motivo passa de 300 letras." };
  return { ok: true, voto: "DEVOLVE", motivo };
}

/** a situação pelos votos: uma devolução volta à Geral; 2 confirmações valem; senão, ainda no Conselho Fiscal */
function apurar(votos) {
  if (votos.some((x) => x.voto === "DEVOLVE")) return "DEVOLVIDO";
  return votos.filter((x) => x.voto === "CONFIRMA").length >= MAIORIA ? "VALE" : "CONSELHO";
}

/** a etiqueta e a linha de baixo do saldo (null: o centro ainda não começou no sistema) */
function situacaoTexto(x) {
  if (!x || !x.situacao) return { etiqueta: "Ainda não começou", tom: "cinza", detalhe: "" };
  if (x.situacao === "VALE") return { etiqueta: "Vale", tom: "verde", detalhe: `confirmado em ${dm(x.valeEm)} (${x.confirmacoes} de ${CONSELHEIROS})` };
  if (x.situacao === "DEVOLVIDO") return { etiqueta: "Devolvido", tom: "verm", detalhe: `devolvido em ${dm(x.devolvidoEm)}: ${x.motivo}` };
  return { etiqueta: `Conselho Fiscal: ${x.confirmacoes} de ${CONSELHEIROS}`, tom: "ouro", detalhe: `lançado em ${dm(x.lancadoEm)}` };
}

const primeiroNome = (n) => String(n || "").trim().split(/\s+/)[0] || "Um conselheiro";
/** quem já conferiu, na lista do conselheiro: "ninguém conferiu ainda", "Ana confirmou · falta você", "você confirmou · falta 1 voto" */
function quemConferiu({ votos, eu, conselheiros }) {
  const sim = votos.filter((x) => x.voto === "CONFIRMA");
  if (!sim.length) return "ninguém conferiu ainda";
  const nomes = sim.map((x) => (x.membro === eu ? "você" : primeiroNome((conselheiros.find((c) => c.id === x.membro) || {}).nome)));
  const quem = `${nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`} ${nomes.length === 1 ? "confirmou" : "confirmaram"}`;
  const faltam = Math.max(0, MAIORIA - sim.length);
  const euFalta = conselheiros.some((c) => c.id === eu) && !votos.some((x) => x.membro === eu);
  return `${quem} · ${euFalta ? "falta você" : `falta ${faltam} ${faltam === 1 ? "voto" : "votos"}`}`;
}
/** os votos no cartão do saldo: cada conselheiro com o que fez (confirmou, devolveu) ou o que falta */
function votosDoCartao({ votos, eu, conselheiros }) {
  return conselheiros.map((c) => {
    const v = votos.find((x) => x.membro === c.id);
    const nome = c.id === eu ? `${c.nome} (você)` : c.nome;
    if (v) return { id: c.id, nome, estado: v.voto === "CONFIRMA" ? "sim" : "nao", texto: `${v.voto === "CONFIRMA" ? "confirmou" : "devolveu"} · ${dm(v.em)}` };
    return { id: c.id, nome, estado: c.id === eu ? "voce" : "falta", texto: c.id === eu ? "falta o seu voto" : "ainda não conferiu" };
  });
}

/** os 3 números da área (o r27): quantas começaram (o saldo lançado: no Conselho ou valendo), quantas esperam o Conselho e quantas faltam */
function numerosDaArea(itens) {
  const comecaram = itens.filter((x) => x.situacao === "VALE" || x.situacao === "CONSELHO");
  const conselho = itens.filter((x) => x.situacao === "CONSELHO");
  const faltaVotos = (x) => { const n = MAIORIA - (x.confirmacoes || 0); return `${x.nome}: falta${n === 1 ? "" : "m"} ${n} ${n === 1 ? "voto" : "votos"}`; };
  return [
    { valor: `${comecaram.length} de ${itens.length}`, rotulo: "Já começaram no sistema", sub: "com o saldo de abertura lançado" },
    { valor: String(conselho.length), rotulo: "No Conselho Fiscal", sub: conselho.length === 0 ? "nenhum esperando" : conselho.length === 1 ? faltaVotos(conselho[0]) : "esperando os votos" },
    { valor: String(itens.length - comecaram.length), rotulo: "Ainda não começaram", sub: "sem o saldo de abertura" }
  ];
}

/** o nome do arquivo que a Tesouraria anexou (para a lista e o Conselho Fiscal acharem o papel): sem a pasta e sem caractere de controle, até 120
 *  letras; null quando não sobra nome */
function nomeDoArquivo(nome) {
  if (typeof nome !== "string") return null;
  const limpo = nome.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return limpo ? limpo.slice(0, 120) : null;
}
/** o tipo do centro de custo, na lista do conselheiro */
function tipoTexto({ codigo, tipo }) {
  if (codigo === "GERAL_CONVENCAO") return "fundo convencional";
  if (tipo === "DEPARTAMENTO") return "departamento";
  if (tipo === "SECRETARIA") return "secretaria";
  return tipo === "CONGREGACAO" ? "congregação" : "geral";
}
const ARTIGO = { GERAL_CONVENCAO: "a ", GERAL_TESOURO: "o ", GERAL_PRESIDENTE: "o " };
/** a frase do sinal no cartão do conselheiro ("negativo: em 2026, a Convenção pagou mais do que recebeu") */
function sinalTexto({ valor, codigo, nome }) {
  const quem = `${ARTIGO[codigo] || ""}${nome}`;
  if (valor < 0) return `negativo: em 2026, ${quem} pagou mais do que recebeu`;
  if (valor > 0) return `positivo: ${quem} tinha este valor em ${SALDO_EM}`;
  return `zero: ${quem} não tinha nada em ${SALDO_EM}`;
}

/** issue #86: a frase do grupo no cartão do conselheiro ("5 tinham saldo, 1 devia e 2 não tinham nada em 31/12/2026") */
function sinalDoGrupo(itens) {
  const n = (f) => itens.filter(f).length;
  const partes = [[n((x) => x.valor > 0), "tinha saldo", "tinham saldo"], [n((x) => x.valor < 0), "devia", "deviam"], [n((x) => x.valor === 0), "não tinha nada", "não tinham nada"]]
    .filter(([q]) => q > 0).map(([q, um, varios]) => `${q} ${q === 1 ? um : varios}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : partes[0] || "";
  return `${lista} em ${SALDO_EM}`;
}

/** "No sistema", na lista da área: começou no dia em que o saldo foi lançado (no Conselho Fiscal ou valendo); senão, "ainda sem data" (a data em que
 *  vai começar não é guardada: o desenho diz "começa em fevereiro" só quando se sabe) */
function noSistemaTexto(x) {
  return x && (x.situacao === "VALE" || x.situacao === "CONSELHO") ? `começou em ${dm(x.lancadoEm)}` : "ainda sem data";
}

const DESLOCAMENTO_BRASILIA_MS = 3 * 3600 * 1000;
/** o dia e a hora de Brasília de um instante em UTC: { dia: "2027-01-05", hora: "10h05" } */
function diaEHora(em) {
  const d = new Date(new Date(em).getTime() - DESLOCAMENTO_BRASILIA_MS);
  return { dia: d.toISOString().slice(0, 10), hora: `${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}` };
}
/** quando foi lançado, na lista do conselheiro: "lançado hoje, 10h05" ou "lançado em 04/01" */
function lancadoTexto(em, hoje) {
  const x = diaEHora(em);
  return x.dia === hoje ? `lançado hoje, ${x.hora}` : `lançado em ${dm(x.dia)}`;
}

module.exports = { SALDO_EM, DIA_DA_ABERTURA, MAIORIA, CONSELHEIROS, validarLancamento, validarGrupo, validarVoto, apurar, situacaoTexto, quemConferiu, votosDoCartao, numerosDaArea,
  nomeDoArquivo, tipoTexto, sinalTexto, sinalDoGrupo, diaEHora, lancadoTexto, noSistemaTexto };
