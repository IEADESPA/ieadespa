// FASE 10, módulo 3 (Estrutura), F10 — as regras puras das áreas e dos números (desenho aprovado: r35-igrejas, r35-mudar; respostas dele de 23/11):
// o próximo número (o de abertura: a Sede é a 1, a ordem é pelo número), o endereço da página no site, o "CEP e número" do formulário, o ponto de culto
// novo, o número da congregação (a coluna ou o nome) e o nome que o passado guarda.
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

describe("o número da congregação (#332)", () => {
  test("a regra única: a coluna; sem ela, até 4 algarismos e hífen no começo do nome; sem nenhum, sem número", () => {
    const de = (nome, numero) => R.numeroDaCongregacao({ nome, numero });
    expect([de("11 - Sinai", 7), de("11 - Nova Jerusalém", null), de(" 3-Monte Sião"), de("0011-Sinai"), de("11 - Sinai", undefined)]).toEqual([7, 11, 3, 11, 11]);
    for (const nome of ["11111 - Sinai", "3ª Igreja", "11 – Sinai", "12 de Outubro", "0 - Zero", "Monte Sião", "", null, undefined]) expect(de(nome, null)).toBeNull();
  });
  test("o nome sem o número", () => {
    expect(R.nomeSemNumero("12 - Monte Belo")).toBe("Monte Belo");
    expect(R.nomeSemNumero("12 de Outubro")).toBe("12 de Outubro");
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

describe("reabrir a congregação fechada (#277)", () => {
  const quando = { hoje: "2027-06-10", fechadaEm: "2026-12-31" };
  const pedido = { areaId: 2, em: "2027-06-01", endereco: " Rua das Palmeiras, 45 ", bairroId: 9, pontoId: null, motivo: "  O ponto de culto   cresceu " };
  test("a área, o endereço, o bairro, o motivo e a data; o ponto de culto é opcional", () => {
    expect(R.validarReabrir(pedido, quando)).toEqual({ ok: true, dados: { areaId: 2, em: "2027-06-01", endereco: "Rua das Palmeiras, 45", bairroId: 9, pontoId: null, motivo: "O ponto de culto cresceu" } });
    expect(R.validarReabrir({ ...pedido, pontoId: 5 }, quando).dados.pontoId).toBe(5);
  });
  test("a data vai do dia em que fechou até hoje; sem o dia, do fim da área de antes; sem nenhum dos dois, qualquer uma até hoje", () => {
    for (const em of ["2026-12-31", "2027-06-10"]) expect(R.validarReabrir({ ...pedido, em }, quando).ok).toBe(true);
    for (const em of ["2026-12-30", "2027-06-11", "2027-02-30", "", null, 5]) expect(R.validarReabrir({ ...pedido, em }, quando).mensagem).toMatch(/do dia em que fechou \(31\/12\/2026\) até hoje/);
    expect(R.validarReabrir({ ...pedido, em: "2020-01-01" }, { ...quando, fechadaEm: null }).ok).toBe(true);
    expect(R.validarReabrir({ ...pedido, em: "2027-06-11" }, { ...quando, fechadaEm: null }).ok).toBe(false);
    const semData = { hoje: "2027-06-10", fechadaEm: null, areaAte: "2020-12-31" };
    expect(R.validarReabrir({ ...pedido, em: "2016-01-01" }, semData).mensagem).toMatch(/na área de antes \(31\/12\/2020\) até hoje/);
    expect(R.validarReabrir({ ...pedido, em: "2020-12-31" }, semData).ok).toBe(true);
  });
  test("o que falta ou não vale é recusado com o nome do campo", () => {
    for (const [campo, valor, msg] of [["areaId", null, /área/], ["areaId", "2", /área/], ["endereco", " ", /endereço/], ["endereco", "Rua \u202e A", /caractere/], ["bairroId", null, /bairro/],
      ["pontoId", "x", /ponto de culto/], ["motivo", "", /motivo/], ["motivo", {}, /motivo/], ["motivo", "x".repeat(301), /300/], ["motivo", "a\u0000b", /motivo/]]) {
      expect([campo, R.validarReabrir({ ...pedido, [campo]: valor }, quando)]).toEqual([campo, { ok: false, mensagem: expect.stringMatching(msg) }]);
    }
  });
});
