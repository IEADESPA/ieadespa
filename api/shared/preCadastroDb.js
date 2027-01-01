// shared/preCadastroDb.js (FASE 10, v10.1b passo 4, 17/11/2026) — a leitura e a gravação do PRÉ-CADASTRO, da FILA DE CADASTROS, da CONFERÊNCIA DO CPF ao digitar
// e dos CASOS que vão à Secretaria Geral. As regras puras estão em shared/preCadastro.js.
//
// O processamento de um pré-cadastro (processar) roda numa transação, com uma trava por CPF (sp_getapplock): dois pré-cadastros com o mesmo CPF ao mesmo tempo
// ficam em fila — o mais antigo é avaliado primeiro (e pode entrar sozinho, virando ficha); o outro vê a ficha (ou o pré-cadastro mais antigo) e vai para CORREÇÃO.
// A ficha nova nasce como CONGREGADO, com a matrícula gerada (shared/matriculaNova.js: primeiro um número de MatriculasLivres). O índice único do CPF na ficha
// (migração 174) é a última trava: se outro cadastro gravou o mesmo CPF no meio, o pré-cadastro vai para CORREÇÃO (ponto de salvamento, sem desfazer o resto).
const crypto = require("crypto");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const auth = require("./auth");
const { registrarAuditoriaNaTransacao, registrarAuditoriaEmLoteNaTransacao } = require("./auditoria");
const regras = require("./preCadastro");
const ficha = require("./fichaMembro");
const matriculaNova = require("./matriculaNova");
const { ehGeral, noEscopoDaPessoa, condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const { secretariaLocalDe, cobreCongregacaoInteira } = require("./transferencias");
const { hojeBrasilia } = require("./dataBrasilia");
const { quemTemOCargo } = require("./quemTemOCargo");
const { conferirDatasDaFicha } = require("./fichaEntrada");
const dadosUnicos = require("./dadosUnicos");
const dadosUnicosDb = require("./dadosUnicosDb");
const { reconhece } = require("./voltaRol");   // a ficha repetida é de quem saiu e está voltando (r31-volta)
// #124: a pendência de cada campo que não repete
const PEND_REPETIDO = { nome: "NOME_REPETIDO", email: "EMAIL_REPETIDO", telefone: "TELEFONE_REPETIDO" };

const erroNumero = (e) => e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));
const violouUnico = (e, indice) => [2601, 2627].includes(erroNumero(e)) && (!indice || new RegExp(indice).test(String(e && e.message)));
const ABERTAS = "N'PENDENTE', N'CORRECAO'";

// O PRAZO do trabalho (o "Quero me cadastrar" com o banco lento, decisão do responsável de 22/11/2026: "a secretaria aceita depois"): o instante
// (Date.now()) até o qual o trabalho pode ir. Passado dele, NADA se grava: a transação é desfeita e sai PrazoEsgotado. Cada pedido ao banco leva o que
// sobra do prazo como limite (o driver cancela o pedido no banco quando passa) e, antes de confirmar, o prazo é conferido de novo: o que não coube não
// confirma depois. Sem prazo (a secretaria, o líder), tudo como sempre.
class PrazoEsgotado extends Error {
  constructor(causa) { super("o trabalho não coube no prazo"); this.name = "PrazoEsgotado"; this.prazoEsgotado = true; if (causa) this.causa = causa; }
}
const ehPrazoEsgotado = (e) => !!(e && e.prazoEsgotado === true);
// Sem prazo (a secretaria), a trava que não veio dentro da espera sai TravaNaoVeio, e o pedido DA TRAVA cortado pelo driver (ETIMEOUT) também: a transação
// inteira foi desfeita (nada gravado) e a resposta é o 409 "tente de novo", não um erro 500 (#154). O corte de outro pedido continua erro (I-1 do portão de
// 10/12/2026: um banco lento não pode sumir do log nem virar "outro cadastro está sendo gravado").
class TravaNaoVeio extends Error {
  constructor(causa) { super("trava do pré-cadastro não obtida a tempo"); this.name = "TravaNaoVeio"; this.travaNaoVeio = true; if (causa) this.causa = causa; }
}
const ehTravaQueNaoVeio = (e) => !!(e && e.travaNaoVeio === true);
// A espera da trava termina um pouco antes do prazo do pedido: a recusa vem da própria trava (limpa), não do corte do pedido.
const MARGEM_TRAVA_MS = 50;
const esperaDaTrava = (ate, semPrazoMs) => (ate == null ? semPrazoMs : Math.max(0, Math.min(semPrazoMs, ate - Date.now() - MARGEM_TRAVA_MS)));
// Um pedido ao banco dentro do prazo (fora de transação): o que sobra vira o limite do pedido; já passou, nem sai.
function pedidoNoPrazo(origem, ate) {
  if (ate == null) return origem.request();
  const ms = Math.floor(ate - Date.now());
  if (ms <= 0) throw new PrazoEsgotado();
  return origem.request({ requestTimeout: ms });
}

async function emTransacao(pool, fazer, { ate = null } = {}) {
  const comPrazo = ate != null;
  const resta = () => ate - Date.now();
  if (comPrazo && resta() <= 0) throw new PrazoEsgotado();
  const t = new sql.Transaction(pool);
  await t.begin();
  const rq = !comPrazo ? () => new sql.Request(t) : () => {
    const ms = Math.floor(resta());
    if (ms <= 0) throw new PrazoEsgotado();
    return new sql.Request(t, { requestTimeout: ms });
  };
  try {
    if (comPrazo && resta() <= 0) throw new PrazoEsgotado();   // a abertura da transação (pegar a conexão) já comeu o prazo
    const r = await fazer(t, rq);
    if (r && r.sucesso === false) { await desfazerTransacao(t); return r; }
    if (comPrazo && resta() <= 0) throw new PrazoEsgotado();   // terminou, mas fora do prazo: não confirma (a resposta já está saindo sem ele)
    await t.commit();
    return r;
  } catch (e) {
    await desfazerTransacao(t);
    if (comPrazo && !ehPrazoEsgotado(e) && e && e.code === "ETIMEOUT") throw new PrazoEsgotado(e);   // o driver cortou o pedido no fim do prazo
    throw e;
  }
}
// esperaMs: quanto esperar pela trava (no máximo matriculaNova.ESPERA_TRAVA_MS, abaixo do corte de 15 s do driver). comPrazo: a espera veio do prazo do
// trabalho (a trava que não vem é PrazoEsgotado).
async function travar(rq, recurso, esperaMs = matriculaNova.ESPERA_TRAVA_MS, { comPrazo = false } = {}) {
  const espera = Math.max(0, Math.min(Math.floor(Number(esperaMs) || 0), matriculaNova.ESPERA_TRAVA_MS));
  const r = await rq().input("r", sql.NVarChar(255), recurso).input("ms", sql.Int, espera)
    .query("DECLARE @rc INT; EXEC @rc = sp_getapplock @Resource = @r, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = @ms; SELECT @rc AS rc")
    .catch((e) => { throw !comPrazo && e && e.code === "ETIMEOUT" ? new TravaNaoVeio(e) : e; });   // com prazo, o emTransacao já o faz PrazoEsgotado
  if (Number(r.recordset[0].rc) < 0) throw comPrazo ? new PrazoEsgotado() : new TravaNaoVeio();
}

// O hash truncado da conexão de quem enviou pelo site (o site manda o endereço; aqui guardamos só 16 letras do hash, nunca o valor em claro).
// HMAC com o segredo do servidor (revisão de 20/11/2026): o hash simples de um IP se desfaz testando os 2^32 endereços
const hashOrigem = (v) => (typeof v === "string" && v.trim() ? crypto.createHmac("sha256", String(process.env.AUTH_SECRET || "")).update(`precad:${v.trim().slice(0, 128)}`).digest("hex").slice(0, 16) : null);

