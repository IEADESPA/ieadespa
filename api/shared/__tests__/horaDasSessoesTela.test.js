// #348 (31/12/2026): a API manda a hora gravada em UTC como texto sem o "Z" (CONVERT ... 126), e a tela que faz new Date() nela a lê como hora do aparelho:
// 3 horas adiantada. Essas telas usam calData, calDataHora e calParaInstante (app/modulos/calendario.js), que leem o texto sem zona como UTC e mostram Belém.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const APP = path.join(__dirname, "..", "..", "..", "app");
const ler = (f) => fs.readFileSync(path.join(APP, f), "utf8");
const funcao = (arquivo, nome) => {
  const m = new RegExp(`^(?:async )?function ${nome}\\([\\s\\S]*?^\\}`, "m").exec(ler(arquivo));
  if (!m) throw new Error(`${arquivo}: a função ${nome} não foi achada`);
  return m[0];
};

// As funções de verdade da tela, com a página e a rota de mentira. `campos` são os valores dos filtros; `pedidos`, os endereços chamados.
function tela(funcoes, resposta, campos = {}) {
  const elementos = {}, pedidos = [];
  const ctx = vm.createContext({
    document: { getElementById: (id) => (elementos[id] = elementos[id] || { value: campos[id] || "", innerHTML: "" }) },
    window: { _sessaoCredenciamentoAtual: 1 }, sessaoDeLiderancaNaTela: () => true, authToken: "token", API_BASE: "/api", URLSearchParams, argsAttr: () => "", escaparHtmlEbd: (t) => String(t ?? ""),
    fetchProtegido: async (url) => { pedidos.push(url); return { json: async () => resposta }; }, jsonDaTela: async () => resposta
  });
  const ajudantes = [["script.js", "formatarDataEbd"], ...["calParaInstante", "calData", "calDataHora"].map((n) => ["modulos/calendario.js", n])];
  vm.runInContext([...ajudantes, ...funcoes].map(([a, n]) => funcao(a, n)).join("\n"), ctx);
  return { ctx, elementos, pedidos };
}

