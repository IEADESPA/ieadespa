// O Painel de Finanças (issue #323, 30/12/2026): a primeira tela do módulo. Aqui: por onde cada nível entra e o item do menu (estado.svelte.ts), as
// contas e os textos da TELA (front/src/financeiro/painel.ts) e o repasse que espera a Geral, de qualquer mês, na resposta de financeiro/repasses/area.
// Os .ts são carregados direto (o Node tira os tipos, como em finRepassesTela.test.js). A prova do que se vê é a do navegador (SO=painel).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const SRC = path.join(__dirname, "..", "..", "..", "front", "src");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(SRC, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (async function|function|const) /gm, "$1 ");
const rodar = (arq, nomes, mundo = {}) => vm.runInNewContext(`${semTipos(arq)}\n;({ ${nomes.join(", ")} })`, mundo);
const igual = (a, b) => expect(JSON.parse(JSON.stringify(a))).toEqual(b);

// ---- por onde se entra ----
function estado(sessao) {
  const soVer = rodar("financeiro/soVer.ts", ["soVeAsPermissoes"]);
  const nivel = rodar("financeiro/nivel.ts", ["nivelDaPessoa"]);
  return rodar("financeiro/estado.svelte.ts", ["nav", "zerarModulo", "inicioDoNivel", "menuDoNivel", "itemDoMenu", "itemDe", "lerRota", "irItem"],
    { $state: (x) => x, ponte: () => ({ sessao: () => sessao }), document: { querySelector: () => null }, ...soVer, ...nivel });
}
const S = (o) => ({ geral: false, nivel: "CONGREGACAO", permissoes: ["financeiro"], ...o });

describe("a primeira tela de Finanças", () => {
  test.each([
    ["a Tesouraria Geral", S({ geral: true, nivel: "GLOBAL" })],
    ["quem só vê (o Secretário Geral)", S({ geral: true, nivel: "GLOBAL", permissoes: ["financeiro_ver"] })],
    ["a área", S({ nivel: "AREA" })],
    ["a congregação", S({})],
    ["a tesoureira com as despesas", S({ permissoes: ["financeiro", "despesas"] })],
    ["o Conselho Fiscal", S({ permissoes: ["conselho_fiscal"] })]
  ])("%s abre no Painel", (_n, sessao) => {
    const E = estado(sessao);
    E.zerarModulo();
    igual(E.nav.rota, { tela: "painel" });
  });
  test("quem só tem as despesas continua abrindo nelas, e não tem o Painel no menu", () => {
    const E = estado(S({ permissoes: ["pessoas", "despesas"] }));
    E.zerarModulo();
    igual(E.nav.rota, { tela: "saidas" });
    igual(E.menuDoNivel("local", false, "so").flatMap((g) => g.itens.map((i) => i.chave)), ["saidas"]);
  });
  test("o Painel é o primeiro item do menu de cada nível", () => {
    const E = estado(S({}));
    for (const n of ["geral", "area", "local", "conselho"]) expect(E.menuDoNivel(n)[0].itens[0].chave).toBe("painel");
  });
  test("o item do menu abre a tela (não o aviso \"em construção\"), e a casca pode pedi-la", () => {
    const E = estado(S({}));
    E.nav.rota = { tela: "blocos", aba: "livro" };
    E.irItem("painel");
    igual(E.nav.rota, { tela: "painel" });
    expect(E.itemDoMenu(E.nav.rota)).toBe("painel");
    igual(E.lerRota({ tela: "painel" }), { tela: "painel" });
    expect(E.lerRota({ tela: "obra", item: "painel" })).toBeNull();
  });
});

// ---- as contas e os textos ----
const comum = rodar("comum/formato.ts", ["numero", "dataBr"], { Intl });
const { plural } = rodar("financeiro/blocos.ts", ["plural"], comum);
const lanc = rodar("financeiro/lancamentos.ts", ["emReais", "folhaTxt", "nomeDoMes"], { pedir: () => null, qs: () => "" });
const { saldoTexto } = rodar("financeiro/saldos.ts", ["saldoTexto"], { ...lanc, Intl });
const P = rodar("financeiro/painel.ts", ["enumerar", "numerosDaCongregacao", "tarefasDaCongregacao", "numerosDaArea", "linhasDaArea", "numerosDaGeral", "tarefasDaGeral", "numerosDoFechamento", "tarefasDoConselho", "listaCurta"],
  { ...comum, ...lanc, plural, saldoTexto, numerosDoConselho: () => [{ valor: "9", rotulo: "Notas de janeiro", tom: "" }, { valor: "5", rotulo: "Travadas", tom: "verde" }, { valor: "4", rotulo: "Esperando você", tom: "ouro" }] });
