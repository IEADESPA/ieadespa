// e2e-144b-desfazer-juncao-antiga.js — desfazer, DEPOIS da migração 191, uma junção de fichas feita ANTES dela (#144, o B-1 do portão de 15/12/2026),
// contra o SQL Server de verdade. Base: cenario-prod-membros, SEM a 191, como a produção de hoje
// (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-144b-desfazer-juncao-antiga.js`); o roteiro monta o próprio cenário e aplica a 191 no meio
// (duas vezes, como dois deploys). Só dados de mentira. Cobre:
//   1. a junção feita antes da 191 guarda no arquivo a linha de vínculo SEM a coluna nova (a ficha que sai, ligada ao mesmo parente, e a ligação
//      entre as duas);
//   2. depois da 191, o desfazer dessa junção funciona (antes da correção: 500, "Cannot insert the value NULL into column 'PeloAutoatendimento'"):
//      a ficha volta, os vínculos voltam como eram e a junção fica DESFEITA;
//   3. a marca de cada linha devolvida segue a regra da 191, pelo que a linha diz: a que a própria pessoa ligou (o autoatendimento antigo) volta
//      escondida (1); a que a secretaria ligou volta à vista (0). Nenhum vínculo da secretaria aparece como do autoatendimento;
//   4. o "Meus vínculos" da ficha que voltou mostra o vínculo da secretaria e esconde o do autoatendimento antigo;
//   5. o controle: a junção feita e desfeita depois da 191 continua voltando como era, com a marca que tinha.
process.env.AUTH_SECRET = "segredo-do-roteiro-juncao-antiga-144-" + "x".repeat(24);
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, API } = L;
const { chamarRota } = require("./lib-afm");

const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const lotesDaMigracao = (n) => fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8")
  .split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar = async (n) => { for (const lote of lotesDaMigracao(n)) await q(lote); };
const resumo = (r) => `${r && r.status} ${JSON.stringify(r && r.body).slice(0, 260)}`;
const B = 3144500;
const ID = { geral: B + 1, secretaria: B + 2, parente: B + 3, a1: B + 10, a2: B + 11, c1: B + 20, c2: B + 21 };

