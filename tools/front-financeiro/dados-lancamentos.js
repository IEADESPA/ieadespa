// dados-lancamentos.js — a API simulada do lançamento de dízimos e ofertas (financeiro/lancamentos/*), para o navegador.js e as fotos do
// construído. Os dados são os do desenho aprovado (r24-lancamento: Vila Nova, bloco 1.403, quarta 02/12/2026), todos de mentira. A planilha, a
// tira e os totais saem da REGRA DE VERDADE (api/shared/finLancamentos.js: montarPlanilha, tiraDoBloco, totaisDoMes), e o salvar confere cada
// linha com a mesma regra do servidor (validarLinha, excecaoNaPlanilha): o formato e as recusas são os reais.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finLancamentos.js"));
const regraPix = require(path.join(__dirname, "..", "..", "api", "shared", "finDizimoDigital.js"));
const regraRepasse = require(path.join(__dirname, "..", "..", "api", "shared", "finRepasses.js"));

const HOJE = "2026-12-02";
const MES = "2026-12-01";
const milhar = (n) => Number(n).toLocaleString("pt-BR");

// os membros do cadastro (a procura da Igreja inteira: só o nome, o número e a congregação)
const MEMBROS = [
  { membroId: 700087, nome: "Carlos Eduardo Souza", congregacao: "Vila Nova" },
  { membroId: 700276, nome: "Lídia Martins", congregacao: "Vila Nova" },
  { membroId: 700128, nome: "Maria Oliveira", congregacao: "Vila Nova" },
  { membroId: 700311, nome: "Ana Beatriz Moreira", congregacao: "Cidade Jardim" },
  { membroId: 700390, nome: "Débora Cristina Alves", congregacao: "Vila Nova" },
  { membroId: 700412, nome: "Marta Oliveira Lima", congregacao: "Bela Vista" },
  { membroId: 700455, nome: "Mário Sérgio Costa", congregacao: "Betel" }
];
const nomeDo = (id) => (MEMBROS.find((m) => m.membroId === id) || {}).nome || null;

// as congregações do seletor (a Área 2 do desenho e mais duas áreas), com a situação de agora
const CONGREGACOES = [
  { id: 2, nome: "Vila Nova", numero: 2, area: "Área 2", situacao: { texto: "1 folha do mês posterior sem o nome e o valor", tom: "pend" } },
  { id: 3, nome: "Cidade Jardim", numero: 3, area: "Área 2", situacao: { texto: "em dia", tom: "ok" } },
  { id: 4, nome: "Monte Sião", numero: 4, area: "Área 2", situacao: { texto: "1 folha sem destino", tom: "pend" } },
  { id: 5, nome: "Bela Vista", numero: 5, area: "Área 2", situacao: { texto: "em dia", tom: "ok" } },
  { id: 6, nome: "Jardim das Oliveiras", numero: 6, area: "Área 2", situacao: { texto: "em dia", tom: "ok" } },
  { id: 7, nome: "Nova Esperança", numero: 7, area: "Área 2", situacao: { texto: "em dia", tom: "ok" } },
  { id: 8, nome: "Betel", numero: 8, area: "Área 2", situacao: { texto: "em dia", tom: "ok" } },
  { id: 11, nome: "Central", numero: 11, area: "Área 1", situacao: { texto: "em dia", tom: "ok" } },
  { id: 12, nome: "Boas Novas", numero: 12, area: "Área 3", situacao: { texto: "em dia", tom: "ok" } }
];

