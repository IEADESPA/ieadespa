// e2e-213-financeiro-tesouro.js — FASE 10, Financeiro (módulo 2), parte 9 (issue #126): O TESOURO, os 3 centros de custo da Geral (o Presidente,
// o Tesouro Geral e a Convenção), contra o SQL Server de verdade. Tela aprovada: rodada 21, "r21-tesouro", opção 1. Sem migração nova (a 213 do
// rateio é a última): a 207 a 213 aplicadas aqui de novo (idempotentes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-213-financeiro-tesouro.js
// Cobre:
// - o painel de hoje: os 3 números (o que está nos centros, o que entrou hoje pelo rateio, o que saiu hoje), o rateio de hoje, cada centro com o
//   saldo e o "+ hoje", a Convenção com o fundo e o dízimo do pastor (hoje e no mês) e as saídas de hoje (a estornada, marcada);
// - a saída de um dos 3 centros, sempre com a foto (o movimento negativo, o comprovante "ccm-", a auditoria); as recusas (sem a foto, o centro de
//   um departamento, o que não existe, o valor, o que foi pago, o dia; lixo em cada campo: nada gravado);
// - o livro do centro (a linha do rateio e a da saída; só a saída se estorna); o estorno da saída (uma vez, com o motivo, 428 sem a confirmação
//   recente); a linha do rateio não se estorna aqui; o comprovante; os dois conjuntos não se misturam (o livro dos departamentos não abre o centro
//   do tesouro, e o do tesouro não abre o dos departamentos);
// - o r26: o "É da Geral" desconta a saída do tesouro e volta com o estorno dela; os 60% de cada repasse são da Geral desde a conferência (a
//   decisão de 11/12/2026, com o rateio por repasse: o r26 bate com os centros a qualquer momento do mês, e o extrato da congregação tem a linha
//   "Parte da Geral · repasse ..." de cada um); o rateio e o estorno dele só dividem o que já é da Geral (não mudam o r26);
// - a bateria de segurança: sem sessão, 401; sem a permissão, 403; a congregação e a área (o Financeiro sem ser a Geral) recebem o MESMO 403,
//   exista o centro ou não; o Conselho Fiscal vê (o painel, o livro, o comprovante) e não lança; o 404 igual; a corrida de dois estornos.
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, chamar, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;

// o armazém de mentira (no LocalDB o Blob não existe): conta o que subiu e o que saiu
const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarComprovanteCentro = async (buffer, tipo) => { const nome = `ccm-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo, bytes: buffer.length }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const HT = require(path.join(API, "FinTesouro/index.js"));
const HR = require(path.join(API, "FinRateio/index.js"));
const HC = require(path.join(API, "FinCentrosCusto/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const RR = require(path.join(API, "shared/finRateio.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const geralSemFator = sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const conselho = LIDER(TESOUREIRA_LOCAL, ["conselho_fiscal"], ["Central E2E"]);
const PNG = { tipo: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", nome: "nota.png" };

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora);
const ano = Number(hoje.slice(0, 4));
const centavos = (v) => Math.round(Number(v) * 100);
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const TABELAS = ["FinMovimentosCentro", "FinRateioRepasses", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const painel = (token) => GET(HT, "", token, {});
const livro = (token, centro, pagina) => GET(HT, "livro", token, pagina === undefined ? { centro: String(centro) } : { centro: String(centro), pagina: String(pagina) });
const saida = (token, corpo) => POST(HT, "saida", token, corpo);
const estornar = (token, corpo) => POST(HT, "estornar", token, corpo);
const centro = async (codigo) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'${codigo}'`));

