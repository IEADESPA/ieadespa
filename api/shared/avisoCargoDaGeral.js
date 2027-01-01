// shared/avisoCargoDaGeral.js — o aviso no sino quando OUTRA pessoa mexe no acesso de quem tem cargo da Geral (login novo, issue #120; decisões do
// responsável de 03/12/2026, no portão e na reconferência do login): a senha provisória (GestaoPinMembro), a troca do e-mail ou do celular (EdicaoFicha e
// GestaoPessoas) e a junção de fichas (FichasRepetidas). Quem recebe: o Presidente. Quando o alvo É o Presidente, ou não há Presidente vigente, o 1º
// vice-presidente em exercício (o de menor número), porque quem assumiu a conta do alvo também leria o aviso dele. O aviso leva nomes e matrículas, nunca o
// valor novo (a senha, o e-mail, o número). A referência é a linha da trilha do ato (cada ato é um aviso). Nunca derruba o ato: a falha fica no log (a
// trilha registra o ato de qualquer jeito).
const { sql } = require("./db");
const cargosDaGeral = require("./cargosDaGeral");
const { cadeiraComecou } = require("./dataBrasilia");

const CATEGORIA = "ADMINISTRACAO";
const VICES = "'VICE_PRESIDENTE_1','VICE_PRESIDENTE_2','VICE_PRESIDENTE_3','VICE_PRESIDENTE_4'";

async function destinatarios(pool, alvoMembroId) {
  const presidente = await require("./criseSegurancaDb").presidenteAtual(pool);
  if (presidente && Number(presidente.membroId) !== Number(alvoMembroId)) return [presidente.membroId];
  const daEstrutura = (await cargosDaGeral.ocupantes(() => pool.request(), { orgao: cargosDaGeral.DIRETORIA }))
    .filter((x) => /^VICE_/.test(x.cadeira) && x.membroId !== Number(alvoMembroId));
  const emOrgaos = (await pool.request().input("alvo", sql.Int, alvoMembroId).query(`SELECT TOP 1 a.MembroId, a.CargoOuFuncao FROM Assentos a
    JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE a.DataFim IS NULL AND ${cadeiraComecou("a")} AND a.CargoOuFuncao IN (${VICES}) AND m.Status = 'ATIVO' AND a.MembroId <> @alvo
    ORDER BY a.CargoOuFuncao`)).recordset[0];
  const vices = [...daEstrutura, ...(emOrgaos ? [{ membroId: emOrgaos.MembroId, cadeira: emOrgaos.CargoOuFuncao }] : [])].sort((a, b) => String(a.cadeira).localeCompare(String(b.cadeira)));
  return vices.length ? [vices[0].membroId] : [];
}

const agora = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

// `trilha` = { tabela, registroId, acao? }: a última linha da trilha do ato (a referência do aviso). Devolve quantos avisos saíram.
async function avisarAtoNaGeral(pool, { regraChave, titulo, mensagem, alvoMembroId, trilha, log }) {
  try {
    const quem = await destinatarios(pool, alvoMembroId);
    if (!quem.length) {
      log.error(`[ACESSO DA GERAL] ${titulo}: não há Presidente nem vice-presidente em exercício para avisar (a trilha registra o ato).`);
      return 0;
    }
    let ref = { tabela: "MembroReferencia", id: Number(alvoMembroId) };
    if (trilha) {
      const rq = pool.request().input("t", sql.NVarChar(50), trilha.tabela).input("m", sql.Int, trilha.registroId);
      if (trilha.acao) rq.input("a", sql.NVarChar(100), trilha.acao);
      const linha = (await rq.query(`SELECT TOP 1 AuditId FROM AuditLog WHERE Tabela = @t AND RegistroId = @m${trilha.acao ? " AND Acao = @a" : ""}
        ORDER BY AuditId DESC`)).recordset[0];
      if (linha) ref = { tabela: "AuditLog", id: linha.AuditId };
    }
    const notificacoes = require("./notificacoes");
    for (const destinatarioMembroId of quem) {
      await notificacoes.criarNotificacao(pool, { regraChave, destinatarioMembroId, categoria: CATEGORIA, titulo, mensagem,
        referenciaTabela: ref.tabela, referenciaId: ref.id });
    }
    return quem.length;
  } catch (e) {
    log.error(`[ACESSO DA GERAL] ${titulo}: o aviso não saiu:`, e && e.message);
    return 0;
  }
}

module.exports = { avisarAtoNaGeral, agora };
