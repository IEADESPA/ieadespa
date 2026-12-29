// e2e-433-estrutura-sem-cargo.js — a Estrutura (FASE 10, módulo 3), F6c: O ACESSO SEM CARGO, a exceção (r36-varios "dar"), contra o SQL Server de verdade.
// Só dados de mentira (nomes inventados). Prova:
//  - o esquema da 432 (o perfil e o motivo no mandato, os dois cargos fora da lista com o modelo OUTRAS, os motivos TIRADO e SUBIU, os índices filtrados);
//  - só a Secretaria Geral abre, busca, dá e tira (a congregação e a área: 403); dar pede a confirmação reforçada (428);
//  - as recusas: o perfil de outro nível, o lugar e a pessoa que não existem (404), fora de comunhão e sem os 90 dias (409), quem já tem cargo ou outro
//    acesso sem cargo ali (409); o lixo (400);
//  - dar cria o mandato do cargo fora da lista, com o perfil e o motivo, e o termo pendente; vale desde o aceite, com os módulos do perfil;
//  - os acessos de Vila Nova mostram "Sem cargo" (esperando o termo, depois "dado pela Geral"), e a diretoria, o painel e a posse não o contam como cargo;
//  - mudar o perfil derruba as sessões de quem tem o acesso sem cargo com ele; "Tirar" encerra hoje (TIRADO), derruba as sessões e tira o acesso.
// Roda sobre a base cenario-433 (desde a F6e): `BASE=cenario-433 bash rodar.sh roteiro e2e-433-estrutura-sem-cargo.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-acesso-sem-cargo-" + "x".repeat(24);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E433", PV = "Primavera E2E433", LB = "Liberdade E2E433", AREA = "Área E2E433", OUTRA = "Área Outra E2E433";
const M = { davi: 997301, abel: 997302, ana: 997303, hugo: 997304, novo: 997305, congregado: 997306, debora: 997307, saiu: 997308, samuel: 997309, marcos: 997310 };
const SENHA_ANA = "Senha da Ana Paula E2E433";
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.46.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E433" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 300)}`;
const TOKENS = {
  local: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, PV], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  geralVelho: () => L.auth.reassinarSessao({ membroId: M.samuel, via: "SENHA", fator: { via: "CHAVE", em: Date.now() - 11 * 60 * 1000 }, nivel: "GLOBAL",
    escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] })
};
const ROTA = (quem, metodo, binding, extra = {}) => chamarRota("Estrutura/index.js", { metodo, binding, token: TOKENS[quem](), ...extra });
const TELA = (quem) => ROTA(quem, "GET", { acao: "sem-cargo" });
const QUEM = (quem, busca) => ROTA(quem, "GET", { acao: "sem-cargo", id: "quem" }, { query: { busca } });
const DAR = (quem, corpo) => ROTA(quem, "POST", { acao: "sem-cargo" }, { corpo });
const TIRAR = (quem, mandatoId) => ROTA(quem, "POST", { acao: "sem-cargo", id: String(mandatoId) }, { corpo: {} });
const ACESSOS = (quem, query = {}) => ROTA(quem, "GET", { acao: "acessos" }, { query });
const POR = (quem, corpo) => ROTA(quem, "POST", { acao: "mandatos" }, { corpo });
const PERFIL = (quem, cargoId, modulos) => ROTA(quem, "POST", { acao: "perfis", id: String(cargoId) }, { corpo: { modulos } });
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
const ACEITAR = (token, termoId, senha) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termoId) }, token,
  corpo: { frase: true, senha }, headers: ip() });
