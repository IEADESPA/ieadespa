// e2e-227-batismo-meses.js — a Geral escolhe os meses do batismo (#247, decisão do responsável de 22/12/2026), contra o SQL Server de verdade e pelas
// rotas de verdade (meses-batismo e turmas-batismo). Base: cenario-prod (`BASE=cenario-prod bash rodar.sh roteiro e2e-227-batismo-meses.js`). Só dados de
// mentira. Cobre: a migração 227 duas vezes, e uma 3ª que não desfaz a escolha da Geral; até ela mudar, maio e outubro; quem muda e quem não muda; o
// batismo já marcado que fica como estava, com o aviso; a Auditoria; o lixo.
process.env.AUTH_SECRET = "segredo-do-roteiro-batismo-meses-227-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, um, escalar, GERAL, LIDER, PIN, LIXO, obterPool, aplicarMigracao } = L;
const { chamarRota } = require("./lib-afm");

const meses = (metodo, token, corpo) => chamarRota("GestaoMesesBatismo/index.js", { metodo, token, corpo });
const turma = (token, dataBatismo) => chamarRota("GestaoTurmasBatismo/index.js", { metodo: "POST", token, corpo: { dataBatismo, local: "Templo Sede E2E 227", tipoLocal: "TEMPLO" } });
const gravados = () => escalar("SELECT Meses FROM BatismoParametros");
const trilha = () => q("SELECT Acao, UsuarioId, DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'BatismoParametros' ORDER BY AuditId");
const falha = async (texto) => { try { await q(texto); return null; } catch (e) { return e.message; } };

