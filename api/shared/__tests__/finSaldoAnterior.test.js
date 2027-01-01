// #339 (30/12/2026): o "Saldo anterior" como ENTRADA COMUM em todo centro de custo: os departamentos e as secretarias (que já tinham a entrada), os 3
// centros do tesouro e o caixa de cada congregação. Nos relatórios ele aparece separado: o que havia em dezembro não é receita do ano. Aqui, as regras
// puras (finCentros, finTesouro, finSaldos, finContador) e a migração 239 no texto; no banco e nas rotas, o e2e-339. Dados de mentira.
const fs = require("fs");
const path = require("path");
const C = require("../finCentros");
const T = require("../finTesouro");
const S = require("../finSaldos");
const K = require("../finContador");

const c = (reais) => Math.round(reais * 100);
const HOJE = "2027-01-25";
const CENTROS = new Map([[2, { id: 2, tipo: "GERAL", ativo: true }], [21, { id: 21, tipo: "DEPARTAMENTO", ativo: true }],
  [40, { id: 40, tipo: "CONGREGACAO", ativo: true }], [41, { id: 41, tipo: "CONGREGACAO", ativo: false }]]);
const SALDO = { categoria: "ANTERIOR", valor: "850,00", dia: "2027-01-25" };
const contexto = { centros: CENTROS, hoje: HOJE };

describe("lançar o saldo anterior: a mesma entrada em todo centro", () => {
  test.each([
    ["o departamento", C.validarEntrada, 21], ["o tesouro", T.validarEntrada, 2], ["a congregação", C.validarEntradaDaCongregacao, 40]
  ])("%s: a opção pronta, sem precisar dizer de onde veio", (_, validar, centro) => {
    expect(validar({ ...SALDO, centro }, contexto)).toEqual({ ok: true, centro, dia: HOJE, categoria: "ANTERIOR", valor: c(850), descricao: null });
    for (const valor of ["", "0,00", "-850,00", "− 850,00", null]) {
      expect(validar({ ...SALDO, centro, valor }, contexto)).toEqual({ ok: false, mensagem: "Digite o valor da entrada, como 300,00." });
    }
    expect(validar({ ...SALDO, centro, dia: "2026-12-31" }, contexto).ok).toBe(false);   // o de 2026 não se lança: o dia é de janeiro
    expect(validar({ ...SALDO, centro, categoria: "OUTRA" }, contexto)).toEqual({ ok: false, mensagem: "Diga de onde veio a entrada." });
  });
  test("cada conjunto só aceita os centros dele", () => {
    expect(T.validarEntrada({ ...SALDO, centro: 40 }, contexto)).toEqual({ ok: false, mensagem: "Escolha o centro de custo da Geral." });
    for (const centro of [2, 21, 41, 99, "40", null]) {
      expect(C.validarEntradaDaCongregacao({ ...SALDO, centro }, contexto)).toEqual({ ok: false, mensagem: "Escolha a congregação." });
    }
  });
  test("a oferta de culto e as mensalidades são só dos departamentos (a da congregação passa pela folha e pela divisão)", () => {
    for (const categoria of ["OFERTA_CULTO", "MENSALIDADES", "DIZIMO", undefined]) {
      const recusa = { ok: false, mensagem: "Escolha o tipo da entrada: outra entrada ou saldo anterior." };
      expect(C.validarEntradaDaCongregacao({ ...SALDO, centro: 40, categoria }, contexto)).toEqual(recusa);
      expect(T.validarEntrada({ ...SALDO, centro: 2, categoria }, contexto)).toEqual(recusa);
    }
  });
  test("a linha do livro diz \"Saldo anterior\"", () => {
    expect(C.linhaDoLivro({ tipo: "ENTRADA", categoria: "ANTERIOR", descricao: null })).toEqual({ titulo: "Saldo anterior", sub: "" });
  });
  test("o painel dos departamentos: o saldo anterior não conta em \"Entrou em janeiro\", e a linha de baixo diz", () => {
    const n = (o) => C.numerosDoPainel({ saldo: c(1150), entrou: c(300), saiu: 0, nEntradas: 1, nSaidas: 0, mes: "2027-01-01", ...o })[1];
    expect(n({ anteriores: true })).toEqual({ valor: c(300), rotulo: "Entrou em janeiro", sub: "1 entrada, fora o saldo anterior", tom: "azul" });
    expect(n({}).sub).toBe("1 entrada");
  });
});

