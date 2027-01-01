// shared/estruturaVariosCargos.js (FASE 10, módulo 3, F6d, 08/12/2026) — VÁRIOS CARGOS AO MESMO TEMPO, CADA UM NO NÍVEL DELE (r36-varios; ele, 26/11: a
// pessoa pode ter vários cargos em níveis diferentes, cada cargo dá o acesso NO NÍVEL DELE e um não alarga o outro).
//
// Duas telas leem daqui:
//  - "Pôr no cargo" quem já tem um cargo (a Secretaria Geral põe o João, 1º tesoureiro de Liberdade, como pastor da Área 4): o aviso com os cargos que ele
//    já tem, a tabela "Como fica o acesso do João" (módulo, hoje, com o novo cargo, pelo cargo de) e a regra "Um cargo não alarga o outro" (GET
//    estrutura/candidatos/{membroId}, com o mesmo alvo da busca de "Quem");
//  - "O meu acesso no sistema", na Minha vida (GET termos-posse/meu-acesso): os meus cargos, onde vejo cada módulo, o que não vejo e onde o módulo abre.
//
// A FONTE de acesso é o mandato que vale hoje (o início chegou, o fim não passou, não foi encerrado), com os módulos do perfil do cargo (EstruturaPerfis,
// migração 430; o acesso sem cargo da F6c, migração 432, com os do cargo escolhido pela Geral). O acesso de verdade é o de shared/acessoPeloCargo.js: o
// termo aceito e os 90 dias; aqui, "Pôr no cargo" mostra o que cada cargo dá (o termo é o passo seguinte), e "O meu acesso" conta só o que já vale, com o
// que falta em cada cargo. O cargo da Geral não tem termo e vale para a igreja toda, com os módulos do PAPEL dele (#242, shared/cargosDaGeral.js), o que age e o
// que só vê.
const { sql } = require("./db");
const regras = require("./estrutura");
const cargosDaGeral = require("./cargosDaGeral");
const { cargoComLugar } = require("./estruturaAcessosDb");

const MODULOS = ["membros", "financeiro", "estrutura", "deptos"];
const NOME = { membros: "Membros", financeiro: "Financeiro", estrutura: "Estrutura", deptos: "Departamentos" };
const COM_ARTIGO = { membros: "os Membros", financeiro: "o Financeiro", estrutura: "a Estrutura", deptos: "os Departamentos" };
const PLURAL = { membros: true, financeiro: false, estrutura: false, deptos: true };
// o que se vê de cada módulo, na frase "vai ver as fichas e a estrutura da Área 4 inteira" (r36)
const O_QUE_VE = { membros: "as fichas", financeiro: "o Financeiro", estrutura: "a estrutura", deptos: "os relatórios dos departamentos" };
const ORDEM_DO_NIVEL = { GLOBAL: 0, AREA: 1, CONGREGACAO: 2 };

const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const minuscula = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const maiuscula = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const dataBr = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
const juntar = (l) => (l.length <= 1 ? l[0] || "" : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);
const unicos = (l) => [...new Set(l)];
const uma = (l, chave) => { const vistos = new Set(); return l.filter((x) => (vistos.has(chave(x)) ? false : (vistos.add(chave(x)), true))); };

// "pastor de área", "tesoureiro"; o acesso sem cargo: "acesso dado pela Geral"
const doCargo = (f) => (f.semCargo ? "acesso dado pela Geral" : minuscula(f.cargo));
// o cargo sem o nível: "pastor", "secretário", "tesoureiro" ("o cargo de pastor não traz o Financeiro")
const semNivel = (f) => (f.semCargo ? `${minuscula(f.perfil || "")} (sem cargo)` : minuscula(String(f.cargo).replace(/\s+(de|da) área$/i, "")));
// "só Liberdade" → "só de Liberdade"; "a Área 4 inteira" → "da Área 4 inteira"; "a igreja toda" → "da igreja toda"
const de = (onde) => (onde.startsWith("só ") ? `só de ${onde.slice(3)}` : onde.startsWith("a ") ? `d${onde}` : `de ${onde}`);

