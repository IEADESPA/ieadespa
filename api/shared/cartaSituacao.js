// shared/cartaSituacao.js — a situação da pessoa nas cartas de trânsito antigas (SolicitarCarta, CartaPdf e a impressão do app/modulos/pessoas.js). Regra
// pura, sem banco.
//
// A Carta de RECOMENDAÇÃO (#241, decisão do responsável de 22/12/2026) não tem empecilho: a própria pessoa do rol tira a sua na hora, em qualquer situação, e a carta
// diz a situação verdadeira de hoje, pela mesma regra da carta nova (shared/saidaMembro.js::situacaoDaCarta, as respostas dele de 26/11/2026), sem o motivo,
// o prazo nem outro detalhe. A disciplina não muda a ficha: vem do processo em curso (shared/disciplina.js::SOB_DISCIPLINA_SQL). Quem não é mais do rol (a ficha
// fora de ATIVO, ou a exclusão que já vale, shared/disciplina.js::EXCLUIDO_SQL) não tem a carta: a frase é a neutra da carta nova, sem o motivo. O papel não traz
// texto escrito por quem pede (o destino e a observação), nem nas cartas já emitidas.
//
// Quem está em ARROLAMENTO tem a ficha a completar: veio do sistema pago e a secretaria ainda não conferiu a situação nem a data. A Recomendação dessa pessoa
// diz "cadastro em atualização", sem "Membro", sem "Comunhão" e sem a data. A Mudança e o Atestado continuam sem documento para ela (volta 10 do Membros,
// 25/11/2026): o modelo antigo afirmaria o que não foi conferido, e a carta de mudança nova é a #78.
const { situacaoDaCarta, MENSAGENS_PENDENTES } = require("./saidaMembro");

const RECUSA_FICHA_A_COMPLETAR = "A ficha ainda está para completar: a carta sai depois que a secretaria completar a ficha.";
// o modelo antigo da carta (o papel das congregações): a situação por extenso, pelo Regimento, Art. 131, § 4º, I (#226: sob disciplina é "Observação"; o
// congregado e quem ainda não é batizado, "Paz"). Fora desta lista não há rótulo (antes caía em "Comunhão"). A mesma lista está em app/modulos/pessoas.js.
const ROTULO_CARTA_ANTIGA = { EM_COMUNHAO: "Comunhão", SEM_COMUNHAO: "Observação", CONGREGADO: "Paz", NOVO_CONVERTIDO: "Paz" };

const ROTULO_DO_CODIGO = { COMUNHAO: "Comunhão", OBSERVACAO: "Observação", PAZ: "Paz" };

// só interessa que há disciplina em curso: a carta não diz qual, nem até quando
const daCarta = ({ situacaoMembro, sobDisciplina }) => situacaoDaCarta({ situacaoMembro, disciplina: sobDisciplina ? { julgado: false } : null });

/** o que a Recomendação diz da pessoa: { membro (true = Membro, false = Congregado), rotulo }, ou null = a ficha a completar ("cadastro em atualização") */
function situacaoNaRecomendacao(pessoa) {
  const s = daCarta(pessoa);
  return ROTULO_DO_CODIGO[s.codigo] ? { membro: s.membro, rotulo: ROTULO_DO_CODIGO[s.codigo] } : null;
}

/** o código guardado na carta (CartasTransito.SituacaoNaCarta), para saber se a situação ainda é a mesma: COMUNHAO, OBSERVACAO, PAZ ou EM_ATUALIZACAO */
function codigoDaSituacao(pessoa) {
  const { codigo } = daCarta(pessoa);
  return ROTULO_DO_CODIGO[codigo] ? codigo : "EM_ATUALIZACAO";
}

/** quem não é mais do rol não tem a Carta de Recomendação: a frase neutra, ou null */
function recusaDaRecomendacao({ statusNoRol, excluido }) {
  return statusNoRol !== "ATIVO" || excluido ? MENSAGENS_PENDENTES.EXCLUSAO : null;
}

/** a linha da consulta (com as COLUNAS_DA_CARTA) como ela sai da API: a Recomendação ganha a situacaoCarta e a recusa, e perde o texto livre; as marcas não vão */
function comSituacaoDaCarta({ statusNoRol, sobDisciplina, excluido, ...carta }) {
  if (carta.tipo !== "RECOMENDACAO") return carta;
  const recusa = recusaDaRecomendacao({ statusNoRol, excluido });
  return { ...carta, destino: null, motivoSaida: null, recusa, situacaoCarta: recusa ? null : situacaoNaRecomendacao({ situacaoMembro: carta.situacaoMembro, sobDisciplina }) };
}

/** o documento da carta antiga (PDF ou impressão): a frase da recusa, ou null; a da Recomendação é a recusaDaRecomendacao */
function recusaDoDocumento(tipo, situacaoMembro) {
  return situacaoMembro === "ARROLAMENTO" && tipo !== "RECOMENDACAO" ? RECUSA_FICHA_A_COMPLETAR : null;
}

/** a situação por extenso no modelo antigo; null quando a situação não está na lista (nunca "Comunhão" por padrão) */
function rotuloSituacaoCartaAntiga(situacaoMembro) {
  return Object.prototype.hasOwnProperty.call(ROTULO_CARTA_ANTIGA, situacaoMembro) ? ROTULO_CARTA_ANTIGA[situacaoMembro] : null;
}

module.exports = { situacaoNaRecomendacao, codigoDaSituacao, recusaDaRecomendacao, comSituacaoDaCarta, recusaDoDocumento, rotuloSituacaoCartaAntiga };
