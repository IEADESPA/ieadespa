// shared/acessoEmailDb.js — o acesso por e-mail no banco (issue #356): quem pode receber, o pedido, a fila e o botão. As regras puras em shared/acessoEmail.js;
// as rotas: AcessoPorEmail (a secretaria pede), AuthAcesso (o botão aberto), AuthCriarSenha (a senha criada) e ComunicacaoFila (a rodada da fila).
//
// A FILA: o pedido grava a linha PENDENTE e manda na hora o que couber no limite do serviço; o resto sai pela rotina dos comunicados, a cada 15 minutos. O
// número do botão só é sorteado na vez do envio: a fila não guarda nada que abra a conta de alguém.
// O REENVIO: o botão que a pessoa já tem vale até o novo sair; só aí é cancelado (`saiuOnovo`). Uma pessoa pode ter várias linhas com número, e uma só na fila.
// A ORDEM DAS TRAVAS é sempre SenhasPessoa e depois AcessosPorEmail (aqui, em senhaPessoa.gravarSenha e no uso do botão), e quem grava nas linhas de uma pessoa
// chega a elas pelo índice (A.SO_DA_PESSOA): sem impasse, nem da mesma pessoa consigo, nem entre pessoas diferentes. A fila, que olha a tabela toda, pula as
// linhas travadas (READPAST): a rodada seguinte as pega.
const { sql } = require("./db");
const nivelDoCargo = require("./nivelDoCargo");
const { noEscopoDaPessoa } = require("./escopoRotas");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoria, registrarAuditoriaEmLoteNaTransacao } = require("./auditoria");
const { avisarAtoNaGeral, agora } = require("./avisoCargoDaGeral");
const { enviarEmailComunicado } = require("./notificacaoEmail");
const { hojeBrasilia } = require("./dataBrasilia");
const { lerPrazoDias } = require("./canaisDb");
const { lerMatriculas } = require("./excluirFicha");
const marca = require("./comunicacaoFilaMarca");
const { criarNotificacao } = require("./notificacoes");
const A = require("./acessoEmail");

const FILA = "acessos";                       // o nome da marca desta fila no Storage (shared/comunicacaoFilaMarca.js)
const TRAVA = "acesso-email";
const PRESO_MINUTOS = 30;
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const DOS_IDS = "(SELECT CAST(value AS INT) FROM OPENJSON(@ids))";
const FORA = "Fora do seu escopo de atuação.";
const OCUPADO = "Outro envio está em andamento. Espere um instante e tente de novo.";
const IMPEDE = Object.freeze({
  propria: "o seu próprio acesso quem envia é outra pessoa da secretaria",
  nivel: "tem cargo: quem envia é a secretaria do nível de cima",
  situacao: "não está ativa no rol",
  temSenha: "já tem senha; se esqueceu, use \"Esqueci a senha\"",
  semEmail: "não tem e-mail na ficha",
  agora: "o acesso acabou de ser pedido; espere um minuto",
  mudou: "a ficha mudou agora mesmo; confira e tente de novo"
});

