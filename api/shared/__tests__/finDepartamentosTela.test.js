// Os centros de custo dos departamentos e das secretarias (FASE 10, Financeiro, issue #86, aprovado por ele em 03/12/2026): os textos da TELA
// (front/src/financeiro/departamentos.ts): o painel do r21-tesouro, o livro como o extrato do r27 e o cartão de lançar do r21-caixa, passo 3. O
// arquivo .ts é carregado direto (o Node tira os tipos, como em finAberturasTela.test.js), com os textos comuns de lancamentos.ts e saldos.ts e a
// ida ao servidor simulada. Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "financeiro");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const NOMES_LANC = ["reais", "emReais", "diaComSemana", "nomeDoMes", "centavos", "soValor"];
const NOMES = ["subDoTituloDepartamentos", "iconeDoCentro", "barrasDosCentros", "linhaDaEntrada", "linhaDaSaida", "valorComSinal", "tomDoValor",
  "quantasLinhas", "notaDoCentro", "tituloDoCartao", "botaoDoCartao", "rotuloDaDescricao", "precisaDaFoto", "dicaDaFoto", "linhaParaEstornar", "CATEGORIAS_DA_ENTRADA", "subDaLinhaDoLivro", "rotuloDoSaldoDoCentro", "subDoSaldoDoCentro",
  "avisoDaLista", "lerPainelDepartamentos", "lerLivroDoCentro", "lancarNoCentro", "estornarNoCentro", "lerComprovanteDoMovimento", "LIVROS", "CARTOES", "notaDoCartao", "avisoDoAnterior", "tipoQueVale", "VAI_COMO_ANTERIOR", "avisoDoEstorno", "rascunhoNovo"];
const chamadas = [];

