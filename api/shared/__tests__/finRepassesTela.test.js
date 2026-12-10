// O repasse e o recibo do repasse (FASE 10, Financeiro, parte 5; rodada 27, "r27-repasse", opção 1): os textos e as contas da TELA
// (front/src/financeiro/repasses.ts), como o desenho escreve. O arquivo .ts é carregado direto (o Node tira os tipos, como em importarTela.test.js),
// com os textos comuns de front/src/financeiro/lancamentos.ts e a ida ao servidor simulada.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "folhaTxt", "nomeDoMes", "NomeDoMes", "diaComSemana"];
const NOMES = ["valorDigitado", "periodoComAno", "quandoFoi", "folhasDoPeriodo", "reciboCurto", "cartoesDoMes", "contaEspecie", "resumoDaArea", "linhasDaArea",
  "linhaDoMesLocal", "textoEsperando", "reciboDoServidor", "reciboPrevisto"];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const pedir = () => { throw new Error("sem servidor no teste"); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const js = semTipos("repasses.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, URL, ...lanc });
}
const T = carregar();
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);

const rep = (o) => ({ id: 1, numero: 1, mes: "2026-11-01", de: "2026-11-01", ate: "2026-11-10", periodo: "01 a 10/11", dizimos: 0, ofertaCulto: 0, ofertaVoluntaria: 0,
  lancado: 570000, pix: 0, nPix: 0, especie: 0, nFolhas: 0, primeiraFolha: null, ultimaFolha: null, vaiLevar: 0, ultimo: false, situacao: "ACEITO", mandadoPor: "Rute Santos",
  mandadoEm: "2026-11-10T18:00:00Z", pelaGeral: false, entregue: 0, recebido: 570000, recibo: "2026-0412", aceitoPor: "João da Silva", aceitoEm: "2026-11-10T18:40:00Z",
  fechamento: null, ...o });

describe("o valor digitado (a espécie: o zero vale)", () => {
  test.each([["1.110,00", 111000], ["0", 0], ["0,00", 0], ["410", 41000], ["3.100,5", 310050], [" 12,30 ", 1230]])("%s → %s", (v, c) => expect(T.valorDigitado(v)).toBe(c));
  test.each(["", "abc", "1,234", "-5", "1.10,00", "12.3"])("%s não vale", (v) => expect(T.valorDigitado(v)).toBeNull());
});

describe("os textos do período, do quando e das folhas", () => {
  test("o período com o ano", () => {
    expect(T.periodoComAno("2026-11-21", "2026-11-30")).toBe("21 a 30/11/2026");
    expect(T.periodoComAno("2026-11-10", "2026-11-10")).toBe("10/11/2026");
  });
  test("o quando (a hora de Belém)", () => expect(T.quandoFoi("2026-12-03T13:20:00Z")).toBe("quinta, 03/12/2026, 10h20"));
  test("as folhas do período", () => {
    expect(T.folhasDoPeriodo({ primeiraFolha: 70128, ultimaFolha: 70164, nFolhas: 35 })).toBe("da 70.128 à 70.164, 35 folhas");
    expect(T.folhasDoPeriodo({ primeiraFolha: 70128, ultimaFolha: 70128, nFolhas: 1 })).toBe("a 70.128, 1 folha");
    expect(T.folhasDoPeriodo({ primeiraFolha: null, ultimaFolha: null, nFolhas: 0 })).toBe("nenhuma folha");
  });
  test("o recibo curto", () => { expect(T.reciboCurto("2026-0412")).toBe("0412"); expect(T.reciboCurto(null)).toBe(""); });
});

describe("os repasses do mês, no alto (a Geral)", () => {
  test("os aceitos com o recibo e o valor; o que espera é o de agora (o último diz)", () => {
    const lista = [rep({}), rep({ id: 2, numero: 2, periodo: "11 a 20/11", recibo: "2026-0438", recebido: 592000 }),
      rep({ id: 3, numero: 3, periodo: "21 a 30/11", situacao: "MANDADO", recibo: null, recebido: null, ultimo: true })];
    igual(T.cartoesDoMes(lista), [
      { id: 1, estado: "ok", numero: 1, titulo: "1º repasse · 01 a 10/11", curto: "01 a 10/11", sub: "recibo 0412 · R$ 5.700,00" },
      { id: 2, estado: "ok", numero: 2, titulo: "2º repasse · 11 a 20/11", curto: "11 a 20/11", sub: "recibo 0438 · R$ 5.920,00" },
      { id: 3, estado: "agora", numero: 3, titulo: "3º repasse · 21 a 30/11", curto: "21 a 30/11", sub: "agora · o último do mês" }
    ]);
  });
  test("o que espera e não é o último: só \"agora\"", () => {
    igual(T.cartoesDoMes([rep({ situacao: "MANDADO", recibo: null, recebido: null })])[0].sub, "agora");
  });
  test("o que espera não é o último: vem depois o resto do mês (o r27 da semana)", () => {
    const lista = [rep({}), rep({ id: 2, numero: 2, de: "2026-11-11", ate: "2026-11-20", periodo: "11 a 20/11", situacao: "MANDADO", recibo: null, recebido: null })];
    igual(T.cartoesDoMes(lista)[2], { id: 0, estado: "depois", numero: 3, titulo: "3º repasse · 21 a 30/11", curto: "21 a 30/11", sub: "o último do mês" });
    expect(T.cartoesDoMes(lista)).toHaveLength(3);
  });
  test("sem cartão a mais: quando o último já veio, quando nada espera e quando o período chega ao fim do mês", () => {
    expect(T.cartoesDoMes([rep({ situacao: "MANDADO", ultimo: true, recibo: null, recebido: null })])).toHaveLength(1);
    expect(T.cartoesDoMes([rep({})])).toHaveLength(1);
    expect(T.cartoesDoMes([rep({ ate: "2026-11-30", situacao: "MANDADO", recibo: null, recebido: null })])).toHaveLength(1);
    igual(T.cartoesDoMes([rep({ mes: "2027-02-01", ate: "2027-02-27", situacao: "MANDADO", recibo: null, recebido: null })])[1].curto, "28/02");
  });
});

