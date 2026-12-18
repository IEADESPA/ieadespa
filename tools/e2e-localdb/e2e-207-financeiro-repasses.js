// e2e-207-financeiro-repasses.js — FASE 10, Financeiro (módulo 2), parte 5: O REPASSE E O RECIBO DO REPASSE (tela r27-repasse, opção 1), contra o
// SQL Server de verdade. Base: cenario-200 (a 200 a 207 aplicadas duas vezes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-207-financeiro-repasses.js
// Cobre:
// - a migração 207: a tabela, os CHECKs (a conta do lançado, o aceito, o fechamento), os índices únicos (um esperando, um último, o recibo), a chave
//   composta da folha lançada (a mesma congregação e o mesmo mês) e a 207 rodada de novo sobre dados;
// - mandar (a congregação e a Geral por ela): o mês (o anterior enquanto aberto), o período que continua de onde parou, a soma das folhas que ainda
//   não foram, a espécie que vai (até o que ela tem), o último que manda o relatório (o mês não recebe mais lançamento), a trava do dízimo por Pix,
//   um só esperando;
// - aceitar (só a Geral): a espécie contada, o recibo do ano e o código do QR, o último que fecha o relatório (sai só a parte da Geral, 60% do
//   líquido), o saldo na Geral e a espécie com ela; o recibo, com o QR, para quem está no escopo;
// - a área acompanha; a folha que já foi num repasse não se corrige por aqui;
// - a bateria de segurança: cada nível, outra congregação, o "403/404 igual", lixo em cada campo e as corridas (dois mandar, dois aceitar).
// O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o mês de agora é março; o anterior, fevereiro), e a virada
// se prova em 15/12/2026. Com o relógio de verdade, em janeiro de 2027 o anterior seria dezembro de 2026, que a virada recusa.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const H = require(path.join(API, "FinRepasses/index.js"));
const HD = require(path.join(API, "FinDizimoDigital/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const semFinanceiro = LIDER(TESOUREIRA_LOCAL, ["pessoas"], ["Vila Nova E2E"]);
const ANA = 7900201, BRUNO = 7900202;

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), ultimoAnterior = R.ultimoDia(anterior), ano = Number(hoje.slice(0, 4));
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

const TABELAS = ["FinRepasses", "FinLancamentos", "FinRelatoriosMes", "AuditLog"];
async function retratoFin() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|UNIQUE|conflicted|duplicate/i.test(String(e.message)); }
}
const salvar = (token, congregacaoId, dia, linhas) => POST(HL, "salvar", token, { congregacaoId, dia, linhas });
const linha = (folha, tipo, forma, valor, membroId, extra = {}) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}), ...extra });
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const mandar = (token, corpo) => POST(H, "mandar", token, corpo);
const aceitar = (token, corpo) => POST(H, "aceitar", token, corpo);
const repasseDo = (id) => um(`SELECT * FROM FinRepasses WHERE RepasseId = ${Number(id)}`);
const cent = (v) => Math.round(Number(v) * 100);

const { spawn } = require("child_process");
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const TOK_LOCAL = { tipo: "LIDER", membroId: TESOUREIRA_LOCAL, permissoes: ["financeiro"], escopo: ["Central E2E"] };
const TOK_GERAL = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };

(async () => {
  console.log(`== hoje (Belém): ${hoje}; o mês de agora: ${R.nomeDoMes(agora)}; o anterior: ${R.nomeDoMes(anterior)} ==`);
  // o I3 do portão da #159: o código de hoje lê as tabelas da 207 à 218 (o saldo, o retrato do mês reaberto); o deploy roda todas as migrações
  // antes do código, então o roteiro também
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219]) await aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137)

  console.log("== a migração 207 ==");
  ok(!!(await escalar(`SELECT OBJECT_ID(N'dbo.FinRepasses', N'U')`)) && (await escalar(`SELECT COL_LENGTH(N'dbo.FinLancamentos', N'RepasseId')`)) !== null,
    "a tabela FinRepasses e a coluna FinLancamentos.RepasseId existem");
  const semIndice = await q(`
    SELECT OBJECT_NAME(fk.parent_object_id) AS Tabela, c.name AS Coluna
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id AND fkc.constraint_column_id = 1
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    WHERE (OBJECT_NAME(fk.parent_object_id) = 'FinRepasses' AND c.name NOT IN ('MandadoPor', 'AceitoPor') OR fk.name = 'FK_FinLancamentos_Repasse')
      AND NOT EXISTS (SELECT 1 FROM sys.index_columns ic WHERE ic.object_id = fkc.parent_object_id AND ic.column_id = fkc.parent_column_id AND ic.key_ordinal = 1)`);
  ok(semIndice.length === 0, "toda chave estrangeira da 207 começa um índice (menos quem mandou e quem aceitou)", semIndice);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN ('UX_FinRepasses_Esperando', 'UX_FinRepasses_Ultimo', 'UX_FinRepasses_Recibo', 'UX_FinRepasses_Codigo') AND is_unique = 1 AND has_filter = 1`)) === 4,
    "os 4 índices únicos filtrados (um esperando, um último, o recibo, o código)");

  console.log("== o cenário: o lote, as entregas e o mês anterior lançado ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: diaAnt("02") })).status === 200, "o 1.401 entregue a Vila Nova");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { nome: "Rute Santos" }, data: diaAnt("02") })).status === 200, "o 1.402 entregue à Central");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Repasse', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Repasse', ${VILA_NOVA}, 'ATIVO')`);
  // o F1 do portão de 10/12/2026: o LocalDB do roteiro é a PRODUÇÃO, onde nada de 2026 entra, nem em dezembro: nem o lançamento nem o repasse (o
  // repasse vazio fecharia o relatório de 2026). O relógio vai a dezembro de 2026 só para esta prova e volta a março de 2027, onde o roteiro segue na
  // produção (a issue #152)
  const AMB = require(path.join(API, "shared/ambiente.js"));
  ok((await AMB.ehHomologacao(await require(path.join(API, "shared/db.js")).getPool())) === false, "o LocalDB do roteiro é a produção (o nome do banco não tem \"homolog\")");
  await RELOGIO.em(RELOGIO.ANTES_DA_VIRADA, async () => {
    const antesVirada = await retratoFin();
    r = await salvar(local, VILA_NOVA, `${R.mesAnterior(R.mesDe(hojeBr())).slice(0, 8)}05`, [linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA)]);
    ok(r.status === 422 && r.body.mensagem === "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027.", "na produção, o lançamento de 2026 não vale: 422", r.body);
    const MANDE = "O que é de 2026 já está no saldo de abertura: mande o repasse a partir de 01/01/2027.";
    r = await mandar(local, { vaiLevar: "0,00", ultimo: true });
    ok(r.status === 422 && r.body.mensagem === MANDE, "na produção, o repasse de hoje (o relatório vazio) não vale: 422", r.body);
    r = await mandar(geral, { congregacaoId: CENTRAL, vaiLevar: "0,00", ultimo: true });
    ok(r.status === 422 && r.body.mensagem === MANDE, "nem pela Geral: 422", r.body);
    ok((await retratoFin()) === antesVirada, "na produção, nada gravado");
  });
  r = await salvar(local, VILA_NOVA, diaAnt("05"), [
    linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA, { voluntaria: "20,00" }), linha(70052, "DIZIMO", "PIX", "50,00", BRUNO), linha(70053, "OFERTA_CULTO", "ESPECIE", "30,00")]);
  ok(r.status === 200, `Vila Nova lançou 3 folhas em ${diaAnt("05")}`, r.body);

  console.log("== os CHECKs da 207 ==");
  const ins = (extra) => `INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, MandadoPor${extra[0]})
    VALUES (${VILA_NOVA}, '${anterior}', 9, '${diaAnt("01")}', '${diaAnt("02")}', ${extra[1]})`;
  ok(await recusaNoBanco(ins(["", `10, 0, 0, 5, 1, 4, 0, 0, 0, ${TESOUREIRA_LOCAL}`])), "o lançado que não soma o Pix e a espécie é recusado");
  ok(await recusaNoBanco(ins(["", `10, 0, 0, 5, 1, 5, 1, 0, 0, ${TESOUREIRA_LOCAL}`])), "folhas sem a primeira e a última é recusado");
  ok(await recusaNoBanco(ins([", Situacao", `0, 0, 0, 0, 0, 0, 0, 0, 0, ${TESOUREIRA_LOCAL}, N'ACEITO'`])), "o aceito sem o recibo é recusado");
  ok(await recusaNoBanco(ins([", Arrecadado", `0, 0, 0, 0, 0, 0, 0, 0, 1, ${TESOUREIRA_LOCAL}, 0`])), "o fechamento num repasse ainda esperando é recusado");
  ok(await recusaNoBanco(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, MandadoPor)
    VALUES (${VILA_NOVA}, '${anterior}', 9, '${diaAnt("01")}', '${hoje}', 0, 0, 0, 0, 0, 0, 0, 0, 0, ${TESOUREIRA_LOCAL})`), "o período fora do mês é recusado");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRepasses`)) === 0, "nada ficou gravado");

  console.log("== a congregação vê o próximo repasse ==");
  r = await GET(H, "", local, {});
  let p = r.body.proximo;
  ok(r.status === 200 && r.body.congregacao.nome === "Vila Nova E2E" && r.body.mes === anterior && r.body.podeMandar === true && r.body.podeReceber === false
    && r.body.esperando === null && r.body.repasses.length === 0, `o repasse é de ${R.nomeDoMes(anterior)} (o anterior, aberto)`, r.body);
  ok(p && p.numero === 1 && p.de === anterior && p.ate === ultimoAnterior && p.dizimos === 15000 && p.ofertaCulto === 3000 && p.ofertaVoluntaria === 2000
    && p.lancado === 20000 && p.pix === 5000 && p.nPix === 1 && p.especie === 15000 && p.nFolhas === 3 && p.primeiraFolha === 70051 && p.ultimaFolha === 70053
    && JSON.stringify(p.seUltimo) === JSON.stringify({ arrecadado: 20000, despesas: 0, liquido: 20000, parteGeral: 12000, provisorio: true }),
    "o 1º: do dia 1 ao fim do mês, com a soma das 3 folhas (a voluntária junto do dízimo conta como voluntária)", p);
  ok(r.body.comEla === 15000 && r.body.naGeral === 5000, "com ela R$ 150,00 em espécie; na Geral o Pix de R$ 50,00", { comEla: r.body.comEla, naGeral: r.body.naGeral });
  r = await GET(H, "", geral, {});
  ok(r.status === 200 && r.body.congregacao === null && r.body.podeReceber === true, "a Geral sem escolher: só o aviso de escolher");

  console.log("== mandar: as recusas ==");
  let antes = await retratoFin();
  r = await mandar(local, { vaiLevar: "150,01", ultimo: false });
  ok(r.status === 422 && r.body.mensagem === "Em espécie, Vila Nova E2E tem R$ 150,00 para levar: confira o valor.", "mais espécie do que ela tem: 422", r.body);
  ok((await mandar(local, { vaiLevar: "abc", ultimo: false })).body.mensagem === "Diga quanto vai levar em espécie (pode ser 0,00)."
    && (await mandar(local, { vaiLevar: "10,00" })).body.mensagem === "Diga se é o último repasse do mês.", "a espécie e o \"último\" pedidos");
  ok((await mandar(area, { congregacaoId: VILA_NOVA, vaiLevar: "1,00", ultimo: false })).status === 403 && (await mandar(semFinanceiro, { vaiLevar: "1,00", ultimo: false })).status === 403
    && (await mandar(null, { vaiLevar: "1,00", ultimo: false })).status === 401, "a área e quem não tem financeiro: 403; sem sessão: 401");
  const fora = await mandar(local, { congregacaoId: CENTRAL, vaiLevar: "1,00", ultimo: false }), naoExiste = await mandar(local, { congregacaoId: 999999, vaiLevar: "1,00", ultimo: false });
  ok(fora.status === 404 && igual(fora, naoExiste), "outra congregação e a que não existe: o mesmo 404", [fora, naoExiste]);
  await q(`INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm) VALUES (${ANA}, ${VILA_NOVA}, 10, '${hoje}T08:00:00')`);
  r = await mandar(local, { vaiLevar: "100,00", ultimo: false });
  ok(r.status === 422 && r.body.paraLigar === 1 && r.body.mensagem === "Há 1 dízimo por Pix para ligar: ligue cada um à folha do recibo de papel (ou exclua com o motivo) antes de mandar o repasse.",
    "a trava do r22: com Pix para ligar, não se manda", r.body);
  await q(`UPDATE FinDizimosDigitais SET Situacao = 'EXCLUIDO', Motivo = N'teste', ExcluidoPor = ${TESOUREIRA_LOCAL}, ExcluidoEm = SYSUTCDATETIME() WHERE MembroId = ${ANA}`);
  ok((await retratoFin()) === antes, "nenhuma recusa gravou nada");

  console.log("== mandar o 1º ==");
  r = await mandar(local, { vaiLevar: "100,00", ultimo: false, congregacaoId: VILA_NOVA, mes: agora, numero: 7, dizimos: "1,00" });
  ok(r.status === 200 && r.body.mensagem === `1º repasse de ${R.nomeDoMes(anterior)} mandado: a Tesouraria Geral confere e dá o recibo.` && r.body.id > 0, "mandado (200; o corpo não escolhe o mês, o número nem as somas)", r.body);
  const id1 = r.body.id;
  let x = await repasseDo(id1);
  ok(x.Situacao === "MANDADO" && x.Numero === 1 && R.mesDe(new Date(x.Mes).toISOString().slice(0, 10)) === anterior && cent(x.Dizimos) === 15000 && cent(x.Pix) === 5000
    && cent(x.Especie) === 15000 && cent(x.VaiLevar) === 10000 && x.Ultimo === false && x.MandadoPelaGeral === false && x.MandadoPor === TESOUREIRA_LOCAL, "gravado como no pedido da tela", x);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos WHERE RepasseId = ${id1}`)) === 3, "as 3 folhas guardam o repasse");
  r = await mandar(local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 409 && r.body.mensagem === "O repasse anterior ainda espera a Tesouraria Geral conferir: o próximo vai depois que ele for aceito.", "um só esperando: 409", r.body);

  console.log("== a área acompanha (o mês anterior, aberto) ==");
  r = await GET(H, "area", area, {});
  let vn = r.body.congregacoes && r.body.congregacoes.find((c) => c.nome === "Vila Nova E2E"), ce = r.body.congregacoes && r.body.congregacoes.find((c) => c.nome === "Central E2E");
  ok(r.status === 200 && r.body.mes === anterior && r.body.congregacoes.length === 2 && JSON.stringify(vn.situacao) === JSON.stringify({ texto: "esperando a Geral", tom: "ouro" })
    && vn.repasses === "1" && vn.recebidoNoMes === 0 && vn.comEla === 15000 && JSON.stringify(ce.situacao) === JSON.stringify({ texto: "atrasado", tom: "verm" }),
    "a área vê as 2 dela: Vila Nova esperando a Geral, a Central atrasada", r.body);
  // M4 (o portão de 03/12; LGPD, só o necessário): o nome e o valor de cada Pix vão só para quem recebe (a Geral)
  const pl1 = await GET(H, "", local, {}), pl2 = await GET(H, "", area, { congregacaoId: VILA_NOVA });
  ok(pl1.status === 200 && pl1.body.esperando && JSON.stringify(pl1.body.esperando.pixes) === "[]" && pl2.status === 200 && JSON.stringify(pl2.body.esperando.pixes) === "[]",
    "a congregação e a área veem o que espera, sem a lista dos Pix com nome e valor", { local: pl1.body.esperando && pl1.body.esperando.pixes, area: pl2.body.esperando && pl2.body.esperando.pixes });

  console.log("== a Geral recebe ==");
  r = await GET(H, "", geral, { congregacaoId: VILA_NOVA });
  const e = r.body.esperando;
  ok(r.status === 200 && e && e.id === id1 && e.numero === 1 && e.periodo === `01 a ${dm(ultimoAnterior)}` && e.pixes.length === 1 && e.pixes[0].folha === 70052
    && e.pixes[0].quem === "Bruno Teste Repasse" && e.pixes[0].valor === 5000 && e.fechamento === null && e.mandadoPor && e.vaiLevar === 10000,
    "a Geral vê o que espera: o período, o Pix (a folha e quem) e quanto vem em espécie", e);
  ok((await aceitar(local, { id: id1, entregue: "100,00" })).status === 403 && (await aceitar(area, { id: id1, entregue: "100,00" })).status === 403,
    "a congregação e a área não aceitam: 403");
  ok((await aceitar(geral, { id: 999999, entregue: "1,00" })).status === 404 && (await aceitar(geral, { id: "1", entregue: "1,00" })).status === 404, "o que não existe (e o id em texto): 404");
  r = await aceitar(geral, { id: id1, entregue: "150,01" });
  ok(r.status === 422 && r.body.mensagem === "Vila Nova E2E tem R$ 150,00 em espécie para entregar: confira o valor contado.", "contou mais do que ela tem: 422", r.body);
  r = await aceitar(geral, { id: id1, entregue: "100,00" });
  ok(r.status === 200 && r.body.recibo === `${ano}-0001` && r.body.mensagem === `Recibo ${ano}-0001: a espécie entrou no saldo de Vila Nova E2E na Geral, e saiu dele a parte da Geral deste repasse, R$ 120,00.`,
    "aceito: o recibo 0001 do ano; a parte da Geral do repasse (60% de R$ 200,00) sai do saldo (a decisão de 11/12/2026)", r.body);
  x = await repasseDo(id1);
  ok(x.Situacao === "ACEITO" && cent(x.Entregue) === 10000 && x.AceitoPor === TESOUREIRO_GERAL && x.ReciboAno === ano && x.ReciboNumero === 1 && /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(x.Codigo)
    && x.ParteGeral === null, "gravado: a espécie, quem, o recibo e o código; não é o último, o fechamento do mês fica para o último", x);
  r = await aceitar(geral, { id: id1, entregue: "100,00" });
  ok(r.status === 409 && r.body.mensagem === `Este repasse já foi aceito: recibo ${ano}-0001.`, "aceitar de novo: 409", r.body);

  console.log("== o recibo ==");
  r = await GET(H, "recibo", local, { id: id1 });
  ok(r.status === 200 && r.body.repasse.recibo === `${ano}-0001` && r.body.repasse.recebido === 15000 && r.body.codigo === x.Codigo && r.body.qr.lado > 21 && /^M\d+ \d+h/.test(r.body.qr.caminho)
    && r.body.url.endsWith(`/conferir-financeiro.html?c=${x.Codigo}`) && r.body.congregacao.nome === "Vila Nova E2E" && r.body.doMes.length === 1 && r.body.repasse.mandadoPor
    && r.body.repasse.aceitoPor, "a congregação vê o recibo: o recebido (Pix + espécie), o QR e o código", { ...r.body, qr: "…" });
  const outro = await GET(H, "recibo", central, { id: id1 }), nenhum = await GET(H, "recibo", central, { id: 999999 });
  ok(outro.status === 404 && igual(outro, nenhum), "outra congregação e o que não existe: o mesmo 404", [outro.status, nenhum.status]);
  ok((await GET(H, "recibo", area, { id: id1 })).status === 200 && (await GET(H, "recibo", geral, { id: id1 })).status === 200, "a área dela e a Geral veem o recibo");

  console.log("== I7: o Pix da folha que já foi num repasse não se desliga ==");
  const fx52 = await um(`SELECT TOP 1 b.BlocoId, lb.RegistroId AS SaidaId FROM FinBlocos b JOIN FinLivroBlocos lb ON lb.BlocoId = b.BlocoId AND lb.Tipo = 'SAIDA'
    WHERE 70052 BETWEEN b.PrimeiraFolha AND b.UltimaFolha`);
  const pix52 = Number(await escalar(`INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm, Situacao, Folha, BlocoId, SaidaId, LigadoPor, LigadoEm, LigadoPelaGeral)
    OUTPUT INSERTED.DizimoDigitalId VALUES (${BRUNO}, ${VILA_NOVA}, 50, '${diaAnt("10")}T08:00:00', 'LIGADO', 70052, ${fx52.BlocoId}, ${fx52.SaidaId}, ${TESOUREIRA_LOCAL}, SYSUTCDATETIME(), 0)`));
  r = await POST(HD, "desligar", local, { id: pix52, motivo: "teste" });
  ok(r.status === 422 && r.body.mensagem === "A folha 70.052 já foi num repasse à Tesouraria Geral: o Pix não se desliga mais dela."
    && (await escalar(`SELECT Situacao FROM FinDizimosDigitais WHERE DizimoDigitalId = ${pix52}`)) === "LIGADO", "desligar o Pix da 70.052 (no recibo 0001): recusado", r.body);
  await q(`DELETE FROM FinDizimosDigitais WHERE DizimoDigitalId = ${pix52}`);

  console.log("== o 2º, o último do mês: o relatório fecha ==");
  r = await salvar(local, VILA_NOVA, diaAnt("25"), [linha(70054, "DIZIMO", "ESPECIE", "40,00", ANA)]);
  ok(r.status === 200, "Vila Nova lança a 70.054 depois do 1º repasse", r.body);
  r = await POST(HL, "corrigir", local, { folha: 70051, motivo: "valor errado", tipo: "DIZIMO", forma: "ESPECIE", valor: "90,00", voluntaria: "20,00", pessoa: { membroId: ANA } });
  ok(r.status === 422 && r.body.mensagem === "A folha 70.051 já foi num repasse à Tesouraria Geral: ela não se corrige mais por aqui.", "a folha que já foi num repasse não se corrige por aqui", r.body);
  r = await GET(H, "", local, {});
  p = r.body.proximo;
  ok(p && p.numero === 2 && p.de === ultimoAnterior && p.ate === ultimoAnterior && p.lancado === 4000 && p.especie === 4000 && p.nFolhas === 1 && r.body.comEla === 9000
    && r.body.repasses.length === 1 && r.body.repasses[0].recibo === `${ano}-0001`, "o 2º continua de onde parou, só com a 70.054; com ela R$ 90,00", { p, comEla: r.body.comEla });
  r = await mandar(geral, { congregacaoId: VILA_NOVA, vaiLevar: "90,00", ultimo: true });
  ok(r.status === 200 && r.body.mensagem === `2º repasse de ${R.nomeDoMes(anterior)} mandado: a Tesouraria Geral confere e dá o recibo.`, "a Geral manda por Vila Nova o último do mês", r.body);
  const id2 = r.body.id;
  ok((await repasseDo(id2)).MandadoPelaGeral === true && Number(await escalar(`SELECT COUNT(*) FROM FinRelatoriosMes WHERE CongregacaoId = ${VILA_NOVA} AND Mes = '${anterior}'`)) === 1,
    "fica que foi a Geral; o relatório do mês foi mandado junto");
  r = await salvar(local, VILA_NOVA, diaAnt("28"), [linha(70055, "DIZIMO", "ESPECIE", "5,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === `O relatório de ${R.nomeDoMes(anterior)} já foi mandado: lance em ${R.nomeDoMes(agora)}.`, "o mês do relatório mandado não recebe mais lançamento", r.body);
  r = await GET(H, "", geral, { congregacaoId: VILA_NOVA });
  ok(r.body.esperando && r.body.esperando.ultimo === true && JSON.stringify(r.body.esperando.fechamento) === JSON.stringify({ arrecadado: 24000, despesas: 0, liquido: 24000, parteGeral: 14400, provisorio: true })
    && r.body.esperando.reciboPrevisto === `${ano}-0002`
    && r.body.naGeral === 3000, "a Geral vê o 5º passo: arrecadado R$ 240,00, líquido R$ 240,00, a parte da Geral R$ 144,00; na Geral, Pix 50 + espécie 100 − 120 do 1º = R$ 30,00",
    { esperando: r.body.esperando, naGeral: r.body.naGeral });
  r = await aceitar(geral, { id: id2, entregue: "80,00" });
  ok(r.status === 200 && r.body.recibo === `${ano}-0002` && r.body.mensagem === `Recibo ${ano}-0002. O relatório de ${R.nomeDoMes(anterior)} fechou provisório: a parte da Geral do mês é R$ 144,00, sobre o arrecadado `
    + "inteiro, porque as despesas congregacionais ainda não entram no sistema (quando entrarem, este fechamento é refeito). Do saldo de Vila Nova E2E saiu agora a parte da "
    + "Geral deste repasse, R$ 24,00.",
    "aceito o último: o recibo 0002 e o relatório fechado, provisório (I5: as despesas congregacionais são da parte 8)", r.body);
  x = await repasseDo(id2);
  ok(cent(x.Arrecadado) === 24000 && cent(x.Despesas) === 0 && cent(x.Liquido) === 24000 && cent(x.ParteGeral) === 14400 && x.FechamentoProvisorio === true,
    "o fechamento gravado no último, marcado provisório (não fica para sempre: a parte 8 refaz)", x);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRepasses WHERE FechamentoProvisorio = 1 AND NOT (Ultimo = 1 AND Situacao = N'ACEITO')`)) === 0,
    "só o último aceito pode estar provisório");
  r = await GET(H, "recibo", geral, { id: id2 });
  ok(r.status === 200 && r.body.repasse.fechamento && r.body.repasse.fechamento.provisorio === true, "o recibo do último mostra o fechamento provisório",
    r.body.repasse && r.body.repasse.fechamento);
  // I6 (a decisão dele de 03/12): a mesma pessoa da Geral PODE lançar pela congregação, mandar e aceitar; a trilha guarda quem fez cada passo,
  // para o Conselho Fiscal conferir depois
  ok(r.body.repasse.mandadoPor === "Secretário Geral E2E" && r.body.repasse.pelaGeral === true && r.body.repasse.aceitoPor === "Secretário Geral E2E",
    "o recibo diz quem mandou (a Geral por Vila Nova) e quem aceitou", { mandadoPor: r.body.repasse.mandadoPor, aceitoPor: r.body.repasse.aceitoPor });
  const lanc54 = await um(`SELECT RegistradoPor, PelaGeral FROM FinLancamentos WHERE Folha = 70054`);
  const audPassos = await q(`SELECT Acao, UsuarioId FROM AuditLog WHERE (Tabela = 'FinRepasses' AND RegistroId = ${id2} AND Acao IN ('FIN_REPASSE_MANDADO', 'FIN_REPASSE_ACEITO'))
    OR (Acao = 'FIN_LANCAMENTO_SALVO' AND DadosDepois LIKE '%70054%') ORDER BY AuditId`);
  ok(lanc54.RegistradoPor === TESOUREIRA_LOCAL && lanc54.PelaGeral === false && x.MandadoPor === TESOUREIRO_GERAL && x.MandadoPelaGeral === true && x.AceitoPor === TESOUREIRO_GERAL
    && audPassos.map((a) => `${a.Acao}:${a.UsuarioId}`).join(" ") === `FIN_LANCAMENTO_SALVO:${TESOUREIRA_LOCAL} FIN_REPASSE_MANDADO:${TESOUREIRO_GERAL} FIN_REPASSE_ACEITO:${TESOUREIRO_GERAL}`,
    "a trilha: quem lançou (a congregação), quem mandou e quem aceitou (a Geral), no banco e na auditoria", { lanc54, audPassos });
  r = await GET(H, "", local, {});
  ok(r.body.naGeral === 8600 && r.body.comEla === 1000 && r.body.mes === agora && r.body.proximo && r.body.proximo.numero === 1 && r.body.proximo.nFolhas === 0
    && r.body.comoRepassa === "a cada 15 dias",
    "o saldo na Geral: Pix 50 + espécie 180 − 144 = R$ 86,00; com ela R$ 10,00; o próximo já é do mês de agora", { naGeral: r.body.naGeral, comEla: r.body.comEla, mes: r.body.mes });
  r = await mandar(local, { vaiLevar: "0,00", ultimo: false });
  ok(r.status === 422 && r.body.mensagem === `Nada lançado em ${R.nomeDoMes(agora)} desde o último repasse: lance as folhas antes de mandar.`, "sem folha nova e sem ser o último: 422", r.body);

  console.log("== a área acompanha (o mês de agora) ==");
  r = await GET(H, "area", area, {});
  vn = r.body.congregacoes.find((c) => c.nome === "Vila Nova E2E");
  ok(r.body.mes === agora && vn.comoRepassa === "a cada 15 dias" && vn.repasses === "0 de 2" && vn.situacao.texto === "nenhum repasse ainda" && vn.comEla === 1000,
    "com o anterior fechado, a área vê o mês de agora; Vila Nova repassou 2 vezes no anterior", vn);
  // M1 (o portão de 03/12): a coluna "Entrega" dos lançamentos da área (o r24): o jeito do repasse
  r = await GET(HL, "area", area, { mes: anterior.slice(0, 7) });
  let ent = Object.fromEntries(r.body.congregacoes.map((c) => [c.nome, c.entrega]));
  ok(r.status === 200 && ent["Vila Nova E2E"] === "Parcial" && ent["Central E2E"] === null, "os lançamentos da área, no anterior: Vila Nova \"Parcial\" (2 repasses); a Central sem repasse", ent);
  r = await GET(HL, "area", area, { mes: agora.slice(0, 7) });
  ent = Object.fromEntries(r.body.congregacoes.map((c) => [c.nome, c.entrega]));
  ok(ent["Vila Nova E2E"] === "Parcial", "no mês de agora, sem repasse ainda: o jeito do anterior", ent);

  console.log("== lixo em cada campo ==");
  const quebras = [];
  for (const v of LIXO) {
    for (const [nome, chamada] of [["vaiLevar", () => mandar(local, { vaiLevar: v, ultimo: false })], ["ultimo", () => mandar(local, { vaiLevar: "1,00", ultimo: typeof v === "boolean" ? String(v) : v })],
      ["congregacaoId", () => mandar(geral, { congregacaoId: v, vaiLevar: "0,00", ultimo: false })], ["id", () => aceitar(geral, { id: v, entregue: "1,00" })],
      ["entregue", () => aceitar(geral, { id: id2, entregue: v })], ["recibo", () => GET(H, "recibo", local, { id: v })], ["painel", () => GET(H, "", geral, { congregacaoId: v })]]) {
      const a = await retratoFin();
      const s = await chamada();
      if (s.status >= 500 || s.status === 0 || (s.status >= 400 && (await retratoFin()) !== a)) quebras.push({ nome, v: String(v).slice(0, 20), s: s.status });
    }
  }
  ok(quebras.length === 0, `nenhum lixo deu 500 nem gravou nada (${LIXO.length * 7} chamadas)`, quebras);
  ok((await GET(H, "nada", geral, {})).status === 404 && (await POST(H, "nada", null, {})).status === 401, "a ação que não existe: 404 (sem sessão, 401 antes)");

  console.log("== as corridas ==");
  r = await salvar(central, CENTRAL, hoje, [linha(70101, "OFERTA_CULTO", "ESPECIE", "70,00")]);
  ok(r.status === 200, "a Central lança uma oferta hoje", r.body);
  const [m1, m2] = await disparar([{ handler: "finRepasses", acao: "mandar", token: TOK_LOCAL, corpo: { vaiLevar: "70,00", ultimo: false } },
    { handler: "finRepasses", acao: "mandar", token: TOK_GERAL, corpo: { congregacaoId: CENTRAL, vaiLevar: "70,00", ultimo: false } }]);
  ok([m1.status, m2.status].sort().join(",") === "200,409" && Number(await escalar(`SELECT COUNT(*) FROM FinRepasses WHERE CongregacaoId = ${CENTRAL}`)) === 1,
    "dois \"mandar\" da Central juntos: um vence, o outro 409", [m1, m2]);
  const idC = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${CENTRAL}`));
  const [a1, a2] = await disparar([{ handler: "finRepasses", acao: "aceitar", token: TOK_GERAL, corpo: { id: idC, entregue: "70,00" } },
    { handler: "finRepasses", acao: "aceitar", token: TOK_GERAL, corpo: { id: idC, entregue: "60,00" } }]);
  ok([a1.status, a2.status].sort().join(",") === "200,409" && Number(await escalar(`SELECT ReciboNumero FROM FinRepasses WHERE RepasseId = ${idC}`)) === 3,
    "dois \"aceitar\" juntos: um vence (o recibo 0003), o outro 409", [a1, a2]);

  console.log("== o último do mês de agora: o mês fecha para o lançamento ==");
  r = await salvar(local, VILA_NOVA, hoje, [linha(70055, "DIZIMO", "PIX", "25,00", BRUNO)]);
  ok(r.status === 200, "Vila Nova lança hoje", r.body);
  r = await mandar(local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 200, "e manda o último do mês de agora", r.body);
  r = await salvar(local, VILA_NOVA, hoje, [linha(70056, "DIZIMO", "PIX", "25,00", BRUNO)]);
  ok(r.status === 422 && r.body.mensagem === `O relatório de ${R.nomeDoMes(agora)} já foi mandado com o último repasse: lance no mês seguinte.`, "o mês de agora, com o relatório mandado, não recebe lançamento", r.body);

  console.log("== a 207 de novo, sobre os dados ==");
  const antesMig = await retratoFin();
  await aplicarMigracao(207);
  ok((await retratoFin()) === antesMig, "a 207 rodada de novo não muda nada");

  console.log("== a trilha da auditoria ==");
  const aud = await q(`SELECT Acao, DadosDepois FROM AuditLog WHERE Acao LIKE 'FIN_REPASSE_%'`);
  ok(aud.filter((a) => a.Acao === "FIN_REPASSE_MANDADO").length === 4 && aud.filter((a) => a.Acao === "FIN_REPASSE_ACEITO").length === 3, "4 mandados e 3 aceitos na auditoria", aud.length);
  ok(!aud.some((a) => /Ana Teste|Bruno Teste/.test(String(a.DadosDepois))), "sem o nome de quem deu na auditoria");

  fim("e2e-207 (o repasse)");
})().catch((e) => { console.error("ERRO", e); process.exit(1); });
