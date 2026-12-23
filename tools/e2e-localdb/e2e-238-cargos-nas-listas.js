// e2e-238-cargos-nas-listas.js — O CARGO POSTO NA ESTRUTURA VALE NAS LISTAS DA CONGREGAÇÃO (#238), contra o SQL Server de verdade. Só dados de mentira.
// Repete os casos do estudo da #227 com os cargos postos SÓ pela Estrutura, pelas rotas de verdade (a posse, a entrada e o aceite do termo):
//  - a entrega e a devolução do bloco pela matrícula, a lista do "Entregue a" e o papel de quem marca a folha; o pré-cadastro lançado pela liderança; o aviso
//    de transferência à secretaria do destino; as assinaturas do mural; o dirigente na lista de congregações, no catálogo e no site;
//  - os negativos, em cada leitor: quem está nos dois cadastros (uma vez só), o termo por aceitar, o mandato que ainda não começou, o que venceu, o trocado,
//    o suspenso (a medida cautelar), quem saiu do cargo por licença, menos de 90 dias de membro, fora do rol ativo e o cargo de outra congregação;
//  - o cadastro antigo continua valendo sozinho, e o de quem já saiu (pela Estrutura) não aparece mais;
//  - o site mostra do dirigente só o nome, os mesmos campos de antes, e nada muda para quem entra sem sessão.
// Base: cenario-prod (todas as migrações da main): `BASE=cenario-prod bash rodar.sh roteiro e2e-238-cargos-nas-listas.js`. Relógio em 03/02/2027.
process.env.AUTH_SECRET = "segredo-do-roteiro-238-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2027-02-03T15:00:00Z");
const L = require("./lib");
const { q, escalar, ok, path, API } = L;
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));

const VN = "Vila Nova E238", MS = "Monte Sião E238", LB = "Liberdade E238", SE = "Serrinha E238";
const M = { adm: 998200, dir: 998201, tes1: 998202, sec: 998203, doisCadastros: 998204, naoAceitou: 998205, semCargo: 998206, lider: 998207, foraDoRol: 998208,
  futuro: 998211, vencido: 998212, trocado: 998213, suspenso: 998214, licenca: 998215, novato: 998216, erro: 998217,
  dirMS: 998221, antigoMS: 998222, tesAntigoMS: 998223, sec1MS: 998224, sec2MS: 998225, secAntigoMS: 998226, secJovensMS: 998227, secReunioesMS: 998228,
  dirLB: 998231, tesVelhoLB: 998232, tesDeNovoLB: 998233, secVelhoLB: 998234, secDeNovoLB: 998235, dirVencidoSE: 998241, pastorDaArea: 998251 };
const nome = (k) => `Pessoa ${k} E238`;
const SENHA = "Senha do roteiro 238";
let ip = 0;
const H = () => ({ "x-forwarded-for": `177.52.${ip >> 8}.${ip++ & 255}`, "user-agent": "roteiro238" });
const rota = (f, acao, token, metodo = "GET", corpo, query = {}, extra = {}) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, binding: { acao, ...extra }, headers: H() });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || null).slice(0, 260)}`;
const quem = (id) => Object.keys(M).find((k) => M[k] === Number(id)) || String(id);
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const mais = (dias) => new Date(Date.parse(`${L.hojeBr()}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

