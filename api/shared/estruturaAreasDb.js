// shared/estruturaAreasDb.js — a área nova e trocar o pastor de área (FASE 10, módulo 3, F10; desenho aprovado: r36-area, 08/12/2026). As regras puras
// em shared/estruturaIgrejas.js; a rota em api/EstruturaIgrejas.
//
// QUEM PODE: só a Geral cria a área e troca o pastor (a rota passa por exigirGeral); a troca marcada aparece na ficha da congregação para quem a alcança.
// A ÁREA NOVA nasce hoje, com o número seguinte, a JEA e a JUC (o mesmo que o catálogo cria: api/GestaoCatalogos, criarOrgaosAutomaticos) e as
// congregações marcadas (o passado delas fica com a área antiga: dbo.VinculoCongregacaoArea). Depois de gravada, o pastor recebe o termo de posse pelo
// caminho de sempre (shared/estruturaDb.porNoCargo: o termo, o acesso desde o aceite).
// TROCAR O PASTOR tem data: o mandato do pastor de hoje acaba na véspera (ele segue com o acesso até lá) e o novo recebe o termo a partir do dia. As
// sessões de quem tinha o cargo caem na hora: o bilhete leva o fim do mandato (a concessão vence sozinha, `ate`), e o fim mudou. Se a posse do novo não
// passar, os mandatos voltam a ser como eram.
// Nada de consulta dentro de laço (api/CLAUDE.md, regra 1): os vários mandatos e congregações vão de uma vez, pelo OPENJSON.
const auth = require("./auth");
const { sql } = require("./db");
const regras = require("./estrutura");
const R = require("./estruturaIgrejas");
const { porNoCargo, ordemDaBusca } = require("./estruturaDb");
const { naTransacao, recusa, NAO_ACHOU } = require("./estruturaMapaDb");
const { congregacaoNoAlcance, nomeComparavel } = require("./estruturaIgrejasDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { membroEmComunhao } = require("./estatuto");
const { membrosSobDisciplina } = require("./disciplina");
const { porNumero } = require("./ordemCongregacoes");
const { TERRITORIO_PARADO, congregacaoPresa } = require("./distritoIntervencao");

const ROL = "ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')";
const num = (v) => (v === null || v === undefined ? null : Number(v));
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);
const fimDoAno = (data) => `${data.slice(0, 4)}-12-31`;
const JA_EXISTE = "Já existe uma área com esse nome. Escolha outro nome.";
// os órgãos da área (Regimento; os mesmos que o catálogo cria: api/GestaoCatalogos, ORGAOS_AUTOMATICOS_POR_CATALOGO.areas)
const ORGAOS_DA_AREA = [["JEA", "Junta Executiva de Área"], ["JUC", "Junta de Contas de Área"]];

async function idDoCargoPastor(executor) {
  const r = await executor.request().input("n", sql.NVarChar(80), regras.CARGO_PASTOR_DE_AREA)
    .query(`SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'AREA' AND Nome = @n AND Ativo = 1`);
  return r.recordset[0] ? r.recordset[0].CargoId : null;
}

// ---------- quem pode ser pastor de área (a busca das duas telas) ----------
// membro do rol, em comunhão, sem disciplina em curso, de qualquer congregação; quem ainda não tem os 90 dias de membro vem com o cadeado e a data
// (a mesma regra da posse: shared/estrutura.tempoDeMembro)
// quem veio da planilha e ainda está no arrolamento aparece com o cadeado e o que falta, em vez de sumir (#325; "Preencher o cargo" completa ali mesmo)
const FALTA_A_FICHA = "Falta completar a ficha desta pessoa: a situação, como e quando entrou. Complete em Membros › Painel executivo › Arrolamento a completar.";
const pessoaDoPastor = (m, hoje) => {
  const tempo = regras.tempoDeMembro(iso(m.DataAdmissao), hoje);
  return { membroId: m.MembroId, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), membroDesde: iso(m.DataAdmissao), congregacao: m.CongregacaoNome || null,
    aindaNaoPode: m.SituacaoMembro === "ARROLAMENTO" ? FALTA_A_FICHA : regras.recusaDoTempo(m.Nome, m.Sexo, iso(m.DataAdmissao), tempo), podeAPartirDe: tempo.podeAPartirDe };
};
const COLUNAS_PESSOA = "m.MembroId, m.Nome, m.CargoMinisterial, m.Status, m.SituacaoMembro, m.Sexo, m.DataAdmissao, c.Nome AS CongregacaoNome";