async function lerCongregacao(rq, congregacaoId) {
  if (!congregacaoId) return null;
  // A linha travada até o fim, na ordem de sempre (a congregação antes do cadastro). Quem fecha a congregação no mesmo instante espera este cadastro e depois
  // o passa para a que recebe (shared/estruturaMudancasDb.js, #370); quem chega depois do fechamento espera e a vê fechada (`ativa`).
  const r = await rq().input("c", sql.Int, congregacaoId).query("SELECT CongregacaoId, Nome, AreaId, Ativa FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId = @c");
  const c = r.recordset[0];
  return c ? { congregacaoId: Number(c.CongregacaoId), nome: c.Nome, areaId: c.AreaId == null ? null : Number(c.AreaId), ativa: c.Ativa === true || c.Ativa === 1 } : null;
}

// Quem lança o pré-cadastro na congregação: a secretaria (permissão "pessoas" cobrindo a congregação inteira, ou a Geral) → SECRETARIA; um professor ATIVO da EBD
// numa turma ativa da congregação, ou alguém da LIDERANÇA da congregação (com cargo nela hoje: shared/quemTemOCargo.js) → LIDER. Senão null.
async function origemDeQuemLanca(pool, usuario, congregacao) {
  const visao = auth.visaoDaPermissao(usuario, "pessoas");
  if (visao && (ehGeral(visao) || cobreCongregacaoInteira(visao, congregacao.nome))) return "SECRETARIA";
  const membroId = Number(usuario.membroId);
  if ((await quemTemOCargo(pool.request(), { lugarId: congregacao.congregacaoId, membroId })).length) return "LIDER";
  const r = await pool.request().input("m", sql.Int, membroId).input("c", sql.Int, congregacao.congregacaoId).query(`
    SELECT CASE WHEN EXISTS (SELECT 1 FROM EbdTurmaProfessores tp JOIN EbdTurmas t ON t.TurmaId = tp.TurmaId
                             WHERE tp.MembroId = @m AND tp.Ativo = 1 AND t.Ativa = 1 AND t.CongregacaoId = @c)
                THEN 1 ELSE 0 END AS pode`);
  return Number(r.recordset[0].pode) === 1 ? "LIDER" : null;
}

const COLUNAS = `p.PreCadastroId, p.Origem, p.CriadoPor, p.CongregacaoId, c.Nome AS CongregacaoNome, c.Ativa AS CongregacaoAtiva, p.Nome, ${ficha.sqlCpfMascarado("p.Cpf")} AS CpfMascarado,
  p.Email, p.Telefone, CONVERT(varchar(10), p.DataNascimento, 120) AS DataNascimento, p.Sexo, p.EstadoCivil, p.Situacao, p.Pendencias, p.MembroIdResultado,
  p.MembroIdRepetido, mr.Nome AS RepetidoNome, mr.Status AS RepetidoStatus, CONVERT(varchar(10), mr.DataNascimento, 120) AS RepetidoNascimento,
  CASE WHEN EXISTS (SELECT 1 FROM ApagamentoDoRol ar WHERE ar.MembroId = mr.MembroId AND ar.ApagadoEm IS NOT NULL) THEN 1 ELSE 0 END AS RepetidoApagado, cr.Nome AS RepetidoCongregacao, er.Nome AS RepetidoExtensao, p.PreCadastroRepetidoId, p.ResponsavelConfirmado,
  p.RepeticaoConferida, p.ConferirAtencao, p.CriadoEm, p.AtualizadoEm, p.DecididoEm, p.DecididoComo, p.MotivoDescarte, CONVERT(varchar(20), CONVERT(bigint, p.Versao)) AS Versao,
  dp.Nome AS DecididoPorNome, p.PedidoPessoaEm, p.PedidoPessoaExpiraEm, p.PedidoPessoaRespondidoEm, CASE WHEN p.PedidoPessoaExpiraEm < SYSUTCDATETIME() THEN 1 ELSE 0 END AS PedidoPessoaVencido`;
const DE = `FROM PreCadastros p LEFT JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId
  LEFT JOIN MembroReferencia mr ON mr.MembroId = p.MembroIdRepetido LEFT JOIN Congregacoes cr ON cr.CongregacaoId = mr.CongregacaoId
  LEFT JOIN ExtensoesTenda er ON er.ExtensaoId = mr.ExtensaoId LEFT JOIN MembroReferencia dp ON dp.MembroId = p.DecididoPor`;

// O descartado menor de idade, ou sem a data de nascimento (pode ser menor), vai à tela sem o contato: para achar um engano, bastam o nome,
// o motivo e quem descartou.
const podeSerMenor = (l) => { const anos = regras.idadeEm(l.DataNascimento, hojeBrasilia()); return anos === null || anos < 18; };
// As pendências guardadas, com a congregação de agora (#370): a que fechou aparece na hora, sem esperar o próximo aceite, e a que reabriu sai. Com ela fechada,
// o "confira os dados e aceite" do site sai da lista: aceitar só depois de escolher outra.
function pendenciasDeAgora(l) {
  const guardadas = regras.lerPendencias(l.Pendencias).filter((p) => p !== "CONGREGACAO_FECHADA");
  if (!["PENDENTE", "CORRECAO"].includes(l.Situacao) || ![false, 0].includes(l.CongregacaoAtiva)) return guardadas;
  return ["CONGREGACAO_FECHADA", ...guardadas.filter((p) => p !== "VEIO_DO_SITE")];
}
// Uma linha para a tela. A ficha repetida só aparece (matrícula e nome) para quem a alcança; para os outros, só "está fora do seu escopo: foi à Secretaria Geral".
function mapear(l, visao) {
  const pend = pendenciasDeAgora(l);
  let repetido = null;
  if (l.MembroIdRepetido) {
    repetido = visao && (ehGeral(visao) || noEscopoDaPessoa(visao, l.RepetidoCongregacao, l.RepetidoExtensao))
      ? { matricula: Number(l.MembroIdRepetido), nome: l.RepetidoNome, congregacao: l.RepetidoCongregacao, volta: reconhece(l) }
      : { foraDoEscopo: true, mensagem: regras.MSG.CPF_FORA_DO_ESCOPO };
  } else if (l.PreCadastroRepetidoId) {
    repetido = { preCadastroId: Number(l.PreCadastroRepetidoId) };
  }
  return { preCadastroId: Number(l.PreCadastroId), origem: l.Origem, congregacaoId: l.CongregacaoId == null ? null : Number(l.CongregacaoId), congregacao: l.CongregacaoNome,
    nome: l.Nome, cpfMascarado: l.CpfMascarado, email: l.Email, telefone: l.Telefone, dataNascimento: l.DataNascimento, sexo: l.Sexo, estadoCivil: l.EstadoCivil,
    situacao: l.Situacao, pendencias: regras.pendenciasComRotulo(pend), matricula: l.MembroIdResultado == null ? null : Number(l.MembroIdResultado), repetido,
    responsavelConfirmado: !!l.ResponsavelConfirmado, repeticaoConferida: !!l.RepeticaoConferida, conferirAtencao: !!l.ConferirAtencao, criadoEm: l.CriadoEm, decididoEm: l.DecididoEm,
    decididoComo: l.DecididoComo, motivoDescarte: l.MotivoDescarte, versao: l.Versao,
    ...(l.Situacao === "DESCARTADO" ? { descartadoPor: l.DecididoPorNome || null, ...(podeSerMenor(l) ? { email: null, telefone: null } : {}) } : {}),
    // a pessoa foi chamada a completar pelo e-mail (migração 183) e ainda não respondeu: a coluna "a pessoa completa" da esteira
    pedidoPessoa: l.PedidoPessoaEm && !l.PedidoPessoaRespondidoEm ? { em: l.PedidoPessoaEm, expiraEm: l.PedidoPessoaExpiraEm, vencido: !!l.PedidoPessoaVencido } : null,
    podeResolver: !!visao && ["PENDENTE", "CORRECAO"].includes(l.Situacao) && (ehGeral(visao) || secretariaLocalDe(visao, l.CongregacaoNome)) };
}