(async () => {
  const pool = await L.obterPool();
  const hoje = L.hojeBr();
  await L.aplicarMigracao(218);   // a base cenario-prod é de antes dela (o mural lê o mês refeito)
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E238', 1)");
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E238'");
  const cong = {};
  let numero = 7238;
  for (const n of [VN, MS, LB, SE]) {
    await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug) VALUES (@n, 1, @a, @num, @s)", { n, a: area, num: numero, s: `e238-${numero++}` });
    cong[n] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  }
  const vn = cong[VN], ms = cong[MS], lb = cong[LB], se = cong[SE];
  const lugarDe = (k) => (k.endsWith("MS") ? ms : k.endsWith("LB") ? lb : k.endsWith("SE") ? se : vn);
  for (const [k, id] of Object.entries(M)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', @adm)`, { id, n: nome(k), c: lugarDe(k), adm: k === "novato" ? mais(-30) : "2020-01-01" });
  }
  for (const k of ["dir", "tes1", "sec", "doisCadastros"]) await A("shared/senhaPessoa").gravarSenha(pool, M[k], SENHA);
  const adm = L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "catalogos"]), geralFin = L.GERAL(M.adm, ["financeiro"]);

  // ---- o cenário, pelas rotas: os cargos SÓ pela Estrutura ----
  const cargo = (c, n = "CONGREGACAO") => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n, c });
  const por = async (c, m, lugar, posicao = 1) => rota("Estrutura", "mandatos", adm, "POST", { cargoId: await cargo(c), posicao, lugar: { tipo: "CONGREGACAO", id: lugar }, membroId: m, inicio: hoje });
  const entrar = async (m) => (await rota("AuthEntrar", undefined, undefined, "POST", { matricula: m, senha: SENHA })).body;
  for (const [k, c, posicao] of [["dir", "Dirigente", 1], ["tes1", "Tesoureiro", 1], ["sec", "Secretário", 1], ["doisCadastros", "Tesoureiro", 2]]) {
    const r = await por(c, M[k], vn, posicao);
    const e = await entrar(M[k]);
    const a = await rota("EstruturaTermos", "meu", e.token, "POST", { frase: true, senha: SENHA }, {}, { id: String(r.body.termoId) });
    ok(r.status === 201 && a.status === 200, `a Geral põe ${k} e a pessoa aceita o termo`, `${res(r)} / ${res(a)}`);
  }
  // os outros mandatos, direto no banco: cada um com o que falta ou o que acabou
  const mandato = async (k, c, { lugar = vn, posicao = 1, inicio = "2027-01-05", fim = "2027-12-31", aceito = true, encerrado = null, motivo = null, tipo = "CONGREGACAO", perfil = null } = {}) => {
    const id = Number((await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, EncerradoEm, Motivo, PerfilCargoId, MotivoDoAcesso)
      OUTPUT INSERTED.MandatoId AS id VALUES (@c, @p, @t, @l, @m, @i, @f, @e, @mo, @pf, @ma)`,
    { c: await cargo(c, tipo), p: posicao, t: tipo, l: lugar, m: M[k], i: inicio, f: fim, e: encerrado, mo: motivo, pf: perfil, ma: perfil ? "Ajuda no caixa (roteiro)" : null }))[0].id);
    const t = new L.sql.Transaction(pool); await t.begin();
    const termo = await A("shared/estruturaDb").criarTermoNaTransacao(t, id); await t.commit();
    if (aceito) await q("UPDATE EstruturaTermos SET AceitoEm = SYSUTCDATETIME(), AceitoComo = N'PESSOA', Texto = N'texto', Resumo = REPLICATE('0', 64) WHERE TermoId = @t", { t: termo });
    return id;
  };
  await mandato("naoAceitou", "Vice-dirigente", { aceito: false });
  await mandato("semCargo", "Outras funções com acesso", { perfil: await cargo("Tesoureiro") });
  await mandato("futuro", "Secretário", { posicao: 2, inicio: "2027-03-01" });
  await mandato("vencido", "Tesoureiro", { inicio: "2026-02-01", fim: "2026-12-31" });
  await mandato("trocado", "Dirigente", { inicio: "2027-01-05", encerrado: "2027-01-20", motivo: "TROCA" });
  await mandato("suspenso", "Vice-dirigente", { inicio: "2027-01-06" });
  await mandato("licenca", "Vice-dirigente", { inicio: "2027-01-07" });
  await mandato("novato", "Vice-dirigente", { inicio: "2027-01-08" });
  await mandato("foraDoRol", "Vice-dirigente", { inicio: "2027-01-09" });
  await mandato("erro", "Vice-dirigente", { inicio: "2027-01-10", encerrado: "2027-01-11", motivo: "ERRO" });
  await mandato("dirMS", "Dirigente", { lugar: ms });
  await mandato("sec1MS", "Secretário", { lugar: ms });
  await mandato("sec2MS", "Secretário", { lugar: ms, posicao: 2 });
  await mandato("tesVelhoLB", "Tesoureiro", { lugar: lb, inicio: "2026-02-01", fim: "2026-12-31" });
  await mandato("tesDeNovoLB", "Tesoureiro", { lugar: lb, posicao: 2, inicio: "2026-02-01", fim: "2026-12-31" });
  await mandato("secVelhoLB", "Secretário", { lugar: lb, encerrado: "2027-01-20", motivo: "TROCA" });
  await mandato("secDeNovoLB", "Secretário", { lugar: lb, posicao: 2, encerrado: "2027-01-20", motivo: "TROCA" });
  await mandato("dirVencidoSE", "Dirigente", { lugar: se, inicio: "2026-02-01", fim: "2026-12-31" });
  await mandato("pastorDaArea", "Pastor de área", { lugar: area, tipo: "AREA" });
  // o cadastro antigo (Permissões)
  const papel = async (n) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n });
  await q("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Líder de teste E238', N'CONGREGACAO', N'reunioes'), (N'Secretária de Jovens', N'CONGREGACAO', N'reunioes')");
  await q("IF NOT EXISTS (SELECT 1 FROM Papeis WHERE Nome = N'Secretário Local') INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Secretário Local', N'CONGREGACAO', N'pessoas')");
  const ANTES = "2026-05-10T15:00:00Z";   // dada antes de a pessoa sair do cargo; sem a data, dada hoje
  const antigo = async (k, p, lugar, em = null) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, CriadoEm) VALUES (@m, @p, 'CONGREGACAO', @l, ISNULL(CAST(@em AS DATETIME2), SYSUTCDATETIME()))",
    { m: M[k], p: await papel(p), l: lugar, em });
  await antigo("doisCadastros", "Tesoureiro Local", vn);
  await antigo("lider", "Líder de teste E238", vn);
  await antigo("foraDoRol", "Secretário Local", vn);
  await antigo("vencido", "Tesoureiro Local", vn, ANTES);       // saiu pela Estrutura, e ninguém tirou de Permissões
  await antigo("trocado", "Dirigente de Congregação", vn, ANTES);     // idem, trocado
  await antigo("erro", "Secretário Local", vn);                // posto por engano como vice: a secretaria dele, no antigo, continua
  await antigo("antigoMS", "Dirigente de Congregação", ms);    // nunca esteve na Estrutura; o dirigente de Monte Sião agora é outro
  await antigo("tesAntigoMS", "Tesoureiro Local", ms);         // só no antigo: continua valendo
  await antigo("dirLB", "Dirigente de Congregação", lb);       // Liberdade só tem o cadastro antigo
  await antigo("dirVencidoSE", "Dirigente de Congregação", se, ANTES);// o cargo dele venceu em 31/12: Serrinha está sem dirigente
  // o papel da secretaria trocada sai; o que só começa com "Secretári" (o dos jovens, o das reuniões) é outro cargo e fica
  await antigo("secAntigoMS", "Secretário Local", ms);
  await antigo("secJovensMS", "Secretária de Jovens", ms);
  await antigo("secReunioesMS", "Secretário de Reuniões", ms);
  // saíram do cargo (um venceu, o outro foi trocado): a linha de antes não conta; a dada DE NOVO depois da saída conta
  await antigo("tesVelhoLB", "Tesoureiro Local", lb, ANTES);
  await antigo("tesDeNovoLB", "Tesoureiro Local", lb);
  await antigo("secVelhoLB", "Secretário Local", lb, ANTES);
  await antigo("secDeNovoLB", "Secretário Local", lb);
  // a medida cautelar, a licença e a saída do rol ativo, pelo caminho de verdade
  const medida = await rota("GestaoMedidasCautelares", undefined, adm, "POST", { membroId: M.suspenso, motivo: "Conferência de mentira (roteiro)", suspenderAcessoSistema: true });
  ok(medida.status === 201, "a medida cautelar suspende o acesso de uma pessoa com cargo", res(medida));
  await A("shared/vacancia").encerrarVinculos(pool, L.sql, M.licenca, "LICENCA_CANDIDATURA");
  await q("UPDATE MembroReferencia SET Status = N'AFASTADO' WHERE MembroId = @m", { m: M.foraDoRol });

  const VALEM_EM_VN = ["dir", "tes1", "sec", "doisCadastros", "semCargo", "lider", "erro"];
  const NAO_VALEM = ["naoAceitou", "futuro", "vencido", "trocado", "suspenso", "licenca", "novato", "foraDoRol", "dirMS", "tesAntigoMS", "pastorDaArea"];

  // ---- 1. o bloco ----
  console.log("== 1. o bloco: a lista, a entrega e a devolução pela matrícula, o papel na folha ==");
  let r = await rota("FinBlocos", "lote", geralFin, "POST", { serie: 2027, primeiraFolha: 900001, totalFolhas: 1000 });
  ok((await rota("FinBlocos", "chegada", geralFin, "POST", { loteId: r.body.loteId, ateFolha: 901000 })).status === 200, "o lote de blocos chegou", res(r));
  const lista = async (c) => ((await rota("FinBlocos", "para-saida", geralFin, "GET", undefined, { congregacaoId: c })).body.pessoas || []).map((x) => [quem(x.membroId), x.papel]);
  let gente = await lista(vn);
  ok(gente.length === new Set(gente.map((x) => x[0])).size && igual(gente.map((x) => x[0]), VALEM_EM_VN), "o \"Entregue a\" de Vila Nova: quem tem cargo hoje, uma vez cada", gente);
  const papeis = Object.fromEntries(gente);
  ok(papeis.dir === "Dirigente" && papeis.tes1 === "1º tesoureiro" && papeis.sec === "1º secretário" && papeis.doisCadastros === "2º tesoureiro"
    && papeis.semCargo === "Sem cargo, perfil de tesoureiro" && papeis.lider === "Líder de teste E238", "com o cargo de cada um", papeis);
  gente = await lista(ms);
  ok(igual(gente.map((x) => x[0]), ["dirMS", "tesAntigoMS", "sec1MS", "sec2MS", "secJovensMS", "secReunioesMS"]),
    "em Monte Sião, quem tem o cargo novo, o tesoureiro que só está no antigo, a secretária de jovens e o das reuniões; o dirigente e o secretário de antes saíram", gente);
  gente = await lista(lb);
  ok(igual(gente.map((x) => x[0]), ["dirLB", "tesDeNovoLB", "secDeNovoLB"]), "em Liberdade, a linha antiga dada de novo depois da saída conta; a de antes, não", gente);
  let folha = 900001;
  const entregar = (m, c = vn) => { const f = folha; folha += 50; return rota("FinBlocos", "entregar", geralFin, "POST", { primeiraFolha: f, congregacaoId: c, pessoa: { membroId: m } }); };
  r = await entregar(M.tes1);
  ok(r.status === 200, "o bloco entregue ao 1º tesoureiro pela matrícula", res(r));
  for (const k of NAO_VALEM) { r = await entregar(M[k]); folha -= 50; ok(r.status === 422 && r.body.mensagem === "A pessoa escolhida não confere.", `a entrega a ${k} é recusada`, res(r)); }
  const naoExiste = await entregar(998999); folha -= 50;
  ok(naoExiste.status === 422 && naoExiste.body.mensagem === "A pessoa escolhida não confere.", "a matrícula que não existe: a mesma recusa", res(naoExiste));
  const marcar = async (k, token, f) => { const x = await rota("FinBlocos", "folha", token, "POST", { folha: f, oQueAconteceu: "cancelada", observacao: "Rasurada (roteiro)" });
    ok(x.status === 200, `${k} marca a folha ${f}`, res(x)); return escalar("SELECT PapelNaHora FROM FinFolhas WHERE Folha = @f", { f }); };
  let p = await marcar("o 1º tesoureiro", L.LIDER(M.tes1, ["financeiro"], [VN]), 900001);
  ok(p === `1º tesoureiro de ${VN}`, "o papel dele na folha", p);
  p = await marcar("o pastor de área", L.LIDER(M.pastorDaArea, ["financeiro"], [VN, MS, LB, SE], "AREA"), 900002);
  ok(p === "pastor de área da Área E238", "o papel do cargo da área na folha", p);
  p = await marcar("quem já saiu do cargo", L.LIDER(M.vencido, ["financeiro"], [VN]), 900003);
  ok(p === null, "quem já saiu do cargo fica só com o nome", p);
  r = await rota("FinBlocos", "devolver", geralFin, "POST", { primeiraFolha: 900001, pessoa: { membroId: M.vencido }, parcial: true, primeiraEmBranco: 900004 });
  ok(r.status === 422 && r.body.mensagem === "A pessoa escolhida não confere.", "a devolução por quem já saiu é recusada", res(r));
  r = await rota("FinBlocos", "devolver", geralFin, "POST", { primeiraFolha: 900001, pessoa: { membroId: M.sec }, parcial: true, primeiraEmBranco: 900004 });
  ok(r.status === 200, "a devolução pelo 1º secretário, pela matrícula", res(r));

  // ---- 2. o pré-cadastro ----
  console.log("== 2. o pré-cadastro lançado pela liderança ==");
  const origem = (k, c = vn, n = VN) => A("shared/preCadastroDb").origemDeQuemLanca(pool, { membroId: M[k], permissoes: [], escopoCongregacoes: [] }, { congregacaoId: c, nome: n });
  for (const k of VALEM_EM_VN) ok((await origem(k)) === "LIDER", `${k} lança em Vila Nova`);
  for (const k of NAO_VALEM) ok((await origem(k)) === null, `${k} não lança em Vila Nova`);
  ok((await origem("tes1", ms, MS)) === null, "o tesoureiro de Vila Nova não lança em Monte Sião");
  ok((await origem("secJovensMS", ms, MS)) === "LIDER" && (await origem("secReunioesMS", ms, MS)) === "LIDER" && (await origem("secAntigoMS", ms, MS)) === null,
    "em Monte Sião lançam a secretária de jovens e o das reuniões; o secretário de antes, não");
  ok((await origem("tesDeNovoLB", lb, LB)) === "LIDER" && (await origem("tesVelhoLB", lb, LB)) === null, "em Liberdade lança quem recebeu a linha de novo; quem só tem a de antes, não");
  const pre = (token) => rota("PreCadastros", undefined, token, "POST", { nome: "Pessoa Nova Do Roteiro", congregacaoId: vn });
  const doNaoAceitou = await pre(L.sessao(M.naoAceitou)), doTes = await pre(L.sessao(M.tes1));
  ok(doNaoAceitou.status === 403 && doTes.status !== 403, "pela rota: quem não aceitou o termo, 403; o tesoureiro passa da porta", `${res(doNaoAceitou)} / ${res(doTes)}`);

  // ---- 3. o aviso de transferência ----
  console.log("== 3. o aviso de transferência à secretaria do destino ==");
  const avisados = async (c, ref) => {
    await A("shared/transferenciasDb").avisar(pool, A("shared/notificacoes").criarNotificacao, "PEDIDO_PENDENTE", { destinoId: c, destinoNome: "Destino", origemNome: "Origem", pessoaNome: "Pessoa", transferenciaId: ref });
    return (await q("SELECT DestinatarioMembroId AS m FROM Notificacoes WHERE RegraChave = N'TRANSFERENCIA_PARA_ACEITAR' AND ReferenciaId = @r", { r: ref })).map((x) => quem(x.m));
  };
  let av = await avisados(vn, 9982381);
  ok(igual(av, ["dir", "sec", "erro"]), "chega a quem cuida do cadastro em Vila Nova (o dirigente, o 1º secretário, a secretaria do antigo), uma vez cada; nunca à tesouraria", av);
  av = await avisados(ms, 9982382);
  ok(igual(av, ["dirMS", "sec1MS", "sec2MS"]), "em Monte Sião, ao dirigente e aos secretários de agora; nunca ao secretário de antes nem aos outros papéis", av);

  // ---- 4. o mural ----
  console.log("== 4. as assinaturas do mural ==");
  let n = 0;
  const fechar = (c) => q(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, Situacao,
      MandadoPor, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo, CodigoMural, Arrecadado, Despesas, Liquido, ParteGeral)
    VALUES (@c, '2027-01-01', 1, '2027-01-01', '2027-01-31', 0, 0, 0, 0, 0, 0, 0, 0, 1, N'ACEITO', @por, 0, @por, SYSUTCDATETIME(), 2027, @n, @cod, @mur, 0, 0, 0, 0)`,
  { c, por: M.adm, n: 238000 + ++n, cod: `E238-A2B${n + 1}`, mur: `E238-C2D${n + 1}` });
  const assinam = async (c) => { await fechar(c); const m = await rota("FinMural", "", geralFin, "GET", undefined, { congregacaoId: c, mes: "2027-01" });
    if (!m.body.mural) return res(m); return m.body.mural.assinaturas.map((a) => a.nome); };
  let as = await assinam(vn);
  ok(Array.isArray(as) && as.some((x) => /tes1 E238/.test(x || "")) && as.some((x) => /dir E238/.test(x || "")), "Vila Nova: o 1º tesoureiro e o dirigente de hoje", as);
  as = await assinam(ms);
  ok(Array.isArray(as) && as.some((x) => /tesAntigoMS E238/.test(x || "")) && as.some((x) => /dirMS E238/.test(x || "")), "Monte Sião: a tesouraria do cadastro antigo e o dirigente novo", as);
  as = await assinam(se);
  ok(Array.isArray(as) && !as.some((x) => /dirVencidoSE/.test(x || "")), "Serrinha: o dirigente cujo cargo venceu não assina", as);

  // ---- 5. o dirigente na lista, no catálogo e no site ----
  console.log("== 5. o dirigente na lista de congregações, no catálogo e no site ==");
  const ESPERADO = { [vn]: nome("dir"), [ms]: nome("dirMS"), [lb]: nome("dirLB"), [se]: null };
  const confere = (linhas, onde) => { for (const c of [vn, ms, lb, se]) { const x = linhas.filter((y) => Number(y.congregacaoId) === c);
    ok(x.length === 1 && x[0].dirigenteAtual === ESPERADO[c], `${onde}: ${ESPERADO[c] || "sem dirigente"}`, x.map((y) => y.dirigenteAtual)); } };
  confere((await rota("GestaoCongregacoes", undefined, adm)).body, "a lista de congregações");
  confere((await rota("GestaoCatalogos", undefined, adm, "GET", undefined, {}, { catalogo: "congregacoes" })).body, "o catálogo");
  const site = await rota("CongregacoesPublico", undefined, undefined);
  confere(site.body, "o site, sem sessão");
  const CAMPOS = ["bairro", "cep", "cidade", "congregacaoId", "dirigenteAtual", "endereco", "estado", "fundacaoAno", "googleMapsPlaceQuery", "horarios", "lat", "lng", "mapsUrl", "nome", "notaEndereco", "slug"];
  ok(site.body.every((c) => igual(Object.keys(c), CAMPOS)), "o site mostra os mesmos campos de antes, nada além", Object.keys(site.body[0]));
  const uma = await rota("CongregacoesPublico", undefined, undefined, "GET", undefined, {}, { slug: "e238-7238" });
  ok(uma.status === 200 && uma.body.dirigenteAtual === nome("dir") && igual(Object.keys(uma.body), CAMPOS), "a página da congregação no site: o mesmo", res(uma));

  L.fim("e2e-238 (o cargo posto na Estrutura nas listas da congregação)");
})().catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