async function buscarPastor(pool, termo, hoje) {
  const q = typeof termo === "string" ? termo.trim().replace(/\s+/g, " ") : "";
  if (q.length < 2 || q.length > 80 || /[\u0000-\u001F\u007F]/.test(q)) return { pessoas: [] };
  const like = `%${q.replace(/[\\%_[]/g, (x) => `\\${x}`)}%`;
  const [r, disciplina] = await Promise.all([
    pool.request().input("q", sql.NVarChar(90), like).query(`
      SELECT TOP 30 ${COLUNAS_PESSOA} FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      WHERE ${ROL} AND m.Nome COLLATE Latin1_General_CI_AI LIKE @q ESCAPE N'\\'
      ORDER BY ${ordemDaBusca("@q")}`),
    membrosSobDisciplina(pool)
  ]);
  return { pessoas: r.recordset.filter((m) => (membroEmComunhao(m.Status, m.SituacaoMembro) || m.SituacaoMembro === "ARROLAMENTO") && !disciplina.has(m.MembroId)).slice(0, 10)
    .map((m) => pessoaDoPastor(m, hoje)) };
}

// a pessoa escolhida ainda pode? (antes de gravar: a posse confere de novo, mas a área não deve nascer com um pastor que não pode)
async function conferirPastor(pool, membroId, hoje) {
  const [r, disciplina] = await Promise.all([
    pool.request().input("m", sql.Int, membroId).query(`SELECT ${COLUNAS_PESSOA} FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      WHERE m.MembroId = @m AND ${ROL}`),
    membrosSobDisciplina(pool)
  ]);
  const m = r.recordset[0];
  if (!m || !membroEmComunhao(m.Status, m.SituacaoMembro) || disciplina.has(m.MembroId)) return recusa(422, "O pastor de área precisa ser membro do rol, em comunhão e sem disciplina em curso.");
  const p = pessoaDoPastor(m, hoje);
  if (p.aindaNaoPode) return recusa(409, p.aindaNaoPode);
  return { pessoa: p };
}

// ---------- mudar congregações de área HOJE (a área nova; a mudança marcada da F10b usa o mesmo) ----------
// o vínculo aberto acaba ontem (o passado fica com a área antiga); o de hoje mesmo (aberta ou mudada hoje) é trocado, sem deixar um dia com duas áreas
async function moverDeArea(rq, congregacaoIds, areaId, hoje) {
  await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(congregacaoIds)).input("area", sql.Int, areaId).input("hoje", sql.Date, hoje).query(`
    DECLARE @lista TABLE (Id INT PRIMARY KEY);
    INSERT INTO @lista (Id) SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(@ids);
    DELETE v FROM VinculoCongregacaoArea v JOIN @lista l ON l.Id = v.CongregacaoId WHERE v.DataFim IS NULL AND v.DataInicio >= @hoje;
    UPDATE v SET DataFim = DATEADD(DAY, -1, @hoje) FROM VinculoCongregacaoArea v JOIN @lista l ON l.Id = v.CongregacaoId WHERE v.DataFim IS NULL;
    INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) SELECT Id, @area, @hoje FROM @lista;
    UPDATE c SET AreaId = @area FROM Congregacoes c JOIN @lista l ON l.Id = c.CongregacaoId;`);
}

