// shared/falecimentoDb.js (FASE 10, Membros, missão B, fatia 5, #78; r29-falecimento) — o falecimento: a prévia, o registro e a ficha guardada. Quem chama já
// conferiu a permissão "pessoas" e o escopo (api/SaidasDoRol).
//
// registrar, numa transação curta: as travas da escada (a pessoa e o cônjuge, em ordem de matrícula, as mesmas da saída com carta) → a ficha travada → o
// último que administra os acessos é BARRADO (como na edição da ficha: aqui quem age é outra pessoa) → os cargos lidos → a linha em Falecimentos → a carta e o
// pedido de abandono abertos se encerram → a vacância → FALECIDO, com o dia → a credencial e a licença → a viuvez, se a secretaria disse sim → a trilha.
// Nenhuma mensagem sai: "a família não recebe mensagem automática".
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { diaBrasiliaSql } = require("./dataBrasilia");
const { noEscopoDaPessoa } = require("./escopoRotas");
const { idadeNoDia, situacaoDaCarta, prazosDoApagamento } = require("./saidaMembro");
const { rotuloDaSituacao } = require("./saidaRol");
const { lerCargos, arquivarPelaSaida } = require("./abandonoDb");
const saidaRolDb = require("./saidaRolDb");
const { fecharSaidas } = require("./voltaRol");
const linhaDoTempo = require("./linhaDoTempo");
const travaPermissoes = require("./travaPermissoes");
const vacancia = require("./vacancia");
const credencialDb = require("./credencialDb");
const licencaCandidatura = require("./licencaCandidatura");
const regras = require("./falecimento");

const MOTIVO = "FALECIMENTO";
const JA_SAIU = "Esta pessoa já saiu do rol de membros.";
const OCUPADA = "Outra alteração desta pessoa está em andamento. Tente de novo em instantes.";
const DIA = (col) => `CONVERT(varchar(10), ${col}, 120)`;
const SAIU = ["DESLIGADO", "FALECIDO"];
// o cônjuge ligado na ficha, com o lugar dele (o escopo de quem olha)
const CONJUGE = `FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId AND t.Codigo = N'CONJUGE'
      JOIN MembroReferencia c ON c.MembroId = CASE WHEN v.MembroId = @id THEN v.MembroParenteId ELSE v.MembroId END
      LEFT JOIN Congregacoes cg ON cg.CongregacaoId = c.CongregacaoId
      LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = c.ExtensaoId
     WHERE (v.MembroId = @id OR v.MembroParenteId = @id)`;

// o cônjuge casado e no rol, se quem registra o alcança (a pergunta "passar o estado civil dela para viúva?"); senão null
async function lerConjugeCasado(executor, visao, membroId) {
  const c = ((await executor.request().input("id", sql.Int, membroId).query(`SELECT TOP 1 c.MembroId, c.Nome, c.Sexo, cg.Nome AS Congregacao, e.Nome AS Extensao
      ${CONJUGE} AND c.Status NOT IN (N'DESLIGADO', N'FALECIDO') AND c.EstadoCivil = N'CASADO' ORDER BY v.VinculoId`)).recordset || [])[0];
  return c && noEscopoDaPessoa(visao, c.Congregacao, c.Extensao) ? { membroId: c.MembroId, nome: c.Nome, sexo: c.Sexo || null } : null;
}

/** o que a tela de registrar mostra (`veDisciplina`: como em saidaRol.lerPrevia): { ok: true, pessoa, situacao, cargos, conjuge, hoje } ou { ok: false, mensagem } */
async function lerPrevia(pool, visao, { membroId, hoje, veDisciplina = false }) {
  const fontes = await saidaRolDb.lerFontesDaCarta(pool, sql, membroId, hoje);
  if (!fontes || SAIU.includes(fontes.membro.status)) return { ok: false, mensagem: JA_SAIU };
  const m = fontes.membro;
  const dep = ((await pool.request().input("id", sql.Int, membroId)
    .query("SELECT d.Nome FROM MembroReferencia m JOIN Departamentos d ON d.DepartamentoId = m.DepartamentoId WHERE m.MembroId = @id")).recordset || [])[0];
  const situacao = situacaoDaCarta({ situacaoMembro: m.situacaoMembro, disciplina: veDisciplina ? fontes.disciplina : null, semComunhaoDesde: m.semComunhaoDesde });
  return { ok: true, hoje,
    pessoa: { membroId: m.membroId, nome: m.nome, sexo: m.sexo, congregacao: m.congregacao, area: m.area, departamento: dep ? dep.Nome : null, idade: idadeNoDia(m.nascimento, hoje) },
    situacao: situacao.pendente ? null : { codigo: situacao.codigo, rotulo: rotuloDaSituacao(situacao, m.sexo) },
    cargos: await lerCargos(pool, membroId, hoje), conjuge: await lerConjugeCasado(pool, visao, membroId) };
}