// o bloco 1.403 de Vila Nova (70.151 a 70.200): novembro 70.151 a 70.160; a 70.161 e a 70.162 marcadas "mês posterior" em novembro; a 70.163
// e a 70.164 somaram em novembro; dezembro da 70.165; a 70.168 arrancada
const lanc = (folha, dia, referente, mesSoma, tipo, forma, valor, extra = {}) => ({
  folha, dia, referente, mesSoma, tipo, forma, valor, voluntaria: null, membroId: null, membro: null, nome: null, pelaGeral: false, corrigida: false, ...extra
});
function lancamentosIniciais() {
  const l = [];
  for (let f = 70151; f <= 70160; f++) l.push(lanc(f, "2026-11-20", "ESTE_MES", "2026-11-01", "DIZIMO", "PIX", 10000, { membroId: 700128, membro: "Maria Oliveira" }));
  l.push(lanc(70161, "2026-11-28", "MES_POSTERIOR", MES, null, null, null));
  l.push(lanc(70162, "2026-11-29", "MES_POSTERIOR", MES, "DIZIMO", "PIX", 28000, { membroId: 700276, membro: "Lídia Martins" }));
  l.push(lanc(70163, "2026-11-30", "ESTE_MES", "2026-11-01", "DIZIMO", "ESPECIE", 15000, { membroId: 700390, membro: "Débora Cristina Alves" }));
  l.push(lanc(70164, "2026-11-30", "ESTE_MES", "2026-11-01", "OFERTA_CULTO", "ESPECIE", 9000));
  l.push(lanc(70165, "2026-12-01", "ESTE_MES", MES, "DIZIMO", "PIX", 32000, { voluntaria: 3000, membroId: 700128, membro: "Maria Oliveira" }));
  l.push(lanc(70166, "2026-12-01", "ESTE_MES", MES, "OFERTA_CULTO", "ESPECIE", 48650));
  l.push(lanc(70167, "2026-12-01", "ESTE_MES", MES, "DIZIMO", "PIX", 41000, { membroId: 700311, membro: "Ana Beatriz Moreira" }));
  l.push(lanc(70169, "2026-12-02", "ESTE_MES", MES, "DIZIMO", "ESPECIE", 19400, { membroId: 700390, membro: "Débora Cristina Alves" }));
  l.push(lanc(70170, "2026-12-02", "ESTE_MES", MES, "OFERTA_VOLUNTARIA", "ESPECIE", 5000, { nome: "Paulo Henrique Dias" }));
  return l;
}
const EXCECOES = [{ folha: 70168, destino: "ARRANCADA", observacao: "rasgou ao preencher", dia: "2026-12-01" }];
const FAIXA = { saidaId: 31, blocoId: 1403, bloco: 1403, de: 70151, ate: 70200, aberta: true, blocoDe: 70151, blocoAte: 70200 };

/** a planilha como o servidor responde (finLancamentosDb.planilha), com a regra de verdade; com `reaberto` (#159), dezembro já não se lança (o
 *  relatório foi mandado e o repasse aceito) e o Conselho Fiscal o reabriu: a Geral (só ela) corrige as folhas lançadas nele (`corrigivel`) */
//  #187 (17/12/2026): `semBloco`, a congregação sem bloco entregue (a planilha vem vazia, sem a próxima folha e sem a tira, como o servidor);
//  `producao`, a produção antes da virada (o servidor manda o dia em que se começa, `lancaAPartirDe`, pela regra de verdade, e nada se lança);
//  `maisBlocos` (#316), outras entregas de Vila Nova com recibo em branco, e `bloco`, o escolhido na tela; o usado por último é o do lançamento mais novo
//  `acabaNa` (o portão do #193), a entrega que acaba nessa folha: lançada ela, o bloco acabou (sem a próxima folha), com as linhas do mês
function planilha(estado, congregacao, podeLancar, reaberto = false, geral = false, { semBloco = false, producao = false, acabaNa = null, maisBlocos = [], bloco = null, voltou = false } = {}) {
  const lancamentos = semBloco ? [] : estado.lancamentos, excecoes = semBloco ? [] : estado.excecoes;
  const faixa = { ...FAIXA, ...(acabaNa ? { ate: acabaNa } : {}), ...(voltou ? { aberta: false } : {}) };
  const faixas = semBloco ? [] : [faixa, ...maisBlocos].map((x) => ({ ...x, uso: lancamentos.reduce((u, l, i) => (l.folha >= x.blocoDe && l.folha <= x.blocoAte ? i + 1 : u), 0) }));
  const p = regra.montarPlanilha({ faixas, lancamentos, excecoes, lancadasSemDados: [], mes: MES, escolhido: bloco });
  const daTira = faixas.find((x) => p.proxima && x.blocoId === p.proxima.blocoId) || faixa;
  const tira = semBloco ? null : regra.tiraDoBloco({
    bloco: { blocoId: daTira.blocoId, numero: daTira.bloco, primeiraFolha: daTira.blocoDe, ultimaFolha: daTira.blocoAte },
    lancamentos, excecoes, lancadasSemDados: [], proxima: p.proxima, mes: MES, comecaEm: daTira.de
  });
  if (tira) delete tira.blocoId;
  const aPartirDe = regra.lancaAPartirDe(HOJE, { homologacao: !producao });
  // o dízimo digital (incremento 4): a lançada que veio do Pix leva a marca; as reservadas ainda sem valor vão em `ligadas`
  const pix = digitaisDaPlanilha(estado, congregacao.id);
  const doReaberto = (l) => reaberto && geral && podeLancar && l.situacao === "lancada";
  const limpa = ({ blocoId, saidaId, ...l }) => ({ ...l, ...(pix.pixLigado.has(l.folha) ? { pixLigado: true } : {}), ...(doReaberto(l) ? { corrigivel: true } : {}) });
  return {
    sucesso: true, congregacao: { id: congregacao.id, nome: congregacao.nome, area: congregacao.area }, mes: MES, hoje: HOJE, podeLancar,
    lancavel: podeLancar && !reaberto && !aPartirDe, lancaAPartirDe: aPartirDe, mandouAnterior: false, diaPadrao: HOJE, comeca: p.comeca, proxima: p.proxima ? { folha: p.proxima.folha, bloco: p.proxima.bloco } : null,
    blocos: p.blocos.map((b) => ({ primeiraFolha: b.blocoDe, ultimaFolha: b.blocoAte, proxima: b.folha })), marcadasNoAnterior: p.marcadasNoAnterior, linhas: p.linhas.map(limpa), totais: regra.totaisDoMes(lancamentos, MES), tira,
    paraLigar: pix.paraLigar, ligadas: pix.ligadas
  };
}

