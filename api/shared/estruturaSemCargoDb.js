// shared/estruturaSemCargoDb.js (FASE 10, módulo 3, F6c, 08/12/2026) — O ACESSO SEM CARGO, A EXCEÇÃO (r36-varios "dar"; r35 "dar"; as decisões dele de
// 25 e 26/11/2026: "a Secretaria Geral pode dar ou tirar o acesso", e o normal é pôr no cargo).
//
// Para um serviço com prazo (ex.: ajudar a secretaria de Vila Nova a conferir os membros da importação), só a Secretaria Geral dá acesso a quem não tem
// cargo ali: com o PERFIL de um cargo da lista (da congregação ou da área), num lugar desse nível, de hoje até a data marcada (no máximo 31/12) e com o
// motivo, que fica guardado. É um mandato do cargo "Outras funções com acesso" (fora da lista: Ativo = 0; migração 432), com o cargo do perfil
// (PerfilCargoId) e o motivo (MotivoDoAcesso). Assim ele reaproveita o resto: a pessoa recebe o termo (o modelo OUTRAS), o acesso vale desde o aceite, com
// os módulos do perfil (shared/acessoPeloCargo.js), acaba sozinho na data e cai na disciplina e na saída do rol como qualquer cargo (shared/vacancia.js).
// "Tirar" encerra hoje (o motivo TIRADO) e derruba as sessões da pessoa. O acesso de quem tem cargo não se tira aqui: acaba com o cargo.
// Quem chama (api/Estrutura) já conferiu que é a Geral, limpou o pedido (shared/estrutura.validarSemCargo) e, no dar, a confirmação reforçada (428).
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const estruturaDb = require("./estruturaDb");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { porNumero } = require("./ordemCongregacoes");
const { congregacaoAberta, FECHOU } = require("./congregacaoAberta");

const CARGO_DO_ACESSO_SEM_CARGO = "Outras funções com acesso"; // migração 432: um na congregação e um na área
const NIVEIS = ["CONGREGACAO", "AREA"];
const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const dataBr = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });

// "Secretário (1º e 2º) · na congregação", "Tesoureiro da área · na área"
const perfilNaLista = (c) => `${c.Nome}${Number(c.Posicoes) > 1 ? " (1º e 2º)" : ""} · ${c.Nivel === "AREA" ? "na área" : "na congregação"}`;

// Os acessos sem cargo que valem hoje ou ainda vão valer (não acabaram nem foram tirados), o mais perto do fim primeiro.
async function lerOsDeHoje(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`
    SELECT em.MandatoId, em.MembroId, em.EscopoTipo, em.EscopoId, em.Inicio, em.Fim, em.PostoEm, em.MotivoDoAcesso, m.Nome, m.CargoMinisterial,
           pc.Nome AS Perfil, pc.Posicoes, pc.Nivel, c.Nome AS Congregacao, c.Numero, a.Nome AS Area, t.AceitoEm
    FROM EstruturaMandatos em
    JOIN MembroReferencia m ON m.MembroId = em.MembroId
    JOIN EstruturaCargos pc ON pc.CargoId = em.PerfilCargoId
    LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
    LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
    OUTER APPLY (SELECT TOP 1 x.AceitoEm FROM EstruturaTermos x WHERE x.MandatoId = em.MandatoId ORDER BY x.TermoId DESC) t
    WHERE em.PerfilCargoId IS NOT NULL AND em.EncerradoEm IS NULL AND em.Fim >= @hoje
    ORDER BY em.Fim, m.Nome`);
  return r.recordset.map((x) => ({
    mandatoId: Number(x.MandatoId), membroId: Number(x.MembroId), nome: regras.nomeComTitulo(x.Nome, x.CargoMinisterial),
    lugarTipo: x.EscopoTipo, lugarId: Number(x.EscopoId), lugarNome: x.EscopoTipo === "AREA" ? x.Area || "" : x.Congregacao || "",
    numero: x.Numero == null ? null : Number(x.Numero), perfil: perfilNaLista({ Nome: x.Perfil, Posicoes: x.Posicoes, Nivel: x.Nivel }), inicio: iso(x.Inicio), ate: iso(x.Fim), postoEm: iso(x.PostoEm),
    aceitoEm: iso(x.AceitoEm), motivo: x.MotivoDoAcesso || ""
  }));
}

