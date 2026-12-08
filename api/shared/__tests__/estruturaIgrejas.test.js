// FASE 10, módulo 3 (Estrutura), F10 — as regras puras das áreas e dos números (desenho aprovado: r35-igrejas, r35-mudar; respostas dele de 23/11):
// o próximo número (o de abertura: a Sede é a 1, a ordem é pelo número), o endereço da página no site, o "CEP e número" do formulário, o ponto de culto
// novo, a numeração que desce quando uma congregação fecha (o histórico guarda o número de cada época) e o nome que o passado guarda.
const R = require("../estruturaIgrejas");

describe("o próximo número de abertura", () => {
  test("é o maior que existe mais 1; sem nenhum, o 1 (a Sede); número vazio não conta", () => {
    expect(R.proximoNumero([1, 7, 45, 12])).toBe(46);
    expect(R.proximoNumero([])).toBe(1);
    expect(R.proximoNumero([null, undefined, 3])).toBe(4);
  });
});

describe("o endereço da página no site (slug)", () => {
  test("sem acento, em minúsculas e com hífen; o que já existe ganha -2, -3", () => {
    expect(R.slugDe("Nova Carajás", new Set())).toBe("nova-carajas");
    expect(R.slugDe("  São  João / Batista ", new Set())).toBe("sao-joao-batista");
    expect(R.slugDe("Nova Carajás", new Set(["nova-carajas"]))).toBe("nova-carajas-2");
    expect(R.slugDe("Nova Carajás", new Set(["nova-carajas", "nova-carajas-2"]))).toBe("nova-carajas-3");
  });
  test("nome só de sinais vira 'congregacao'", () => {
    expect(R.slugDe("!!!", new Set())).toBe("congregacao");
  });
});

describe("o campo 'CEP e número'", () => {
  test("vazio: nada; o CEP com o número, separados por vírgula ou espaço", () => {
    expect(R.lerCepENumero("")).toEqual({ cep: null, numero: null });
    expect(R.lerCepENumero(undefined)).toEqual({ cep: null, numero: null });
    expect(R.lerCepENumero("68515-000, 120")).toEqual({ cep: "68515-000", numero: "120" });
    expect(R.lerCepENumero("68515000 120A")).toEqual({ cep: "68515-000", numero: "120A" });
    expect(R.lerCepENumero("68515-000")).toEqual({ cep: "68515-000", numero: null });
  });
  test("o que não é CEP recebe a mensagem", () => {
    expect(R.lerCepENumero("Rua Dez, 120").erro).toMatch(/CEP/);
    expect(R.lerCepENumero("6851-000, 1").erro).toMatch(/CEP/);
  });
});