async function lerPreCadastro(rq, id) {
  const r = await rq().input("id", sql.Int, id).query(`SELECT ${COLUNAS} ${DE} WHERE p.PreCadastroId = @id`);
  return r.recordset[0] || null;
}
// O pré-cadastro é visível para a visão de "pessoas"? A Geral vê tudo; os outros, quando cobrem a congregação dele inteira (a área acompanha).
const visivelPara = (visao, l) => !!visao && !!l && (ehGeral(visao) || (!!l.CongregacaoNome && cobreCongregacaoInteira(visao, l.CongregacaoNome)));
// Quem completa, aceita e descarta: a secretaria local da congregação do pré-cadastro, ou a Geral (a área só acompanha).
function papelParaResolver(visao, l) {
  if (!visao || !l) return null;
  if (ehGeral(visao)) return "GERAL";
  if (l.CongregacaoNome && secretariaLocalDe(visao, l.CongregacaoNome)) return "LOCAL";
  return null;
}

// Um caso para a Secretaria Geral (um ABERTO por ficha existente, tipo e congregação que pediu: digitar de novo não duplica).
async function registrarCaso(rq, { tipo, membroIdExistente, congregacaoQuePediuId = null, pedidoPor = null, preCadastroId = null, nome = null, nascimento = null }) {
  try {
    await rq().input("t", sql.NVarChar(30), tipo).input("m", sql.Int, membroIdExistente).input("c", sql.Int, congregacaoQuePediuId).input("por", sql.Int, pedidoPor)
      .input("pc", sql.Int, preCadastroId).input("n", sql.NVarChar(200), nome ? String(nome).slice(0, 200) : null).input("nasc", sql.Date, nascimento || null)
      .query(`IF NOT EXISTS (SELECT 1 FROM CasosCadastroGeral WHERE MembroIdExistente = @m AND Tipo = @t AND ISNULL(CongregacaoQuePediuId, -1) = ISNULL(@c, -1) AND Situacao = N'ABERTO')
              INSERT INTO CasosCadastroGeral (Tipo, MembroIdExistente, CongregacaoQuePediuId, PedidoPor, PreCadastroId, NomeInformado, NascimentoInformado)
              VALUES (@t, @m, @c, @por, @pc, @n, @nasc)`);
  } catch (e) {
    if (!violouUnico(e, "UX_CasosCadastro_Aberto")) throw e;   // outro pedido abriu o mesmo caso no mesmo instante: já está com a Geral
  }
}

// O caso de quem confere um dado (CPF, nome completo, e-mail, celular) que está numa ficha FORA do alcance dele (portão de 09/12/2026). A resposta diz "o caso
// foi enviado à Secretaria Geral": por isso o caso TEM de nascer. A congregação que pediu vem do pedido; entra no caso só se existir e estiver no alcance de
// quem confere (a Geral: qualquer uma que exista); senão o caso fica sem ela (quem conferiu continua em PedidoPor). Erro ao gravar sobe (nunca é engolido).
async function registrarCasoForaDoEscopo(rq, visao, { tipo, membroIdExistente, congregacaoId = null, nome = null, nascimento = null }) {
  const c = congregacaoId ? await lerCongregacao(rq, congregacaoId) : null;
  const concessoes = visao && Array.isArray(visao._daVisao) && visao._daVisao.length > 1 ? visao._daVisao : [visao];
  const noAlcance = !!c && (ehGeral(visao) || concessoes.some((k) => auth.estaNoEscopo(k, c.nome)));
  await registrarCaso(rq, { tipo, membroIdExistente, congregacaoQuePediuId: noAlcance ? c.congregacaoId : null, pedidoPor: Number(visao && visao.membroId) || null,
    nome: typeof nome === "string" ? nome.trim() || null : null, nascimento: nascimento || null });
}

