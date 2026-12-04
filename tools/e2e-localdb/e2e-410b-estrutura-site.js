// e2e-410b-estrutura-site.js — a Estrutura (FASE 10, módulo 3), fatia F2: O SITE E A FICHA LENDO A AGENDA, e o endereço e o contato editáveis, contra o
// SQL Server de verdade (base cenario-410). Só dados de mentira.
// Prova:
//  - sem agenda mandada, o site (api/CongregacoesPublico) e a ficha mostram o texto antigo de cada congregação;
//  - mandada (antes de valer, a ficha já mostra as linhas da que vem; o site ainda o texto antigo); valendo, o site, a ficha e a tela dos cultos mostram O
//    MESMO texto; cada igreja só o que é dela (a Sede, a quarta; a congregação, a terça); o acrescentado entra na hora, só na igreja dele;
//  - a versão da agenda pública (calendarioDb.pacotePublicoCompleto, a que o site compara para reconstruir) muda quando a agenda de uma igreja muda;
//  - a lista do site lê a agenda sem uma consulta por igreja (o mesmo número de consultas com 4 e com 8 congregações);
//  - o endereço e o contato: a secretaria e a área no alcance, e a Geral, corrigem (com a trilha); a de fora recebe o MESMO 404 da que não existe; sem a
//    permissão, 403; lixo, 400 sem gravar; o site mostra o endereço novo;
//  - o slug lixo da rota pública: 404, nunca 500; a congregação fechada não aparece.
// `BASE=cenario-410 bash rodar.sh roteiro e2e-410b-estrutura-site.js`.
process.env.AUTH_SECRET = "segredo-do-site-da-estrutura-" + "x".repeat(24);
const L = require("./lib");
const { path } = L;

const SEDE = "Sede E2E410B", VN = "Vila Nova E2E410B", MS = "Monte Sião E2E410B", BE = "Betel E2E410B";
const M = { debora: 997101, davi: 997102, joao: 997103, beto: 997104 };
const TOKENS = {
  local: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};

