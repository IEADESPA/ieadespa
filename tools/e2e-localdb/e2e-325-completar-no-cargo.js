// e2e-325-completar-no-cargo.js — a issue #325: completar a ficha na hora de pôr no cargo, contra o SQL Server de verdade e pelas rotas de verdade, na ordem em
// que a tela chama. Dados de mentira ("... E2E325", matrículas 998500 a 998530). Prova:
//   1. a busca de "Quem": quem veio da planilha aparece com o aviso, sem acento e com partes do nome, nos cargos da Geral, da área e da congregação; o
//      congregado e quem saiu do rol não; o "%" vale como letra; e o tempo com milhares de pessoas;
//   2. a pessoa escolhida: os campos com o que veio da planilha, para quem completa ESTA ficha; para os outros, a quem pedir, sem dado nenhum da ficha;
//   3. completar e pôr no cargo (Geral, Conselho Fiscal, área, pastor de área e congregação), com a ficha, a pendência, o mandato e a trilha gravados;
//   4. nada afrouxou: a posse sem completar, os 90 dias, o congregado, outra congregação, o parente, a própria pessoa, quem não tem a permissão;
//   5. a ficha completada por outra pessoa no meio do caminho: a posse segue; o cargo recusado depois deixa a ficha completa;
//   6. os cargos da Geral para o ano que vem: o painel e os vagos dizem quem já foi posto; o ocupado até 31/12 oferece pôr o nome de 2027.
// Base em dia com as migrações: `BASE=cenario-242 bash rodar.sh roteiro e2e-325-completar-no-cargo.js` (ou a do ensaio, com 6 mil pessoas).
process.env.AUTH_SECRET = "segredo-do-roteiro-do-completar-325-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { ok, q, um, escalar } = L;
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E325", MS = "Monte Sião E2E325", OU = "Betel E2E325", ANO = "2027-01-01";
const M = { adm: 998500, geral2: 998501, joao: 998502, jose: 998503, novo: 998504, cong: 998505, saiu: 998506, outra: 998507, pastor: 998508, secr: 998509, meio: 998510, irmao: 998511,
  presid: 998512, velho: 998513, mesmo: 998514 };
