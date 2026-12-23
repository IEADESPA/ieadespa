// O fechamento do mês pelo Conselho Fiscal (FASE 10, Financeiro, parte 11b, issue #135): a REGRA PURA do servidor (shared/finFechamentoMes.js).
// Telas aprovadas: rodada 28, "r28-fechamento" (a auditoria ao vivo, a nota travada com 2 de 3, o pedido de correção sem estorno, o voto final, a
// reabertura da r27) e rodada 37, "r37-relatorio" (o relatório do mês fechado). Regras de 08/12 (MUDANCAS.md): a congregação que não fechou não
// segura o fechamento; na reabertura, a diferença da parte da Geral entra no próprio mês reaberto, com o acerto no novo fechamento. Valores em
// centavos. Dados de mentira (os conselheiros do desenho: Ana Lúcia, Paulo e Sérgio).
const F = require("../finFechamentoMes");

const ANA = 11, PAULO = 12, SERGIO = 13, JOAO = 20;
const CONS = [{ id: ANA, nome: "Ana Lúcia Ramos" }, { id: PAULO, nome: "Paulo Mendes" }, { id: SERGIO, nome: "Sérgio Lopes" }];
const voto = (membro, v, em, extra = {}) => ({ membro, voto: v, motivo: v === "PROBLEMA" || v === "RECUSA" || v === "AINDA_NAO" ? "falta a foto da conta" : null, em, rodada: 1, ...extra });

describe("os meses", () => {
  test("o mês de um dia, o seguinte e o anterior", () => {
    expect(F.mesDe("2027-01-31")).toBe("2027-01");
    expect(F.proximoMes("2027-12")).toBe("2028-01");
    expect(F.mesAnterior("2027-01")).toBe("2026-12");
  });
  test("o primeiro mês do sistema é janeiro de 2027", () => {
    expect(F.PRIMEIRO_MES).toBe("2027-01");
  });
  test("o mês acabou só no dia 1º do seguinte", () => {
    expect(F.mesAcabou("2027-01", "2027-01-31")).toBe(false);
    expect(F.mesAcabou("2027-01", "2027-02-01")).toBe(true);
  });
});

describe("o mês da auditoria de cada nota", () => {
  test("o movimento da Geral é do mês do dia dele", () => {
    expect(F.mesDaAuditoria({ tipo: "MOVIMENTO", dia: "2027-01-28" }, new Set())).toBe("2027-01");
  });
  test("o repasse é do mês dele enquanto o mês está aberto", () => {
    expect(F.mesDaAuditoria({ tipo: "REPASSE", mes: "2027-01" }, new Set())).toBe("2027-01");
  });
  test("o repasse de um mês já fechado vai com o mês seguinte que estiver aberto (a congregação que não fechou não segura)", () => {
    expect(F.mesDaAuditoria({ tipo: "REPASSE", mes: "2027-01" }, new Set(["2027-01"]))).toBe("2027-02");
    expect(F.mesDaAuditoria({ tipo: "REPASSE", mes: "2027-01" }, new Set(["2027-01", "2027-02"]))).toBe("2027-03");
  });
  test("o repasse do relatório que entrou num fechamento fica no mês desse fechamento", () => {
    expect(F.mesDaAuditoria({ tipo: "REPASSE", mes: "2027-01", retratoMes: "2027-01" }, new Set(["2027-01"]))).toBe("2027-01");
    expect(F.mesDaAuditoria({ tipo: "REPASSE", mes: "2027-01", retratoMes: "2027-02" }, new Set(["2027-01", "2027-02"]))).toBe("2027-02");
  });
});

describe("a conferência de cada nota: 2 de 3 trava", () => {
  test("sem voto, em conferência", () => {
    expect(F.situacaoDaNota({ rodada: 1, votos: [] })).toMatchObject({ estado: "conferencia", confere: 0, travadaEm: null, problema: null });
  });
  test("1 de 3, ainda em conferência", () => {
    expect(F.situacaoDaNota({ rodada: 1, votos: [voto(ANA, "CONFERE", "2027-01-18T20:02:00Z")] })).toMatchObject({ estado: "conferencia", confere: 1 });
  });
  test("2 de 3: travada, na hora do 2º voto", () => {
    const s = F.situacaoDaNota({ rodada: 1, votos: [voto(SERGIO, "CONFERE", "2027-01-19T21:15:00Z"), voto(ANA, "CONFERE", "2027-01-18T20:02:00Z")] });
    expect(s).toMatchObject({ estado: "travada", confere: 2, travadaEm: "2027-01-19T21:15:00Z" });
  });
  test("um problema, sem 2 conferências: com problema, com quem e o motivo", () => {
    const s = F.situacaoDaNota({ rodada: 1, votos: [voto(ANA, "CONFERE", "2027-01-18T20:02:00Z"), voto(SERGIO, "PROBLEMA", "2027-01-19T22:10:00Z")] });
    expect(s.estado).toBe("problema");
    expect(s.problema).toEqual({ membro: SERGIO, motivo: "falta a foto da conta", em: "2027-01-19T22:10:00Z" });
  });
  test("os votos de uma rodada passada não contam (a tesouraria respondeu ao problema: a nota volta para a conferência)", () => {
    const s = F.situacaoDaNota({ rodada: 2, votos: [voto(ANA, "CONFERE", "2027-01-18T20:02:00Z"), voto(SERGIO, "PROBLEMA", "2027-01-19T22:10:00Z")] });
    expect(s).toMatchObject({ estado: "conferencia", confere: 0, problema: null });
  });
});

