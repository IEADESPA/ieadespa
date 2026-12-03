// FASE 10, Financeiro, parte 7 (03/12/2026): a regra pura dos SALDOS DE ABERTURA (shared/finAbertura.js), tela r27 "r27-saldos-abertura" op. 1
// (versão única): a Tesouraria Geral lança o que cada centro de custo tinha em 31/12/2026 (pode ser negativo), com o comprovante; o Conselho
// Fiscal confere e confirma (a maioria, 2 de 3) antes de valer; se não confere, devolve com o motivo. Dados de mentira (os do desenho).
const a = require("../finAbertura");

const c = (reais) => Math.round(reais * 100);
const CENTROS = new Map([[1, { id: 1, codigo: "GERAL_TESOURO", tipo: "GERAL", ativo: true }], [2, { id: 2, codigo: "GERAL_CONVENCAO", tipo: "GERAL", ativo: true }],
  [10, { id: 10, codigo: "CONG_10", tipo: "CONGREGACAO", ativo: true }], [11, { id: 11, codigo: "CONG_11", tipo: "CONGREGACAO", ativo: false }]]);
const ok = { centro: 10, valor: "2.450,00", sinal: "POSITIVO" };

describe("lançar um saldo de abertura (a Tesouraria Geral)", () => {
  const v = (d, o = {}) => a.validarLancamento(d, { centros: CENTROS, comAbertura: new Set(), ...o });
  test("positivo (tinha) e negativo (devia)", () => {
    expect(v(ok)).toEqual({ ok: true, centro: 10, valor: c(2450) });
    expect(v({ centro: 2, valor: "2.150,00", sinal: "NEGATIVO" })).toEqual({ ok: true, centro: 2, valor: -c(2150) });
  });
  test("zero vale (não tinha nada)", () => {
    expect(v({ ...ok, valor: "0,00" })).toEqual({ ok: true, centro: 10, valor: 0 });
    expect(v({ ...ok, valor: "0", sinal: "NEGATIVO" })).toEqual({ ok: true, centro: 10, valor: 0 });
  });
  test.each([[undefined], [null], ["abc"], [999], ["10"], [11], [1.5]])("o centro de custo %p não vale", (centro) => {
    expect(v({ ...ok, centro })).toEqual({ ok: false, mensagem: "Escolha o centro de custo." });
  });
  test.each([[""], ["-5,00"], ["2,455"], ["R$ 1.0.0"], [null], [{}]])("o valor %p não vale", (valor) => {
    expect(v({ ...ok, valor })).toEqual({ ok: false, mensagem: "Digite quanto tinha em 31/12/2026, como 2.450,00." });
  });
  test("o sinal é positivo ou negativo", () => {
    expect(v({ ...ok, sinal: "x" })).toEqual({ ok: false, mensagem: "Diga se o saldo é positivo (tinha) ou negativo (devia)." });
  });
  test("o centro que já tem o saldo lançado (no Conselho Fiscal ou valendo) não ganha outro", () => {
    expect(v(ok, { comAbertura: new Set([10]) })).toEqual({ ok: false, conflito: true, mensagem: "Este centro de custo já tem o saldo de abertura lançado." });
  });
});

describe("o voto do Conselho Fiscal", () => {
  const CONS = [{ id: 31, nome: "Ana Lúcia Ramos" }, { id: 32, nome: "Paulo Mendes" }, { id: 33, nome: "Sérgio Lopes" }];
  const base = { situacao: "CONSELHO", lancadoPor: 5 };
  const v = (d, o = {}) => a.validarVoto(d, { abertura: base, eu: 32, conselheiros: CONS, votos: [], ...o });
  test("confirmar", () => expect(v({ voto: "CONFIRMA" })).toEqual({ ok: true, voto: "CONFIRMA", motivo: null }));
  test("devolver pede o motivo", () => {
    expect(v({ voto: "DEVOLVE", motivo: " a planilha é de 2025 " })).toEqual({ ok: true, voto: "DEVOLVE", motivo: "a planilha é de 2025" });
    expect(v({ voto: "DEVOLVE", motivo: "  " })).toEqual({ ok: false, mensagem: "Diga o motivo para devolver à Tesouraria Geral." });
    expect(v({ voto: "DEVOLVE", motivo: "x".repeat(301) })).toEqual({ ok: false, mensagem: "O motivo passa de 300 letras." });
  });
  test("o voto é confirmar ou devolver", () => expect(v({ voto: "TALVEZ" })).toEqual({ ok: false, mensagem: "Confirme ou devolva o saldo." }));
  test("só quem é do Conselho Fiscal vota", () => {
    expect(v({ voto: "CONFIRMA" }, { eu: 99 })).toEqual({ ok: false, proibido: true, mensagem: "Só o Conselho Fiscal confere o saldo de abertura." });
  });
  test("quem lançou não confere o próprio lançamento", () => {
    expect(v({ voto: "CONFIRMA" }, { abertura: { ...base, lancadoPor: 32 } })).toEqual({ ok: false, mensagem: "Quem lançou o saldo não confere o próprio lançamento." });
  });
  test("cada conselheiro vota uma vez", () => {
    expect(v({ voto: "CONFIRMA" }, { votos: [{ membro: 32, voto: "CONFIRMA" }] })).toEqual({ ok: false, conflito: true, mensagem: "Você já conferiu este saldo." });
  });
  test("o saldo que já vale ou foi devolvido não recebe voto", () => {
    expect(v({ voto: "CONFIRMA" }, { abertura: { ...base, situacao: "VALE" } })).toEqual({ ok: false, conflito: true, mensagem: "Este saldo já não espera o Conselho Fiscal." });
  });
});

