// e2e-370-fila-congregacao-fechada.js — quem espera na Fila de cadastros quando a congregação fecha (#370), contra o SQL Server de verdade. Só dados de mentira.
// Prova: ao fechar, quem está na Fila dela passa para a que recebe (o resolvido fica onde estava) e a tela diz quantos são; o cadastro que ainda está numa
// congregação fechada não entra, com o recado, e a Geral escolhe outra; a importação com a prévia antiga deixa de fora quem é da que fechou; não se dá nem se
// renova acesso de cargo em congregação fechada; no fechamento, a sessão de quem só tem cargo ou delegação vencidos fica; quem entra enquanto ela fecha entra
// com o que alcança depois; e tudo isso ao mesmo tempo, sem erro, sem trava cruzada e sem ninguém na que fechou.
// `BASE=<cenario> bash rodar.sh roteiro e2e-370-fila-congregacao-fechada.js` (SO=1,2...: só essas partes).
process.env.AUTH_SECRET = "segredo-da-fila-congregacao-fechada-" + "x".repeat(24);
const crypto = require("crypto");
const { spawn } = require("child_process");
const L = require("./lib");
const { path, q, um, escalar, ok } = L;
const { chamarRota } = require("./lib-afm");
const A = (m) => require(path.join(L.API, "shared", m));

const T = "E2E370", SENHA = "Senha-Da-Fila-370", GERAL = 937000;
const RECADO = "A congregação deste cadastro fechou, e ele não entrou. Escolha outra congregação.";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const visaoGeral = () => ({ membroId: GERAL, sid: crypto.randomUUID(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "pessoas"] });
function cpfDe(n) {
  const b = String(n).padStart(9, "0");
  const dv = (s) => { let t = 0; for (let i = 0; i < s.length; i++) t += Number(s[i]) * (s.length + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  const d = dv(b); return b + d + dv(b + d);
}
// o nome inteiro em letras: dois cadastros não podem repetir o nome completo
const letras = (n) => String(n).split("").map((d) => "ABCDEFGHIJ"[Number(d)]).join("");
const dados = (n, c) => ({ nome: `Pessoa ${letras(n)} Exemplo`, cpf: cpfDe(370000000 + n), email: `p${n}@e2e370.example.org`, telefone: null, dataNascimento: new Date(Date.UTC(1950, 0, 1) + n * 864e5).toISOString().slice(0, 10), sexo: "F", estadoCivil: "SOLTEIRO",
  congregacaoId: c });
const doSite = (pool, n, c) => A("preCadastroDb").inserirDoSite(pool, dados(n, c), { envioId: crypto.randomBytes(16).toString("hex"), consentimento: { versao: "x", base: "CONSENTIMENTO" },
  porConexaoHora: 9999, porConexaoDia: 9999, totalHora: 9999, tetoDia: 9999 });
const fechar = async (pool, x, y, em) => { const r = await A("estruturaMudancasDb").marcarFechamento(pool, visaoGeral(), String(x), { recebeId: y, em, senha: SENHA }, L.hojeBr()); return r.erro ? { status: r.erro.status, body: r.erro.body } : r; };
const entrar = async (pool, m) => { const r = await A("entradaPessoa").aposSenha(pool, { headers: {} }, { membroId: m, nome: "x" }); return L.auth.getSessao(r.body.token) || { sid: null }; };
const daFila = (acao, id, corpo, token) => chamarRota("PreCadastros/index.js", { metodo: acao ? "POST" : "GET", token, binding: { acao, id: String(id) }, corpo });
const darAcesso = (m, papel, c, extra = {}) => chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(GERAL, ["permissoes"]), binding: {},
  corpo: { membroId: m, papelId: papel, escopoTipo: "CONGREGACAO", escopoId: c, ...extra } });

