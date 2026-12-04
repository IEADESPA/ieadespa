// GestaoLideranca
// Conceder liderança é o que dá acesso de login à Secretaria (ver
// api/shared/auth.js) — por isso exige a permissão "permissoes" E o nível GERAL
// (papel GLOBAL com escopo de todas as congregações): quem concede cargo e escopo
// decide quem vê o quê em toda a igreja, então não pode ser um papel local (um
// "permissoes" local concederia a si mesmo ou a um aliado o papel de Presidente).
// GET    /api/lideranca            -> lista todos os líderes
// POST   /api/lideranca            -> body: { membroId, papelId, escopoTipo, escopoId, duracaoMeses? } -> concede/atualiza acesso
// POST   /api/lideranca/lote       -> body: { membroIds[], papelId, escopoTipo, escopoId?, duracaoMeses? } -> concede em massa
// Login novo (issue #120, 03/12/2026): dar o cargo não cria nem troca senha. Cada pessoa entra com a SUA senha (shared/senhaPessoa.js); quem ainda não tem
// recebe a senha provisória da secretaria (GestaoPinMembro). A coluna Lideranca.SenhaHash fica só com o que já existia (a passagem das pessoas de antes).
// Decisão do Presidente de 04/12/2026: quando a pessoa RECEBE um cargo — o 1º cargo, ou o cargo que SOBE de nível (o nível é o maior entre o alcance e o
// nível do papel, a régua do nível de cima: shared/nivelDoCargo.js) —, a senha, a provisória, o PIN, a senha velha do cargo e os aparelhos lembrados de antes
// deixam de valer e as sessões caem, e vai um link para o e-mail da ficha, onde ela cria a senha (shared/cargoRecebido.js); sem e-mail, a provisória do
// nível de cima. O cargo que muda sem subir (outra congregação, um nível abaixo) e o mandato renovado não mexem no acesso. Tirar o cargo cancela o link.
// DELETE /api/lideranca/{membroId} -> remove liderança (e o acesso de login) daquele membro
// POST   /api/lideranca/{membroId} -> body: { acao: "DERRUBAR_ACESSOS" } -> encerra agora todas as sessões abertas da pessoa (v7.6)
//
// "Papel" (Papeis) é quem carrega as Permissões de verdade (Papeis.Permissoes,
// chaves separadas por vírgula). "Tipo"/"Escopo" (colunas antigas da tabela)
// não são mais usadas — ver migração 003 (Lideranca.Tipo/Escopo viraram opcionais).
//
// duracaoMeses (opcional, mesmo padrão de api/GestaoAssentos): quando
// informado, calcula Lideranca.AtivoAte = hoje + N meses — mandato com prazo
// automático (ex: 1 ano), sem depender de alguém lembrar de tirar o acesso
// manualmente. AtivoAte já existia desde a migração 001 e já é checado no
// login (LoginSecretaria) e na composição da CLI (shared/universo.js) — até
// agora só era setado pelo fluxo de Medida Cautelar (v2.6); aqui passa a
// representar fim de mandato normal também. Se duracaoMeses não vier, não
// mexe em AtivoAte (não pode sobrescrever sem querer uma suspensão em
// andamento só porque a pessoa teve outro dado atualizado).
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const trilhas = require("../shared/trilhas");
const canaisDb = require("../shared/canaisDb");
const funcoesMenoresDb = require("../shared/funcoesMenoresDb");
const { exigirGeral } = require("../shared/escopoRotas");
const { comConflito, violouUnicidade } = require("../shared/violacaoUnica");
const distritosDb = require("../shared/distritosDb");
const nivelDoCargo = require("../shared/nivelDoCargo");
const cargoRecebido = require("../shared/cargoRecebido");
const links = require("../shared/linkCriarSenha");

// v7.3 — quem sai da liderança de uma congregação/Área/departamento obriga a troca de senha dos canais
// oficiais dele (Regimento Art. 160, §4º, I). Falha aqui nunca derruba a operação de liderança: a próxima
// leitura do painel de canais e a rodada diária de avisos repetem a conferência.
async function conferirSucessaoDeCanais(pool, usuarioId) {
  try { await canaisDb.sincronizarSucessoes(pool, { por: usuarioId }); }
  catch (e) { console.error("[GestaoLideranca] sucessão de canais:", e.message); }
}

