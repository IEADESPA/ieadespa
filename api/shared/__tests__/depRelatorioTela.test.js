// O relatório do mês dos departamentos na TELA (#194; front/src/departamentos/relatorio.ts): a conta do dinheiro que muda enquanto a pessoa digita é a
// MESMA do servidor (depDinheiro.contaDoMes), e os textos (os 5 passos, a trilha, o que falta) são os do desenho aprovado (r39). Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const D = require("../depDinheiro");

const PASTA = path.join(__dirname, "..", "..", "..", "front", "src", "departamentos");
const NOMES = ["contaDoMes", "centavos", "inteiro", "passosDaConta", "caminho", "faltaParaEnviar", "quando", "dia", "diaDaSemana", "mesInicial", "mesesParaEscolher", "passoTexto", "antigos", "semOGrupo", "foraDoComum", "numerosParaCorrigir", "digitadosDaCorrecao", "faltaNaCorrecao", "pontoTexto", "problemas", "problemaTexto", "passosDaTrilha"];
const emReais = (c) => `R$ ${Math.trunc(c / 100).toLocaleString("pt-BR")},${String(c % 100).padStart(2, "0")}`;
const mesLongo = (m) => ["janeiro", "fevereiro", "março"][Number(m.slice(5)) - 1];
const T = vm.runInNewContext(`${stripTypeScriptTypes(fs.readFileSync(path.join(PASTA, "relatorio.ts"), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" })
  .replace(/^export (function|const) /gm, "$1 ")}\n;({ ${NOMES.join(", ")} })`, { emReais, mesLongo, Intl, Date });
const json = (x) => JSON.parse(JSON.stringify(x));

const campo = (nome, tipo = "MOEDA", rotulo = nome) => ({ nome, rotulo, grupo: "FINANCEIRO", tipo });
const CAMPOS = [campo("contribuintes", "INTEIRO", "Contribuintes"), campo("mensalidades"), campo("ofertas"), campo("campanhas")];
const LIM = { comeca: "2027-02-01", abre: "2027-03-01", local: "2027-03-10", area: "2027-03-15", geral: "2027-03-20", secretaria: "2027-03-25" };

describe("a conta do dinheiro na tela é a do servidor", () => {
  const regras = [null, { mensalidade: 1000, tipo: "PERCENTUAL", percentual: 2500 }, { mensalidade: 1000, tipo: "PERCENTUAL", percentual: 1234 }, { mensalidade: 1000, tipo: "POR_CONTRIBUINTE", valorPorContribuinte: 300 },
    { mensalidade: 0, tipo: "TUDO_NO_LOCAL" }];
  test.each(regras.map((r) => [r ? r.tipo : "sem a regra", r]))("%s", (_, regra) => {
    for (const contribuintes of [0, 1, 14, 333]) for (const ofertas of [0, 1, 6000, 123457]) {
      const d = { mensalidade: regra ? regra.mensalidade : null, rateio: regra };
      expect(json(T.contaDoMes(CAMPOS, { contribuintes, ofertas, mensalidades: 99999 }, d))).toEqual(json(D.contaDoMes({ entradas: ofertas, contribuintes, regra })));
    }
  });
  test("o que se digita vira centavos como no servidor; o que ainda não é valor espera", () => {
    for (const t of ["", "0", "0,00", "60", "60,0", "60,5", "1.454,00", "R$ 60,00"]) expect(T.centavos(t)).toBe(D.lerDinheiro(t.replace(/\./g, "")));
    for (const t of ["12,", "a", "1,234", "-5"]) expect(T.centavos(t)).toBeNull();
    expect([T.inteiro(""), T.inteiro("12"), T.inteiro("1,5"), T.inteiro("-1")]).toEqual([0, 12, null, null]);
  });
  test("a conta passo a passo", () => {
    const d = { mensalidade: 1000, rateio: { tipo: "PERCENTUAL", percentual: 2500 } }, v = { contribuintes: 14, ofertas: 6000, campanhas: 0 };
    expect(json(T.passosDaConta(CAMPOS, v, d, T.contaDoMes(CAMPOS, v, d)))).toEqual([["Mensalidades", "14 contribuintes × R$ 10,00 = R$ 140,00"], ["Total do mês", "R$ 140,00 + R$ 60,00 + R$ 0,00 = R$ 200,00"],
      ["Vai para a Geral", "25% de R$ 200,00 = R$ 50,00"], ["Fica no local", "R$ 200,00 − R$ 50,00 = R$ 150,00"]]);
  });
});