/** o registro: { ok: true, falecimentoId, viuvez: { membroId, nome, sexo } | null } ou { ok: false, mensagem }. Na recusa, nada muda */
async function registrar(pool, visao, { membroId, data, informadoPor, viuvez, hoje }) {
  const quem = Number(visao.membroId);
  const conjuge = viuvez ? await lerConjugeCasado(pool, visao, membroId) : null;
  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const nao = async (mensagem) => { await desistir(); return { ok: false, mensagem }; };
    for (const id of [membroId, ...(conjuge ? [conjuge.membroId] : [])].sort((a, b) => a - b)) if (!(await obterTrava(rq, `escada_${id}`))) return nao(OCUPADA);
    const ficha = ((await rq().input("id", sql.Int, membroId)
      .query(`SELECT Status, ${DIA("DataNascimento")} AS Nascimento FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @id`)).recordset || [])[0];
    if (!ficha || SAIU.includes(ficha.Status)) return nao(JA_SAIU);
    const valido = regras.validar({ data, informadoPor }, { hoje, nascimento: ficha.Nascimento });
    if (!valido.ok) return nao(valido.mensagem);
    const ultimo = await travaPermissoes.conferirUltimoNaTransacao(rq, sql, membroId, hoje);
    if (ultimo) return nao(ultimo === "ULTIMO" ? travaPermissoes.MENSAGEM_ULTIMO : OCUPADA);

    const cargos = await lerCargos(executor, membroId, hoje);
    const { FalecimentoId: falecimentoId } = (await rq().input("m", sql.Int, membroId).input("data", sql.Date, valido.data)
      .input("quem", sql.NVarChar(regras.INFORMOU_MAX), valido.informadoPor).input("por", sql.Int, quem).input("cargos", sql.NVarChar(sql.MAX), JSON.stringify(cargos))
      .query(`INSERT INTO Falecimentos (MembroId, DataFalecimento, InformadoPor, RegistradoPor, CargosNaSaida)
              OUTPUT INSERTED.FalecimentoId VALUES (@m, @data, @quem, @por, @cargos)`)).recordset[0];
    await rq().input("m", sql.Int, membroId)
      .query(`UPDATE CartasTransito SET Status = N'CANCELADA' WHERE MembroId = @m AND Tipo = N'MUDANCA' AND Status IN (N'SOLICITADA', N'CONFIRMADA', N'EMITIDA')`);
    await arquivarPelaSaida(rq, { membroId, dia: hoje, por: quem, motivo: "FALECEU" });
    await vacancia.encerrarVinculos(executor, sql, membroId, MOTIVO, quem);
    await rq().input("m", sql.Int, membroId).input("data", sql.Date, valido.data).input("motivo", sql.NVarChar(200), MOTIVO)
      .query("UPDATE MembroReferencia SET Status = N'FALECIDO', DataSaida = @data, MotivoSaida = @motivo WHERE MembroId = @m");
    // o apagamento da ficha conta de hoje, o dia do registro, e não da data do falecimento nem de uma saída antiga que ficou aberta (shared/apagamentoSaida.js)
    await fecharSaidas(executor, membroId, hoje);
    await rq().input("m", sql.Int, membroId).input("hoje", sql.Date, hoje)
      .query("INSERT INTO ApagamentoDoRol (MembroId, ContaDe) VALUES (@m, @hoje)");
    await credencialDb.cancelarNoDesligamento(executor, membroId, "Falecimento", quem, transacao);
    await licencaCandidatura.encerrarLicencaAberta(executor, sql, membroId, "Encerrada pelo falecimento.", hoje);

    // a viuvez só para quem ainda está casado agora (a ficha pode ter mudado enquanto a secretaria preenchia); a trilha é a da edição campo a campo
    const mudou = !!conjuge && ((await rq().input("c", sql.Int, conjuge.membroId)
      .query(`UPDATE MembroReferencia SET EstadoCivil = N'VIUVO' OUTPUT INSERTED.MembroId
               WHERE MembroId = @c AND EstadoCivil = N'CASADO' AND Status NOT IN (N'DESLIGADO', N'FALECIDO')`)).recordset || []).length > 0;
    if (mudou) {
      await registrarAuditoriaNaTransacao(transacao, { tabela: "MembroReferencia", registroId: conjuge.membroId, acao: "Mudou estado civil (pelo falecimento do cônjuge)", usuarioId: quem,
        dadosAntes: { estadoCivil: "CASADO" }, dadosDepois: { estadoCivil: "VIUVO" } });
    }
    await registrarAuditoriaNaTransacao(transacao, { tabela: "Falecimentos", registroId: falecimentoId, acao: "Registrou o falecimento", usuarioId: quem,
      dadosDepois: { membroId, data: valido.data, statusAnterior: ficha.Status, via: visao.via || null, ...(mudou ? { conjugeViuvo: conjuge.membroId } : {}) } });
    return { ok: true, falecimentoId, viuvez: mudou ? conjuge : null };
  });
}