// ---------------------------------------------------------------- a fila: processar um pré-cadastro (o aceite automático)
// porQuem/como: quem resolveu (null/AUTOMATICO no aceite sozinho; o membroId e LOCAL/GERAL quando a secretaria completou ou aceitou).
// naoERepeticao: a secretaria conferiu que nome e nascimento parecidos NÃO são a mesma pessoa. responsavelConfirmado: o menor tem o consentimento do responsável.
// ate: o PRAZO do trabalho (o formulário do site passa o fim do tempo fixo da resposta menos a folga). O que não couber nele — a espera da trava do CPF, ou
// qualquer passo depois dela — é desfeito (é uma transação só) e sai PrazoEsgotado: o pré-cadastro fica na fila sem avaliar (PENDENTE sem pendência), para
// a secretaria aceitar ou para o reenvio do mesmo envio. Sem prazo, a trava espera até 12 s (matriculaNova.ESPERA_TRAVA_MS, abaixo do corte do driver).
// #370: a congregação é travada antes de tudo; a fechada não recebe ninguém (a pendência CONGREGACAO_FECHADA). Se o fechamento passou o cadastro para outra
// enquanto este esperava, nada se grava e a avaliação recomeça com a congregação de agora.
async function processar(pool, id, opcoes = {}) {
  for (let vez = 0; vez < 3; vez++) {
    const r = await avaliar(pool, id, opcoes);
    if (!r.mudouDeCongregacao) return r;
  }
  return { sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU };
}
async function avaliar(pool, id, { porQuem = null, como = "AUTOMATICO", naoERepeticao = false, responsavelConfirmado = false, versaoLida = null, ate = null }) {
  return emTransacao(pool, async (t, rq) => {
    const travarCpf = (recurso) => travar(rq, recurso, esperaDaTrava(ate, matriculaNova.ESPERA_TRAVA_MS), { comPrazo: ate != null });
    const base = (await rq().input("id", sql.Int, id).query("SELECT Cpf, CongregacaoId FROM PreCadastros WHERE PreCadastroId = @id")).recordset[0];
    if (!base) return { sucesso: false, naoExiste: true, mensagem: regras.MSG.NAO_EXISTE };
    const congregacao = await lerCongregacao(rq, base.CongregacaoId).catch((e) => { throw ate == null && e && e.code === "ETIMEOUT" ? new TravaNaoVeio(e) : e; });
    await travarCpf(base.Cpf ? `precad-cpf:${base.Cpf}` : `precad:${id}`);
    let l = (await rq().input("id", sql.Int, id).query(`SELECT p.*, CONVERT(varchar(20), CONVERT(bigint, p.Versao)) AS VersaoTexto FROM PreCadastros p WITH (UPDLOCK, HOLDLOCK) WHERE p.PreCadastroId = @id`)).recordset[0];
    if (l.Cpf && l.Cpf !== base.Cpf) await travarCpf(`precad-cpf:${l.Cpf}`);   // o CPF mudou entre a leitura e a trava (completar): trava o novo também
    if (versaoLida && String(l.VersaoTexto) !== String(versaoLida)) return { sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU };
    if (!["PENDENTE", "CORRECAO"].includes(l.Situacao)) return { sucesso: true, situacao: l.Situacao, matricula: l.MembroIdResultado == null ? null : Number(l.MembroIdResultado), jaResolvido: true };

    if (Number(l.CongregacaoId || 0) !== Number(base.CongregacaoId || 0)) return { sucesso: false, mudouDeCongregacao: true };

    const hoje = hojeBrasilia();
    const dados = { nome: l.Nome, cpf: l.Cpf ? String(l.Cpf).trim() : null, email: l.Email, telefone: l.Telefone,
      dataNascimento: l.DataNascimento ? new Date(l.DataNascimento).toISOString().slice(0, 10) : null, sexo: l.Sexo ? String(l.Sexo).trim() : null,
      estadoCivil: l.EstadoCivil, congregacaoId: l.CongregacaoId == null ? null : Number(l.CongregacaoId) };
    const responsavel = !!(responsavelConfirmado || l.ResponsavelConfirmado);
    const repeticaoConferida = !!(naoERepeticao || l.RepeticaoConferida);
    const pend = regras.pendenciasSemBanco(dados, { hojeISO: hoje, responsavelConfirmado: responsavel });
    if (congregacao && !congregacao.ativa) pend.push("CONGREGACAO_FECHADA");
    let situacao = "PENDENTE", membroRep = null, preRep = null, congregacaoDaFichaRep = null;
    if (dados.cpf) {
      const f = (await rq().input("cpf", sql.Char(11), dados.cpf).query("SELECT TOP 1 MembroId, CongregacaoId FROM MembroReferencia WHERE Cpf = @cpf")).recordset[0];
      if (f) { situacao = "CORRECAO"; membroRep = Number(f.MembroId); congregacaoDaFichaRep = f.CongregacaoId == null ? null : Number(f.CongregacaoId); pend.push("CPF_REPETIDO"); }
      else {
        const o = (await rq().input("cpf", sql.Char(11), dados.cpf).input("id", sql.Int, id)
          .query(`SELECT TOP 1 PreCadastroId FROM PreCadastros WHERE Cpf = @cpf AND Situacao IN (${ABERTAS}) AND PreCadastroId < @id ORDER BY PreCadastroId`)).recordset[0];
        if (o) { situacao = "CORRECAO"; preRep = Number(o.PreCadastroId); pend.push("CPF_EM_OUTRO_PRECADASTRO"); }
      }
    }
    // #124 (04/12/2026, "tudo trava"): o nome completo, o e-mail e o celular de outra ficha (comparados como a migração 190) também mandam para CORREÇÃO, com a
    // ficha mais antiga que os tem (a do CPF vem primeiro). "Não é a mesma pessoa" não libera o nome igual: o nome completo não repete. A faixa do nome fica
    // travada até o fim desta transação (o nome não tem índice único): outro cadastro com o mesmo nome no mesmo instante espera e, depois, encontra a ficha.
    const repetidos = await dadosUnicosDb.procurar(rq, { nome: dados.nome, email: dados.email, telefone: dados.telefone }, { travar: true });
    for (const [campo, f] of repetidos) {
      pend.push(PEND_REPETIDO[campo]);
      if (membroRep == null && preRep == null) { membroRep = f.membroId; congregacaoDaFichaRep = f.congregacaoId; }
    }
    if (repetidos.size) situacao = "CORRECAO";
    if (situacao !== "CORRECAO" && dados.nome && dados.dataNascimento && !repeticaoConferida) {
      const candidatos = (await rq().input("n", sql.Date, dados.dataNascimento).query("SELECT MembroId, Nome FROM MembroReferencia WHERE DataNascimento = @n")).recordset;
      if (candidatos.some((c) => regras.nomesParecidos(c.Nome, dados.nome))) pend.push("POSSIVEL_REPETICAO");
    }

    // quem vem pelo site não entra sozinho (28/12/2026): sem outra pendência, espera a secretaria aceitar (porQuem: alguém dela está aceitando ou completando)
    if (l.Origem === "SITE" && porQuem == null && !pend.length) pend.push("VEIO_DO_SITE");

    const gravarEstado = async (sit, pendencias, mr, pr) => {
      await rq().input("id", sql.Int, id).input("s", sql.NVarChar(12), sit).input("p", sql.NVarChar(300), pendencias.length ? pendencias.join(",") : null)
        .input("mr", sql.Int, mr).input("pr", sql.Int, pr).input("resp", sql.Bit, responsavel).input("rep", sql.Bit, repeticaoConferida)
        .query(`UPDATE PreCadastros SET Situacao = @s, Pendencias = @p, MembroIdRepetido = @mr, PreCadastroRepetidoId = @pr, ResponsavelConfirmado = @resp,
                  RepeticaoConferida = @rep, AtualizadoEm = SYSUTCDATETIME() WHERE PreCadastroId = @id`);
    };
    const avisarGeralSeFora = async (mr, congregacaoDaFicha) => {
      // a ficha repetida está noutra congregação: o caso vai também à Secretaria Geral (a local talvez não alcance a outra ficha)
      if (mr && congregacaoDaFicha !== dados.congregacaoId) {
        await registrarCaso(rq, { tipo: "PRECADASTRO_REPETIDO", membroIdExistente: mr, congregacaoQuePediuId: dados.congregacaoId, pedidoPor: l.CriadoPor == null ? null : Number(l.CriadoPor),
          preCadastroId: id, nome: dados.nome, nascimento: dados.dataNascimento });
      }
    };

    if (pend.length || situacao === "CORRECAO") {
      await gravarEstado(situacao, pend, membroRep, preRep);
      await avisarGeralSeFora(membroRep, congregacaoDaFichaRep);
      return { sucesso: true, situacao, pendencias: pend };
    }

    // ---- sem pendência: entra sozinho (a ficha nova, como CONGREGADO, com a matrícula gerada) ----
    // A trava das matrículas (23/11/2026, shared/matriculaNova.js): antes da importação do sistema pago concluída, nada de ficha nova (nada foi gravado: desfaz)
    if (!(await matriculaNova.matriculasLiberadas(rq))) return { sucesso: false, travada: true, mensagem: matriculaNova.MSG_TRAVADA };
    // #143: o número sai debaixo da trava da matrícula nova (a mesma do "Cadastrar"), depois da trava do nome acima; a que não vem desfaz tudo (fica na fila)
    await travar(rq, matriculaNova.TRAVA_MATRICULA_NOVA, esperaDaTrava(ate, matriculaNova.ESPERA_TRAVA_MS), { comPrazo: ate != null });
    let matricula = null;
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const numero = await matriculaNova.proximaMatricula(rq);
      await rq().query("SAVE TRANSACTION antesDaFicha");
      try {
        await rq().input("id", sql.Int, numero).input("nome", sql.NVarChar(200), dados.nome).input("c", sql.Int, dados.congregacaoId)
          .input("nasc", sql.Date, dados.dataNascimento).input("sexo", sql.NChar(1), dados.sexo).input("ec", sql.NVarChar(20), dados.estadoCivil)
          .input("email", sql.NVarChar(150), dados.email).input("tel", sql.NVarChar(20), dados.telefone).input("cpf", sql.Char(11), dados.cpf)
          .query(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Sexo, EstadoCivil, Email, Telefone, Cpf)
                  VALUES (@id, @nome, @c, N'ATIVO', N'CONGREGADO', @nasc, @sexo, @ec, @email, @tel, @cpf);
                  DELETE FROM MatriculasLivres WHERE MembroId = @id;`);
        matricula = numero;
        break;
      } catch (e) {
        await rq().query("IF XACT_STATE() = 1 ROLLBACK TRANSACTION antesDaFicha");
        if (matriculaNova.ehCpfRepetido(e)) {
          // outro cadastro gravou o mesmo CPF no meio: vai para CORREÇÃO com a ficha que acabou de nascer
          const f = (await rq().input("cpf", sql.Char(11), dados.cpf).query("SELECT TOP 1 MembroId, CongregacaoId FROM MembroReferencia WHERE Cpf = @cpf")).recordset[0];
          const mr = f ? Number(f.MembroId) : null;
          if (!mr) throw e;
          await gravarEstado("CORRECAO", ["CPF_REPETIDO"], mr, null);
          await avisarGeralSeFora(mr, f.CongregacaoId == null ? null : Number(f.CongregacaoId));
          return { sucesso: true, situacao: "CORRECAO", pendencias: ["CPF_REPETIDO"] };
        }
        const campoRep = dadosUnicos.campoRepetidoDoErro(e);
        if (campoRep === "email" || campoRep === "telefone") {
          // #124: outro cadastro gravou o mesmo e-mail (ou celular) no meio: vai para CORREÇÃO com a ficha que acabou de nascer
          const f = (await dadosUnicosDb.procurar(rq, { [campoRep]: dados[campoRep] })).get(campoRep);
          if (!f) throw e;
          await gravarEstado("CORRECAO", [PEND_REPETIDO[campoRep]], f.membroId, null);
          await avisarGeralSeFora(f.membroId, f.congregacaoId);
          return { sucesso: true, situacao: "CORRECAO", pendencias: [PEND_REPETIDO[campoRep]] };
        }
        if (!matriculaNova.ehMatriculaRepetida(e)) throw e;   // a matrícula foi tomada por outro cadastro no mesmo instante: pede o próximo número
      }
    }
    if (!matricula) throw new Error("não foi possível gerar a matrícula do pré-cadastro");
    await rq().input("id", sql.Int, id).input("m", sql.Int, matricula).input("por", sql.Int, porQuem).input("como", sql.NVarChar(12), como)
      .input("resp", sql.Bit, responsavel).input("rep", sql.Bit, repeticaoConferida)
      .query(`UPDATE PreCadastros SET Situacao = N'ACEITO', Pendencias = NULL, MembroIdResultado = @m, MembroIdRepetido = NULL, PreCadastroRepetidoId = NULL,
                ResponsavelConfirmado = @resp, RepeticaoConferida = @rep, DecididoEm = SYSUTCDATETIME(), DecididoPor = @por, DecididoComo = @como,
                AtualizadoEm = SYSUTCDATETIME() WHERE PreCadastroId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: matricula, acao: "Cadastrou pessoa pelo pré-cadastro", usuarioId: porQuem,
      dadosDepois: { preCadastroId: id, origem: l.Origem, congregacaoId: dados.congregacaoId, aceite: como, cpf: ficha.mascararCpf(dados.cpf) } });
    return { sucesso: true, situacao: "ACEITO", matricula };
  }, { ate });
}

