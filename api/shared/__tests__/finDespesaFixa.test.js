// A despesa FIXA sai ANTES de dividir os 60% e 40% (issue #217; o sim dele em 22/12/2026, com a Conta 1: 3.000,00 − 900,00 = 2.100,00; a Geral
// 1.260,00 e a congregação 840,00). A fixa paga vai consumindo os repasses na ordem, até ser coberta; nunca fica negativa; o repasse já aceito não se
// refaz; a do mês fechado entra no seguinte e a maior que o mês passa para os seguintes. Dados de mentira.
const RP = require("../finRepasses");
const RT = require("../finRateio");
const S = require("../finSaldos");
const F = require("../finFechamentoMes");

const c = (reais) => Math.round(reais * 100);

/** o aceite de cada repasse, na ordem, como o finRepassesDb faz: as fixas pagas até ali ([{ id, mes, valor }]) cobertas uma a uma */
function aceites(repasses, fixas) {
  const falta = fixas.map((f) => ({ ...f, falta: f.valor }));
  const antes = {};
  return repasses.map((r) => {
    const { total, partes } = RP.cobrirFixas({ trouxe: r.trouxe, pendentes: falta.filter((f) => f.mes <= r.mes && f.falta > 0) });
    for (const p of partes) falta.find((f) => f.id === p.id).falta -= p.valor;
    const sobrou = r.trouxe - total;
    const geral = RT.parteDoRepasse({ antes: antes[r.mes] || 0, trouxe: sobrou });
    antes[r.mes] = (antes[r.mes] || 0) + sobrou;
    return { ...r, fixas: total, sobrou, geral, congregacao: sobrou - geral, falta: falta.reduce((t, f) => t + f.falta, 0) };
  });
}
const FEV = [{ mes: "2027-02-01", trouxe: c(2000) }, { mes: "2027-02-01", trouxe: c(1000) }];
const linha = (x) => [x.fixas, x.sobrou, x.geral, x.congregacao].map((v) => v / 100);

describe("a fixa sai antes de dividir: as 3 contas do plano aprovado", () => {
  test("Conta 1: o aluguel de 900,00 sai do 1º repasse de fevereiro; o mês: a Geral 1.260,00 e a congregação 840,00", () => {
    const a = aceites(FEV, [{ id: 1, mes: "2027-02-01", valor: c(900) }]);
    expect(a.map(linha)).toEqual([[900, 1100, 660, 440], [0, 1000, 600, 400]]);
    expect(RP.fechamentoDoMes(c(3000), c(900))).toEqual({ arrecadado: c(3000), despesas: c(900), liquido: c(2100), parteGeral: c(1260), provisorio: false });
  });
  test("Conta 2: o aluguel de janeiro chega com janeiro fechado e entra em fevereiro, junto com o de fevereiro: 720,00 e 480,00", () => {
    const a = aceites(FEV, [{ id: 1, mes: "2027-01-01", valor: c(900) }, { id: 2, mes: "2027-02-01", valor: c(900) }]);
    expect(a.map(linha)).toEqual([[1800, 200, 120, 80], [0, 1000, 600, 400]]);
    expect(RP.fechamentoDoMes(c(3000), c(1800))).toMatchObject({ liquido: c(1200), parteGeral: c(720) });
  });
  test("Conta 3: a obra de 4.000,00 consome fevereiro inteiro e acaba no 1º repasse de março (900,00 e 600,00)", () => {
    const a = aceites([...FEV, { mes: "2027-03-01", trouxe: c(2500) }], [{ id: 1, mes: "2027-02-01", valor: c(4000) }]);
    expect(a.map(linha)).toEqual([[2000, 0, 0, 0], [1000, 0, 0, 0], [1000, 1500, 900, 600]]);
    expect(a[2].falta).toBe(0);
    expect(RP.fechamentoDoMes(c(3000), c(3000))).toMatchObject({ liquido: 0, parteGeral: 0 });
  });
  test("a fixa de um mês que ainda não chegou espera o repasse dele", () => {
    const a = aceites(FEV, [{ id: 1, mes: "2027-03-01", valor: c(900) }]);
    expect(a.map((x) => x.fixas)).toEqual([0, 0]);
  });
});

describe("cobrir as fixas com um repasse (centavos)", () => {
  test("na ordem que vieram, até o que o repasse trouxe; a última pode ficar pela metade", () => {
    expect(RP.cobrirFixas({ trouxe: 1000, pendentes: [{ id: 7, falta: 300 }, { id: 9, falta: 900 }, { id: 11, falta: 50 }] }))
      .toEqual({ total: 1000, partes: [{ id: 7, valor: 300 }, { id: 9, valor: 700 }] });
  });
  test("sem fixa, ou com o repasse vazio, nada sai", () => {
    expect(RP.cobrirFixas({ trouxe: 1000, pendentes: [] })).toEqual({ total: 0, partes: [] });
    expect(RP.cobrirFixas({ trouxe: 0, pendentes: [{ id: 7, falta: 300 }] })).toEqual({ total: 0, partes: [] });
  });
});