async function principal() {
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  const publicas = require(path.join(L.API, "shared/congregacoesPublicas"));
  const calendarioDb = require(path.join(L.API, "shared/calendarioDb"));
  const A = require(path.join(L.API, "shared/estruturaAgenda"));
  const G = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaAgenda/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: TOKENS[quem](), corpo });
  const E = (quem, acao, id) => chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao, id: String(id) }, token: TOKENS[quem]() });
  const SITE = (slug) => chamarRota("CongregacoesPublico/index.js", { metodo: "GET", binding: slug === undefined ? {} : { slug } });
  const doSite = async (slug) => (await SITE()).body.find((x) => x.slug === slug);
  const hoje = L.hojeBr();

  // o cenário (as tabelas da agenda limpas: este roteiro é dono delas na base dele)
  await q(`DELETE FROM EstruturaAgendaPedidos; DELETE FROM EstruturaCultosAcrescentados; DELETE FROM EstruturaCeiasGerais; DELETE FROM EstruturaAgendaDomingos;
           DELETE FROM EstruturaAgendaCultos; DELETE FROM EstruturaAgendaVersoes;
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E410B%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E410B%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área 1 E2E410B', 1), (N'Área E2E410B', 1)`);
  const area1 = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área 1 E2E410B'");
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E410B'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Horarios, Endereco, Bairro, Cidade, Estado) VALUES
           (@sede, 1, @a1, 1, N'sede-e2e410b', N'texto antigo da Sede', N'Rua Um, 1', N'Centro', N'Parauapebas', N'PA'),
           (@vn, 1, @a, 7, N'vila-nova-e2e410b', N'texto antigo de Vila Nova', N'Rua Sete, 410', N'Vila Nova', N'Parauapebas', N'PA'),
           (@ms, 1, @a, 12, N'monte-siao-e2e410b', N'texto antigo de Monte Sião', NULL, NULL, NULL, NULL),
           (@be, 0, @a, 3, N'betel-e2e410b', N'texto antigo de Betel', NULL, NULL, NULL, NULL)`, { sede: SEDE, vn: VN, ms: MS, be: BE, a1: area1, a: areaA });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E410B'")) c[r.Nome] = r.CongregacaoId;
  const sede = c[SEDE], vn = c[VN], ms = c[MS];
  const pessoa = (id, nome, cong, sexo = "M") => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01')`, { id, n: nome, c: cong, s: sexo });
  await pessoa(M.debora, "Débora Lima E2E410B", vn, "F");
  await pessoa(M.davi, "Davi Teixeira E2E410B", ms);
  await pessoa(M.joao, "João Silva E2E410B", sede);
  await pessoa(M.beto, "Beto Alves E2E410B", sede);

  console.log("== sem agenda mandada: o texto antigo ==");
  let r = await SITE();
  ok(r.status === 200 && Array.isArray(r.body), "a lista do site responde", r.status);
  ok((await doSite("vila-nova-e2e410b")).horarios === "texto antigo de Vila Nova", "o site: o texto antigo de Vila Nova");
  ok(!r.body.some((x) => x.slug === "betel-e2e410b"), "a congregação fechada não aparece no site");
  ok(!r.body.some((x) => "numero" in x), "o número do catálogo não vai para o site");
  r = await SITE("vila-nova-e2e410b");
  ok(r.status === 200 && r.body.horarios === "texto antigo de Vila Nova" && r.body.nome === VN, "uma por slug: o mesmo texto", JSON.stringify(r.body).slice(0, 160));
  r = await E("local", "congregacoes", vn);
  ok(r.status === 200 && r.body.congregacao.horariosTexto === "texto antigo de Vila Nova" && Array.isArray(r.body.cultos) && r.body.cultos.length === 0,
    "a ficha: o texto antigo e nenhuma linha de culto", JSON.stringify(r.body.cultos));
  const contexto = await calendarioDb.carregarContextoTerritorial(pool);
  const v0 = (await calendarioDb.pacotePublicoCompleto(pool, contexto)).versao;
  ok(/^[0-9a-f]{16}$/.test(v0), "a versão da agenda pública", v0);

  console.log("== a Geral manda a agenda ==");
  const SEMANA = [[0, "08:30", "Escola Bíblica Dominical", "TODAS", false], [0, "18:00", "Culto de domingo", "TODAS", true], [2, "19:30", "Culto de oração", "CONG", false],
    [3, "19:30", "Culto de oração", "SEDE", false], [4, "19:30", "Culto de ensino", "TODAS", false]];
  for (const [dia, hora, nome, paraQuem, porDomingo] of SEMANA) {
    r = await G("geral", "POST", "cultos", undefined, { dia, hora, nome, paraQuem, porDomingo });
    ok(r.status === 201, `no rascunho: ${nome} (${paraQuem})`, JSON.stringify(r.body));
  }
  r = await G("geral", "POST", "domingos", undefined, { domingos: [{ qual: "1", sede: "Culto da família", cong: "Culto da família" }, { qual: "2", sede: "Culto de missões", cong: "Culto de missões" },
    { qual: "3", sede: "Culto da vitória", cong: "Culto evangelístico" }, { qual: "4", sede: "Culto de louvor", cong: "Culto de louvor" },
    { qual: "ULTIMO", sede: "Santa Ceia (a ceia local)", cong: "Santa Ceia (a ceia local)", tardeHora: "15:00", tardeNome: "reunião do Ministério" }] });
  ok(r.status === 200, "os domingos no rascunho", JSON.stringify(r.body));
  ok((await doSite("vila-nova-e2e410b")).horarios === "texto antigo de Vila Nova", "o rascunho não vai para o site");
  r = await G("geral", "POST", "mandar");
  ok(r.status === 200, "mandada (vale do próximo domingo)", JSON.stringify(r.body));
  ok((await doSite("vila-nova-e2e410b")).horarios === "texto antigo de Vila Nova", "antes de valer, o site continua com o texto antigo");
  r = await E("local", "congregacoes", vn);
  ok(r.body.cultos.length === 4 && r.body.cultos.some((x) => x.nome === "Culto de oração" && x.dia === 2) && !r.body.cultos.some((x) => x.dia === 3),
    "a ficha já mostra as linhas da agenda que vem (a terça das congregações; a quarta da Sede, não)", JSON.stringify(r.body.cultos));

  console.log("== valendo: o site, a ficha e a tela dos cultos com o MESMO texto ==");
  await q("UPDATE EstruturaAgendaVersoes SET ValeDesde = DATEADD(DAY, -14, CAST(@h AS DATE)) WHERE Estado = N'MANDADA'", { h: hoje });
  const telaVN = (await G("local", "GET", "congregacao", vn)).body;
  const siteVN = await doSite("vila-nova-e2e410b");
  ok(!!telaVN.site && siteVN.horarios === telaVN.site, "Vila Nova: o site mostra o mesmo texto da tela dos cultos", JSON.stringify([siteVN.horarios, telaVN.site]));
  ok(/Terça, 19h30: Culto de oração/.test(siteVN.horarios) && !/Quarta/.test(siteVN.horarios), "Vila Nova: a terça das congregações, sem a quarta da Sede", siteVN.horarios);
  const siteSede = await doSite("sede-e2e410b");
  ok(/Quarta, 19h30: Culto de oração/.test(siteSede.horarios) && !/Terça/.test(siteSede.horarios), "a Sede: a quarta, sem a terça", siteSede.horarios);
  r = await E("local", "congregacoes", vn);
  ok(r.body.congregacao.horariosTexto === telaVN.site, "a ficha: o mesmo texto", r.body.congregacao.horariosTexto);
  const domingo = A.diaDaSemana(hoje) === 0 ? hoje : A.proximoDomingo(hoje);
  const tipo = (await G("local", "GET", "congregacao", vn)).body.proximos.flatMap((m) => m.domingos).find((d) => d.data === domingo);
  ok(r.body.cultos.some((x) => x.dia === 0 && x.hora === "18:00" && tipo && x.nome === tipo.nome), "a ficha: o culto de domingo com o tipo do próximo domingo", JSON.stringify([r.body.cultos, tipo && tipo.nome]));
  const v1 = (await calendarioDb.pacotePublicoCompleto(pool, contexto)).versao;
  ok(v1 !== v0, "a versão da agenda pública mudou (o site reconstrói)", `${v0} -> ${v1}`);

  console.log("== o acrescentado entra na hora, só na igreja dele ==");
  r = await G("local", "POST", "acrescentar", vn, { dia: 6, hora: "19:30", nome: "Jovens", repete: "1_3" });
  ok(r.status === 201, "Vila Nova acrescenta os jovens no sábado", JSON.stringify(r.body));
  ok(/Sábado, 19h30: Jovens/.test((await doSite("vila-nova-e2e410b")).horarios), "o site de Vila Nova mostra os jovens");
  ok(!/Jovens/.test((await doSite("monte-siao-e2e410b")).horarios), "o de Monte Sião, não");
  r = await E("local", "congregacoes", vn);
  ok(r.body.cultos.some((x) => x.nome === "Jovens · 1º e 3º sábados"), "a ficha: os jovens com a repetição", JSON.stringify(r.body.cultos));
  const v2 = (await calendarioDb.pacotePublicoCompleto(pool, contexto)).versao;
  ok(v2 !== v1, "a versão mudou de novo", `${v1} -> ${v2}`);

  console.log("== sem uma consulta por igreja ==");
  const contar = async () => {
    let n = 0;
    const contado = { request: () => { n += 1; return pool.request(); } };
    await publicas.listar(contado, { hoje });
    return n;
  };
  const antes = await contar();
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug) VALUES (N'Nova 1 E2E410B', 1, @a, 21, N'nova-1-e2e410b'), (N'Nova 2 E2E410B', 1, @a, 22, N'nova-2-e2e410b'),
           (N'Nova 3 E2E410B', 1, @a, 23, N'nova-3-e2e410b'), (N'Nova 4 E2E410B', 1, @a, 24, N'nova-4-e2e410b')`, { a: areaA });
  const depois = await contar();
  ok(antes === depois && antes <= 8, "o mesmo número de consultas com mais congregações", `${antes} e ${depois}`);
  ok(/Domingo/.test((await doSite("nova-1-e2e410b")).horarios), "a congregação sem texto antigo recebe o da agenda");

  console.log("== o endereço e o contato ==");
  const corpo = { endereco: "Rua Sete, 412", bairro: "Vila Nova", cidade: "Parauapebas", estado: "pa", cep: "68515000", telefone: "94991000707" };
  r = await G("local", "POST", "endereco", vn, corpo);
  ok(r.status === 200 && r.body.cep === "68515-000" && r.body.telefone === "(94) 99100-0707" && r.body.estado === "PA", "a secretaria corrige o de Vila Nova (arrumado)", JSON.stringify(r.body));
  let linha = (await q("SELECT Endereco, Cep, Telefone, Estado FROM Congregacoes WHERE CongregacaoId = @id", { id: vn }))[0];
  ok(linha.Endereco === "Rua Sete, 412" && linha.Cep === "68515-000" && linha.Telefone === "(94) 99100-0707", "gravado", JSON.stringify(linha));
  const trilha = await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @id AND DadosDepois LIKE N'%ENDERECO_E_CONTATO%'`, { id: vn });
  ok(trilha === 1, "com a trilha (o antes e o depois)", trilha);
  ok((await doSite("vila-nova-e2e410b")).endereco === "Rua Sete, 412", "o site mostra o endereço novo");
  r = await E("local", "congregacoes", vn);
  ok(r.body.congregacao.endereco === "Rua Sete, 412" && r.body.congregacao.telefone === "(94) 99100-0707", "a ficha também");
  const fora = await G("local", "POST", "endereco", ms, corpo);
  const naoExiste = await G("local", "POST", "endereco", 99999999, corpo);
  ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoExiste.body), "a de fora do alcance: o MESMO 404 da que não existe", JSON.stringify([fora.body, naoExiste.body]));
  ok((await escalar("SELECT COUNT(*) FROM Congregacoes WHERE CongregacaoId = @id AND Endereco IS NULL", { id: ms })) === 1, "e nada gravado em Monte Sião");
  r = await G("pastor", "POST", "endereco", ms, { endereco: "Travessa Sião, 12", bairro: "Liberdade" });
  ok(r.status === 200, "o pastor da área corrige o de Monte Sião", JSON.stringify(r.body));
  r = await G("geral", "POST", "endereco", sede, { endereco: "Rua Um, 10", bairro: "Centro", cidade: "Parauapebas", estado: "PA" });
  ok(r.status === 200, "a Geral corrige o da Sede", JSON.stringify(r.body));
  r = await G("semEstrutura", "POST", "endereco", vn, corpo);
  ok(r.status === 403, "sem a permissão: 403", r.status);
  for (const lixo of [{}, { endereco: "" }, { endereco: "Rua", cep: "123" }, { endereco: "Rua", telefone: "12" }, { endereco: "Rua", estado: "PAR" }, { endereco: "x".repeat(301) },
    { endereco: "Rua'; DROP TABLE Congregacoes;--", estado: "1A" }, { endereco: ["Rua"] }]) {
    r = await G("local", "POST", "endereco", vn, lixo);
    ok(r.status === 400, `lixo: 400 (${JSON.stringify(lixo).slice(0, 50)})`, r.status);
  }
  linha = (await q("SELECT Endereco FROM Congregacoes WHERE CongregacaoId = @id", { id: vn }))[0];
  ok(linha.Endereco === "Rua Sete, 412", "o lixo não gravou nada");
  r = await G("local", "POST", "endereco", vn, { endereco: "Rua O'Neil, 7 — fundos" });
  ok(r.status === 200 && (await doSite("vila-nova-e2e410b")).endereco === "Rua O'Neil, 7 — fundos", "o apóstrofo e o travessão gravam como texto (parâmetro)");

  console.log("== a rota pública com lixo ==");
  for (const slug of ["nao-existe", "'; DROP TABLE Congregacoes;--", "x".repeat(400), "betel-e2e410b"]) {
    r = await SITE(slug);
    ok(r.status === 404, `slug ${slug.slice(0, 30)}: 404`, r.status);
  }
  r = await chamarRota("CongregacoesPublico/index.js", { metodo: "POST", binding: {} });
  ok(r.status === 405, "POST na rota pública: 405", r.status);
}

principal().then(() => L.fim("e2e-410b (a Estrutura: o site e a ficha lendo a agenda; o endereço)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