// ---------- a área nova (r36AreaNova; só a Geral) ----------
async function formAreaNova(pool, hoje) {
  const [maior, congs] = await Promise.all([
    pool.request().query(`SELECT MAX(Numero) AS Maior FROM Areas WHERE Numero IS NOT NULL`),
    pool.request().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, a.AreaId, a.Nome AS AreaNome, mu.Em AS MudancaEm
      FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId
      LEFT JOIN EstruturaMudancas mu ON mu.CongregacaoId = c.CongregacaoId AND mu.AplicadaEm IS NULL
      WHERE c.Ativa = 1`)
  ]);
  const m = num((maior.recordset[0] || {}).Maior);
  const proximoNumero = R.proximoNumero(m ? [m] : []);
  return {
    hoje,
    proximoNumero,
    nomeSugerido: `Área ${proximoNumero}`,
    congregacoes: congs.recordset.map((c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: num(c.Numero),
      area: c.AreaId ? { id: c.AreaId, nome: c.AreaNome } : null, mudancaMarcada: iso(c.MudancaEm) })).sort(porNumero)
  };
}

async function criarArea(pool, visao, corpo, hoje) {
  const v = R.validarAreaNova(corpo);
  if (!v.ok) return recusa(400, v.mensagem);
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  const pastor = await conferirPastor(pool, d.pastorMembroId, hoje);
  if (pastor.erro) return pastor;
  const cargoId = await idDoCargoPastor(pool);
  if (!cargoId) return recusa(409, "O cargo de pastor de área não está no catálogo. Fale com a Secretaria Geral.");

  let gravada;
  try {
    gravada = await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      // o número: o maior + 1, com a fila (duas "Área nova" ao mesmo tempo esperam uma pela outra; se ainda assim baterem, o índice único decide)
      const areas = (await rq().query(`SELECT AreaId, Nome, Numero FROM Areas WITH (UPDLOCK, HOLDLOCK)`)).recordset;
      if (areas.some((a) => nomeComparavel(a.Nome) === nomeComparavel(d.nome))) return recusa(409, JA_EXISTE);
      const numero = R.proximoNumero(areas.map((a) => num(a.Numero)).filter((n) => n !== null));
      const congs = (await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(d.congregacaoIds)).query(`
        SELECT c.CongregacaoId, c.Nome, c.AreaId, mu.Em AS MudancaEm FROM Congregacoes c WITH (UPDLOCK, ROWLOCK)
        LEFT JOIN EstruturaMudancas mu ON mu.CongregacaoId = c.CongregacaoId AND mu.AplicadaEm IS NULL
        WHERE c.Ativa = 1 AND c.CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)).recordset;
      if (congs.length !== d.congregacaoIds.length) return recusa(409, "Uma das congregações marcadas não está mais na lista. Abra o formulário de novo.");
      const marcada = congs.find((c) => c.MudancaEm);
      if (marcada) return recusa(409, `${marcada.Nome} já tem uma mudança marcada para ${R.dataBr(iso(marcada.MudancaEm))}. Ela fica de fora da área nova até lá.`);
      // a área nova nasce sem região: a congregação sairia do Distrito dela (#233)
      const presa = await congregacaoPresa(rq, d.congregacaoIds, null);
      if (presa) return recusa(409, `${presa} fica de fora da área nova. ${TERRITORIO_PARADO}`);
      const ins = await rq().input("nome", sql.NVarChar(150), d.nome).input("num", sql.Int, numero).input("hoje", sql.Date, hoje)
        .query(`INSERT INTO Areas (Nome, Ativa, AtivadaEm, Numero) OUTPUT INSERTED.AreaId VALUES (@nome, 1, @hoje, @num)`);
      const areaId = ins.recordset[0].AreaId;
      const orgaos = rq().input("ref", sql.Int, areaId);
      ORGAOS_DA_AREA.forEach(([sigla, nome], i) => orgaos.input(`s${i}`, sql.NVarChar(30), sigla).input(`n${i}`, sql.NVarChar(200), `${nome} — ${d.nome}`));
      await orgaos.query(ORGAOS_DA_AREA.map((_, i) => `IF NOT EXISTS (SELECT 1 FROM OrgaosLocais WHERE Nivel = 2 AND ReferenciaId = @ref AND Sigla = @s${i})
        INSERT INTO OrgaosLocais (Sigla, Nome, Nivel, ReferenciaId, Ativo) VALUES (@s${i}, @n${i}, 2, @ref, 1);`).join("\n"));
      await moverDeArea(rq, d.congregacaoIds, areaId, hoje);
      await registrarAuditoriaNaTransacao(t, { tabela: "Areas", registroId: areaId, acao: "AREA_CRIADA", usuarioId: visao.membroId || null,
        dadosDepois: { nome: d.nome, numero, pastorMembroId: d.pastorMembroId, via: conferida.via,
          congregacoes: congs.map((c) => ({ id: c.CongregacaoId, de: c.AreaId || null })) } });
      // o bilhete de cada sessão guarda os nomes das congregações do escopo (o pastor da área antiga deixa de alcançar as que saíram): todas caem,
      // menos a de quem criou (a Geral vê tudo)
      await auth.revogarTodasAsSessoes({ request: rq }, sql, { exceto: visao.sid });
      return { areaId, numero, congregacoes: congs.length };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, "Outra área foi criada agora mesmo com esse número. Abra o formulário de novo.");
    throw e;
  }
  if (gravada.erro) return gravada;

  // o pastor: o termo de posse pelo caminho de sempre (depois da área gravada; se não passar, a área fica e o pastor se põe em "Mudar o pastor")
  const posse = await porNoCargo(pool, visao, { cargoId, posicao: 1, lugarTipo: "AREA", lugarId: gravada.areaId, membroId: d.pastorMembroId,
    inicio: hoje, fim: fimDoAno(hoje) }, hoje);
  const body = { sucesso: true, areaId: gravada.areaId, nome: d.nome, numero: gravada.numero, congregacoes: gravada.congregacoes,
    pastor: posse.erro ? null : posse.body.nome };
  if (posse.erro) body.avisoPastor = `A área foi criada, mas o pastor não: ${posse.erro.body.mensagem} Ponha o pastor em “Mudar o pastor”.`;
  return { status: 201, body };
}