/** a área acompanha (finLancamentosDb.area) */
function area() {
  // a "Entrega" (o jeito do repasse, M1) sai da regra de verdade: finRepasses.entregaTexto
  const e = (nMes, nAnterior, ultimoDia) => regraRepasse.entregaTexto({ nMes, nAnterior, ultimoDia });
  const c = (id, nome, ultimo, lancado, folhas, agora, precisa, entrega) => ({ id, nome, ultimoLancamento: ultimo, lancadoNoMes: lancado, folhasNoMes: folhas, agora, precisa, entrega });
  const lista = [
    c(2, "Vila Nova", "2026-11-20T14:15:00.000Z", 739050, 38, { bloco: 1401, folha: 70099 }, [], e(2, 3, null)),
    c(3, "Cidade Jardim", "2026-11-19T19:40:00.000Z", 812000, 41, { bloco: 1388, folha: 69446 }, [], e(1, 2, null)),
    c(4, "Monte Sião", "2026-11-18T13:00:00.000Z", 64000, 6, { bloco: 1395, folha: 69777 }, ["1 folha sem destino"], e(0, 0, null)),
    c(5, "Bela Vista", "2026-11-19T14:30:00.000Z", 395000, 22, { bloco: 1403, folha: 70162 }, ["1 folha do mês posterior sem o nome e o valor"], e(2, 2, null)),
    c(6, "Jardim das Oliveiras", "2026-11-18T21:00:00.000Z", 210000, 15, { bloco: 1377, folha: 68830 }, [], e(1, 2, null)),
    c(7, "Nova Esperança", "2026-11-20T11:40:00.000Z", 184000, 12, { bloco: 1380, folha: 68998 }, [], e(1, 1, "2026-11-30")),
    c(8, "Betel", "2026-11-14T13:20:00.000Z", 240000, 16, { bloco: 1410, folha: 71214 }, [], e(3, 4, null))
  ];
  return { sucesso: true, mes: "2026-11-01", congregacoes: lista,
    resumo: { congregacoes: lista.length, lancaram: lista.filter((x) => x.folhasNoMes > 0).length, total: lista.reduce((s, x) => s + x.lancadoNoMes, 0), precisam: lista.filter((x) => x.precisa.length).length } };
}

/** os casos do dízimo digital (incremento 4, r22 e r24), todos de mentira:
 *  - "trava": o José Carvalho e o Marcos Antônio Reis esperando a tesouraria (2 Pix: a planilha não se salva); a Helena Prado ligada à 70.171 (a
 *    próxima folha, vem preenchida); a 70.162 da Lídia veio do Pix ligado (o chip);
 *  - "ligada": só a Helena ligada à 70.171 e a Lídia na 70.162 (sem trava);
 *  - "r22": o exemplo do desenho r22 (sexta 20/11/2026, bloco 1.401, o último lançamento na 70.086): a Helena e o José esperando e o Pix de outubro
 *    da Helena já no recibo 70.044 (os pares do r22). */
