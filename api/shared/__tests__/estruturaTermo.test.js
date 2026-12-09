// O termo de posse (FASE 10, módulo 3, F4): as regras puras de shared/estruturaTermo.js — o texto das três partes (r34-posse; o dirigente com o Art. 117
// do Regimento), a frase da assinatura com a senha (a resposta dele de 03/12: nada de código por e-mail), o resumo do texto, o código de conferência,
// as quatro assinaturas, o que falta e quem baixa o PDF. Dados de mentira.
const t = require("../estruturaTermo");

const DEBORA = {
  modelo: { chave: "SECRETARIO", texto: "manter em dia, no sistema da IEADESPA, o rol de membros e congregados." },
  nome: "Débora Lima", cpf: "00000000000", endereco: "Rua Onze, 52, bairro Vila Nova, Parauapebas-PA",
  cargo: { nome: "Secretário", posicoes: 2, nivel: "CONGREGACAO" }, posicao: 1,
  lugar: { tipo: "CONGREGACAO", nome: "Vila Nova" }, inicio: "2027-01-05", fim: "2027-12-31", data: "2027-01-05"
};

describe("a função e o lugar no termo", () => {
  test("o 1º e o 2º levam a posição; o lugar da congregação e o da área", () => {
    expect(t.funcaoNoTermo({ nome: "Secretário", posicoes: 2, nivel: "CONGREGACAO" }, 1)).toBe("1º Secretário");
    expect(t.funcaoNoTermo({ nome: "Vice-dirigente", posicoes: 1, nivel: "CONGREGACAO" }, 1)).toBe("Vice-dirigente");
    expect(t.funcaoNoTermo({ nome: "Secretário da área", posicoes: 1, nivel: "AREA" }, 1)).toBe("Secretário");
    expect(t.funcaoNoTermo({ nome: "Pastor de área", posicoes: 1, nivel: "AREA" }, 1)).toBe("Pastor");
    expect(t.lugarNoTermo({ tipo: "CONGREGACAO", nome: "Vila Nova" })).toBe("da Congregação Vila Nova");
    expect(t.lugarNoTermo({ tipo: "AREA", nome: "Área 2" })).toBe("da Área 2");
    expect(t.lugarNoTermo({ tipo: "AREA", nome: "Distrito Sede" })).toBe("da área Distrito Sede");
  });
  test("as datas por extenso (o dia 1 é 1º)", () => {
    expect(t.dataPorExtenso("2027-01-05")).toBe("5 de janeiro de 2027");
    expect(t.dataPorExtenso("2027-01-01")).toBe("1º de janeiro de 2027");
    expect(t.dataPorExtenso("2027-12-31")).toBe("31 de dezembro de 2027");
  });
});

