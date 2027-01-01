// e2e-370-fila-congregacao-fechada.js — quem espera na Fila de cadastros quando a congregação fecha (#370), contra o SQL Server de verdade. Só dados de mentira.
// Prova: ao fechar, quem está na Fila dela passa para a que recebe (o resolvido fica onde estava) e a tela diz quantos são; o cadastro que ainda está numa
// congregação fechada não entra, com o recado, e a Geral escolhe outra; a importação com a prévia antiga deixa de fora quem é da que fechou; não se dá nem se
// renova acesso de cargo em congregação fechada; no fechamento, a sessão de quem só tem cargo ou delegação vencidos fica; quem entra enquanto ela fecha entra
// com o que alcança depois, sem esperar o fechamento; e tudo isso ao mesmo tempo, sem erro, sem trava cruzada e sem ninguém na que fechou. A volta ao rol
// (#78) e o cadastro direto também não põem ninguém na que fechou; e fechar, reabrir, abrir nova e mudar de área no mesmo instante não se cruzam.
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

const RECADO_DIRETO = "Esta congregação fechou. Escolha outra.";
const voltaDe = (id, corpo = { filhos: [] }, token = L.GERAL(GERAL, ["pessoas"])) => chamarRota("PreCadastros/index.js", { metodo: "POST", token, binding: { acao: "volta", id: String(id) }, corpo });
const direto = (corpo, token = L.GERAL(GERAL, ["pessoas"])) => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token, binding: {}, corpo });
const novoDireto = (n, c) => direto({ gerarMatricula: true, nome: `Direta ${letras(n)} Exemplo`, congregacaoId: c, dataNascimento: "1985-02-03", sexo: "F", estadoCivil: "SOLTEIRO", status: "ATIVO" });

