// e2e-215-financeiro-graficos.js — FASE 10, Financeiro (módulo 2), parte 12 (issue #128): "MONTE O SEU GRÁFICO" (a rota FinGraficos,
// financeiro/graficos) contra o SQL Server de verdade. Tela aprovada: rodada 20, "r20-relatorios", opção 3 (a aba "Meus gráficos" da Visão geral).
// Base: cenario-200, com a 207 a 214 aplicadas aqui (idempotentes; a 214 duas vezes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-215-financeiro-graficos.js
// Cobre:
// - os valores de cada congregação, mês a mês, dos repasses ACEITOS (o do meio e o último; o mandado e ainda não aceito não entra; as despesas só do
//   último), nos 13 meses até o mês pedido (o de 13 meses atrás só entra quando o mês pedido é o anterior);
// - na Igreja toda, os 3 centros da Geral do rateio de verdade (FinRateio, por repasse), sem a linha estornada;
// - cada nível vê o que é dele: a Tesouraria Geral e o Conselho Fiscal (até o da congregação), a Igreja toda; a área, as 2 dela; a congregação, a dela;
//   ninguém fora da Geral vê os centros;
// - guardar e apagar: o gráfico é da pessoa e do nível; até 8; o nome repetido; o de outra pessoa e o que não existe com o mesmo 404; o lixo;
// - a bateria de segurança: sem sessão 401, sem a permissão 403 (antes de tudo), o mês inválido 422, o método errado 405, a ação que não existe 404.
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, chamar, GERAL, LIDER, API, path, LIXO, hojeBr } = L;
const H = require(path.join(API, "FinGraficos/index.js"));
const HR = require(path.join(API, "FinRateio/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const RR = require(path.join(API, "shared/finRateio.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const conselhoGeral = GERAL(TESOUREIRO_GERAL, ["conselho_fiscal"]);
const conselhoLocal = LIDER(TESOUREIRA_LOCAL, ["conselho_fiscal"], ["Central E2E"]);
const semFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const areaVazia = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Congregação Que Não Existe"], "AREA");

const hoje = hojeBr(), agora = R.mesDe(hoje), A1 = R.mesAnterior(agora), A2 = R.mesAnterior(A1);
let FORA = agora;
for (let i = 0; i < 13; i++) FORA = R.mesAnterior(FORA);
const tela = (mes) => mes.slice(0, 7);
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const ver = (token, query = {}) => GET(H, "", token, query);
const guardar = (token, corpo) => POST(H, "guardar", token, corpo);
const apagar = (token, corpo) => POST(H, "apagar", token, corpo);
const MONTAGEM = { numeros: ["tesouro", "presidente", "convencao"], jeito: "barras", periodo: "6meses", por: "total" };

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const TABELAS = ["FinGraficosGuardados", "FinRepasses", "FinRateioRepasses", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}

// um repasse ACEITO de mentira (reais): o dízimo e as ofertas são o Pix e a espécie; o entregue é a espécie que a Geral contou; o último fecha o mês
let recibo = 9800;
async function repasse(congregacaoId, mes, numero, { dizimos, ofertaCulto = 0, ofertaVoluntaria = 0, pix, entregue, ultimo, arrecadado = 0, despesas = 0, parteGeral = 0 }) {
  const especie = dizimos + ofertaCulto + ofertaVoluntaria - pix;
  const liquido = Math.max(0, arrecadado - despesas);
  recibo += 1;
  const fecha = ultimo ? `${arrecadado.toFixed(2)}, ${despesas.toFixed(2)}, ${liquido.toFixed(2)}, ${parteGeral.toFixed(2)}` : "NULL, NULL, NULL, NULL";
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo,
      MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo, Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio)
    OUTPUT INSERTED.RepasseId
    VALUES (${congregacaoId}, '${mes}', ${numero}, '${mes}', '${R.ultimoDia(mes)}', ${dizimos.toFixed(2)}, ${ofertaCulto.toFixed(2)}, ${ofertaVoluntaria.toFixed(2)},
      ${pix.toFixed(2)}, 1, ${especie.toFixed(2)}, 0, ${entregue.toFixed(2)}, ${ultimo ? 1 : 0}, ${TESOUREIRA_LOCAL}, N'ACEITO', ${entregue.toFixed(2)}, ${TESOUREIRO_GERAL},
      SYSUTCDATETIME(), 2026, ${recibo}, N'G2E${recibo}', ${fecha}, 0)`));
}

(async () => {
  console.log(`== hoje (Belém): ${hoje}; os meses: ${A2}, ${A1}, o de fora: ${FORA} ==`);
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 214, 219, 235, 236, 237]) await aplicarMigracao(n);   // até a 218 (a #159 lê o mês refeito), a 219 (#137) e a 235 (#217)
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = N'IX_FinGraficosGuardados_Membro'`)) === 1, "a 214 aplicada duas vezes: a tabela e o índice, uma vez só");
  const CENTRAL = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Central E2E'`));
  const VILA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`));
  const OUTRA = await um(`SELECT TOP 1 CongregacaoId, Nome FROM Congregacoes WHERE Ativa = 1 AND Nome NOT IN (N'Central E2E', N'Vila Nova E2E') ORDER BY CongregacaoId`);
  ok(CENTRAL > 0 && VILA > 0 && OUTRA, "as congregações do cenário (e uma fora da área)");
  const OUT = Number(OUTRA.CongregacaoId);
  const nomeArea = await escalar(`SELECT a.Nome FROM Congregacoes c JOIN Areas a ON a.AreaId = c.AreaId WHERE c.CongregacaoId = ${CENTRAL}`);

  console.log("== sem nada: os 13 meses, os números do nível, nenhuma linha ==");
  const antesDeTudo = await retrato();
  let r = await ver(local);
  ok(r.status === 200 && r.body.nivel === "local" && r.body.rotulo === "Vila Nova E2E" && r.body.ate === agora && r.body.meses.length === 13 && r.body.meses[12] === agora
    && r.body.linhas.length === 0 && r.body.guardados.length === 0 && r.body.maxGuardados === 8, "a congregação sem repasse: a janela e nenhuma linha", r.body);
  ok(r.body.numeros.map((x) => x.rotulo).join() === "Arrecadado,Entregue à Geral,Retido na congregação,Despesas congregacionais,Dízimos,Ofertas"
    && r.body.padrao.join() === "arrecadado,chegou,despesas" && r.body.por.join() === "total", "os números da congregação, os marcados e só o total", r.body.numeros);
  ok(r.body.congregacoes.length === 1 && r.body.congregacoes[0].id === VILA, "a congregação só tem a dela", r.body.congregacoes);
  ok((await retrato()) === antesDeTudo, "ver não grava nada");

  console.log("== o cenário: os repasses aceitos, um mandado, o rateio e um estorno ==");
  const C1a = await repasse(CENTRAL, A1, 1, { dizimos: 1000, ofertaCulto: 200, ofertaVoluntaria: 50, pix: 650, entregue: 600, ultimo: false });
  const C1b = await repasse(CENTRAL, A1, 2, { dizimos: 500, pix: 0, entregue: 300, ultimo: true, arrecadado: 1750, despesas: 150, parteGeral: 960 });
  const C2 = await repasse(CENTRAL, A2, 1, { dizimos: 800, pix: 800, entregue: 0, ultimo: true, arrecadado: 800, parteGeral: 480 });
  const V1 = await repasse(VILA, A1, 1, { dizimos: 2000, ofertaCulto: 100, pix: 1000, entregue: 1100, ultimo: true, arrecadado: 2100, despesas: 100, parteGeral: 1200 });
  await repasse(VILA, FORA, 1, { dizimos: 300, pix: 300, entregue: 0, ultimo: true, arrecadado: 300, parteGeral: 180 });
  const O1 = await repasse(OUT, A1, 1, { dizimos: 5000, pix: 5000, entregue: 0, ultimo: true, arrecadado: 5000, parteGeral: 3000 });
  // o mandado e ainda não aceito (o mês de agora): não entra em lugar nenhum
  await q(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, MandadoPor)
    VALUES (${VILA}, '${agora}', 1, '${agora}', '${agora}', 777.00, 0, 0, 777.00, 1, 0, 0, 0, 0, ${TESOUREIRA_LOCAL})`);
  ok(C1a > 0 && C1b > 0 && C2 > 0 && V1 > 0 && O1 > 0, "os repasses de mentira gravados");
  r = await POST(HR, "ratear", geral, { repasses: [C1a, C1b, C2, V1, O1] });
  ok(r.status === 201, "o rateio de verdade dos 5 repasses (por repasse: ele, 10/12/2026)", r.body);
  const RAT = r.body.id;
  const linhaC2 = Number(await escalar(`SELECT RateioRepasseId FROM FinRateioRepasses WHERE RateioId = ${RAT} AND RepasseId = ${C2}`));
  r = await POST(HR, "estornar", geral, { rateio: RAT, linhas: [linhaC2], motivo: "o relatório de mentira estava errado" });
  ok(r.status < 300 && r.body.sucesso === true, "o estorno da linha da Central no mês retrasado", r.body);
  // os 60% de cada repasse, do que ele trouxe (regra.parteDoRepasse); a Central de A1 soma o do meio (R$ 750,00) e o último (R$ 300,00)
  const sessenta = [[0, 125000], [125000, 50000], [0, 210000], [0, 500000]].map(([antes, trouxe]) => RR.parteDoRepasse({ antes, trouxe }));
  ok(sessenta.join() === "75000,30000,126000,300000", "os 60% de cada repasse, do que ele trouxe", sessenta);
  const [dC1a, dC1b, dV1, dO1] = sessenta.map((x) => RR.dividir(x));
  const dC1 = { presidente: dC1a.presidente + dC1b.presidente, tesouro: dC1a.tesouro + dC1b.tesouro, convencao: dC1a.convencao + dC1b.convencao };

  const ESPERADO = {
    [`${CENTRAL}|${A1}`]: { arrecadado: 175000, dizimos: 150000, ofertas: 25000, chegou: 155000, retido: 20000, despesas: 15000 },
    [`${CENTRAL}|${A2}`]: { arrecadado: 80000, dizimos: 80000, ofertas: 0, chegou: 80000, retido: 0, despesas: 0 },
    [`${VILA}|${A1}`]: { arrecadado: 210000, dizimos: 200000, ofertas: 10000, chegou: 210000, retido: 0, despesas: 10000 },
    [`${OUT}|${A1}`]: { arrecadado: 500000, dizimos: 500000, ofertas: 0, chegou: 500000, retido: 0, despesas: 0 }
  };
  const CENTROS = {
    [`${CENTRAL}|${A1}`]: { presidente: dC1.presidente, tesouro: dC1.tesouro, convencao: dC1.convencao },
    [`${CENTRAL}|${A2}`]: { presidente: 0, tesouro: 0, convencao: 0 },
    [`${VILA}|${A1}`]: { presidente: dV1.presidente, tesouro: dV1.tesouro, convencao: dV1.convencao },
    [`${OUT}|${A1}`]: { presidente: dO1.presidente, tesouro: dO1.tesouro, convencao: dO1.convencao }
  };
  const chave = (l) => `${l.congregacaoId}|${l.mes}`;
  const confere = (linhas, chaves, comCentros) => linhas.length === chaves.length && linhas.every((l) => {
    const e = { congregacaoId: l.congregacaoId, mes: l.mes, ...ESPERADO[chave(l)], ...(comCentros ? CENTROS[chave(l)] : {}) };
    return chaves.includes(chave(l)) && JSON.stringify(Object.keys(l).sort()) === JSON.stringify(Object.keys(e).sort()) && Object.keys(e).every((k) => l[k] === e[k]);
  });

  console.log("== a Tesouraria Geral: a Igreja toda, com os 3 centros do rateio ==");
  const antes = await retrato();
  r = await ver(geral);
  ok(r.status === 200 && r.body.nivel === "geral" && r.body.rotulo === "Igreja toda" && r.body.por.join() === "total,area,congregacao"
    && r.body.padrao.join() === "tesouro,presidente,convencao", "o nível, o rótulo, o \"por\" e os marcados da Geral", r.body);
  ok(r.body.numeros.map((x) => x.rotulo).join() === "Tesouro Geral,Presidente,Convenção,Retido nas congregações,Arrecadado,Chegou à Geral", "os números da Geral", r.body.numeros);
  const todas = [`${CENTRAL}|${A2}`, `${CENTRAL}|${A1}`, `${VILA}|${A1}`, `${OUT}|${A1}`];
  ok(confere(r.body.linhas, todas, true), "as linhas: o do meio e o último somados; as despesas do último; os centros sem a linha estornada; nem o mandado nem o de 13 meses",
    r.body.linhas);
  ok(r.body.linhas.map(chave).join() === [`${CENTRAL}|${A2}`, ...[`${CENTRAL}|${A1}`, `${VILA}|${A1}`, `${OUT}|${A1}`].sort((a, b) => Number(a.split("|")[0]) - Number(b.split("|")[0]))].join(),
    "a ordem: o mês e depois a congregação", r.body.linhas.map(chave));
  ok([CENTRAL, VILA, OUT].every((id) => r.body.congregacoes.some((x) => x.id === id)) && r.body.congregacoes.every((x) => typeof x.nome === "string" && "area" in x),
    "a Geral tem todas as congregações (com o nome e a área)", r.body.congregacoes.length);
  const linhasGeral = JSON.stringify(r.body.linhas), congsGeral = JSON.stringify(r.body.congregacoes);

  console.log("== o Conselho Fiscal (até o da congregação): a Igreja toda, como a Geral ==");
  for (const [rot, tok] of [["o Conselho da Geral", conselhoGeral], ["o Conselho de uma congregação", conselhoLocal]]) {
    r = await ver(tok);
    ok(r.status === 200 && r.body.nivel === "geral" && r.body.rotulo === "Igreja toda" && JSON.stringify(r.body.linhas) === linhasGeral
      && JSON.stringify(r.body.congregacoes) === congsGeral, `${rot}: os mesmos valores da Geral`, r.body);
  }

  console.log("== a área: as 2 dela, sem os centros ==");
  r = await ver(area);
  ok(r.status === 200 && r.body.nivel === "area" && r.body.rotulo === nomeArea && r.body.por.join() === "total,congregacao" && r.body.congregacoes.map((x) => x.id).sort().join() === [CENTRAL, VILA].sort().join(),
    "o nível, o rótulo (a área), o \"por\" e as 2 congregações", r.body);
  ok(confere(r.body.linhas, [`${CENTRAL}|${A2}`, `${CENTRAL}|${A1}`, `${VILA}|${A1}`], false), "só as linhas das 2, sem o Presidente, o Tesouro nem a Convenção", r.body.linhas);
  ok(r.body.numeros.map((x) => x.rotulo).join() === "Arrecadado,Chegou à Geral,Retido nas congregações,Despesas congregacionais,Dízimos,Ofertas", "os números da área", r.body.numeros);
  r = await ver(areaVazia);
  ok(r.status === 200 && r.body.congregacoes.length === 0 && r.body.linhas.length === 0, "a área cujo escopo não acha congregação: nada (nunca a igreja toda)", r.body);

  console.log("== a congregação: só a dela; o mês pedido ==");
  r = await ver(local);
  ok(r.status === 200 && confere(r.body.linhas, [`${VILA}|${A1}`], false) && !JSON.stringify(r.body).includes(OUTRA.Nome), "a congregação: só a linha dela", r.body.linhas);
  r = await ver(local, { ate: tela(A1) });
  ok(r.status === 200 && r.body.ate === A1 && r.body.meses[0] === FORA && r.body.meses[12] === A1 && r.body.linhas.length === 2 && r.body.linhas[0].mes === FORA
    && r.body.linhas[0].arrecadado === 30000, "o mês anterior pedido: a janela anda e o de 13 meses atrás entra", r.body);
  r = await ver(geral, { ate: tela(A2) });
  ok(r.status === 200 && r.body.linhas.map(chave).join() === `${VILA}|${FORA},${CENTRAL}|${A2}`, "a Geral com o mês retrasado: o de agora e o anterior saem", r.body.linhas);
  let mesOk = true;
  for (const ate of ["2026-13", "2999-01", "2019-12", "2026-1", "out", `${tela(A1)}-01`, "'; DROP TABLE FinRepasses; --", "x".repeat(5000)]) {
    const rm = await ver(local, { ate });
    if (rm.status !== 422 || rm.body.mensagem !== "Mês inválido.") { mesOk = false; console.log("  mês:", ate.slice(0, 30), rm.status); }
  }
  ok(mesOk, "o mês que não existe, o do futuro, o de antes de 2020 e o lixo: 422 \"Mês inválido.\"");
  let semQuebra = true;
  for (const ate of LIXO) {
    const rm = await chamar(H, { metodo: "GET", token: geral, query: ate === undefined ? {} : { ate } });
    if (![200, 422].includes(rm.status)) { semQuebra = false; console.log("  lixo no mês:", JSON.stringify(ate).slice(0, 30), rm.status); }
  }
  ok(semQuebra, `lixo no mês (${LIXO.length} tipos): só 200 ou 422, nunca 500`);
  ok((await retrato()) === antes, "nenhuma leitura gravou nada");

  console.log("== guardar e apagar: o gráfico é da pessoa e do nível ==");
  r = await guardar(geral, { nome: "  Os 60%   da Geral ", montagem: { ...MONTAGEM, extra: "<b>x</b>" } });
  ok(r.status === 201 && r.body.sucesso === true && r.body.guardado.nome === "Os 60% da Geral" && JSON.stringify(r.body.guardado.montagem) === JSON.stringify(MONTAGEM)
    && r.body.guardados.length === 1 && r.body.mensagem === "\"Os 60% da Geral\" está em Meus gráficos.", "guardar: 201, o nome limpo, só os 4 campos da montagem", r.body);
  const ID1 = r.body.guardado.id;
  const gravado = await um(`SELECT MembroId, Nivel, Nome, Config FROM FinGraficosGuardados WHERE GraficoId = ${ID1}`);
  ok(Number(gravado.MembroId) === TESOUREIRO_GERAL && gravado.Nivel === "geral" && !gravado.Config.includes("extra"), "no banco: a pessoa, o nível e a montagem sem o campo a mais", gravado);
  r = await ver(geral);
  ok(r.body.guardados.length === 1 && r.body.guardados[0].id === ID1, "a lista volta na tela da pessoa", r.body.guardados);
  r = await ver(conselhoGeral);
  ok(r.body.guardados.length === 1, "a mesma pessoa no mesmo nível (pelo Conselho) vê o dela", r.body.guardados);
  r = await ver(conselhoLocal);
  ok(r.body.guardados.length === 0, "outra pessoa na Igreja toda não vê o gráfico de quem guardou", r.body.guardados);
  r = await guardar(geral, { nome: "Os 60% da Geral", montagem: MONTAGEM });
  ok(r.status === 422 && r.body.mensagem === "Você já tem um gráfico chamado \"Os 60% da Geral\". Dê outro nome.", "o nome repetido: 422", r.body);
  r = await guardar(local, { nome: "Os 60% da Geral", montagem: MONTAGEM });
  ok(r.status === 422 && r.body.mensagem === "Escolha de 1 a 4 números da lista.", "a congregação não guarda os números da Geral", r.body);
  r = await guardar(local, { nome: "O meu mês", montagem: { numeros: ["arrecadado", "chegou"], jeito: "linhas", periodo: "ano", por: "total" } });
  ok(r.status === 201 && r.body.guardados.length === 1, "a congregação guarda os dela", r.body);
  const ID_LOCAL = r.body.guardado.id;
  r = await ver(area);
  ok(r.body.guardados.length === 0, "a mesma pessoa na tela da área não vê o que guardou na congregação (o nível de cada um)", r.body.guardados);
  for (let i = 2; i <= 8; i++) {
    r = await guardar(geral, { nome: `Gráfico ${i}`, montagem: { ...MONTAGEM, jeito: ["barras", "linhas", "faixas"][i % 3] } });
    if (r.status !== 201) ok(false, `o ${i}º gráfico`, r.body);
  }
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinGraficosGuardados WHERE MembroId = ${TESOUREIRO_GERAL} AND Nivel = N'geral'`)) === 8, "8 gráficos guardados");
  r = await guardar(geral, { nome: "O nono", montagem: MONTAGEM });
  ok(r.status === 422 && r.body.mensagem === "Você já tem 8 gráficos guardados: apague um antes de guardar outro.", "o 9º: 422", r.body);

  const antesDoApagar = await retrato();
  const n404 = await apagar(geral, { id: 2147483000 });
  ok(n404.status === 404 && n404.body.mensagem === "Registro não encontrado.", "apagar o que não existe: 404", n404.body);
  const deOutro = await apagar(conselhoLocal, { id: ID1 });
  ok(igual(deOutro, n404), "apagar o gráfico de outra pessoa: o mesmo 404", deOutro);
  const deOutroNivel = await apagar(area, { id: ID_LOCAL });
  ok(igual(deOutroNivel, n404), "apagar o da congregação pela tela da área: o mesmo 404", deOutroNivel);
  let idsOk = true;
  for (const id of LIXO) {
    const ra = await apagar(geral, id === undefined ? {} : { id });
    if (!igual(ra, n404)) { idsOk = false; console.log("  id:", JSON.stringify(id).slice(0, 30), ra.status); }
  }
  ok(idsOk, `lixo no id (${LIXO.length} tipos): o mesmo 404`);
  ok((await retrato()) === antesDoApagar, "nenhum apagar recusado mexeu no banco");
  r = await apagar(geral, { id: String(ID1) });
  ok(r.status === 200 && r.body.guardados.length === 7 && !r.body.guardados.some((x) => x.id === ID1) && r.body.mensagem === "O gráfico saiu de Meus gráficos.",
    "apagar o próprio: sai da lista (sobram 7)", r.body);
  r = await guardar(geral, { nome: "Os 60% da Geral", montagem: MONTAGEM });
  ok(r.status === 201 && r.body.guardados.length === 8, "com um a menos, guarda de novo (o mesmo nome volta a valer)", r.body);

  console.log("== lixo no guardar ==");
  await q(`DELETE FROM FinGraficosGuardados WHERE MembroId = ${TESOUREIRA_LOCAL}`);
  let montOk = true, nomeOk = true;
  const antesDoLixo = await retrato();
  for (const montagem of LIXO) {
    const rg = await guardar(local, montagem === undefined ? { nome: "Lixo" } : { nome: "Lixo", montagem });
    if (rg.status !== 422) { montOk = false; console.log("  montagem:", JSON.stringify(montagem).slice(0, 30), rg.status); }
  }
  for (const [campo, valores] of [["numeros", LIXO], ["jeito", LIXO], ["periodo", LIXO], ["por", [...LIXO, "area"]]]) {
    for (const v of valores) {
      const m = { numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "total" };
      if (v === undefined) delete m[campo]; else m[campo] = v;
      const rg = await guardar(local, { nome: "Lixo", montagem: m });
      if (rg.status !== 422) { montOk = false; console.log(`  ${campo}:`, JSON.stringify(v).slice(0, 30), rg.status); }
    }
  }
  ok(montOk, "lixo na montagem e em cada campo dela (e o \"por área\" na congregação): sempre 422");
  ok((await retrato()) === antesDoLixo, "nenhuma montagem recusada gravou nada");
  for (const nome of LIXO) {
    const rg = await guardar(local, nome === undefined ? { montagem: { numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "total" } }
      : { nome, montagem: { numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "total" } });
    if (rg.status === 201) {
      const t = await escalar(`SELECT Nome FROM FinGraficosGuardados WHERE GraficoId = ${rg.body.guardado.id}`);
      // eslint-disable-next-line no-control-regex
      if (typeof nome !== "string" || /[\u0000-\u001f\u202e]/.test(t) || t.length > 40) { nomeOk = false; console.log("  nome aceito:", JSON.stringify(nome).slice(0, 30)); }
      await apagar(local, { id: rg.body.guardado.id });
    } else if (rg.status !== 422) { nomeOk = false; console.log("  nome:", JSON.stringify(nome).slice(0, 30), rg.status); }
  }
  ok(nomeOk, "lixo no nome: 422, ou 201 só com um nome de verdade (sem controle, sem o invisível, até 40)");
  r = await guardar(local, { nome: "\u202elixo", montagem: { numeros: ["arrecadado"], jeito: "barras", periodo: "mes", por: "total" } });
  ok(r.status === 422 && /Dê um nome/.test(r.body.mensagem), "o nome com o caractere que vira o texto: 422", r.body);

  console.log("== a bateria de segurança ==");
  const antesDaBateria = await retrato();
  r = await chamar(H, { metodo: "GET" });
  ok(r.status === 401, "sem sessão: 401", r.body);
  r = await chamar(H, { acao: "guardar", metodo: "POST", corpo: { nome: "x", montagem: MONTAGEM } });
  ok(r.status === 401, "guardar sem sessão: 401", r.body);
  const p1 = await ver(semFinanceiro), p2 = await chamar(H, { acao: "nada", metodo: "GET", token: semFinanceiro }), p3 = await apagar(semFinanceiro, { id: ID_LOCAL });
  ok(p1.status === 403 && igual(p1, p2) && igual(p1, p3), "sem \"financeiro\" nem \"conselho_fiscal\": o mesmo 403 em tudo, até na ação que não existe", [p1, p2, p3]);
  for (const [acao, metodo, esperado] of [["", "POST", 405], ["", "DELETE", 405], ["guardar", "GET", 405], ["apagar", "GET", 405], ["guardar", "PUT", 405],
    ["nada", "GET", 404], ["constructor", "GET", 404], ["__proto__", "POST", 404]]) {
    r = await chamar(H, { acao, metodo, token: geral, corpo: {} });
    ok(r.status === esperado, `${metodo} ${acao || "(a lista)"}: ${esperado}`, r.body);
  }
  ok((await retrato()) === antesDaBateria, "nenhuma chamada da bateria gravou nada");
  ok(!JSON.stringify(await ver(geral)).match(/SELECT |mssql|tedious|node_modules/), "nenhuma resposta vaza texto interno");

  fim("e2e-215 (Monte o seu gráfico)");
})().catch((e) => { console.error(e); process.exit(1); });
