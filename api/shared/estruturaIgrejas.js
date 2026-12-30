// shared/estruturaIgrejas.js — as regras puras das áreas, dos números e das congregações (FASE 10, módulo 3, F10; desenho aprovado: r35-igrejas e
// r35-mudar; respostas dele de 23/11/2026):
//  - cada congregação tem o NÚMERO de abertura (a Sede é a 1; a ordem é pelo número); a nova recebe o próximo (o maior + 1);
//  - quando uma congregação fecha, as que vêm depois DESCEM um número, e o histórico guarda o número de cada época;
//  - mudar de área e fechar têm DATA (de hoje até um ano): o passado fica com a área antiga e com o nome antigo — por isso nunca para trás;
//  - o ponto de culto guarda o bairro (da lista), o dia e a hora, o responsável e o endereço da casa (só a liderança vê).
// O banco em shared/estruturaIgrejasDb.js; a rota em api/EstruturaIgrejas.
const { dataValida } = require("./estrutura");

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
function numeroDaCongregacao({ numero, nome }) {
  if (numero !== null && numero !== undefined) return Number(numero);
  return numeroDoNome(nome);
}
// ler o número do nome é a regra única da #332 (shared/ordemCongregacoes.js e front/src/comum/ordem.ts): até 4 algarismos no começo, seguidos de hífen.
// Escrever aceita também o travessão: com a coluna 11, o nome "11 – Sinai" muda junto com ela
const NUMERO_NO_NOME = /^(\s*)(\d{1,4})(?=\s*[-–—])/;
function numeroDoNome(nome) {
  const m = /^(\s*)(\d{1,4})\s*-/.exec(String(nome || ""));
  return m && Number(m[2]) > 0 ? Number(m[2]) : null;
}
/** o nome sem o número: "13 - Peniel" -> "Peniel" */
const nomeSemNumero = (nome) => String(nome || "").replace(/^\s*\d{1,4}\s*[-–—]\s*/, "") || String(nome || "");
/** o nome é único: a que saiu com o nome que uma aberta vai receber fica "12 - Peniel (desativada, código 7)" (shared/estruturaNumeracaoDb.js); sem a marca,
 *  o nome de antes */
const semMarcaDeSaida = (nome) => String(nome || "").replace(/ \(desativada, código \d+\)$/, "");
/** o nome com outro número na frente, na mesma forma de escrever ("013 - Peniel" -> "012 - Peniel"); o nome sem número fica como está. `zeros`: as casas
 *  da lista escrita com zero na frente (01, 02, ... 10: a 10 vira 09) */
function nomeComNumero(nome, numero, zeros = 0) {
  return String(nome).replace(NUMERO_NO_NOME, (_, espaco, n) => espaco + String(numero).padStart(n.startsWith("0") ? n.length : n.length >= zeros ? zeros : 0, "0"));
}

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

/** A NUMERAÇÃO QUE DESCE quando uma congregação sai (fecha ou, na #333, é excluída): as que vêm depois descem um número, sem buraco; as de antes e as sem
 *  número ficam. O número mora em dois lugares, a coluna e o começo do nome ("13 - Peniel"), e cada um desce pelo seu valor (os dois podem não combinar).
 *  Se outra aberta continua com o número de quem sai (número repetido), não há buraco: ninguém desce. `fechada`: a que já fechou e espera a rotina descer
 *  a numeração dela (desce junto, mas não ocupa número). -> [{ id, nome, nomeNovo, numero, numeroNovo, de, para }], só as que mudam, pela ordem */
function renumeracao(outras, saiu) {
  const escrito = (c) => numeroDoNome(c.nome) ?? (Number((NUMERO_NO_NOME.exec(c.nome) || [])[2]) === c.numero ? c.numero : null);
  const noNome = (c) => escrito(c) ?? (Number.isInteger(c.numero) ? c.numero : null);
  const vaga = (n, le) => (n !== null && !outras.some((c) => !c.fechada && le(c) === n) ? n : Infinity);
  const coluna = vaga(numeroDaCongregacao(saiu), numeroDaCongregacao), nome = vaga(noNome(saiu), noNome);
  const zeros = Math.max(0, ...outras.map((c) => (/^\s*(0\d{1,3})\s*[-–—]/.exec(c.nome) || ["", ""])[1].length));
  return outras.map((c) => {
    const n = escrito(c);
    const nomeNovo = n !== null && n > nome ? nomeComNumero(c.nome, n - 1, zeros) : c.nome;
    const numero = c.numero ?? null, numeroNovo = numero !== null && numero > coluna ? numero - 1 : numero;
    return { id: c.id, nome: c.nome, nomeNovo, numero, numeroNovo, de: numeroDaCongregacao(c), para: numeroDaCongregacao({ nome: nomeNovo, numero: numeroNovo }) };
  }).filter((x) => x.nomeNovo !== x.nome || x.numeroNovo !== x.numero).sort((a, b) => a.de - b.de);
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

/** a ordem em que as numerações descem (a rotina do dia seguinte): o dia do fechamento primeiro; no mesmo dia, o número maior antes — a 20 e a 12
 *  fecham juntas: a 21 vira 19 e a 13 vira 12 */
function ordemDosFechamentos(lista) {
  return [...lista].sort((a, b) => (a.em < b.em ? -1 : a.em > b.em ? 1 : (b.numero ?? 0) - (a.numero ?? 0)));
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

module.exports = { numeroDaCongregacao, numeroDoNome, nomeComNumero, nomeSemNumero, semMarcaDeSaida, conferirFechamento, ordemDosFechamentos, validarAreaNova, validarTroca, planoDaTroca, trocaMarcada, proximoNumero, slugDe, lerCepENumero, validarNova, validarPonto, renumeracao, validarMudanca, validarJuntar, nomeDoPassado, somaDias, dataBr };