const T = {
  geral: () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas"]),
  semCadastro: () => L.GERAL(M.geral2, ["estrutura", "permissoes"]),
  soVe: () => L.GERAL(M.geral2, ["estrutura", "permissoes", "pessoas_ver"]),
  local: () => L.LIDER(M.secr, ["estrutura", "pessoas"], [VN]),
  localSemCadastro: () => L.LIDER(M.secr, ["estrutura"], [VN]),
  eleMesmo: () => L.GERAL(M.mesmo, ["estrutura", "permissoes", "pessoas"])
};
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 300)}`;
const COMUNHAO = { situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12" };

async function principal() {
  await L.obterPool();
  await L.importacaoConcluida();
  const id = async (t, p) => (await q(`${t}; SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, p))[0].id;
  const area = await id("INSERT INTO Areas (Nome) VALUES (@n)", { n: "Área E2E325" });
  const C = {};
  for (const n of [VN, MS, OU]) C[n] = await id("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n, a: n === OU ? null : area });
  const ficha = async (m, nome, c, situacao, extra = {}) => {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Sexo, FormaAdmissao, DataAdmissao)
      VALUES (@m, @n, @c, @st, @s, '1980-05-04', N'M', @f, @d)`, { m, n: nome, c: C[c], st: extra.status || "ATIVO", s: situacao, f: extra.forma || null, d: extra.data || null });
    if (situacao === "ARROLAMENTO") await q(`INSERT INTO FichasPendencias (MembroId, Tipo, Detalhe, Origem, AbertaPor, Situacao) VALUES (@m, N'ARROLAMENTO', N'Importada (de mentira).', N'IMPORTACAO', @por, N'ABERTA')`, { m, por: M.adm });
  };
  const membro = { forma: "BATISMO", data: "2000-01-10" };
  for (const [k, nome] of [["adm", "Secretaria Geral E2E325"], ["geral2", "Segunda Geral E2E325"], ["secr", "Secretaria Local E2E325"], ["presid", "Presidente Exemplo E2E325"]]) await ficha(M[k], nome, VN, "EM_COMUNHAO", membro);
  await ficha(M.joao, "João Antônio da Conceição E2E325", VN, "ARROLAMENTO", { forma: "BATISMO", data: "2010-03-12" });
  await ficha(M.jose, "José Exemplo E2E325", MS, "ARROLAMENTO");
  await ficha(M.novo, "Novato Exemplo E2E325", VN, "ARROLAMENTO", { data: "2026-12-01" });
  await ficha(M.cong, "Congregado Exemplo E2E325", VN, "CONGREGADO");
  await ficha(M.saiu, "Saiu Exemplo E2E325", VN, "ARROLAMENTO", { status: "DESLIGADO" });
  await ficha(M.outra, "Otávio Exemplo E2E325", OU, "ARROLAMENTO", membro);
  await ficha(M.pastor, "Pastor Exemplo E2E325", MS, "ARROLAMENTO", membro);
  await ficha(M.meio, "Meio Exemplo E2E325", VN, "ARROLAMENTO", membro);
  await ficha(M.irmao, "Irmão Exemplo E2E325", VN, "ARROLAMENTO", membro);
  await ficha(M.velho, "Cinquenta% Exemplo E2E325", VN, "ARROLAMENTO", membro);
  await ficha(M.mesmo, "Mesmo Exemplo E2E325", VN, "ARROLAMENTO", membro);

  const cargo = (nome, nivel) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
  const alvo = async (nome, nivel, lugarId = null) => ({ cargoId: await cargo(nome, nivel), lugarTipo: nivel === "GERAL" ? "GLOBAL" : nivel, lugarId });
  const consulta = (a) => ({ cargoId: String(a.cargoId), lugarTipo: a.lugarTipo, ...(a.lugarId ? { lugarId: String(a.lugarId) } : {}) });
  const buscar = (token, a, busca) => chamarRota("Estrutura/index.js", { token, binding: { acao: "candidatos" }, query: { ...consulta(a), busca } });
  const escolher = (token, a, m) => chamarRota("Estrutura/index.js", { token, binding: { acao: "candidatos", id: String(m) }, query: consulta(a) });
  const completar = (token, m, corpo) => chamarRota("Arrolamento/index.js", { metodo: "POST", token, binding: { acao: "completar" }, corpo: { matricula: m, ...corpo } });
  const por = (token, a, m, inicio = ANO, posicao = 1) => chamarRota("Estrutura/index.js", { metodo: "POST", token, binding: { acao: "mandatos" }, corpo: { cargoId: a.cargoId, posicao, lugar: { tipo: a.lugarTipo, id: a.lugarId }, membroId: m, inicio } });
  const situacao = (m) => escalar("SELECT SituacaoMembro FROM MembroReferencia WHERE MembroId = @m", { m });
  const mandatos = (m) => escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m });
  const TG = await alvo("Tesoureiro Geral", "GERAL"), VICE = await alvo("1º Vice-Presidente", "GERAL");
  // os cargos da Geral do ensaio (se houver) saem do caminho
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2026-12-30' THEN Inicio ELSE '2026-12-30' END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL");
  const SEC = await alvo("Secretário", "CONGREGACAO", C[VN]), TES = await alvo("Tesoureiro", "CONGREGACAO", C[VN]), DIR = await alvo("Dirigente", "CONGREGACAO", C[VN]);
  const PA = await alvo("Pastor de área", "AREA", area), SA = await alvo("Secretário da área", "AREA", area);
  const ids = (r) => ((r.body && r.body.lista) || []).map((p) => p.membroId);

  console.log("== 1. a busca ==");
  let r = await buscar(T.geral(), TG, "joao conceicao e2e325");
  const j = ((r.body || {}).lista || [])[0] || {};
  ok(r.status === 200 && ids(r).join() === String(M.joao) && j.completar === true && j.congregacao === VN && j.aindaNaoPode === null, "sem acento e com partes do nome: acha quem falta completar, com o aviso e a congregação", res(r));
  ok(ids(await buscar(T.geral(), TG, String(M.joao))).includes(M.joao), "pela matrícula também");
  r = await buscar(T.geral(), TG, "E2E325");
  ok(!ids(r).includes(M.cong) && !ids(r).includes(M.saiu) && ids(r).includes(M.presid), "o congregado e quem saiu do rol não aparecem", ids(r));
  ok(ids(await buscar(T.geral(), TG, "50% E2E325")).length === 0 && ids(await buscar(T.geral(), TG, "cinquenta% exemplo e2e325")).join() === String(M.velho), "o \"%\" digitado vale como letra");
  ok(ids(await buscar(T.geral(), PA, "pastor exemplo e2e325")).join() === String(M.pastor), "para o pastor de área também");
  r = await buscar(T.local(), SEC, "otavio e2e325");
  ok(r.status === 200 && !ids(r).length && !r.body.deFora, "a congregação não fica sabendo de quem é de fora do alcance dela", res(r));
  r = await buscar(T.geral(), SEC, "otavio e2e325");
  ok(JSON.stringify(r.body.deFora) === JSON.stringify([`Otávio Exemplo E2E325 é membro de ${OU}. Para este cargo, transfira primeiro para ${VN}.`]), "a Geral vê onde a pessoa é membro", res(r));
  const n = await escalar("SELECT COUNT(*) FROM MembroReferencia");
  const tempos = [];
  for (const b of ["maria", "jose silva", "e2e325", "an", "santos"]) { const t0 = Date.now(); r = await buscar(T.geral(), TG, b); tempos.push(Date.now() - t0); ok(r.status === 200 && ids(r).length <= 15, `"${b}": no máximo 15`, ids(r).length); }
  console.log(`  (${n} pessoas no cadastro; a busca levou ${tempos.join(", ")} ms)`);
  ok(Math.max(...tempos) < 1000, "a busca responde em menos de 1 segundo", tempos);

  console.log("== 2. a pessoa escolhida ==");
  r = await escolher(T.geral(), TG, M.joao);
  ok(r.status === 200 && r.body.jaTem === null && JSON.stringify(r.body.completar) === JSON.stringify({ pode: true, ficha: { matricula: M.joao, nascimento: "1980-05-04", congregacaoId: C[VN], formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12" } }), "os campos vêm com o que a planilha trouxe", res(r));
  for (const [quem, token] of [["sem a permissão do cadastro", T.semCadastro()], ["só vê o cadastro", T.soVe()]]) {
    r = await escolher(token, TG, M.joao);
    ok(r.status === 200 && r.body.completar.pode === false && r.body.completar.motivo.includes(`Peça à secretaria de ${VN}, à da área ou à Geral.`) && !JSON.stringify(r.body).includes("1980"), `${quem}: a quem pedir, sem dado da ficha`, res(r));
  }
  r = await escolher(T.eleMesmo(), TG, M.mesmo);
  ok(r.body.completar && r.body.completar.pode === false && /própria ficha/.test(r.body.completar.motivo), "a própria pessoa não completa a dela", res(r));
  const fora = await escolher(T.local(), SEC, M.outra), naoHa = await escolher(T.local(), SEC, 999999999);
  ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoHa.body), "fora do alcance responde igual a quem não existe", [res(fora), res(naoHa)]);
  r = await escolher(T.geral(), TG, M.presid);
  ok(r.status === 200 && !("completar" in r.body), "quem já tem a ficha completa: nada a completar", res(r));

  console.log("== 3. nada afrouxou ==");
  r = await por(T.geral(), TG, M.joao);
  ok(r.status === 409 && /^Falta completar a ficha/.test(r.body.mensagem) && (await mandatos(M.joao)) === 0, "pôr sem completar: recusado", res(r));
  r = await completar(T.semCadastro(), M.joao, COMUNHAO);
  ok(r.status === 403 && (await situacao(M.joao)) === "ARROLAMENTO", "completar sem a permissão do cadastro: 403", res(r));
  r = await completar(T.soVe(), M.joao, COMUNHAO);
  ok(r.status === 403 && (await situacao(M.joao)) === "ARROLAMENTO", "completar só com o ver: 403", res(r));
  r = await completar(T.local(), M.jose, COMUNHAO);
  ok((r.body || {}).sucesso === false && (await situacao(M.jose)) === "ARROLAMENTO", "completar a de outra congregação: não", res(r));
  await completar(T.geral(), M.novo, { ...COMUNHAO, dataAdmissao: "2026-12-01" });
  r = await por(T.geral(), TG, M.novo);
  ok(r.status === 409 && /90 dias/.test(r.body.mensagem) && (await mandatos(M.novo)) === 0, "completada com menos de 90 dias: não entra no cargo", res(r));

  console.log("== 4. completar e pôr no cargo ==");
  const inteiro = async (rotulo, token, a, m, corpo = COMUNHAO, posicao = 1) => {
    const e = await escolher(token, a, m), c = await completar(token, m, corpo), p = await por(token, a, m, ANO, posicao);
    const pend = await um("SELECT Situacao, Resolucao FROM FichasPendencias WHERE MembroId = @m AND Tipo = N'ARROLAMENTO'", { m });
    const man = await um("SELECT CONVERT(char(10), Inicio, 23) AS Inicio, CONVERT(char(10), Fim, 23) AS Fim FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m });
    ok(e.status === 200 && e.body.completar.pode && c.status === 200 && p.status === 201 && (await situacao(m)) === "EM_COMUNHAO" && pend.Situacao === "RESOLVIDA" && man && man.Inicio === ANO && man.Fim === "2027-12-31", rotulo, [res(e), res(c), res(p), pend, man]);
    return p;
  };
  await inteiro("o Tesoureiro Geral", T.geral(), TG, M.joao);
  await inteiro("o pastor de área", T.geral(), PA, M.pastor);
  await inteiro("o secretário da área", T.geral(), SA, M.jose);
  await inteiro("o secretário da congregação, pela própria congregação", T.local(), SEC, M.velho);
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'MembroReferencia' AND RegistroId = @m AND Acao = N'Completou o arrolamento' AND UsuarioId = @por", { m: String(M.velho), por: M.secr }) === 1, "a trilha diz quem completou");

  console.log("== 5. outra pessoa completa no meio; o cargo recusado depois ==");
  await completar(T.local(), M.meio, COMUNHAO);
  r = await completar(T.geral(), M.meio, COMUNHAO);
  const de = await escolher(T.geral(), DIR, M.meio);
  ok(r.status === 409 && de.status === 200 && !("completar" in de.body) && (await por(T.geral(), DIR, M.meio)).status === 201, "a segunda leva 409, a pessoa lida de novo já não tem o que completar, e a posse segue", [res(r), res(de)]);
  const c5 = await completar(T.geral(), M.irmao, COMUNHAO);
  r = await por(T.geral(), TG, M.irmao);
  ok(c5.status === 200 && r.status === 409 && (await situacao(M.irmao)) === "EM_COMUNHAO" && (await mandatos(M.irmao)) === 0, "o cargo já ocupado: a posse é recusada e a ficha fica completa", [res(c5), res(r)]);
  ok((await por(T.geral(), VICE, M.irmao)).status === 201 && (await por(T.localSemCadastro(), TES, M.presid)).status === 201, "e a pessoa entra noutro cargo depois; quem não completa cadastro continua pondo quem já tem a ficha completa");

  console.log("== 6. os cargos da Geral para o ano que vem ==");
  const SG = await alvo("Secretário Geral", "GERAL"), abrir = (acao, id) => chamarRota("Estrutura/index.js", { token: T.geral(), binding: { acao, ...(id ? { id: String(id) } : {}) }, query: {} });
  r = await abrir("painel");
  const av = ((r.body || {}).precisa || []).find((x) => x.chave === `vago:G:${TG.cargoId}:1`) || {};
  ok(av.titulo === "Tesoureiro Geral: já posto" && /começa em 01\/01\/2027$/.test(av.depois || "") && av.acao && av.acao.alvo.proximo && av.acao.alvo.proximo.inicio === ANO, "o painel diz quem já foi posto, e o \"Preencher\" leva o dia dele", JSON.stringify(av));
  r = await abrir("vagos");
  const vg = ((r.body || {}).linhas || []).find((x) => x.acao && x.acao.alvo && x.acao.alvo.lugarTipo === "GLOBAL" && x.acao.alvo.cargoId === TG.cargoId);
  ok(vg && vg.acao.alvo.proximo && vg.acao.alvo.proximo.inicio === ANO, "os cargos vagos levam o mesmo", res(r));
  ok((await por(T.geral(), SG, M.geral2, "2026-12-30")).status === 201, "alguém no cargo só até 31/12");
  const novoNome = async () => { const x = await abrir("perfis", SG.cargoId); return ((x.body || {}).pessoas || []).map((p) => p.porONovo || null); };
  let nn = await novoNome();
  ok(nn.length === 1 && nn[0] && nn[0].inicio === ANO && nn[0].cargoId === SG.cargoId, "\"Quem tem este cargo\" oferece pôr o nome de 2027", nn);
  r = await por(T.geral(), SG, M.geral2, nn[0] && nn[0].inicio);
  nn = await novoNome();
  ok(r.status === 201 && nn.length === 2 && nn.every((x) => !x), "posto o de 2027 (a mesma pessoa que continua), deixa de oferecer", [res(r), nn]);
}
principal().catch((e) => ok(false, "o roteiro parou no meio", e && e.stack)).finally(() => { L.fim("e2e-325"); L.shimEncerrar(); });
