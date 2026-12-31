// shared/excluirFichaDb.js — excluir a ficha que não devia ter entrado, uma ou várias, no banco (issue #341, 30/12/2026). As regras puras em
// shared/excluirFicha.js; a rota em api/ExcluirFichas (só a Geral, com a senha de quem faz, até a data de lá).
//
// O QUE SEGURA A FICHA vem do catálogo do banco: toda coluna com chave estrangeira para MembroReferencia e as colunas de gente sem a chave ("CriadoPor",
// "LidoPor", "MembroId"...). Uma tabela nova entra sozinha na conferência.
// UMA TRANSAÇÃO SÓ para o pedido inteiro: as fichas travadas em ordem, a conferência de novo aqui dentro, e quem não pode sair fica (a resposta diz quem e
// por quê). Quem grava alguma coisa para a pessoa no mesmo instante ou foi visto na conferência ou esbarra na ficha travada; no fim, a chave estrangeira do
// próprio banco confere que nada ficou apontando para ela (senão, tudo se desfaz).
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const auth = require("./auth");
const X = require("./excluirFicha");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { importacaoEmAndamento, IMPORTANDO } = require("./travaImportacao");
const storage = require("./storage");

const recusa = (status, mensagem, extra = {}) => ({ erro: { status, body: { sucesso: false, mensagem, ...extra } } });
const PASSOU_DO_PRAZO = "A exclusão rápida valeu até 31/01/2027. Quem sai da igreja agora sai do rol, com o registro.";
const OCUPADA = "Alguém está gravando nestas fichas agora mesmo. Nada foi excluído: tente de novo.";
const SUA = "a sua própria ficha";
const erroNumero = (e) => e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));
const disputou = (e) => [1205, 1222, 547].includes(erroNumero(e));   // o impasse, a espera longa demais e a linha gravada no mesmo instante
const q = (nome) => `[${String(nome).replace(/]/g, "]]")}]`;
const DAS_FICHAS = "(SELECT CAST(value AS INT) FROM OPENJSON(@ids))";

// ---------- o que aponta para uma ficha (do catálogo, relido a cada 10 minutos) ----------
let consultaPronta = null, prontaEm = 0;
async function consultaDoQueSegura(rq) {
  if (consultaPronta && Date.now() - prontaEm < 10 * 60 * 1000) return consultaPronta;
  const colunas = (await rq().query(`
    SELECT o.name AS t, c.name AS c FROM sys.tables o JOIN sys.columns c ON c.object_id = o.object_id
    WHERE o.schema_id = SCHEMA_ID(N'dbo') AND o.name <> N'MembroReferencia' AND c.is_identity = 0 AND c.is_computed = 0 AND (
      EXISTS (SELECT 1 FROM sys.foreign_key_columns k WHERE k.parent_object_id = c.object_id AND k.parent_column_id = c.column_id AND k.referenced_object_id = OBJECT_ID(N'dbo.MembroReferencia'))
      OR (c.system_type_id = TYPE_ID(N'int') AND (c.name LIKE N'%Por' OR c.name LIKE N'%PorId' OR c.name LIKE N'%MembroId' OR (o.name = N'JuncoesFichas' AND c.name = N'MatriculaFica'))
        AND NOT EXISTS (SELECT 1 FROM sys.foreign_key_columns k WHERE k.parent_object_id = c.object_id AND k.parent_column_id = c.column_id)))
    ORDER BY o.name, c.name`)).recordset.filter(({ t, c }) => !X.NAO_CONTA.has(`${t}.${c}`) && !X.saiJunto(t, c));
  const pedaco = ({ t, c }) => {
    // na linha que sai com a ficha, o que a própria pessoa fez na linha dela não conta (a senha que ela mesma criou)
    const dela = (X.DONO.get(t) || []).map((d) => ` AND (x.${q(d)} IS NULL OR x.${q(d)} <> x.${q(c)})`).join("");
    return `SELECT N'${t}' AS t, N'${c}' AS c, x.${q(c)} AS id, COUNT(*) AS n FROM dbo.${q(t)} x WHERE x.${q(c)} IN (SELECT id FROM @fichas)${dela} GROUP BY x.${q(c)}`;
  };
  consultaPronta = `DECLARE @fichas TABLE (id INT PRIMARY KEY); INSERT INTO @fichas SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(@ids);
    ${colunas.map(pedaco).join("\nUNION ALL ")}
    UNION ALL SELECT N'MembroReferencia', N'PontoPor', x.PontoPor, COUNT(*) FROM dbo.MembroReferencia x WHERE x.PontoPor IN (SELECT id FROM @fichas) AND x.MembroId <> x.PontoPor GROUP BY x.PontoPor
    -- a trilha: o que a pessoa fez em outra coisa que não a ficha dela (entrar e criar a senha não contam)
    UNION ALL SELECT N'AuditLog', N'UsuarioId', x.UsuarioId, COUNT(*) FROM dbo.AuditLog x WHERE x.UsuarioId IN (SELECT id FROM @fichas) AND x.RegistroId <> x.UsuarioId GROUP BY x.UsuarioId`;
  prontaEm = Date.now();
  return consultaPronta;
}