describe("a hora gravada em UTC aparece no horário de Belém (#348)", () => {
  test("Minhas Sessões: quem entrou às 9h vê 9h, e não 12h; às 22h30, o dia ainda é o mesmo", async () => {
    const t = tela([["script.js", "carregarMinhasSessoes"]], [
      { sessaoId: "a", dispositivoInfo: "Notebook de mentira", criadoEm: "2026-12-31T12:00:00.0000000", lembrarAte: "2027-01-31T01:30:00.0000000", encerrada: false },
      { sessaoId: "b", dispositivoInfo: "Celular de mentira", criadoEm: "2026-12-31T01:30:00.0000000", lembrarAte: null, encerrada: true }
    ]);
    await t.ctx.carregarMinhasSessoes();
    const html = t.elementos.resultadoMinhasSessoes.innerHTML;
    expect(html).toContain("<td>31/12/2026 09:00</td>");
    expect(html).toContain("<td>30/12/2026 22:30</td>");
    expect(html).toContain("<td>30/01/2027</td>");
    expect(html).not.toMatch(/12:00|01:30/);
  });

  test("Auditoria: a hora em Belém, e o filtro de datas pergunta o dia de Belém", async () => {
    const t = tela([["modulos/meu-painel.js", "carregarAuditoria"]], [{ dataHora: "2026-12-31T01:30:45.123", tabela: "Teste", registroId: 1, acao: "ALTERAR", usuarioId: 7 }],
      { auditoriaFiltroDe: "2026-12-30", auditoriaFiltroAte: "2026-12-30" });
    await t.ctx.carregarAuditoria();
    expect(t.elementos.resultadoListaAuditoria.innerHTML).toContain("<td>30/12/2026, 22:30:45</td>");
    const filtro = new URLSearchParams(t.pedidos[0].split("?")[1]);
    const instante = new Date("2026-12-31T01:30:45.123Z").getTime();
    expect(new Date(filtro.get("de")).toISOString()).toBe("2026-12-30T03:00:00.000Z");
    expect(new Date(filtro.get("ate")).getTime()).toBeGreaterThan(instante);
  });

  test("Meus dados (LGPD): o dia sem hora continua o mesmo dia; o instante vira Belém", () => {
    const { ctx } = tela([["modulos/meu-painel.js", "formatarValorLgpd"]]);
    expect(ctx.formatarValorLgpd("1990-05-10", "data")).toBe("10/05/1990");
    expect(ctx.formatarValorLgpd("2026-12-31T01:30:00.000", "data")).toBe("30/12/2026");
    expect(ctx.formatarValorLgpd("2026-12-31T12:00:00.000", "dataHora")).toBe("31/12/2026 09:00");
    expect(ctx.formatarValorLgpd("2026-12-31T12:00:00.000Z", "dataHora")).toBe("31/12/2026 09:00");   // geradoEm já vem com o Z
    expect(ctx.formatarValorLgpd(null, "dataHora")).toBe("-");
  });

  // Os campos que a API manda sem o "Z", em cada tela: nenhum volta ao new Date() puro.
  test.each([
    ["script.js", "carregarMinhasSessoes", "s.criadoEm"], ["modulos/casca.js", null, "s.criadoEm"], ["modulos/casca.js", null, "s.lembrarAte"],
    ["modulos/meu-painel.js", "carregarConsentimentoLGPD", "atual.dataRegistro"], ["modulos/meu-painel.js", null, "s.dataSolicitacao"],
    ["modulos/meu-painel.js", null, "a.dataHora"], ["modulos/meu-painel.js", null, "a.criadoEm"], ["modulos/meu-painel.js", null, "s.criadoEm"],
    ["modulos/meu-painel.js", null, "c.dataComunicacao"], ["modulos/meus-dados.js", null, "s.dataSolicitacao"], ["modulos/pessoas.js", null, "s.dataSolicitacao"],
    ["modulos/doacoes.js", null, "s.dataSolicitacao"], ["modulos/financeiro.js", null, "s.solicitadoEm"], ["modulos/financeiro.js", null, "f.dataRepasse"],
    ["modulos/ouvidoria.js", null, "d.registradoEm"], ["modulos/meu-painel.js", null, "r.prazo"], ["script.js", "carregarDelegacoes", "d.dataFim"]
  ])("%s (%s): %s passa pelo ajudante", (arquivo, nome, campo) => {
    const codigo = nome ? funcao(arquivo, nome) : ler(arquivo);
    expect(codigo).not.toContain(`new Date(${campo})`);
    expect(codigo).toMatch(new RegExp(`cal(Data|DataHora|ParaInstante)\\(${campo.replace(".", "\\.")}\\)`));
  });

  // ---- #167 (31/12/2026): os três achados da conferência da #348 ----
  test("Delegação Temporária: o último dia aparece como é, e não um dia antes", async () => {
    const t = tela([["script.js", "carregarDelegacoes"]], {
      sucesso: true, meusPapeis: [], concedidas: [{ papelNome: "Papel de teste", delegadoNome: "Ana de Mentira", dataFim: "2027-01-31", status: "ATIVA", delegacaoId: 1 }],
      recebidas: [{ papelNome: "Papel de teste", deleganteNome: "Beto de Mentira", dataFim: "2027-02-28", motivo: "Viagem" }]
    });
    await t.ctx.carregarDelegacoes();
    expect(t.elementos.resultadoDelegacoesConcedidas.innerHTML).toContain("<td>31/01/2027</td>");
    expect(t.elementos.resultadoDelegacoesRecebidas.innerHTML).toContain("<td>28/02/2027</td>");
  });

  // Da rota à tela, com a coluna DATE como o mssql a entrega (um Date à meia-noite em UTC) e o corpo em JSON: "2027-02-28T00:00:00.000Z" viraria 27/02.
  test("Delegação recebida: a rota manda o dia como texto, e a tela mostra o mesmo dia", async () => {
    const linha = { DelegacaoId: 1, LiderancaId: 2, DataFim: new Date("2027-02-28T00:00:00.000Z"), DataFimTexto: "2027-02-28", Motivo: "Viagem", deleganteNome: "Beto de Mentira", papelNome: "Papel de teste", papelNivel: "CONGREGACAO" };
    const pedido = { input: () => pedido, query: async (sql) => ({ recordset: /AS DataFimTexto/.test(sql) ? [linha] : [] }) };
    let rota;
    jest.isolateModules(() => {
      jest.doMock("../db", () => ({ getPool: async () => ({ request: () => pedido }), sql: {} }));
      jest.doMock("../auth", () => ({ exigirSessaoDeLideranca: () => ({ membroId: 7 }) }));
      rota = require("../../GestaoDelegacoes/index.js");
    });
    const context = { bindingData: {} };
    await rota(context, { method: "GET", headers: {} });
    const corpo = JSON.parse(JSON.stringify(context.res.body));
    expect(corpo.recebidas.map((d) => d.dataFim)).toEqual(["2027-02-28"]);
    const t = tela([["script.js", "carregarDelegacoes"]], { sucesso: true, ...corpo });
    await t.ctx.carregarDelegacoes();
    expect(t.elementos.resultadoDelegacoesRecebidas.innerHTML).toContain("<td>28/02/2027</td>");
  });

  test("Compliance: o prazo da recertificação aparece no dia certo", async () => {
    const t = tela([["modulos/meu-painel.js", "carregarRecertificacoesAcao"]],
      [{ recertificacaoId: 1, nome: "Ana de Mentira", papelNome: "Papel de teste", permissao: "pessoas", status: "VENCIDA", prazo: "2027-01-31" }]);
    await t.ctx.carregarRecertificacoesAcao();
    expect(t.elementos.resultadoRecertificacoes.innerHTML).toContain("<td>31/01/2027</td>");
  });

  test("Credenciamento da assembleia: a trilha e o relatório com a hora de Belém", async () => {
    const t = tela([["modulos/projetos-assembleia.js", "carregarCredenciamento"]], {   // aqui a API manda a hora com espaço (CONVERT ... 120)
      sucesso: true, elegiveis: [], impedidos: [], credenciamentos: [{ nome: "Ana de Mentira", resultado: "CREDENCIADO", criadoEm: "2026-12-31 01:30:00" }],
      relatorio: { geradoEm: "2026-12-31 12:00:00", totalCredenciados: 1, totalImpedidos: 0 }
    });
    await t.ctx.carregarCredenciamento();
    expect(t.elementos.trilhaCredenciamento.innerHTML).toContain("<td>30/12/2026 22:30</td>");
    expect(t.elementos.relatorioCredenciamento.textContent).toContain("congelado em 31/12/2026 09:00:");
  });
});