describe("a espécie contada na hora", () => {
  test("ficou com a congregação", () => igual(T.contaEspecie(152000, 111000), { fica: 41000, bate: false }));
  test("bate", () => igual(T.contaEspecie(310000, 310000), { fica: 0, bate: true }));
  test("sem número digitado: nada fica", () => igual(T.contaEspecie(310000, null), { fica: 310000, bate: false }));
});

describe("a lista da congregação (o lado direito do desenho)", () => {
  test("o aceito: recebido em, o recibo e o valor recebido", () => {
    igual(T.linhaDoMesLocal(rep({})), { titulo: "1º · 01 a 10/11", sub: "recebido em 10/11 · recibo 0412", valor: 570000, aceito: true });
  });
  test("o que espera a Geral: o que vai, em Pix e em espécie", () => {
    igual(T.linhaDoMesLocal(rep({ numero: 3, periodo: "21 a 30/11", situacao: "MANDADO", pix: 338000, vaiLevar: 111000, recibo: null, recebido: null, entregue: null, aceitoEm: null })),
      { titulo: "3º · 21 a 30/11", sub: "vai: Pix 3.380,00 + espécie 1.110,00 · esperando a Geral", valor: 449000, aceito: false });
  });
});

describe("a área acompanha", () => {
  let n = 0;
  const c = (nome, texto, tom) => ({ id: ++n, nome, comoRepassa: "uma vez no mês", repasses: "1 de 1", situacao: { texto, tom }, recebidoNoMes: 0, comEla: 0 });
  const lista = [c("Vila Nova", "fechado em 03/12", "verde"), c("Cidade Jardim", "fechado em 30/11", "verde"), c("Bela Vista", "fechado em 02/12", "verde"),
    c("Jardim das Oliveiras", "esperando a Geral", "ouro"), c("Monte Sião", "falta o último", "azul"), c("Boa Esperança", "atrasado", "verm"),
    c("Água Viva", "fechado em 01/12", "verde"), c("Betel", "fechado em 01/12", "verde")];
  test("os números do alto", () => {
    igual(T.resumoDaArea(lista), { total: 8, fechadas: 5, esperando: 2, aConferir: 1, faltaUltimo: 1, atrasadas: ["Boa Esperança"], nenhum: 0 });
    expect(T.textoEsperando(1, 1)).toBe("1 a conferir e 1 falta o último repasse");
    expect(T.textoEsperando(2, 0)).toBe("2 a conferir");
    expect(T.textoEsperando(0, 3)).toBe("3 faltam o último repasse");
  });
  test("até 6 linhas: as que precisam sempre aparecem (na ordem da lista); o resto das fechadas em uma linha", () => {
    const r = T.linhasDaArea(lista, 6);
    igual(r.linhas.map((x) => x.nome), ["Vila Nova", "Cidade Jardim", "Bela Vista", "Jardim das Oliveiras", "Monte Sião", "Boa Esperança"]);
    expect(r.resto).toBe(2);
    expect(T.linhasDaArea(lista.slice(0, 5), 6).resto).toBe(0);
  });
});

