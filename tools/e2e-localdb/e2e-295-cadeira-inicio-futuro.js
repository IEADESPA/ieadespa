// e2e-295-cadeira-inicio-futuro.js — a cadeira e a vaga de comissão postas para começar numa data futura só contam a partir do dia, no dia de Belém (#295),
// contra o SQL Server de verdade. Base: cenario-prod (`BASE=cenario-prod bash rodar.sh roteiro e2e-295-cadeira-inicio-futuro.js`); sem migração. O relógio
// (relogio.js) anda pela virada de 31/12/2027 para 01/01/2028, só com dados de mentira. Cobre:
//   1. quem começa em 01/01 não conta às 12h, 21h e 23h59 de 31/12, e conta à 00h00 de 01/01: as comissões, o caminho na CLI, o voto do Conselho Fiscal, o
//      acompanhamento dos Distritos, o parecer do Conselho Consultivo, o Presidente em exercício e "Meus órgãos"; quem já tinha começado conta nas quatro horas;
//   2. a sucessão: até o dia 01/01, o 1º vice responde; no dia, o Presidente novo;
//   3. quem é posto numa comissão às 22h de Belém já conta na mesma noite;
//   4. antes de pôr alguém, a cadeira de quem começa depois já está tomada.
process.env.AUTH_SECRET = "segredo-do-roteiro-cadeira-295-" + "x".repeat(28);
const RELOGIO = require("./relogio");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const m = (nome) => require(path.join(API, "shared", nome));
const { sql } = m("db");
const comissoes = m("comissoes"), diretoria = m("diretoria");

const B = 3295000;
const ID = { geral: B + 1, titularDeSempre: B + 2, titularNovo: B + 3, ceiDeSempre: B + 4, ceiNovo: B + 5, ccjDeSempre: B + 6, ccjNova: B + 7, ccjDaNoite: B + 8, tecDeSempre: B + 9, tecNovo: B + 10,
  presidenteNovo: B + 11, vice: B + 12 };
const HORAS = [["12h00 de 31/12", "2027-12-31T15:00:00Z", false], ["21h00 de 31/12", "2028-01-01T00:00:00Z", false], ["23h59 de 31/12", "2028-01-01T02:59:00Z", false], ["00h00 de 01/01", "2028-01-01T03:00:00Z", true]];

