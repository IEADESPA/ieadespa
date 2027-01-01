// shared/departamentoDaIdade.js (#244, 28/12/2026) — DE QUE DEPARTAMENTO É CADA PESSOA. A conta mora só aqui; usam: a rotina das 7h (api/EstruturaRotina), a
// sugestão do cadastro (api/ConferenciaCadastro) e o "Criar outro departamento" (shared/departamentosIgreja.js).
//
// A REGRA DELE (22/12/2026): Crianças até 11 anos; Mocidade de 12 a 30; Senhoras e Homens de 31 em diante; e quem casa antes sobe sozinho da Mocidade para as
// Senhoras ou os Homens. As idades moram em dbo.Departamentos (migração 233). Onde a resposta dele não diz, vale o mais simples:
//  - casou com 30 anos: também sobe (a Mocidade é de solteiro);
//  - viúvo, divorciado e união estável contam como quem já casou; sem o estado civil na ficha, conta como solteiro;
//  - sem a data de nascimento, ou de 31 em diante (ou casado) sem o sexo na ficha: fica onde está, até a secretaria completar;
//  - quem nasceu em 29/02 faz anos em 01/03 no ano comum. A idade é a do dia de Belém (`hoje`, shared/dataBrasilia.js), nunca a do relógio do servidor;
//  - ninguém desce: quem a secretaria pôs num departamento de idade maior fica nele até a idade chegar;
//  - secretaria (Missões, EBD...) não é por idade: quem está numa delas nunca muda sozinho.
// O departamento que a Geral cria tira a faixa dele dos outros: em duas faixas que se cruzam, vale o mais novo. O criado por engano, ao ser excluído, devolve
// cada pessoa ao departamento da idade dela de HOJE, pela mesma conta sem ele (30/12/2026); sem dados para dizer, ao de antes, pela trilha.
const { sql } = require("./db");
const { registrarAuditoriaEmLoteNaTransacao } = require("./auditoria");
const { fecharTransacao } = require("./transacao");
const { obterTrava } = require("./financeiroSeguro");

const TRAVA = "departamentos-da-igreja";   // criar, excluir, mudar o nome (Catálogos) e a rotina das 7h, um de cada vez
const PASSOU = "Passou de departamento pela idade";
const COM_CASAMENTO = 31;   // a idade em que se passa a Senhoras e Homens; quem já casou conta a partir dela
const ROL = "ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')";
const ANOS = "((CONVERT(INT, CONVERT(CHAR(8), @hoje, 112)) - CONVERT(INT, CONVERT(CHAR(8), m.DataNascimento, 112))) / 10000)";
// `m` é a pessoa (DataNascimento, Sexo, EstadoCivil); sai `i.Idade`, a idade para esta regra, e `r.DepartamentoId`, o departamento dela (vazio: sem dados para dizer).
// `novo` põe na conta um departamento que ainda não existe (@de, @ate, @sexo), com o número NOVO: é a conta de antes de criar. `sem` tira da conta o @sem: a de excluir.
const NOVO = 2147483647;
const regra = ({ novo = false, sem = false } = {}) => `CROSS APPLY (SELECT CASE WHEN ${ANOS} BETWEEN 12 AND ${COM_CASAMENTO - 1} AND ISNULL(NULLIF(m.EstadoCivil, N''), N'SOLTEIRO') <> N'SOLTEIRO' THEN ${COM_CASAMENTO} ELSE ${ANOS} END AS Idade) i
  OUTER APPLY (SELECT TOP 1 f.DepartamentoId FROM (
      SELECT DepartamentoId, IdadeDe, IdadeAte, Sexo FROM Departamentos WHERE Ativo = 1 AND Tipo = N'DEPARTAMENTO' AND IdadeDe IS NOT NULL${sem ? " AND DepartamentoId <> @sem" : ""}
      ${novo ? `UNION ALL SELECT ${NOVO}, @de, @ate, @sexo` : ""}) f
    WHERE i.Idade BETWEEN f.IdadeDe AND ISNULL(f.IdadeAte, 255) AND (f.Sexo IS NULL OR f.Sexo = m.Sexo) ORDER BY f.DepartamentoId DESC) r`;
// quem muda: o departamento da idade é outro, e o de agora está vazio ou começa numa idade que a pessoa já tem (senão, foi a secretaria que pôs adiante)
const MUDA = `${ROL} AND r.DepartamentoId <> ISNULL(m.DepartamentoId, 0) AND (m.DepartamentoId IS NULL OR atual.IdadeDe <= i.Idade)`;
const DE_QUEM_MUDA = (como) => `FROM MembroReferencia m LEFT JOIN Departamentos atual ON atual.DepartamentoId = m.DepartamentoId ${regra(como)} WHERE ${MUDA}`;
// todos os que estão no @sem na ficha (também quem saiu do rol) e para onde voltam: VOLTA_PARA, vazio = sem departamento
const VOLTA_PARA = "COALESCE(r.DepartamentoId, antes.DepartamentoId)";
const DE_QUEM_VOLTA = `FROM MembroReferencia m ${regra({ sem: true })}
  OUTER APPLY (SELECT TOP 1 TRY_CONVERT(INT, JSON_VALUE(a.DadosAntes, '$.departamentoId')) AS DepartamentoId FROM AuditLog a WHERE a.Tabela = N'MembroReferencia' AND a.RegistroId = m.MembroId
    AND a.Acao = N'${PASSOU}' AND TRY_CONVERT(INT, JSON_VALUE(a.DadosDepois, '$.departamentoId')) = @sem ORDER BY a.AuditId DESC) t
  LEFT JOIN Departamentos antes ON antes.DepartamentoId = t.DepartamentoId AND antes.Ativo = 1 AND antes.DepartamentoId <> @sem WHERE m.DepartamentoId = @sem`;

