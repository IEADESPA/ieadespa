// shared/estruturaVagoDb.js (FASE 10, módulo 3, F6e, 09/12/2026) — O CARGO VAGO (r36-vago): as consultas. As regras puras em shared/estruturaVago.js; a rota
// em api/Estrutura (GET estrutura/vagos, GET e POST estrutura/subir/{mandatoId}) e em api/EstruturaTermos (o "meu cargo acabou" do meu-acesso).
//
// ESCOPO: quem chama já passou por auth.exigirPermissao(..., "estrutura") e entrega a VISÃO dessa permissão. Os lugares vêm de
// shared/estruturaDb.lugaresDoNivel (o mesmo recorte do painel). O 2º que sobe: quem confere é shared/estruturaDb.prepararPosse (quem põe aquele cargo
// naquele lugar); o lugar fora do alcance e o mandato que não existe recebem a MESMA resposta (404), e a rota não serve de sonda.
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const vago = require("./estruturaVago");
const db = require("./estruturaDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const NAO_ACHOU = { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } };
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });

// ---------- os cargos vagos da área e da Geral (r36-area, r36-geral) ----------
const alvoDe = (l, lug, caso) => {
  const subiu = caso.tipo === "novo2" && caso.subiu ? caso.subiu : null;
  const quem = subiu ? `${vago.ehEla(subiu.sexo, subiu.nome) ? "a" : "o"} ${String(subiu.nome || "").trim().split(/\s+/)[0]}` : null;
  return { cargoId: l.cargoId, posicao: l.posicao, lugarTipo: lug.tipo, lugarId: lug.id, rotulo: l.rotulo, lugarNome: lug.nome, vagoDesde: l.vagoDesde ?? null,
    ...(quem ? { subiu: quem } : {}), ...(l.proximo ? { jaPosto: true } : {}) };
};

// GET estrutura/vagos: { nivel, onde, numeros, linhas, lugares } — o local (as congregações dele), a área (as áreas que alcança inteiras, a diretoria delas e as
// congregações) e a Geral (tudo, com a causa e quem saiu).
async function vagos(pool, visao, hoje) {
  const { nivel, congs, areas } = await db.lugaresDoNivel(pool, visao);
  const [cargos, mandatos] = await Promise.all([db.lerTodosCargos(pool), db.lerMandatosDoPainel(pool, nivel, congs.map((c) => c.id), areas.map((a) => a.id), anoDe(hoje))]);
  const concessoes = auth.concessoesDaVisao(visao);
  const ano = anoDe(hoje);
  const doLugar = (tipo, id) => mandatos.filter((x) => x.escopoTipo === tipo && (x.escopoId ?? null) === (id ?? null));
  const lugar = (tipo, id, nome, extra, lista, nivelDoCargo, nomes) => {
    const ms = doLugar(tipo, id);
    // a causa sai dos mandatos até este ano; a diretoria lê também o do ano que vem, para dizer quem começa (#255)
    return { tipo, id, nome, ...extra, cargos: lista, mandatos: ms.filter((x) => Number(String(x.inicio).slice(0, 4)) <= ano),
      diretoria: regras.marcarQuemPreenche(regras.montarDiretoria(lista, ms, hoje), lista, concessoes, nivelDoCargo, nomes) };
  };
  const lugares = [
    ...congs.map((c) => lugar("CONGREGACAO", c.id, c.nome, { numero: c.numero, areaNome: c.areaNome, temArea: !!c.areaId }, cargos.CONGREGACAO, "CONGREGACAO", [c.nome])),
    ...areas.map((a) => lugar("AREA", a.id, a.nome, { numero: null, temArea: true }, cargos.AREA, "AREA", congs.filter((c) => c.areaId === a.id).map((c) => c.nome))),
    ...(nivel === "geral" ? [lugar("GLOBAL", null, "a Geral", { numero: null, temArea: false }, cargos.GERAL, "GERAL", [])] : [])
  ];
  const r = vago.listaDeVagos({ lugares, comCausa: nivel === "geral", hoje, alvoDe });
  const onde = nivel === "geral" ? "a igreja toda" : nivel === "area" ? (areas.length === 1 ? `da ${areas[0].nome}` : "das suas áreas")
    : congs.length === 1 ? `de ${congs[0].nome}` : "das suas congregações";
  // "Os cargos da diretoria da área estão todos com gente." (a nota da área)
  const areaCompleta = nivel === "area" ? !r.linhas.some((x) => x.lugarTipo === "AREA") : null;
  // as congregações do nível, para os cargos vagos em Membros mostrarem também as que não têm nenhum (#78)
  return { nivel, onde, numeros: r.numeros, linhas: r.linhas, areaCompleta,
    lugares: congs.map((c) => ({ id: c.id, nome: c.nome, area: c.areaNome })) };
}