describe("o papel do recibo", () => {
  const um = rep({});
  const dois = rep({ id: 2, numero: 2, de: "2026-11-11", ate: "2026-11-20", periodo: "11 a 20/11", dizimos: 536000, ofertaCulto: 48000, ofertaVoluntaria: 8000, lancado: 592000,
    pix: 282000, nPix: 13, especie: 310000, nFolhas: 32, primeiraFolha: 70096, ultimaFolha: 70127, entregue: 310000, recebido: 592000, recibo: "2026-0438",
    aceitoEm: "2026-11-20T18:51:00Z" });
  test("do servidor: o número inteiro, o período com o ano, as folhas, os repasses do mês até este e o código (o QR só com a 2ª leva)", () => {
    const d = T.reciboDoServidor({ congregacao: { nome: "Vila Nova", area: "Área 2" }, repasse: dois, codigo: "R4VN-27HB",
      doMes: [{ numero: 1, periodo: "01 a 10/11", recebido: 570000, recibo: "2026-0412", situacao: "ACEITO", ultimo: false },
        { numero: 2, periodo: "11 a 20/11", recebido: 592000, recibo: "2026-0438", situacao: "ACEITO", ultimo: false },
        { numero: 3, periodo: "21 a 30/11", recebido: 449000, recibo: "2026-0461", situacao: "ACEITO", ultimo: true }] });
    expect(d.numero).toBe("2026-0438");
    expect(d.periodo).toBe("11 a 20/11/2026");
    expect(d.quem).toBe("Rute Santos");
    expect(d.folhas).toBe("da 70.096 à 70.127, 32 folhas");
    expect(d.mesNome).toBe("novembro");
    expect(d.mesTitulo).toBe("Novembro");
    expect(d.emitido).toBe("em 20/11/2026, às 15h51");
    // o F2 do portão de 10/12/2026 (decisão dele, opção A): a página de conferência só chega na 2ª leva; o código continua impresso, sem QR nem endereço
    expect(d.codigo).toBe("R4VN-27HB");
    expect(d).not.toHaveProperty("qr");
    expect(d).not.toHaveProperty("endereco");
    igual(d.doMes, [{ periodo: "01 a 10/11", valor: 570000, nota: "recibo 0412" }, { periodo: "11 a 20/11", valor: 592000, nota: "este recibo" }]);
    expect(d.nRepasses).toBe(2);
    expect(d.entregue).toBe(310000);
  });
  test("a prévia do 4º passo: o número previsto, a espécie digitada e sem QR", () => {
    const esperando = { ...rep({ id: 3, numero: 3, de: "2026-11-21", ate: "2026-11-30", periodo: "21 a 30/11", situacao: "MANDADO", ultimo: true, pix: 338000, nPix: 12,
      especie: 152000, nFolhas: 35, primeiraFolha: 70128, ultimaFolha: 70164, entregue: null, recebido: null, recibo: null, aceitoPor: null, aceitoEm: null }),
    pixes: [], reciboPrevisto: "2026-0461", fechamento: { arrecadado: 1652000, despesas: 0, liquido: 1652000, parteGeral: 991200 } };
    const d = T.reciboPrevisto({ congregacao: { id: 2, nome: "Vila Nova", area: "Área 2" }, repasses: [um, dois, esperando], esperando }, 111000, "João da Silva");
    expect(d.numero).toBe("2026-0461");
    expect(d.entregue).toBe(111000);
    expect(d).not.toHaveProperty("qr");
    expect(d).not.toHaveProperty("endereco");
    expect(d.codigo).toBeNull();
    expect(d.emitido).toBe("ao aceitar");
    expect(d.aceitoPor).toBe("João da Silva");
    expect(d.nRepasses).toBe(3);
    igual(d.doMes.map((x) => x.nota), ["recibo 0412", "recibo 0438", "este recibo"]);
    igual(d.fechamento, { arrecadado: 1652000, despesas: 0, liquido: 1652000, parteGeral: 991200 });
  });
});

// O F2 do portão de 10/12/2026 (decisão dele, opção A): a página pública de conferência (/conferir-financeiro.html e a rota dela) só chega na 2ª leva
// (janeiro). Até lá, nada da 1ª leva aponta para ela: o recibo do repasse sai com o código impresso, sem o QR e sem a frase "Este papel é verdadeiro?".
describe("o recibo não aponta para a conferência que só chega na 2ª leva", () => {
  const RAIZ = path.join(__dirname, "..", "..", "..");
  const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");
  test("o servidor do repasse não monta endereço nem QR", () => {
    for (const arq of [["api", "FinRepasses", "index.js"], ["api", "shared", "finRepassesDb.js"]]) {
      const s = ler(...arq);
      expect(s).not.toMatch(/conferir-financeiro/);
      expect(s).not.toMatch(/gerarMatriz|caminhoDoQr|qrDoCodigo|urlDoCodigo/);
    }
  });
  test("o papel do recibo: o código impresso, sem o QR e sem a frase da conferência", () => {
    const s = ler("front", "src", "financeiro", "telas", "repasses", "ReciboPapel.svelte");
    expect(s).not.toMatch(/Este papel é verdadeiro/);
    expect(s).not.toMatch(/d\.qr|d\.endereco|<svg/);
    expect(s).toMatch(/\{d\.codigo \?\? "····-····"\}/);
    expect(ler("front", "src", "financeiro", "repasses.ts")).not.toMatch(/conferir-financeiro/);
  });
  test("as telas do repasse não prometem o QR", () => {
    for (const tela of ["Mandar.svelte", "Receber.svelte", "VerRecibo.svelte"]) expect(ler("front", "src", "financeiro", "telas", "repasses", tela)).not.toMatch(/QR/);
  });
});