// ---------- quem pode receber ----------
// Quem não existe e quem está fora do escopo saem juntos em `naoAchadas`: a resposta não diz quem tem cadastro.
async function classificar(pool, visao, ids) {
  const linhas = (await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("hoje", sql.Date, hojeBrasilia()).query(`
    SELECT m.MembroId, m.Nome, m.Status, m.Email, c.Nome AS Congregacao, e.Nome AS Extensao,
      CASE WHEN ${A.TEM_SENHA()} THEN 1 ELSE 0 END AS TemSenha, CASE WHEN ${A.TEM_EMAIL()} THEN 1 ELSE 0 END AS TemEmail, ${A.ESTADO()} AS Estado, ${A.DIA_DO_ENVIO} AS Em,
      CASE WHEN EXISTS (SELECT 1 FROM Lideranca l WHERE l.MembroId = m.MembroId)
        OR EXISTS (SELECT 1 FROM EstruturaMandatos em WHERE em.MembroId = m.MembroId AND em.EncerradoEm IS NULL AND em.Fim >= @hoje) THEN 1 ELSE 0 END AS TemCargo
    FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    ${A.ULTIMO_ACESSO()} WHERE m.MembroId IN ${DOS_IDS} ORDER BY m.Nome, m.MembroId`)).recordset
    .filter((m) => noEscopoDaPessoa(visao, m.Congregacao, m.Extensao || null));
  const pessoas = [];
  for (const m of linhas) {
    let impede = null, cargoDaGeral = false;
    if (Number(m.MembroId) === Number(visao.membroId)) impede = IMPEDE.propria;
    else if (m.TemCargo) {
      const cargos = await nivelDoCargo.todosOsCargos(pool, sql, m.MembroId);
      cargoDaGeral = nivelDoCargo.temCargoDaGeral(cargos);
      if (!(await nivelDoCargo.alcancaNivelDeCima(pool, visao, cargos))) impede = IMPEDE.nivel;
    }
    if (!impede) impede = m.Status !== "ATIVO" ? IMPEDE.situacao : m.TemSenha ? IMPEDE.temSenha : !m.TemEmail ? IMPEDE.semEmail : null;
    pessoas.push({ membroId: m.MembroId, nome: m.Nome, congregacao: m.Congregacao || null, email: A.emailCurto(m.Email), acesso: { estado: m.Estado, em: m.Em || null },
      impede, soFaltaEmail: impede === IMPEDE.semEmail, temCargo: !!m.TemCargo, cargoDaGeral });
  }
  return { pessoas, naoAchadas: ids.filter((id) => !pessoas.some((p) => p.membroId === id)) };
}
const paraTela = ({ temCargo, cargoDaGeral, ...p }) => p;

async function formulario(pool, visao, idsPedidos) {
  const ids = lerMatriculas(idsPedidos);
  if (!ids) return recusa(400, "Escolha as pessoas de novo.");
  const { pessoas, naoAchadas } = await classificar(pool, visao, ids);
  if (!pessoas.length) return recusa(403, FORA);
  return { sucesso: true, pessoas: pessoas.map(paraTela), naoAchadas };
}

// ---------- o pedido ----------
const NA_FILA = "N'PENDENTE', N'ENVIANDO'";
const DE_AGORA = "CriadoEm >= DATEADD(MINUTE, -1, SYSUTCDATETIME())";
const PODE_RECEBER = `m.Status = 'ATIVO' AND ${A.TEM_EMAIL()} AND NOT ${A.TEM_SENHA()}`;

