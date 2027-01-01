// Os textos da carta de mudança nova (shared/cartaMudanca.js), tirados SÓ do conteúdo guardado na saída (SaidasDoRol.Conteudo): a carta sai sempre igual nos
// 30 dias, mesmo depois da vacância. O desenho aprovado é a r31 (a carta do Carlos e a do Lucas), com o ajuste dele à r31: a carta impressa é curta (a
// última consagração e o último cargo, ou os do maior grau com mais de 2 ativos); o histórico inteiro fica na página do QR.
const { textosDaCarta, nomeDoArquivo, matriculaPorExtenso } = require("../cartaMudanca");

const CARLOS = {
  v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2", emitidaEm: "2026-11-25",
  pessoa: { nome: "Carlos Moreira", matricula: 2317, sexo: "M", menor: false }, tratamento: "o irmão",
  situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" }, congregacao: "Vila Nova", area: "Área 2", destino: "Marabá - PA",
  historico: {
    chegada: { data: "2009-03-12", forma: "BATISMO", congregacao: "Vila Nova" }, batismoAguas: { data: "2009-03-12", local: "Congregação Vila Nova" },
    batismoEspirito: { data: "2010-09-20", aproximada: false },
    consagracoes: [{ nome: "Auxiliar", data: "2014-04-16" }, { nome: "Diácono", data: "2017-12-10" }],
    cargos: [{ nome: "Tesoureiro de Vila Nova", grau: 1, inicio: "2021-01-05", fim: "2026-11-25", ativo: true }],
    estadoCivil: "CASADO", saida: { dia: "2026-11-25" }
  },
  curto: { funcao: { nome: "Diácono", data: "2017-12-10" }, cargos: [{ nome: "Tesoureiro de Vila Nova", grau: 1, inicio: "2021-01-05", fim: "2026-11-25", ativo: true }] },
  junto: { filhos: [{ nome: "Beatriz Moreira", matricula: 30641, sexo: "F" }, { nome: "Lucas Moreira", matricula: 30640, sexo: "M" }] }, pedido: { como: "PROPRIO" },
  assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } }
};
const LUCAS = {
  ...CARLOS, protocolo: "CARTA-2026-0320", codigo: "K7P-4M4", pessoa: { nome: "Lucas Moreira", matricula: 30640, sexo: "M", menor: true }, tratamento: "o menor",
  situacao: { codigo: "PAZ", membro: false, texto: "em Paz" },
  historico: { chegada: null, batismoAguas: null, batismoEspirito: null, consagracoes: [], cargos: [], estadoCivil: null, saida: { dia: "2026-11-25" } },
  curto: { funcao: null, cargos: [] }, junto: { com: { nome: "Carlos Moreira", matricula: 2317, sexo: "M" } }, pedido: { como: "RESPONSAVEL", por: "Carlos Moreira" }
};
const ENDERECO = { url: (p, s) => `https://app.exemplo.org/carta.html?p=${p}&s=${s}`, curto: "app.exemplo.org/carta" };
const SELO = "0123456789abcdef0123456789abcdef";
const plano = (partes) => partes.map((x) => (typeof x === "string" ? x : x.forte)).join("");

