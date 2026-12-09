// shared/estruturaVirada.js — A VIRADA DO ANO DA GERAL (FASE 10, módulo 3; r33-posse "virada", aprovada em 25/11/2026): as regras puras. A consulta
// fica em shared/estruturaViradaDb.js e a rota em api/Estrutura (GET e POST estrutura/virada, POST estrutura/virada/{mandatoId}).
//
// As regras dele (docs/plano/fase-10-registro-ate-02-12-2026.md, a resposta 3 ajustada na r32 e a r33 conferida):
//  - a renovação em lote ("continuam em 2027") é só do executivo, feita pela Geral: os dirigentes e os pastores de área. A diretoria de cada
//    congregação não entra: em janeiro, o dirigente cadastra a dele (r33-posse "janeiro");
//  - cada um que continua recebe o termo do ano que vem, com as 3 partes, e aceita no celular ou no balcão; o Presidente confirma numa lista;
//  - quem não continua perde o cargo e o acesso em 31/12, às 23h59 (o mandato vence); o novo, a Geral ou o pastor de área põe ("Pôr o novo ›").
// A linha de cada lugar (a congregação, com o dirigente; a área, com o pastor):
//  - A_MANDAR: o mandato deste ano vai até 31/12 e a Geral não desmarcou: "continua em 2027", a marca se tira;
//  - NAO_CONTINUA: a Geral desmarcou (EstruturaMandatos.NaoContinua, migração 435): "não continua · sai em 31/12", com o "Pôr o novo ›";
//  - MANDADO: o mandato do ano que vem já existe, com a mesma pessoa (o lote, ou o "Pôr o novo" com ela): continua, e a marca não muda mais;
//  - NOVO_POSTO: o mandato do ano que vem já existe, com outra pessoa (ou sem ninguém hoje): "o novo: ...";
//  - SEM_NINGUEM: ninguém no cargo até 31/12 e ninguém posto para o ano que vem: "sem dirigente", com o "Pôr o novo ›".
const regras = require("./estrutura");
const { diasAteAVirada } = require("./estruturaPainel");

const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const MAX_DO_LOTE = 1000;
const MAIOR_ID = 2147483647;