describe("as três partes (r34-posse)", () => {
  test("a parte 1 de quem não é dirigente: a qualificação com o CNPJ do Estatuto, o serviço do modelo, a natureza voluntária e a entrega", () => {
    const p = t.parte1(DEBORA);
    expect(p.map((x) => x[0])).toEqual(["QUALIFICAÇÃO:", "DO SERVIÇO:", "DA NATUREZA VOLUNTÁRIA:", "DA ENTREGA:"]);
    expect(p[0][1]).toContain("CNPJ nº 10.743.586/0001-38, neste ato representada por seu Presidente e por seu Secretário Geral.");
    expect(p[0][1]).toContain("OUTORGADO: Débora Lima, CPF nº 000.000.000-00, residente em Rua Onze, 52, bairro Vila Nova, Parauapebas-PA.");
    expect(p[0][1]).toContain("FUNÇÃO: 1º Secretário da Congregação Vila Nova.");
    expect(p[1][1]).toBe("O OUTORGADO assume, de 5 de janeiro a 31 de dezembro de 2027, a função de 1º Secretário da Congregação Vila Nova, para manter em dia, no sistema da IEADESPA, o rol de membros e congregados.");
    expect(p[3][1]).toBe("Compromete-se a entregar a função, os documentos e o acesso ao sistema em dia em 31 de dezembro de 2027, ou antes, quando outro for posto em seu lugar.");
  });
  test("a parte 1 do dirigente é o Art. 117, transcrito sem mudar uma palavra, com a data da assinatura", () => {
    const p = t.parte1({ ...DEBORA, modelo: { chave: "DIRIGENTE", texto: "" }, nome: "Rui Andrade", cargo: { nome: "Dirigente", posicoes: 1, nivel: "CONGREGACAO" }, lugar: { tipo: "CONGREGACAO", nome: "Monte Sião" }, data: "2026-12-02" });
    expect(p.map((x) => x[0])).toEqual(["QUALIFICAÇÃO:", "CLÁUSULAS DE ADESÃO:", "DA ADESÃO LEGAL E ESTATUTÁRIA:", "DA NATUREZA VOLUNTÁRIA E ENTREGA:", ""]);
    expect(p[0][1]).toBe("OUTORGANTE: IGREJA EVANGÉLICA ASSEMBLEIA DE DEUS – MINISTÉRIO DO SETA EM PARAUAPEBAS (IEADESPA), CNPJ nº 10.743.586/0001-38, neste ato representada por seu Presidente. OUTORGADO (DIRIGENTE): Rui Andrade, CPF nº 000.000.000-00, residente em Rua Onze, 52, bairro Vila Nova, Parauapebas-PA. FUNÇÃO: Dirigente Titular da Congregação Monte Sião.");
    expect(p[2][1]).toMatch(/^O OUTORGADO declara, sob as penas da lei, que leu integralmente e compreendeu o Estatuto Social e o Regimento Interno da IEADESPA \(registrado em Cartório\)/);
    expect(p[3][1]).toMatch(/acarreta destituição automática e responsabilização civil\.$/);
    expect(p[4][1]).toBe("Parauapebas-PA, 2 de dezembro de 2026.");
    expect(t.tituloDoTermo(DEBORA)).toBe("TERMO DE POSSE E SERVIÇO VOLUNTÁRIO · 1º SECRETÁRIO");
    expect(t.tituloDoTermo({ ...DEBORA, modelo: { chave: "DIRIGENTE" } })).toBe("TERMO DE POSSE E ADESÃO AO REGIMENTO INTERNO - IEADESPA");
  });
  test("a LGPD e o acesso, iguais para todos, com o nome e a função; o acesso fala da senha, não do PIN", () => {
    expect(t.parte2(DEBORA)).toMatch(/^Eu, Débora Lima, sei que, na função, posso ver dados pessoais de membros e congregados/);
    expect(t.parte2(DEBORA)).toMatch(/Lei nº 13\.709\/2018 \(LGPD\)\.$/);
    const a = t.parte3(DEBORA);
    expect(a).toMatch(/^Recebo o acesso de 1º secretário de Vila Nova no sistema da IEADESPA\./);
    expect(a).toContain("a minha senha não se empresta a ninguém");
    expect(a).not.toContain("PIN");
  });
  test("a frase do aceite: com a senha, sem código nem e-mail", () => {
    expect(t.FRASE).toBe("Declaro que aceito assinar este termo pelo sistema da IEADESPA, com a minha senha, e que essa assinatura eletrônica vale como a minha.");
    expect(t.FRASE_LOTE(14, "Presidente")).toBe("Assino os 14 termos marcados pelo sistema da IEADESPA, como Presidente, com a minha senha.");
    expect(t.FRASE_LOTE(1, "Secretário Geral")).toBe("Assino o termo marcado pelo sistema da IEADESPA, como Secretário Geral, com a minha senha.");
  });
});

describe("o texto assinado e o resumo dele", () => {
  test("o texto junta o título, as três partes e a frase; o resumo muda se uma letra mudar", () => {
    const texto = t.textoDoTermo(DEBORA);
    expect(texto).toContain("PARTE 1 DE 3 · O SERVIÇO DO CARGO");
    expect(texto).toContain("PARTE 2 DE 3 · PROTEÇÃO DE DADOS PESSOAIS (LGPD)");
    expect(texto).toContain("PARTE 3 DE 3 · ACESSO AO SISTEMA");
    expect(texto.endsWith(t.FRASE)).toBe(true);
    const r = t.resumo(texto);
    expect(r).toMatch(/^[0-9A-F]{64}$/);
    expect(t.resumo(texto)).toBe(r);
    expect(t.resumo(texto.replace("Débora", "Debora"))).not.toBe(r);
    expect(t.resumoCurto("3F9A71C0" + "0".repeat(48) + "8B2EC21E")).toBe("3F9A 71C0 … 8B2E C21E");
  });
});