describe("conferir uma nota", () => {
  const nota = (extra = {}) => ({ estado: "conferencia", lancadoPor: JOAO, votos: [], ...extra });
  const ctx = (extra = {}) => ({ nota: nota(), eu: PAULO, conselheiros: CONS, mesFechado: false, ...extra });
  test("só o titular do Conselho Fiscal confere (o mesmo 403)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
  });
  test("confere: certo", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx())).toEqual({ ok: true, voto: "CONFERE", motivo: null });
  });
  test("tem um problema: com o motivo (até 300 letras)", () => {
    expect(F.validarConferencia({ voto: "PROBLEMA", motivo: "  Falta a foto da conta.  " }, ctx())).toEqual({ ok: true, voto: "PROBLEMA", motivo: "Falta a foto da conta." });
    expect(F.validarConferencia({ voto: "PROBLEMA", motivo: " " }, ctx()).ok).toBe(false);
    expect(F.validarConferencia({ voto: "PROBLEMA", motivo: "x".repeat(301) }, ctx()).ok).toBe(false);
  });
  test("um voto que não existe", () => {
    expect(F.validarConferencia({ voto: "TALVEZ" }, ctx()).ok).toBe(false);
    expect(F.validarConferencia({}, ctx()).ok).toBe(false);
  });
  test("quem lançou não confere a própria nota", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ eu: ANA, nota: nota({ lancadoPor: ANA }) })).ok).toBe(false);
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ eu: ANA, nota: nota({ lancadoPor: [JOAO, ANA] }) })).ok).toBe(false);
  });
  test("a nota travada não se confere mais (conflito)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ nota: nota({ estado: "travada" }) }))).toMatchObject({ ok: false, conflito: true });
  });
  test("a nota com problema espera a tesouraria (conflito)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ nota: nota({ estado: "problema" }) }))).toMatchObject({ ok: false, conflito: true });
  });
  test("quem já conferiu nesta rodada não confere de novo (conflito)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ nota: nota({ votos: [voto(PAULO, "CONFERE", "2027-01-18T20:02:00Z")] }) }))).toMatchObject({ ok: false, conflito: true });
  });
  test("o mês fechado: nada mais se confere (conflito)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx({ mesFechado: true }))).toMatchObject({ ok: false, conflito: true });
  });
});

describe("a tesouraria responde ao problema", () => {
  test("só a nota com problema; o que foi feito, até 300 letras", () => {
    expect(F.validarResposta({ texto: " Anexei a foto da conta. " }, { nota: { estado: "problema" }, mesFechado: false })).toEqual({ ok: true, texto: "Anexei a foto da conta." });
    expect(F.validarResposta({ texto: "" }, { nota: { estado: "problema" }, mesFechado: false }).ok).toBe(false);
    expect(F.validarResposta({ texto: "x".repeat(301) }, { nota: { estado: "problema" }, mesFechado: false }).ok).toBe(false);
    expect(F.validarResposta({ texto: "feito" }, { nota: { estado: "conferencia" }, mesFechado: false })).toMatchObject({ ok: false, conflito: true });
    expect(F.validarResposta({ texto: "feito" }, { nota: { estado: "problema" }, mesFechado: true })).toMatchObject({ ok: false, conflito: true });
  });
});

