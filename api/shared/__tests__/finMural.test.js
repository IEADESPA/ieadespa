// FASE 10, Financeiro, parte 10 (issue #127): a regra pura da FOLHA DO MURAL (shared/finMural.js). Depois que a Tesouraria Geral aceita o último
// repasse do mês, a congregação imprime a folha que vai para o mural: a lista contínua das folhas do mês (bloco, folha e o nome do dizimista, sem
// valor), 50 por folha, e na última as contas do mês, as 3 assinaturas e o QR. Cada folha tem o seu código, que se confere na página pública.
// Tela aprovada: rodada 26, "r26-folha-mural", opção 1 (versão única). Dados de mentira.
const m = require("../finMural");

const c = (reais) => Math.round(reais * 100);
const NOMES = ["Samuel Teixeira", "Rebeca Lima", "Carlos Eduardo Souza", "Joana Pereira", "Benedito Araújo", "Ivone Rocha", "Priscila Duarte"];
// uma linha da planilha do mês (finLancamentos.montarPlanilha), como a rota lê
const lancada = (folha, bloco, nome = NOMES[folha % NOMES.length]) => ({ folha, bloco, situacao: "lancada", tipo: "DIZIMO", membroId: 1, membro: nome, nome: null });
const linhasDe = (de, n, bloco = (f) => Math.floor((f - 1) / 50)) => Array.from({ length: n }, (_, i) => lancada(de + i, bloco(de + i)));
const FECHAMENTO = { arrecadado: c(16520), despesas: c(1250), liquido: c(15270), parteGeral: c(9162), provisorio: false };
const ASSINATURAS = { tesoureiroGeral: { nome: "João da Silva" }, tesourariaLocal: { nome: "Rute Santos", sexo: "F" }, dirigente: { nome: "Daniel Matos", cargoMinisterial: "PASTOR" } };

describe("cada linha do mural", () => {
  test("a folha lançada: o bloco, a folha e o nome do dizimista (do cadastro ou digitado), sem valor", () => {
    expect(m.linhaDoMural(lancada(70063, 1401, "Samuel Teixeira"))).toEqual({ bloco: "1.401", folha: "70.063", texto: "Samuel Teixeira", marca: "nome" });
    expect(m.linhaDoMural({ folha: 70064, bloco: 1401, situacao: "lancada", tipo: "DIZIMO", membroId: null, membro: null, nome: "Rebeca Lima" }))
      .toEqual({ bloco: "1.401", folha: "70.064", texto: "Rebeca Lima", marca: "nome" });
    expect(m.linhaDoMural({ folha: 70064, bloco: 1401, situacao: "lancada", valor: c(250) }).valor).toBeUndefined();
  });
  test("a oferta sem nome: \"Oferta de culto (sem nome)\" e \"Oferta voluntária (sem nome)\"", () => {
    expect(m.linhaDoMural({ folha: 70068, bloco: 1401, situacao: "lancada", tipo: "OFERTA_CULTO", membro: null, nome: null }))
      .toEqual({ bloco: "1.401", folha: "70.068", texto: "Oferta de culto (sem nome)", marca: "semNome" });
    expect(m.linhaDoMural({ folha: 70069, bloco: 1401, situacao: "lancada", tipo: "OFERTA_VOLUNTARIA", membro: null, nome: "" }).texto).toBe("Oferta voluntária (sem nome)");
    expect(m.linhaDoMural({ folha: 70069, bloco: 1401, situacao: "lancada", tipo: "DIZIMO", membro: null, nome: null }).texto).toBe("sem nome");
  });
  test("a folha marcada \"mês posterior\" no mês anterior tem o nome, como as outras (r25: sem \"marcada em outubro\")", () => {
    expect(m.linhaDoMural({ folha: 70161, bloco: 1403, situacao: "lancada", tipo: "DIZIMO", membro: "Carlos Eduardo Souza", veioDoMesAnterior: true }))
      .toEqual({ bloco: "1.403", folha: "70.161", texto: "Carlos Eduardo Souza", marca: "nome" });
    expect(m.linhaDoMural({ folha: 70161, bloco: 1403, situacao: "preencher", tipo: "DIZIMO", membro: "Carlos Eduardo Souza" }).texto).toBe("Carlos Eduardo Souza");
  });
  test("a folha de outro mês: só a linha, sem nome (\"referente ao mês posterior\" ou \"anterior\")", () => {
    expect(m.linhaDoMural({ folha: 70161, bloco: 1403, situacao: "posterior", membro: "Carlos Eduardo Souza" }))
      .toEqual({ bloco: "1.403", folha: "70.161", texto: "referente ao mês posterior", marca: "posterior" });
    expect(m.linhaDoMural({ folha: 70162, bloco: 1403, situacao: "depois", membro: "Lídia Martins" }).texto).toBe("referente ao mês posterior");
    expect(m.linhaDoMural({ folha: 70065, bloco: 1401, situacao: "anterior", membro: "Joana Pereira" }))
      .toEqual({ bloco: "1.401", folha: "70.065", texto: "referente ao mês anterior", marca: "anterior" });
  });
  test("a folha que não virou lançamento: cancelada, arrancada, extraviada ou inexistente", () => {
    expect(m.linhaDoMural({ folha: 70074, bloco: 1401, situacao: "excecao", destino: "CANCELADA" }))
      .toEqual({ bloco: "1.401", folha: "70.074", texto: "folha cancelada", marca: "folha" });
    expect(m.linhaDoMural({ folha: 70112, bloco: 1402, situacao: "excecao", destino: "ARRANCADA" }).texto).toBe("folha arrancada");
    expect(m.linhaDoMural({ folha: 70113, bloco: 1402, situacao: "excecao", destino: "EXTRAVIADA" }).texto).toBe("folha extraviada");
    expect(m.linhaDoMural({ folha: 70114, bloco: 1402, situacao: "excecao", destino: "INEXISTENTE" }).texto).toBe("folha inexistente");
    expect(m.linhaDoMural({ folha: 70115, bloco: 1402, situacao: "pendente" })).toEqual({ bloco: "1.402", folha: "70.115", texto: "folha sem lançamento", marca: "folha" });
  });
});