describe("as telas novas do Membros: o dia de Belém, também das 21h à meia-noite (#167)", () => {
  const FRONT = path.join(APP, "..", "front", "src");
  const fonte = (f) => fs.readFileSync(path.join(FRONT, f), "utf8");
  const formato = () => vm.runInNewContext(`${stripTypeScriptTypes(fonte("comum/formato.ts"), { mode: "strip" }).replace(/^export /gm, "")}
;({ haQuanto, dataBr, diaBrasilia: typeof diaBrasilia === "function" ? diaBrasilia : undefined })`);

  test("22h30 de 30/12 (01h30 de 31/12 em UTC) é 30/12, com ou sem o Z; o dia sem hora volta igual", () => {
    const { dataBr, diaBrasilia } = formato();
    for (const v of ["2026-12-31T01:30:00.000Z", "2026-12-31T01:30:00.000"]) expect(dataBr(diaBrasilia(v))).toBe("30/12/2026");
    expect(diaBrasilia("2026-12-31")).toBe("2026-12-31");
    for (const v of [null, undefined, "", "lixo"]) expect(diaBrasilia(v)).toBe("");
  });

  test("hoje, ontem e há N dias contam pelo dia de Belém", () => {
    const { haQuanto } = formato(), meioDia = new Date("2026-12-31T15:00:00Z"), noite = new Date("2027-01-01T01:30:00Z");   // 12h e 22h30 de 31/12
    expect(haQuanto("2026-12-31T01:30:00.000", meioDia)).toBe("ontem");
    expect(haQuanto("2026-12-31T01:30:00.000Z", meioDia)).toBe("ontem");
    expect(haQuanto("2026-12-31T12:00:00.000Z", noite)).toBe("hoje");
    expect(haQuanto("2026-12-29T12:00:00.000Z", noite)).toBe("há 2 dias");
    expect(haQuanto("lixo", meioDia)).toBe("");
  });

  test.each([["Ficha", "a.quando", 3], ["Transferencia", "t.pedidoEm", 1], ["Transferencia", "t.decididoEm", 1], ["Transferencia", "t.canceladoEm", 1],
    ["Transferencias", "t.decididoEm ?? t.canceladoEm", 1]])("%s: %s passa pelo dia de Belém", (tela, campo, vezes) => {
    const codigo = fonte(`membros/telas/${tela}.svelte`);
    expect(codigo).not.toContain(`dataBr(${campo}`);
    expect(codigo.split(`dataBr(diaBrasilia(${campo}))`).length - 1).toBe(vezes);
  });
});
