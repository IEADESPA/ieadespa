// e2e-219-financeiro-contador.js — FASE 10, Financeiro (módulo 2), parte 13 (issue #129): PARA O CONTADOR (a rota FinContador,
// financeiro/contador; a migração 216) contra o SQL Server de verdade. Tela aprovada: rodada 21, "r21-contador", com as respostas dele de 08/12/2026.
// Base: cenario-200 (a 200 a 206), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-219-financeiro-contador.js
// Cobre:
// - a migração 216 (duas vezes, sem erro);
// - a Tesouraria Geral: o ano numa linha (janeiro fechado pelo Conselho Fiscal), o pacote pronto até janeiro, o resumo (o resultado do período no
//   regime de caixa: os dízimos, as ofertas, a entrada de um departamento, as despesas das congregações e a saída do Tesouro Geral) e o pacote
//   inteiro (o diário, o razão, o balancete), sem nome de membro;
// - o escritório cadastrado, o pacote mandado (só com um mês fechado; anota o dia, quem e até que mês) e a ECD do ano passado anotada, cada um
//   com a linha na trilha (AuditLog; A5 do portão de 09/12); o pacote de um ano velho demais recusado com a explicação, sem 500 (A6);
// - o pacote leva só o que o Conselho Fiscal fechou: o repasse de Central (janeiro não fechou; vai com fevereiro) fica fora (A7);
// - o departamento que muda de nome depois do mês fechado (#244): os mesmos números, com o nome novo;
// - a área e a congregação: tudo 403 (só a Tesouraria Geral vê, a observação dele na r38, 18/12/2026, #137);
// - a bateria de segurança: sem sessão 401; sem "financeiro" 403 (o Conselho Fiscal sozinho também); a área e a congregação 403 em tudo, com o
//   mesmo corpo para qualquer ano; o ano malformado 422; a ação que não existe 404; o método errado 405; o
//   lixo nunca dá 500; a leitura não grava.
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, chamar } = L;
const fs = require("fs");

const H = require(path.join(API, "FinContador/index.js"));
const DB = require(path.join(API, "shared/finContadorDb.js"));
const FDB = require(path.join(API, "shared/finFechamentoMesDb.js"));
const { getPool } = require(path.join(API, "shared/db.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemNada = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const ana = LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]);
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const ver = (token, query = {}, acao = "") => GET(H, acao, token, query);

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const TABELAS = ["FinContadorEscritorio", "FinContadorEntregas", "FinRepasses", "FinMovimentosCentro", "FinMesesFechamento", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
let recibo = 640;
async function repasse(congregacaoId, numero, { dizimos, culto = 0, voluntaria = 0, ultimo = 0, despesas = 0 }) {
  const total = dizimos + culto + voluntaria, liquido = total - despesas, pg = Math.floor((Math.round(liquido * 100) * 60 + 50) / 100) / 100;
  recibo += 1;
  const fecha = ultimo ? ", Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio" : "";
  const vals = ultimo ? `, ${total.toFixed(2)}, ${despesas.toFixed(2)}, ${liquido.toFixed(2)}, ${pg.toFixed(2)}, 0` : "";
  const de = String(numero * 10 - 9).padStart(2, "0"), ate = ultimo ? "31" : String(numero * 10).padStart(2, "0");
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, PrimeiraFolha, UltimaFolha,
      VaiLevar, Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo${fecha})
    OUTPUT INSERTED.RepasseId VALUES (${congregacaoId}, '2027-01-01', ${numero}, '2027-01-${de}', '2027-01-${ate}', ${dizimos.toFixed(2)}, ${culto.toFixed(2)}, ${voluntaria.toFixed(2)},
      0, 0, ${total.toFixed(2)}, 0, NULL, NULL, 0, ${ultimo}, ${TESOUREIRA_LOCAL}, N'ACEITO', ${total.toFixed(2)},
      ${TESOUREIRO_GERAL}, '2027-01-${ate}T15:00:00', 2027, ${recibo}, N'C${recibo}'${vals})`));
}
async function movimento(centro, tipo, valor, dia, descricao, extra = "") {
  const comp = tipo === "SAIDA" ? ", ComprovanteNome, ComprovanteTipo, ComprovanteArquivo" : "";
  const compV = tipo === "SAIDA" ? `, N'ccm-1790000000000-abc${valor < 0 ? "s" : "e"}', N'application/pdf', N'arquivo-de-mentira.pdf'` : "";
  return Number(await escalar(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor${extra ? ", Categoria" : ""}${comp})
    OUTPUT INSERTED.MovimentoId VALUES (${centro}, '${tipo}', ${valor.toFixed(2)}, '${dia}', ${descricao === null ? "NULL" : `N'${descricao}'`}, ${TESOUREIRO_GERAL}${extra ? `, '${extra}'` : ""}${compV})`));
}

