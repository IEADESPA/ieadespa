// e2e-271-tirar-do-cargo.js — a issue #271: "Tirar do cargo", contra o SQL Server de verdade e pelas rotas de verdade. Dados de mentira ("... E2E271", matrículas
// 997700 a 997799). Prova:
//   1. em 30/12, a Geral põe por engano o irmão errado como Tesoureiro Geral: ela tira, o acesso, a cadeira e a sessão caem na hora, e o certo entra no mesmo dia;
//      o mesmo com o cargo já posto para 01/01; o dado à parte em Permissões, a senha e o cadastro ficam;
//   2. o cargo que espera a confirmação de quem não pode ser confirmado: tira-se, e outro entra no lugar no mesmo dia;
//   3. a congregação e a área: quem põe, tira; o termo aceito e o histórico ficam; a sessão aberta de quem saiu é recusada;
//   4. quem não tira: só a Estrutura, a própria pessoa, outra congregação, sem a confirmação recente, o lixo; o que não se alcança responde igual ao que não existe;
//   5. ao mesmo tempo (processos separados): dois tirando a mesma pessoa, e os dois últimos que administram os acessos tirando um ao outro.
// Base cenario-prod passada pelo executor deste ramo: `BASE=cenario-242 bash rodar.sh roteiro e2e-271-tirar-do-cargo.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-tirar-271-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");
const { execFile } = require("child_process");
const L = require("./lib");
const { ok, q, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { ORIGEM } = require("./lib-chave");
const A = (f) => require(path.join(API, f));
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };
const cargosDaGeral = A("shared/cargosDaGeral.js");
const { MENSAGEM_ULTIMO } = A("shared/travaPermissoes.js");

const NOMES = ["adm", "adm2", "errado", "certo", "aparte", "novato", "afastado", "secr", "dirig", "pastor", "outro", "a1", "a2", "serve", "dois"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 997700 + i]));
const VN = "Vila Nova E2E271", MS = "Monte Sião E2E271", SENHA = "Senha do roteiro duzentos e 71", MOTIVO = "Posto por engano: era outro irmão com o mesmo nome.";
let ip = 0, vn, area;
const H = () => ({ "x-forwarded-for": `177.71.0.${ip++ & 255}`, "user-agent": "Roteiro E2E271", origin: ORIGEM });
const rota = (f, acao, token, metodo = "GET", corpo, id) => chamarRota(`${f}/index.js`, { metodo, token, corpo, headers: H(), binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) } });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 260)}`;
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas"]);
const SO_ESTRUTURA = () => L.GERAL(M.adm2, ["estrutura", "pessoas"]);
const DIRIGENTE = (nome = VN) => L.LIDER(M.dirig, ["estrutura"], [nome]);
const PASTOR = () => L.LIDER(M.pastor, ["estrutura"], [VN, MS], "AREA");
const cargo = (nome, nivel = "GERAL") => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
const por = async (nome, k, inicio = L.hojeBr(), token = ADM()) => rota("Estrutura", "mandatos", token, "POST", { cargoId: await cargo(nome), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio });
const porEm = async (nome, nivel, id, k, token, posicao = 1) => rota("Estrutura", "mandatos", token, "POST", { cargoId: await cargo(nome, nivel), posicao, lugar: { tipo: nivel, id }, membroId: M[k], inicio: L.hojeBr() });
const antigo = async (nome, k) => escalar(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor) OUTPUT INSERTED.MandatoId
  VALUES (@c, 1, N'GLOBAL', NULL, @m, '2026-01-01', '2026-12-31', NULL)`, { c: await cargo(nome), m: M[k] });