// ---------- "O 2º passa a 1º" (r36-subir) ----------
// O mandato do 2º, conferido: é da lista, vale hoje, é o 2º de um cargo com 1º e 2º, o lugar está no alcance, quem vê põe aquele cargo e o 1º está vago.
async function prepararSubir(pool, visao, mandatoId, hoje) {
  const m = (await pool.request().input("id", sql.Int, mandatoId).query(`
    SELECT em.MandatoId, em.CargoId, em.Posicao, em.EscopoTipo, em.EscopoId, em.MembroId, CONVERT(char(10), em.Inicio, 23) AS Inicio,
           CONVERT(char(10), em.Fim, 23) AS Fim, em.EncerradoEm, em.Ano, em.PerfilCargoId, ec.Nome AS Cargo, ec.Posicoes, ec.Ativo, ec.TermoModelo,
           p.Nome, p.CargoMinisterial, p.Sexo, CONVERT(char(10), p.DataAdmissao, 23) AS DataAdmissao, p.SituacaoMembro, p.Status
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId JOIN MembroReferencia p ON p.MembroId = em.MembroId
    WHERE em.MandatoId = @id`)).recordset[0];
  if (!m || m.PerfilCargoId != null || !m.Ativo || m.EscopoTipo === "GLOBAL") return NAO_ACHOU;
  // o alcance e quem põe (o mesmo do "Dar a posse"); fora do alcance é o mesmo 404 de quem não existe
  const prep = await db.prepararPosse(pool, visao, { cargoId: m.CargoId, posicao: 1, lugarTipo: m.EscopoTipo, lugarId: m.EscopoId });
  if (prep.erro) return prep.erro.status === 404 ? NAO_ACHOU : prep;
  if (regras.poeASiMesmo(visao, m.MembroId)) return recusa(403, regras.NINGUEM_SE_POE);
  const daMedida = await db.recusaDaMedida(pool, visao, m.MembroId);   // a medida cautelar: só a Geral (o R-1 da reconferência)
  if (daMedida) return daMedida;
  if (Number(m.Posicoes) < 2 || Number(m.Posicao) !== 2) return recusa(409, "Só o 2º passa a 1º.");
  if (m.EncerradoEm || m.Inicio > hoje || m.Fim < hoje) return recusa(409, "Este cargo já acabou.");
  if (m.SituacaoMembro !== "EM_COMUNHAO" || ["DESLIGADO", "FALECIDO"].includes(m.Status)) return recusa(409, "Só quem está em comunhão pode passar a 1º.");
  // o 1º: vago hoje (nenhum mandato aberto do 1º que ainda vale ou vai valer) e quem saiu dele por último
  const prims = (await pool.request().input("cargo", sql.Int, m.CargoId).input("tipo", sql.NVarChar(12), m.EscopoTipo).input("lugar", sql.Int, m.EscopoId)
    .query(`SELECT MandatoId, CONVERT(char(10), Inicio, 23) AS Inicio, CONVERT(char(10), Fim, 23) AS Fim, CONVERT(char(10), EncerradoEm, 23) AS EncerradoEm, Motivo
      FROM EstruturaMandatos WHERE CargoId = @cargo AND Posicao = 1 AND EscopoTipo = @tipo AND EscopoId = @lugar AND PerfilCargoId IS NULL`)).recordset
    .map((x) => ({ mandatoId: x.MandatoId, inicio: x.Inicio, fim: x.Fim, encerradoEm: x.EncerradoEm, motivo: x.Motivo }));
  if (prims.some((x) => !x.encerradoEm && x.fim >= hoje)) return recusa(409, "O 1º já está no cargo. Veja a diretoria de agora.");
  const saida = regras.ultimaSaida(prims, hoje);
  return { m, prep, acabouEm: saida ? saida.saiu : null };
}