/** o departamento de quem ainda não tem ficha (o cadastro): { departamentoId, idade } ou null. A idade é a de verdade, para o "pela idade (14 anos)" */
async function sugerir(pool, { nascimento, sexo, estadoCivil }, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).input("n", sql.Date, nascimento).input("s", sql.NVarChar(1), sexo || null).input("e", sql.NVarChar(20), estadoCivil || null)
    .query(`SELECT r.DepartamentoId, ${ANOS} AS Anos FROM (SELECT @n AS DataNascimento, @s AS Sexo, @e AS EstadoCivil) m ${regra()}`);
  const x = r.recordset[0];
  return x && x.DepartamentoId ? { departamentoId: Number(x.DepartamentoId), idade: Number(x.Anos) } : null;
}

/** quantas pessoas iriam para o departamento que ainda não existe, por departamento de agora: [{ departamentoId (null = sem departamento), pessoas }] */
async function quemIria(pedir, { de, ate, sexo }, hoje) {
  const r = await pedir().input("hoje", sql.Date, hoje).input("de", sql.TinyInt, de).input("ate", sql.TinyInt, ate).input("sexo", sql.NChar(1), sexo)
    .query(`SELECT m.DepartamentoId, COUNT(*) AS N ${DE_QUEM_MUDA({ novo: true })} AND r.DepartamentoId = ${NOVO} GROUP BY m.DepartamentoId`);
  return r.recordset.map((x) => ({ departamentoId: Number(x.DepartamentoId) || null, pessoas: Number(x.N) }));
}

/** passa as pessoas, na transação de quem chama, cada uma na trilha. `soPara`: só as que vão para aquele departamento. Devolve quantas (até LOTE) */
const LOTE = 500;
async function passarNaTransacao(t, hoje, { soPara = null, por = null } = {}) {
  await new sql.Request(t).query("SET XACT_ABORT ON");
  const mudou = (await new sql.Request(t).input("hoje", sql.Date, hoje).input("so", sql.Int, soPara).query(`UPDATE TOP (${LOTE}) m SET DepartamentoId = r.DepartamentoId
    OUTPUT inserted.MembroId, deleted.DepartamentoId AS Antes, inserted.DepartamentoId AS Depois ${DE_QUEM_MUDA()} AND (@so IS NULL OR r.DepartamentoId = @so)`)).recordset;
  await registrarAuditoriaEmLoteNaTransacao(t, "MembroReferencia", mudou.map((x) => ({ registroId: x.MembroId, acao: PASSOU, usuarioId: por,
    dadosAntes: { departamentoId: x.Antes }, dadosDepois: { departamentoId: x.Depois } })));
  return mudou.length;
}

/** excluir o departamento `sem`: para onde vai cada pessoa dele, [{ departamentoId (null = sem departamento), pessoas }] */
async function paraOndeVoltam(pedir, sem, hoje) {
  const r = await pedir().input("hoje", sql.Date, hoje).input("sem", sql.Int, sem).query(`SELECT ${VOLTA_PARA} AS DepartamentoId, COUNT(*) AS N ${DE_QUEM_VOLTA} GROUP BY ${VOLTA_PARA}`);
  return r.recordset.map((x) => ({ departamentoId: Number(x.DepartamentoId) || null, pessoas: Number(x.N) }));
}
/** e a volta, na transação de quem exclui, cada uma na trilha. Devolve quantas */
async function voltarNaTransacao(t, sem, hoje, por) {
  let voltaram = 0, n = LOTE;
  while (n === LOTE) {
    const foi = (await new sql.Request(t).input("hoje", sql.Date, hoje).input("sem", sql.Int, sem).query(`UPDATE TOP (${LOTE}) m SET DepartamentoId = ${VOLTA_PARA}
      OUTPUT inserted.MembroId, inserted.DepartamentoId AS Depois ${DE_QUEM_VOLTA}`)).recordset;
    await registrarAuditoriaEmLoteNaTransacao(t, "MembroReferencia", foi.map((x) => ({ registroId: x.MembroId, acao: "Voltou ao departamento da idade: o criado foi excluído", usuarioId: por,
      dadosAntes: { departamentoId: sem }, dadosDepois: { departamentoId: x.Depois } })));
    n = foi.length; voltaram += n;
  }
  return voltaram;
}

/** a rotina de todo dia: { passaram }. Em lotes, cada um na sua transação. Num banco sem a 233 (os roteiros antigos), ninguém */
async function passarPelaIdade(pool, hoje) {
  let passaram = 0, n = LOTE;
  if (!(await pool.request().query("SELECT COL_LENGTH(N'dbo.Departamentos', N'IdadeDe') AS Tem")).recordset[0].Tem) return { passaram };
  while (n === LOTE) {
    const t = new sql.Transaction(pool);
    await t.begin();
    let ok = false;
    try {
      if (!(await obterTrava(() => new sql.Request(t), TRAVA))) throw new Error("os departamentos estão sendo mudados agora");
      n = await passarNaTransacao(t, hoje); ok = true;
    } finally { await fecharTransacao(t, ok); }
    passaram += n;
  }
  return { passaram };
}

module.exports = { LOTE, TRAVA, sugerir, quemIria, passarNaTransacao, paraOndeVoltam, voltarNaTransacao, passarPelaIdade };