describe("quem não tem fixa fica idêntico (2.000 meses sorteados)", () => {
  // o sorteio com a semente fixa: o mesmo em toda rodada
  let s = 217;
  const sorte = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  test("sem fixa, a conta de antes: 60% do arrecadado, repasse por repasse; com fixa, arrecadado = fixa + Geral + congregação", () => {
    for (let i = 0; i < 2000; i++) {
      const reps = Array.from({ length: 1 + sorte(5) }, () => ({ mes: "2027-02-01", trouxe: sorte(5) ? sorte(900000) : 0 }));
      const total = reps.reduce((t, r) => t + r.trouxe, 0);
      const sem = aceites(reps, []);
      expect(sem.every((x) => x.fixas === 0)).toBe(true);
      expect(sem.reduce((t, x) => t + x.geral, 0)).toBe(Math.floor((total * 60 + 50) / 100));   // a conta de hoje, escrita à mão
      const com = aceites(reps, Array.from({ length: sorte(4) }, (_, k) => ({ id: k + 1, mes: "2027-02-01", valor: 1 + sorte(600000) })));
      const soma = (k) => com.reduce((t, x) => t + x[k], 0);
      expect(soma("fixas") + soma("geral") + soma("congregacao")).toBe(total);
      expect(com.every((x) => x.geral >= 0 && x.congregacao >= 0)).toBe(true);
      expect(soma("geral")).toBe(RP.fechamentoDoMes(total, soma("fixas")).parteGeral);
    }
  });
});

describe("a mensagem do aceite", () => {
  test("diz quanto saiu antes de dividir; o relatório fecha sem ser provisório", () => {
    expect(RP.mensagemDoAceite({ recibo: "2027-0002", mes: "2027-02-01", congregacao: "Vila Nova", fechamento: RP.fechamentoDoMes(c(3000), c(900)), parte: c(660), fixas: c(900) }))
      .toBe("Recibo 2027-0002. O relatório de fevereiro fechou: a parte da Geral do mês é R$ 1.260,00. Do saldo de Vila Nova saiu agora a parte da Geral deste repasse, R$ 660,00."
        + " Antes de dividir, saíram deste repasse R$ 900,00 de despesas congregacionais.");
    expect(RP.mensagemDoAceite({ recibo: "2027-0001", mes: "2027-02-01", congregacao: "Vila Nova", fechamento: null, parte: 0, fixas: c(2000) }))
      .toBe("Recibo 2027-0001: a espécie entrou no saldo de Vila Nova na Geral. Antes de dividir, saíram deste repasse R$ 2.000,00 de despesas congregacionais.");
  });
});

describe("o caixa da congregação: a linha própria da fixa, no dia do repasse", () => {
  const livro = { abertura: null, pix: [{ dia: "2027-02-10", valor: c(3000), n: 3 }], entregas: [],
    partes: [{ id: 1, dia: "2027-02-10", de: "2027-02-01", ate: "2027-02-10", recibo: "2027-0001", parteGeral: c(660), fixas: c(900) },
      { id: 2, dia: "2027-02-28", de: "2027-02-11", ate: "2027-02-28", recibo: "2027-0002", parteGeral: c(600), fixas: 0 }] };
  test("Conta 1: entram 3.000,00, sai a fixa, sai a parte da Geral e ficam os 840,00 da congregação", () => {
    const e = S.extrato(livro);
    expect(e.linhas.map((l) => [l.dia, l.tipo, l.titulo, l.valor / 100, l.saldo / 100])).toEqual([
      ["10/02", "pix", "Pix na conta geral", 3000, 3000],
      ["10/02", "fixa", "Despesas congregacionais · repasse 01 a 10/02", -900, 2100],
      ["10/02", "parte", "Parte da Geral · repasse 01 a 10/02", -660, 1440],
      ["28/02", "parte", "Parte da Geral · repasse 11 a 28/02", -600, 840]]);
    expect(e.saldo).toBe(c(840));
    expect(e.linhas[1]).toMatchObject({ detalhe: "saem antes de dividir", detalheLocal: "saem antes de dividir" });
  });
  test("o repasse consumido inteiro só tem a linha da fixa, e o último movimento é ela", () => {
    const e = S.extrato({ ...livro, partes: [{ ...livro.partes[0], parteGeral: 0, fixas: c(2000) }] });
    expect(e.linhas.map((l) => l.tipo)).toEqual(["pix", "fixa"]);
    expect(e.ultimo).toEqual({ tipo: "fixa", dia: "2027-02-10", valor: -c(2000) });
    expect(S.itemDaLista({ id: 1, nome: "Vila Nova", extrato: e, comEla: 0, atrasado: false })).toMatchObject({ sub: "despesas congregacionais em 10/02",
      ultimo: "10/02 · despesas congregacionais: − R$ 2.000,00" });
  });
  test("a parte de cada repasse usa o que sobrou dele", () => {
    const p = S.partesDosRepasses([{ id: 1, mes: "2027-02", numero: 1, trouxe: c(2000), fixas: c(900) }, { id: 2, mes: "2027-02", numero: 2, trouxe: c(1000), fixas: 0 }]);
    expect([p.get(1), p.get(2)]).toEqual([c(660), c(600)]);
  });
  test("a reabertura que deixa o mês menor que a fixa devolve a sobra, numa linha própria", () => {
    const e = S.extrato({ ...livro, acertos: [{ id: 5, dia: "2027-03-20", mes: "2027-02", valor: 0, volta: c(100) }] });
    expect(e.linhas[e.linhas.length - 1]).toMatchObject({ tipo: "fixa", titulo: "Despesas congregacionais · acerto de fevereiro", detalhe: "passam para o próximo repasse", valor: c(100), saldo: c(940) });
  });
});