const peca = (dados, erro = "") => ({ dados, erro });
const LENDO = peca(null), CAIU = peca(null, "O servidor teve um problema agora.");
const cong = (o = {}) => ({ id: 2, nome: "Vila Nova", ultimoLancamento: null, lancadoNoMes: 0, folhasNoMes: 0, agora: { bloco: 1401, folha: 70051 }, precisa: [], entrega: null, ...o });
const rep = (o = {}) => ({ congregacao: { id: 2, nome: "Vila Nova", area: "Área 2" }, hoje: "2027-01-12", mes: "2027-01-01", naGeral: 0, comEla: 0, fechado: false, esperando: null,
  proximo: { lancado: 0, periodo: "01 a 12/01" }, ...o });
const titulos = (l) => l.map((t) => t.titulo);

describe("o Painel da congregação", () => {
  test("no primeiro dia, com o bloco na mão: diz por onde começar, pelo número do recibo", () => {
    igual(P.tarefasDaCongregacao({ lanc: cong(), rep: rep({ hoje: "2027-01-01" }), livres: 50, hoje: "2027-01-01" }), [
      { chave: "comecar", tom: "verde", icone: "planilha", titulo: "Nenhum lançamento em janeiro ainda", sub: "comece pelo recibo 70.051", rota: { tela: "lancamentos" } }]);
  });
  test("sem bloco: é a primeira coisa, e não manda lançar", () => {
    igual(titulos(P.tarefasDaCongregacao({ lanc: cong({ agora: null }), rep: rep(), livres: 0, hoje: "2027-01-12" })), ["Sem bloco de recibo para lançar"]);
  });
  test("o bloco acabando: até 10 recibos em branco avisa; com 11, não", () => {
    const de = (livres) => titulos(P.tarefasDaCongregacao({ lanc: cong({ folhasNoMes: 40 }), rep: rep(), livres, hoje: "2027-01-12" }));
    igual(de(11), []);
    igual(de(10), ["Só 10 recibos em branco"]);
    igual(de(1), ["Só 1 recibo em branco"]);
  });
  test("o que falta nos lançamentos (o texto do servidor) e o repasse a mandar", () => {
    const l = P.tarefasDaCongregacao({ lanc: cong({ folhasNoMes: 5, precisa: ["1 dízimo por Pix para ligar", "2 folhas sem destino"] }),
      rep: rep({ proximo: { lancado: 123456, periodo: "01 a 12/01" } }), livres: 45, hoje: "2027-01-12" });
    igual(titulos(l), ["1 dízimo por Pix para ligar", "2 folhas sem destino", "Repasse a mandar: R$ 1.234,56"]);
    igual(l.map((t) => t.rota), [{ tela: "lancamentos" }, { tela: "lancamentos" }, { tela: "repasses" }]);
    expect(l[2].sub).toBe("o que foi lançado de 01 a 12/01");
  });
  test("o mês anterior sem o último repasse vem primeiro, e não repete o repasse a mandar", () => {
    const l = P.tarefasDaCongregacao({ lanc: cong({ folhasNoMes: 3, precisa: ["1 folha sem destino"] }), rep: rep({ hoje: "2027-02-04", proximo: { lancado: 5000, periodo: "21 a 31/01" } }),
      livres: 30, hoje: "2027-02-04" });
    igual(titulos(l), ["Falta fechar janeiro: mandar o último repasse", "1 folha sem destino"]);
    expect(l[0].sub).toBe("R$ 50,00 ainda não foram mandados");
  });
  test("com o repasse esperando a Geral, nada a mandar", () => {
    igual(P.tarefasDaCongregacao({ lanc: cong({ folhasNoMes: 3 }), rep: rep({ hoje: "2027-02-04", esperando: { lancado: 9000 }, proximo: null }), livres: 30, hoje: "2027-02-04" }), []);
  });
  test("os números: os do servidor; lendo, o lugar fica à espera; o que falhou, um traço, sem derrubar os outros", () => {
    const n = (r, b) => P.numerosDaCongregacao({ rep: r, livres: b }).map((x) => x.valor);
    igual(n(peca(rep({ naGeral: 1009800, comEla: 152000, proximo: { lancado: 490000, periodo: "" } })), peca(12)), ["R$ 10.098,00", "R$ 4.900,00", "R$ 1.520,00", "12"]);
    igual(n(LENDO, peca(12)), [null, null, null, "12"]);
    igual(n(CAIU, peca(12)), ["—", "—", "—", "12"]);
    // o zero é número, não é "ainda lendo": a congregação sem nenhum recibo em branco (o I-1 do portão)
    igual(P.numerosDaCongregacao({ rep: peca(rep()), livres: peca(0) }).map((x) => [x.valor, x.tom]), [["R$ 0,00", ""], ["R$ 0,00", ""], ["R$ 0,00", ""], ["0", "ouro"]]);
    // o negativo como nas telas de origem (o M-1): "− R$ 50,00" e "falta acertar"
    igual(P.numerosDaCongregacao({ rep: peca(rep({ naGeral: -5000, comEla: -10001 })), livres: peca(12) }).map((x) => [x.valor, x.rotulo, x.tom]).filter((_x, i) => i !== 1 && i !== 3),
      [["− R$ 50,00", "no caixa da congregação", "verm"], ["R$ 100,01", "falta acertar, do dinheiro com a congregação", "verm"]]);
    expect(P.numerosDaCongregacao({ rep: peca(rep({ esperando: { lancado: 9000 }, proximo: null })), livres: peca(1) })[1])
      .toMatchObject({ valor: "R$ 90,00", rotulo: "esperando a Geral conferir" });
  });
});