describe("as folhas: 50 nomes por folha, sem cortar; as contas na última", () => {
  test("102 linhas: 50, 50 e 2 (a última com as contas)", () => {
    expect(m.folhasDoMural(linhasDe(70063, 102)).map((f) => f.length)).toEqual([50, 50, 2]);
  });
  test("64 linhas: 50 e 14", () => {
    expect(m.folhasDoMural(linhasDe(70161, 64)).map((f) => f.length)).toEqual([50, 14]);
  });
  test(`a última cabe as contas com até ${m.MAX_COM_CONTAS} linhas; mais que isso, as contas vão para uma folha só delas`, () => {
    expect(m.MAX_COM_CONTAS).toBe(28);
    expect(m.folhasDoMural(linhasDe(70001, 78)).map((f) => f.length)).toEqual([50, 28]);
    expect(m.folhasDoMural(linhasDe(70001, 79)).map((f) => f.length)).toEqual([50, 29, 0]);
    expect(m.folhasDoMural(linhasDe(70001, 100)).map((f) => f.length)).toEqual([50, 50, 0]);
    expect(m.folhasDoMural(linhasDe(70001, 28)).map((f) => f.length)).toEqual([28]);
    expect(m.folhasDoMural(linhasDe(70001, 29)).map((f) => f.length)).toEqual([29, 0]);
  });
  test("sem nenhuma linha: uma folha, só com as contas", () => {
    expect(m.folhasDoMural([]).map((f) => f.length)).toEqual([0]);
  });
});