describe("o pedido de correção de uma nota travada (sem estorno)", () => {
  const nota = (extra = {}) => ({ estado: "travada", tipo: "MOVIMENTO", tipoMovimento: "SAIDA", valor: 124860, estornada: false, ...extra });
  const ctx = (extra = {}) => ({ nota: nota(), mesFechado: false, pendente: false, ...extra });
  const pedido = { campo: "VALOR", valor: "1.284,60", justificativa: "Erro de digitação: trocamos o 4 e o 8." };
  test("o valor certo e a justificativa: certo, com a diferença", () => {
    expect(F.validarPedidoCorrecao(pedido, ctx())).toEqual({ ok: true, antes: 124860, depois: 128460, diferenca: 3600, justificativa: "Erro de digitação: trocamos o 4 e o 8." });
  });
  test("só a nota travada (a que ainda não travou, a tesouraria corrige direto)", () => {
    expect(F.validarPedidoCorrecao(pedido, ctx({ nota: nota({ estado: "conferencia" }) }))).toMatchObject({ ok: false, conflito: true });
  });
  test("só a entrada e a saída da Geral (o repasse e o estorno, não)", () => {
    expect(F.validarPedidoCorrecao(pedido, ctx({ nota: nota({ tipo: "REPASSE", tipoMovimento: null }) })).ok).toBe(false);
    expect(F.validarPedidoCorrecao(pedido, ctx({ nota: nota({ tipoMovimento: "ESTORNO" }) })).ok).toBe(false);
  });
  test("a nota estornada não se corrige", () => {
    expect(F.validarPedidoCorrecao(pedido, ctx({ nota: nota({ estornada: true }) }))).toMatchObject({ ok: false, conflito: true });
  });
  test("o valor igual, zero, ou escrito errado", () => {
    expect(F.validarPedidoCorrecao({ ...pedido, valor: "1.248,60" }, ctx()).ok).toBe(false);
    expect(F.validarPedidoCorrecao({ ...pedido, valor: "0,00" }, ctx()).ok).toBe(false);
    expect(F.validarPedidoCorrecao({ ...pedido, valor: "mil" }, ctx()).ok).toBe(false);
  });
  test("só o valor se pede para corrigir", () => {
    expect(F.validarPedidoCorrecao({ ...pedido, campo: "DIA" }, ctx()).ok).toBe(false);
  });
  test("a justificativa é obrigatória (até 300 letras)", () => {
    expect(F.validarPedidoCorrecao({ ...pedido, justificativa: "  " }, ctx()).ok).toBe(false);
    expect(F.validarPedidoCorrecao({ ...pedido, justificativa: "x".repeat(301) }, ctx()).ok).toBe(false);
  });
  test("um pedido esperando por nota; o mês fechado não recebe pedido (conflito)", () => {
    expect(F.validarPedidoCorrecao(pedido, ctx({ pendente: true }))).toMatchObject({ ok: false, conflito: true });
    expect(F.validarPedidoCorrecao(pedido, ctx({ mesFechado: true }))).toMatchObject({ ok: false, conflito: true });
  });
});

describe("o Conselho confere o pedido de correção (2 de 3)", () => {
  const ctx = (extra = {}) => ({ correcao: { situacao: "PEDIDA", pedidaPor: JOAO }, eu: SERGIO, conselheiros: CONS, votos: [], mesFechado: false, ...extra });
  test("aceita, ou não aceita com o motivo", () => {
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx())).toEqual({ ok: true, voto: "ACEITA", motivo: null });
    expect(F.validarVotoCorrecao({ voto: "RECUSA", motivo: "A conta anexada é de outubro." }, ctx())).toEqual({ ok: true, voto: "RECUSA", motivo: "A conta anexada é de outubro." });
    expect(F.validarVotoCorrecao({ voto: "RECUSA", motivo: "" }, ctx()).ok).toBe(false);
  });
  test("só o Conselho; uma vez; o pedido decidido não recebe voto; quem pediu não confere", () => {
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ votos: [voto(SERGIO, "ACEITA", "2027-01-20T21:12:00Z")] }))).toMatchObject({ ok: false, conflito: true });
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ correcao: { situacao: "ACEITA", pedidaPor: JOAO } }))).toMatchObject({ ok: false, conflito: true });
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ correcao: { situacao: "PEDIDA", pedidaPor: SERGIO } })).ok).toBe(false);
  });
  test("quem LANÇOU a nota também não confere a correção dela (a mesma pessoa não lança e aprova; A4 do portão de 09/12)", () => {
    // o conselheiro que também lança pela Geral: a Geral (João) pede a correção da nota que o Sérgio lançou
    const r = F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ correcao: { situacao: "PEDIDA", pedidaPor: JOAO, lancadoPor: [SERGIO] } }));
    expect(r).toEqual({ ok: false, mensagem: "Quem lançou a nota não confere a correção dela." });
    expect(F.validarVotoCorrecao({ voto: "RECUSA", motivo: "Não confere." }, ctx({ correcao: { situacao: "PEDIDA", pedidaPor: JOAO, lancadoPor: [SERGIO] } })).ok).toBe(false);
    // os outros conselheiros votam como sempre
    expect(F.validarVotoCorrecao({ voto: "ACEITA" }, ctx({ eu: ANA, correcao: { situacao: "PEDIDA", pedidaPor: JOAO, lancadoPor: [SERGIO] } })).ok).toBe(true);
  });
  test("a apuração: 2 aceitam, aceita; 2 recusam, recusada; senão, esperando", () => {
    expect(F.apurarCorrecao([voto(ANA, "ACEITA", "a"), voto(SERGIO, "ACEITA", "b")])).toBe("ACEITA");
    expect(F.apurarCorrecao([voto(ANA, "RECUSA", "a"), voto(SERGIO, "RECUSA", "b")])).toBe("RECUSADA");
    expect(F.apurarCorrecao([voto(ANA, "ACEITA", "a"), voto(SERGIO, "RECUSA", "b")])).toBe("PEDIDA");
  });
});