/** as fichas do pedido que existem, cada uma com o que a segura (vazio = pode sair) e se alguém já a cadastrou ou corrigiu à mão (`naTrilha`: essa mudança,
 *  que pode ter o nome, continua na trilha, que não se apaga; a linha da importação não tem o nome) */
async function conferir(rq, ids, quemFaz) {
  const lista = JSON.stringify(ids);
  const fichas = (await rq().input("ids", sql.NVarChar(sql.MAX), lista).query(`
    SELECT m.MembroId, m.Nome, m.Status, m.FotoUrl, c.Nome AS Congregacao FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE m.MembroId IN ${DAS_FICHAS} ORDER BY m.Nome, m.MembroId`)).recordset;
  if (!fichas.length) return [];
  const contas = (await rq().input("ids", sql.NVarChar(sql.MAX), lista).query(await consultaDoQueSegura(rq))).recordset;
  const mexidas = new Set((await rq().input("ids", sql.NVarChar(sql.MAX), lista).query(`SELECT DISTINCT a.RegistroId AS mexida FROM AuditLog a
    WHERE a.Tabela = N'MembroReferencia' AND a.RegistroId IN ${DAS_FICHAS} AND a.Acao NOT LIKE N'Importou pessoa do sistema pago%' AND NOT (${X.DA_FICHA_EXCLUIDA})`)).recordset.map((l) => l.mexida));
  return fichas.map((f) => ({ membroId: f.MembroId, nome: f.Nome, congregacao: f.Congregacao || null, foto: !!f.FotoUrl, naTrilha: mexidas.has(f.MembroId),
    impede: Number(f.MembroId) === Number(quemFaz) ? [SUA] : X.recusas(contas.filter((x) => x.id === f.MembroId), { status: f.Status }) }));
}
const paraTela = ({ foto, ...f }) => f;
const queFaltam = (ids, fichas) => ids.filter((id) => !fichas.some((f) => f.membroId === id));   // a matrícula que não existe não some calada da resposta

// ---------- a tela ----------
async function formulario(pool, visao, idsPedidos, hoje) {
  const base = { sucesso: true, pode: X.valeHoje(hoje), ate: X.ATE, maximo: X.MAXIMO, motivos: X.MOTIVOS };
  if (idsPedidos === undefined || !base.pode) return base;
  const ids = X.lerMatriculas(idsPedidos);
  if (!ids) return recusa(400, "Escolha as fichas de novo.");
  const fichas = (await conferir(() => pool.request(), ids, visao.membroId)).map(paraTela);
  return { ...base, fichas, naoAchadas: queFaltam(ids, fichas) };
}

