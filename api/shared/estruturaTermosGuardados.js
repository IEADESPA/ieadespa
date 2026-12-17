// shared/estruturaTermosGuardados.js — as regras puras dos termos guardados (FASE 10, módulo 3, F10c; desenho aprovado: r35-guardados, 27/11/2026).
// As consultas em shared/estruturaTermosGuardadosDb.js; a rota em api/EstruturaTermos (GET /api/termos-posse/guardados).
//
// Os termos de posse de cada ano ficam guardados e se acham pelo nome, pelo ano, pela situação e pela congregação. O PDF (com CPF e endereço) continua só
// para os quatro da r34 (a pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral); os outros veem a situação e o QR. A guarda que o desenho
// mostra: 5 anos depois do fim do mandato (a conferir com o advogado). Depois disso o termo se apaga (o portão de 15/12, I-5): limiteDaGuarda, e o passo
// da rotina das 7h (api/EstruturaRotina; shared/estruturaTermosGuardadosDb.eliminarTermosVencidos). O primeiro caso será em 01/01/2033 (os de 2027).
// A situação vem do mandato: valendo, esperando o aceite, encerrado (no fim do ano, no prazo, ou antes, pelo motivo do fim) e não aceito. O motivo
// "disciplina" não aparece (dado sensível): "encerrado antes do fim".

const GUARDA_ANOS = 5;
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);

// o motivo do fim antecipado, do jeito que a lista mostra: [o texto da etiqueta, o nome curto do resumo do ano]
const POR_MOTIVO = {
  TROCA: ["encerrado: outro foi posto", "trocado"],
  FECHAMENTO: ["encerrado: igreja fechada", "igreja fechada"],
  SAIDA_DO_ROL: ["encerrado: saiu do rol", "saiu do rol"],
  CANDIDATURA: ["encerrado: candidatura", "candidatura"],
  DISCIPLINA: ["encerrado antes do fim", "antes do fim"],
  VENCIDO: ["encerrado no fim do ano", "no fim do ano"]
};
// a ordem do resumo do ano
const ORDEM_CURTO = ["valendo", "esperando o aceite", "no fim do ano", "trocado", "não aceito", "igreja fechada", "saiu do rol", "candidatura", "antes do fim",
  "desfeito", "no prazo"];

/** a situação de um termo guardado: { chave: VALENDO | ESPERANDO | ENCERRADO | NAO_ACEITO, texto, tom, data (o dia em que acaba ou acabou), curto } */
function situacaoGuardada({ aceito, encerradoEm, motivo, fim, sexo }, hoje) {
  const fimDoMandato = iso(fim);
  const acabou = iso(encerradoEm) || (fimDoMandato && fimDoMandato < hoje ? fimDoMandato : null);
  if (!acabou) {
    return aceito ? { chave: "VALENDO", texto: "valendo", tom: "verde", data: fimDoMandato, curto: "valendo" }
      : { chave: "ESPERANDO", texto: "esperando o aceite", tom: "ouro", data: fimDoMandato, curto: "esperando o aceite" };
  }
  if (motivo === "ERRO") return { chave: "ENCERRADO", texto: "desfeito: posto por engano", tom: "azul", data: acabou, curto: "desfeito" };
  if (!aceito) return { chave: "NAO_ACEITO", texto: `não aceito por ${sexo === "F" ? "ela" : "ele"}`, tom: "verm", data: acabou, curto: "não aceito" };
  const [texto, curto] = POR_MOTIVO[motivo] || (acabou.slice(5) === "12-31" ? POR_MOTIVO.VENCIDO : ["encerrado no prazo", "no prazo"]);
  return { chave: "ENCERRADO", texto, tom: "azul", data: acabou, curto };
}