describe("o estado do mês pelas rodadas do fechamento", () => {
  test("sem rodada: aberto, a 1ª rodada é a próxima", () => {
    expect(F.estadoDoMes([])).toEqual({ estado: "aberto", rodada: 1, fechadoEm: null, fechamentoId: null });
  });
  test("votando (a rodada nasceu, sem fechar)", () => {
    expect(F.estadoDoMes([{ id: 5, rodada: 1, fechadoEm: null, reabertoEm: null }])).toEqual({ estado: "aberto", rodada: 1, fechadoEm: null, fechamentoId: 5 });
  });
  test("fechado", () => {
    expect(F.estadoDoMes([{ id: 5, rodada: 1, fechadoEm: "2027-02-17T21:40:00Z", reabertoEm: null }])).toEqual({ estado: "fechado", rodada: 1, fechadoEm: "2027-02-17T21:40:00Z", fechamentoId: 5 });
  });
  test("reaberto: aberto de novo, a próxima rodada é a 2ª", () => {
    expect(F.estadoDoMes([{ id: 5, rodada: 1, fechadoEm: "2027-02-17T21:40:00Z", reabertoEm: "2027-03-12T23:00:00Z" }]))
      .toEqual({ estado: "reaberto", rodada: 2, fechadoEm: null, fechamentoId: null });
  });
});

describe("a lista do voto final (r28: tudo conferido?)", () => {
  const notas = (n, travadas, extra = []) => [...Array.from({ length: n }, (_, i) => ({ estado: i < travadas ? "travada" : "conferencia", conta: true })), ...extra];
  const rel = { fechados: 44, total: 45, faltam: ["Boa Esperança"] };
  test("tudo travado, os pedidos decididos: pronto, com as 3 linhas do desenho", () => {
    const r = F.listaDoFechamento({ mes: "2026-11", notas: notas(214, 214), correcoes: [{ situacao: "ACEITA" }, { situacao: "RECUSADA" }], relatorios: rel });
    expect(r.pronto).toBe(true);
    expect(r.itens).toEqual([
      { ok: true, titulo: "As 214 notas de novembro", detalhe: "todas conferidas e travadas" },
      { ok: true, titulo: "Os relatórios de dízimos e ofertas", detalhe: "44 de 45 · Boa Esperança atrasado: vai com dezembro" },
      { ok: true, titulo: "Os 2 pedidos de correção", detalhe: "decididos: 1 aceito, 1 não aceito" }
    ]);
  });
  test("falta travar: não está pronto e diz quantas", () => {
    const r = F.listaDoFechamento({ mes: "2026-11", notas: notas(214, 210), correcoes: [], relatorios: { fechados: 45, total: 45, faltam: [] } });
    expect(r.pronto).toBe(false);
    expect(r.itens[0]).toEqual({ ok: false, titulo: "As 214 notas de novembro", detalhe: "210 travadas · faltam 4" });
    expect(r.itens[1]).toEqual({ ok: true, titulo: "Os relatórios de dízimos e ofertas", detalhe: "45 de 45" });
    expect(r.itens[2]).toEqual({ ok: true, titulo: "Os pedidos de correção", detalhe: "nenhum pedido" });
  });
  test("a nota da congregação que não fechou não segura (conta: false)", () => {
    const r = F.listaDoFechamento({ mes: "2026-11", notas: notas(3, 3, [{ estado: "conferencia", conta: false }]), correcoes: [], relatorios: rel });
    expect(r.pronto).toBe(true);
    expect(r.itens[0].titulo).toBe("As 3 notas de novembro");
  });
  test("um pedido de correção esperando: não está pronto", () => {
    const r = F.listaDoFechamento({ mes: "2026-11", notas: notas(2, 2), correcoes: [{ situacao: "PEDIDA" }, { situacao: "ACEITA" }], relatorios: rel });
    expect(r.pronto).toBe(false);
    expect(r.itens[2]).toEqual({ ok: false, titulo: "Os 2 pedidos de correção", detalhe: "1 esperando o Conselho Fiscal" });
  });
  test("vários atrasados", () => {
    const r = F.listaDoFechamento({ mes: "2027-01", notas: [], correcoes: [], relatorios: { fechados: 43, total: 45, faltam: ["Boa Esperança", "Nova Esperança"] } });
    expect(r.itens[0]).toEqual({ ok: true, titulo: "As notas de janeiro", detalhe: "nenhuma nota no mês" });
    expect(r.itens[1].detalhe).toBe("43 de 45 · Boa Esperança e Nova Esperança atrasados: vão com fevereiro");
  });
});

