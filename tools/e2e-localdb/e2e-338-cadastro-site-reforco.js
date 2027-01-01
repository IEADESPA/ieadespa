// e2e-338-cadastro-site-reforco.js — o cadastro pelo site antes de abrir (issue #338; migração 515; 30/12/2026), contra o SQL Server de verdade: a rota do
// SITE de verdade (site/api/QueroMeCadastrar) falando com a do sistema, com o bilhete e a conta (site/public/cadastro-conta.js). Só dados de mentira. Prova:
//   1. a migração 515 roda duas vezes, volta (o bloco VOLTA-515) e roda de novo;
//   2. o envio com a conta entra sem a marca; sem a conta, com ela; um bilhete é um cadastro só; o que não vale não grava nada;
//   3. o teto do dia de Belém: ontem não conta; rajada em vários processos para no número certo; o recado; o reenvio do que já chegou continua "recebemos";
//      o de cada internet no dia; e o falso descartado, que abre lugar no total e continua contando para a internet dele;
//   4. o aviso no sino da Secretaria Geral, um só por dia, e só para quem é dela;
//   5. descartar vários: quem pode, o que fica, 200 de uma vez, a trilha com a cadeia certa, e a corrida com quem aceita.
// `BASE=cenario-509 bash rodar.sh roteiro e2e-338-cadastro-site-reforco.js`
process.env.AUTH_SECRET = "segredo-do-cadastro-pelo-site-" + "x".repeat(24);
process.env.CHAVE_SITE_SISTEMA = "chave-e2e-do-site-338";
process.env.PRE_CADASTRO_SITE_MIN_MS = "0";   // o tempo fixo da resposta tem prova própria (e2e-95)
const fs = require("fs");
const vm = require("vm");
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, q, um, escalar, path } = L;
const { chamarRota } = require("./lib-afm");

