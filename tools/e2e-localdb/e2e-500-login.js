// e2e-500-login.js — o LOGIN NOVO (issue #120, 03/12/2026) contra o SQL Server de verdade: a senha própria (migração 500) e o aparelho lembrado (501).
// Monta o próprio cenário sobre a base cenario-500 (`bash rodar.sh preparar-500`, depois `BASE=cenario-500 bash rodar.sh roteiro e2e-500-login.js`). Cobre:
//   1. o PIN antigo: a senha certa só abre "crie a sua senha" (sem sessão); a senha fraca é recusada; criada, o PIN some e o bilhete morre;
//   2. a senha antiga do cargo: a boa vira a senha própria na hora (sessão); a fraca abre "crie a sua senha"; depois, a velha não entra mais;
//   3. quem não tem credencial nenhuma: a mesma resposta de quem não existe e de quem errou, sem gastar tentativa;
//   4. "lembrar este aparelho": o cookie (HttpOnly, SameSite=Strict, só /api/auth), 30 dias sem uso, a renovação com a mesma sessão e o segredo novo, o
//      anterior por 1 minuto, o segredo copiado depois disso derruba a sessão, o cookie forjado e a pessoa que saiu do rol;
//   5. sair, encerrar pela lista e trocar a senha esquecem o aparelho; a troca mantém só a sessão de quem trocou;
//   6. o bloqueio (5 erros) e a senha provisória da secretaria (o escopo, o desbloqueio, "crie a sua senha");
//   7. "esqueci a senha": o código abre "crie a sua senha", nunca a sessão;
//   8. a Geral: a senha abre a etapa da chave (o cadastro da 1ª), sem sessão; o código por e-mail acabou (410); a confirmação pela senha é dos outros;
//   9. dar o cargo não cria nem troca senha; a trava do último administrador conta a senha própria (e não a provisória);
//  10. lixo e injeção em cada campo das rotas novas (nunca 500, nunca sessão, o banco igual);
//  11. corridas de verdade (um processo por pedido): a mesma senha gravada por quatro, o mesmo bilhete por quatro, oito erros ao mesmo tempo;
//  12. os ajustes do portão (03/12): quem tem cargo não entra pelo PIN; o 1º cargo derruba as sessões; o aparelho lembrado sem a chave não abre a Geral;
//      cadastrar a chave pede a confirmação recente; a provisória do nível de cima (e o aviso ao Presidente); Minhas sessões com muitas entradas; a Geral
//      não se delega; a junção de fichas apaga a senha da ficha que sai; o renovar e o sair só com a origem do aplicativo;
//  13. a reconferência (03/12, migração 504): o e-mail e o celular de quem tem cargo só pela própria pessoa ou pelo nível de cima (o aviso na Geral, ao 1º
//      vice quando o alvo é o Presidente); a junção de quem tem cargo pelo nível de cima (o cargo que vem da ficha que sai apaga a senha e as sessões da que
//      fica; a senha e o PIN da que sai nunca passam); três abas no mesmo minuto sem "cookie copiado"; a 504 cancela as delegações da Geral.
// (o segredo do aparelho que não é o de hoje nem o anterior no minuto derruba a sessão: na seção 4.)
process.env.AUTH_SECRET = "segredo-do-roteiro-do-login-novo-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
// O provedor de e-mail no lugar do de verdade (o banco local não tem o Azure Communication Services): guarda cada envio em EMAILS (o link de criar a senha
// da seção 14 é lido daqui, como a pessoa o leria na caixa de entrada). `correio.fora = true` simula o provedor caído.
const EMAILS = [];
const correio = { fora: false };
require.cache[require.resolve(L.path.join(L.API, "shared/notificacaoEmail.js"))] = { id: "notificacaoEmail-falso", loaded: true,
  exports: { enviarEmailNotificacao: async ({ email, titulo, mensagem }) => { if (correio.fora || !email) return false; EMAILS.push({ email, titulo, mensagem }); return true; },
    enviarEmailComunicado: async () => ({ ok: false }) } };
const { chamarRota } = require("./lib-afm");
const { hojeBrasilia } = require(L.path.join(L.API, "shared/dataBrasilia.js"));