// ---------- trocar o pastor de área (r36Trocar; só a Geral) ----------
// os mandatos de pastor da área (de qualquer ano) que não foram encerrados, com o nome
async function pastoresDaArea(executor, cargoId, areaId, { travar = false } = {}) {
  const r = await executor.request().input("cargo", sql.Int, cargoId).input("area", sql.Int, areaId).query(`
    SELECT em.MandatoId, em.MembroId, em.Inicio, em.Fim, m.Nome, m.CargoMinisterial
    FROM EstruturaMandatos em ${travar ? "WITH (UPDLOCK, HOLDLOCK)" : ""} JOIN MembroReferencia m ON m.MembroId = em.MembroId
    WHERE em.CargoId = @cargo AND em.EscopoTipo = N'AREA' AND em.EscopoId = @area AND em.EncerradoEm IS NULL`);
  return r.recordset.map((x) => ({ mandatoId: x.MandatoId, membroId: x.MembroId, inicio: iso(x.Inicio), fim: iso(x.Fim),
    nome: regras.nomeComTitulo(x.Nome, x.CargoMinisterial) }));
}

async function areaAtiva(pool, areaId) {
  const r = await pool.request().input("id", sql.Int, areaId).query(`SELECT a.AreaId, a.Nome, a.Numero,
    (SELECT COUNT(*) FROM Congregacoes c WHERE c.AreaId = a.AreaId AND c.Ativa = 1) AS Congregacoes FROM Areas a WHERE a.AreaId = @id AND a.Ativa = 1`);
  const a = r.recordset[0];
  return a ? { id: a.AreaId, nome: a.Nome, numero: num(a.Numero), congregacoes: Number(a.Congregacoes) || 0 } : null;
}