const area = (congregacoes) => ({ mes: "2027-01-01", congregacoes, resumo: { congregacoes: congregacoes.length, lancaram: 1, total: 700000, precisam: 1 } });
const linhaRep = (id, texto, tom, o = {}) => ({ id, nome: "", comoRepassa: null, repasses: "0", situacao: { texto, tom }, recebidoNoMes: 0, comEla: 0, aConferir: false, ...o });

describe("o Painel da área", () => {
  const l = area([cong({ id: 3, nome: "Betel" }), cong({ id: 4, nome: "Monte Sião", agora: null }), cong({ id: 5, nome: "Rosa de Saron", precisa: ["2 folhas sem destino"] }), cong({ id: 6, nome: "Vila Nova" })]);
  const r = { mes: "2027-01-01", hoje: "2027-01-12", congregacoes: [linhaRep(3, "nenhum repasse ainda", "neutro"), linhaRep(4, "nenhum repasse ainda", "neutro"), linhaRep(5, "falta o último", "azul"), linhaRep(6, "atrasado", "verm")] };
  test("cada congregação com o que está pendente, as pendentes primeiro", () => {
    igual(P.linhasDaArea(l, r).map((x) => [x.nome, x.pendente, x.emDia]), [["Monte Sião", "sem bloco de recibo", false], ["Rosa de Saron", "2 folhas sem destino", false],
      ["Vila Nova", "o último repasse de janeiro", false], ["Betel", "nada pendente", true]]);
  });
  test("na virada do mês, com o anterior aberto, o último repasse diz de que mês é", () => {
    const dez = { mes: "2026-12-01", hoje: "2027-01-02", congregacoes: [linhaRep(3, "falta o último", "azul"), linhaRep(6, "fechado em 01/01", "verde")] };
    expect(P.linhasDaArea(l, dez).find((x) => x.nome === "Betel").pendente).toBe("o último repasse de dezembro");
  });
  test("tudo zerado: os quatro números são zero, nenhum fica à espera", () => {
    const z = { ...area([]), resumo: { congregacoes: 0, lancaram: 0, total: 0, precisam: 0 } };
    igual(P.numerosDaArea({ lanc: peca(z), rep: peca({ ...r, congregacoes: [] }) }).map((x) => x.valor), ["R$ 0,00", "0 de 0", "0", "0"]);
    igual(P.numerosDaGeral({ lanc: peca(z), rep: peca({ ...r, congregacoes: [] }), desp: peca({ aceitar: [] }) }).map((x) => x.valor), ["R$ 0,00", "0 de 0", "0", "0"]);
  });
  test("sem os repasses (a leitura falhou), as linhas continuam, sem a etiqueta", () => {
    const x = P.linhasDaArea(l, null);
    expect(x).toHaveLength(4);
    expect(x.every((y) => y.repasse === null)).toBe(true);
  });
  test("os números", () => igual(P.numerosDaArea({ lanc: peca(l), rep: peca(r) }).map((x) => [x.valor, x.rotulo]),
    [["R$ 7.000,00", "lançado em janeiro"], ["1 de 4", "já lançaram no mês"], ["1", "sem bloco de recibo"], ["0", "repasses esperando a Geral"]]));
});