/** `confirmado()`: a confirmação recente de quem pede (428), só quando alguém da lista tem cargo; false = a resposta já foi dada. */
async function pedir(pool, visao, corpo, { confirmado, log, deps = {} }) {
  const ids = lerMatriculas(corpo.matriculas);
  if (!ids) return recusa(400, `Escolha de 1 a ${A.MAXIMO} pessoas.`);
  const { pessoas, naoAchadas } = await classificar(pool, visao, ids);
  if (!pessoas.length) return recusa(403, FORA);
  const podem = pessoas.filter((p) => !p.impede);
  if (podem.some((p) => p.temCargo) && !confirmado()) return null;

  let novos = [];
  if (podem.length) {
    novos = await emTransacao(pool, async ({ rq, transacao, desistir }) => {
      if (!(await obterTrava(rq, TRAVA, 5000))) { await desistir(); return null; }
      const lista = JSON.stringify(podem.map((p) => p.membroId));
      const com = () => rq().input("ids", sql.NVarChar(sql.MAX), lista).input("por", sql.Int, visao.membroId);
      await com().query(`SELECT COUNT(*) AS n FROM SenhasPessoa WITH (UPDLOCK, HOLDLOCK) WHERE MembroId IN ${DOS_IDS}`);
      // o clique duplo não manda dois e-mails: o pedido de menos de um minuto que ainda pode sair (ou já saiu) fica; o que falhou é pedido de novo na hora
      // o de antes que ainda esperava na fila dá lugar ao novo; o interrompido no meio do envio fica como "não saiu" (o e-mail pode estar com a pessoa)
      await com().query(`UPDATE a SET Situacao = CASE WHEN a.TokenHash IS NULL THEN N'CANCELADO' ELSE N'FALHOU' END 
        FROM (SELECT DISTINCT CAST(value AS INT) AS MembroId FROM OPENJSON(@ids)) i JOIN AcessosPorEmail a ${A.SO_DA_PESSOA} ON a.MembroId = i.MembroId
        WHERE a.Situacao IN (${NA_FILA}) AND NOT (a.${DE_AGORA}) OPTION (LOOP JOIN, FORCE ORDER)`);
      const feitos = (await com().query(`INSERT INTO AcessosPorEmail (MembroId, EnviadoPor) OUTPUT INSERTED.MembroId
        SELECT m.MembroId, @por FROM MembroReferencia m WHERE m.MembroId IN ${DOS_IDS} AND ${PODE_RECEBER}
          AND NOT EXISTS (SELECT 1 FROM AcessosPorEmail x WHERE x.MembroId = m.MembroId AND (x.Situacao IN (${NA_FILA}) OR (x.Situacao = N'ENVIADO' AND x.${DE_AGORA})))`)).recordset.map((l) => l.MembroId);
      await registrarAuditoriaEmLoteNaTransacao(transacao, "SenhasPessoa", feitos.map((id) => ({ registroId: id, acao: "ACESSO_POR_EMAIL_PEDIDO", usuarioId: visao.membroId,
        dadosAntes: null, dadosDepois: { validadeDias: A.VALIDADE_DIAS } })));
      return feitos;
    });
    if (!novos) return recusa(409, OCUPADO);
    // já, e não só no fim: se este pedido cair daqui em diante, a rotina sabe que há gente na fila
    if (novos.length) await regravarMarca(pool);
  }
  // cargo da Geral: o aviso ao Presidente no sino, como na senha provisória (a regra é a mesma, migração 503)
  for (const p of podem.filter((x) => x.cargoDaGeral && novos.includes(x.membroId))) {
    await avisarAtoNaGeral(pool, { regraChave: "SENHA_PROVISORIA_NA_GERAL", alvoMembroId: p.membroId, log, titulo: "Acesso enviado a um cargo da Geral",
      trilha: { tabela: "SenhasPessoa", registroId: p.membroId, acao: "ACESSO_POR_EMAIL_PEDIDO" },
      mensagem: `${visao.nome || "A Secretaria Geral"} (matrícula ${visao.membroId}) enviou por e-mail o acesso ao sistema para ${p.nome} (matrícula ${p.membroId}), que tem cargo da Geral, em ${agora()}. Se não foi combinado, procure a Secretaria Geral.` });
  }
  let r = { enviados: [], falharam: [], deixaram: [] };
  if (novos.length) {
    // o pedido está gravado: o erro no envio não o perde (a rotina continua de onde parou)
    try { r = await mandar(pool, { ids: novos, deps }); } catch (e) { console.error("[ACESSO POR E-MAIL] o envio na hora do pedido:", (e && (e.code || e.name)) || "erro"); }
  }

  const aqui = (lista) => podem.filter((p) => lista.includes(p.membroId)).map(paraTela);
  const deFora = (lista, impede) => aqui(lista).map((p) => ({ ...p, impede }));
  const repetidos = podem.map((p) => p.membroId).filter((id) => !novos.includes(id));
  const vivos = repetidos.length ? await comPedidoVivo(pool, repetidos) : [];
  return { sucesso: true, enviados: aqui(r.enviados), naoSairam: aqui(r.falharam),
    naFila: aqui(novos.filter((id) => ![...r.enviados, ...r.falharam, ...r.deixaram].includes(id))),
    ficam: [...pessoas.filter((p) => p.impede).map(paraTela), ...deFora(vivos, IMPEDE.agora), ...deFora([...repetidos.filter((id) => !vivos.includes(id)), ...r.deixaram], IMPEDE.mudou)],
    naoAchadas, ate: hojeBrasilia(new Date(Date.now() + A.VALIDADE_DIAS * 86400000)) };
}
async function comPedidoVivo(pool, ids) {
  return (await pool.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .query(`SELECT DISTINCT MembroId FROM AcessosPorEmail WHERE MembroId IN ${DOS_IDS} AND (Situacao IN (${NA_FILA}) OR (Situacao = N'ENVIADO' AND ${DE_AGORA}))`)).recordset.map((l) => l.MembroId);
}