// ---------------------------------------------------------------- lançar (líder, secretaria ou o site)
async function inserir(pool, dados, { origem, criadoPor = null, consentimento = null, origemHash = null }) {
  const r = await pool.request().input("o", sql.NVarChar(12), origem).input("por", sql.Int, criadoPor).input("c", sql.Int, dados.congregacaoId)
    .input("nome", sql.NVarChar(200), dados.nome).input("cpf", sql.Char(11), dados.cpf).input("email", sql.NVarChar(150), dados.email)
    .input("tel", sql.NVarChar(20), dados.telefone).input("nasc", sql.Date, dados.dataNascimento).input("sexo", sql.NChar(1), dados.sexo)
    .input("ec", sql.NVarChar(20), dados.estadoCivil).input("cv", sql.NVarChar(20), consentimento ? consentimento.versao : null)
    .input("cb", sql.NVarChar(30), consentimento ? consentimento.base : null).input("h", sql.Char(16), origemHash)
    .query(`INSERT INTO PreCadastros (Origem, CriadoPor, CongregacaoId, Nome, Cpf, Email, Telefone, DataNascimento, Sexo, EstadoCivil, ConsentimentoVersao, ConsentimentoBase,
              ConsentimentoEm, OrigemHash)
            OUTPUT INSERTED.PreCadastroId
            VALUES (@o, @por, @c, @nome, @cpf, @email, @tel, @nasc, @sexo, @ec, @cv, @cb, CASE WHEN @cv IS NULL THEN NULL ELSE SYSUTCDATETIME() END, @h)`);
  return Number(r.recordset[0].PreCadastroId);
}

// ---------------------------------------------------------------- o formulário do site ("Quero me cadastrar")
// O identificador de UM envio do formulário (a página gera 32 letras hexadecimais ao acaso; o mesmo envio repetido traz o mesmo).
const ENVIO_ID = /^[0-9a-f]{32}$/;
const TRAVA_DO_SITE = "precad-site:limites";

// Grava o pré-cadastro do site NUMA transação, debaixo de uma trava só do formulário público (sp_getapplock, dona a transação), na ordem:
//  1. o mesmo envio já gravado (EnvioId)? devolve ele, sem contar nem gravar de novo (o reenvio depois de um prazo esgotado não duplica);
//  2. a contagem da última hora e a do dia de Belém (#338), da conexão e no total — o limite mora no banco e vale para todas as instâncias. A da conexão no
//     dia vem antes: quem passa dela espera sozinho. O descartado como cadastro falso sai do total do dia, e continua contando para a conexão;
//  3. a congregação, travada até o fim (#336): quem a fecha no mesmo instante espera; se ela já fechou, nada se grava;
//  4. a gravação.
// Revisão de 20/11/2026: a contagem e a gravação andavam separadas e uma rajada passava dos limites. A trava serializa só os envios do site (alguns
// milissegundos cada; o limite é de 600 por hora): a fila, a secretaria e o líder não esperam por ela, e a tabela não fica travada. O índice único
// UX_PreCadastros_Envio (migração 184) é a última trava do envio repetido.
// ate: o PRAZO (o fim do tempo fixo da resposta menos a folga). A gravação que não couber nele é desfeita e sai PrazoEsgotado: nada gravado, e a rota
// responde "envie de novo" no mesmo tempo fixo (o reenvio do mesmo envio não duplica, se a confirmação tiver chegado ao banco no último instante).
// Devolve { id, repetido, avaliado, doDia } (avaliado: o processamento já passou por ele — não está PENDENTE sem pendência; doDia: quantos contam hoje,
// com este; não vem no repetido) ou { limite: true, e daConexaoNoDia ou doDia: true se foi um dos do dia }
// ou { congregacaoInvalida: true } (não existe ou fechou).
async function inserirDoSite(pool, dados, { envioId, consentimento, origemHash = null, conferirAtencao = false, porConexaoHora, porConexaoDia, totalHora, tetoDia, esperaMs = 10000, ate = null }) {
  if (typeof envioId !== "string" || !ENVIO_ID.test(envioId)) throw new Error("inserirDoSite: envioId inválido");
  const lerRepetido = async (rq) => {
    const l = (await rq().input("e", sql.Char(32), envioId).query("SELECT PreCadastroId, Situacao, Pendencias FROM PreCadastros WHERE EnvioId = @e")).recordset[0];
    return l ? { id: Number(l.PreCadastroId), repetido: true, avaliado: !(l.Situacao === "PENDENTE" && l.Pendencias == null) } : null;
  };
  try {
    return await emTransacao(pool, async (t, rq) => {
      await travar(rq, TRAVA_DO_SITE, esperaDaTrava(ate, esperaMs), { comPrazo: ate != null });
      const repetido = await lerRepetido(rq);
      if (repetido) return repetido;
      const c = (await rq().input("h", sql.Char(16), origemHash).input("dia", sql.DateTime2, regras.janelaDosSozinhos().hoje)
        .input("falso", sql.NVarChar(300), regras.MOTIVO_FALSO).query(`
        DECLARE @hora DATETIME2 = DATEADD(HOUR, -1, SYSUTCDATETIME());
        SELECT COUNT(CASE WHEN CriadoEm >= @hora THEN 1 END) AS total, COUNT(CASE WHEN CriadoEm >= @hora AND OrigemHash = @h THEN 1 END) AS daOrigem,
               COUNT(CASE WHEN CriadoEm >= @dia AND OrigemHash = @h THEN 1 END) AS daOrigemNoDia,
               COUNT(CASE WHEN CriadoEm >= @dia AND NOT (Situacao = N'DESCARTADO' AND ISNULL(MotivoDescarte, N'') = @falso) THEN 1 END) AS doDia
        FROM PreCadastros WHERE Origem = N'SITE' AND CriadoEm >= CASE WHEN @dia < @hora THEN @dia ELSE @hora END`)).recordset[0];
      if (origemHash && Number(c.daOrigemNoDia || 0) >= porConexaoDia) return { limite: true, daConexaoNoDia: true };
      if (Number(c.doDia || 0) >= tetoDia) return { limite: true, doDia: true };
      if (Number(c.total || 0) >= totalHora || (origemHash && Number(c.daOrigem || 0) >= porConexaoHora)) return { limite: true };
      const cong = await lerCongregacao(rq, dados.congregacaoId);
      if (!cong || !cong.ativa) return { congregacaoInvalida: true };
      const r = await rq().input("c", sql.Int, dados.congregacaoId)
        .input("nome", sql.NVarChar(200), dados.nome).input("cpf", sql.Char(11), dados.cpf).input("email", sql.NVarChar(150), dados.email)
        .input("tel", sql.NVarChar(20), dados.telefone).input("nasc", sql.Date, dados.dataNascimento).input("sexo", sql.NChar(1), dados.sexo)
        .input("ec", sql.NVarChar(20), dados.estadoCivil).input("cv", sql.NVarChar(20), consentimento.versao).input("cb", sql.NVarChar(30), consentimento.base)
        .input("h", sql.Char(16), origemHash).input("e", sql.Char(32), envioId).input("at", sql.Bit, conferirAtencao)
        .query(`INSERT INTO PreCadastros (Origem, CongregacaoId, Nome, Cpf, Email, Telefone, DataNascimento, Sexo, EstadoCivil, ConsentimentoVersao, ConsentimentoBase,
                  ConsentimentoEm, OrigemHash, EnvioId, ConferirAtencao)
                OUTPUT INSERTED.PreCadastroId
                VALUES (N'SITE', @c, @nome, @cpf, @email, @tel, @nasc, @sexo, @ec, @cv, @cb, SYSUTCDATETIME(), @h, @e, @at)`);
      return { id: Number(r.recordset[0].PreCadastroId), repetido: false, avaliado: false, doDia: Number(c.doDia || 0) + 1 };
    }, { ate });
  } catch (e) {
    // o mesmo envio gravado no mesmo instante por outro caminho (a trava deveria impedir; o índice único garante): é o mesmo envio
    if (!violouUnico(e, "UX_PreCadastros_Envio")) throw e;
    let repetido;
    try { repetido = await lerRepetido(() => pedidoNoPrazo(pool, ate)); } catch (e2) { throw ate != null && e2 && e2.code === "ETIMEOUT" ? new PrazoEsgotado(e2) : e2; }
    if (!repetido) throw e;
    return repetido;
  }
}