describe("a \"Outra entrada\" escrita \"Saldo anterior\": o servidor grava como saldo anterior, em todo centro", () => {
  const { E_SALDO_ANTERIOR, NAO_E_SALDO_ANTERIOR } = require("./_exemplosSaldoAnterior");
  const CONJUNTOS = [["o departamento", C.validarEntrada, 21], ["o tesouro", T.validarEntrada, 2], ["a congregação", C.validarEntradaDaCongregacao, 40]];
  const outra = (validar, centro, descricao) => validar({ ...SALDO, centro, categoria: "OUTRA", descricao }, contexto);
  test.each(CONJUNTOS)("%s: sem ligar para acento, maiúscula nem espaço; o que foi escrito fica", (_, validar, centro) => {
    for (const texto of E_SALDO_ANTERIOR) {
      expect([texto, outra(validar, centro, texto)]).toEqual([texto, expect.objectContaining({ ok: true, categoria: "ANTERIOR", valor: c(850) })]);
    }
    expect(outra(validar, centro, "Saldo de dezembro da congregação").descricao).toBe("Saldo de dezembro da congregação");
    expect(outra(validar, centro, " SALDO  ANTERIOR. ").descricao).toBeNull();   // só repetiria o título da linha
  });
  test.each(CONJUNTOS)("%s: a devolução de saldo e as parecidas continuam outra entrada", (_, validar, centro) => {
    for (const texto of NAO_E_SALDO_ANTERIOR) expect([texto, outra(validar, centro, texto)]).toEqual([texto, expect.objectContaining({ ok: true, categoria: "OUTRA", descricao: texto })]);
  });
  test("só a \"Outra entrada\" muda: a oferta de culto e as mensalidades ficam como a pessoa escolheu", () => {
    for (const categoria of ["OFERTA_CULTO", "MENSALIDADES"]) expect(C.validarEntrada({ ...SALDO, centro: 21, categoria, descricao: "Saldo anterior" }, contexto).categoria).toBe(categoria);
  });
});

describe("o caixa da congregação: a entrada da Geral, fora da folha e da divisão", () => {
  const LIVRO = { abertura: null, pix: [{ dia: "2027-01-05", valor: c(100), n: 1 }], entregas: [], acertos: [], despesas: [],
    partes: [{ id: 1, dia: "2027-01-25", de: "2027-01-01", ate: "2027-01-20", recibo: "2027-0001", parteGeral: c(60), fixas: 0 }],
    entradas: [{ id: 70, dia: "2027-01-25", titulo: "Saldo anterior", detalhe: "", valor: c(850), estornado: false, estornavel: true, arquivo: null }] };
  test("a linha soma no caixa e a parte da Geral não muda", () => {
    const e = S.extrato(LIVRO);
    expect(e.saldo).toBe(c(890));
    expect(e.linhas.map((l) => [l.tipo, l.valor])).toEqual([["pix", c(100)], ["entrada", c(850)], ["parte", -c(60)]]);
    expect(e.linhas[1]).toEqual({ tipo: "entrada", de: "2027-01-25", ate: "2027-01-25", dia: "25/01", titulo: "Saldo anterior", detalhe: "lançado pela Tesouraria Geral",
      detalheLocal: "lançado pela Tesouraria Geral", valor: c(850), saldo: c(950), movimento: { id: 70, estornado: false, estornavel: true, arquivo: null } });
  });
  test("o estorno é a linha contrária, com o motivo; o caixa volta ao que era", () => {
    const e = S.extrato({ ...LIVRO, partes: [], entradas: [{ ...LIVRO.entradas[0], estornado: true, estornavel: false },
      { id: 71, dia: "2027-01-25", titulo: "Estorno", detalhe: "era de outra congregação", valor: -c(850), estornado: false, estornavel: false, arquivo: null }] });
    expect(e.saldo).toBe(c(100));
    expect(e.linhas.map((l) => [l.titulo, l.detalhe, l.valor])).toEqual([["Pix na conta geral", "1 Pix lançado", c(100)],
      ["Saldo anterior", "lançado pela Tesouraria Geral", c(850)], ["Estorno", "era de outra congregação", -c(850)]]);
  });
  test("a lista: o último movimento diz o que foi; as despesas do mês partem do caixa com a entrada", () => {
    const e = S.extrato({ ...LIVRO, partes: [] });
    expect(S.itemDaLista({ id: 40, nome: "Vila Nova", extrato: e, comEla: 0, atrasado: false })).toMatchObject({ naGeral: c(950), sub: "saldo anterior em 25/01",
      ultimo: "25/01 · saldo anterior: + R$ 850,00" });
    expect(S.despesasNoMes({ ...LIVRO, partes: [] }, [], "2027-02-01").inicio).toBe(c(950));
    expect(S.despesasNoMes({ ...LIVRO, partes: [] }, [], "2027-01-01").inicio).toBe(0);
  });
});

