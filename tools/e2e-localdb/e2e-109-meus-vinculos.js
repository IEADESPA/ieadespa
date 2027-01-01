// e2e-109-meus-vinculos.js — "SÓ A SECRETARIA LIGA" (M-1 da #90, decisão do responsável de 09/12/2026; ramo membros-ajustes-0912) contra o SQL Server de
// verdade. Base cenario-prod-membros, sem a 191 ou já com ela (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-109-meus-vinculos.js`); monta o
// próprio cenário e aplica a 191 depois dos vínculos antigos, como o deploy da #144 (na base que já a tem, os vínculos antigos entram com a marca que a
// 191 lhes daria, e a 191 não age de novo). Só dados de mentira. Cobre:
//   1. a secretaria da congregação liga a ficha do membro à de um parente (GestaoVinculosFamiliares), como sempre;
//   2. a lista do membro (MeusVinculosFamiliares, a da tela antiga "Meus vínculos" e a da Minha vida) só traz o parente que a secretaria ligou: o que ele
//      mesmo ligou antes (o autoatendimento antigo, CriadoPor = a própria ficha, marcado pela 191) e o que outro membro ligou a ele não mostram o nome;
//   3. o membro não liga nem desliga: 403 com a mesma resposta, nada muda no banco; a matrícula de outra pessoa continua com o 403 do titular, igual para
//      quem existe e quem não existe; sem sessão, 401;
//   4. a secretaria continua vendo e desligando todos os vínculos da pessoa (inclusive os antigos do autoatendimento).
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, API } = L;
const { chamarRota } = require("./lib-afm");
const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const aplicar = async (n) => {
  const texto = fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8");
  for (const lote of texto.split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
};

const BASE_ID = 3109000;
const ID = { membro: BASE_ID + 1, parente: BASE_ID + 2, outraCong: BASE_ID + 3, outroMembro: BASE_ID + 4, secretaria: BASE_ID + 5 };
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 180)}`;
const contar = () => escalar("SELECT COUNT(*) FROM VinculosFamiliares WHERE @a IN (MembroId, MembroParenteId)", { a: ID.membro });

async function principal() {
  await obterPool();
  console.log("== o cenário: duas congregações, o membro, o parente, alguém de outra congregação e a secretaria ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Vínculos E2E109'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const NOME_A = "Congregação Vínculos E2E109", NOME_B = "Outra Congregação Vínculos E2E109";
  const congA = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_A, a: area }))[0].id;
  const congB = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_B, a: area }))[0].id;
  const pessoa = (id, nome, cong) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1988-06-17', '2012-09-09', 'F')`, { id, n: nome, c: cong });
  await pessoa(ID.membro, "Lídia Fontes E2E109", congA);
  await pessoa(ID.parente, "Raquel Fontes E2E109", congA);
  await pessoa(ID.outraCong, "Débora Quintal E2E109", congB);
  await pessoa(ID.outroMembro, "Noemi Barreto E2E109", congA);
  await pessoa(ID.secretaria, "Joana Secretária E2E109", congA);
  const tipo = await escalar("SELECT TOP 1 TipoVinculoId FROM TiposVinculoFamiliar ORDER BY TipoVinculoId");
  ok(!!tipo, "há um tipo de vínculo no catálogo", tipo);
  // os vínculos de antes da decisão: o membro se ligou sozinho a alguém de outra congregação (CriadoPor = ele) e outro membro se ligou a ele (CriadoPor = o outro)
  const jaTemA191 = (await escalar("SELECT COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento')")) !== null;
  console.log(`  a base ${jaTemA191 ? "já tem a 191: os vínculos antigos entram com a marca que ela lhes daria" : "ainda sem a 191, como a produção de antes da #144"}`);
  const vinculoAntigo = (a, b) => q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoPor${jaTemA191 ? ", PeloAutoatendimento" : ""})
    VALUES (@a, @b, @t, 0, @a${jaTemA191 ? ", 1" : ""})`, { a, b, t: tipo });
  await vinculoAntigo(ID.membro, ID.outraCong);
  await vinculoAntigo(ID.outroMembro, ID.membro);
  // o deploy da #144: a 191 marca os dois como do autoatendimento antigo (desde ela, a lista do membro esconde pela marca, não por quem ligou)
  await aplicar(191);
  await aplicar(232);   // o grau dos vínculos (#245): a lista de hoje lê a coluna
  ok(Number(await escalar("SELECT COUNT(*) FROM VinculosFamiliares WHERE MembroId IN (@a, @b) AND CriadoPor = MembroId AND PeloAutoatendimento = 1", { a: ID.membro, b: ID.outroMembro })) === 2,
    "depois da 191, os dois vínculos do autoatendimento antigo estão marcados");

  const sec = L.LIDER(ID.secretaria, ["pessoas"], [NOME_A]);
  const membro = L.sessao(ID.membro, { via: "MEMBRO" });
  const meus = (opcoes) => chamarRota("MeusVinculosFamiliares/index.js", opcoes);

  console.log("== 1. a secretaria liga, como sempre ==");
  const ligou = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "POST", token: sec, corpo: { membroId: ID.membro, membroParenteId: ID.parente, tipoVinculoId: tipo } });
  const vinculoSec = await escalar("SELECT VinculoId FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a: ID.membro, b: ID.parente });
  ok(ligou.status === 201 && ligou.body && ligou.body.sucesso === true && !!vinculoSec, "a secretaria da congregação liga o membro ao parente", resumo(ligou));

  console.log("== 2. a lista do membro só traz o parente que a secretaria ligou ==");
  const lista = await meus({ metodo: "GET", token: membro, binding: { matricula: String(ID.membro) } });
  const nomes = (lista.body || []).map((v) => v.outraPessoaNome);
  ok(lista.status === 200 && nomes.length === 1 && nomes[0] === "Raquel Fontes E2E109", "o membro vê só a Raquel (ligada pela secretaria)", resumo(lista));
  ok(!JSON.stringify(lista.body).includes("Débora") && !JSON.stringify(lista.body).includes("Noemi") && !JSON.stringify(lista.body).includes(String(ID.outraCong)),
    "o nome e a matrícula de quem ele mesmo ligou (outra congregação) e de quem se ligou a ele não aparecem", resumo(lista));

  console.log("== 3. o membro não liga nem desliga ==");
  const antes = await contar();
  const ligar = await meus({ metodo: "POST", token: membro, binding: { matricula: String(ID.membro) }, corpo: { membroParenteId: ID.outraCong, tipoVinculoId: tipo, responsavelLegal: true } });
  const ligarOutro = await meus({ metodo: "POST", token: membro, binding: { matricula: String(ID.membro) }, corpo: { membroParenteId: 99999991, tipoVinculoId: tipo } });
  ok(ligar.status === 403 && ligar.body && ligar.body.sucesso === false && /secretaria/.test(ligar.body.mensagem) && JSON.stringify(ligar.body) === JSON.stringify(ligarOutro.body),
    "ligar a própria ficha a alguém: 403, a mesma resposta para quem existe e quem não existe", `${resumo(ligar)} × ${resumo(ligarOutro)}`);
  const desligar = await meus({ metodo: "DELETE", token: membro, binding: { matricula: String(ID.membro), id: String(vinculoSec) } });
  ok(desligar.status === 403 && JSON.stringify(desligar.body) === JSON.stringify(ligar.body), "desligar o vínculo que a secretaria ligou: 403, a mesma resposta", resumo(desligar));
  ok((await contar()) === antes && (await escalar("SELECT COUNT(*) FROM VinculosFamiliares WHERE VinculoId = @v", { v: vinculoSec })) === 1, "nada muda no banco", { antes, depois: await contar() });
  for (const [rotulo, metodo, binding] of [["ler", "GET", {}], ["ligar", "POST", {}], ["desligar", "DELETE", { id: String(vinculoSec) }]]) {
    const deOutro = await meus({ metodo, token: membro, binding: { matricula: String(ID.parente), ...binding }, corpo: { membroParenteId: ID.membro, tipoVinculoId: tipo } });
    const deNinguem = await meus({ metodo, token: membro, binding: { matricula: "99999992", ...binding }, corpo: { membroParenteId: ID.membro, tipoVinculoId: tipo } });
    ok(deOutro.status === 403 && JSON.stringify(deOutro.body) === JSON.stringify(deNinguem.body), `${rotulo} pela matrícula de outra pessoa: o 403 do titular, igual para quem existe e quem não existe`,
      `${resumo(deOutro)} × ${resumo(deNinguem)}`);
    const semSessao = await meus({ metodo, binding: { matricula: String(ID.membro), ...binding } });
    ok(semSessao.status === 401, `${rotulo} sem sessão: 401`, resumo(semSessao));
  }

  console.log("== 4. a secretaria continua vendo e desligando todos ==");
  const daSec = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "GET", token: sec, query: { membroId: String(ID.membro) } });
  ok(daSec.status === 200 && (daSec.body || []).length === 3, "a secretaria vê os 3 vínculos do membro (o dela e os 2 antigos)", resumo(daSec));
  const antigo = await escalar("SELECT VinculoId FROM VinculosFamiliares WHERE MembroId = @a AND MembroParenteId = @b", { a: ID.membro, b: ID.outraCong });
  const desligou = await chamarRota("GestaoVinculosFamiliares/index.js", { metodo: "DELETE", token: sec, binding: { id: String(antigo) } });
  ok(desligou.status === 200 && desligou.body && desligou.body.sucesso === true && (await escalar("SELECT COUNT(*) FROM VinculosFamiliares WHERE VinculoId = @v", { v: antigo })) === 0,
    "a secretaria desliga o vínculo antigo que o membro tinha feito sozinho", resumo(desligou));
  ok(!!congB, "(a congregação de fora existe no cenário)");
}

principal().then(() => fim("e2e-109 (só a secretaria liga os parentes, M-1 da #90)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