/** a etiqueta da tabela: "encerrado no fim do ano · 31/12"; o que vale e o que espera o aceite, sem o dia */
function etiqueta(s) {
  if (s.chave === "VALENDO" || s.chave === "ESPERANDO" || !s.data) return s.texto;
  return `${s.texto} · ${s.data.slice(8, 10)}/${s.data.slice(5, 7)}`;
}

/** até que ano o termo fica guardado: 5 anos depois do ano em que acabou */
const guardadoAte = (data) => Number(String(data).slice(0, 4)) + GUARDA_ANOS;
/** a eliminação (o portão de 15/12, I-5): o termo cujo mandato acabou antes deste dia já passou do "guardados até" e se apaga. Em 01/01/2033 o limite é
 *  01/01/2028: o de 2027 (guardado até 2032) se apaga; o de 2028, não. */
const limiteDaGuarda = (hoje) => `${Number(String(hoje).slice(0, 4)) - GUARDA_ANOS}-01-01`;

/** o resumo de um ano: "6 no fim do ano · 1 trocado · 1 não aceito" */
function resumoDoAno(situacoes) {
  if (!situacoes.length) return "nenhum termo";
  const conta = new Map();
  for (const s of situacoes) conta.set(s.curto, (conta.get(s.curto) || 0) + 1);
  return ORDEM_CURTO.filter((c) => conta.has(c)).map((c) => `${conta.get(c)} ${c}`).join(" · ");
}

const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036F]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const SITUACOES = { VALENDO: ["VALENDO"], ENCERRADOS: ["ENCERRADO"], NAO_ACEITOS: ["NAO_ACEITO"] };

/** os filtros da Geral: o ano, a situação (VALENDO, ENCERRADOS, NAO_ACEITOS) e o nome (sem acento, sem maiúscula) */
function filtrar(lista, { ano = null, situacao = null, q = "" } = {}) {
  const busca = semAcento(q);
  return lista.filter((x) => (!ano || x.ano === ano) && (!situacao || SITUACOES[situacao].includes(x.situacao.chave))
    && (!busca || semAcento(x.pessoa).includes(busca)));
}

const CONTROLE = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const INTEIRO = /^[1-9][0-9]{0,9}$/;
const recusa = { ok: false, mensagem: "Pedido inválido." };
/** o pedido da lista (a query da rota): o ano, a situação, o nome buscado, a página e a congregação aberta (a área e a Geral abrem uma) */
function validarPedido(query) {
  const q0 = query || {};
  const um = (v) => (v === undefined || v === null || v === "" ? null : v);
  const ano = um(q0.ano), situacao = um(q0.situacao), q = q0.q === undefined || q0.q === null ? "" : q0.q, pagina = um(q0.pagina), cong = um(q0.congregacaoId);
  const dados = { ano: null, situacao: null, q: "", pagina: 1, congregacaoId: null };
  if (ano !== null) {
    if (typeof ano !== "string" || !/^[0-9]{4}$/.test(ano) || Number(ano) < 2020 || Number(ano) > 2100) return recusa;
    dados.ano = Number(ano);
  }
  if (situacao !== null) {
    if (typeof situacao !== "string" || !Object.prototype.hasOwnProperty.call(SITUACOES, situacao)) return recusa;
    dados.situacao = situacao;
  }
  if (typeof q !== "string" || q.length > 80 || CONTROLE.test(q)) return recusa;
  dados.q = q.trim();
  if (pagina !== null) {
    if (typeof pagina !== "string" || !INTEIRO.test(pagina) || Number(pagina) > 1000) return recusa;
    dados.pagina = Number(pagina);
  }
  if (cong !== null) {
    if (typeof cong !== "string" || !INTEIRO.test(cong) || Number(cong) > 2147483647) return recusa;
    dados.congregacaoId = Number(cong);
  }
  return { ok: true, dados };
}

module.exports = { GUARDA_ANOS, situacaoGuardada, etiqueta, guardadoAte, limiteDaGuarda, resumoDoAno, filtrar, validarPedido, semAcento };