/** a ficha de quem faleceu (falecimento.montarFicha), com o registro e se tem a certidão; null: não existe ou não faleceu */
async function lerFichaGuardada(pool, visao, { membroId, hoje }) {
  const r = await pool.request().input("id", sql.Int, membroId).query(`
    SELECT m.Status, ${DIA("m.DataSaida")} AS DataSaida, ${DIA("a.ContaDe")} AS ContaDe FROM MembroReferencia m LEFT JOIN ApagamentoDoRol a ON a.MembroId = m.MembroId WHERE m.MembroId = @id;
    SELECT TOP 1 f.FalecimentoId, f.InformadoPor, ${diaBrasiliaSql("f.RegistradoEm")} AS RegistradoEm,
           (SELECT COUNT(*) FROM AnexosGenericos a WHERE a.Tabela = N'Falecimentos' AND a.RegistroId = f.FalecimentoId) AS Certidoes
      FROM Falecimentos f WHERE f.MembroId = @id ORDER BY f.FalecimentoId DESC;
    WITH Pares AS (SELECT v.MembroId AS Pai, v.MembroParenteId AS Filho FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId AND t.Codigo = N'PAI_FILHO')
    SELECT (SELECT COUNT(DISTINCT p.Filho) FROM Pares p WHERE p.Pai = @id) AS Filhos,
           (SELECT COUNT(DISTINCT n.Filho) FROM Pares p JOIN Pares n ON n.Pai = p.Filho WHERE p.Pai = @id) AS Netos;
    SELECT TOP 1 c.Nome, c.Sexo, c.EstadoCivil, cg.Nome AS Congregacao, e.Nome AS Extensao ${CONJUGE} ORDER BY v.VinculoId`);
  const [ficha, registro, familia, conjuge] = [0, 1, 2, 3].map((i) => ((r.recordsets || [])[i] || [])[0]);
  if (!ficha || ficha.Status !== "FALECIDO" || !ficha.DataSaida) return null;
  const fontes = await saidaRolDb.lerFontesDaCarta(pool, sql, membroId, hoje);
  const { eventos } = linhaDoTempo.montarLinhaDoTempo(await linhaDoTempo.lerFontes(pool, sql, membroId));
  return {
    ...regras.montarFicha({ fontes, eventos, data: ficha.DataSaida,
      familia: { filhos: familia.Filhos, netos: familia.Netos,
        conjuge: conjuge && noEscopoDaPessoa(visao, conjuge.Congregacao, conjuge.Extensao) ? { nome: conjuge.Nome, sexo: conjuge.Sexo || null, viuvo: conjuge.EstadoCivil === "VIUVO" } : null },
      registro: registro ? { informadoPor: registro.InformadoPor, registradoEm: registro.RegistradoEm } : null }),
    falecimentoId: registro ? registro.FalecimentoId : null, temCertidao: !!registro && registro.Certidoes > 0, hoje,
    inteiraAte: prazosDoApagamento(ficha.ContaDe || hoje).umAno   // a ficha antiga que a rotina ainda não viu começa a contar hoje
  };
}

module.exports = { lerPrevia, registrar, lerFichaGuardada };
