// e2e-144-vinculo-da-secretaria.js — a secretária que liga a PRÓPRIA ficha a um parente (#144, o P-4 do portão de 10/12/2026) contra o SQL Server de
// verdade. Base: cenario-prod-membros, sem a 191 ou já com ela (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-144-vinculo-da-secretaria.js`); o
// roteiro monta o próprio cenário e aplica a migração 191 (duas vezes, como dois deploys, e uma terceira no fim). Na base que já tem a 191, os vínculos
// antigos entram com a marca que ela lhes daria (quem ligou é uma das pontas), e a 191 não age de novo. Só dados de mentira. Cobre:
//   1. os vínculos de antes da 191: o do autoatendimento antigo (quem ligou = uma das pontas) ganha a marca; o da secretaria e o sem registro de quem ligou, não;
//   2. a secretária liga a própria ficha à irmã pela tela da secretaria (GestaoVinculosFamiliares): as DUAS veem o vínculo no "Meus vínculos";
//   3. o controle: o vínculo que OUTRA secretária liga continua aparecendo para as duas pontas;
//   4. o antigo do autoatendimento continua fora do "Meus vínculos" das duas pontas; o antigo da secretaria e o sem registro continuam dentro;
//   5. a 191 no deploy seguinte não esconde de novo o vínculo que a secretária ligou na própria família;
//   6. a lista da secretaria continua vendo todos (os antigos também), e o antigo desligado e ligado de novo pela secretaria passa a aparecer.
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, API } = L;
const { chamarRota } = require("./lib-afm");