describe("o Painel da Tesouraria Geral", () => {
  const nada = { aceitar: [], presidente: [], pagar: [], feitas: [], limite: null };
  test("tudo em dia: nada a fazer", () => igual(P.tarefasDaGeral({ lanc: area([cong({ folhasNoMes: 1 })]), rep: { congregacoes: [linhaRep(2, "falta o último", "azul")] }, desp: nada }), []));
  test("o repasse de cada congregação abre nela; as despesas; as congregações sem bloco; nada cobra saldo de abertura", () => {
    const l = P.tarefasDaGeral({
      lanc: area([cong({ agora: null }), cong({ id: 3, nome: "Betel", agora: null }), cong({ id: 4, nome: "Monte Sião", agora: null }), cong({ id: 5, nome: "Sede" })]),
      rep: { congregacoes: [linhaRep(5, "falta o último", "azul", { nome: "Sede", aConferir: true })] },
      desp: { ...nada, aceitar: [{ congregacao: "Betel" }, { congregacao: "Betel" }], pagar: [{ congregacao: "Sede" }] }
    });
    igual(l.map((t) => [t.titulo, t.sub]), [
      ["3 congregações sem bloco de recibo", "Vila Nova, Betel e mais 1"],
      ["Repasse de Sede para conferir", "a congregação mandou e espera o recibo"],
      ["2 despesas para aceitar", "Betel"], ["1 despesa para pagar", "Sede"]]);
    igual(l[1].rota, { tela: "repasses", congregacao: 5 });
    igual(l[0].rota, { tela: "blocos", aba: "livro" });
  });
  test("o lançado e o \"já lançaram\" não se clicam: nenhuma tela da Geral mostra esses números", () =>
    igual(P.numerosDaGeral({ lanc: LENDO, rep: LENDO, desp: LENDO }).map((x) => !!x.rota), [false, false, true, true]));
  test("a que espera o Presidente só é tarefa para ele", () => {
    const de = (ehPresidente) => titulos(P.tarefasDaGeral({ lanc: null, rep: null, desp: { ...nada, presidente: [{ congregacao: "Sede" }], ehPresidente } }));
    igual(de(false), []);
    igual(de(true), ["1 despesa para o Presidente autorizar"]);
  });
  test("os números", () => {
    igual(P.numerosDaGeral({ lanc: peca(area([cong()])), rep: peca({ congregacoes: [linhaRep(2, "", "azul", { aConferir: true })] }), desp: CAIU }).map((x) => [x.valor, x.rotulo]),
      [["R$ 7.000,00", "lançado em janeiro"], ["1 de 1", "congregações que já lançaram"], ["1", "repasse para conferir"], ["—", "despesas para aceitar"]]);
  });
});

describe("o Painel do Conselho Fiscal", () => {
  const f = (o = {}) => ({ mes: "2027-01", notas: [], correcoesPedidas: [], ...o });
  const nota = (possoConferir, esperaNota = false) => ({ possoConferir, esperaNota });
  test("nada esperando", () => igual(P.tarefasDoConselho(f({ notas: [nota(false)] })), []));
  test("as notas, a correção, o voto final e a reabertura", () => igual(titulos(P.tarefasDoConselho(f({ notas: [nota(true), nota(true), nota(false)],
    correcoesPedidas: [{ possoVotar: true }, { possoVotar: false }], final: { possoVotar: true, votos: [] }, ultimoFechado: { mes: "2026-12", reabertura: { situacao: "PEDIDA" } } }))),
  ["O fechamento de janeiro espera o seu voto", "2 notas de janeiro para conferir", "1 pedido de correção para votar", "Pedido para reabrir dezembro"]));
  test("quem já votou o fechamento não é cobrado de novo", () =>
    igual(P.tarefasDoConselho(f({ final: { possoVotar: true, votos: [{ eu: false, voto: null }, { eu: true, voto: "FECHAR" }] } })), []));
  test("os números são os do Fechamento; lendo e com a falha, os lugares ficam", () => {
    igual(P.numerosDoFechamento(peca(f())).map((x) => [x.valor, x.rotulo, x.tom]), [["9", "notas de janeiro", ""], ["5", "travadas", ""], ["4", "esperando você", "ouro"]]);
    igual(P.numerosDoFechamento(LENDO).map((x) => x.valor), [null, null, null, null]);
    igual(P.numerosDoFechamento(CAIU).map((x) => x.valor), ["—", "—", "—", "—"]);
  });
});