(async () => {
  await obterPool();
  const geral = await escalar("SELECT TOP 1 MembroId FROM MembroReferencia ORDER BY MembroId");
  const SEC = GERAL(geral, ["consagracoes"]);
  const congregacao = await escalar("SELECT TOP 1 Nome FROM Congregacoes ORDER BY CongregacaoId");
  const LOCAL = LIDER(geral, ["consagracoes"], [congregacao]);

  console.log("== a migração 227 ==");
  await aplicarMigracao(227); await aplicarMigracao(227);
  ok((await q("SELECT Meses FROM BatismoParametros")).length === 1 && (await gravados()) === "5,10", "duas vezes sem erro: uma linha só, maio e outubro", await gravados());
  for (const [texto, o_que] of [["INSERT INTO BatismoParametros (ParametroId, Meses) VALUES (2, '5')", "uma segunda linha"], ["UPDATE BatismoParametros SET Meses = ''", "vazio"],
    ...["maio", ",", "0", "13", "13,99", "5,", ",5", "5,,10", "5 ,10", " ", "1,2,0"].map((m) => [`UPDATE BatismoParametros SET Meses = '${m}'`, `"${m}"`])]) ok(/CHECK/.test(await falha(texto) || ""), `o banco recusa ${o_que}`);

  ok((await falha("UPDATE BatismoParametros SET Meses = '1,2,3,4,5,6,7,8,9,10,11,12'")) === null && (await falha("UPDATE BatismoParametros SET Meses = '12'")) === null
    && (await falha("UPDATE BatismoParametros SET Meses = '5,10'")) === null, "e aceita os doze, um só e dois");

  console.log("== até a Geral mudar: maio e outubro ==");
  let r = await meses("GET", SEC);
  ok(r.status === 200 && r.body.texto === "maio e outubro" && r.body.foraDosMeses.length === 0, "a Geral lê maio e outubro", r.body);
  r = await turma(SEC, "2027-05-09");
  ok(r.status === 201, "a turma de maio é criada", r.body);
  const deMaio = r.body.turmaId;
  r = await turma(SEC, "2027-07-11");
  ok(r.status === 400 && /maio e outubro/.test(r.body.mensagem), "julho é recusado, com os meses que valem", r.body);

  console.log("== quem não muda ==");
  for (const [quem, token, status] of [["a congregação", LOCAL, 403], ["o papel Global preso a uma congregação", L.sessao(geral, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: [congregacao], permissoes: ["consagracoes"] }), 403],
    ["o papel local com todas", L.sessao(geral, { via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: "TODAS", permissoes: ["consagracoes"] }), 403],
    ["a Geral sem a permissão", GERAL(geral, ["pessoas"]), 403], ["o membro com PIN", PIN(geral), 403], ["sem sessão", undefined, 401]]) {
    r = await meses("PUT", token, { meses: [3] });
    ok(r.status === status, `${quem}: ${status}`, r);
  }
  r = await meses("GET", LOCAL);
  ok(r.status === 200 && r.body.texto === "maio e outubro" && !("foraDosMeses" in r.body), "a congregação só lê, sem a lista das turmas da igreja", r.body);
  const erros = [];
  for (const lixo of [...LIXO, ["5"], [0], [13], [5, 5.5], [[5]], Array(50).fill(5)]) {
    if (JSON.stringify(lixo) === "[1]") continue;   // janeiro: é uma escolha válida
    r = await meses("PUT", SEC, { meses: lixo });
    if (r.status !== 400) erros.push([lixo, r.status]);
  }
  ok(!erros.length, "todo lixo dá 400", erros);
  ok((await gravados()) === "5,10" && !(await trilha()).length, "e nada mudou no banco nem na Auditoria");

  console.log("== a Geral muda ==");
  const antes = await um("SELECT * FROM TurmasBatismo WHERE TurmaId = @t", { t: deMaio });
  r = await meses("PUT", SEC, { meses: [11, 3, 7, 7] });
  ok(r.status === 200 && r.body.texto === "março, julho e novembro" && (await gravados()) === "3,7,11", "março, julho e novembro", r.body);
  ok(r.body.foraDosMeses.some((t) => t.dataBatismo === "2027-05-09" && t.local === "Templo Sede E2E 227"), "avisa do batismo já marcado em maio", r.body.foraDosMeses);
  await q("INSERT INTO TurmasBatismo (DataBatismo, Local, TipoLocal, AutorizacaoMesa, Status) VALUES ('2020-05-10', N'Turma velha E2E 227', 'TEMPLO', 0, 'ABERTA')");
  ok(!(await meses("GET", SEC)).body.foraDosMeses.some((t) => t.local === "Turma velha E2E 227"), "a turma aberta de data que já passou não entra no aviso");
  ok(JSON.stringify(await um("SELECT * FROM TurmasBatismo WHERE TurmaId = @t", { t: deMaio })) === JSON.stringify(antes), "e a turma de maio fica igual, na data e na situação");
  ok((await turma(SEC, "2027-07-11")).status === 201 && (await turma(SEC, "2027-10-10")).status === 400, "julho passa a valer; outubro não vale mais");
  const t1 = await trilha();
  ok(t1.length === 1 && t1[0].UsuarioId === geral && t1[0].DadosAntes === '{"meses":[5,10]}' && t1[0].DadosDepois === '{"meses":[3,7,11]}', "na Auditoria: quem, de quais meses e para quais", t1);
  await meses("PUT", SEC, { meses: [3, 7, 11] });
  ok((await trilha()).length === 1, "gravar os mesmos meses não enche a Auditoria");
  await aplicarMigracao(227);
  ok((await gravados()) === "3,7,11", "o próximo deploy (a 227 de novo) não desfaz a escolha da Geral", await gravados());
  await chamarRota("GestaoTurmasBatismo/index.js", { metodo: "PUT", binding: { id: String(deMaio) }, token: SEC, corpo: { acao: "CANCELAR" } });
  ok(!(await meses("GET", SEC)).body.foraDosMeses.some((t) => t.dataBatismo === "2027-05-09"), "a turma de maio cancelada sai do aviso");

  fim("e2e-227 (os meses do batismo)");
})().catch((e) => { console.error("ERRO:", e); process.exit(1); });