// Onde se vê um módulo, juntando as fontes: o cargo da Geral é a igreja toda; a área cobre as congregações de dentro dela; o resto soma.
// { onde: "a Área 4 inteira e Vila Nova", pelo: "pastor de área e secretário", pelaFrase: "pelos cargos de ...", fontes } ou null.
function ondeVe(fontes, modulo) {
  const com = fontes.filter((f) => f.modulos.includes(modulo));
  if (!com.length) return null;
  const geral = com.filter((f) => f.escopoTipo === "GLOBAL");
  const areas = com.filter((f) => f.escopoTipo === "AREA");
  const daArea = new Set(areas.map((f) => f.escopoId));
  const congs = com.filter((f) => f.escopoTipo === "CONGREGACAO" && !daArea.has(f.areaId));
  const quem = geral.length ? geral : [...areas, ...congs];
  const lugares = [...uma(areas, (f) => f.escopoId).map((f) => `a ${f.lugar} inteira`), ...uma(congs, (f) => f.escopoId).map((f) => f.lugar)];
  const onde = geral.length ? "a igreja toda" : areas.length ? juntar(lugares) : `só ${juntar(lugares)}`;
  const cargos = unicos(quem.filter((f) => !f.semCargo).map(doCargo));
  const pelaFrase = juntar([cargos.length ? `pelo${cargos.length > 1 ? "s cargos" : " cargo"} de ${juntar(cargos)}` : null,
    quem.some((f) => f.semCargo) ? "pelo acesso dado pela Geral" : null].filter(Boolean));
  return { onde, pelo: juntar(unicos(quem.map(doCargo))), pelaFrase, fontes: quem };
}

// os módulos agrupados pelo lugar, na ordem fixa: [{ onde, mods }]
function porLugar(linhas, campo) {
  const grupos = [];
  for (const x of linhas) {
    const g = grupos.find((y) => y.onde === x[campo]);
    if (g) g.mods.push(x.modulo); else grupos.push({ onde: x[campo], mods: [x.modulo] });
  }
  return grupos;
}

// "Pôr no cargo" quem já tem um cargo: a tabela (só os módulos que alguém dá) e a regra (r36: "Um cargo não alarga o outro. O João vai ver as fichas e a
// estrutura da Área 4 inteira, mas o Financeiro continua só de Liberdade: o cargo de pastor não traz o Financeiro, e o de tesoureiro é só da congregação.")
function comoFica(atuais, nova) {
  const modulos = [];
  for (const m of MODULOS) {
    const antes = ondeVe(atuais, m);
    const depois = ondeVe([...atuais, nova], m);
    if (!antes && !depois) continue;
    const hoje = antes ? antes.onde : null;
    const com = depois ? depois.onde : null;
    modulos.push({ modulo: m, nome: NOME[m], hoje, depois: com, pelo: (depois || antes).pelo, muda: hoje !== com });
  }
  const ganha = modulos.filter((x) => x.muda && x.depois);
  const ficam = modulos.filter((x) => !x.muda && x.hoje);
  let regra = null;
  if (ganha.length && ficam.length) {
    const fica = porLugar(ficam, "hoje").map((g) => `${juntar(g.mods.map((m) => COM_ARTIGO[m]))} ${g.mods.length > 1 || PLURAL[g.mods[0]] ? "continuam" : "continua"} ${de(g.onde)}`);
    // o cargo de antes que dá o que fica: um só, da congregação ou da área ("o de tesoureiro é só da congregação")
    const deAntes = uma(ficam.flatMap((x) => ondeVe(atuais, x.modulo).fontes), (f) => f.mandatoId);
    const soDe = deAntes.length === 1 && !deAntes[0].semCargo && deAntes[0].escopoTipo !== "GLOBAL"
      ? `o de ${semNivel(deAntes[0])} é só da ${deAntes[0].escopoTipo === "AREA" ? "área" : "congregação"}` : null;
    regra = { ganha: juntar(porLugar(ganha, "depois").map((g) => `${juntar(g.mods.map((m) => O_QUE_VE[m]))} ${de(g.onde)}`)), fica: juntar(fica),
      naoTraz: `o cargo de ${semNivel(nova)} não traz ${juntar(ficam.map((x) => COM_ARTIGO[x.modulo]))}`, soDe };
  }
  return { modulos, regra };
}