// o nome de quem confirma (com o título), para "Pr. Abel Nogueira, quem deu a posse"
async function nomeDeQuemVe(pool, visao) {
  if (!visao.membroId) return "Quem confirma";
  const p = (await pool.request().input("m", sql.Int, visao.membroId).query(`SELECT Nome, CargoMinisterial FROM MembroReferencia WHERE MembroId = @m`)).recordset[0];
  return p ? regras.nomeComTitulo(p.Nome, p.CargoMinisterial) : "Quem confirma";
}

// GET estrutura/subir/{mandatoId}: a tela
async function telaDoSubir(pool, visao, mandatoId, hoje) {
  const p = await prepararSubir(pool, visao, mandatoId, hoje);
  if (p.erro) return p;
  const { m, prep, acabouEm } = p;
  const tela = vago.telaDoSubir({
    sobe: { mandatoId: m.MandatoId, nome: m.Nome, cargoMinisterial: m.CargoMinisterial, sexo: m.Sexo, admissao: m.DataAdmissao, inicio: m.Inicio, fim: m.Fim },
    cargo: { nome: m.Cargo, posicoes: Number(m.Posicoes) }, lugar: { tipo: prep.lugar.tipo, nome: prep.lugar.nome }, acabouEm,
    quemDa: await nomeDeQuemVe(pool, visao), comTermo: !!m.TermoModelo, hoje });
  return { tela: { ...tela, lugar: { tipo: prep.lugar.tipo, id: prep.lugar.id, nome: prep.lugar.nome } } };
}

// POST estrutura/subir/{mandatoId} { confirmo: true }: o 2º fecha com SUBIU e o 1º nasce hoje, com o mesmo fim, de onde subiu (SubiuDeMandatoId) e o termo de
// posse novo (pendente; o acesso continua pelo termo de 2º já aceito: shared/acessoPeloCargo.js). As sessões NÃO caem: o 1º e o 2º têm o mesmo perfil.
async function subir(pool, visao, mandatoId, hoje) {
  const p = await prepararSubir(pool, visao, mandatoId, hoje);
  if (p.erro) return p;
  const { m, prep } = p;
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  const desfazer = async () => { fechou = true; await desfazerTransacao(t); };
  try {
    const rq = () => new sql.Request(t).input("id", sql.Int, m.MandatoId).input("cargo", sql.Int, m.CargoId).input("tipo", sql.NVarChar(12), m.EscopoTipo)
      .input("lugar", sql.Int, m.EscopoId).input("ano", sql.SmallInt, Number(m.Ano)).input("hoje", sql.Date, hoje).input("por", sql.Int, visao.membroId || null);
    // a trava: o 2º e o 1º daquele cargo, lugar e ano (dois "Confirmar" ao mesmo tempo: o segundo espera e vê o primeiro)
    const ainda = (await rq().query(`SELECT MandatoId FROM EstruturaMandatos WITH (UPDLOCK, HOLDLOCK) WHERE MandatoId = @id AND EncerradoEm IS NULL`)).recordset[0];
    const prims = (await rq().query(`SELECT MandatoId, Fim FROM EstruturaMandatos WITH (UPDLOCK, HOLDLOCK)
      WHERE CargoId = @cargo AND Posicao = 1 AND EscopoTipo = @tipo AND EscopoId = @lugar AND Ano = @ano AND EncerradoEm IS NULL AND PerfilCargoId IS NULL`)).recordset;
    if (!ainda) { await desfazer(); return recusa(409, "Este cargo já acabou."); }
    if (prims.some((x) => iso(x.Fim) >= hoje)) { await desfazer(); return recusa(409, "O 1º já está no cargo. Veja a diretoria de agora."); }
    // o 1º que venceu antes (a data marcada) fecha como VENCIDO, como no "Dar a posse"
    for (const v of prims) {
      await new sql.Request(t).input("v", sql.Int, v.MandatoId).input("por", sql.Int, visao.membroId || null)
        .query(`UPDATE EstruturaMandatos SET EncerradoEm = DATEADD(DAY, 1, Fim), Motivo = N'VENCIDO', EncerradoPor = @por WHERE MandatoId = @v AND EncerradoEm IS NULL`);
    }
    await rq().query(`UPDATE EstruturaMandatos SET EncerradoEm = @hoje, Motivo = N'SUBIU', EncerradoPor = @por WHERE MandatoId = @id AND EncerradoEm IS NULL`);
    const novo = (await rq().input("m", sql.Int, m.MembroId).input("fim", sql.Date, m.Fim).query(`
      INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor, SubiuDeMandatoId)
      OUTPUT INSERTED.MandatoId VALUES (@cargo, 1, @tipo, @lugar, @m, @hoje, @fim, @por, @id)`)).recordset[0];
    await db.reporSeForDaGeral(t, visao, m.MembroId);
    const termoId = await db.criarTermoNaTransacao(t, novo.MandatoId);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: novo.MandatoId, acao: "INSERT", usuarioId: visao.membroId || null,
      dadosDepois: { subiu: true, subiuDeMandatoId: m.MandatoId, cargoId: m.CargoId, posicao: 1, escopoTipo: m.EscopoTipo, escopoId: m.EscopoId, membroId: m.MembroId,
        inicio: hoje, fim: m.Fim, vencidosFechados: prims.map((v) => v.MandatoId), termoId } });
    await t.commit();
    fechou = true;
    const cargo = { nome: m.Cargo, posicoes: Number(m.Posicoes) };
    return { status: 201, body: { sucesso: true, mandatoId: novo.MandatoId, termoId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial),
      rotulo: vago.noGenero(regras.rotuloDoCargo(cargo, 1), vago.ehEla(m.Sexo, m.Nome)), lugar: prep.lugar.nome } };
  } catch (e) {
    if (!fechou) await desfazer();
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, "O 1º já está no cargo. Veja a diretoria de agora.");
    throw e;
  }
}