// ---------------------------------------------------------------- a secretaria: completar, aceitar, descartar
// Completar: os campos mandados substituem os do pré-cadastro (a congregação, só a Geral muda); depois processa (sem pendência, entra sozinho).
async function completar(pool, { id, campos, papel, por, versaoLida, naoERepeticao = false, responsavelConfirmado = false }) {
  const r = await emTransacao(pool, async (t, rq) => {
    // a congregação nova é travada antes do cadastro, como em toda a fila
    const pedida = regras.lerCongregacaoId(campos.congregacaoId);
    const destino = pedida.ok && papel === "GERAL" ? await lerCongregacao(rq, pedida.valor) : null;
    const l = (await rq().input("id", sql.Int, id).query(`SELECT *, CONVERT(varchar(20), CONVERT(bigint, Versao)) AS VersaoTexto FROM PreCadastros WITH (UPDLOCK, HOLDLOCK) WHERE PreCadastroId = @id`)).recordset[0];
    if (!l) return { sucesso: false, mensagem: regras.MSG.NAO_EXISTE };
    if (!["PENDENTE", "CORRECAO"].includes(l.Situacao)) return { sucesso: false, conflito: true, mensagem: regras.MSG.JA_RESOLVIDO };
    if (versaoLida && String(l.VersaoTexto) !== String(versaoLida)) return { sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU };
    const atual = { nome: l.Nome, cpf: l.Cpf ? String(l.Cpf).trim() : null, email: l.Email, telefone: l.Telefone,
      dataNascimento: l.DataNascimento ? new Date(l.DataNascimento).toISOString().slice(0, 10) : null, sexo: l.Sexo ? String(l.Sexo).trim() : null,
      estadoCivil: l.EstadoCivil, congregacaoId: l.CongregacaoId == null ? null : Number(l.CongregacaoId) };
    const novo = { ...atual };
    for (const k of ["nome", "cpf", "email", "telefone", "dataNascimento", "sexo", "estadoCivil", "congregacaoId"]) if (Object.prototype.hasOwnProperty.call(campos, k)) novo[k] = campos[k];
    const lido = regras.lerEntrada(novo, { hojeISO: hojeBrasilia() });
    if (!lido.ok) return { sucesso: false, mensagem: lido.mensagem };
    const d = lido.dados;
    if (d.congregacaoId !== atual.congregacaoId && papel !== "GERAL") return { sucesso: false, proibido: true, mensagem: regras.MSG.SO_GERAL_CONGREGACAO };
    if (d.congregacaoId !== atual.congregacaoId && !(destino && destino.ativa)) return { sucesso: false, mensagem: "Congregação inválida." };
    const cpfMudou = d.cpf !== atual.cpf;
    await rq().input("id", sql.Int, id).input("c", sql.Int, d.congregacaoId).input("nome", sql.NVarChar(200), d.nome).input("cpf", sql.Char(11), d.cpf)
      .input("email", sql.NVarChar(150), d.email).input("tel", sql.NVarChar(20), d.telefone).input("nasc", sql.Date, d.dataNascimento)
      .input("sexo", sql.NChar(1), d.sexo).input("ec", sql.NVarChar(20), d.estadoCivil).input("limpa", sql.Bit, cpfMudou)
      .query(`UPDATE PreCadastros SET CongregacaoId = @c, Nome = @nome, Cpf = @cpf, Email = @email, Telefone = @tel, DataNascimento = @nasc, Sexo = @sexo,
                EstadoCivil = @ec, AtualizadoEm = SYSUTCDATETIME(),
                Situacao = CASE WHEN @limpa = 1 THEN N'PENDENTE' ELSE Situacao END,
                MembroIdRepetido = CASE WHEN @limpa = 1 THEN NULL ELSE MembroIdRepetido END,
                PreCadastroRepetidoId = CASE WHEN @limpa = 1 THEN NULL ELSE PreCadastroRepetidoId END
              WHERE PreCadastroId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "PreCadastros", registroId: id, acao: "Completou pré-cadastro", usuarioId: por,
      dadosDepois: { campos: Object.keys(campos).filter((k) => k !== "cpf"), cpfAlterado: cpfMudou, cpf: cpfMudou ? ficha.mascararCpf(d.cpf) : undefined } });
    return { sucesso: true };
  });
  if (!r.sucesso) return r;
  return processar(pool, id, { porQuem: por, como: papel, naoERepeticao, responsavelConfirmado });
}

async function descartar(pool, { id, papel, por, motivo, versaoLida }) {
  const m = regras.motivoLimpo(motivo);
  if (!m) return { sucesso: false, mensagem: regras.MSG.MOTIVO_DESCARTE };
  return emTransacao(pool, async (t, rq) => {
    const l = (await rq().input("id", sql.Int, id).query(`SELECT Situacao, CONVERT(varchar(20), CONVERT(bigint, Versao)) AS VersaoTexto FROM PreCadastros WITH (UPDLOCK, HOLDLOCK) WHERE PreCadastroId = @id`)).recordset[0];
    if (!l) return { sucesso: false, mensagem: regras.MSG.NAO_EXISTE };
    if (!["PENDENTE", "CORRECAO"].includes(l.Situacao)) return { sucesso: false, conflito: true, mensagem: regras.MSG.JA_RESOLVIDO };
    if (versaoLida && String(l.VersaoTexto) !== String(versaoLida)) return { sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU };
    await rq().input("id", sql.Int, id).input("por", sql.Int, por).input("como", sql.NVarChar(12), papel).input("m", sql.NVarChar(300), m)
      .query(`UPDATE PreCadastros SET Situacao = N'DESCARTADO', MembroIdRepetido = NULL, PreCadastroRepetidoId = NULL, MotivoDescarte = @m, DecididoEm = SYSUTCDATETIME(),
                DecididoPor = @por, DecididoComo = @como, AtualizadoEm = SYSUTCDATETIME() WHERE PreCadastroId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "PreCadastros", registroId: id, acao: "Descartou pré-cadastro", usuarioId: por, dadosDepois: { motivo: m } });
    return { sucesso: true, situacao: "DESCARTADO" };
  });
}

