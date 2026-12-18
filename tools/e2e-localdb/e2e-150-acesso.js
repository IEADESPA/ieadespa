// e2e-150-acesso.js — as regras de entrada no sistema contra o SQL Server de verdade (ramo v10-acesso-ajustes, 24/11/2026). Monta o próprio cenário sobre
// a base cenario-500 (`BASE=cenario-500 bash rodar.sh roteiro e2e-150-acesso.js`). Desde a #205 (18/12/2026), no login novo da #120 (03/12/2026): a porta
// única auth/entrar (matrícula e a senha própria, de membro e de liderança) no lugar do LoginSecretaria e do MembroEntrar, que respondem 410; a senha
// provisória da Secretaria no lugar do PIN provisório; na Geral, a etapa da chave do aparelho no lugar do código por e-mail. Cobre:
//   1. a entrada (a senha e a etapa da chave da Geral) só para quem está ATIVO no rol de membros;
//   2. a senha provisória gerada pela Secretaria segue a regra de PESSOA (congregação e Extensão da Tenda);
//   3. o fim do acesso (medida cautelar e vacância) gravado com o dia de Brasília (shared/dataBrasilia.js), a mesma régua do login;
//   4. o freio de tentativas sem acerto por conexão na entrada (IPv4 e rede /64 do IPv6), com a trilha;
//   5. lixo em cada campo das rotas mexidas: nunca 500, nunca texto interno.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-acesso-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, um, escalar, obterPool, path, API, sql } = L;
const { chamarRota } = require("./lib-afm");
const pinMembro = require(path.join(API, "shared/pinMembro.js"));
const senhaPessoa = require(path.join(API, "shared/senhaPessoa.js"));
const { hojeBrasilia } = require(path.join(API, "shared/dataBrasilia.js"));

const BASE_ID = 1500000;
const ID = { dirigente: BASE_ID + 1, encarregado: BASE_ID + 2, membroSede: BASE_ID + 3, membroTenda: BASE_ID + 4, inativado: BASE_ID + 5, comEmail: BASE_ID + 6,
  geral: BASE_ID + 7, suspenso: BASE_ID + 8, desligado: BASE_ID + 9, semSenha: BASE_ID + 10 };
const SENHA = "Senha-Do-Roteiro#2026";           // a senha própria de quem tem cargo
const SENHA_MEMBRO = "Senha-Do-Membro#2026";     // a de quem não tem (era o PIN)
const SENHA_ERRADA = "Senha-Errada#2026";
let ipSeq = 1;
const novoIp = () => `177.150.${Math.floor(ipSeq / 250)}.${(ipSeq++ % 250) + 1}`;
const cab = (ip) => ({ "x-forwarded-for": `${ip}:5000, 40.70.146.136:6000`, "user-agent": "roteiro-e2e" });
const ORIGEM_APP = { origin: "http://localhost:4280" };   // a origem do aplicativo no ambiente de teste (a chave do aparelho confere a origem)
const entrar = (matricula, senha, headers) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers });
const login = (matricula, senha, ip = novoIp()) => entrar(matricula, senha, cab(ip));
const gerarPin = (token, membroId) => chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token, corpo: { membroId }, headers: cab(novoIp()) });
const diaAntes = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) - 1)).toISOString().slice(0, 10);
const textoInterno = (b) => /SELECT |INSERT |UPDATE |ConnectionError|mssql|tedious|at Object|node_modules/i.test(JSON.stringify(b || {}));

// O relógio do Node posto num instante (anda junto com o real a partir dali); o banco segue com a hora dele.
const DataReal = Date;
function porRelogio(iso) {
  const alvo = DataReal.parse(iso), inicio = DataReal.now();
  class DataDoRoteiro extends DataReal {
    constructor(...a) { if (a.length === 0) super(alvo + (DataReal.now() - inicio)); else super(...a); }
    static now() { return alvo + (DataReal.now() - inicio); }
  }
  global.Date = DataDoRoteiro;
}
const soltarRelogio = () => { global.Date = DataReal; };

