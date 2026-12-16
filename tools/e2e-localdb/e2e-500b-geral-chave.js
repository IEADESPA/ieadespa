// e2e-500b-geral-chave.js — a issue #92 (S9), contra o SQL Server de verdade: TODO perfil da Geral entra com a senha E a chave do próprio aparelho
// (a digital ou o rosto, a vD.4), nunca com código por e-mail (decisão do Presidente de 03/12/2026); e quem tem a permissão do Conselho Fiscal também,
// em qualquer nível, no cargo próprio ou recebida por delegação (decisão de 04/12/2026). O login novo é o da issue #120 (shared/entradaPessoa.js,
// pedeChave). O e2e-500 prova o fluxo com um papel da Geral inventado; este prova o CATÁLOGO INTEIRO e cada porta de entrada:
//   1. cada papel de nível GLOBAL do catálogo (os das migrações: o Presidente, o Secretário Geral, o Tesoureiro...) e um papel novo da Geral, como a tela
//      de Permissões o cria: a senha certa abre só a etapa da chave (o cadastro da 1ª), sem token, sem cookie e sem sessão; sem a origem do aplicativo, nada;
//   2. com a chave já cadastrada: a senha pede a chave deste aparelho; o código por e-mail acabou (410); a resposta torta do aparelho não abre a sessão;
//   3. o Conselho Fiscal fora da Geral (o cargo da congregação, o da área e o recebido por delegação) também pede a chave; o cargo comum, não (o controle);
//   4. as outras portas: "crie a sua senha" (a provisória) leva à chave, não à sessão; o aparelho lembrado sem a chave não renova a Geral nem o Conselho;
//      a rota antiga (LoginSecretaria, a senha do cargo + o código por e-mail) está aposentada (410); a confirmação reforçada pela senha é recusada.
// Monta o próprio cenário sobre a base cenario-500 (`bash rodar.sh preparar-500`, depois `BASE=cenario-500 bash rodar.sh roteiro e2e-500b-geral-chave.js`).
// Dados de mentira: "Pessoa ... E2E500B", na faixa de matrícula 5.050.000.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-chave-da-geral-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");
const { hojeBrasilia } = require(L.path.join(L.API, "shared/dataBrasilia.js"));

