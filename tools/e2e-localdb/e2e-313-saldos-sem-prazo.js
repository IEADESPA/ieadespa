// e2e-313-saldos-sem-prazo.js — FASE 10, Financeiro (módulo 2), issue #313 (pedido dele de 29/12/2026): JANEIRO ABRE SEM NENHUM SALDO DE ABERTURA, e os
// saldos entram depois, um centro de custo por vez. Anda pela linha do tempo, na PRODUÇÃO (o banco sem "homolog" no nome): 30/12/2026, 05/01, 03/02 e
// 28/02/2027. Base: cenario-200, com as migrações 207 a 219, a 235 e a 236 aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-313-saldos-sem-prazo.js
// Cobre:
// - sem nenhum saldo: a congregação lança, manda o repasse, a Geral aceita, o relatório fecha e o Conselho Fiscal fecha janeiro;
// - a despesa comum com o caixa zerado espera entrar dinheiro (a regra não mudou);
// - com janeiro fechado, os saldos entram um por vez (um geral, uma congregação, um departamento, uma secretaria criada depois), cada um com o seu
//   comprovante e a sua conferência; os que faltam continuam na lista; nada disso muda o relatório, os gráficos nem o retrato de janeiro (na tela do
//   fechamento só muda o caixa que a nota da despesa comum mostra, lido do extrato na hora);
// - no pacote do contador, o resultado de janeiro não muda; o saldo de cada centro, sim (o saldo é de 31/12/2026 e entra no 1º dia do ano);
// - o grupo lançado junto antes da #313 continua legível, com uma conferência só. Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { q, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, hojeBr } = L;

// o armazém de mentira (no LocalDB o Blob não existe)
const st = require(path.join(API, "shared/storage.js"));
let subidas = 0;
const guardar = (prefixo) => async () => `${prefixo}-${Date.now()}-e2e${subidas++}`;
Object.assign(st, { salvarComprovanteAbertura: guardar("abr"), salvarNotaDespesa: guardar("dsn"), salvarComprovanteDespesa: guardar("dsc"), excluirDocumento: async () => true,
  urlDocumentoComSas: (nome) => `https://blob.e2e/documentos/${nome}?sas=teste` });

const rota = (nome) => require(path.join(API, nome, "index.js"));
const HB = rota("FinBlocos"), HL = rota("FinLancamentos"), HR = rota("FinRepasses"), HS = rota("FinSaldoCongregacoes"), HC = rota("FinCentrosCusto"), HD = rota("FinDespesas"),
  HF = rota("FinFechamento"), HM = rota("FinRelatorioMes"), HG = rota("FinGraficos"), HK = rota("FinContador"), HT = rota("FinTesouro");

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const ANA = 7900201, CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const PNG = { tipo: "image/png", nome: "conta-de-luz.png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==" };
const PDF = { tipo: "application/pdf", base64: Buffer.from("%PDF-1.4\n% extrato de mentira de 2026\n%%EOF").toString("base64"), nome: "extrato-2026.pdf" };

// as sessões vencem em horas, e o relógio pula dias: uma sessão nova a cada data
let geral, local, area, conselheiro;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
  conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const linha = (folha, tipo, forma, valor) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(tipo === "DIZIMO" ? { pessoa: { membroId: ANA } } : {}) });
const salvar = (dia, linhas) => POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia, linhas });
const centroDe = async (sigla) => Number(await escalar(`SELECT cc.CentroCustoId FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId
  WHERE d.Sigla = N'${sigla}' AND cc.CongregacaoId IS NULL AND cc.AreaId IS NULL`));
const lancar = (centro, valor, sinal = "POSITIVO", nome = "extrato-2026.pdf") => POST(HC, "lancar", geral, { centro, valor, sinal, comprovante: { ...PDF, nome } });
const votar = (id, quem, voto = "CONFIRMA", motivo) => POST(HC, "votar", conselheiro(quem), { id, voto, motivo });
async function valer(centro, valor, sinal, rotulo, nome) {
  const r = await lancar(centro, valor, sinal, nome);
  ok(r.status === 201, `${rotulo}: lançado sozinho, com o comprovante dele`, r.body);
  await votar(r.body.id, CF_ANA);
  const v = await votar(r.body.id, CF_PAULO);
  ok(v.status === 200 && v.body.situacao === "VALE", `${rotulo}: 2 de 3, vale`, v.body);
}