describe("o cabeçalho", () => {
  test("as faixas de folhas, com o ponto do milhar", () => {
    expect(m.faixasTexto(Array.from({ length: 102 }, (_, i) => 70063 + i))).toBe("70.063 a 70.164");
    expect(m.faixasTexto([70090, ...Array.from({ length: 62 }, (_, i) => 70163 + i)])).toBe("70.090 e 70.163 a 70.224");
    expect(m.faixasTexto([70090])).toBe("70.090");
    expect(m.faixasTexto([70066, 70063, 70064, 70070, 70071])).toBe("70.063 a 70.064, 70.066 e 70.070 a 70.071");
  });
  test("os blocos: um, dois, seguidos ou não", () => {
    expect(m.blocosTexto([1398, 1398])).toBe("bloco 1.398");
    expect(m.blocosTexto([1403, 1404])).toBe("blocos 1.403 e 1.404");
    expect(m.blocosTexto([1401, 1402, 1403])).toBe("blocos 1.401 a 1.403");
    expect(m.blocosTexto([1404, 1401, 1403])).toBe("blocos 1.401, 1.403 e 1.404");
  });
  test("o título e a linha de baixo (o r26: \"Congregação Vila Nova · relatório de novembro de 2026\")", () => {
    const linhas = linhasDe(70063, 102, (f) => (f < 70101 ? 1401 : f < 70151 ? 1402 : 1403));
    expect(m.cabecalho({ congregacao: "Vila Nova", mes: "2026-11-01", linhas })).toEqual({
      titulo: "Congregação Vila Nova · relatório de novembro de 2026", sub: "blocos 1.401 a 1.403 · folhas 70.063 a 70.164"
    });
    expect(m.cabecalho({ congregacao: "Congregação Sede", mes: "2026-12-01", linhas: [lancada(70161, 1403)] }).titulo).toBe("Congregação Sede · relatório de dezembro de 2026");
    expect(m.cabecalho({ congregacao: "Boa Esperança", mes: "2026-11-01", linhas: [] }).sub).toBe("nenhuma folha neste mês");
  });
  test("o nome da congregação no papel", () => {
    expect(m.nomeNoPapel("Vila Nova")).toBe("Congregação Vila Nova");
    expect(m.nomeNoPapel("Congregação Sede")).toBe("Congregação Sede");
    expect(m.nomeNoPapel("congregação Monte Sião")).toBe("congregação Monte Sião");
  });
});

describe("as contas do mês (o fechamento do último repasse)", () => {
  test("o quadro do r25: o total, as despesas, o líquido, 60% para a Geral e 40% para o centro de custo da congregação", () => {
    expect(m.contasDoMural({ fechamento: FECHAMENTO, congregacao: "Vila Nova", mes: "2026-11-01" })).toEqual({
      titulo: "As contas de novembro",
      linhas: [
        { rotulo: "Total arrecadado (dízimos e ofertas)", valor: c(16520), forte: true },
        { rotulo: "(−) Despesas congregacionais", valor: c(1250), forte: false },
        { rotulo: "(=) Líquido, para dividir", valor: c(15270), forte: true },
        { rotulo: "Geral (60%)", valor: c(9162), forte: false },
        { rotulo: "Congregação (40%): vai para o centro de custo de Vila Nova", valor: c(6108), forte: false }
      ],
      refeito: null
    });
  });
  test("#159 (o I2 do portão): o mês refeito na reabertura leva a marca, como o relatório", () => {
    const r = m.contasDoMural({ fechamento: { arrecadado: c(4900), despesas: 0, liquido: c(4900), parteGeral: c(2940), provisorio: false, refeitoEm: "2027-03-12" },
      congregacao: "Vila Nova", mes: "2027-01-01" });
    expect(r.refeito).toBe("Refeito em 12/03/2027, depois da reabertura");
    expect(r.linhas.map((x) => x.valor)).toEqual([c(4900), 0, c(4900), c(2940), c(1960)]);
  });
  test("sem despesas: \"nenhuma neste mês\"; o fechamento provisório: as despesas ainda não entram no sistema", () => {
    const sem = m.contasDoMural({ fechamento: { arrecadado: c(2460), despesas: 0, liquido: c(2460), parteGeral: c(1476), provisorio: false }, congregacao: "Boa Esperança", mes: "2026-11-01" });
    expect(sem.linhas[1]).toEqual({ rotulo: "(−) Despesas congregacionais: nenhuma neste mês", valor: 0, forte: false });
    expect(sem.linhas[4].valor).toBe(c(984));
    const prov = m.contasDoMural({ fechamento: { arrecadado: c(16520), despesas: 0, liquido: c(16520), parteGeral: c(9912), provisorio: true }, congregacao: "Vila Nova", mes: "2026-11-01" });
    expect(prov.linhas[1]).toEqual({ rotulo: "(−) Despesas congregacionais: ainda não entram no sistema", valor: 0, forte: false });
    expect(prov.linhas[4]).toEqual({ rotulo: "Congregação (40%): vai para o centro de custo de Vila Nova", valor: c(6608), forte: false });
  });
});