test("a lista curta de nomes: dois e quantos mais, sem repetir", () => {
  expect(P.listaCurta(["A"])).toBe("A");
  expect(P.listaCurta(["A", "B", "A"])).toBe("A e B");
  expect(P.listaCurta(["A", "B", "C", "D"])).toBe("A, B e mais 2");
});

test("os nomes do que não deu para ler, todos", () => {
  expect(P.enumerar(["A"])).toBe("A");
  expect(P.enumerar(["A", "B"])).toBe("A e B");
  expect(P.enumerar(["A", "B", "C"])).toBe("A, B e C");
});

test("nenhum texto do Painel fala do número da capa nem do bloco (só o número do recibo)", () => {
  for (const a of ["financeiro/painel.ts", "financeiro/telas/Painel.svelte"]) {
    const src = fs.readFileSync(path.join(SRC, a), "utf8");
    expect(src).not.toMatch(/\bcapa\b/i);
    expect(src).not.toMatch(/agora\.bloco|Bloco \$\{/);
  }
});

// decisão dele de 30/12/2026: a tela "Saldos de abertura" não existe mais (a tabela e a rota ficam, sem porta na tela)
describe("sem a tela dos saldos de abertura", () => {
  test.each([
    ["a Tesouraria Geral", S({ geral: true, nivel: "GLOBAL" }), "geral"], ["quem só vê", S({ geral: true, nivel: "GLOBAL", permissoes: ["financeiro_ver"] }), "geral"],
    ["a área", S({ nivel: "AREA" }), "area"], ["a congregação", S({}), "local"], ["o Conselho Fiscal", S({ permissoes: ["conselho_fiscal"] }), "conselho"]
  ])("%s: fora do menu, e o endereço antigo leva ao Painel", (_nome, sessao, nivel) => {
    const E = estado(sessao);
    for (const conselho of [false, true]) {
      const itens = E.menuDoNivel(nivel, conselho).flatMap((g) => g.itens);
      expect(itens.length).toBeGreaterThan(5);
      expect(itens.filter((x) => x.chave === "saldos-abertura" || /abertura/i.test(x.rotulo))).toEqual([]);
    }
    igual(E.lerRota({ tela: "saldos-abertura" }), { tela: "painel" });
    igual(E.lerRota({ tela: "obra", item: "saldos-abertura" }), null);
  });
  test("a de saldo atual das congregações fica", () => {
    expect(estado(S({ geral: true, nivel: "GLOBAL" })).menuDoNivel("geral").flatMap((g) => g.itens).map((x) => x.rotulo)).toContain("Saldo das congregações");
  });
  test("nenhuma tela, aviso ou recusa manda a ela", () => {
    const arquivos = [];
    const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((x) => (x.isDirectory() ? andar(path.join(d, x.name)) : arquivos.push(path.join(d, x.name))));
    andar(SRC);
    for (const n of ["finDespesas", "finDizimoDigital", "finLancamentos", "finRepasses"]) arquivos.push(path.join(__dirname, "..", `${n}.js`));
    const manda = /Saldos de abertura"|os saldos de abertura"|já está no saldo de abertura|sem o saldo de abertura|Quem lança é a Tesouraria Geral|vê os saldos de abertura/;
    const semComentario = (t) => t.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(arquivos.filter((a) => manda.test(semComentario(fs.readFileSync(a, "utf8")))).map((a) => path.basename(a))).toEqual([]);
  });
});