describe("a situação depois de cada voto", () => {
  test("vale com 2 confirmações (2 de 3); uma devolução basta para voltar", () => {
    expect(a.apurar([])).toBe("CONSELHO");
    expect(a.apurar([{ voto: "CONFIRMA" }])).toBe("CONSELHO");
    expect(a.apurar([{ voto: "CONFIRMA" }, { voto: "CONFIRMA" }])).toBe("VALE");
    expect(a.apurar([{ voto: "CONFIRMA" }, { voto: "DEVOLVE" }])).toBe("DEVOLVIDO");
  });
});

describe("os textos da tela", () => {
  test("a etiqueta e a linha de baixo de cada situação (a lista da Geral e a da área)", () => {
    expect(a.situacaoTexto({ situacao: "VALE", confirmacoes: 2, valeEm: "2027-01-04", lancadoEm: "2027-01-03" }))
      .toEqual({ etiqueta: "Vale", tom: "verde", detalhe: "confirmado em 04/01 (2 de 3)" });
    expect(a.situacaoTexto({ situacao: "CONSELHO", confirmacoes: 1, lancadoEm: "2027-01-04" }))
      .toEqual({ etiqueta: "Conselho Fiscal: 1 de 3", tom: "ouro", detalhe: "lançado em 04/01" });
    expect(a.situacaoTexto({ situacao: "DEVOLVIDO", confirmacoes: 0, devolvidoEm: "2027-01-05", motivo: "a planilha é de 2025" }))
      .toEqual({ etiqueta: "Devolvido", tom: "verm", detalhe: "devolvido em 05/01: a planilha é de 2025" });
    expect(a.situacaoTexto(null)).toEqual({ etiqueta: "Ainda não começou", tom: "cinza", detalhe: "" });
  });
  test("quem já conferiu (a lista do conselheiro)", () => {
    const CONS = [{ id: 31, nome: "Ana Lúcia Ramos" }, { id: 32, nome: "Paulo Mendes" }, { id: 33, nome: "Sérgio Lopes" }];
    expect(a.quemConferiu({ votos: [], eu: 32, conselheiros: CONS })).toBe("ninguém conferiu ainda");
    expect(a.quemConferiu({ votos: [{ membro: 31, voto: "CONFIRMA" }], eu: 32, conselheiros: CONS })).toBe("Ana confirmou · falta você");
    expect(a.quemConferiu({ votos: [{ membro: 32, voto: "CONFIRMA" }], eu: 32, conselheiros: CONS })).toBe("você confirmou · falta 1 voto");
    expect(a.quemConferiu({ votos: [{ membro: 31, voto: "CONFIRMA" }], eu: 99, conselheiros: CONS })).toBe("Ana confirmou · falta 1 voto");
  });
  test("os votos de cada conselheiro (o cartão do saldo)", () => {
    const CONS = [{ id: 31, nome: "Ana Lúcia Ramos" }, { id: 32, nome: "Paulo Mendes" }, { id: 33, nome: "Sérgio Lopes" }];
    expect(a.votosDoCartao({ votos: [{ membro: 31, voto: "CONFIRMA", em: "2027-01-05" }], eu: 32, conselheiros: CONS })).toEqual([
      { id: 31, nome: "Ana Lúcia Ramos", estado: "sim", texto: "confirmou · 05/01" },
      { id: 32, nome: "Paulo Mendes (você)", estado: "voce", texto: "falta o seu voto" },
      { id: 33, nome: "Sérgio Lopes", estado: "falta", texto: "ainda não conferiu" }
    ]);
    expect(a.votosDoCartao({ votos: [{ membro: 33, voto: "DEVOLVE", em: "2027-01-06" }], eu: 99, conselheiros: CONS })[2])
      .toEqual({ id: 33, nome: "Sérgio Lopes", estado: "nao", texto: "devolveu · 06/01" });
  });
  test("os números da área (o r27)", () => {
    const L = [{ nome: "Vila Nova", situacao: "VALE" }, { nome: "Monte Sião", situacao: "VALE" }, { nome: "Jardim das Oliveiras", situacao: "CONSELHO", confirmacoes: 1 },
      { nome: "Cidade Jardim", situacao: null }, { nome: "Bela Vista", situacao: "DEVOLVIDO" }];
    expect(a.numerosDaArea(L)).toEqual([
      { valor: "3 de 5", rotulo: "Já começaram no sistema", sub: "com o saldo de abertura lançado" },
      { valor: "1", rotulo: "No Conselho Fiscal", sub: "Jardim das Oliveiras: falta 1 voto" },
      { valor: "2", rotulo: "Ainda não começaram", sub: "sem o saldo de abertura" }
    ]);
    expect(a.numerosDaArea([{ nome: "A", situacao: "CONSELHO", confirmacoes: 0 }, { nome: "B", situacao: "CONSELHO", confirmacoes: 1 }])[1].sub).toBe("esperando os votos");
    expect(a.numerosDaArea([{ nome: "A", situacao: "VALE" }])[1]).toEqual({ valor: "0", rotulo: "No Conselho Fiscal", sub: "nenhum esperando" });
    expect(a.numerosDaArea([{ nome: "A", situacao: "CONSELHO", confirmacoes: 0 }])[1].sub).toBe("A: faltam 2 votos");
  });
});