async function formTroca(pool, areaIdRota, hoje) {
  const areaId = auth.idDeRota(areaIdRota);
  if (!areaId) return NAO_ACHOU;
  const [area, cargoId] = await Promise.all([areaAtiva(pool, areaId), idDoCargoPastor(pool)]);
  if (!area) return NAO_ACHOU;
  const pastores = cargoId ? await pastoresDaArea(pool, cargoId, areaId) : [];
  const atual = pastores.find((m) => m.inicio <= hoje && m.fim >= hoje) || null;
  // "desde 2024": o primeiro ano do pastor de hoje nesta área (os mandatos são de um ano; o que foi cancelado por erro não conta)
  let desde = null;
  if (atual) {
    const r = await pool.request().input("cargo", sql.Int, cargoId).input("area", sql.Int, areaId).input("m", sql.Int, atual.membroId).query(`
      SELECT MIN(Inicio) AS Desde FROM EstruturaMandatos WHERE CargoId = @cargo AND EscopoTipo = N'AREA' AND EscopoId = @area AND MembroId = @m
        AND (Motivo IS NULL OR Motivo <> N'ERRO')`);
    desde = iso((r.recordset[0] || {}).Desde);
  }
  return {
    hoje,
    area,
    pastor: atual ? { membroId: atual.membroId, nome: atual.nome, desde: desde || atual.inicio, ate: atual.fim } : null,
    marcada: R.trocaMarcada(pastores, hoje)
  };
}