async function principal() {
  const pool = await obterPool();

  console.log("== o cenário: duas congregações, uma Extensão, papéis e pessoas do roteiro ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Acesso E2E150'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const sede = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Sede Acesso E2E150', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  const tenda = (await q("INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId) VALUES (N'Tenda Jardim E2E150', @c); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { c: sede }))[0].id;
  const pessoa = (id, nome, { ext = null, email = null, status = "ATIVO" } = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, ExtensaoId, Status, SituacaoMembro, DataNascimento, Email)
    VALUES (@id, @n, @c, @x, @s, 'EM_COMUNHAO', '1985-06-15', @em)`, { id, n: nome, c: sede, x: ext, s: status, em: email });
  await pessoa(ID.dirigente, "Dirigente Sede E2E150");
  await pessoa(ID.encarregado, "Encarregado Tenda E2E150", { ext: tenda });
  await pessoa(ID.membroSede, "Ana da Sede E2E150");
  await pessoa(ID.membroTenda, "Bia da Tenda E2E150", { ext: tenda });
  await pessoa(ID.inativado, "Carlos Inativado E2E150");
  await pessoa(ID.comEmail, "Gabriela Email E2E150", { email: "gabriela.e2e150@exemplo.org" });
  await pessoa(ID.geral, "Presidente E2E150");
  await pessoa(ID.suspenso, "Tesoureiro Suspenso E2E150");
  await pessoa(ID.desligado, "Diácono Desligado E2E150");
  await pessoa(ID.semSenha, "Dino Sem Senha E2E150");
  const papel = async (nome, nivel, perms) => (await q("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (@n, @v, @p); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: nome, v: nivel, p: perms }))[0].id;
  const pLocal = await papel("Dirigente E2E150", "CONGREGACAO", "pessoas");
  const pTenda = await papel("Encarregado E2E150", "CONGREGACAO", "pessoas");
  const pGeral = await papel("Geral E2E150", "GLOBAL", "pessoas,permissoes");
  // a senha é da pessoa (SenhasPessoa, a migração 500), não do cargo
  const lid = async (m, p, t, e) => {
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, @t, @e)", { m, p, t, e });
    await senhaPessoa.gravarSenha(pool, m, SENHA);
  };
  await lid(ID.dirigente, pLocal, "CONGREGACAO", sede);
  await lid(ID.encarregado, pTenda, "EXTENSAO", tenda);
  await lid(ID.inativado, pLocal, "CONGREGACAO", sede);
  await lid(ID.comEmail, pLocal, "CONGREGACAO", sede);
  await lid(ID.geral, pGeral, "GLOBAL", null);
  await lid(ID.suspenso, pLocal, "CONGREGACAO", sede);
  await lid(ID.desligado, pLocal, "CONGREGACAO", sede);
  // os termos da Secretaria assinados (senão toda rota da liderança recusa antes, por termo pendente, e as recusas do roteiro não provariam nada)
  const { TERMOS } = require(path.join(API, "shared/termos.js"));
  for (const m of [ID.dirigente, ID.encarregado, ID.inativado, ID.comEmail, ID.geral, ID.suspenso, ID.desligado]) {
    for (const [tipo, t] of Object.entries(TERMOS)) await q("INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m, t: tipo, v: t.versao });
  }
  for (const m of [ID.membroSede, ID.membroTenda]) await senhaPessoa.gravarSenha(pool, m, SENHA_MEMBRO);
  ok((await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId BETWEEN @a AND @b", { a: BASE_ID, b: BASE_ID + 99 })) === 7, "7 lideranças do roteiro gravadas");
  ok((await escalar("SELECT COUNT(*) FROM SenhasPessoa WHERE MembroId BETWEEN @a AND @b", { a: BASE_ID, b: BASE_ID + 99 })) === 9, "9 senhas próprias (a do Dino, nenhuma)");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. a entrada só para quem está ATIVO no rol ==");
  const naoExiste = await login(BASE_ID + 97, SENHA);
  const semSenha = await login(ID.semSenha, SENHA);
  ok(naoExiste.body && naoExiste.body.sucesso === false && semSenha.body && JSON.stringify(semSenha.body) === JSON.stringify(naoExiste.body),
    "quem não tem senha recebe a mesma recusa de quem não existe", JSON.stringify(semSenha.body).slice(0, 160));
  const okAtivo = await login(ID.inativado, SENHA);
  ok(okAtivo.body && okAtivo.body.sucesso === true && typeof okAtivo.body.token === "string", "ATIVO: a senha certa abre a sessão", JSON.stringify(okAtivo.body).slice(0, 160));
  for (const status of ["INATIVO", "LICENÇA", "DESLIGADO"]) {
    await q("UPDATE MembroReferencia SET Status = @s WHERE MembroId = @m", { s: status, m: ID.inativado });
    const sessoesAntes = await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m", { m: ID.inativado });
    const tentativasAntes = await escalar("SELECT ISNULL(SUM(Falhas), 0) FROM AcessoTentativas WHERE MembroId = @m AND Canal = 'SENHA'", { m: ID.inativado });
    const r = await login(ID.inativado, SENHA);
    ok(r.body && r.body.sucesso === false && !r.body.token, `${status}: a senha certa NÃO entra`, JSON.stringify(r.body).slice(0, 160));
    ok(r.status === naoExiste.status && JSON.stringify(r.body) === JSON.stringify(naoExiste.body), `${status}: a mesma resposta de quem não existe`);
    ok((await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m", { m: ID.inativado })) === sessoesAntes, `${status}: nenhuma sessão nova no banco`);
    ok((await escalar("SELECT ISNULL(SUM(Falhas), 0) FROM AcessoTentativas WHERE MembroId = @m AND Canal = 'SENHA'", { m: ID.inativado })) === tentativasAntes, `${status}: não conta tentativa de senha`);
  }
  await q("UPDATE MembroReferencia SET Status = 'ATIVO' WHERE MembroId = @m", { m: ID.inativado });
  const deVolta = await login(ID.inativado, SENHA);
  ok(deVolta.body && deVolta.body.sucesso === true, "de volta a ATIVO: entra de novo");

  console.log("   a etapa da chave da Geral relê a situação (o código por e-mail acabou: 410, no e2e-500)");
  const segundaEtapa = (acao, bilhete) => chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao }, corpo: { bilhete, resposta: { id: "x" }, apelido: "Roteiro" },
    headers: { ...cab(novoIp()), ...ORIGEM_APP } });
  const etapa1 = await entrar(ID.geral, SENHA, { ...cab(novoIp()), ...ORIGEM_APP });
  ok(etapa1.body && etapa1.body.sucesso === true && etapa1.body.segundoFator === "cadastrar" && typeof etapa1.body.bilhete === "string" && !etapa1.body.token,
    "a Geral: a senha certa abre só a etapa da chave (bilhete; a 1ª chave se cadastra ali)", JSON.stringify(etapa1.body).slice(0, 160));
  const valeAntes = await segundaEtapa("cadastro/opcoes", etapa1.body && etapa1.body.bilhete);
  ok(valeAntes.status === 200 && valeAntes.body.sucesso === true && valeAntes.body.opcoes, "com a pessoa ATIVA, o bilhete vale (as opções do cadastro da chave)", `${valeAntes.status}`);
  await q("UPDATE MembroReferencia SET Status = 'INATIVO' WHERE MembroId = @m", { m: ID.geral });
  for (const acao of ["chave/opcoes", "chave", "cadastro/opcoes", "cadastro"]) {
    const r = await segundaEtapa(acao, etapa1.body && etapa1.body.bilhete);
    ok(r.status === 401 && !(r.body && r.body.token), `etapa da chave (${acao}) de quem saiu do rol ativo: 401, sem sessão`, `${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
  }
  await q("UPDATE MembroReferencia SET Status = 'ATIVO' WHERE MembroId = @m", { m: ID.geral });

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. a senha provisória (era o PIN provisório) segue a regra de PESSOA (congregação e Extensão) ==");
  const lEnc = await login(ID.encarregado, SENHA);
  const lDir = await login(ID.dirigente, SENHA);
  ok(lEnc.body && lEnc.body.sucesso && lDir.body && lDir.body.sucesso, "o encarregado da Extensão e o dirigente entram pelo login real");
  ok(lEnc.body && Array.isArray(lEnc.body.termosPendentes) && lEnc.body.termosPendentes.length === 0 && lDir.body.termosPendentes.length === 0, "sem termo pendente (a recusa abaixo é a de escopo, não a dos termos)");
  ok(lEnc.body && JSON.stringify(lEnc.body.escopo) === JSON.stringify(["Sede Acesso E2E150"]), "o escopo da Extensão vira a congregação-mãe no login", JSON.stringify(lEnc.body && lEnc.body.escopo));
  const tkEnc = lEnc.body && lEnc.body.token, tkDir = lDir.body && lDir.body.token;
  const senhaDe = (m) => escalar("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m });
  const senhaSedeAntes = await senhaDe(ID.membroSede);
  const sessaoAna = await entrar(ID.membroSede, SENHA_MEMBRO, cab(novoIp()));
  ok(sessaoAna.body && sessaoAna.body.sucesso && typeof sessaoAna.body.token === "string", "Ana (da Sede, fora da Extensão) entra com a senha dela");
  const foraTenda = await gerarPin(tkEnc, ID.membroSede);
  const inexistente = await gerarPin(tkEnc, BASE_ID + 98);
  ok(foraTenda.status === 403 && !foraTenda.body.senhaProvisoria && foraTenda.body.mensagem === "Fora do seu escopo de atuação.",
    "o encarregado da Extensão NÃO gera a senha provisória de quem é da Sede fora da Extensão (403 de escopo)", `${foraTenda.status} ${JSON.stringify(foraTenda.body)}`);
  ok(JSON.stringify(foraTenda.body) === JSON.stringify(inexistente.body) && inexistente.status === 403, "a mesma recusa de quem não existe");
  ok((await senhaDe(ID.membroSede)) === senhaSedeAntes, "a senha de Ana continua a mesma");
  ok(L.auth.getSessao(sessaoAna.body.token) !== null, "a sessão de Ana não caiu");
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = 'SENHA_PROVISORIA_GERADA' AND RegistroId = @m", { m: ID.membroSede })) === 0, "nada na trilha de senha provisória gerada para Ana");
  const daTenda = await gerarPin(tkEnc, ID.membroTenda);
  ok(daTenda.status === 200 && /^[A-Za-z0-9-]{8,}$/.test(String(daTenda.body.senhaProvisoria || "")), "o encarregado gera a senha provisória de quem é da Extensão dele",
    `${daTenda.status} ${daTenda.body && daTenda.body.sucesso}`);
  const biaEntra = daTenda.body && daTenda.body.senhaProvisoria ? await entrar(ID.membroTenda, daTenda.body.senhaProvisoria, cab(novoIp())) : { body: {} };
  ok(biaEntra.body && biaEntra.body.sucesso === true && biaEntra.body.criarSenha === "PROVISORIA" && typeof biaEntra.body.bilhete === "string" && !biaEntra.body.token,
    "e Bia entra com a senha provisória (que só abre \"crie a sua senha\")", JSON.stringify(biaEntra.body && { ...biaEntra.body, bilhete: !!biaEntra.body.bilhete }));
  const dirTenda = await gerarPin(tkDir, ID.membroTenda);
  ok(dirTenda.status === 200, "o dirigente da congregação gera a senha provisória de quem é de uma Extensão dela");
  console.log("   sem sessão, sessão de membro e lixo no campo");
  ok((await gerarPin(null, ID.membroTenda)).status === 401, "sem sessão: 401");
  ok((await gerarPin(sessaoAna.body.token, ID.membroTenda)).status === 403, "sessão de membro (sem cargo): 403");
  const quebrasPin = [];
  const somaSenhas = async () => JSON.stringify(await um("SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM SenhasPessoa"));
  const antesFuzz = await somaSenhas();
  for (const lixo of L.LIXO) {
    const r = await gerarPin(tkEnc, lixo);
    if (r.status === 500 || ![400, 403].includes(r.status) || textoInterno(r.body)) quebrasPin.push(`${JSON.stringify(lixo).slice(0, 30)} -> ${r.status}`);
  }
  ok(quebrasPin.length === 0, `senha provisória: ${L.LIXO.length} valores de lixo, só 400/403 e nenhum texto interno`, quebrasPin.slice(0, 5));
  ok((await somaSenhas()) === antesFuzz, "senha provisória: o lixo não mexeu em SenhasPessoa");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 3. o fim do acesso com o dia de Brasília ==");
  const diaUtcDoBanco = await escalar("SELECT CONVERT(varchar(10), CAST(SYSUTCDATETIME() AS DATE), 120)");
  porRelogio(`${diaUtcDoBanco}T00:30:00Z`);
  try {
    const hoje = hojeBrasilia();
    ok(hoje === diaAntes(diaUtcDoBanco), `o dia de Brasília (${hoje}) é a véspera do dia UTC do banco (${diaUtcDoBanco})`);
    const tkGeral = L.GERAL(ID.geral, ["pessoas", "permissoes"]);
    const medida = await chamarRota("GestaoMedidasCautelares/index.js", { metodo: "POST", token: tkGeral, corpo: { membroId: ID.suspenso, motivo: "Conferência do caixa (roteiro)", suspenderAcessoSistema: true } });
    ok(medida.status === 201, "a medida cautelar com suspensão do acesso é aplicada", `${medida.status} ${JSON.stringify(medida.body).slice(0, 160)}`);
    const fimSuspenso = await escalar("SELECT CONVERT(varchar(10), AtivoAte, 120) FROM Lideranca WHERE MembroId = @m", { m: ID.suspenso });
    ok(fimSuspenso === diaAntes(hoje), `a suspensão grava a véspera de Brasília (${diaAntes(hoje)})`, fimSuspenso);
    const tentaSuspenso = await login(ID.suspenso, SENHA);
    ok(tentaSuspenso.body && tentaSuspenso.body.sucesso === false && /suspenso/i.test(tentaSuspenso.body.mensagem || "") && !tentaSuspenso.body.token, "e o suspenso NÃO entra", JSON.stringify(tentaSuspenso.body).slice(0, 160));

    await require(path.join(API, "shared/vacancia.js")).encerrarVinculos(pool, sql, ID.desligado, "DESLIGAMENTO");
    const fimDesligado = await escalar("SELECT CONVERT(varchar(10), AtivoAte, 120) FROM Lideranca WHERE MembroId = @m", { m: ID.desligado });
    ok(fimDesligado === diaAntes(hoje), `a vacância grava a véspera de Brasília (${diaAntes(hoje)})`, fimDesligado);
    const tentaDesligado = await login(ID.desligado, SENHA);
    // o cargo acabou ontem (Brasília): nenhuma sessão da liderança. A porta única hoje recusa a entrada inteira ("Acesso suspenso"), como se fosse a medida
    // cautelar: é o defeito da #207 (quem continua ATIVO no rol devia entrar como membro, sem permissão). Esta verificação vale antes e depois dela.
    const sessaoDesligado = tentaDesligado.body && tentaDesligado.body.token ? L.auth.getSessao(tentaDesligado.body.token) : null;
    ok(tentaDesligado.body && (tentaDesligado.body.sucesso === false ? !tentaDesligado.body.token
      : !!sessaoDesligado && sessaoDesligado.via === "MEMBRO" && sessaoDesligado.nivel === null && sessaoDesligado.permissoes.length === 0),
    "e quem saiu NÃO entra com o cargo (nenhuma sessão da liderança)", JSON.stringify(tentaDesligado.body).slice(0, 160));
    const outro = await login(ID.dirigente, SENHA);
    ok(outro.body && outro.body.sucesso === true, "quem não foi suspenso continua entrando");
  } finally {
    soltarRelogio();
  }

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 4. o freio de tentativas sem acerto por conexão (a entrada) ==");
  const LIMITE = pinMembro.LIMITE_FALHAS_ORIGEM_PIN;
  const alvos = [];
  for (let i = 0; i < 6; i++) { const id = BASE_ID + 20 + i; await pessoa(id, `Pessoa Senha ${i} E2E150`); await senhaPessoa.gravarSenha(pool, id, SENHA_MEMBRO); alvos.push(id); }
  const falhasDe = async (m) => escalar("SELECT ISNULL(SUM(Falhas), 0) FROM AcessoTentativas WHERE MembroId = @m AND Canal = 'SENHA'", { m });

  const ipA = novoIp();
  let respostasA = [];
  for (let i = 0; i < LIMITE; i++) {
    const m = i % 3 === 0 ? BASE_ID + 500 + i : i % 3 === 1 ? ID.semSenha : alvos[1 + (i % 5)];          // inexistente, sem senha, senha errada
    respostasA.push(await entrar(m, i % 3 === 2 ? SENHA_ERRADA : SENHA_MEMBRO, cab(ipA)));
  }
  ok(respostasA.every((r) => r.status === 200 && r.body.sucesso === false), `as ${LIMITE} primeiras tentativas sem acerto são conferidas (recusa comum)`);
  const falhasAlvo0 = await falhasDe(alvos[0]);
  const freada = await entrar(alvos[0], SENHA_MEMBRO, cab(ipA));
  ok(freada.status === 429 && !freada.body.token && Number((freada.headers || {})["Retry-After"]) > 60, "a seguinte, mesmo com a senha certa, recebe 429 com Retry-After", `${freada.status} ${JSON.stringify(freada.body)}`);
  ok((await falhasDe(alvos[0])) === falhasAlvo0, "a tentativa freada não gasta a conta da pessoa");
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = 'ORIGEM_BLOQUEADA_POR_TENTATIVAS' AND RegistroId = 0")) >= 1, "a passagem para o bloqueio ficou na trilha (RegistroId 0)");
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = 'ORIGEM_BLOQUEADA_POR_TENTATIVAS' AND (DadosDepois LIKE '%177.%' OR DadosDepois LIKE '%Senha-%')")) === 0, "sem IP e sem senha na trilha");
  const outraConexao = await entrar(alvos[0], SENHA_MEMBRO, cab(novoIp()));
  ok(outraConexao.status === 200 && outraConexao.body.sucesso === true, "a mesma pessoa, de outra conexão, entra normalmente");

  console.log("   quem acerta não gasta a conta da conexão");
  const ipB = novoIp();
  let travouCedo = false;
  for (let i = 0; i < 20; i++) {
    const errou = await entrar(alvos[2], SENHA_ERRADA, cab(ipB));
    const acertou = await entrar(alvos[2], SENHA_MEMBRO, cab(ipB));
    if (errou.status === 429 || acertou.status === 429 || acertou.body.sucesso !== true) travouCedo = true;
  }
  ok(!travouCedo, "20 erros intercalados com 20 acertos: ninguém é freado (o acerto devolve a tentativa e zera a conta da pessoa)");
  for (let i = 0; i < LIMITE - 20; i++) await entrar(BASE_ID + 700 + i, SENHA_MEMBRO, cab(ipB));
  ok((await entrar(alvos[2], SENHA_MEMBRO, cab(ipB))).status === 429, "e o limite conta só as falhas: completado, a conexão espera");

  console.log("   IPv6: a rede /64 divide a conta");
  const v6 = (sufixo, rede = "2804:14c:5b81:9a10") => ({ "x-forwarded-for": `[${rede}::${sufixo}]:443, 40.70.146.136:6000` });
  for (let i = 0; i < LIMITE; i++) await entrar(BASE_ID + 800 + i, SENHA_MEMBRO, v6((i + 1).toString(16)));
  ok((await entrar(alvos[3], SENHA_MEMBRO, v6("beef"))).status === 429, "outro endereço da mesma /64: 429");
  const outraRede = await entrar(alvos[3], SENHA_MEMBRO, v6("1", "2804:14c:5b81:9a11"));
  ok(outraRede.status === 200 && outraRede.body.sucesso === true, "outra rede /64: entra");

  console.log("   pedidos simultâneos da mesma conexão");
  const ipC = novoIp();
  const simultaneos = await Promise.all(Array.from({ length: LIMITE + 10 }, (_, i) => entrar(BASE_ID + 900 + i, SENHA_MEMBRO, cab(ipC))));
  const conferidos = simultaneos.filter((r) => r.status === 200).length, freados = simultaneos.filter((r) => r.status === 429).length;
  ok(conferidos === LIMITE && freados === 10, `${LIMITE + 10} ao mesmo tempo: ${LIMITE} conferidos e 10 freados`, { conferidos, freados });

  console.log("   lixo nos campos da entrada (o membro e a liderança)");
  const quebras = [];
  const sujeitos = [{ matricula: alvos[4], senha: SENHA_MEMBRO }, { matricula: ID.dirigente, senha: SENHA }];
  for (const campo of ["matricula", "senha", "lembrar"]) for (const lixo of L.LIXO) for (const [n, sujeito] of sujeitos.entries()) {
    const corpo = { ...sujeito };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    const r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo, headers: cab(novoIp()) });
    if (r.status === 500 || ![200, 400, 429].includes(r.status) || textoInterno(r.body)) quebras.push(`${n ? "lideranca" : "membro"}.${campo}=${JSON.stringify(lixo).slice(0, 30)} -> ${r.status}`);
  }
  ok(quebras.length === 0, `a entrada: ${6 * L.LIXO.length} chamadas com lixo, nenhuma 500 nem texto interno`, quebras.slice(0, 6));
}

principal().then(() => fim("e2e-150 (acesso)")).catch((e) => { console.error(e); ok(false, "o roteiro quebrou: " + (e && e.message)); fim("e2e-150 (acesso)"); });