describe("o código de cada folha e a leitura do código digitado", () => {
  test("o código da folha é o do recibo que fechou o mês, com o número da folha", () => {
    expect(m.codigoDaFolha("V3NB-K7NV", 2)).toBe("V3NB-K7NV-2");
  });
  test("lê o código do recibo e o da folha do mural (minúsculas, espaços e sem o traço do meio)", () => {
    expect(m.lerCodigo("V3NB-K7NV")).toEqual({ codigo: "V3NB-K7NV", folha: null });
    expect(m.lerCodigo(" v3nb-k7nv-2 ")).toEqual({ codigo: "V3NB-K7NV", folha: 2 });
    expect(m.lerCodigo("v3nbk7nv")).toEqual({ codigo: "V3NB-K7NV", folha: null });
    expect(m.lerCodigo("V3NBK7NV-12")).toEqual({ codigo: "V3NB-K7NV", folha: 12 });
    expect(m.lerCodigo("V3NB K7NV 3")).toEqual({ codigo: "V3NB-K7NV", folha: 3 });
  });
  test("o que não é código: nulo (a rota responde o mesmo 404 do que não existe)", () => {
    for (const x of ["V3NB-K7N", "V3NB-K7NV-0", "V3NB-K7NV-1000", "V1NB-K7NV", "V0NB-K7NO", "V3NB--K7NV", "'; DROP TABLE FinRepasses --", "V3NB-K7NV-2-3",
      "x".repeat(1000), "", null, undefined, 12345678, {}, ["V3NB-K7NV"]]) {
      expect(m.lerCodigo(x)).toBeNull();
    }
  });
});

describe("o mural inteiro", () => {
  const linhas = linhasDe(70063, 102, (f) => (f < 70101 ? 1401 : f < 70151 ? 1402 : 1403));
  const mural = m.montarMural({ congregacao: "Vila Nova", mes: "2026-11-01", linhas, fechamento: FECHAMENTO, codigo: "V3NB-K7NV", assinaturas: ASSINATURAS });
  test("3 folhas, cada uma com o seu código, a quantidade e a primeira e a última folha", () => {
    expect(mural.total).toBe(3);
    expect(mural.folhas.map((f) => [f.n, f.codigo, f.quantas, f.primeira, f.ultima])).toEqual([
      [1, "V3NB-K7NV-1", 50, "70.063", "70.112"], [2, "V3NB-K7NV-2", 50, "70.113", "70.162"], [3, "V3NB-K7NV-3", 2, "70.163", "70.164"]
    ]);
    expect(mural.folhas[0].linhas[0]).toEqual({ bloco: "1.401", folha: "70.063", texto: NOMES[70063 % NOMES.length], marca: "nome" });
    expect(mural.cabecalho.sub).toBe("blocos 1.401 a 1.403 · folhas 70.063 a 70.164");
    expect(mural.contas.titulo).toBe("As contas de novembro");
    expect(mural.mesNome).toBe("novembro");
  });
  test("as 3 assinaturas do r26: o Tesoureiro Geral, a tesoureira (ou o tesoureiro) e o dirigente, com o tratamento (\"Pr. Daniel Matos\")", () => {
    expect(mural.assinaturas).toEqual([
      { nome: "João da Silva", papel: "Tesoureiro Geral" }, { nome: "Rute Santos", papel: "tesoureira · Vila Nova" }, { nome: "Pr. Daniel Matos", papel: "dirigente · Vila Nova" }
    ]);
  });
  test("o papel da tesouraria pelo sexo do cadastro (sem ele, \"tesouraria\"); sem ninguém, a linha fica em branco", () => {
    const a = (tesourariaLocal, dirigente) => m.assinaturasDoMural({ tesoureiroGeral: { nome: "João da Silva" }, tesourariaLocal, dirigente }, "Boa Esperança");
    expect(a({ nome: "Paulo Reis", sexo: "M" })[1]).toEqual({ nome: "Paulo Reis", papel: "tesoureiro · Boa Esperança" });
    expect(a({ nome: "Marta Silva", sexo: null })[1]).toEqual({ nome: "Marta Silva", papel: "tesouraria · Boa Esperança" });
    expect(a(null, null).slice(1)).toEqual([{ nome: "", papel: "tesouraria · Boa Esperança" }, { nome: "", papel: "dirigente · Boa Esperança" }]);
    expect(m.assinaturasDoMural({}, "Vila Nova").map((x) => x.nome)).toEqual(["", "", ""]);
  });
  test("o tratamento do dirigente pelo cargo ministerial: Pr., Pb. e Ev.; os outros, só o nome", () => {
    expect(m.nomeComTratamento({ nome: "Daniel Matos", cargoMinisterial: "PASTOR" })).toBe("Pr. Daniel Matos");
    expect(m.nomeComTratamento({ nome: "Natanael Costa", cargoMinisterial: "PRESBITERO" })).toBe("Pb. Natanael Costa");
    expect(m.nomeComTratamento({ nome: "Elias Moura", cargoMinisterial: "EVANGELISTA" })).toBe("Ev. Elias Moura");
    expect(m.nomeComTratamento({ nome: "Josué Nunes", cargoMinisterial: "DIACONO" })).toBe("Josué Nunes");
    expect(m.nomeComTratamento({ nome: "Josué Nunes", cargoMinisterial: null })).toBe("Josué Nunes");
    expect(m.nomeComTratamento(null)).toBe("");
  });
  test("as folhas de outro mês, para o quadro \"Antes de imprimir\": as que vieram marcadas do mês anterior, as do mês seguinte e as do anterior", () => {
    const comMarcas = [
      { folha: 70063, bloco: 1401, situacao: "lancada", tipo: "DIZIMO", membro: "Samuel Teixeira", veioDoMesAnterior: true },
      { folha: 70064, bloco: 1401, situacao: "lancada", tipo: "DIZIMO", membro: "Rebeca Lima", veioDoMesAnterior: true },
      { folha: 70065, bloco: 1401, situacao: "anterior" }, lancada(70066, 1401),
      { folha: 70161, bloco: 1403, situacao: "posterior" }, { folha: 70162, bloco: 1403, situacao: "depois" }
    ];
    expect(m.montarMural({ congregacao: "Vila Nova", mes: "2026-11-01", linhas: comMarcas, fechamento: FECHAMENTO, codigo: "V3NB-K7NV", assinaturas: ASSINATURAS }).marcas)
      .toEqual({ veio: ["70.063", "70.064"], posterior: ["70.161", "70.162"], anterior: ["70.065"] });
    expect(mural.marcas).toEqual({ veio: [], posterior: [], anterior: [] });
  });
  test("a folha só das contas (mais de 28 linhas na última): sem linhas, sem primeira nem última", () => {
    const so = m.montarMural({ congregacao: "Vila Nova", mes: "2026-11-01", linhas: linhasDe(70001, 100), fechamento: FECHAMENTO, codigo: "V3NB-K7NV", assinaturas: ASSINATURAS });
    expect(so.total).toBe(3);
    expect(so.folhas[2]).toEqual({ n: 3, codigo: "V3NB-K7NV-3", linhas: [], quantas: 0, primeira: null, ultima: null });
  });
});

