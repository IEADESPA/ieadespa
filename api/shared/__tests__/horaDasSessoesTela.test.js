// #348 (31/12/2026): a API manda a hora gravada em UTC como texto sem o "Z" (CONVERT ... 126), e a tela que faz new Date() nela a lê como hora do aparelho:
// 3 horas adiantada. Essas telas usam calData, calDataHora e calParaInstante (app/modulos/calendario.js), que leem o texto sem zona como UTC e mostram Belém.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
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
    authToken: "token", API_BASE: "/api", URLSearchParams, argsAttr: () => "", escaparHtmlEbd: (t) => String(t ?? ""),
    fetchProtegido: async (url) => { pedidos.push(url); return {}; }, jsonDaTela: async () => resposta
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
    ["modulos/ouvidoria.js", null, "d.registradoEm"]
  ])("%s (%s): %s passa pelo ajudante", (arquivo, nome, campo) => {
    const codigo = nome ? funcao(arquivo, nome) : ler(arquivo);
    expect(codigo).not.toContain(`new Date(${campo})`);
    expect(codigo).toMatch(new RegExp(`cal(Data|DataHora|ParaInstante)\\(${campo.replace(".", "\\.")}\\)`));
  });
});
