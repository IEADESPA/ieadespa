// shared/cidadesBr.js (FASE 10, Membros, missão B, fatia 1, 02/12/2026) — a lista das cidades do Brasil, para o destino da carta de mudança ("Para qual
// cidade você vai?": a tela escolhe da lista, r31-pedido-cidade). A carta leva só a cidade e o estado, nunca o nome da igreja.
//
// shared/recursos/cidades-br.json: os 5.571 municípios do IBGE ("Nome - UF", em ordem alfabética), baixados em 02/12/2026 de
// https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado. É a MESMA lista que a tela usa (front/src/membros/minha-vida importa o
// arquivo daqui): um lugar só. Município novo do IBGE: baixar de novo e trocar o arquivo.
const LISTA = require("./recursos/cidades-br.json");

/** a chave da comparação: sem acento, minúsculas, o hífen e o espaço iguais, o apóstrofo de qualquer tipo igual */
function chave(texto) {
  return String(texto).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[-\s]+/g, " ").trim();
}

let indice = null;
function porChave() {
  if (!indice) {
    indice = new Map();
    for (const item of LISTA) {
      const [, nome, uf] = /^(.*) - ([A-Z]{2})$/.exec(item);
      indice.set(`${chave(nome)}|${uf}`, item);
    }
  }
  return indice;
}

/** a cidade como está na lista ("Marabá - PA"), ou null se não há cidade com esse nome nesse estado */
function cidadeDaLista(nome, uf) {
  return porChave().get(`${chave(nome)}|${String(uf).toUpperCase()}`) || null;
}

module.exports = { cidadeDaLista, chave };
