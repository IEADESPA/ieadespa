// shared/estruturaIgrejas.js — as regras puras das áreas, dos números e das congregações (FASE 10, módulo 3, F10; desenho aprovado: r35-igrejas e
// r35-mudar; respostas dele de 23/11/2026):
//  - cada congregação tem o NÚMERO de abertura (a Sede é a 1; a ordem é pelo número); a nova recebe o próximo (o maior + 1);
//  - quando uma congregação fecha, ela guarda o número dela, e nenhuma outra muda (decisão dele de 30/12/2026);
//  - mudar de área e fechar têm DATA (de hoje até um ano): o passado fica com a área antiga e com o nome antigo — por isso nunca para trás;
//  - o ponto de culto guarda o bairro (da lista), o dia e a hora, o responsável e o endereço da casa (só a liderança vê).
// O banco em shared/estruturaIgrejasDb.js; a rota em api/EstruturaIgrejas.
const { dataValida } = require("./estrutura");
const { validarEndereco } = require("./estruturaAgenda");
const { numeroDe } = require("./ordemCongregacoes");

// o id vai a uma coluna INT do banco: maior que 2.147.483.647 é recusado aqui (no banco, viraria erro 500)
const inteiro = (v) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 2147483647 ? v : null);
const opcional = (v) => v === undefined || v === null || v === "";
const CONTROLE = /[\u0000-\u001F\u007F]/;
const texto = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

