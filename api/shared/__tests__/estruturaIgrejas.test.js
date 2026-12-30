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
  const dePara = (outras, saiu) => R.renumeracao(outras, saiu).map((x) => [x.nome, x.de, x.para]);
  const nomes = (outras, saiu) => R.renumeracao(outras, saiu).map((x) => x.nomeNovo);
  test("sai a 12: as que vêm depois descem um número, em ordem; as de antes e as sem número não mudam", () => {
    expect(dePara(congs, { nome: "Monte Sião", numero: 12 })).toEqual([["São Jorge", 13, 12], ["Bela Vista", 15, 14], ["Nova Carajás", 46, 45]]);
    expect(R.renumeracao(congs, { nome: "Monte Sião", numero: 12 })[0]).toEqual({ id: 13, nome: "São Jorge", nomeNovo: "São Jorge", numero: 13, numeroNovo: 12, de: 13, para: 12 });
  });
  test("sai a que não tem número: ninguém desce", () => {
    expect(R.renumeracao(congs, { nome: "Sem Número", numero: null })).toEqual([]);
  });
  // #333 (30/12/2026): "as outras descem um número", também no número escrito no começo do nome
  test("o número do nome desce junto, com a mesma forma de escrever (zeros, espaços e traço)", () => {
    const l = [{ id: 1, nome: "1 - Sede", numero: 1 }, { id: 2, nome: "13 - Peniel", numero: 13 }, { id: 3, nome: "14-Ebenézer", numero: 14 }, { id: 4, nome: "Betel", numero: 15 }];
    expect(nomes(l, { nome: "12 - Monte Belo", numero: 12 })).toEqual(["12 - Peniel", "13-Ebenézer", "Betel"]);
    const zeros = [{ id: 1, nome: "09 - Sinai", numero: 9 }, { id: 2, nome: "10 - Betânia", numero: 10 }, { id: 3, nome: "11 - Moriá", numero: 11 }];
    expect(nomes(zeros, { nome: "08 - Monte Belo", numero: 8 })).toEqual(["08 - Sinai", "09 - Betânia", "10 - Moriá"]);
  });
  test("o número só no nome (a coluna vazia): desce no nome, e a coluna continua vazia; a que só tem a coluna desce nela", () => {
    const r = R.renumeracao([{ id: 2, nome: "13 - Peniel", numero: null }, { id: 3, nome: "Nova Vida", numero: 46 }], { nome: "12 - Monte Belo", numero: null });
    expect(r).toEqual([{ id: 2, nome: "13 - Peniel", nomeNovo: "12 - Peniel", numero: null, numeroNovo: null, de: 13, para: 12 },
      { id: 3, nome: "Nova Vida", nomeNovo: "Nova Vida", numero: 46, numeroNovo: 45, de: 46, para: 45 }]);
  });
  test("a regra única do número (#332): a coluna; sem ela, até 4 algarismos e hífen no começo do nome; sem nenhum, sem número", () => {
    expect([{ numero: 7, nome: "11 - Sinai" }, { numero: null, nome: "11 - Nova Jerusalém" }, { nome: "0011-Sinai" }, { nome: "11111 - Sinai" }, { nome: "3ª Igreja" }, { nome: "11 – Sinai" }, { nome: "0 - Sinai" }]
      .map(R.numeroDaCongregacao)).toEqual([7, 11, 11, null, null, null, null]);
    // o travessão não dá número a ninguém, mas acompanha a coluna de quem tem uma
    expect(nomes([{ id: 2, nome: "11 – Sinai", numero: 11 }, { id: 3, nome: "12 – Betel", numero: null }], { nome: "10 - Moriá", numero: null })).toEqual(["10 – Sinai"]);
  });
  test("como na produção: a coluna vazia em todas e o número só no nome", () => {
    const l = ["1 - Sede", "2 - Betel", "10 - Moriá", "11 - Nova Jerusalém", "12 - Peniel"].map((nome, i) => ({ id: i + 1, nome, numero: null }));
    expect(nomes(l.filter((c) => c.id !== 3), l[2])).toEqual(["10 - Nova Jerusalém", "11 - Peniel"]);
  });
  test("o número e o nome que não combinam: cada um desce pelo seu", () => {
    const r = R.renumeracao([{ id: 2, nome: "30 - Peniel", numero: 5 }, { id: 3, nome: "6 - Betel", numero: 20 }], { nome: "12 - Monte Belo", numero: 12 });
    expect(r.map((x) => [x.nomeNovo, x.numeroNovo])).toEqual([["29 - Peniel", 5], ["6 - Betel", 19]]);
  });
  test("o número repetido: enquanto outra aberta continua com ele, não há buraco, e ninguém desce", () => {
    expect(R.renumeracao([{ id: 2, nome: "12 - Peniel", numero: null }, { id: 3, nome: "13 - Betel", numero: null }], { nome: "12 - Monte Belo", numero: null })).toEqual([]);
  });
  test("o nome que começa com número sem traço não é numeração: fica como está", () => {
    expect(R.renumeracao([{ id: 2, nome: "20 de Novembro", numero: 13 }], { nome: "Monte Belo", numero: 12 })[0].nomeNovo).toBe("20 de Novembro");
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
  test("fechar: a que recebe está aberta, não é ela mesma e não vai fechar; a que fecha não está recebendo outra", () => {
    const recebe = { id: 7, nome: "Vila Nova" };
    expect(R.conferirFechamento({ id: 12, recebe })).toBeNull();
    expect(R.conferirFechamento({ id: 12, recebe: null })).toEqual({ status: 400, mensagem: expect.stringMatching(/da lista/i) });
    expect(R.conferirFechamento({ id: 7, recebe })).toEqual({ status: 400, mensagem: expect.stringMatching(/si mesma/i) });
    expect(R.conferirFechamento({ id: 12, recebe, fechaTambem: "2027-03-10" }))
      .toEqual({ status: 409, mensagem: "Vila Nova também está marcada para fechar em 10/03/2027. Escolha outra." });
    expect(R.conferirFechamento({ id: 12, recebe, vaiReceber: { nome: "Sião II", em: "2027-03-10" } }))
      .toEqual({ status: 409, mensagem: "Esta congregação vai receber Sião II em 10/03/2027. Desmarque aquele fechamento antes." });
  });
  test("a numeração desce na ordem certa: o dia do fechamento primeiro; no mesmo dia, o número maior antes", () => {
    const fechamentos = [{ mudancaId: 1, em: "2027-03-05", numero: 12 }, { mudancaId: 2, em: "2027-02-28", numero: 12 },
      { mudancaId: 3, em: "2027-02-28", numero: 20 }, { mudancaId: 4, em: "2027-02-28", numero: null }];
    expect(R.ordemDosFechamentos(fechamentos).map((f) => f.mudancaId)).toEqual([3, 2, 4, 1]);
    expect(fechamentos.map((f) => f.mudancaId)).toEqual([1, 2, 3, 4]);
  });
  test("o nome que o passado guarda: 'Monte Sião (nº 12, fechada em 28/02/2027)'", () => {
    expect(R.nomeDoPassado({ nome: "Monte Sião", numero: 12, fechadaEm: "2027-02-28" })).toBe("Monte Sião (nº 12, fechada em 28/02/2027)");
    expect(R.nomeDoPassado({ nome: "Monte Sião", numero: null, fechadaEm: "2027-02-28" })).toBe("Monte Sião (fechada em 28/02/2027)");
    expect(R.nomeDoPassado({ nome: "Vila Nova", numero: 7, fechadaEm: null })).toBe("Vila Nova");
  });
});

