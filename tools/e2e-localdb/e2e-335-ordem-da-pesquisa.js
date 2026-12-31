// e2e-335-ordem-da-pesquisa.js — a issue #335: ao pôr alguém no cargo, a pesquisa mostra primeiro quem COMEÇA com o que foi digitado; depois quem tem uma palavra
// que começa assim; depois o resto; no empate, pelo nome, sem ligar para acento nem maiúscula. Contra o SQL Server de verdade e pelas rotas de verdade. Dados de
// mentira ("... E2E335", matrículas 998600 a 998630). Prova:
//   1. a ordem, com mais gente do que cabe na lista (15): sem ela, quem começa com o texto ficaria de fora;
//   2. nada mudou no que se acha: partes do nome, o "%" como letra, a matrícula, o alcance de cada nível;
//   3. as outras duas portas do cargo: o acesso sem cargo e o pastor de área.
// Em qualquer base em dia: `BASE=cenario-509 bash rodar.sh roteiro e2e-335-ordem-da-pesquisa.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-ordem-335-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-31T15:00:00Z");
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E335", MS = "Monte Sião E2E335", ADM = 998600, SECR = 998601;
const geral = () => L.GERAL(ADM, ["estrutura", "permissoes", "pessoas"]);
const local = () => L.LIDER(SECR, ["estrutura", "pessoas"], [VN]);

async function principal() {
  await L.obterPool();
  await L.importacaoConcluida();
  const id = async (t, p) => (await q(`${t}; SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, p))[0].id;
  const area = await id("INSERT INTO Areas (Nome) VALUES (@n)", { n: "Área E2E335" });
  const C = {};
  for (const n of [VN, MS]) C[n] = await id("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n, a: area });
  const ficha = (m, nome, c = VN) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Sexo, FormaAdmissao, DataAdmissao)
    VALUES (@m, @n, @c, 'ATIVO', N'EM_COMUNHAO', '1980-05-04', N'M', N'BATISMO', '2000-01-10')`, { m, n: nome, c: C[c] });
  await ficha(ADM, "Secretaria Geral E2E335"); await ficha(SECR, "Secretaria Local E2E335");
  // 16 com o texto no MEIO de uma palavra, todos no começo do alfabeto: enchem a lista de 15 sozinhos
  for (let i = 1; i <= 16; i++) await ficha(998601 + i, `Abel Quezeqi ${String(i).padStart(2, "0")}`);
  await ficha(998618, "Carlos ZEQIAS Exemplo"); await ficha(998619, "Bento da Zéqi Exemplo", MS);
  await ficha(998620, "Zeqinha Exemplo"); await ficha(998621, "ZEQIEL Exemplo"); await ficha(998622, "Zéqia Exemplo", MS); await ficha(998623, "zeqio Exemplo");
  await ficha(998624, "Ada 5%zeqx Exemplo"); await ficha(998625, "%Zeqx Exemplo");

  const cargo = (nome, nivel) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
  const TG = { cargoId: String(await cargo("Tesoureiro Geral", "GERAL")), lugarTipo: "GLOBAL" };
  const SEC = { cargoId: String(await cargo("Secretário", "CONGREGACAO")), lugarTipo: "CONGREGACAO", lugarId: String(C[VN]) };
  const lista = (r, onde) => (r.status === 200 && r.body && r.body[onde] ? r.body[onde].map((p) => p.membroId) : [`HTTP ${r.status}`]);
  const buscar = async (token, a, busca) => lista(await chamarRota("Estrutura/index.js", { token, binding: { acao: "candidatos" }, query: { ...a, busca } }), "lista");
  const igual = (achou, espera, msg) => ok(JSON.stringify(achou) === JSON.stringify(espera), msg, `veio ${achou.join()} | esperado ${espera.join()}`);
  const abeis = (n) => Array.from({ length: n }, (_, i) => 998602 + i);
  const COMECAM = [998622, 998621, 998620, 998623], PALAVRA = [998619, 998618];   // Zéqia, ZEQIEL, Zeqinha, zeqio | Bento da Zéqi, Carlos ZEQIAS

  console.log("== 1. a ordem ==");
  for (const b of ["zeqi", "ZÉQI"]) igual(await buscar(geral(), TG, b), [...COMECAM, 998619, 998618, ...abeis(9)].slice(0, 15), `"${b}": quem começa, depois a palavra que começa, depois o resto, 15 ao todo`);
  igual(await buscar(geral(), TG, "zeqi exemplo"), [...COMECAM, ...PALAVRA], "com duas palavras também");

  console.log("== 2. o que se acha é o mesmo ==");
  igual(await buscar(geral(), TG, "abel 16"), [998617], "por partes do nome");
  igual(await buscar(geral(), TG, "%zeqx"), [998625, 998624], "o \"%\" digitado vale como letra, também na ordem");
  igual(await buscar(geral(), TG, "998621"), [998621], "pela matrícula");
  igual(await buscar(local(), SEC, "zeqi exemplo"), [998621, 998620, 998623, 998618], "a congregação só vê os dela, na mesma ordem");

  console.log("== 3. as outras portas do cargo ==");
  igual(lista(await chamarRota("Estrutura/index.js", { token: geral(), binding: { acao: "sem-cargo", id: "quem" }, query: { busca: "zeqi" } }), "lista"), [...COMECAM, ...PALAVRA, ...abeis(9)], "o acesso sem cargo");
  igual(lista(await chamarRota("EstruturaIgrejas/index.js", { token: geral(), binding: { acao: "pastor" }, query: { q: "zeqi" } }), "pessoas"), [...COMECAM, ...PALAVRA, ...abeis(4)], "o pastor de área (10)");
}
principal().catch((e) => ok(false, "o roteiro parou no meio", e && e.stack)).finally(() => { L.fim("e2e-335"); L.shimEncerrar(); });
