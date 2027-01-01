// e2e-356-acesso-por-email.js — O ACESSO POR E-MAIL (issue #356, migração 519, 31/12/2026) contra o SQL Server de verdade: a secretaria envia, a pessoa sem
// senha recebe a matrícula e um botão, e cria a senha dela. Roda sobre a base cenario-509 (`BASE=cenario-509 bash rodar.sh roteiro e2e-356-acesso-por-email.js`).
// Cobre: quem pode enviar (a mesma régua da senha provisória, pessoa por pessoa); o que vai no e-mail e o que fica no banco, na trilha e na resposta (nunca o
// número do botão); abrir não gasta; a senha recusada não gasta; a senha criada gasta, uma vez; quem fica de fora e por quê; o envio novo cancela o anterior só quando sai; o
// botão vencido, o e-mail trocado, a saída do rol e a senha por outro caminho; quem tem cargo (o nível de cima, a confirmação recente, o aviso ao Presidente);
// a fila (o limite do minuto, o da hora e o dos comunicados, a recusa por excesso, a falha, o pedido que cai no meio, a madrugada); a lista de Pessoas; lixo em cada
// campo; e as corridas com vários processos (o mesmo botão por quatro, dois pedidos iguais, o botão com a senha provisória no mesmo instante, e muita gente criando a senha junto: E2E_VEZES
// repete essa parte).
process.env.AUTH_SECRET = "segredo-do-acesso-por-email-" + "x".repeat(24);
process.env.APP_BASE_URL = "https://app.exemplo.org";
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, um, escalar, obterPool, path, API, LIXO } = L;
const { chamarRota } = require("./lib-afm");
delete process.env.AZURE_STORAGE_CONNECTION_STRING;   // a marca da fila no Storage: aqui não há emulador (sem ela, a rotina abre o banco)
// o serviço de e-mail de mentira: nenhum e-mail sai daqui; `responde` diz o que ele devolve
const caixa = [];
let responde = async () => ({ ok: true });
// o Storage em memória, para a marca da fila (só vale na parte que põe AZURE_STORAGE_CONNECTION_STRING)
const guardado = {}, storage = require(path.join(API, "shared/storage"));
storage.lerJsonPrivado = async (n) => (guardado[n] ? JSON.parse(guardado[n]) : null);
storage.lerJsonPrivadoComVersao = async (n) => (guardado[n] ? { dados: JSON.parse(guardado[n]), etag: "1" } : null);
storage.salvarJsonPrivadoSe = storage.salvarJsonPrivado = async (n, o) => { guardado[n] = JSON.stringify(o); };
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true,
  enviarEmailComunicado: async (m) => { const r = await responde(m); if (r.ok) caixa.push(m); return r; } } };
const senhas = require(path.join(API, "shared/senhaPessoa"));
const A = require(path.join(API, "shared/acessoEmail"));
const db = require(path.join(API, "shared/acessoEmailDb"));

const B = 935600;
const ID = { geral: B + 1, geral2: B + 2, presidente: B + 3, secLocal: B + 4, secArea: B + 5, secOutra: B + 6, ana: B + 10, bruno: B + 11, semEmail: B + 12, comSenha: B + 13,
  inativa: B + 14, deOutra: B + 15, tesoureiro: B + 16, senhaVelha: B + 17, provisoria: B + 18, corrida: B + 20, corrida2: B + 21, corrida3: B + 22, some: B + 23, lixo: B + 24 };
