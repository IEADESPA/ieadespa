// e2e-245-vinculos-ate-2-grau.js — os vínculos de família até o 2º grau (#245, rodada 41) contra o SQL Server de verdade. Base: qualquer uma com a 191
// (`BASE=cenario-prod bash rodar.sh roteiro e2e-245-vinculos-ate-2-grau.js`); o roteiro monta o próprio cenário e aplica a migração 232 duas vezes, como dois
// deploys, com ligações já gravadas. Só dados de mentira. Cobre:
//   1. a 232: as ligações de antes ficam idênticas; os 8 vínculos com o grau; o nome que a Geral mudou fica; rodar de novo não muda nada; no fim (parte 6), a
//      volta escrita na própria migração e a ida de novo, com ligação de avô e de cunhado já gravada: nenhum vínculo fica sem o grau;
//   2. a lista das Configurações: só a Geral; congregação, área, membro e sem sessão são recusados, com a mesma resposta;
//   3. a ficha: ligada de um lado só, aparece nas duas pontas ("neto dela", "avó dele"), com o grau; o lado sai do nascimento e do responsável legal, seja
//      qual for o sentido gravado, e sem sinal seguro o rótulo é neutro; o mesmo na lista do próprio membro e no "Meus dados" da LGPD;
//   4. outra congregação: não vê, não liga e não desliga; a resposta é igual para quem existe e quem não existe; lixo e injeção não passam;
//   5. a vedação até o 2º grau: a avó conta, a filha dela (tia do neto) não entra pela ligação da avó, e os vínculos de antes contam como antes.
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, API } = L;
const { chamarRota } = require("./lib-afm");
const { existeParentescoAte2Grau } = require(path.join(API, "shared", "parentesco"));