describe("os 5 passos do relatório", () => {
  const base = { limites: LIM, situacao: "RASCUNHO", vezDe: "LOCAL", preenchidoPor: null, enviadoEm: null, devolvidoAte: null };
  const est = (r) => T.caminho({ ...base, ...r }).map((x) => x.estado).join(" ");
  test("no rascunho, o local é o primeiro; enviado, a hora no lugar do limite", () => {
    expect(json(T.caminho(base))[0]).toEqual({ rotulo: "O local preenche e envia", nota: "até 10/03", estado: "agora" });
    const c = json(T.caminho({ ...base, situacao: "NA_AREA", vezDe: null, preenchidoPor: "LOCAL", enviadoEm: "2027-03-10T00:14:00Z" }));
    expect(c[0]).toEqual({ rotulo: "O local preenche e envia", nota: "enviado em 09/03, às 21h14", estado: "feito" });
    expect(c[1]).toEqual({ rotulo: "A área confere e pode corrigir", nota: "até 15/03", estado: "agora" });
  });
  test("passou do limite do local: a área preenche, e o local não mandou", () => {
    const c = json(T.caminho({ ...base, vezDe: "AREA" }));
    expect(c[0]).toEqual({ rotulo: "O local", nota: "não mandou", estado: "depois" });
    expect(c[1]).toEqual({ rotulo: "A área preenche", nota: "até 15/03", estado: "agora" });
  });
  test("devolvido volta à Geral com 3 dias; aceito, tudo feito", () => {
    expect(json(T.caminho({ ...base, situacao: "DEVOLVIDO", preenchidoPor: "LOCAL", enviadoEm: "2027-03-10T00:14:00Z", devolvidoAte: "2027-03-27" }))[2]).toEqual({ rotulo: "A Geral do departamento confirma ou corrige", nota: "até 27/03", estado: "agora" });
    expect(est({ situacao: "ACEITO", preenchidoPor: "LOCAL", enviadoEm: "2027-03-10T00:14:00Z" })).toBe("feito feito feito feito feito");
  });
});

describe("o que falta para enviar", () => {
  const r = (x) => ({ situacao: "RASCUNHO", hoje: "2027-03-09", limites: LIM, domingos: null, domingosQueFaltam: [], dinheiro: { naContaDaIgreja: true, partes: { GERAL: "PENDENTE", LOCAL: "PENDENTE" } }, ...x });
  const conta = { total: 20000, geral: 5000, local: 15000, semRegra: false };
  test("o mês aberto, o domingo, o comprovante e a regra", () => {
    expect(T.faltaParaEnviar(r({}), conta)).toBe("");
    expect(T.faltaParaEnviar(r({ hoje: "2027-02-20" }), conta)).toBe("O envio abre em 01/03, quando o mês fechar.");
    expect(T.faltaParaEnviar(r({ domingos: [{ dia: "2027-02-07" }, { dia: "2027-02-14" }], domingosQueFaltam: [2] }), conta)).toBe("Falta o domingo 14/02.");
    expect(T.faltaParaEnviar(r({ dinheiro: { naContaDaIgreja: true, partes: { GERAL: "FALTA", LOCAL: "FALTA" } } }), conta)).toBe("Falta a foto do comprovante da Geral e do que ficou no local.");
    expect(T.faltaParaEnviar(r({ dinheiro: { naContaDaIgreja: false, partes: { GERAL: "PENDENTE", LOCAL: "NAO_PRECISA" } } }), conta)).toBe("");
    expect(T.faltaParaEnviar(r({}), { ...conta, semRegra: true })).toMatch(/ainda não cadastrou a mensalidade/);
  });
});

test("os meses: até o dia 25 abre o que passou; nunca antes de janeiro de 2027", () => {
  expect([T.mesInicial("2027-03-09"), T.mesInicial("2027-03-26"), T.mesInicial("2027-01-05"), T.mesInicial("2028-01-05")]).toEqual(["2027-02", "2027-03", "2027-01", "2027-12"]);
  expect(json(T.mesesParaEscolher("2027-03-09"))).toEqual(["2027-03", "2027-02", "2027-01"]);
  expect(json(T.mesesParaEscolher("2026-12-22"))).toEqual([]);
});
test("a trilha diz quem mudou o quê, com o antigo riscado na unidade do campo", () => {
  const r = { campos: [{ nome: "casas", rotulo: "Casas visitadas", tipo: "INTEIRO" }, { nome: "ofertas", rotulo: "Ofertas de culto", tipo: "MOEDA" }], eventosEIntegracao: [], domingos: null,
    trilha: [{ nivel: "AREA", acao: "CORRIGIU", comentario: "contadas em dobro", correcoes: [{ campo: "casas", domingo: null, antes: 12, depois: 10 }, { campo: "ofertas", domingo: null, antes: 140, depois: 100 }] },
      { nivel: "GERAL", acao: "CORRIGIU", comentario: "x", correcoes: [{ campo: "casas", domingo: null, antes: 10, depois: 9 }] }] };
  expect(T.passoTexto(r, r.trilha[0])).toBe("Corrigiu: Casas visitadas 12 → 10; Ofertas de culto R$ 140,00 → R$ 100,00 (“contadas em dobro”)");
  expect(json(T.antigos(r))).toEqual({ casas: 12, ofertas: 14000 });
  expect([T.semOGrupo("Eventos — Local"), T.semOGrupo("Integração — De outra igreja")]).toEqual(["Local", "De outra igreja"]);
});