describe("a despesa da congregação na auditoria (#218, r38: a nota chega, o Conselho Fiscal confere)", () => {
  const desp = (extra = {}) => ({ tipo: "DESPESA", dia: "2027-02-12", estado: "conferencia", conta: true, semNota: false, lancadoPor: [JOAO], votos: [], valor: 18000, ...extra });
  const ctx = (nota) => ({ nota, eu: PAULO, conselheiros: CONS, mesFechado: false });
  const rel = { fechados: 45, total: 45, faltam: [] };
  test("é do mês em que foi paga", () => {
    expect(F.mesDaAuditoria(desp(), new Set())).toBe("2027-02");
  });
  test("com a nota, confere como as outras (certa, ou com um problema)", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx(desp()))).toEqual({ ok: true, voto: "CONFERE", motivo: null });
    expect(F.validarConferencia({ voto: "PROBLEMA", motivo: "O valor do boleto é outro." }, ctx(desp()))).toMatchObject({ ok: true, voto: "PROBLEMA" });
  });
  test("sem a nota, espera: ninguém confere nem aponta problema", () => {
    for (const d of [{ voto: "CONFERE" }, { voto: "PROBLEMA", motivo: "x" }]) {
      const r = F.validarConferencia(d, ctx(desp({ semNota: true })));
      expect(r).toMatchObject({ ok: false, conflito: true });
      expect(r.mensagem).toBe("Falta a nota desta despesa: ela só é conferida quando a nota chegar.");
    }
  });
  test("quem cadastrou, anexou a nota, aceitou, autorizou ou pagou não confere", () => {
    expect(F.validarConferencia({ voto: "CONFERE" }, ctx(desp({ lancadoPor: [JOAO, PAULO] }))).ok).toBe(false);
    // a consulta que monta a lista: cada um dos cinco atos está nela (o portão do #239: faltava quem anexou a nota)
    const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "finFechamentoMesDb.js"), "utf8");
    const lista = /lancadoPor: \[(x\.CriadoPor, [^\]]*)\]\.filter/.exec(fonte)[1].split(", ");
    expect(lista.sort()).toEqual(["x.CriadoPor", "x.DecididoPor", "x.NotaPor", "x.PagoPor", "x.PresidentePor"]);
  });
  test("a travada não se corrige por pedido (só o valor das notas da Tesouraria Geral)", () => {
    expect(F.validarPedidoCorrecao({ campo: "VALOR", valor: "10,00", justificativa: "x" }, { nota: desp({ estado: "travada" }), mesFechado: false, pendente: false }).ok).toBe(false);
  });
  test("a sem a nota não segura o fechamento: o mês fecha, com advertência", () => {
    const r = F.listaDoFechamento({ mes: "2027-02", notas: [desp({ estado: "travada" }), desp({ semNota: true })], correcoes: [], relatorios: rel });
    expect(r.pronto).toBe(true);
    expect(r.itens[0]).toEqual({ ok: true, titulo: "A nota de fevereiro", detalhe: "conferida e travada" });
    expect(r.itens[3]).toEqual({ ok: true, alerta: true, titulo: "1 despesa sem a nota", detalhe: "o mês fecha assim mesmo, com advertência" });
    const duas = F.listaDoFechamento({ mes: "2027-02", notas: [desp({ semNota: true }), desp({ semNota: true })], correcoes: [], relatorios: rel });
    expect(duas.itens[3].titulo).toBe("2 despesas sem a nota");
  });
  test("com a nota e sem as 2 conferências, segura", () => {
    expect(F.listaDoFechamento({ mes: "2027-02", notas: [desp()], correcoes: [], relatorios: rel }).pronto).toBe(false);
  });
  test("sem despesa faltando a nota, a lista tem as 3 linhas de sempre", () => {
    expect(F.listaDoFechamento({ mes: "2027-02", notas: [desp({ estado: "travada" })], correcoes: [], relatorios: rel }).itens).toHaveLength(3);
  });
});

describe("o título da despesa na fila (r38: \"Monte Sião · aluguel do salão\")", () => {
  test.each([
    ["Vila Nova", "Luz", "conta de janeiro", "Vila Nova · Luz, conta de janeiro"],
    ["Monte Sião", "Aluguel", "aluguel do salão", "Monte Sião · aluguel do salão"],
    ["Vila Nova", "Limpeza", "Produtos de limpeza", "Vila Nova · Produtos de limpeza"],
    ["Vila Nova", "Gás", "gasolina do gerador", "Vila Nova · Gás, gasolina do gerador"],
    ["Vila Nova", "Água", "água de janeiro", "Vila Nova · água de janeiro"],
    ["Vila Nova", "Som (caixa)", "cabo", "Vila Nova · Som (caixa), cabo"]
  ])("%s, %s, %s", (congregacao, tipo, detalhe, titulo) => expect(F.tituloDaDespesa({ congregacao, tipo, detalhe })).toBe(titulo));
});

