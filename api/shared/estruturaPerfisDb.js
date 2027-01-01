// shared/estruturaPerfisDb.js (FASE 10, módulo 3, F6a, 08/12/2026) — OS PERFIS DE ACESSO DE CADA CARGO (r36-perfis; a decisão dele de 26/11/2026).
//
// O perfil de um cargo é a lista dos módulos em que o cargo entra (membros, financeiro, estrutura: os três do lançamento), na tabela EstruturaPerfis
// (migração 430). O módulo dado ao cargo já traz as funções do NÍVEL do cargo (a tela mostra só para ler); o 1º e o 2º do mesmo cargo têm o mesmo perfil.
// Quem cuida é a Secretaria Geral (a rota confere). A mudança vale na hora: as sessões de quem está no cargo da congregação ou da área caem, e a entrada
// seguinte já nasce com o perfil novo (shared/acessoPeloCargo.js), como a tela de Permissões faz quando o cargo muda.
// Os cargos da GERAL (#242) aparecem com o que o PAPEL deles dá (Permissões > Papéis; shared/cargosDaGeral.js), só para ler: esta tela pede só "estrutura", e o
// acesso da Geral só muda quem tem "permissoes".
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const cargosDaGeral = require("./cargosDaGeral");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { ordemPorNumero } = require("./ordemCongregacoes");

// as despesas da congregação (#137, migração 507): "despesas" (cadastra) ou "despesas_ver" (só vê), só nos cargos da congregação e da área
// e "fin_totais" (#330, migração 517): só os totais do Financeiro, só nos cargos da área
// e "deptos": os relatórios dos departamentos e das secretarias (#194, migração 530)
const MODULOS = ["membros", "financeiro", "estrutura", "fin_totais", "deptos", "despesas", "despesas_ver"];
const NIVEIS = ["CONGREGACAO", "AREA", "GERAL"];
const SEM_ACESSO = { permissoes: [], modulos: [], soVe: [] };
const papelDoCargo = (c) => (c.Nivel === "GERAL" ? (cargosDaGeral.doCargo(c.Nome) || {}).papel || null : null);
const naOrdem = (lista) => MODULOS.filter((m) => lista.includes(m));
// o mandato que vale hoje: não foi encerrado, já começou e não venceu
const VIGENTE = "m.EncerradoEm IS NULL AND m.Inicio <= @hoje AND m.Fim >= @hoje";

async function lerCargos(executor, filtro = "") {
  const rq = executor.request();
  if (filtro) rq.input("id", sql.Int, filtro);
  return (await rq.query(`SELECT CargoId, Nome, Nivel, Posicoes, Ordem FROM EstruturaCargos WHERE Ativo = 1${filtro ? " AND CargoId = @id" : ""}`)).recordset;
}

// GET estrutura/perfis: os cargos por nível (a congregação, a área, a Geral), com os módulos do perfil e quantas pessoas estão no cargo hoje
async function perfis(pool, hoje) {
  const cargos = await lerCargos(pool);
  const papeis = await cargosDaGeral.lerPapeis(pool);
  const mods = (await pool.request().query(`SELECT CargoId, Modulo FROM EstruturaPerfis`)).recordset;
  const pessoas = (await pool.request().input("hoje", sql.Date, hoje)
    .query(`SELECT m.CargoId, COUNT(DISTINCT m.MembroId) AS Pessoas FROM EstruturaMandatos m WHERE ${VIGENTE} GROUP BY m.CargoId`)).recordset;
  const quantas = new Map(pessoas.map((l) => [Number(l.CargoId), Number(l.Pessoas) || 0]));
  const grupos = NIVEIS.map((nivel) => ({
    nivel,
    cargos: cargos.filter((c) => c.Nivel === nivel).sort((a, b) => Number(a.Ordem) - Number(b.Ordem)).map((c) => {
      const papel = papelDoCargo(c);
      const doPapel = papeis.get(papel) || SEM_ACESSO;
      return { cargoId: Number(c.CargoId), nome: c.Nome, nivel: c.Nivel, posicoes: Number(c.Posicoes), papel,
        modulos: c.Nivel === "GERAL" ? doPapel.modulos : naOrdem(mods.filter((x) => Number(x.CargoId) === Number(c.CargoId)).map((x) => x.Modulo)),
        soVe: c.Nivel === "GERAL" ? doPapel.soVe : [], pessoas: quantas.get(Number(c.CargoId)) || 0 };
    })
  }));
  return { grupos };
}