// um cargo que a pessoa já tem: "1º tesoureiro de Liberdade (nº 31)" e, para "O acesso de tesoureiro de Liberdade não muda nada enquanto isso", o cargo sem
// a posição; o acesso sem cargo: "um acesso sem cargo de secretário em Vila Nova, até 31/03/2027"
function descreverCargo(f) {
  if (f.semCargo) {
    const perfil = minuscula(f.perfil || "");
    return { mandatoId: f.mandatoId, texto: `um acesso sem cargo de ${perfil} em ${f.lugar}, até ${dataBr(f.fim)}`, acessoDe: `${perfil} em ${f.lugar}, dado pela Geral`,
      nivel: f.escopoTipo, semCargo: true };
  }
  const comLugar = cargoComLugar({ cargo: f.cargo, posicoes: f.posicoes, posicao: f.posicao, escopoTipo: f.escopoTipo, lugar: f.lugar });
  const semPosicao = cargoComLugar({ cargo: f.cargo, posicoes: 1, posicao: 1, escopoTipo: f.escopoTipo, lugar: f.lugar });
  return { mandatoId: f.mandatoId, texto: f.escopoTipo === "CONGREGACAO" && f.numero != null ? `${comLugar} (nº ${f.numero})` : comLugar, acessoDe: semPosicao,
    nivel: f.escopoTipo, semCargo: false };
}

// o cargo vale hoje? O da Geral (sem termo), confirmado por quem dá os acessos; os outros, com o termo aceito e os 90 dias de membro (shared/acessoPeloCargo.js)
function situacao(f, hoje) {
  if (f.escopoTipo === "GLOBAL") return f.espera ? { vale: false, falta: "confirmacao", aPartirDe: null } : { vale: true, falta: null, aPartirDe: null };
  if (!f.aceito) return { vale: false, falta: "termo", aPartirDe: null };
  const tempo = regras.tempoDeMembro(f.admissao, hoje);
  return tempo.pode ? { vale: true, falta: null, aPartirDe: null } : { vale: false, falta: "tempo", aPartirDe: tempo.podeAPartirDe };
}
const emOrdem = (fontes) => [...fontes].sort((a, b) => (a.semCargo ? 1 : 0) - (b.semCargo ? 1 : 0) || ORDEM_DO_NIVEL[a.escopoTipo] - ORDEM_DO_NIVEL[b.escopoTipo]
  || a.ordem - b.ordem || a.mandatoId - b.mandatoId);
function ondeDoCargo(f, congsDaArea) {
  if (f.escopoTipo === "GLOBAL") return "a igreja toda";
  if (f.escopoTipo === "AREA") { const n = congsDaArea.get(f.escopoId) || 0; return n === 1 ? `a congregação da ${f.lugar}` : `as ${n} congregações da ${f.lugar}`; }
  return `só ${f.lugar}${f.numero != null ? ` (nº ${f.numero})` : ""}`;
}