// ---------- os processos filhos: cada um com a conexão dele ----------
const ATOS = {
  fechar: async (p, { x, y, segura }) => {
    // `segura`: o fechamento demora a confirmar, depois de derrubar as sessões
    if (segura) { const auth = L.auth, de = auth.revogarSessoesDosMembros; auth.revogarSessoesDosMembros = async (...a) => { const r = await de(...a); await dorme(segura); return r; }; }
    return (await fechar(p, x, y, L.hojeBr())).status;
  },
  site: async (p, { n, c }) => { const r = await doSite(p, n, c); return r.congregacaoInvalida ? "INVALIDA" : r.id; },
  aceitar: async (_p, { id }) => { const r = await daFila("aceitar", id, {}, L.GERAL(GERAL, ["pessoas"])); return [r.status, r.body.situacao || r.body.mensagem]; },
  descartar: async (p, { ids }) => {   // "descartar vários": trava vários cadastros da mesma Fila
    const pdb = A("preCadastroDb"), itens = [];
    for (const i of ids) itens.push({ id: i, versao: (await pdb.lerPreCadastro(() => p.request(), i)).Versao });
    const r = await pdb.descartarVarios(p, { membroId: GERAL, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }, { itens, por: GERAL, motivo: "Cadastro falso" });
    return r.sucesso ? ["descartados", r.descartados] : r.mensagem;
  },
  completar: async (_p, { id, c }) => { const r = await daFila("completar", id, { campos: { congregacaoId: c } }, L.GERAL(GERAL, ["pessoas"])); return [r.status, r.body.situacao || r.body.mensagem]; },
  acesso: async (_p, { m, papel, c }) => { const r = await darAcesso(m, papel, c); return [r.status, r.body.mensagem]; },
  entrar: async (p, { m, demora }) => {
    // `demora`: a entrada leu o cargo e demora a abrir a sessão
    if (demora) { const de = L.auth.criarSessao; let ja = false; L.auth.criarSessao = async (...a) => { if (!ja) { ja = true; await dorme(demora); } return de(...a); }; }
    const s = await entrar(p, m); return { sid: s.sid, escopo: s.escopoCongregacoes };
  }
};
async function filho() {
  const s = JSON.parse(process.argv[3]);
  const p = await L.obterPool(); await q("SELECT 1 AS x");
  for (const m of ["estruturaMudancasDb", "preCadastroDb", "entradaPessoa"]) A(m);
  require(path.join(L.API, "GestaoLideranca/index.js")); require(path.join(L.API, "PreCadastros/index.js"));
  const falta = s.t0 - Date.now(); if (falta > 0) await dorme(falta);
  let saida; const ini = Date.now();
  try { saida = { r: await ATOS[s.ato](p, s.a) }; } catch (e) { saida = { erro: `${e.number || e.code || ""} ${e.message}`.slice(0, 260) }; }
  process.stdout.write("@@" + JSON.stringify({ ato: s.ato, ms: Date.now() - ini, ...saida }) + "\n");
  L.shimEncerrar();
}
function disparar(specs) {
  const t0 = Date.now() + 5000 + specs.length * 700;
  return Promise.all(specs.map((s) => new Promise((fim) => {
    const f = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...s, t0: t0 + (s.depois || 0) })], { env: process.env });
    let o = ""; f.stdout.on("data", (d) => { o += d; }); f.stderr.on("data", (d) => { o += d; });
    f.on("exit", () => { const l = o.split("\n").find((x) => x.startsWith("@@")); fim(l ? JSON.parse(l.slice(2)) : { ato: s.ato, erro: "sem saída " + o.slice(0, 300) }); });
  })));
}