const tirar = (id, token = ADM(), corpo = { motivo: MOTIVO }) => rota("Estrutura", "tirar", token, "POST", corpo, id);
const ver = (id, token = ADM()) => rota("Estrutura", "tirar", token, "GET", undefined, id);
const pool = () => L.obterPool();
const permissoesDe = async (k) => (await A("shared/acessoPeloCargo.js").lerAcessoDoCargo(await pool(), M[k], L.hojeBr())).concessoes.flatMap((c) => c.permissoes).sort();
const naCadeira = async (k) => { const p = await pool(); return (await cargosDaGeral.ocupantes(() => p.request())).filter((o) => o.membroId === M[k]).map((o) => o.cadeira).join(); };
const mandato = (id) => L.um("SELECT CONVERT(char(10), EncerradoEm, 23) AS EncerradoEm, Motivo, EncerradoPor FROM EstruturaMandatos WHERE MandatoId = @id", { id });
const abertos = () => escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EncerradoEm IS NULL AND MembroId BETWEEN 997700 AND 997799");
const entrar = (k) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: SENHA }, headers: H() });
const sessoesAbertas = (k) => escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m AND Encerrada = 0", { m: M[k] });
const encerrarTudo = () => q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2026-12-30' THEN Inicio ELSE '2026-12-30' END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL");
function processo(spec) {
  return new Promise((resolve) => execFile(process.execPath, ["-r", "./shim-mssql.js", "worker.js", JSON.stringify(spec)], { cwd: __dirname, env: process.env, maxBuffer: 1e7 }, (e, saida) => {
    const linha = String(saida).split("\n").find((l) => l.startsWith("@@RESULTADO@@"));
    resolve(linha ? JSON.parse(linha.slice(13)) : { status: 0, erro: String((e && e.message) || saida).slice(0, 300) });
  }));
}
const tirarEmProcesso = (quem, id, t0) => processo({ handler: "estrutura", acao: "tirar", id: String(id), metodo: "POST", t0, corpo: { motivo: MOTIVO }, token: { tipo: "GERAL", membroId: M[quem], permissoes: ["estrutura", "permissoes", "pessoas"] } });

