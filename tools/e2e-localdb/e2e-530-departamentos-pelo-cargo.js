// e2e-530-departamentos-pelo-cargo.js — issue #194 (28/12/2026): O ACESSO AOS RELATÓRIOS DOS DEPARTAMENTOS VEM DO CARGO POSTO NA ESTRUTURA (migração 530),
// pelas rotas de verdade contra o SQL Server de verdade. Base: cenario-prod. Banco próprio:
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_deptos194 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_deptos194;Integrated Security=true;Connect Timeout=30' \
//   BASE=cenario-prod bash rodar.sh roteiro e2e-530-departamentos-pelo-cargo.js
// Cobre:
// - as telas de antes de 2027 (a lista e o consolidado): cada um vê o do seu departamento, e os cargos novos só leem;
// - as migrações 220 a 222 e a 530 duas vezes, a volta da 530 e de novo; a marca que a Geral tira não volta; com e sem as despesas na regra do banco;
// - a posse por quem é da esfera; sem o termo aceito, nada; aceito, cada cargo só no alcance dele;
// - outra congregação, outra área e outro departamento: o mesmo 404 de um relatório que não existe, em todas as rotas;
// - o líder local preenche e envia, o de área confirma, o pastor de área só vê; o acesso sem cargo fica preso ao departamento;
// - o nome do líder no painel e o lembrete; o perfil que a Geral desliga e o mandato que acaba tiram o acesso.
// O dia é o do relogio.js. Dados de mentira.
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-departamentos-" + "x".repeat(24);
const RELOGIO = require("./relogio");
RELOGIO.fixar("2027-02-03T15:00:00Z");
const L = require("./lib");
const { ok, q, um, escalar, path, API, GET, POST, aplicarMigracao } = L;
const fs = require("fs");
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "notificacaoEmail-falso", loaded: true,
  exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };
const { chamarRota } = require("./lib-afm");
const H = require(path.join(API, "DepRelatorios/index.js"));
const HC = require(path.join(API, "DepComprovantes/index.js"));
const LISTA = require(path.join(API, "GestaoRelatoriosDepartamentais/index.js"));
const CONSOLIDADO = require(path.join(API, "GestaoConsolidadoDepartamental/index.js"));
const comprovantes = require(path.join(API, "shared/depComprovantesDb.js"));

const IPE = "Ipê E2E508", JATOBA = "Jatobá E2E508", CEDRO = "Cedro E2E508", MES = "2027-01";
const M = { samuel: 998001, pastor: 998002, davi: 998003, lia: 998004, ari: 998005, edna: 998006, caio: 998007, hugo: 998008, pastorB: 998009, gil: 998010, eva: 998011, rui: 998012 };
const senhaDe = (m) => `Senha de mentira ${m} 2027`;
const GERAL = () => L.GERAL(M.samuel, ["estrutura"]);
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.44.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E508", origin: require("./lib-chave").ORIGEM });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 260)}`;
const ESTRUTURA = (token, metodo, acao, corpo, id) => chamarRota("Estrutura/index.js", { metodo, binding: { acao, ...(id ? { id: String(id) } : {}) }, token, corpo });
const entrar = (m) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: m, senha: senhaDe(m) }, headers: ip() });
const tokenDe = async (m) => (await entrar(m)).body.token;
const aceitar = async (m, mandatoId) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", token: await tokenDe(m), headers: ip(), corpo: { frase: true, senha: senhaDe(m) },
  binding: { acao: "meu", id: String(await escalar("SELECT TermoId FROM EstruturaTermos WHERE MandatoId = @m", { m: mandatoId })) } });
