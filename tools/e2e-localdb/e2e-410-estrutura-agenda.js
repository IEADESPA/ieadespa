// e2e-410-estrutura-agenda.js — a Estrutura (FASE 10, módulo 3), fatia F8: A AGENDA (r34-cultos, r35-agenda e a correção dele de 26/11: a ceia geral no
// SÁBADO) contra o SQL Server de verdade, com a migração 410. Só dados de mentira.
// Prova:
//  - o esquema da 410 (duas vezes): as tabelas, o rascunho único, o sábado da ceia geral, o pedido aberto único, os CHECK;
//  - a Geral monta a agenda padrão num rascunho (o primeiro nasce vazio), manda (vale a partir do próximo domingo); sem mudança, não manda (409);
//  - cada igreja recebe só os cultos dela (a Sede, os "só da Sede"; a congregação, os "só das congregações"); o último domingo é a Santa Ceia;
//  - o pedido de mudança: a congregação pede (um aberto por culto), a Geral aceita (vale só ali) ou recusa com o motivo (a secretaria vê);
//    o culto que não é daquela igreja e a congregação de fora: 404 igual;
//  - os acrescentados (entram na hora; a congregação muda e tira; de fora, 404); "Está tudo certo" grava a data;
//  - a ceia geral marcada à mão (desde a r36-agenda, em qualquer dia): no sábado antes do último domingo, o domingo vira o culto local comum; no domingo
//    também; noutra semana, a ceia local continua (domingo null); o dia repetido não passa;
//  - a área acompanha; o rascunho não aparece para as igrejas até "Mandar"; o pedido aceito continua valendo na agenda nova (a mesma chave);
//  - só a Geral monta, manda, marca e responde (403); lixo (400, nunca 500);
//  - as CORRIDAS: dois rascunhos nascendo juntos (um só fica, com os dois cultos); duas respostas ao mesmo pedido (uma fica, a outra 409).
// Roda sobre a base cenario-414 (a 410 a 414; a lista das ceias lê as colunas da 414): `BASE=cenario-414 bash rodar.sh roteiro e2e-410-estrutura-agenda.js`.
process.env.AUTH_SECRET = "segredo-das-corridas-da-estrutura-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { path } = L;
const A = require(path.join(L.API, "shared/estruturaAgenda"));