const PIX = {
  trava: [
    { id: 41, membroId: 700204, membro: "José Carvalho", valor: 22000, pixEm: "2026-12-01T07:50", situacao: "INFORMADO" },
    { id: 42, membroId: 700233, membro: "Marcos Antônio Reis", valor: 15000, pixEm: "2026-12-02T08:10", situacao: "INFORMADO" },
    { id: 40, membroId: 700501, membro: "Helena Prado", valor: 35000, pixEm: "2026-11-30T21:12", situacao: "LIGADO", folha: 70171, bloco: 1403 },
    { id: 39, membroId: 700276, membro: "Lídia Martins", valor: 28000, pixEm: "2026-11-29T10:20", situacao: "LIGADO", folha: 70162, bloco: 1403 }
  ],
  ligada: [
    { id: 40, membroId: 700501, membro: "Helena Prado", valor: 35000, pixEm: "2026-11-30T21:12", situacao: "LIGADO", folha: 70171, bloco: 1403 },
    { id: 39, membroId: 700276, membro: "Lídia Martins", valor: 28000, pixEm: "2026-11-29T10:20", situacao: "LIGADO", folha: 70162, bloco: 1403 }
  ],
  r22: [
    { id: 51, membroId: 700501, membro: "Helena Prado", valor: 35000, pixEm: "2026-11-18T21:12", situacao: "INFORMADO" },
    { id: 52, membroId: 700204, membro: "José Carvalho", valor: 22000, pixEm: "2026-11-19T07:50", situacao: "INFORMADO" },
    { id: 50, membroId: 700501, membro: "Helena Prado", valor: 35000, pixEm: "2026-10-17T09:30", situacao: "LIGADO", folha: 70044, bloco: 1400, lancada: true }
  ]
};
// o bloco do exemplo r22 (1.401: 70.051 a 70.100; o último lançamento na 70.086, terça 17/11)
const R22 = { hoje: "2026-11-20", mes: "2026-11-01", bloco: 1401, de: 70051, ate: 70100, ultimo: { folha: 70086, dia: "2026-11-17" } };

/** o que a planilha mostra do dízimo digital: os Pix esperando, as folhas reservadas ainda não lançadas e as lançadas que vieram do Pix */
function digitaisDaPlanilha(estado, congregacaoId) {
  const lancadas = new Set(estado.lancamentos.filter((x) => x.valor !== null).map((x) => x.folha));
  const daqui = estado.digitais.filter((d) => congregacaoId === 2);
  return {
    paraLigar: daqui.filter((d) => d.situacao === "INFORMADO").length,
    ligadas: daqui.filter((d) => d.situacao === "LIGADO" && d.folha >= FAIXA.de && d.folha <= FAIXA.ate && !lancadas.has(d.folha))
      .map((d) => ({ folha: d.folha, membroId: d.membroId, membro: d.membro, valor: d.valor })).sort((a, b) => a.folha - b.folha),
    pixLigado: new Set(daqui.filter((d) => d.situacao === "LIGADO" && lancadas.has(d.folha)).map((d) => d.folha))
  };
}