describe("a área nova (r36AreaNova) e trocar o pastor de área (r36Trocar)", () => {
  const hoje = "2027-02-15";
  test("área nova: o nome, o pastor e ao menos uma congregação (sem repetir); o número vem sozinho", () => {
    expect(R.validarAreaNova({ nome: "  Área   13 ", pastorMembroId: 41, congregacaoIds: [40, 42, 44, 42] }))
      .toEqual({ ok: true, dados: { nome: "Área 13", pastorMembroId: 41, congregacaoIds: [40, 42, 44] } });
    expect(R.validarAreaNova({ nome: "Á", pastorMembroId: 41, congregacaoIds: [40] }).mensagem).toMatch(/nome/i);
    expect(R.validarAreaNova({ nome: "Área 13\u0007", pastorMembroId: 41, congregacaoIds: [40] }).mensagem).toMatch(/nome/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: null, congregacaoIds: [40] }).mensagem).toMatch(/pastor/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: 41, congregacaoIds: [] }).mensagem).toMatch(/congrega/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: 41, congregacaoIds: "40" }).mensagem).toMatch(/congrega/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: 41, congregacaoIds: [40, "x"] }).mensagem).toMatch(/congrega/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: 41, congregacaoIds: Array.from({ length: 201 }, (_, i) => i + 1) }).mensagem).toMatch(/congrega/i);
    expect(R.validarAreaNova({ nome: "Área 13", pastorMembroId: 2 ** 40, congregacaoIds: [40] }).mensagem).toMatch(/pastor/i);
  });
  test("trocar: o pastor novo, a data (de hoje até um ano) e quem decidiu (até 100 letras)", () => {
    expect(R.validarTroca({ membroId: 77, desde: "2027-03-01", decididoPor: " a  Presidência " }, hoje))
      .toEqual({ ok: true, dados: { membroId: 77, desde: "2027-03-01", decididoPor: "a Presidência" } });
    expect(R.validarTroca({ membroId: 77, desde: "2027-02-15", decididoPor: "a Presidência" }, hoje).ok).toBe(true);
    expect(R.validarTroca({ membroId: null, desde: "2027-03-01", decididoPor: "a Presidência" }, hoje).mensagem).toMatch(/pastor novo/i);
    expect(R.validarTroca({ membroId: 77, desde: "2027-02-14", decididoPor: "a Presidência" }, hoje).mensagem).toMatch(/passado/i);
    expect(R.validarTroca({ membroId: 77, desde: "2028-02-16", decididoPor: "a Presidência" }, hoje).mensagem).toMatch(/ano/i);
    expect(R.validarTroca({ membroId: 77, desde: "2027-03-01", decididoPor: "" }, hoje).mensagem).toMatch(/decidiu/i);
    expect(R.validarTroca({ membroId: 77, desde: "2027-03-01", decididoPor: "x".repeat(101) }, hoje).mensagem).toMatch(/decidiu/i);
  });
  test("o plano da troca: o mandato que corre encurta até a véspera; o que ainda não começou é cancelado; o que acaba antes fica", () => {
    const abertos = [
      { mandatoId: 1, membroId: 10, inicio: "2027-01-01", fim: "2027-12-31" },   // o de hoje: vai até 28/02
      { mandatoId: 2, membroId: 11, inicio: "2027-03-01", fim: "2027-12-31" },   // marcado para o mesmo dia: cancelado
      { mandatoId: 3, membroId: 12, inicio: "2026-01-01", fim: "2026-12-31" }    // já acabou antes: não muda
    ];
    expect(R.planoDaTroca(abertos, "2027-03-01")).toEqual([
      { mandatoId: 1, membroId: 10, acao: "ENCURTAR", fim: "2027-02-28" },
      { mandatoId: 2, membroId: 11, acao: "CANCELAR", encerradoEm: "2027-03-01" }
    ]);
    expect(R.planoDaTroca([{ mandatoId: 4, membroId: 10, inicio: "2027-01-01", fim: "2027-12-31" }], "2027-01-01"))
      .toEqual([{ mandatoId: 4, membroId: 10, acao: "CANCELAR", encerradoEm: "2027-01-01" }]);
    expect(R.planoDaTroca([], "2027-03-01")).toEqual([]);
  });
  test("a troca marcada (r36AreaLocal): o pastor de hoje até a véspera e o que vem a partir do dia; sem troca, nada", () => {
    const pastores = [
      { membroId: 10, nome: "Pr. Natan Barros", inicio: "2027-01-01", fim: "2027-02-28" },
      { membroId: 11, nome: "Pr. Elton Freitas", inicio: "2027-03-01", fim: "2027-12-31" }
    ];
    expect(R.trocaMarcada(pastores, hoje)).toEqual({ pastor: { membroId: 10, nome: "Pr. Natan Barros", ate: "2027-02-28" },
      proximo: { membroId: 11, nome: "Pr. Elton Freitas", desde: "2027-03-01" } });
    // a área sem pastor hoje, com o pastor marcado
    expect(R.trocaMarcada([pastores[1]], hoje)).toEqual({ pastor: null, proximo: { membroId: 11, nome: "Pr. Elton Freitas", desde: "2027-03-01" } });
    // só o pastor de hoje, até o fim do ano: não há troca
    expect(R.trocaMarcada([{ membroId: 10, nome: "Pr. Natan Barros", inicio: "2027-01-01", fim: "2027-12-31" }], hoje)).toBeNull();
    // o mandato do ano que vem (a virada) não é troca
    expect(R.trocaMarcada([{ membroId: 10, nome: "Pr. Natan Barros", inicio: "2027-01-01", fim: "2027-12-31" },
      { membroId: 10, nome: "Pr. Natan Barros", inicio: "2028-01-01", fim: "2028-12-31" }], hoje)).toBeNull();
  });
});