// ---------- os processos filhos: cada um com a conexão dele ----------
const ATOS = {
  volta: async (_p, { id, c }) => { const r = await voltaDe(id, { filhos: [], ...(c ? { congregacaoId: c } : {}) }); return [r.status, r.body.sucesso ? "VOLTOU" : r.body.mensagem]; },
  direto: async (_p, { n, c }) => { const r = await novoDireto(n, c); return [r.status, r.body.sucesso ? "CADASTROU" : r.body.mensagem]; },
  reabrir: async (p, { x, area, bairro }) => { const r = await A("estruturaReabrirDb").reabrir(p, visaoGeral(), String(x), { areaId: area, em: L.hojeBr(), endereco: "Rua de Teste, 1", bairroId: bairro, motivo: "Voltou", senha: SENHA }, L.hojeBr()); return r.erro ? [r.erro.status, r.erro.body.mensagem] : [r.status]; },
  nova: async (p, { n, area, bairro }) => { const r = await A("estruturaIgrejasDb").criarCongregacao(p, visaoGeral(), { nome: `Nova ${letras(n)} ${T}`, areaId: area, abertaEm: L.hojeBr(), bairroId: bairro, senha: SENHA }, L.hojeBr()); return r.erro ? [r.erro.status, r.erro.body.mensagem] : [r.status]; },
  mudar: async (p, { x, area }) => { const r = await A("estruturaMudancasDb").marcarMudanca(p, visaoGeral(), String(x), { areaId: area, desde: L.hojeBr(), motivo: "Mudança de teste", senha: SENHA }, L.hojeBr()); return r.erro ? [r.erro.status, r.erro.body.mensagem] : [r.status]; },
  // várias pessoas, uma depois da outra, pela porta de verdade (a matrícula e a senha certa)
  turma: async (_p, { ms }) => {
    const saidas = [];
    for (const m of ms) {
      const ini = Date.now();
      const r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: String(m), senha: SENHA }, headers: { "x-forwarded-for": `10.1.${m % 250}.${Math.floor(Math.random() * 250)}` } });
      const s = r.body && r.body.token ? L.auth.getSessao(r.body.token) : null;
      saidas.push({ m, ms: Date.now() - ini, sid: s && s.sid, escopo: s && s.escopoCongregacoes, recusa: s ? undefined : [r.status, r.body && r.body.mensagem] });
    }
    return saidas;
  },
  fechar: async (p, { x, y, segura }) => {
    // `segura`: o fechamento demora a confirmar
    if (segura) { const auth = L.auth, de = auth.revogarSessoesDosMembros; let ja = false; auth.revogarSessoesDosMembros = async (...a) => { const r = await de(...a); if (!ja) { ja = true; await dorme(segura); } return r; }; }
    return (await fechar(p, x, y, L.hojeBr())).status;
  },
  site: async (p, { n, c }) => { const r = await doSite(p, n, c); return r.congregacaoInvalida ? "INVALIDA" : r.id; },
  aceitar: async (_p, { id }) => { const r = await daFila("aceitar", id, {}, L.GERAL(GERAL, ["pessoas"])); return [r.status, r.body.situacao || r.body.mensagem]; },
  descartar: async (p, { ids }) => {   // "descartar vários": trava vários cadastros da mesma Fila
    const pdb = A("preCadastroDb"), itens = [];
    for (const i of ids) itens.push({ id: i, versao: (await pdb.lerPreCadastro(() => p.request(), i)).Versao });
    const r = await pdb.descartarVarios(p, { membroId: GERAL, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }, { itens, por: GERAL, motivo: "Cadastro falso" });
    return r.sucesso ? `${r.descartados} descartados` : r.mensagem;
  },
  completar: async (_p, { id, c }) => { const r = await daFila("completar", id, { campos: { congregacaoId: c } }, L.GERAL(GERAL, ["pessoas"])); return [r.status, r.body.situacao || r.body.mensagem]; },
  acesso: async (_p, { m, papel, c }) => { const r = await darAcesso(m, papel, c); return [r.status, r.body.mensagem]; },
  entrar: async (p, { m, demora }) => {
    // `demora`: a entrada demora
    if (demora) { const de = L.auth.criarSessao; let ja = false; L.auth.criarSessao = async (...a) => { if (!ja) { ja = true; await dorme(demora); } return de(...a); }; }
    const s = await entrar(p, m); return { sid: s.sid, escopo: s.escopoCongregacoes };
  }
};
async function filho() {
  const s = JSON.parse(process.argv[3]);
  const p = await L.obterPool(); await q("SELECT 1 AS x");
  for (const m of ["estruturaMudancasDb", "estruturaReabrirDb", "estruturaIgrejasDb", "preCadastroDb", "entradaPessoa"]) A(m);
  for (const r of ["GestaoLideranca", "PreCadastros", "GestaoPessoas", "AuthEntrar"]) require(path.join(L.API, r, "index.js"));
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
  // a saída do rol (#78): a base guardada pode ser de antes dela
  if (await escalar("SELECT CASE WHEN OBJECT_ID(N'ApagamentoDoRol') IS NULL THEN 1 ELSE 0 END")) await L.aplicarMigracao(521);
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
  const encerrada = async (sid) => !!(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: sid }));
  const lider = (m, c) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @c)", { m, p: papel, c });

  await parte("8", "a senha certa entra sem esperar o fechamento", async () => {
    const turma = [];
    for (let i = 0; i < 24; i++) { const m = await pessoa("Turma", Z); await A("senhaPessoa").gravarSenha(p, m, SENHA); if (i % 2) await lider(m, Z); turma.push(m); }
    for (const segura of [5000, 18000]) {
      const x = await nova(`Demora ${segura}`), y = await nova(`Recebe Demora ${segura}`), m = await pessoa("Dela", x), rot = `o fechamento leva ${segura / 1000} s`;
      await A("senhaPessoa").gravarSenha(p, m, SENHA); await lider(m, x);
      const r = await disparar([{ ato: "fechar", a: { x, y, segura } }, ...[0, 1, 2, 3, 4, 5].map((i) => ({ ato: "turma", a: { ms: turma.slice(i * 4, i * 4 + 4) }, depois: 1500 })), { ato: "turma", a: { ms: [m] }, depois: 1500 }]);
      const grupo = r.slice(1, 7).flatMap((k) => k.r || []), dela = (r[7].r || [])[0] || {}, tempos = grupo.map((e) => e.ms).sort((a, b) => a - b);
      ok(r[0].r === 201 && r[0].ms >= segura && !r.some((k) => k.erro), `${rot}: fecha, e ninguém dá erro`, r);
      ok(grupo.length === 24 && grupo.every((e) => e.sid), `${rot}: as 24 pessoas entram`, grupo.filter((e) => !e.sid));
      ok(tempos[23] < 3000 && dela.ms < 3000, `${rot}: ninguém espera por ele (a metade em até ${tempos[12]} ms, a pior ${tempos[23]} ms, a da que fecha ${dela.ms} ms)`, tempos);
      let caidas = 0; for (const e of grupo) if (e.sid && await encerrada(e.sid)) caidas++;
      ok(caidas === 0, `${rot}: a sessão de quem nada tem com ele continua`, caidas);
      ok(dela.sid && (await encerrada(dela.sid) || !JSON.stringify(dela.escopo).includes(await nomeDe(x))), `${rot}: a sessão aberta no meio, de quem alcançava a que fechou, não sobra com ela`, dela);
    }
  });

  // alguém que saiu do rol e cujo cadastro novo está na Fila de `c`
  const queVolta = async (nome, c) => {
    const m = await pessoa(nome, c);
    const s = await A("saidaRol").sairDoRol(p, { membroId: m, filhos: [], dia: hoje });
    if (!s.ok) throw new Error(`não saiu: ${s.mensagem}`);
    const id = Number(await escalar(`INSERT INTO PreCadastros (Origem, CongregacaoId, Nome, DataNascimento, Sexo, Email, EstadoCivil, Situacao, Pendencias, MembroIdRepetido) OUTPUT INSERTED.PreCadastroId
      SELECT N'SITE', CongregacaoId, Nome, DataNascimento, N'F', @e, N'VIUVO', N'CORRECAO', N'NOME_REPETIDO', MembroId FROM MembroReferencia WHERE MembroId = @m`, { m, e: `v${m}@e2e370.example.org` }));
    return { m, id };
  };
  const ficha = (m) => um("SELECT m.Status, m.CongregacaoId, c.Ativa FROM MembroReferencia m JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @m", { m });

  await parte("9", "a volta ao rol numa congregação que fechou", async () => {
    const x = await nova("Volta"), y = await nova("Aberta Volta"), w = await nova("Fechada Volta"), v = await queVolta("Volta Uma", x), u = await queVolta("Volta Duas", y);
    await fecharSemMudar(x); await fecharSemMudar(w);
    const ver = await chamarRota("PreCadastros/index.js", { metodo: "GET", token: geral, binding: { acao: "volta", id: String(v.id) } });
    ok(ver.body.volta && ver.body.volta.fechada === true, "a prévia diz que a congregação fechou", ver.body);
    let r = await voltaDe(v.id);
    ok(!r.body.sucesso && r.body.mensagem === RECADO && (await ficha(v.m)).Status === "DESLIGADO" && (await pre(v.id)).Situacao === "CORRECAO", "confirmar sem escolher é recusado, com o recado, e nada muda", r.body);
    r = await voltaDe(v.id, { filhos: [], congregacaoId: w });
    ok(!r.body.sucesso && (await ficha(v.m)).Status === "DESLIGADO", "escolher outra que também fechou, não", r.body);
    const quebras = [];
    for (const lixo of ["x", -1, 0, 1.5, 99999999999, "1; DROP TABLE x", {}, [], true]) { const k = await voltaDe(v.id, { filhos: [], congregacaoId: lixo }); if (k.status >= 500 || k.body.sucesso) quebras.push([lixo, k.status, k.body]); }
    ok(!quebras.length && (await ficha(v.m)).Status === "DESLIGADO", "lixo na congregação: nenhum 500 e ninguém volta", quebras);
    const local = await voltaDe(u.id, { filhos: [], congregacaoId: Z }, L.LIDER(GERAL, ["pessoas"], [await nomeDe(y)]));
    ok(local.status === 403 && (await ficha(u.m)).Status === "DESLIGADO", "só a Geral escolhe outra congregação", [local.status, local.body]);
    r = await voltaDe(v.id, { filhos: [], congregacaoId: y });
    const f = await ficha(v.m), l = await pre(v.id);
    ok(r.body.sucesso && f.Status === "ATIVO" && f.CongregacaoId === y && l.Situacao === "ACEITO" && l.CongregacaoId === y && Number(l.MembroIdResultado) === v.m, "a Geral escolhe outra, e a pessoa volta nela, com a mesma matrícula", { r: r.body, f, l });
    r = await voltaDe(u.id);
    ok(r.body.sucesso && (await ficha(u.m)).CongregacaoId === y, "na congregação aberta, a volta é como sempre", r.body);
    for (let volta = 0; volta < Number(process.env.VOLTAS || 5); volta++) {
      const a = await nova(`Volta Corrida ${volta}`), b = await nova(`Recebe Volta ${volta}`), e = await queVolta("Corre", a), g = await queVolta("Corre Tambem", a), h = await queVolta("Corre Para", Z);
      for (let i = 0; i < 15; i++) await pessoa("Gente", a);
      const s = await disparar([{ ato: "fechar", a: { x: a, y: b }, depois: volta * 30 }, { ato: "volta", a: { id: e.id }, depois: 20 }, { ato: "volta", a: { id: g.id }, depois: 90 }, { ato: "volta", a: { id: h.id, c: a }, depois: 60 }]);
      ok(s[0].r === 201 && !s.some((k) => k.erro || (Array.isArray(k.r) && k.r[0] >= 500)), `volta ${volta}: voltar e fechar no mesmo instante, sem erro nem trava cruzada`, s);
      const fs = [await ficha(e.m), await ficha(g.m), await ficha(h.m)];
      ok(!(await gente(a)) && fs.every((k) => k.Status === "DESLIGADO" || k.Ativa), `volta ${volta}: ninguém no rol da que fechou`, { fs, s });
      console.log("   ", JSON.stringify(s.map((k) => [k.ato, k.r || k.erro, k.ms])));
    }
  });

  await parte("10", "o cadastro direto numa congregação que fechou", async () => {
    const x = await nova("Direto"), y = await nova("Aberta Direto");
    const saiu = await pessoa("Saiu Direto", x); await A("saidaRol").sairDoRol(p, { membroId: saiu, filhos: [], dia: hoje });
    await fecharSemMudar(x);
    let r = await novoDireto(700, x);
    ok(!r.body.sucesso && r.body.mensagem === RECADO_DIRETO && await gente(x) === 0, "a pessoa nova não nasce nela, com o recado", [r.status, r.body]);
    r = await novoDireto(700, y);
    ok(r.body.sucesso === true && await gente(y) === 1, "na aberta, nasce como sempre", [r.status, r.body]);
    const daFicha = (c, status) => direto({ membroId: String(saiu), nome: `Saiu Direto ${T} ${saiu}`, congregacaoId: c, dataNascimento: "1980-01-01", dataAdmissao: "2010-01-01", status, motivoSaida: status === "ATIVO" ? null : "CARTA_MUDANCA" }, L.GERAL(GERAL, ["pessoas", "disciplina"]));
    r = await daFicha(x, "DESLIGADO");
    ok(r.body.sucesso === true && (await ficha(saiu)).Status === "DESLIGADO", "a ficha de quem já saiu continua editável, na que fechou", [r.status, r.body]);
    r = await daFicha(x, "ATIVO");
    ok(!r.body.sucesso && r.body.mensagem === RECADO_DIRETO && (await ficha(saiu)).Status === "DESLIGADO", "pela ficha, ninguém volta ao rol na que fechou", [r.status, r.body]);
    r = await daFicha(y, "ATIVO");
    ok(r.body.sucesso === true && (await ficha(saiu)).CongregacaoId === y && (await ficha(saiu)).Status === "ATIVO", "escolhida uma aberta, volta nela", [r.status, r.body]);
    for (let volta = 0; volta < Number(process.env.VOLTAS || 5); volta++) {
      const a = await nova(`Direto Corrida ${volta}`), b = await nova(`Recebe Direto ${volta}`);
      const s = await disparar([{ ato: "fechar", a: { x: a, y: b }, depois: volta * 40 }, ...[0, 1, 2].map((i) => ({ ato: "direto", a: { n: 710 + volta * 10 + i, c: a }, depois: 20 + i * 60 }))]);
      ok(s[0].r === 201 && !s.some((k) => k.erro || (Array.isArray(k.r) && k.r[0] >= 500)) && !(await gente(a)), `volta ${volta}: cadastrar e fechar no mesmo instante: sem erro e ninguém nela`, s);
      console.log("   ", JSON.stringify(s.map((k) => [k.ato, k.r || k.erro, k.ms])));
    }
  });

  await parte("11", "fechar, reabrir, abrir nova e mudar de área no mesmo instante", async () => {
    const bairro = await escalar("INSERT INTO Bairros (Nome, Cidade, UF) OUTPUT INSERTED.BairroId VALUES (@n, N'Cidade Exemplo', N'PA')", { n: `Bairro ${T}` });
    for (let volta = 0; volta < Number(process.env.VOLTAS || 5); volta++) {
      const x = await nova(`Junto ${volta}`), y = await nova(`Recebe Junto ${volta}`), f = await nova(`Reabre ${volta}`), k = await nova(`Muda ${volta}`);
      for (let i = 0; i < 15; i++) await pessoa("Gente", x);
      const a = await cadastro(y);
      await fecharSemMudar(f);
      await q("UPDATE VinculoCongregacaoArea SET DataFim = @h WHERE CongregacaoId = @f; UPDATE EstruturaNumeroPeriodos SET Ate = @h WHERE CongregacaoId = @f", { f, h: dia(-10) });
      const r = await disparar([{ ato: "fechar", a: { x, y }, depois: volta * 30 }, { ato: "reabrir", a: { x: f, area: area2, bairro }, depois: 30 }, { ato: "nova", a: { n: 900 + volta, area, bairro }, depois: 50 },
        { ato: "mudar", a: { x: k, area: area2 }, depois: 40 }, { ato: "aceitar", a: { id: a }, depois: 60 }]);
      ok(r[0].r === 201 && !r.some((z) => z.erro) && r[1].r[0] === 200 && r[2].r[0] === 201 && r[3].r[0] === 201 && r[4].r[1] === "ACEITO", `volta ${volta}: cada um faz o seu, sem erro nem trava cruzada`, r);
      console.log("   ", JSON.stringify(r.map((z) => [z.ato, z.r || z.erro, z.ms])));
    }
  });
  ok(await escalar("SELECT @@TRANCOUNT") === 0, "nenhuma transação ficou aberta");
  L.fim("e2e-370 (a Fila de cadastros e a congregação que fecha)");
}
(process.argv[2] === "filho" ? filho() : principal()).catch((e) => { console.error("ERRO", e); L.shimEncerrar(); process.exitCode = 1; });