describe("o texto guardado, lido de volta em partes (o termo aceito mostra o que foi aceito, não o modelo de hoje)", () => {
  test("o título, as cláusulas da parte 1, a LGPD, o acesso e a frase", () => {
    const p = t.partesDoTexto(t.textoDoTermo(DEBORA));
    expect(p.titulo).toBe("TERMO DE POSSE E SERVIÇO VOLUNTÁRIO · 1º SECRETÁRIO");
    expect(p.parte1).toEqual(t.parte1(DEBORA));
    expect(p.parte2).toBe(t.parte2(DEBORA));
    expect(p.parte3).toBe(t.parte3(DEBORA));
    expect(p.frase).toBe(t.FRASE);
    const dir = { ...DEBORA, modelo: { chave: "DIRIGENTE" }, cargo: { nome: "Dirigente", posicoes: 1, nivel: "CONGREGACAO" } };
    expect(t.partesDoTexto(t.textoDoTermo(dir)).parte1).toEqual(t.parte1(dir));
    expect(t.partesDoTexto("")).toBeNull();
  });
});

describe("o código de conferência", () => {
  test("9 letras e números sem os que se confundem, em três grupos", () => {
    for (let i = 0; i < 50; i++) {
      const c = t.gerarCodigo();
      expect(c).toMatch(/^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}$/);
    }
    expect(new Set(Array.from({ length: 200 }, () => t.gerarCodigo())).size).toBe(200);
  });
  test("normalizar o que a pessoa digita ou o QR traz; lixo vira null", () => {
    expect(t.normalizarCodigo("d4m-8k2-7qx")).toBe("D4M-8K2-7QX");
    expect(t.normalizarCodigo("D4M8K27QX")).toBe("D4M-8K2-7QX");
    expect(t.normalizarCodigo("D4M-8K2-7Q")).toBeNull();
    expect(t.normalizarCodigo("D4M-8K2-7Q0")).toBeNull();          // o 0 não existe no alfabeto
    expect(t.normalizarCodigo("'; DROP TABLE x --")).toBeNull();
    expect(t.normalizarCodigo(["D4M8K27QX"])).toBeNull();
    expect(t.normalizarCodigo(null)).toBeNull();
  });
});