async function engano() {
  console.log("== 1. o irmão errado como Tesoureiro Geral, em 30/12 ==");
  const e = await entrar("errado");                       // ele estava com o sistema aberto, como membro
  const posto = await por("Tesoureiro Geral", "errado");
  await entrar("errado");
  const antes = [(await permissoesDe("errado")).length > 0, await naCadeira("errado")];
  ok(e.status === 200 && posto.status === 201 && antes.join() === "true,TESOUREIRO_1", "de partida: posto, com o acesso e a cadeira", [res(posto), antes]);
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId, CriadoEm, Encerrada) VALUES (NEWID(), @m, SYSUTCDATETIME(), 0)", { m: M.errado });
  const id = posto.body.mandatoId;
  const t = await ver(id);
  ok(t.status === 200 && t.body.pessoa === "Pessoa errado E2E271" && t.body.situacao === "no cargo até 31/12/2026" && /cadeira/.test(JSON.stringify(t.body.vai)), "a tela diz quem é, a situação e o que vai acontecer", res(t));
  const senhaAntes = await escalar("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m: M.errado });
  const r = await tirar(id);
  const m = await mandato(id);
  ok(r.status === 200 && m.EncerradoEm === "2026-12-30" && m.Motivo === "TIRADO" && Number(m.EncerradoPor) === M.adm, "a Geral tira: o cargo acaba hoje, por quem tirou", [res(r), m]);
  ok((await permissoesDe("errado")).length === 0 && (await naCadeira("errado")) === "" && (await sessoesAbertas("errado")) === 0, "o acesso, a cadeira e a sessão aberta caem na hora", [await permissoesDe("errado"), await naCadeira("errado"), await sessoesAbertas("errado")]);
  const [tr] = await q("SELECT TOP 1 Acao, UsuarioId, DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @id ORDER BY AuditId DESC", { id });
  ok(tr && Number(tr.UsuarioId) === M.adm && JSON.parse(tr.DadosDepois).porque === MOTIVO && JSON.parse(tr.DadosAntes).cargo === "Tesoureiro Geral" && JSON.parse(tr.DadosAntes).membroId === M.errado, "a trilha guarda quem tirou, quem saiu, de que cargo e por quê", tr);
  const de = await entrar("errado");
  ok(de.status === 200 && de.body.token && senhaAntes === await escalar("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m: M.errado }), "ele entra de novo como membro, com a mesma senha", res(de));
  const certo = await por("Tesoureiro Geral", "certo");
  ok(certo.status === 201 && (await permissoesDe("certo")).length > 0 && (await naCadeira("certo")) === "TESOUREIRO_1", "o certo entra no mesmo dia, com o acesso e a cadeira", res(certo));
  const deNovo = await tirar(id);
  ok(deNovo.status === 409 && /já acabou/.test(deNovo.body.mensagem), "tirar de novo quem já saiu: 409", res(deNovo));

  // o cargo já posto para 01/01
  const jan = await por("Presidente", "errado", "2027-01-01");
  await entrar("errado");
  const perfis = (await rota("Estrutura", "perfis", ADM(), "GET", undefined, await cargo("Presidente"))).body.pessoas;
  ok(jan.status === 201 && perfis.length === 1 && perfis[0].comeca === "2027-01-01" && perfis[0].podeTirar === true, "\"Quem tem este cargo\" mostra quem começa em 01/01, com o Tirar", perfis);
  const rj = await tirar(jan.body.mandatoId);
  const mj = await mandato(jan.body.mandatoId);
  ok(rj.status === 200 && mj.EncerradoEm === "2027-01-01" && mj.Motivo === "TIRADO" && (await sessoesAbertas("errado")) > 0, "o de 01/01 sai antes de começar, sem derrubar a sessão de membro", [res(rj), mj]);
  const outroJan = await por("Presidente", "certo", "2027-01-01").then(async (x) => (x.status === 409 ? por("Presidente", "outro", "2027-01-01") : x));
  RELOGIO.fixar("2027-01-01T15:00:00Z");
  ok(outroJan.status === 201 && (await permissoesDe("errado")).length === 0 && (await naCadeira("errado")) === "", "outro é posto para 01/01, e no dia 1º o tirado não tem nada", [res(outroJan), await permissoesDe("errado")]);
  RELOGIO.fixar("2026-12-30T15:00:00Z");
  await encerrarTudo();

  // o dado à parte em Permissões
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo) SELECT @m, PapelId, N'GLOBAL' FROM Papeis WHERE Nome = N'Secretário Geral' AND Nivel = N'GLOBAL'", { m: M.aparte });
  const lid = () => escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId = @m AND (AtivoAte IS NULL OR AtivoAte >= '2026-12-30')", { m: M.aparte });
  const pa = await por("2º Tesoureiro Geral", "aparte");
  const ra = await tirar(pa.body.mandatoId);
  ok(pa.status === 201 && ra.status === 200 && (await lid()) === 1 && (await permissoesDe("aparte")).length === 0, "o que foi dado à parte em Permissões continua; só o do cargo acaba", [res(pa), res(ra), await lid()]);
}

async function espera() {
  console.log("== 2. o cargo que espera a confirmação e não pode ser confirmado ==");
  for (const [k, nome] of [["novato", "Presidente"], ["afastado", "1º Titular do Conselho Fiscal"]]) {
    const id = await antigo(nome, k);
    const c = await rota("Estrutura", "confirmar", ADM(), "POST", {}, id);
    const preso = await por(nome, "certo");
    const aviso = ((await rota("Estrutura", "painel", ADM())).body.precisa || []).find((a) => a.chave === `confirmar:${id}`);
    ok(c.status === 409 && preso.status === 409 && aviso && aviso.tirar === id, `${k}: não se confirma (409), o lugar está preso, e o aviso do painel leva ao Tirar`, [res(c), res(preso), aviso]);
    const t = await ver(id), r = await tirar(id), outro = await por(nome, "certo");
    ok(t.body.situacao === "espera a confirmação" && r.status === 200 && outro.status === 201 && (await naCadeira("certo")) !== "", "tirado, outro entra no mesmo dia, já com a cadeira", [res(t), res(r), res(outro)]);
    await encerrarTudo();
  }
}

async function lugares() {
  console.log("== 3. a congregação e a área ==");
  const posse = await porEm("Secretário", "CONGREGACAO", vn, "secr", DIRIGENTE());
  const e = await entrar("secr");
  const aceite = await rota("EstruturaTermos", "meu", e.body.token, "POST", { frase: true, senha: SENHA }, posse.body.termoId);
  const token = aceite.body.entrada && aceite.body.entrada.token;
  const comAcesso = await rota("Estrutura", "inicio", token);
  ok(posse.status === 201 && aceite.status === 200 && comAcesso.status === 200, "de partida: o secretário aceitou o termo e abre a Estrutura", [res(posse), res(aceite), res(comAcesso)]);
  const id = posse.body.mandatoId;
  const linha = async (t) => (await rota("Estrutura", "congregacoes", t, "GET", undefined, vn)).body.diretoria.linhas.find((l) => l.mandatoId === id);
  const [doDir, doPastor, dele] = [await linha(DIRIGENTE()), await linha(PASTOR()), await linha(token)];
  ok(doDir.podeTirar === true && dele && !dele.podeTirar, "a ficha mostra o Tirar para quem põe, nunca para a própria pessoa", [doDir, dele]);
  ok(doPastor.podeTirar === true, "sem dirigente no cargo, o pastor de área também (a regra de quem põe)", doPastor);
  const r = await tirar(id, DIRIGENTE());
  const [termo] = await q("SELECT AceitoEm FROM EstruturaTermos WHERE MandatoId = @id", { id });
  ok(r.status === 200 && r.body.rotulo === "1º secretário" && termo && termo.AceitoEm, "o dirigente tira, e o termo aceito continua guardado", [res(r), termo]);
  const velha = await rota("Estrutura", "inicio", token);
  const s = L.auth.getSessao((await entrar("secr")).body.token);
  ok(velha.status === 401 && s && !(s.concessoes || []).some((c) => c.origem === "CARGO"), "a sessão aberta é recusada (401), e a entrada seguinte é a de membro", [res(velha), s && s.concessoes]);
  const ficha = (await rota("Estrutura", "congregacoes", DIRIGENTE(), "GET", undefined, vn)).body.diretoria.linhas.find((l) => l.rotulo === "1º secretário");
  const outro = await porEm("Secretário", "CONGREGACAO", vn, "outro", DIRIGENTE());
  ok(ficha.vago && ficha.podePreencher && outro.status === 201, "o cargo volta a ficar vago, e outro entra no mesmo dia", [ficha, res(outro)]);
  // o que ainda não aceitou o termo
  const semAceite = await tirar(outro.body.mandatoId, DIRIGENTE());
  ok(semAceite.status === 200, "o que ainda não aceitou o termo também sai", res(semAceite));
  // o dirigente, só a área e a Geral; o pastor de área, só a Geral
  const pd = await porEm("Dirigente", "CONGREGACAO", vn, "outro", PASTOR());
  const naoDir = await tirar(pd.body.mandatoId, L.LIDER(M.secr, ["estrutura"], [VN])), daArea = await tirar(pd.body.mandatoId, PASTOR());
  ok(pd.status === 201 && naoDir.status === 403 && daArea.status === 200, "o dirigente: a congregação não tira (403), a área tira", [res(pd), res(naoDir), res(daArea)]);
  const pp = await porEm("Pastor de área", "AREA", area, "outro", ADM());
  const naoArea = await tirar(pp.body.mandatoId, PASTOR()), daGeral = await tirar(pp.body.mandatoId, SO_ESTRUTURA());
  ok(pp.status === 201 && naoArea.status === 403 && daGeral.status === 200, "o pastor de área: a área não tira (403), a Geral tira, mesmo sem as Permissões", [res(pp), res(naoArea), res(daGeral)]);
}

async function negados() {
  console.log("== 4. quem não tira ==");
  const g = (await por("Tesoureiro Geral", "errado")).body.mandatoId, c = (await porEm("Secretário", "CONGREGACAO", vn, "secr", DIRIGENTE())).body.mandatoId;
  const semCargo = await rota("Estrutura", "sem-cargo", ADM(), "POST", { membroId: M.serve, perfilCargoId: await cargo("Secretário", "CONGREGACAO"), lugar: { tipo: "CONGREGACAO", id: vn }, fim: "2026-12-31", motivo: "Conferir os membros da importação." });
  const sc = semCargo.body.mandatoId || await escalar("SELECT MAX(MandatoId) FROM EstruturaMandatos WHERE MembroId = @m", { m: M.serve });
  const antes = await abertos();
  const casos = [["só a Estrutura na Geral", g, SO_ESTRUTURA(), 403], ["a própria pessoa", g, L.GERAL(M.errado, ["estrutura", "permissoes"]), 403], ["o membro", g, L.PIN(M.outro), 403],
    ["sem a confirmação recente", g, L.sessao(M.adm, { via: "SENHA", fator: null, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }), 428],
    ["o próprio secretário", c, L.LIDER(M.secr, ["estrutura"], [VN]), 403]];
  const erros = [];
  for (const [nome, id, t, status] of casos) { const r = await tirar(id, t); if (r.status !== status) erros.push([nome, res(r)]); }
  ok(!erros.length, "só a Estrutura, a própria pessoa, o membro e a sessão sem a confirmação recente: recusados", erros);
  const iguais = [];
  for (const [id, t] of [[99999999, DIRIGENTE()], [g, DIRIGENTE()], [c, DIRIGENTE(MS)], [sc, DIRIGENTE()], [99999999, ADM()], [sc, ADM()]]) iguais.push(res(await tirar(id, t)), res(await ver(id, t)));
  ok(new Set(iguais).size === 1 && iguais[0].startsWith("404"), "o da Geral, o de outra congregação e o acesso sem cargo respondem igual ao que não existe, nas duas rotas", iguais);
  const lixo = [];
  for (const id of ["0", "-1", "abc", "1;DROP TABLE Papeis", "9999999999999", "1.5"]) lixo.push((await tirar(id)).status, (await ver(id)).status);
  for (const corpo of [null, [], "x", 7, {}, { motivo: null }, { motivo: "curto" }, { motivo: " ".repeat(40) }, { motivo: 12345678901 }, { motivo: ["a".repeat(30)] }, { motivo: "a".repeat(501) }]) lixo.push((await tirar(g, ADM(), corpo)).status);
  ok(lixo.every((s) => s === 400), "o lixo no endereço e no motivo: 400, nunca 500", lixo);
  ok((await abertos()) === antes, "nenhuma recusa tirou ninguém", [antes, await abertos()]);
  const injecao = "'); DROP TABLE EstruturaMandatos;-- <script>alert(1)</script>";
  const r = await tirar(c, DIRIGENTE(), { motivo: injecao });
  const guardado = JSON.parse(await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @id ORDER BY AuditId DESC", { id: c })).porque;
  ok(r.status === 200 && guardado === injecao, "o motivo é guardado como texto, sem virar comando", guardado);
  await encerrarTudo();
}

async function juntos() {
  console.log("== 5. ao mesmo tempo ==");
  const placar = [];
  for (const nome of ["Tesoureiro Geral", "2º Tesoureiro Geral", "Presidente"]) {
    const id = (await por(nome, "dois")).body.mandatoId, t0 = Date.now() + 9000;
    const status = (await Promise.all([tirarEmProcesso("adm", id, t0), tirarEmProcesso("adm2", id, t0)])).map((r) => r.status).sort().join();
    placar.push(`${status} ${await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @id AND DadosDepois LIKE N'%tiradoDoCargo%'", { id })}`);
  }
  ok(placar.every((x) => x === "200,409 1"), "em 3 corridas de dois tirando a mesma pessoa: uma passa, a outra recebe 409, um registro na trilha", placar);
  // os dois últimos que administram os acessos (só pelo cargo) tiram um ao outro
  await q("UPDATE Lideranca SET AtivoAte = '2020-01-01'");
  const corridas = [];
  for (let i = 0; i < 3; i++) {
    const p = (await por("Presidente", "a1")).body.mandatoId, s = (await por("Secretário Geral", "a2")).body.mandatoId, t0 = Date.now() + 9000;
    const rs = await Promise.all([tirarEmProcesso("a1", s, t0), tirarEmProcesso("a2", p, t0)]);
    const ficou = await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MandatoId IN (@p, @s) AND EncerradoEm IS NULL", { p, s });
    const perdeu = rs.find((r) => r.status === 409);
    corridas.push([rs.map((r) => r.status).sort().join(), ficou, perdeu && perdeu.mensagem === MENSAGEM_ULTIMO ? true : JSON.stringify(perdeu)].join(" "));
    await encerrarTudo();
  }
  ok(corridas.every((x) => x === "200,409 1 true"), "em 3 corridas, dos dois últimos que administram os acessos sempre fica um, e o 409 diz por quê", corridas);
  // com o dado à parte em Permissões, a única que administra pode perder o cargo: continua administrando
  await q("UPDATE Lideranca SET AtivoAte = NULL WHERE MembroId = @m", { m: M.aparte });
  const pa = await por("Presidente", "aparte"), ra = await tirar(pa.body.mandatoId);
  ok(pa.status === 201 && ra.status === 200, "a única que administra, com o dado à parte em Permissões, sai do cargo e continua administrando", [res(pa), res(ra)]);
  // e sem ele, não
  await q("UPDATE Lideranca SET AtivoAte = '2020-01-01' WHERE MembroId = @m", { m: M.aparte });
  const so = await por("Presidente", "a1"), rs = await tirar(so.body.mandatoId);
  ok(rs.status === 409 && rs.body.mensagem === MENSAGEM_ULTIMO && (await mandato(so.body.mandatoId)).EncerradoEm === null && (await permissoesDe("a1")).length > 0, "a única que administra, só pelo cargo, não sai: nada muda", res(rs));
}

async function principal() {
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E271', 1)");
  area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E271'");
  await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7271), (@ms, 1, @a, 7272)", { vn: VN, ms: MS, a: area });
  vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, @s, N'EM_COMUNHAO', @c, N'M', '1980-01-01', @d)`, { id: M[k], n: `Pessoa ${k} E2E271`, c: vn, s: k === "afastado" ? "AFASTADO" : "ATIVO", d: k === "novato" ? "2026-12-20" : "2020-01-01" });
  }
  const senhas = A("shared/senhaPessoa.js");
  for (const k of ["errado", "secr", "aparte", "a1", "a2"]) await senhas.gravarSenha(await pool(), M[k], SENHA);
  await encerrarTudo();
  for (const parte of [engano, espera, lugares, negados, juntos]) {
    // uma parte que quebra não esconde as outras: conta como falha e segue
    try { await parte(); } catch (e) { ok(false, `a parte "${parte.name}" quebrou`, String(e && e.stack).slice(0, 500)); await encerrarTudo(); }
  }
}
principal().then(() => L.fim("e2e-271 (tirar do cargo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
