// shared/nivelDoCargo.js — qual secretaria muda a situação no rol de quem tem cargo de liderança.
// Regra do responsável (25/11/2026): mudar a situação no rol (INATIVO, AFASTADO, LICENÇA, DESLIGADO, FALECIDO) ou desligar quem tem cargo é da secretaria do
// NÍVEL DAQUELE CARGO ou de cima: o cargo local, a secretaria local, a da área e a Geral; o de área, a da área e a Geral; o geral, só a Geral. Com mais de um
// cargo, vale o mais alto. "Nível" é o alcance do cargo (Lideranca.EscopoTipo); a secretaria passa quando uma concessão dela com "pessoas" tem nível de papel
// igual ou acima E cobre todas as congregações do cargo (a Extensão só cobre a própria Extensão).
const auth = require("./auth");
const { resolverEscopoCongregacoes, resolverNomeExtensao } = require("./escopo");

const ORDEM_DO_ESCOPO = { EXTENSAO: 0, CONGREGACAO: 1, AREA: 2, REGIAO: 3, QUADRANTE: 4, DISTRITO: 5 };   // GLOBAL, DEPARTAMENTO e sem tipo: 6 (o geral)
const ORDEM_DO_NIVEL = { EXTENSAO: 0, CONGREGACAO: 1, AREA: 2, REGIAO: 3, QUADRANTE: 4, DISTRITO: 5, GLOBAL: 6 };
const GERAL = 6;
const ordemDoCargo = (tipo) => (Object.prototype.hasOwnProperty.call(ORDEM_DO_ESCOPO, tipo) ? ORDEM_DO_ESCOPO[tipo] : GERAL);
const ordemDoNivel = (nivel) => (Object.prototype.hasOwnProperty.call(ORDEM_DO_NIVEL, nivel) ? ORDEM_DO_NIVEL[nivel] : -1);

// FASE 10, a Estrutura, F5 (04/12/2026): o cargo da Estrutura também dá acesso (shared/acessoPeloCargo.js), então ele conta nas duas réguas daqui, junto com as
// linhas de Lideranca: o mandato que não foi encerrado e não venceu (o do ano que vem também: o que se faz agora vale quando ele começar). Sem isso, a
// secretaria do MESMO nível geraria a senha provisória do tesoureiro da congregação e entraria com o acesso dele. O mandato vencido não conta (o cargo
// posto de novo conta de novo, desde a posse). Na MESMA consulta (uma ida ao banco); sem a tabela (o
// banco antes da migração 400), só a Lideranca. O nível do cargo da Estrutura: CONGREGACAO, AREA ou, o da Geral, GLOBAL. `dia`: o parâmetro da data (em
// todosOsCargos, @vigenteEm: lá a Lideranca vai sem data, a suspensa também conta).
const CARGOS_DA_ESTRUTURA = (colunas, dia = "@hoje") => `IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
    INSERT INTO @cargos SELECT ${colunas} FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
    WHERE em.MembroId = @id AND em.EncerradoEm IS NULL AND em.Fim >= ${dia};`;
const NIVEL_DO_CARGO_DA_ESTRUTURA = "CASE ec.Nivel WHEN N'GERAL' THEN N'GLOBAL' ELSE ec.Nivel END";