const BASE_ID = 3144000;
const ID = { secretaria: BASE_ID + 1, irma: BASE_ID + 2, secretaria2: BASE_ID + 3, pedro: BASE_ID + 4, lidia: BASE_ID + 5, debora: BASE_ID + 6, sara: BASE_ID + 7 };
const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const lotesDaMigracao = (n) => fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8")
  .split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar = async (n) => { for (const lote of lotesDaMigracao(n)) await q(lote); };
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 200)}`;
const marca = (a, b) => escalar("SELECT CAST(PeloAutoatendimento AS INT) FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a, b });

async function principal() {
  await obterPool();
  console.log("== o cenário: duas congregações, duas secretárias, a irmã de uma delas e os vínculos de antes da 191 ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Vínculos E2E144'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const NOME_A = "Congregação Vínculos E2E144", NOME_B = "Outra Congregação Vínculos E2E144";
  const congA = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_A, a: area }))[0].id;
  const congB = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_B, a: area }))[0].id;
  const pessoa = (id, nome, cong) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1985-03-21', '2010-05-16', 'F')`, { id, n: nome, c: cong });
  await pessoa(ID.secretaria, "Joana Secretária E2E144", congA);
  await pessoa(ID.irma, "Raquel Irmã E2E144", congA);
  await pessoa(ID.secretaria2, "Marta Secretária E2E144", congA);
  await pessoa(ID.pedro, "Pedro Sobrinho E2E144", congA);
  await pessoa(ID.lidia, "Lídia Antiga E2E144", congA);
  await pessoa(ID.debora, "Débora de Fora E2E144", congB);
  await pessoa(ID.sara, "Sara Sem Registro E2E144", congA);
  const tipo = await escalar("SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = 'IRMAO' AND Ativo = 1");
  ok(!!tipo, "o tipo \"Irmão/Irmã de\" está ativo no catálogo", tipo);
  const jaTemA191 = (await escalar("SELECT COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento')")) !== null;
  console.log(`  a base ${jaTemA191 ? "já tem a 191: os vínculos antigos entram com a marca que ela lhes daria" : "ainda sem a 191, como a produção de hoje"}`);
  const antigo = (a, b, por) => q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoPor${jaTemA191 ? ", PeloAutoatendimento" : ""})
    VALUES (@a, @b, @t, 0, @p${jaTemA191 ? ", @m" : ""})`, { a, b, t: tipo, p: por, m: por !== null && (por === a || por === b) ? 1 : 0 });
  await antigo(ID.lidia, ID.debora, ID.lidia);          // o autoatendimento antigo: a Lídia se ligou sozinha a alguém de outra congregação
  await antigo(ID.pedro, ID.lidia, ID.secretaria2);     // a secretaria ligou, antes da 191
  await antigo(ID.sara, ID.lidia, null);                // sem o registro de quem ligou (os muito antigos): vale como da secretaria

  const sec = L.LIDER(ID.secretaria, ["pessoas"], [NOME_A]);
  const sec2 = L.LIDER(ID.secretaria2, ["pessoas"], [NOME_A]);
  const meus = (id) => chamarRota("MeusVinculosFamiliares/index.js", { metodo: "GET", token: L.sessao(id, { via: "MEMBRO" }), binding: { matricula: String(id) } });
  const nomes = (r) => (Array.isArray(r.body) ? r.body : []).map((v) => v.outraPessoaNome).sort();
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  console.log("== 1. a migração 191, duas vezes (dois deploys) ==");
  let erro = null;
  try { await aplicar(191); await aplicar(191); } catch (e) { erro = e.message; }
  ok(erro === null, "a 191 roda duas vezes sem erro", erro);
  await aplicar(232);   // o grau dos vínculos (#245): a lista de hoje lê a coluna
  const col = (await q(`SELECT c.is_nullable AS nulo, t.name AS tipo, d.definition AS padrao, d.name AS restricao FROM sys.columns c
    JOIN sys.types t ON t.user_type_id = c.user_type_id LEFT JOIN sys.default_constraints d ON d.object_id = c.default_object_id
    WHERE c.object_id = OBJECT_ID(N'dbo.VinculosFamiliares') AND c.name = N'PeloAutoatendimento'`))[0];
  ok(!!col && col.tipo === "bit" && (col.nulo === false || col.nulo === 0) && /\(\(?0\)?\)/.test(col.padrao) && col.restricao === "DF_VinculosFamiliares_PeloAutoatendimento",
    "a coluna PeloAutoatendimento: bit, NOT NULL, padrão 0, com o nome da restrição", col);
  ok((await marca(ID.lidia, ID.debora)) === 1, "o vínculo do autoatendimento antigo ganhou a marca");
  ok((await marca(ID.pedro, ID.lidia)) === 0 && (await marca(ID.sara, ID.lidia)) === 0, "o antigo da secretaria e o sem registro de quem ligou ficaram sem a marca");

  console.log("== 2. a secretária liga a PRÓPRIA ficha à irmã, pela tela da secretaria ==");
  const ligou = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "POST", token: sec, corpo: { membroId: ID.secretaria, membroParenteId: ID.irma, tipoVinculoId: tipo } });
  ok(ligou.status === 201 && ligou.body && ligou.body.sucesso === true, "gravado: 201", resumo(ligou));
  ok((await escalar("SELECT CriadoPor FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a: ID.secretaria, b: ID.irma })) === ID.secretaria
    && (await marca(ID.secretaria, ID.irma)) === 0, "quem ligou é ela mesma (uma das pontas), e o vínculo nasce sem a marca");
  const daSecretaria = await meus(ID.secretaria);
  ok(daSecretaria.status === 200 && igual(nomes(daSecretaria), ["Raquel Irmã E2E144"]), "a secretária vê a irmã no \"Meus vínculos\"", resumo(daSecretaria));
  const daIrma = await meus(ID.irma);
  ok(daIrma.status === 200 && igual(nomes(daIrma), ["Joana Secretária E2E144"]), "a irmã vê a secretária no \"Meus vínculos\"", resumo(daIrma));

  console.log("== 3. o controle: o vínculo que OUTRA secretária liga continua aparecendo ==");
  const ligou2 = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "POST", token: sec2, corpo: { membroId: ID.pedro, membroParenteId: ID.irma, tipoVinculoId: tipo } });
  ok(ligou2.status === 201 && ligou2.body && ligou2.body.sucesso === true, "a outra secretária liga o Pedro à Raquel: 201", resumo(ligou2));
  const doPedro = await meus(ID.pedro);
  ok(doPedro.status === 200 && igual(nomes(doPedro), ["Lídia Antiga E2E144", "Raquel Irmã E2E144"]), "o Pedro vê a Raquel (e a Lídia, do vínculo antigo da secretaria)", resumo(doPedro));
  const daIrma2 = await meus(ID.irma);
  ok(daIrma2.status === 200 && igual(nomes(daIrma2), ["Joana Secretária E2E144", "Pedro Sobrinho E2E144"]), "a Raquel vê as duas: a irmã e o Pedro", resumo(daIrma2));

  console.log("== 4. os vínculos de antes da 191 ==");
  const daLidia = await meus(ID.lidia);
  ok(daLidia.status === 200 && igual(nomes(daLidia), ["Pedro Sobrinho E2E144", "Sara Sem Registro E2E144"]), "a Lídia vê o da secretaria e o sem registro", resumo(daLidia));
  ok(!JSON.stringify(daLidia.body).includes("Débora") && !JSON.stringify(daLidia.body).includes(String(ID.debora)),
    "o nome e a matrícula de quem ela ligou sozinha (outra congregação) não aparecem", resumo(daLidia));
  const daDebora = await meus(ID.debora);
  ok(daDebora.status === 200 && igual(nomes(daDebora), []), "a outra ponta do autoatendimento antigo também não o vê", resumo(daDebora));

  console.log("== 5. a 191 no deploy seguinte não esconde de novo ==");
  erro = null;
  try { await aplicar(191); } catch (e) { erro = e.message; }
  ok(erro === null, "a 191 pela terceira vez, sem erro", erro);
  ok((await marca(ID.secretaria, ID.irma)) === 0, "o vínculo da secretária com a irmã continua sem a marca");
  ok(igual(nomes(await meus(ID.secretaria)), ["Raquel Irmã E2E144"]) && igual(nomes(await meus(ID.irma)), ["Joana Secretária E2E144", "Pedro Sobrinho E2E144"]),
    "as duas continuam vendo o vínculo");
  ok(igual(nomes(await meus(ID.lidia)), ["Pedro Sobrinho E2E144", "Sara Sem Registro E2E144"]), "o antigo do autoatendimento continua fora");

  console.log("== 6. a lista da secretaria vê todos; o antigo desligado e ligado de novo pela secretaria aparece ==");
  const listaSec = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "GET", token: sec, query: { membroId: String(ID.lidia) } });
  ok(listaSec.status === 200 && (listaSec.body || []).length === 3 && JSON.stringify(listaSec.body).includes("Débora"),
    "a secretaria vê os 3 vínculos da Lídia, o do autoatendimento antigo também", resumo(listaSec));
  const vAntigo = await escalar("SELECT VinculoId FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a: ID.lidia, b: ID.debora });
  const desligou = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "DELETE", token: sec, binding: { id: String(vAntigo) } });
  ok(desligou.status === 200 && desligou.body && desligou.body.sucesso === true, "a secretaria desliga o antigo", resumo(desligou));
  const religou = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "POST", token: sec, corpo: { membroId: ID.lidia, membroParenteId: ID.debora, tipoVinculoId: tipo } });
  ok(religou.status === 201 && (await marca(ID.lidia, ID.debora)) === 0, "e liga de novo: 201, sem a marca", resumo(religou));
  ok(igual(nomes(await meus(ID.lidia)), ["Débora de Fora E2E144", "Pedro Sobrinho E2E144", "Sara Sem Registro E2E144"]), "agora a Lídia vê a Débora (a secretaria ligou)");
  ok(!!congB, "(a congregação de fora existe no cenário)");
}

principal().then(() => fim("e2e-144 (o vínculo que a secretária liga na própria família aparece nas duas pontas)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