// ---------- a exclusão ----------
async function apagar(rq, ids) {
  const lista = JSON.stringify(ids);
  const r = await rq().input("ids", sql.NVarChar(sql.MAX), lista).query(`
    INSERT INTO SessoesRevogadas (SessaoId) OUTPUT INSERTED.SessaoId SELECT s.SessaoId FROM SessoesAtivas s WHERE s.MembroId IN ${DAS_FICHAS};
    DELETE FROM SessoesRevogadas WHERE EncerradaEm < DATEADD(DAY, -1, SYSUTCDATETIME());
    -- quem a importação deu como possível repetida de uma destas deixa de ser (o número pode ir para outra pessoa)
    UPDATE o SET RepetidaLinha = NULL FROM ImportacoesMembrosLinhas o JOIN ImportacoesMembrosLinhas e ON e.ImportacaoId = o.ImportacaoId AND e.Linha = o.RepetidaLinha
      WHERE e.MatriculaFinal IN ${DAS_FICHAS};
    UPDATE ImportacoesMembrosLinhas SET RepetidaMembro = NULL WHERE RepetidaMembro IN ${DAS_FICHAS};
    ${X.SAI_JUNTO.map(([t, donos]) => {
    const das = donos.map((d) => `${q(d)} IN ${DAS_FICHAS}`).join(" OR ");
    // a entrega de um comunicado não se apaga (o gatilho da 150): perde o nome, como na guarda e na exclusão da LGPD
    return t === "ComunicacaoEntregas"
      ? `UPDATE ${t} SET MembroId = NULL, AnonimizadoEm = SYSUTCDATETIME(), Situacao = CASE WHEN Situacao IN ('PENDENTE', 'ENVIANDO') THEN 'CANCELADO' ELSE Situacao END WHERE ${das};`
      : `DELETE FROM ${t} WHERE ${das};`;
  }).join("\n    ")}
    DELETE FROM MembroReferencia WHERE MembroId IN ${DAS_FICHAS};
    INSERT INTO MatriculasLivres (MembroId) SELECT i.id FROM ${DAS_FICHAS.replace("CAST(value AS INT)", "CAST(value AS INT) AS id")} i
      WHERE NOT EXISTS (SELECT 1 FROM MatriculasLivres l WHERE l.MembroId = i.id);`);
  return r.recordset.map((l) => l.SessaoId);
}

async function excluir(pool, visao, corpo, hoje) {
  if (!X.valeHoje(hoje)) return recusa(409, PASSOU_DO_PRAZO);
  const ids = X.lerMatriculas(corpo.matriculas);
  if (!ids) return recusa(400, `Escolha de 1 a ${X.MAXIMO} fichas.`);
  if (!X.motivoValido(corpo.motivo)) return recusa(400, "Escolha o motivo.");
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  let feito;
  try {
    feito = await emTransacao(pool, async ({ rq, transacao, desistir }) => {
      if (await importacaoEmAndamento(rq)) { await desistir(); return recusa(409, IMPORTANDO); }
      for (const id of ids) await rq().input("id", sql.Int, id).query("SET LOCK_TIMEOUT 8000; SELECT MembroId FROM MembroReferencia WITH (XLOCK, ROWLOCK, HOLDLOCK) WHERE MembroId = @id");
      const fichas = await conferir(rq, ids, visao.membroId);
      const saem = fichas.filter((f) => !f.impede.length);
      const ficam = fichas.filter((f) => f.impede.length).map(paraTela);
      if (!saem.length) {
        await desistir();
        return fichas.length ? recusa(409, fichas.length === 1 ? "Esta ficha não pode ser excluída." : "Nenhuma destas fichas pode ser excluída.", { ficam })
          : recusa(404, "Matrícula não encontrada.");
      }
      const sessoes = await apagar(rq, saem.map((f) => f.membroId));
      for (const f of saem) {
        await rq().input("id", sql.Int, f.membroId).input("mot", sql.NVarChar(20), corpo.motivo).input("por", sql.Int, visao.membroId)
          .query("INSERT INTO FichasExcluidas (MembroId, Motivo, ExcluidaPor) VALUES (@id, @mot, @por)");
        // a trilha: o número, quem, quando e o motivo. Nenhum nome.
        await registrarAuditoriaNaTransacao(transacao, { tabela: "FichasExcluidas", registroId: f.membroId, acao: "FICHA_EXCLUIDA", usuarioId: visao.membroId,
          dadosDepois: { motivo: corpo.motivo, via: conferida.via } });
      }
      return { status: 200, saem, ficam, sessoes, naoAchadas: queFaltam(ids, fichas) };
    });
  } catch (e) {
    if (disputou(e)) return recusa(409, OCUPADA);
    throw e;
  }
  if (feito.erro) return feito;
  auth.marcarRevogadas(feito.sessoes);
  for (const f of feito.saem) if (f.foto) await storage.excluirFoto(f.membroId);   // o arquivo tem o número no nome: não pode sobrar para a próxima pessoa
  return { status: 200, body: { sucesso: true, excluidas: feito.saem.map((f) => f.membroId), ficam: feito.ficam, naoAchadas: feito.naoAchadas } };
}

module.exports = { formulario, excluir, conferir };