// Níveis da Governança Escalonada aceitos como escopo de acesso.
const MAX_LOTE = 200;
const ESCOPO_TIPOS_VALIDOS = ["GLOBAL", "EXTENSAO", "CONGREGACAO", "AREA", "REGIAO", "QUADRANTE", "DISTRITO", "DEPARTAMENTO"];

// Largura de cada escopo, na mesma régua de auth.RANKING_NIVEL (EXTENSAO fica abaixo da congregação). DEPARTAMENTO é à parte: vale para o campo todo, restrito pelo departamento.
const LARGURA_ESCOPO = { EXTENSAO: 0, CONGREGACAO: 1, AREA: 2, REGIAO: 3, QUADRANTE: 4, DISTRITO: 5, GLOBAL: 6 };
// Onde existe o id de cada escopo territorial (para recusar id que não existe, em vez de gravar uma liderança que não alcança nada ou, pior, alcança tudo).
const TABELA_DO_ESCOPO = {
  EXTENSAO: ["ExtensoesTenda", "ExtensaoId"], CONGREGACAO: ["Congregacoes", "CongregacaoId"], AREA: ["Areas", "AreaId"], REGIAO: ["Regioes", "RegiaoId"],
  QUADRANTE: ["Quadrantes", "QuadranteId"], DISTRITO: ["Distritos", "DistritoId"], DEPARTAMENTO: ["Departamentos", "DepartamentoId"]
};

// O escopo é coerente com o nível do papel? Regras: o escopo nunca é MAIS LARGO que o nível do papel (um "Dirigente de Congregação" não recebe escopo Global);
// escopo territorial exige o id; papel de nível DEPARTAMENTO só com escopo DEPARTAMENTO (e vice-versa). Devolve a mensagem do erro ou null.
function incoerenciaDeEscopo(papelNivel, escopoTipo, escopoId) {
  if (!escopoTipo) return "Informe o escopo (onde esta pessoa atua).";
  if (escopoTipo !== "GLOBAL" && !auth.idDeRota(escopoId)) return "Informe qual " + escopoTipo.toLowerCase() + " (o escopo sem a unidade deixaria o acesso aberto demais).";
  if (papelNivel === "DEPARTAMENTO" || escopoTipo === "DEPARTAMENTO") {
    return papelNivel === "DEPARTAMENTO" && escopoTipo === "DEPARTAMENTO" ? null : "Papel de departamento só vale com escopo de departamento.";
  }
  const larguraDoPapel = LARGURA_ESCOPO[papelNivel];
  if (larguraDoPapel === undefined) return "O nível do papel não é reconhecido.";
  if (LARGURA_ESCOPO[escopoTipo] > larguraDoPapel) return "O escopo escolhido é mais largo que o nível do papel (" + papelNivel + ").";
  return null;
}

// v7.6 — SESSÃO REVOGÁVEL (shared/auth.js). Mudar o cargo de alguém (papel, escopo, mandato) ou removê-lo derruba na hora as sessões abertas dessa
// pessoa e as de quem recebeu DELEGAÇÃO de um cargo dela (a sessão do delegado carrega o cargo delegado). Se o papel ou o escopo mudou, as delegações ativas
// desse cargo são canceladas: a delegação aponta para a linha de Lideranca, e sem isso passaria a delegar o papel NOVO (um "Dirigente" delegado viraria
// "Presidente" delegado só porque o cargo do delegante mudou).
async function delegadosAtivosDoMembro(pool, membroId) {
  const r = await pool.request().input("id", sql.Int, membroId).query(`
    SELECT DISTINCT d.DelegadoMembroId FROM DelegacoesAcesso d JOIN Lideranca l ON l.LiderancaId = d.LiderancaId
    WHERE l.MembroId = @id AND d.Status = 'ATIVA'`);
  return (r.recordset || []).map((x) => x.DelegadoMembroId);
}
async function derrubarAcessos(pool, membroId, { delegados = [], exceto } = {}) {
  let sessoes = await auth.revogarSessoesDoMembro(pool, sql, membroId, { exceto });
  for (const d of new Set(delegados)) if (Number(d) !== Number(membroId)) sessoes += await auth.revogarSessoesDoMembro(pool, sql, d);
  return sessoes;
}