describe("o contador: o saldo anterior aparece separado e não é receita do ano", () => {
  const da = { centro: "UMADESPA", grupo: "departamentos", centroId: 7 };
  const oferta = { ...da, id: 5, dia: "2027-01-15", tipo: "ENTRADA", valor: c(300), descricao: "Oferta de culto" };
  const saldo = { ...da, id: 6, dia: "2027-01-25", tipo: "ENTRADA", anterior: true, valor: c(850), descricao: "Saldo anterior" };
  const estorno = { ...da, id: 7, dia: "2027-02-03", tipo: "ESTORNO", estornoDe: "ENTRADA", anterior: true, valor: -c(850), descricao: "era de outro" };
  const nada = { repasses: [], despesas: [] };
  test("o resultado: só a oferta é receita; o saldo anterior vai no campo dele, já sem o estornado", () => {
    expect(K.resultado({ ...nada, movimentos: [oferta, saldo] })).toMatchObject({ totalReceitas: c(300), superavit: c(300), saldoAnterior: c(850) });
    expect(K.resultado({ ...nada, movimentos: [oferta, saldo, estorno] })).toMatchObject({ totalReceitas: c(300), saldoAnterior: 0 });
    expect(K.resultado({ ...nada, movimentos: [oferta] }).saldoAnterior).toBe(0);
  });
  test("o livro diário não o traz como entrada; o razão mostra a linha dele no dia em que entrou", () => {
    expect(K.diario({ ...nada, movimentos: [oferta, saldo, estorno] }).map((x) => x.tipo)).toEqual(["Entrada"]);
    const z = K.razao({ centros: [{ id: 7, nome: "UMADESPA" }], movimentos: [saldo, estorno, oferta], saldosAntes: new Map() })[0];
    expect(z.linhas.map((l) => [l.dia, l.tipo, l.saldo])).toEqual([["2027-01-15", "Entrada", c(300)], ["2027-01-25", "Saldo anterior", c(1150)],
      ["2027-02-03", "Estorno de saldo anterior", c(300)]]);
  });
  test("os balancetes: o saldo do centro conta com ele a partir do mês em que entrou, sem virar receita", () => {
    const b = K.balancetes({ ...nada, meses: ["2027-01", "2027-02"], movimentos: [oferta, { ...saldo, dia: "2027-02-01" }], centros: [{ id: 7, nome: "UMADESPA" }], saldosAntes: new Map() });
    expect(b.map((x) => [x.resultado.totalReceitas, x.resultado.saldoAnterior, x.saldos[0].saldo])).toEqual([[c(300), 0, c(300)], [0, c(850), c(1150)]]);
  });
});

describe("a migração 239: a trava da entrada aceita o saldo anterior (roda a cada deploy)", () => {
  const TEXTO = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "239_financeiro_saldo_anterior.sql"), "utf8");
  const norm = (t) => t.replace(/\s+/g, " ").trim();
  const VOLTA = norm((TEXTO.match(/\/\* VOLTA-239([\s\S]*?)VOLTA-239 \*\//) || [])[1] || "");
  const CODIGO = norm(TEXTO.replace(/\/\* VOLTA-239[\s\S]*?VOLTA-239 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n"));
  test("só troca a trava se a de agora ainda não aceita; nenhuma linha é apagada nem mudada", () => {
    expect(CODIGO).toContain("definition LIKE N'%''ANTERIOR''%'");
    expect(CODIGO).toContain("Valor > 0 AND Categoria IS NOT NULL AND Categoria IN ('OFERTA_CULTO', 'MENSALIDADES', 'OUTRA', 'ANTERIOR')");
    expect(CODIGO).not.toMatch(/\bUPDATE\b|\bDELETE\b|DROP (TABLE|COLUMN)/);
  });
  test("a volta para sem mexer em nada se já houver saldo anterior lançado", () => {
    expect(VOLTA).toContain("IF EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Categoria = N'ANTERIOR') THROW 50239");
  });
});