async function principal() {
  RELOGIO.fixar(HORAS[0][1]);
  const pool = await obterPool();
  console.log("== o cenário ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Cadeira E2E295'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Cadeira E2E295', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const [apelido, id] of Object.entries(ID)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1975-03-10', '2020-08-15', 'M')`, { id, n: `Pessoa ${apelido} E2E295`, c: cong });
  }
  const orgao = (s) => escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = @s", { s });
  const o = { cei: await orgao("CEI"), conselho: await orgao("CONSELHO_FISCAL"), diretoria: await orgao("DIRETORIA_EXECUTIVA"), tecnico: await orgao("CONSELHO_CONSULTIVO_TECNICO") };
  ok(Object.values(o).every(Boolean), "a base tem os órgãos centrais", o);
  await q("UPDATE Assentos SET DataFim = '2027-06-30', MotivoEncerramento = N'roteiro 295' WHERE DataFim IS NULL AND OrgaoId IN (@a, @b, @c, @d)", { a: o.cei, b: o.conselho, c: o.diretoria, d: o.tecnico });
  await q("UPDATE ComissaoMembros SET DataFim = '2027-06-30', MotivoEncerramento = N'roteiro 295' WHERE DataFim IS NULL");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2027-06-30' THEN Inicio ELSE '2027-06-30' END, Motivo = N'TIRADO' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL");
  const geral = () => L.GERAL(ID.geral, ["pessoas", "reunioes", "cli", "assembleia"]);
  const cadeira = async (membroId, orgaoId, cargoOuFuncao, dataInicio, frase) => {
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId, orgaoId, tipoAssento: "FUNCAO", cargoOuFuncao, dataInicio, duracaoMeses: 24 } });
    ok(r.status === 201, frase, `${r.status} ${JSON.stringify(r.body).slice(0, 220)}`);
    return r;
  };
  const ANTES = "2027-01-10", DEPOIS = "2028-01-01";
  await cadeira(ID.titularDeSempre, o.conselho, "TITULAR_1", ANTES, "o 1º titular do Conselho Fiscal, já no cargo");
  await cadeira(ID.titularNovo, o.conselho, "TITULAR_2", DEPOIS, "o 2º titular, posto para 01/01");
  await cadeira(ID.ceiDeSempre, o.cei, "TITULAR_1", ANTES, "o 1º titular do CEI, já no cargo");
  await cadeira(ID.ceiNovo, o.cei, "TITULAR_2", DEPOIS, "o 2º titular do CEI, posto para 01/01");
  const cargoTec = Object.keys(diretoria.CARGOS_CONSELHO_CONSULTIVO);
  await cadeira(ID.tecDeSempre, o.tecnico, cargoTec[0], ANTES, "o Conselho Consultivo, já no cargo");
  await cadeira(ID.tecNovo, o.tecnico, cargoTec[1], DEPOIS, "o Conselho Consultivo, posto para 01/01");
  await cadeira(ID.vice, o.diretoria, "VICE_PRESIDENTE_1", ANTES, "o 1º vice-presidente, já no cargo");
  await cadeira(ID.presidenteNovo, o.diretoria, "PRESIDENTE", DEPOIS, "o Presidente novo, posto para 01/01");
  await q("INSERT INTO ComissaoMembros (Sigla, MembroId, DataInicio) VALUES (N'CCJ', @a, '2027-01-10'), (N'CCJ', @b, '2028-01-01')", { a: ID.ccjDeSempre, b: ID.ccjNova });

  console.log("== 1 e 2. a virada, lugar por lugar ==");
  const tem = (lista, id) => lista.some((x) => Number(x.membroId || x.id) === id);
  const orgaosDe = async (id) => (await chamarRota("MinhaFrequencia/index.js", { binding: { matricula: String(id) }, token: L.sessao(id, { via: "SENHA", permissoes: [] }) })).body.assentos || [];
  for (const [hora, iso, virou] of HORAS) {
    RELOGIO.fixar(iso);
    const hoje = m("dataBrasilia").hojeBrasilia();
    const par = async (frase, conta, deSempre, novo) => ok((await conta(deSempre)) === true && (await conta(novo)) === virou, `${hora}: ${frase}: quem já estava conta; quem começa em 01/01 ${virou ? "já conta" : "ainda não"}`, { deSempre: await conta(deSempre), novo: await conta(novo) });
    await par("a CCJ", async (id) => tem(await comissoes.composicaoCCJ(pool), id), ID.ccjDeSempre, ID.ccjNova);
    await par("a comissão pela sigla", async (id) => tem(await comissoes.composicaoPorSiglaEleita(pool, "CCJ"), id), ID.ccjDeSempre, ID.ccjNova);
    await par("a CFO", async (id) => tem(await comissoes.composicaoCFO(pool), id), ID.titularDeSempre, ID.titularNovo);
    await par("a CEP", async (id) => tem(await comissoes.composicaoCEP(pool), id), ID.ceiDeSempre, ID.ceiNovo);
    await par("o caminho na CLI", async (id) => (await m("afmDb").caminhosNaCLI(pool, id)).some((c) => c.via === "ASSENTO"), ID.titularDeSempre, ID.titularNovo);
    await par("o voto do Conselho Fiscal", async (id) => tem(await m("finAberturaDb").conselheiros(() => pool.request()), id), ID.titularDeSempre, ID.titularNovo);
    await par("o Conselho Fiscal nos Distritos", async (id) => (await m("distritosDb").montarAlcance(pool, { membroId: id, geral: false, hoje })).nif, ID.titularDeSempre, ID.titularNovo);
    await par("o parecer do Conselho Consultivo", (id) => m("parecerViabilidade").membroNoConselhoConsultivo(pool, id), ID.tecDeSempre, ID.tecNovo);
    await par("\"Meus órgãos\" (a cadeira aparece sempre, e diz se ainda vai começar)", async (id) => { const [x, ...resto] = await orgaosDe(id); return !!x && !resto.length && x.aComecar === false; }, ID.titularDeSempre, ID.titularNovo);
    const lista = (await chamarRota("GestaoAssentos/index.js", { token: geral(), query: { orgaoId: o.conselho } })).body;
    ok(Array.isArray(lista) && lista.find((x) => Number(x.membroId) === ID.titularNovo).situacaoEfetiva === (virou ? "ATIVA" : "A_COMECAR") && lista.find((x) => Number(x.membroId) === ID.titularDeSempre).situacaoEfetiva === "ATIVA",
      `${hora}: a lista das cadeiras diz ${virou ? "ativa" : "que a nova ainda não começou"}`);
    ok((await diretoria.ehPresidenteAtual(pool, sql, ID.presidenteNovo)) === virou, `${hora}: o Presidente novo ${virou ? "já exerce" : "ainda não exerce"}`);
    const s = await diretoria.calcularSucessaoPresidencial(pool, sql, o.diretoria, o.cei);
    ok(virou ? s.vago === false && Number(s.presidente.membroId) === ID.presidenteNovo : s.vago === true && Number(s.interino.membroId) === ID.vice, `${hora}: ${virou ? "o Presidente é o novo" : "quem responde é o 1º vice"}`, s);
  }

  console.log("== 3. a vaga posta às 22h de Belém ==");
  RELOGIO.fixar("2027-12-31T01:00:00Z");   // 30/12, 22h
  const posta = await chamarRota("GestaoComissoes/index.js", { metodo: "POST", token: geral(), binding: { sigla: "CCJ" }, corpo: { membroId: ID.ccjDaNoite } });
  ok(posta.status === 201, "30/12, 22h: a pessoa é posta na CCJ", `${posta.status} ${JSON.stringify(posta.body)}`);
  ok(tem(await comissoes.composicaoCCJ(pool), ID.ccjDaNoite), "e já conta na mesma noite");
  ok((await escalar("SELECT CONVERT(varchar(10), DataInicio, 120) FROM ComissaoMembros WHERE MembroId = @m", { m: ID.ccjDaNoite })) === "2027-12-30", "com o início em 30/12, o dia de Belém");

  console.log("== 4. a cadeira de quem começa depois já está tomada ==");
  const tomada = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.ccjNova, orgaoId: o.conselho, tipoAssento: "FUNCAO", cargoOuFuncao: "TITULAR_2" } });
  ok(tomada.body.sucesso === false && /Já existe alguém ocupando/.test(tomada.body.mensagem), "o 2º titular do Conselho Fiscal não se põe duas vezes", JSON.stringify(tomada.body));
  const acumulo = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.titularNovo, orgaoId: o.cei, tipoAssento: "FUNCAO", cargoOuFuncao: "TITULAR_3" } });
  ok(acumulo.body.sucesso === false && /vedado o acúmulo/.test(acumulo.body.mensagem), "quem começa em 01/01 no Conselho Fiscal não entra no CEI", JSON.stringify(acumulo.body));
  const cheia = await chamarRota("GestaoComissoes/index.js", { metodo: "POST", token: geral(), binding: { sigla: "CCJ" }, corpo: { membroId: ID.vice } });
  ok(cheia.body.sucesso === false && /já tem 3 membros/.test(cheia.body.mensagem), "a CCJ com três nomes, um deles para 01/01, não recebe o quarto", JSON.stringify(cheia.body));
}

principal().then(() => fim("e2e-295 (a cadeira com início no futuro não conta antes do dia)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