const porNumero = (a, b) => (a.numero ?? 99999) - (b.numero ?? 99999) || String(a.nome).localeCompare(String(b.nome), "pt-BR", { numeric: true });
const porNome = (a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR", { numeric: true });
const continua = (l) => l.estado === "A_MANDAR" || l.estado === "MANDADO";
const paraPor = (l) => l.estado === "NAO_CONTINUA" || l.estado === "SEM_NINGUEM";

// a linha de um lugar: `atual` é o mandato que vence na virada (aberto, deste ano, até 31/12); `proximo`, o primeiro do ano que vem
function linhaDoLugar({ lugarTipo, lugar, titulo, cargoId, rotulo, semNinguem, atual, proximo, ano }) {
  const nome = (x) => regras.nomeComTitulo(x.nome, x.cargoMinisterial);
  const porONovo = { cargoId, posicao: 1, lugarTipo, lugarId: lugar.id, rotulo, lugarNome: lugar.nome, vagoDesde: null, inicio: `${ano}-01-01` };
  const base = { chave: `${lugarTipo}:${lugar.id}`, lugarTipo, lugarId: lugar.id, numero: lugar.numero ?? null, titulo, mandatoId: atual ? atual.mandatoId : null };
  if (proximo && atual && proximo.membroId === atual.membroId) {
    return { ...base, estado: "MANDADO", marcada: true, podeMarcar: false, porONovo: null,
      sub: `${nome(atual)} · continua em ${ano} · termo ${proximo.termoAceito ? "aceito" : "mandado"}` };
  }
  if (proximo) {
    return { ...base, estado: "NOVO_POSTO", marcada: false, podeMarcar: false, porONovo: null,
      sub: atual ? `${nome(atual)} sai em 31/12 · o novo: ${nome(proximo)}` : `o novo: ${nome(proximo)} · a partir de 01/01` };
  }
  if (!atual) return { ...base, estado: "SEM_NINGUEM", marcada: false, podeMarcar: false, porONovo, sub: semNinguem };
  if (atual.naoContinua) return { ...base, estado: "NAO_CONTINUA", marcada: false, podeMarcar: true, porONovo, sub: `${nome(atual)} não continua · sai em 31/12` };
  return { ...base, estado: "A_MANDAR", marcada: true, podeMarcar: true, porONovo: null, sub: `${nome(atual)} · continua em ${ano}` };
}

const contar = (linhas) => ({ continuam: linhas.filter(continua).length, total: linhas.length });

// `congregacoes`: as ativas ({ id, numero, nome, areaId, areaNome }); `areas`: as ativas ({ id, nome }); `mandatos`: os abertos dos dois cargos, deste ano e
// do que vem ({ mandatoId, escopoTipo, escopoId, cargoId, posicao, membroId, nome, cargoMinisterial, inicio, fim, encerradoEm, naoContinua, termoAceito });
// `cargos`: { dirigente, pastor } (os CargoId).
function montarVirada({ hoje, congregacoes, areas, mandatos, cargos }) {
  const deAno = anoDe(hoje);
  const ano = deAno + 1;
  const fimDoAno = `${deAno}-12-31`;
  const abertos = (mandatos || []).filter((x) => !x.encerradoEm && Number(x.posicao) === 1);
  const doLugar = (tipo, id, cargoId) => abertos.filter((x) => x.escopoTipo === tipo && x.escopoId === id && x.cargoId === cargoId);
  const lerLugar = (tipo, id, cargoId) => {
    const ms = doLugar(tipo, id, cargoId);
    const atual = ms.filter((x) => String(x.inicio).slice(0, 4) === String(deAno) && String(x.fim).slice(0, 10) === fimDoAno)
      .sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)))[0] || null;
    const proximo = ms.filter((x) => String(x.inicio).slice(0, 4) === String(ano)).sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)))[0] || null;
    return { atual, proximo };
  };

  const linhaDaCongregacao = (c) => linhaDoLugar({ lugarTipo: "CONGREGACAO", lugar: c, titulo: c.numero != null ? `${c.numero} · ${c.nome}` : c.nome,
    cargoId: cargos.dirigente, rotulo: regras.CARGO_DIRIGENTE, semNinguem: "sem dirigente", ano, ...lerLugar("CONGREGACAO", c.id, cargos.dirigente) });
  const ativas = [...(areas || [])].sort(porNome);
  const ids = new Set(ativas.map((a) => a.id));
  const grupos = ativas.map((a) => ({ id: a.id, nome: a.nome, congs: (congregacoes || []).filter((c) => c.areaId === a.id) }));
  const soltas = (congregacoes || []).filter((c) => !c.areaId || !ids.has(c.areaId));
  if (soltas.length) grupos.push({ id: null, nome: "Sem área", congs: soltas });
  const daArea = grupos.map((g) => {
    const linhas = [...g.congs].sort(porNumero).map(linhaDaCongregacao);
    return { id: g.id, nome: g.nome, linhas, ...contar(linhas) };
  }).filter((g) => g.linhas.length);

  const linhasDosPastores = ativas.map((a) => linhaDoLugar({ lugarTipo: "AREA", lugar: a, titulo: a.nome, cargoId: cargos.pastor, rotulo: regras.CARGO_PASTOR_DE_AREA,
    semNinguem: "sem pastor de área", ano, ...lerLugar("AREA", a.id, cargos.pastor) }));

  const todasDasCongs = daArea.flatMap((g) => g.linhas);
  const aMandar = (ls) => ls.filter((l) => l.estado === "A_MANDAR").length;
  return {
    ano, deAno,
    numeros: {
      dirigentes: contar(todasDasCongs),
      pastores: contar(linhasDosPastores),
      paraPor: [...todasDasCongs, ...linhasDosPastores].filter(paraPor).length,
      aMandar: { total: aMandar(todasDasCongs) + aMandar(linhasDosPastores), dirigentes: aMandar(todasDasCongs), pastores: aMandar(linhasDosPastores) },
      dias: diasAteAVirada(hoje)
    },
    areas: daArea,
    pastores: { linhas: linhasDosPastores, ...contar(linhasDosPastores) }
  };
}

// ---------- os pedidos: o lixo para antes do banco ----------
const idValido = (v) => Number.isSafeInteger(v) && v > 0 && v <= MAIOR_ID;
// POST estrutura/virada { ano, mandatos }: o ano é o que vem; a lista, os mandatos de agora que continuam (sem repetir, no máximo 1.000)
function validarMandar(corpo, hoje) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { erro: "Pedido inválido." };
  if (corpo.ano !== anoDe(hoje) + 1) return { erro: `A virada é para ${anoDe(hoje) + 1}.` };
  const lista = corpo.mandatos;
  if (!Array.isArray(lista) || !lista.length || lista.length > MAX_DO_LOTE || !lista.every(idValido) || new Set(lista).size !== lista.length) {
    return { erro: "A lista de quem continua veio errada. Abra a virada de novo." };
  }
  return { ano: corpo.ano, mandatos: [...lista] };
}
// POST estrutura/virada/{mandatoId} { continua }: a marca da linha
function validarMarca(corpo) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo) || typeof corpo.continua !== "boolean") return { erro: "Diga se continua ou não." };
  return { continua: corpo.continua };
}

module.exports = { montarVirada, validarMandar, validarMarca, MAX_DO_LOTE };