async function escopoExiste(pool, escopoTipo, escopoId) {
  const alvo = TABELA_DO_ESCOPO[escopoTipo];
  if (!alvo) return true;                       // GLOBAL
  // v9.2 — o escopo de uma Extensão só vale enquanto ela está ativa (a emancipada deixou de existir como unidade)
  const r = await pool.request().input("id", sql.Int, auth.idDeRota(escopoId)).query(`SELECT 1 AS ok FROM ${alvo[0]} WHERE ${alvo[1]} = @id${escopoTipo === "EXTENSAO" ? " AND Ativa = 1" : ""}`);
  return r.recordset.length > 0;
}

// Concede ou atualiza a liderança de UMA pessoa — usado tanto pelo POST
// individual quanto, em loop, pelo POST em lote. Retorna { sucesso, mensagem, cargoChegou? }: `cargoChegou` (o 1º cargo ou o que subiu de nível) com o
// acesso de antes já zerado; o link e o aviso saem depois, pela rota (avisarCargoQueChegou), e o campo não vai na resposta.
async function concederOuAtualizarLideranca(pool, dados, usuarioId) {
  const { duracaoMeses, escopoTipo } = dados;
  const membroId = auth.idDeRota(dados.membroId), papelId = auth.idDeRota(dados.papelId);
  const escopoId = escopoTipo === "GLOBAL" ? null : dados.escopoId;
  if (!membroId || !papelId) {
    return { sucesso: false, mensagem: "Campos obrigatórios: membroId, papelId." };
  }
  if (escopoTipo && !ESCOPO_TIPOS_VALIDOS.includes(escopoTipo)) {
    return { sucesso: false, mensagem: "Tipo de escopo inválido." };
  }
  const membro = await pool.request().input("id", sql.Int, membroId).query(`SELECT MembroId FROM MembroReferencia WHERE MembroId = @id`);
  if (membro.recordset.length === 0) {
    return { sucesso: false, mensagem: "Cadastre a pessoa antes de conceder liderança." };
  }
  const papel = await pool.request().input("id", sql.Int, papelId).query(`SELECT PapelId, Nivel FROM Papeis WHERE PapelId = @id`);
  if (papel.recordset.length === 0) {
    return { sucesso: false, mensagem: "Papel inválido." };
  }
  const existente = await pool.request().input("id", sql.Int, membroId).query(`SELECT LiderancaId, PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id`);
  const jaTemAcesso = existente.recordset.length > 0;

  // O escopo precisa fazer sentido para o papel. Só NÃO se confere quando nada de papel/escopo muda (é só renovar o mandato de uma linha antiga):
  // senão uma linha legada incoerente não poderia nem ser renovada.
  const linhaAtual = jaTemAcesso ? existente.recordset[0] : null;
  const mudaPapelOuEscopo = !linhaAtual || Number(linhaAtual.PapelId) !== papelId || linhaAtual.EscopoTipo !== escopoTipo || Number(linhaAtual.EscopoId || 0) !== Number(escopoId || 0);
  // o nível do cargo de agora e o de antes (o maior entre o alcance e o nível do papel): o cargo que SOBE é um cargo que chega (decisão de 04/12/2026)
  const ordemNova = nivelDoCargo.ordemParaNivelDeCima({ tipo: escopoTipo, papelNivel: papel.recordset[0].Nivel });
  let subiu = false;
  if (linhaAtual && mudaPapelOuEscopo) {
    const nivelAntes = Number(linhaAtual.PapelId) === papelId ? papel.recordset[0].Nivel
      : ((await pool.request().input("id", sql.Int, linhaAtual.PapelId).query(`SELECT Nivel FROM Papeis WHERE PapelId = @id`)).recordset[0] || {}).Nivel;
    subiu = ordemNova > nivelDoCargo.ordemParaNivelDeCima({ tipo: linhaAtual.EscopoTipo, papelNivel: nivelAntes || null });
  }
  if (mudaPapelOuEscopo) {
    const incoerencia = incoerenciaDeEscopo(papel.recordset[0].Nivel, escopoTipo, escopoId);
    if (incoerencia) return { sucesso: false, mensagem: incoerencia };
    if (!(await escopoExiste(pool, escopoTipo, escopoId))) return { sucesso: false, mensagem: "A unidade do escopo não existe." };
  }
  // v9.3 — "Pastor Distrital" e "Interventor Distrital": só o Pastor Presidente em exercício dá, troca ou tira (Regimento Art. 126-L, I, e 126-P, II), com as
  // conferências do Distrito (ver shared/distritosDb.js, conferirPapelReservado). A linha expirada que volta a valer (mandato renovado) conta como dar o papel.
  const vigenteAntes = linhaAtual ? await distritosDb.linhaVigente(pool, membroId) : false;
  const recusaDistrito = await distritosDb.conferirPapelReservado(pool, {
    usuarioId, membroId,
    antes: linhaAtual ? { PapelId: linhaAtual.PapelId, EscopoTipo: linhaAtual.EscopoTipo, EscopoId: linhaAtual.EscopoId, vigente: vigenteAntes } : null,
    depois: { papelId, escopoTipo, escopoId: escopoTipo === "GLOBAL" ? null : escopoId, vigente: !linhaAtual || vigenteAntes || !!duracaoMeses }
  });
  if (recusaDistrito) return { sucesso: false, mensagem: recusaDistrito };

  // v6.9 — formação exigida para este papel (TrilhaRequisitos, contexto
  // LIDERANCA, alvo = PapelId). Vale para nomeação nova, troca de papel e
  // renovação de mandato (duracaoMeses). NÃO vale para só trocar o escopo de
  // quem já tem o mesmo papel.
  const mesmoPapel = jaTemAcesso && Number(existente.recordset[0].PapelId) === Number(papelId);
  if (!mesmoPapel || duracaoMeses) {
    const formacao = await trilhas.avaliarRequisitos(pool, { contexto: "LIDERANCA", alvoChave: String(papelId), membroId });
    if (formacao.bloqueado) return { sucesso: false, mensagem: formacao.mensagemBloqueio };
  }
  // Trava 8-B — Regimento Art. 67 §1º: ninguém assume a direção de congregação sem o CHM válido. Aviso (não trava): até o cadastro dos obreiros e dos CHMs estar
  // completo, travar deixaria congregações sem dirigente — decisão que fica com o responsável.
  let avisoCHM = "";
  const nomePapel = !mesmoPapel ? ((await pool.request().input("id", sql.Int, papelId).query(`SELECT Nome FROM Papeis WHERE PapelId = @id`)).recordset[0] || {}).Nome : null;
  if (!mesmoPapel && /^Dirigente de Congrega/.test(String(nomePapel || ""))) {
    const chm = (await pool.request().input("m", sql.Int, membroId).query(`SELECT CASE WHEN EXISTS (SELECT 1 FROM Matriculas_AFM a WHERE a.MembroId = @m AND a.CertificadoHabilitacao = 1
      AND a.MatriculaId = (SELECT MAX(a2.MatriculaId) FROM Matriculas_AFM a2 WHERE a2.MembroId = @m)) THEN 1 ELSE 0 END AS tem`)).recordset[0];
    if (!chm.tem) avisoCHM = " ⚠️ Esta pessoa não tem o CHM: o Regimento (Art. 67 §1º) pede o Certificado de Habilitação Ministerial para assumir a direção de congregação — a AFM concede em Academia → Matrículas.";
  }

  let cargoChegou = null;
  if (jaTemAcesso) {
    const request = pool.request()
      .input("id", sql.Int, membroId)
      .input("papelId", sql.Int, papelId)
      .input("escopoTipo", sql.NVarChar(30), escopoTipo)
      .input("escopoId", sql.Int, escopoId ? auth.idDeRota(escopoId) : null);
    let query = `UPDATE Lideranca SET PapelId = @papelId, EscopoTipo = @escopoTipo, EscopoId = @escopoId`;
    if (duracaoMeses) {
      request.input("duracaoMeses", sql.Int, duracaoMeses);
      query += `, AtivoAte = DATEADD(month, @duracaoMeses, CAST(SYSUTCDATETIME() AS DATE))`;
    }
    query += ` WHERE MembroId = @id`;
    const delegados = await delegadosAtivosDoMembro(pool, membroId);
    await request.query(query);
    if (mudaPapelOuEscopo && delegados.length > 0) {
      await pool.request().input("id", sql.Int, membroId).query(`
        UPDATE DelegacoesAcesso SET Status = 'CANCELADA'
        WHERE Status = 'ATIVA' AND LiderancaId IN (SELECT LiderancaId FROM Lideranca WHERE MembroId = @id)`);
    }
    // cargo ALTERADO: as sessões abertas (dela e dos delegados) caem na hora; no login seguinte a sessão já nasce com o cargo novo
    // o cargo que SOBE de nível: o acesso de antes deixa de valer (as credenciais antes de as sessões caírem: nenhuma sessão nova nasce no meio)
    if (subiu) await cargoRecebido.zerarCredenciais(pool, membroId);
    const derrubadas = await derrubarAcessos(pool, membroId, { delegados });
    if (subiu) {
      cargoChegou = { membroId, origem: "CARGO_SUBIU", sessoesEncerradas: derrubadas, cargoDaGeral: ordemNova === nivelDoCargo.ORDEM_GERAL };
    }
  } else {
    const request = pool.request()
      .input("membroId", sql.Int, membroId)
      .input("papelId", sql.Int, papelId)
      .input("escopoTipo", sql.NVarChar(30), escopoTipo)
      .input("escopoId", sql.Int, escopoId ? auth.idDeRota(escopoId) : null)
      .input("duracaoMeses", sql.Int, duracaoMeses || null);
    try {
      await request.query(`
        INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte)
        VALUES (@membroId, @papelId, @escopoTipo, @escopoId,
                CASE WHEN @duracaoMeses IS NULL THEN NULL ELSE DATEADD(month, @duracaoMeses, CAST(SYSUTCDATETIME() AS DATE)) END)
      `);
    } catch (erro) {
      // UX_Lideranca_Membro (migração 124): outro pedido concedeu acesso à MESMA pessoa entre a conferência acima e a gravação. Num lote, só esta pessoa é recusada.
      if (!violouUnicidade(erro)) throw erro;
      return { sucesso: false, mensagem: "Esta pessoa acabou de receber acesso por outro pedido. Atualize a tela e altere o cargo dela, em vez de criar outro." };
    }
    // o 1º cargo: o acesso de antes deixa de valer (a senha, a provisória, o PIN, os links) e as sessões de MEMBRO dela caem (o aparelho lembrado junto, a
    // mesma linha); ela cria a senha pelo link do e-mail (ou pela provisória do nível de cima) e a sessão já nasce com o cargo (na Geral, com a chave)
    const derrubadas = await cargoRecebido.zerarAcessoDeAntes(pool, membroId);
    cargoChegou = { membroId, origem: "PRIMEIRO_CARGO", sessoesEncerradas: derrubadas, cargoDaGeral: ordemNova === nivelDoCargo.ORDEM_GERAL };
  }

  // (O desbloqueio de quem errou a senha muitas vezes é a senha provisória da secretaria, GestaoPinMembro: ela zera as tentativas.)

  // Trava 7-C (decisão de 23/10/2026): o cargo ou o departamento tem contato com crianças e a pessoa não está apta para função com menores? A tela AVISA e não impede (a
  // decisão é humana); a Diretoria e a Proteção de crianças do nível geral recebem o aviso pela rotina diária. O texto nunca diz o motivo. Uma falha aqui não desfaz a nomeação.
  let avisoMenores = null;
  try { avisoMenores = await funcoesMenoresDb.avisoNaNomeacao(pool, membroId); }
  catch (e) { console.error("[GestaoLideranca] aptidão para função com menores:", e && e.message); }

  await registrarAuditoria({
    tabela: "Lideranca",
    registroId: Number(membroId),
    acao: jaTemAcesso ? "Atualizou liderança" : "Concedeu liderança",
    usuarioId,
    dadosDepois: Object.assign({ membroId, papelId, escopoTipo, escopoId, duracaoMeses: duracaoMeses || null }, avisoMenores ? { avisoFuncaoComMenores: true } : {},
      cargoChegou ? { acessoDeAntesEncerrado: true } : {})
  });

  const resultado = avisoMenores
    ? { sucesso: true, mensagem: `✅ Liderança registrada. ${avisoMenores}${avisoCHM}`, avisoMenores }
    : { sucesso: true, mensagem: `✅ Liderança registrada.${avisoCHM}` };
  return cargoChegou ? Object.assign(resultado, { cargoChegou }) : resultado;
}