const FILA0 = B + 100;     // e daqui em diante, as pessoas da fila
const CONG = "Vila Nova E2E356", OUTRA = "Outra E2E356";
const NOVA = "Castanha do Pará no quintal";
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.56.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E356" });
const semFator = (m, extra) => L.sessao(m, { via: "SENHA", fator: { via: "SENHA", em: Date.now() - 3600000 }, permissoes: ["pessoas"], ...extra });
const tok = {
  geral: () => L.GERAL(ID.geral, ["pessoas"]), geral2: () => L.GERAL(ID.geral2, ["pessoas"]),
  local: () => L.LIDER(ID.secLocal, ["pessoas"], [CONG]), area: () => L.LIDER(ID.secArea, ["pessoas"], [CONG, OUTRA], "AREA"), outra: () => L.LIDER(ID.secOutra, ["pessoas"], [OUTRA]),
  localSoVe: () => L.LIDER(ID.secLocal, ["pessoas_ver"], [CONG]), semPessoas: () => L.LIDER(ID.secLocal, ["financeiro"], [CONG]), membro: () => L.PIN(ID.bruno), nada: () => undefined
};
const ROTA = "AcessoPorEmail/index.js";
// (o freio de 30 por minuto é por pessoa: a camada é chamada direto nas partes de muitos pedidos)
const enviarCom = (token, matriculas) => chamarRota(ROTA, { metodo: "POST", token, corpo: { matriculas } });
const enviar = (quem, matriculas) => enviarCom(tok[quem](), matriculas);
const ver = (quem, ids) => chamarRota(ROTA, { token: tok[quem](), query: { ids: String(ids) } });
const abrir = (acesso) => chamarRota("AuthAcesso/index.js", { metodo: "POST", corpo: { acesso }, headers: ip() });
const criar = (acesso, senha, extra = {}) => chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { acesso, senha, ...extra }, headers: ip() });
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
const rotina = (headers = {}) => { process.env.CRON_SECRET = "segredo-da-rotina-" + "y".repeat(24); return chamarRota("ComunicacaoFila/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET, ...headers } }); };
const doEmail = (m) => { const x = /#acesso=([A-Za-z0-9_-]+)/.exec(m.texto); return x && x[1]; };
const linha = (id) => um("SELECT TOP 1 Situacao, TokenHash, EmailHash, EnviadoEm, ExpiraEm, UsadoEm, EnviadoPor FROM AcessosPorEmail WHERE MembroId = @id ORDER BY AcessoId DESC", { id });
const quantas = (onde = "1 = 1", p = {}) => escalar(`SELECT COUNT(*) FROM AcessosPorEmail WHERE ${onde}`, p);
// o tempo passa: os envios de antes deixam de contar no minuto (e, com `horas`, na hora) e os pedidos deixam de ser "de agora mesmo"
const passa = (minutos) => q("UPDATE AcessosPorEmail SET CriadoEm = DATEADD(MINUTE, -@m, CriadoEm), EnviadoEm = DATEADD(MINUTE, -@m, EnviadoEm)", { m: minutos });
const ids = (lista) => (lista || []).map((p) => p.membroId);
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 260)}`;

async function filho() {
  const spec = JSON.parse(process.argv[3]);
  await obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  if (spec.espera) await new Promise((r) => setTimeout(r, spec.espera));
  let res;
  const inicio = Date.now();
  try {
    const r = spec.tipo === "criar" ? await criar(spec.token, spec.senha) : spec.tipo === "enviar" ? await enviar(spec.quem, spec.ids)
      : await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: tok[spec.quem](), corpo: { membroId: spec.id } });
    res = { status: r.status, token: !!(r.body && r.body.token), enviados: ids(r.body && r.body.enviados), ficam: ids(r.body && r.body.ficam), provisoria: r.body && r.body.senhaProvisoria,
      emails: caixa.length, mensagem: r.body && r.body.mensagem, ms: Date.now() - inicio };
  } catch (e) { res = { status: 500, mensagem: String(e.message).slice(0, 160) }; }
  process.stdout.write("@@RESULTADO@@" + JSON.stringify(res) + "\n");
  L.shimEncerrar();
}
const disparar = (specs) => {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((s) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: 0, mensagem: "sem resultado" }); });
  })));
};

async function principal() {
  const pool = await obterPool();
  if (process.env.E2E_RCSI === "1") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const indices = async () => (await q("SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AcessosPorEmail') AND is_primary_key = 0 ORDER BY name")).map((i) => i.name).join();
  const CERTOS = "IX_AcessosPorEmail_Envio,IX_AcessosPorEmail_Membro,UX_AcessosPorEmail_NaFila,UX_AcessosPorEmail_Token";
  await L.aplicarMigracao(519); await L.aplicarMigracao(519);
  ok(await indices() === CERTOS, "a 519 roda de novo sem erro (idempotente)", await indices());
  // a base de teste que rodou a primeira versão da 519
  await q("DROP INDEX IX_AcessosPorEmail_Membro ON AcessosPorEmail; DROP INDEX UX_AcessosPorEmail_NaFila ON AcessosPorEmail; CREATE UNIQUE INDEX UX_AcessosPorEmail_Vivo ON AcessosPorEmail (MembroId) WHERE Situacao IN (N'PENDENTE', N'ENVIANDO', N'ENVIADO', N'FALHOU')");
  await L.aplicarMigracao(519);
  ok(await indices() === CERTOS, "e acerta a base que rodou a primeira versão dela", await indices());
  const area = await escalar("INSERT INTO Areas (Nome) VALUES (N'Área E2E356'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id");
  const cong = await escalar("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: CONG, a: area });
  const outra = await escalar("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: OUTRA, a: area });
  const ficha = (id, nome, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, EstadoCivil, Email)
    VALUES (@id, @n, @c, @s, 'EM_COMUNHAO', '1984-03-12', '2010-05-02', 'F', 'CASADO', @e)`,
  { id, n: `${nome} E2E356`, c: extra.cong || cong, s: extra.status || "ATIVO", e: extra.email === undefined ? `p${id}.e2e356@exemplo.org` : extra.email });
  for (const [chave, id] of Object.entries(ID)) {
    await ficha(id, `Pessoa ${chave}`, { cong: ["secOutra", "deOutra"].includes(chave) ? outra : cong, status: chave === "inativa" ? "INATIVO" : "ATIVO", email: chave === "semEmail" ? null : undefined });
  }
  const { TERMOS } = require(path.join(API, "shared/termos.js"));
  for (const m of [ID.ana, ID.bruno]) for (const [t, x] of Object.entries(TERMOS)) await q("INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m, t, v: x.versao });
  const papel = (nome, nivel, p) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: `${nome} E2E356`, v: nivel, p });
  const cargo = (m, p, tipo, escopo, senha) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, @h)", { m, p, t: tipo, e: escopo, h: senha ? L.auth.hashSenha(senha) : null });
  const pGeral = await papel("Geral", "GLOBAL", "pessoas"), pLocal = await papel("Tesoureiro", "CONGREGACAO", "financeiro");
  const pPres = (await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Presidente'")) || (await escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (N'Presidente', 'GLOBAL', 'pessoas')"));
  await cargo(ID.geral2, pGeral, "GLOBAL", null); await cargo(ID.presidente, pPres, "GLOBAL", null);
  await cargo(ID.tesoureiro, pLocal, "CONGREGACAO", cong); await cargo(ID.senhaVelha, pLocal, "CONGREGACAO", cong, "Rio-Tocantins-na-cheia");
  await senhas.gravarSenha(pool, ID.comSenha, NOVA);

  console.log("== quem pode ==");
  for (const [quem, status] of [["nada", 401], ["membro", 403], ["localSoVe", 403], ["semPessoas", 403], ["outra", 403]]) {
    const r = await enviar(quem, [ID.ana]), v = await ver(quem, ID.ana), inexistente = await enviar(quem, [939999]);
    ok(r.status === status && v.status === status && JSON.stringify(r.body) === JSON.stringify(inexistente.body), `${quem}: ${status} para enviar e para ver, igual para quem existe e quem não existe`, resumo(r));
  }
  ok(await quantas() === 0 && caixa.length === 0, "e nada foi gravado nem enviado");

  console.log("== o envio e o que fica guardado ==");
  const e1 = await enviar("local", [ID.ana]);
  ok(e1.status === 200 && ids(e1.body.enviados).join() === String(ID.ana) && caixa.length === 1 && e1.body.ficam.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(e1.body.ate), "a secretaria da congregação envia", resumo(e1));
  const m1 = caixa[0], t1 = doEmail(m1), l1 = await linha(ID.ana);
  ok(m1.email === `p${ID.ana}.e2e356@exemplo.org` && m1.texto.includes(String(ID.ana)) && m1.html.includes(`https://app.exemplo.org/#acesso=${t1}`) && A.tokenBemFeito(t1), "vai ao e-mail da ficha, com a matrícula e o botão");
  ok(l1.Situacao === "ENVIADO" && l1.TokenHash === A.hashDoToken(t1) && l1.EnviadoPor === ID.secLocal && Math.round((new Date(l1.ExpiraEm) - Date.now()) / 86400000) === 7, "o banco guarda só o hash, por 7 dias", JSON.stringify(l1));
  const trilha = await q("SELECT Acao, UsuarioId, DadosDepois FROM AuditLog WHERE Tabela = N'SenhasPessoa' AND RegistroId = @m", { m: ID.ana });
  ok(trilha.length === 1 && trilha[0].Acao === "ACESSO_POR_EMAIL_PEDIDO" && trilha[0].UsuarioId === ID.secLocal, "a trilha diz quem pediu", JSON.stringify(trilha));
  ok(![JSON.stringify(e1.body), JSON.stringify(trilha), JSON.stringify(l1)].some((x) => x.includes(t1)) && !JSON.stringify(e1.body).includes(m1.email) && !JSON.stringify(trilha).includes("@"),
    "o número do botão não aparece na resposta, na trilha nem no banco; o e-mail só vai encurtado");
  const v1 = await ver("local", ID.ana);
  ok(v1.body.pessoas[0].acesso.estado === "ENVIADO" && v1.body.pessoas[0].acesso.em && v1.body.pessoas[0].impede === null, "a ficha diz: enviado, e o dia", resumo(v1));

  console.log("== o botão ==");
  const abertos = []; for (let i = 0; i < 3; i++) abertos.push(await abrir(t1));
  ok(abertos.every((r) => r.body.sucesso === true && r.body.matricula === ID.ana && r.body.criarSenha === "ACESSO" && !r.body.token) && (await linha(ID.ana)).Situacao === "ENVIADO", "abrir três vezes não gasta, e não abre sessão", resumo(abertos[2]));
  const fraca = await criar(t1, "12345678");
  ok(fraca.status === 400 && /adivinhar/.test(fraca.body.mensagem) && (await abrir(t1)).body.sucesso, "a senha fácil é recusada e não gasta o botão", resumo(fraca));
  const c1 = await criar(t1, NOVA);
  ok(c1.status === 200 && c1.body.sucesso && c1.body.token && (await linha(ID.ana)).Situacao === "USADO" && (await linha(ID.ana)).TokenHash === null, "a senha criada abre a sessão e gasta o botão", resumo({ status: c1.status, body: { ...c1.body, token: "<oculto>" } }));
  const e2 = await entrar(ID.ana, NOVA);
  ok(e2.body.sucesso && e2.body.token, "e ela entra com a matrícula e a senha");
  const c2 = await criar(t1, "Outra senha comprida aqui"), a2 = await abrir(t1), inventado = await criar(A.gerarToken(), NOVA), ai = await abrir(A.gerarToken());
  ok(c2.status === 401 && !c2.body.token && JSON.stringify(c2.body) === JSON.stringify(inventado.body) && JSON.stringify(a2.body) === JSON.stringify(ai.body) && a2.body.sucesso === false && (await entrar(ID.ana, NOVA)).body.token,
    "usado de novo: a mesma recusa de um número inventado, e a senha continua a dela", resumo(c2));
  ok((await ver("local", ID.ana)).body.pessoas[0].acesso.estado === "CRIOU", "a ficha diz: já criou a senha");

  console.log("== quem fica de fora ==");
  await passa(3);
  const antes = caixa.length;
  const f1 = await enviar("local", [ID.bruno, ID.semEmail, ID.comSenha, ID.inativa, ID.deOutra, ID.tesoureiro, ID.senhaVelha, ID.secLocal, 939999]);
  const porque = Object.fromEntries(f1.body.ficam.map((p) => [p.membroId, p.impede]));
  ok(f1.status === 200 && ids(f1.body.enviados).join() === String(ID.bruno) && caixa.length === antes + 1, "do pedido de nove, só quem pode recebe", resumo(f1));
  ok(/não tem e-mail/.test(porque[ID.semEmail]) && /já tem senha/.test(porque[ID.comSenha]) && /ativa no rol/.test(porque[ID.inativa]) && /nível de cima/.test(porque[ID.tesoureiro]) && /nível de cima/.test(porque[ID.senhaVelha])
    && /outra pessoa/.test(porque[ID.secLocal]), "cada um com o porquê", JSON.stringify(porque));
  ok(f1.body.naoAchadas.join() === [ID.deOutra, 939999].join() && !JSON.stringify(f1.body).includes("Pessoa deOutra"), "a de outra congregação e a que não existe saem iguais, sem o nome", JSON.stringify(f1.body.naoAchadas));
  ok((await entrar(ID.comSenha, NOVA)).body.token, "e a senha de quem já tinha continua");
  ok(/já tem senha/.test((await enviar("area", [ID.senhaVelha])).body.ficam[0].impede), "quem ainda entra com a senha antiga do cargo também já tem senha");

  console.log("== o envio novo cancela o anterior ==");
  const tb1 = doEmail(caixa.at(-1));
  const duplo = await enviar("local", [ID.bruno]);
  ok(duplo.body.enviados.length === 0 && /acabou de ser pedido/.test(duplo.body.ficam[0].impede) && (await abrir(tb1)).body.sucesso, "o segundo pedido no mesmo minuto não manda outro e-mail", resumo(duplo));
  await passa(3);
  responde = async () => ({ limite: true });
  const cheia = await enviar("local", [ID.bruno]);
  ok(ids(cheia.body.naFila).join() === String(ID.bruno) && (await abrir(tb1)).body.sucesso, "a hora está cheia e o novo espera na fila: o botão que ela já tem continua valendo", resumo(cheia));
  await passa(3);
  responde = async () => ({ ok: false });
  const falho = await enviar("local", [ID.bruno]);
  ok(ids(falho.body.naoSairam).join() === String(ID.bruno) && (await abrir(tb1)).body.sucesso && await quantas("MembroId = @m AND Situacao IN (N'PENDENTE', N'ENVIANDO')", { m: ID.bruno }) === 0, "o novo não saiu: o botão que ela já tem continua valendo", resumo(falho));
  responde = async () => ({ ok: true });
  await enviar("local", [ID.bruno]);
  const tb2 = doEmail(caixa.at(-1));
  ok(await quantas("MembroId = @m AND TokenHash IS NOT NULL", { m: ID.bruno }) === 1, "o novo saiu: um botão só");
  ok(tb2 !== tb1 && !(await abrir(tb1)).body.sucesso && (await criar(tb1, NOVA)).status === 401 && (await abrir(tb2)).body.sucesso, "o botão antigo para de valer, e o novo vale");

  console.log("== quando o botão deixa de valer ==");
  await q("UPDATE AcessosPorEmail SET ExpiraEm = DATEADD(SECOND, -1, SYSUTCDATETIME()) WHERE MembroId = @m AND Situacao = N'ENVIADO'", { m: ID.bruno });
  ok(!(await abrir(tb2)).body.sucesso && (await criar(tb2, NOVA)).status === 401 && (await ver("local", ID.bruno)).body.pessoas[0].acesso.estado === "VENCEU", "vencido: não abre, não cria, e a ficha diz que venceu");
  const novo = async () => { await passa(3); const r = await enviar("local", [ID.bruno]); return doEmail(caixa.at(-1)) || resumo(r); };
  let t = await novo();
  await q("UPDATE MembroReferencia SET Email = N'novo.e2e356@exemplo.org' WHERE MembroId = @m", { m: ID.bruno });
  ok(!(await abrir(t)).body.sucesso && (await criar(t, NOVA)).status === 401 && (await ver("local", ID.bruno)).body.pessoas[0].acesso.estado === "SEM_ACESSO", "o e-mail da ficha mudou: o botão mandado ao antigo não vale");
  t = await novo();
  ok(caixa.at(-1).email === "novo.e2e356@exemplo.org", "o envio novo vai ao e-mail novo");
  await q("UPDATE MembroReferencia SET Status = 'DESLIGADO' WHERE MembroId = @m", { m: ID.bruno });
  ok(!(await abrir(t)).body.sucesso && (await criar(t, NOVA)).status === 401, "saiu do rol: não vale");
  await q("UPDATE MembroReferencia SET Status = 'ATIVO' WHERE MembroId = @m", { m: ID.bruno });
  const prov = await chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token: tok.local(), corpo: { membroId: ID.bruno } });
  ok(prov.status === 200 && (await linha(ID.bruno)).Situacao === "CANCELADO" && (await criar(t, NOVA)).status === 401, "a secretaria gerou uma provisória: o botão é cancelado");
  t = await novo();
  ok((await abrir(t)).body.sucesso, "quem só tem a provisória ainda pode receber o acesso");
  const comProv = await criar(t, prov.body.senhaProvisoria);
  ok(comProv.status === 400 && /provisória/.test(comProv.body.mensagem), "e a provisória não vira a senha dela", resumo(comProv));
  const porBilhete = await entrar(ID.bruno, prov.body.senhaProvisoria);
  await chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete: porBilhete.body.bilhete, senha: NOVA }, headers: ip() });
  ok((await linha(ID.bruno)).Situacao === "CANCELADO" && (await criar(t, "Mais uma senha comprida")).status === 401 && (await entrar(ID.bruno, NOVA)).body.token, "criou a senha por outro caminho: o botão morre, e a senha fica");

  console.log("== quem tem cargo ==");
  const n0 = await quantas(), semConf = await enviarCom(semFator(ID.secArea, { nivel: "AREA", escopoCongregacoes: [CONG, OUTRA] }), [ID.tesoureiro, ID.provisoria]);
  ok(semConf.status === 428 && semConf.body.precisaFator && await quantas() === n0, "com alguém de cargo na lista, pede a confirmação (428) antes de gravar qualquer coisa", resumo(semConf));
  const comCargo = await enviar("area", [ID.tesoureiro]);
  ok(ids(comCargo.body.enviados).join() === String(ID.tesoureiro), "a secretaria da área envia ao tesoureiro da congregação", resumo(comCargo));
  ok(/nível de cima/.test((await enviar("area", [ID.geral2])).body.ficam[0].impede), "mas não a quem tem cargo da Geral");
  const avisos = () => q("SELECT DestinatarioMembroId, Mensagem FROM Notificacoes WHERE RegraChave = N'SENHA_PROVISORIA_NA_GERAL' AND Mensagem LIKE N'%por e-mail o acesso%'");
  const daGeral = await enviar("geral", [ID.geral2]), av = await avisos();
  ok(ids(daGeral.body.enviados).join() === String(ID.geral2) && av.length === 1 && av[0].DestinatarioMembroId === ID.presidente && !av[0].Mensagem.includes(doEmail(caixa.at(-1))), "a Geral envia a outra pessoa da Geral, e o Presidente é avisado", JSON.stringify(av));
  ok(/outra pessoa/.test((await enviar("geral2", [ID.geral2])).body.ficam[0].impede), "ninguém envia a si mesmo, nem na Geral");
  const tt = await criar(doEmail(caixa.find((m) => m.texto.includes(String(ID.tesoureiro)))), NOVA);
  ok(tt.status === 200 && tt.body.token, "o tesoureiro cria a senha e entra", resumo({ status: tt.status, body: { ...tt.body, token: "<oculto>" } }));

  console.log("== a fila e os limites ==");
  await passa(120);
  const N = 47, fila = Array.from({ length: N }, (_, i) => FILA0 + i);
  for (const id of fila) await ficha(id, `Fila ${id - FILA0}`);
  let c0 = caixa.length;
  const g1 = await enviar("geral", fila);
  ok(g1.body.enviados.length === A.POR_MINUTO && g1.body.naFila.length === N - A.POR_MINUTO && caixa.length - c0 === A.POR_MINUTO, "saem 10 na hora e o resto espera", [g1.body.enviados.length, g1.body.naFila.length]);
  ok(await quantas("Situacao = N'PENDENTE' AND TokenHash IS NOT NULL") === 0, "quem espera não tem número sorteado no banco");
  c0 = caixa.length;
  const r0 = await rotina();
  ok(r0.status === 200 && caixa.length === c0, "no mesmo minuto a rotina não manda mais", resumo(r0));
  await passa(2);
  ok((await rotina({ "x-somente-sistema": "1" })).status === 200 && caixa.length === c0, "de madrugada não sai");
  await rotina();
  ok(caixa.length - c0 === 10 && doEmail(caixa.at(-1)) && caixa.at(-1).texto.includes(String(FILA0 + 19)), "a rotina manda mais 10, na ordem do pedido", caixa.length - c0);
  // quem criou a senha ou perdeu o e-mail na espera não recebe
  await senhas.gravarSenha(pool, FILA0 + 20, NOVA);
  await q("UPDATE MembroReferencia SET Email = NULL WHERE MembroId = @m", { m: FILA0 + 21 });
  await q("UPDATE MembroReferencia SET Status = 'DESLIGADO' WHERE MembroId = @m", { m: FILA0 + 22 });
  await passa(2); c0 = caixa.length;
  await rotina();
  ok(caixa.length - c0 === 8 && [20, 21, 22].every((n) => !caixa.some((m) => m.texto.includes(String(FILA0 + n)))) && await quantas("MembroId BETWEEN @a AND @b AND Situacao = N'CANCELADO'", { a: FILA0 + 20, b: FILA0 + 22 }) === 3,
    "quem criou a senha, perdeu o e-mail ou saiu do rol na espera não recebe", caixa.length - c0);
  await passa(2); c0 = caixa.length;
  await rotina();
  ok(caixa.length - c0 === 10, "mais 10", caixa.length - c0);
  await passa(2); c0 = caixa.length;
  await rotina();
  const naHora = await quantas("EnviadoEm >= DATEADD(MINUTE, -60, SYSUTCDATETIME())");
  ok(naHora === A.POR_HORA && caixa.length - c0 === 2, "o limite da hora (40) segura o resto", [naHora, caixa.length - c0]);
  const com = require(path.join(API, "shared/comunicacaoDb"));
  ok(await com.cotaDeEmailsDosAvisos(pool) === 20, "e os avisos do sistema contam os acessos já mandados na hora (60 menos 40)", await com.cotaDeEmailsDosAvisos(pool));
  await passa(61);
  // a parte dos comunicados: 58 avisos já saíram na hora, cabem 2
  await q(`INSERT INTO Notificacoes (RegraChave, DestinatarioMembroId, Categoria, Titulo, Mensagem, EnviadaEmail, EnviadaEmailEm, ReferenciaTabela, ReferenciaId)
    SELECT TOP 58 N'SENHA_PROVISORIA_NA_GERAL', @p, N'ADMINISTRACAO', N'x E2E356', N'x', 1, SYSUTCDATETIME(), N'E2E356', object_id FROM sys.all_objects`, { p: ID.presidente });
  c0 = caixa.length;
  await rotina();
  ok(caixa.length - c0 === 2, "com 58 avisos já mandados na hora, cabem só 2 (o teto dos 60 vale para todos)", caixa.length - c0);
  await q("DELETE FROM Notificacoes WHERE Titulo = N'x E2E356'");
  await passa(61);

  console.log("== quando não sai ==");
  const p1 = FILA0 + 300, p2 = FILA0 + 301, p3 = FILA0 + 302;
  for (const id of [p1, p2, p3]) await ficha(id, `Falha ${id - FILA0}`);
  responde = async (m) => (m.texto.includes(String(p2)) ? { ok: false } : m.texto.includes(String(p3)) ? { limite: true } : { ok: true });
  const f = await enviar("geral", [p1, p2, p3]);
  ok(ids(f.body.enviados).join() === String(p1) && ids(f.body.naoSairam).join() === String(p2) && ids(f.body.naFila).join() === String(p3), "a resposta separa: saiu, não saiu e na fila", resumo(f));
  const l3 = await linha(p3);
  ok(l3.Situacao === "PENDENTE" && l3.TokenHash === null && l3.EnviadoEm === null && (await linha(p2)).Situacao === "FALHOU", "o recusado por excesso volta à fila sem número valendo; o que falhou fica marcado");
  ok(Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'SenhasPessoa' AND RegistroId = @m AND Acao = N'E-mail do acesso não saiu'", { m: p2 })) === 1, "e a trilha registra o que não saiu");
  responde = async () => ({ ok: true });
  const denovo = await enviar("geral", [p2]);
  ok(ids(denovo.body.enviados).join() === String(p2), "\"Tentar de novo\" vale na mesma hora", resumo(denovo));
  await q("UPDATE AcessosPorEmail SET Situacao = N'ENVIANDO', EnviadoEm = DATEADD(MINUTE, -31, SYSUTCDATETIME()) WHERE MembroId = @m AND Situacao = N'PENDENTE'", { m: p3 });
  await db.mandar(pool);
  ok((await linha(p3)).Situacao === "ENVIADO" && caixa.filter((m) => m.texto.includes(String(p3))).length === 1, "a função que caiu no meio: depois de 30 minutos o que nem foi tentado volta à fila e sai");
  await q("UPDATE AcessosPorEmail SET Situacao = N'ENVIANDO', EnviadoEm = DATEADD(MINUTE, -31, SYSUTCDATETIME()) WHERE MembroId = @m AND Situacao = N'ENVIADO'", { m: p3 });
  const antesDoPreso = caixa.length;
  await db.mandar(pool);
  ok((await linha(p3)).Situacao === "FALHOU" && caixa.length === antesDoPreso, "e o que pode ter saído vira \"não saiu\", sem mandar em dobro");
  const sino = (quem) => q("SELECT Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'ACESSO_EMAIL_NAO_SAIU' AND DestinatarioMembroId = @m ORDER BY NotificacaoId", { m: quem });
  const s1 = await sino(ID.geral);
  ok(s1.length === 1 && /para 1 pessoa\./.test(s1[0].Mensagem), "quem pediu recebe no sino o que não saiu depois de fechar a tela (o que a tela já disse, não)", s1);
  // a fila falha na rodada da rotina: um aviso por quem pediu, com quantas são
  const w1 = FILA0 + 310, w2 = FILA0 + 311, w3 = FILA0 + 312;
  for (const id of [w1, w2, w3]) await ficha(id, `Rodada ${id - FILA0}`);
  await passa(61);
  responde = async () => ({ limite: true });
  await enviar("geral", [w1, w2]); await enviar("local", [w3]);
  ok((await linha(w1)).Situacao === "PENDENTE" && (await sino(ID.geral)).length === 1, "no teto do serviço ninguém é dado como perdido: os três esperam na fila");
  responde = async () => ({ ok: false });
  await rotina();
  const sg = await sino(ID.geral), sl = await sino(ID.secLocal);
  ok(sg.length === 2 && /2 pessoas/.test(sg[1].Titulo) && /para 2 pessoas\./.test(sg[1].Mensagem), "a rodada que falha avisa quem pediu, num aviso só, com quantas são", sg);
  ok(sl.length === 1 && /para 1 pessoa\./.test(sl[0].Mensagem), "e cada um recebe só o que pediu", sl);
  ok(![...sg, ...sl].some((x) => /@|#acesso|https?:|E2E356|\d{4}/.test(x.Titulo + x.Mensagem)), "o aviso não leva nome, matrícula, e-mail nem o endereço do botão (a pessoa pode já ser de outra congregação)");
  responde = async () => { throw new Error("rede"); };
  await passa(61);
  const erro = await enviar("geral", [p3]);
  ok(erro.status === 200 && ids(erro.body.naoSairam).join() === String(p3), "erro de rede não quebra a resposta", resumo(erro));
  responde = async () => ({ ok: true });

  console.log("== a lista de Pessoas ==");
  const lista = (quem, acesso, extra = {}) => chamarRota("GestaoPessoas/index.js", { token: tok[quem](), query: { pagina: 1, porPagina: 80, acesso, busca: "E2E356", ...extra } });
  const todos = await lista("geral", "todos"), sem = await lista("geral", "sem"), env = await lista("geral", "enviado"), falhou = await lista("geral", "falhou"), criou = await lista("geral", "criou");
  const estados = (r) => [...new Set(r.body.itens.map((p) => p.acesso.estado))].sort().join();
  ok(todos.body.total === todos.body.itens.length || todos.body.total > 80, "a lista inteira traz o estado de cada um", [todos.body.total, estados(todos)]);
  ok(estados(sem) === "SEM_ACESSO" && sem.body.itens.every((p) => p.status === "ATIVO") && ids(sem.body.itens).includes(ID.semEmail) && !ids(sem.body.itens).includes(ID.inativa), "sem acesso: só quem está ativo no rol", estados(sem));
  ok(/ENVIADO/.test(estados(env)) && env.body.itens.filter((p) => p.acesso.estado === "ENVIADO").every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.acesso.em)) && env.body.total === env.body.itens.length, "enviado, com o dia", estados(env));
  ok(estados(falhou) === "NAO_SAIU" && ids(falhou.body.itens).sort((a, b) => a - b).join() === [p3, w1, w2, w3].join() && estados(criou) === "CRIOU" && ids(criou.body.itens).includes(ID.senhaVelha), "não saiu e já criou", [estados(falhou), estados(criou)]);
  const semParametro = await chamarRota("GestaoPessoas/index.js", { token: tok.geral(), query: { pagina: 1, busca: "E2E356" } });
  ok(semParametro.status === 200 && semParametro.body.itens.every((p) => !("acesso" in p)), "sem o filtro, a lista é a de sempre");
  ok((await lista("localSoVe", "todos")).status === 403 && (await lista("geral", "x' OR 1=1 --")).status === 400 && (await lista("geral", "constructor")).status === 400, "quem só vê não recebe o acesso das pessoas; filtro inventado é recusado");
  ok(!ids((await lista("local", "todos")).body.itens).includes(ID.deOutra), "e a lista respeita a congregação");

  // o banco falha no terceiro envio de 15: o primeiro e o segundo saíram, o terceiro saiu sem que se gravasse, e os outros esperam
  console.log("== o pedido que cai no meio ==");
  await passa(61);
  process.env.AZURE_STORAGE_CONNECTION_STRING = "em-memoria";
  const marca = require(path.join(API, "shared/comunicacaoFilaMarca"));
  await marca.gravar(0, 0, {}, 0);
  while (await quantas("Situacao = N'PENDENTE'")) { await passa(61); await db.mandar(pool); }
  await passa(61); await db.mandar(pool);
  ok((await rotina({ "x-somente-se-pendente": "1" })).body.ocioso === true, "antes: as duas marcas em zero, a rotina nem abre o banco");
  const caem = Array.from({ length: 15 }, (_, i) => FILA0 + 400 + i);
  for (const id of caem) await ficha(id, `Cai ${id - FILA0}`);
  let envios = 0; c0 = caixa.length;
  responde = async () => { if (++envios === 3) await q("ALTER TABLE AcessosPorEmail WITH NOCHECK ADD CONSTRAINT CK_E2E356_cai CHECK (Situacao <> N'ENVIADO')"); return { ok: true }; };
  const caiu = await enviar("geral", caem).catch((e) => ({ status: 500, body: { mensagem: e.message } }));
  await q("ALTER TABLE AcessosPorEmail DROP CONSTRAINT CK_E2E356_cai");
  responde = async () => ({ ok: true });
  ok(caiu.status === 200 && ids(caiu.body.naFila).length === 15 && caixa.length - c0 === 3, "a resposta diz que estão na fila, e não um erro", resumo(caiu));
  ok((await marca.lerGuardada(db.FILA)).pendentes === 15, "a marca diz que há gente esperando", guardado);
  for (let i = 0; i < 3; i++) { await passa(31); await rotina({ "x-somente-se-pendente": "1" }); }
  const vezes = caem.map((id) => caixa.filter((m) => m.texto.includes(String(id))).length);
  ok(vezes.every((n) => n === 1), "a rotina retoma sozinha: os 15 recebem, e ninguém em dobro", vezes);
  ok(await quantas("MembroId BETWEEN @a AND @b AND Situacao = N'ENVIADO'", { a: caem[0], b: caem[14] }) === 14 && (await linha(caem[2])).Situacao === "FALHOU" && (await abrir(doEmail(caixa[c0 + 2]))).body.sucesso,
    "o que saiu sem que se gravasse aparece como \"não saiu\", e o botão dele vale");
  ok((await rotina({ "x-somente-se-pendente": "1" })).body.ocioso === true, "e a rotina volta a dormir");
  delete process.env.AZURE_STORAGE_CONNECTION_STRING;

  console.log("== lixo em cada campo ==");
  const conta = async () => JSON.stringify([await quantas(), await escalar("SELECT COUNT(*) FROM SenhasPessoa"), await escalar("SELECT COUNT(*) FROM SessoesAtivas")]);
  await passa(61);
  await enviar("geral", [ID.lixo]);
  const tl = doEmail(caixa.at(-1)), antesLixo = await conta(), quebras = [];
  const visao = { membroId: ID.geral, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] };
  for (const lixo of [...LIXO, [lixoDeTexto()], [ID.ana, "x"], Array.from({ length: 51 }, (_, i) => 940000 + i)]) {
    const r1 = await abrir(lixo), r2 = await criar(lixo === undefined ? null : lixo, NOVA), r3 = await criar(tl, lixo === "' OR 1=1 --" || (typeof lixo === "string" && lixo.length > 7 && lixo.length <= 200) ? "" : lixo);
    if (r1.status >= 500 || r1.body.sucesso) quebras.push(["abrir", lixo, resumo(r1)]);
    if (r2.status !== 401) quebras.push(["criar", lixo, resumo(r2)]);
    if (r3.status !== 400) quebras.push(["senha", lixo, resumo(r3)]);
    if (!(Array.isArray(lixo) && lixo.length === 1 && lixo[0] === 1)) {
      const r4 = await db.pedir(pool, visao, { matriculas: lixo }, { confirmado: () => true, log: { error() { } } }).catch((e) => ({ erro: { status: 500, body: { mensagem: e.message } } }));
      const r5 = await db.formulario(pool, visao, lixo).catch((e) => ({ erro: { status: 500, body: { mensagem: e.message } } }));
      if (!r4.erro || r4.erro.status >= 500) quebras.push(["pedir", lixo, r4.erro && r4.erro.body.mensagem]);
      if (r5.erro && r5.erro.status >= 500) quebras.push(["ver", lixo, r5.erro.body.mensagem]);
    }
  }
  ok(!quebras.length && await conta() === antesLixo && (await abrir(tl)).body.sucesso, "nenhum passa, nenhum quebra, o banco fica igual e o botão continua valendo", JSON.stringify(quebras.slice(0, 4)));

  console.log("== excluir a ficha leva o acesso junto ==");
  await enviar("geral", [ID.some]);
  const X = await require(path.join(API, "shared/excluirFichaDb")).formulario(pool, { membroId: ID.geral }, String(ID.some), "2027-01-10");
  ok(await quantas("MembroId = @m", { m: ID.some }) === 1 && X.fichas[0].impede.length === 0, "o acesso enviado não segura a exclusão da ficha", JSON.stringify(X.fichas));

  console.log("== corridas ==");
  await passa(61);
  await enviar("geral", [ID.corrida]);
  const tc = doEmail(caixa.at(-1));
  const quatro = await disparar([1, 2, 3, 4].map((n) => ({ tipo: "criar", token: tc, senha: `${NOVA} numero ${n}` })));
  const vencedor = quatro.findIndex((r) => r.status === 200);
  ok(quatro.filter((r) => r.status === 200 && r.token).length === 1 && quatro.filter((r) => r.status === 401).length === 3, "o mesmo botão por quatro ao mesmo tempo: um só cria", JSON.stringify(quatro));
  ok((await entrar(ID.corrida, `${NOVA} numero ${vencedor + 1}`)).body.token, "e a senha que vale é a de quem passou");
  await passa(61);
  const dois = await disparar([{ tipo: "enviar", quem: "geral", ids: [ID.corrida2] }, { tipo: "enviar", quem: "local", ids: [ID.corrida2] }, { tipo: "enviar", quem: "area", ids: [ID.corrida2] }]);
  ok(dois.every((r) => r.status === 200) && dois.reduce((s, r) => s + r.emails, 0) === 1 && await quantas("MembroId = @m AND Situacao = N'ENVIADO'", { m: ID.corrida2 }) === 1, "três pedidos para a mesma pessoa no mesmo instante: um e-mail só", JSON.stringify(dois));
  await passa(61);
  await enviar("geral", [ID.corrida3]);
  const juntos = await disparar([{ tipo: "criar", token: doEmail(caixa.at(-1)), senha: NOVA }, { tipo: "provisoria", quem: "local", id: ID.corrida3 }, { tipo: "enviar", quem: "geral", ids: [ID.corrida3] }]);
  ok(juntos.every((r) => [200, 401].includes(r.status)), "criar a senha, gerar a provisória e enviar de novo no mesmo instante: ninguém quebra nem trava", JSON.stringify(juntos.map(({ provisoria, ...r }) => r)));
  const s3 = await um("SELECT Provisoria FROM SenhasPessoa WHERE MembroId = @m", { m: ID.corrida3 });
  ok(!!s3 && await quantas("MembroId = @m AND TokenHash IS NOT NULL", { m: ID.corrida3 }) <= 1, "e sobra uma senha só, com no máximo um botão valendo");

  // No treinamento, muita gente cria a senha na mesma hora: uma pessoa nunca derruba a outra. O banco da produção lê com o RCSI ligado; as matrículas são
  // vizinhas e sem senha (o pior caso das travas), e cada uma tem uma sessão aberta para encerrar.
  console.log("== muita gente criando a senha ao mesmo tempo ==");
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  let proxima = FILA0 + 1000;
  const levas = Array.from({ length: Number(process.env.E2E_VEZES) || 1 }, () => [[10, 1000], [10, 1000], [10, 1000], [40, 0], [10, 0, true]]).flat();
  for (const [quantos, janela, comSecretaria] of levas) {
    const gente = Array.from({ length: quantos }, () => proxima++), botoes = [];
    for (const id of gente) {
      await ficha(id, `Turma ${id}`);
      await q("INSERT INTO SessoesAtivas (MembroId) VALUES (@m)", { m: id });
      const token = A.gerarToken();
      await q(`INSERT INTO AcessosPorEmail (MembroId, EnviadoPor, Situacao, TokenHash, EmailHash, CriadoEm, EnviadoEm, ExpiraEm) SELECT m.MembroId, @p, N'ENVIADO', @h, ${A.HASH_DO_EMAIL()},
        DATEADD(HOUR, -3, SYSUTCDATETIME()), DATEADD(HOUR, -3, SYSUTCDATETIME()), DATEADD(DAY, 6, SYSUTCDATETIME()) FROM MembroReferencia m WHERE m.MembroId = @m`, { p: ID.geral, h: A.hashDoToken(token), m: id });
      botoes.push(token);
    }
    // na última leva, a secretaria envia a outras dez (a fila anda) e gera uma provisória no mesmo instante
    const outras = Array.from({ length: comSecretaria ? 11 : 0 }, () => proxima++), daSecretaria = [];
    for (const id of outras) await ficha(id, `Turma ${id}`);
    if (comSecretaria) { await passa(61); daSecretaria.push({ tipo: "enviar", quem: "geral", ids: outras.slice(1) }, { tipo: "provisoria", quem: "local", id: outras[0] }); }
    const tudo = await disparar([...botoes.map((token) => ({ tipo: "criar", token, senha: NOVA, espera: Math.random() * janela })), ...daSecretaria]);
    const r = tudo.slice(0, quantos), [enviou, gerou] = tudo.slice(quantos);
    if (comSecretaria) ok(enviou.status === 200 && enviou.enviados.length === 10 && gerou.status === 200, "a secretaria envia a dez e gera uma provisória enquanto dez pessoas criam a senha", JSON.stringify([enviou, { ...gerou, provisoria: "<oculta>" }]));
    const ruins = r.filter((x) => x.status !== 200 || !x.token), maior = Math.max(...r.map((x) => x.ms || 0)), quando = janela ? "em 1 segundo" : "no mesmo instante";
    console.log(`  ${quantos} pessoas ${quando}: ${quantos - ruins.length} criaram; a que mais esperou, ${(maior / 1000).toFixed(1).replace(".", ",")} s`);
    ok(!ruins.length && maior < 15000, `${quantos} pessoas ${quando}: todas criam a senha, em menos de 15 s`, JSON.stringify(ruins.slice(0, 4)));
    ok(await escalar("SELECT COUNT(*) FROM SenhasPessoa WHERE Provisoria = 0 AND MembroId BETWEEN @a AND @b", { a: gente[0], b: gente.at(-1) }) === quantos
      && await quantas("Situacao = N'USADO' AND TokenHash IS NULL AND MembroId BETWEEN @a AND @b", { a: gente[0], b: gente.at(-1) }) === quantos, "  com a senha gravada e o botão gasto, cada uma a sua");
  }

  fim("e2e-356 acesso por e-mail");
}
function lixoDeTexto() { return "1; DROP TABLE AcessosPorEmail"; }
(process.argv[2] === "filho" ? filho() : principal()).catch((e) => { console.error(e); L.shimEncerrar(); process.exit(1); });