describe("o voto final: fechar o mês de vez", () => {
  const ctx = (extra = {}) => ({ eu: PAULO, conselheiros: CONS, mes: "2027-01", hoje: "2027-02-17", estado: "aberto", anteriorFechado: true, pronto: true, ...extra });
  test("voto pelo fechamento, ou ainda não com o motivo", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx())).toEqual({ ok: true, voto: "FECHAR", motivo: null });
    expect(F.validarVotoFechamento({ voto: "AINDA_NAO", motivo: "Falta a conciliação." }, ctx())).toEqual({ ok: true, voto: "AINDA_NAO", motivo: "Falta a conciliação." });
    expect(F.validarVotoFechamento({ voto: "AINDA_NAO" }, ctx()).ok).toBe(false);
    expect(F.validarVotoFechamento({ voto: "ABRIR" }, ctx()).ok).toBe(false);
  });
  test("só o Conselho Fiscal (o mesmo 403)", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
  });
  test("#159 (o I1 do portão): quem corrigiu folha do mês reaberto não vota o novo fechamento dele", () => {
    const msg = "Você corrigiu folha de janeiro na reabertura: o novo fechamento é votado pelos outros conselheiros.";
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ corrigiuNaReabertura: true }))).toEqual({ ok: false, mensagem: msg });
    expect(F.validarVotoFechamento({ voto: "AINDA_NAO", motivo: "Falta conferir." }, ctx({ corrigiuNaReabertura: true }))).toEqual({ ok: false, mensagem: msg });
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ corrigiuNaReabertura: false })).ok).toBe(true);
  });
  test("o mês ainda não acabou", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ hoje: "2027-01-31" })).ok).toBe(false);
  });
  test("o mês de antes tem de estar fechado (janeiro de 2027 é o primeiro)", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ mes: "2027-02", hoje: "2027-03-10", anteriorFechado: false })).ok).toBe(false);
  });
  test("fechar só com tudo pronto; o \"ainda não\" vale a qualquer hora", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ pronto: false })).ok).toBe(false);
    expect(F.validarVotoFechamento({ voto: "AINDA_NAO", motivo: "Falta travar." }, ctx({ pronto: false })).ok).toBe(true);
  });
  test("o mês já fechado não recebe voto (conflito)", () => {
    expect(F.validarVotoFechamento({ voto: "FECHAR" }, ctx({ estado: "fechado" }))).toMatchObject({ ok: false, conflito: true });
  });
  test("a apuração: 2 pelo fechamento fecham", () => {
    expect(F.apurarFechamento([voto(ANA, "FECHAR", "a")])).toBe(false);
    expect(F.apurarFechamento([voto(ANA, "FECHAR", "a"), voto(PAULO, "AINDA_NAO", "b")])).toBe(false);
    expect(F.apurarFechamento([voto(ANA, "FECHAR", "a"), voto(PAULO, "FECHAR", "b")])).toBe(true);
  });
});

describe("a data da prestação de contas", () => {
  test("dd/mm/aaaa ou AAAA-MM-DD, depois do fim do mês", () => {
    expect(F.validarPrestacao({ prestacao: "18/02/2027" }, { mes: "2027-01" })).toEqual({ ok: true, dia: "2027-02-18" });
    expect(F.validarPrestacao({ prestacao: "2027-02-18" }, { mes: "2027-01" })).toEqual({ ok: true, dia: "2027-02-18" });
    expect(F.validarPrestacao({ prestacao: "31/01/2027" }, { mes: "2027-01" }).ok).toBe(false);
    expect(F.validarPrestacao({ prestacao: "31/02/2027" }, { mes: "2027-01" }).ok).toBe(false);
    expect(F.validarPrestacao({ prestacao: "amanhã" }, { mes: "2027-01" }).ok).toBe(false);
    expect(F.validarPrestacao({ prestacao: "18/02/2028" }, { mes: "2027-01" }).ok).toBe(false);
  });
});

describe("os relatórios que entram num fechamento (o retrato)", () => {
  const r = (repasseId, congregacaoId, mes, parteGeral = 1000) => ({ repasseId, congregacaoId, mes, arrecadado: 2000, despesas: 0, liquido: 2000, parteGeral });
  test("os do mês e os atrasados de antes que ainda não entraram em nenhum fechamento; os de depois, não", () => {
    const todos = [r(1, 1, "2027-01"), r(2, 2, "2027-01"), r(3, 3, "2026-12"), r(4, 4, "2026-12"), r(5, 1, "2027-02")];
    expect(F.relatoriosDoFechamento({ mes: "2027-01", relatorios: todos, jaRetratados: new Set([3]) }).map((x) => x.repasseId)).toEqual([1, 2, 4]);
  });
});