// O cargo que chegou (o acesso de antes já zerado): o link para o e-mail da ficha, a trilha e, na Geral, o aviso ao Presidente. A mensagem do resultado
// ganha o que aconteceu com o link (nunca o endereço) e o campo interno sai da resposta.
async function avisarCargoQueChegou(pool, req, context, usuario, resultado) {
  const c = resultado && resultado.cargoChegou;
  if (!c) return resultado;
  delete resultado.cargoChegou;
  const envio = await cargoRecebido.depoisDoCargo(pool, { membroId: c.membroId, origem: c.origem, por: { membroId: usuario.membroId, nome: usuario.nome },
    base: links.baseDoLink(req), cargoDaGeral: c.cargoDaGeral, sessoesEncerradas: c.sessoesEncerradas, log: context.log });
  resultado.mensagem = `${resultado.mensagem} ${envio.mensagem}`;
  return resultado;
}

module.exports = comConflito(async function (context, req) {
  const usuario = exigirGeral(req, context, "permissoes");
  if (!usuario) return;

  const method = req.method;
  const membroIdRota = context.bindingData.membroId;
  const usuarioId = usuario.membroId;
  const pool = await getPool();

  // ---- GET: listar ----
  if (method === "GET") {
    const result = await pool.request().query(`
      SELECT l.LiderancaId AS liderancaId, l.MembroId AS membroId, m.Nome AS nome,
             l.PapelId AS papelId, p.Nome AS papel, p.Nivel AS nivel,
             l.EscopoTipo AS escopoTipo, l.EscopoId AS escopoId, p.Permissoes AS permissoesStr
      FROM Lideranca l
      JOIN MembroReferencia m ON m.MembroId = l.MembroId
      JOIN Papeis p ON p.PapelId = l.PapelId
    `);
    const liderancas = result.recordset.map(l => ({
      // linha que já está incoerente (escopo mais largo que o papel, ou território sem unidade): aparece sinalizada para a Secretaria corrigir
      escopoIncoerente: !!incoerenciaDeEscopo(l.nivel, l.escopoTipo, l.escopoId),
      // papel de nível Global com escopo menor que "todas as congregações": coerente, mas NÃO é o nível geral — essa pessoa não alcança as telas da administração geral
      semAcessoGeral: l.nivel === "GLOBAL" && l.escopoTipo !== "GLOBAL",
      liderancaId: l.liderancaId,
      membroId: l.membroId,
      nome: l.nome,
      papelId: l.papelId,
      papel: l.papel,
      nivel: l.nivel,
      escopoTipo: l.escopoTipo,
      escopoId: l.escopoId,
      permissoes: l.permissoesStr ? l.permissoesStr.split(",").map(p => p.trim()).filter(Boolean) : []
    }));
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: liderancas };
    return;
  }

  // ---- POST /lideranca/{membroId} { acao: "DERRUBAR_ACESSOS" }: encerra AGORA todas as sessões abertas da pessoa (v7.6) ----
  // Para o caso "esta pessoa não pode mais estar logada" (aparelho perdido, senha vazada, saída da função) sem precisar mexer no cargo. Só o nível geral (porta
  // desta rota). O cargo e a senha não mudam: ela pode entrar de novo com a senha — para impedir, suspenda ou remova o cargo. Quem derruba a si mesmo mantém a
  // sessão atual. Auditado.
  if (method === "POST" && req.body && req.body.acao === "DERRUBAR_ACESSOS") {
    const alvo = auth.idDeRota(membroIdRota);
    if (!alvo) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula na rota: /api/lideranca/{membroId}" } };
      return;
    }
    const existe = await pool.request().input("id", sql.Int, alvo).query(`SELECT Nome FROM MembroReferencia WHERE MembroId = @id`);
    if (!existe.recordset || existe.recordset.length === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada." } };
      return;
    }
    const sessoesEncerradas = await auth.revogarSessoesDoMembro(pool, sql, alvo, { exceto: Number(alvo) === Number(usuarioId) ? usuario.sid : null });
    await registrarAuditoria({ tabela: "SessoesAtivas", registroId: alvo, acao: "Derrubou os acessos (sessões abertas) da pessoa", usuarioId, dadosDepois: { sessoesEncerradas } });
    context.res = {
      status: 200, headers: { "Content-Type": "application/json" },
      body: { sucesso: true, sessoesEncerradas, mensagem: sessoesEncerradas > 0 ? `✅ ${sessoesEncerradas} sessão(ões) aberta(s) encerrada(s): a pessoa sai em poucos segundos em todos os aparelhos.` : "Nenhuma sessão aberta desta pessoa — nada a encerrar." }
    };
    return;
  }

  // ---- POST /lideranca/lote: conceder o mesmo papel a várias matrículas ----
  if (method === "POST" && membroIdRota === "lote") {
    if (!auth.exigirFatorRecente(req, context)) return;   // vD.4 — concessão em lote exige confirmação recente
    const { membroIds, papelId, escopoTipo, escopoId, duracaoMeses } = req.body || {};
    if (!Array.isArray(membroIds) || membroIds.length === 0 || !papelId) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Campos obrigatórios: membroIds (lista), papelId." } };
      return;
    }
    if (escopoTipo && !ESCOPO_TIPOS_VALIDOS.includes(escopoTipo)) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Tipo de escopo inválido." } };
      return;
    }

    if (membroIds.length > MAX_LOTE) {
      context.res = { status: 400, body: { sucesso: false, mensagem: `Conceda no máximo ${MAX_LOTE} pessoas por vez.` } };
      return;
    }

    const resultados = [];
    for (const membroIdBruto of membroIds) {
      const membroId = auth.idDeRota(membroIdBruto);
      if (!membroId) {
        resultados.push({ membroId: membroIdBruto, sucesso: false, mensagem: "Matrícula inválida." });
        continue;
      }

      let escopoIdEfetivo = escopoId || null;
      if (escopoTipo === "CONGREGACAO" && !escopoIdEfetivo) {
        const cong = await pool.request().input("id", sql.Int, membroId)
          .query(`SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @id`);
        if (cong.recordset.length === 0) {
          resultados.push({ membroId, sucesso: false, mensagem: "Matrícula não encontrada." });
          continue;
        }
        if (!cong.recordset[0].CongregacaoId) {
          resultados.push({ membroId, sucesso: false, mensagem: "Esta pessoa não tem congregação cadastrada — informe o escopo manualmente ou cadastre a congregação dela antes." });
          continue;
        }
        escopoIdEfetivo = cong.recordset[0].CongregacaoId;
      }

      const resultado = await concederOuAtualizarLideranca(
        pool, { membroId, papelId, escopoTipo, escopoId: escopoIdEfetivo, duracaoMeses }, usuarioId
      );
      resultados.push(Object.assign({ membroId }, resultado));
    }
    // os links de quem recebeu o cargo saem DEPOIS do laço (o acesso de antes de cada um já foi zerado lá dentro), de 4 em 4, para o lote caber no tempo
    for (let i = 0; i < resultados.length; i += 4) {
      await Promise.all(resultados.slice(i, i + 4).map((r) => avisarCargoQueChegou(pool, req, context, usuario, r)));
    }

    await conferirSucessaoDeCanais(pool, usuarioId);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, resultados } };
    return;
  }

  // ---- POST: conceder ou atualizar acesso ----
  if (method === "POST") {
    if (!auth.exigirFatorRecente(req, context)) return;   // vD.4 — conceder cargo/permissão exige confirmação recente (chave de acesso ou código)
    const resultado = await avisarCargoQueChegou(pool, req, context, usuario, await concederOuAtualizarLideranca(pool, req.body || {}, usuarioId));
    if (resultado.sucesso) await conferirSucessaoDeCanais(pool, usuarioId);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: resultado };
    return;
  }

  // ---- DELETE: remover ----
  if (method === "DELETE") {
    if (!auth.exigirFatorRecente(req, context)) return;   // vD.4 — retirar cargo exige confirmação recente
    if (!auth.idDeRota(membroIdRota)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o membroId na rota: /api/lideranca/{membroId}" } };
      return;
    }

    // Mesma trava de segurança do GestaoMedidasCautelares: nunca deixa zerar
    // quem tem a permissão "permissoes" — senão ninguém mais gerencia acesso
    // de ninguém depois.
    const outrosComPermissao = await pool.request().input("id", sql.Int, membroIdRota).query(`
      SELECT COUNT(*) AS total
      FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId
      WHERE l.MembroId <> @id AND (',' + p.Permissoes + ',') LIKE '%,permissoes,%'
    `);
    const estaRemovendoPermissoes = await pool.request().input("id", sql.Int, membroIdRota).query(`
      SELECT 1 FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId
      WHERE l.MembroId = @id AND (',' + p.Permissoes + ',') LIKE '%,permissoes,%'
    `);
    if (estaRemovendoPermissoes.recordset.length > 0 && outrosComPermissao.recordset[0].total === 0) {
      context.res = {
        status: 200,
        body: { sucesso: false, mensagem: "Não é possível remover: essa pessoa é a única com a permissão \"permissoes\" — ninguém mais conseguiria gerenciar acesso depois. Conceda a permissão a outra pessoa antes." }
      };
      return;
    }

    // v9.3 — tirar o Pastor Distrital ou o Interventor Distrital é só do Pastor Presidente em exercício (Regimento Art. 126-L, I, e 126-P, II)
    // (a vigência pela data de Brasília — linhaVigente —, não pela de Greenwich: entre 21h e meia-noite o "hoje" de Greenwich já é amanhã)
    const linhaRemovida = (await pool.request().input("id", sql.Int, auth.idDeRota(membroIdRota)).query(`SELECT PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id`)).recordset[0];
    if (linhaRemovida) {
      const recusaDistrito = await distritosDb.conferirPapelReservado(pool, {
        usuarioId, membroId: auth.idDeRota(membroIdRota),
        antes: { PapelId: linhaRemovida.PapelId, EscopoTipo: linhaRemovida.EscopoTipo, EscopoId: linhaRemovida.EscopoId, vigente: await distritosDb.linhaVigente(pool, auth.idDeRota(membroIdRota)) }, depois: null
      });
      if (recusaDistrito) {
        context.res = { status: 200, body: { sucesso: false, mensagem: recusaDistrito } };
        return;
      }
    }

    // v7.6 — as delegações deste cargo saem junto (a chave estrangeira impedia remover quem já tinha delegado: dava erro 500), e as sessões abertas da
    // pessoa e dos delegados caem na hora. O histórico das delegações continua na auditoria (dadosAntes abaixo).
    const delegados = await delegadosAtivosDoMembro(pool, membroIdRota);
    const delegacoesDoCargo = (await pool.request().input("id", sql.Int, membroIdRota).query(`
      SELECT d.DelegacaoId AS delegacaoId, d.DelegadoMembroId AS delegadoMembroId, d.Status AS status,
             CONVERT(varchar(10), d.DataInicio, 120) AS dataInicio, CONVERT(varchar(10), d.DataFim, 120) AS dataFim
      FROM DelegacoesAcesso d JOIN Lideranca l ON l.LiderancaId = d.LiderancaId WHERE l.MembroId = @id`)).recordset || [];
    if (delegacoesDoCargo.length > 0) {
      await pool.request().input("id", sql.Int, membroIdRota)
        .query(`DELETE FROM DelegacoesAcesso WHERE LiderancaId IN (SELECT LiderancaId FROM Lideranca WHERE MembroId = @id)`);
    }
    const del = await pool.request().input("id", sql.Int, membroIdRota).query(`DELETE FROM Lideranca WHERE MembroId = @id`);
    if (del.rowsAffected[0] === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Esta pessoa não tem liderança registrada." } };
      return;
    }
    const sessoesEncerradas = await derrubarAcessos(pool, auth.idDeRota(membroIdRota), { delegados });
    await links.cancelarPendentes(pool, auth.idDeRota(membroIdRota));   // o link de criar a senha cai com o cargo (decisão de 04/12/2026)
    await registrarAuditoria({ tabela: "Lideranca", registroId: Number(membroIdRota), acao: "Removeu liderança", usuarioId, dadosAntes: delegacoesDoCargo.length ? { delegacoes: delegacoesDoCargo } : undefined, dadosDepois: { sessoesEncerradas } });
    await conferirSucessaoDeCanais(pool, usuarioId);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Liderança removida." } };
    return;
  }

  context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado." } };
}, "Esta pessoa acabou de receber acesso por outro pedido. Atualize a tela e altere o cargo dela, em vez de criar outro.");