const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");
const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const { lerAcessoDoCargo } = require(L.path.join(L.API, "shared/acessoPeloCargo"));
  const hoje = L.hojeBr();
  const ano = hoje.slice(0, 4);
  const FIM = `${ano}-12-31`;

  console.log("== o esquema da 432 ==");
  ok((await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name IN (N'PerfilCargoId', N'MotivoDoAcesso')")) === 2,
    "o mandato tem o perfil e o motivo do acesso sem cargo");
  const fora = await q(`SELECT Nivel, Ativo, TermoModelo FROM EstruturaCargos WHERE Nome = N'Outras funções com acesso' ORDER BY Nivel`);
  ok(fora.length === 2 && fora.every((c) => !c.Ativo && c.TermoModelo === "OUTRAS") && fora.map((c) => c.Nivel).join(",") === "AREA,CONGREGACAO",
    "os dois cargos fora da lista (a congregação e a área), inativos, com o modelo OUTRAS", JSON.stringify(fora));
  const ck = await escalar("SELECT definition FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo'");
  ok(/TIRADO/.test(ck) && /SUBIU/.test(ck) && /VENCIDO/.test(ck), "os motivos do fim ganham TIRADO e SUBIU (e o VENCIDO continua)", ck);
  const ix = await q(`SELECT name, filter_definition FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name LIKE N'UX_EstruturaMandatos_%' ORDER BY name`);
  ok(ix.length === 2 && ix.every((i) => /PerfilCargoId/.test(i.filter_definition || "")), "os dois índices únicos, filtrados pelo perfil", JSON.stringify(ix));

  // o cenário: a Área E2E433 (Vila Nova 7 e Primavera 8) e outra área (Liberdade 31)
  await q(`DELETE FROM Notificacoes WHERE DestinatarioMembroId BETWEEN 997301 AND 997399;
           DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997301 AND 997399);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997301 AND 997399;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997301 AND 997399; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997301 AND 997399;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997301 AND 997399;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E433%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E433%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1), (@o, 1)`, { a: AREA, o: OUTRA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: OUTRA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@pv, 1, @a, 8), (@lb, 1, @o, 31)`, { vn: VN, pv: PV, lb: LB, a: area, o: outra });
  const cong = (n) => escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  const vn = await cong(VN), pv = await cong(PV), lb = await cong(LB);
  const ha30dias = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  for (const [id, nome, c, titulo, situacao, status, admissao] of [
    [M.davi, "Davi Teixeira E2E433", pv, "PASTOR", "EM_COMUNHAO", "ATIVO", "2015-01-01"], [M.abel, "Abel Nogueira E2E433", vn, "PASTOR", "EM_COMUNHAO", "ATIVO", "2015-01-01"],
    [M.ana, "Ana Paula Reis E2E433", vn, null, "EM_COMUNHAO", "ATIVO", "2015-03-01"], [M.hugo, "Hugo Martins E2E433", pv, null, "EM_COMUNHAO", "ATIVO", "2018-05-01"],
    [M.novo, "Nelson Novo E2E433", vn, null, "EM_COMUNHAO", "ATIVO", ha30dias], [M.congregado, "Caio Congregado E2E433", vn, null, "CONGREGADO", "ATIVO", "2015-01-01"],
    [M.debora, "Débora Lima E2E433", vn, null, "EM_COMUNHAO", "ATIVO", "2015-01-01"], [M.saiu, "Silas Saiu E2E433", vn, null, "EM_COMUNHAO", "DESLIGADO", "2015-01-01"],
    [M.samuel, "Samuel Araújo E2E433", vn, "PASTOR", "EM_COMUNHAO", "ATIVO", "2015-01-01"], [M.marcos, "Marcos Vieira E2E433", lb, null, "EM_COMUNHAO", "ATIVO", "2015-01-01"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, @st, @si, @c, N'M', '1980-01-01', @ad, @t)`, { id, n: nome, st: status, si: situacao, c, ad: admissao, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro"),
    pastor: await cargo("AREA", "Pastor de área"), secArea: await cargo("AREA", "Secretário da área"), presidente: await cargo("GERAL", "Presidente") };
  const posse = async (quem, cargoId, posicao, tipo, id, membroId) => {
    const r = await POR(quem, { cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje });
    if (r.status !== 201) console.log("posse recusada", membroId, resumo(r));
    return r.body.mandatoId;
  };
  const mDavi = await posse("geral", K.pastor, 1, "AREA", area, M.davi);
  const mAbel = await posse("pastor", K.dir, 1, "CONGREGACAO", vn, M.abel);
  const mDebora = await posse("local", K.sec, 1, "CONGREGACAO", vn, M.debora);
  ok(!!mDavi && !!mAbel && !!mDebora, "o cenário: o pastor, o dirigente e a 1ª secretária de Vila Nova (de mentira)");

  console.log("== só a Secretaria Geral ==");
  const bom = (extra = {}) => ({ membroId: M.ana, perfilCargoId: K.sec, lugar: { tipo: "CONGREGACAO", id: vn }, fim: FIM,
    motivo: "Ajuda a secretaria de Vila Nova a conferir os membros que vieram da importação.", ...extra });
  for (const quem of ["local", "pastor"]) {
    const t = await TELA(quem), b = await QUEM(quem, "Ana"), d = await DAR(quem, bom()), x = await TIRAR(quem, mDebora);
    ok([t.status, b.status, d.status, x.status].every((s) => s === 403) && t.body.mensagem === "O acesso sem cargo, só a Secretaria Geral dá.",
      `${quem === "local" ? "o dirigente" : "o pastor de área"}: 403 em abrir, buscar, dar e tirar`, `${t.status} ${b.status} ${d.status} ${x.status}`);
  }
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId BETWEEN 997301 AND 997399 AND PerfilCargoId IS NOT NULL")) === 0, "nada foi dado");

  console.log("== a tela da Geral ==");
  const tela = await TELA("geral");
  const perfis = (tela.body.perfis || []);
  ok(tela.status === 200 && perfis.some((p) => p.cargoId === K.sec && p.rotulo === "Secretário (1º e 2º) · na congregação")
    && perfis.some((p) => p.cargoId === K.secArea && p.rotulo === "Secretário da área · na área") && !perfis.some((p) => /Outras funções/.test(p.nome))
    && !perfis.some((p) => p.nivel === "GERAL"), "os perfis: os cargos da lista da congregação e da área (sem os da Geral e sem os fora da lista)",
  JSON.stringify(perfis.map((p) => p.rotulo)));
  ok(tela.body.ateMaximo === FIM && (tela.body.lugares.congregacoes || []).some((c) => c.id === vn && c.numero === 7 && c.area === AREA)
    && (tela.body.lugares.areas || []).some((a) => a.id === area) && !(tela.body.semCargo || []).some((s) => s.membroId === M.ana),
  "o máximo é 31/12; os lugares (Vila Nova nº 7, da Área E2E433); ninguém de E2E433 com acesso sem cargo ainda", tela.body.ateMaximo);

  console.log("== a busca de Quem: a igreja toda ==");
  const bAna = await QUEM("geral", "Ana Paula Reis E2E");
  const bTodos = await QUEM("geral", "E2E433");
  const nomes = (bTodos.body.lista || []).map((x) => x.nome);
  ok(bAna.status === 200 && bAna.body.lista.length === 1 && bAna.body.lista[0].membroId === M.ana && bAna.body.lista[0].congregacao === VN,
    "a Ana Paula, de Vila Nova", resumo(bAna));
  ok(nomes.some((n) => /Marcos Vieira/.test(n)) && nomes.some((n) => /Hugo Martins/.test(n)) && !nomes.some((n) => /Silas Saiu|Caio Congregado/.test(n)),
    "a busca alcança a outra área (o Marcos, de Liberdade) e deixa de fora quem saiu e quem não está em comunhão", JSON.stringify(nomes));
  const bNovo = (bTodos.body.lista || []).find((x) => x.membroId === M.novo);
  ok(!!bNovo && /pode a partir de|90 dias/i.test(bNovo.aindaNaoPode || ""), "quem não tem os 90 dias aparece com a data em que poderá", bNovo && bNovo.aindaNaoPode);

  console.log("== as recusas ==");
  const velho = await DAR("geralVelho", bom());
  ok(velho.status === 428 && velho.body.confirmarCom === "CHAVE", "a confirmação passou de 10 minutos: 428", resumo(velho));
  const recusas = [
    ["o motivo curto", bom({ motivo: "ajuda" }), 400, /motivo/],
    ["o fim depois de 31/12", bom({ fim: `${Number(ano) + 1}-01-31` }), 400, /31\/12/],
    ["a injeção no id da pessoa", bom({ membroId: "997303 OR 1=1" }), 400, /quem recebe/],
    ["o perfil da área numa congregação", bom({ perfilCargoId: K.secArea }), 400, /cargo da congregação/],
    ["o perfil da Geral", bom({ perfilCargoId: K.presidente }), 400, /cargo da congregação/],
    ["o perfil fora da lista", bom({ perfilCargoId: await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Ativo = 0") }), 400, /cargo da congregação/],
    ["o lugar que não existe", bom({ lugar: { tipo: "CONGREGACAO", id: 2000000000 } }), 404, /Lugar não encontrado/],
    ["a pessoa que não existe", bom({ membroId: 2000000000 }), 404, /Pessoa não encontrada/],
    ["quem saiu do rol", bom({ membroId: M.saiu }), 404, /Pessoa não encontrada/],
    ["o congregado", bom({ membroId: M.congregado }), 409, /comunhão/],
    ["sem os 90 dias", bom({ membroId: M.novo }), 409, /90 dias|a partir de/],
    ["a 1ª secretária, que já tem o cargo ali", bom({ membroId: M.debora }), 409, /já é 1º secretário em Vila Nova E2E433: o acesso vem com o cargo/]
  ];
  for (const [rotulo, corpo, status, msg] of recusas) {
    const r = await DAR("geral", corpo);
    ok(r.status === status && msg.test(r.body.mensagem || ""), `${rotulo}: ${status}`, resumo(r));
  }
  const semModulo = await escalar(`SELECT TOP 1 c.CargoId FROM EstruturaCargos c WHERE c.Ativo = 1 AND c.Nivel = N'CONGREGACAO'
    AND NOT EXISTS (SELECT 1 FROM EstruturaPerfis p WHERE p.CargoId = c.CargoId)`);
  if (semModulo) {
    const r = await DAR("geral", bom({ perfilCargoId: semModulo }));
    ok(r.status === 400 && /não tem nenhum módulo/.test(r.body.mensagem), "o perfil sem nenhum módulo: 400", resumo(r));
  } else console.log("(todos os cargos da congregação têm módulo: a recusa do perfil vazio fica no teste da regra)");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId BETWEEN 997301 AND 997399 AND PerfilCargoId IS NOT NULL")) === 0, "nenhuma recusa gravou nada");

  console.log("== dar ==");
  const dAna = await DAR("geral", bom());
  const mAna = dAna.body.mandatoId;
  const linhaAna = await L.um(`SELECT em.CargoId, em.PerfilCargoId, em.MotivoDoAcesso, em.Inicio, em.Fim, em.PostoPor, em.EscopoTipo, em.EscopoId, ec.Nome, ec.Ativo
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId WHERE em.MandatoId = @m`, { m: mAna || 0 });
  ok(dAna.status === 201 && !!dAna.body.termoId && dAna.body.perfil === "Secretário (1º e 2º) · na congregação" && dAna.body.lugar === VN && dAna.body.fim === FIM,
    "a Geral dá à Ana Paula o perfil de secretário em Vila Nova até 31/12: 201, com o termo", resumo(dAna));
  ok(!!linhaAna && linhaAna.Nome === "Outras funções com acesso" && !linhaAna.Ativo && linhaAna.PerfilCargoId === K.sec && /importação/.test(linhaAna.MotivoDoAcesso)
    && iso(linhaAna.Inicio) === hoje && iso(linhaAna.Fim) === FIM && linhaAna.PostoPor === M.samuel && linhaAna.EscopoId === vn,
  "o mandato do cargo fora da lista, com o perfil, o motivo, de hoje a 31/12, posto pela Geral", JSON.stringify(linhaAna));
  const tAna = await L.um("SELECT t.TermoId, t.AceitoEm, ec.TermoModelo FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId WHERE t.MandatoId = @m", { m: mAna || 0 });
  ok(!!tAna && tAna.TermoId === dAna.body.termoId && !tAna.AceitoEm && tAna.TermoModelo === "OUTRAS", "o termo nasce pendente, com o modelo \"outras funções\"");
  ok((await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @m AND Acao = N'INSERT' AND DadosDepois LIKE N'%acessoSemCargo%'`, { m: mAna || 0 })) === 1,
    "a trilha guarda o acesso sem cargo");
  const outraVez = await DAR("geral", bom());
  ok(outraVez.status === 409 && /já tem um acesso sem cargo em Vila Nova E2E433, até 31\/12/.test(outraVez.body.mensagem), "dar de novo no mesmo lugar: 409", resumo(outraVez));
  const dAnaPv = await DAR("geral", bom({ lugar: { tipo: "CONGREGACAO", id: pv } }));
  const dHugo = await DAR("geral", bom({ membroId: M.hugo, motivo: "Ajuda na conferência dos membros de Vila Nova até o fim do ano." }));
  const dArea = await DAR("geral", bom({ membroId: M.marcos, perfilCargoId: K.secArea, lugar: { tipo: "AREA", id: area } }));
  ok(dAnaPv.status === 201 && dHugo.status === 201 && dArea.status === 201,
    "a mesma pessoa noutro lugar, outra pessoa no mesmo lugar e o perfil da área na área: 201", `${resumo(dAnaPv)} | ${resumo(dHugo)} | ${resumo(dArea)}`);
  const tela2 = await TELA("geral");
  const meus = (tela2.body.semCargo || []).filter((s) => s.membroId >= 997301 && s.membroId <= 997399);
  ok(meus.length === 4 && meus.every((s) => s.ate === FIM && !s.aceitoEm && s.motivo.length >= 10)
    && meus.some((s) => s.mandatoId === mAna && s.lugarNome === VN && s.numero === 7 && s.perfil === "Secretário (1º e 2º) · na congregação")
    && meus.some((s) => s.lugarTipo === "AREA" && s.lugarNome === AREA && s.perfil === "Secretário da área · na área"),
  "a tela lista os 4 de hoje, com o lugar, o perfil, o fim e o motivo", JSON.stringify(meus.map((s) => [s.nome, s.lugarNome, s.perfil])));

  console.log("== os acessos de Vila Nova, antes do aceite ==");
  const antes = await ACESSOS("local");
  const semC = (b) => (b.linhas || []).filter((l) => l.semCargo);
  ok(antes.status === 200 && semC(antes.body).length === 2 && semC(antes.body).every((l) => l.situacao === "termo" && l.rotulo === "Sem cargo" && l.ate === FIM && !!l.termoId)
    && antes.body.numeros.semCargo === 0 && antes.body.numeros.esperando === antes.body.linhas.filter((l) => l.situacao === "termo").length
    && antes.body.numeros.esperando === 4, "o dirigente vê 2 \"Sem cargo\" esperando o termo (com o dirigente e a secretária: 4); nenhum conta como acesso ainda",
  JSON.stringify(semC(antes.body)));
  const lHugo = semC(antes.body).find((l) => l.membroId === M.hugo);
  const lem = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "lembrar", id: String(lHugo && lHugo.mandatoId) }, token: TOKENS.local(), corpo: {} });
  const aviso = await L.um("SELECT TOP 1 Mensagem FROM Notificacoes WHERE DestinatarioMembroId = @m AND RegraChave = N'TERMO_POSSE_LEMBRETE'", { m: M.hugo });
  ok(lem.status === 200 && !!aviso && /acesso que a Secretaria Geral deu a você em Vila Nova E2E433/.test(aviso.Mensagem), "o dirigente lembra o Hugo: o aviso fala do acesso dado pela Geral",
    aviso && aviso.Mensagem);
  const diretoria = (await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "congregacoes", id: String(vn) }, token: TOKENS.local() })).body;
  const painel = (await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "painel" }, token: TOKENS.local() })).body;
  ok(!/Ana Paula|Hugo Martins|Outras funções/.test(JSON.stringify(diretoria)) && !/Ana Paula|Hugo Martins|Outras funções/.test(JSON.stringify(painel)) && painel.sucesso === true,
    "a ficha e o painel de Vila Nova não contam o acesso sem cargo como cargo");

  console.log("== o aceite liga o acesso, com o perfil do cargo escolhido ==");
  await senhas.gravarSenha(pool, M.ana, SENHA_ANA);
  const e1 = await entrar(M.ana, SENHA_ANA);
  ok(e1.status === 200 && doCargo(L.auth.getSessao(e1.body.token)).length === 0, "antes do aceite, a Ana Paula entra como membro", resumo(e1));
  const ac = await ACEITAR(e1.body.token, dAna.body.termoId, SENHA_ANA);
  const s1 = ac.body.entrada ? L.auth.getSessao(ac.body.entrada.token) : null;
  const c1 = doCargo(s1);
  const modulosSec = (await q("SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @c", { c: K.sec })).map((x) => x.Modulo);
  const permsSec = require(L.path.join(L.API, "shared/acessoPeloCargo")).permissoesDosModulos(modulosSec);
  ok(ac.status === 200 && ac.body.acesso && ac.body.acesso.vale === true && ac.body.acesso.rotulo === "Sem cargo, perfil de secretário",
    "a Ana Paula aceita: o acesso vale na hora, com o nome \"Sem cargo, perfil de secretário\"", resumo(ac));
  ok(c1.length === 1 && c1[0].mandatoId === mAna && JSON.stringify(c1[0].permissoes) === JSON.stringify(permsSec) && c1[0].nivel === "CONGREGACAO"
    && JSON.stringify(c1[0].escopoCongregacoes) === JSON.stringify([VN]) && c1[0].ate === FIM && ac.body.entrada.tipo === `Sem cargo, perfil de secretário · ${VN}`,
  "a concessão: os módulos do perfil de secretário, só Vila Nova, até 31/12", JSON.stringify(c1));
  const depois = await ACESSOS("local");
  const lAna = semC(depois.body).find((l) => l.membroId === M.ana);
  ok(!!lAna && lAna.situacao === "geral" && lAna.aceitoEm === hoje && depois.body.numeros.semCargo === 1
    && depois.body.numeros.comAcesso === depois.body.numeros.peloCargo + 1 && depois.body.numeros.esperando === 3,
  "nos acessos de Vila Nova, a Ana Paula fica \"dado pela Geral\"; os números contam 1 sem cargo", JSON.stringify(depois.body.numeros));
  const ar = await ACESSOS("pastor");
  const arVN = (ar.body.congregacoes || []).find((c) => c.id === vn);
  ok(ar.status === 200 && !!arVN && arVN.comAcesso === depois.body.numeros.comAcesso && (ar.body.diretoria || []).some((l) => l.semCargo && /Marcos Vieira/.test(l.nome)),
    "a área conta o acesso sem cargo de Vila Nova e mostra o da área (o Marcos) na diretoria da área", JSON.stringify(arVN));

  console.log("== a posse não é barrada pelo acesso sem cargo ==");
  const pAna = await POR("local", { cargoId: K.sec, posicao: 2, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.ana, inicio: hoje });
  ok(pAna.status === 201, "o dirigente põe a Ana Paula como 2ª secretária: o acesso sem cargo não conta como outro cargo ali", resumo(pAna));
  const comCargo = await DAR("geral", bom({ lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.ana }));
  ok(comCargo.status === 409, "e, com o cargo, dar outro acesso sem cargo ali é recusado (409)", resumo(comCargo));

  console.log("== mudar o perfil derruba a sessão de quem tem o acesso sem cargo com ele ==");
  const mudou = await PERFIL("geral", K.sec, ["membros"]);
  ok(mudou.status === 200 && mudou.body.mudou === true && mudou.body.sessoesEncerradas >= 1, "o perfil de secretário muda: a sessão da Ana Paula cai", resumo(mudou));
  ok((await PERFIL("geral", K.sec, modulosSec)).status === 200, "o perfil volta ao de antes");

  console.log("== tirar ==");
  const e2 = await entrar(M.ana, SENHA_ANA);
  const naoAchou = await TIRAR("geral", 2000000000), deCargo = await TIRAR("geral", mDebora);
  ok(naoAchou.status === 404 && deCargo.status === 404 && naoAchou.body.mensagem === deCargo.body.mensagem && deCargo.body.mensagem === "Acesso não encontrado.",
    "o que não existe e o mandato de um cargo: a mesma resposta (404); o cargo não se tira aqui", `${resumo(naoAchou)} | ${resumo(deCargo)}`);
  const tirou = await TIRAR("geral", mAna);
  const fim = await L.um("SELECT EncerradoEm, Motivo, EncerradoPor FROM EstruturaMandatos WHERE MandatoId = @m", { m: mAna });
  ok(tirou.status === 200 && /Ana Paula Reis/.test(tirou.body.nome) && tirou.body.sessoesEncerradas >= 1 && !!e2.body.token,
    "a Geral tira o acesso da Ana Paula: 200, e a sessão dela cai", resumo(tirou));
  ok(iso(fim.EncerradoEm) === hoje && fim.Motivo === "TIRADO" && fim.EncerradoPor === M.samuel, "o mandato acaba hoje, com o motivo TIRADO e quem tirou", JSON.stringify(fim));
  const acesso = await lerAcessoDoCargo(pool, M.ana, hoje);
  ok(!acesso.concessoes.some((c) => c.mandatoId === mAna), "a entrada seguinte já nasce sem o acesso sem cargo", JSON.stringify(acesso.concessoes));
  ok((await TIRAR("geral", mAna)).status === 409, "tirar de novo: 409");
  const tela3 = await TELA("geral");
  ok(!(tela3.body.semCargo || []).some((s) => s.mandatoId === mAna) && semC((await ACESSOS("local")).body).every((l) => l.membroId !== M.ana),
    "o acesso tirado sai da tela da Geral e dos acessos de Vila Nova");
}

principal().then(() => L.fim("e2e-433 (a Estrutura: o acesso sem cargo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