async function trocarPastor(pool, visao, areaIdRota, corpo, hoje) {
  const areaId = auth.idDeRota(areaIdRota);
  if (!areaId) return NAO_ACHOU;
  const v = R.validarTroca(corpo, hoje);
  if (!v.ok) return recusa(400, v.mensagem);
  const area = await areaAtiva(pool, areaId);
  if (!area) return NAO_ACHOU;
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  const cargoId = await idDoCargoPastor(pool);
  if (!cargoId) return recusa(409, "O cargo de pastor de área não está no catálogo. Fale com a Secretaria Geral.");
  const novo = await conferirPastor(pool, d.membroId, hoje);
  if (novo.erro) return novo;

  // 1) os mandatos de hoje e os marcados: o que corre no dia acaba na véspera, o que começaria depois é cancelado; as sessões de quem tinha o cargo caem
  const feito = await naTransacao(pool, async (t) => {
    const rq = () => new sql.Request(t);
    const pastores = await pastoresDaArea({ request: rq }, cargoId, areaId, { travar: true });
    const noDia = pastores.find((m) => m.inicio <= d.desde && m.fim >= d.desde);
    if (noDia && noDia.membroId === d.membroId) return recusa(409, `${noDia.nome} já é o pastor da ${area.nome} nesse dia.`);
    const plano = R.planoDaTroca(pastores, d.desde);
    if (plano.length) {
      await rq().input("plano", sql.NVarChar(sql.MAX), JSON.stringify(plano)).input("por", sql.Int, visao.membroId || null).query(`
        UPDATE em SET Fim = CASE WHEN p.acao = N'ENCURTAR' THEN p.fim ELSE em.Fim END,
               EncerradoEm = CASE WHEN p.acao = N'CANCELAR' THEN p.encerradoEm ELSE em.EncerradoEm END,
               Motivo = CASE WHEN p.acao = N'CANCELAR' THEN N'TROCA' ELSE em.Motivo END,
               EncerradoPor = CASE WHEN p.acao = N'CANCELAR' THEN @por ELSE em.EncerradoPor END
        FROM EstruturaMandatos em JOIN OPENJSON(@plano) WITH (mandatoId INT, acao NVARCHAR(10), fim DATE, encerradoEm DATE) p ON p.mandatoId = em.MandatoId
        WHERE em.EncerradoEm IS NULL`);
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "Areas", registroId: areaId, acao: "PASTOR_DE_AREA_TROCADO", usuarioId: visao.membroId || null,
      dadosDepois: { desde: d.desde, decididoPor: d.decididoPor, membroNovo: d.membroId, via: conferida.via,
        mandatos: plano, antes: pastores.filter((m) => plano.some((p) => p.mandatoId === m.mandatoId)).map((m) => ({ mandatoId: m.mandatoId, fim: m.fim })) } });
    let sessoesEncerradas = 0;
    for (const membroId of new Set(plano.map((p) => p.membroId))) {
      sessoesEncerradas += await auth.revogarSessoesDoMembro({ request: rq }, sql, membroId, { exceto: visao.sid });
    }
    return { plano, pastores, antigo: noDia || null, sessoesEncerradas };
  });
  if (feito.erro) return feito;

  // 2) a posse do novo, pelo caminho de sempre (o termo; o acesso desde o aceite, a partir do dia)
  const posse = await porNoCargo(pool, visao, { cargoId, posicao: 1, lugarTipo: "AREA", lugarId: areaId, membroId: d.membroId,
    inicio: d.desde, fim: fimDoAno(d.desde) }, hoje);
  if (posse.erro) {
    // a posse não passou: os mandatos voltam a ser como eram (o pastor de hoje continua até o fim de antes)
    const antes = feito.pastores.filter((m) => feito.plano.some((p) => p.mandatoId === m.mandatoId)).map((m) => ({ mandatoId: m.mandatoId, fim: m.fim }));
    if (antes.length) {
      await naTransacao(pool, async (t) => {
        await new sql.Request(t).input("antes", sql.NVarChar(sql.MAX), JSON.stringify(antes)).query(`
          UPDATE em SET Fim = a.fim, EncerradoEm = NULL, Motivo = NULL, EncerradoPor = NULL
          FROM EstruturaMandatos em JOIN OPENJSON(@antes) WITH (mandatoId INT, fim DATE) a ON a.mandatoId = em.MandatoId
          WHERE em.EncerradoEm IS NULL OR em.Motivo = N'TROCA'`);
        await registrarAuditoriaNaTransacao(t, { tabela: "Areas", registroId: areaId, acao: "PASTOR_DE_AREA_TROCA_DESFEITA", usuarioId: visao.membroId || null,
          dadosDepois: { desde: d.desde, membroNovo: d.membroId, mandatos: antes, motivo: posse.erro.body.mensagem } });
      });
    }
    return posse;
  }
  // o mandato que acabou ontem (a troca vale hoje) a posse fecha como vencido: o motivo certo é a troca
  const encurtados = feito.plano.filter((p) => p.acao === "ENCURTAR").map((p) => p.mandatoId);
  if (encurtados.length) {
    await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(encurtados)).query(`UPDATE EstruturaMandatos SET Motivo = N'TROCA'
      WHERE MandatoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND Motivo = N'VENCIDO'`);
  }
  const body = { sucesso: true, mandatoId: posse.body.mandatoId, termoId: posse.body.termoId, nome: posse.body.nome, area: area.nome, desde: d.desde,
    antigo: feito.antigo ? feito.antigo.nome : null, sessoesEncerradas: feito.sessoesEncerradas };
  return { status: 201, body };
}

// ---------- a troca marcada, na ficha da congregação (r36AreaLocal; quem alcança a congregação) ----------
async function trocaDaCongregacao(pool, visao, congregacaoIdRota, hoje) {
  const id = auth.idDeRota(congregacaoIdRota);
  if (!id) return NAO_ACHOU;
  const c = await congregacaoNoAlcance(() => pool.request(), visao, id);
  if (!c) return NAO_ACHOU;
  const r = await pool.request().input("id", sql.Int, id).query(`SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @id`);
  const areaId = (r.recordset[0] || {}).AreaId;
  if (!areaId) return { hoje, troca: null };
  const [area, cargoId] = await Promise.all([areaAtiva(pool, areaId), idDoCargoPastor(pool)]);
  const marcada = area && cargoId ? R.trocaMarcada(await pastoresDaArea(pool, cargoId, areaId), hoje) : null;
  return { hoje, troca: marcada ? { area: { id: area.id, nome: area.nome, congregacoes: area.congregacoes }, ...marcada } : null };
}

module.exports = { buscarPastor, formAreaNova, criarArea, formTroca, trocarPastor, trocaDaCongregacao, moverDeArea };
