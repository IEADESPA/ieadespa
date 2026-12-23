// e2e-412-estrutura-igrejas.js — a Estrutura (FASE 10, módulo 3), fatia F10: AS ÁREAS, OS NÚMEROS E A CONGREGAÇÃO NOVA (r35-igrejas), contra o SQL
// Server de verdade (base cenario-413: o ponto de culto lê as colunas da 413). Só dados de mentira.
// Prova:
//  - as áreas e os números (só a Geral): cada área pelo número, com o pastor de hoje e as congregações pelo número de abertura, com o dirigente; o
//    próximo número; a área e o local recebem 403;
//  - a congregação nova (só a Geral, com a SENHA de quem cadastra): o número é o maior + 1; o nome repetido não passa (nem com o número do catálogo antigo,
//    "07 - Primavera"); o endereço da página no site (o repetido ganha -2); a JAI, a área e o número desde a abertura; o ponto de culto que vira
//    congregação sai da lista da mãe e leva os membros dele e o dízimo (quem saiu do rol fica); as sessões caem, menos a de quem cadastrou; entra no site;
//    duas ao mesmo tempo não repetem o número; a senha errada não grava nada;
//  - o ponto de culto (a congregação, a área e a Geral, no alcance): o novo com o bairro da lista, o dia, a hora, o responsável (membro da congregação, em
//    comunhão) e o endereço da casa (fora da trilha); mudar o bairro leva o lugar no mapa para o meio do bairro novo; a congregação de fora e a que não
//    existe, o MESMO 404; o lixo nunca dá 500 nem mexe no banco;
//  - o aviso da área: a congregação nova aparece para quem alcança a área inteira; o bilhete velho (sem o nome da nova) não alcança — por isso as
//    sessões caem.
// `BASE=cenario-413 bash rodar.sh roteiro e2e-412-estrutura-igrejas.js`.
process.env.AUTH_SECRET = "segredo-das-igrejas-da-estrutura-" + "x".repeat(24);
const crypto = require("crypto");
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E412", MS = "Monte Sião E2E412", OUT = "Outra Área E2E412", PRI = "07 - Primavera E2E412";
const NOVA = "Nova Carajás E2E412";
const M = { joao: 997301, debora: 997302, davi: 997303, otavio: 997304, congregado: 997305, lia: 997306, ponto1: 997307, ponto2: 997308, beto: 997309 };
const SID_GERAL = crypto.randomUUID(), SID_DAVI = crypto.randomUUID();
const SENHA = "Joao-Senha-412";
const TOKENS = {
  local: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  areaVelha: () => L.LIDER(M.davi, ["estrutura"], [VN, MS, PRI], "AREA"),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN, MS, PRI, NOVA], "AREA"),
  areaB: () => L.LIDER(M.lia, ["estrutura"], [OUT], "AREA"),
  geral: () => L.sessao(M.joao, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], sid: SID_GERAL }),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};