// GET estrutura/perfis/{cargoId}: "Quem tem este cargo" — quem está no cargo hoje, o lugar e se o acesso já vale (o termo aceito; na Geral, sem termo, vale desde a posse
// confirmada — `espera`: falta a confirmação de quem dá os acessos —, e `null` é quem tem só a cadeira, porque o papel do cargo não dá acesso). null no lugar da resposta: o cargo não existe.
// #325: em dezembro, o cargo da Geral que acaba em 31/12 e ainda não tem o nome do ano que vem leva o `porONovo` (o alvo do "Preencher", com 01/01).
// #271: vem também quem foi posto e ainda não começou (`comeca`: o dia) e, em cada um, se quem vê pode tirar (`podeTirar`).
async function quemTem(pool, visao, cargoId, hoje) {
  const cargo = (await lerCargos(pool, cargoId))[0];
  if (!cargo) return null;
  const linhas = (await pool.request().input("id", sql.Int, cargoId).input("hoje", sql.Date, hoje).query(`
    SELECT TOP 500 m.MandatoId, m.MembroId, m.Posicao, m.EscopoTipo, CONVERT(char(10), m.Inicio, 23) AS Inicio, CONVERT(char(10), m.Fim, 23) AS Fim, p.Nome, p.CargoMinisterial,
           c.Nome AS Congregacao, c.Numero, a.Nome AS Area,
           (SELECT MAX(t.AceitoEm) FROM EstruturaTermos t WHERE t.MandatoId = m.MandatoId) AS AceitoEm
    FROM EstruturaMandatos m
    JOIN MembroReferencia p ON p.MembroId = m.MembroId
    LEFT JOIN Congregacoes c ON m.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = m.EscopoId
    LEFT JOIN Areas a ON m.EscopoTipo = N'AREA' AND a.AreaId = m.EscopoId
    WHERE m.CargoId = @id AND m.EncerradoEm IS NULL AND m.Fim >= @hoje
    ORDER BY CASE WHEN m.Inicio <= @hoje THEN 0 ELSE 1 END, ${ordemPorNumero("c")}, ${ordemPorNumero("a")}, m.Posicao, p.Nome`)).recordset;
  const c = { nome: cargo.Nome, posicoes: Number(cargo.Posicoes) };
  const daGeral = cargo.Nivel === "GERAL" ? ((await cargosDaGeral.lerPapeis(pool)).get(papelDoCargo(cargo)) || SEM_ACESSO).permissoes.length > 0 || null : null;
  const esperam = cargo.Nivel === "GERAL" ? await cargosDaGeral.idsQueEsperam(pool, hoje) : new Set();
  // só a Geral abre os perfis, e ela põe (e tira) qualquer cargo; o da Geral, só com as Permissões
  const tira = regras.podePor(auth.concessoesDaVisao(visao), { nivelDoCargo: cargo.Nivel, cargo: cargo.Nome });
  const ano = Number(hoje.slice(0, 4));
  const jaPostas = new Set(linhas.filter((l) => l.Inicio > hoje).map((l) => Number(l.Posicao)));
  const porONovo = (l) => (tira && cargo.Nivel === "GERAL" && hoje.slice(5, 7) === "12" && l.Fim === `${ano}-12-31` && !jaPostas.has(Number(l.Posicao))
    ? { porONovo: { cargoId: Number(cargo.CargoId), posicao: Number(l.Posicao), lugarTipo: "GLOBAL", lugarId: null, rotulo: regras.rotuloDoCargo(c, Number(l.Posicao)), lugarNome: "a Geral",
      vagoDesde: null, inicio: `${ano + 1}-01-01` } } : {});
  return {
    cargo: { cargoId: Number(cargo.CargoId), nome: cargo.Nome, nivel: cargo.Nivel, posicoes: Number(cargo.Posicoes) },
    pessoas: linhas.map((l) => ({
      mandatoId: Number(l.MandatoId), nome: regras.nomeComTitulo(l.Nome, l.CargoMinisterial), rotulo: regras.rotuloDoCargo(c, Number(l.Posicao)),
      lugar: l.EscopoTipo === "GLOBAL" ? "a Geral" : l.EscopoTipo === "AREA" ? l.Area || "" : l.Congregacao || "", numero: l.Numero == null ? null : Number(l.Numero),
      ...(esperam.has(Number(l.MandatoId)) ? { valendo: false, espera: true } : { valendo: l.EscopoTipo === "GLOBAL" ? daGeral : !!l.AceitoEm }),
      ...(l.Inicio > hoje ? { comeca: l.Inicio } : {}), ...(tira && !regras.poeASiMesmo(visao, l.MembroId) ? { podeTirar: true } : {}), ...porONovo(l)
    }))
  };
}

