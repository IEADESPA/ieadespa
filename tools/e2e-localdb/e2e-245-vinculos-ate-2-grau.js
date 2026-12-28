// e2e-245-vinculos-ate-2-grau.js — os vínculos de família até o 2º grau (#245, rodada 41) contra o SQL Server de verdade. Base: qualquer uma com a 191
// (`BASE=cenario-prod bash rodar.sh roteiro e2e-245-vinculos-ate-2-grau.js`); o roteiro monta o próprio cenário e aplica a migração 232 duas vezes, como dois
// deploys, com ligações já gravadas. Só dados de mentira. Cobre:
//   1. a 232: as ligações de antes ficam idênticas; os 8 vínculos com o grau; o nome que a Geral mudou fica; rodar de novo não muda nada;
//   2. a lista das Configurações: só a Geral; congregação, área, membro e sem sessão são recusados, com a mesma resposta;
//   3. a ficha: ligada de um lado só, aparece nas duas pontas ("neto dela", "avó dele"), com o grau;
//   4. outra congregação: não vê, não liga e não desliga; a resposta é igual para quem existe e quem não existe; lixo e injeção não passam;
//   5. a vedação até o 2º grau: a avó conta, a filha dela (tia do neto) não entra pela ligação da avó, e os vínculos de antes contam como antes.
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, API } = L;
const { chamarRota } = require("./lib-afm");
const { existeParentescoAte2Grau } = require(path.join(API, "shared", "parentesco"));