/** a API de financeiro/dizimo-digital (FinDizimoDigital), com a regra pura de verdade (finDizimoDigital.js) */
function responderDigital(estado, nivel, metodo, u, corpo) {
  const p = u.pathname, q = u.searchParams;
  const r22 = estado.casoPix === "r22";
  const geral = nivel === "geral", podeLigar = nivel !== "area" || (estado.tesoureiroDe !== null && [u.searchParams.get("congregacaoId"), corpo && corpo.congregacaoId].some((x) => Number(x) === estado.tesoureiroDe));
  const lancadas = new Set(estado.lancamentos.filter((x) => x.valor !== null).map((x) => x.folha));
  const ehLancada = (folha) => (r22 ? folha <= R22.ultimo.folha || folha === 70044 : lancadas.has(folha));
  const faixa = r22 ? { de: R22.de, ate: R22.ate, bloco: R22.bloco } : { de: FAIXA.de, ate: FAIXA.ate, bloco: 1403 };
  const congregacaoDe = (v) => {
    const id = v ? Number(v) : nivel === "local" ? 2 : null;
    if (id === null) return null;
    const c = CONGREGACOES.find((x) => x.id === id);
    if (!c || (nivel === "local" && id !== 2) || (nivel === "area" && c.area !== "Área 2")) return false;
    return c;
  };
  const conferir = (folha, c) => {
    const n = milhar(folha);
    if (folha < faixa.de || folha > faixa.ate) return { ok: false, mensagem: `A folha ${n} não é de um bloco em uso por ${c.nome}.` };
    if (ehLancada(folha)) return { ok: false, mensagem: `A folha ${n} já está lançada: confira no papel a próxima folha em branco.` };
    if (!r22 && estado.excecoes.some((x) => x.folha === folha)) return { ok: false, mensagem: `A folha ${n} está marcada como arrancada: escolha outra folha em branco.` };
    if (estado.digitais.some((d) => d.folha === folha)) return { ok: false, mensagem: `A folha ${n} já está ligada a outro dízimo por Pix.` };
    return { ok: true, bloco: faixa.bloco };
  };
  if (p === "/api/financeiro/dizimo-digital" && metodo === "GET") {
    const c = congregacaoDe(q.get("congregacaoId"));
    if (c === false) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
    if (!c) return { corpo: { sucesso: true, congregacao: null, podeLigar } };
    const daqui = c.id === 2 ? estado.digitais : [];
    const ordem = [...daqui].sort((a, b) => (a.situacao === "INFORMADO" ? 0 : 1) - (b.situacao === "INFORMADO" ? 0 : 1)
      || (a.situacao === "INFORMADO" ? a.pixEm.localeCompare(b.pixEm) : b.pixEm.localeCompare(a.pixEm)));
    const ultimo = r22 ? R22.ultimo : (() => { const l = estado.lancamentos.filter((x) => x.valor !== null).sort((a, b) => b.folha - a.folha)[0]; return l ? { folha: l.folha, dia: l.dia } : null; })();
    return { corpo: { sucesso: true, congregacao: { id: c.id, nome: c.nome, area: c.area }, podeLigar, mes: r22 ? R22.mes : MES, hoje: r22 ? R22.hoje : HOJE,
      paraLigar: daqui.filter((d) => d.situacao === "INFORMADO").length, ultimoLancamento: c.id === 2 ? ultimo : null, blocos: c.id === 2 ? [faixa.bloco] : [],
      noMesNaIgreja: r22 ? 2 : estado.digitais.filter((d) => d.pixEm >= MES && d.situacao !== "EXCLUIDO").length,
      digitais: ordem.map((d) => ({ id: d.id, membro: d.membro, valor: d.valor, pixEm: d.pixEm, situacao: d.situacao, passo: regraPix.passoDe(d.situacao),
        folha: d.folha ?? null, bloco: d.bloco ?? null, lancada: d.folha ? ehLancada(d.folha) : false, pelaGeral: !!d.pelaGeral, motivo: d.motivo ?? null })) } };
  }
  if (p === "/api/financeiro/dizimo-digital/area" && metodo === "GET") {
    const daArea = CONGREGACOES.filter((c) => c.area === "Área 2");
    const mes = r22 ? R22.mes : MES;
    const congregacoes = daArea.map((c) => { const d = c.id === 2 ? estado.digitais : []; return { id: c.id, nome: c.nome,
      noMes: d.filter((x) => x.pixEm >= mes && x.situacao !== "EXCLUIDO").length, paraLigar: d.filter((x) => x.situacao === "INFORMADO").length }; })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return { corpo: { sucesso: true, mes, congregacoes, resumo: { noMes: congregacoes.reduce((s2, c) => s2 + c.noMes, 0), paraLigar: congregacoes.reduce((s2, c) => s2 + c.paraLigar, 0) },
      noMesNaIgreja: r22 ? 2 : estado.digitais.filter((d) => d.pixEm >= mes && d.situacao !== "EXCLUIDO").length } };
  }
  const SO = "Quem liga o dízimo por Pix é a congregação ou a Tesouraria Geral por ela; a área acompanha.";
  if (p === "/api/financeiro/dizimo-digital/folha" && metodo === "GET") {
    if (!podeLigar) return { status: 403, corpo: { sucesso: false, mensagem: SO } };
    const c = congregacaoDe(q.get("congregacaoId"));
    if (!c) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
    const f = regraPix.folhaParaLigar(Number(q.get("folha")));
    if (!f) return { status: 422, corpo: { sucesso: false, mensagem: "Digite o número da folha do recibo de papel." } };
    const x = conferir(f, c);
    return { corpo: x.ok ? { sucesso: true, folha: f, livre: true, bloco: x.bloco } : { sucesso: true, folha: f, livre: false, mensagem: x.mensagem } };
  }
  if ((p === "/api/financeiro/dizimo-digital/ligar" || p === "/api/financeiro/dizimo-digital/excluir" || p === "/api/financeiro/dizimo-digital/desligar") && metodo === "POST") {
    if (!podeLigar) return { status: 403, corpo: { sucesso: false, mensagem: SO } };
    estado.pedidosPix.push({ acao: p.slice(p.lastIndexOf("/") + 1), corpo });
    const d = estado.digitais.find((x) => x.id === corpo.id);
    if (!d) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    if (p.endsWith("/desligar")) {
      // a decisão dele de 03/12 (I7): desligar com o motivo; o Pix volta a esperar, sem a folha (a regra de verdade: validarDesligamento)
      if (d.situacao !== "LIGADO") return { status: 409, corpo: { sucesso: false, mensagem: d.situacao === "EXCLUIDO" ? "Este Pix já foi excluído." : "Este Pix não está ligado a uma folha." } };
      const v = regraPix.validarDesligamento(corpo);
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const folha = d.folha;
      Object.assign(d, { situacao: "INFORMADO", folha: null, bloco: null, pelaGeral: false, lancada: false });
      return { corpo: { sucesso: true, mensagem: `Pix desligado da folha ${milhar(folha)}: corrija a folha e ligue o Pix à folha certa. O membro é avisado do motivo.` } };
    }
    if (d.situacao !== "INFORMADO") return { status: 409, corpo: { sucesso: false, mensagem: d.situacao === "LIGADO" ? `Este Pix já foi ligado à folha ${milhar(d.folha)}.` : "Este Pix já foi excluído." } };
    if (p.endsWith("/excluir")) {
      const v = regraPix.validarExclusao(corpo);
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      Object.assign(d, { situacao: "EXCLUIDO", motivo: v.motivo });
      return { corpo: { sucesso: true, mensagem: "Pix excluído. O membro é avisado do motivo." } };
    }
    const f = regraPix.folhaParaLigar(corpo.folha);
    if (!f) return { status: 422, corpo: { sucesso: false, mensagem: "Digite o número da folha do recibo de papel." } };
    const x = conferir(f, CONGREGACOES.find((c) => c.id === 2));
    if (!x.ok) return { status: 422, corpo: { sucesso: false, mensagem: x.mensagem, folha: f } };
    Object.assign(d, { situacao: "LIGADO", folha: f, bloco: x.bloco, pelaGeral: geral });
    return { corpo: { sucesso: true, mensagem: `Pix ligado à folha ${milhar(f)}: ao lançar, ela vem preenchida.`, folha: f, bloco: x.bloco } };
  }
  return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
}