const T = "E2E338", VN = `Vila Nova ${T}`, MS = `Monte Sião ${T}`;
const GERAL = 998300, LOCAL = 998301, COMUM = 998302, AREA = 998303;
const TETO = 1500;
const tok = { geral: () => L.GERAL(GERAL, ["pessoas"]), vn: () => L.LIDER(LOCAL, ["pessoas"], [VN]), area: () => L.LIDER(AREA, ["pessoas"], [VN, MS], "AREA"), sem: () => L.LIDER(COMUM, ["reunioes"], [VN]) };
function cpfDe(n) {
  const b = String(n).padStart(9, "0");
  const dv = (s) => { let t = 0; for (let i = 0; i < s.length; i++) t += Number(s[i]) * (s.length + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(b); return b + d1 + dv(b + d1);
}

// o site: a rota dele, com o sistema no lugar da rede
const prova = require("../../site/api/src/lib/provaDoEnvio");
const rotaDoSite = require("../../site/api/QueroMeCadastrar/index");
const PREVIA = "salmon-bay-0efd06d0f-21.eastus2.6.azurestaticapps.net";   // a prévia: aberta mesmo com a chave do repositório fechada
global.fetch = async (_url, op) => {
  const r = await chamarRota("PreCadastroSite/index.js", { metodo: op.method, corpo: op.body ? JSON.parse(op.body) : undefined, headers: op.headers });
  return { status: r.status, json: async () => r.body };
};
const mundo = { self: { postMessage: (v) => { mundo.saida = Array.from(v); } }, Uint32Array, Uint8Array };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../site/public/cadastro-conta.js"), "utf8"), mundo);
const contar = (b) => { mundo.self.onmessage({ data: b }); return mundo.saida; };
let seq = 0;
async function noSite(metodo, body, ip) {
  const c = { log: Object.assign(() => {}, { warn() {}, error() {} }) };
  await rotaDoSite(c, { method: metodo, body, headers: { host: PREVIA, "x-forwarded-for": `${ip || `177.33.${Math.floor(++seq / 200)}.${seq % 200}`}:1000, 40.0.0.1:2` } });
  return c.res;
}
const bilhete = (haMs = 60000) => prova.emitir("homologacao", Date.now() - haMs);
let versao, vn, ms;
const pessoa = (n, extra = {}) => ({ nome: `Pessoa ${String.fromCharCode(65 + (n % 26))}${String.fromCharCode(97 + (Math.floor(n / 26) % 26))} Teste`, cpf: cpfDe(338000000 + n), email: `p${n}.e2e338@example.org`, dataNascimento: "1991-04-20",
  sexo: "F", estadoCivil: "SOLTEIRO", congregacaoId: String(vn), consentimento: { aceito: true, versao }, ...extra });
const quantos = () => escalar("SELECT COUNT(*) FROM PreCadastros WHERE Origem = N'SITE'");
const doCpf = (n) => um("SELECT PreCadastroId, Nome, ConferirAtencao, Situacao, Pendencias, EnvioId FROM PreCadastros WHERE Cpf = @c", { c: cpfDe(338000000 + n) });

// de carga: cadastros do site gravados direto, `quando` numa expressão SQL
const carga = (n, quando, extra = "") => q(`INSERT INTO PreCadastros (Origem, Nome, Situacao, Pendencias, CongregacaoId, CriadoEm) SELECT TOP (${n}) N'SITE', N'Carga ${T}${extra}', N'PENDENTE', N'VEIO_DO_SITE', ${vn}, ${quando}
  FROM sys.all_objects a CROSS JOIN sys.all_objects b`);
const HOJE_CEDO = "DATEADD(SECOND, 1, DATEADD(HOUR, 3, CAST(CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE) AS DATETIME2)))";
const ONTEM_TARDE = "DATEADD(SECOND, -1, DATEADD(HOUR, 3, CAST(CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE) AS DATETIME2)))";

async function principal() {
  console.log("== 1. a migração 515 ==");
  const temColuna = () => escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID('dbo.PreCadastros') AND name = 'ConferirAtencao' AND is_nullable = 0");
  const regra = () => um("SELECT Ativa, CanalEmail, CanalPush FROM NotificacaoRegras WHERE Chave = 'CADASTROS_DO_SITE_NO_LIMITE'");
  await q("INSERT INTO PreCadastros (Origem, Nome, Situacao) VALUES (N'SECRETARIA', N'Antes da 515', N'PENDENTE')");
  await L.aplicarMigracao(515); await L.aplicarMigracao(515);
  ok(await temColuna() === 1 && !!(await regra()), "duas vezes: a coluna e a regra");
  const pasta = path.join(L.API, "..", "sql", "migrations");
  const texto = fs.readFileSync(path.join(pasta, "515_cadastro_site_reforco.sql"), "utf8");
  await q(texto.match(/\/\* VOLTA-515([\s\S]*?)VOLTA-515 \*\//)[1]);
  ok(await temColuna() === 0 && (await regra()).Ativa === false, "a volta tira a coluna e desliga a regra");
  await L.aplicarMigracao(515);
  await q("UPDATE NotificacaoRegras SET Ativa = 1 WHERE Chave = 'CADASTROS_DO_SITE_NO_LIMITE'");
  ok(await temColuna() === 1 && await escalar("SELECT COUNT(*) FROM PreCadastros WHERE Nome = N'Antes da 515' AND ConferirAtencao = 0") === 1, "de novo: a coluna volta, e o cadastro de antes fica sem a marca");

  console.log("== o cenário ==");
  await L.importacaoConcluida();
  const area = await escalar("INSERT INTO Areas (Nome) OUTPUT INSERTED.AreaId VALUES (N'Área E2E338')");
  const nova = (n) => escalar("INSERT INTO Congregacoes (Nome, AreaId) OUTPUT INSERTED.CongregacaoId VALUES (@n, @a)", { n, a: area });
  vn = await nova(VN); ms = await nova(MS);
  const papel = (n, nivel, perm) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: `${n} ${T}`, v: nivel, p: perm });
  const [pGeral, pLocal, pOutro] = [await papel("Secretaria Geral", "GLOBAL", "pessoas"), await papel("Secretaria Local", "CONGREGACAO", "pessoas"), await papel("Outro da Geral", "GLOBAL", "reunioes")];
  for (const [id, nome, p, tipo, onde] of [[GERAL, "Rute Geral", pGeral, "GLOBAL", null], [LOCAL, "Lia Local", pLocal, "CONGREGACAO", vn], [COMUM, "Caio Outro", pOutro, "GLOBAL", null], [AREA, "Marta Área", pLocal, "CONGREGACAO", ms]]) {
    await q("INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, CriadoEm) VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', '1980-01-01', '2010-01-01', '2020-01-01')", { id, n: `${nome} ${T}`, c: vn });
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@id, @p, @t, @o)", { id, p, t: tipo, o: onde });
  }

  console.log("== 2. o envio, do site ao banco ==");
  const g1 = await noSite("GET"), g2 = await noSite("GET");
  versao = g1.body.consentimento.versao;
  ok(g1.status === 200 && g1.body.bilhete.texto !== g2.body.bilhete.texto && g1.body.congregacoes.some((c) => c.congregacaoId === vn), "cada abertura do formulário traz a lista e um bilhete novo");
  const b1 = bilhete(), envio1 = { ...pessoa(1), bilhete: b1.texto, conta: contar(b1) };
  const r1 = await noSite("POST", envio1);
  const l1 = await doCpf(1);
  ok(r1.status === 200 && /^Recebemos/.test(r1.body.mensagem) && l1.ConferirAtencao === false && l1.Pendencias === "VEIO_DO_SITE" && l1.EnvioId.trim() === b1.texto.slice(0, 32), "com a conta: recebido, espera a secretaria, sem a marca", [r1, l1]);
  const r2 = await noSite("POST", { ...pessoa(2), bilhete: bilhete().texto });
  ok(r2.status === 200 && JSON.stringify(r2.body) === JSON.stringify(r1.body) && (await doCpf(2)).ConferirAtencao === true, "sem a conta (celular antigo): a mesma resposta, e chega com a marca", r2);
  const antes = await quantos();
  const r3 = await noSite("POST", envio1), r4 = await noSite("POST", { ...envio1, ...pessoa(3) });
  ok(r3.status === 200 && r4.status === 200 && await quantos() === antes && !(await doCpf(3)), "um bilhete é um cadastro só: repetido, não grava de novo");
  const b5 = bilhete(), ruins = [{ bilhete: undefined }, { bilhete: bilhete(0).texto }, { bilhete: bilhete(3 * 3600000).texto }, { bilhete: prova.emitir("producao", Date.now() - 60000).texto }, { bilhete: b5.texto, conta: [1, 2] }, { bilhete: b5.texto, conta: contar(bilhete()) }];
  const st = [];
  for (const x of ruins) st.push((await noSite("POST", { ...pessoa(5), ...x })).status);
  ok(st.every((s) => s === 400) && !(await doCpf(5)), "o bilhete ou a conta que não vale: recusado, nada gravado", st);
  // #336: a congregação que fecha enquanto o envio espera a vez de gravar. Outro processo segura a fila dos envios por 4 segundos e, no fim, fecha a
  // congregação. A conferência de antes, fora da transação, via a congregação aberta e gravava na que já tinha fechado
  const fecha = await escalar("INSERT INTO Congregacoes (Nome, AreaId) OUTPUT INSERTED.CongregacaoId VALUES (@n, @a)", { n: `Fecha Agora ${T}`, a: area });
  const fechando = new Promise((fim) => spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), "-e",
    `const L = require("./lib"); L.obterPool().then(() => L.q("BEGIN TRAN; EXEC sp_getapplock @Resource = N'precad-site:limites', @LockMode = 'Exclusive', @LockOwner = 'Transaction'; WAITFOR DELAY '00:00:04'; UPDATE Congregacoes SET Ativa = 0 WHERE CongregacaoId = ${fecha}; COMMIT")).then(() => L.shimEncerrar())`],
  { cwd: __dirname, env: process.env, stdio: "ignore" }).on("exit", fim));
  const presa = () => escalar("SELECT COUNT(*) FROM sys.dm_tran_locks WHERE resource_database_id = DB_ID() AND request_mode = 'X' AND resource_type = 'APPLICATION' AND request_session_id <> @@SPID");
  for (let i = 0; i < 100 && !(await presa()); i++) await new Promise((r) => setTimeout(r, 100));
  const bf = bilhete(), inicio = Date.now(), rf = await noSite("POST", { ...pessoa(6), congregacaoId: String(fecha), bilhete: bf.texto, conta: contar(bf) }), esperou = Date.now() - inicio;
  await fechando;
  ok(rf.status === 400 && /congregação da lista/.test(rf.body.mensagem) && esperou > 500 && !(await doCpf(6)), "a congregação fecha enquanto o envio espera a vez: recusado, e nada se grava (#336)", [rf, esperou]);
  const bg = bilhete(), rg = await noSite("POST", { ...pessoa(6), congregacaoId: String(fecha), bilhete: bg.texto, conta: contar(bg) });
  ok(rg.status === 400 && !(await doCpf(6)), "e a já fechada também é recusada", rg);
  const fila = (await chamarRota("PreCadastros/index.js", { token: tok.vn(), query: { caixa: "fila", porPagina: "50" } })).body.itens;
  ok(fila.find((p) => p.nome === pessoa(1).nome).conferirAtencao === false && fila.find((p) => p.nome === pessoa(2).nome).conferirAtencao === true, "a fila da secretaria mostra a marca só em quem a tem");

  console.log("== 3. o teto do dia ==");
  await carga(900, ONTEM_TARDE, " ontem");
  const doDia = () => escalar(`SELECT COUNT(*) FROM PreCadastros WHERE Origem = N'SITE' AND CriadoEm >= ${HOJE_CEDO.replace("DATEADD(SECOND, 1, ", "DATEADD(SECOND, 0, ")}`);
  await carga(1198 - await doDia(), HOJE_CEDO);
  const avisos = () => q("SELECT DestinatarioMembroId AS m, Mensagem, EnviadaEmail FROM Notificacoes WHERE RegraChave = 'CADASTROS_DO_SITE_NO_LIMITE'");
  const manda = (n, ip) => { const b = bilhete(); return noSite("POST", { ...pessoa(n), bilhete: b.texto, conta: contar(b) }, ip); };
  ok((await manda(10)).status === 200 && await doDia() === 1199 && (await avisos()).length === 0, "1.199 hoje, e 900 de ontem às 23h59 que não contam: entra, sem aviso", await doDia());
  await manda(11);
  const av = await avisos();
  ok(av.some((a) => a.m === GERAL) && av.every((a) => ![LOCAL, COMUM, AREA].includes(a.m)) && /1\.200 cadastros.*sem contar os descartados.*1\.500 por dia/.test(av[0].Mensagem), "== 4. no 1.200º, o sino da Secretaria Geral toca, e só o dela", av);
  await manda(12);
  ok((await avisos()).length === av.length, "o seguinte não avisa de novo");
  const [outro] = await disparar([{ n: 13 }]);
  ok(outro.status === 200 && (await avisos()).length === av.length, "nem de outro servidor: um por dia para cada pessoa", outro);
  await carga(1495 - await doDia(), HOJE_CEDO);
  const rajada = await disparar(Array.from({ length: 8 }, (_, i) => ({ n: 20 + i })));
  ok(rajada.filter((r) => r.status === 200).length === 5 && rajada.filter((r) => r.status === 429).length === 3 && await doDia() === TETO, "1.495 no dia e 8 envios ao mesmo tempo, de 8 processos: entram exatamente 5, e para em 1.500", [rajada.map((r) => r.status), await doDia()]);
  const cheio = await manda(30);
  ok(cheio.status === 429 && /Tente de novo amanhã ou procure a secretaria/.test(cheio.body.mensagem) && !(await doCpf(30)), "cheio: a pessoa recebe o recado do que fazer", cheio);
  ok((await noSite("POST", envio1)).status === 200, "quem reenvia o que já chegou hoje continua recebendo o \"recebemos\"");
  const TEMPLO = "177.40.0.1", daCarga = `Nome = N'Carga ${T}' AND CriadoEm >= ${HOJE_CEDO}`;
  await q(`UPDATE TOP (400) PreCadastros SET OrigemHash = @h WHERE ${daCarga}`, { h: require("../../api/shared/preCadastroDb").hashOrigem(TEMPLO) });
  const templo = await manda(40, TEMPLO);
  ok(templo.status === 429 && /por esta mesma internet/.test(templo.body.mensagem), "a internet que já mandou 400 hoje lê o recado dela, antes do total do dia", templo);
  const descarta = async (motivo, n) => (await chamarRota("PreCadastros/index.js", { metodo: "POST", token: tok.geral(), binding: { id: "varios", acao: "descartar" }, corpo: { motivo,
    itens: (await q(`SELECT TOP (${n}) PreCadastroId AS id, CONVERT(varchar(20), CONVERT(bigint, Versao)) AS versao FROM PreCadastros WHERE ${daCarga} AND OrigemHash IS NOT NULL AND Situacao = N'PENDENTE'`)).map((l) => ({ id: Number(l.id), versao: l.versao })) } })).body;
  ok((await descarta("Mudou de cidade", 1)).descartados === 1 && (await manda(41)).status === 429, "descartado por outro motivo: o dia continua cheio");
  ok((await descarta("Cadastro falso", 2)).descartados === 2, "a secretaria descarta 2 falsos");
  const depois = [await manda(42), await manda(43), await manda(44)].map((r) => r.status);
  ok(depois.join() === "200,200,429", "cada falso descartado abre lugar para um, e para no total", depois);
  const deNovo = await manda(45, TEMPLO);
  ok(deNovo.status === 429 && /por esta mesma internet/.test(deNovo.body.mensagem), "para a internet de onde vieram, os descartados continuam contando", deNovo);
  await q(`UPDATE PreCadastros SET CriadoEm = ${ONTEM_TARDE} WHERE Nome = N'Carga ${T}'`);
  ok((await manda(46, TEMPLO)).status === 200, "no dia seguinte, essa internet volta a enviar");
  ok((await manda(31)).status === 200, "no dia seguinte, volta a entrar");

  console.log("== 5. descartar vários de uma vez ==");
  const lote = (token, itens, motivo = "Cadastro falso") => chamarRota("PreCadastros/index.js", { metodo: "POST", token, binding: { id: "varios", acao: "descartar" }, corpo: { itens, motivo } });
  const linhas = async (onde, n = 500) => (await q(`SELECT TOP (${n}) PreCadastroId AS id, CONVERT(varchar(20), CONVERT(bigint, Versao)) AS versao FROM PreCadastros WHERE ${onde} ORDER BY PreCadastroId`)).map((l) => ({ id: Number(l.id), versao: l.versao }));
  const situacao = async (id) => (await um("SELECT Situacao AS s FROM PreCadastros WHERE PreCadastroId = @id", { id })).s;
  const doLugar = async (c, origem = "SITE") => (await linhas(`PreCadastroId = ${await escalar("INSERT INTO PreCadastros (Origem, Nome, Situacao, Pendencias, CongregacaoId) OUTPUT INSERTED.PreCadastroId VALUES (@o, N'Um E2E338', N'PENDENTE', N'VEIO_DO_SITE', @c)", { o: origem, c })}`))[0];
  const [daVn, daMs, doLider, mexido] = [await doLugar(vn), await doLugar(ms), await doLugar(vn, "LIDER"), await doLugar(vn)];
  await q("UPDATE PreCadastros SET Email = N'outro@example.org' WHERE PreCadastroId = @id", { id: mexido.id });
  ok((await chamarRota("PreCadastros/index.js", { metodo: "POST", binding: { id: "varios", acao: "descartar" }, corpo: { itens: [daVn], motivo: "x" } })).status === 401, "sem entrar: 401");
  ok((await lote(tok.area(), [daVn])).status === 403, "a área acompanha, não descarta: 403");
  const semPerm = await lote(tok.sem(), [daVn]);
  ok(semPerm.status === 200 && semPerm.body.sucesso === false, "sem a permissão: 'não existe'", semPerm);
  const fora = await lote(tok.vn(), [daMs]), nada = await lote(tok.vn(), [{ id: 2000000000, versao: "1" }]);
  ok(fora.status === 409 && JSON.stringify(fora) === JSON.stringify(nada), "o de outra congregação responde igual ao que não existe", [fora, nada]);
  for (const x of [undefined, null, [], [{}], [{ id: "1", versao: "1" }], [{ id: 1, versao: "1; DROP TABLE PreCadastros" }], "x", Array(201).fill(daVn)]) {
    const r = await lote(tok.vn(), x);
    if (r.status !== 200 || r.body.sucesso !== false) ok(false, "pedido estranho recusado", [x, r]);
  }
  ok(await situacao(daVn.id) === "PENDENTE", "os recusados não mexeram em nada");
  const misto = await lote(tok.vn(), [daVn, daMs, doLider, mexido]);
  ok(misto.status === 200 && misto.body.descartados === 1 && misto.body.ficaram === 3 && await situacao(daVn.id) === "DESCARTADO", "misturado: sai só o do site, da congregação dela, na versão que ela viu", misto);
  ok([await situacao(daMs.id), await situacao(doLider.id), await situacao(mexido.id)].join() === "PENDENTE,PENDENTE,PENDENTE", "os outros três ficam na fila");
  const muitos = await linhas(`Nome = N'Carga ${T}' AND Situacao = N'PENDENTE'`, 200), t0 = Date.now();
  const r200 = await lote(tok.geral(), muitos), ms200 = Date.now() - t0;
  ok(r200.body.descartados === 200 && r200.body.ficaram === 0 && ms200 < 5000, `200 de uma vez (${ms200} ms)`, r200);
  const descart = (await chamarRota("PreCadastros/index.js", { token: tok.geral(), query: { caixa: "descartados", porPagina: "300" } })).body;
  // DecididoEm guarda só até o segundo: quem foi descartado no mesmo segundo sai pelo número, o maior primeiro (por isso o primeiro da lista não é, sempre, o último descartado)
  const dela = descart.itens.find((p) => p.preCadastroId === daVn.id), doLote = descart.itens.find((p) => muitos.some((m) => m.id === p.preCadastroId));
  ok(descart.total >= 201 && [[dela, "Lia Local"], [doLote, "Rute Geral"]].every(([p, quem]) => p && p.motivoDescarte === "Cadastro falso" && p.descartadoPor === `${quem} ${T}`), "ficam nos Descartados, com o motivo e quem descartou", [dela, doLote]);
  const ordem = (p) => [new Date(p.decididoEm).getTime(), p.preCadastroId];
  ok(descart.itens.every((p, i) => { if (!i) return true; const [a, b] = [ordem(descart.itens[i - 1]), ordem(p)]; return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]); }), "os mais novos primeiro; no mesmo segundo, o número maior", descart.itens.slice(0, 3).map(ordem));
  const trilha = await q("SELECT RegistroId, Acao, UsuarioId, DadosAntes, DadosDepois, HashRegistro FROM AuditLog WHERE Tabela = N'PreCadastros' ORDER BY AuditId");
  const { sha256 } = require("../../api/shared/auditoria");
  let anterior = "", cadeia = true;
  for (const a of trilha) {
    if (sha256(JSON.stringify({ tabela: "PreCadastros", registroId: a.RegistroId, acao: a.Acao, usuarioId: a.UsuarioId, dadosAntes: a.DadosAntes, dadosDepois: a.DadosDepois }) + anterior) !== a.HashRegistro) cadeia = false;
    anterior = a.HashRegistro || "";
  }
  ok(cadeia && trilha.filter((a) => a.Acao === "Descartou pré-cadastro" && a.UsuarioId === GERAL && muitos.some((m) => m.id === Number(a.RegistroId))).length === 200, "uma linha na trilha para cada um, e a cadeia confere", trilha.length);
  const disputa = await linhas(`Cpf = '${cpfDe(338000010)}'`);
  const corrida = await disparar([{ aceitar: disputa[0] }, { descartar: disputa }]);
  const fim = await um("SELECT Situacao AS s, MembroIdResultado AS m FROM PreCadastros WHERE PreCadastroId = @id", { id: disputa[0].id });
  ok(corrida.filter((r) => r.status === 200 && r.body.sucesso).length === 1 && corrida.filter((r) => r.status === 409).length === 1 && (fim.s === "ACEITO") === (fim.m !== null), "aceitar e descartar o mesmo, ao mesmo tempo: só um vale, e o outro recebe o aviso", [corrida, fim]);

  L.fim("e2e-338 (o cadastro pelo site antes de abrir)");
}