describe("o comprovante e os textos do centro de custo (parte 7, pedaço B)", () => {
  test("o nome do arquivo que a Tesouraria anexou: sem a pasta, sem caractere de controle, até 120 letras", () => {
    expect(a.nomeDoArquivo("planilha-2026-vila-nova.pdf")).toBe("planilha-2026-vila-nova.pdf");
    expect(a.nomeDoArquivo("  C:\\Users\\tesouraria\\extrato da Cora.pdf ")).toBe("extrato da Cora.pdf");
    expect(a.nomeDoArquivo("/tmp/x/fechamento.png")).toBe("fechamento.png");
    expect(a.nomeDoArquivo("ex\u0000tra\u001fto.pdf")).toBe("extrato.pdf");
    expect(a.nomeDoArquivo("x".repeat(130) + ".pdf")).toHaveLength(120);
    for (const ruim of [undefined, null, "", "   ", "C:\\pasta\\", 42, {}]) expect(a.nomeDoArquivo(ruim)).toBeNull();
  });
  test("o tipo do centro de custo, na lista do conselheiro", () => {
    expect(a.tipoTexto({ codigo: "GERAL_CONVENCAO", tipo: "GERAL" })).toBe("fundo convencional");
    expect(a.tipoTexto({ codigo: "CONG_10", tipo: "CONGREGACAO" })).toBe("congregação");
    expect(a.tipoTexto({ codigo: "GERAL_TESOURO", tipo: "GERAL" })).toBe("geral");
  });
  test("a frase do sinal no cartão do conselheiro", () => {
    expect(a.sinalTexto({ valor: -c(2150), codigo: "GERAL_CONVENCAO", nome: "Convenção" })).toBe("negativo: em 2026, a Convenção pagou mais do que recebeu");
    expect(a.sinalTexto({ valor: c(48320), codigo: "GERAL_TESOURO", nome: "Tesouro Geral" })).toBe("positivo: o Tesouro Geral tinha este valor em 31/12/2026");
    expect(a.sinalTexto({ valor: c(2450), codigo: "CONG_10", nome: "Vila Nova" })).toBe("positivo: Vila Nova tinha este valor em 31/12/2026");
    expect(a.sinalTexto({ valor: 0, codigo: "GERAL_PRESIDENTE", nome: "Presidente" })).toBe("zero: o Presidente não tinha nada em 31/12/2026");
  });
});

describe("quando foi lançado (a lista do conselheiro)", () => {
  test("hoje mostra a hora de Brasília; outro dia, a data", () => {
    expect(a.lancadoTexto(new Date("2027-01-05T13:05:00Z"), "2027-01-05")).toBe("lançado hoje, 10h05");
    expect(a.lancadoTexto(new Date("2027-01-04T13:05:00Z"), "2027-01-05")).toBe("lançado em 04/01");
    expect(a.lancadoTexto(new Date("2027-01-05T01:30:00Z"), "2027-01-05")).toBe("lançado em 04/01");
  });
});

