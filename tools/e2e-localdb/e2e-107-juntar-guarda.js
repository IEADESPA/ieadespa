// e2e-107-juntar-guarda.js — JUNTAR FICHAS antes da importação (issues #107 e #108, 04/12/2026), contra o SQL Server de verdade:
//  - o e-mail e o celular que passam da ficha que sai para a que fica (e voltam, ao desfazer) com o índice único do e-mail e do celular (a #124, migração
//    190 do ramo dos dados que não repetem: aqui um índice EQUIVALENTE, com os mesmos nomes, criado só se ainda não existir);
//  - o que a junção guarda para desfazer: o CPF não fica em texto no retrato da ficha que fica (só quando a junção o troca, para desfazer); desfazer limpa o
//    que guardou; passados 30 dias, a limpeza roda também ao juntar (e na rotina diária: o teste do jest) e leva o retrato de depois; a exclusão LGPD alcança
//    as junções em cadeia.
// Roda sobre a cenario-500 (`bash rodar.sh preparar-500` e `BASE=cenario-500 bash rodar.sh roteiro e2e-107-juntar-guarda.js`); monta o próprio cenário.
// Só dados de mentira (matrículas 971100 a 971199, @exemplo.org, CPFs de teste com os dígitos certos).
process.env.AUTH_SECRET = "segredo-do-e2e-107-juntar-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;

