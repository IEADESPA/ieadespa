// shared/reunioesDaGeral.js — quem cuida da reunião de cada órgão, num lugar só: abrir, encerrar, corrigir a presença, justificar a falta e recusar o pedido.
// A reunião de um órgão geral (a Diretoria, o Conselho Fiscal, o CEI, a Câmara, a Assembleia, o Colégio de Dirigentes...) é da igreja inteira: só o nível GERAL nas
// permissões de reuniões. A do órgão da congregação ou do território (OrgaosLocais) fica com quem tem vínculo com ele, conferido em cada rota.
const auth = require("./auth");
const { ehGeral } = require("./escopoRotas");

const PERMISSOES = ["reunioes", "assembleia", "cli"];
const recusa = (mensagem) => ({ status: 403, body: { sucesso: false, mensagem } });
const SO_A_GERAL = "só a Secretaria Geral abre, encerra, justifica e corrige presença nela.";

/** A resposta de recusa, ou null. `reuniao`: { orgaoLocalId, sigla }; sem órgão local, é a de um órgão geral. */
function recusaDaReuniaoGeral(usuario, reuniao) {
  if (reuniao.orgaoLocalId || ehGeral(auth.visaoDaPermissao(usuario, PERMISSOES))) return null;
  return recusa(reuniao.sigla === "CLI" ? `A reunião da CLI conta falta para as 3 faltas do Estatuto (Art. 27): ${SO_A_GERAL}` : `A reunião deste órgão é da igreja inteira: ${SO_A_GERAL}`);
}

/** Ninguém corrige a própria presença depois de encerrada a reunião (na Câmara, nem antes), nem justifica a própria falta. `reuniao`: { status, sigla }. */
function recusaDaPropriaPresenca(usuario, membroId, reuniao) {
  if (Number(membroId) !== Number(usuario.membroId)) return null;
  if (reuniao.sigla === "CLI") return recusa("Ninguém corrige a própria presença na CLI: outra pessoa da Secretaria faz a correção.");
  return reuniao.status === "ENCERRADA" ? recusa("Ninguém corrige a própria presença numa reunião encerrada: outra pessoa da Secretaria faz a correção.") : null;
}
function recusaDaPropriaFalta(usuario, membroId, reuniao) {
  if (Number(membroId) !== Number(usuario.membroId)) return null;
  return recusa(reuniao.sigla === "CLI" ? "Ninguém justifica a própria falta na CLI: peça pelo Meu Painel e outra pessoa da Secretaria decide (Estatuto, Art. 27 §1º)."
    : "Ninguém justifica a própria falta: peça pelo Meu Painel e outra pessoa da Secretaria decide.");
}

module.exports = { recusaDaReuniaoGeral, recusaDaPropriaPresenca, recusaDaPropriaFalta };