function somaDias(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
const umAnoDepois = (iso) => somaDias(iso, 365);
const dataBr = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/** o próximo número de abertura: o maior que existe + 1 (sem nenhum, o 1) */
function proximoNumero(numeros) {
  const n = (numeros || []).filter((x) => Number.isInteger(x) && x > 0);
  return n.length ? Math.max(...n) + 1 : 1;
}

/** o número da congregação: o da coluna; sem ele (o catálogo antigo), o que o nome guarda ("11 - Nova Jerusalém"); sem nenhum, null */
const numeroDaCongregacao = ({ numero, nome }) => numeroDe({ numero, nome });
// ler o número do nome é a regra única da #332 (shared/ordemCongregacoes.js e front/src/comum/ordem.ts): até 4 algarismos no começo, seguidos de hífen.
const numeroDoNome = (nome) => numeroDe({ nome });
/** o nome sem o número: "13 - Peniel" -> "Peniel" */
const nomeSemNumero = (nome) => String(nome || "").replace(/^\s*\d{1,4}\s*[-–—]\s*/, "") || String(nome || "");
/** o nome é único: a que saiu com o nome que uma aberta vai receber fica "12 - Peniel (desativada, código 7)"; sem a marca, o nome de antes */
const semMarcaDeSaida = (nome) => String(nome || "").replace(/ \(desativada, código \d+\)$/, "");

/** o endereço da página da congregação no site (congregacao/<slug>): sem acento, minúsculas, hífen; o que já existe ganha -2, -3 */
function slugDe(nome, usados) {
  const base = String(nome || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "congregacao";
  if (!usados.has(base)) return base;
  for (let i = 2; ; i++) if (!usados.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** "68515-000, 120" -> { cep: "68515-000", numero: "120" }; vazio -> nada; o que não é CEP -> { erro } */
function lerCepENumero(v) {
  const t = texto(v);
  if (!t) return { cep: null, numero: null };
  const m = /^(\d{5})-?(\d{3})(?:\s*[,;]?\s*(\S.{0,19}))?$/.exec(t);
  if (!m) return { erro: "O CEP vai como 68515-000, e o número da casa depois da vírgula (68515-000, 120)." };
  return { cep: `${m[1]}-${m[2]}`, numero: m[3] ? m[3].trim() : null };
}

const recusa = (mensagem) => ({ ok: false, mensagem });

/** a congregação nova (r35Nova): o nome, a área, a abertura; o "CEP e número", o bairro (da lista) e o ponto de culto de onde veio, opcionais */
function validarNova(corpo, hoje) {
  const nome = texto(corpo.nome);
  if (nome.length < 2 || nome.length > 150 || CONTROLE.test(String(corpo.nome || ""))) return recusa("Escreva o nome da congregação (até 150 letras).");
  const areaId = inteiro(corpo.areaId);
  if (!areaId) return recusa("Escolha a área da congregação.");
  const abertaEm = corpo.abertaEm;
  // a congregação nasce no dia em que a Geral cadastra (entra no site e no mapa na hora): a abertura pode ser de antes, nunca do futuro
  if (!dataValida(abertaEm) || abertaEm < "1900-01-01" || abertaEm > hoje) return recusa("Escolha a data de abertura (hoje ou antes).");
  const cn = lerCepENumero(corpo.cepNumero);
  if (cn.erro) return recusa(cn.erro);
  if (!opcional(corpo.bairroId) && !inteiro(corpo.bairroId)) return recusa("Escolha o bairro da lista.");
  if (!opcional(corpo.pontoId) && !inteiro(corpo.pontoId)) return recusa("Escolha o ponto de culto da lista.");
  return { ok: true, dados: { nome, areaId, abertaEm, cep: cn.cep, numeroCasa: cn.numero, bairroId: inteiro(corpo.bairroId), pontoId: inteiro(corpo.pontoId) } };
}

/** o ponto de culto novo ou o que se muda (r35Ponto) */
function validarPonto(corpo) {
  const bairroId = inteiro(corpo.bairroId);
  if (!bairroId) return recusa("Escolha o bairro do ponto de culto, da lista.");
  if (!Number.isInteger(corpo.dia) || corpo.dia < 0 || corpo.dia > 6) return recusa("Escolha o dia do culto.");
  if (typeof corpo.hora !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(corpo.hora)) return recusa("Escreva a hora do culto, como 19:30.");
  const responsavelMembroId = inteiro(corpo.responsavelMembroId);
  if (!responsavelMembroId) return recusa("Escolha o responsável pelo ponto de culto.");
  const endereco = texto(corpo.endereco);
  if (endereco.length > 300 || CONTROLE.test(String(corpo.endereco || ""))) return recusa("O endereço da casa vai em até 300 letras.");
  return { ok: true, dados: { bairroId, dia: corpo.dia, hora: corpo.hora, responsavelMembroId, endereco: endereco || null } };
}

// a data da mudança: de hoje até um ano (para trás, o passado mudaria de área ou de nome — e o passado fica como estava)
function dataDaMudanca(v, hoje, rotulo) {
  if (!dataValida(v)) return `Escolha a data ${rotulo}.`;
  if (v < hoje) return "A data não pode ficar no passado: o passado fica como estava.";
  if (v > umAnoDepois(hoje)) return "A data vai até um ano para a frente.";
  return null;
}

/** mudar de área (r35Mudar): a área nova, a partir de quando e o motivo (opcional, fica guardado) */
function validarMudanca(corpo, hoje) {
  const areaId = inteiro(corpo.areaId);
  if (!areaId) return recusa("Escolha a área para onde a congregação vai.");
  const erro = dataDaMudanca(corpo.desde, hoje, "em que a mudança começa");
  if (erro) return recusa(erro);
  const motivo = texto(corpo.motivo);
  if (motivo.length > 500 || CONTROLE.test(String(corpo.motivo || ""))) return recusa("O motivo vai em até 500 letras.");
  return { ok: true, dados: { areaId, desde: corpo.desde, motivo: motivo || null } };
}

/** fechar ou juntar (r35Juntar): quem recebe e em que dia */
function validarJuntar(corpo, hoje) {
  const recebeId = inteiro(corpo.recebeId);
  if (!recebeId) return recusa("Escolha a congregação que recebe.");
  const erro = dataDaMudanca(corpo.em, hoje, "em que a congregação fecha");
  if (erro) return recusa(erro);
  return { ok: true, dados: { recebeId, em: corpo.em } };
}

/** fechar ou juntar: a que recebe está aberta (null = não está na lista), não é a própria, não está marcada para fechar; e a que fecha não está marcada
 *  para receber outra (a fila de fechamentos encadeados deixaria membros numa congregação fechada) */
function conferirFechamento({ id, recebe, fechaTambem = null, vaiReceber = null }) {
  if (!recebe) return { status: 400, mensagem: "Escolha a congregação que recebe da lista." };
  if (recebe.id === id) return { status: 400, mensagem: "A congregação que fecha não pode receber a si mesma." };
  if (fechaTambem) return { status: 409, mensagem: `${recebe.nome} também está marcada para fechar em ${dataBr(fechaTambem)}. Escolha outra.` };
  if (vaiReceber) return { status: 409, mensagem: `Esta congregação vai receber ${vaiReceber.nome} em ${dataBr(vaiReceber.em)}. Desmarque aquele fechamento antes.` };
  return null;
}

/** reabrir a fechada (#277): a área, o endereço (a mesma regra da ficha), o ponto de culto de onde vem (opcional), o motivo e a data, do dia em que fechou
 *  até hoje (reabrir vale na hora) */
function validarReabrir(corpo, { hoje, fechadaEm, areaAte = null }) {
  const areaId = inteiro(corpo.areaId);
  if (!areaId) return recusa("Escolha a área da congregação.");
  const em = corpo.em;
  // a inativa sem a data do fechamento: a partir do dia em que a área de antes acabou (`areaAte`), para o histórico não ter duas áreas no mesmo período
  if (!dataValida(em) || em < (fechadaEm || areaAte || "1900-01-01") || em > hoje) {
    return recusa(fechadaEm ? `A data vai do dia em que fechou (${dataBr(fechadaEm)}) até hoje.`
      : areaAte ? `A data vai do último dia dela na área de antes (${dataBr(areaAte)}) até hoje.` : "A data vai até hoje.");
  }
  const e = validarEndereco({ endereco: corpo.endereco, bairroId: corpo.bairroId });
  if (e.erro) return recusa(e.erro);
  if (!opcional(corpo.pontoId) && !inteiro(corpo.pontoId)) return recusa("Escolha o ponto de culto da lista.");
  const motivo = texto(corpo.motivo);
  if (!motivo || motivo.length > 300 || CONTROLE.test(corpo.motivo)) return recusa("Escreva o motivo (até 300 letras).");
  return { ok: true, dados: { areaId, em, endereco: e.endereco, bairroId: e.bairroId, pontoId: inteiro(corpo.pontoId), motivo } };
}

/** o nome que o histórico e o dinheiro de antes guardam: "Monte Sião (nº 12, fechada em 28/02/2027)" */
function nomeDoPassado({ nome, numero, fechadaEm }) {
  if (!fechadaEm) return nome;
  return `${nome} (${Number.isInteger(numero) ? `nº ${numero}, ` : ""}fechada em ${dataBr(fechadaEm)})`;
}

/** a área nova (r36AreaNova): o nome, o pastor de área e as congregações que passam para ela (ao menos uma); o número vem sozinho (o próximo) */
function validarAreaNova(corpo) {
  const nome = texto(corpo.nome);
  if (nome.length < 2 || nome.length > 150 || CONTROLE.test(String(corpo.nome || ""))) return recusa("Escreva o nome da área (até 150 letras).");
  const pastorMembroId = inteiro(corpo.pastorMembroId);
  if (!pastorMembroId) return recusa("Escolha o pastor de área.");
  const ids = corpo.congregacaoIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((x) => inteiro(x))) return recusa("Marque as congregações que passam para a área nova.");
  return { ok: true, dados: { nome, pastorMembroId, congregacaoIds: [...new Set(ids)] } };
}

/** trocar o pastor de área (r36Trocar): o pastor novo, a partir de quando (de hoje até um ano) e quem decidiu (fica na trilha) */
function validarTroca(corpo, hoje) {
  const membroId = inteiro(corpo.membroId);
  if (!membroId) return recusa("Escolha o pastor novo.");
  const erro = dataDaMudanca(corpo.desde, hoje, "em que o pastor novo começa");
  if (erro) return recusa(erro);
  const decididoPor = texto(corpo.decididoPor);
  if (!decididoPor || decididoPor.length > 100 || CONTROLE.test(String(corpo.decididoPor || ""))) return recusa("Escreva quem decidiu a troca (até 100 letras).");
  return { ok: true, dados: { membroId, desde: corpo.desde, decididoPor } };
}

/** o que a troca faz com os mandatos de pastor da área que estão abertos: o que corre no dia acaba na véspera (o fim marcado; ele segue até lá, com o
 *  acesso); o que começaria no dia ou depois é cancelado (encerrado no próprio início, com o motivo TROCA); o que acaba antes do dia não muda */
function planoDaTroca(abertos, desde) {
  return (abertos || []).filter((m) => m.fim >= desde).map((m) => (m.inicio < desde
    ? { mandatoId: m.mandatoId, membroId: m.membroId, acao: "ENCURTAR", fim: somaDias(desde, -1) }
    : { mandatoId: m.mandatoId, membroId: m.membroId, acao: "CANCELAR", encerradoEm: m.inicio }));
}

/** a troca marcada (r36AreaLocal), dos mandatos de pastor da área que não foram encerrados: o pastor de hoje (até quando) e o próximo, outra pessoa,
 *  a partir do dia. O mandato do ano que vem da mesma pessoa (a virada) não é troca. Sem troca, null. */
function trocaMarcada(pastores, hoje) {
  const lista = (pastores || []).filter((m) => m.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const atual = lista.find((m) => m.inicio <= hoje) || null;
  const proximo = lista.find((m) => m.inicio > hoje && (!atual || m.membroId !== atual.membroId)) || null;
  if (!proximo) return null;
  return { pastor: atual ? { membroId: atual.membroId, nome: atual.nome, ate: atual.fim } : null,
    proximo: { membroId: proximo.membroId, nome: proximo.nome, desde: proximo.inicio } };
}

module.exports = { numeroDaCongregacao, numeroDoNome, nomeSemNumero, semMarcaDeSaida, conferirFechamento, validarAreaNova, validarTroca, planoDaTroca, trocaMarcada, proximoNumero, slugDe, lerCepENumero, validarNova, validarPonto, validarMudanca, validarJuntar, validarReabrir, nomeDoPassado, somaDias, dataBr };