async function principal() {
  const p = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  console.log("RCSI:", await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE database_id = DB_ID()"));
  const so = process.env.SO ? process.env.SO.split(",") : null;
  // cada parte com as congregações dela: o erro de uma não esconde as outras
  const parte = async (k, titulo, fazer) => {
    if (so && !so.includes(k)) return;
    console.log(`== ${k}. ${titulo} ==`);
    await fazer().catch((e) => ok(false, `a parte ${k} vai até o fim`, String((e && e.message) || e).slice(0, 300)));
  };
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const dia = (n) => new Date(Date.parse(hoje + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  let numero = Math.max(900, Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes"))), seq = GERAL;
  const area = await escalar("INSERT INTO Areas (Nome, Ativa, Numero) OUTPUT INSERTED.AreaId VALUES (@n, 1, 981)", { n: `Área Um ${T}` });
  const area2 = await escalar("INSERT INTO Areas (Nome, Ativa, Numero) OUTPUT INSERTED.AreaId VALUES (@n, 1, 982)", { n: `Área Dois ${T}` });
  const nova = async (nome, a = area) => {
    const id = await escalar("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) OUTPUT INSERTED.CongregacaoId VALUES (@n, 1, @a, @k)", { n: `${nome} ${T}`, a, k: ++numero });
    await q("INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c, @a, '2026-01-01'); INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde) VALUES (@c, @k, '2020-01-01')", { c: id, a, k: numero });
    return id;
  };
  const pessoa = async (nome, c) => { const id = ++seq; await q("INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, DataNascimento, DataAdmissao) VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, '1980-01-01', '2010-01-01')", { id, n: `${nome} ${T} ${id}`, c }); return id; };
  const gente = (c) => escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c AND Status = 'ATIVO'", { c });
  const pre = (id) => um("SELECT CongregacaoId, Situacao, Pendencias, MembroIdResultado FROM PreCadastros WHERE PreCadastroId = @i", { i: id });
  const naFila = (c) => escalar("SELECT COUNT(*) FROM PreCadastros WHERE CongregacaoId = @c AND Situacao IN (N'PENDENTE', N'CORRECAO')", { c });
  const nomeDe = (c) => escalar("SELECT Nome FROM Congregacoes WHERE CongregacaoId = @c", { c });
  let cad = 0;
  const cadastro = async (c) => { const r = await doSite(p, ++cad, c); await A("preCadastroDb").processar(p, r.id); return r.id; };
  // o cadastro de uma que fechou antes desta regra: ficou nela
  const fecharSemMudar = (c) => q("UPDATE Congregacoes SET Ativa = 0, FechadaEm = @h, JuntadaAId = @z WHERE CongregacaoId = @c", { c, h: dia(-10), z: Z });
  const geral = L.GERAL(GERAL, ["pessoas"]);
  const Z = await nova("Sede de Teste", area2);
  await q("INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, DataNascimento) VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, '1970-01-01')", { id: GERAL, n: `Secretaria Geral ${T}`, c: Z });
  await A("senhaPessoa").gravarSenha(p, GERAL, SENHA);
  await L.importacaoConcluida();
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nivel = 'CONGREGACAO' ORDER BY PapelId");

  await parte("1", "ao fechar, a Fila passa para a que recebe", async () => {
    const x = await nova("Fila"), y = await nova("Recebe");
    const a = await cadastro(x), b = await cadastro(x), entrou = await cadastro(x), falso = await cadastro(x), outro = await cadastro(Z);
    ok((await daFila("aceitar", entrou, {}, geral)).body.situacao === "ACEITO", "com a congregação aberta, o aceite entra como sempre");
    await daFila("descartar", falso, { motivo: "Cadastro falso" }, geral);
    await q("UPDATE PreCadastros SET Situacao = N'CORRECAO', Pendencias = N'CPF_REPETIDO', MembroIdRepetido = @g WHERE PreCadastroId = @i", { i: b, g: GERAL });
    const form = await chamarRota("EstruturaIgrejas/index.js", { metodo: "GET", token: L.GERAL(GERAL, ["estrutura"]), binding: { acao: "juntar", id: String(x) } });
    ok(form.status === 200 && form.body.fatos.cadastros === 2, "a tela diz quantos estão na Fila: só os que ainda esperam", form.body && form.body.fatos);
    const f = await fechar(p, x, y, hoje);
    ok(f.status === 201 && f.body.aplicada, "fechou", f.body);
    const [pa, pb, pe, pf, po] = [await pre(a), await pre(b), await pre(entrou), await pre(falso), await pre(outro)];
    ok(pa.CongregacaoId === y && pa.Situacao === "PENDENTE" && pa.Pendencias === "VEIO_DO_SITE", "quem espera passou, com a mesma pendência", pa);
    ok(pb.CongregacaoId === y && pb.Situacao === "CORRECAO" && pb.Pendencias === "CPF_REPETIDO", "quem está em correção também", pb);
    ok(pe.CongregacaoId === x && pf.CongregacaoId === x, "o aceito e o descartado ficam com o nome de antes", [pe, pf]);
    ok(po.CongregacaoId === Z, "o de outra congregação não muda");
    const trilha = JSON.parse(await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Acao = N'CONGREGACAO_FECHADA' AND RegistroId = @x ORDER BY 1 DESC", { x }) || "{}");
    ok(trilha.cadastros === 2 && JSON.stringify((trilha.cadastrosDaFila || []).sort((m, n) => m - n)) === JSON.stringify([a, b]), "a trilha do fechamento diz quais passaram", trilha);
    const daY = L.LIDER(GERAL, ["pessoas"], [await nomeDe(y)]);
    const ac = await daFila("aceitar", a, {}, daY);
    ok(ac.body.situacao === "ACEITO" && await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: ac.body.matricula || 0 }) === y, "a secretaria da que recebeu aceita, e a pessoa nasce nela", ac.body);
    const [x2, y2] = [await nova("Marcada"), await nova("Recebe Marcada")], m = await cadastro(x2);
    await fechar(p, x2, y2, dia(3));
    ok((await pre(m)).CongregacaoId === x2, "o fechamento marcado para outro dia ainda não mexe na Fila");
    await q("UPDATE EstruturaMudancas SET Em = @h WHERE CongregacaoId = @x AND AplicadaEm IS NULL", { h: hoje, x: x2 });
    const rot = await A("estruturaMudancasDb").aplicarMudancas(p, hoje);
    ok(rot.fechadas === 1 && rot.falhas === 0 && (await pre(m)).CongregacaoId === y2, "no dia, a rotina passa a Fila também", rot);
    const vazia = await nova("Sem Fila");
    ok((await fechar(p, vazia, y2, hoje)).status === 201, "sem ninguém na Fila, fecha como sempre");
  });

  await parte("2", "o cadastro que ficou numa congregação fechada", async () => {
    const x = await nova("Fechada Antes"), y = await nova("Aberta"), id = await cadastro(x), outro = await cadastro(x), volta = await cadastro(x);
    await fecharSemMudar(x);
    const v = await daFila(undefined, id, undefined, geral);
    ok(JSON.stringify((v.body.preCadastro.pendencias || []).map((k) => k.codigo)) === JSON.stringify(["CONGREGACAO_FECHADA"]), "a Fila já mostra que a congregação fechou", v.body.preCadastro.pendencias);
    const r = await daFila("aceitar", id, {}, geral);
    ok(r.status === 200 && r.body.sucesso === false && r.body.mensagem === RECADO, "o aceite é recusado, com o recado", [r.status, r.body.mensagem]);
    ok(await gente(x) === 0 && (await pre(id)).Situacao === "PENDENTE", "ninguém nasce na congregação fechada, e o cadastro continua na Fila");
    const s = await daFila("completar", id, { campos: {} }, geral);
    ok(s.body.situacao !== "ACEITO" && await gente(x) === 0, "completar sem trocar a congregação também não entra", s.body);
    const local = await daFila("completar", id, { campos: { congregacaoId: y } }, L.LIDER(GERAL, ["pessoas"], [await nomeDe(x)]));
    ok(local.status === 403, "só a Geral troca a congregação", [local.status, local.body]);
    const fechada2 = await nova("Outra Fechada"); await fecharSemMudar(fechada2);
    const e = await daFila("completar", id, { campos: { congregacaoId: fechada2 } }, geral);
    ok(e.body.sucesso === false && e.body.mensagem === "Congregação inválida.", "trocar por outra que também fechou: recusado", e.body);
    const quebras = [];
    for (const lixo of L.LIXO) { const z = await daFila("completar", outro, { campos: { congregacaoId: lixo } }, geral); if (z.status >= 500) quebras.push([lixo, z.status]); }
    ok(!quebras.length && await gente(x) === 0, "lixo na congregação: nenhum 500 e ninguém entra", quebras);
    const c = await daFila("completar", id, { campos: { congregacaoId: y } }, geral);
    ok(c.body.situacao === "ACEITO" && await gente(y) === 1 && await gente(x) === 0, "a Geral escolhe outra, e a pessoa nasce nela", c.body);
    await q("UPDATE Congregacoes SET Ativa = 1, FechadaEm = NULL, JuntadaAId = NULL WHERE CongregacaoId = @x", { x });
    const w = await daFila(undefined, volta, undefined, geral);
    ok(!(w.body.preCadastro.pendencias || []).some((k) => k.codigo === "CONGREGACAO_FECHADA") && (await daFila("aceitar", volta, {}, geral)).body.situacao === "ACEITO" && await gente(x) === 1,
      "a congregação reaberta volta a receber");
  });

  await parte("3", "a importação com a prévia antiga", async () => {
    const x = await nova("Previa"), y = await nova("Recebe Previa"), base = 993000;
    const previa = async (linhas) => {
      await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
      const r = await A("importacaoMembrosDb").criarPrevia(p, { membroId: GERAL }, { nomeArquivo: "e2e370.csv", texto: ["MATRÍCULA;NOME;IGREJA", ...linhas].join("\r\n") });
      return r.importacaoId;
    };
    const id = await previa([`${base + 1};Ana Previa Exemplo;IEADESPA - Previa ${T}`, `${base + 2};Beto Previa Exemplo;IEADESPA - Recebe Previa ${T}`]);
    ok((await fechar(p, x, y, hoje)).status === 201, "fecha com a prévia aberta");
    const conf = await A("importacaoMembrosDb").confirmar(p, { membroId: GERAL }, id);
    ok(conf.sucesso && conf.restantes === 1, "a confirmação já deixa de fora quem é da que fechou", conf);
    const lote = await A("importacaoMembrosDb").importarLote(p, { membroId: GERAL }, id);
    ok(lote.sucesso && lote.importadas === 1 && lote.concluida, "a outra linha entra", lote);
    const fora = await um("SELECT Estado, Problemas FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id AND Nome = N'Ana Previa Exemplo'", { id });
    ok(fora && fora.Estado === "FORA" && fora.Problemas === "CONGREGACAO_INATIVA" && await gente(x) === 0, "ninguém entra na fechada, e a lista diz o motivo", fora);
    const x2 = await nova("Previa Toda"), id2 = await previa([`${base + 3};Caio Previa Exemplo;IEADESPA - Previa Toda ${T}`]);
    await fechar(p, x2, y, hoje);
    const nada = await A("importacaoMembrosDb").confirmar(p, { membroId: GERAL }, id2);
    ok(nada.sucesso === false && nada.status === 409 && await escalar("SELECT Situacao FROM ImportacoesMembros WHERE ImportacaoId = @id", { id: id2 }) === "PREVIA", "se todos são da que fechou, a importação não se confirma", nada);
    await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
    await L.importacaoConcluida();
  });

  await parte("4", "o acesso de cargo", async () => {
    const x = await nova("Sem Acesso"), y = await nova("Com Acesso"), novo = await pessoa("Novo", y), antigo = await pessoa("Antigo", y), muda = await pessoa("Muda", y);
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (@m, @p, 'CONGREGACAO', @c, @a)", { m: antigo, p: papel, c: x, a: dia(-5) });
    await fecharSemMudar(x);
    const linha = (m) => um("SELECT EscopoId, CONVERT(char(10), AtivoAte, 23) AS Ate FROM Lideranca WHERE MembroId = @m", { m });
    const a = await darAcesso(novo, papel, x);
    ok(a.body.sucesso === false && /fechou/.test(a.body.mensagem) && !(await linha(novo)), "o acesso novo na fechada é recusado", a.body);
    const b = await darAcesso(antigo, papel, x, { ativoAte: dia(60) });
    ok(b.body.sucesso === false && /fechou/.test(b.body.mensagem) && (await linha(antigo)).Ate === dia(-5), "renovar o que acabou com ela também", [b.body, await linha(antigo)]);
    ok((await darAcesso(muda, papel, y)).body.sucesso === true && (await darAcesso(muda, papel, x)).body.sucesso === false && (await linha(muda)).EscopoId === y, "trocar para a fechada é recusado, e o acesso de antes fica");
    ok((await darAcesso(antigo, papel, y, { ativoAte: dia(60) })).body.sucesso === true && (await linha(antigo)).EscopoId === y, "na aberta, como sempre");
    const lote = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(GERAL, ["permissoes"]), binding: { membroId: "lote" },
      corpo: { membroIds: [novo], papelId: papel, escopoTipo: "CONGREGACAO", escopoId: x } });
    ok(!(await linha(novo)), "em lote também não", lote.body);
  });

  await parte("5", "as sessões no fechamento", async () => {
    const x = await nova("Sessoes"), y = await nova("Recebe Sessoes"), g = {}, antes = {};
    const lid = async (k, tipo, id, ate = null) => { g[k] = await pessoa(k, Z); await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (@m, @p, @t, @e, @a)", { m: g[k], p: papel, t: tipo, e: id, a: ate }); };
    const cargo = (nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = @n", { n: nome });
    const man = async (k, c, ini, fim) => {
      g[k] = await pessoa(k, Z);
      const id = await escalar("INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) OUTPUT INSERTED.MandatoId VALUES (@c, 1, N'CONGREGACAO', @e, @m, @i, @f)", { c, e: x, m: g[k], i: ini, f: fim });
      await q("INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo) VALUES (@m, @a, @c, SYSUTCDATETIME(), N'PESSOA', N'Termo de mentira', REPLICATE('a', 64))", { m: id, a: ano, c: `F37${id}` });
    };
    await lid("lider", "CONGREGACAO", x); await lid("liderAteHoje", "CONGREGACAO", x, hoje); await lid("pastorDaArea", "AREA", area); await lid("deOutra", "CONGREGACAO", Z);
    await lid("venceuOntem", "CONGREGACAO", x, dia(-1)); await lid("exPastorDaArea", "AREA", area, dia(-200));
    await man("dirigente", await cargo("Dirigente"), `${ano}-01-01`, `${ano}-12-31`);
    await man("exSecretario", await cargo("Secretário"), `${ano - 2}-01-01`, `${ano - 2}-12-31`);
    const lidX = await escalar("SELECT LiderancaId FROM Lideranca WHERE MembroId = @m", { m: g.lider });
    for (const [k, i, f] of [["delegado", -1, 30], ["delegadoVencido", -60, -30]]) {
      await lid(k, "CONGREGACAO", Z);
      await q("INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim) VALUES (@l, @a, @b, @i, @f)", { l: lidX, a: g.lider, b: g[k], i: dia(i), f: dia(f) });
    }
    const nomeX = await nomeDe(x);
    for (const [k, m] of Object.entries(g)) { const s = await entrar(p, m); antes[k] = { sid: s.sid, leva: JSON.stringify(s).includes(nomeX) }; }
    ok((await fechar(p, x, y, hoje)).status === 201, "fechou");
    for (const k of Object.keys(g)) {
      const caiu = !!(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: antes[k].sid }));
      ok(caiu === antes[k].leva && caiu === ["lider", "liderAteHoje", "pastorDaArea", "dirigente", "delegado"].includes(k), `${k}: ${caiu ? "entra de novo" : "continua trabalhando"}`, antes[k]);
    }
  });

  await parte("6", "entrar enquanto a congregação fecha", async () => {
    const sobrou = async (r, nomeX) => r.r && JSON.stringify(r.r.escopo).includes(nomeX) && !(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: r.r.sid }));
    for (const [rotulo, segura, demora, depois] of [["o fechamento demora a confirmar", 4000, 0, 2500], ["a entrada demora a abrir a sessão", 0, 6000, -500]]) {
      const x = await nova(`Entrada ${rotulo.length}`), y = await nova(`Recebe Entrada ${rotulo.length}`), m = await pessoa("Entra", Z), livre = await pessoa("Livre", Z);
      await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @x), (@l, @p, 'CONGREGACAO', @z)", { m, l: livre, p: papel, x, z: Z });
      const r = await disparar([{ ato: "fechar", a: { x, y, segura } }, { ato: "entrar", a: { m, demora }, depois }, { ato: "entrar", a: { m: livre, demora }, depois }]);
      ok(r[0].r === 201 && !r.some((k) => k.erro), `${rotulo}: fecha e entra, sem erro`, r);
      ok(!(await sobrou(r[1], await nomeDe(x))), `${rotulo}: quem entra fica com o que alcança agora`, r[1]);
      ok(r[2].r && JSON.stringify(r[2].r.escopo).includes("Sede de Teste") && !(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: r[2].r.sid })),
        `${rotulo}: quem é de outra congregação entra como sempre`, r[2]);
    }
  });

  await parte("7", "tudo ao mesmo tempo", async () => {
    for (let volta = 0; volta < Number(process.env.VOLTAS || 5); volta++) {
      const x = await nova(`Corrida ${volta}`), y = await nova(`Recebe Corrida ${volta}`), m = await pessoa("Acesso", y), ja = await pessoa("Ja Tem", y);
      await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @x)", { m: ja, p: papel, x });
      for (let i = 0; i < 20; i++) await pessoa("Gente", x);
      const a = await cadastro(x), b = await cadastro(x), c = await cadastro(Z), d = await cadastro(x), falsos = [];
      for (let i = 0; i < 12; i++) falsos.push((await doSite(p, ++cad, x)).id);
      const r = await disparar([{ ato: "fechar", a: { x, y }, depois: volta * 25 }, { ato: "aceitar", a: { id: a }, depois: 20 }, { ato: "aceitar", a: { id: b }, depois: 60 },
        { ato: "completar", a: { id: c, c: x }, depois: 40 }, { ato: "completar", a: { id: d, c: Z }, depois: 50 }, { ato: "site", a: { n: 800 + volta * 10, c: x }, depois: 30 }, { ato: "site", a: { n: 801 + volta * 10, c: x }, depois: 90 },
        { ato: "acesso", a: { m, papel, c: x }, depois: 45 }, { ato: "acesso", a: { m: ja, papel, c: x }, depois: 55 }, { ato: "entrar", a: { m: ja }, depois: 35 },
        { ato: "descartar", a: { ids: falsos }, depois: volta * 20 }]);
      ok(!r.some((k) => k.erro) && r[0].r === 201 && r.every((k) => !Array.isArray(k.r) || k.r[0] < 500), `volta ${volta}: sem erro nem trava cruzada`, r);
      const fica = { gente: await gente(x), fila: await naFila(x), acesso: await escalar("SELECT COUNT(*) FROM Lideranca WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @x AND (AtivoAte IS NULL OR AtivoAte >= @h)", { x, h: hoje }) };
      ok(!fica.gente && !fica.fila && !fica.acesso, `volta ${volta}: ninguém na que fechou, nem no rol, nem na Fila, nem com acesso`, { fica, r });
      const e = r[9].r;
      ok(!e || !JSON.stringify(e.escopo).includes(`Corrida ${volta} ${T}"`) || !!(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: e.sid })), `volta ${volta}: a sessão de quem entrou no meio não leva a que fechou`, r[9]);
      console.log("   ", JSON.stringify(r.map((k) => [k.ato, k.r && k.r.sid ? "ok" : k.r || k.erro, k.ms])));
    }
  });
  ok(await escalar("SELECT @@TRANCOUNT") === 0, "nenhuma transação ficou aberta");
  L.fim("e2e-370 (a Fila de cadastros e a congregação que fecha)");
}
(process.argv[2] === "filho" ? filho() : principal()).catch((e) => { console.error("ERRO", e); L.shimEncerrar(); process.exitCode = 1; });