describe("a congregação nova (r35Nova)", () => {
  const hoje = "2027-02-07";
  const bom = { nome: " Nova Carajás ", areaId: 2, abertaEm: "2027-02-07", cepNumero: "68515-000, 120", bairroId: 4, pontoId: 9, senha: "x" };
  test("o pedido certo sai limpo", () => {
    expect(R.validarNova(bom, hoje)).toEqual({ ok: true, dados: { nome: "Nova Carajás", areaId: 2, abertaEm: "2027-02-07", cep: "68515-000", numeroCasa: "120", bairroId: 4, pontoId: 9 } });
    expect(R.validarNova({ ...bom, cepNumero: "", bairroId: null, pontoId: null }, hoje).dados).toMatchObject({ cep: null, numeroCasa: null, bairroId: null, pontoId: null });
  });
  test("o nome, a área e a abertura são obrigatórios", () => {
    expect(R.validarNova({ ...bom, nome: " " }, hoje).mensagem).toMatch(/nome/i);
    expect(R.validarNova({ ...bom, nome: "x".repeat(151) }, hoje).mensagem).toMatch(/nome/i);
    expect(R.validarNova({ ...bom, nome: "Nova\u0000" }, hoje).mensagem).toMatch(/nome/i);
    expect(R.validarNova({ ...bom, areaId: "2; DROP" }, hoje).mensagem).toMatch(/área/i);
    expect(R.validarNova({ ...bom, abertaEm: "07/02/2027" }, hoje).mensagem).toMatch(/abertura/i);
    expect(R.validarNova({ ...bom, abertaEm: "2027-02-30" }, hoje).mensagem).toMatch(/abertura/i);
  });
  test("a abertura não fica no futuro (a congregação nasce no dia em que a Geral cadastra; pode ser de antes); o bairro e o ponto, quando vêm, são números", () => {
    expect(R.validarNova({ ...bom, abertaEm: "2027-02-08" }, hoje).mensagem).toMatch(/abertura/i);
    expect(R.validarNova({ ...bom, abertaEm: "2027-01-20" }, hoje).ok).toBe(true);
    expect(R.validarNova({ ...bom, abertaEm: "1899-12-31" }, hoje).mensagem).toMatch(/abertura/i);
    expect(R.validarNova({ ...bom, bairroId: "x" }, hoje).mensagem).toMatch(/bairro/i);
    expect(R.validarNova({ ...bom, pontoId: -1 }, hoje).mensagem).toMatch(/ponto/i);
    expect(R.validarNova({ ...bom, cepNumero: "abc" }, hoje).mensagem).toMatch(/CEP/);
  });
  test("o número que não cabe no banco (maior que 2.147.483.647) é recusado aqui, antes de virar erro do banco", () => {
    expect(R.validarNova({ ...bom, areaId: 2 ** 40 }, hoje).mensagem).toMatch(/área/i);
    expect(R.validarNova({ ...bom, bairroId: 2 ** 31 }, hoje).mensagem).toMatch(/bairro/i);
    expect(R.validarNova({ ...bom, pontoId: 2 ** 40 }, hoje).mensagem).toMatch(/ponto/i);
    expect(R.validarPonto({ bairroId: 2 ** 40, dia: 2, hora: "19:30", responsavelMembroId: 5 }).mensagem).toMatch(/bairro/i);
    expect(R.validarPonto({ bairroId: 7, dia: 2, hora: "19:30", responsavelMembroId: 2 ** 40 }).mensagem).toMatch(/responsável/i);
    expect(R.validarMudanca({ areaId: 2 ** 40, desde: "2027-03-01" }, "2027-02-15").mensagem).toMatch(/área/i);
    expect(R.validarJuntar({ recebeId: 2 ** 40, em: "2027-03-01" }, "2027-02-15").mensagem).toMatch(/recebe/i);
    expect(R.validarNova({ ...bom, areaId: 2147483647 }, hoje).ok).toBe(true);
  });
});

describe("o ponto de culto (r35Ponto)", () => {
  const bom = { bairroId: 7, dia: 2, hora: "19:30", responsavelMembroId: 55, endereco: " Rua das Acácias, 18 · casa da irmã Rosa " };
  test("o pedido certo sai limpo; o endereço da casa é opcional", () => {
    expect(R.validarPonto(bom)).toEqual({ ok: true, dados: { bairroId: 7, dia: 2, hora: "19:30", responsavelMembroId: 55, endereco: "Rua das Acácias, 18 · casa da irmã Rosa" } });
    expect(R.validarPonto({ ...bom, endereco: "" }).dados.endereco).toBeNull();
  });
  test("o bairro, o dia e a hora e o responsável são obrigatórios", () => {
    expect(R.validarPonto({ ...bom, bairroId: null }).mensagem).toMatch(/bairro/i);
    expect(R.validarPonto({ ...bom, dia: 7 }).mensagem).toMatch(/dia/i);
    expect(R.validarPonto({ ...bom, dia: "2" }).mensagem).toMatch(/dia/i);
    expect(R.validarPonto({ ...bom, hora: "24:00" }).mensagem).toMatch(/hora/i);
    expect(R.validarPonto({ ...bom, hora: "7h" }).mensagem).toMatch(/hora/i);
    expect(R.validarPonto({ ...bom, responsavelMembroId: 0 }).mensagem).toMatch(/responsável/i);
    expect(R.validarPonto({ ...bom, endereco: "x".repeat(301) }).mensagem).toMatch(/endereço/i);
  });
});