describe("a carta do Carlos (membro em comunhão, com os filhos)", () => {
  const t = textosDaCarta(CARLOS, { selo: SELO, endereco: ENDERECO });
  test("o cabeçalho, o título e o lugar e a data", () => {
    expect(t.cabecalho).toEqual({ igreja: "IEADESPA · Secretaria", congregacao: "Congregação Vila Nova · Área 2", protocolo: "CARTA-2026-0318" });
    expect(t.titulo).toBe("CARTA DE MUDANÇA");
    expect(t.local).toBe("Parauapebas, PA, 25/11/2026.");
    expect(t.saudacao).toBe("Saudações no SENHOR JESUS.");
  });
  test("a apresentação: o irmão, o nome em destaque, a matrícula com ponto, a congregação e só a cidade de destino", () => {
    expect(plano(t.apresentacao)).toBe("Apresentamos o portador desta carta, o irmão Carlos Moreira (Cartão de Membro nº 2.317), da Congregação Vila Nova, Área 2, "
      + "que se muda para a cidade de Marabá - PA.");
    expect(t.apresentacao.filter((x) => typeof x !== "string").map((x) => x.forte)).toEqual(["Carlos Moreira", "Marabá - PA"]);
  });
  test("as caixas e a situação; a recomendação", () => {
    expect(t.situacao).toEqual({ membro: true, congregado: false, texto: "em Comunhão", frase: null });
    expect(t.recomendacao).toBe("Nós o recomendamos que o recebais no Senhor, como usam os Santos.");
  });
  test("o histórico curto (o ajuste da r31): a última consagração e o cargo, com as datas", () => {
    expect(t.historico).toEqual([
      ["Chegada", "12/03/2009, por batismo, na Congregação Vila Nova"],
      ["Batismo nas águas", "12/03/2009, Congregação Vila Nova"],
      ["Batismo no Espírito Santo", "20/09/2010"],
      ["Consagrações", "Diácono, em 10/12/2017"],
      ["Cargos e funções", "Tesoureiro de Vila Nova, de 01/2021 a 25/11/2026"],
      ["Estado civil", "Casado"],
      ["Saída", "25/11/2026, com esta carta"]
    ]);
  });
  test("quem acompanha, quem emitiu, a assinatura impressa e o QR", () => {
    expect(t.acompanham).toBe("Acompanham o portador os filhos menores Beatriz Moreira (nº 30.641) e Lucas Moreira (nº 30.640), cada um com a sua carta.");
    expect(t.emitida).toBe("Emitida pelo sistema da IEADESPA em 25/11/2026, a pedido do próprio membro, pelo aplicativo.");
    expect(t.valeSemAssinatura).toBe("Vale sem assinatura: confira pelo QR.");
    expect(t.assinaturas).toEqual([{ nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, { nome: "Débora Lima", rotulo: "secretária" }]);
    expect(t.qr.url).toBe(`https://app.exemplo.org/carta.html?p=CARTA-2026-0318&s=${SELO}`);
    expect(t.qr.texto).toBe("Confira se esta carta é verdadeira: aponte a câmera do celular para o código. Ou abra app.exemplo.org/carta e digite K7P-4M2.");
  });
});

describe("a carta do Lucas (filho menor, congregado)", () => {
  const t = textosDaCarta(LUCAS, { selo: SELO, endereco: ENDERECO });
  test("o menor, em Paz, sem o que não existe (um traço)", () => {
    expect(plano(t.apresentacao)).toMatch(/^Apresentamos o portador desta carta, o menor Lucas Moreira \(Cartão de Membro nº 30\.640\)/);
    expect(t.situacao).toEqual({ membro: false, congregado: true, texto: "em Paz", frase: null });
    expect(t.historico.find((l) => l[0] === "Batismo nas águas")[1]).toBe("—");
    expect(t.historico.find((l) => l[0] === "Consagrações")[1]).toBe("—");
    expect(t.historico.find((l) => l[0] === "Saída")[1]).toBe("25/11/2026, com esta carta, junto com o pai");
  });
  test("acompanha o pai, que pediu; emitida a pedido do pai", () => {
    expect(t.acompanham).toBe("Acompanha o pai, Carlos Moreira (nº 2.317), que pediu esta carta.");
    expect(t.emitida).toBe("Emitida pelo sistema da IEADESPA em 25/11/2026, a pedido do pai, Carlos Moreira, pelo aplicativo.");
  });
});

describe("os outros casos", () => {
  test("a irmã: a portadora, a recomendação no feminino; a mãe acompanha", () => {
    const t = textosDaCarta({ ...CARLOS, pessoa: { ...CARLOS.pessoa, nome: "Ana Paula", sexo: "F" }, tratamento: "a irmã", junto: null }, { selo: SELO, endereco: ENDERECO });
    expect(plano(t.apresentacao)).toMatch(/^Apresentamos a portadora desta carta, a irmã Ana Paula/);
    expect(t.recomendacao).toBe("Nós a recomendamos que a recebais no Senhor, como usam os Santos.");
    expect(t.acompanham).toBeNull();
    const umaFilha = textosDaCarta({ ...CARLOS, pessoa: { ...CARLOS.pessoa, sexo: "F" }, junto: { filhos: [{ nome: "Beatriz Moreira", matricula: 30641, sexo: "F" }] } },
      { selo: SELO, endereco: ENDERECO });
    expect(umaFilha.acompanham).toBe("Acompanha a portadora a filha menor Beatriz Moreira (nº 30.641), com a sua carta.");
    const duasFilhas = textosDaCarta({ ...CARLOS, junto: { filhos: [{ nome: "Beatriz", matricula: 1, sexo: "F" }, { nome: "Rute", matricula: 2, sexo: "F" }, { nome: "Ana", matricula: 3, sexo: "F" }] } },
      { selo: SELO, endereco: ENDERECO });
    expect(duasFilhas.acompanham).toBe("Acompanham o portador as filhas menores Beatriz (nº 1), Rute (nº 2) e Ana (nº 3), cada uma com a sua carta.");
    const filha = textosDaCarta({ ...LUCAS, junto: { com: { nome: "Ana Paula", matricula: 2400, sexo: "F" } }, pedido: { como: "RESPONSAVEL", por: "Ana Paula" } },
      { selo: SELO, endereco: ENDERECO });
    expect(filha.acompanham).toBe("Acompanha a mãe, Ana Paula (nº 2.400), que pediu esta carta.");
    expect(filha.emitida).toMatch(/a pedido da mãe, Ana Paula,/);
  });
  test("em arrolamento: nenhuma caixa marcada e a frase no lugar da situação (D1)", () => {
    const t = textosDaCarta({ ...CARLOS, situacao: { codigo: "ARROLAMENTO", membro: null, texto: null, frase: "O cadastro desta pessoa estava em atualização no sistema da igreja." } },
      { selo: SELO, endereco: ENDERECO });
    expect(t.situacao).toEqual({ membro: false, congregado: false, texto: null, frase: "O cadastro desta pessoa estava em atualização no sistema da igreja." });
  });
  test("sem ninguém nos cargos do rodapé: só o cargo", () => {
    const t = textosDaCarta({ ...CARLOS, assinaturas: { pastor: { nome: null, rotulo: "pastor da congregação" }, secretaria: { nome: null, rotulo: "secretaria" } } },
      { selo: SELO, endereco: ENDERECO });
    expect(t.assinaturas).toEqual([{ nome: null, rotulo: "pastor da congregação" }, { nome: null, rotulo: "secretaria" }]);
  });
  test("o Espírito Santo com data aproximada; o cargo que continua; sem congregação", () => {
    const t = textosDaCarta({ ...CARLOS, congregacao: null, area: null,
      historico: { ...CARLOS.historico, batismoEspirito: { data: "2010-09-20", aproximada: true } },
      curto: { funcao: null, cargos: [{ nome: "Professor (EBD)", inicio: null, fim: null }, { nome: "Secretário (Conselho)", inicio: "2020-02-02", fim: null }] } },
    { selo: SELO, endereco: ENDERECO });
    expect(t.historico.find((l) => l[0] === "Batismo no Espírito Santo")[1]).toBe("por volta de 20/09/2010");
    expect(t.historico.find((l) => l[0] === "Cargos e funções")[1]).toBe("Professor (EBD)\nSecretário (Conselho), desde 02/2020");
    expect(t.cabecalho.congregacao).toBe("");
    expect(plano(t.apresentacao)).not.toMatch(/da Congregação/);
  });
  test("o congregado: a chegada é a apresentação (decisão de 02/12), como no desenho; no feminino; sem a congregação", () => {
    const comApresentacao = (sexo, congregacao) => textosDaCarta({ ...LUCAS, pessoa: { ...LUCAS.pessoa, sexo },
      historico: { ...LUCAS.historico, chegada: { data: "2018-05-14", forma: "APRESENTACAO", congregacao } } }, { selo: SELO, endereco: ENDERECO })
      .historico.find((l) => l[0] === "Chegada")[1];
    expect(comApresentacao("M", "Vila Nova")).toBe("14/05/2018, apresentado na Congregação Vila Nova");
    expect(comApresentacao("F", "Vila Nova")).toBe("14/05/2018, apresentada na Congregação Vila Nova");
    expect(comApresentacao("M", null)).toBe("14/05/2018, apresentado");
  });
});

describe("o nome do arquivo e a matrícula", () => {
  test("carta-<nome sem acento>.pdf", () => {
    expect(nomeDoArquivo(CARLOS)).toBe("carta-carlos-moreira.pdf");
    expect(nomeDoArquivo({ pessoa: { nome: "Débora Lima d'Ávila" } })).toBe("carta-debora-lima-d-avila.pdf");
  });
  test("a matrícula com o ponto de milhar", () => {
    expect(matriculaPorExtenso(2317)).toBe("2.317");
    expect(matriculaPorExtenso(30640)).toBe("30.640");
    expect(matriculaPorExtenso(991061)).toBe("991.061");
    expect(matriculaPorExtenso(12)).toBe("12");
  });
});
test("quem pediu, no rodapé: a secretaria por quem não usa o aplicativo (r31, a carta da dona Maria José), e o filho que sai junto por lá", () => {
  const base = { v: 1, protocolo: "CARTA-2026-0287", codigo: "M3D-8R2", emitidaEm: "2026-11-25", tratamento: "a irmã", destino: "Belém - PA", congregacao: "Vila Nova", area: "Área 2",
    situacao: { membro: true, texto: "em Comunhão" }, historico: { saida: { dia: "2026-11-25" } }, curto: {}, assinaturas: {} };
  const emitida = (extra) => textosDaCarta({ ...base, ...extra }, { selo: "a".repeat(32), endereco: ENDERECO }).emitida;
  expect(emitida({ pessoa: { nome: "Maria José Cardoso", matricula: 1208, sexo: "F" }, pedido: { como: "SECRETARIA", por: "Débora Lima", onde: "secretaria de Vila Nova" } }))
    .toBe("Emitida pelo sistema da IEADESPA em 25/11/2026, a pedido dela, pela secretaria de Vila Nova (Débora Lima).");
  expect(emitida({ pessoa: { nome: "Lucas Moreira", matricula: 30640, sexo: "M" }, junto: { com: { nome: "Carlos Moreira", matricula: 2317, sexo: "M" } },
    pedido: { como: "RESPONSAVEL", por: "Carlos Moreira", onde: "Secretaria Geral" } }))
    .toBe("Emitida pelo sistema da IEADESPA em 25/11/2026, a pedido do pai, Carlos Moreira, pela Secretaria Geral.");
});