const B = 3245000;
const ID = { geral: B + 1, secA: B + 2, secB: B + 3, rute: B + 4, pedro: B + 5, sonia: B + 6, gerson: B + 7, fora: B + 8, fora2: B + 9, pai: B + 10, tio: B + 11 };
const PASTA = path.join(API, "..", "sql", "migrations");
const M232 = fs.readFileSync(path.join(PASTA, "232_vinculos_ate_2_grau.sql"), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar232 = async () => { for (const lote of M232) await q(lote); };
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 220)}`;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ligacoes = () => q("SELECT VinculoId, MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoEm, CriadoPor, PeloAutoatendimento FROM VinculosFamiliares ORDER BY VinculoId");
const tipos = () => q("SELECT TipoVinculoId, Codigo, RotuloDireto, RotuloInverso, Simetrico, Ativo, Grau FROM TiposVinculoFamiliar ORDER BY TipoVinculoId");

async function principal() {
  const pool = await obterPool();
  const { sql } = require(path.join(API, "shared", "db"));
  const criar = async (tabela, nome, extra = "", p = {}) => (await q(`INSERT INTO ${tabela} (Nome${extra ? ", " + extra : ""}) VALUES (@n${extra ? ", @x" : ""}); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, { n: nome, ...p }))[0].id;
  const area = await criar("Areas", "Área E2E245");
  const A = "Congregação A E2E245", C = "Congregação B E2E245";
  const congA = await criar("Congregacoes", A, "AreaId", { x: area }), congB = await criar("Congregacoes", C, "AreaId", { x: area });
  const pessoa = (id, nome, cong, sexo) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1985-03-21', '2010-05-16', @s)`, { id, n: `${nome} E2E245`, c: cong, s: sexo });
  for (const [id, nome, cong, sexo] of [[ID.geral, "Ester Geral", congA, "F"], [ID.secA, "Joana", congA, "F"], [ID.secB, "Marta", congB, "F"], [ID.rute, "Rute", congA, "F"], [ID.pedro, "Pedro", congA, "M"],
    [ID.sonia, "Sônia", congA, "F"], [ID.gerson, "Gerson", congA, null], [ID.fora, "Otávio de Fora", congB, "M"], [ID.fora2, "Lia de Fora", congB, "F"], [ID.pai, "Caio", congA, "M"], [ID.tio, "Davi", congA, "M"]]) await pessoa(id, nome, cong, sexo);

  console.log("== 1. a migração 232, com ligações já gravadas ==");
  const jaTem = (await escalar("SELECT COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau')")) !== null;
  ok(!jaTem, "a base ainda não tem a 232 (a prova é da ida)");
  const idDe = (codigo) => escalar("SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = @c", { c: codigo });
  const gravar = async (a, b, codigo) => q("INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, CriadoPor) VALUES (@a, @b, @t, @p)", { a, b, t: await idDe(codigo), p: ID.secA });
  await gravar(ID.rute, ID.sonia, "PAI_FILHO");      // a Rute é mãe da Sônia
  await gravar(ID.pai, ID.tio, "IRMAO");
  await gravar(ID.pai, ID.pedro, "PAI_FILHO");       // o Davi é tio do Pedro: 3º grau, dois passos de antes
  await gravar(ID.fora, ID.fora2, "CONJUGE");
  await q("UPDATE TiposVinculoFamiliar SET RotuloDireto = N'Irmão(ã) de' WHERE Codigo = 'IRMAO'");   // o nome que a Geral mudou em Catálogos
  const antes = await ligacoes();
  await aplicar232();
  const t1 = await tipos();
  ok(antes.length >= 4 && igual(await ligacoes(), antes), `as ${antes.length} ligações de antes ficam idênticas`);
  await aplicar232();
  ok(igual(await tipos(), t1) && igual(await ligacoes(), antes), "a 232 pela segunda vez não muda nada");
  const tipo = (c) => t1.find((t) => t.Codigo === c) || {};
  ok(igual(["CONJUGE", "PAI_FILHO", "SOGRO_GENRO_NORA", "PADRASTO_ENTEADO", "IRMAO", "AVO_NETO", "CUNHADO", "AVO_CONJUGE"].map((c) => tipo(c).Grau), [null, 1, 1, 1, 2, 2, 2, 2]), "o grau de cada um dos 8", t1);
  ok(tipo("PAI_FILHO").RotuloDireto === "Pai ou mãe de" && tipo("SOGRO_GENRO_NORA").RotuloInverso === "Genro ou nora de", "os nomes aprovados");
  ok(tipo("IRMAO").RotuloDireto === "Irmão(ã) de", "o nome que a Geral mudou fica");

  console.log("== 2. a lista das Configurações ==");
  const geral = L.sessao(ID.geral, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] });
  const secA = L.LIDER(ID.secA, ["pessoas"], [A]), secB = L.LIDER(ID.secB, ["pessoas"], [C]);
  const lista = (token) => chamarRota("VinculosTipos/index.js", { metodo: "GET", token });
  const daGeral = await lista(geral);
  const linha = (c) => ((daGeral.body || {}).tipos || []).find((t) => t.codigo === c) || {};
  ok(daGeral.status === 200 && daGeral.body.tipos.length >= 8, "a Geral recebe a lista", resumo(daGeral));
  ok(linha("PAI_FILHO").ligacoes === antes.filter((v) => v.TipoVinculoId === tipo("PAI_FILHO").TipoVinculoId).length && linha("AVO_NETO").ligacoes === 0, "a contagem é a do banco", linha("PAI_FILHO"));
  const negadas = [await lista(secA), await lista(secB), await lista(L.LIDER(ID.secA, ["pessoas"], [A, C]))];
  ok(negadas.every((r) => r.status === 403) && new Set(negadas.map((r) => JSON.stringify(r.body))).size === 1, "congregação, outra congregação e quem tem as duas: 403, a mesma resposta", negadas.map(resumo));
  ok([401, 403].includes((await lista(L.sessao(ID.pedro, { via: "MEMBRO" }))).status), "o membro comum é recusado");
  ok((await lista(undefined)).status === 401, "sem sessão: 401");

  console.log("== 3. a ficha ==");
  const V = "GestaoVinculosFamiliares/index.js";
  const ligar = (token, a, b, t) => chamarRota(V, { metodo: "POST", token, corpo: { membroId: a, membroParenteId: b, tipoVinculoId: t } });
  const ficha = async (token, id) => (await chamarRota(V, { metodo: "GET", token, query: { membroId: String(id) } })).body;
  const avo = tipo("AVO_NETO").TipoVinculoId, cunhado = tipo("CUNHADO").TipoVinculoId;
  ok((await ligar(secA, ID.rute, ID.pedro, avo)).status === 201 && (await ligar(secA, ID.rute, ID.gerson, cunhado)).status === 201, "a secretaria liga a Rute ao Pedro (avó) e ao Gerson (cunhada)");
  const daRute = await ficha(secA, ID.rute);
  const ver = (l, id) => { const v = l.find((x) => x.outraPessoaId === id) || {}; return [v.parentesco, v.grau]; };
  ok(igual(ver(daRute, ID.pedro), ["neto dela", 2]) && igual(ver(daRute, ID.sonia), ["filha dela", 1]) && igual(ver(daRute, ID.gerson), ["cunhado(a) dela", 2]), "na ficha da Rute: neto dela, filha dela, cunhado(a) dela", daRute);
  ok(igual(ver(await ficha(secA, ID.pedro), ID.rute), ["avó dele", 2]), "na do Pedro aparece sozinho: avó dele");
  ok(daRute.every((v) => !("sexoOutra" in v) && !("sexoDono" in v)), "o sexo não sai na resposta");

  console.log("== 4. outra congregação, lixo e injeção ==");
  const total = await escalar("SELECT COUNT(*) FROM VinculosFamiliares");
  ok(igual(await ficha(secB, ID.rute), []) && igual(await ficha(secB, 999999999), []), "a secretária de outra congregação vê a mesma lista vazia para quem existe e quem não existe");
  const r1 = await ligar(secB, ID.rute, ID.secB, avo), r2 = await ligar(secB, 999999999, ID.secB, avo);
  ok(r1.body.sucesso === false && r1.status === r2.status && igual(r1.body, r2.body), "e não liga: a mesma recusa", [resumo(r1), resumo(r2)]);
  const vId = daRute.find((v) => v.outraPessoaId === ID.pedro).vinculoId;
  const apagar = (id) => chamarRota(V, { metodo: "DELETE", token: secB, binding: { id: String(id) } });
  const d1 = await apagar(vId), d2 = await apagar(999999999);
  ok(d1.body.sucesso === false && d1.status === d2.status && igual(d1.body, d2.body), "e não desliga: a mesma recusa", [resumo(d1), resumo(d2)]);
  for (const lixo of ["1 OR 1=1", "1; DROP TABLE VinculosFamiliares", -1, 0, 1.5, "0x1", [avo], { a: 1 }, null, 999999999]) {
    const r = await ligar(secA, ID.secA, ID.pedro, lixo);
    ok(r.status < 500 && r.body.sucesso === false, `tipo de vínculo ${JSON.stringify(lixo)}: recusado, sem erro do servidor`, resumo(r));
  }
  ok((await escalar("SELECT COUNT(*) FROM VinculosFamiliares")) === total, "nada foi gravado nem apagado");

  console.log("== 5. a vedação até o 2º grau ==");
  const parente = async (a, b, max) => (await existeParentescoAte2Grau(pool, sql, a, new Set([b]), max)).encontrado;
  ok(await parente(ID.pedro, ID.rute) && await parente(ID.rute, ID.pedro), "a avó ligada direto é parente até o 2º grau, dos dois lados");
  ok(!(await parente(ID.pedro, ID.sonia)) && await parente(ID.pedro, ID.sonia, 3), "a filha da avó (tia) não entra no 2º grau, e entra no 3º do relator");
  ok(await parente(ID.pedro, ID.tio), "os vínculos de antes contam como antes (pai e irmão do pai: dois passos)");
  ok(!(await parente(ID.pedro, ID.fora)), "quem não é da família não entra");
}

principal().then(() => fim("e2e-245 (os vínculos de família até o 2º grau)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