describe("quem confere", () => {
  const R = require("../depRelatorios");
  test("o número fora do comum é o mesmo que o servidor aponta na fila", () => {
    const pares = [[140, 14], [14, 140], [12, 10], [9, 0], [10, 0], [0, 10], [30, 10], [29, 10], [3, null], [20, 11]];
    const campos = pares.map(([valor, anterior], i) => ({ nome: `c${i}`, rotulo: `Campo ${i}`, tipo: "INTEIRO", valor, anterior })).concat([{ nome: "ofertas", rotulo: "Ofertas", tipo: "MOEDA", valor: 90000, anterior: 100 }]);
    const doServidor = R.pontosParaOlhar({ campos, partes: {}, corrigidoPeloLocal: false, valores: Object.fromEntries(campos.map((c) => [c.nome, c.valor])),
      anteriores: Object.fromEntries(campos.filter((c) => c.anterior !== null).map((c) => [c.nome, c.anterior])) });
    expect(doServidor.length).toBeGreaterThan(3);
    expect(json(T.foraDoComum({ campos })).map((c) => c.nome)).toEqual(doServidor.map((x) => x.campo));
  });
  const r = { hoje: "2027-03-12", campos: [{ nome: "emComunhao", rotulo: "Em comunhão", grupo: "CONTAGEM", tipo: "INTEIRO", origem: "CADASTRO", valor: 31 }, { nome: "casas", rotulo: "Casas visitadas", grupo: "ACOES", tipo: "INTEIRO", origem: "ANOTA", valor: 12 },
    { nome: "mensalidades", rotulo: "Mensalidades", grupo: "FINANCEIRO", tipo: "MOEDA", origem: "CONTA", valor: 14000 }, { nome: "ofertas", rotulo: "Ofertas", grupo: "FINANCEIRO", tipo: "MOEDA", origem: "ANOTA", valor: 6000 },
    { nome: "alunosMatriculados", rotulo: "Matriculados", grupo: "CONTAGEM", tipo: "INTEIRO", origem: "MES_ANTERIOR", porDomingo: true, valor: 86 }, { nome: "alunosPresentes", rotulo: "Presentes", grupo: "CONTAGEM", tipo: "INTEIRO", origem: "ANOTA", porDomingo: true, valor: 60 }],
    eventosEIntegracao: [{ nome: "eventosLocal", rotulo: "Eventos — Local", valor: 1 }],
    domingos: [{ numero: 1, dia: "2027-02-07", valores: { alunosMatriculados: 86, alunosPresentes: 60 }, naoTeve: false }, { numero: 2, dia: "2027-02-14", valores: { ebdsRealizadas: 0 }, naoTeve: true }] };
  test("só se corrige o que se digita: nunca o cadastro nem a conta; o domingo, um número de cada vez", () => {
    expect(json(T.numerosParaCorrigir(r)).map((n) => [n.chave, n.rotulo, n.valor])).toEqual([["casas", "Casas visitadas", 12], ["ofertas", "Ofertas", 6000], ["eventosLocal", "Eventos: Local", 1],
      ["alunosMatriculados@1", "Matriculados de 07/02", 86], ["alunosPresentes@1", "Presentes de 07/02", 60], ["alunosMatriculados@2", "Matriculados de 14/02", 0], ["alunosPresentes@2", "Presentes de 14/02", 0]]);
  });
  test("o que vai ao servidor: o domingo inteiro, com o que já estava nele", () => {
    expect(json(T.digitadosDaCorrecao(r, { casas: "10", "alunosPresentes@1": "61" }))).toEqual({ valores: { casas: "10" }, domingos: { 1: { alunosMatriculados: "86", alunosPresentes: "61" } } });
  });
  test("o que falta para guardar a correção", () => {
    expect(T.faltaNaCorrecao(r, {}, "x")).toBe("Toque no número que está errado.");
    expect(T.faltaNaCorrecao(r, { casas: "12" }, "x")).toBe("Mude o número que está errado.");
    expect(T.faltaNaCorrecao(r, { casas: "1a" }, "x")).toBe("Confira o número: Casas visitadas.");
    expect(T.faltaNaCorrecao(r, { casas: "10" }, "  ")).toBe("Escreva o motivo.");
    expect(T.faltaNaCorrecao(r, { casas: "10" }, "em dobro")).toBe("");
  });
  test("o ponto para olhar, em português", () => {
    expect(T.pontoTexto({ tipo: "FORA_DO_COMUM", campo: "casas", rotulo: "Casas visitadas", antes: 14, agora: 140 }, "2027-02")).toBe("Casas visitadas 140: em janeiro foram 14");
    expect(T.pontoTexto({ tipo: "CORRIGIDO" }, "2027-02")).toBe("corrigido pelo local");
    expect(T.pontoTexto({ tipo: "COMPROVANTE", destino: "GERAL", situacao: "PENDENTE" }, "2027-02")).toBe("o comprovante da Geral espera a Tesouraria");
    expect(T.pontoTexto({ tipo: "COMPROVANTE", destino: "LOCAL", situacao: "NAO_BATE" }, "2027-02")).toBe("o comprovante do local não bate");
  });
  test("os dois comprovantes conferidos em seguida são um passo só na trilha (r39Trilha)", () => {
    const p = (acao, comentario, quando = "2027-03-11T13:00:00Z", nivel = "TESOURARIA") => ({ nivel, acao, comentario, quando, quem: "João", correcoes: [] });
    const geral = p("CONFERIU", "Comprovante conferido e lançado: o que foi para a Geral, R$ 50,00"), local = p("CONFERIU", "Comprovante conferido e lançado: o que ficou no local, R$ 150,00", "2027-03-11T13:02:00Z");
    const junto = json(T.passosDaTrilha([p("ENVIOU", null), geral, local, p("CONFIRMOU", null)]));
    expect(junto).toHaveLength(3);
    expect(junto[1]).toMatchObject({ comentario: "Conferiu 2 comprovantes e lançou: o que foi para a Geral, R$ 50,00; o que ficou no local, R$ 150,00", quando: "2027-03-11T13:02:00Z" });
    // sozinho, com outro passo no meio ou em outro dia, cada um fica no seu lugar
    expect(json(T.passosDaTrilha([geral, p("CONFIRMOU", null), local]))).toHaveLength(3);
    expect(json(T.passosDaTrilha([geral, { ...local, quando: "2027-03-12T13:02:00Z" }]))).toHaveLength(2);
    expect(json(T.passosDaTrilha([geral]))).toEqual([geral]);
  });
  test("o dinheiro que não fecha: completar só o que veio com menos", () => {
    const foto = (situacao, valorVisto, destino = "GERAL") => ({ destino, situacao, valorVisto, valor: null, motivo: "a foto não abre", enviadoEm: "2027-03-08T11:12:00Z" });
    const ver = (comprovantes, partes = { GERAL: "NAO_BATE", LOCAL: "PENDENTE" }) => json(T.problemas({ situacao: "NA_AREA", dinheiro: { geral: 8000, local: 24000, partes, comprovantes } }));
    const um = ver([foto("NAO_BATE", 7000), foto("PENDENTE", null, "LOCAL")]);
    expect(um).toMatchObject([{ destino: "GERAL", parte: 8000, visto: 7000, falta: 1000, completa: true }]);
    expect(T.problemaTexto(um[0]).join(" ")).toBe("A Tesouraria Geral não achou R$ 80,00: o Pix de 08/03 é de R$ 70,00.");
    const semValor = ver([foto("NAO_BATE", 0)]);
    expect(semValor).toMatchObject([{ visto: 0, completa: false }]);
    expect(T.problemaTexto(semValor[0]).join(" ")).toBe("A Tesouraria Geral não achou R$ 80,00: a foto não abre.");
    expect(ver([foto("NAO_BATE", 9000)])).toMatchObject([{ completa: false, falta: 0 }]);
    const sem = ver([], { GERAL: "NAO_PRECISA", LOCAL: "FALTA" });
    expect(sem).toMatchObject([{ destino: "LOCAL", visto: null, completa: false }]);
    expect(T.problemaTexto(sem[0])[0]).toBe("Falta o comprovante do local, de R$ 240,00.");
  });
});