const BASE_ID = 5050000;
const NOME_SEDE = "Sede Chave E2E500B";
const ORIGEM_APP = { origin: "http://localhost:4280" };
const SENHA = { geral: "Castanheira-da-Geral-na-chuva", nova: "Igarapé de águas claras", criada: "Mangueira carregada no quintal" };
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 200)}`;
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.70.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });   // cada chamada com a sua conexão: o roteiro não esbarra no freio por origem
const UA = { "user-agent": "Roteiro E2E500B" };

const entrar = (matricula, senha, extra = {}, headers = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha, ...extra }, headers: { ...ip(), ...UA, ...headers } });
const criarSenha = (bilhete, senha, headers = {}) => chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete, senha }, headers: { ...ip(), ...UA, ...headers } });
const renovar = (cookie) => chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: { ...ip(), ...UA, ...ORIGEM_APP, ...(cookie ? { cookie } : {}) } });
const sf = (acao, corpo) => chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao }, corpo, headers: { ...ORIGEM_APP, ...ip() } });
const cookieDe = (r) => { const c = r && r.headers && r.headers["Set-Cookie"]; return c ? String(c).split(";")[0] : null; };
const sidDe = (token) => { const s = L.auth.getSessao(token); return s && s.sid; };
const contarSessoes = (id) => escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @id", { id });
const semCookie = (r) => !((r && r.headers) || {})["Set-Cookie"];
// a etapa da chave: o bilhete e as opções do aparelho, e nada que abra a sessão
const soAChave = (r, etapa) => r.status === 200 && r.body.sucesso === true && r.body.segundoFator === etapa && typeof r.body.bilhete === "string"
  && !!r.body.opcoes && typeof r.body.opcoes.challenge === "string" && !r.body.token && semCookie(r);

async function principal() {
  const pool = await obterPool();
  const senhaPessoa = require(L.path.join(L.API, "shared/senhaPessoa.js"));
  const { TERMOS } = require(L.path.join(L.API, "shared/termos.js"));

  console.log("== o cenário ==");
  ok(Number(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name IN (N'SenhasPessoa', N'ChavesAcesso', N'DelegacoesAcesso')")) === 3
    && Number(await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.SessoesAtivas') AND name = N'LembradoComChave'")) === 1,
  "a base tem o login novo (as migrações 500 a 504) e a chave do aparelho (vD.4)");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Chave E2E500B'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const sede = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_SEDE, a: area }))[0].id;
  let proxima = BASE_ID;
  const pessoa = async (rotulo) => {
    const id = ++proxima;
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, EstadoCivil, Email)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1979-08-21', '2008-02-10', 'M', 'CASADO', NULL)`, { id, n: `Pessoa ${rotulo} E2E500B`, c: sede });
    for (const [tipo, t] of Object.entries(TERMOS)) await q("INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m: id, t: tipo, v: t.versao });
    return id;
  };
  const papel = (nome, nivel, permissoes) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
  const cargo = (m, p, tipo, escopo) => escalar("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) OUTPUT INSERTED.LiderancaId VALUES (@m, @p, @t, @e, NULL)",
    { m, p, t: tipo, e: escopo });
  const comCargo = async (rotulo, papelId, tipo, escopo, senha = SENHA.nova) => {
    const id = await pessoa(rotulo);
    await cargo(id, papelId, tipo, escopo);
    await senhaPessoa.gravarSenha(pool, id, senha);
    return id;
  };

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. cada papel da Geral do catálogo: a senha abre só a etapa da chave ==");
  const doCatalogo = await q("SELECT PapelId, Nome, Permissoes FROM Papeis WHERE Nivel = 'GLOBAL' ORDER BY PapelId");
  const nomes = doCatalogo.map((p) => p.Nome);
  ok(["Presidente", "Secretário Geral", "Tesoureiro"].every((n) => nomes.includes(n)) && doCatalogo.length >= 5,
    "o catálogo das migrações tem os papéis da Geral (o Presidente, o Secretário Geral e o Tesoureiro, entre outros)", nomes.join(" · "));
  // o papel que a Geral cria depois na tela de Permissões, com nível GLOBAL, vale igual (a regra é o nível, não o nome)
  const novos = [
    { PapelId: await papel("Conselheiro Fiscal da Geral E2E500B", "GLOBAL", "conselho_fiscal"), Nome: "Conselheiro Fiscal da Geral (papel novo)" },
    { PapelId: await papel("Assessor da Geral E2E500B", "GLOBAL", "relatorios"), Nome: "Assessor da Geral (papel novo, só relatórios)" }
  ];
  const gerais = [];
  for (const p of [...doCatalogo, ...novos]) {
    const id = await comCargo(`geral ${p.PapelId}`, p.PapelId, "GLOBAL", null, SENHA.geral);
    const r = await entrar(id, SENHA.geral, { lembrar: true }, ORIGEM_APP);
    const r2 = await entrar(id, SENHA.geral);   // sem a origem do aplicativo (a chave é presa ao endereço)
    gerais.push({ id, papel: p.Nome, ok: soAChave(r, "cadastrar") && r2.status === 400 && !r2.body.token && semCookie(r2) && Number(await contarSessoes(id)) === 0,
      detalhe: `${resumo(r)} | ${resumo(r2)}` });
  }
  for (const g of gerais) ok(g.ok, `${g.papel}: a senha certa abre só o cadastro da chave deste aparelho (sem token, sem cookie, sem sessão)`, g.detalhe);
  ok(gerais.length === doCatalogo.length + 2 && gerais.every((g) => g.ok), `TODOS os ${gerais.length} papéis da Geral pedem a chave (${doCatalogo.length} do catálogo e 2 novos)`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. com a chave já cadastrada: a senha pede a chave deste aparelho ==");
  const tes = gerais.find((g) => g.papel === "Tesoureiro");
  await q(`INSERT INTO ChavesAcesso (MembroId, CredencialId, ChavePublica, Transportes, Apelido, DispositivoInfo)
    VALUES (@m, N'credencial-de-mentira-e2e500b', N'chave-publica-de-mentira-e2e500b', N'internal', N'Celular da tesouraria', N'Roteiro E2E500B')`, { m: tes.id });
  const g2 = await entrar(tes.id, SENHA.geral, {}, ORIGEM_APP);
  const permitidas = ((g2.body.opcoes || {}).allowCredentials || []).map((c) => c.id);
  ok(soAChave(g2, "chave") && permitidas.includes("credencial-de-mentira-e2e500b"), "o Tesoureiro com a chave: a senha devolve o desafio da chave dele, sem token", resumo(g2));
  const cod2 = await sf("codigo", { bilhete: g2.body.bilhete, codigo: "123456" });
  const env2 = await sf("codigo/enviar", { bilhete: g2.body.bilhete });
  ok(cod2.status === 410 && env2.status === 410 && !cod2.body.token && !env2.body.token, "o código por e-mail não existe mais para a Geral (410)", `${resumo(cod2)} | ${resumo(env2)}`);
  const torta2 = await sf("chave", { bilhete: g2.body.bilhete, resposta: { id: "credencial-de-mentira-e2e500b", rawId: "x", type: "public-key", response: {} } });
  const forjado2 = await sf("chave", { bilhete: g2.body.bilhete.slice(0, -4) + "AAAA", resposta: {} });
  ok(!torta2.body.token && !forjado2.body.token && forjado2.status === 401 && Number(await contarSessoes(tes.id)) === 0,
    "a resposta torta do aparelho e o bilhete forjado não abrem a sessão", `${resumo(torta2)} | ${resumo(forjado2)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 3. o Conselho Fiscal fora da Geral também pede a chave; o cargo comum, não ==");
  const pConsLocal = await papel("Conselheiro da Congregação E2E500B", "CONGREGACAO", "reunioes,conselho_fiscal");
  const pConsArea = await papel("Conselheiro da Área E2E500B", "AREA", "conselho_fiscal");
  const pDir = await papel("Dirigente E2E500B", "CONGREGACAO", "reunioes");
  const consLocal = await comCargo("conselho local", pConsLocal, "CONGREGACAO", sede);
  const consArea = await comCargo("conselho da área", pConsArea, "AREA", area);
  const c3a = await entrar(consLocal, SENHA.nova, {}, ORIGEM_APP);
  const c3b = await entrar(consArea, SENHA.nova, {}, ORIGEM_APP);
  ok(soAChave(c3a, "cadastrar") && Number(await contarSessoes(consLocal)) === 0, "o Conselho Fiscal num cargo da congregação: só a etapa da chave", resumo(c3a));
  ok(soAChave(c3b, "cadastrar") && Number(await contarSessoes(consArea)) === 0, "o Conselho Fiscal num cargo da área: só a etapa da chave", resumo(c3b));
  // o controle: o mesmo tipo de cargo sem a permissão entra só com a senha (o roteiro distingue os dois casos)
  const dirigente = await comCargo("dirigente", pDir, "CONGREGACAO", sede);
  const c3c = await entrar(dirigente, SENHA.nova, {}, ORIGEM_APP);
  ok(c3c.status === 200 && typeof c3c.body.token === "string" && !c3c.body.segundoFator && L.auth.getSessao(c3c.body.token).fator.via === "SENHA",
    "o controle: o dirigente (sem o Conselho Fiscal) entra só com a senha", resumo(c3c));
  const tesLocal = (await q("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Tesoureiro Local'"))[0];
  const tesLocalId = tesLocal ? await comCargo("tesoureiro local", tesLocal.PapelId, "CONGREGACAO", sede) : null;
  const c3d = tesLocalId ? await entrar(tesLocalId, SENHA.nova, {}, ORIGEM_APP) : null;
  ok(!!c3d && typeof c3d.body.token === "string" && !c3d.body.segundoFator, "o controle: o Tesoureiro Local do catálogo entra só com a senha", resumo(c3d));
  // a permissão do Conselho Fiscal recebida por delegação ativa (de um cargo que não é da Geral) também pede a chave
  const lidConsLocal = (await q("SELECT LiderancaId FROM Lideranca WHERE MembroId = @m", { m: consLocal }))[0].LiderancaId;
  const hoje = hojeBrasilia();
  await q(`INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim, Motivo)
    VALUES (@l, @g, @d, @i, DATEADD(DAY, 10, CAST(@i AS DATE)), N'Viagem do conselheiro (de mentira)')`, { l: lidConsLocal, g: consLocal, d: dirigente, i: hoje });
  const c3e = await entrar(dirigente, SENHA.nova, {}, ORIGEM_APP);
  ok(soAChave(c3e, "cadastrar"), "o dirigente que recebeu o Conselho Fiscal por delegação: agora só a etapa da chave", resumo(c3e));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 4. as outras portas ==");
  // "crie a sua senha": a provisória da secretaria leva a pessoa da Geral à chave, nunca à sessão
  const pres = gerais.find((g) => g.papel === "Presidente");
  const quemDa = gerais.find((g) => g.papel === "Secretário Geral");
  const provisoria = senhaPessoa.gerarProvisoria();   // como a GestaoPinMembro a gera e a grava (na forma sem traço)
  await senhaPessoa.gravarSenha(pool, pres.id, senhaPessoa.formaDaProvisoria(provisoria), { provisoriaPor: quemDa.id });
  const p4 = await entrar(pres.id, provisoria, {}, ORIGEM_APP);
  const c4 = p4.body.bilhete ? await criarSenha(p4.body.bilhete, SENHA.criada, ORIGEM_APP) : { status: 0, body: {} };
  ok(p4.body.criarSenha === "PROVISORIA" && !p4.body.token, "a provisória do Presidente abre só \"crie a sua senha\"", resumo(p4));
  ok(soAChave(c4, "cadastrar") && Number(await contarSessoes(pres.id)) === 0, "criada a senha, o Presidente vai para a etapa da chave, sem sessão", resumo(c4));
  // o aparelho lembrado sem a chave não renova a Geral nem o Conselho Fiscal (o cargo chegou depois que o aparelho foi lembrado)
  const lembrado = async (rotulo, papelId, tipo, escopo) => {
    const id = await pessoa(rotulo);
    await senhaPessoa.gravarSenha(pool, id, SENHA.nova);
    const e = await entrar(id, SENHA.nova, { lembrar: true }, ORIGEM_APP);   // ainda sem cargo: membro
    const sid = sidDe(e.body.token);
    await cargo(id, papelId, tipo, escopo);
    const r = await renovar(cookieDe(e));
    const enc = Number(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @sid", { sid }));
    return { e, r, enc };
  };
  const l4a = await lembrado("lembrado geral", doCatalogo.find((p) => p.Nome === "Tesoureiro").PapelId, "GLOBAL", null);
  ok(typeof l4a.e.body.token === "string" && cookieDe(l4a.e) && l4a.r.status === 401 && !l4a.r.body.token && l4a.enc === 1,
    "o Tesoureiro com o aparelho lembrado sem a chave: não renova, a sessão acaba (entra pela senha e pela chave)", resumo(l4a.r));
  const l4b = await lembrado("lembrado conselho", pConsArea, "AREA", area);
  ok(l4b.r.status === 401 && !l4b.r.body.token && l4b.enc === 1, "o Conselho Fiscal da área com o aparelho lembrado sem a chave: o mesmo", resumo(l4b.r));
  // a rota antiga da liderança (a senha do cargo + o código por e-mail) está aposentada
  const velha = await chamarRota("LoginSecretaria/index.js", { metodo: "POST", corpo: { matricula: tes.id, senha: SENHA.geral }, headers: { ...ip(), ...ORIGEM_APP } });
  ok(velha.status === 410 && !velha.body.token, "a rota antiga (LoginSecretaria) não abre nada: 410", resumo(velha));
  // a confirmação reforçada (os atos de dinheiro grande): na Geral e no Conselho Fiscal, só a chave; a senha é recusada
  const geralSoSenha = L.sessao(tes.id, { via: "SENHA", fator: { via: "SENHA", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
  const consSoSenha = L.sessao(consArea, { via: "SENHA", fator: { via: "SENHA", em: Date.now() }, nivel: "AREA", escopoCongregacoes: [NOME_SEDE], permissoes: ["conselho_fiscal"] });
  const conf = (token, senha) => chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao: "confirmar/senha" }, token, corpo: { senha } });
  const cg = await conf(geralSoSenha, SENHA.geral);
  const cc = await conf(consSoSenha, SENHA.nova);
  const cd = await conf(c3c.body.token, SENHA.nova);
  ok(cg.status === 403 && !cg.body.token && cc.status === 403 && !cc.body.token, "a senha não serve de confirmação reforçada na Geral nem no Conselho Fiscal (403)", `${resumo(cg)} | ${resumo(cc)}`);
  ok(cd.status === 200 && typeof cd.body.token === "string", "o controle: o dirigente confirma com a senha", resumo(cd));
}

principal().then(() => fim("e2e-500b (todo perfil da Geral pede a chave)")).catch((e) => { console.error("ERRO NO ROTEIRO:", e); ok(false, "o roteiro chegou ao fim sem erro", String(e && e.stack)); fim("e2e-500b (todo perfil da Geral pede a chave)"); });