function carregar() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  // a ida ao servidor simulada: guarda o endereço pedido
  const pedir = (url) => { chamadas.push(url); return Promise.resolve({ ok: false, status: 0, mensagem: "sem servidor no teste" }); };
  const qs = () => "";
  const lanc = vm.runInNewContext(`${semTipos("lancamentos.ts")}\n;({ ${NOMES_LANC.join(", ")} })`, { pedir, qs });
  const sald = vm.runInNewContext(`${semTipos("saldos.ts")}\n;({ saldoTexto, dm })`, { pedir, qs, ...lanc });
  const js = semTipos("departamentos.ts");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ ${NOMES.join(", ")} })`, { pedir, qs, ...lanc, ...sald });
}
const T = carregar();
const json = (x) => JSON.parse(JSON.stringify(x));
const c = (reais) => Math.round(reais * 100);

describe("o painel (o r21-tesouro)", () => {
  // M5 do portão (03/12/2026): o painel lista as 20 mais novas do mês e avisa quando há mais, com o "Ver todas"
  test("o aviso da lista quando há mais do que as que aparecem", () => {
    expect(T.avisoDaLista(20, 35)).toBe("As 20 mais novas de 35.");
    expect(T.avisoDaLista(5, 5)).toBe("");
    expect(T.avisoDaLista(0, 0)).toBe("");
  });
  test("\"Ver todas\" pede o painel com todas as do mês", async () => {
    chamadas.length = 0;
    await T.lerPainelDepartamentos();
    await T.lerPainelDepartamentos(true);
    expect(chamadas).toEqual(["/financeiro/centros-custo/departamentos", "/financeiro/centros-custo/departamentos?todas=1"]);
  });
  test("a linha de baixo do título", () => {
    expect(T.subDoTituloDepartamentos("2027-01-15", "16h40")).toBe("sexta, 15/01/2027, às 16h40 · os centros de custo dos departamentos e das secretarias");
  });
  test("o ícone de cada centro pela sigla do catálogo (o que não está na lista: as pessoas)", () => {
    expect(["UCADESPA", "UMADESPA", "USADESPA", "UHADESPA", "SEMIADESPA", "Ação da Fé", "EBD", "FAMILIA", "NOVA"].map((s) => T.iconeDoCentro(`${s} · secretaria`)))
      .toEqual(["crianca", "broto", "coracao", "pessoa", "globo", "maos", "livro", "casas", "pessoas"]);
    expect(T.iconeDoCentro("secretaria")).toBe("pessoas");   // o código desconhecido não vai à tela: a linha começa pelo tipo
  });
  test("a barra de cada centro: a parte dele no que está nos centros (no mínimo 3%; o negativo, só o mínimo)", () => {
    const b = T.barrasDosCentros([{ id: 1, saldo: c(750) }, { id: 2, saldo: c(250) }, { id: 3, saldo: -c(100) }, { id: 4, saldo: 0 }]);
    expect(json(b)).toEqual([75, 25, 3, 3]);
    expect(json(T.barrasDosCentros([{ id: 1, saldo: 0 }]))).toEqual([3]);
  });
  test("as entradas e as saídas do mês, como a lista do desenho", () => {
    expect(json(T.linhaDaEntrada({ id: 9, centro: 2, centroNome: "União de Mocidade", dia: "2027-01-10", titulo: "Oferta de culto", sub: "culto de sábado", valor: c(300), estornado: false })))
      .toEqual({ titulo: "Oferta de culto", sub: "União de Mocidade · 10/01 · culto de sábado", valor: "+ 300,00", estornado: false });
    expect(T.linhaDaEntrada({ id: 9, centro: 2, centroNome: "Missões", dia: "2027-01-10", titulo: "Mensalidades", sub: "", valor: c(1240.5), estornado: true }).sub)
      .toBe("Missões · 10/01");
    expect(json(T.linhaDaSaida({ id: 8, centro: 2, centroNome: "União de Mocidade", dia: "2027-01-12", titulo: "aluguel do ônibus", sub: "saída · com o comprovante", valor: -c(4000), estornado: false })))
      .toEqual({ titulo: "aluguel do ônibus", sub: "União de Mocidade · 12/01", valor: "− 4.000,00", estornado: false });
  });
});

describe("o livro (o extrato do r27)", () => {
  test("o valor com o sinal e a cor; o saldo de abertura positivo sem sinal", () => {
    expect([T.valorComSinal(c(300), "ENTRADA"), T.valorComSinal(-c(4000), "SAIDA"), T.valorComSinal(c(3400.5), "ABERTURA"), T.valorComSinal(-c(350), "ABERTURA")])
      .toEqual(["+ 300,00", "− 4.000,00", "3.400,50", "− 350,00"]);
    expect([T.tomDoValor(c(1), "ENTRADA"), T.tomDoValor(-c(1), "SAIDA"), T.tomDoValor(c(1), "ABERTURA"), T.tomDoValor(c(1), "ESTORNO")]).toEqual(["entra", "sai", "", "entra"]);
  });
  test("a linha de baixo de cada linha do livro: só o que tem, sem o separador sobrando (no celular, o dia na frente)", () => {
    const l = (x) => ({ dia: "2027-01-14", sub: "", estornado: false, ...x });
    expect([T.subDaLinhaDoLivro(l({}), false), T.subDaLinhaDoLivro(l({}), true), T.subDaLinhaDoLivro(l({ sub: "culto de sábado" }), true),
      T.subDaLinhaDoLivro(l({ sub: "saída · com o comprovante", estornado: true }), false), T.subDaLinhaDoLivro(l({ estornado: true }), false)])
      .toEqual(["", "14/01", "14/01 · culto de sábado", "saída · com o comprovante · estornada", "estornada"]);
  });
  test("a caixa do saldo do centro, como a \"É dela, na Geral\" do extrato do r27", () => {
    expect([T.rotuloDoSaldoDoCentro("DEPARTAMENTO"), T.rotuloDoSaldoDoCentro("SECRETARIA")]).toEqual(["É do departamento, na Geral", "É da secretaria, na Geral"]);
    expect([T.subDoSaldoDoCentro(false), T.subDoSaldoDoCentro(true)]).toEqual(["a Geral não pode gastar", "a Geral não gasta"]);
    // o livro de um dos 3 centros do tesouro (parte 9, #126): o dinheiro é da Geral; a caixa diz só o saldo do centro
    expect(T.rotuloDoSaldoDoCentro("GERAL")).toBe("O saldo do centro de custo");
    expect([T.subDoSaldoDoCentro(false, "GERAL"), T.subDoSaldoDoCentro(true, "GERAL")]).toEqual(["na conta geral", "na conta geral"]);
  });
  test("o mesmo livro serve aos departamentos e ao tesouro (parte 9, #126): o endereço, a volta, o que se lança e quem lança", () => {
    expect(json(T.LIVROS)).toEqual({
      departamentos: { base: "/financeiro/centros-custo", tituloCelular: "Deptos. e secretarias", voltar: "Todos os departamentos", botaoCelular: "Lançar uma entrada ou uma saída",
        naoLanca: "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral. O Conselho Fiscal confere." },
      tesouro: { base: "/financeiro/tesouro", tituloCelular: "Situação do tesouro", voltar: "Situação do tesouro", botaoCelular: "Lançar uma entrada ou uma saída",
        naoLanca: "Quem lança no tesouro é a Tesouraria Geral. O Conselho Fiscal confere." }
    });
    chamadas.length = 0;
    void T.lerLivroDoCentro(2, null); void T.lerLivroDoCentro(2, null, T.LIVROS.tesouro.base);
    void T.lancarNoCentro("SAIDA", { centro: 2, dia: "2027-01-15", categoria: null, valor: "780,00", descricao: "energia", comprovante: null }, T.LIVROS.tesouro.base);
    void T.estornarNoCentro(9, "em dobro", T.LIVROS.tesouro.base); void T.lerComprovanteDoMovimento(9, T.LIVROS.tesouro.base); void T.estornarNoCentro(9, "em dobro");
    expect(chamadas).toEqual(["/financeiro/centros-custo/livro", "/financeiro/tesouro/livro", "/financeiro/tesouro/saida", "/financeiro/tesouro/estornar",
      "/financeiro/tesouro/comprovante-movimento", "/financeiro/centros-custo/estornar"]);
  });
  test("os três cartões de lançar (#339): o endereço, o que se lança e os tipos da entrada, os mesmos do servidor", () => {
    const C = require("../finCentros");
    expect(Object.keys(T.CARTOES)).toEqual(["departamentos", "tesouro", "congregacoes"]);
    expect(json(Object.values(T.CARTOES)).map((x) => [x.base, x.tipos, x.categorias.map((k) => k.chave)])).toEqual([
      ["/financeiro/centros-custo", ["ENTRADA", "SAIDA"], C.CATEGORIAS.map(([k]) => k)],
      ["/financeiro/tesouro", ["ENTRADA", "SAIDA"], C.CATEGORIAS_DA_GERAL],
      ["/financeiro/saldo-congregacoes", ["ENTRADA"], C.CATEGORIAS_DA_GERAL]]);
  });
  test("a nota do cartão: a da congregação diz que a entrada não passa pela folha nem pela divisão", () => {
    expect(T.notaDoCartao("tesouro", "Convenção")).toBe("Lança na conta geral, no livro de Convenção. Um erro se corrige com estorno, com o motivo.");
    expect(T.notaDoCartao("congregacoes", "Vila Nova")).toBe("Entra inteira no caixa de Vila Nova, na conta geral. Não vai para a folha de recibo, para o relatório do mês nem para a divisão 60/40. Um erro se corrige com estorno, com o motivo.");
  });
  test("o segundo saldo anterior: a tela só avisa, e só quando ele é o escolhido", () => {
    const a = { dia: "2027-01-25", valor: c(850) };
    expect(T.avisoDoAnterior(a, "ANTERIOR").replace(/\s/g, " ")).toBe("Já há um saldo anterior aqui: R$ 850,00, em 25/01. Confira antes de lançar outro.");
    expect([T.avisoDoAnterior(a, "OUTRA"), T.avisoDoAnterior(a, null), T.avisoDoAnterior(null, "ANTERIOR")]).toEqual(["", "", ""]);
    // o saldo antigo pode ser negativo (a congregação que devia à Geral)
    expect(T.avisoDoAnterior({ dia: "2027-01-01", valor: -c(380) }, "ANTERIOR").replace(/\s/g, " ")).toBe("Já há um saldo anterior aqui: − R$ 380,00, em 01/01. Confira antes de lançar outro.");
  });
  test("a \"Outra entrada\" escrita \"Saldo anterior\": a tela reconhece o mesmo que o servidor e diz como vai entrar", () => {
    const C = require("../finCentros"), { E_SALDO_ANTERIOR, NAO_E_SALDO_ANTERIOR } = require("./_exemplosSaldoAnterior");
    for (const texto of [...E_SALDO_ANTERIOR, ...NAO_E_SALDO_ANTERIOR, "", "   "]) {
      expect([texto, T.tipoQueVale("OUTRA", texto)]).toEqual([texto, C.ehSaldoAnterior(texto) ? "ANTERIOR" : "OUTRA"]);
    }
    expect([T.tipoQueVale("OFERTA_CULTO", "saldo anterior"), T.tipoQueVale("ANTERIOR", ""), T.tipoQueVale(null, "saldo anterior")]).toEqual(["OFERTA_CULTO", "ANTERIOR", null]);
    expect(T.VAI_COMO_ANTERIOR).toBe("Vai entrar como saldo anterior: não conta como receita.");
  });
  test("o estorno que deixa o saldo negativo avisa antes; o que não deixa, não", () => {
    expect(T.avisoDoEstorno(c(120), c(500)).replace(/\s/g, " ")).toBe("Com o estorno, o saldo fica negativo: − R$ 380,00. Confira antes.");
    expect([T.avisoDoEstorno(c(500), c(500)), T.avisoDoEstorno(c(900), c(500)), T.avisoDoEstorno(-c(100), -c(50))]).toEqual(["", "", ""]);
  });
  test("quantas linhas: o rodapé das páginas", () => {
    expect(T.quantasLinhas({ pagina: 2, paginas: 2, total: 46, porPagina: 40 })).toBe("41 a 46 de 46 linhas");
    expect(T.quantasLinhas({ pagina: 1, paginas: 1, total: 1, porPagina: 40 })).toBe("1 linha");
    expect(T.quantasLinhas({ pagina: 1, paginas: 1, total: 0, porPagina: 40 })).toBe("nenhuma linha ainda");
  });
  test("a nota do centro: negativo, inativo, nada ainda", () => {
    expect(T.notaDoCentro({ saldo: -c(149.5), ativo: true, total: 4 })).toBe("O livro está negativo: o departamento gastou mais do que tinha na conta geral.");
    expect(T.notaDoCentro({ saldo: c(10), ativo: false, total: 4 })).toBe("Este centro está fechado: o livro fica, e não recebe lançamento.");
    expect(T.notaDoCentro({ saldo: 0, ativo: true, total: 0 })).toBe("Nada no livro ainda: ele começa no primeiro lançamento.");
    expect(T.notaDoCentro({ saldo: c(10), ativo: true, total: 4 })).toBe("");
  });
});

describe("o cartão de lançar (o r21-caixa, passo 3) e o de estornar", () => {
  test("o título, o botão, a descrição e a foto, pelo tipo", () => {
    expect([T.tituloDoCartao("ENTRADA", "Missões"), T.tituloDoCartao("SAIDA", "Missões")]).toEqual(["Lançar uma entrada: Missões", "Lançar uma saída: Missões"]);
    expect([T.botaoDoCartao("ENTRADA"), T.botaoDoCartao("SAIDA")]).toEqual(["Lançar a entrada", "Lançar a saída"]);
    expect([T.rotuloDaDescricao("ENTRADA", "OFERTA_CULTO"), T.rotuloDaDescricao("ENTRADA", "OUTRA"), T.rotuloDaDescricao("SAIDA", null)])
      .toEqual([{ rotulo: "De onde veio", obrig: false }, { rotulo: "De onde veio", obrig: true }, { rotulo: "O que foi pago", obrig: true }]);
    // #339: o saldo anterior já diz o que é: a tela não pergunta de onde veio
    expect(T.rotuloDaDescricao("ENTRADA", "ANTERIOR")).toBeNull();
    expect([T.precisaDaFoto("ENTRADA"), T.precisaDaFoto("SAIDA")]).toEqual([false, true]);
    expect([T.dicaDaFoto("ENTRADA"), T.dicaDaFoto("SAIDA")]).toEqual(["Anexar o comprovante, se tiver (foto ou PDF)", "Tirar ou escolher a foto da nota ou do recibo"]);
  });
  test("os tipos da entrada da tela são os do servidor (o livro aberto sem passar pelo painel)", () => {
    expect(json(T.CATEGORIAS_DA_ENTRADA).map((x) => [x.chave, x.nome])).toEqual(require("../finCentros").CATEGORIAS);
  });
  test("a linha que vai ser estornada, como o cartão mostra", () => {
    expect(json(T.linhaParaEstornar({ id: 5, dia: "2027-01-12", tipo: "SAIDA", titulo: "aluguel do ônibus", sub: "saída · com o comprovante", valor: -c(4000) })))
      .toEqual({ titulo: "aluguel do ônibus", sub: "12/01 · saída · com o comprovante", valor: "− 4.000,00", volta: "Volta ao livro: + 4.000,00" });
    expect(T.linhaParaEstornar({ id: 6, dia: "2027-01-10", tipo: "ENTRADA", titulo: "Oferta de culto", sub: "", valor: c(300) }).volta).toBe("Sai do livro: − 300,00");
  });
});