describe("o mês reaberto: o que saiu antes de dividir continua", () => {
  test("Conta 1 com uma folha 100,00 menor: 2.900,00 − 900,00 = 2.000,00, a Geral 1.200,00, e 60,00 voltam pelo acerto", () => {
    const novo = F.relatorioRefeito({ dizimos: c(2900), ofertaCulto: 0, ofertaVoluntaria: 0, despesas: c(900) });
    expect(novo).toMatchObject({ arrecadado: c(2900), despesas: c(900), liquido: c(2000), parteGeral: c(1200), volta: 0 });
    expect(F.acertosDaReabertura([{ congregacaoId: 1, mes: "2027-02", parteGeral: c(1260) }], [{ congregacaoId: 1, mes: "2027-02", ...novo }])[0].diferenca).toBe(-c(60));
  });
  test("o mês que fica menor que a fixa: ela vai só até o arrecadado e o resto volta a esperar o próximo repasse", () => {
    expect(F.relatorioRefeito({ dizimos: c(800), ofertaCulto: 0, ofertaVoluntaria: 0, despesas: c(900) }))
      .toMatchObject({ arrecadado: c(800), despesas: c(800), liquido: 0, parteGeral: 0, volta: c(100) });
  });
  test("a volta sai da última coberta para a primeira", () => {
    expect(RP.devolverFixas({ volta: 500, cobertas: [{ id: 1, valor: 900 }, { id: 2, valor: 300 }] })).toEqual([{ id: 2, valor: 300 }, { id: 1, valor: 200 }]);
    expect(RP.devolverFixas({ volta: 0, cobertas: [{ id: 1, valor: 900 }] })).toEqual([]);
  });
  test("devolver mais do que foi coberto é defeito: para", () => {
    expect(() => RP.devolverFixas({ volta: 1000, cobertas: [{ id: 1, valor: 900 }] })).toThrow();
  });
});

describe("os 3 números da Geral: a fixa que ela pagou e ainda não foi coberta sai do que é dela", () => {
  test("entre pagar e o próximo repasse, a Geral adiantou; coberta, volta", () => {
    expect(S.fixasNaConta({ pagas: c(900), cobertas: 0 })).toEqual({ daGeral: -c(900), dasCongregacoes: 0 });
    expect(S.fixasNaConta({ pagas: c(900), cobertas: c(900) })).toEqual({ daGeral: 0, dasCongregacoes: -c(900) });
    expect(S.fixasNaConta({ pagas: c(4000), cobertas: c(3000) })).toEqual({ daGeral: -c(1000), dasCongregacoes: -c(3000) });
  });
});

// O portão de 22/12/2026: desfeita cada uma destas condições, nada acusava. O valor certo se prova no SQL Server (e2e-217b, "29/03" e "o centavo"); aqui, o
// texto da consulta, para o teste de todo dia também parar.
describe("as condições do dinheiro nas consultas: cada uma desfeita tem de ser acusada", () => {
  const fonte = (nome) => require("fs").readFileSync(require("path").join(__dirname, "..", nome), "utf8").replace(/\s+/g, " ");
  test("só a fixa, só a paga e só até o mês do repasse saem antes de dividir", () => {
    const f = fonte("finRepassesDb.js");
    const pendentes = f.slice(f.indexOf("async function fixasPendentes"), f.indexOf("async function paraLigar"));
    for (const condicao of ["d.CongregacaoId = @c", "d.Situacao = N'PAGA'", "d.Jeito = N'FIXA'", "d.Mes <= @m", "x.Falta > 0"]) expect(pendentes).toContain(condicao);
    expect(pendentes).not.toMatch(/ OR /);
  });
  test("o rateio conta o repasse e os de antes já sem a fixa", () => {
    const f = fonte("finRateioDb.js");
    expect(f).toContain("(r.Dizimos + r.OfertaCulto + r.OfertaVoluntaria - r.Fixas)");
    expect(f).toContain("SUM(a.Dizimos + a.OfertaCulto + a.OfertaVoluntaria - a.Fixas)");
  });
});