const SEDE = "Sede E2E410", VN = "Vila Nova E2E410", MS = "Monte Sião E2E410", BE = "Betel E2E410";
const M = { debora: 997001, raquel: 997002, lia: 997003, davi: 997004, joao: 997005, beto: 997006 };
const TOKENS = {
  local: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  sede: () => L.LIDER(M.raquel, ["estrutura"], [SEDE]),
  localMS: () => L.LIDER(M.lia, ["estrutura"], [MS]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};

// o processo filho: espera o instante T0 e faz UMA chamada
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("EstruturaAgenda/index.js", { metodo: "POST", binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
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
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  if (process.env.E2E_RCSI !== "0") {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    ok((await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL)");
  }
  const G = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaAgenda/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: typeof quem === "function" ? quem() : TOKENS[quem](), corpo });
  const hoje = L.hojeBr();

  await L.aplicarMigracao(228);   // os avisos dos pedidos (#235)
  console.log("== o esquema da 410 ==");
  for (const t of ["EstruturaAgendaVersoes", "EstruturaAgendaCultos", "EstruturaAgendaDomingos", "EstruturaCeiasGerais", "EstruturaAgendaPedidos", "EstruturaCultosAcrescentados"]) {
    ok((await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = @t", { t })) === 1, `a tabela ${t} existe (a 410 rodou duas vezes)`);
  }
  ok((await escalar("SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'UX_EstruturaAgendaVersoes_Rascunho', N'UX_EstruturaCeiasGerais_Sabado', N'UX_EstruturaAgendaPedidos_Aberto', N'UX_EstruturaAgendaCultos_PorDomingo')")) === 4,
    "os índices únicos: um rascunho, um sábado por ceia, um pedido aberto por culto, um culto que muda a cada domingo");

  // o cenário (as tabelas da agenda limpas: este roteiro é dono delas)
  await q(`DELETE FROM EstruturaAgendaPedidos; DELETE FROM EstruturaCultosAcrescentados; DELETE FROM EstruturaCeiasGerais; DELETE FROM EstruturaAgendaDomingos;
           DELETE FROM EstruturaAgendaCultos; DELETE FROM EstruturaAgendaVersoes;
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997001 AND 997099; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997001 AND 997099;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E410%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E410%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área 1 E2E410', 1), (N'Área E2E410', 1), (N'Área B E2E410', 1)`);
  const area1 = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área 1 E2E410'");
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E410'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E410'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug) VALUES (@sede, 1, @a1, 1, N'sede-e2e410'), (@vn, 1, @a, 7, N'vila-nova-e2e410'),
           (@ms, 1, @a, 12, N'monte-siao-e2e410'), (@be, 1, @b, 3, N'betel-e2e410')`, { sede: SEDE, vn: VN, ms: MS, be: BE, a1: area1, a: areaA, b: areaB });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E410'")) c[r.Nome] = r.CongregacaoId;
  const sede = c[SEDE], vn = c[VN], ms = c[MS];
  const pessoa = (id, nome, cong, sexo = "M") => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01')`, { id, n: nome, c: cong, s: sexo });
  await pessoa(M.debora, "Débora Lima E2E410", vn, "F");
  await pessoa(M.raquel, "Raquel Moura E2E410", sede, "F");
  await pessoa(M.lia, "Lia Moura E2E410", ms, "F");
  await pessoa(M.davi, "Davi Teixeira E2E410", ms);
  await pessoa(M.joao, "João Silva E2E410", sede);
  await pessoa(M.beto, "Beto Alves E2E410", sede);
  const sec = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Secretário'");
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, 1, N'CONGREGACAO', @vn, @m, @ini, @fim)`,
    { c: sec, vn, m: M.debora, ini: `${hoje.slice(0, 4)}-01-01`, fim: `${hoje.slice(0, 4)}-12-31` });

  console.log("== as travas do banco ==");
  let erro = null;
  try { await q(`INSERT INTO EstruturaAgendaVersoes (Estado) VALUES (N'RASCUNHO'), (N'RASCUNHO')`); } catch (e) { erro = e; }
  ok(erro && (await escalar("SELECT COUNT(*) FROM EstruturaAgendaVersoes")) === 0, "dois rascunhos: o banco recusa");
  ok((await escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_EstruturaCeiasGerais_Sabado'")) === 0,
    "o CHECK do sábado saiu (a 414: a regra configurável põe a ceia geral em qualquer dia)");
  erro = null;
  try { await q(`INSERT INTO EstruturaAgendaVersoes (Estado) VALUES (N'MANDADA')`); } catch (e) { erro = e; }
  ok(!!erro, "a versão mandada sem o 'vale desde': o banco recusa");

  console.log("== quem pode ==");
  let r = await G("local", "GET", "padrao");
  ok(r.status === 403, "o local não abre a agenda padrão (403)", r.status);
  r = await G("semEstrutura", "GET", "congregacao", vn);
  ok(r.status === 403, "sem a permissão 'estrutura': 403", r.status);
  r = await G("local", "POST", "cultos", undefined, { dia: 3, hora: "19:00", nome: "Culto", paraQuem: "TODAS" });
  ok(r.status === 403 && (await escalar("SELECT COUNT(*) FROM EstruturaAgendaVersoes")) === 0, "o local não monta o padrão (403, nada gravado)");

  console.log("== a Geral monta a agenda padrão ==");
  r = await G("geral", "GET", "padrao");
  ok(r.status === 200 && r.body.rascunho === false && r.body.semana.length === 0 && r.body.ultimaMandada === null, "sem agenda ainda", JSON.stringify(r.body).slice(0, 200));
  ok(r.body.igrejas.sede === true && r.body.igrejas.congregacoes >= 3, "a Sede e as congregações contadas", JSON.stringify(r.body.igrejas));
  const SEMANA = [[0, "08:30", "Escola Bíblica Dominical", "TODAS", false], [0, "18:00", "Culto de domingo", "TODAS", true], [2, "19:30", "Culto de oração", "CONG", false],
    [3, "19:30", "Culto de oração", "SEDE", false], [4, "19:30", "Culto de ensino", "TODAS", false], [6, "19:30", "Culto de doutrina", "SEDE", false]];
  const chaves = [];
  for (const [dia, hora, nome, paraQuem, porDomingo] of SEMANA) {
    r = await G("geral", "POST", "cultos", undefined, { dia, hora, nome, paraQuem, porDomingo });
    ok(r.status === 201 && /^[0-9a-f-]{36}$/.test(r.body.chave), `entra no rascunho: ${nome} (${paraQuem})`, JSON.stringify(r.body));
    chaves.push(r.body.chave);
  }
  const K = { ebd: chaves[0], dom: chaves[1], oracaoCong: chaves[2], oracaoSede: chaves[3], ensino: chaves[4], doutrina: chaves[5] };
  r = await G("geral", "POST", "domingos", undefined, { domingos: [{ qual: "1", sede: "Culto da família", cong: "Culto da família" }, { qual: "2", sede: "Culto de missões", cong: "Culto de missões" },
    { qual: "3", sede: "Culto da vitória", cong: "Culto evangelístico" }, { qual: "4", sede: "Culto de louvor", cong: "Culto de louvor" },
    { qual: "ULTIMO", sede: "Santa Ceia (a ceia local)", cong: "Santa Ceia (a ceia local)", tardeHora: "15:00", tardeNome: "reunião do Ministério" }] });
  ok(r.status === 200, "os tipos dos domingos no rascunho", JSON.stringify(r.body));
  r = await G("geral", "GET", "padrao");
  ok(r.body.rascunho === true && r.body.semana.length === 6 && r.body.mudancas.length >= 6, "o rascunho com os 6 cultos e as mudanças em frases", r.body.mudancas.length);
  ok(r.body.mudancas.some((m) => m.texto === "entra a Escola Bíblica Dominical, domingo, 8h30, em todas as igrejas"), "a frase com o artigo certo");
  // o mês de hoje, dos domingos de hoje em diante (no começo de dezembro, por exemplo, só 3); o mês que vem, inteiro (corrigido em 08/12: dependia do dia)
  const restam = A.domingosDoMes(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))).filter((d) => d >= hoje).length;
  ok(r.body.comoFica.length === 3 && r.body.comoFica[0].domingos.length === restam && r.body.comoFica[1].domingos.length >= 4, "como fica nos próximos 3 meses, nas congregações",
    `${r.body.comoFica.map((m) => m.domingos.length)} (restam ${restam})`);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaAgendaVersoes WHERE Estado = N'RASCUNHO'")) === 1, "um rascunho só");
  r = await G("local", "GET", "congregacao", vn);
  ok(r.status === 200 && r.body.temAgenda === false && r.body.padrao.length === 0, "a congregação não vê o rascunho", JSON.stringify(r.body).slice(0, 160));
  r = await G("geral", "POST", "mandar");
  ok(r.status === 200 && r.body.valeDesde === A.proximoDomingo(hoje), "mandada: vale a partir do próximo domingo", JSON.stringify(r.body));
  r = await G("geral", "POST", "mandar");
  ok(r.status === 409, "mandar de novo, sem mudança: 409", r.status);
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaAgendaVersoes'")) >= 1, "a trilha do 'Mandar'");

  console.log("== cada igreja recebe só os cultos dela ==");
  r = await G("local", "GET", "congregacao", vn);
  ok(r.status === 200 && r.body.temAgenda === true && r.body.valeDesde === A.proximoDomingo(hoje), "a congregação vê a agenda que vem (vale a partir de domingo)", r.body.valeDesde);
  // a agenda passa a valer desde já, e o mês inteiro (com 14 dias, do dia 22 em diante faltavam domingos no mês)
  await q(`UPDATE EstruturaAgendaVersoes SET ValeDesde = DATEADD(DAY, -35, CAST(@h AS DATE)) WHERE Estado = N'MANDADA'`, { h: hoje });
  r = await G("local", "GET", "congregacao", vn);
  ok(r.body.padrao.map((x) => x.chave).join() === [K.ebd, K.dom, K.oracaoCong, K.ensino].join(), "Vila Nova: os 4 de todas e das congregações", r.body.padrao.map((x) => x.nome).join(" | "));
  ok(r.body.fora.length === 2 && r.body.fora.map((x) => x.dia).join() === "3,6", "os 2 só da Sede (quarta e sábado) contados para a nota");
  ok(r.body.mes.domingos.length >= 4 && r.body.mes.domingos.at(-1).qual === "ULTIMO" && r.body.mes.domingos.at(-1).nome === "Santa Ceia (a ceia local)", "o último domingo do mês é a Santa Ceia",
    JSON.stringify(r.body.mes.domingos.at(-1)));
  ok(r.body.mes.domingos.at(-1).tarde && r.body.mes.domingos.at(-1).tarde.hora === "15:00", "e à tarde, a reunião do Ministério");
  ok(typeof r.body.site === "string" && /Quinta, 19h30: Culto de ensino/.test(r.body.site) && !/Culto de doutrina/.test(r.body.site), "o texto do site com os cultos dela", r.body.site);
  r = await G("sede", "GET", "congregacao", sede);
  ok(r.body.congregacao.ehSede === true && r.body.padrao.length === 5 && !r.body.padrao.some((x) => x.chave === K.oracaoCong), "a Sede: os 5 dela, sem a oração das congregações");
  ok(r.body.mes.domingos.some((d) => d.qual === "3" && d.nome === "Culto da vitória"), "a Sede: o 3º domingo dela (Culto da vitória)");
  r = await G("localMS", "GET", "congregacao", vn);
  const fora404 = r;
  r = await G("local", "GET", "congregacao", 99999999);
  ok(fora404.status === 404 && r.status === 404 && JSON.stringify(fora404.body) === JSON.stringify(r.body), "a congregação de fora e a que não existe: o MESMO 404");

  console.log("== o pedido de mudança ==");
  r = await G("local", "POST", "pedir", vn, { chave: K.ensino, oQue: "HORA", novaHora: "20:00", motivo: "Muitos irmãos saem do turno às 19h e não chegam a tempo." });
  ok(r.status === 201 && r.body.etiqueta === "pedido: 20h", "Vila Nova pede: o culto de ensino às 20h", JSON.stringify(r.body));
  const pedHora = r.body.pedidoId;
  r = await G("local", "POST", "pedir", vn, { chave: K.ensino, oQue: "NAO_FAZER", motivo: "outro" });
  ok(r.status === 409, "um pedido aberto por culto (409)", r.status);
  r = await G("local", "POST", "pedir", vn, { chave: K.oracaoSede, oQue: "NAO_FAZER", motivo: "x" });
  ok(r.status === 404, "o culto só da Sede não é de Vila Nova: 404", r.status);
  r = await G("localMS", "POST", "pedir", vn, { chave: K.ensino, oQue: "HORA", novaHora: "21:00", motivo: "x" });
  ok(r.status === 404, "Monte Sião não pede por Vila Nova: 404", r.status);
  r = await G("local", "POST", "pedir", vn, { chave: K.ensino, oQue: "HORA", novaHora: "19:30", motivo: "x" });
  ok(r.status === 400 || r.status === 409, "a mesma hora (ou o pedido já aberto): recusa", r.status);
  r = await G("local", "GET", "congregacao", vn);
  const ensino = r.body.padrao.find((x) => x.chave === K.ensino);
  ok(ensino.pedido && ensino.pedido.etiqueta === "pedido: 20h" && ensino.hora === "19:30", "a etiqueta do pedido esperando a Geral; vale o padrão até ela responder", JSON.stringify(ensino));
  r = await G("geral", "GET", "pedidos");
  const p1 = r.body.pedidos.find((x) => x.id === pedHora);
  ok(p1 && p1.doPadrao === "Quinta, 19h30 · Culto de ensino" && p1.resumo === "passar para as 20h" && p1.congregacao.nome === VN, "a Geral vê o pedido", JSON.stringify(p1));
  ok(p1 && /Débora Lima/.test(p1.pedidoPor) && p1.papel === "1º secretário", "quem pediu e o cargo dela", JSON.stringify(p1 && [p1.pedidoPor, p1.papel]));
  r = await G("local", "POST", "responder", pedHora, { aceitar: true });
  ok(r.status === 403, "o local não responde (403)", r.status);
  r = await G("geral", "POST", "responder", pedHora, { aceitar: false, motivo: "" });
  ok(r.status === 400, "recusar sem o motivo: 400", r.status);
  r = await G("geral", "POST", "responder", pedHora, { aceitar: true });
  ok(r.status === 200 && r.body.estado === "ACEITO", "a Geral aceita", JSON.stringify(r.body));
  r = await G("geral", "POST", "responder", pedHora, { aceitar: false, motivo: "x" });
  ok(r.status === 409, "responder de novo: 409", r.status);
  r = await G("local", "GET", "congregacao", vn);
  const ensino2 = r.body.padrao.find((x) => x.chave === K.ensino);
  ok(ensino2.hora === "20:00" && ensino2.eraHora === "19:30" && ensino2.mudou === true && !ensino2.pedido, "aceito: só Vila Nova muda para as 20h", JSON.stringify(ensino2));
  ok(/Quinta, 20h: Culto de ensino/.test(r.body.site), "o site de Vila Nova mostra as 20h", r.body.site);
  r = await G("localMS", "GET", "congregacao", ms);
  ok(r.body.padrao.find((x) => x.chave === K.ensino).hora === "19:30", "Monte Sião continua no padrão (19h30)");
  r = await G("local", "POST", "pedir", vn, { chave: K.dom, oQue: "TIPO_DOMINGO", domingo: "3", novoNome: "Culto de jovens", motivo: "Os jovens dirigem o culto do 3º domingo desde 2024." });
  ok(r.status === 201, "Vila Nova pede o tipo do 3º domingo", JSON.stringify(r.body));
  const pedTipo = r.body.pedidoId;
  r = await G("geral", "GET", "pedidos");
  const p2 = r.body.pedidos.find((x) => x.id === pedTipo);
  ok(p2 && p2.doPadrao === "3º domingo, 18h · Culto evangelístico" && p2.eraNome === "Culto evangelístico", "o pedido diz o tipo de agora (o das congregações)", JSON.stringify(p2 && p2.doPadrao));
  r = await G("geral", "POST", "responder", pedTipo, { aceitar: false, motivo: "O 3º domingo é o evangelístico em todas as congregações." });
  ok(r.status === 200 && r.body.estado === "RECUSADO", "a Geral recusa com o motivo");
  r = await G("local", "GET", "congregacao", vn);
  const dom = r.body.padrao.find((x) => x.chave === K.dom);
  ok(dom.recusa && /evangelístico em todas/.test(dom.recusa.motivo) && !dom.pedido, "a secretaria vê o motivo da recusa", JSON.stringify(dom.recusa));

  console.log("== os acrescentados e o 'Está tudo certo' ==");
  r = await G("local", "POST", "acrescentar", vn, { dia: 6, hora: "19:30", nome: "Jovens", repete: "1_3" });
  ok(r.status === 201, "Vila Nova acrescenta: entra na hora", JSON.stringify(r.body));
  const acr = r.body.id;
  r = await G("local", "POST", "acrescentar", vn, { dia: 9, hora: "19:30", nome: "x", repete: "SEMANA" });
  ok(r.status === 400, "o dia que não existe: 400", r.status);
  r = await G("local", "GET", "congregacao", vn);
  ok(r.body.acrescentados.length === 1 && r.body.acrescentados[0].repeteTexto === "1º e 3º sábados" && /Sábado, 19h30: Jovens/.test(r.body.site), "o acrescentado na lista e no site");
  r = await G("geral", "GET", "pedidos");
  ok(r.body.acrescentadosDaSemana.some((x) => x.id === acr && x.congregacao === VN), "a Geral vê: acrescentado nesta semana");
  r = await G("local", "POST", "acrescentado", acr, { dia: 6, hora: "20:00", nome: "Jovens", repete: "1_3" });
  ok(r.status === 200, "Vila Nova muda o acrescentado");
  r = await G("localMS", "POST", "tirar-acrescentado", acr);
  ok(r.status === 404, "Monte Sião não tira o de Vila Nova: 404", r.status);
  r = await G("pastor", "GET", "area", areaA);
  const linhaVN = r.body.congregacoes && r.body.congregacoes.find((x) => x.id === vn);
  ok(r.status === 200 && linhaVN && linhaVN.acrescentados === 1 && linhaVN.aceito === "aceito: quinta, 20h", "a área acompanha: 1 acrescentado e a mudança aceita", JSON.stringify(linhaVN));
  r = await G("local", "GET", "area", areaA);
  ok(r.status === 404, "o local não abre a área inteira: 404", r.status);
  r = await G("local", "POST", "tirar-acrescentado", acr);
  ok(r.status === 200, "Vila Nova tira o acrescentado");
  r = await G("local", "POST", "tirar-acrescentado", acr);
  ok(r.status === 404, "tirar de novo: 404", r.status);
  r = await G("local", "POST", "conferir", vn);
  ok(r.status === 200 && r.body.conferidoEm === hoje && (await escalar("SELECT DadosConferidosPor FROM Congregacoes WHERE CongregacaoId = @id", { id: vn })) === M.debora,
    "'Está tudo certo': a data e quem conferiu", JSON.stringify(r.body));
  r = await G("localMS", "POST", "conferir", vn);
  ok(r.status === 404, "Monte Sião não confere por Vila Nova: 404", r.status);

  console.log("== a ceia geral no sábado ==");
  // o sábado antes do último domingo do mês que vem
  const prox = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 1));
  const doms = A.domingosDoMes(prox.getUTCFullYear(), prox.getUTCMonth() + 1);
  const sabado = A.somaDias(doms.at(-1), -1);
  r = await G("local", "POST", "ceias", undefined, { sabado, hora: "19:00", onde: "Na Sede" });
  ok(r.status === 403, "o local não marca a ceia geral (403)", r.status);
  r = await G("geral", "POST", "ceias", undefined, { sabado, hora: "19:00", onde: "Na Sede" });
  ok(r.status === 201 && r.body.domingo === doms.at(-1), "a Geral marca a ceia geral no sábado", JSON.stringify(r.body));
  const ceia = r.body.ceiaId;
  r = await G("geral", "POST", "ceias", undefined, { sabado, hora: "18:00", onde: "Na Sede" });
  ok(r.status === 409, "o mesmo sábado de novo: 409", r.status);
  // desde a r36-agenda, qualquer dia: no último domingo, a ceia local daquele domingo sai; noutra semana, continua (domingo null)
  r = await G("geral", "POST", "ceias", undefined, { sabado: doms.at(-1), hora: "19:00", onde: "Na Sede" });
  ok(r.status === 201 && r.body.domingo === doms.at(-1), "no próprio último domingo: aceita, e aquele domingo fica sem a ceia local", JSON.stringify(r.body));
  ok((await G("geral", "POST", "desmarcar-ceia", undefined, { ceiaId: r.body.ceiaId })).status === 200, "e desmarca");
  r = await G("geral", "POST", "ceias", undefined, { sabado: A.somaDias(doms[0], -1), hora: "19:00", onde: "Na Sede" });
  ok(r.status === 201 && r.body.domingo === null, "o sábado antes do 1º domingo: aceita, e a ceia local continua (domingo null)", JSON.stringify(r.body));
  ok((await G("geral", "POST", "desmarcar-ceia", undefined, { ceiaId: r.body.ceiaId })).status === 200, "e desmarca");
  r = await G("geral", "POST", "ceias", undefined, { sabado: A.somaDias(hoje, -1), hora: "19:00", onde: "Na Sede" });
  ok(r.status === 400, "o dia que já passou: 400", r.status);
  r = await G("local", "GET", "congregacao", vn);
  const alt = r.body.proximos.flatMap((m) => m.domingos).find((d) => d.data === doms.at(-1));
  ok(alt && alt.alternativo === true && alt.nome === "Culto local (o culto alternativo)" && alt.tarde && alt.ceiaGeral.sabado === sabado,
    "no domingo seguinte, o culto local comum, sem ceia local; a reunião da tarde continua", JSON.stringify(alt));
  ok(r.body.fds && r.body.fds.data === doms.at(-1), "o fim de semana da ceia geral para o cartão", JSON.stringify(r.body.fds));
  r = await G("geral", "GET", "ceias");
  ok(r.status === 200 && r.body.ceias.some((x) => x.ceiaId === ceia), "a lista das ceias gerais");
  r = await G("geral", "POST", "desmarcar-ceia", undefined, { ceiaId: ceia });
  ok(r.status === 200, "desmarcar");
  r = await G("geral", "POST", "desmarcar-ceia", undefined, { ceiaId: ceia });
  ok(r.status === 404, "desmarcar de novo: 404", r.status);
  r = await G("geral", "POST", "ceias", undefined, { sabado, hora: "19:00", onde: "Na Sede" });
  ok(r.status === 201, "o sábado desmarcado pode ser marcado de novo");

  console.log("== o rascunho não aparece até 'Mandar'; o pedido aceito continua ==");
  r = await G("geral", "POST", "cultos", undefined, { chave: K.oracaoSede, dia: 3, hora: "19:00", nome: "Culto de oração", paraQuem: "SEDE" });
  ok(r.status === 200, "a Geral muda a oração da Sede para as 19h (no rascunho)", JSON.stringify(r.body));
  r = await G("geral", "POST", "tirar-culto", undefined, { chave: K.doutrina });
  ok(r.status === 200, "e tira o culto de doutrina (no rascunho)");
  r = await G("geral", "GET", "padrao");
  ok(r.body.rascunho === true && r.body.mudancas.map((m) => m.texto).join(" | ") === "o Culto de oração de quarta, só da Sede, passa das 19h30 para as 19h | sai o Culto de doutrina de sábado, só da Sede",
    "as mudanças do rascunho em frases", r.body.mudancas.map((m) => m.texto).join(" | "));
  ok(r.body.semana.find((x) => x.chave === K.oracaoSede).mudanca.era === "19h30", "a linha mudada diz o que era");
  r = await G("sede", "GET", "congregacao", sede);
  ok(r.body.padrao.find((x) => x.chave === K.oracaoSede).hora === "19:30", "a Sede ainda vê 19h30 (o rascunho não foi mandado)");
  r = await G("geral", "POST", "mandar");
  ok(r.status === 200 && r.body.mudancas === 2, "mandada a agenda nova", JSON.stringify(r.body));
  await q(`UPDATE EstruturaAgendaVersoes SET ValeDesde = DATEADD(DAY, -7, CAST(@h AS DATE)) WHERE VersaoId = @v`, { h: hoje, v: r.body.versaoId });
  r = await G("sede", "GET", "congregacao", sede);
  ok(r.body.padrao.find((x) => x.chave === K.oracaoSede).hora === "19:00" && !r.body.padrao.some((x) => x.chave === K.doutrina), "valendo: a Sede às 19h, sem o culto de doutrina");
  r = await G("local", "GET", "congregacao", vn);
  ok(r.body.padrao.find((x) => x.chave === K.ensino).hora === "20:00", "a mudança aceita de Vila Nova continua na agenda nova (a mesma chave)");

  console.log("== lixo (400, nunca 500) ==");
  let quinhentos = 0;
  const LIXOS = [null, "", "x", 0, -1, 1.5, [], {}, "<script>", "'; DROP TABLE Congregacoes; --", "9".repeat(40), { a: 1 }, true, "2027-02-30", "25:61"];
  for (const v of LIXOS) {
    const pedidos = [
      ["geral", "POST", "cultos", undefined, { dia: v, hora: v, nome: v, paraQuem: v, chave: v }],
      ["geral", "POST", "domingos", undefined, { domingos: v }],
      ["geral", "POST", "ceias", undefined, { sabado: v, hora: v, onde: v, ceiaId: v }],
      ["geral", "POST", "tirar-culto", undefined, { chave: v }],
      ["geral", "POST", "desmarcar-ceia", undefined, { ceiaId: v }],
      ["geral", "POST", "responder", v, { aceitar: v, motivo: v }],
      ["local", "POST", "pedir", vn, { chave: v, oQue: v, novaHora: v, novoDia: v, domingo: v, novoNome: v, motivo: v }],
      ["local", "POST", "pedir", vn, { chave: K.ebd, oQue: "DIA", novoDia: v, motivo: v }],
      ["local", "POST", "acrescentar", vn, { dia: v, hora: v, nome: v, repete: v }],
      ["local", "GET", "congregacao", v],
      ["local", "POST", "acrescentado", v, { dia: v }]
    ];
    for (const p of pedidos) { const x = await G(...p); if (x.status >= 500) { quinhentos++; console.log("  500:", p[2], JSON.stringify(v)); } }
  }
  ok(quinhentos === 0, "nenhum lixo vira 500", quinhentos);
  ok((await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Nome LIKE N'%E2E410'")) === 4, "nada foi apagado pelo lixo");

  console.log("== as corridas ==");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaAgendaVersoes WHERE Estado = N'RASCUNHO'")) === 0, "antes: nenhum rascunho");
  let rs = await disparar([
    { quem: "geral", acao: "cultos", corpo: { dia: 5, hora: "19:30", nome: "Culto de jovens", paraQuem: "TODAS" } },
    { quem: "geral", acao: "cultos", corpo: { dia: 1, hora: "19:30", nome: "Círculo de oração", paraQuem: "CONG" } }
  ]);
  ok(rs.every((x) => x.ok && x.status === 201), "dois cultos ao mesmo tempo, sem rascunho: os dois entram", JSON.stringify(rs.map((x) => x.status)));
  ok((await escalar("SELECT COUNT(*) FROM EstruturaAgendaVersoes WHERE Estado = N'RASCUNHO'")) === 1, "um rascunho só");
  ok((await escalar(`SELECT COUNT(*) FROM EstruturaAgendaCultos c JOIN EstruturaAgendaVersoes v ON v.VersaoId = c.VersaoId WHERE v.Estado = N'RASCUNHO'`)) === 7,
    "o rascunho tem os 5 copiados e os 2 novos");
  r = await G("local", "POST", "pedir", vn, { chave: K.ebd, oQue: "HORA", novaHora: "09:00", motivo: "A EBD começa às 9h em Vila Nova." });
  const pedCorrida = r.body.pedidoId;
  rs = await disparar([
    { quem: "geral", acao: "responder", id: String(pedCorrida), corpo: { aceitar: true } },
    { quem: "geral", acao: "responder", id: String(pedCorrida), corpo: { aceitar: false, motivo: "não" } }
  ]);
  ok(rs.every((x) => x.ok && x.status < 500), "sem erro 500", JSON.stringify(rs.map((x) => x.status)));
  ok(rs.filter((x) => x.status === 200).length === 1 && rs.filter((x) => x.status === 409).length === 1, "uma resposta fica; a outra recebe 409", JSON.stringify(rs.map((x) => x.status)));
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaAgendaPedidos' AND RegistroId = @id AND Acao = N'UPDATE'", { id: pedCorrida })) === 1, "uma linha só na trilha");
}

if (process.argv[2] === "filho") filho();
else principal().then(() => L.fim("e2e-410 (a Estrutura: a agenda)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