// "O meu acesso no sistema" (r36-varios, o João): os cargos (o da Geral, os da área, os da congregação e, por último, o acesso sem cargo), onde vejo cada
// módulo (só o que já vale), o que não vejo ("O Financeiro das outras 6 congregações da Área 4: o cargo de pastor não traz o Financeiro.") e onde o módulo
// abre ("O Financeiro abre direto em Liberdade; o seletor de congregação não mostra as outras."), estas duas só para quem tem cargo de área.
// `congsDaArea`: Map área → quantas congregações ativas.
function meuAcesso(fontes, congsDaArea, hoje) {
  const ordem = emOrdem(fontes);
  const cargos = ordem.map((f) => {
    const s = situacao(f, hoje);
    const mods = MODULOS.filter((m) => f.modulos.includes(m)).map((m) => NOME[m]);
    return { mandatoId: f.mandatoId, titulo: f.semCargo ? `Sem cargo, perfil de ${minuscula(f.perfil || "")}` : maiuscula(descreverCargo({ ...f, numero: null }).texto),
      onde: ondeDoCargo(f, congsDaArea), modulos: mods.length ? juntar(mods) : "nenhum módulo ainda", nivel: f.semCargo ? "SEM_CARGO" : f.escopoTipo, ...s,
      ate: f.semCargo ? f.fim : null };
  });
  const validas = ordem.filter((f) => situacao(f, hoje).vale);
  const vistos = MODULOS.map((m) => [m, ondeVe(validas, m)]).filter(([, o]) => o);
  const modulos = vistos.map(([m, o]) => ({ modulo: m, nome: NOME[m], onde: o.onde, pelo: o.pelaFrase }));
  const naoVe = [];
  const areas = validas.filter((f) => f.escopoTipo === "AREA");
  for (const a of areas) {
    const total = congsDaArea.get(a.escopoId) || 0;
    for (const [m, o] of vistos) {
      if (a.modulos.includes(m) || o.onde === "a igreja toda" || o.fontes.some((f) => f.escopoTipo === "AREA" && f.escopoId === a.escopoId)) continue;
      const dentro = new Set(o.fontes.filter((f) => f.escopoTipo === "CONGREGACAO" && f.areaId === a.escopoId).map((f) => f.escopoId)).size;
      if (!dentro || dentro >= total) continue;
      const outras = total - dentro;
      naoVe.push(`${maiuscula(COM_ARTIGO[m])} ${outras === 1 ? "da outra congregação" : `das outras ${outras} congregações`} da ${a.lugar}: o cargo de ${semNivel(a)} não traz ${COM_ARTIGO[m]}.`);
    }
  }
  const abre = areas.length ? vistos.filter(([, o]) => o.fontes.length === 1 && o.fontes[0].escopoTipo === "CONGREGACAO")
    .map(([m, o]) => `${maiuscula(COM_ARTIGO[m])} ${PLURAL[m] ? "abrem" : "abre"} direto em ${o.fontes[0].lugar}; o seletor de congregação não mostra as outras.`) : [];
  return { cargos, modulos, naoVe, abre };
}

// ---------- o banco ----------
// As linhas (um mandato × um módulo do perfil) juntas por pessoa e por mandato. Módulo desconhecido não entra (falha fechada).
function fontesDasLinhas(linhas) {
  const porMembro = new Map();
  const porMandato = new Map();
  for (const l of linhas || []) {
    let f = porMandato.get(Number(l.MandatoId));
    if (!f) {
      const tipo = l.EscopoTipo;
      f = { mandatoId: Number(l.MandatoId), escopoTipo: tipo, escopoId: l.EscopoId == null ? null : Number(l.EscopoId),
        lugar: tipo === "AREA" ? l.Area || "" : tipo === "CONGREGACAO" ? l.Congregacao || "" : "", numero: l.Numero == null ? null : Number(l.Numero),
        areaId: l.AreaId == null ? null : Number(l.AreaId), cargo: l.Cargo, posicoes: Number(l.Posicoes) || 1, posicao: Number(l.Posicao) || 1, ordem: Number(l.Ordem) || 0,
        perfil: l.Perfil || null, semCargo: !!l.Perfil, modulos: [], aceito: !!l.AceitoEm, admissao: iso(l.DataAdmissao), inicio: iso(l.Inicio), fim: iso(l.Fim) };
      porMandato.set(f.mandatoId, f);
      const lista = porMembro.get(Number(l.MembroId)) || [];
      lista.push(f);
      porMembro.set(Number(l.MembroId), lista);
    }
    const modulo = regras.moduloDaTela(l.Modulo);
    if (MODULOS.includes(modulo) && !f.modulos.includes(modulo)) f.modulos.push(modulo);
  }
  for (const f of porMandato.values()) f.modulos = MODULOS.filter((m) => f.modulos.includes(m));
  return porMembro;
}