/**
 * A API de financeiro/lancamentos e de financeiro/dizimo-digital para uma página: `nivel` (geral, area, local), `opcoes` ({ pix: "trava" | "ligada" |
 * "r22" }). Devolve { estado, responder }: responder(metodo, URL, corpo) → { status?, corpo } ou null (não é destas rotas).
 * #202 (o M4 do portão do #193): `excecoesExtra`, folhas marcadas a mais (a aba Folhas marca qualquer folha livre da entrega, sem ordem); `tirar`,
 * folhas que voltam a ficar em branco (a exceção desfeita pela Geral no bloco cheio).
 */
function apiLancamentos(nivel, opcoes = {}) {
  const estado = { lancamentos: lancamentosIniciais().filter((l) => !(opcoes.tirar || []).includes(l.folha)),
    excecoes: [...EXCECOES.map((x) => ({ ...x })), ...(opcoes.excecoesExtra || [])], correcoes: {}, salvos: [], pedidosPix: [],
    casoPix: opcoes.pix || null, digitais: (PIX[opcoes.pix] || []).map((x) => ({ ...x })) };
  estado.tesoureiroDe = opcoes.tesoureiroDe || null;
  /** #265: a área acompanha; quem também é o tesoureiro de uma congregação dela lança por essa, e só por essa (a regra é a do servidor, provada no jest) */
  const lancaPor = (id) => nivel !== "area" || (estado.tesoureiroDe !== null && Number(id) === estado.tesoureiroDe);
  const responder = (metodo, u, corpo) => {
    const p = u.pathname, q = u.searchParams;
    if (p.startsWith("/api/financeiro/dizimo-digital")) return responderDigital(estado, nivel, metodo, u, corpo);
    if (!p.startsWith("/api/financeiro/lancamentos")) return null;
    if (p === "/api/financeiro/lancamentos/congregacoes" && metodo === "GET") {
      if (opcoes.congregacoes) return { corpo: { sucesso: true, congregacoes: opcoes.congregacoes } };   // #332
      const lista = nivel === "geral" ? CONGREGACOES : nivel === "area" ? CONGREGACOES.filter((c) => c.area === "Área 2") : CONGREGACOES.filter((c) => c.id === 2);
      return { corpo: { sucesso: true, congregacoes: lista } };
    }
    if (p === "/api/financeiro/lancamentos/membros" && metodo === "GET") {
      const t = (q.get("procura") || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
      const digitos = t.replace(/\./g, "");
      if (!/^\d+$/.test(digitos) && t.length < 2) return { corpo: { sucesso: true, membros: [] } };
      const sem = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      // a mesma ordem do servidor (procurarMembros): primeiro quem começa pelo que se digitou, depois o resto, cada parte pelo nome
      const comeca = (m) => (sem(m.nome).startsWith(t) ? 0 : 1);
      const achados = MEMBROS.filter((m) => (/^\d+$/.test(digitos) ? String(m.membroId).startsWith(digitos) : sem(m.nome).includes(t)))
        .sort((a, b) => comeca(a) - comeca(b) || a.nome.localeCompare(b.nome, "pt-BR"))
        .slice(0, 8);
      return { corpo: { sucesso: true, membros: achados } };
    }
    if (p === "/api/financeiro/lancamentos/area" && metodo === "GET") return { corpo: area() };
    if (p === "/api/financeiro/lancamentos" && metodo === "GET") {
      const id = q.get("congregacaoId") ? Number(q.get("congregacaoId")) : nivel === "local" ? 2 : null;
      if (id === null) return { corpo: { sucesso: true, congregacao: null, mes: MES, podeLancar: lancaPor(null) } };
      const c = CONGREGACOES.find((x) => x.id === id);
      if (!c || (nivel === "local" && id !== 2) || (nivel === "area" && c.area !== "Área 2")) return { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };
      return { corpo: planilha(estado, c, lancaPor(c.id), !!opcoes.reaberto, nivel === "geral", { semBloco: !!opcoes.semBloco, producao: !!opcoes.producao, acabaNa: opcoes.acabaNa || null,
        maisBlocos: opcoes.maisBlocos, bloco: Number(q.get("bloco")) || null, voltou: !!opcoes.voltou }) };
    }
    if (p === "/api/financeiro/lancamentos/historico" && metodo === "GET") {
      const f = Number(q.get("folha"));
      const l = estado.lancamentos.find((x) => x.folha === f);
      if (!l) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      return { corpo: { sucesso: true, folha: f, lancamento: { dia: l.dia, referente: l.referente, mesSoma: l.mesSoma, pelaGeral: l.pelaGeral,
        registradoPor: "Rute Santos", registradoEm: `${l.dia}T12:40:00.000Z`, preenchidoPor: null, preenchidoEm: null }, correcoes: estado.correcoes[f] || [] } };
    }
    if (p === "/api/financeiro/lancamentos/salvar" && metodo === "POST") {
      if (!lancaPor(corpo.congregacaoId)) return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança é a congregação ou a Tesouraria Geral por ela; a área acompanha." } };
      estado.salvos.push(corpo);
      // a API de mentira roda como a homologação: antes da virada, o dia de 2026 vale (os dados são de 02/12/2026; na produção, o servidor recusa
      // 2026 desde o F1 de 10/12/2026, provado no jest de finLancamentos), como em dados-tesouro.js
      const d = regra.diaDoLancamento(corpo.dia, HOJE, false, null, { homologacao: true });
      if (!d.ok) return { status: 422, corpo: { sucesso: false, mensagem: d.mensagem } };
      const pl = digitaisDaPlanilha(estado, 2).paraLigar;
      if (pl) {
        return { status: 422, corpo: { sucesso: false, paraLigar: pl,
          mensagem: `${pl === 1 ? "Há 1 dízimo por Pix para ligar" : `Há ${pl} dízimos por Pix para ligar`}: ligue cada um à folha do recibo de papel (ou exclua com o motivo) antes de salvar.` } };
      }
      const ligadas = digitaisDaPlanilha(estado, 2).ligadas;
      const linhas = [...corpo.linhas].sort((a, b) => a.folha - b.folha);
      const novos = [], marcas = [];
      for (const l of linhas) {
        const existente = estado.lancamentos.find((x) => x.folha === l.folha);
        if (estado.excecoes.some((x) => x.folha === l.folha)) return { status: 409, corpo: { sucesso: false, mensagem: `A folha ${milhar(l.folha)} está marcada como arrancada.`, folha: l.folha } };
        if (existente && existente.valor !== null) return { status: 409, corpo: { sucesso: false, mensagem: `A folha ${milhar(l.folha)} já foi lançada: para mudar, use Corrigir.`, folha: l.folha } };
        if (l.excecao !== undefined) {
          const v = regra.excecaoNaPlanilha(l);
          if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem, folha: l.folha } };
          marcas.push({ folha: l.folha, destino: v.excecao.destino, observacao: v.excecao.observacao, dia: HOJE });
          continue;
        }
        const doPix = ligadas.find((x) => x.folha === l.folha);
        const v = doPix ? regraPix.linhaDaFolhaLigada(l, doPix, { preencher: !!existente }) : regra.validarLinha(l, { preencher: !!existente });
        if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem, folha: l.folha } };
        novos.push({ ...v.linha, existente, doPix: !!doPix });
      }
      for (const n of novos) {
        const membro = n.membroId ? (nomeDo(n.membroId) || (ligadas.find((x) => x.membroId === n.membroId) || {}).membro || null) : null;
        if (n.existente) Object.assign(n.existente, { tipo: n.tipo, forma: n.forma, valor: n.valor, voluntaria: n.voluntaria, membroId: n.membroId, membro, nome: n.nome });
        else estado.lancamentos.push(lanc(n.folha, d.dia, n.referente, regra.mesSoma(d.dia, n.referente), n.tipo, n.forma, n.valor,
          { voluntaria: n.voluntaria, membroId: n.membroId, membro, nome: n.nome, pelaGeral: nivel === "geral" }));
      }
      estado.excecoes.push(...marcas);
      const todas = [...novos.map((n) => n.folha), ...marcas.map((m) => m.folha)].sort((a, b) => a - b);
      const mensagem = todas.length > 1 ? `${todas.length} folhas salvas (${milhar(todas[0])} a ${milhar(todas[todas.length - 1])}).`
        : marcas.length ? `Folha ${milhar(todas[0])} marcada como ${marcas[0].destino.toLowerCase()}.` : `Folha ${milhar(todas[0])} salva.`;
      return { corpo: { sucesso: true, mensagem, folhas: todas } };
    }
    if (p === "/api/financeiro/lancamentos/corrigir" && metodo === "POST") {
      if (!lancaPor(corpo.congregacaoId)) return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança é a congregação ou a Tesouraria Geral por ela; a área acompanha." } };
      const l = estado.lancamentos.find((x) => x.folha === corpo.folha);
      if (!l) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      const v = regra.validarCorrecao(corpo);
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      if (!regra.mudancas(l, v.campos).length) return { status: 422, corpo: { sucesso: false, mensagem: "Nada mudou: confira os campos." } };
      const lado = (x, quem) => ({ tipo: x.tipo, forma: x.forma, valor: x.valor, voluntaria: x.voluntaria, membroId: x.membroId, quem });
      const antes = lado(l, l.membro || l.nome);
      Object.assign(l, v.campos, { membro: v.campos.membroId ? nomeDo(v.campos.membroId) : null, corrigida: true });
      (estado.correcoes[l.folha] = estado.correcoes[l.folha] || []).push({ antes, depois: lado(l, l.membro || l.nome), motivo: v.motivo, por: "Rute Santos", em: "2026-12-02T13:05:00.000Z" });
      return { corpo: { sucesso: true, mensagem: `Folha ${milhar(l.folha)} corrigida.` } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Ação inválida." } };
  };
  return { estado, responder };
}

module.exports = { apiLancamentos, MEMBROS, HOJE };
