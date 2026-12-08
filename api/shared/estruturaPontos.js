// shared/estruturaPontos.js (FASE 10, módulo 3, Estrutura; desenho aprovado: r37-endereco, 08/12/2026) — as regras puras do ponto de culto que muda
// ou para. O banco fica em shared/estruturaIgrejasDb.js (salvarPonto, encerrarPonto, aplicarPontosEncerrados); a rota em api/EstruturaIgrejas.
//  - Mudar o ponto mostra onde ele era antes ("Antes: na casa da irmã Lúcia. Mudou de casa em janeiro."): só a ÚLTIMA casa de antes, e só a liderança vê.
//  - "Encerrar este ponto", com a data "A partir de" (o primeiro dia sem o ponto): hoje, na hora; depois, a rotina das 7h (api/EstruturaRotina) encerra
//    no dia. Sem data: desmarca. Até um ano à frente.
const { dataValida, somaDias } = require("./estruturaAgenda");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const objeto = (b) => !!b && typeof b === "object" && !Array.isArray(b);
const idValido = (v) => typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 2147483647;
const comparavel = (s) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : "");

function validarEncerramento(b, hoje) {
  if (!objeto(b) || !idValido(b.pontoId)) return { erro: "Pedido inválido." };
  if (b.desde === null) return { pontoId: b.pontoId, desmarcar: true };
  if (typeof b.desde !== "string" || !dataValida(b.desde)) return { erro: "Escolha a data em que o ponto para." };
  if (b.desde < hoje) return { erro: "A data não pode ser antes de hoje." };
  if (b.desde > somaDias(hoje, 365)) return { erro: "Marque até um ano à frente." };
  return { pontoId: b.pontoId, desde: b.desde, naHora: b.desde === hoje };
}

// a casa mudou: a de antes fica guardada com o dia (só a última); a mesma casa ou a primeira casa escrita: null (nada muda no que está guardado)
function casaDeAntes(atual, nova, hoje) {
  const antes = typeof atual === "string" ? atual.trim() : "";
  if (!antes || comparavel(antes) === comparavel(nova)) return null;
  return { enderecoAntes: antes, enderecoMudouEm: hoje };
}

function textoDoAntes(enderecoAntes, mudouEm, hoje) {
  const casa = typeof enderecoAntes === "string" ? enderecoAntes.trim().replace(/\.+$/, "") : "";
  if (!casa) return null;
  if (!mudouEm || !dataValida(String(mudouEm).slice(0, 10))) return `Antes: ${casa}.`;
  const [ano, mes] = String(mudouEm).slice(0, 10).split("-").map(Number);
  const anoDeHoje = Number(String(hoje).slice(0, 4));
  return `Antes: ${casa}. Mudou de casa em ${MESES[mes - 1]}${ano === anoDeHoje ? "" : ` de ${ano}`}.`;
}

module.exports = { validarEncerramento, casaDeAntes, textoDoAntes };