describe("o acerto da reabertura (regra 1 de 08/12)", () => {
  test("a diferença da parte da Geral de cada relatório, entre o retrato antigo e o novo; sem diferença, sem acerto", () => {
    const antigo = [{ congregacaoId: 1, mes: "2026-10", parteGeral: 300000 }, { congregacaoId: 2, mes: "2026-10", parteGeral: 200000 }];
    const novo = [{ congregacaoId: 1, mes: "2026-10", parteGeral: 288000 }, { congregacaoId: 2, mes: "2026-10", parteGeral: 200000 }, { congregacaoId: 3, mes: "2026-10", parteGeral: 5000 }];
    expect(F.acertosDaReabertura(antigo, novo)).toEqual([{ congregacaoId: 1, mes: "2026-10", antes: 300000, depois: 288000, diferenca: -12000 }]);
  });
});

describe("a reabertura: a maioria e o Ministério, com a data", () => {
  const ctxPedido = (extra = {}) => ({ eu: ANA, conselheiros: CONS, estado: "fechado", ultimoFechado: true, pendente: false, ...extra });
  test("pedir: o Conselho, com o motivo, no último mês fechado", () => {
    expect(F.validarPedidoReabertura({ motivo: " Monte Sião somou o mesmo bloco duas vezes. " }, ctxPedido())).toEqual({ ok: true, motivo: "Monte Sião somou o mesmo bloco duas vezes." });
    expect(F.validarPedidoReabertura({ motivo: "x" }, ctxPedido({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
    expect(F.validarPedidoReabertura({ motivo: "" }, ctxPedido()).ok).toBe(false);
    expect(F.validarPedidoReabertura({ motivo: "x" }, ctxPedido({ estado: "aberto" }))).toMatchObject({ ok: false, conflito: true });
    expect(F.validarPedidoReabertura({ motivo: "x" }, ctxPedido({ ultimoFechado: false })).ok).toBe(false);
    expect(F.validarPedidoReabertura({ motivo: "x" }, ctxPedido({ pendente: true }))).toMatchObject({ ok: false, conflito: true });
  });
  test("votar: reabrir ou não; uma vez; só o pedido esperando", () => {
    const ctx = (extra = {}) => ({ eu: SERGIO, conselheiros: CONS, reabertura: { situacao: "PEDIDA" }, votos: [], ...extra });
    expect(F.validarVotoReabertura({ voto: "REABRIR" }, ctx())).toEqual({ ok: true, voto: "REABRIR" });
    expect(F.validarVotoReabertura({ voto: "NAO" }, ctx())).toEqual({ ok: true, voto: "NAO" });
    expect(F.validarVotoReabertura({ voto: "SIM" }, ctx()).ok).toBe(false);
    expect(F.validarVotoReabertura({ voto: "REABRIR" }, ctx({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
    expect(F.validarVotoReabertura({ voto: "REABRIR" }, ctx({ votos: [{ membro: SERGIO, voto: "REABRIR" }] }))).toMatchObject({ ok: false, conflito: true });
    expect(F.validarVotoReabertura({ voto: "REABRIR" }, ctx({ reabertura: { situacao: "NEGADA" } }))).toMatchObject({ ok: false, conflito: true });
  });
  test("o Ministério: a data da reunião, entre o fechamento e hoje; uma vez", () => {
    const ctx = (extra = {}) => ({ eu: ANA, conselheiros: CONS, hoje: "2026-12-15", fechadoNoDia: "2026-11-10", reabertura: { situacao: "PEDIDA", ministerio: null }, ...extra });
    expect(F.validarMinisterio({ data: "15/12/2026" }, ctx())).toEqual({ ok: true, data: "2026-12-15" });
    expect(F.validarMinisterio({ data: "16/12/2026" }, ctx()).ok).toBe(false);
    expect(F.validarMinisterio({ data: "09/11/2026" }, ctx()).ok).toBe(false);
    expect(F.validarMinisterio({ data: "" }, ctx()).ok).toBe(false);
    expect(F.validarMinisterio({ data: "15/12/2026" }, ctx({ eu: JOAO }))).toMatchObject({ ok: false, proibido: true });
    expect(F.validarMinisterio({ data: "15/12/2026" }, ctx({ reabertura: { situacao: "PEDIDA", ministerio: "2026-12-14" } }))).toMatchObject({ ok: false, conflito: true });
  });
  test("a apuração: 2 reabrir e o Ministério, reaberta; 2 não, negada; senão, esperando", () => {
    const v = (a, b) => [{ membro: ANA, voto: a }, { membro: SERGIO, voto: b }];
    expect(F.apurarReabertura({ votos: v("REABRIR", "REABRIR"), ministerio: "2026-12-15" })).toBe("REABERTA");
    expect(F.apurarReabertura({ votos: v("REABRIR", "REABRIR"), ministerio: null })).toBe("PEDIDA");
    expect(F.apurarReabertura({ votos: v("REABRIR", "NAO"), ministerio: "2026-12-15" })).toBe("PEDIDA");
    expect(F.apurarReabertura({ votos: v("NAO", "NAO"), ministerio: "2026-12-15" })).toBe("NEGADA");
  });
});

// #159 (16/12/2026, o plano aprovado): reabrir um mês fechado refaz o relatório da congregação. Exemplo do plano (dados de mentira): Vila Nova
// lançou em janeiro de 2027 a folha 70.045 com R$ 200,00 de dízimo, mas o dinheiro era R$ 100,00.
describe("#159: corrigir a folha de um repasse aceito, com o mês reaberto", () => {
  const reaberto = { mes: "2027-01", estado: "reaberto" };
  test("só a Tesouraria Geral, e só com o mês em que o relatório da folha entrou reaberto pelo Conselho Fiscal", () => {
    expect(F.corrigirFolhaDoRepasse({ geral: true, folha: "70.045", retrato: reaberto })).toEqual({ ok: true, mes: "2027-01" });
  });
  test("a congregação (e a área) não corrige: o recibo dado não muda", () => {
    expect(F.corrigirFolhaDoRepasse({ geral: false, folha: "70.045", retrato: reaberto }))
      .toEqual({ ok: false, mensagem: "A folha 70.045 já foi num repasse à Tesouraria Geral: ela não se corrige mais por aqui." });
  });
  test("a Geral, com o mês fechado (ou ainda sem fechamento), não corrige: só reabrindo", () => {
    const msg = "A folha 70.045 já foi num repasse aceito: ela só se corrige com o mês reaberto pelo Conselho Fiscal.";
    expect(F.corrigirFolhaDoRepasse({ geral: true, folha: "70.045", retrato: { mes: "2027-01", estado: "fechado" } })).toEqual({ ok: false, mensagem: msg });
    expect(F.corrigirFolhaDoRepasse({ geral: true, folha: "70.045", retrato: null })).toEqual({ ok: false, mensagem: msg });
  });
  test("o resto do I1 (a reconferência): a correção que zerou os votos já dados no novo fechamento diz isso; sem voto zerado, nada", () => {
    expect(F.avisoDosVotosZerados("2027-01", 0)).toBe("");
    expect(F.avisoDosVotosZerados("2027-01", 1)).toBe(" O voto já dado no novo fechamento de janeiro foi zerado: o Conselho Fiscal vota de novo, vendo a correção.");
    expect(F.avisoDosVotosZerados("2027-03", 2)).toBe(" Os 2 votos já dados no novo fechamento de março foram zerados: o Conselho Fiscal vota de novo, vendo a correção.");
  });
  test("o M6 do portão: a folha de um repasse só mandado (ainda sem o aceite) diz isso, não \"repasse aceito\"", () => {
    expect(F.corrigirFolhaDoRepasse({ geral: true, folha: "70.045", retrato: null, aceito: false })).toEqual({ ok: false,
      mensagem: "A folha 70.045 está num repasse que ainda espera o aceite da Tesouraria Geral: confira no aceite; depois, ela só se corrige com o mês reaberto pelo Conselho Fiscal." });
  });
});

describe("#159: o relatório refeito pelas folhas, no novo fechamento", () => {
  test("a mesma conta do último repasse: o arrecadado, o líquido e os 60% da Geral (meio centavo sobe)", () => {
    expect(F.relatorioRefeito({ dizimos: 420000, ofertaCulto: 50000, ofertaVoluntaria: 20000, despesas: 0 }))
      .toEqual({ dizimos: 420000, ofertaCulto: 50000, ofertaVoluntaria: 20000, arrecadado: 490000, despesas: 0, liquido: 490000, parteGeral: 294000, volta: 0 });
    expect(F.relatorioRefeito({ dizimos: 1, ofertaCulto: 0, ofertaVoluntaria: 0, despesas: 0 }).parteGeral).toBe(1);
  });
  test("o acerto também sai para o relatório corrigido na reabertura que não mudou a parte da Geral (a marca, sem linha de dinheiro)", () => {
    const antigo = [{ congregacaoId: 1, mes: "2027-01", parteGeral: 300000 }, { congregacaoId: 2, mes: "2027-01", parteGeral: 200000 }];
    const novo = [{ congregacaoId: 1, mes: "2027-01", parteGeral: 294000 }, { congregacaoId: 2, mes: "2027-01", parteGeral: 200000 }];
    expect(F.acertosDaReabertura(antigo, novo, new Set(["1|2027-01", "2|2027-01"]))).toEqual([
      { congregacaoId: 1, mes: "2027-01", antes: 300000, depois: 294000, diferenca: -6000 },
      { congregacaoId: 2, mes: "2027-01", antes: 200000, depois: 200000, diferenca: 0 }
    ]);
    expect(F.acertosDaReabertura(antigo, novo)).toEqual([{ congregacaoId: 1, mes: "2027-01", antes: 300000, depois: 294000, diferenca: -6000 }]);
  });
  test("a marca do relatório refeito", () => {
    expect(F.marcaRefeito("2027-02-20")).toBe("Refeito em 20/02/2027, depois da reabertura");
  });
});