// um processo por pedido, todos no mesmo instante (cada um com a sua conexão ao banco)
function disparar(pedidos) {
  const t0 = Date.now() + 5000 + pedidos.length * 700;
  return Promise.all(pedidos.map((p) => new Promise((pronto) => {
    const f = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...p, t0, vn, versao })], { env: process.env });
    let s = ""; f.stdout.on("data", (d) => { s += d; });
    f.on("exit", () => { const m = /@@(.*)@@/.exec(s); pronto(m ? JSON.parse(m[1]) : { status: 0, erro: s.slice(-300) }); });
  })));
}
async function filho() {
  const p = JSON.parse(process.argv[3]);
  vn = p.vn; versao = p.versao;
  await q("SELECT 1 AS um");
  const b = bilhete(), corpo = p.n ? { ...pessoa(p.n), bilhete: b.texto, conta: contar(b) } : null;
  await new Promise((r) => setTimeout(r, Math.max(0, p.t0 - Date.now())));
  const daFila = (id, acao, c) => chamarRota("PreCadastros/index.js", { metodo: "POST", token: tok.geral(), binding: { id: String(id), acao }, corpo: c });
  const r = p.n ? await noSite("POST", corpo) : p.aceitar ? await daFila(p.aceitar.id, "aceitar", { versao: p.aceitar.versao }) : await daFila("varios", "descartar", { itens: p.descartar, motivo: "Cadastro falso" });
  process.stdout.write(`@@${JSON.stringify({ status: r.status, body: r.body })}@@\n`);
  L.shimEncerrar();
}
(process.argv[2] === "filho" ? filho() : principal()).catch((e) => { console.error("ERRO no roteiro:", e && e.stack ? e.stack : e); L.shimEncerrar(); process.exit(1); });