const B = 3245000;
const ID = { geral: B + 1, secA: B + 2, secB: B + 3, rute: B + 4, pedro: B + 5, sonia: B + 6, gerson: B + 7, fora: B + 8, fora2: B + 9, pai: B + 10, tio: B + 11, tiago: B + 12, lidia: B + 13, semData: B + 14 };
const PASTA = path.join(API, "..", "sql", "migrations");
const TEXTO232 = fs.readFileSync(path.join(PASTA, "232_vinculos_ate_2_grau.sql"), "utf8");
const M232 = TEXTO232.split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar232 = async () => { for (const lote of M232) await q(lote); };
// a volta, como está escrita no comentário da migração (as linhas "--   " depois de VOLTA-232)
const VOLTA232 = TEXTO232.split(/\r?\n/).filter((l) => /^--   \S|^--     \S/.test(l)).map((l) => l.slice(2)).join("\n").split(";").map((t) => t.trim()).filter(Boolean);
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
  const pessoa = (id, nome, cong, sexo, nasceu) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', @d, '2010-05-16', @s)`, { id, n: `${nome} E2E245`, c: cong, s: sexo, d: nasceu });
  for (const [id, nome, cong, sexo, nasceu = "1985-03-21"] of [[ID.geral, "Ester Geral", congA, "F"], [ID.secA, "Joana", congA, "F"], [ID.secB, "Marta", congB, "F"], [ID.rute, "Rute", congA, "F", "1950-02-10"], [ID.pedro, "Pedro", congA, "M", "2001-08-04"],
    [ID.sonia, "Sônia", congA, "F", "1974-05-30"], [ID.gerson, "Gerson", congA, null], [ID.fora, "Otávio de Fora", congB, "M"], [ID.fora2, "Lia de Fora", congB, "F"], [ID.pai, "Caio", congA, "M", "1972-01-15"], [ID.tio, "Davi", congA, "M", "1976-01-15"],
    [ID.tiago, "Tiago", congA, "M", "2016-09-01"], [ID.lidia, "Lídia", congA, "F", "1990-09-01"], [ID.semData, "Noé", congA, "M", null]]) await pessoa(id, nome, cong, sexo, nasceu);

  console.log("== 1. a migração 232, com ligações já gravadas ==");
  const jaTem = (await escalar("SELECT COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau')")) !== null;
  ok(!jaTem, "a base ainda não tem a 232 (a prova é da ida)");
  const idDe = (codigo) => escalar("SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = @c", { c: codigo });
  const gravar = async (a, b, codigo, responsavel = 0) => q("INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoPor) VALUES (@a, @b, @t, @r, @p)",
    { a, b, t: await idDe(codigo), r: responsavel, p: ID.secA });
  await gravar(ID.rute, ID.sonia, "PAI_FILHO");      // a Rute é mãe da Sônia, ligada na ficha da mãe (ao contrário do rótulo)
  await gravar(ID.tiago, ID.lidia, "PAI_FILHO", 1);  // como a tela antiga: na ficha do menor, "a outra pessoa é Responsável Legal"
  await gravar(ID.semData, ID.tio, "PAI_FILHO");     // sem o nascimento de um deles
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
  ok((await ligar(secA, ID.pedro, ID.rute, avo)).status === 201 && (await ligar(secA, ID.rute, ID.gerson, cunhado)).status === 201, "a secretaria liga, na ficha do Pedro, a Rute (avó); e, na da Rute, o Gerson (cunhado)");
  const daRute = await ficha(secA, ID.rute);
  const ver = (l, id) => { const v = l.find((x) => x.outraPessoaId === id) || {}; return [v.parentesco, v.grau]; };
  ok(igual(ver(daRute, ID.pedro), ["neto dela", 2]) && igual(ver(daRute, ID.sonia), ["filha dela", 1]) && igual(ver(daRute, ID.gerson), ["cunhado(a) dela", 2]), "na ficha da Rute: neto dela, filha dela, cunhado(a) dela", daRute);
  ok(igual(ver(await ficha(secA, ID.pedro), ID.rute), ["avó dele", 2]), "na do Pedro: avó dele");
  const doTiago = await ficha(secA, ID.tiago), daLidia = await ficha(secA, ID.lidia), daSonia = await ficha(secA, ID.sonia);
  ok(igual(ver(doTiago, ID.lidia), ["mãe dele", 1]) && doTiago[0].rotulo === "Pai ou mãe de" && doTiago[0].outraPessoaEhResponsavel == 1, "ligada pela tela antiga, na ficha do menor: mãe dele, responsável legal", doTiago);
  ok(igual(ver(daLidia, ID.tiago), ["filho dela", 1]) && igual(ver(daSonia, ID.rute), ["mãe dela", 1]) && daSonia.find((v) => v.outraPessoaId === ID.rute).rotulo === "Pai ou mãe de", "na da mãe: filho dela; e a ligada ao contrário sai certa pelo nascimento", [daLidia, daSonia]);
  // sem o nascimento e sem responsável legal: neutro, dos dois lados e nos dois sentidos gravados
  const neutro = async (id, outra) => { const v = (await ficha(secA, id)).find((x) => x.outraPessoaId === outra) || {}; return v.parentesco === "pai/mãe ou filho(a)" && v.rotulo === "Pai ou mãe de / Filho(a) de"; };
  ok(await neutro(ID.semData, ID.tio) && await neutro(ID.tio, ID.semData), "sem o nascimento de um: o rótulo neutro nas duas fichas");
  await q("UPDATE VinculosFamiliares SET MembroId = MembroParenteId, MembroParenteId = MembroId WHERE MembroId = @a AND MembroParenteId = @b", { a: ID.semData, b: ID.tio });
  ok(await neutro(ID.semData, ID.tio) && await neutro(ID.tio, ID.semData), "e gravado no outro sentido, também");
  await q("UPDATE VinculosFamiliares SET MembroId = MembroParenteId, MembroParenteId = MembroId WHERE MembroId = @b AND MembroParenteId = @a", { a: ID.semData, b: ID.tio });
  // a responsável legal e as datas se contradizem (aqui, a mãe consta mais nova): neutro
  await q("UPDATE MembroReferencia SET DataNascimento = '2020-01-01' WHERE MembroId = @l", { l: ID.lidia });
  ok(await neutro(ID.tiago, ID.lidia) && await neutro(ID.lidia, ID.tiago), "o responsável legal contra o nascimento: neutro");
  await q("UPDATE MembroReferencia SET DataNascimento = NULL WHERE MembroId = @l", { l: ID.lidia });
  ok(igual(ver(await ficha(secA, ID.tiago), ID.lidia), ["mãe dele", 1]) && igual(ver(await ficha(secA, ID.lidia), ID.tiago), ["filho dela", 1]), "sem o nascimento, vale o responsável legal");
  await q("UPDATE MembroReferencia SET DataNascimento = '1990-09-01' WHERE MembroId = @l", { l: ID.lidia });
  const meus = (await chamarRota("MeusVinculosFamiliares/index.js", { metodo: "GET", token: L.sessao(ID.sonia, { via: "MEMBRO" }), binding: { matricula: String(ID.sonia) } })).body;
  ok(meus.length === 1 && meus[0].rotulo === "Pai ou mãe de", "na lista da própria Sônia, a Rute é a mãe", meus);
  const lgpd = async (id) => ((await chamarRota("MeusDadosLGPD/index.js", { metodo: "GET", token: L.sessao(id, { via: "MEMBRO" }), binding: { matricula: String(id) } })).body || {}).vinculosFamiliares;
  const l1 = await lgpd(ID.rute), l2 = await lgpd(ID.tiago);
  ok((l1 || []).some((v) => v.parente === "Sônia E2E245" && v.vinculo === "Filho(a) de") && igual((l2 || []).map((v) => [v.parente, v.vinculo, !!v.responsavelLegal]), [["Lídia E2E245", "Pai ou mãe de", true]]),
    "no Meus dados (LGPD), o mesmo", [l1, l2]);
  ok([...(l1 || []), ...(l2 || [])].every((v) => igual(Object.keys(v), ["parente", "vinculo", "responsavelLegal"])), "e nada a mais sai na resposta");
  const total3 = await ligacoes();
  ok(antes.every((a) => total3.some((d) => igual(a, d))), "mostrar não altera ligação nenhuma");
  ok(daRute.every((v) => !["sexoOutra", "sexoDono", "maisVelha", "responsavelLegal"].some((c) => c in v)), "o sexo e a diferença de idade não saem na resposta");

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

  console.log("== 6. a volta da 232 e a ida de novo, com o avô e o cunhado já ligados ==");
  const l6 = await ligacoes(), t6 = await tipos();
  for (const c of VOLTA232) await q(c);
  const ficaram = (await q("SELECT Codigo FROM TiposVinculoFamiliar WHERE Codigo IN ('PADRASTO_ENTEADO', 'AVO_NETO', 'CUNHADO', 'AVO_CONJUGE') ORDER BY Codigo")).map((x) => x.Codigo);
  ok(VOLTA232.length === 3 && (await escalar("SELECT COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau')")) === null && igual(ficaram, ["AVO_NETO", "CUNHADO"]) && igual(await ligacoes(), l6),
    "a volta tira a coluna e os vínculos sem ligação; as ligações ficam idênticas", ficaram);
  await aplicar232();
  const graus = (l) => Object.fromEntries(l.map((t) => [t.Codigo, t.Grau]));
  const g6 = graus(t6), g7 = graus(await tipos());
  ok(Object.keys(g6).length === Object.keys(g7).length && Object.keys(g6).every((c) => g6[c] === g7[c]) && g7.AVO_NETO === 2 && g7.CUNHADO === 2, "a ida de novo devolve o grau a todos", g7);
  const t7 = await tipos();
  ok(t7.find((t) => t.Codigo === "IRMAO").RotuloDireto === "Irmão(ã) de" && igual(await ligacoes(), l6), "o nome que a Geral mudou e as ligações ficam");
  await aplicar232();
  ok(igual(await tipos(), t7), "e outra vez não muda nada");
}

principal().then(() => fim("e2e-245 (os vínculos de família até o 2º grau)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