// Descartar vários de uma vez (#338): só os que vieram pelo site e que a pessoa pode resolver, cada um na versão que ela viu. O que outra pessoa resolveu ou
// mudou no meio fica como está, e a resposta diz quantos ficaram. Uma transação só, com uma linha na trilha para cada um, como no descarte de um.
const VARIOS_MAX = 200;
function lerVarios(itens) {
  if (!Array.isArray(itens) || !itens.length || itens.length > VARIOS_MAX) return null;
  const porId = new Map();
  for (const i of itens) {
    if (!i || !Number.isInteger(i.id) || i.id <= 0 || i.id > 2147483647 || typeof i.versao !== "string" || !/^\d{1,20}$/.test(i.versao)) return null;
    porId.set(i.id, i.versao);
  }
  return porId;
}
async function descartarVarios(pool, visao, { itens, por, motivo }) {
  const pedidos = lerVarios(itens);
  if (!pedidos) return { sucesso: false, mensagem: regras.MSG.VARIOS_INVALIDO };
  const m = regras.motivoLimpo(motivo);
  if (!m) return { sucesso: false, mensagem: regras.MSG.MOTIVO_DESCARTE };
  return emTransacao(pool, async (t, rq) => {
    const linhas = (await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify([...pedidos.keys()])).query(`
      SELECT p.PreCadastroId, p.Origem, p.Situacao, CONVERT(varchar(20), CONVERT(bigint, p.Versao)) AS VersaoTexto, c.Nome AS CongregacaoNome
      FROM PreCadastros p WITH (UPDLOCK, HOLDLOCK) LEFT JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId
      WHERE p.PreCadastroId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) ORDER BY p.PreCadastroId`)).recordset.filter((l) => visivelPara(visao, l));
    const minhas = linhas.filter((l) => papelParaResolver(visao, l));
    if (linhas.length && !minhas.length) return { sucesso: false, proibido: true, mensagem: regras.MSG.QUEM_RESOLVE };
    const ids = minhas.filter((l) => l.Origem === "SITE" && ["PENDENTE", "CORRECAO"].includes(l.Situacao) && String(l.VersaoTexto) === pedidos.get(Number(l.PreCadastroId)))
      .map((l) => Number(l.PreCadastroId));
    if (!ids.length) return { sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU };
    await rq().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids)).input("por", sql.Int, por).input("como", sql.NVarChar(12), ehGeral(visao) ? "GERAL" : "LOCAL")
      .input("m", sql.NVarChar(300), m).query(`UPDATE PreCadastros SET Situacao = N'DESCARTADO', MembroIdRepetido = NULL, PreCadastroRepetidoId = NULL, MotivoDescarte = @m,
        DecididoEm = SYSUTCDATETIME(), DecididoPor = @por, DecididoComo = @como, AtualizadoEm = SYSUTCDATETIME()
        WHERE PreCadastroId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`);
    await registrarAuditoriaEmLoteNaTransacao(t, "PreCadastros", ids.map((id) => ({ registroId: id, acao: "Descartou pré-cadastro", usuarioId: por, dadosDepois: { motivo: m, juntoCom: ids.length } })));
    return { sucesso: true, descartados: ids.length, ficaram: pedidos.size - ids.length };
  });
}

// ---------------------------------------------------------------- a fila (listar), no escopo
const POR_PAGINA_MAX = 50;
// A tela da fila pede sempre do começo, com o "Ver mais" aumentando o tamanho (50, 100, 150...): numa leitura só, quem sai da fila no meio não faz ninguém
// ser pulado nem repetido (com páginas separadas, faria). O teto é o que a esteira mostra de uma vez.
const TETO = { fila: 1000, sozinhos: 1000, descartados: 1000 };
async function listar(pool, visao, { caixa = "fila", pagina = 1, porPagina = 30 } = {}) {
  const pg = Math.min(Math.max(parseInt(pagina, 10) || 1, 1), 100000);
  const pp = Math.min(Math.max(parseInt(porPagina, 10) || 30, 1), TETO[caixa] || POR_PAGINA_MAX);
  const pedido = pool.request();
  const condEscopo = ehGeral(visao) ? null : await condicaoSqlEscopoCongregacao(pool, visao, pedido, "p.CongregacaoId");
  if (condEscopo === "") return { itens: [], total: 0, pagina: pg, porPagina: pp };
  // #281: "sozinhos" = o aceite automático dos últimos 7 dias, os mais novos primeiro, e quantos deles são de hoje (contados aqui: a página tem teto).
  // #100: com eles, quem veio pelo site e a secretaria aceitou: também espera que ela passe a matrícula. "descartados": os dos mesmos 7 dias, para achar um engano
  const sozinhos = caixa === "sozinhos", dos7Dias = sozinhos || caixa === "descartados";
  const situacoes = sozinhos || caixa === "aceitos" ? "N'ACEITO'" : caixa === "descartados" ? "N'DESCARTADO'" : ABERTAS;
  const onde = `WHERE p.Situacao IN (${situacoes})${sozinhos ? " AND (p.DecididoComo = N'AUTOMATICO' OR p.Origem = N'SITE')" : ""}${dos7Dias ? " AND p.DecididoEm >= @desde" : ""}${condEscopo ? ` AND ${condEscopo}` : ""}`;
  const ordem = dos7Dias ? "p.DecididoEm DESC, p.PreCadastroId DESC" : "CASE p.Situacao WHEN N'CORRECAO' THEN 0 ELSE 1 END, p.CriadoEm, p.PreCadastroId";
  if (dos7Dias) {
    const janela = regras.janelaDosSozinhos();
    pedido.input("desde", sql.DateTime2, janela.desde);
    if (sozinhos) pedido.input("hoje", sql.DateTime2, janela.hoje);
  }
  pedido.input("pular", sql.Int, (pg - 1) * pp).input("trazer", sql.Int, pp);
  const r = await pedido.query(`SELECT COUNT(*) AS total${sozinhos ? ", COUNT(CASE WHEN p.DecididoEm >= @hoje THEN 1 END) AS hoje" : ""} FROM PreCadastros p ${onde};
    SELECT ${COLUNAS} ${DE} ${onde} ORDER BY ${ordem} OFFSET @pular ROWS FETCH NEXT @trazer ROWS ONLY`);
  const itens = r.recordsets[1].filter((l) => visivelPara(visao, l)).map((l) => mapear(l, visao));   // segunda trava (o banco filtrou pela união dos escopos)
  const { total, hoje } = r.recordsets[0][0];
  return { itens, total: Number(total), pagina: pg, porPagina: pp, ...(sozinhos ? { hoje: Number(hoje) } : {}) };
}
// Os que EU lancei (o professor/líder acompanha só os seus: o nome e a situação — sem CPF nem contato).
async function meus(pool, membroId) {
  const r = await pool.request().input("m", sql.Int, membroId).query(`
    SELECT TOP 50 p.PreCadastroId, p.Nome, c.Nome AS CongregacaoNome, p.Situacao, p.CriadoEm, p.DecididoEm FROM PreCadastros p
    LEFT JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId WHERE p.CriadoPor = @m ORDER BY p.PreCadastroId DESC`);
  return r.recordset.map((l) => ({ preCadastroId: Number(l.PreCadastroId), nome: l.Nome, congregacao: l.CongregacaoNome,
    situacao: l.Situacao === "ACEITO" ? "ACEITO" : l.Situacao === "DESCARTADO" ? "DESCARTADO" : "NA_FILA", criadoEm: l.CriadoEm, decididoEm: l.DecididoEm }));
}

