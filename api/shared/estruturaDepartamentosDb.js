// shared/estruturaDepartamentosDb.js (#244, 28/12/2026; rodada 41, r41-deptos) — QUEM LIDERA CADA DEPARTAMENTO E SECRETARIA, no nível de quem vê:
//   local: os departamentos da congregação, com o líder local de cada um; área: um departamento por vez, o líder de área e os locais; Geral: um por vez, o líder
//   geral, os de área e quantas congregações têm o local (com `area`, a Geral abre a área, onde põe os locais).
// Só lê. Pôr e tirar são os de sempre (POST estrutura/mandatos e estrutura/tirar), com a regra dele em shared/estrutura.js concessoesQuePoem: o dirigente põe o
// local (sem dirigente, também o pastor da área), o pastor da área põe o de área, e a Geral, qualquer um. Aqui só se diz se a tela mostra o "Pôr ›" ou o "Trocar ›".
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");
const { lugaresDoNivel } = require("./estruturaDb");
const { lerDepartamentos, faixas, textoDaFaixa, cargoDoNivel, CONTAGEM } = require("./departamentosIgreja");

const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const lista = (rq, ids) => rq.input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids));
const NOS_IDS = "IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))";

/** `pedido`: { departamento, area, congregacao }, ids já conferidos (ou ausentes). null: fora do alcance, ou não existe */
async function departamentos(pool, visao, pedido, hoje) {
  const { nivel, congs, areas } = await lugaresDoNivel(pool, visao);
  const area = nivel === "local" ? null : pedido.area ? areas.find((a) => a.id === pedido.area) : nivel === "area" ? areas[0] : null;
  const cong = nivel === "local" ? (pedido.congregacao ? congs.find((c) => c.id === pedido.congregacao) : congs[0]) : null;
  if ((pedido.area && !area) || (pedido.congregacao && !cong) || (nivel === "local" && !cong)) return null;
  const deps = await lerDepartamentos(() => pool.request());
  // o de partida é a Mocidade, como no desenho; na congregação, vêm todos de uma vez
  const dep = pedido.departamento ? deps.find((d) => d.id === pedido.departamento) : deps.find((d) => d.codigo === "UMADESPA") || deps[0];
  if (!dep) return null;
  const doLugar = area ? congs.filter((c) => c.areaId === area.id) : cong ? [cong] : congs, ids = doLugar.map((c) => c.id);
  const [cargos, mandatos, comDirigente, gente] = (await Promise.all([
    pool.request().query("SELECT CargoId, Nome, Nivel, DepartamentoId FROM EstruturaCargos WHERE Ativo = 1 AND DepartamentoId IS NOT NULL"),
    // o de agora e, sem ele, o que já está posto para começar depois
    pool.request().input("hoje", sql.Date, hoje).query(`SELECT em.MandatoId, em.CargoId, em.EscopoId, em.MembroId, em.Inicio, em.Fim, p.Nome, p.CargoMinisterial FROM EstruturaMandatos em
      JOIN EstruturaCargos c ON c.CargoId = em.CargoId AND c.DepartamentoId IS NOT NULL AND c.Ativo = 1 JOIN MembroReferencia p ON p.MembroId = em.MembroId
      WHERE em.EncerradoEm IS NULL AND em.Fim >= @hoje ORDER BY em.Inicio, em.MandatoId`),
    lista(pool.request(), ids).input("hoje", sql.Date, hoje).input("dir", sql.NVarChar(80), regras.CARGO_DIRIGENTE).query(`SELECT em.EscopoId FROM EstruturaMandatos em
      JOIN EstruturaCargos c ON c.CargoId = em.CargoId AND c.Nivel = N'CONGREGACAO' AND c.Nome = @dir
      WHERE em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId ${NOS_IDS} AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`),
    lista(pool.request(), ids).query(CONTAGEM("m.CongregacaoId", `m.CongregacaoId ${NOS_IDS}`))
  ])).map((r) => r.recordset);

  const concessoes = auth.concessoesDaVisao(visao), dirigentes = new Set(comDirigente.map((x) => Number(x.EscopoId)));
  const pessoas = (depId, congId) => gente.filter((x) => Number(x.DepartamentoId) === depId && (!congId || Number(x.Lugar) === congId)).reduce((s, x) => s + Number(x.N), 0);
  // a liderança de um departamento num lugar: { cargoId, cargo ("Líder local"), cargoNome ("Líder local da UMADESPA"), lider, acao: "POR" | "TROCAR" | null }
  const linha = (d, nivelDoCargo, lugarId, congregacoes) => {
    const cargo = cargos.find((c) => c.Nivel === nivelDoCargo && Number(c.DepartamentoId) === d.id);
    if (!cargo) return { cargoId: null, cargo: cargoDoNivel(d.codigo, nivelDoCargo), cargoNome: null, lider: null, acao: null };
    const m = mandatos.find((x) => x.CargoId === cargo.CargoId && (x.EscopoId ?? null) === lugarId);
    const pode = regras.podePor(concessoes, { nivelDoCargo, cargo: cargo.Nome, congregacoesDoLugar: congregacoes.map((c) => c.nome), semDirigente: nivelDoCargo === "CONGREGACAO" && !dirigentes.has(lugarId) })
      && !(m && regras.poeASiMesmo(visao, m.MembroId));
    return { cargoId: cargo.CargoId, cargo: cargoDoNivel(d.codigo, nivelDoCargo), cargoNome: cargo.Nome, acao: !pode ? null : m ? "TROCAR" : "POR",
      lider: m ? { mandatoId: m.MandatoId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), inicio: iso(m.Inicio), fim: iso(m.Fim), comecou: iso(m.Inicio) <= hoje } : null };
  };
  const curto = (d) => ({ id: d.id, nome: d.nome, curto: d.curto, tipo: d.tipo });

  if (cong) {
    return { nivel, lugar: { id: cong.id, nome: cong.nome }, lugares: congs.map((c) => ({ id: c.id, nome: c.nome })),
      linhas: deps.map((d) => ({ ...curto(d), pessoas: pessoas(d.id, cong.id), ...linha(d, "CONGREGACAO", cong.id, [cong]) })) };
  }
  const base = { nivel: area ? "area" : "geral", pilulas: deps.map(curto), departamento: { ...curto(dep), sigla: dep.sigla, gente: dep.gente, quem: dep.tipo === "DEPARTAMENTO" ? textoDaFaixa(faixas(deps).get(dep.id)) : dep.servico || "" }, pessoas: pessoas(dep.id) };
  if (area) {
    return { ...base, area: { id: area.id, nome: area.nome }, lider: linha(dep, "AREA", area.id, doLugar),
      linhas: doLugar.map((c) => ({ id: c.id, nome: c.nome, pessoas: pessoas(dep.id, c.id), ...linha(dep, "CONGREGACAO", c.id, [c]) })) };
  }
  const local = new Map(congs.map((c) => [c.id, !!linha(dep, "CONGREGACAO", c.id, [c]).lider])), comLider = (cs) => cs.filter((c) => local.get(c.id)).length;
  return { ...base, lider: linha(dep, "GERAL", null, congs), comLider: comLider(congs), congregacoes: congs.length,
    linhas: areas.map((a) => { const dela = congs.filter((c) => c.areaId === a.id); return { id: a.id, nome: a.nome, comLider: comLider(dela), congregacoes: dela.length, ...linha(dep, "AREA", a.id, dela) }; }) };
}

module.exports = { departamentos };