// ---------- a fila ----------
// Quantos cabem agora: o limite do minuto e o da hora dos acessos, dentro do teto por hora dos comunicados (a parte do "Esqueci a senha" fica fora dele).
const NA_HORA = "DATEADD(MINUTE, -60, SYSUTCDATETIME())";
async function cabem(rq, porHoraDeTodos) {
  const n = (await rq().query(`SELECT
    (SELECT COUNT(*) FROM AcessosPorEmail WHERE EnviadoEm >= DATEADD(MINUTE, -1, SYSUTCDATETIME())) AS noMinuto,
    (SELECT COUNT(*) FROM AcessosPorEmail WHERE EnviadoEm >= ${NA_HORA}) AS naHora,
    (SELECT COUNT(*) FROM ComunicacaoEntregas WHERE Canal = 'EMAIL' AND Situacao IN ('ACEITO', 'ENVIANDO') AND AtualizadoEm >= ${NA_HORA})
      + (SELECT COUNT(*) FROM Notificacoes WHERE EnviadaEmail = 1 AND EnviadaEmailEm >= ${NA_HORA}) AS dosOutros`)).recordset[0];
  return Math.max(0, Math.min(A.POR_MINUTO - n.noMinuto, A.POR_HORA - n.naHora, porHoraDeTodos - n.naHora - n.dosOutros));
}

// O que não saiu depois que a tela do pedido fechou (a rodada da fila e o envio interrompido): quem pediu recebe um aviso no sino, um por rodada, com
// quantas pessoas são e sem o nome delas: na espera a pessoa pode ter mudado de congregação, e quem pediu, de cargo. Quem são está no filtro, pelo alcance de
// hoje. Nunca derruba a rodada: a lista de Pessoas ("Acesso: Não saiu") mostra de qualquer jeito.
async function avisarQuemPediu(pool, linhas) {
  const porQuem = new Map();
  for (const l of linhas) porQuem.set(l.EnviadoPor, [...(porQuem.get(l.EnviadoPor) || []), l]);
  for (const [quem, dele] of porQuem) {
    try {
      const uma = dele.length === 1;
      await criarNotificacao(pool, { regraChave: "ACESSO_EMAIL_NAO_SAIU", destinatarioMembroId: quem, categoria: "ADMINISTRACAO",
        titulo: uma ? "O e-mail do acesso não saiu" : `O e-mail do acesso não saiu para ${dele.length} pessoas`,
        mensagem: `O e-mail com o acesso que você pediu não saiu para ${uma ? "1 pessoa" : `${dele.length} pessoas`}. Em Pessoas, o filtro "Acesso: Não saiu" mostra ${uma ? "quem é" : "quem são"}. Confira o e-mail na ficha e envie de novo.`,
        referenciaTabela: "AcessosPorEmail", referenciaId: Math.max(...dele.map((l) => l.AcessoId)) });
    } catch (e) {
      console.error("[ACESSO POR E-MAIL] o aviso a quem pediu não saiu:", (e && (e.code || e.name)) || "erro");
    }
  }
}