// ---------------------------------------------------------------- a conferência ao digitar (cadastro pelo sistema)
// cpf (texto, pode vir mascarado/incompleto), nome, dataNascimento, congregacaoId (onde a pessoa vai ser cadastrada), excluirMembroId (a ficha em edição).
// CPF que já existe NÃO deixa concluir: no escopo de quem cadastra, devolve a ficha (para ir até ela); FORA do escopo, devolve só que já tem cadastro e REGISTRA o caso
// para a Secretaria Geral — sem nome, congregação ou matrícula da outra ficha. Nome + nascimento parecidos: só aviso, e só das fichas que quem cadastra alcança.
// #124 (04/12/2026): também o nome completo, o e-mail e o celular de outra ficha (shared/dadosUnicosDb.js, a mesma régua): `repetidos` e bloqueia.
async function conferir(pool, visao, { cpf, nome, dataNascimento, congregacaoId = null, excluirMembroId = null, soCpf = false, email = null, telefone = null }) {
  const saida = { cpf: { situacao: "SEM_CPF" }, parecidos: [], repetidos: [], bloqueia: false };
  // só a data que a ficha aceitaria (um dia que existe, de 1900 em diante, não no futuro) vai ao banco; outra qualquer fica de fora (as rotas já recusam antes)
  const nascimento = dataNascimento && !conferirDatasDaFicha({ dataNascimento }, hojeBrasilia()) ? dataNascimento : null;
  const c = ficha.lerCpf(cpf);
  if (cpf !== undefined && cpf !== null && String(cpf).trim() !== "") {
    if (!c.ok) saida.cpf = { situacao: "INVALIDO", mensagem: c.mensagem };
    else {
      const f = (await pool.request().input("cpf", sql.Char(11), c.cpf).input("ex", sql.Int, excluirMembroId).query(`
        SELECT TOP 1 m.MembroId, m.Nome, cg.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome FROM MembroReferencia m
        LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
        WHERE m.Cpf = @cpf AND (@ex IS NULL OR m.MembroId <> @ex)`)).recordset[0];
      if (!f) saida.cpf = { situacao: "LIVRE" };
      else if (ehGeral(visao) || noEscopoDaPessoa(visao, f.CongregacaoNome, f.ExtensaoNome)) {
        saida.cpf = { situacao: "NO_ESCOPO", matricula: Number(f.MembroId), nome: f.Nome, congregacao: f.CongregacaoNome,
          mensagem: `Este CPF já está na ficha de ${f.Nome} (matrícula ${f.MembroId}). Abra essa ficha em vez de cadastrar de novo.` };
        saida.bloqueia = true;
      } else {
        await registrarCasoForaDoEscopo(() => pool.request(), visao, { tipo: "CPF_FORA_DO_ESCOPO", membroIdExistente: Number(f.MembroId), congregacaoId, nome, nascimento });
        saida.cpf = { situacao: "FORA_DO_ESCOPO", mensagem: regras.MSG.CPF_FORA_DO_ESCOPO, enviadoGeral: true };
        saida.bloqueia = true;
      }
    }
  }
  if (!soCpf) {
    const nomeCompleto = typeof nome === "string" && nome.trim().length >= 2 ? nome : null;
    const u = await dadosUnicosDb.conferir(pool, visao, { nome: nomeCompleto, email: typeof email === "string" ? email : null, telefone: typeof telefone === "string" ? telefone : null },
      { excluirMembroId, congregacaoId, nomeInformado: nomeCompleto, nascimento });
    saida.repetidos = u.repetidos;
    if (u.bloqueia) saida.bloqueia = true;
  }
  if (!soCpf && typeof nome === "string" && nome.trim().length >= 2 && nascimento) {
    const r = await pool.request().input("n", sql.Date, nascimento).input("ex", sql.Int, excluirMembroId).query(`
      SELECT TOP 200 m.MembroId, m.Nome, cg.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome FROM MembroReferencia m
      LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
      WHERE m.DataNascimento = @n AND (@ex IS NULL OR m.MembroId <> @ex)`);
    saida.parecidos = r.recordset.filter((l) => regras.nomesParecidos(l.Nome, nome) && (ehGeral(visao) || noEscopoDaPessoa(visao, l.CongregacaoNome, l.ExtensaoNome)))
      .slice(0, 10).map((l) => ({ matricula: Number(l.MembroId), nome: l.Nome, congregacao: l.CongregacaoNome }));
  }
  return saida;
}

// ---------------------------------------------------------------- os casos da Secretaria Geral
async function listarCasos(pool, { situacao = "ABERTO" } = {}) {
  const r = await pool.request().input("s", sql.NVarChar(12), situacao === "RESOLVIDO" ? "RESOLVIDO" : "ABERTO").query(`
    SELECT TOP 200 k.CasoId, k.Tipo, k.MembroIdExistente, m.Nome AS NomeExistente, cm.Nome AS CongregacaoExistente, k.CongregacaoQuePediuId, cp.Nome AS CongregacaoQuePediu,
           k.PedidoPor, k.PreCadastroId, k.NomeInformado, CONVERT(varchar(10), k.NascimentoInformado, 120) AS NascimentoInformado, k.Situacao, k.CriadoEm, k.ResolvidoEm, k.Nota
    FROM CasosCadastroGeral k JOIN MembroReferencia m ON m.MembroId = k.MembroIdExistente LEFT JOIN Congregacoes cm ON cm.CongregacaoId = m.CongregacaoId
    LEFT JOIN Congregacoes cp ON cp.CongregacaoId = k.CongregacaoQuePediuId WHERE k.Situacao = @s ORDER BY k.CriadoEm DESC, k.CasoId DESC`);
  return r.recordset.map((k) => ({ casoId: Number(k.CasoId), tipo: k.Tipo, fichaExistente: { matricula: Number(k.MembroIdExistente), nome: k.NomeExistente, congregacao: k.CongregacaoExistente },
    congregacaoQuePediu: k.CongregacaoQuePediu, pedidoPor: k.PedidoPor == null ? null : Number(k.PedidoPor), preCadastroId: k.PreCadastroId == null ? null : Number(k.PreCadastroId),
    nomeInformado: k.NomeInformado, nascimentoInformado: k.NascimentoInformado, situacao: k.Situacao, criadoEm: k.CriadoEm, resolvidoEm: k.ResolvidoEm, nota: k.Nota }));
}
async function resolverCaso(pool, { casoId, por, nota }) {
  const n = regras.motivoLimpo(nota);
  if (!n) return { sucesso: false, mensagem: "Diga como o caso foi resolvido." };
  const r = await pool.request().input("id", sql.Int, casoId).input("por", sql.Int, por).input("n", sql.NVarChar(500), n)
    .query(`UPDATE CasosCadastroGeral SET Situacao = N'RESOLVIDO', ResolvidoEm = SYSUTCDATETIME(), ResolvidoPor = @por, Nota = @n WHERE CasoId = @id AND Situacao = N'ABERTO'`);
  return r.rowsAffected && r.rowsAffected[0] ? { sucesso: true } : { sucesso: false, mensagem: "Caso não encontrado ou já resolvido." };
}

module.exports = { ENVIO_ID, hashOrigem, lerCongregacao, origemDeQuemLanca, mapear, lerPreCadastro, visivelPara, papelParaResolver, registrarCaso, registrarCasoForaDoEscopo, processar, inserir,
  inserirDoSite, completar, descartar, descartarVarios, listar, meus, conferir, listarCasos, resolverCaso, PrazoEsgotado, ehPrazoEsgotado, pedidoNoPrazo, ehTravaQueNaoVeio };