(async () => {
  console.log("== as migrações 207 a 216 (a 216 duas vezes) ==");
  // e a 217 e a 218 (o I3 do portão da #159): o pacote de hoje lê os acertos da reabertura
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 216, 217, 218, 219, 235, 236, 237]) await aplicarMigracao(n);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN ('FinContadorEscritorio', 'FinContadorEntregas')`)) === 2, "a 216: as 2 tabelas, e de novo sem erro");

  console.log("== o Conselho Fiscal (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);

  console.log("== janeiro de 2027: Vila Nova fecha (com R$ 25,00 de despesas); Central não fecha; uma entrada de departamento e uma saída do Tesouro ==");
  const r1 = await repasse(VILA_NOVA, 1, { dizimos: 300, culto: 50 });
  const r2 = await repasse(VILA_NOVA, 2, { dizimos: 160, voluntaria: 20, ultimo: 1, despesas: 25 });
  const r3 = await repasse(CENTRAL, 1, { dizimos: 999 });
  const tesouroId = Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'`));
  const depId = Number(await escalar(`SELECT TOP 1 CentroCustoId FROM FinCentrosCusto WHERE DepartamentoId IS NOT NULL ORDER BY CentroCustoId`)) || null;
  const movs = [await movimento(tesouroId, "SAIDA", -45.5, "2027-01-20", "Conta de luz da Sede E2E")];
  if (depId) movs.push(await movimento(depId, "ENTRADA", 30, "2027-01-15", "Culto da mocidade E2E", "OFERTA_CULTO"));
  await movimento(tesouroId, "ABERTURA", 1000, "2027-01-01", "Saldo de abertura (31/12/2026)");   // o dado antigo: sai como "Saldo anterior" (#339)

  console.log("== a porta, o escopo e o lixo ==");
  ok((await ver(null)).status === 401, "sem sessão: 401");
  ok((await ver(geralSemNada)).status === 403, "sem o financeiro: 403");
  ok((await ver(ana)).status === 403, "o Conselho Fiscal sozinho (sem financeiro): 403");
  ok((await ver(geral, {}, "naoexiste")).status === 404, "a ação que não existe: 404");
  ok((await chamar(H, { metodo: "POST", token: geral })).status === 405 && (await chamar(H, { acao: "mandar", metodo: "GET", token: geral })).status === 405, "o método errado: 405");
  ok((await ver(geral, { ano: "2019" })).status === 422 && (await ver(geral, { ano: "abc" })).status === 422 && (await ver(geral, { ano: "2099" })).status === 422, "o ano malformado ou fora: 422");
  for (const [acao, metodo] of [["", "GET"], ["resumo", "GET"], ["pacote", "GET"], ["mandar", "POST"], ["escritorio", "POST"], ["anotar", "POST"]]) {
    for (const tk of [local, area]) {
      const x = await chamar(H, { acao, metodo, token: tk, corpo: { ano: 2027, escritorio: "Escritório E2E" } });
      if (x.status !== 403 || Object.keys(x.body).length !== 2) { ok(false, `${acao || "a tela"}: só a Geral (403)`, x); break; }
    }
  }
  ok(true, "a tela, o resumo, o pacote, mandar, o escritório e anotar: só a Tesouraria Geral (a área e a congregação, 403)");
  const antes = await retrato();
  ok(igual(await ver(local), await ver(local, { ano: "2027", congregacao: String(CENTRAL) })) && igual(await ver(local), await ver(area)), "a área e a congregação: a mesma recusa, com ou sem o ano e a congregação");
  for (const lixo of LIXO) {
    const x = await ver(geral, { ano: lixo, congregacao: lixo });
    const y = await ver(area, { ano: lixo, congregacao: lixo });
    if (![200, 404, 422].includes(x.status) || y.status !== 403) { ok(false, "o lixo nunca dá 500", { lixo, x, y }); break; }
  }
  ok(true, "o lixo: a Geral só 200/404/422; a área, sempre 403");

  console.log("== antes do Conselho fechar: nada pronto, nada para mandar ==");
  let g = await ver(geral, { ano: "2027" });
  ok(g.status === 200 && g.body.nivel === "geral" && g.body.ano === 2027 && g.body.ateMes === 0 && g.body.pacote.emDia === 0 && g.body.escritorio === null,
    "a Geral: 2027 sem mês fechado, o pacote sem nada pronto, sem escritório", g.body);
  ok(g.body.prazos.ecd === "2028-06-30" && g.body.prazos.ecf === "2028-07-31" && g.body.prazos.pacote === "2028-01", "os prazos de 2027: a ECD e a ECF em 2028", g.body.prazos);
  ok((await retrato()) === antes, "a leitura não grava nada");
  const semMes = await POST(H, "mandar", geral, { ano: 2027 });
  ok(semMes.status === 422 && /Nenhum mês/.test(semMes.body.mensagem), "mandar sem mês fechado: 422", semMes.body);

  console.log("== o Conselho fecha janeiro ==");
  const pool = await getPool();
  const refs = [`R${r1}`, `R${r2}`, `R${r3}`, ...movs.map((m) => `M${m}`)];
  for (const ref of refs) for (const eu of [CF_ANA, CF_PAULO]) await FDB.conferir(pool, { ref, dados: { voto: "CONFERE" }, eu });
  await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-02-17" });
  const f = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-02-17" });
  ok(f.sucesso && f.fechou, "janeiro fechado pelo Conselho Fiscal", f);

  g = await ver(geral);
  ok(g.status === 200 && g.body.ano === 2027 && g.body.meses[0].estado === "fechado" && g.body.ateMes === 1 && g.body.fechados === 1 && g.body.pacote.emDia === 3,
    "sem pedir o ano: 2027, janeiro fechado, os 3 livros prontos até janeiro", g.body.meses && g.body.meses[0]);
  ok(g.body.pacote.itens.filter((x) => x.estado === "ainda-nao").map((x) => x.chave).join() === "extratos,comprovantes,patrimonio", "extratos, comprovantes e patrimônio: ainda não no sistema");
  const rs = await ver(geral, { ano: "2027" }, "resumo");
  const rec = Object.fromEntries(rs.body.resultado.receitas.map((x) => [x.rotulo, x.valor])), des = Object.fromEntries(rs.body.resultado.despesas.map((x) => [x.rotulo, x.valor]));
  ok(rs.status === 200 && rec["Dízimos"] === 46000 && rec["Oferta de culto e oferta voluntária"] === 7000 && (!depId || rec["Departamentos e secretarias"] === 3000),
    "o resumo, as receitas: os dízimos de Vila Nova (Central não fechou janeiro: vai com fevereiro), as ofertas e a entrada do departamento", rs.body.resultado);
  ok(des["Despesas das congregações"] === 2500 && des["Tesouro Geral"] === 4550, "as despesas: as das congregações (R$ 25,00) e a saída do Tesouro Geral (R$ 45,50)", rs.body.resultado.despesas);
  ok(rs.body.resultado.superavit === rs.body.resultado.totalReceitas - rs.body.resultado.totalDespesas && rs.body.mesesDoPacote.join() === "2027-01", "o superávit; o pacote é só janeiro");
  const pc = await ver(geral, { ano: "2027" }, "pacote");
  const texto = JSON.stringify(pc.body);
  ok(pc.status === 200 && pc.body.diario.filter((x) => x.tipo === "Repasse").length === 2 && pc.body.diario.some((x) => x.tipo === "Despesas congregacionais" && x.saida === 2500)
    && pc.body.diario.some((x) => x.tipo === "Saída" && x.saida === 4550) && !pc.body.diario.some((x) => x.tipo === "Saldo anterior"),
    "o diário: os 2 repasses de Vila Nova, as despesas congregacionais e a saída; o saldo de abertura fica no razão", pc.body.diario);
  ok(!pc.body.diario.some((x) => x.onde === "Central E2E"), "A7: o repasse de Central (janeiro não fechou; conferido com fevereiro) fica fora do pacote até fevereiro fechar",
    pc.body.diario.filter((x) => x.onde === "Central E2E"));
  const tz = pc.body.razao.find((x) => x.centro === "Tesouro Geral");
  ok(tz && tz.linhas[0].tipo === "Saldo anterior" && tz.linhas[0].historico === "Saldo anterior" && tz.saldoFinal === tz.saldoInicial + 100000 - 4550, "o razão do Tesouro Geral: o saldo de abertura primeiro e o saldo final", tz);
  ok(pc.body.balancetes.length === 1 && pc.body.balancetes[0].mes === "2027-01", "um balancete: janeiro");
  ok(!texto.includes("Fulano") && !texto.includes("Ana Lúcia") && !texto.includes(`"${TESOUREIRA_LOCAL}"`), "o pacote não tem nome de membro");

  console.log("== o escritório, mandar o pacote e anotar a ECD ==");
  ok((await POST(H, "escritorio", geral, { escritorio: "x" })).status === 422, "o escritório sem nome: 422");
  let e = await POST(H, "escritorio", geral, { escritorio: "  Escritório Contábil E2E ", contador: "Ricardo E2E" });
  ok(e.status === 201 && e.body.escritorio.escritorio === "Escritório Contábil E2E", "o escritório cadastrado", e.body);
  e = await POST(H, "escritorio", geral, { escritorio: "Outro Escritório E2E" });
  ok(e.status === 201 && (await ver(geral)).body.escritorio.escritorio === "Outro Escritório E2E" && Number(await escalar(`SELECT COUNT(*) FROM FinContadorEscritorio`)) === 2,
    "trocar o escritório: vale o novo; o antigo fica na trilha");
  ok((await POST(H, "mandar", geral, { ano: "2027" })).status === 422 && (await POST(H, "mandar", geral, { ano: 2031 })).status === 422, "mandar com o ano errado: 422");
  const m = await POST(H, "mandar", geral, { ano: 2027 });
  ok(m.status === 201 && m.body.entrega.ateMes === 1 && m.body.entrega.dia === L.hojeBr() && m.body.entrega.por.length > 0, "mandar: anota o dia, quem e até janeiro", m.body);
  g = await ver(geral, { ano: "2027" });
  ok(g.body.entregas.PACOTE && g.body.entregas.PACOTE.ateMes === 1, "a tela mostra o pacote mandado");
  ok((await POST(H, "anotar", geral, { ano: 2026, item: "PACOTE", dia: "2026-02-12" })).status === 422, "anotar o pacote à mão: 422 (o pacote se manda)");
  ok((await POST(H, "anotar", geral, { ano: 2026, item: "ECD", dia: "2099-01-01" })).status === 422, "anotar um dia que ainda não chegou: 422");
  const an = await POST(H, "anotar", geral, { ano: 2026, item: "ECD", dia: "2026-06-26" });
  ok(an.status === 201 && an.body.entregas.ECD.dia === "2026-06-26", "a ECD de 2026 anotada", an.body);
  g = await ver(geral, { ano: "2027" });
  ok(g.body.anoPassado.ano === 2026 && g.body.anoPassado.entregas.ECD.dia === "2026-06-26", "o ano passado (2026): a ECD entregue em 26/06/2026", g.body.anoPassado);
  const trilha = await q(`SELECT Acao, COUNT(*) n FROM AuditLog WHERE Acao LIKE 'FIN[_]CONTADOR[_]%' AND UsuarioId = ${TESOUREIRO_GERAL} GROUP BY Acao`);
  const naTrilha = Object.fromEntries(trilha.map((x) => [x.Acao, Number(x.n)]));
  // o nome de um departamento muda depois do mês fechado (#244): o mês continua fechado, com os mesmos números; só o nome na tela é o de hoje
  console.log("== o departamento muda de nome depois do mês fechado ==");
  {
    for (const n of [220, 221, 222, 225, 226, 227, 228, 229, 233, 507, 530]) await aplicarMigracao(n);
    const DEPOIS = "União Renomeada E2E", d = await um(`SELECT d.DepartamentoId AS id, d.Nome AS nome FROM Departamentos d JOIN FinCentrosCusto f ON f.DepartamentoId = d.DepartamentoId WHERE f.CentroCustoId = ${depId}`);
    const doMes = async () => JSON.stringify([(await ver(geral, { ano: "2027" }, "resumo")).body, (await ver(geral, { ano: "2027" }, "pacote")).body, (await FDB.painel(pool, { nivel: "geral", eu: TESOUREIRO_GERAL, mes: "2027-01", hoje: "2027-02-17" }))]);
    const antesDoNome = await doMes();
    const mudou = await require("./lib-afm").chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: GERAL(TESOUREIRO_GERAL, ["pessoas"]), corpo: { id: Number(d.id), nome: DEPOIS }, binding: { catalogo: "departamentos" } });
    const depoisDoNome = await doMes();
    ok(mudou.status === 200 && antesDoNome.includes(d.nome) && !depoisDoNome.includes(d.nome) && depoisDoNome.replaceAll(DEPOIS, d.nome) === antesDoNome,
      "o departamento muda de nome depois de janeiro fechado: o mês, o diário, o razão, o balancete e o resultado têm os mesmos números, com o nome novo", mudou.body);
  }
  ok(naTrilha.FIN_CONTADOR_ESCRITORIO === 2 && naTrilha.FIN_CONTADOR_PACOTE === 1 && naTrilha.FIN_CONTADOR_ANOTACAO === 1,
    "A5: o escritório (2 vezes), o pacote mandado e a ECD anotada ficam na trilha (AuditLog), com quem fez", naTrilha);
  const entregasAntes = Number(await escalar(`SELECT COUNT(*) FROM FinContadorEntregas`));
  let velho;
  try { velho = await DB.mandar(pool, { ano: 2027, por: TESOUREIRO_GERAL, hoje: "2030-01-02" }); } catch (e) { velho = { erro: e.message }; }
  ok(velho.sucesso === false && /31\/12\/2029/.test(velho.mensagem) && Number(await escalar(`SELECT COUNT(*) FROM FinContadorEntregas`)) === entregasAntes,
    "A6: em 2030, mandar o pacote de 2027 é recusado com a explicação (antes, o banco recusava e dava 500), sem gravar", velho);
  fim("e2e-219 financeiro: para o contador");
})().catch((e) => { console.error(e); process.exit(1); });