describe("a numeração que desce (r35Numeros)", () => {
  const congs = [{ id: 1, nome: "Sede", numero: 1 }, { id: 7, nome: "Vila Nova", numero: 7 }, { id: 13, nome: "São Jorge", numero: 13 },
    { id: 15, nome: "Bela Vista", numero: 15 }, { id: 46, nome: "Nova Carajás", numero: 46 }, { id: 99, nome: "Sem número", numero: null }];
  test("fecha a 12: as que vêm depois descem um número, em ordem; as de antes e as sem número não mudam", () => {
    expect(R.renumeracao(congs, 12)).toEqual([{ id: 13, nome: "São Jorge", de: 13, para: 12 }, { id: 15, nome: "Bela Vista", de: 15, para: 14 },
      { id: 46, nome: "Nova Carajás", de: 46, para: 45 }]);
  });
  test("fecha a que não tem número: ninguém desce", () => {
    expect(R.renumeracao(congs, null)).toEqual([]);
  });
});

describe("mudar de área (r35Mudar) e fechar ou juntar (r35Juntar)", () => {
  const hoje = "2027-02-15";
  test("mudar: a área nova e a data (de hoje até um ano); o motivo é opcional e fica guardado", () => {
    expect(R.validarMudanca({ areaId: 5, desde: "2027-03-01", motivo: " Do outro lado da PA-275. " }, hoje))
      .toEqual({ ok: true, dados: { areaId: 5, desde: "2027-03-01", motivo: "Do outro lado da PA-275." } });
    expect(R.validarMudanca({ areaId: 5, desde: "2027-02-15" }, hoje).dados.motivo).toBeNull();
    expect(R.validarMudanca({ areaId: 5, desde: "2027-02-14" }, hoje).mensagem).toMatch(/passado/i);
    expect(R.validarMudanca({ areaId: 5, desde: "2028-02-16" }, hoje).mensagem).toMatch(/ano/i);
    expect(R.validarMudanca({ areaId: null, desde: "2027-03-01" }, hoje).mensagem).toMatch(/área/i);
    expect(R.validarMudanca({ areaId: 5, desde: "2027-03-01", motivo: "x".repeat(501) }, hoje).mensagem).toMatch(/motivo/i);
  });
  test("juntar: quem recebe e a data (de hoje até um ano)", () => {
    expect(R.validarJuntar({ recebeId: 7, em: "2027-02-28" }, hoje)).toEqual({ ok: true, dados: { recebeId: 7, em: "2027-02-28" } });
    expect(R.validarJuntar({ recebeId: "7", em: "2027-02-28" }, hoje).mensagem).toMatch(/recebe/i);
    expect(R.validarJuntar({ recebeId: 7, em: "2027-01-01" }, hoje).mensagem).toMatch(/passado/i);
  });
  test("o nome que o passado guarda: 'Monte Sião (nº 12, fechada em 28/02/2027)'", () => {
    expect(R.nomeDoPassado({ nome: "Monte Sião", numero: 12, fechadaEm: "2027-02-28" })).toBe("Monte Sião (nº 12, fechada em 28/02/2027)");
    expect(R.nomeDoPassado({ nome: "Monte Sião", numero: null, fechadaEm: "2027-02-28" })).toBe("Monte Sião (fechada em 28/02/2027)");
    expect(R.nomeDoPassado({ nome: "Vila Nova", numero: 7, fechadaEm: null })).toBe("Vila Nova");
  });
});
