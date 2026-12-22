// shared/cartaSituacao.js — a situação da pessoa nas cartas de trânsito antigas (SolicitarCarta, CartaPdf e a impressão do app/modulos/pessoas.js). Regra
// pura, sem banco.
//
// A Carta de RECOMENDAÇÃO (#241, decisão do responsável de 22/12/2026) não tem empecilho: a própria pessoa tira a sua na hora, em qualquer situação, e a carta
// diz a situação verdadeira de hoje, pela mesma regra da carta nova (shared/saidaMembro.js::situacaoDaCarta, as respostas dele de 26/11/2026), sem o motivo,
// o prazo nem outro detalhe. A disciplina não muda a ficha: vem do processo em curso (shared/disciplina.js::SOB_DISCIPLINA_SQL).
//
// Quem está em ARROLAMENTO tem a ficha a completar: veio do sistema pago e a secretaria ainda não conferiu a situação nem a data. A Recomendação dessa pessoa
// diz "cadastro em atualização", sem "Membro", sem "Comunhão" e sem a data. A Mudança e o Atestado continuam sem documento para ela (volta 10 do Membros,
// 25/11/2026): o modelo antigo afirmaria o que não foi conferido, e a carta de mudança nova é a #78.
const { situacaoDaCarta } = require("./saidaMembro");

const RECUSA_FICHA_A_COMPLETAR = "A ficha ainda está para completar: a carta sai depois que a secretaria completar a ficha.";
// o modelo antigo da carta (o papel das congregações): a situação por extenso, pelo Regimento, Art. 131, § 4º, I (#226: sob disciplina é "Observação"; o
// congregado e quem ainda não é batizado, "Paz"). Fora desta lista não há rótulo (antes caía em "Comunhão"). A mesma lista está em app/modulos/pessoas.js.
const ROTULO_CARTA_ANTIGA = { EM_COMUNHAO: "Comunhão", SEM_COMUNHAO: "Observação", CONGREGADO: "Paz", NOVO_CONVERTIDO: "Paz" };

const ROTULO_DO_CODIGO = { COMUNHAO: "Comunhão", OBSERVACAO: "Observação", PAZ: "Paz" };

/** o que a Recomendação diz da pessoa: { membro (true = Membro, false = Congregado), rotulo }, ou null = a ficha a completar ("cadastro em atualização") */
function situacaoNaRecomendacao({ situacaoMembro, sobDisciplina }) {
  // só interessa que há disciplina em curso: a carta não diz qual, nem até quando
  const s = situacaoDaCarta({ situacaoMembro, disciplina: sobDisciplina ? { julgado: false } : null });
  return ROTULO_DO_CODIGO[s.codigo] ? { membro: s.membro, rotulo: ROTULO_DO_CODIGO[s.codigo] } : null;
}

/** a linha da consulta (com sobDisciplina) como ela sai da API: a Recomendação ganha a situacaoCarta, e a marca do processo nunca vai junto */
function comSituacaoDaCarta({ sobDisciplina, ...carta }) {
  return carta.tipo === "RECOMENDACAO" ? { ...carta, situacaoCarta: situacaoNaRecomendacao({ situacaoMembro: carta.situacaoMembro, sobDisciplina }) } : carta;
}

/** o documento da carta (PDF ou impressão): a frase da recusa, ou null (a Recomendação nunca é recusada) */
function recusaDoDocumento(tipo, situacaoMembro) {
  return situacaoMembro === "ARROLAMENTO" && tipo !== "RECOMENDACAO" ? RECUSA_FICHA_A_COMPLETAR : null;
}

/** a situação por extenso no modelo antigo; null quando a situação não está na lista (nunca "Comunhão" por padrão) */
function rotuloSituacaoCartaAntiga(situacaoMembro) {
  return Object.prototype.hasOwnProperty.call(ROTULO_CARTA_ANTIGA, situacaoMembro) ? ROTULO_CARTA_ANTIGA[situacaoMembro] : null;
}

module.exports = { situacaoNaRecomendacao, comSituacaoDaCarta, recusaDoDocumento, rotuloSituacaoCartaAntiga };
