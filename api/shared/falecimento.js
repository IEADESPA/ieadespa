// shared/falecimento.js (FASE 10, Membros, missão B, fatia 5, #78; r29-falecimento) — as regras puras do falecimento: a data e quem informou bastam (a certidão
// é opcional, porque a família nem sempre entrega); o que "a ficha de quem faleceu" mostra. A ficha fica inteira por 1 ano, contado do registro; depois se apaga de uma vez
// (shared/apagamentoSaida.js), e ficam só o nome e a matrícula.
// As consultas e a transação: shared/falecimentoDb.js. A rota: api/SaidasDoRol.
const { idadeNoDia, dataBr } = require("./saidaMembro");

const INFORMOU_MAX = 120;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaDeVerdade = (d) => typeof d === "string" && DIA.test(d) && !Number.isNaN(Date.parse(d)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** o que a secretaria preencheu: { ok: true, data, informadoPor } ou { ok: false, mensagem }. `nascimento`: o da ficha, quando tem */
function validar(corpo, { hoje, nascimento = null }) {
  const nao = (mensagem) => ({ ok: false, mensagem });
  const { data } = corpo;
  if (!diaDeVerdade(data)) return nao("Informe a data do falecimento.");
  if (data > hoje) return nao("A data do falecimento não pode ser depois de hoje.");
  if (nascimento && data < nascimento) return nao("A data do falecimento é antes do nascimento que está na ficha. Confira.");
  const informadoPor = typeof corpo.informadoPor === "string" ? corpo.informadoPor.trim().replace(/\s+/g, " ") : "";
  if (!informadoPor) return nao("Informe quem avisou do falecimento.");
  if (informadoPor.length > INFORMOU_MAX) return nao(`Quem informou: até ${INFORMOU_MAX} letras.`);
  return { ok: true, data, informadoPor };
}

const ano = (dia) => dia.slice(0, 4);
const contar = (n, um, varios) => (n ? [`${n} ${n === 1 ? um : varios}`] : []);
const minuscula = (texto) => `${texto.charAt(0).toLowerCase()}${texto.slice(1)}`;
const ela = (sexo) => sexo === "F";

// "Tesoureiro (Vila Nova)" -> "Tesoureiro de Vila Nova"; com o tempo no cargo, quando passou de um ano
function textoDoCargo(c) {
  const nome = c.nome.replace(/ \((.+)\)$/, (_t, lugar) => ` ${/^Área/i.test(lugar) ? "da" : "de"} ${lugar}`);
  const anos = c.fim ? idadeNoDia(c.inicio, c.fim) : 0;
  return anos ? `${nome}, por ${anos} ano${anos === 1 ? "" : "s"}` : nome;
}

// da linha do tempo da ficha (shared/linhaDoTempo.js), só a vida na igreja; os cargos e as consagrações vêm das fontes da carta, e a papelada fica na ficha
const DA_VIDA = new Set(["CONVERSAO", "ADMISSAO", "READMISSAO", "BATISMO_AGUAS", "BATISMO_ESPIRITO_SANTO", "CASAMENTO", "APRESENTACAO", "MARCO", "FALECIMENTO"]);
function montarLinha({ fontes, eventos, data }) {
  const { membro, localBatismo } = fontes;
  const itens = eventos.filter((e) => e.data && DA_VIDA.has(e.tipo) && !(e.tipo === "ADMISSAO" && e.data === membro.dataBatismo))
    .map((e) => ({ dia: e.data, texto: e.tipo === "BATISMO_AGUAS" && localBatismo ? `${e.titulo}, em ${localBatismo}` : e.titulo, fim: e.tipo === "FALECIMENTO" }));
  for (const c of fontes.consagracoes) if (c.data) itens.push({ dia: c.data, texto: `Consagrad${ela(membro.sexo) ? "a" : "o"} a ${minuscula(c.nome)}` });
  for (const c of fontes.cargos) if (c.inicio) itens.push({ dia: c.inicio, texto: textoDoCargo(c) });
  return itens.sort((x, y) => Number(!!x.fim) - Number(!!y.fim) || x.dia.localeCompare(y.dia)).map((i) => ({ quando: i.fim ? dataBr(data) : ano(i.dia), texto: i.texto }));
}

/**
 * "A ficha de quem faleceu": { pessoa, fatos: [[rótulo, valor]], linha: [{ quando, texto }] }. Só entra o que a ficha tem. `fontes`:
 * saidaRolDb.lerFontesDaCarta; `eventos`: linhaDoTempo.montarLinhaDoTempo; `familia`: { conjuge: { nome, sexo, viuvo } | null, filhos, netos };
 * `registro`: { informadoPor, registradoEm } ou null (a ficha marcada antes desta tela).
 */
function montarFicha({ fontes, eventos, data, familia, registro }) {
  const m = fontes.membro;
  const { conjuge } = familia;
  const parentes = [
    ...(conjuge ? [`${ela(conjuge.sexo) ? "a" : conjuge.sexo === "M" ? "o" : "com"} ${conjuge.nome.split(" ")[0]}${conjuge.viuvo ? ` (${ela(conjuge.sexo) ? "viúva" : "viúvo"})` : ""}`] : []),
    ...contar(familia.filhos, "filho", "filhos"), ...contar(familia.netos, "neto", "netos")];
  const ultima = fontes.consagracoes.slice().sort((x, y) => String(x.data || "").localeCompare(String(y.data || ""))).at(-1);
  const fatos = [];
  if (parentes.length) fatos.push(["Família", parentes.join(", ")]);
  if (m.dataBatismo) fatos.push(["Batismo", `${ano(m.dataBatismo)}${fontes.localBatismo ? `, em ${fontes.localBatismo}` : ""}`]);
  if (ultima) fatos.push(["Cargo", `${minuscula(ultima.nome)}${ultima.data ? `, desde ${ano(ultima.data)}` : ""}`]);
  if (registro) fatos.push(["Informou", `${registro.informadoPor}, em ${dataBr(registro.registradoEm)}`]);
  return { pessoa: { membroId: m.membroId, nome: m.nome, sexo: m.sexo, congregacao: m.congregacao, faleceuEm: data, idade: idadeNoDia(m.nascimento, data) },
    fatos, linha: montarLinha({ fontes, eventos, data }) };
}

module.exports = { INFORMOU_MAX, validar, montarFicha };