// ---------- quem saiu do cargo (r36-saiu): o aviso na Minha vida ----------
// O cargo da congregação ou da área que acabou pela disciplina ou pela licença por candidatura nos últimos 30 dias (o mais recente), com os módulos do
// perfil dele (o que saiu do menu). null quando não há.
async function meuCargoAcabou(pool, membroId, hoje) {
  const r = await pool.request().input("m", sql.Int, membroId).input("hoje", sql.Date, hoje).input("dias", sql.Int, vago.DIAS_DO_AVISO).query(`
    SELECT TOP 1 em.MandatoId, em.CargoId, em.Posicao, em.EscopoTipo, CONVERT(char(10), em.EncerradoEm, 23) AS EncerradoEm, em.Motivo, ec.Nome AS Cargo, ec.Posicoes,
           c.Nome AS Congregacao, a.Nome AS Area
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Ativo = 1
    LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
    LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
    WHERE em.MembroId = @m AND em.Motivo IN (N'DISCIPLINA', N'CANDIDATURA') AND em.EscopoTipo IN (N'CONGREGACAO', N'AREA')
      AND em.EncerradoEm <= @hoje AND em.EncerradoEm >= DATEADD(DAY, -@dias, @hoje)
    ORDER BY em.EncerradoEm DESC, em.MandatoId DESC`);
  const x = r.recordset[0];
  if (!x) return null;
  const mods = (await pool.request().input("cargo", sql.Int, x.CargoId).query(`IF OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL
    SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @cargo`)).recordset || [];
  return vago.cargoQueAcabou({ cargo: x.Cargo, posicoes: Number(x.Posicoes), posicao: Number(x.Posicao), escopoTipo: x.EscopoTipo,
    lugar: x.EscopoTipo === "AREA" ? x.Area || "" : x.Congregacao || "", encerradoEm: x.EncerradoEm, motivo: x.Motivo, modulos: mods.map((y) => y.Modulo) }, hoje);
}

module.exports = { vagos, telaDoSubir, subir, meuCargoAcabou, prepararSubir };