// POST estrutura/perfis/{cargoId}: troca os módulos do perfil numa transação, com a trilha; depois, as sessões de quem está no cargo (da congregação ou
// da área) e de quem tem o acesso sem cargo com este perfil (F6c) caem, para a entrada seguinte nascer com o perfil novo. `modulos` já vem limpo pela rota (os três e as despesas, sem repetir, na ordem da tela).
async function salvarPerfil(pool, visao, cargoId, modulos, hoje) {
  const t = new sql.Transaction(pool);
  await t.begin();
  let fechou = false;
  try {
    const rq = () => new sql.Request(t).input("id", sql.Int, cargoId);
    const cargo = (await rq().query(`SELECT CargoId, Nome, Nivel, Posicoes FROM EstruturaCargos WITH (UPDLOCK, HOLDLOCK) WHERE CargoId = @id AND Ativo = 1`)).recordset[0];
    if (!cargo) { fechou = true; await desfazerTransacao(t); return { erro: { status: 404, body: { sucesso: false, mensagem: "Cargo não encontrado." } } }; }
    if (cargo.Nivel === "GERAL") {
      fechou = true; await desfazerTransacao(t);
      return { erro: { status: 409, body: { sucesso: false, mensagem: `O acesso de ${cargo.Nome} vem do papel “${papelDoCargo(cargo)}”, em Permissões, Papéis: lá só muda quem dá os acessos.` } } };
    }
    if (cargo.Nivel !== "AREA" && modulos.includes("fin_totais")) {
      fechou = true; await desfazerTransacao(t);
      return { erro: { status: 400, body: { sucesso: false, mensagem: "Os totais do Financeiro são só dos cargos da área." } } };
    }
    const antes = naOrdem((await rq().query(`SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @id`)).recordset.map((l) => l.Modulo));
    const mudou = antes.join(",") !== modulos.join(",");
    if (mudou) {
      await rq().query(`DELETE FROM EstruturaPerfis WHERE CargoId = @id`);
      if (modulos.length) {
        await rq().input("modulos", sql.NVarChar(sql.MAX), JSON.stringify(modulos)).input("por", sql.Int, visao.membroId || null)
          .query(`INSERT INTO EstruturaPerfis (CargoId, Modulo, CriadoPor) SELECT @id, CAST(value AS NVARCHAR(12)), @por FROM OPENJSON(@modulos)`);
      }
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaPerfis", registroId: cargoId, acao: "UPDATE", usuarioId: visao.membroId || null,
        dadosAntes: { cargo: cargo.Nome, nivel: cargo.Nivel, modulos: antes }, dadosDepois: { cargo: cargo.Nome, nivel: cargo.Nivel, modulos } });
    }
    await t.commit();
    fechou = true;
    let sessoesEncerradas = 0;
    if (mudou) {
      const quem = (await pool.request().input("id", sql.Int, cargoId).input("hoje", sql.Date, hoje)
        .query(`SELECT DISTINCT m.MembroId FROM EstruturaMandatos m WHERE (m.CargoId = @id OR m.PerfilCargoId = @id) AND ${VIGENTE}`)).recordset;
      sessoesEncerradas = await auth.revogarSessoesDosMembros(pool, sql, quem.map((l) => Number(l.MembroId)));
    }
    const pessoas = (await pool.request().input("id", sql.Int, cargoId).input("hoje", sql.Date, hoje)
      .query(`SELECT COUNT(DISTINCT m.MembroId) AS n FROM EstruturaMandatos m WHERE m.CargoId = @id AND ${VIGENTE}`)).recordset[0];
    return { status: 200, body: { sucesso: true, mudou, sessoesEncerradas,
      cargo: { cargoId: Number(cargo.CargoId), nome: cargo.Nome, nivel: cargo.Nivel, posicoes: Number(cargo.Posicoes), papel: null, modulos, soVe: [], pessoas: Number(pessoas && pessoas.n) || 0 } } };
  } catch (e) {
    if (!fechou) { await desfazerTransacao(t); }
    throw e;
  }
}

module.exports = { perfis, quemTem, salvarPerfil, MODULOS };