// os módulos que os cargos da Geral dão, pelo papel de cada um
async function modulosDosCargosDaGeral(pool, nomes) {
  const papeis = nomes.length ? await cargosDaGeral.lerPapeis(pool) : new Map();
  return (nome) => { const p = papeis.get((cargosDaGeral.doCargo(nome) || {}).papel); return p ? MODULOS.filter((m) => p.modulos.includes(m) || p.soVe.includes(m)) : []; };
}

// os mandatos que valem hoje das pessoas (os cargos da lista e o acesso sem cargo), com os módulos do perfil
async function lerFontes(pool, membroIds, hoje) {
  const ids = [...new Set(membroIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return new Map();
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("hoje", sql.Date, hoje)
    .query(`SELECT em.MandatoId, em.MembroId, em.EscopoTipo, em.EscopoId, em.Posicao, CONVERT(char(10), em.Inicio, 23) AS Inicio, CONVERT(char(10), em.Fim, 23) AS Fim,
        ec.Nome AS Cargo, ec.Posicoes, ec.Ordem, pc.Nome AS Perfil, CONVERT(char(10), m.DataAdmissao, 23) AS DataAdmissao,
        -- F6e: o 2º que subiu a 1º vale pelo termo de 2º já aceito até aceitar o de 1º (shared/acessoPeloCargo.js)
        (SELECT MAX(t.AceitoEm) FROM EstruturaTermos t WHERE t.MandatoId = em.MandatoId OR (em.SubiuDeMandatoId IS NOT NULL AND t.MandatoId = em.SubiuDeMandatoId)) AS AceitoEm,
        p.Modulo, c.Nome AS Congregacao, c.Numero, c.AreaId, a.Nome AS Area
      FROM EstruturaMandatos em
      JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      JOIN MembroReferencia m ON m.MembroId = em.MembroId
      LEFT JOIN EstruturaCargos pc ON pc.CargoId = em.PerfilCargoId
      LEFT JOIN EstruturaPerfis p ON p.CargoId = ISNULL(em.PerfilCargoId, em.CargoId)
      LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
      LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
      WHERE em.MembroId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje
        AND (ec.Ativo = 1 OR em.PerfilCargoId IS NOT NULL)
      ORDER BY em.MandatoId, p.Modulo`);
  const porMembro = fontesDasLinhas(r.recordset);
  const daGeral = [...porMembro.values()].flat().filter((f) => f.escopoTipo === "GLOBAL");
  const modulosDe = await modulosDosCargosDaGeral(pool, daGeral.map((f) => f.cargo));
  const esperam = daGeral.length ? await cargosDaGeral.idsQueEsperam(pool, hoje) : new Set();
  for (const f of daGeral) { f.espera = esperam.has(f.mandatoId); f.modulos = f.espera ? [] : modulosDe(f.cargo); }
  return porMembro;
}

// quantas congregações ativas tem cada área
async function congregacoesDasAreas(pool, areaIds) {
  const ids = [...new Set(areaIds.filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return new Map();
  const r = await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .query(`SELECT AreaId, COUNT(*) AS N FROM Congregacoes WHERE Ativa = 1 AND AreaId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) GROUP BY AreaId`);
  return new Map(r.recordset.map((x) => [Number(x.AreaId), Number(x.N)]));
}

// GET estrutura/candidatos/{membroId}: a pessoa escolhida em "Quem" já tem cargo? { jaTem: null } ou { jaTem: { cargos, modulos, regra } }. Quem pode pôr
// no cargo e o alcance da busca são os de shared/estruturaDb.pessoaParaPosse (a mesma conferência do "Dar a posse"): fora do alcance é 404.
async function comoFicaDaPosse(pool, visao, alvo, membroId, hoje) {
  const { pessoaParaPosse } = require("./estruturaDb");
  const p = await pessoaParaPosse(pool, visao, alvo, membroId);
  if (p.erro) return p;
  // #325: quem veio da planilha e ainda não tem a ficha completa (a rota diz o que falta, ou a quem pedir)
  const falta = p.pessoa.SituacaoMembro === "ARROLAMENTO" ? { faltaCompletar: { congregacao: p.pessoa.CongregacaoNome } } : {};
  const atuais = (await lerFontes(pool, [membroId], hoje)).get(Number(membroId)) || [];
  if (!atuais.length) return { jaTem: null, ...falta };
  const { prep } = p;
  const extra = (await pool.request().input("cargo", sql.Int, prep.cargo.cargoId).input("cong", sql.Int, prep.lugar.tipo === "CONGREGACAO" ? prep.lugar.id : 0)
    .input("area", sql.Int, prep.lugar.tipo === "AREA" ? prep.lugar.id : 0)
    .query(`SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @cargo;
      SELECT Numero, AreaId FROM Congregacoes WHERE CongregacaoId = @cong;
      SELECT COUNT(*) AS n FROM Congregacoes WHERE AreaId = @area AND Ativa = 1`)).recordsets;
  const cong = (extra[1] && extra[1][0]) || {};
  const modulosDaNova = prep.lugar.tipo === "GLOBAL" ? (await modulosDosCargosDaGeral(pool, [prep.cargo.nome]))(prep.cargo.nome)
    : MODULOS.filter((m) => (extra[0] || []).some((x) => regras.moduloDaTela(x.Modulo) === m));
  // o lugar do cargo novo (r36: "Onde: Área 4 · 7 congregações"; na congregação, "Liberdade (nº 31)"; na Geral, a igreja toda)
  const nCongs = Number((extra[2] && extra[2][0] && extra[2][0].n) || 0);
  const onde = prep.lugar.tipo === "GLOBAL" ? "a igreja toda"
    : prep.lugar.tipo === "AREA" ? `${prep.lugar.nome} · ${nCongs === 1 ? "1 congregação" : `${nCongs} congregações`}`
    : `${prep.lugar.nome}${cong.Numero == null ? "" : ` (nº ${cong.Numero})`}`;
  const nova = { mandatoId: 0, escopoTipo: prep.lugar.tipo, escopoId: prep.lugar.id, lugar: prep.lugar.tipo === "GLOBAL" ? "" : prep.lugar.nome,
    numero: cong.Numero == null ? null : Number(cong.Numero), areaId: cong.AreaId == null ? null : Number(cong.AreaId), cargo: prep.cargo.nome, posicoes: prep.cargo.posicoes,
    posicao: alvo.posicao || 1, ordem: 0, perfil: null, semCargo: false, modulos: modulosDaNova };
  return { jaTem: { cargos: emOrdem(atuais).map(descreverCargo), onde, ...comoFica(atuais, nova) }, ...falta };
}

// GET termos-posse/meu-acesso: o meu acesso no sistema; `acabou` (F6e, r36-saiu): o cargo que acabou há pouco pela disciplina ou pela candidatura, para o
// aviso na Minha vida (shared/estruturaVagoDb.js)
async function meuAcessoDb(pool, membroId, hoje) {
  const fontes = (await lerFontes(pool, [membroId], hoje)).get(Number(membroId)) || [];
  const [congs, acabou] = await Promise.all([congregacoesDasAreas(pool, fontes.filter((f) => f.escopoTipo === "AREA").map((f) => f.escopoId)),
    require("./estruturaVagoDb").meuCargoAcabou(pool, membroId, hoje)]);
  return { ...meuAcesso(fontes, congs, hoje), acabou };
}

module.exports = { MODULOS, ondeVe, comoFica, descreverCargo, meuAcesso, fontesDasLinhas, lerFontes, comoFicaDaPosse, meuAcessoDb };