describe("as quatro assinaturas e o que falta", () => {
  const base = { aceitoEm: null, postoPor: 7, presidenteEm: null, secretarioEm: null };
  test("quantas estão feitas e a frase do que falta (a área, r34-area)", () => {
    expect(t.feitas(base)).toBe(1);
    expect(t.falta(base)).toBe("falta a pessoa aceitar");
    const aceito = { ...base, aceitoEm: "2027-01-05T21:20:00Z" };
    expect(t.feitas(aceito)).toBe(2);
    expect(t.falta(aceito)).toBe("faltam o Presidente e o Sec. Geral");
    expect(t.falta({ ...aceito, presidenteEm: "2027-01-08T10:40:00Z" })).toBe("falta o Secretário Geral");
    expect(t.falta({ ...aceito, secretarioEm: "2027-01-09T13:05:00Z" })).toBe("falta o Presidente");
    const completo = { ...aceito, presidenteEm: "2027-01-08T10:40:00Z", secretarioEm: "2027-01-09T13:05:00Z" };
    expect(t.feitas(completo)).toBe(4);
    expect(t.falta(completo)).toBe("completo");
    expect(t.feitas({ ...completo, postoPor: null })).toBe(3);
  });
  test("a hora de Brasília e o aparelho", () => {
    expect(t.quando("2027-01-05T21:20:00Z")).toBe("05/01/2027, às 18h20");
    expect(t.quando("2027-01-05T12:05:00.000Z")).toBe("05/01/2027, às 9h05");
    expect(t.quando(null)).toBe("");
    expect(t.aparelhoDe("Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 Mobile Safari/537.36")).toBe("celular Android");
    expect(t.aparelhoDe("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)")).toBe("iPhone");
    expect(t.aparelhoDe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("computador");
    expect(t.aparelhoDe(undefined)).toBe("aparelho não identificado");
  });
  test("a lista das quatro, com o como de cada uma (a linha do PDF, r35-assinar, com a senha)", () => {
    const l = t.assinaturas({
      ...base, aceitoEm: "2027-01-05T21:20:00Z", aceitoComo: "PESSOA", aceitoAparelho: "celular Android", pessoaNome: "Débora Lima",
      postoPorNome: "Pr. Abel Nogueira", postoEm: "2027-01-05T12:12:00Z", presidenteNome: "Pr. Samuel Araújo", presidenteEm: "2027-01-08T10:42:00Z", presidenteAparelho: "computador",
      secretarioNome: null
    });
    expect(l).toEqual([
      { papel: "Tomou posse", nome: "Débora Lima", quando: "05/01/2027, às 18h20", como: "com a senha · celular Android", feita: true },
      { papel: "Deu a posse", nome: "Pr. Abel Nogueira", quando: "05/01/2027, às 9h12", como: "ao pôr no cargo", feita: true },
      { papel: "Presidente", nome: "Pr. Samuel Araújo", quando: "08/01/2027, às 7h42", como: "com a senha · computador", feita: true },
      { papel: "Secretário Geral", nome: "", quando: "", como: "", feita: false }
    ]);
    const balcao = t.assinaturas({ ...base, aceitoEm: "2027-01-07T12:00:00Z", aceitoComo: "BALCAO", aceitoAparelho: "computador", pessoaNome: "Sueli Rocha", atendidoPorNome: "Débora Lima", atendidoOnde: "secretaria de Vila Nova" });
    expect(balcao[0].como).toBe("com a senha, no balcão da secretaria de Vila Nova, atendida por Débora Lima");
  });
});

describe("quem baixa o PDF (com o CPF e o endereço) e quem vê o CPF inteiro", () => {
  const termo = { pessoaId: 10, postoPor: 20 };
  test("baixam a pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral", () => {
    expect(t.podeBaixarPdf(termo, { membroId: 10 })).toBe(true);
    expect(t.podeBaixarPdf(termo, { membroId: 20 })).toBe(true);
    expect(t.podeBaixarPdf(termo, { membroId: 30, papeis: ["PRESIDENTE"] })).toBe(true);
    expect(t.podeBaixarPdf(termo, { membroId: 31, papeis: ["SECRETARIO"] })).toBe(true);
    expect(t.podeBaixarPdf(termo, { membroId: 40, papeis: [] })).toBe(false);
    expect(t.podeBaixarPdf({ pessoaId: 10, postoPor: null }, { membroId: 0 })).toBe(false);
  });
  test("o CPF inteiro só para a pessoa e para a Geral que assina; quem pôs no cargo recebe o CPF mascarado (a regra de 13/11)", () => {
    expect(t.cpfNoTermo("12345678909", termo, { membroId: 10 })).toBe("123.456.789-09");
    expect(t.cpfNoTermo("12345678909", termo, { membroId: 30, papeis: ["PRESIDENTE"] })).toBe("123.456.789-09");
    expect(t.cpfNoTermo("12345678909", termo, { membroId: 20 })).toBe("***.456.789-**");
    expect(t.cpfNoTermo(null, termo, { membroId: 10 })).toBe("não informado");
  });
});

describe("os pedidos (lixo vira 400 antes do banco)", () => {
  test("o aceite pede a frase marcada e a senha", () => {
    expect(t.validarAceite({ senha: "1234", frase: true })).toEqual({ senha: "1234" });
    expect(t.validarAceite({ senha: "1234" }).erro).toBe("Marque a frase para assinar.");
    expect(t.validarAceite({ senha: "1234", frase: "true" }).erro).toBe("Marque a frase para assinar.");
    expect(t.validarAceite({ senha: "", frase: true }).erro).toBe("Digite a sua senha.");
    expect(t.validarAceite({ senha: 1234, frase: true }).erro).toBe("Digite a sua senha.");
    expect(t.validarAceite({ senha: "x".repeat(201), frase: true }).erro).toBe("Digite a sua senha.");
    expect(t.validarAceite(null).erro).toBeDefined();
    expect(t.validarAceite([]).erro).toBeDefined();
  });
  test("o lote: de 1 a 500 termos, sem repetir, ids inteiros", () => {
    expect(t.validarLote({ termoIds: [3, 1, 3], senha: "abc", frase: true })).toEqual({ termoIds: [1, 3], senha: "abc" });
    expect(t.validarLote({ termoIds: [], senha: "abc", frase: true }).erro).toBe("Marque pelo menos um termo.");
    expect(t.validarLote({ termoIds: ["1; DROP"], senha: "abc", frase: true }).erro).toBe("Marque pelo menos um termo.");
    expect(t.validarLote({ termoIds: Array.from({ length: 501 }, (_, i) => i + 1), senha: "abc", frase: true }).erro).toBe("No máximo 500 termos de uma vez.");
    expect(t.validarLote({ termoIds: [1], senha: "abc" }).erro).toBe("Marque a frase para assinar.");
  });
  test("o modelo: texto de 20 a 1500 letras, sem < nem >", () => {
    expect(t.validarModelo({ texto: "  cuidar do patrimônio da Congregação e prestar contas.  " })).toEqual({ texto: "cuidar do patrimônio da Congregação e prestar contas." });
    expect(t.validarModelo({ texto: "curto" }).erro).toBe("O texto do modelo tem de ter de 20 a 1.500 letras.");
    expect(t.validarModelo({ texto: "<script>alert(1)</script> e mais texto aqui" }).erro).toBe("O texto não pode ter < nem >.");
    expect(t.validarModelo({}).erro).toBeDefined();
  });
  test("r37-modelo: entre colchetes, só os três campos que o sistema preenche", () => {
    expect(t.validarModelo({ texto: "dirigir a EBD da [congregação] como [cargo], desde [data da posse]." }).texto).toBe("dirigir a EBD da [congregação] como [cargo], desde [data da posse].");
    expect(t.validarModelo({ texto: "dirigir a EBD e falar com [nome] sobre as revistas." }).erro).toBe("Entre colchetes, só [cargo], [congregação] e [data da posse].");
    expect(t.validarModelo({ texto: "dirigir a EBD [cargo e cuidar das revistas da classe." }).erro).toBe("Entre colchetes, só [cargo], [congregação] e [data da posse].");
  });
  test("r37-modelo: o modelo novo pede o nome, os cargos (de 1 a 30, sem repetir) e o texto", () => {
    const bom = { nome: "  Líder   da EBD ", cargoIds: [12, 13], texto: "dirigir a Escola Bíblica Dominical da Congregação." };
    expect(t.validarModeloNovo(bom)).toEqual({ nome: "Líder da EBD", cargoIds: [12, 13], texto: "dirigir a Escola Bíblica Dominical da Congregação." });
    expect(t.validarModeloNovo({ ...bom, nome: "EB" }).erro).toBe("O nome do modelo tem de ter de 3 a 60 letras.");
    expect(t.validarModeloNovo({ ...bom, nome: "x".repeat(61) }).erro).toBe("O nome do modelo tem de ter de 3 a 60 letras.");
    expect(t.validarModeloNovo({ ...bom, nome: "<b>EBD</b>" }).erro).toBe("O nome não pode ter < nem >.");
    expect(t.validarModeloNovo({ ...bom, nome: 7 }).erro).toBe("Escreva o nome do modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: [] }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: "12" }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: [12, 12] }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: [12, 1.5] }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: [0] }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, cargoIds: Array.from({ length: 31 }, (_, i) => i + 1) }).erro).toBe("Escolha para quais cargos é o modelo.");
    expect(t.validarModeloNovo({ ...bom, texto: "curto" }).erro).toBe("O texto do modelo tem de ter de 20 a 1.500 letras.");
    expect(t.validarModeloNovo(null).erro).toBeDefined();
  });
  test("r37-modelo: a chave do modelo vem do nome (só letras sem acento e _, de 3 a 20)", () => {
    expect(t.chaveDoNome("Líder da EBD")).toBe("LIDER_DA_EBD");
    expect(t.chaveDoNome("Ação social e missões urbanas")).toBe("ACAO_SOCIAL_E_MISSOE");
    expect(t.chaveDoNome("Classe 2 da EBD")).toBe("CLASSE_DA_EBD");
    expect(t.chaveDoNome("EB")).toBe("MODELO_EB");
    expect(t.chaveDoNome("12345")).toBe("MODELO");
    expect(t.chaveDoNome("Música e louvor de jovens adultos")).toMatch(/^[A-Z_]{3,20}$/);
    expect(t.chaveDoNome("Música e louvor de jovens adultos")).not.toMatch(/_$/);
  });
  test("r37-modelo: quem usa, dito pelos cargos escolhidos", () => {
    expect(t.quemUsaDosCargos(["Líder da EBD"])).toBe("líder da EBD");
    expect(t.quemUsaDosCargos(["Líder da EBD", "Vice-líder da EBD"])).toBe("líder da EBD e vice-líder da EBD");
    expect(t.quemUsaDosCargos(["Líder da EBD", "Vice-líder da EBD", "Secretário da EBD"])).toBe("líder da EBD, vice-líder da EBD e secretário da EBD");
    expect(t.quemUsaDosCargos(["EBD infantil", "Líder dos jovens"])).toBe("EBD infantil e líder dos jovens");
    const longo = t.quemUsaDosCargos(Array.from({ length: 8 }, (_, i) => `Coordenador da classe número ${"abcdefgh"[i]}`));
    expect(longo).toBe("8 cargos");
  });
  test("r37-modelo: o texto do serviço com os campos preenchidos com a pessoa", () => {
    const p = t.parte1({ ...DEBORA, modelo: { chave: "LIDER_DA_EBD", texto: "dirigir a EBD da [congregação] como [cargo] desde [data da posse]." } });
    const servico = p.find(([tit]) => tit === "DO SERVIÇO:")[1];
    expect(servico).toMatch(/para dirigir a EBD da Vila Nova como 1º Secretário desde 5 de janeiro de 2027\.$/);
  });
});