/** tudo o que mostra janeiro (a hora de cada resposta não conta) */
async function janeiro() {
  const mes = "2027-01", cons = conselheiro(CF_ANA);
  const telas = { relatorioLocal: await GET(HM, "", local, { mes }), relatorioArea: await GET(HM, "", area, { mes }), relatorioGeral: await GET(HM, "", geral, { mes }),
    relatorioConselho: await GET(HM, "", cons, { mes, congregacao: VILA_NOVA }), fechamentoGeral: await GET(HF, "", geral, { mes }), fechamentoConselho: await GET(HF, "", cons, { mes }),
    fechamentoLocal: await GET(HF, "", local, { mes }), graficosGeral: await GET(HG, "", geral, { ate: mes }), graficosLocal: await GET(HG, "", local, { ate: mes }) };
  for (const [nome, r] of Object.entries(telas)) if (r.status !== 200) ok(false, `a tela de janeiro não abriu: ${nome}`, r);
  return { ...Object.fromEntries(Object.entries(telas).map(([k, r]) => [k, JSON.stringify(r.body)])), retrato: JSON.stringify(await q("SELECT * FROM FinMesesRelatorios ORDER BY 1")),
    repasses: JSON.stringify(await q("SELECT * FROM FinRepasses ORDER BY RepasseId")) };
}

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236]) await L.aplicarMigracao(n);

  irPara("2026-12-30T15:00:00Z", "30/12/2026: o bloco entregue e o Conselho Fiscal");
  let r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2026-12-28" });
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" });
  ok(r.status === 200, "o bloco de Vila Nova", r.body);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Janeiro', ${VILA_NOVA}, 'ATIVO'),
    (${CF_ANA}, N'Lúcia Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_PAULO}, N'Paulo Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Fiscal E2E', ${CENTRAL}, 'ATIVO')`);
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  for (const [i, id] of [CF_ANA, CF_PAULO, CF_SERGIO].entries()) {
    await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${id}, 'FUNCAO', 'TITULAR_${i + 1}', '2025-01-01')`);
  }

  irPara("2027-01-05T15:00:00Z", "05/01/2027: janeiro, sem nenhum saldo de abertura");
  ok(Number(await escalar("SELECT COUNT(*) FROM FinSaldosAbertura")) === 0, "nenhum saldo de abertura lançado");
  const tipoLuz = Number(await escalar(`SELECT TipoId FROM FinDespesaTipos WHERE Nome = N'Luz'`));
  r = await POST(HD, "cadastrar", local, { tipoId: tipoLuz, detalhe: "conta de janeiro", valor: "180,00", dia: "2027-01-05", quemPaga: "GERAL", nota: PNG });
  const LUZ = r.body.id;
  ok(r.status === 201 && (await POST(HD, "aceitar", geral, { id: LUZ, jeito: "COMUM" })).status === 200, "a luz de janeiro cadastrada e aceita com o caixa zerado", r.body);
  const pagar = () => POST(HD, "pagar", geral, { id: LUZ, de: "CONTA_GERAL", comprovante: PNG });
  r = await pagar();
  ok(r.status === 409 && r.body.mensagem === "O caixa da congregação está zerado: a despesa comum espera entrar dinheiro.", "pagar a comum com o caixa zerado: espera (a regra não mudou)", r.body);
  r = await salvar("2027-01-03", [linha(70051, "DIZIMO", "ESPECIE", "100,00"), linha(70052, "OFERTA_CULTO", "ESPECIE", "50,00")]);
  ok(r.status === 200, "a congregação lança", r.body);
  ok((await pagar()).status === 409, "a espécie que ainda está com a congregação não entra no caixa: a comum continua esperando");
  r = await POST(HR, "mandar", local, { vaiLevar: "150,00", ultimo: false });
  ok(r.status === 200, "o repasse mandado", r.body);
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "150,00" });
  ok(r.status === 200 && r.body.recibo === "2027-0001", "a Geral aceita: o recibo 2027-0001", r.body);
  r = await pagar();
  ok(r.status === 200, "com R$ 60,00 no caixa (os 40%), a comum de R$ 180,00 já se paga inteira: o caixa fica negativo, a recompor", r.body);

  irPara("2027-01-31T15:00:00Z", "31/01/2027: o último domingo");
  ok((await salvar("2027-01-31", [linha(70053, "DIZIMO", "PIX", "400,00")])).status === 200, "a congregação lança em 31/01");

  irPara("2027-02-03T15:00:00Z", "03/02/2027: janeiro fecha");
  r = await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 200, "o último repasse de janeiro", r.body);
  r = await POST(HR, "aceitar", geral, { id: r.body.id, entregue: "0,00" });
  ok(r.status === 200 && /O relatório de janeiro fechou/.test(r.body.mensagem), "aceito: o relatório de janeiro fecha", r.body);
  const notas = [...(await q("SELECT RepasseId FROM FinRepasses")).map((x) => `R${x.RepasseId}`), `D${LUZ}`];
  for (const nota of notas) {
    const a = await POST(HF, "conferir", conselheiro(CF_ANA), { nota, voto: "CONFERE" }), b = await POST(HF, "conferir", conselheiro(CF_PAULO), { nota, voto: "CONFERE" });
    ok(a.status < 300 && b.status < 300, `a nota ${nota} conferida por 2`, [a.body, b.body]);
  }
  for (const id of [CF_ANA, CF_PAULO]) r = await POST(HF, "votar", conselheiro(id), { mes: "2027-01", voto: "FECHAR" });
  ok(r.status < 300 && Number(await escalar("SELECT COUNT(*) FROM FinMesesFechamento WHERE Mes = '2027-01-01' AND FechadoEm IS NOT NULL")) === 1,
    "o Conselho Fiscal fecha janeiro sem nenhum saldo de abertura", r.body);
  ok(Number(await escalar("SELECT COUNT(*) FROM FinSaldosAbertura")) === 0, "e nenhum saldo foi lançado até aqui");

  irPara("2027-02-28T15:00:00Z", "28/02/2027: os saldos entram, um por vez");
  const antes = await janeiro();
  const contadorAntes = (await GET(HK, "pacote", geral, { ano: "2027" })).body;
  const tesouroAntes = (await GET(HT, "", geral, {})).body.numeros;
  const TESOURO = Number(await escalar("SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'"));
  const CC_VILA = Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = ${VILA_NOVA}`));
  const UMA = await centroDe("UMADESPA"), MISSOES = await centroDe("SEMIADESPA"), UCA = await centroDe("UCADESPA"), EBD = await centroDe("EBD");
  r = await GET(HC, "", geral, {});
  const nLivres = r.body.opcoes.length;
  ok([TESOURO, CC_VILA, UMA, MISSOES, UCA, EBD].every((x) => r.body.opcoes.some((o) => o.centro === x)), "na mesma escolha: os gerais, as congregações e cada departamento e secretaria", r.body.opcoes);
  await valer(UMA, "3.400,50", "POSITIVO", "a União de Mocidade", "extrato-mocidade.pdf");
  r = await GET(HC, "", geral, {});
  const uma = r.body.departamentos.find((x) => x.centro === UMA);
  ok(r.body.opcoes.length === nLivres - 1 && !r.body.opcoes.some((o) => o.centro === UMA) && uma.saldo.situacao === "VALE" && uma.saldo.arquivo === "extrato-mocidade.pdf"
    && r.body.departamentos.filter((x) => !x.saldo).length === r.body.departamentos.length - 1, "só ela sai da escolha; os outros departamentos continuam a faltar", r.body.departamentos);
  ok((await lancar(UMA, "1,00")).status === 409, "ela de novo: 409");
  r = await lancar(MISSOES, "80,00", "NEGATIVO");
  const card = (await GET(HC, "", conselheiro(CF_ANA), {})).body.paraConferir;
  ok(card.length === 1 && card[0].id === r.body.id && !card[0].grupo && card[0].tipo === "secretaria" && card[0].valor === -8000, "o Conselho Fiscal vê o cartão só dela", card);
  ok((await votar(r.body.id, CF_ANA, "DEVOLVE", "o extrato é de 2025")).body.situacao === "DEVOLVIDO", "devolvida, com o motivo");
  await valer(MISSOES, "0,00", "POSITIVO", "Missões, de novo, com zero");
  await valer(CC_VILA, "2.450,00", "POSITIVO", "Vila Nova");
  await valer(TESOURO, "48.320,00", "POSITIVO", "o Tesouro Geral");
  ok((await q("SELECT DISTINCT CONVERT(char(10), DataMovimento, 23) AS D FROM FinMovimentosCentro WHERE Tipo = 'ABERTURA'")).map((x) => x.D).join() === "2027-01-01", "os saldos que valem entram no livro em 01/01/2027");
  // a secretaria criada depois: o centro dela nasce na 212 (o deploy seguinte), e ela recebe o dela
  await q(`INSERT INTO Departamentos (Sigla, Nome, Numero, Ativo, Tipo) VALUES (N'SEC_313', N'Secretaria Nova 313', NULL, 1, N'SECRETARIA_ADJUNTA')`);
  await L.aplicarMigracao(212);
  await valer(await centroDe("SEC_313"), "10,00", "POSITIVO", "a secretaria criada depois");
  await q("UPDATE Departamentos SET Ativo = 0 WHERE Sigla = N'SEC_313'");

  console.log("== janeiro, já fechado, não muda ==");
  const depois = await janeiro();
  ok(Object.keys(antes).filter((k) => antes[k] !== depois[k] && !["fechamentoGeral", "fechamentoConselho"].includes(k)).length === 0,
    "o relatório (a congregação, a área, a Geral e o Conselho), os gráficos, o retrato guardado e os repasses de janeiro: iguais", Object.keys(antes).filter((k) => antes[k] !== depois[k]));
  // na tela do fechamento só muda o "tinha R$ x no caixa" da despesa comum, que é lido do extrato na hora: 60,00 antes; com o saldo de abertura, 2.510,00
  const semCaixa = (s) => JSON.stringify(JSON.parse(s), (k, v) => (k === "caixa" ? undefined : v));
  const caixaDaLuz = (s) => JSON.parse(s).notas.find((n) => n.despesa)?.despesa.caixa;
  for (const k of ["fechamentoGeral", "fechamentoConselho"]) {
    ok(semCaixa(antes[k]) === semCaixa(depois[k]) && caixaDaLuz(antes[k]).antes === 6000 && caixaDaLuz(depois[k]).antes === 251000,
      `${k}: igual, menos o caixa que a nota da despesa comum mostra`, [caixaDaLuz(antes[k]), caixaDaLuz(depois[k])]);
  }
  r = await GET(HS, "", local, {});
  // 2.450,00 + 60,00 (os 40% de 150,00) + 160,00 (os 40% de 400,00) − 180,00 (a luz) = 2.490,00
  ok(r.body.congregacao.naGeral === 249000 && r.body.congregacao.linhas[0].valor === 245000, "o caixa de Vila Nova agora: o saldo de abertura na 1ª linha, R$ 2.490,00", r.body.congregacao);
  ok((await GET(HT, "", geral, {})).body.numeros[0].valor === tesouroAntes[0].valor + 4832000, "o tesouro de hoje soma o saldo do Tesouro Geral");
  const contador = (await GET(HK, "pacote", geral, { ano: "2027" })).body;
  ok(JSON.stringify(contador.resultado) === JSON.stringify(contadorAntes.resultado) && JSON.stringify(contador.balancetes[0].resultado) === JSON.stringify(contadorAntes.balancetes[0].resultado),
    "o contador: o resultado de janeiro (o que entrou e saiu) não muda", contador.resultado);
  ok(JSON.stringify(contador.balancetes[0].saldos) !== JSON.stringify(contadorAntes.balancetes[0].saldos) && contador.balancetes[0].saldos.some((x) => x.saldo === 340050),
    "o contador: o saldo de cada centro no balancete de janeiro passa a somar o saldo de abertura", contador.balancetes[0].saldos);

  console.log("== o grupo lançado junto, antes da #313: continua numa conferência só ==");
  await q(`INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor) VALUES
    (${UCA}, 850, N'abr-1798000000000-grupo', N'application/pdf', N'planilha-dos-dois.pdf', ${TESOUREIRO_GERAL}), (${EBD}, -150, N'abr-1798000000000-grupo', N'application/pdf', N'planilha-dos-dois.pdf', ${TESOUREIRO_GERAL})`);
  const G = Number(await escalar(`SELECT MIN(SaldoAberturaId) FROM FinSaldosAbertura WHERE CentroCustoId IN (${UCA}, ${EBD})`));
  await q(`UPDATE FinSaldosAbertura SET GrupoId = ${G} WHERE CentroCustoId IN (${UCA}, ${EBD})`);
  r = await GET(HC, "", conselheiro(CF_ANA), {});
  const grupo = r.body.paraConferir.find((x) => x.grupo);
  ok(r.body.paraConferir.length === 1 && grupo.id === G && grupo.itens.length === 2 && grupo.valor === 70000, "o Conselho Fiscal vê um cartão, com os dois", r.body.paraConferir);
  ok((await lancar(EBD, "1,00")).status === 409, "quem está no grupo não se lança de novo");
  await votar(G, CF_ANA);
  r = await votar(G, CF_PAULO);
  ok(r.body.situacao === "VALE" && Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE Tipo = 'ABERTURA' AND CentroCustoId IN (${UCA}, ${EBD})`)) === 2, "2 votos: os dois valem juntos", r.body);
  fim("e2e-313 (os saldos de abertura sem prazo, um centro por vez)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-313 (os saldos de abertura sem prazo, um centro por vez)"); });
