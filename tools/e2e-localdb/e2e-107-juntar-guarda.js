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
}

principal().then(() => fim("e2e-107 (juntar fichas: o contato único e o que a junção guarda)"))
  .catch((e) => { console.error("ERRO NO ROTEIRO:", e); ok(false, "o roteiro chegou ao fim sem erro", String(e && e.stack)); fim("e2e-107 (juntar fichas: o contato único e o que a junção guarda)"); });