const PERM = ["pessoas"];
const fator = () => ({ via: "CHAVE", em: Date.now() });
const CONG = "Congregação E2E107";
const tok = {
  geral: () => L.sessao(971001, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM }),
  local: () => L.sessao(971002, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: PERM })
};
function cpfDe(base9) {
  const d = String(base9).padStart(9, "0").split("").map(Number);
  const dv = (arr) => { const n = arr.length + 1; const s = arr.reduce((acc, x, i) => acc + x * (n - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(d); const d2 = dv([...d, d1]);
  return [...d, d1, d2].join("");
}

async function principal() {
  const { chamarRota } = require("./lib-afm");
  const pool = await obterPool();
  await L.importacaoConcluida();
  const F = (quem, acao, { metodo = "GET", corpo, query } = {}) => chamarRota("FichasRepetidas/index.js", { metodo, token: tok[quem](), binding: { acao }, corpo: corpo || {}, query: query || {} });
  const juntar = async (quem, a, b, escolhas) => {
    const c = await F(quem, "comparar", { query: { a, b } });
    return F(quem, "juntar", { metodo: "POST", corpo: { a, b, escolhas: escolhas || {}, versao: c.body && c.body.versao } });
  };
  const desfazer = (juncaoId) => F("geral", "desfazer", { metodo: "POST", corpo: { juncaoId, motivo: "juntadas por engano no teste" } });
  const juncao = (id) => L.um(`SELECT JuncaoId, Situacao, FichaSai, FichaFicaAntes, FichaFicaDepois, Movimentos, Resumo, ArquivoApagadoEm,
    (SELECT COUNT(*) FROM JuncoesFichasArquivo a WHERE a.JuncaoId = j.JuncaoId) AS Arquivadas FROM JuncoesFichas j WHERE JuncaoId = @id`, { id });
  const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 220)}`;
  const tem = (texto, pedaco) => String(texto || "").includes(pedaco);

  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área E2E107'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: CONG, a: area }))[0].id;
  const ficha = (id, nome, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, FormaAdmissao,
      Telefone, Email, Cpf, Sexo, EstadoCivil, CriadoEm)
    VALUES (@id, @nome, @c, N'ATIVO', N'EM_COMUNHAO', @nasc, '2015-04-12', N'BATISMO', @tel, @email, @cpf, N'F', N'CASADO', @criado)`,
  { id, nome, c: cong, nasc: extra.nasc || "1988-06-21", tel: extra.tel || null, email: extra.email || null, cpf: extra.cpf || null, criado: extra.criado || "2020-01-01" });

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #107: o e-mail e o celular passam de uma ficha para a outra com o índice único deles ==");
  // o índice equivalente ao da migração 190 (#124): a chave normalizada do e-mail e do celular, única; a ficha sem um deles tem a chave "#<matrícula>"
  if (await escalar("SELECT COL_LENGTH('dbo.MembroReferencia', 'EmailChave')") === null) {
    await q(`ALTER TABLE dbo.MembroReferencia ADD EmailChave AS CONVERT(NVARCHAR(160), CASE WHEN LOWER(REPLACE(Email, N' ', N'')) LIKE N'%_@_%'
      THEN LOWER(REPLACE(Email, N' ', N'')) ELSE N'#' + CONVERT(NVARCHAR(11), MembroId) END) PERSISTED`);
  }
  if (await escalar("SELECT COL_LENGTH('dbo.MembroReferencia', 'TelefoneChave')") === null) {
    const limpo = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'')";
    await q(`ALTER TABLE dbo.MembroReferencia ADD TelefoneChave AS CONVERT(NVARCHAR(24), CASE WHEN ${limpo} LIKE N'%[0-9]%' AND ${limpo} NOT LIKE N'%[^0-9]%'
      THEN ${limpo} ELSE N'#' + CONVERT(NVARCHAR(11), MembroId) END) PERSISTED`);
  }
  const repetidos = Number(await escalar("SELECT (SELECT COUNT(*) FROM (SELECT EmailChave FROM MembroReferencia GROUP BY EmailChave HAVING COUNT(*) > 1) e) + (SELECT COUNT(*) FROM (SELECT TelefoneChave FROM MembroReferencia GROUP BY TelefoneChave HAVING COUNT(*) > 1) t)"));
  if (!repetidos) {
    await q("IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MembroReferencia_EmailChave') CREATE UNIQUE INDEX UX_MembroReferencia_EmailChave ON dbo.MembroReferencia (EmailChave)");
    await q("IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MembroReferencia_TelefoneChave') CREATE UNIQUE INDEX UX_MembroReferencia_TelefoneChave ON dbo.MembroReferencia (TelefoneChave)");
  }
  ok(Number(await escalar("SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'UX_MembroReferencia_EmailChave', N'UX_MembroReferencia_TelefoneChave') AND is_unique = 1")) === 2,
    "o índice único do e-mail e do celular está na base do teste (o equivalente ao da migração 190)", `repetidos=${repetidos}`);
  await ficha(971101, "Débora Contato Antiga", { criado: "2012-02-02", email: "debora.antiga.e2e107@exemplo.org", tel: "(91) 91071-1101" });
  await ficha(971102, "DÉBORA CONTATO ANTIGA", { criado: "2024-02-02", email: "debora.nova.e2e107@exemplo.org", tel: "(91) 91071-1102" });
  const jA = await juntar("local", 971101, 971102, { email: "SAI", telefone: "SAI" });
  const fA = await L.um("SELECT Email, Telefone FROM MembroReferencia WHERE MembroId = 971101");
  ok(jA.status === 200 && jA.body.sucesso === true && fA.Email === "debora.nova.e2e107@exemplo.org" && fA.Telefone === "(91) 91071-1102",
    "juntar escolhendo o e-mail e o celular da ficha que sai: a ficha que fica recebe os dois (nada de recusa pelo índice)", `${resumo(jA)} ${JSON.stringify(fA)}`);
  const dA = jA.body && jA.body.juncaoId ? await desfazer(jA.body.juncaoId) : null;
  const vA = await q("SELECT MembroId, Email, Telefone FROM MembroReferencia WHERE MembroId IN (971101, 971102) ORDER BY MembroId");
  ok(dA && dA.status === 200 && vA.length === 2 && vA[0].Email === "debora.antiga.e2e107@exemplo.org" && vA[0].Telefone === "(91) 91071-1101"
    && vA[1].Email === "debora.nova.e2e107@exemplo.org" && vA[1].Telefone === "(91) 91071-1102",
  "desfazer: cada ficha volta com o seu e-mail e o seu celular (nada de recusa pelo índice)", `${resumo(dA)} ${JSON.stringify(vA)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #108: o que a junção guarda da ficha que fica ==");
  const CPF_B1 = cpfDe(971000201), CPF_B2 = cpfDe(971000202), CPF_B3F = cpfDe(971000203), CPF_B3S = cpfDe(971000204);
  // B1: só a ficha que sai tem CPF; a secretaria escolhe o dela (o CPF vazio na que fica, qualquer secretaria preenche)
  await ficha(971111, "Eunice Guarda Um", { criado: "2011-01-01" });
  await ficha(971112, "EUNICE GUARDA UM", { criado: "2023-01-01", cpf: CPF_B1 });
  const jB1 = await juntar("local", 971111, 971112, { cpf: "SAI" });
  const rB1 = jB1.body && jB1.body.juncaoId ? await juncao(jB1.body.juncaoId) : {};
  ok(jB1.status === 200 && (await escalar("SELECT Cpf FROM MembroReferencia WHERE MembroId = 971111")) === CPF_B1 && rB1.FichaFicaDepois
    && !tem(rB1.FichaFicaDepois, CPF_B1) && !tem(rB1.FichaFicaAntes, CPF_B1),
  "o CPF que veio da ficha que sai não fica em texto no retrato de depois da que ficou", resumo(jB1));
  // B2: só a ficha que fica tem CPF; ele não muda
  await ficha(971121, "Fabiana Guarda Dois", { criado: "2011-01-01", cpf: CPF_B2 });
  await ficha(971122, "FABIANA GUARDA DOIS", { criado: "2023-01-01" });
  const jB2 = await juntar("local", 971121, 971122, {});
  const rB2 = jB2.body && jB2.body.juncaoId ? await juncao(jB2.body.juncaoId) : {};
  ok(jB2.status === 200 && rB2.FichaFicaAntes && rB2.FichaFicaDepois && !tem(rB2.FichaFicaAntes, CPF_B2) && !tem(rB2.FichaFicaDepois, CPF_B2),
    "o CPF que não muda não fica guardado nos retratos de antes e de depois da ficha que ficou", resumo(jB2));
  // B3: as duas com CPF; a Geral escolhe o da que sai — o de antes fica guardado (para desfazer) e some ao desfazer
  await ficha(971131, "Gilda Guarda Tres", { criado: "2011-01-01", cpf: CPF_B3F });
  await ficha(971132, "GILDA GUARDA TRES", { criado: "2023-01-01", cpf: CPF_B3S });
  const jB3 = await juntar("geral", 971131, 971132, { cpf: "SAI" });
  const rB3 = jB3.body && jB3.body.juncaoId ? await juncao(jB3.body.juncaoId) : {};
  ok(jB3.status === 200 && tem(rB3.FichaFicaAntes, CPF_B3F) && !tem(rB3.FichaFicaDepois, CPF_B3S) && !tem(rB3.FichaFicaDepois, CPF_B3F),
    "o CPF trocado pela junção: o de antes fica guardado só para desfazer; o retrato de depois não leva nenhum dos dois", resumo(jB3));
  const dB3 = jB3.body && jB3.body.juncaoId ? await desfazer(jB3.body.juncaoId) : null;
  const vB3 = await q("SELECT MembroId, Cpf FROM MembroReferencia WHERE MembroId IN (971131, 971132) ORDER BY MembroId");
  const rB3d = jB3.body && jB3.body.juncaoId ? await juncao(jB3.body.juncaoId) : {};
  ok(dB3 && dB3.status === 200 && vB3.length === 2 && vB3[0].Cpf === CPF_B3F && vB3[1].Cpf === CPF_B3S,
    "desfazer a junção que trocou o CPF: cada ficha volta com o seu", `${resumo(dB3)} ${JSON.stringify(vB3.map((l) => [l.MembroId, !!l.Cpf]))}`);
  ok(rB3d.Situacao === "DESFEITA" && rB3d.FichaSai === null && rB3d.FichaFicaAntes === null && rB3d.FichaFicaDepois === null && rB3d.Movimentos === null && rB3d.Resumo,
    "desfeita, a junção não guarda mais nada das fichas (fica só o resumo)", JSON.stringify({ s: rB3d.Situacao, sai: !!rB3d.FichaSai, antes: !!rB3d.FichaFicaAntes,
      depois: !!rB3d.FichaFicaDepois, mov: !!rB3d.Movimentos }));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #108: passados 30 dias, a limpeza roda também ao juntar e leva o retrato de depois ==");
  if (rB2.JuncaoId) {
    await q("INSERT INTO JuncoesFichasArquivo (JuncaoId, Tabela, Linha) VALUES (@j, N'Presencas', N'{\"de mentira\":1}')", { j: rB2.JuncaoId });
    await q("UPDATE JuncoesFichas SET JuntadaEm = DATEADD(DAY, -31, SYSUTCDATETIME()) WHERE JuncaoId = @j", { j: rB2.JuncaoId });
  }
  await ficha(971141, "Helena Guarda Quatro", { criado: "2011-01-01" });
  await ficha(971142, "HELENA GUARDA QUATRO", { criado: "2023-01-01" });
  const jC = await juntar("local", 971141, 971142, {});
  const rC = rB2.JuncaoId ? await juncao(rB2.JuncaoId) : {};
  ok(jC.status === 200 && rC.FichaSai === null && rC.FichaFicaAntes === null && rC.FichaFicaDepois === null && rC.Movimentos === null && rC.ArquivoApagadoEm
    && Number(rC.Arquivadas) === 0 && rC.Resumo,
  "a junção de mais de 30 dias perde a ficha que saiu, os retratos e as linhas arquivadas na junção seguinte (fica só o resumo)",
  JSON.stringify({ sai: !!rC.FichaSai, antes: !!rC.FichaFicaAntes, depois: !!rC.FichaFicaDepois, mov: !!rC.Movimentos, apagado: !!rC.ArquivoApagadoEm, arq: rC.Arquivadas }));
  const rCnova = jC.body && jC.body.juncaoId ? await juncao(jC.body.juncaoId) : {};
  ok(rCnova.FichaSai && rCnova.FichaFicaDepois && rCnova.Movimentos, "a junção de agora continua com o que precisa para desfazer");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #108: a exclusão LGPD alcança as junções em cadeia ==");
  // R (a mais antiga) <- P <- Q: a Q entra na P (junção 1) e depois a P entra na R (junção 2). A exclusão da R limpa as duas.
  const CPF_Q = cpfDe(971000251);
  await ficha(971151, "Iracema Cadeia", { criado: "2010-01-01" });
  await ficha(971152, "IRACEMA CADEIA", { criado: "2015-01-01" });
  await ficha(971153, "Iracema  Cadeia", { criado: "2021-01-01", cpf: CPF_Q, email: "iracema.q.e2e107@exemplo.org" });
  const j1 = await juntar("local", 971152, 971153, {});
  const j2 = await juntar("local", 971151, 971152, {});
  ok(j1.status === 200 && j2.status === 200 && j1.body.fica === 971152 && j2.body.fica === 971151, "as duas junções da cadeia", `${resumo(j1)} | ${resumo(j2)}`);
  const juntarDb = require(L.path.join(L.API, "shared/juntarFichasDb.js"));
  const t = new L.sql.Transaction(pool);
  await t.begin();
  await juntarDb.apagarArquivosDaPessoa(() => new L.sql.Request(t), 971151);
  await t.commit();
  const c1 = j1.body && j1.body.juncaoId ? await juncao(j1.body.juncaoId) : {};
  const c2 = j2.body && j2.body.juncaoId ? await juncao(j2.body.juncaoId) : {};
  ok(c2.FichaSai === null && c2.FichaFicaDepois === null && c2.Movimentos === null, "a junção em que a pessoa ficou: limpa");
  ok(c1.FichaSai === null && c1.FichaFicaAntes === null && c1.FichaFicaDepois === null && c1.Movimentos === null && !tem(c1.FichaSai, CPF_Q),
    "a junção de antes, em que a ficha que entrou nela tinha ficado (a cadeia): limpa também", JSON.stringify({ sai: !!c1.FichaSai, depois: !!c1.FichaFicaDepois }));
  // uma junção sem nada a ver com a pessoa continua
  const outra = jC.body && jC.body.juncaoId ? await juncao(jC.body.juncaoId) : {};
  ok(outra.FichaSai && outra.Movimentos, "a junção de outra pessoa não é tocada");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #109: os números a conferir, o texto da pendência na ficha e a lista das junções (o que as telas leem) ==");
  const cong2 = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Congregação E2E107 Dois', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  await ficha(971161, "Joana Numero Aqui", { criado: "2026-12-01" });
  await ficha(971162, "Lucia Numero Fora", { criado: "2026-12-01" });
  await q("UPDATE MembroReferencia SET CongregacaoId = @c WHERE MembroId = 971162", { c: cong2 });
  for (const id of [971161, 971162]) {
    await q(`INSERT INTO FichasPendencias (MembroId, Tipo, Detalhe, Origem, AbertaPor) VALUES (@id, N'NUMERO', N'Veio com a matrícula 0 do sistema pago: confira o número.', N'IMPORTACAO', 971001)`, { id });
  }
  const nLocal = await F("local", "numeros");
  const nGeral = await F("geral", "numeros");
  const mats = (r) => ((r.body && r.body.itens) || []).map((x) => x.matricula);
  ok(nLocal.status === 200 && mats(nLocal).includes(971161) && !mats(nLocal).includes(971162), "os números a conferir da local: só os do escopo dela", resumo(nLocal));
  ok(nGeral.status === 200 && mats(nGeral).includes(971161) && mats(nGeral).includes(971162), "a Geral vê os números a conferir do campo inteiro", resumo(nGeral));
  const item = ((nLocal.body && nLocal.body.itens) || []).find((x) => x.matricula === 971161) || {};
  ok(item.pendenciaId && item.nome === "Joana Numero Aqui" && /confira o número/.test(item.detalhe || "") && item.congregacao === CONG && item.podeConferir === true
    && item.Cpf === undefined && item.cpf === undefined, "cada número a conferir com o nome, a congregação e o detalhe (nada de CPF)", JSON.stringify(item));
  const pf = await F("local", "pendencias", { query: { membroId: "971161" } });
  const rot = (((pf.body && pf.body.pendencias) || [])[0] || {}).rotulo;
  ok(pf.status === 200 && /^Número a conferir\. Veio com a matrícula 0/.test(rot || ""), "a ficha recebe o texto da pendência (não a palavra crua)", String(rot));
  const conf = await F("local", "conferir-numero", { metodo: "POST", corpo: { pendenciaId: item.pendenciaId, nota: "conferido com a carteirinha antiga" } });
  ok(conf.status === 200 && !mats(await F("local", "numeros")).includes(971161), "conferido, o número sai da lista", resumo(conf));
  ok((await F("local", "numeros", { query: { limite: "lixo'); DROP TABLE x--" } })).status === 200, "lixo na consulta não quebra a lista");
  const jl = await F("local", "juncoes"), jg = await F("geral", "juncoes");
  const daLista = (r, id) => ((r.body && r.body.itens) || []).find((x) => x.juncaoId === id) || null;
  const novaId = jC.body && jC.body.juncaoId;
  ok(jg.status === 200 && daLista(jg, novaId) && daLista(jg, novaId).podeDesfazer === true && daLista(jl, novaId) && daLista(jl, novaId).podeDesfazer === false,
    "a lista das junções: a Geral pode desfazer; a local vê e não desfaz", `${resumo(jg)} | ${resumo(jl)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== r37-repetidas (08/12/2026): as 4 abas como o desenho aprovado (quem vê o quê, o motivo, os fatos do número, o estado da junção) ==");
  tok.area = () => L.sessao(971003, { via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: [CONG, "Congregação E2E107 Dois"], permissoes: PERM });
  const area5 = (await q("INSERT INTO Areas (Nome) VALUES (N'Área E2E107 Cinco'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong5 = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Congregação E2E107 Cinco', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area5 }))[0].id;
  const mover = (id, c) => q("UPDATE MembroReferencia SET CongregacaoId = @c WHERE MembroId = @id", { id, c });
  // a mesma pessoa em áreas diferentes (uma ficha na área, a outra fora), em duas congregações da área e com o nome parecido
  await ficha(971171, "Raimundo Areas Distintas", { criado: "2011-01-01", nasc: "1962-11-30" });
  await ficha(971172, "Raimundo Areas Distintas", { criado: "2024-01-01", nasc: "1962-11-30" });
  await mover(971172, cong5);
  await ficha(971173, "José Duas Congregacoes", { criado: "2011-01-01", nasc: "1975-08-02" });
  await ficha(971174, "Jose Duas Congregacoes", { criado: "2024-01-01", nasc: "1975-08-02" });
  await mover(971174, cong2);
  await ficha(971175, "Francisca das Chagas Parecida", { criado: "2011-01-01", nasc: "1958-10-04" });
  await ficha(971176, "Francisca C. Parecida", { criado: "2024-01-01", nasc: "1958-10-04" });
  await ficha(971177, "Valdirene Nome Trocado", { criado: "2011-01-01", nasc: "1979-09-03" });
  await ficha(971178, "Waldirene Outro Jeito", { criado: "2024-01-01", nasc: "1997-09-03" });
  await ficha(971002, "Débora Marcadora Teste", { criado: "2010-01-01", nasc: "1970-01-02" }); // a local que marca (dado de mentira)
  const marca = await F("local", "marcar", { metodo: "POST", corpo: { a: 971177, b: 971178, nota: "mesmo endereço e mesma mãe" } });
  ok(marca.status === 200, "marcar duas fichas (a local)", resumo(marca));
  const lista = async (quem) => { const r = await F(quem, ""); return { r, itens: (r.body && r.body.itens) || [] }; };
  const dupla = (itens, a) => itens.find((d) => d.a === a) || null;
  const lg = await lista("geral"), la = await lista("area"), ll = await lista("local");
  const rG = dupla(lg.itens, 971171), rA = dupla(la.itens, 971171);
  ok(rG && rG.onde === "AREAS" && rG.quemJunta === "GERAL" && rG.podeJuntar === true && rG.motivo === "mesmo nome e nascimento · áreas diferentes",
    "a Geral vê a dupla de áreas diferentes e junta", JSON.stringify(rG));
  ok(lg.itens.length && lg.itens[0].onde === "AREAS", "a Geral vê primeiro as duplas de áreas diferentes", JSON.stringify(lg.itens.slice(0, 2).map((d) => d.onde)));
  ok(rA && rA.podeJuntar === false && rA.quemJunta === "GERAL" && rA.pessoas[1].congregacao === "Congregação E2E107 Cinco (Área E2E107 Cinco)",
    "a área vê a dupla com uma ficha de outra área (a congregação com a área), sem juntar", JSON.stringify(rA));
  ok(la.itens.length && la.itens[la.itens.length - 1].a === 971171, "na lista da área, a dupla que vai para a Geral fica no fim", JSON.stringify(la.itens.map((d) => d.a)));
  ok(!dupla(ll.itens, 971171) && !dupla(ll.itens, 971173), "a local não vê dupla com ficha fora da congregação dela", JSON.stringify(ll.itens.map((d) => d.a)));
  const cA = await F("area", "comparar", { query: { a: 971171, b: 971172 } });
  ok(cA.status === 404, "a área não compara (nem junta) a dupla com a ficha de outra área: \"não encontrada\", como antes", resumo(cA));
  const jJ = dupla(la.itens, 971173);
  ok(jJ && jJ.onde === "CONGREGACOES" && jJ.quemJunta === "AREA" && jJ.podeJuntar === true && jJ.motivo === "mesmo nome e nascimento · duas congregações da Área E2E107",
    "duas congregações da área: a área junta, com o nome da área no motivo", JSON.stringify(jJ));
  const fP = dupla(ll.itens, 971175);
  ok(fP && fP.tipo === "NOME_PARECIDO" && fP.motivo === "mesmo nascimento, nome parecido", "o nome parecido (o mesmo primeiro e último nome) com o mesmo nascimento entra", JSON.stringify(fP));
  const mV = dupla(ll.itens, 971177);
  ok(mV && mV.tipo === "MARCADA" && mV.marcada === true && /^marcada por Débora Marcadora Teste em \d{2}\/\d{2}$/.test(mV.motivo), "a dupla marcada diz por quem e quando", JSON.stringify(mV));
  ok(lg.r.body.total >= lg.itens.length && lg.r.body.escopo && lg.r.body.escopo.nivel === "GERAL", "o total e o escopo da Geral", JSON.stringify(lg.r.body.escopo));
  ok(la.r.body.escopo && la.r.body.escopo.nivel === "AREA" && la.r.body.escopo.area === "Área E2E107" && la.r.body.escopo.congregacoes === 2, "o escopo da área: o nome e quantas congregações", JSON.stringify(la.r.body.escopo));
  ok(ll.r.body.escopo && ll.r.body.escopo.nivel === "LOCAL" && ll.r.body.escopo.congregacao === CONG, "o escopo da local: a congregação", JSON.stringify(ll.r.body.escopo));
  // a conta da aba é a das duplas que quem vê enxerga: uma dupla marcada inteira em outra área não entra na conta da área (portão de 09/12/2026)
  await ficha(971186, "Fulana Marcada Noutra Area", { criado: "2011-01-01", nasc: "1950-01-01" });
  await ficha(971187, "Beltrana Marcada Noutra Area", { criado: "2024-01-01", nasc: "1951-01-01" });
  await mover(971186, cong5);
  await mover(971187, cong5);
  const mOutra = await F("geral", "marcar", { metodo: "POST", corpo: { a: 971186, b: 971187, nota: "marcada na outra área" } });
  ok(mOutra.status === 200, "a Geral marca uma dupla inteira de outra área", resumo(mOutra));
  const la2 = await lista("area"), lg2 = await lista("geral"), ll2 = await lista("local");
  ok(!dupla(la2.itens, 971186) && la2.r.body.total === la2.itens.length && la2.r.body.total === la.r.body.total,
    "a conta da lista da área não conta a dupla marcada inteira em outra área", `antes ${la.r.body.total}, depois ${la2.r.body.total}, itens ${la2.itens.length}`);
  ok(ll2.r.body.total === ll2.itens.length, "a conta da lista da local é a das duplas que ela vê", `${ll2.r.body.total} x ${ll2.itens.length}`);
  ok(!!dupla(lg2.itens, 971186) && lg2.r.body.total === lg.r.body.total + 1, "a Geral vê (e conta) a dupla marcada em outra área", `${lg.r.body.total} -> ${lg2.r.body.total}`);

  // os números a conferir com o que a importação gravou (a matrícula de lá, a outra linha com o mesmo número e a ficha que já o tinha)
  const imp = await escalar("SELECT TOP 1 ImportacaoId FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA' ORDER BY ImportacaoId DESC");
  await ficha(971181, "Paulo Henrique Repetido", { criado: "2026-12-30" });
  await ficha(971182, "Rosa Repetida Irma", { criado: "2026-12-30" });
  await ficha(971183, "Lucas Numero Fora", { criado: "2026-12-30" });
  await mover(971183, cong5);
  await ficha(971184, "Paula De Outra Ficha", { criado: "2026-12-30" });
  const linha = (n, arq, mat, motivo, final, nome) => q(`INSERT INTO ImportacoesMembrosLinhas (ImportacaoId, Linha, Acao, Estado, MatriculaArquivo, Matricula, NumeroNovo, MotivoNumero, MatriculaFinal, Nome)
    VALUES (@i, @n, N'NOVA', N'IMPORTADA', @arq, @mat, 1, @mot, @f, @nome)`, { i: imp, n, arq, mat, mot: motivo, f: final, nome });
  await linha(970001, "4521", 4521, "REPETIDA_NO_ARQUIVO", 971181, "Paulo Henrique Repetido");
  await linha(970002, "4521", 4521, "REPETIDA_NO_ARQUIVO", 971182, "Rosa Repetida Irma");
  await linha(970003, "4521", 4521, "REPETIDA_NO_ARQUIVO", 971183, "Lucas Numero Fora");
  await linha(970004, "971101", 971101, "DE_OUTRA_FICHA", 971184, "Paula De Outra Ficha");
  for (const [id, d] of [[971181, "A matrícula 4521 veio repetida no arquivo do sistema pago: confira o número."], [971184, "A matrícula 971101 do sistema pago já era de outra ficha: confira o número."]]) {
    await q(`INSERT INTO FichasPendencias (MembroId, Tipo, Detalhe, Origem, AbertaPor) VALUES (@id, N'NUMERO', @d, N'IMPORTACAO', 971001)`, { id, d });
  }
  const nl = await F("local", "numeros");
  const n1 = ((nl.body && nl.body.itens) || []).find((x) => x.matricula === 971181) || {};
  const f1 = JSON.stringify(n1.fatos || []);
  ok(n1.nota === "A matrícula 4521 veio repetida no arquivo do sistema pago: ganhou o número novo." && f1.includes("4521, que veio 3 vezes")
    && f1.includes("Rosa Repetida Irma · ganhou a 971182") && f1.includes("e mais 1") && !f1.includes("Lucas"),
  "o número que veio repetido: a nota, quantas vezes veio e a outra ficha do escopo (a de fora, sem o nome)", JSON.stringify(n1));
  const n2 = ((nl.body && nl.body.itens) || []).find((x) => x.matricula === 971184) || {};
  ok(JSON.stringify(n2.fatos || []).includes("971101, que já era de outra ficha") && JSON.stringify(n2.fatos || []).includes("já tinha a 971101"),
    "o número que já era de outra ficha: a ficha que o tinha", JSON.stringify(n2.fatos));
  ok(typeof nl.body.total === "number" && nl.body.total >= 2 && n1.area === "Área E2E107", "o total dos números e a área de cada um (para o \"Onde estão\")", `${nl.body.total} ${n1.area}`);
  // o cartão "Onde estão os N": a área por congregação (as duas dela: 971181 e 971184 na CONG, 971162 na Dois; 971183 é de outra área), a Geral por área, a
  // soma igual ao total
  await q(`INSERT INTO FichasPendencias (MembroId, Tipo, Detalhe, Origem, AbertaPor) VALUES (971183, N'NUMERO', N'A matrícula 4521 veio repetida no arquivo do sistema pago: confira o número.', N'IMPORTACAO', 971001)`);
  const na = await F("area", "numeros"), ng = await F("geral", "numeros");
  ok(na.status === 200 && JSON.stringify(na.body.ondeEstao) === JSON.stringify([{ rotulo: CONG, valor: "2" }, { rotulo: "Congregação E2E107 Dois", valor: "1" }]),
    "onde estão os números da área: por congregação, a de mais primeiro (a de outra área não entra)", JSON.stringify(na.body.ondeEstao));
  const soma = (r) => ((r.body && r.body.ondeEstao) || []).reduce((s, x) => s + Number(String(x.valor).split(" ")[0].replace(/\./g, "")), 0);
  ok(ng.status === 200 && soma(ng) === ng.body.total && ng.body.ondeEstao.length <= 4 && ng.body.ondeEstao[0].rotulo === "Área E2E107"
    && ng.body.ondeEstao[0].valor === "3 · Congregação E2E107 tem 2" && ng.body.ondeEstao.some((x) => x.rotulo === "Área E2E107 Cinco" && x.valor === "1"),
  "onde estão os números da Geral: por área, a primeira com a congregação de mais, a soma igual ao total", `${ng.body.total} ${JSON.stringify(ng.body.ondeEstao)}`);
  ok(Array.isArray(nl.body.ondeEstao), "a local recebe o cartão também (a tela não mostra)", JSON.stringify(nl.body.ondeEstao));
  // a própria ficha de quem vê (a mais antiga de todas) vai para o fim da lista, como no desenho aprovado: ninguém confere a própria
  const propriaId = (await q(`INSERT INTO FichasPendencias (MembroId, Tipo, Detalhe, Origem, AbertaPor, AbertaEm) VALUES (971002, N'NUMERO', N'Veio sem matrícula do sistema pago: confira o número.', N'IMPORTACAO', 971001, '2026-01-02');
    SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`))[0].id;
  const nlp = ((await F("local", "numeros")).body || {}).itens || [];
  ok(nlp.length >= 3 && nlp[nlp.length - 1].matricula === 971002 && nlp[nlp.length - 1].podeConferir === false && nlp.slice(0, -1).every((x) => x.podeConferir),
    "a própria ficha de quem vê fica por último (e não se confere)", JSON.stringify(nlp.map((x) => [x.matricula, x.podeConferir])));
  await q("DELETE FROM FichasPendencias WHERE PendenciaId = @p", { p: propriaId });

  // as junções: o escopo filtrado no banco antes do corte; o estado de desfazer (até quando, mexeram depois, passou do prazo, desfeita com o motivo)
  await ficha(971191, "Fora Da Local Muitas Juncoes", { criado: "2010-01-01" });
  await mover(971191, cong5);
  const jg2 = await F("geral", "juncoes");
  for (let i = 0; i < 55; i++) {
    await q(`INSERT INTO JuncoesFichas (MatriculaFica, MatriculaSai, JuntadaPor, Escopo, Situacao, Resumo) VALUES (971191, @s, 971001, N'GERAL', N'FEITA', N'{"movidas":[]}')`, { s: 972990000 + i });
  }
  const jl2 = await F("local", "juncoes");
  ok(daLista(jl2, novaId), "a local ainda vê a junção dela depois de 55 junções mais novas de outra área (o escopo antes do corte)", `${(jl2.body.itens || []).length} itens`);
  await q("DELETE FROM JuncoesFichas WHERE MatriculaFica = 971191");
  const atual = daLista(jg2, novaId) || {};
  ok(atual.estado === "PODE" && /^\d{4}-\d{2}-\d{2}$/.test(atual.prazoAte || "") && atual.faltamDias >= 29 && atual.podeDesfazer === true, "a junção nova: dá para desfazer, até quando e quantos dias faltam", JSON.stringify(atual));
  const diaBrasilia = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  ok(atual.juntadaDia === diaBrasilia && atual.desfeitaDia === null, "o dia da junção no calendário de Brasília (a coluna é UTC)", `${atual.juntadaDia} × ${diaBrasilia}`);
  const fica = atual.fica;
  await q("UPDATE MembroReferencia SET IgrejaAnterior = N'mudou depois da junção' WHERE MembroId = @f", { f: fica });
  await q("INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DataHora) VALUES (N'MembroReferencia', @f, N'UPDATE', 971001, DATEADD(minute, 10, SYSUTCDATETIME()))", { f: fica });
  const mex = daLista(await F("geral", "juncoes"), novaId) || {};
  // a decisão do responsável de 17/12/2026 (o portão do #141, I4): mexeram na ficha que ficou e a Geral desfaz assim mesmo, vendo o que mudou depois
  ok(mex.estado === "MEXEU" && mex.podeDesfazer === true && /^\d{4}-\d{2}-\d{2}$/.test(mex.mexeuEm || "") && JSON.stringify(mex.editadosDepois) === JSON.stringify(["Igreja anterior"]),
    "mexeram na ficha que ficou: a Geral ainda desfaz, e vê o dia e o que mudou depois", JSON.stringify(mex));
  await q("UPDATE JuncoesFichas SET JuntadaEm = DATEADD(day, -31, JuntadaEm) WHERE JuncaoId = @j", { j: novaId });
  const venc = daLista(await F("geral", "juncoes"), novaId) || {};
  ok(venc.estado === "PRAZO" && venc.podeDesfazer === false, "passou dos 30 dias", JSON.stringify(venc));
  const desfeitas = ((jg2.body && jg2.body.itens) || []).filter((x) => x.estado === "DESFEITA");
  ok(desfeitas.length && desfeitas.every((x) => typeof x.motivoDesfazer === "string" && x.motivoDesfazer.length >= 5), "a desfeita leva o motivo", JSON.stringify(desfeitas.slice(0, 1)));
  ok(desfeitas.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.desfeitaDia || "")), "a desfeita leva o dia em que foi desfeita (Brasília)", JSON.stringify(desfeitas.map((x) => x.desfeitaDia)));
  ok(((jl2.body && jl2.body.itens) || []).every((x) => x.podeDesfazer === false), "a local nunca desfaz");

  // desfazer pede a confirmação de quem é (428), como o desenho: "confirma com a senha"
  await ficha(971195, "Teresa Confirma Antiga", { criado: "2012-02-02" });
  await ficha(971196, "TERESA CONFIRMA ANTIGA", { criado: "2024-02-02" });
  const jT = await juntar("geral", 971195, 971196);
  tok.geralSemFator = () => L.sessao(971001, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM });
  const sem = await F("geralSemFator", "desfazer", { metodo: "POST", corpo: { juncaoId: jT.body && jT.body.juncaoId, motivo: "juntadas por engano no teste" } });
  ok(jT.status === 200 && sem.status === 428 && (await juncao(jT.body.juncaoId)).Situacao === "FEITA", "desfazer sem a confirmação recente: 428, e nada muda", resumo(sem));
  const com = await desfazer(jT.body.juncaoId);
  ok(com.status === 200, "com a confirmação, desfaz", resumo(com));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #111: a comparação não conta a quem não tem \"disciplina\" que a pessoa tem registro reservado ==");
  // a pessoa com registro reservado, a ficha repetida dela (o mesmo nome e nascimento) e uma ficha "isca" limpa, sem nada a ver (dados de mentira)
  await ficha(971201, "Reservada Cento Um", { criado: "2011-03-03", nasc: "1966-04-04" });
  await ficha(971202, "RESERVADA CENTO UM", { criado: "2024-03-03", nasc: "1966-04-04" });
  await ficha(971203, "Isca Limpa Cento Tres", { criado: "2012-03-03", nasc: "1977-07-07" });
  await q("INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status) VALUES (971201, '2026-01-10', N'EM_ANDAMENTO')");
  tok.localDisc = () => L.sessao(971002, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: ["pessoas", "disciplina"] });
  const textos = (r) => ((r.body && r.body.bloqueios) || []).join(" ");
  // 1) a sonda do relatório: comparar a pessoa com a isca (um par que não está na lista) não responde nada sobre ela
  const sonda = await F("local", "comparar", { query: { a: 971201, b: 971203 } });
  const limpa = await F("local", "comparar", { query: { a: 971202, b: 971203 } });
  ok(sonda.status === 409 && limpa.status === 409 && sonda.body.mensagem === limpa.body.mensagem && !/registro|reservad|disciplin/i.test(JSON.stringify(sonda.body)),
    "fora da Geral, comparar um par que não está na lista: a mesma recusa, com ou sem registro reservado", `${resumo(sonda)} | ${resumo(limpa)}`);
  // juntar um par limpo que não está na lista, com a versão certa (a da Geral): recusado do mesmo jeito, e nada muda
  const vLimpa = ((await F("geral", "comparar", { query: { a: 971202, b: 971203 } })).body || {}).versao;
  const jSonda = await F("local", "juntar", { metodo: "POST", corpo: { a: 971202, b: 971203, escolhas: {}, versao: vLimpa } });
  ok(vLimpa && jSonda.status === 409 && jSonda.body.mensagem === limpa.body.mensagem && (await L.um("SELECT COUNT(*) AS n FROM MembroReferencia WHERE MembroId IN (971202, 971203)")).n === 2,
    "e juntar um par fora da lista também é recusado (nada muda)", resumo(jSonda));
  // 2) a dupla de verdade (na lista), com registro reservado (#141, a decisão A do responsável, 17/12/2026): fora da Geral, a MESMA resposta de uma dupla
  //    sem registro reservado — nada impede de juntar e a prévia não conta o que é reservado (nem quando ele está na ficha que sai)
  await ficha(971204, "Controle Cento Quatro", { criado: "2011-03-03", nasc: "1967-05-05" });
  await ficha(971205, "CONTROLE CENTO QUATRO", { criado: "2024-03-03", nasc: "1967-05-05" });
  await ficha(971206, "Saindo Cento Seis", { criado: "2011-03-03", nasc: "1968-06-06" });
  await ficha(971207, "SAINDO CENTO SEIS", { criado: "2024-03-03", nasc: "1968-06-06" });
  await q("INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status) VALUES (971207, '2026-01-10', N'EM_ANDAMENTO')");
  const forma = (r) => JSON.stringify({ status: r.status, podeJuntar: r.body && r.body.podeJuntar, bloqueios: r.body && r.body.bloqueios, iguais: r.body && r.body.iguais,
    campos: ((r.body && r.body.campos) || []).map((c) => [c.campo, c.pode, c.motivo, c.sugerido]), previa: r.body && r.body.previa,
    arquivadas: r.body && r.body.arquivadas, descartadas: r.body && r.body.descartadas, papel: r.body && r.body.papel });
  for (const quem of ["local", "localDisc"]) {
    const controle = await F(quem, "comparar", { query: { a: 971204, b: 971205 } });
    const daDupla = await F(quem, "comparar", { query: { a: 971201, b: 971202 } });
    const naQueSai = await F(quem, "comparar", { query: { a: 971206, b: 971207 } });
    ok(controle.status === 200 && controle.body.podeJuntar === true && forma(daDupla) === forma(controle),
      `${quem}: a dupla com registro reservado na ficha que fica responde igual à dupla sem`, `${forma(daDupla)} | ${forma(controle)}`);
    ok(forma(naQueSai) === forma(controle), `${quem}: com o registro reservado na ficha que sai, também igual (a prévia não o conta)`, `${forma(naQueSai)} | ${forma(controle)}`);
  }
  // 3) a Geral continua vendo, na prévia, que a ficha que sai leva outros registros
  const gSai = await F("geral", "comparar", { query: { a: 971206, b: 971207 } });
  ok(gSai.status === 200 && ((gSai.body.previa || []).find((p) => p.rotulo === "outros registros") || {}).n >= 1, "a Geral vê na prévia o que vai junto", JSON.stringify(gSai.body.previa));
  // 4) marcada por alguém (fica o rastro: quem marcou e quando), a dupla entra na lista e se compara
  const marca111 = await F("local", "marcar", { metodo: "POST", corpo: { a: 971203, b: 971202, nota: "teste da #111" } });
  const marcada = await F("local", "comparar", { query: { a: 971202, b: 971203 } });
  ok(marca111.status === 200 && marcada.status === 200 && marcada.body.sucesso === true, "marcada, a dupla se compara", `${resumo(marca111)} | ${resumo(marcada)}`);
  // 5) a Geral compara qualquer par (ela junta os de registro reservado)
  const geralSonda = await F("geral", "comparar", { query: { a: 971201, b: 971203 } });
  ok(geralSonda.status === 200 && geralSonda.body.sucesso === true, "a Geral compara qualquer par", resumo(geralSonda));
  // 6) "não são a mesma pessoa": a dupla sai da lista e não se compara mais fora da Geral
  await F("local", "nao-sao-a-mesma", { metodo: "POST", corpo: { a: 971202, b: 971203 } });
  ok((await F("local", "comparar", { query: { a: 971202, b: 971203 } })).status === 409, "\"não são a mesma pessoa\": a dupla sai da lista e não se compara mais");
  // 7) fora do escopo e inexistente continuam iguais (404), antes da regra da lista
  const inex = await F("local", "comparar", { query: { a: 971201, b: 979999 } });
  ok(inex.status === 404, "inexistente continua 404 (a regra do escopo vem antes)", resumo(inex));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #141: o rastro de \"Fichas repetidas\" no histórico de CADA ficha envolvida ==");
  // o histórico da ficha (EdicaoFicha → alteracoes) lê a trilha da própria ficha; antes, marcar e "não são a mesma" só gravavam uma linha fora dele, no
  // número da ficha mais nova, e quem olhava a outra ficha não via nada
  const historico = async (id) => (((await chamarRota("EdicaoFicha/index.js", { metodo: "GET", token: tok.geral(), binding: { membroId: String(id), acao: "alteracoes" } })).body || {}).itens || []);
  const linhaDe = async (id, acao) => (await historico(id)).find((i) => i.acao === acao) || null;
  for (const [id, outra] of [[971202, 971203], [971203, 971202]]) {
    const m = await linhaDe(id, `Marcada como possível repetida com a ficha ${outra}`);
    ok(m && m.quem && m.quem.matricula === 971002, `marcar fica no histórico da ${id}, com quem marcou`, JSON.stringify(m));
    const n = await linhaDe(id, `Anotado: não é a mesma pessoa que a ficha ${outra}`);
    ok(n && n.quem && n.quem.matricula === 971002, `"não são a mesma" fica no histórico da ${id}, com quem disse`, JSON.stringify(n));
  }
  // desfazer (a Geral desfez 971195 ← 971196, acima): a ficha que voltou também conta, não só a que ficou
  ok(await linhaDe(971195, "Desfez a junção com a ficha 971196"), "desfazer fica no histórico da ficha que ficou");
  const volta = await linhaDe(971196, "Voltou a ser uma ficha própria: desfeita a junção com a ficha 971195");
  ok(volta && volta.quem && volta.quem.matricula === 971001, "desfazer fica também no histórico da ficha que voltou, com quem desfez", JSON.stringify(volta));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #141 (a decisão A): fora da Geral, a dupla com registro reservado se junta como qualquer outra; a Geral é avisada no sino ==");
  await L.aplicarMigracao(192);
  // outra pessoa da mesma secretaria (o limite de 10 junções por minuto por pessoa já foi usado acima pela 971002)
  tok.local2 = () => L.sessao(971003, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: PERM });
  // quem é a Secretaria Geral (o portão de 17/12, I1): o papel da Geral com escopo de todas recebe o aviso; o mesmo papel com escopo de UMA congregação, não
  const papelGeral = await L.um("SELECT TOP 1 PapelId FROM Papeis WHERE Nivel = N'GLOBAL' AND (',' + Permissoes + ',') LIKE N'%,pessoas,%' ORDER BY PapelId");
  await ficha(971220, "Geral Escopo Todas Ficticia", { criado: "2010-01-01", nasc: "1970-01-20" });
  await ficha(971221, "Geral Escopo Estreito Ficticio", { criado: "2010-01-01", nasc: "1970-01-21" });
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (971220, @p, N'GLOBAL', NULL), (971221, @p, N'CONGREGACAO', @c)", { p: papelGeral.PapelId, c: cong });
  const recebeu = async (membroId, juncaoId) => (await L.um(`SELECT COUNT(*) AS n FROM Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR' AND ReferenciaId = @j
    AND DestinatarioMembroId = @m`, { j: juncaoId, m: membroId })).n;
  const pd = async (id) => (await L.um("SELECT COUNT(*) AS n FROM ProcessosDisciplinares WHERE MembroId = @id", { id })).n;
  const avisos = async (id) => (await L.um(`SELECT COUNT(*) AS n FROM Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR' AND ReferenciaTabela = N'JuncoesFichas'
    AND ReferenciaId = @id`, { id })).n;
  const daGeral = (await require(L.path.join(L.API, "shared", "notificacoes")).resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "GLOBAL", soEscopoGeral: true })).length;
  const jRes = await juntar("local2", 971201, 971202);
  const jCtl = await juntar("local2", 971204, 971205);
  const jSai = await juntar("local2", 971206, 971207);
  const msg = (r) => String((r.body && r.body.mensagem) || "").replace(/\d{6}/g, "N");
  const chaves = (r) => Object.keys(r.body || {}).sort().join();
  ok(jRes.status === 200 && jCtl.status === 200 && jSai.status === 200 && msg(jRes) === msg(jCtl) && msg(jSai) === msg(jCtl) && chaves(jRes) === chaves(jCtl)
    && chaves(jSai) === chaves(jCtl), "fora da Geral, juntar a dupla com registro reservado: a mesma resposta da dupla sem", `${resumo(jRes)} | ${resumo(jSai)} | ${resumo(jCtl)}`);
  ok(await pd(971201) === 1 && await pd(971206) === 1 && await pd(971207) === 0, "o registro reservado continua na ficha que fica, ou vai junto para ela");
  ok(daGeral > 0 && await avisos(jRes.body.juncaoId) === daGeral && await avisos(jSai.body.juncaoId) === daGeral && await avisos(jCtl.body.juncaoId) === 0,
    "a Secretaria Geral recebe o aviso no sino só das junções que levaram registro reservado (uma pessoa, um aviso)",
    `geral=${daGeral} res=${await avisos(jRes.body.juncaoId)} sai=${await avisos(jSai.body.juncaoId)} ctl=${await avisos(jCtl.body.juncaoId)}`);
  const aviso = await L.um(`SELECT TOP 1 Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR' AND ReferenciaId = @id`, { id: jSai.body.juncaoId });
  ok(aviso && tem(aviso.Mensagem, "971206") && tem(aviso.Mensagem, "971207") && tem(aviso.Mensagem, "(matrícula 971003)")
    && !/disciplin|cautelar|incidente|abandono|processo/i.test(`${aviso.Titulo} ${aviso.Mensagem}`), "o aviso diz quem juntou e as fichas, sem dizer que registro é", JSON.stringify(aviso));
  ok(await recebeu(971220, jSai.body.juncaoId) === 1 && await recebeu(971221, jSai.body.juncaoId) === 0 && await recebeu(971003, jSai.body.juncaoId) === 0,
    "recebe só a Secretaria Geral de verdade (o papel da Geral com escopo de todas); o mesmo papel com escopo de uma congregação e quem juntou, não",
    `todas=${await recebeu(971220, jSai.body.juncaoId)} estreito=${await recebeu(971221, jSai.body.juncaoId)} quemJuntou=${await recebeu(971003, jSai.body.juncaoId)}`);
  const avisoRes = await L.um(`SELECT TOP 1 Mensagem FROM Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR' AND ReferenciaId = @id`, { id: jRes.body.juncaoId });
  ok(avisoRes && tem(avisoRes.Mensagem, "depois da junção, ele está na 971201") && !tem(avisoRes.Mensagem, "foi junto") && !tem(avisoRes.Mensagem, "alterada antes"),
    "com o registro já na ficha que fica, o aviso não diz que algo foi junto", JSON.stringify(avisoRes));
  // a lista de junções da secretaria não conta o registro reservado no que foi junto; a da Geral conta
  const itemDe = async (quem, id) => (((await F(quem, "juncoes")).body || {}).itens || []).find((i) => i.juncaoId === id) || null;
  const lSai = await itemDe("local2", jSai.body.juncaoId), lCtl = await itemDe("local2", jCtl.body.juncaoId), gSaiJ = await itemDe("geral", jSai.body.juncaoId);
  ok(lSai && lCtl && lSai.registrosMovidos === lCtl.registrosMovidos && JSON.stringify(lSai.previa) === JSON.stringify(lCtl.previa),
    "na lista de junções da secretaria, a junção com registro reservado aparece igual à sem", `${JSON.stringify(lSai)} | ${JSON.stringify(lCtl)}`);
  ok(gSaiJ && lSai && gSaiJ.registrosMovidos === lSai.registrosMovidos + 1, "na lista da Geral, o registro que foi junto conta", JSON.stringify(gSaiJ));
  // o histórico da ficha que ficou (que a secretaria também abre): a linha da junção conta o que foi junto do mesmo jeito que a da dupla sem registro reservado
  const contaDaLinha = async (id, outra) => JSON.stringify((((await linhaDe(id, `Juntou a ficha ${outra} nesta (fichas repetidas)`)) || {}).mudancas || [])
    .find((m) => m.campo === "registrosMovidos") || null);
  ok(await contaDaLinha(971206, 971207) === await contaDaLinha(971204, 971205) && await contaDaLinha(971204, 971205) !== "null",
    "no histórico da ficha que ficou, a linha da junção igual à da dupla sem registro reservado", `${await contaDaLinha(971206, 971207)} | ${await contaDaLinha(971204, 971205)}`);
  // a Geral confere e pode desfazer em até 30 dias: o registro volta para a ficha que saiu
  const dz = await desfazer(jSai.body.juncaoId);
  ok(dz.status === 200 && await pd(971207) === 1 && await pd(971206) === 0, "a Geral desfaz e o registro reservado volta para a ficha de onde veio", resumo(dz));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== #141 (o portão de 17/12): as outras tabelas reservadas, o que é sensível sem nome e a exclusão julgada respondem igual fora da Geral ==");
  // outras pessoas (o limite de 10 junções e desfazer por minuto por pessoa)
  tok.local3 = () => L.sessao(971004, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: PERM });
  tok.geral2 = () => L.sessao(971005, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM });
  const par = async (base, nome, nasc) => { await ficha(base, nome, { criado: "2011-03-03", nasc }); await ficha(base + 1, nome.toUpperCase(), { criado: "2024-03-03", nasc }); };
  await par(971244, "Controle Quarenta Quatro", "1971-01-01");
  await par(971230, "Cautelar Trinta", "1971-02-02");
  await q("INSERT INTO MedidasCautelares (MembroId, Motivo) VALUES (971231, N'motivo de mentira do teste')");
  // o abandono digital nasce com as tentativas de contato de antes (uma tabela filha, sem nome na prévia)
  await par(971232, "Abandono Trinta Dois", "1971-03-03");
  const canal = await L.um("SELECT TOP 1 CanalId FROM CanaisOficiaisComunicacao ORDER BY CanalId");
  for (const d of ["2026-07-01", "2026-08-01", "2026-11-01"]) {
    await q("INSERT INTO TentativasContatoAbandono (MembroId, CanalId, DataTentativa, RegistradoPor) VALUES (971233, @c, @d, 971220)", { c: canal.CanalId, d });
  }
  await q("INSERT INTO ProcedimentosAbandono (MembroId, DataNotificacao, Tipo) VALUES (971233, '2026-11-01', N'DIGITAL')");
  await par(971234, "Incidente Trinta Quatro", "1971-04-04");
  const inc = (await q(`INSERT INTO IncidentesProtecao (Protocolo, Nivel, Origem, DataOcorrencia, Descricao, ConhecidoEm, ExigeComunicacao, RegistradoPorMembroId)
    VALUES (N'E2E107-141', N'QUASE_ACIDENTE', N'MEMBRO', '2026-10-01', N'descrição de mentira do teste', SYSUTCDATETIME(), 0, 971220); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`))[0].id;
  await q("INSERT INTO IncidenteEnvolvidos (IncidenteId, MembroId) VALUES (@i, 971235)", { i: inc });
  // registros sensíveis de outros módulos, sem nome na prévia (a nota pastoral e a ouvidoria)
  await par(971236, "Nota Trinta Seis", "1971-05-05");
  await q("INSERT INTO NotasPastorais (Nivel, Texto, AutorMembroId, MembroId) VALUES (N'PASTORAL', N'nota de mentira do teste', 971220, 971237)");
  await par(971238, "Ouvidoria Trinta Oito", "1971-06-06");
  await q("INSERT INTO DenunciasOuvidoria (Protocolo, Tipo, Relato, DenunciadoMembroId) VALUES (N'E2E107-OUV', N'INFRACAO_ETICA', N'relato de mentira do teste', 971239)");
  // a exclusão julgada na ficha que sai, com a data de admissão diferente nas duas; o controle tem a mesma diferença, sem exclusão
  await par(971240, "Excluida Quarenta", "1971-07-07");
  await par(971242, "Controle Quarenta Dois", "1971-08-08");
  await q("UPDATE MembroReferencia SET DataAdmissao = '2016-05-05' WHERE MembroId IN (971241, 971243)");
  await q("INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status, Resultado) VALUES (971241, '2026-01-10', N'JULGADO', N'EXCLUSAO')");
  const casos = { mc: 971230, pad: 971232, ie: 971234, np: 971236, ou: 971238 };
  const ctl3 = await F("local3", "comparar", { query: { a: 971244, b: 971245 } });
  for (const [k, base] of Object.entries(casos)) {
    const r = await F("local3", "comparar", { query: { a: base, b: base + 1 } });
    ok(ctl3.status === 200 && forma(r) === forma(ctl3), `${k}: a comparação fora da Geral igual à da dupla sem nada (nem "outros registros")`, `${forma(r)} | ${forma(ctl3)}`);
  }
  const ctlAdm = await F("local3", "comparar", { query: { a: 971242, b: 971243 } });
  const exc = await F("local3", "comparar", { query: { a: 971240, b: 971241 } });
  ok((ctlAdm.body.campos || []).some((c) => c.campo === "dataAdmissao") && forma(exc) === forma(ctlAdm),
    "a exclusão julgada na ficha que sai: a comparação fora da Geral igual à do controle (a data de admissão, ao juntar, é da Geral)", `${forma(exc)} | ${forma(ctlAdm)}`);
  const gExc = await F("geral2", "comparar", { query: { a: 971240, b: 971241 } });
  ok(((gExc.body.campos || []).find((c) => c.campo === "dataAdmissao") || {}).pode === true, "a Geral escolhe a data de admissão", JSON.stringify(gExc.body.campos));
  // juntar e desfazer nas outras 3 tabelas reservadas (até aqui, só o processo disciplinar)
  const jCtl3 = await juntar("local3", 971244, 971245);
  const ONDE = {
    mc: "SELECT COUNT(*) AS n FROM MedidasCautelares WHERE MembroId = @id",
    pad: "SELECT (SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId = @id) + (SELECT COUNT(*) FROM TentativasContatoAbandono WHERE MembroId = @id) AS n",
    ie: "SELECT COUNT(*) AS n FROM IncidenteEnvolvidos WHERE MembroId = @id"
  };
  const conta = async (k, id) => (await L.um(ONDE[k], { id })).n;
  for (const k of ["mc", "pad", "ie"]) {
    const base = casos[k], noComeco = await conta(k, base + 1);
    const j = await juntar("local3", base, base + 1);
    ok(jCtl3.status === 200 && j.status === 200 && msg(j) === msg(jCtl3) && chaves(j) === chaves(jCtl3) && noComeco > 0 && await conta(k, base) === noComeco
      && await conta(k, base + 1) === 0, `${k}: juntar fora da Geral dá a mesma resposta, e o registro vai junto`, `${resumo(j)} | ${resumo(jCtl3)}`);
    ok(await recebeu(971220, j.body.juncaoId) === 1 && await recebeu(971221, j.body.juncaoId) === 0, `${k}: o aviso só para a Secretaria Geral de verdade`);
    const item = await itemDe("local3", j.body.juncaoId), itemCtl = await itemDe("local3", jCtl3.body.juncaoId);
    ok(item && itemCtl && item.registrosMovidos === itemCtl.registrosMovidos && JSON.stringify(item.previa) === JSON.stringify(itemCtl.previa),
      `${k}: em "Junções feitas" da secretaria, igual à junção sem nada`, `${JSON.stringify(item)} | ${JSON.stringify(itemCtl)}`);
    ok(await contaDaLinha(base, base + 1) === await contaDaLinha(971244, 971245), `${k}: no histórico da ficha que ficou, a linha igual à da junção sem nada`,
      `${await contaDaLinha(base, base + 1)} | ${await contaDaLinha(971244, 971245)}`);
    const d = await F("geral2", "desfazer", { metodo: "POST", corpo: { juncaoId: j.body.juncaoId, motivo: "conferido no teste" } });
    ok(d.status === 200 && await conta(k, base + 1) === noComeco && await conta(k, base) === 0, `${k}: a Geral desfaz e o registro volta`, resumo(d));
  }
  // o aviso que não sai fica na trilha da junção (o portão de 17/12, M1): sem a regra do aviso, a junção sai igual e a falha fica registrada
  await par(971246, "Falha Quarenta Seis", "1971-09-09");
  await q("INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status) VALUES (971247, '2026-01-10', N'EM_ANDAMENTO')");
  await q("DELETE FROM Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR'; DELETE FROM NotificacaoRegras WHERE Chave = N'JUNCAO_PARA_CONFERIR'");
  const jF = await juntar("local3", 971246, 971247);
  const trilhaF = await L.um(`SELECT COUNT(*) AS n FROM AuditLog WHERE Tabela = N'JuncoesFichas' AND RegistroId = @id AND Acao = N'Aviso à Secretaria Geral não enviado'`,
    { id: (jF.body && jF.body.juncaoId) || 0 });
  ok(jF.status === 200 && msg(jF) === msg(jCtl3) && trilhaF.n === 1, "o aviso que não sai: a junção dá a mesma resposta e a falha fica na trilha da junção", `${resumo(jF)} trilha=${trilhaF.n}`);
  await L.aplicarMigracao(192);
  await q("DELETE FROM ProcessosDisciplinares WHERE MembroId IN (971201, 971206, 971207, 971240, 971241, 971246, 971247)");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== I4 (a decisão do responsável, 17/12): a Geral desfaz mesmo com a ficha que ficou alterada depois; o que mudou depois fica, e a tela mostra o quê ==");
  await ficha(971250, "Editada Depois Cinquenta", { criado: "2012-02-02", nasc: "1972-02-02", tel: "(91) 91072-1250", email: "editada.antiga.e2e107@exemplo.org" });
  await ficha(971251, "EDITADA DEPOIS CINQUENTA", { criado: "2024-02-02", nasc: "1972-02-02", tel: "(91) 91072-1251", email: "editada.nova.e2e107@exemplo.org" });
  const jE = await juntar("local3", 971250, 971251, { email: "SAI", telefone: "SAI" });
  // depois da junção, a secretaria muda o celular (que tinha vindo da outra ficha) e a igreja anterior (que a junção não mexeu)
  await q("UPDATE MembroReferencia SET Telefone = N'(91) 91072-9999', IgrejaAnterior = N'Mudou depois da junção' WHERE MembroId = 971250");
  await q("INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DataHora) VALUES (N'MembroReferencia', 971250, N'UPDATE', 971004, DATEADD(minute, 10, SYSUTCDATETIME()))");
  const idE = (jE.body && jE.body.juncaoId) || 0;
  const gE = await itemDe("geral2", idE), lE = await itemDe("local3", idE);
  ok(jE.status === 200 && gE && gE.estado === "MEXEU" && gE.podeDesfazer === true && /^\d{4}-\d{2}-\d{2}$/.test(gE.mexeuEm || "")
    && JSON.stringify(gE.editadosDepois) === JSON.stringify(["Celular", "Igreja anterior"]), "a Geral vê que mexeram depois, o quê, e pode desfazer", `${resumo(jE)} ${JSON.stringify(gE)}`);
  ok(lE && lE.podeDesfazer === false && JSON.stringify(lE.editadosDepois) === "[]", "a secretaria não desfaz (nem recebe a lista)", JSON.stringify(lE));
  const dE = await F("geral2", "desfazer", { metodo: "POST", corpo: { juncaoId: idE, motivo: "conferido no teste" } });
  const vE = await q("SELECT MembroId, Email, Telefone, IgrejaAnterior FROM MembroReferencia WHERE MembroId IN (971250, 971251) ORDER BY MembroId");
  ok(dE.status === 200 && tem(dE.body.mensagem, "alterada depois da junção") && tem(dE.body.mensagem, "Celular e Igreja anterior"),
    "desfaz, e a resposta diz o que mudou depois (para a Geral conferir)", resumo(dE));
  ok(vE.length === 2 && vE[0].Telefone === "(91) 91072-9999" && vE[0].IgrejaAnterior === "Mudou depois da junção" && vE[0].Email === "editada.antiga.e2e107@exemplo.org"
    && vE[1].Telefone === "(91) 91072-1251" && vE[1].Email === "editada.nova.e2e107@exemplo.org",
  "o que mudou depois fica como está; o resto da ficha volta como era, e a outra ficha volta com o que era dela", JSON.stringify(vE));
  const trilhaE = await L.um("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'JuncoesFichas' AND RegistroId = @id AND Acao = N'Desfez a junção de fichas'", { id: idE });
  ok(trilhaE && tem(trilhaE.DadosDepois, "Igreja anterior") && tem(trilhaE.DadosDepois, "Celular"), "a trilha da junção guarda o que ficou como estava", JSON.stringify(trilhaE));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== R-1 (a decisão do responsável, 17/12): a data de admissão que só uma das fichas tem vai sozinha; com datas diferentes, só a Geral ==");
  tok.local4 = () => L.sessao(971006, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: PERM });
  tok.geral3 = () => L.sessao(971007, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM });
  const admDe = async (id) => (await L.um("SELECT CONVERT(varchar(10), DataAdmissao, 23) AS d FROM MembroReferencia WHERE MembroId = @id", { id }) || {}).d || null;
  const comAdm = (id, d) => q("UPDATE MembroReferencia SET DataAdmissao = @d WHERE MembroId = @id", { id, d });
  // a ficha que fica sem a data e a que sai com ela (a ficha antiga da importação, sem a data, é a que fica)
  await par(971260, "Admissao Sessenta", "1973-03-03");
  await comAdm(971260, null); await comAdm(971261, "2016-05-13");
  const cAd = await F("local4", "comparar", { query: { a: 971260, b: 971261 } });
  const admA = ((cAd.body && cAd.body.campos) || []).find((c) => c.campo === "dataAdmissao") || {};
  ok(cAd.status === 200 && cAd.body.podeJuntar === true && admA.sugerido === "SAI", "só a ficha que sai tem a data: a secretaria junta, e a data vai sozinha", JSON.stringify(admA));
  // o que a tela manda: o sugerido de cada campo (front/src/membros/telas/Juntar.svelte)
  const escTela = Object.fromEntries(((cAd.body && cAd.body.campos) || []).map((c) => [c.campo, c.sugerido]));
  const jA1 = await F("local4", "juntar", { metodo: "POST", corpo: { a: 971260, b: 971261, escolhas: escTela, versao: cAd.body && cAd.body.versao } });
  ok(jA1.status === 200 && await admDe(971260) === "2016-05-13", "juntar com o que a tela manda: 200, e a ficha que fica ganha a data", `${resumo(jA1)} ${await admDe(971260)}`);
  await par(971262, "Admissao Sessenta Dois", "1973-04-04");
  await comAdm(971262, null); await comAdm(971263, "2016-05-14");
  const jA2 = await juntar("local4", 971262, 971263, {});
  ok(jA2.status === 200 && await admDe(971262) === "2016-05-14", "sem escolha nenhuma, a data também não se perde", `${resumo(jA2)} ${await admDe(971262)}`);
  // a que fica tem a data e a que sai não: a data fica, mesmo escolhendo o vazio
  await par(971264, "Admissao Sessenta Quatro", "1973-05-05");
  await comAdm(971265, null);
  const jA3 = await juntar("local4", 971264, 971265, { dataAdmissao: "SAI" });
  ok(jA3.status === 200 && await admDe(971264) === "2015-04-12", "só a ficha que fica tem a data: ela fica (escolher o vazio não apaga)", `${resumo(jA3)} ${await admDe(971264)}`);
  // as duas com datas diferentes: fora da Geral, a tela já diz antes do clique e o botão desliga; a Geral escolhe e junta
  await par(971266, "Admissao Diferente", "1973-06-06");
  await comAdm(971267, "2016-05-15");
  const cDif = await F("local4", "comparar", { query: { a: 971266, b: 971267 } });
  ok(cDif.status === 200 && cDif.body.podeJuntar === false && ((cDif.body.bloqueios || []).some((b) => /datas de admissão diferentes/.test(b))),
    "datas diferentes: fora da Geral, a tela diz antes do clique e o botão desliga", forma(cDif));
  const jDif = await juntar("local4", 971266, 971267);
  ok(jDif.status === 422 && (await L.um("SELECT COUNT(*) AS n FROM MembroReferencia WHERE MembroId = 971267")).n === 1, "e o juntar da secretaria é recusado, sem mudar nada", resumo(jDif));
  const jDifG = await juntar("geral3", 971266, 971267, { dataAdmissao: "SAI" });
  ok(jDifG.status === 200 && await admDe(971266) === "2016-05-15", "a Geral escolhe a data e junta", `${resumo(jDifG)} ${await admDe(971266)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== R-2: o e-mail, o celular e o CPF que a ficha que ficou recebeu depois e que eram da outra voltam para ela ao desfazer ==");
  const CPF_R2S = cpfDe(971000271);
  await ficha(971270, "Contato Depois Setenta", { criado: "2012-02-02", nasc: "1974-07-07", email: "contato.antigo.e2e107@exemplo.org", tel: "(91) 91072-1270" });
  await ficha(971271, "CONTATO DEPOIS SETENTA", { criado: "2024-02-02", nasc: "1974-07-07", email: "contato.novo.e2e107@exemplo.org", tel: "(91) 91072-1271", cpf: CPF_R2S });
  const jR = await juntar("local4", 971270, 971271);
  const idR = (jR.body && jR.body.juncaoId) || 0;
  // depois da junção (sem ter escolhido nada da outra ficha), põem na que ficou o e-mail, o celular e o CPF que eram da outra, e mudam outro campo
  await q("UPDATE MembroReferencia SET Email = N'Contato.Novo.e2e107@exemplo.org', Telefone = N'91 910721271', Cpf = @c, IgrejaAnterior = N'Mudou também' WHERE MembroId = 971270", { c: CPF_R2S });
  await q("INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DataHora) VALUES (N'MembroReferencia', 971270, N'UPDATE', 971006, DATEADD(minute, 10, SYSUTCDATETIME()))");
  const gR = await itemDe("geral3", idR);
  ok(jR.status === 200 && gR && gR.podeDesfazer === true && JSON.stringify(gR.editadosDepois) === JSON.stringify(["Igreja anterior"])
    && JSON.stringify(gR.voltamParaASai) === JSON.stringify(["CPF", "Celular", "E-mail"]) && JSON.stringify(gR.ficaSemAoDesfazer) === "[]"
    && JSON.stringify(gR.semComoAntes) === JSON.stringify(["CPF"]),
  "a lista da Geral oferece o desfazer e diz a verdade: o que fica e o que volta para a outra (a que ficou não tinha CPF: não perde nada)",
  `${resumo(jR)} ${JSON.stringify(gR)}`);
  const lR = await itemDe("local4", idR);
  ok(lR && lR.podeDesfazer === false && JSON.stringify(lR.voltamParaASai) === "[]" && JSON.stringify(lR.editadosDepois) === "[]" && JSON.stringify(lR.semComoAntes) === "[]", "a secretaria não recebe as listas", JSON.stringify(lR));
  const dR = await F("geral3", "desfazer", { metodo: "POST", corpo: { juncaoId: idR, motivo: "conferido no teste" } });
  const vR = await q("SELECT MembroId, Email, Telefone, Cpf, IgrejaAnterior FROM MembroReferencia WHERE MembroId IN (971270, 971271) ORDER BY MembroId");
  ok(dR.status === 200 && vR.length === 2 && vR[1].Email === "contato.novo.e2e107@exemplo.org" && vR[1].Telefone === "(91) 91072-1271" && vR[1].Cpf === CPF_R2S
    && vR[0].Email === "contato.antigo.e2e107@exemplo.org" && vR[0].Telefone === "(91) 91072-1270" && vR[0].Cpf === null && vR[0].IgrejaAnterior === "Mudou também",
  "desfaz: o que era da outra volta para ela, a que ficou volta ao de antes da junção, e o resto que mudou depois fica", `${resumo(dR)} ${JSON.stringify(vR)}`);
  ok(tem(dR.body && dR.body.mensagem, "tinha recebido depois da junção e era da 971271 (CPF, Celular e E-mail) voltou para a 971271") && tem(dR.body.mensagem, "(Igreja anterior)")
    && !tem(dR.body.mensagem, "cadastre de novo"),
    "a resposta diz o que voltou para a outra ficha e o que ficou como está", resumo(dR));
  ok(tem(dR.body && dR.body.mensagem, "Na 971270, Celular e E-mail voltaram ao de antes da junção.") && tem(dR.body.mensagem, "A ficha 971270 ficou sem CPF, como era antes da junção."),
    "e o CPF, que a ficha que ficou não tinha antes, não \"voltou ao de antes\": ela ficou sem, como era (#201)", resumo(dR));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== R2-1: as duas com CPF; a que ficou recebe depois o da outra; ao desfazer, ela fica SEM CPF (o de antes não se guarda) e o sistema diz ==");
  const CPF_C1F = cpfDe(971000290), CPF_C1S = cpfDe(971000291);
  await ficha(971290, "Cpf Depois Noventa", { criado: "2012-02-02", nasc: "1975-08-08", cpf: CPF_C1F });
  await ficha(971291, "CPF DEPOIS NOVENTA", { criado: "2024-02-02", nasc: "1975-08-08", cpf: CPF_C1S });
  const jCpf = await juntar("local4", 971290, 971291);
  const idCpf = (jCpf.body && jCpf.body.juncaoId) || 0;
  await q("UPDATE MembroReferencia SET Cpf = @c WHERE MembroId = 971290", { c: CPF_C1S });
  await q("INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DataHora) VALUES (N'MembroReferencia', 971290, N'UPDATE', 971007, DATEADD(minute, 10, SYSUTCDATETIME()))");
  const gCpf = await itemDe("geral3", idCpf);
  ok(jCpf.status === 200 && gCpf && gCpf.podeDesfazer === true && JSON.stringify(gCpf.voltamParaASai) === JSON.stringify(["CPF"]) && JSON.stringify(gCpf.ficaSemAoDesfazer) === JSON.stringify(["CPF"]),
    "antes do clique, a lista da Geral diz que a ficha que ficou vai ficar sem CPF", `${resumo(jCpf)} ${JSON.stringify(gCpf)}`);
  const lCpf = await itemDe("local4", idCpf);
  ok(lCpf && JSON.stringify(lCpf.ficaSemAoDesfazer) === "[]", "a secretaria não recebe essa lista", JSON.stringify(lCpf));
  const dCpf = await F("geral3", "desfazer", { metodo: "POST", corpo: { juncaoId: idCpf, motivo: "conferido no teste" } });
  const vCpf = await q("SELECT MembroId, Cpf FROM MembroReferencia WHERE MembroId IN (971290, 971291) ORDER BY MembroId");
  ok(dCpf.status === 200 && vCpf.length === 2 && vCpf[0].Cpf === null && vCpf[1].Cpf === CPF_C1S, "desfaz: o CPF volta para a dona, e a ficha que ficou fica sem CPF", `${resumo(dCpf)} ${JSON.stringify(vCpf)}`);
  ok(tem(dCpf.body && dCpf.body.mensagem, "A ficha 971290 ficou sem CPF") && tem(dCpf.body.mensagem, "cadastre de novo") && !tem(dCpf.body.mensagem, "ficou o de antes"),
    "a resposta diz a verdade: a ficha que ficou ficou sem CPF, e pede para cadastrar de novo", resumo(dCpf));
  const trilhaC = await L.um("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'JuncoesFichas' AND RegistroId = @id AND Acao = N'Desfez a junção de fichas'", { id: idCpf });
  ok(trilhaC && tem(trilhaC.DadosDepois, "\"ficouSemNaFica\":[\"CPF\"]") && !tem(trilhaC.DadosDepois, CPF_C1F) && !tem(trilhaC.DadosDepois, CPF_C1S)
    && !tem(trilhaC.DadosDepois, CPF_C1F.slice(-4)), "a trilha da junção registra que ela ficou sem CPF, sem o número", JSON.stringify(trilhaC));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== R2-2: a própria ficha não manda a dupla à Geral pela data de admissão (a regra é uma só: uma data, junta; datas diferentes, só a Geral) ==");
  tok.dona = () => L.sessao(971280, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: PERM });
  tok.geralDona = () => L.sessao(971282, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM });
  await par(971280, "Dona Da Ficha Oitenta", "1976-09-09");
  await comAdm(971280, null);
  await par(971282, "Geral Dona Oitenta Dois", "1976-10-10");
  await comAdm(971283, "2016-05-16");
  const bloq = async (quem, a) => ((await F(quem, "comparar", { query: { a, b: a + 1 } })).body || {}).bloqueios || [];
  const bDona = await bloq("dona", 971280), bGeralDona = await bloq("geralDona", 971282);
  ok(bDona.length === 1 && /própria ficha/.test(bDona[0]), "a secretaria dona de uma das fichas (uma data só): só o bloqueio da própria ficha", JSON.stringify(bDona));
  ok(bGeralDona.length === 1 && /própria ficha/.test(bGeralDona[0]), "a Geral dona de uma das fichas (datas diferentes): só o bloqueio da própria ficha", JSON.stringify(bGeralDona));
  const bColega = await bloq("local4", 971280);
  ok(bColega.length === 0, "a colega da mesma congregação junta essa dupla sem bloqueio", JSON.stringify(bColega));
}

principal().then(() => fim("e2e-107 (juntar fichas: o contato único e o que a junção guarda)"))
  .catch((e) => { console.error("ERRO NO ROTEIRO:", e); ok(false, "o roteiro chegou ao fim sem erro", String(e && e.stack)); fim("e2e-107 (juntar fichas: o contato único e o que a junção guarda)"); });