async function principal() {
  await obterPool();
  await L.importacaoConcluida();
  ok((await escalar("SELECT COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento')")) === null, "a base começa SEM a 191 (como a produção de hoje)");

  console.log("== o cenário: uma congregação, a secretária, um parente e duas duplas (a mesma pessoa cadastrada duas vezes) ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Junção Antiga E2E144'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const NOME = "Congregação Junção Antiga E2E144";
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME, a: area }))[0].id;
  const ficha = (id, nome, nasc, criado) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, FormaAdmissao, Sexo, EstadoCivil, CriadoEm)
    VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', @d, '2015-04-12', N'BATISMO', 'F', N'CASADO', @cr)`, { id, n: nome, c: cong, d: nasc, cr: criado || "2020-01-01" });
  await ficha(ID.geral, "Geral Junção Antiga E2E144", "1975-01-01");
  await ficha(ID.secretaria, "Secretária Junção Antiga E2E144", "1980-01-01");
  await ficha(ID.parente, "Parente Junção Antiga E2E144", "1960-01-01");
  // em cada dupla, a ficha mais antiga fica e a de 2026 sai
  await ficha(ID.a1, "Débora Repetida E2E144", "1990-03-14", "2015-01-10"); await ficha(ID.a2, "Débora Repetida E2E144", "1990-03-14", "2026-03-01");
  await ficha(ID.c1, "Ester Repetida E2E144", "1992-05-16", "2015-01-10"); await ficha(ID.c2, "Ester Repetida E2E144", "1992-05-16", "2026-03-01");
  const tipo = await escalar("SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = 'IRMAO' AND Ativo = 1");
  ok(!!tipo, "o tipo \"Irmão/Irmã de\" está ativo no catálogo", tipo);
  const geral = () => L.GERAL(ID.geral, ["pessoas"]);
  const F = (acao, { metodo = "GET", corpo, query } = {}) => chamarRota("FichasRepetidas/index.js", { metodo, token: geral(), binding: { acao }, corpo: corpo || {}, query: query || {} });
  const juntar = async (a, b) => { const c = await F("comparar", { query: { a, b } }); return F("juntar", { metodo: "POST", corpo: { a, b, escolhas: {}, versao: c.body && c.body.versao } }); };
  const desfazer = (juncaoId) => F("desfazer", { metodo: "POST", corpo: { juncaoId, motivo: "juntadas por engano (roteiro E2E144)" } })
    .catch((e) => ({ status: "EXCEÇÃO", body: { mensagem: String(e && e.message).slice(0, 300) } }));
  const existe = async (id) => Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = @id", { id })) === 1;
  const retrato = async (x, y) => JSON.stringify(await q(`SELECT VinculoId, MembroId, MembroParenteId, TipoVinculoId, CriadoPor FROM VinculosFamiliares
    WHERE MembroId IN (@x, @y) OR MembroParenteId IN (@x, @y) ORDER BY VinculoId`, { x, y }));
  const marca = (a, b) => escalar("SELECT CAST(PeloAutoatendimento AS INT) FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a, b });
  const arquivados = (juncaoId) => q("SELECT Linha FROM JuncoesFichasArquivo WHERE JuncaoId = @j AND Tabela = N'VinculosFamiliares'", { j: juncaoId });
  const vinculo = (a, b, por) => q("INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoPor) VALUES (@a, @b, @t, 0, @p)",
    { a, b, t: tipo, p: por });

  console.log("== 1. a junção ANTES da 191 ==");
  // a 1ª ficha da Débora: a secretaria a ligou ao parente; a 2ª: a própria Débora se ligou ao parente pelo autoatendimento antigo; e a secretaria
  // ligou uma à outra. Na junção, a linha da 2ª (o mesmo parente) e a ligação entre as duas vão para o arquivo.
  await vinculo(ID.a1, ID.parente, ID.secretaria);
  await vinculo(ID.a2, ID.parente, ID.a2);
  await vinculo(ID.a1, ID.a2, ID.secretaria);
  const antesA = await retrato(ID.a1, ID.a2);
  const jA = await juntar(ID.a1, ID.a2);
  ok(jA.body && jA.body.sucesso === true && !(await existe(ID.a2)), "a Débora: as duas fichas juntadas antes da 191", resumo(jA));
  const linhas = (await arquivados(jA.body.juncaoId)).map((l) => JSON.parse(l.Linha));
  ok(linhas.length === 2 && linhas.every((l) => !("PeloAutoatendimento" in l)), "a junção guardou as 2 linhas de vínculo, sem a coluna nova", linhas);
  ok(linhas.some((l) => l.MembroId === ID.a2 && l.CriadoPor === ID.a2) && linhas.some((l) => l.MembroId === ID.a1 && l.MembroParenteId === ID.a2 && l.CriadoPor === ID.secretaria),
    "as linhas guardadas: a do autoatendimento antigo (quem ligou é a própria) e a ligação que a secretaria fez", linhas);

  console.log("== o deploy da #144: a 191, duas vezes ==");
  let erro = null;
  try { await aplicar(191); await aplicar(191); } catch (e) { erro = e.message; }
  ok(erro === null, "a 191 roda duas vezes sem erro", erro);
  ok(Number(await marca(ID.a1, ID.parente)) === 0, "a 191 deixa à vista o vínculo que a secretaria ligou (o que ficou na tabela)");

  console.log("== 2 e 3. o desfazer, DEPOIS da 191, da junção feita ANTES dela ==");
  const dA = await desfazer(jA.body.juncaoId);
  ok(dA.body && dA.body.sucesso === true, "a junção de antes da 191 se desfaz depois da 191 (sem o erro do NULL)", resumo(dA));
  ok(await existe(ID.a2), "a 2ª ficha da Débora voltou");
  ok((await retrato(ID.a1, ID.a2)) === antesA, "os vínculos voltaram como eram (os números, as pontas, o tipo e quem ligou)", `${await retrato(ID.a1, ID.a2)} × ${antesA}`);
  ok(Number(await escalar("SELECT COUNT(*) FROM JuncoesFichas WHERE JuncaoId = @j AND Situacao = N'DESFEITA'", { j: jA.body.juncaoId })) === 1, "a junção ficou DESFEITA");
  ok(Number(await marca(ID.a2, ID.parente)) === 1, "a linha devolvida que a própria pessoa ligou volta com a marca do autoatendimento (escondida, como a 191 faria)", await marca(ID.a2, ID.parente));
  ok(Number(await marca(ID.a1, ID.a2)) === 0, "a linha devolvida que a secretaria ligou volta sem a marca (à vista)", await marca(ID.a1, ID.a2));
  ok(Number(await marca(ID.a1, ID.parente)) === 0, "a linha que não foi ao arquivo continua sem a marca", await marca(ID.a1, ID.parente));

  console.log("== 4. o \"Meus vínculos\" da ficha que voltou ==");
  const meus = (id) => chamarRota("MeusVinculosFamiliares/index.js", { metodo: "GET", token: L.sessao(id, { via: "MEMBRO" }), binding: { matricula: String(id) } });
  const daDebora2 = await meus(ID.a2);
  const nomes = (Array.isArray(daDebora2.body) ? daDebora2.body : []).map((v) => v.outraPessoaNome).sort();
  ok(daDebora2.status === 200 && JSON.stringify(nomes) === JSON.stringify(["Débora Repetida E2E144"]),
    "a 2ª Débora vê a ligação que a secretaria fez e não vê a do autoatendimento antigo", resumo(daDebora2));

  console.log("== 5. o controle: a junção feita e desfeita DEPOIS da 191 ==");
  await vinculo(ID.c1, ID.parente, ID.secretaria);
  await vinculo(ID.c2, ID.parente, ID.secretaria);
  await vinculo(ID.c1, ID.c2, ID.secretaria);
  await q("UPDATE VinculosFamiliares SET PeloAutoatendimento = 1 WHERE MembroId = @c AND MembroParenteId = @p", { c: ID.c2, p: ID.parente });   // uma linha marcada
  const antesC = await retrato(ID.c1, ID.c2);
  const jC = await juntar(ID.c1, ID.c2);
  ok(jC.body && jC.body.sucesso === true, "a Ester: juntada depois da 191", resumo(jC));
  const dC = await desfazer(jC.body.juncaoId);
  ok(dC.body && dC.body.sucesso === true && (await retrato(ID.c1, ID.c2)) === antesC, "a Ester: desfeita depois da 191, tudo volta como era", resumo(dC));
  ok(Number(await marca(ID.c2, ID.parente)) === 1 && Number(await marca(ID.c1, ID.c2)) === 0,
    "a marca que a linha guardada já trazia volta igual (a regra da 191 só preenche a que falta)", `${await marca(ID.c2, ID.parente)} ${await marca(ID.c1, ID.c2)}`);
}

principal().then(() => fim("e2e-144b (desfazer depois da 191 a junção feita antes dela)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