async function voltar() {
  const pasta = path.join(API, "..", "sql", "migrations"), nome = fs.readdirSync(pasta).find((n) => n.startsWith("530_"));
  await q(/\/\* VOLTA-530([\s\S]*?)VOLTA-530 \*\//.exec(fs.readFileSync(path.join(pasta, nome), "utf8"))[1]);
}
const recusa = async (fn) => { try { await fn(); return null; } catch (e) { return String(e.message); } };
const regraDoBanco = () => escalar("SELECT definition FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo'");
const retrato = async () => JSON.stringify([await q("SELECT CargoId, Nome, Nivel, Posicoes, Ordem, Cobrado, Ativo FROM EstruturaCargos ORDER BY CargoId"), await q("SELECT CargoId, Modulo FROM EstruturaPerfis ORDER BY CargoId, Modulo"), await q("SELECT Nome, Nivel, Permissoes FROM Papeis ORDER BY Nome"),
  await regraDoBanco(), await q("SELECT name FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaCargos') ORDER BY name")]);

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(path.join(API, "shared/senhaPessoa"));

  console.log("== a 530: duas vezes, a volta e de novo ==");
  for (let i = 0; i < 2; i++) for (const n of [220, 221, 222, 225, 226, 227, 228, 229]) await aplicarMigracao(n);
  const antes = await retrato();
  await aplicarMigracao(530);
  const uma = await retrato();
  await aplicarMigracao(530);
  ok(await retrato() === uma && uma !== antes, "a 530 duas vezes deixa o banco igual à primeira");
  const novos = await q("SELECT c.CargoId, c.Nome, c.Nivel, c.Posicoes, c.Cobrado, d.Sigla FROM EstruturaCargos c JOIN Departamentos d ON d.DepartamentoId = c.DepartamentoId");
  ok(novos.length === 24 && ["CONGREGACAO", "AREA", "GERAL"].every((n) => new Set(novos.filter((c) => c.Nivel === n).map((c) => c.Sigla)).size === 8) && novos.every((c) => c.Posicoes === 1 && !!c.Cobrado === (c.Nivel === "GERAL")),
    "os 24 cargos: os 8 departamentos, na congregação, na área e na Geral", novos.map((c) => c.Nome));
  const marcados = (await q("SELECT c.Nome, c.DepartamentoId FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId WHERE p.Modulo = N'deptos'"));
  ok(marcados.length === 18 && marcados.filter((c) => !c.DepartamentoId).map((c) => c.Nome).sort().join() === "Dirigente,Pastor de área",
    "as marcas de partida: os 16 da congregação e da área, o dirigente e o pastor de área (na Geral, o acesso vem do papel)", marcados.map((c) => c.Nome));
  await voltar();
  ok(await retrato() === antes, "a volta da 530 deixa o banco como era");
  // a ordem da produção: a 507 (as despesas) antes, as duas vezes; a 530 guarda o que ela aceitava, e a volta também
  await aplicarMigracao(507); await aplicarMigracao(507);
  const com507 = await retrato();
  await aplicarMigracao(530); await aplicarMigracao(530);
  const comDespesas = await regraDoBanco();
  await voltar();
  ok(await retrato() === com507, "com a 507 na frente, a volta da 530 deixa o banco como a 507 o deixou");
  const depoisDaVolta = await regraDoBanco();
  ok(["deptos", "'despesas'", "despesas_ver", "membros"].every((m) => comDespesas.includes(m)) && depoisDaVolta.includes("despesas_ver") && !depoisDaVolta.includes("deptos"),
    "com as despesas já na regra, elas continuam (na ida e na volta)", { comDespesas, depoisDaVolta });
  // e com a 517 (os totais do pastor de área), que já está na produção: a ida, a volta e de novo
  await aplicarMigracao(517);
  const com517 = await retrato(), TOTAIS = "SELECT COUNT(*) FROM EstruturaPerfis WHERE Modulo = N'fin_totais'", quantosTotais = Number(await escalar(TOTAIS));
  ok(quantosTotais > 0 && com517 !== com507, "a 517 marca os totais do pastor de área", quantosTotais);
  await aplicarMigracao(530);
  const comTotais = await regraDoBanco();
  ok(["deptos", "'despesas'", "despesas_ver", "fin_totais", "membros"].every((m) => comTotais.includes(m)) && Number(await escalar(TOTAIS)) === quantosTotais, "a 530 depois da 517: os totais continuam na regra e nas marcas", comTotais);
  await voltar();
  ok(await retrato() === com517, "e a volta da 530 deixa o banco como a 517 o deixou");
  for (const n of [507, 517, 530, 507, 517, 530]) await aplicarMigracao(n);   // e as duas em ordem, duas vezes, como o deploy faz
  ok(Number(await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE Modulo IN (N'despesas', N'despesas_ver')")) === 4 && (await regraDoBanco()) === comTotais && Number(await escalar(TOTAIS)) === quantosTotais, "a 507, a 517 e a 530 em ordem, duas vezes: as marcas das despesas não se repetem nem somem");

  // ---- o cenário: a Área Alfa (Ipê e Jatobá) e a Beta (Cedro) ----
  const novo = async (t, p) => Number((await um(`${t}; SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, p)).id);
  const alfa = await novo("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área Alfa E2E508', 1)"), beta = await novo("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área Beta E2E508', 1)");
  const cong = (n, a, num) => novo("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, @num)", { n, a, num });
  const ipe = await cong(IPE, alfa, 71), jatoba = await cong(JATOBA, alfa, 72), cedro = await cong(CEDRO, beta, 73);
  const pessoa = async (id, nome, c, cargo = null, sexo = "M") => {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1990-01-01', '2015-01-01', @cm)`, { id, n: `${nome} E2E508`, c, s: sexo, cm: cargo });
    await senhas.gravarSenha(pool, id, senhaDe(id));
  };
  await pessoa(M.samuel, "Samuel Geral", ipe, "PASTOR"); await pessoa(M.pastor, "Pedro Pastor", jatoba, "PASTOR"); await pessoa(M.davi, "Davi Dirigente", ipe, "PASTOR");
  await pessoa(M.lia, "Lia Líder", ipe, null, "F"); await pessoa(M.ari, "Ari da Área", jatoba); await pessoa(M.edna, "Edna da EBD", ipe, null, "F");
  await pessoa(M.caio, "Caio do Cedro", cedro); await pessoa(M.hugo, "Hugo Ajudante", jatoba); await pessoa(M.pastorB, "Bento Pastor", cedro, "PASTOR");
  await pessoa(M.gil, "Gil Geral", jatoba); await pessoa(M.eva, "Eva Geral", cedro, null, "F"); await pessoa(M.rui, "Rui Reserva", cedro);
  const dep = async (s) => Number(await escalar("SELECT DepartamentoId FROM Departamentos WHERE Sigla = @s", { s }));
  const UMA = await dep("UMADESPA"), UCA = await dep("UCADESPA"), EBD = await dep("EBD");
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), pastor: await cargo("AREA", "Pastor de área"), local: await cargo("CONGREGACAO", "Líder local da UMADESPA"),
    area: await cargo("AREA", "Líder de área da UMADESPA"), ebd: await cargo("CONGREGACAO", "Superintendente local da EBD") };
  ok(Object.values(K).every((x) => x > 0), "os cargos pelo nome da tela", K);
  const hoje = L.hojeBr();
  const por = (token, cargoId, tipo, id, membroId) => ESTRUTURA(token, "POST", "mandatos", { cargoId, posicao: 1, lugar: { tipo, id }, membroId, inicio: hoje });
  const chave = (d, c) => ({ departamento: d, congregacao: c, mes: MES });
  const ver = (t, d, c) => GET(H, "relatorio", t, chave(d, c));
  const fazer = (t, acao, d, c, mais = {}) => POST(H, acao, t, { ...chave(d, c), ...mais });
  const painel = (t, mais = {}) => GET(H, "painel", t, { mes: MES, itens: 1, ...mais });
  const pares = (r) => ((r.body && r.body.itens) || []).map((i) => `${i.sigla}/${i.congregacaoNome.split(" ")[0]}`).sort();
  const doDep = (s) => (((s && s.concessoes) || []).filter((c) => c.permissoes.includes("relatorios_departamentais")));

  console.log("== a posse, cada um na sua esfera ==");
  let r = await por(GERAL(), K.pastor, "AREA", alfa, M.pastor);
  ok(r.status === 201, "a Geral põe o pastor de área", resumo(r));
  await aceitar(M.pastor, r.body.mandatoId);
  const tPastor = await tokenDe(M.pastor);
  r = await por(tPastor, K.dir, "CONGREGACAO", ipe, M.davi);
  ok(r.status === 201, "o pastor de área, pelo cargo dele, põe o dirigente do Ipê", resumo(r));
  await aceitar(M.davi, r.body.mandatoId);
  const tDavi = await tokenDe(M.davi);
  const fora = [await por(tDavi, K.local, "CONGREGACAO", cedro, M.caio), await por(tDavi, K.area, "AREA", alfa, M.ari), await por(tPastor, K.area, "AREA", beta, M.ari)];
  ok(fora.every((x) => [403, 404].includes(x.status)) && !Number(await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId IN (@a, @b)", { a: M.caio, b: M.ari })),
    "o dirigente não põe no Cedro nem na área, e o pastor não põe na outra área", fora.map(resumo));
  r = await por(tDavi, K.local, "CONGREGACAO", ipe, M.lia);
  const mLia = r.body.mandatoId;
  ok(r.status === 201, "o dirigente põe a líder local da UMADESPA", resumo(r));
  const tSem = await tokenDe(M.lia);
  ok(!doDep(L.auth.getSessao(tSem)).length && (await ver(tSem, UMA, ipe)).status === 403 && (await painel(tSem)).status === 403, "sem o termo aceito, nenhum acesso aos relatórios (403)");
  const aLia = await aceitar(M.lia, mLia);
  ok(aLia.status === 200 && aLia.body.acesso && aLia.body.acesso.vale === true && aLia.body.acesso.rotulo === "Líder local da UMADESPA", "o termo aceito liga o acesso na hora", resumo(aLia));
  const tLia = aLia.body.entrada.token, cLia = doDep(L.auth.getSessao(tLia));
  ok(cLia.length === 1 && Number(cLia[0].departamentoId) === UMA && JSON.stringify(cLia[0].escopoCongregacoes) === JSON.stringify([IPE]) && JSON.stringify(cLia[0].permissoes) === JSON.stringify(["relatorios_departamentais"]),
    "a concessão da Lia: só os relatórios, só a UMADESPA, só o Ipê", cLia);
  r = await por(tPastor, K.area, "AREA", alfa, M.ari);
  ok(r.status === 201, "o pastor põe o líder de área da UMADESPA", resumo(r));
  await aceitar(M.ari, r.body.mandatoId);
  const tAri = await tokenDe(M.ari);
  r = await por(tDavi, K.ebd, "CONGREGACAO", ipe, M.edna);
  await aceitar(M.edna, r.body.mandatoId);
  const tEdna = await tokenDe(M.edna);
  r = await por(GERAL(), K.local, "CONGREGACAO", cedro, M.caio);
  await aceitar(M.caio, r.body.mandatoId);
  const tCaio = await tokenDe(M.caio);

  console.log("== o alcance de cada cargo ==");
  const p = { lia: await painel(tLia), davi: await painel(tDavi), ari: await painel(tAri), pastor: await painel(tPastor), edna: await painel(tEdna), caio: await painel(tCaio) };
  ok(pares(p.lia).join() === "UMADESPA/Ipê" && p.lia.body.papel === "LOCAL", "a líder local: um relatório, o dela", pares(p.lia));
  ok(pares(p.edna).join() === "EBD/Ipê" && pares(p.caio).join() === "UMADESPA/Cedro", "a superintendente local da EBD e o líder local do Cedro: só o de cada um", [pares(p.edna), pares(p.caio)]);
  ok(pares(p.davi).length === 8 && pares(p.davi).every((x) => x.endsWith("/Ipê")) && p.davi.body.papel === "LOCAL", "o dirigente: os 8 do Ipê", pares(p.davi));
  ok(pares(p.ari).join() === "UMADESPA/Ipê,UMADESPA/Jatobá" && p.ari.body.papel === "AREA", "o líder de área: a UMADESPA nas congregações da Área Alfa", pares(p.ari));
  ok(pares(p.pastor).length === 16 && !pares(p.pastor).some((x) => x.endsWith("/Cedro")) && p.pastor.body.papel === "VE", "o pastor de área: vê os 8 nas duas congregações da área dele", pares(p.pastor));
  const lider = (x, d, c) => x.body.itens.find((i) => i.departamento === d && i.congregacao === c).lider;
  ok(lider(p.pastor, UMA, ipe) === "Lia Líder E2E508" && lider(p.pastor, UMA, jatoba) === null && lider(p.pastor, EBD, ipe) === "Edna da EBD E2E508" && lider(p.pastor, UCA, ipe) === null,
    "o painel mostra o nome de quem tem o cargo na Estrutura, e o cargo vago", p.pastor.body.itens.map((i) => [i.sigla, i.congregacaoNome, i.lider]));

  console.log("== outra congregação, outra área, outro departamento: o mesmo 404 ==");
  const foraDoAlcance = { lia: [tLia, [[UMA, jatoba], [UMA, cedro], [UCA, ipe], [EBD, ipe]]], davi: [tDavi, [[UMA, jatoba], [EBD, cedro]]], ari: [tAri, [[UMA, cedro], [UCA, ipe], [EBD, jatoba]]],
    pastor: [tPastor, [[UMA, cedro], [EBD, cedro]]], edna: [tEdna, [[UMA, ipe], [EBD, jatoba]]], caio: [tCaio, [[UMA, ipe], [UCA, cedro]]] };
  const conta = async () => JSON.stringify(await um("SELECT (SELECT COUNT(*) FROM RelatoriosDepartamentais) a, (SELECT COUNT(*) FROM ValoresCampoRelatorioDepartamental) b, (SELECT COUNT(*) FROM DepComprovantes) c, (SELECT COUNT(*) FROM Notificacoes) d"));
  for (const [quem, [t, lista]] of Object.entries(foraDoAlcance)) {
    const n0 = await conta(), diferentes = [];
    for (const [acao, mais] of Object.entries({ relatorio: null, guardar: { valores: { casasVisitadas: 99 } }, enviar: {}, confirmar: {}, corrigir: { motivo: "Um motivo de mentira", valores: { casasVisitadas: 1 } },
      devolver: { motivo: "Um motivo de mentira" }, aceitar: {}, comprovante: { destino: "GERAL", comprovante: { tipo: "image/png", base64: "AAAA", nome: "x.png" } }, lembrar: {} })) {
      const pedir = (d, c) => (mais ? fazer(t, acao, d, c, mais) : ver(t, d, c));
      const naoExiste = await pedir(99999901, 99999902);
      for (const [d, c] of lista) { const x = await pedir(d, c); if (x.status !== 404 || JSON.stringify(x.body) !== JSON.stringify(naoExiste.body) || naoExiste.status !== 404) diferentes.push([acao, d, c, x.status, x.body && x.body.mensagem]); }
    }
    ok(!diferentes.length && await conta() === n0, `${quem}: ${lista.length} relatórios de fora, nas 9 rotas, o mesmo 404 de um que não existe, e nada gravado`, diferentes);
  }
  for (const [quem, t] of Object.entries({ lia: tLia, davi: tDavi, ari: tAri, pastor: tPastor })) {
    const filtros = [await painel(t, { congregacao: cedro }), await GET(H, "consolidado", t, { mes: MES, congregacao: cedro }), await GET(H, "fila", t, { mes: MES, area: beta }), await GET(H, "meses", t, { ate: MES, congregacao: cedro })];
    ok(!filtros.some((x) => JSON.stringify(x.body).includes("Cedro")), `${quem}: os filtros de outra congregação e de outra área não trazem o Cedro`, filtros.map(resumo));
    const regras = [await POST(H, "rateio", t, { departamento: UMA, tipo: "TUDO_NO_LOCAL" }), await POST(H, "prazos", t, { local: 5, area: 6, geral: 7, secretaria: 8 }), await GET(HC, undefined, t, { mes: MES })];
    ok(regras.every((x) => x.status === 403), `${quem}: não muda as regras nem confere comprovante (403)`, regras.map(resumo));
  }

  console.log("== o caminho do relatório pelos cargos ==");
  r = await fazer(tPastor, "guardar", UMA, ipe, { valores: { casasVisitadas: 1 } });
  ok(r.status !== 200 && !Number(await escalar("SELECT COUNT(*) FROM RelatoriosDepartamentais WHERE CongregacaoId = @c", { c: ipe })), "o pastor de área só vê: não guarda", resumo(r));
  r = await fazer(tAri, "lembrar", UMA, ipe);
  const avisos = await q("SELECT DestinatarioMembroId AS M FROM Notificacoes WHERE ReferenciaTabela LIKE @r", { r: `DepLembrete:%${ipe}/${MES}` });
  ok(r.status === 200 && r.body.mensagem === "Lembrete enviado: Lia Líder E2E508." && avisos.length === 1 && Number(avisos[0].M) === M.lia, "o lembrete do líder de área chega à líder local da Estrutura", [resumo(r), avisos]);
  r = await fazer(tAri, "lembrar", UMA, jatoba);
  ok(r.status === 409 && /sem líder local/.test(r.body.mensagem), "o cargo vago: não há a quem lembrar", resumo(r));
  r = await fazer(tLia, "guardar", UMA, ipe, { valores: { casasVisitadas: 12, jovensEvangelizados: 5, oracoesNormais: 4, eventosLocal: 2 }, naContaDaIgreja: false });
  const guardou = r;
  r = await fazer(tLia, "enviar", UMA, ipe);
  ok(guardou.status === 200 && r.status === 200 && r.body.relatorio.situacao === "NA_AREA", "a líder local preenche e envia: o relatório vai à área", [resumo(guardou), resumo(r)]);
  r = await fazer(tLia, "confirmar", UMA, ipe);
  ok(r.status !== 200, "a líder local não confirma o próprio relatório", resumo(r));
  r = await fazer(tPastor, "confirmar", UMA, ipe);
  ok(r.status !== 200, "o pastor de área não confirma", resumo(r));
  r = await fazer(tAri, "confirmar", UMA, ipe);
  ok(r.status === 200, "o líder de área confere e confirma", resumo(r));
  const quem = (await comprovantes.quemAvisar(pool, { departamentoId: UMA, congregacaoId: ipe })).map(Number).sort();
  ok(quem.includes(M.lia) && quem.includes(M.davi) && ![M.edna, M.caio, M.pastor].some((x) => quem.includes(x)), "o comprovante que não bate avisa a líder local e o dirigente, e mais ninguém dos outros", quem);

  console.log("== o líder GERAL de cada departamento: um cargo da Geral ==");
  const kGeral = await cargo("GERAL", "Líder geral da UMADESPA"), kEbd = await cargo("GERAL", "Superintendente geral da EBD");
  const naGeral = (token, cargoId, membroId) => por(token, cargoId, "GLOBAL", undefined, membroId);
  const COM_ACESSOS = () => L.GERAL(M.samuel, ["estrutura", "permissoes"]);
  const semChave = L.auth.reassinarSessao({ membroId: M.samuel, via: "SENHA", fator: { via: "SENHA", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", termosPendentes: [],
    concessoes: [{ origem: "PROPRIA", permissoes: ["estrutura", "permissoes"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" }] });
  const recusados = [await naGeral(tDavi, kGeral, M.gil), await naGeral(tPastor, kGeral, M.gil), await naGeral(tAri, kGeral, M.gil), await naGeral(GERAL(), kGeral, M.gil)];
  ok(recusados.every((x) => x.status === 403), "o dirigente, o pastor de área, o líder de área e a Geral sem as Permissões não põem o líder geral (403)", recusados.map(resumo));
  r = await naGeral(semChave, kGeral, M.gil);
  ok(r.status === 428 && r.body.confirmarCom === "CHAVE", "quem dá os acessos põe só com a chave do aparelho (428 sem ela)", resumo(r));
  r = await naGeral(COM_ACESSOS(), kGeral, M.samuel);
  ok(r.status === 403, "ninguém põe a si mesmo", resumo(r));
  ok(!Number(await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE CargoId = @c", { c: kGeral })), "nada gravado até aqui");
  const vagosDaGeral = async () => ((await ESTRUTURA(COM_ACESSOS(), "GET", "vagos")).body.linhas || []).filter((l) => / geral da /.test(l.cargo));
  const vagos = await vagosDaGeral();
  ok(vagos.length === 8 && vagos.every((l) => l.voce && l.acao.tela === "preencher" && l.acao.alvo.lugarTipo === "GLOBAL"), "os cargos vagos da Geral mostram os 8, cada um com o caminho para pôr", vagos.map((l) => [l.cargo, l.acao]));
  r = await naGeral(COM_ACESSOS(), kGeral, M.gil);
  const mGil = r.body.mandatoId;
  ok(r.status === 201 && r.body.termoId === null && r.body.rotulo === "Líder geral da UMADESPA", "quem dá os acessos põe o líder geral da UMADESPA, sem termo de posse", resumo(r));
  r = await naGeral(COM_ACESSOS(), kEbd, M.eva);
  ok(r.status === 201, "e a superintendente geral da EBD", resumo(r));
  const semAChave = await entrar(M.gil);
  ok(!semAChave.body.token && semAChave.body.segundoFator, "a entrada do líder geral pede a chave do aparelho depois da senha", resumo(semAChave));
  const acesso = async (m) => require(path.join(API, "shared/acessoPeloCargo.js")).lerAcessoDoCargo(pool, m, hoje);
  const tokenDaGeral = async (m) => { const x = await acesso(m); return L.auth.reassinarSessao({ membroId: m, nome: "E2E508", tipo: x.tipo, via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, termosPendentes: [], concessoes: x.concessoes }); };
  const aGil = await acesso(M.gil);
  ok(aGil.nivel === "DEPARTAMENTO" && aGil.concessoes.length === 1 && aGil.concessoes[0].departamentoId === UMA && aGil.concessoes[0].permissoes.join() === "relatorios_departamentais" && aGil.concessoes[0].escopoCongregacoes === "TODAS",
    "a concessão do líder geral: só os relatórios, só a UMADESPA, na igreja toda", aGil);
  const tGil = await tokenDaGeral(M.gil), tEva = await tokenDaGeral(M.eva);
  const pGil = await painel(tGil), pEva = await painel(tEva);
  ok(pGil.body.papel === "GERAL" && pares(pGil).filter((x) => /Ipê|Jatobá|Cedro/.test(x)).join() === "UMADESPA/Cedro,UMADESPA/Ipê,UMADESPA/Jatobá" && pares(pGil).every((x) => x.startsWith("UMADESPA/")),
    "o painel do líder geral: a UMADESPA em todas as congregações, e mais nenhum departamento", pares(pGil).slice(0, 8));
  ok(pares(pEva).length > 0 && pares(pEva).every((x) => x.startsWith("EBD/")), "o da superintendente geral: só a EBD", pares(pEva).slice(0, 8));
  {
    const n0 = await conta(), diferentes = [];
    for (const [acao, mais] of Object.entries({ relatorio: null, guardar: { valores: { casasVisitadas: 99 } }, enviar: {}, confirmar: {}, corrigir: { motivo: "Um motivo de mentira", valores: { casasVisitadas: 1 } }, devolver: { motivo: "Um motivo de mentira" }, aceitar: {}, lembrar: {} })) {
      const pedir = (t, d, c) => (mais ? fazer(t, acao, d, c, mais) : ver(t, d, c));
      const naoExiste = await pedir(tGil, 99999901, 99999902);
      for (const [t, d, c] of [[tGil, UCA, ipe], [tGil, EBD, cedro], [tEva, UMA, ipe]]) { const x = await pedir(t, d, c); if (x.status !== 404 || JSON.stringify(x.body) !== JSON.stringify(naoExiste.body)) diferentes.push([acao, d, c, x.status]); }
    }
    ok(!diferentes.length && await conta() === n0, "o líder geral no relatório de outro departamento: o mesmo 404 de um que não existe, nas 8 rotas, e nada gravado", diferentes);
  }
  const proibidas = [await POST(H, "rateio", tGil, { departamento: UMA, tipo: "TUDO_NO_LOCAL" }), await POST(H, "prazos", tGil, { local: 5, area: 6, geral: 7, secretaria: 8 }), await GET(HC, undefined, tGil, { mes: MES }),
    await ESTRUTURA(tGil, "GET", "painel"), await ESTRUTURA(tGil, "POST", "perfis", { modulos: [] }, K.local), await naGeral(tGil, kEbd, M.rui)];
  ok(proibidas.every((x) => x.status === 403), "o líder geral não muda o rateio nem os prazos, não confere comprovante e não entra na Estrutura (403)", proibidas.map(resumo));
  r = await fazer(tGil, "aceitar", UMA, ipe);
  ok(r.status !== 200, "o líder geral não aceita: quem trava é a Secretaria Geral", resumo(r));
  r = await fazer(tGil, "confirmar", UMA, ipe);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_SECRETARIA", "o líder geral confirma, e o relatório vai à Secretaria Geral", resumo(r));
  const avisados = (await comprovantes.quemAvisar(pool, { departamentoId: UMA, congregacaoId: ipe })).map(Number);
  ok(avisados.includes(M.gil) && !avisados.includes(M.eva), "o comprovante que não bate avisa também o líder geral da UMADESPA, e não a da EBD", avisados);

  console.log("== as telas de antes de 2027: cada um vê o consolidado do seu departamento, e só lê ==");
  // o histórico antigo só soma as situações de antes de 2027: o relatório do Ipê fica ENVIADO só durante esta prova
  const situacaoDoIpe = (s) => q("UPDATE RelatoriosDepartamentais SET Status = @s WHERE CongregacaoId = @c AND DepartamentoId = @d", { s, c: ipe, d: UMA });
  const eraDoIpe = await escalar("SELECT Status FROM RelatoriosDepartamentais WHERE CongregacaoId = @c AND DepartamentoId = @d", { c: ipe, d: UMA });
  await situacaoDoIpe("ENVIADO");
  await q(`INSERT INTO RelatoriosDepartamentais (CongregacaoId, DepartamentoId, MesReferencia, AnoReferencia, SchemaRelatorioId, CriadoPor, Status, EventosLocal)
    SELECT CongregacaoId, @e, MesReferencia, AnoReferencia, SchemaRelatorioId, CriadoPor, N'ENVIADO', 7 FROM RelatoriosDepartamentais WHERE CongregacaoId = @c AND DepartamentoId = @d`, { e: EBD, c: ipe, d: UMA });
  const tudoDe = (t, onde, mais = {}) => GET(CONSOLIDADO, undefined, t, { ...onde, mes: 1, ano: 2027, historico: 12, porte: 1, ...mais });
  const CAMPO = { nivel: "campo" }, NO_IPE = { nivel: "congregacao", id: ipe }, NA_ALFA = { nivel: "area", id: alfa };
  const SEC = L.GERAL(M.samuel, ["relatorios_departamentais"]);
  const resumoDe = (x) => (x.status !== 200 ? String(x.status) : `${x.body.porDepartamento.map((d) => d.sigla).sort().join("+")} eventos=${x.body.totais.eventosLocal} historico=${x.body.historico.map((h) => h.totalEventos).join("+")} porte=${x.body.porPorte.reduce((s, g) => s + g.congregacoes.reduce((n, c) => n + c.totalEventos, 0), 0)}`);
  const vistos = { gil: resumoDe(await tudoDe(tGil, CAMPO)), eva: resumoDe(await tudoDe(tEva, CAMPO)), lia: resumoDe(await tudoDe(tLia, NO_IPE)), edna: resumoDe(await tudoDe(tEdna, NO_IPE)), ari: resumoDe(await tudoDe(tAri, NA_ALFA)) };
  const so = (s, n) => `${s} eventos=${n} historico=${n} porte=${n}`;
  ok(JSON.stringify(vistos) === JSON.stringify({ gil: so("UMADESPA", 2), eva: so("EBD", 7), lia: so("UMADESPA", 2), edna: so("EBD", 7), ari: so("UMADESPA", 2) }), "os cargos de um departamento: o consolidado, o histórico e o porte só do dele", vistos);
  const deTodos = [await tudoDe(SEC, CAMPO), await tudoDe(tDavi, NO_IPE), await tudoDe(tPastor, NA_ALFA)];
  ok(deTodos.every((x) => x.status === 200 && x.body.porDepartamento.length === 8 && x.body.totais.eventosLocal === 9 && x.body.historico.every((h) => h.totalEventos === 9)), "a Secretaria Geral, o dirigente e o pastor de área: os 8 do alcance deles", deTodos.map(resumoDe));
  const serie = async (t, onde, d) => { const x = await tudoDe(t, onde, { campo: "casasVisitadas", departamentoId: d }); return x.status === 200 ? x.body.serieCampo.map((s) => Number(s.total)).join() : `${x.status} ${x.body.mensagem}`; };
  const series = [await serie(tGil, CAMPO, UMA), await serie(SEC, CAMPO, UMA), await serie(tDavi, NO_IPE, UMA), await serie(tGil, CAMPO, EBD), await serie(tGil, CAMPO, 99999901), await serie(tEdna, NO_IPE, UMA)];
  ok(series.slice(0, 3).join("|") === "12|12|12" && new Set(series.slice(3)).size === 1 && series[3].startsWith("403"), "o campo mês a mês: do seu departamento; o de outro, a mesma recusa de um que não existe", series);
  const ondeNao = [await tudoDe(tLia, CAMPO), await tudoDe(tLia, { nivel: "congregacao", id: jatoba }), await tudoDe(tAri, { nivel: "area", id: beta })];
  ok(ondeNao.every((x) => x.status === 403), "fora do território do cargo: 403", ondeNao.map((x) => x.status));
  // dois cargos: a Eva, da EBD na igreja toda, e o dirigente do Ipê na mesma sessão: os 8 do Ipê e, no resto, só a EBD
  const cDavi = L.auth.getSessao(tDavi).concessoes.filter((c) => c.permissoes.includes("relatorios_departamentais")), dois = L.auth.reassinarSessao({ membroId: M.eva, via: "SENHA", termosPendentes: [], concessoes: [...(await acesso(M.eva)).concessoes, ...cDavi] });
  const comDois = await tudoDe(dois, CAMPO), listaDois = await GET(LISTA, undefined, dois, { ano: 2027 }), quantas = Object.fromEntries(comDois.body.porDepartamento.map((d) => [d.sigla, d.totalCongregacoes]));
  ok(quantas.UMADESPA === 1 && quantas.EBD > 3 && listaDois.body.every((x) => x.congregacaoId === ipe || x.departamentoId === EBD), "dois cargos somam os alcances, sem um alargar o outro", quantas);
  const listas = { gil: await GET(LISTA, undefined, tGil, {}), edna: await GET(LISTA, undefined, tEdna, {}), davi: await GET(LISTA, undefined, tDavi, {}) };
  ok(listas.gil.body.length > 0 && listas.gil.body.every((x) => x.departamentoId === UMA) && listas.edna.body.length === 1 && listas.edna.body[0].departamentoId === EBD && listas.davi.body.length === 2, "a lista segue a mesma regra", Object.values(listas).map((x) => x.body.length));
  {
    const n0 = await conta(), abrir = (t, d) => chamarRota("GestaoRelatoriosDepartamentais/index.js", { metodo: "POST", token: t, corpo: { congregacaoId: ipe, departamentoId: d, mesReferencia: 12, anoReferencia: 2026 } });
    const de2026 = [await abrir(tGil, UMA), await abrir(tEdna, EBD), await abrir(tDavi, UMA), await abrir(tAri, UMA), await abrir(tPastor, UMA)];
    ok(de2026.every((x) => x.status === 403) && await conta() === n0, "os cargos novos não abrem relatório de 2026, e nada fica gravado", de2026.map(resumo));
  }
  await q("DELETE FROM RelatoriosDepartamentais WHERE CongregacaoId = @c AND DepartamentoId = @e", { c: ipe, e: EBD });
  await situacaoDoIpe(eraDoIpe);
  const doPapel = ((await ESTRUTURA(COM_ACESSOS(), "GET", "perfis")).body.grupos || []).find((g) => g.nivel === "GERAL").cargos;
  ok(doPapel.filter((c) => c.papel === "Líder geral pela Estrutura" && c.modulos.join() === "deptos").length === 8 && doPapel.find((c) => c.nome === "Secretário Geral").modulos.includes("deptos"),
    "os Perfis de acesso mostram os 8 líderes gerais e o Secretário Geral com os Departamentos, vindos do papel", doPapel.map((c) => [c.nome, c.modulos]));
  r = await ESTRUTURA(COM_ACESSOS(), "POST", "perfis", { modulos: ["financeiro"] }, kGeral);
  ok(r.status === 409, "o perfil do líder geral não se muda por ali (409)", resumo(r));
  await naGeral(COM_ACESSOS(), kGeral, M.rui).then((x) => ok(x.status === 409, "o cargo já preenchido não recebe outra pessoa (409)", resumo(x)));
  r = await ESTRUTURA(COM_ACESSOS(), "POST", "tirar", { motivo: "Posto por engano, de mentira." }, mGil);
  ok(r.status === 200 && !(await acesso(M.gil)).concessoes.length, "tirado do cargo, o acesso acaba na hora", resumo(r));

  console.log("== os perfis de acesso, o acesso sem cargo e o fim do mandato ==");
  const marcaDoLocal = async () => (await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE CargoId = @c AND Modulo = N'deptos'", { c: K.local }));
  r = await ESTRUTURA(GERAL(), "POST", "perfis", { modulos: ["estrutura", "relatorios"] }, K.local);
  ok(r.status === 400 && await marcaDoLocal() === 1, "um módulo que não existe: 400", resumo(r));
  r = await ESTRUTURA(tDavi, "POST", "perfis", { modulos: ["membros", "deptos"] }, K.local);
  ok(r.status === 403 && await marcaDoLocal() === 1, "o dirigente não mexe nos perfis (403)", resumo(r));
  r = await ESTRUTURA(GERAL(), "POST", "perfis", { modulos: [] }, K.local);
  await aplicarMigracao(530);
  ok(r.status === 200 && await marcaDoLocal() === 0, "a Geral desliga o módulo no cargo, e a 530 de novo não o traz de volta", resumo(r));
  ok(!doDep(L.auth.getSessao(await tokenDe(M.lia))).length, "a entrada seguinte da Lia já vem sem o acesso");
  r = await ESTRUTURA(GERAL(), "POST", "perfis", { modulos: ["deptos"] }, K.local);
  ok(r.status === 200 && doDep(L.auth.getSessao(await tokenDe(M.lia))).length === 1, "ligado de novo, volta", resumo(r));
  r = await ESTRUTURA(GERAL(), "POST", "sem-cargo", { membroId: M.hugo, perfilCargoId: K.local, lugar: { tipo: "CONGREGACAO", id: jatoba }, fim: "2027-06-30", motivo: "Ajuda no relatório dos jovens do Jatobá enquanto o cargo está vago." });
  ok(r.status === 201, "a Geral dá o acesso sem cargo, como líder local da UMADESPA no Jatobá", resumo(r));
  await aceitar(M.hugo, r.body.mandatoId);
  const tHugo = await tokenDe(M.hugo);
  ok(pares(await painel(tHugo)).join() === "UMADESPA/Jatobá" && (await ver(tHugo, UCA, jatoba)).status === 404 && (await ver(tHugo, UMA, ipe)).status === 404, "o acesso sem cargo também fica preso ao departamento e à congregação");
  const ficha = await ESTRUTURA(tDavi, "GET", "congregacoes", undefined, ipe);
  ok(ficha.status === 200 && !/"vagos":\[[^\]]*(UCADESPA|Família)/.test(JSON.stringify(ficha.body)), "a ficha do Ipê abre, e os departamentos sem líder não entram nos vagos cobrados", resumo(ficha));
  await q("UPDATE EstruturaMandatos SET EncerradoEm = @h, Motivo = N'TROCA' WHERE MandatoId = @m", { h: hoje, m: mLia });
  ok(!doDep(L.auth.getSessao(await tokenDe(M.lia))).length && lider(await painel(tPastor), UMA, ipe) === null, "o mandato que acaba tira o acesso, e o painel mostra o cargo vago");
  ok(/50530|Já há gente/.test(await recusa(voltar) || ""), "a volta da 530 se recusa quando já há gente nos cargos");
}

principal().then(() => L.fim("e2e-530 (os departamentos pelo cargo)")).catch((e) => { ok(false, "o roteiro parou no meio", e && e.stack); L.fim("e2e-530 (os departamentos pelo cargo)"); });