/** Manda o que couber agora: os de `ids` (quem acabou de pedir) ou os mais antigos da fila. Devolve as matrículas por resultado; quem não aparece continua na fila. */
async function mandar(pool, { ids = null, deps = {}, orcamentoMs = 20000 } = {}) {
  const inicio = Date.now();
  const enviar = deps.enviarEmail || enviarEmailComunicado;
  const r = { enviados: [], falharam: [], deixaram: [] };
  const porHoraDeTodos = await lerPrazoDias(pool, "COMUNICACAO_EMAILS_POR_HORA", 60);
  const semTela = [];   // o que não saiu sem ninguém com a tela do pedido aberta
  const lote = await emTransacao(pool, async ({ rq, desistir }) => {
    if (!(await obterTrava(rq, TRAVA, 5000))) { await desistir(); return []; }
    // a função que caiu no meio. Sem número sorteado, o e-mail nem foi tentado: volta à fila. Com número, pode ter saído ou não: não se manda em dobro, a tela
    // diz "não saiu" e oferece mandar de novo
    const presos = (await rq().input("min", sql.Int, PRESO_MINUTOS).query(`UPDATE AcessosPorEmail WITH (READPAST) SET Situacao = CASE WHEN TokenHash IS NULL THEN N'PENDENTE' ELSE N'FALHOU' END,
        EnviadoEm = CASE WHEN TokenHash IS NULL THEN NULL ELSE EnviadoEm END
      OUTPUT INSERTED.AcessoId, INSERTED.MembroId, INSERTED.EnviadoPor, INSERTED.Situacao WHERE Situacao = N'ENVIANDO' AND EnviadoEm < DATEADD(MINUTE, -@min, SYSUTCDATETIME())`)).recordset;
    semTela.push(...presos.filter((l) => l.Situacao === "FALHOU"));
    const n = await cabem(rq, porHoraDeTodos);
    if (!n) return [];
    return (await rq().input("n", sql.Int, n).input("ids", sql.NVarChar(sql.MAX), ids ? JSON.stringify(ids) : null).query(`
      UPDATE a SET Situacao = N'ENVIANDO', EnviadoEm = SYSUTCDATETIME() OUTPUT INSERTED.AcessoId, INSERTED.MembroId, INSERTED.EnviadoPor
      FROM AcessosPorEmail a WITH (READPAST) JOIN (SELECT TOP (@n) AcessoId FROM AcessosPorEmail WITH (READPAST, UPDLOCK) WHERE Situacao = N'PENDENTE' AND (@ids IS NULL OR MembroId IN ${DOS_IDS}) ORDER BY AcessoId) f
        ON f.AcessoId = a.AcessoId`)).recordset.sort((x, y) => x.AcessoId - y.AcessoId);
  });
  const deste = (x) => pool.request().input("a", sql.Int, x.AcessoId);
  for (let i = 0; i < lote.length; i++) {
    const x = lote[i];
    if (Date.now() - inicio > orcamentoMs) { await devolver(pool, lote.slice(i)); break; }
    // a hora do envio: o número sorteado agora, e a pessoa conferida de novo (quem criou a senha ou saiu do rol na espera não recebe)
    const token = A.gerarToken();
    const p = (await deste(x).input("h", sql.Char(64), A.hashDoToken(token)).input("dias", sql.Int, A.VALIDADE_DIAS).query(`
      UPDATE a SET TokenHash = @h, EmailHash = ${A.HASH_DO_EMAIL()}, ExpiraEm = DATEADD(DAY, @dias, SYSUTCDATETIME())
      OUTPUT m.MembroId, m.Nome, m.Email, INSERTED.ExpiraEm
      FROM AcessosPorEmail a JOIN MembroReferencia m ON m.MembroId = a.MembroId
      WHERE a.AcessoId = @a AND a.Situacao = N'ENVIANDO' AND ${PODE_RECEBER}`)).recordset[0];
    if (!p) {
      await deste(x).query("UPDATE AcessosPorEmail SET Situacao = N'CANCELADO', TokenHash = NULL, EnviadoEm = NULL WHERE AcessoId = @a AND Situacao = N'ENVIANDO'");
      r.deixaram.push(x.MembroId);
      continue;
    }
    let saiu;
    try { saiu = await enviar({ email: String(p.Email).trim(), ...A.montarEmail({ nome: p.Nome, matricula: p.MembroId, token, ate: p.ExpiraEm }) }); } catch (e) { saiu = { ok: false }; }
    if (saiu && saiu.limite) { await devolver(pool, lote.slice(i)); break; }
    const ok = !!(saiu && saiu.ok);
    if (ok) {
      await saiuOnovo(pool, x);
      r.enviados.push(x.MembroId);
    } else {
      await deste(x).query("UPDATE AcessosPorEmail SET Situacao = N'FALHOU' WHERE AcessoId = @a AND Situacao = N'ENVIANDO'");
      r.falharam.push(x.MembroId);
      if (!ids) semTela.push(x);
      await registrarAuditoria({ tabela: "SenhasPessoa", registroId: x.MembroId, acao: "E-mail do acesso não saiu", usuarioId: x.EnviadoPor });
    }
  }
  if (semTela.length) await avisarQuemPediu(pool, semTela);
  await regravarMarca(pool);
  return r;
}
// O e-mail novo saiu: só agora o botão dos envios anteriores deixa de valer. Só o que ainda está ENVIANDO vira ENVIADO: a pessoa pode ter criado a senha antes desta
// linha, e aí tudo dela já está gasto ou cancelado.
async function saiuOnovo(pool, { AcessoId, MembroId }) {
  await emTransacao(pool, async ({ rq }) => {
    await travarSenha(rq, MembroId);
    await rq().input("a", sql.Int, AcessoId).input("m", sql.Int, MembroId).query(`UPDATE a SET Situacao = CASE WHEN a.AcessoId = @a THEN N'ENVIADO' ELSE N'CANCELADO' END,
        TokenHash = CASE WHEN a.AcessoId = @a THEN a.TokenHash END
      FROM AcessosPorEmail a ${A.SO_DA_PESSOA} WHERE a.MembroId = @m AND ((a.AcessoId = @a AND a.Situacao = N'ENVIANDO') OR (a.AcessoId < @a AND a.Situacao IN (N'ENVIADO', N'FALHOU')))`);
  });
}
// a linha da senha da pessoa (ou o lugar dela), travada até o fim da transação: o primeiro passo de tudo o que mexe nas linhas dela
const travarSenha = (rq, membroId) => rq().input("m", sql.Int, membroId).query("SELECT COUNT(*) AS n FROM SenhasPessoa WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m");