const BASE_ID = 5000000;
const ID = {
  geral: BASE_ID + 1, secLocal: BASE_ID + 2, secOutra: BASE_ID + 3, membroPin: BASE_ID + 4, liderFraca: BASE_ID + 5, liderForte: BASE_ID + 6,
  semNada: BASE_ID + 7, bloqueio: BASE_ID + 8, esqueci: BASE_ID + 9, novoLider: BASE_ID + 10, adminX: BASE_ID + 11, saiDoRol: BASE_ID + 12,
  corridaA: BASE_ID + 20, corridaB: BASE_ID + 21, corridaC: BASE_ID + 22, lixo: BASE_ID + 23,
  liderPin: BASE_ID + 30, pinViraLider: BASE_ID + 31, viraLider: BASE_ID + 32, viraGeral: BASE_ID + 33, geral2: BASE_ID + 34, secArea: BASE_ID + 35,
  presidente: BASE_ID + 36, muitas: BASE_ID + 37, delegado: BASE_ID + 38, juntaA: BASE_ID + 39, juntaB: BASE_ID + 40,
  antigaSemCargo: BASE_ID + 41, tesNova: BASE_ID + 42, m5Fica: BASE_ID + 43, m5Sai: BASE_ID + 44, vice: BASE_ID + 45, tesContato: BASE_ID + 46,
  preX: BASE_ID + 47, preY: BASE_ID + 48, preG: BASE_ID + 49, preE: BASE_ID + 50, sobe: BASE_ID + 51, nb3Antiga: BASE_ID + 52, nb3Tes: BASE_ID + 53,
  linkA: BASE_ID + 54, linkSem: BASE_ID + 55, linkB: BASE_ID + 56, linkC: BASE_ID + 57, conselho: BASE_ID + 58
};
const NOME_SEDE = "Sede Login E2E500";
const NOME_OUTRA = "Outra Login E2E500";
const ORIGEM_APP = { origin: "http://localhost:4280" };
const SENHA = {
  pinAntigo: "4826", fraca: "12345678", forteDoCargo: "Rio-Tocantins-na-cheia", geralDoCargo: "Cedro-Azul-da-Geral-77",
  nova: "Ipê amarelo na praça", outraNova: "Castanha do Pará no quintal", bloqueio: "Açaí com farinha d'água", trocada: "Bacuri maduro no pé"
};
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 200)}`;
const iguais = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.50.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });   // cada chamada com a sua conexão: o roteiro não esbarra no freio por origem

const entrar = (matricula, senha, extra = {}, headers = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha, ...extra }, headers: { ...ip(), "user-agent": "Roteiro E2E500", ...headers } });
const criarSenha = (bilhete, senha, extra = {}) => chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete, senha, ...extra }, headers: { ...ip(), "user-agent": "Roteiro E2E500" } });
// o renovar e o sair só leem o cookie do aparelho com a origem do aplicativo (o ajuste do portão): por padrão vão com ela; a seção 12 manda outra
const renovar = (cookie, origem = ORIGEM_APP) => chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: { ...ip(), "user-agent": "Roteiro E2E500", ...origem, ...(cookie ? { cookie } : {}) } });
const sair = (token, cookie, origem = ORIGEM_APP) => chamarRota("LogoutSecretaria/index.js", { metodo: "POST", corpo: {}, token, headers: { ...origem, ...(cookie ? { cookie } : {}) } });
const trocar = (token, senhaAtual, novaSenha) => chamarRota("TrocarSenha/index.js", { metodo: "POST", token, corpo: { senhaAtual, novaSenha } });
const sessoes = (token) => chamarRota("GestaoSessoes/index.js", { metodo: "GET", token });
const encerrar = (token, id) => chamarRota("GestaoSessoes/index.js", { metodo: "PUT", token, binding: { id }, corpo: { acao: "ENCERRAR" } });
const cookieDe = (r) => { const c = r && r.headers && r.headers["Set-Cookie"]; return c ? String(c).split(";")[0] : null; };
const sidDe = (token) => { const s = L.auth.getSessao(token); return s && s.sid; };
const sessaoLinha = (sid) => L.um("SELECT CAST(Encerrada AS INT) AS Encerrada, CASE WHEN LembrarAte IS NULL THEN NULL ELSE DATEDIFF(MINUTE, SYSUTCDATETIME(), LembrarAte) END AS Minutos, CASE WHEN AparelhoHash IS NULL THEN 0 ELSE 1 END AS TemHash FROM SessoesAtivas WHERE SessaoId = @sid", { sid });
const senhaLinha = (id) => L.um("SELECT CAST(Provisoria AS INT) AS Provisoria, SenhaHash FROM SenhasPessoa WHERE MembroId = @id", { id });
const trilha = (id, acao) => q("SELECT Acao, ISNULL(DadosDepois, N'') AS DadosDepois, UsuarioId FROM AuditLog WHERE RegistroId = @id AND Acao = @a ORDER BY AuditId", { id, a: acao });
const contarSessoes = (id) => escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @id", { id });

async function principal() {
  const pool = await obterPool();
  const senhaPessoa = require(L.path.join(L.API, "shared/senhaPessoa.js"));
  const pinMembro = require(L.path.join(L.API, "shared/pinMembro.js"));

  console.log("== o cenário ==");
  ok(Number(await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.SessoesAtivas') AND name IN (N'AparelhoHash', N'AparelhoAnteriorHash', N'AparelhoAnteriorAte', N'LembrarAte', N'LembradoComChave')")) === 5
    && Number(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = N'SenhasPessoa'")) === 1
    && Number(await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'SENHA_PROVISORIA_NA_GERAL'")) === 1
    && Number(await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'ACESSO_DE_CARGO_DA_GERAL'")) === 1
    && Number(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = N'LinksCriarSenha'")) === 1, "as migrações 500 a 505 estão na base (aplicadas duas vezes pelo preparar-500)");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Login E2E500'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const sede = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_SEDE, a: area }))[0].id;
  const outra = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_OUTRA, a: area }))[0].id;
  for (const [chave, id] of Object.entries(ID)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, EstadoCivil, Email)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1984-03-12', '2010-05-02', 'F', 'CASADO', @e)`,
    { id, n: `Pessoa ${chave} E2E500`, c: chave === "secOutra" ? outra : sede, e: chave === "esqueci" ? "esqueci.e2e500@exemplo.org" : null });
  }
  const { TERMOS } = require(L.path.join(L.API, "shared/termos.js"));
  for (const m of Object.values(ID)) for (const [tipo, t] of Object.entries(TERMOS)) await q("INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m, t: tipo, v: t.versao });
  const papel = async (nome, nivel, permissoes) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
  const pGeral = await papel("Geral E2E500", "GLOBAL", "pessoas,permissoes");
  const pSec = await papel("Secretaria Local E2E500", "CONGREGACAO", "pessoas");
  const pDir = await papel("Dirigente E2E500", "CONGREGACAO", "reunioes");
  const cargo = (m, p, tipo, escopo, senhaDoCargo) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, @h)",
    { m, p, t: tipo, e: escopo, h: senhaDoCargo ? L.auth.hashSenha(senhaDoCargo) : null });
  await cargo(ID.geral, pGeral, "GLOBAL", null, SENHA.geralDoCargo);
  await cargo(ID.secLocal, pSec, "CONGREGACAO", sede, null);
  await cargo(ID.secOutra, pSec, "CONGREGACAO", outra, null);
  await cargo(ID.liderFraca, pDir, "CONGREGACAO", sede, SENHA.fraca);
  await cargo(ID.liderForte, pDir, "CONGREGACAO", sede, SENHA.forteDoCargo);
  await pinMembro.gravarPin(pool, ID.membroPin, SENHA.pinAntigo);
  await senhaPessoa.gravarSenha(pool, ID.bloqueio, SENHA.bloqueio);
  for (const id of [ID.secLocal, ID.secOutra, ID.saiDoRol, ID.lixo]) await senhaPessoa.gravarSenha(pool, id, SENHA.nova);
  const secLocal = () => L.LIDER(ID.secLocal, ["pessoas"], [NOME_SEDE]);
  const secOutra = () => L.LIDER(ID.secOutra, ["pessoas"], [NOME_OUTRA]);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. o PIN antigo abre só \"crie a sua senha\" ==");
  const p1 = await entrar(ID.membroPin, SENHA.pinAntigo);
  ok(p1.status === 200 && p1.body.sucesso === true && p1.body.criarSenha === "PIN" && typeof p1.body.bilhete === "string" && !p1.body.token,
    "o PIN certo devolve \"crie a sua senha\" com o bilhete, sem token", resumo(p1));
  ok(Number(await contarSessoes(ID.membroPin)) === 0 && !(await senhaLinha(ID.membroPin)), "nenhuma sessão aberta e nenhuma senha gravada ainda");
  const fraca1 = await criarSenha(p1.body.bilhete, SENHA.fraca);
  const matr1 = await criarSenha(p1.body.bilhete, String(ID.membroPin));
  const nasc1 = await criarSenha(p1.body.bilhete, "maria12031984");
  ok(fraca1.status === 400 && matr1.status === 400 && nasc1.status === 400 && !(await senhaLinha(ID.membroPin)),
    "a senha fácil, a matrícula e a data de nascimento são recusadas, sem gravar nada", `${resumo(fraca1)} | ${resumo(matr1)} | ${resumo(nasc1)}`);
  const c1 = await criarSenha(p1.body.bilhete, SENHA.nova);
  const linha1 = await senhaLinha(ID.membroPin);
  ok(c1.status === 200 && typeof c1.body.token === "string" && L.auth.getSessao(c1.body.token).via === "MEMBRO", "criada, a sessão de membro abre (via MEMBRO)", resumo(c1));
  ok(linha1 && linha1.Provisoria === 0 && /^s1:/.test(linha1.SenhaHash) && !linha1.SenhaHash.includes(SENHA.nova), "a senha fica só como hash (s1), não provisória");
  ok(Number(await escalar("SELECT COUNT(*) FROM MembroPins WHERE MembroId = @id", { id: ID.membroPin })) === 0, "o PIN antigo some do banco");
  const t1 = await trilha(ID.membroPin, "SENHA_CRIADA");
  ok(t1.length === 1 && /PIN/.test(t1[0].DadosDepois) && !t1[0].DadosDepois.includes(SENHA.nova), "a trilha registra a criação (motivo PIN), sem a senha", JSON.stringify(t1));
  const reuso = await criarSenha(p1.body.bilhete, SENHA.outraNova);
  ok(reuso.status === 401 && (await senhaLinha(ID.membroPin)).SenhaHash === linha1.SenhaHash, "o mesmo bilhete não serve de novo (a senha já mudou)", resumo(reuso));
  const pinDeNovo = await entrar(ID.membroPin, SENHA.pinAntigo);
  const naoExiste = await entrar(BASE_ID + 999, SENHA.pinAntigo);
  ok(pinDeNovo.status === 200 && pinDeNovo.body.sucesso === false && iguais(pinDeNovo, naoExiste), "o PIN não entra mais: a mesma resposta de uma matrícula que não existe", resumo(pinDeNovo));
  const comNova = await entrar(ID.membroPin, SENHA.nova);
  ok(comNova.status === 200 && typeof comNova.body.token === "string" && String(comNova.body.matricula) === String(ID.membroPin), "a senha nova entra direto", resumo(comNova));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. a senha antiga do cargo ==");
  const f2 = await entrar(ID.liderForte, SENHA.forteDoCargo);
  const lf = await senhaLinha(ID.liderForte);
  ok(f2.status === 200 && typeof f2.body.token === "string" && L.auth.getSessao(f2.body.token).via === "SENHA", "a senha boa do cargo entra na hora (sessão de liderança)", resumo(f2));
  ok(lf && lf.Provisoria === 0 && senhaPessoa.verificarSenha(SENHA.forteDoCargo, ID.liderForte, lf.SenhaHash), "e vira a senha própria da pessoa");
  ok((await trilha(ID.liderForte, "SENHA_PROPRIA_DA_SENHA_DO_CARGO")).length === 1, "a passagem fica na trilha");
  const fr2 = await entrar(ID.liderFraca, SENHA.fraca);
  ok(fr2.status === 200 && fr2.body.criarSenha === "FRACA" && !fr2.body.token && !(await senhaLinha(ID.liderFraca)), "a senha fraca do cargo só abre \"crie a sua senha\"", resumo(fr2));
  const cf2 = await criarSenha(fr2.body.bilhete, SENHA.outraNova);
  const velhaFraca = await entrar(ID.liderFraca, SENHA.fraca);
  ok(cf2.status === 200 && typeof cf2.body.token === "string" && velhaFraca.body.sucesso === false, "criada a nova, a senha fraca do cargo não entra mais", `${resumo(cf2)} | ${resumo(velhaFraca)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 3. quem não tem credencial nenhuma ==");
  const s3 = await entrar(ID.semNada, "qualquer-coisa-123");
  const e3 = await entrar(ID.liderForte, "errada-de-proposito-1");
  const n3 = await entrar(BASE_ID + 998, "qualquer-coisa-123");
  ok(iguais(s3, n3) && iguais(s3, e3) && s3.body.sucesso === false, "a mesma resposta para quem não tem senha, quem errou e quem não existe", `${resumo(s3)} | ${resumo(e3)}`);
  ok(Number(await escalar("SELECT COUNT(*) FROM AcessoTentativas WHERE MembroId = @id", { id: ID.semNada })) === 0, "sem credencial, a recusa não gasta tentativa (ninguém trava o primeiro acesso de outro)");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 4. lembrar este aparelho ==");
  const l4 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const bruto4 = String((l4.headers || {})["Set-Cookie"] || "");
  const sid4 = sidDe(l4.body.token);
  const cookie4 = cookieDe(l4);
  ok(l4.status === 200 && /^ieadespa_aparelho=[0-9a-f-]{36}\.[A-Za-z0-9_-]{20,}; /.test(bruto4) && /HttpOnly/i.test(bruto4) && /SameSite=Strict/i.test(bruto4)
    && /Path=\/api\/auth/i.test(bruto4) && /Secure/i.test(bruto4) && bruto4.includes(sid4), "o cookie do aparelho: HttpOnly, Secure, SameSite=Strict, só /api/auth, preso à sessão", bruto4.replace(/\.[^;]+/, ".<segredo>"));
  const linha4 = await sessaoLinha(sid4);
  ok(linha4 && linha4.TemHash === 1 && linha4.Minutos > 29 * 24 * 60 && linha4.Minutos <= 30 * 24 * 60, "no banco, só o hash do segredo e 30 dias de validade", JSON.stringify(linha4));
  const semLembrar = await entrar(ID.liderForte, SENHA.forteDoCargo);
  ok(!((semLembrar.headers || {})["Set-Cookie"]) && (await sessaoLinha(sidDe(semLembrar.body.token))).Minutos === null, "sem marcar \"lembrar\", nada de cookie nem de validade longa");
  const lista4 = await sessoes(l4.body.token);
  const esta4 = (lista4.body || []).find((s) => String(s.sessaoId).toLowerCase() === String(sid4).toLowerCase());
  ok(lista4.status === 200 && esta4 && esta4.atual === true && typeof esta4.lembrarAte === "string", "Minhas sessões mostra \"este aparelho\" e até quando fica lembrado", JSON.stringify(esta4));
  await q("UPDATE SessoesAtivas SET LembrarAte = DATEADD(DAY, 2, SYSUTCDATETIME()) WHERE SessaoId = @sid", { sid: sid4 });   // um uso empurra de novo os 30 dias
  const r4 = await renovar(cookie4);
  const cookie4b = cookieDe(r4);
  ok(r4.status === 200 && typeof r4.body.token === "string" && sidDe(r4.body.token) === sid4 && cookie4b && cookie4b !== cookie4,
    "a renovação: um token novo da MESMA sessão e um segredo novo no cookie", resumo(r4));
  ok(L.auth.getSessao(r4.body.token).fator && L.auth.getSessao(r4.body.token).fator.via === "NENHUM", "a renovação não conta como confirmação recente (os atos de dinheiro grande pedem de novo)");
  ok((await sessaoLinha(sid4)).Minutos > 29 * 24 * 60, "cada uso empurra de novo os 30 dias");
  const anterior4 = await renovar(cookie4);
  ok(anterior4.status === 200 && sidDe(anterior4.body.token) === sid4 && !cookieDe(anterior4), "o segredo anterior ainda vale 1 minuto (duas abas abertas juntas), sem trocar de novo", resumo(anterior4));
  const torto = await renovar(`ieadespa_aparelho=${sid4}.curto`);
  ok(torto.status === 401 && !torto.body.token && (await sessaoLinha(sid4)).Encerrada === 0,
    "o id da sessão com um segredo sem a forma certa é recusado, sem derrubar a sessão de quem é dono", resumo(torto));
  await q("UPDATE SessoesAtivas SET AparelhoAnteriorAte = DATEADD(MINUTE, -5, SYSUTCDATETIME()) WHERE SessaoId = @sid", { sid: sid4 });
  const copiado = await renovar(cookie4);
  ok(copiado.status === 401 && (await sessaoLinha(sid4)).Encerrada === 1 && L.auth.getSessao(r4.body.token) === null,
    "o segredo antigo usado depois do minuto (cookie copiado): a sessão cai para todos", resumo(copiado));
  const copiado4 = await trilha(ID.liderForte, "APARELHO_LEMBRADO_COPIADO");
  ok(copiado4.length === 1 && /ANTERIOR/.test(copiado4[0].DadosDepois), "e a trilha registra o cookie copiado (o segredo anterior)", JSON.stringify(copiado4));
  ok((await renovar(cookie4b)).status === 401, "o segredo novo também não renova mais (a sessão foi encerrada)");
  // o segredo com a forma certa que nunca foi o desta sessão (quem copiou renovou mais de uma vez, ou um forjado): também derruba, com a trilha
  const f4 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const sidF4 = sidDe(f4.body.token);
  const forjado = await renovar(`ieadespa_aparelho=${sidF4}.${"A".repeat(43)}`);
  const copiado4b = await trilha(ID.liderForte, "APARELHO_LEMBRADO_COPIADO");
  ok(forjado.status === 401 && /Max-Age=0/i.test(String((forjado.headers || {})["Set-Cookie"])) && (await sessaoLinha(sidF4)).Encerrada === 1
    && (await renovar(cookieDe(f4))).status === 401 && copiado4b.length === 2 && /DESCONHECIDO/.test(copiado4b[1].DadosDepois),
  "o segredo desconhecido com a forma certa: a sessão lembrada cai (o dono entra de novo) e a trilha registra", `${resumo(forjado)} ${JSON.stringify(copiado4b.slice(1))}`);
  const s4 = await entrar(ID.saiDoRol, SENHA.nova, { lembrar: true });
  const sidS4 = sidDe(s4.body.token);   // (lido antes: a sessão encerrada deixa de ser lida pelo token)
  await q("UPDATE MembroReferencia SET Status = 'INATIVO' WHERE MembroId = @id", { id: ID.saiDoRol });
  const fora = await renovar(cookieDe(s4));
  ok(fora.status === 401 && (await sessaoLinha(sidS4)).Encerrada === 1, "quem saiu do rol não renova, e a sessão lembrada se encerra", resumo(fora));
  ok((await renovar(null)).status === 401 && (await renovar("outro=1; ieadespa_aparelho=lixo")).status === 401, "sem cookie ou com cookie torto: 401");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 5. sair, encerrar pela lista e trocar a senha esquecem o aparelho ==");
  const a5 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const sidA5 = sidDe(a5.body.token);
  const sair5 = await sair(a5.body.token, cookieDe(a5));
  ok(sair5.status === 200 && /Max-Age=0/i.test(String(sair5.headers["Set-Cookie"])) && (await sessaoLinha(sidA5)).Encerrada === 1
    && (await renovar(cookieDe(a5))).status === 401, "Sair: a sessão se encerra, o cookie volta apagado e o aparelho não renova mais");
  const b5 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const sidB5 = sidDe(b5.body.token);
  const soCookie = await sair(null, cookieDe(b5));
  ok(soCookie.status === 200 && (await sessaoLinha(sidB5)).Encerrada === 1, "Sair sem a sessão na aba (só o cookie) também esquece o aparelho");
  const outroSid = sidDe((await entrar(ID.liderForte, SENHA.forteDoCargo)).body.token);
  ok((await sair(null, `ieadespa_aparelho=${outroSid}.${"B".repeat(43)}`)).status === 200 && (await sessaoLinha(outroSid)).Encerrada === 0,
    "o id da sessão sem o segredo certo não derruba a sessão de ninguém");
  const c5 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const d5 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  const enc5 = await encerrar(c5.body.token, sidDe(d5.body.token));
  ok(enc5.status === 200 && (await renovar(cookieDe(d5))).status === 401, "encerrar o outro aparelho pela lista: ele não renova mais", resumo(enc5));
  const alheia = await encerrar(c5.body.token, sidDe(comNova.body.token));
  const inexistente = await encerrar(c5.body.token, "aaaaaaaa-0000-0000-0000-00000000e500");
  ok(alheia.status === 404 && iguais(alheia, inexistente) && (await sessaoLinha(sidDe(comNova.body.token))).Encerrada === 0, "a sessão de outra pessoa: o mesmo 404 da que não existe, e nada muda");
  const e5 = await entrar(ID.liderForte, SENHA.forteDoCargo, { lembrar: true });
  // o outro aparelho entrou há 3 dias (a sessão de 12 h já venceu; só o cookie a mantém): a troca da senha tem de alcançá-lo também
  await q("UPDATE SessoesAtivas SET CriadoEm = DATEADD(DAY, -3, SYSUTCDATETIME()) WHERE SessaoId = @sid", { sid: sidDe(e5.body.token) });
  const errada5 = await trocar(c5.body.token, "nao-e-a-senha-atual", SENHA.trocada);
  ok(errada5.status === 403 && senhaPessoa.verificarSenha(SENHA.forteDoCargo, ID.liderForte, (await senhaLinha(ID.liderForte)).SenhaHash), "a senha atual errada não troca nada", resumo(errada5));
  const igual5 = await trocar(c5.body.token, SENHA.forteDoCargo, SENHA.forteDoCargo);
  const fraca5 = await trocar(c5.body.token, SENHA.forteDoCargo, SENHA.fraca);
  ok(igual5.status === 400 && fraca5.status === 400, "a nova igual à atual e a nova fraca são recusadas", `${resumo(igual5)} | ${resumo(fraca5)}`);
  const t5 = await trocar(c5.body.token, SENHA.forteDoCargo, SENHA.trocada);
  ok(t5.status === 200 && (await renovar(cookieDe(e5))).status === 401 && L.auth.getSessao(e5.body.token) === null, "trocada: o outro aparelho lembrado cai", resumo(t5));
  ok(L.auth.getSessao(c5.body.token) !== null && (await renovar(cookieDe(c5))).status === 200, "e o aparelho de quem trocou continua (sessão e lembrança)");
  ok((await entrar(ID.liderForte, SENHA.forteDoCargo)).body.sucesso === false && typeof (await entrar(ID.liderForte, SENHA.trocada)).body.token === "string", "a velha não entra; a nova entra");
  ok((await trilha(ID.liderForte, "SENHA_TROCADA_PELA_PESSOA")).length === 1, "a troca fica na trilha");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 6. o bloqueio e a senha provisória da secretaria ==");
  const erros = [];
  for (let i = 0; i < 5; i++) erros.push(await entrar(ID.bloqueio, `errada-numero-${i}`));
  const certa6 = await entrar(ID.bloqueio, SENHA.bloqueio);
  ok(erros.every((r) => r.body.sucesso === false) && certa6.body.sucesso === false && iguais(certa6, erros[0]), "5 erros bloqueiam: a senha certa também é recusada, com a mesma resposta", resumo(certa6));
  const g6 = await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: secLocal(), corpo: { membroId: ID.bloqueio } });
  const linha6 = await senhaLinha(ID.bloqueio);
  ok(g6.status === 200 && /^[A-Za-z0-9-]{8,}$/.test(String(g6.body.senhaProvisoria || "")) && linha6.Provisoria === 1, "a secretaria da congregação gera a senha provisória", resumo({ status: g6.status, body: { ...g6.body, senhaProvisoria: "<oculta>" } }));
  ok(!JSON.stringify(await q("SELECT DadosDepois FROM AuditLog WHERE RegistroId = @id", { id: ID.bloqueio })).includes(String(g6.body.senhaProvisoria)), "a trilha não leva a senha provisória");
  const fora6 = await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: secOutra(), corpo: { membroId: ID.bloqueio } });
  const naoExiste6 = await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: secOutra(), corpo: { membroId: BASE_ID + 997 } });
  ok(fora6.status === 403 && iguais(fora6, naoExiste6) && (await senhaLinha(ID.bloqueio)).SenhaHash === linha6.SenhaHash, "a secretaria de outra congregação: o mesmo 403 de quem não existe, e nada muda");
  const comum6 = await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: L.sessao(ID.membroPin, { via: "MEMBRO" }), corpo: { membroId: ID.bloqueio } });
  ok(comum6.status === 403, "o membro comum não gera senha de ninguém", resumo(comum6));
  const velha6 = await entrar(ID.bloqueio, SENHA.bloqueio);
  const p6 = await entrar(ID.bloqueio, String(g6.body.senhaProvisoria).toLowerCase());
  ok(velha6.body.sucesso === false && p6.status === 200 && p6.body.criarSenha === "PROVISORIA" && !p6.body.token, "a velha não vale mais; a provisória (digitada em minúsculas) desbloqueia e abre só \"crie a sua senha\"", resumo(p6));
  ok((await trilha(ID.bloqueio, "SENHA_PROVISORIA_USADA")).length === 1, "o uso da provisória fica na trilha");
  const prov6 = await criarSenha(p6.body.bilhete, String(g6.body.senhaProvisoria).toLowerCase().replace(/-/g, " "));
  ok(prov6.status === 400 && /provisória/.test(prov6.body.mensagem) && !prov6.body.token && (await senhaLinha(ID.bloqueio)).Provisoria === 1, "a senha provisória (mesmo escrita de outro jeito) não vale como a senha nova", resumo(prov6));
  const c6 = await criarSenha(p6.body.bilhete, SENHA.outraNova);
  ok(c6.status === 200 && typeof c6.body.token === "string" && (await senhaLinha(ID.bloqueio)).Provisoria === 0, "criada a dela, entra", resumo(c6));
  await q("UPDATE SenhasPessoa SET SenhaHash = @h, Provisoria = 1, ProvisoriaExpiraEm = DATEADD(DAY, -1, SYSUTCDATETIME()), DefinidaPorMembroId = @s WHERE MembroId = @id",
    { h: senhaPessoa.hashSenha(senhaPessoa.formaDaProvisoria("VENC-IDA1-2345"), ID.bloqueio), s: ID.secLocal, id: ID.bloqueio });
  ok((await entrar(ID.bloqueio, "VENC-IDA1-2345")).body.sucesso === false, "a provisória vencida (7 dias) não entra");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 7. esqueci a senha ==");
  const sol7 = await chamarRota("SolicitarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.esqueci }, headers: ip() });
  const solNao = await chamarRota("SolicitarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: BASE_ID + 996 }, headers: ip() });
  ok(sol7.status === 200 && iguais(sol7, solNao), "o pedido do código: a mesma resposta para quem existe e quem não existe", resumo(sol7));
  const codigoAcesso = require(L.path.join(L.API, "shared/codigoAcesso.js"));
  const n7 = await q("UPDATE CodigosAcessoMembro SET CodigoHash = @h OUTPUT INSERTED.MembroId WHERE MembroId = @id", { h: codigoAcesso.hashCodigo("246810"), id: ID.esqueci });   // o código "do e-mail", de mentira
  ok(n7.length === 1, "o código ficou guardado (só o hash)");
  const antes7 = Number(await contarSessoes(ID.esqueci));
  const errado7 = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.esqueci, codigo: "135790" }, headers: ip() });
  ok(errado7.body.sucesso === false && !errado7.body.bilhete, "o código errado não abre nada", resumo(errado7));
  const k7 = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.esqueci, codigo: "246810" }, headers: ip() });
  ok(k7.body.sucesso === true && k7.body.criarSenha === "ESQUECI" && typeof k7.body.bilhete === "string" && !k7.body.token && Number(await contarSessoes(ID.esqueci)) === antes7,
    "o código certo abre \"crie a sua senha\", nunca a sessão", resumo(k7));
  const c7 = await criarSenha(k7.body.bilhete, SENHA.nova, { lembrar: true });
  ok(c7.status === 200 && typeof c7.body.token === "string" && cookieDe(c7), "criada a senha, entra (e lembra o aparelho, se marcou)", resumo(c7));
  const k7b = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.esqueci, codigo: "246810" }, headers: ip() });
  ok(k7b.body.sucesso === false, "o mesmo código não serve duas vezes", resumo(k7b));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 8. a Geral: a senha abre a etapa da chave ==");
  const antes8 = Number(await contarSessoes(ID.geral));
  const g8 = await entrar(ID.geral, SENHA.geralDoCargo, { lembrar: true }, ORIGEM_APP);
  ok(g8.status === 200 && g8.body.segundoFator === "cadastrar" && typeof g8.body.bilhete === "string" && g8.body.opcoes && typeof g8.body.opcoes.challenge === "string"
    && !g8.body.token && !(g8.headers || {})["Set-Cookie"], "a senha certa da Geral, sem chave ainda: o cadastro da chave deste aparelho, sem token nem cookie", resumo(g8));
  ok(Number(await contarSessoes(ID.geral)) === antes8, "nenhuma sessão aberta antes da chave");
  const semOrigem = await entrar(ID.geral, SENHA.geralDoCargo);
  ok(semOrigem.status === 400 && !semOrigem.body.token, "sem a origem do aplicativo, a etapa da chave é recusada (a chave é presa ao endereço)", resumo(semOrigem));
  const sf = (acao, corpo) => chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao }, corpo, headers: { ...ORIGEM_APP, ...ip() } });
  const cod8 = await sf("codigo", { bilhete: g8.body.bilhete });
  const env8 = await sf("codigo/enviar", { bilhete: g8.body.bilhete });
  ok(cod8.status === 410 && env8.status === 410, "o código por e-mail da Geral acabou (410)", `${resumo(cod8)} | ${resumo(env8)}`);
  const lixo8 = await sf("cadastro", { bilhete: g8.body.bilhete, resposta: { id: "x", rawId: "x", type: "public-key", response: {} } });
  const forjado8 = await sf("cadastro", { bilhete: g8.body.bilhete.slice(0, -4) + "AAAA", resposta: {} });
  ok(lixo8.body.sucesso === false && !lixo8.body.token && forjado8.status === 401 && Number(await contarSessoes(ID.geral)) === antes8,
    "a resposta torta do aparelho e o bilhete forjado não abrem sessão", `${resumo(lixo8)} | ${resumo(forjado8)}`);
  const usar8 = await sf("chave/opcoes", { bilhete: g8.body.bilhete });
  ok(usar8.status >= 400 && !usar8.body.opcoes, "o bilhete do cadastro não serve para \"usar a chave\" (a pessoa não tem chave)", resumo(usar8));
  const confGeral = await chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao: "confirmar/senha" }, token: L.GERAL(ID.geral, ["pessoas", "permissoes"]), corpo: { senha: SENHA.geralDoCargo } });
  ok(confGeral.status === 403 && !confGeral.body.token, "na Geral, a confirmação reforçada é só a chave: a senha é recusada", resumo(confGeral));
  const tokLocal = (await entrar(ID.liderFraca, SENHA.outraNova)).body.token;
  const confErrada = await chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao: "confirmar/senha" }, token: tokLocal, corpo: { senha: "nao-e-esta-senha" } });
  const confCerta = await chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao: "confirmar/senha" }, token: tokLocal, corpo: { senha: SENHA.outraNova } });
  const fator = confCerta.body && confCerta.body.token ? L.auth.getSessao(confCerta.body.token).fator : null;
  ok(confErrada.status === 403 && confCerta.status === 200 && fator && fator.via === "SENHA" && Date.now() - fator.em < 60000 && sidDe(confCerta.body.token) === sidDe(tokLocal),
    "nos outros cargos, a senha de novo confirma (a mesma sessão, o carimbo novo); a errada não", `${resumo(confErrada)} | ${resumo(confCerta)}`);
  const codChave = await chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao: "confirmar/codigo/enviar" }, token: tokLocal, corpo: {} });
  ok(codChave.status === 410, "o código por e-mail da confirmação também acabou (410)", resumo(codChave));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 9. dar o cargo não mexe em senha; a trava do último administrador conta a senha própria ==");
  const da9 = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(ID.geral, ["pessoas", "permissoes"]),
    corpo: { membroId: ID.novoLider, papelId: pDir, escopoTipo: "CONGREGACAO", escopoId: sede, senha: "senha-que-a-secretaria-escolheu" } });
  const cargo9 = await L.um("SELECT SenhaHash FROM Lideranca WHERE MembroId = @id", { id: ID.novoLider });
  ok(da9.status === 200 && da9.body.sucesso === true && cargo9 && cargo9.SenhaHash === null && !(await senhaLinha(ID.novoLider)), "o cargo é dado sem gravar senha nenhuma (nem a que veio no pedido)", resumo(da9));
  ok((await entrar(ID.novoLider, "senha-que-a-secretaria-escolheu")).body.sucesso === false, "e a senha que veio no pedido não entra");
  const travaPermissoes = require(L.path.join(L.API, "shared/travaPermissoes.js"));
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, 'GLOBAL', NULL, NULL)", { m: ID.adminX, p: pGeral });
  const sem9 = await travaPermissoes.situacaoDoCargo(pool, L.sql, ID.adminX, hojeBrasilia());
  await senhaPessoa.gravarSenha(pool, ID.adminX, "Senha provisoria qualquer", { provisoriaPor: ID.secLocal });
  const prov9 = await travaPermissoes.situacaoDoCargo(pool, L.sql, ID.adminX, hojeBrasilia());
  await senhaPessoa.gravarSenha(pool, ID.adminX, SENHA.nova);
  const propria9 = await travaPermissoes.situacaoDoCargo(pool, L.sql, ID.adminX, hojeBrasilia());
  ok(!sem9.alvoAdministra && !prov9.alvoAdministra && propria9.alvoAdministra, "quem administra: só com a senha própria (sem senha ou só com a provisória, não conta)",
    JSON.stringify([sem9, prov9, propria9]));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 10. lixo e injeção ==");
  const retrato = async () => JSON.stringify(await q(`SELECT (SELECT COUNT(*) FROM SenhasPessoa) s, (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM SenhasPessoa) cs,
    (SELECT COUNT(*) FROM SessoesAtivas) n, (SELECT COUNT(*) FROM Lideranca) l, (SELECT COUNT(*) FROM MembroPins) p`));
  const antes10 = await retrato();
  const quebras = [];
  let chamadas = 0;
  for (const campo of ["matricula", "senha", "lembrar"]) for (const lixo of L.LIXO) {
    const corpo = { matricula: ID.lixo, senha: SENHA.nova + "-errada", lembrar: false };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    const r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo, headers: ip() });
    chamadas++;
    if (r.status >= 500 || r.status === 0 || (r.body && r.body.token)) quebras.push(`${campo}=${JSON.stringify(lixo).slice(0, 30)} -> ${resumo(r)}`);
  }
  for (const lixo of L.LIXO) {
    for (const [rotulo, chamada] of [
      ["criar-senha bilhete", () => criarSenha(lixo, SENHA.nova)],
      ["criar-senha senha", () => criarSenha(p1.body.bilhete, lixo)],
      ["renovar cookie", () => renovar(typeof lixo === "string" ? `ieadespa_aparelho=${lixo}` : null)],
      ["sair cookie", () => sair(null, typeof lixo === "string" ? `ieadespa_aparelho=${lixo}` : undefined)],
      ["trocar nova", () => trocar(c6.body.token, SENHA.outraNova, lixo)],
      ["segundo fator bilhete", () => sf("cadastro", { bilhete: lixo, resposta: lixo })],
      ["confirmar codigo", () => chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: lixo, codigo: lixo }, headers: ip() })]
    ]) {
      const r = await chamada();
      chamadas++;
      if (r.status >= 500 || r.status === 0 || (r.body && r.body.token)) quebras.push(`${rotulo}=${JSON.stringify(lixo).slice(0, 30)} -> ${resumo(r)}`);
    }
  }
  ok(quebras.length === 0, `${chamadas} chamadas com lixo e injeção nas rotas novas: nenhum 500 e nenhuma sessão aberta`, quebras.slice(0, 5).join(" || "));
  ok((await retrato()) === antes10, "e o banco ficou igual (as senhas, as sessões, os cargos, os PINs)");
  const inj = await entrar("5000023 OR 1=1", SENHA.nova);
  const inj2 = await entrar(ID.lixo, "' OR 1=1 --");
  ok(inj.status === 400 && inj2.body.sucesso === false && (await senhaLinha(ID.lixo)) && senhaPessoa.verificarSenha(SENHA.nova, ID.lixo, (await senhaLinha(ID.lixo)).SenhaHash),
    "a injeção na matrícula é recusada no começo; na senha é só uma senha errada", `${resumo(inj)} | ${resumo(inj2)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 11. corridas de verdade (um processo por pedido) ==");
  const { spawn } = require("child_process");
  const disparar = async (chamadas) => {
    const t0 = Date.now() + 6000 + chamadas.length * 600;   // folga para os processos subirem a ponte e conectarem
    return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
      const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
      let saida = ""; p.stdout.on("data", (d) => { saida += d; });
      p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1, erro: "sem resultado" }); });
    })));
  };
  const gravar4 = await disparar([1, 2, 3, 4].map((i) => ({ funcao: { modulo: "senhaPessoa", nome: "gravarSenha", args: [ID.corridaA, `Senha da corrida numero ${i}`] } })));
  ok(gravar4.every((r) => r.status === 200) && Number(await escalar("SELECT COUNT(*) FROM SenhasPessoa WHERE MembroId = @id", { id: ID.corridaA })) === 1,
    "a primeira senha gravada por quatro ao mesmo tempo: nenhum erro e uma linha só", JSON.stringify(gravar4));
  await pinMembro.gravarPin(pool, ID.corridaB, "7391");
  const b11 = await entrar(ID.corridaB, "7391");
  const criar4 = await disparar([1, 2, 3, 4].map((i) => ({ handler: "criarSenha", publica: true, corpo: { bilhete: b11.body.bilhete, senha: `Outra senha da corrida ${i}` }, headers: { "x-forwarded-for": `177.60.0.${i}` } })));
  ok(criar4.every((r) => r.status === 200 || r.status === 401) && criar4.some((r) => r.status === 200)
    && Number(await escalar("SELECT COUNT(*) FROM SenhasPessoa WHERE MembroId = @id", { id: ID.corridaB })) === 1, "o mesmo bilhete por quatro ao mesmo tempo: nenhum erro e uma senha só",
    JSON.stringify(criar4));
  await senhaPessoa.gravarSenha(pool, ID.corridaC, SENHA.nova);
  const erros8 = await disparar([1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ handler: "entrar", publica: true, corpo: { matricula: ID.corridaC, senha: `errada da corrida ${i}` }, headers: { "x-forwarded-for": `177.61.0.${i}` } })));
  const falhas = Number(await escalar("SELECT Falhas FROM AcessoTentativas WHERE MembroId = @id AND Canal = 'SENHA'", { id: ID.corridaC }));
  const depois11 = await entrar(ID.corridaC, SENHA.nova);
  ok(erros8.every((r) => r.status === 200 && r.body && r.body.sucesso === false) && falhas >= 5 && depois11.body.sucesso === false,
    "oito erros ao mesmo tempo: nenhum escapa da conta, e a pessoa fica bloqueada", `falhas=${falhas} ${JSON.stringify(erros8.map((r) => r.status))}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 12. os ajustes do portão (03/12) ==");
  // quem tem cargo não entra pelo PIN antigo: o PIN é só do membro comum (o cargo entra pela senha própria ou pela provisória do nível de cima)
  await cargo(ID.liderPin, pDir, "CONGREGACAO", sede, null);
  await pinMembro.gravarPin(pool, ID.liderPin, "5937");
  const i1 = await entrar(ID.liderPin, "5937");
  const i1n = await entrar(BASE_ID + 995, "5937");
  ok(i1.status === 200 && i1.body.sucesso === false && !i1.body.bilhete && !i1.body.token && iguais(i1, i1n) && Number(await contarSessoes(ID.liderPin)) === 0,
    "quem tem cargo não entra pelo PIN antigo: a mesma resposta de quem não existe, sem \"crie a sua senha\" nem sessão", resumo(i1));
  await pinMembro.gravarPin(pool, ID.pinViraLider, "6284");
  const i1b = await entrar(ID.pinViraLider, "6284");
  await cargo(ID.pinViraLider, pDir, "CONGREGACAO", sede, null);   // o cargo chega entre o PIN e a senha nova
  const i1c = await criarSenha(i1b.body.bilhete, SENHA.nova);
  ok(i1b.body.criarSenha === "PIN" && i1c.status === 401 && !i1c.body.token && !(await senhaLinha(ID.pinViraLider)),
    "o bilhete do PIN de quem ganhou cargo depois não cria a senha (401)", `${resumo(i1b)} | ${resumo(i1c)}`);

  // o 1º cargo derruba as sessões da pessoa, até o aparelho lembrado
  await senhaPessoa.gravarSenha(pool, ID.viraLider, SENHA.nova);
  const i2 = await entrar(ID.viraLider, SENHA.nova, { lembrar: true });
  const sidI2 = sidDe(i2.body.token);
  const da12 = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(ID.geral, ["pessoas", "permissoes"]),
    corpo: { membroId: ID.viraLider, papelId: pDir, escopoTipo: "CONGREGACAO", escopoId: sede } });
  ok(da12.status === 200 && da12.body.sucesso === true && (await sessaoLinha(sidI2)).Encerrada === 1 && L.auth.getSessao(i2.body.token) === null
    && (await renovar(cookieDe(i2))).status === 401, "o 1º cargo derruba as sessões da pessoa, até o aparelho lembrado (ela entra de novo, já com o cargo)", resumo(da12));
  // o cargo da Geral que chega por outro caminho (a posse, a suspensão que acaba): o aparelho lembrado sem a chave não o abre
  await senhaPessoa.gravarSenha(pool, ID.viraGeral, SENHA.nova);
  const i2b = await entrar(ID.viraGeral, SENHA.nova, { lembrar: true });
  const i2d = await entrar(ID.viraGeral, SENHA.nova, { lembrar: true });
  const sidI2b = sidDe(i2b.body.token);
  await q("UPDATE SessoesAtivas SET LembradoComChave = 1 WHERE SessaoId = @sid", { sid: sidDe(i2d.body.token) });   // (como se a entrada tivesse passado pela chave)
  const r2b = await renovar(cookieDe(i2b));
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, 'GLOBAL', NULL, NULL)", { m: ID.viraGeral, p: pGeral });
  const r2c = await renovar(cookieDe(r2b));
  const r2d = await renovar(cookieDe(i2d));
  ok(r2b.status === 200 && r2c.status === 401 && !r2c.body.token && (await sessaoLinha(sidI2b)).Encerrada === 1,
    "o cargo da Geral com o aparelho lembrado sem a chave: a sessão acaba (entra pela senha e pela chave)", `${resumo(r2b)} | ${resumo(r2c)}`);
  ok(r2d.status === 200 && typeof r2d.body.token === "string" && L.auth.getSessao(r2d.body.token).nivel === "GLOBAL", "o aparelho lembrado que passou pela chave renova a Geral", resumo(r2d));

  // cadastrar a chave do aparelho pede a confirmação recente (na Geral, só a chave)
  const ch = (token, acao, corpo = {}) => chamarRota("ChavesAcesso/index.js", { metodo: "POST", binding: { acao }, token, corpo, headers: { ...ORIGEM_APP, ...ip() } });
  const conf3 = await entrar(ID.liderForte, SENHA.trocada, { lembrar: true });   // a senha agora: vale como confirmação recente
  const ren3 = await renovar(cookieDe(conf3));                                   // o aparelho lembrado: sem confirmação
  const semConf = await ch(ren3.body.token, "registrar/opcoes");
  const semConfRem = await ch(ren3.body.token, "remover", { chaveId: 1 });
  const comConf = await ch(conf3.body.token, "registrar/opcoes");
  ok(semConf.status === 428 && !semConf.body.opcoes && semConfRem.status === 428 && comConf.status === 200 && comConf.body.opcoes,
    "cadastrar ou remover a chave sem a confirmação recente: 428 (com a senha de agora, segue)", `${resumo(semConf)} | ${resumo(comConf).slice(0, 60)}`);
  const geralSoSenha = L.sessao(ID.geral, { via: "SENHA", fator: { via: "SENHA", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "permissoes"] });
  const g3 = await ch(geralSoSenha, "registrar/opcoes");
  ok(g3.status === 428 && g3.body.confirmarCom === "CHAVE", "na Geral, a senha não confirma o cadastro de uma chave: só a chave", resumo(g3));

  // a senha provisória de quem tem cargo: a secretaria do nível de cima; a da Geral, outra pessoa da Secretaria Geral, com o aviso ao Presidente
  const pSecArea = await papel("Secretaria da Área E2E500", "AREA", "pessoas");
  await cargo(ID.secArea, pSecArea, "AREA", area, null);
  await cargo(ID.geral2, pGeral, "GLOBAL", null, null);
  let pPres = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Presidente'");
  if (!pPres) pPres = await papel("Presidente", "GLOBAL", "pessoas");
  await cargo(ID.presidente, pPres, "GLOBAL", null, null);
  const secArea = () => L.LIDER(ID.secArea, ["pessoas"], [NOME_SEDE, NOME_OUTRA], "AREA");
  const gerarProv = (token, membroId) => chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token, corpo: { membroId } });
  const semSenha = async (id) => !(await senhaLinha(id));
  const local5 = await gerarProv(secLocal(), ID.liderPin);
  ok(local5.status === 403 && /nível de cima/.test(local5.body.mensagem) && !local5.body.senhaProvisoria && await semSenha(ID.liderPin),
    "cargo da congregação: a secretaria da própria congregação não gera a provisória (403, nada gravado)", resumo(local5));
  const area5 = await gerarProv(secArea(), ID.liderPin);
  const p5 = await entrar(ID.liderPin, String(area5.body.senhaProvisoria || "x"));
  ok(area5.status === 200 && /^[A-Za-z0-9-]{8,}$/.test(String(area5.body.senhaProvisoria || "")) && p5.body.criarSenha === "PROVISORIA",
    "a secretaria da área gera; com ela, quem tem cargo abre \"crie a sua senha\"", resumo(p5));
  const areaArea = await gerarProv(L.LIDER(ID.secLocal, ["pessoas"], [NOME_SEDE, NOME_OUTRA], "AREA"), ID.secArea);
  ok(areaArea.status === 403 && await semSenha(ID.secArea), "cargo da área: a secretaria da área não gera (só a Secretaria Geral)", resumo(areaArea));
  const avisos = () => q("SELECT DestinatarioMembroId, ReferenciaTabela, ReferenciaId, Mensagem FROM Notificacoes WHERE RegraChave = N'SENHA_PROVISORIA_NA_GERAL'");
  const antesAviso = (await avisos()).length;
  const daArea5 = await gerarProv(secArea(), ID.geral);
  const propria5 = await gerarProv(L.GERAL(ID.geral, ["pessoas"]), ID.geral);
  ok(daArea5.status === 403 && propria5.status === 403 && /outra pessoa/.test(propria5.body.mensagem) && (await avisos()).length === antesAviso,
    "cargo da Geral: a área não gera, e ninguém gera a própria", `${resumo(daArea5)} | ${resumo(propria5)}`);
  const geral5 = await gerarProv(L.GERAL(ID.geral2, ["pessoas"]), ID.geral);
  const aviso5 = (await avisos()).slice(antesAviso);
  const trilha5 = await q("SELECT TOP 1 AuditId, UsuarioId FROM AuditLog WHERE Tabela = N'SenhasPessoa' AND RegistroId = @m AND Acao = N'SENHA_PROVISORIA_GERADA' ORDER BY AuditId DESC", { m: ID.geral });
  ok(geral5.status === 200 && geral5.body.senhaProvisoria && trilha5.length === 1 && trilha5[0].UsuarioId === ID.geral2,
    "outra pessoa da Secretaria Geral gera a provisória da Geral, com a trilha", resumo({ status: geral5.status, body: { ...geral5.body, senhaProvisoria: "<oculta>" } }));
  ok(aviso5.length === 1 && aviso5[0].DestinatarioMembroId === ID.presidente && aviso5[0].ReferenciaTabela === "AuditLog" && aviso5[0].ReferenciaId === trilha5[0].AuditId
    && !aviso5[0].Mensagem.includes(String(geral5.body.senhaProvisoria)), "o Presidente recebe o aviso no sino (sem a senha)", JSON.stringify(aviso5));

  // Minhas sessões: o aparelho lembrado antigo aparece mesmo depois de muitas entradas
  await senhaPessoa.gravarSenha(pool, ID.muitas, SENHA.nova);
  const velha7 = await entrar(ID.muitas, SENHA.nova, { lembrar: true });
  const sidVelha7 = sidDe(velha7.body.token);
  await q("UPDATE SessoesAtivas SET CriadoEm = DATEADD(DAY, -5, SYSUTCDATETIME()) WHERE SessaoId = @sid", { sid: sidVelha7 });
  let ultima7 = null;
  for (let i = 0; i < 21; i++) ultima7 = await entrar(ID.muitas, SENHA.nova);
  const lista7 = await sessoes(ultima7.body.token);
  ok(lista7.status === 200 && (lista7.body || []).some((s) => String(s.sessaoId).toLowerCase() === String(sidVelha7).toLowerCase() && s.lembrarAte),
    "Minhas sessões mostra o aparelho lembrado de 5 dias atrás, mesmo com 21 entradas depois", `${(lista7.body || []).length} linhas`);

  // a Geral não se delega (cada função tem duas ou mais pessoas); nos outros níveis, como antes
  const hoje8 = hojeBrasilia();
  const daqui10 = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const lidGeral = await escalar("SELECT TOP 1 LiderancaId FROM Lideranca WHERE MembroId = @m", { m: ID.geral });
  const d8 = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: L.GERAL(ID.geral, ["pessoas", "permissoes"]),
    corpo: { liderancaId: lidGeral, delegadoMembroId: ID.delegado, dataInicio: hoje8, dataFim: daqui10 } });
  ok(d8.body.sucesso === false && /não há delegação/.test(d8.body.mensagem) && Number(await escalar("SELECT COUNT(*) FROM DelegacoesAcesso WHERE DelegadoMembroId = @d", { d: ID.delegado })) === 0,
    "delegar o cargo da Geral é recusado, com a mensagem clara", resumo(d8));
  await q(`INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim, Motivo)
    VALUES (@l, @g, @d, DATEADD(DAY, -1, CAST(SYSUTCDATETIME() AS DATE)), DATEADD(DAY, 10, CAST(SYSUTCDATETIME() AS DATE)), N'De antes da decisão (de mentira)')`,
  { l: lidGeral, g: ID.geral, d: ID.delegado });
  await cargo(ID.delegado, pDir, "CONGREGACAO", sede, null);   // (a delegação só entra no crachá de quem tem cargo: a sessão de membro não a lê)
  await senhaPessoa.gravarSenha(pool, ID.delegado, SENHA.nova);
  const e8 = await entrar(ID.delegado, SENHA.nova);
  const s8 = e8.body.token ? L.auth.getSessao(e8.body.token) : null;
  ok(s8 && s8.via === "SENHA" && s8.nivel !== "GLOBAL" && !(s8.permissoes || []).includes("permissoes") && !/"GLOBAL"/.test(JSON.stringify(s8)),
    "a delegação da Geral que já existia não vale: o crachá de quem a recebeu fica sem a Geral", JSON.stringify(s8 && { nivel: s8.nivel, permissoes: s8.permissoes }));
  const lidDir = await escalar("SELECT TOP 1 LiderancaId FROM Lideranca WHERE MembroId = @m", { m: ID.liderForte });
  const d8b = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: L.LIDER(ID.liderForte, ["reunioes"], [NOME_SEDE]),
    corpo: { liderancaId: lidDir, delegadoMembroId: ID.delegado, dataInicio: hoje8, dataFim: daqui10 } });
  ok(d8b.status === 201 && d8b.body.sucesso === true, "nos outros níveis a delegação continua como antes", resumo(d8b));

  // a junção de fichas apaga a senha da ficha que sai (ela é presa à matrícula)
  await senhaPessoa.gravarSenha(pool, ID.juntaA, SENHA.nova);
  await senhaPessoa.gravarSenha(pool, ID.juntaB, SENHA.outraNova);
  const F9 = (acao, { metodo = "GET", corpo = {}, query = {} } = {}) => chamarRota("FichasRepetidas/index.js", { metodo, token: secLocal(), binding: { acao }, corpo, query });
  const cmp9 = await F9("comparar", { query: { a: ID.juntaA, b: ID.juntaB } });
  const j9 = await F9("juntar", { metodo: "POST", corpo: { a: ID.juntaA, b: ID.juntaB, escolhas: {}, versao: cmp9.body && cmp9.body.versao } });
  const ficou9 = (await q("SELECT MembroId FROM MembroReferencia WHERE MembroId IN (@a, @b)", { a: ID.juntaA, b: ID.juntaB })).map((x) => x.MembroId);
  const senhas9 = (await q("SELECT MembroId FROM SenhasPessoa WHERE MembroId IN (@a, @b)", { a: ID.juntaA, b: ID.juntaB })).map((x) => x.MembroId);
  ok(j9.status === 200 && ficou9.length === 1 && senhas9.length === 1 && senhas9[0] === ficou9[0],
    "juntadas as fichas, a senha da que saiu some (fica só a da ficha que fica)", `${resumo(j9)} ficou=${ficou9} senhas=${senhas9}`);
  const senhaDaQueSaiu = ficou9[0] === ID.juntaA ? SENHA.outraNova : SENHA.nova;
  ok(ficou9.length === 1 && (await entrar(ficou9[0], senhaDaQueSaiu)).body.sucesso === false, "e a senha da ficha que saiu não entra na que ficou");

  // o renovar e o sair só com a origem do aplicativo
  const m3 = await entrar(ID.liderForte, SENHA.trocada, { lembrar: true });
  const sidM3 = sidDe(m3.body.token);
  const FORA = { origin: "https://outro-site.exemplo" };
  const rFora = await renovar(cookieDe(m3), FORA);
  const rSem = await renovar(cookieDe(m3), {});
  ok(rFora.status === 403 && rSem.status === 403 && !rFora.body.token && !(rFora.headers || {})["Set-Cookie"],
    "renovar de outra origem (ou sem origem): 403, sem tocar no aparelho", `${resumo(rFora)} | ${resumo(rSem)}`);
  const sFora = await sair(null, cookieDe(m3), FORA);
  ok(sFora.status === 200 && (await sessaoLinha(sidM3)).Encerrada === 0 && !String((sFora.headers || {})["Set-Cookie"] || "").includes("ieadespa_aparelho")
    && (await renovar(cookieDe(m3))).status === 200, "o sair pedido de outra origem não mexe no aparelho lembrado", resumo(sFora));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 13. a reconferência (03/12): o contato e a junção de quem tem cargo, o aviso, a carência do aparelho, as delegações da Geral ==");
  // o e-mail e o celular de quem tem cargo: só a própria pessoa ou a secretaria do nível de cima (decisão dele de 03/12)
  await q("UPDATE MembroReferencia SET Email = N'tes.contato.e2e500@exemplo.org', Telefone = N'(91) 98888-0046' WHERE MembroId = @m", { m: ID.tesContato });
  await cargo(ID.tesContato, pDir, "CONGREGACAO", sede, null);
  const campo13 = (token, membroId, campo, valor) => chamarRota("EdicaoFicha/index.js", { metodo: "POST", token, binding: { membroId: String(membroId), acao: "campo" }, corpo: { campo, valor } });
  const contato13 = () => L.um("SELECT Email, Telefone FROM MembroReferencia WHERE MembroId = @m", { m: ID.tesContato });
  const e13 = await campo13(secLocal(), ID.tesContato, "email", "outro.e2e500@exemplo.org");
  const t13 = await campo13(secLocal(), ID.tesContato, "telefone", "(91) 97777-0046");
  const c13 = await contato13();
  ok(e13.status === 403 && t13.status === 403 && /nível de cima/.test(e13.body.mensagem) && c13.Email === "tes.contato.e2e500@exemplo.org" && c13.Telefone === "(91) 98888-0046",
    "o e-mail e o celular de quem tem cargo da congregação: a secretaria da mesma congregação não troca (403, nada muda)", `${resumo(e13)} | ${resumo(t13)}`);
  const ea13 = await campo13(secArea(), ID.tesContato, "email", "novo.e2e500@exemplo.org");
  const ta13 = await campo13(secArea(), ID.tesContato, "telefone", "(91) 97777-0046");
  const ca13 = await contato13();
  ok(ea13.body.sucesso === true && ta13.body.sucesso === true && ca13.Email === "novo.e2e500@exemplo.org" && ca13.Telefone === "(91) 97777-0046",
    "a secretaria da área troca os dois", `${resumo(ea13)} | ${resumo(ta13)}`);
  const avisosAcesso = () => q("SELECT DestinatarioMembroId, ReferenciaTabela, ReferenciaId, Mensagem FROM Notificacoes WHERE RegraChave = N'ACESSO_DE_CARGO_DA_GERAL'");
  ok((await avisosAcesso()).length === 0, "o contato de cargo da congregação não avisa ninguém (o aviso é da Geral)");
  const g13 = await campo13(L.GERAL(ID.geral2, ["pessoas"]), ID.geral, "telefone", "(91) 96666-0001");
  const ag13 = await avisosAcesso();
  const tg13 = await q("SELECT TOP 1 AuditId FROM AuditLog WHERE Tabela = N'MembroReferencia' AND RegistroId = @m ORDER BY AuditId DESC", { m: ID.geral });
  ok(g13.body.sucesso === true && ag13.length === 1 && ag13[0].DestinatarioMembroId === ID.presidente && ag13[0].ReferenciaTabela === "AuditLog"
    && ag13[0].ReferenciaId === tg13[0].AuditId && !ag13[0].Mensagem.includes("96666"),
  "o celular de um cargo da Geral trocado por outra pessoa da Geral: o Presidente recebe o aviso (sem o número novo)", `${resumo(g13)} ${JSON.stringify(ag13)}`);

  // o aviso quando o alvo é o próprio Presidente: vai ao 1º vice-presidente em exercício
  const orgao13 = await escalar("SELECT TOP 1 OrgaoId FROM Orgaos ORDER BY OrgaoId");
  await q("UPDATE Assentos SET DataFim = CAST(SYSUTCDATETIME() AS DATE) WHERE DataFim IS NULL AND CargoOuFuncao LIKE N'VICE[_]PRESIDENTE[_]%'");
  await q("INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (@o, @m, N'CARGO', N'VICE_PRESIDENTE_1', '2025-01-01')", { o: orgao13, m: ID.vice });
  const antesP13 = (await avisos()).length;
  const pp13 = await gerarProv(L.GERAL(ID.geral2, ["pessoas"]), ID.presidente);
  const ap13 = (await avisos()).slice(antesP13);
  ok(pp13.status === 200 && ap13.length === 1 && ap13[0].DestinatarioMembroId === ID.vice,
    "a provisória do próprio Presidente: o aviso vai ao 1º vice, não a ele", `${pp13.status} ${JSON.stringify(ap13.map((a) => a.DestinatarioMembroId))}`);

  // juntar a ficha de quem tem cargo: o nível de cima; o cargo veio da ficha que sai → a senha e as sessões da que fica caem
  await senhaPessoa.gravarSenha(pool, ID.antigaSemCargo, SENHA.nova);
  const sessA13 = await entrar(ID.antigaSemCargo, SENHA.nova, { lembrar: true });
  const sidA13 = sidDe(sessA13.body.token); // lido antes da junção: depois dela o token está revogado e não diz mais o id da sessão
  ok(sessA13.body.sucesso === true && sidA13 && cookieDe(sessA13), "a ficha antiga, ainda sem cargo, entra com a senha dela e lembra o aparelho", resumo(sessA13));
  await cargo(ID.tesNova, pDir, "CONGREGACAO", sede, null);
  const FJ = (token, acao, { metodo = "GET", corpo = {}, query = {} } = {}) => chamarRota("FichasRepetidas/index.js", { metodo, token, binding: { acao }, corpo, query });
  const juntar13 = async (token, a, b) => { const c = await FJ(token, "comparar", { query: { a, b } });
    return FJ(token, "juntar", { metodo: "POST", corpo: { a, b, escolhas: {}, versao: c.body && c.body.versao } }); };
  const duas = (a, b) => escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (@a, @b)", { a, b });
  const jL13 = await juntar13(secLocal(), ID.antigaSemCargo, ID.tesNova);
  ok(jL13.status === 403 && /nível de cima/.test(jL13.body.mensagem) && Number(await duas(ID.antigaSemCargo, ID.tesNova)) === 2,
    "juntar a ficha de quem tem cargo da congregação: a secretaria da mesma congregação não junta (403, as duas continuam)", resumo(jL13));
  const jA13 = await juntar13(secArea(), ID.antigaSemCargo, ID.tesNova);
  const cargoFicou13 = Number(await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId = @m", { m: ID.antigaSemCargo }));
  ok(jA13.status === 200 && jA13.body.sucesso === true && cargoFicou13 === 1 && /deixaram de valer/.test(jA13.body.mensagem),
    "a secretaria da área junta: o cargo passa para a ficha que fica (a mais antiga), e a resposta diz como criar a senha", resumo(jA13));
  ok(!(await senhaLinha(ID.antigaSemCargo)) && (await sessaoLinha(sidA13)).Encerrada === 1 && (await renovar(cookieDe(sessA13))).status === 401
    && (await entrar(ID.antigaSemCargo, SENHA.nova)).body.sucesso === false,
  "a senha da ficha que ficou (que não era de quem tem o cargo) é apagada e as sessões dela caem, o aparelho lembrado junto");
  // (o 2º caso do portão, sem teste até aqui) só a ficha que sai tinha senha e PIN: nenhum dos dois passa para a que fica
  await senhaPessoa.gravarSenha(pool, ID.m5Sai, SENHA.outraNova);
  await pinMembro.gravarPin(pool, ID.m5Sai, "7391");
  const j513 = await juntar13(secLocal(), ID.m5Fica, ID.m5Sai);
  const resto513 = Number(await escalar("SELECT (SELECT COUNT(*) FROM SenhasPessoa WHERE MembroId IN (@a, @b)) + (SELECT COUNT(*) FROM MembroPins WHERE MembroId IN (@a, @b))",
    { a: ID.m5Fica, b: ID.m5Sai }));
  ok(j513.status === 200 && j513.body.sucesso === true && resto513 === 0 && (await entrar(ID.m5Fica, SENHA.outraNova)).body.sucesso === false
    && (await entrar(ID.m5Fica, "7391")).body.sucesso === false, "só a ficha que sai tinha senha e PIN: nenhum dos dois passa para a que fica", resumo(j513));

  // três abas no mesmo minuto: sem a 2ª troca, a aba atrasada não vira "cookie copiado"
  const a13 = await entrar(ID.muitas, SENHA.nova, { lembrar: true });
  const k0 = cookieDe(a13);
  const sidM13 = sidDe(a13.body.token); // lido antes: se a sessão cair, o token revogado não diz mais o id
  const rA13 = await renovar(k0);
  const rC13 = await renovar(cookieDe(rA13));
  const rB13 = await renovar(k0);
  ok(rA13.status === 200 && cookieDe(rA13) && rC13.status === 200 && !cookieDe(rC13) && rB13.status === 200
    && sidM13 && (await sessaoLinha(sidM13)).Encerrada === 0 && (await trilha(ID.muitas, "APARELHO_LEMBRADO_COPIADO")).length === 0,
  "três abas no mesmo minuto: a 2ª troca não acontece e a aba atrasada não derruba a sessão (nada de \"cookie copiado\")", `${resumo(rC13)} | ${resumo(rB13)}`);

  // a migração 504 cancela as delegações ATIVAS de papel da Geral (as de antes da decisão); as dos outros níveis continuam
  const fs = require("fs");
  const pasta13 = L.path.join(L.API, "..", "sql", "migrations");
  const arq504 = fs.readdirSync(pasta13).find((n) => n.startsWith("504_"));
  const deleg13 = () => q(`SELECT d.Status, p.Nivel FROM DelegacoesAcesso d JOIN Lideranca l ON l.LiderancaId = d.LiderancaId JOIN Papeis p ON p.PapelId = l.PapelId
    WHERE d.DelegadoMembroId = @d`, { d: ID.delegado });
  const antes13 = await deleg13();
  for (const lote of fs.readFileSync(L.path.join(pasta13, arq504), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await pool.request().query(lote);
  const depois13 = await deleg13();
  ok(antes13.some((x) => x.Nivel === "GLOBAL" && x.Status === "ATIVA") && depois13.filter((x) => x.Nivel === "GLOBAL").every((x) => x.Status === "CANCELADA")
    && depois13.some((x) => x.Nivel !== "GLOBAL") && depois13.filter((x) => x.Nivel !== "GLOBAL").every((x) => x.Status === "ATIVA"),
  "a migração 504 cancela a delegação da Geral de antes; a dos outros níveis continua ATIVA", `${JSON.stringify(antes13)} -> ${JSON.stringify(depois13)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 14. o cargo que chega (decisão de 04/12): o acesso de antes deixa de valer e o link vai para o e-mail da ficha ==");
  const darCargo = (membroId, papelId, escopoTipo, escopoId) => chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(ID.geral, ["pessoas", "permissoes"]),
    corpo: { membroId, papelId, escopoTipo, escopoId } });
  const avisosCargo = () => q("SELECT DestinatarioMembroId, ReferenciaTabela, Mensagem FROM Notificacoes WHERE RegraChave = N'ACESSO_DE_CARGO_DA_GERAL' ORDER BY NotificacaoId");
  // 14a. os caminhos da 2ª reconferência: a credencial que a secretaria do MESMO nível põe ANTES de o cargo chegar não vale depois
  const p14 = await gerarProv(secLocal(), ID.preX);
  const d14 = await darCargo(ID.preX, pDir, "CONGREGACAO", sede);
  const e14 = await entrar(ID.preX, String(p14.body.senhaProvisoria || "x"));
  ok(p14.status === 200 && d14.body.sucesso === true && e14.body.sucesso === false && !e14.body.bilhete && !e14.body.token && !(await senhaLinha(ID.preX)),
    "PRE1: a provisória que a secretaria local gerou antes do 1º cargo deixa de valer quando o cargo chega", `${resumo(d14)} | ${resumo(e14)}`);

  const p14b = await gerarProv(secLocal(), ID.preY);
  const e14b = await entrar(ID.preY, String(p14b.body.senhaProvisoria || "x"));
  const c14b = e14b.body.bilhete ? await criarSenha(e14b.body.bilhete, "Senha que a secretaria escolheu 25") : null;
  const d14b = await darCargo(ID.preY, pDir, "CONGREGACAO", sede);
  const depois14b = await entrar(ID.preY, "Senha que a secretaria escolheu 25");
  ok(c14b && c14b.status === 200 && d14b.body.sucesso === true && depois14b.body.sucesso === false && !depois14b.body.token && !(await senhaLinha(ID.preY)),
    "PRE2: a senha criada com essa provisória antes do cargo também deixa de valer", `${resumo(c14b)} | ${resumo(depois14b)}`);

  const antes14c = (await avisosCargo()).length;
  const p14c = await gerarProv(secLocal(), ID.preG);
  const d14c = await darCargo(ID.preG, pGeral, "GLOBAL", null);
  const e14c = await entrar(ID.preG, String(p14c.body.senhaProvisoria || "x"), {}, ORIGEM_APP);
  const novos14c = (await avisosCargo()).slice(antes14c);
  ok(p14c.status === 200 && d14c.body.sucesso === true && e14c.body.sucesso === false && !e14c.body.bilhete && !e14c.body.token && !(await senhaLinha(ID.preG)),
    "PRE3: na Geral, a provisória da secretaria local de antes do cargo deixa de valer", `${resumo(d14c)} | ${resumo(e14c)}`);
  ok(novos14c.length === 1 && novos14c[0].DestinatarioMembroId === ID.presidente && !/@/.test(novos14c[0].Mensagem),
    "PRE3: o Presidente recebe o aviso de que o cargo da Geral chegou (sem o e-mail na mensagem)", JSON.stringify(novos14c));

  const planta14d = await campo13(secLocal(), ID.preE, "email", "secretaria.pre4.e2e500@exemplo.org");
  await chamarRota("SolicitarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.preE }, headers: ip() });
  await q("UPDATE CodigosAcessoMembro SET CodigoHash = @h WHERE MembroId = @id", { h: codigoAcesso.hashCodigo("246810"), id: ID.preE });   // o código que chegou ao e-mail plantado
  const k14d = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: ID.preE, codigo: "246810" }, headers: ip() });
  const c14d = k14d.body.bilhete ? await criarSenha(k14d.body.bilhete, "Senha que a secretaria escolheu 32") : null;
  const d14d = await darCargo(ID.preE, pDir, "CONGREGACAO", sede);
  const depois14d = await entrar(ID.preE, "Senha que a secretaria escolheu 32");
  ok(planta14d.body.sucesso === true && c14d && c14d.status === 200 && d14d.body.sucesso === true && depois14d.body.sucesso === false && !depois14d.body.token,
    "PRE4: a senha que a secretaria criou pelo \"Esqueci a senha\" (com o e-mail que ela pôs) antes do cargo deixa de valer", `${resumo(c14d)} | ${resumo(depois14d)}`);

  await cargo(ID.sobe, pDir, "CONGREGACAO", sede, null);                 // cargo da congregação: a provisória é da área (certo)
  const p14e = await gerarProv(secArea(), ID.sobe);
  const e14e = await entrar(ID.sobe, String(p14e.body.senhaProvisoria || "x"));
  const c14e = e14e.body.bilhete ? await criarSenha(e14e.body.bilhete, "Senha que a area escolheu 33") : null;
  const antes14e = (await avisosCargo()).length;
  const d14e = await darCargo(ID.sobe, pGeral, "GLOBAL", null);          // o cargo SOBE para a Geral
  const depois14e = await entrar(ID.sobe, "Senha que a area escolheu 33", {}, ORIGEM_APP);
  ok(c14e && c14e.status === 200 && d14e.body.sucesso === true && depois14e.body.sucesso === false && !depois14e.body.bilhete && !depois14e.body.token,
    "PRE5: o cargo que sobe para a Geral: a senha que a área criou antes deixa de valer (nada de cadastrar a chave com ela)", `${resumo(d14e)} | ${resumo(depois14e)}`);
  ok((await avisosCargo()).length === antes14e + 1, "PRE5: e o Presidente recebe o aviso");

  await q("UPDATE MembroReferencia SET Email = N'tes.nb3.e2e500@exemplo.org' WHERE MembroId = @m", { m: ID.nb3Tes });
  await cargo(ID.nb3Tes, pDir, "CONGREGACAO", sede, null);
  const planta14f = await campo13(secLocal(), ID.nb3Antiga, "email", "secretaria.nb3.e2e500@exemplo.org");
  const cmp14f = await FJ(secArea(), "comparar", { query: { a: ID.nb3Antiga, b: ID.nb3Tes } });
  const email14f = ((cmp14f.body && cmp14f.body.campos) || []).find((c) => c.campo === "email");
  const jFica14f = await FJ(secArea(), "juntar", { metodo: "POST", corpo: { a: ID.nb3Antiga, b: ID.nb3Tes, escolhas: { email: "FICA" }, versao: cmp14f.body && cmp14f.body.versao } });
  ok(jFica14f.status === 403 && /cargo/.test(String(jFica14f.body.mensagem)) && Number(await duas(ID.nb3Antiga, ID.nb3Tes)) === 2,
    "NB3: escolher de propósito o e-mail da ficha sem o cargo é recusado (403) e nada muda", resumo(jFica14f));
  const j14f = await FJ(secArea(), "juntar", { metodo: "POST", corpo: { a: ID.nb3Antiga, b: ID.nb3Tes, escolhas: {}, versao: cmp14f.body && cmp14f.body.versao } });
  const ficou14f = await L.um("SELECT Email FROM MembroReferencia WHERE MembroId = @m", { m: ID.nb3Antiga });
  ok(planta14f.body.sucesso === true && j14f.status === 200 && ficou14f && ficou14f.Email === "tes.nb3.e2e500@exemplo.org",
    "NB3: na junção, fica o e-mail da ficha que tem o cargo, não o que a secretaria local pôs na outra (mesmo sem escolher nada)", `${resumo(j14f)} email=${ficou14f && ficou14f.Email}`);
  ok(email14f && email14f.pode === false && email14f.sugerido === "SAI" && /cargo/.test(String(email14f.motivo)),
    "NB3: a comparação mostra o e-mail travado do lado da ficha que tem o cargo", JSON.stringify(email14f));

  const emailsDe = (endereco) => EMAILS.filter((e) => e.email === endereco);
  const segredoDe = (e) => { const m = /#criar-senha=([A-Za-z0-9_-]{43})/.exec(String(e && e.mensagem)); return m ? m[1] : null; };
  const abrirLink = (link) => chamarRota("AuthLinkSenha/index.js", { metodo: "POST", corpo: { link }, headers: ip() });
  const linksDe = (m) => q("SELECT LinkId, SegredoHash, Motivo, CriadoPor, DATEDIFF(MINUTE, CriadoEm, ExpiraEm) AS Minutos, UsadoEm, CanceladoEm FROM LinksCriarSenha WHERE MembroId = @m ORDER BY LinkId", { m });
  const sha = (t) => require("crypto").createHash("sha256").update(String(t)).digest("hex");
  const tirarCargo = (membroId) => chamarRota("GestaoLideranca/index.js", { metodo: "DELETE", token: L.GERAL(ID.geral, ["pessoas", "permissoes"]), binding: { membroId: String(membroId) } });

  // a junção que trouxe o cargo (NB3): o link foi para o e-mail que ficou (o da ficha que tinha o cargo) e abre a ficha que ficou
  const eJ14 = emailsDe("tes.nb3.e2e500@exemplo.org");
  const aJ14 = eJ14.length ? await abrirLink(segredoDe(eJ14[eJ14.length - 1])) : null;
  ok(eJ14.length === 1 && emailsDe("secretaria.nb3.e2e500@exemplo.org").length === 0 && aJ14 && aJ14.status === 200 && aJ14.body.matricula === ID.nb3Antiga
    && /deixaram de valer; o link/.test(j14f.body.mensagem) && !/@/.test(j14f.body.mensagem),
  "a junção que trouxe o cargo: o link vai só para o e-mail que ficou e abre a ficha que ficou (a resposta não mostra o endereço)", `${eJ14.length} ${resumo(aJ14)}`);

  // 14b. o link: o 1º cargo com e-mail na ficha
  console.log("== 14b. o link de criar a senha ==");
  await q("UPDATE MembroReferencia SET Email = @e WHERE MembroId = @m", { e: "link.a.e2e500@exemplo.org", m: ID.linkA });
  await senhaPessoa.gravarSenha(pool, ID.linkA, SENHA.nova);
  const sessL = await entrar(ID.linkA, SENHA.nova, { lembrar: true });
  const dL = await darCargo(ID.linkA, pDir, "CONGREGACAO", sede);
  const eL = emailsDe("link.a.e2e500@exemplo.org");
  const segL = segredoDe(eL[0]);
  const linhasL = await linksDe(ID.linkA);
  ok(sessL.body.sucesso === true && dL.body.sucesso === true && /link para ela criar a senha foi para o e-mail da ficha/.test(dL.body.mensagem) && !/@/.test(dL.body.mensagem)
    && eL.length === 1 && segL && /24 horas e uma vez só/.test(eL[0].mensagem),
  "o 1º cargo com e-mail na ficha: o link vai para o e-mail (24 horas, uma vez só) e a resposta diz sem mostrar o endereço", `${resumo(dL)} emails=${eL.length}`);
  ok(linhasL.length === 1 && linhasL[0].SegredoHash === sha(segL) && linhasL[0].Motivo === "PRIMEIRO_CARGO" && linhasL[0].CriadoPor === ID.geral
    && linhasL[0].Minutos === 1440 && linhasL[0].UsadoEm === null && Number(await escalar("SELECT COUNT(*) FROM LinksCriarSenha WHERE SegredoHash = @s", { s: segL })) === 0,
  "no banco, só o hash do segredo (o segredo não fica), 24 horas, quem deu o cargo", JSON.stringify(linhasL.map((l) => ({ ...l, SegredoHash: "…" }))));
  ok((await entrar(ID.linkA, SENHA.nova)).body.sucesso === false && (await renovar(cookieDe(sessL))).status === 401,
    "a senha e o aparelho lembrado de antes do cargo deixaram de valer");
  const tL = await trilha(ID.linkA, "CARGO_RECEBIDO_ACESSO_NOVO");
  ok(tL.length === 1 && /PRIMEIRO_CARGO/.test(tL[0].DadosDepois) && /ENVIADO/.test(tL[0].DadosDepois) && !/@/.test(tL[0].DadosDepois) && tL[0].UsuarioId === ID.geral,
    "a trilha registra o cargo que chegou e o link (sem o e-mail nem o segredo)", JSON.stringify(tL));

  const aL = await abrirLink(segL);
  ok(aL.status === 200 && aL.body.criarSenha === "LINK" && aL.body.bilhete && !aL.body.token && aL.body.matricula === ID.linkA && /no-store/.test(String((aL.headers || {})["Cache-Control"]))
    && (await linksDe(ID.linkA))[0].UsadoEm === null,
  "abrir o link dá só o \"crie a sua senha\" (sem sessão) e não gasta o link (o leitor de e-mail que confere o link não o gasta)", resumo(aL));
  const cL = await criarSenha(aL.body.bilhete, "Senha criada pelo link 41");
  ok(cL.status === 200 && cL.body.sucesso === true && cL.body.token && (await linksDe(ID.linkA))[0].UsadoEm !== null
    && (await entrar(ID.linkA, "Senha criada pelo link 41")).body.sucesso === true,
  "criar a senha pelo link: entra, e o link fica gasto", resumo(cL));
  const aL2 = await abrirLink(segL);
  const cL2 = await criarSenha(aL.body.bilhete, "Outra senha pelo mesmo link 42");
  ok(aL2.status === 401 && cL2.status === 401 && (await entrar(ID.linkA, "Outra senha pelo mesmo link 42")).body.sucesso === false,
    "o mesmo link (e o mesmo bilhete) não serve de novo", `${resumo(aL2)} | ${resumo(cL2)}`);

  // o cargo que muda sem subir (outra congregação) não mexe no acesso nem manda link
  const dLat = await darCargo(ID.linkA, pDir, "CONGREGACAO", outra);
  ok(dLat.body.sucesso === true && !/link/.test(dLat.body.mensagem) && emailsDe("link.a.e2e500@exemplo.org").length === 1
    && (await entrar(ID.linkA, "Senha criada pelo link 41")).body.sucesso === true,
  "o cargo que vai para outra congregação do mesmo nível não zera a senha nem manda link", resumo(dLat));

  // o link novo derruba o de antes; tirar o cargo derruba o pendente; o vencido não vale
  await q("UPDATE MembroReferencia SET Email = @e WHERE MembroId = @m", { e: "link.b.e2e500@exemplo.org", m: ID.linkB });
  await darCargo(ID.linkB, pDir, "CONGREGACAO", sede);
  const antesB = (await avisosCargo()).length;
  const dB2 = await darCargo(ID.linkB, pGeral, "GLOBAL", null);              // sobe para a Geral: sai outro link
  const eB = emailsDe("link.b.e2e500@exemplo.org");
  const [segB1, segB2] = [segredoDe(eB[0]), segredoDe(eB[1])];
  const aB1 = await abrirLink(segB1), aB2 = await abrirLink(segB2);
  const novosB = (await avisosCargo()).slice(antesB);
  ok(dB2.body.sucesso === true && eB.length === 2 && aB1.status === 401 && aB2.status === 200 && aB2.body.criarSenha === "LINK"
    && novosB.length === 1 && /link para criar a senha foi para o e-mail/.test(novosB[0].Mensagem) && !/@/.test(novosB[0].Mensagem),
  "o cargo que sobe para a Geral manda outro link e o de antes cai; o Presidente recebe o aviso (sem o e-mail)", `${resumo(aB1)} | ${resumo(aB2)} | ${JSON.stringify(novosB)}`);
  const tB = await tirarCargo(ID.linkB);
  const linhasB = await linksDe(ID.linkB);
  ok(tB.body.sucesso === true && (await abrirLink(segB2)).status === 401 && linhasB.every((l) => l.CanceladoEm !== null && l.UsadoEm === null),
    "tirar o cargo cancela o link pendente", JSON.stringify(linhasB.map((l) => ({ c: !!l.CanceladoEm, u: !!l.UsadoEm }))));
  await darCargo(ID.linkB, pDir, "CONGREGACAO", sede);
  const segB3 = segredoDe(emailsDe("link.b.e2e500@exemplo.org")[2]);
  await q("UPDATE LinksCriarSenha SET CriadoEm = DATEADD(HOUR, -25, SYSUTCDATETIME()), ExpiraEm = DATEADD(MINUTE, -1, SYSUTCDATETIME()) WHERE SegredoHash = @h", { h: sha(segB3) });
  const aB3 = await abrirLink(segB3);
  ok(segB3 && aB3.status === 401, "o link vencido (mais de 24 horas) não vale", resumo(aB3));

  // sem e-mail na ficha: nada de link; a provisória é da secretaria do nível de cima
  const antesSem = EMAILS.length;
  const dS = await darCargo(ID.linkSem, pDir, "CONGREGACAO", sede);
  const pS1 = await gerarProv(secLocal(), ID.linkSem);
  const pS2 = await gerarProv(secArea(), ID.linkSem);
  ok(dS.body.sucesso === true && /não tem e-mail/.test(dS.body.mensagem) && /nível de cima/.test(dS.body.mensagem) && EMAILS.length === antesSem
    && (await linksDe(ID.linkSem)).length === 0 && pS1.status === 403 && pS2.status === 200,
  "sem e-mail na ficha: nada de link, e a provisória é da área (a secretaria da congregação recebe 403)", `${resumo(dS)} | ${pS1.status} ${pS2.status}`);

  // o e-mail que não sai agora: a resposta diz o caminho (o "Esqueci a senha" ou a provisória do nível de cima)
  await q("UPDATE MembroReferencia SET Email = @e WHERE MembroId = @m", { e: "link.c.e2e500@exemplo.org", m: ID.linkC });
  correio.fora = true;
  const dC = await darCargo(ID.linkC, pDir, "CONGREGACAO", sede);
  correio.fora = false;
  const tC = await trilha(ID.linkC, "CARGO_RECEBIDO_ACESSO_NOVO");
  ok(dC.body.sucesso === true && /não saiu agora/.test(dC.body.mensagem) && /NAO_SAIU/.test((tC[0] || {}).DadosDepois || ""),
    "o e-mail que não sai: o cargo fica, a resposta diz o que fazer e a trilha registra", resumo(dC));

  // lixo e injeção na rota anônima do link: a MESMA resposta, sem 500, sem nada no banco
  const base14 = await abrirLink(segL);
  const lixos = ["x", "' OR 1=1 --", "A".repeat(43), "A".repeat(44), `${segB2.slice(0, 42)}'`, null, 43, ["a"], { $ne: null }];
  const respostas = [];
  for (const l of lixos) respostas.push(await abrirLink(l));
  respostas.push(await chamarRota("AuthLinkSenha/index.js", { metodo: "POST", corpo: "lixo", headers: ip() }));
  ok(respostas.every((r) => iguais(r, base14)) && base14.status === 401,
    "lixo, injeção, o link gasto, o cancelado e o que não existe: a mesma resposta 401 (sem dizer qual é qual)", respostas.map((r) => r.status).join(","));

  // ------------------------------------------------------------------------------------------------------------------
  // Decisão do Presidente (04/12/2026): quem tem a permissão do Conselho Fiscal entra com a senha e a chave do aparelho, como a Geral, em qualquer nível.
  console.log("== 15. o Conselho Fiscal fora da Geral: a senha abre a etapa da chave ==");
  const pConselho = await papel("Conselho Fiscal da Área E2E500", "AREA", "conselho_fiscal");
  await cargo(ID.conselho, pConselho, "AREA", area, null);
  await senhaPessoa.gravarSenha(pool, ID.conselho, SENHA.nova);
  const antes15 = Number(await contarSessoes(ID.conselho));
  const c15 = await entrar(ID.conselho, SENHA.nova, { lembrar: true }, ORIGEM_APP);
  ok(c15.status === 200 && c15.body.segundoFator === "cadastrar" && typeof c15.body.bilhete === "string" && !c15.body.token && !(c15.headers || {})["Set-Cookie"]
    && Number(await contarSessoes(ID.conselho)) === antes15,
  "o Conselho Fiscal da área, com a senha certa: o cadastro da chave deste aparelho, sem token, sem cookie e sem sessão", resumo(c15));
  const d15 = await entrar(ID.secLocal, SENHA.nova);
  ok(d15.status === 200 && typeof d15.body.token === "string" && !d15.body.segundoFator, "o cargo comum (a secretaria local) continua entrando só com a senha", resumo(d15));
}

principal().then(() => fim("e2e-500 (o login novo)")).catch((e) => { console.error("ERRO NO ROTEIRO:", e); ok(false, "o roteiro chegou ao fim sem erro", String(e && e.stack)); fim("e2e-500 (o login novo)"); });