// Os cargos de liderança vigentes da pessoa (dia de Brasília). `executor`: o pool ou a transação de quem chama.
async function cargosVigentes(executor, sql, membroId, hoje) {
  const r = await executor.request().input("id", sql.Int, membroId).input("hoje", sql.Date, hoje)
    .query(`DECLARE @cargos TABLE (EscopoTipo NVARCHAR(30) NULL, EscopoId INT NULL);
            INSERT INTO @cargos SELECT l.EscopoTipo, l.EscopoId FROM Lideranca l WHERE l.MembroId = @id AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje);
            ${CARGOS_DA_ESTRUTURA("em.EscopoTipo, em.EscopoId")}
            SELECT EscopoTipo, EscopoId FROM @cargos;`);
  return (r.recordset || []).map((l) => ({ tipo: l.EscopoTipo || null, id: l.EscopoId == null ? null : Number(l.EscopoId) }));
}
// Só os da Estrutura (para quem a trava do último administrador, que lê a Lideranca, já disse "sem cargo").
async function cargosVigentesDaEstrutura(executor, sql, membroId, hoje) {
  const r = await executor.request().input("id", sql.Int, membroId).input("hoje", sql.Date, hoje)
    .query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
              SELECT em.EscopoTipo, em.EscopoId FROM EstruturaMandatos em WHERE em.MembroId = @id AND em.EncerradoEm IS NULL AND em.Fim >= @hoje;`);
  return ((r && r.recordset) || []).map((l) => ({ tipo: l.EscopoTipo || null, id: l.EscopoId == null ? null : Number(l.EscopoId) }));
}

// A concessão alcança o cargo: nível de papel igual ou acima, e todas as congregações do cargo no escopo dela. O cargo que vale para a igreja inteira (ou cujo
// escopo não resolve para nenhuma congregação) só a concessão do nível geral alcança.
function concessaoAlcanca(c, ordem, congregacoes, extensaoNome) {
  if (!c || ordemDoNivel(c.nivel) < ordem) return false;
  if (congregacoes === "TODAS" || !Array.isArray(congregacoes) || congregacoes.length === 0) return c.nivel === "GLOBAL" && c.escopoCongregacoes === "TODAS";
  return congregacoes.every((nome) => auth.estaNoEscopo(c, nome) && (!c.escopoExtensaoNome || extensaoNome === c.escopoExtensaoNome));
}

// true quando a visão de quem pede alcança todos os cargos vigentes da pessoa (sem cargo: true). `cargosLidos`: os cargos já lidos por quem chama.
async function alcancaOsCargos(pool, sql, usuario, membroId, hoje, cargosLidos) {
  const cargos = cargosLidos || (await cargosVigentes(pool, sql, membroId, hoje));
  if (cargos.length === 0) return true;
  // Só a concessão com "pessoas" conta, mesmo que quem chama passe a sessão inteira em vez da visão da permissão.
  const concessoes = auth.concessoesDaVisao(usuario).filter((c) => Array.isArray(c.permissoes) && c.permissoes.includes("pessoas"));
  for (const cargo of cargos) {
    const ordem = ordemDoCargo(cargo.tipo);
    const congregacoes = ordem === GERAL ? "TODAS" : await resolverEscopoCongregacoes(pool, cargo.tipo, cargo.id);
    const extensaoNome = cargo.tipo === "EXTENSAO" ? await resolverNomeExtensao(pool, cargo.tipo, cargo.id) : null;
    if (!concessoes.some((c) => concessaoAlcanca(c, ordem, congregacoes, extensaoNome))) return false;
  }
  return true;
}

const MENSAGEM_NIVEL = "Esta pessoa tem cargo de liderança de nível acima do seu: só a secretaria do nível do cargo (ou de cima) muda a situação dela no rol.";

// Tirar do rol ativo quem tem cargo de liderança vigente (inativar, afastar, licença, desligar, falecido) tira o acesso dele (o login exige ATIVO), e a saída
// ainda encerra os mandatos: é ato da secretaria do nível do cargo ou de cima, com a confirmação recente (428), e nunca da última pessoa que administra os
// acessos (shared/travaPermissoes.js). Chamado DEPOIS da conferência do escopo (quem não existe e quem está fora já receberam a mesma recusa).
// Devolve true se pode seguir; senão já deixou a resposta em context.res.
async function conferirSaidaDeLideranca(pool, sql, req, context, usuario, membroId) {
  const travaPermissoes = require("./travaPermissoes");
  const { hojeBrasilia } = require("./dataBrasilia");
  const hoje = hojeBrasilia();
  const situacao = await travaPermissoes.situacaoDoCargo(pool, sql, membroId, hoje);
  // F5: quem só tem o cargo da Estrutura (sem linha de Lideranca) também tem cargo vigente
  const soDaEstrutura = situacao.temCargoVigente ? null : await cargosVigentesDaEstrutura(pool, sql, membroId, hoje);
  if (soDaEstrutura && soDaEstrutura.length === 0) return true;
  if (!(await alcancaOsCargos(pool, sql, usuario, membroId, hoje, soDaEstrutura || undefined))) {
    context.res = { status: 403, body: { sucesso: false, mensagem: MENSAGEM_NIVEL } };
    return false;
  }
  if (!auth.exigirFatorRecente(req, context)) return false;
  if (travaPermissoes.ficariaSemAdministrador(situacao)) {
    context.res = { status: 200, body: { sucesso: false, mensagem: travaPermissoes.MENSAGEM_ULTIMO } };
    return false;
  }
  return true;
}

// Quando a secretaria age pela pessoa que tem cargo de liderança vigente (regra do responsável, 25 e 26/11/2026), é ato da secretaria do nível do cargo ou de
// cima, com a confirmação recente (428), sem a trava do último administrador (nenhum destes atos tira o acesso de ninguém). Sem cargo, passa. Chamado DEPOIS da
// conferência do escopo (quem não existe e quem está fora já receberam a mesma recusa). `mensagem`: a recusa do nível, que diz qual é o ato.
// Devolve true se pode seguir; senão já deixou a resposta em context.res.
async function conferirAtoSobreLideranca(pool, sql, req, context, usuario, membroId, mensagem) {
  const { hojeBrasilia } = require("./dataBrasilia");
  const hoje = hojeBrasilia();
  const cargos = await cargosVigentes(pool, sql, membroId, hoje);
  if (cargos.length === 0) return true;
  if (!(await alcancaOsCargos(pool, sql, usuario, membroId, hoje, cargos))) {
    context.res = { status: 403, body: { sucesso: false, mensagem } };
    return false;
  }
  return auth.exigirFatorRecente(req, context);
}

// A volta ao rol ativo devolve o acesso do cargo (INATIVO, AFASTADO e LICENÇA não encerram o mandato; o login só exige ATIVO): desfaz o que a secretaria do nível
// do cargo fez, e por isso segue a mesma regra da saída.
const conferirVoltaDeLideranca = (pool, sql, req, context, usuario, membroId) => conferirAtoSobreLideranca(pool, sql, req, context, usuario, membroId, MENSAGEM_NIVEL);

// O NÍVEL DE CIMA (login novo; decisões do responsável de 03/12/2026, no portão e na reconferência do login): o ato que entrega a conta de quem tem cargo —
// a SENHA PROVISÓRIA (com ela a pessoa cria a senha, e a senha abre o cargo inteiro), a troca do E-MAIL ou do CELULAR (o e-mail recebe o código do "Esqueci a
// senha") e a JUNÇÃO DE FICHAS (o cargo passa para a ficha que fica) — é da secretaria do NÍVEL DE CIMA, nunca da do mesmo nível (a mesma pessoa não pode
// assumir a conta de quem confere o trabalho dela): do cargo da Extensão, a da congregação (ou de cima); do cargo da congregação, a da área (ou a Geral); do
// cargo da área (e da região, do quadrante, do distrito), a Secretaria Geral; do cargo da Geral, OUTRA pessoa da Secretaria Geral, com a trilha e o aviso no
// sino (as rotas, por shared/avisoCargoDaGeral.js). Conta TODO cargo da pessoa, mesmo o suspenso ou com o mandato vencido (o que se faz agora vale quando o
// cargo voltar), e o nível do cargo é o MAIOR entre o alcance (EscopoTipo) e o nível do papel: um papel da Geral dado com alcance de uma congregação continua
// sendo da Geral, como na entrada (shared/entradaPessoa.js) e na delegação. Sempre com a confirmação recente. Sem cargo, passa (o membro: a secretaria da
// congregação, como sempre).
const MENSAGEM_NIVEL_PIN = "Esta pessoa tem cargo de liderança: a senha provisória dela é gerada pela secretaria do nível de cima (do cargo da congregação, a da área; do cargo da área, a Secretaria Geral; do cargo da Geral, outra pessoa da Secretaria Geral).";
const MENSAGEM_PROPRIA = "A sua senha provisória é gerada por outra pessoa da secretaria. Para trocar a sua senha, use Meu Perfil → Segurança.";
const ordemMinimaDaProvisoria = (ordemDoCargoDaPessoa) => (ordemDoCargoDaPessoa >= ORDEM_DO_ESCOPO.AREA ? GERAL : ordemDoCargoDaPessoa + 1);

async function todosOsCargos(executor, sql, membroId, hoje = require("./dataBrasilia").hojeBrasilia()) {
  const r = await executor.request().input("id", sql.Int, membroId).input("vigenteEm", sql.Date, hoje)
    .query(`DECLARE @cargos TABLE (EscopoTipo NVARCHAR(30) NULL, EscopoId INT NULL, PapelNivel NVARCHAR(30) NULL);
            INSERT INTO @cargos SELECT l.EscopoTipo, l.EscopoId,
              (SELECT p.Nivel FROM Papeis p WHERE p.PapelId = l.PapelId) AS PapelNivel FROM Lideranca l WHERE l.MembroId = @id;
            ${CARGOS_DA_ESTRUTURA(`em.EscopoTipo, em.EscopoId, ${NIVEL_DO_CARGO_DA_ESTRUTURA}`, "@vigenteEm")}
            SELECT EscopoTipo, EscopoId, PapelNivel FROM @cargos;`);
  return (r.recordset || []).map((l) => ({ tipo: l.EscopoTipo || null, id: l.EscopoId == null ? null : Number(l.EscopoId), papelNivel: l.PapelNivel || null }));
}
// o nível do cargo para a régua do nível de cima: o maior entre o alcance e o nível do papel
const ordemParaNivelDeCima = (cargo) => Math.max(ordemDoCargo(cargo.tipo), ordemDoNivel(cargo.papelNivel));

const temCargoDaGeral = (cargos) => cargos.some((c) => ordemParaNivelDeCima(c) === GERAL);
// true quando a visão alcança o nível de cima de todos os cargos lidos (todosOsCargos). Só pergunta: a confirmação recente e a resposta são de quem chama.
async function alcancaNivelDeCima(pool, usuario, cargos) {
  const concessoes = auth.concessoesDaVisao(usuario).filter((c) => Array.isArray(c.permissoes) && c.permissoes.includes("pessoas"));
  for (const cargo of cargos) {
    const ordem = ordemParaNivelDeCima(cargo);
    const congregacoes = ordem === GERAL ? "TODAS" : await resolverEscopoCongregacoes(pool, cargo.tipo, cargo.id);
    const extensaoNome = cargo.tipo === "EXTENSAO" ? await resolverNomeExtensao(pool, cargo.tipo, cargo.id) : null;
    if (!concessoes.some((c) => concessaoAlcanca(c, ordemMinimaDaProvisoria(ordem), congregacoes, extensaoNome))) return false;
  }
  return true;
}

// A régua do nível de cima. `mensagem`: a recusa, que diz qual é o ato. Devolve false (com a resposta em context.res) ou { temCargo, cargoDaGeral }.
async function conferirNivelDeCima(pool, sql, req, context, usuario, membroId, mensagem) {
  const cargos = await todosOsCargos(pool, sql, membroId);
  if (cargos.length === 0) return { temCargo: false, cargoDaGeral: false };
  if (!(await alcancaNivelDeCima(pool, usuario, cargos))) {
    context.res = { status: 403, body: { sucesso: false, mensagem } };
    return false;
  }
  if (!auth.exigirFatorRecente(req, context)) return false;
  return { temCargo: true, cargoDaGeral: temCargoDaGeral(cargos) };
}
const conferirPinDeLideranca = (pool, sql, req, context, usuario, membroId) => conferirNivelDeCima(pool, sql, req, context, usuario, membroId, MENSAGEM_NIVEL_PIN);

// O E-MAIL e o CELULAR de quem tem cargo: a própria pessoa (com a confirmação recente) ou a régua do nível de cima. Devolve false ou { temCargo, cargoDaGeral }
// (a própria pessoa: cargoDaGeral false, sem aviso).
const MENSAGEM_NIVEL_CONTATO = "Esta pessoa tem cargo de liderança: só ela mesma ou a secretaria do nível de cima troca ou apaga o e-mail e o celular dela (do cargo da congregação, a da área; do cargo da área, a Secretaria Geral; do cargo da Geral, outra pessoa da Secretaria Geral). O e-mail é por onde chega o código do \"Esqueci a senha\".";
async function conferirTrocaDeContatoDeLideranca(pool, sql, req, context, usuario, membroId) {
  if (Number(membroId) !== Number(usuario.membroId)) return conferirNivelDeCima(pool, sql, req, context, usuario, membroId, MENSAGEM_NIVEL_CONTATO);
  const cargos = await todosOsCargos(pool, sql, membroId);
  if (cargos.length === 0) return { temCargo: false, cargoDaGeral: false };
  return auth.exigirFatorRecente(req, context) ? { temCargo: true, cargoDaGeral: false } : false;
}
// o mesmo e-mail (sem caixa e sem espaço em volta) e o mesmo celular não são troca. O celular passa pela régua do que se grava (dadosUnicos.chaveTelefone: o
// número nacional, sem o +55 e sem o 0; 09/12/2026): o "+55 (91) 98888-7777" de quem já tem "91988887777" na ficha não pede a secretaria do nível de cima.
const { chaveTelefone } = require("./dadosUnicos");
const mesmoEmail = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const mesmoTelefone = (a, b) => (chaveTelefone(a) || "") === (chaveTelefone(b) || "");

module.exports = { cargosVigentes, todosOsCargos, concessaoAlcanca, alcancaOsCargos, ordemDoCargo, conferirSaidaDeLideranca, conferirAtoSobreLideranca,
  conferirVoltaDeLideranca, alcancaNivelDeCima, temCargoDaGeral, conferirNivelDeCima, conferirPinDeLideranca, conferirTrocaDeContatoDeLideranca, mesmoEmail, mesmoTelefone, ordemMinimaDaProvisoria,
  MENSAGEM_NIVEL, MENSAGEM_NIVEL_PIN, MENSAGEM_NIVEL_CONTATO, MENSAGEM_PROPRIA };