// GET estrutura/sem-cargo: a tela da Geral. Os de hoje (com "Tirar"), os perfis que se podem dar (os cargos da lista da congregação e da área), os
// lugares (as congregações ativas, pelo número, e as áreas) e o máximo do "Até" (31/12 do ano de hoje).
async function tela(pool, hoje) {
  const [semCargo, cargos, congs, areas] = await Promise.all([
    lerOsDeHoje(pool, hoje),
    pool.request().query(`SELECT CargoId, Nome, Nivel, Posicoes, Ordem FROM EstruturaCargos WHERE Ativo = 1 AND Nivel IN (N'CONGREGACAO', N'AREA')`),
    pool.request().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`),
    pool.request().query(`SELECT AreaId, Nome FROM Areas WHERE Ativa = 1`)
  ]);
  const perfis = cargos.recordset
    .sort((x, y) => NIVEIS.indexOf(x.Nivel) - NIVEIS.indexOf(y.Nivel) || Number(x.Ordem) - Number(y.Ordem))
    .map((c) => ({ cargoId: Number(c.CargoId), nome: c.Nome, nivel: c.Nivel, posicoes: Number(c.Posicoes), rotulo: perfilNaLista(c) }));
  const congregacoes = congs.recordset.map((c) => ({ id: Number(c.CongregacaoId), nome: c.Nome, numero: c.Numero == null ? null : Number(c.Numero), area: c.Area || null }))
    .sort(porNumero);
  return { semCargo, perfis, lugares: { congregacoes, areas: areas.recordset.map((a) => ({ id: Number(a.AreaId), nome: a.Nome })).sort(porNumero) },
    ateMaximo: `${String(hoje).slice(0, 4)}-12-31` };
}

// GET estrutura/sem-cargo/quem?busca=: a busca de "Quem", na igreja toda (a Geral), com o mesmo recorte da posse (o rol, em comunhão; os 90 dias à vista)
async function quem(pool, busca, hoje) {
  return estruturaDb.buscarCandidatos(pool, { todas: true }, busca, hoje);
}

// POST estrutura/sem-cargo: dar. 201 com o mandato e o termo; 400 o perfil que não é do nível do lugar (ou sem módulo); 404 o lugar ou a pessoa que não
// existe; 409 quem não pode (fora de comunhão, sem os 90 dias) ou já tem acesso ali (um cargo ou outro acesso sem cargo, no mesmo período).
async function dar(pool, visao, pedido, hoje) {
  const { membroId, perfilCargoId, lugarTipo, lugarId, fim, motivo } = pedido;
  const perfil = (await pool.request().input("id", sql.Int, perfilCargoId).query(`
    SELECT c.CargoId, c.Nome, c.Nivel, c.Posicoes, (SELECT COUNT(*) FROM EstruturaPerfis p WHERE p.CargoId = c.CargoId) AS Modulos
    FROM EstruturaCargos c WHERE c.CargoId = @id AND c.Ativo = 1`)).recordset[0];
  if (!perfil || perfil.Nivel !== lugarTipo) return recusa(400, lugarTipo === "AREA" ? "Escolha o perfil de um cargo da área." : "Escolha o perfil de um cargo da congregação.");
  if (!Number(perfil.Modulos)) return recusa(400, `O perfil de ${perfil.Nome.toLowerCase()} não tem nenhum módulo. Escolha outro perfil.`);
  const lugar = (await pool.request().input("id", sql.Int, lugarId).query(lugarTipo === "AREA"
    ? `SELECT AreaId AS Id, Nome FROM Areas WHERE AreaId = @id AND Ativa = 1`
    : `SELECT CongregacaoId AS Id, Nome FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1`)).recordset[0];
  if (!lugar) return recusa(404, "Lugar não encontrado.");
  if (regras.poeASiMesmo(visao, membroId)) return recusa(403, regras.NINGUEM_SE_POE);
  const pessoa = (await pool.request().input("m", sql.Int, membroId).query(`
    SELECT m.MembroId, m.Nome, m.CargoMinisterial, m.Sexo, m.Status, m.SituacaoMembro, m.DataAdmissao FROM MembroReferencia m WHERE m.MembroId = @m`)).recordset[0];
  if (!pessoa || ["DESLIGADO", "FALECIDO"].includes(pessoa.Status)) return recusa(404, "Pessoa não encontrada.");
  const nome = regras.nomeComTitulo(pessoa.Nome, pessoa.CargoMinisterial);
  if (pessoa.SituacaoMembro !== "EM_COMUNHAO") return recusa(409, "Só quem está em comunhão pode receber acesso.");
  // o acesso vem com os 90 dias de membro, como o do cargo (r35-perfis, a recusa)
  const tempo = regras.tempoDeMembro(iso(pessoa.DataAdmissao), hoje);
  if (!tempo.pode) return recusa(409, regras.recusaDoTempo(pessoa.Nome, pessoa.Sexo, iso(pessoa.DataAdmissao), tempo));
  const cargo = (await pool.request().input("nivel", sql.NVarChar(12), lugarTipo).input("nome", sql.NVarChar(80), CARGO_DO_ACESSO_SEM_CARGO)
    .query(`SELECT CargoId FROM EstruturaCargos WHERE Nivel = @nivel AND Nome = @nome AND Ativo = 0`)).recordset[0];
  if (!cargo) throw new Error("acesso sem cargo: o cargo fora da lista não existe (falta a migração 432)");

  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  const desfazer = async () => { fechou = true; await desfazerTransacao(t); };
  try {
    const rq = () => new sql.Request(t).input("m", sql.Int, membroId).input("tipo", sql.NVarChar(12), lugarTipo).input("lugar", sql.Int, lugarId)
      .input("hoje", sql.Date, hoje).input("fim", sql.Date, fim).input("ano", sql.SmallInt, Number(hoje.slice(0, 4))).input("por", sql.Int, visao.membroId || null);
    if (lugarTipo === "CONGREGACAO" && !(await congregacaoAberta(() => new sql.Request(t), lugarId, { travar: true }))) { await desfazer(); return recusa(409, FECHOU); }   // #370
    // a trava da pessoa naquele lugar (dois "Dar" ao mesmo tempo: o segundo espera e vê o primeiro): um cargo ou outro acesso sem cargo no período
    const ja = (await rq().query(`SELECT TOP 1 em.Posicao, em.Fim, em.PerfilCargoId, ec.Nome, ec.Posicoes FROM EstruturaMandatos em WITH (UPDLOCK, HOLDLOCK)
      JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE em.MembroId = @m AND em.EscopoTipo = @tipo AND em.EscopoId = @lugar AND em.EncerradoEm IS NULL AND em.Inicio <= @fim AND em.Fim >= @hoje
      ORDER BY CASE WHEN em.PerfilCargoId IS NULL THEN 0 ELSE 1 END`)).recordset[0];
    if (ja) {
      await desfazer();
      if (ja.PerfilCargoId != null) return recusa(409, `${nome} já tem um acesso sem cargo em ${lugar.Nome}, até ${dataBr(iso(ja.Fim))}.`);
      const cargoDele = regras.rotuloDoCargo({ nome: ja.Nome, posicoes: Number(ja.Posicoes) }, Number(ja.Posicao)).toLowerCase();
      return recusa(409, `${nome} já é ${cargoDele} em ${lugar.Nome}: o acesso vem com o cargo.`);
    }
    // o acesso sem cargo que acabou na data (sem ser encerrado) sai do caminho do índice único (um aberto por pessoa, lugar e ano)
    await rq().query(`UPDATE EstruturaMandatos SET EncerradoEm = DATEADD(DAY, 1, Fim), Motivo = N'VENCIDO', EncerradoPor = @por
      WHERE MembroId = @m AND EscopoTipo = @tipo AND EscopoId = @lugar AND Ano = @ano AND PerfilCargoId IS NOT NULL AND EncerradoEm IS NULL AND Fim < @hoje`);
    const novo = (await rq().input("cargo", sql.Int, cargo.CargoId).input("perfil", sql.Int, perfilCargoId).input("motivo", sql.NVarChar(500), motivo).query(`
      INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor, PerfilCargoId, MotivoDoAcesso)
      OUTPUT INSERTED.MandatoId VALUES (@cargo, 1, @tipo, @lugar, @m, @hoje, @fim, @por, @perfil, @motivo)`)).recordset[0];
    await estruturaDb.reporSeForDaGeral(t, visao, membroId);
    const termoId = await estruturaDb.criarTermoNaTransacao(t, novo.MandatoId);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: novo.MandatoId, acao: "INSERT", usuarioId: visao.membroId || null,
      dadosDepois: { acessoSemCargo: true, perfilCargoId, perfil: perfil.Nome, escopoTipo: lugarTipo, escopoId: lugarId, membroId, inicio: hoje, fim, motivo, termoId } });
    await t.commit();
    fechou = true;
    return { status: 201, body: { sucesso: true, mandatoId: novo.MandatoId, termoId, nome, lugar: lugar.Nome, perfil: perfilNaLista(perfil), fim } };
  } catch (e) {
    if (!fechou) await desfazer();
    if (e && (e.number === 2601 || e.number === 2627)) return recusa(409, `${nome} já tem um acesso sem cargo em ${lugar.Nome}.`);
    throw e;
  }
}

// POST estrutura/sem-cargo/{mandatoId}: tirar. O acesso acaba hoje (o motivo TIRADO), com a trilha, e as sessões da pessoa caem (a entrada seguinte já
// nasce sem ele). 404 o que não existe ou não é um acesso sem cargo (o cargo não se tira aqui); 409 o que já acabou.
async function tirar(pool, visao, mandatoId, hoje) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  try {
    const rq = () => new sql.Request(t).input("id", sql.Int, mandatoId).input("hoje", sql.Date, hoje).input("por", sql.Int, visao.membroId || null);
    const m = (await rq().query(`SELECT em.MandatoId, em.MembroId, em.Inicio, em.Fim, em.EncerradoEm, em.EscopoTipo, em.EscopoId, em.PerfilCargoId, p.Nome, p.CargoMinisterial
      FROM EstruturaMandatos em WITH (UPDLOCK, HOLDLOCK) JOIN MembroReferencia p ON p.MembroId = em.MembroId
      WHERE em.MandatoId = @id AND em.PerfilCargoId IS NOT NULL`)).recordset[0];
    if (!m) { fechou = true; await desfazerTransacao(t); return recusa(404, "Acesso não encontrado."); }
    if (m.EncerradoEm || iso(m.Fim) < hoje) { fechou = true; await desfazerTransacao(t); return recusa(409, "Este acesso já acabou."); }
    await rq().query(`UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @hoje THEN Inicio ELSE @hoje END, Motivo = N'TIRADO', EncerradoPor = @por
      WHERE MandatoId = @id AND EncerradoEm IS NULL`);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: Number(m.MandatoId), acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { acessoSemCargo: true, membroId: Number(m.MembroId), fim: iso(m.Fim) }, dadosDepois: { encerradoEm: hoje, motivo: "TIRADO" } });
    await t.commit();
    fechou = true;
    const sessoesEncerradas = await auth.revogarSessoesDoMembro(pool, sql, Number(m.MembroId));
    return { status: 200, body: { sucesso: true, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), sessoesEncerradas } };
  } catch (e) {
    if (!fechou) { await desfazerTransacao(t); }
    throw e;
  }
}

module.exports = { tela, quem, dar, tirar, CARGO_DO_ACESSO_SEM_CARGO };