describe("a conferência pública (sem login): o mínimo, nunca os nomes", () => {
  const linhas = linhasDe(70063, 102, (f) => (f < 70101 ? 1401 : f < 70151 ? 1402 : 1403));
  const mural = m.montarMural({ congregacao: "Vila Nova", mes: "2026-11-01", linhas, fechamento: FECHAMENTO, codigo: "V3NB-K7NV", assinaturas: ASSINATURAS });
  test("a folha do meio: a congregação, o mês, \"folha 2 de 3\", quantas linhas e de qual a qual; as contas só na última", () => {
    expect(m.conferenciaDaFolha(mural, 2)).toEqual({
      tipo: "mural", congregacao: "Vila Nova", mes: "2026-11-01", mesNome: "novembro de 2026", folha: 2, de: 3, quantas: 50, primeira: "70.113", ultima: "70.162", contas: null
    });
    const ult = m.conferenciaDaFolha(mural, 3);
    expect(ult.contas).toEqual(mural.contas);
    expect(JSON.stringify(ult)).not.toMatch(/Samuel|Rebeca|Rute|João|Daniel/);
  });
  test("a folha que não existe: nulo", () => {
    expect(m.conferenciaDaFolha(mural, 4)).toBeNull();
    expect(m.conferenciaDaFolha(mural, 0)).toBeNull();
  });
  test("o recibo: o número, a congregação, o mês, o dia do aceite, a espécie entregue e se fechou o mês", () => {
    expect(m.conferenciaDoRecibo({ numero: "2026-0412", congregacao: "Vila Nova", mes: "2026-11-01", aceitoEm: "2026-12-03", entregue: c(3400), ultimo: true })).toEqual({
      tipo: "recibo", numero: "2026-0412", congregacao: "Vila Nova", mes: "2026-11-01", mesNome: "novembro de 2026", aceitoEm: "03/12/2026", entregue: c(3400), fechouOMes: true
    });
    expect(m.conferenciaDoRecibo({ numero: "2026-0398", congregacao: "Vila Nova", mes: "2026-11-01", aceitoEm: "2026-11-10", entregue: 0, ultimo: false }).fechouOMes).toBe(false);
  });
});