describe("no sistema (a lista da área)", () => {
  test("começou no dia em que o saldo foi lançado (no Conselho Fiscal ou valendo); o devolvido e o que nunca foi lançado ainda não começaram", () => {
    expect(a.noSistemaTexto({ situacao: "VALE", lancadoEm: "2027-01-05" })).toBe("começou em 05/01");
    expect(a.noSistemaTexto({ situacao: "CONSELHO", lancadoEm: "2027-01-11" })).toBe("começou em 11/01");
    expect(a.noSistemaTexto({ situacao: "DEVOLVIDO", lancadoEm: "2027-01-11" })).toBe("ainda sem data");
    // a data em que vai começar não é guardada: o desenho diz "ainda sem data" (r27, a área)
    expect(a.noSistemaTexto(null)).toBe("ainda sem data");
  });
});

// issue #86 (aprovado por ele em 03/12/2026): os centros GERAIS dos departamentos e das secretarias lançam o saldo de abertura juntos, num grupo só,
// com um comprovante, e o Conselho Fiscal confere o grupo numa conferência só (a tela do r27).
describe("o saldo de abertura dos departamentos e das secretarias, em grupo", () => {
  const LIVRES = [{ id: 21, nome: "União de Crianças" }, { id: 22, nome: "União de Mocidade" }, { id: 25, nome: "Missões" }];
  const itens = [{ centro: 21, valor: "0,00", sinal: "POSITIVO" }, { centro: 22, valor: "1.320,00", sinal: "POSITIVO" }, { centro: 25, valor: "80,00", sinal: "NEGATIVO" }];
  const v = (valores, livres = LIVRES) => a.validarGrupo({ valores }, { livres });
  test("cada um com o valor e o sinal (zero vale), na ordem da lista", () => {
    expect(v(itens)).toEqual({ ok: true, itens: [{ centro: 21, valor: 0 }, { centro: 22, valor: c(1320) }, { centro: 25, valor: -c(80) }] });
    expect(v([itens[2], itens[0], itens[1]])).toEqual(v(itens));
  });
  test("todos os que faltam, uma vez cada, e nenhum outro", () => {
    const msg = { ok: false, mensagem: "Lance o saldo de cada um dos 3 departamentos e secretarias." };
    expect(v(itens.slice(0, 2))).toEqual(msg);
    expect(v([...itens, { centro: 1, valor: "5,00", sinal: "POSITIVO" }])).toEqual(msg);
    expect(v([itens[0], itens[0], itens[1]])).toEqual(msg);
    for (const x of [undefined, null, "21", {}, [null, null, null], [1, 2, 3]]) expect(v(x)).toEqual(msg);
  });
  test("o valor e o sinal de cada um, com o nome na mensagem", () => {
    expect(v([itens[0], { ...itens[1], valor: "abc" }, itens[2]])).toEqual({ ok: false, mensagem: "União de Mocidade: digite quanto tinha em 31/12/2026, como 2.450,00." });
    expect(v([itens[0], itens[1], { ...itens[2], sinal: "x" }])).toEqual({ ok: false, mensagem: "Missões: diga se o saldo é positivo (tinha) ou negativo (devia)." });
  });
  test("o grupo que já foi lançado não se lança de novo", () => {
    expect(v(itens, [])).toEqual({ ok: false, conflito: true, mensagem: "Os departamentos e as secretarias já têm o saldo de abertura lançado." });
  });
  test("o tipo, na lista do conselheiro", () => {
    expect(a.tipoTexto({ codigo: "DEP_5", tipo: "SECRETARIA" })).toBe("secretaria");
    expect(a.tipoTexto({ codigo: "DEP_2", tipo: "DEPARTAMENTO" })).toBe("departamento");
  });
});

describe("a frase do grupo no cartão do conselheiro", () => {
  test("quantos tinham, quantos deviam e quantos não tinham nada", () => {
    expect(a.sinalDoGrupo([{ valor: c(10) }, { valor: c(20) }, { valor: -c(5) }, { valor: 0 }, { valor: 0 }]))
      .toBe("2 tinham saldo, 1 devia e 2 não tinham nada em 31/12/2026");
    expect(a.sinalDoGrupo([{ valor: c(10) }])).toBe("1 tinha saldo em 31/12/2026");
    expect(a.sinalDoGrupo([{ valor: -c(10) }, { valor: -c(3) }])).toBe("2 deviam em 31/12/2026");
    expect(a.sinalDoGrupo([{ valor: 0 }])).toBe("1 não tinha nada em 31/12/2026");
  });
});