// as corridas de verdade: cada pedido num processo próprio, todos soltos no mesmo instante (o jeito do e2e-411)
const { spawn } = require("child_process");
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("EstruturaIgrejas/index.js", { metodo: spec.metodo, binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, body: res.body }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const R = (quem, metodo, acao, id, corpo, query) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: typeof quem === "function" ? quem() : TOKENS[quem](), corpo, query });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const amanha = new Date(Date.parse(hoje + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

  // ---------- o cenário ----------
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área A E2E412', 1, 901), (N'Área B E2E412', 1, 902)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área A E2E412'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E412'");
  const maior = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes WHERE Ativa = 1")) || 0;
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado) VALUES
           (@vn, 1, @a, @n1, N'vn-e2e412', N'Parauapebas', N'PA'), (@ms, 1, @a, @n2, N'ms-e2e412', N'Parauapebas', N'PA'),
           (@pri, 1, @a, @n3, N'pri-e2e412', N'Parauapebas', N'PA'), (@out, 1, @b, @n4, N'out-e2e412', N'Parauapebas', N'PA')`,
  { vn: VN, ms: MS, pri: PRI, out: OUT, a: areaA, b: areaB, n1: maior + 1, n2: maior + 2, n3: maior + 3, n4: maior + 4 });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E412'")) c[r.Nome] = r.CongregacaoId;
  await q(`INSERT INTO Bairros (Nome, Cidade, UF, Lat, Lng, Ativo) VALUES (N'Jardim Canadá E2E412', N'Parauapebas', N'PA', -6.080000, -49.910000, 1),
           (N'Nova Carajás E2E412', N'Parauapebas', N'PA', -6.060000, -49.870000, 1), (N'Sem Meio E2E412', N'Parauapebas', N'PA', NULL, NULL, 1)`);
  const b = {};
  for (const r of await q("SELECT BairroId, Nome FROM Bairros WHERE Nome LIKE N'%E2E412'")) b[r.Nome] = r.BairroId;
  const JC = b["Jardim Canadá E2E412"], NC = b["Nova Carajás E2E412"], SM = b["Sem Meio E2E412"];
  await q(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, Bairro, Cidade, UF, DiaSemana, Hora, Lat, Lng) VALUES
           (N'Altamira E2E412', @vn, 1, N'Nova Carajás E2E412', N'Parauapebas', N'PA', 6, '19:00', -6.061000, -49.871000),
           (N'Cidade Jardim E2E412', @vn, 1, N'Cidade Jardim E2E412', N'Parauapebas', N'PA', 4, '19:30', NULL, NULL),
           (N'Ponto de MS E2E412', @ms, 1, N'Centro E2E412', N'Parauapebas', N'PA', 3, '19:30', NULL, NULL)`, { vn: c[VN], ms: c[MS] });
  const pontoAlt = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Altamira E2E412'");
  const pontoCj = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Cidade Jardim E2E412'");
  const pontoMs = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Ponto de MS E2E412'");
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, ExtensaoId, CargoMinisterial,
       Sexo, DataNascimento, DataAdmissao) VALUES (@id, @n, @st, @sit, @c, @ext, @cm, N'M', '1980-01-01', '2010-01-01')`,
  { id, n: nome, c: cong, st: extra.status || "ATIVO", sit: extra.situacao || "EM_COMUNHAO", ext: extra.ext || null, cm: extra.cargo || null });
  await pessoa(M.joao, "João Silva E2E412", c[OUT]);
  await pessoa(M.debora, "Débora Lima E2E412", c[VN]);
  await pessoa(M.davi, "Davi Teixeira E2E412", c[MS], { cargo: "PASTOR" });
  await pessoa(M.otavio, "Otávio Lima E2E412", c[VN], { cargo: "DIACONO" });
  await pessoa(M.congregado, "Caio Congregado E2E412", c[VN], { situacao: "CONGREGADO" });
  await pessoa(M.lia, "Lia Moura E2E412", c[MS]);
  await pessoa(M.ponto1, "Edson do Ponto E2E412", c[VN], { ext: pontoAlt });
  await pessoa(M.ponto2, "Rui Desligado E2E412", c[VN], { ext: pontoAlt, status: "DESLIGADO" });
  await pessoa(M.beto, "Beto Sem Estrutura E2E412", c[OUT]);
  await q(`INSERT INTO Dizimistas (CongregacaoId, Nome, MembroId, Ativo) VALUES (@vn, N'Edson do Ponto E2E412', @m, 1)`, { vn: c[VN], m: M.ponto1 });
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const mand = (cargoId, tipo, id, membro) => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim)
    VALUES (@c, 1, @t, @i, @m, @ini, @fim)`, { c: cargoId, t: tipo, i: id, m: membro, ini: `${ano}-01-02`, fim: `${ano}-12-31` });
  await mand(await cargo("AREA", "Pastor de área"), "AREA", areaA, M.davi);
  await mand(await cargo("CONGREGACAO", "Dirigente"), "CONGREGACAO", c[VN], M.otavio);
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m), (@s2, @m2)", { s: SID_GERAL, m: M.joao, s2: SID_DAVI, m2: M.davi });

  // ---------- a migração ----------
  console.log("== a migração 412 ==");
  ok(await escalar("SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'UX_VinculoCongregacaoArea_Aberto', N'UX_EstruturaNumeroPeriodos_Aberto', N'UX_EstruturaMudancas_Marcada', N'UX_Areas_Numero', N'UX_Congregacoes_NumeroAtiva')") === 5,
    "os índices únicos (o vínculo aberto, o número aberto, a mudança marcada, o número da área e da congregação ativa)");
  ok(await escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND definition LIKE N'%FECHAMENTO%' AND definition LIKE N'%VENCIDO%'") === 1,
    "o motivo FECHAMENTO entrou sem perder os de antes (VENCIDO)");
  ok(await escalar(`SELECT COUNT(*) FROM Congregacoes c WHERE c.Ativa = 1 AND c.AreaId IS NOT NULL AND c.Nome NOT LIKE N'%E2E412'
    AND NOT EXISTS (SELECT 1 FROM VinculoCongregacaoArea v WHERE v.CongregacaoId = c.CongregacaoId AND v.DataFim IS NULL AND v.AreaId = c.AreaId)`) === 0,
  "toda congregação ativa com área tem o vínculo aberto com a área de hoje (a semente)");

  // ---------- as áreas e os números ----------
  console.log("== as áreas e os números (só a Geral) ==");
  ok((await chamarRota("EstruturaIgrejas/index.js", { binding: { acao: "areas" } })).status === 401, "sem sessão: 401");
  for (const quem of ["local", "area", "semEstrutura"]) ok((await R(quem, "GET", "areas")).status === 403, `${quem}: 403`);
  let r = await R("geral", "GET", "areas");
  const aA = (r.body.areas || []).find((x) => x.id === areaA), aB = (r.body.areas || []).find((x) => x.id === areaB);
  ok(r.status === 200 && aA && aA.numero === 901 && aA.pastor === "Pr. Davi Teixeira E2E412", "a Área A pelo número, com o pastor de hoje", JSON.stringify(aA));
  ok(aA && aA.congregacoes.map((x) => x.nome).join("|") === [VN, MS, PRI].join("|") && aA.congregacoes[0].dirigente === "Dc. Otávio Lima E2E412" && aA.congregacoes[1].dirigente === null,
    "as congregações da área pelo número de abertura, com o dirigente (a sem dirigente, null)", JSON.stringify(aA && aA.congregacoes));
  ok(aB && aB.congregacoes.length === 1 && r.body.numeros.proximo === maior + 5, "o próximo número é o maior + 1", JSON.stringify(r.body.numeros));
  const ordem = r.body.areas.map((x) => x.numero).filter((n) => n !== null);
  ok(ordem.every((n, i) => i === 0 || n >= ordem[i - 1]), "as áreas na ordem do número");

  // ---------- a congregação nova ----------
  console.log("== a congregação nova ==");
  r = await R("geral", "GET", "nova");
  ok(r.status === 200 && r.body.proximoNumero === maior + 5 && r.body.pontos.some((p) => p.id === pontoAlt && p.congregacao.nome === VN), "o formulário: o próximo número e os pontos de culto com a mãe", JSON.stringify(r.body).slice(0, 200));
  ok((await R("local", "GET", "nova")).status === 403 && (await R("area", "POST", "nova", undefined, { nome: "X", senha: SENHA })).status === 403, "o formulário e o cadastro: só a Geral");
  const tabelas = ["Congregacoes", "VinculoCongregacaoArea", "EstruturaNumeroPeriodos", "ExtensoesTenda", "MembroReferencia", "Dizimistas", "OrgaosLocais"];
  const retrato = async () => (await Promise.all(tabelas.map((t) => um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)))).map((x) => JSON.stringify(x)).join("|");
  const base = { nome: NOVA, areaId: areaA, abertaEm: hoje, cepNumero: "68515-000, 120", bairroId: NC, pontoId: pontoAlt, senha: SENHA };
  let antes = await retrato();
  for (const [rotulo, corpo, status] of [
    ["sem nome", { ...base, nome: " " }, 400], ["área que não é número", { ...base, areaId: "2; DROP" }, 400], ["abertura amanhã", { ...base, abertaEm: amanha }, 400],
    ["CEP torto", { ...base, cepNumero: "abc" }, 400], ["área que não existe", { ...base, areaId: 99999999 }, 400], ["bairro que não existe", { ...base, bairroId: 99999999 }, 400],
    ["ponto que não existe", { ...base, pontoId: 99999999 }, 409], ["ponto de outra congregação já emancipado não", { ...base, pontoId: -5 }, 400],
    ["nome igual, outra caixa", { ...base, nome: "vila nova e2e412" }, 409], ["o número do catálogo não diferencia", { ...base, nome: "Primavera E2E412" }, 409],
    ["sem senha", { ...base, senha: undefined }, 422], ["senha errada", { ...base, senha: "Errada-412" }, 422]
  ]) {
    r = await R("geral", "POST", "nova", undefined, corpo);
    ok(r.status === status, `${rotulo}: ${status}`, `${r.status} ${JSON.stringify(r.body)}`);
  }
  ok((await retrato()) === antes, "nada gravado nas recusas");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND Acao = N'CONGREGACAO_CRIADA' AND DadosDepois LIKE N'%E2E412%'") === 0, "nem na trilha");

  // o lixo: nunca 500, nunca mexe no banco
  const quebras = [];
  for (const campo of ["nome", "areaId", "abertaEm", "cepNumero", "bairroId", "pontoId", "senha"]) for (const lixo of L.LIXO) {
    const corpo = { ...base, nome: `Lixo ${campo} E2E412`, pontoId: null };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    if (campo === "senha") corpo.senha = lixo; // a senha certa nunca vai aqui: o lixo é recusado na senha
    const ant = await retrato();
    const rot = `${campo}=${String(JSON.stringify(lixo)).slice(0, 30)}`;
    const x = await R("geral", "POST", "nova", undefined, corpo);
    const valido = x.status === 201;
    if (x.status === 500 || ![201, 400, 409, 422, 429].includes(x.status)) quebras.push(`${rot} -> ${x.status}`);
    else if (!valido && (await retrato()) !== ant) quebras.push(`${rot} mexeu no banco`);
    if (valido) await q(`DECLARE @id INT = @c; DELETE FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @id; DELETE FROM VinculoCongregacaoArea WHERE CongregacaoId = @id;
      DELETE FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @id; DELETE FROM FinCentrosCusto WHERE CongregacaoId = @id; DELETE FROM Congregacoes WHERE CongregacaoId = @id`, { c: x.body.congregacaoId });
  }
  ok(quebras.length === 0, "o lixo em cada campo: nenhuma 500 e a recusa nunca mexe no banco", quebras.slice(0, 5));
  // a senha errada conta para o bloqueio da entrada: o lixo deixou tentativas — limpas aqui para o cadastro de verdade; e a sessão do pastor volta a
  // aberta (os cadastros válidos do lixo já a derrubaram), para provar que o cadastro de verdade a derruba
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);
  await q("UPDATE SessoesAtivas SET Encerrada = 0, EncerradaEm = NULL WHERE SessaoId = @s", { s: SID_DAVI });

  r = await R("geral", "POST", "nova", undefined, base);
  const novaId = r.body && r.body.congregacaoId;
  ok(r.status === 201 && r.body.numero === maior + 5 && r.body.slug === "nova-carajas-e2e412" && r.body.membrosDoPonto === 1 && r.body.mae === VN,
    "cadastrada: o próximo número, o endereço do site, o membro do ponto que passou e a mãe", JSON.stringify(r.body));
  const linha = await um(`SELECT Ativa, AreaId, Numero, CONVERT(char(10), AbertaEm, 23) AS AbertaEm, Cep, Endereco, Bairro, Cidade, Estado, Lat, Lng, Slug, FundacaoAno
    FROM Congregacoes WHERE CongregacaoId = @id`, { id: novaId });
  ok(linha && linha.Ativa === true && linha.AreaId === areaA && linha.AbertaEm === hoje && linha.Cep === "68515-000" && linha.Endereco === "nº 120"
    && linha.Bairro === "Nova Carajás E2E412" && linha.Cidade === "Parauapebas" && Number(linha.Lat) === -6.061 && Number(linha.FundacaoAno) === ano,
  "a ficha: a área, a abertura, o CEP e o número, o bairro da lista, o lugar do ponto de culto", JSON.stringify(linha));
  ok(await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @id AND Sigla = N'JAI'", { id: novaId }) === 1, "a JAI da congregação nova");
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @id AND AreaId = @a AND DataInicio = @h AND DataFim IS NULL", { id: novaId, a: areaA, h: hoje }) === 1
    && await escalar("SELECT COUNT(*) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @id AND Numero = @n AND Desde = @h AND Ate IS NULL", { id: novaId, n: maior + 5, h: hoje }) === 1,
  "a área e o número desde a abertura (o passado das épocas)");
  const ext = await um("SELECT Ativa, CONVERT(char(10), EmancipadaEm, 23) AS Em, CongregacaoEmancipadaId FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pontoAlt });
  ok(ext.Ativa === false && ext.Em === hoje && ext.CongregacaoEmancipadaId === novaId, "o ponto de culto saiu da lista de Vila Nova (virou a congregação)");
  ok(await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m AND ExtensaoId IS NULL", { m: M.ponto1 }) === novaId
    && await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m AND ExtensaoId = @e", { m: M.ponto2, e: pontoAlt }) === c[VN],
  "o membro do ponto passou; o desligado ficou na história de Vila Nova");
  ok(await escalar("SELECT CongregacaoId FROM Dizimistas WHERE MembroId = @m", { m: M.ponto1 }) === novaId, "o dízimo dele também");
  ok(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: SID_DAVI }) === 1
    && await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: SID_GERAL }) === 0,
  "as sessões abertas caíram (o pastor da área entra de novo e vê a nova), menos a de quem cadastrou");
  const trilha = await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @id AND Acao = N'CONGREGACAO_CRIADA'", { id: novaId });
  ok(trilha && /"numero"/.test(trilha) && !/68515|Joao-Senha/.test(trilha), "a trilha: o número e a área, sem o CEP nem a senha", trilha);
  const site = await require(path.join(L.API, "shared/congregacoesPublicas")).listar(pool);
  ok(site.some((x) => x.slug === "nova-carajas-e2e412"), "entra no site (a lista pública das congregações ativas)");
  r = await R("geral", "GET", "areas");
  ok((r.body.areas.find((x) => x.id === areaA) || {}).congregacoes.length === 4 && r.body.numeros.proximo === maior + 6, "a Área A agora com 4; o próximo é o seguinte");

  r = await R("geral", "POST", "nova", undefined, { ...base, nome: "Nova Carajás E2E412!", pontoId: null, bairroId: JC, areaId: areaB });
  ok(r.status === 201 && r.body.slug === "nova-carajas-e2e412-2" && r.body.membrosDoPonto === 0, "o endereço do site repetido ganha o -2", JSON.stringify(r.body));
  const segunda = r.body.congregacaoId;
  ok(Number(await escalar("SELECT Lat FROM Congregacoes WHERE CongregacaoId = @id", { id: segunda })) === -6.08, "sem ponto de culto, o lugar é o meio do bairro");
  r = await R("geral", "POST", "nova", undefined, { ...base, pontoId: pontoAlt, nome: "Outro Nome E2E412" });
  ok(r.status === 409, "o ponto que já virou congregação não vira de novo", JSON.stringify(r.body));

  console.log("== duas ao mesmo tempo ==");
  const corrida = await disparar([
    { quem: "geral", metodo: "POST", acao: "nova", corpo: { nome: "Corrida Um E2E412", areaId: areaB, abertaEm: hoje, senha: SENHA } },
    { quem: "geral", metodo: "POST", acao: "nova", corpo: { nome: "Corrida Dois E2E412", areaId: areaB, abertaEm: hoje, senha: SENHA } },
    { quem: "geral", metodo: "POST", acao: "nova", corpo: { nome: "Corrida Três E2E412", areaId: areaB, abertaEm: hoje, senha: SENHA } }
  ]);
  ok(corrida.every((x) => x.ok && [201, 409].includes(x.status)), "nenhuma deu erro (201 ou 409 'agora mesmo')", JSON.stringify(corrida.map((x) => [x.status, x.erro || (x.body && x.body.mensagem)])));
  const numerosCorrida = await q("SELECT Numero FROM Congregacoes WHERE Nome LIKE N'Corrida % E2E412'");
  ok(numerosCorrida.length === corrida.filter((x) => x.status === 201).length && new Set(numerosCorrida.map((x) => x.Numero)).size === numerosCorrida.length,
    "os números não repetem", JSON.stringify(numerosCorrida));
  const mesmoNome = await disparar([
    { quem: "geral", metodo: "POST", acao: "nova", corpo: { nome: "Gêmea E2E412", areaId: areaB, abertaEm: hoje, senha: SENHA } },
    { quem: "geral", metodo: "POST", acao: "nova", corpo: { nome: "gemea e2e412", areaId: areaB, abertaEm: hoje, senha: SENHA } }
  ]);
  ok(mesmoNome.filter((x) => x.status === 201).length === 1 && mesmoNome.filter((x) => x.status === 409).length === 1, "o mesmo nome ao mesmo tempo: uma só",
    JSON.stringify(mesmoNome.map((x) => [x.status, x.erro || (x.body && x.body.mensagem)])));

  // ---------- o ponto de culto ----------
  console.log("== o ponto de culto ==");
  r = await R("local", "GET", "ponto", c[VN]);
  ok(r.status === 200 && r.body.pontos.length === 1 && r.body.pontos[0].id === pontoCj, "os pontos de Vila Nova (o que virou congregação saiu)", JSON.stringify(r.body));
  const fora = await R("local", "GET", "ponto", c[MS]), nada = await R("local", "GET", "ponto", 99999999);
  ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(nada.body), "a congregação de fora e a que não existe: a MESMA resposta");
  ok((await R("area", "GET", "ponto", c[VN])).status === 200 && (await R("geral", "GET", "ponto", c[VN])).status === 200, "a área e a Geral alcançam");
  r = await R("local", "GET", "responsavel", c[VN], undefined, { q: "lima" });
  ok(r.status === 200 && r.body.pessoas.some((p) => p.membroId === M.otavio && p.nome === "Dc. Otávio Lima E2E412") && r.body.pessoas.some((p) => p.membroId === M.debora),
    "a busca do responsável: os membros da congregação, sem acento e sem caixa", JSON.stringify(r.body));
  r = await R("local", "GET", "responsavel", c[VN], undefined, { q: "e2e412" });
  ok(!r.body.pessoas.some((p) => [M.congregado, M.lia, M.ponto2].includes(p.membroId)), "o congregado, o de outra congregação e o desligado não aparecem", JSON.stringify(r.body));
  ok((await R("local", "GET", "responsavel", c[VN], undefined, { q: "%" })).body.pessoas.length === 0
    && (await R("local", "GET", "responsavel", c[VN], undefined, { q: "%%" })).body.pessoas.length === 0
    && (await R("local", "GET", "responsavel", c[VN], undefined, { q: "_" })).body.pessoas.length === 0, "o curinga não vira busca de todos");
  ok((await R("local", "GET", "responsavel", c[MS], undefined, { q: "lia" })).status === 404, "não busca na congregação de fora");

  const casa = "Rua das Acácias, 18 E2E412";
  const ponto = { bairroId: JC, dia: 2, hora: "19:30", responsavelMembroId: M.otavio, endereco: casa };
  antes = await retrato();
  for (const [rotulo, corpo, status] of [
    ["sem bairro", { ...ponto, bairroId: null }, 400], ["bairro que não existe", { ...ponto, bairroId: 99999999 }, 400], ["dia 7", { ...ponto, dia: 7 }, 400],
    ["hora 25:00", { ...ponto, hora: "25:00" }, 400], ["casa enorme", { ...ponto, endereco: "x".repeat(301) }, 400],
    ["o congregado", { ...ponto, responsavelMembroId: M.congregado }, 422], ["de outra congregação", { ...ponto, responsavelMembroId: M.lia }, 422],
    ["quem não existe", { ...ponto, responsavelMembroId: 99999999 }, 422], ["mudar o ponto de outra congregação", { ...ponto, pontoId: pontoMs }, 404],
    ["pontoId torto", { ...ponto, pontoId: "abc" }, 400]
  ]) {
    r = await R("local", "POST", "ponto", c[VN], corpo);
    ok(r.status === status, `${rotulo}: ${status}`, `${r.status} ${JSON.stringify(r.body)}`);
  }
  const foraP = await R("local", "POST", "ponto", c[MS], ponto), nadaP = await R("local", "POST", "ponto", 99999999, ponto);
  ok(foraP.status === 404 && JSON.stringify(foraP.body) === JSON.stringify(nadaP.body), "gravar na congregação de fora e na que não existe: a MESMA resposta");
  ok((await retrato()) === antes, "nada gravado nas recusas");

  r = await R("local", "POST", "ponto", c[VN], ponto);
  const novoPonto = r.body && r.body.pontoId;
  const p1 = await um(`SELECT Nome, BairroId, Bairro, DiaSemana, CONVERT(varchar(5), Hora, 108) AS Hora, ResponsavelMembroId, Endereco, Lat, Lng, CONVERT(char(10), AbertaEm, 23) AS AbertaEm,
    CongregacaoMaeId, Ativa FROM ExtensoesTenda WHERE ExtensaoId = @id`, { id: novoPonto });
  ok(r.status === 201 && p1.Nome === "Jardim Canadá E2E412" && p1.BairroId === JC && Number(p1.DiaSemana) === 2 && p1.Hora === "19:30" && p1.ResponsavelMembroId === M.otavio
    && p1.Endereco === casa && Number(p1.Lat) === -6.08 && p1.AbertaEm === hoje && p1.CongregacaoMaeId === c[VN] && p1.Ativa === true,
  "o ponto novo: o bairro da lista (o nome é o do bairro), o dia e a hora, o responsável, a casa e o meio do bairro no mapa", JSON.stringify(p1));
  const trilhaP = await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'ExtensoesTenda' AND RegistroId = @id AND Acao = N'PONTO_CRIADO'", { id: novoPonto });
  ok(trilhaP && !/Acácias|Acacias/.test(trilhaP) && /comEnderecoDaCasa":true/.test(trilhaP), "a trilha sem o endereço da casa", trilhaP);
  r = await R("local", "POST", "ponto", c[VN], { ...ponto, dia: 5, endereco: "" });
  ok(r.status === 201 && await escalar("SELECT Nome FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: r.body.pontoId }) === "Jardim Canadá E2E412 2", "o segundo no mesmo bairro ganha o número");
  r = await R("area", "POST", "ponto", c[VN], { ...ponto, pontoId: novoPonto, bairroId: SM, hora: "20:00" });
  const p2 = await um("SELECT Bairro, BairroId, CONVERT(varchar(5), Hora, 108) AS Hora, Lat, Lng FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: novoPonto });
  ok(r.status === 200 && p2.BairroId === SM && p2.Bairro === "Sem Meio E2E412" && p2.Hora === "20:00" && p2.Lat === null && p2.Lng === null,
    "mudar o bairro: o lugar no mapa vai para o meio do bairro novo (sem meio, sem lugar)", JSON.stringify(p2));
  r = await R("local", "GET", "ponto", c[VN]);
  ok(r.body.pontos.length === 3 && r.body.pontos.some((p) => p.id === novoPonto && p.responsavel && p.responsavel.membroId === M.otavio && p.endereco === casa), "a lista com o novo, para mudar");

  // ---------- o aviso da área ----------
  console.log("== o aviso da área ==");
  r = await R("area", "GET", "area", areaA);
  ok(r.status === 200 && r.body.novas.some((x) => x.id === novaId && x.semDirigente && x.abertaEm === hoje) && !r.body.novas.some((x) => x.id === c[VN]),
    "a congregação nova aparece para o pastor da área (sem dirigente); as antigas não", JSON.stringify(r.body));
  const velha = await R("areaVelha", "GET", "area", areaA), alheia = await R("areaB", "GET", "area", areaA), inexistente = await R("area", "GET", "area", 99999999);
  ok(velha.status === 404 && alheia.status === 404 && JSON.stringify(alheia.body) === JSON.stringify(inexistente.body),
    "o bilhete velho (sem o nome da nova) e o de outra área não alcançam; a que não existe, a MESMA resposta");
  ok((await R("local", "GET", "area", areaA)).status === 404 && (await R("geral", "GET", "area", areaA)).status === 200, "o local não alcança a área inteira; a Geral, sim");

  L.fim();
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