// o que não foi tentado (ou o serviço recusou por excesso) volta à fila, sem número valendo e sem contar no limite
async function devolver(pool, linhas) {
  await pool.request().input("lista", sql.NVarChar(sql.MAX), JSON.stringify(linhas.map((l) => l.AcessoId))).query(`UPDATE AcessosPorEmail
    SET Situacao = N'PENDENTE', TokenHash = NULL, EmailHash = NULL, ExpiraEm = NULL, EnviadoEm = NULL
    WHERE AcessoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@lista)) AND Situacao = N'ENVIANDO'`);
}
// "há alguém esperando?" fora do banco: a rotina de 15 minutos não acorda o banco à toa (shared/comunicacaoFilaMarca.js)
async function regravarMarca(pool) {
  try {
    const f = (await pool.request().query(`SELECT (SELECT COUNT(*) FROM AcessosPorEmail WHERE Situacao IN (N'PENDENTE', N'ENVIANDO')) AS n,
      (SELECT ISNULL(MAX(AcessoId), 0) FROM AcessosPorEmail) AS seq`)).recordset[0];
    await marca.gravar(f.n, f.seq, { fila: FILA });
  } catch (e) { await marca.gravar(null, 0, { fila: FILA }); }
}

// ---------- o botão ----------
// Vale enquanto: o número confere, não venceu, o e-mail da ficha é o mesmo do envio, a pessoa está ativa no rol e ainda não tem senha.
// FALHOU também: o serviço pode ter mandado o e-mail e a resposta não ter voltado.
const VALE = `a.TokenHash = @h AND a.Situacao IN (N'ENVIANDO', N'ENVIADO', N'FALHOU') AND a.ExpiraEm > SYSUTCDATETIME() AND a.EmailHash = ${A.HASH_DO_EMAIL()} AND ${PODE_RECEBER}`;
/** De quem é o botão ({ membroId, nome }), sem gastar. null = não vale, por qualquer motivo. */
async function lerBotao(pool, token) {
  if (!A.tokenBemFeito(token)) return null;
  const l = (await pool.request().input("h", sql.Char(64), A.hashDoToken(token))
    .query(`SELECT m.MembroId, m.Nome FROM AcessosPorEmail a JOIN MembroReferencia m ON m.MembroId = a.MembroId WHERE ${VALE}`)).recordset[0];
  return l ? { membroId: l.MembroId, nome: l.Nome } : null;
}
/** Gasta o botão, uma vez só, dentro da transação que grava a senha. false = não vale mais (outro pedido chegou antes). */
async function gastarBotao(rq, token, membroId) {
  await travarSenha(rq, membroId);
  const l = await rq().input("h", sql.Char(64), A.hashDoToken(token)).input("m", sql.Int, membroId).query(`
    UPDATE a SET Situacao = N'USADO', UsadoEm = SYSUTCDATETIME(), TokenHash = NULL OUTPUT INSERTED.AcessoId
    FROM AcessosPorEmail a ${A.SO_DA_PESSOA} JOIN MembroReferencia m ON m.MembroId = a.MembroId WHERE a.MembroId = @m AND ${VALE}`);
  return l.recordset.length === 1;
}

module.exports = { FILA, FORA, IMPEDE, classificar, formulario, pedir, mandar, lerBotao, gastarBotao };