const { spawn } = require("child_process");
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saidaTxt = ""; p.stdout.on("data", (d) => { saidaTxt += d; });
    p.on("exit", () => { const m = saidaTxt.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const TOK_GERAL = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };

// um relatório fechado de mentira (o último repasse do mês, aceito hoje): a parte da Geral é 60% do arrecadado (sem despesas: provisório)
let recibo = 9500;
async function fechamento(congregacaoId, mes, arrecadadoReais) {
  const arr = centavos(arrecadadoReais), pg = Math.floor((arr * 60 + 50) / 100);
  const d = (cent) => (cent / 100).toFixed(2);
  recibo += 1;
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo,
      MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo, Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio)
    OUTPUT INSERTED.RepasseId
    VALUES (${congregacaoId}, '${mes}', 1, '${mes}', '${R.ultimoDia(mes)}', ${d(arr)}, 0, 0, ${d(arr)}, 1, 0, 0, 0, 1, ${TESOUREIRA_LOCAL}, N'ACEITO', 0, ${TESOUREIRO_GERAL},
      SYSUTCDATETIME(), ${ano}, ${recibo}, N'T2E${recibo}', ${d(arr)}, 0, ${d(arr)}, ${d(pg)}, 1)`));
}

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);
  // até a 215 (T1 do portão de 09/12): desde a 2ª leva o lançar consulta a trava do mês fechado (finTravaMes, a FinMesesFechamento da 215)
  // e até a 218 (o I3 do portão da #159): o saldo e a planilha de hoje leem os acertos da reabertura
  // a 220 a 222 (#194): o estorno do centro devolve o comprovante do relatório do departamento à fila
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 235, 236, 237, 239]) await aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137); a 235: a fixa sai antes de dividir (#217)

  const CENTRAL = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Central E2E'`));
  const VILA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`));
  const PRES = await centro("GERAL_PRESIDENTE"), TES = await centro("GERAL_TESOURO"), CONV = await centro("GERAL_CONVENCAO");
  const UMA = Number(await escalar(`SELECT cc.CentroCustoId FROM FinCentrosCusto cc JOIN Departamentos d ON d.DepartamentoId = cc.DepartamentoId WHERE d.Sigla = N'UMADESPA'`));
  ok(CENTRAL > 0 && VILA > 0 && PRES > 0 && TES > 0 && CONV > 0 && UMA > 0, "as congregações, os 3 centros da Geral e um departamento do cenário");

  console.log("== o painel vazio ==");
  let r = await painel(geral);
  ok(r.status === 200 && r.body.hoje === hoje && r.body.rateioHoje === null && r.body.saidas.length === 0 && r.body.totalSaidas === 0
    && r.body.centros.map((x) => x.codigo).join() === "GERAL_PRESIDENTE,GERAL_TESOURO,GERAL_CONVENCAO" && r.body.centros.every((x) => x.saldo === 0 && x.hoje === 0)
    && r.body.centros[0].nome === "Presidente (prebenda)" && r.body.centros[1].nome === "Tesouro Geral (Sede administrativa)" && r.body.centros[2].sub === "10% + dízimo do pastor",
  "sem nada: os 3 centros, na ordem do desenho, zerados; nenhum rateio nem saída hoje", r.body);
  ok(r.body.numeros[1].sub === "nenhum rateio hoje" && r.body.numeros[2].sub === "nenhuma saída hoje" && r.body.numeros[0].valor === 0, "os 3 números sem nada", r.body.numeros);

  console.log("== o rateio de hoje entra no painel ==");
  const F1 = await fechamento(CENTRAL, anterior, 3600), F2 = await fechamento(VILA, anterior, 9860);
  r = await POST(HR, "ratear", geral, { repasses: [F1, F2] });
  ok(r.status === 201, "o rateio dos 2 relatórios (2.160,00 + 5.916,00)", r.body);
  const RAT = r.body.id, NUM = RR.numeroDoRateio(ano, Number(await escalar(`SELECT Numero FROM FinRateios WHERE RateioId = ${RAT}`)));
  const d1 = RR.dividir(216000), d2 = RR.dividir(591600);
  const DIA = { parteGeral: 807600, presidente: d1.presidente + d2.presidente, tesouro: d1.tesouro + d2.tesouro, fundo: d1.fundo + d2.fundo, dizimoPastor: d1.dizimoPastor + d2.dizimoPastor };
  DIA.convencao = DIA.fundo + DIA.dizimoPastor;
  r = await painel(geral);
  ok(r.status === 200 && r.body.rateioHoje && r.body.rateioHoje.id === RAT && r.body.rateioHoje.numero === NUM && r.body.rateioHoje.repasses === 2 && r.body.rateioHoje.quantos === 1
    && r.body.rateioHoje.total.parteGeral === 807600 && r.body.rateioHoje.total.presidente === DIA.presidente && r.body.rateioHoje.total.convencao === DIA.convencao,
  "o rateio de hoje: o número, os 2 repasses e a divisão", r.body.rateioHoje);
  ok(r.body.numeros[0].valor === 807600 && r.body.numeros[1].valor === 807600 && r.body.numeros[1].sub === "os 60% de 2 repasses",
    "os números: nos centros e entrou hoje pelo rateio", r.body.numeros);
  ok(r.body.centros[0].saldo === DIA.presidente && r.body.centros[0].hoje === DIA.presidente && r.body.centros[1].hoje === DIA.tesouro && r.body.centros[2].hoje === DIA.convencao
    && r.body.centros[2].sub === `fundo convencional R$ ${R.reais(DIA.fundo)} + dízimo do pastor R$ ${R.reais(DIA.dizimoPastor)} hoje`, "cada centro com o \"+ hoje\" e a Convenção com o fundo e o dízimo", r.body.centros);
  ok(r.body.convencao.fundo.hoje === DIA.fundo && r.body.convencao.fundo.mes === DIA.fundo && r.body.convencao.dizimoPastor.hoje === DIA.dizimoPastor,
    "a Convenção: as duas entradas, hoje e no mês", r.body.convencao);
  const r26antes = await GET(HS, "", geral, {});
  const daGeralAntes = r26antes.body.numeros[2].valor;

  console.log("== a segurança ==");
  const antesDaPorta = await retrato();
  r = await chamar(HT, { acao: "", metodo: "GET", query: {} });
  ok(r.status === 401, "sem sessão: 401", r);
  for (const [acao, metodo] of [["", "GET"], ["livro", "GET"], ["saida", "POST"], ["estornar", "POST"], ["comprovante-movimento", "GET"], ["nada", "GET"]]) {
    r = await chamar(HT, { acao, metodo, token: geralSemFinanceiro, query: { centro: String(TES), id: "1" }, corpo: { centro: TES } });
    ok(r.status === 403, `sem a permissão: ${metodo} ${acao || "(o painel)"} é 403`, r.body);
  }
  for (const [rot, tok] of [["a congregação", local], ["a área", area]]) {
    const a = await painel(tok);
    ok(a.status === 403 && a.body.mensagem === "O tesouro, só a Tesouraria Geral e o Conselho Fiscal veem.", `${rot}: o painel é 403`, a.body);
    const b1 = await livro(tok, TES), b2 = await livro(tok, 999999);
    ok(b1.status === 403 && igual(b1, b2), `${rot}: o livro é o mesmo 403, exista o centro ou não`, [b1, b2]);
    const s1 = await saida(tok, { centro: TES, valor: "1,00", descricao: "x", comprovante: PNG }), s2 = await saida(tok, { centro: 999999, valor: "1,00", descricao: "x", comprovante: PNG });
    ok(s1.status === 403 && igual(s1, s2) && s1.body.mensagem === "Quem lança no tesouro é a Tesouraria Geral.", `${rot}: a saída é o mesmo 403`, [s1, s2]);
    const e1 = await estornar(tok, { movimento: 1, motivo: "x" }), e2 = await estornar(tok, { movimento: 999999, motivo: "x" });
    ok(e1.status === 403 && igual(e1, e2), `${rot}: o estorno é o mesmo 403`, [e1, e2]);
  }
  r = await painel(conselho);
  ok(r.status === 200 && r.body.centros.length === 3, "o Conselho Fiscal vê o painel", r.status);
  r = await livro(conselho, TES);
  ok(r.status === 200 && r.body.centro.nome === "Tesouro Geral (Sede administrativa)", "o Conselho Fiscal vê o livro", r.status);
  r = await saida(conselho, { centro: TES, valor: "1,00", descricao: "x", comprovante: PNG });
  ok(r.status === 403, "o Conselho Fiscal não lança a saída", r.body);
  r = await estornar(conselho, { movimento: 1, motivo: "x" });
  ok(r.status === 403, "o Conselho Fiscal não estorna", r.body);
  ok((await retrato()) === antesDaPorta && guardadas.length === 0, "nada gravado (nem a foto) pelas recusas da porta");

  console.log("== a saída: a produção antes da virada e as recusas (nada gravado) ==");
  const BASE = { centro: TES, valor: "780,00", descricao: "Energia da Sede administrativa", comprovante: PNG };
  // como o livro dos departamentos (I1 do portão da #86): o LocalDB do roteiro é a PRODUÇÃO (o nome do banco não tem "homolog"), e na produção nada
  // de 2026 entra no livro (o que é de 2026 está no saldo de abertura). Daqui em diante o roteiro roda como a HOMOLOGAÇÃO, onde o de 2026 vale
  const AMB = require(path.join(API, "shared/ambiente.js"));
  if (hoje < "2027-01-01") {
    const antesDaProducao = await retrato(), n0 = guardadas.length;
    r = await saida(geral, BASE);
    ok(r.status === 422 && r.body.mensagem === "O que é de 2026 não se lança aqui: lance a partir de 01/01/2027.", "na produção, a saída de hoje (dezembro de 2026) não vale: 422", r.body);
    ok((await retrato()) === antesDaProducao && guardadas.length === n0, "na produção, nada gravado e nenhuma foto guardada");
  }
  AMB.ehHomologacao = async () => true;
  const antesDasRecusas = await retrato();
  for (const [corpo, status, msg, rot] of [
    [{ ...BASE, comprovante: undefined }, 422, "Anexe a foto da nota ou do recibo.", "sem a foto"],
    [{ ...BASE, centro: UMA }, 422, "Escolha o centro de custo da Geral.", "o centro de um departamento"],
    [{ ...BASE, centro: 999999 }, 422, "Escolha o centro de custo da Geral.", "o centro que não existe"],
    [{ ...BASE, valor: "0" }, 422, "Digite o valor da saída, como 120,00.", "o valor zero"],
    [{ ...BASE, descricao: "  " }, 422, "Diga o que foi pago (a nota ou o recibo).", "sem o que foi pago"],
    [{ ...BASE, dia: "2999-01-01" }, 422, "Depois de hoje: confira a data.", "o dia depois de hoje"],
    [{ ...BASE, comprovante: { ...PNG, tipo: "text/html" } }, 422, null, "a foto que não é foto"]]) {
    r = await saida(geral, corpo);
    ok(r.status === status && (msg === null || r.body.mensagem === msg), `a saída ${rot}: ${status}`, r.body);
  }
  // o lixo em cada campo; o que vale de verdade (o dia vazio é hoje, a descrição que é texto, o valor que se lê) lançaria: fica de fora
  const valeDia = (v) => v === undefined || v === null || v === "";
  const valeDescricao = (v) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 300;
  const quebras = [];
  for (const v of LIXO) {
    const casos = [{ ...BASE, centro: v }, { ...BASE, comprovante: v }, v];
    if (R.lerValor(v) === null) casos.push({ ...BASE, valor: v });
    if (!valeDescricao(v)) casos.push({ ...BASE, descricao: v });
    if (!valeDia(v)) casos.push({ ...BASE, dia: v });
    for (const corpo of casos) {
      const x = await saida(geral, corpo);
      if (x.status !== 422 || /SELECT |INSERT |mssql|at Object/i.test(JSON.stringify(x.body))) quebras.push(`${JSON.stringify(corpo).slice(0, 60)} -> ${x.status} ${JSON.stringify(x.body).slice(0, 90)}`);
    }
  }
  ok(quebras.length === 0, "a saída com lixo: sempre 422, sem vazamento", quebras.slice(0, 5));
  ok((await retrato()) === antesDasRecusas, "nada gravado pelas recusas");
  apagadas.length = 0;

  console.log("== a saída ==");
  const nGuardadas = guardadas.length;
  r = await saida(geral, BASE);
  ok(r.status === 201 && r.body.mensagem === "Saída lançada no livro do Tesouro Geral." && guardadas.length === nGuardadas + 1, "a saída do Tesouro Geral, com a foto", r.body);
  const S1 = r.body.id;
  const m1 = await um(`SELECT Tipo, Valor, CONVERT(char(10), DataMovimento, 23) AS Dia, Descricao, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, CriadoPor
    FROM FinMovimentosCentro WHERE MovimentoId = ${S1}`);
  ok(m1.Tipo === "SAIDA" && centavos(m1.Valor) === -78000 && m1.Dia === hoje && m1.Descricao === "Energia da Sede administrativa" && /^ccm-/.test(m1.ComprovanteNome)
    && m1.ComprovanteTipo === "image/png" && m1.ComprovanteArquivo === "nota.png" && Number(m1.CriadoPor) === TESOUREIRO_GERAL, "o movimento: negativo, de hoje, com o comprovante", m1);
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'FinMovimentosCentro' AND RegistroId = N'${S1}' AND Acao = N'FIN_CENTRO_SAIDA'`)) === 1, "a auditoria da saída");
  r = await saida(geral, { centro: PRES, valor: "500,00", descricao: "prebenda, adiantamento", comprovante: PNG });
  ok(r.status === 201 && r.body.mensagem === "Saída lançada no livro do Presidente.", "a saída do Presidente", r.body);
  const S2 = r.body.id;
  r = await saida(geral, { centro: CONV, valor: "100,00", descricao: "taxa da convenção", comprovante: PNG });
  ok(r.status === 201 && r.body.mensagem === "Saída lançada no livro da Convenção.", "a saída da Convenção", r.body);
  const S3 = r.body.id;

  r = await painel(geral);
  ok(r.body.numeros[2].valor === 138000 && r.body.numeros[2].sub === "3 saídas dos centros da Geral" && r.body.numeros[0].valor === 807600 - 138000,
    "o painel: saiu hoje e o que sobrou nos centros", r.body.numeros);
  ok(r.body.saidas.map((x) => x.id).join() === `${S3},${S2},${S1}` && r.body.saidas[2].centro === "Tesouro Geral" && r.body.saidas[2].valor === -78000 && r.body.totalSaidas === 3,
    "as saídas de hoje, a mais nova primeiro, com o centro", r.body.saidas);
  ok(r.body.centros[1].saldo === DIA.tesouro - 78000 && r.body.centros[1].hoje === DIA.tesouro, "o Tesouro Geral: o saldo desconta a saída; o \"+ hoje\" é o rateio", r.body.centros[1]);
  let r26 = await GET(HS, "", geral, {});
  ok(r26.body.numeros[2].valor === daGeralAntes - 138000 && r26.body.numeros[0].valor === r26antes.body.numeros[0].valor - 138000
    && r26.body.numeros[1].valor === r26antes.body.numeros[1].valor, "o r26: o \"É da Geral\" e a conta geral descontam as saídas do tesouro; o das congregações não muda",
  [r26antes.body.numeros, r26.body.numeros]);

  console.log("== o livro do centro ==");
  r = await livro(geral, TES);
  const linhaRateio = r.body.linhas.find((x) => x.tipo === "RATEIO"), linhaSaida = r.body.linhas.find((x) => x.id === S1);
  ok(r.status === 200 && r.body.centro.nome === "Tesouro Geral (Sede administrativa)" && r.body.centro.sub === "60%" && r.body.saldo === DIA.tesouro - 78000
    && r.body.total === 3 && linhaRateio && linhaRateio.sub === "pelo rateio dos 60%" && linhaRateio.titulo.startsWith(`Rateio ${NUM} · `) && linhaRateio.estornavel === false
    && linhaSaida.titulo === "Energia da Sede administrativa" && linhaSaida.estornavel === true && linhaSaida.saldo === DIA.tesouro - 78000,
  "o livro do Tesouro Geral: as 2 linhas do rateio e a saída, só a saída se estorna", r.body);
  const r404a = await livro(geral, UMA), r404b = await livro(geral, 999999);
  ok(r404a.status === 404 && igual(r404a, r404b), "o livro do tesouro não abre o centro de um departamento (o mesmo 404)", [r404a, r404b]);
  r = await GET(HC, "livro", geral, { centro: String(TES) });
  ok(r.status === 404, "o livro dos departamentos não abre o centro do tesouro", r.body);
  r = await POST(HC, "saida", geral, { centro: TES, valor: "1,00", descricao: "x", comprovante: PNG });
  ok(r.status === 422 && r.body.mensagem === "Escolha o departamento ou a secretaria.", "a saída dos departamentos não vai ao centro do tesouro", r.body);
  r = await POST(HC, "entrada", geral, { centro: TES, categoria: "OUTRA", valor: "1,00", descricao: "x" });
  ok(r.status === 422, "nem a entrada", r.body);
  r = await chamar(HT, { acao: "entrada", metodo: "POST", token: geral, corpo: { centro: UMA, categoria: "ANTERIOR", valor: "1,00" } });
  ok(r.status === 422, "a entrada à mão do tesouro (#339, o e2e-339) não vai ao centro de um departamento", r.body);

  console.log("== o comprovante ==");
  r = await GET(HT, "comprovante-movimento", geral, { id: String(S1) });
  ok(r.status === 200 && r.body.url.startsWith("https://blob.e2e/documentos/ccm-") && r.body.tipo === "image/png", "o comprovante da saída", r.body);
  r = await GET(HT, "comprovante-movimento", conselho, { id: String(S1) });
  ok(r.status === 200, "o Conselho Fiscal vê o comprovante", r.status);
  const c1 = await GET(HT, "comprovante-movimento", geral, { id: String(linhaRateio.id) }), c2 = await GET(HT, "comprovante-movimento", geral, { id: "999999" });
  ok(c1.status === 404 && igual(c1, c2), "a linha sem comprovante e a que não existe: o mesmo 404", [c1, c2]);

  console.log("== o estorno ==");
  r = await estornar(geralSemFator, { movimento: S1, motivo: "a conta era da Central" });
  ok(r.status === 428, "sem a confirmação recente: 428", r.status);
  r = await estornar(geral, { movimento: linhaRateio.id, motivo: "x" });
  ok(r.status === 422 && r.body.mensagem === "A linha do rateio se corrige no próprio rateio (Corrigir com estorno).", "a linha do rateio não se estorna aqui", r.body);
  const MOV_UMA = Number(await escalar(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, Categoria, CriadoPor)
    OUTPUT INSERTED.MovimentoId VALUES (${UMA}, 'ENTRADA', 10.00, '${hoje}', N'oferta do culto de jovens', N'OFERTA_CULTO', ${TESOUREIRO_GERAL})`));
  const e404a = await estornar(geral, { movimento: MOV_UMA, motivo: "x" }), e404b = await estornar(geral, { movimento: 999999, motivo: "x" });
  ok(e404a.status === 404 && igual(e404a, e404b), "o movimento de um departamento não se estorna no tesouro (o mesmo 404)", [e404a, e404b]);
  r = await estornar(geral, { movimento: S1, motivo: "  " });
  ok(r.status === 422 && r.body.mensagem === "Diga o motivo do estorno.", "sem o motivo: 422", r.body);
  // a corrida: dois estornos da mesma saída ao mesmo tempo, um só vale
  const corrida = await disparar([0, 1].map(() => ({ handler: "finTesouro", acao: "estornar", metodo: "POST", token: TOK_GERAL, corpo: { movimento: S2, motivo: "lançada em dobro" } })));
  ok(corrida.filter((x) => x.status === 201).length === 1 && corrida.filter((x) => x.status === 409).length === 1, "dois estornos juntos: um 201 e um 409", corrida.map((x) => x.status));
  r = await estornar(geral, { movimento: S1, motivo: "a conta era da Central" });
  ok(r.status === 201 && r.body.mensagem === "Estornado no livro do Tesouro Geral, com o motivo.", "o estorno da saída", r.body);
  const est = await um(`SELECT Tipo, Valor, Descricao, EstornoDeId FROM FinMovimentosCentro WHERE MovimentoId = ${r.body.id}`);
  ok(est.Tipo === "ESTORNO" && centavos(est.Valor) === 78000 && est.Descricao === "a conta era da Central" && Number(est.EstornoDeId) === S1, "o estorno: o valor contrário, com o motivo", est);
  r = await estornar(geral, { movimento: S1, motivo: "de novo" });
  ok(r.status === 409 && r.body.mensagem === "Este movimento já foi estornado.", "a mesma saída de novo: 409", r.body);

  r = await painel(geral);
  ok(r.body.numeros[2].valor === 10000 && r.body.numeros[2].sub === "1 saída da Convenção" && r.body.saidas.find((x) => x.id === S1).estornado === true
    && r.body.numeros[0].valor === 807600 - 10000, "o painel depois dos estornos: só a da Convenção conta; a estornada fica marcada", r.body.numeros);
  r26 = await GET(HS, "", geral, {});
  ok(r26.body.numeros[2].valor === daGeralAntes - 10000, "o r26: o estorno da saída volta ao \"É da Geral\"", r26.body.numeros);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro WHERE EstornoDeId = ${S2}`)) === 1 && S3 > 0, "a corrida deixou um estorno só");

  console.log("== o estorno de uma linha do rateio tira o \"+ hoje\" e não muda o r26 ==");
  const linhaVila = Number(await escalar(`SELECT RateioRepasseId FROM FinRateioRepasses WHERE RateioId = ${RAT} AND RepasseId = ${F2}`));
  r = await POST(HR, "estornar", geral, { rateio: RAT, linhas: [linhaVila], motivo: "relatório refeito" });
  ok(r.status === 201, "estornada a linha de Vila Nova no rateio", r.body);
  r = await painel(geral);
  ok(r.body.numeros[1].valor === 216000 && r.body.numeros[1].sub === "os 60% de 1 repasse" && r.body.centros[0].hoje === d1.presidente && r.body.convencao.fundo.mes === d1.fundo,
    "o painel: entrou hoje só a linha que vale", r.body);
  const r26b = await GET(HS, "", geral, {});
  ok(r26b.body.numeros[2].valor === r26.body.numeros[2].valor, "o r26 não muda com o estorno do rateio (os 60% continuam da Geral)", [r26.body.numeros, r26b.body.numeros]);

  // R1 da reconferência de 11/12/2026 (a sonda do revisor, sonda-rf2 S1 e S2) e a decisão dele de 11/12 (opção B): os 60% de cada repasse são da
  // Geral desde que a Geral o confere, com uma linha no extrato da congregação; o rateio só divide o que já é da Geral (não muda o r26).
  console.log("== o repasse do meio do mês: os 60% são da Geral desde a conferência, e o r26 bate com os centros ==");
  const somaCentros = (b) => b.centros.reduce((t, x) => t + x.saldo, 0);
  const dia = (n) => `${agora.slice(0, 8)}${String(n).padStart(2, "0")}`;
  const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  async function repasseDoMeio(congregacaoId, numero, reais, de, ate, { fecha = null } = {}) {
    const arr = centavos(reais), d = (cent) => (cent / 100).toFixed(2);
    recibo += 1;
    const extra = fecha ? `, ${d(fecha)}, 0, ${d(fecha)}, ${d(Math.floor((fecha * 60 + 50) / 100))}, 1` : "";
    const id = Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar,
        Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo${fecha ? ", Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio" : ""})
      OUTPUT INSERTED.RepasseId
      VALUES (${congregacaoId}, '${agora}', ${numero}, '${de}', '${ate}', ${d(arr)}, 0, 0, 0, 0, ${d(arr)}, 0, ${d(arr)}, ${fecha ? 1 : 0}, ${TESOUREIRA_LOCAL}, N'ACEITO',
        ${d(arr)}, ${TESOUREIRO_GERAL}, SYSUTCDATETIME(), ${ano}, ${recibo}, N'T2E${recibo}'${extra})`));
    return { id, recibo: `${ano}-${String(recibo).padStart(4, "0")}` };
  }
  const n0 = (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor), t0 = somaCentros((await painel(geral)).body);
  const M1 = await repasseDoMeio(VILA, 1, 1000.01, dia(1), dia(10));
  let n1 = (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor);
  ok(n1[0] - n0[0] === 100001 && n1[2] - n0[2] === 60001 && n1[1] - n0[1] === 40000,
    "conferido o repasse de R$ 1.000,01 que não fecha o mês: R$ 600,01 já é da Geral e R$ 400,00 é de Vila Nova", [n0, n1]);
  r = await GET(HS, "", geral, { congregacao: String(VILA) });
  const p1 = ((r.body.congregacao || {}).linhas || []).filter((l) => l.tipo === "parte" && l.titulo === `Parte da Geral · repasse 01 a ${dm(dia(10))}`);
  ok(r.status === 200 && p1.length === 1 && p1[0].valor === -60001 && p1[0].detalhe === `recibo nº ${M1.recibo}` && p1[0].detalheLocal === `recibo nº ${M1.recibo}`
    && p1[0].dia === dm(hoje), "o extrato de Vila Nova: a linha \"Parte da Geral · repasse 01 a ...\", − R$ 600,01, com o recibo, no dia do aceite", p1);
  ok(!(r.body.congregacao.linhas || []).some((l) => /^Relatório de/.test(l.titulo)), "nenhuma linha mensal \"Relatório de <mês>\" no extrato (a linha é por repasse)",
    r.body.congregacao.linhas.map((l) => l.titulo));
  r = await POST(HR, "ratear", geral, { repasses: [M1.id] });
  ok(r.status === 201, "o repasse do meio do mês rateado", r.body);
  let n2 = (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor), t2 = somaCentros((await painel(geral)).body);
  ok(t2 - t0 === 60001 && JSON.stringify(n2) === JSON.stringify(n1), "rateado: os 3 centros ganham os R$ 600,01, e o r26 não muda (já eram da Geral)", { n1, n2, centros: t2 - t0 });
  const M2 = await repasseDoMeio(VILA, 2, 999.99, dia(11), dia(15), { fecha: 200000 });
  r = await POST(HR, "ratear", geral, { repasses: [M2.id] });
  ok(r.status === 201, "o que fecha o mês (R$ 999,99; o mês trouxe R$ 2.000,00) rateado", r.body);
  const n3 = (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor), t3 = somaCentros((await painel(geral)).body);
  ok(n3[2] - n0[2] === 120000 && n3[1] - n0[1] === 80000 && t3 - t0 === 120000,
    "com o mês fechado: R$ 1.200,00 da Geral (600,01 + 599,99, os 60% do mês ao centavo), igual ao que os centros receberam", { n0, n3, centros: t3 - t0 });
  r = await GET(HS, "", geral, { congregacao: String(VILA) });
  const p2 = (r.body.congregacao.linhas || []).filter((l) => l.tipo === "parte" && l.detalhe === `recibo nº ${M2.recibo}`);
  ok(p2.length === 1 && p2[0].valor === -59999 && p2[0].titulo === `Parte da Geral · repasse ${dm(dia(11)).slice(0, 2)} a ${dm(dia(15))}`,
    "o que fecha o mês também tem a linha dele (− R$ 599,99), e não uma do mês inteiro", p2);
  r = await saida(geral, { centro: TES, valor: "300,00", descricao: "e2e: conta de luz paga com o rateio", comprovante: PNG });
  ok(r.status === 201, "uma saída de R$ 300,00 do Tesouro Geral", r.body);
  const n4 = (await GET(HS, "", geral, {})).body.numeros.map((x) => x.valor), t4 = somaCentros((await painel(geral)).body);
  ok(n4[2] - n3[2] === -30000 && t4 - t3 === -30000 && n4[1] === n3[1], "a saída: o \"É da Geral\" e os centros descem os mesmos R$ 300,00 (a sonda S2)", { n3, n4, centros: t4 - t3 });

  fim("e2e-213 tesouro");
})().catch((e) => { console.error(e); process.exit(2); });
