// As chancelas, as janelas, os papéis, a EBD e os números dos relatórios dos departamentos (#194; r39 aprovada em 18/12/2026; P1 a P7).
const R = require("../depRelatorios");

const PRAZO = { valeDesde: "2027-01-01", local: 10, area: 15, geral: 20, secretaria: 25 };
const FEV = "2027-02-01";
const lim = R.limites(FEV, PRAZO);
const rel = (x = {}) => ({ status: "RASCUNHO", preenchidoNivel: null, devolvidoAte: null, naoBate: false, ...x });
// o que cada papel pode num relatório, num dia
const pode = (papel, r, hoje) => Object.keys(R.acoesDoPapel(papel, rel(r), lim, hoje)).sort();
const vai = (papel, acao, r, hoje) => R.acoesDoPapel(papel, rel(r), lim, hoje)[acao];

describe("os limites", () => {
  test("fevereiro: abre em 01/03; local 10/03, área 15/03, Geral 20/03, Secretaria Geral 25/03", () => {
    expect(lim).toEqual({ comeca: "2027-02-01", abre: "2027-03-01", local: "2027-03-10", area: "2027-03-15", geral: "2027-03-20", secretaria: "2027-03-25" });
    expect(R.limites("2027-12-01", PRAZO).local).toBe("2028-01-10");
  });
  test("o que vale no mês: a mais nova que já começou, na ordem que vier", () => {
    const L = [{ valeDesde: "2027-03-01", n: 2 }, { valeDesde: "2027-01-01", n: 1 }, { valeDesde: "2027-09-01", n: 3 }];
    expect(R.vigente(L, "2027-02-01").n).toBe(1);
    expect(R.vigente(L, "2027-03-01").n).toBe(2);
    expect(R.vigente(L, "2026-12-01")).toBe(null);
  });
  test("os prazos cadastrados: quatro dias que crescem, de 1 a 28", () => {
    expect(R.lerPrazos({ local: 10, area: 15, geral: 20, secretaria: 25 })).toEqual({ ok: true, prazos: { local: 10, area: 15, geral: 20, secretaria: 25 } });
    for (const d of [{}, { local: 10, area: 10, geral: 20, secretaria: 25 }, { local: 0, area: 15, geral: 20, secretaria: 25 }, { local: 10, area: 15, geral: 20, secretaria: 29 },
      { local: "10", area: "x", geral: 20, secretaria: 25 }, { local: 1.5, area: 15, geral: 20, secretaria: 25 }]) expect(R.lerPrazos(d).ok).toBe(false);
  });
});

describe("quem preenche: o local até o dia 10; depois a área; depois a Geral; depois a Secretaria Geral (P2)", () => {
  test.each([
    ["2027-02-07", "LOCAL"], ["2027-03-01", "LOCAL"], ["2027-03-10", "LOCAL"], ["2027-03-11", "AREA"], ["2027-03-15", "AREA"], ["2027-03-16", "GERAL"], ["2027-03-20", "GERAL"],
    ["2027-03-21", "SECRETARIA"], ["2027-03-26", "SECRETARIA"], ["2027-06-01", "SECRETARIA"]
  ])("em %s é a vez de %s, e só dela", (hoje, vez) => {
    for (const papel of R.PAPEIS) expect(pode(papel, {}, hoje).includes("GUARDAR")).toBe(papel === vez);
  });
  test("durante o próprio mês só se guarda (a EBD, domingo a domingo); enviar é a partir do dia 1º", () => {
    expect(pode("LOCAL", {}, "2027-02-28")).toEqual(["GUARDAR"]);
    expect(pode("LOCAL", {}, "2027-03-01")).toEqual(["ENVIAR", "GUARDAR"]);
    expect(pode("LOCAL", {}, "2027-01-31")).toEqual([]);
  });
  test("para onde vai: o do local, à área; o da área, direto à Geral; o da Geral e o da Secretaria Geral, à Secretaria Geral", () => {
    expect(vai("LOCAL", "ENVIAR", {}, "2027-03-05")).toBe("NA_AREA");
    expect(vai("AREA", "ENVIAR", {}, "2027-03-12")).toBe("NA_GERAL");
    expect(vai("GERAL", "ENVIAR", {}, "2027-03-18")).toBe("NA_SECRETARIA");
    expect(vai("SECRETARIA", "ENVIAR", {}, "2027-03-22")).toBe("NA_SECRETARIA");
  });
});

describe("os limites não são esperas (P1)", () => {
  test("se no dia 5 cada um já agiu, o mês fecha no dia 5", () => {
    expect(vai("AREA", "CONFIRMAR", { status: "NA_AREA", preenchidoNivel: "LOCAL" }, "2027-03-05")).toBe("NA_GERAL");
    expect(vai("GERAL", "CONFIRMAR", { status: "NA_GERAL", preenchidoNivel: "LOCAL" }, "2027-03-05")).toBe("NA_SECRETARIA");
    expect(vai("SECRETARIA", "ACEITAR", { status: "NA_SECRETARIA", preenchidoNivel: "LOCAL" }, "2027-03-05")).toBe("ACEITO");
  });
  test("mas o passo de antes tem de acontecer", () => {
    expect(pode("GERAL", { status: "NA_AREA", preenchidoNivel: "LOCAL" }, "2027-03-05")).toEqual([]);
    expect(pode("SECRETARIA", { status: "NA_AREA", preenchidoNivel: "LOCAL" }, "2027-03-05")).toEqual([]);
    expect(pode("SECRETARIA", { status: "NA_GERAL", preenchidoNivel: "LOCAL" }, "2027-03-05")).toEqual([]);
  });
  test("passou o limite de quem confere: segue sozinho, sem robô", () => {
    const s = (status, hoje, mais) => R.situacaoEfetiva(rel({ status, preenchidoNivel: "LOCAL", ...mais }), lim, hoje);
    expect(s("NA_AREA", "2027-03-15")).toBe("NA_AREA");
    expect(s("NA_AREA", "2027-03-16")).toBe("NA_GERAL");
    expect(s("NA_AREA", "2027-03-21")).toBe("NA_SECRETARIA");
    expect(s("NA_GERAL", "2027-03-20")).toBe("NA_GERAL");
    expect(s("NA_GERAL", "2027-03-21")).toBe("NA_SECRETARIA");
    expect(s("DEVOLVIDO", "2027-03-27", { devolvidoAte: "2027-03-27" })).toBe("DEVOLVIDO");
    expect(s("DEVOLVIDO", "2027-03-28", { devolvidoAte: "2027-03-27" })).toBe("NA_SECRETARIA");
    expect(s("ACEITO", "2027-09-01")).toBe("ACEITO");
    expect(s("RASCUNHO", "2027-09-01")).toBe("RASCUNHO");
    // a Secretaria Geral não perde a vez no dia 25: aceita quando puder
    expect(pode("SECRETARIA", { status: "NA_AREA", preenchidoNivel: "LOCAL" }, "2027-04-02")).toEqual(["ACEITAR", "CORRIGIR", "DEVOLVER"]);
  });
});

describe("corrigir", () => {
  const env = { status: "NA_AREA", preenchidoNivel: "LOCAL" };
  test("quem enviou não edita mais; o local só corrige o dinheiro, se o comprovante não bate, até o dia 10 (P7)", () => {
    expect(pode("LOCAL", env, "2027-03-05")).toEqual([]);
    expect(pode("LOCAL", { ...env, naoBate: true }, "2027-03-10")).toEqual(["CORRIGIR_DINHEIRO"]);
    expect(vai("LOCAL", "CORRIGIR_DINHEIRO", { ...env, status: "NA_GERAL", naoBate: true }, "2027-03-10")).toBe("NA_GERAL");
    expect(pode("LOCAL", { ...env, naoBate: true }, "2027-03-11")).toEqual([]);
    expect(pode("LOCAL", { ...env, status: "ACEITO", naoBate: true }, "2027-03-05")).toEqual([]);
  });
  test("a área até o dia 15, enquanto a Geral não agiu", () => {
    expect(vai("AREA", "CORRIGIR", env, "2027-03-15")).toBe("NA_GERAL");
    expect(vai("AREA", "CORRIGIR", { ...env, status: "NA_GERAL" }, "2027-03-15")).toBe("NA_GERAL");
    expect(pode("AREA", { ...env, status: "NA_GERAL" }, "2027-03-16")).toEqual([]);
    expect(pode("AREA", { ...env, status: "NA_SECRETARIA" }, "2027-03-05")).toEqual([]);
  });
  test("a Geral até o dia 20, também depois de confirmar; o que ela mesma preencheu, só a Secretaria Geral mexe", () => {
    expect(vai("GERAL", "CORRIGIR", { ...env, status: "NA_GERAL" }, "2027-03-20")).toBe("NA_SECRETARIA");
    expect(vai("GERAL", "CORRIGIR", { ...env, status: "NA_SECRETARIA" }, "2027-03-20")).toBe("NA_SECRETARIA");
    expect(pode("GERAL", { ...env, status: "NA_SECRETARIA" }, "2027-03-21")).toEqual([]);
    expect(pode("GERAL", { status: "NA_SECRETARIA", preenchidoNivel: "GERAL" }, "2027-03-18")).toEqual([]);
  });
  test("a Secretaria Geral corrige e trava, ou devolve com 3 dias (P3); aceito, ninguém muda", () => {
    const na = { status: "NA_SECRETARIA", preenchidoNivel: "LOCAL" };
    expect(vai("SECRETARIA", "CORRIGIR", na, "2027-03-22")).toBe("ACEITO");
    expect(vai("SECRETARIA", "DEVOLVER", na, "2027-03-24")).toBe("DEVOLVIDO");
    expect(R.devolvidoAte("2027-03-30")).toBe("2027-04-02");
    const dev = { status: "DEVOLVIDO", preenchidoNivel: "GERAL", devolvidoAte: "2027-03-27" };
    expect(pode("GERAL", dev, "2027-03-27")).toEqual(["CONFIRMAR", "CORRIGIR"]);
    expect(pode("GERAL", dev, "2027-03-28")).toEqual([]);
    for (const papel of R.PAPEIS) expect(pode(papel, { status: "ACEITO", preenchidoNivel: "LOCAL" }, "2027-03-05")).toEqual([]);
  });
  test("o motivo é obrigatório e tem tamanho", () => {
    expect(R.lerMotivo("  2 eram da Cidade Jardim  ")).toBe("2 eram da Cidade Jardim");
    for (const m of [undefined, "", "   ", 5, ["a"], "x".repeat(301)]) expect(R.lerMotivo(m)).toBe(null);
  });
});

describe("os papéis: do cargo na Estrutura, concessão por concessão", () => {
  const u = (...c) => c.map((x) => ({ permissoes: ["relatorios_departamentais"], departamentoId: null, ...x }));
  const paraOs = (usuario, dep, cong) => R.papeisNoRelatorio(R.papeisDe(usuario), { departamentoId: dep, congregacaoNome: cong }).map((p) => p.papel);
  test("o dirigente preenche os 8 da congregação dele; o líder local, só o seu", () => {
    const dir = u({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }), lider = u({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], departamentoId: 2 });
    expect(paraOs(dir, 7, "Vila Nova")).toEqual(["LOCAL"]);
    expect(paraOs(dir, 7, "Monte Sião")).toEqual([]);
    expect(paraOs(lider, 2, "Vila Nova")).toEqual(["LOCAL"]);
    expect(paraOs(lider, 7, "Vila Nova")).toEqual([]);
  });
  test("a área do departamento age; o pastor de área só vê", () => {
    expect(paraOs(u({ nivel: "AREA", escopoCongregacoes: ["Vila Nova"], departamentoId: 2 }), 2, "Vila Nova")).toEqual(["AREA"]);
    const pastor = u({ nivel: "AREA", escopoCongregacoes: ["Vila Nova"] });
    expect(paraOs(pastor, 2, "Vila Nova")).toEqual(["VE"]);
    expect(pode("VE", { status: "NA_AREA", preenchidoNivel: "LOCAL" }, "2027-03-05")).toEqual([]);
  });
  test("a Geral do departamento, na Igreja toda, só o seu; a Secretaria Geral, todos", () => {
    const geral = u({ nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", departamentoId: 2 });
    expect(paraOs(geral, 2, "Monte Sião")).toEqual(["GERAL"]);
    expect(paraOs(geral, 3, "Monte Sião")).toEqual([]);
    expect(paraOs(u({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }), 3, "Monte Sião")).toEqual(["SECRETARIA"]);
  });
  test("na dúvida, nada: nível GLOBAL preso a uma congregação, líder geral sem o departamento, outro nível, cargo de uma extensão", () => {
    for (const c of [{ nivel: "GLOBAL", escopoCongregacoes: ["Vila Nova"] }, { nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS" }, { nivel: "REGIAO", escopoCongregacoes: ["Vila Nova"] },
      { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], escopoExtensaoNome: "Tenda" }, { nivel: "CONGREGACAO", escopoCongregacoes: "TODAS" }, { nivel: null, escopoCongregacoes: "TODAS" }])
      expect(paraOs(u(c), 2, "Vila Nova")).toEqual([]);
  });
  test("dois cargos não se misturam: o líder local da UMADESPA que é da área da EBD", () => {
    const dois = u({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], departamentoId: 2 }, { nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], departamentoId: 7 });
    expect(paraOs(dois, 2, "Monte Sião")).toEqual([]);
    expect(paraOs(dois, 7, "Monte Sião")).toEqual(["AREA"]);
  });
});

const campo = (nome, x = {}) => ({ id: 1, nome, rotulo: nome, grupo: "ACOES", tipo: "INTEIRO", comportamento: "FLUXO", semanal: false, automatico: false, ...x });
const UMA = [campo("membrosEmComunhao", { grupo: "CONTAGEM", comportamento: "ESTADO", automatico: true }), campo("casasVisitadas"), campo("oracoesNormais", { comportamento: "ESTADO" }),
  campo("contribuintes", { grupo: "FINANCEIRO", comportamento: "ESTADO" }), campo("mensalidades", { grupo: "FINANCEIRO", tipo: "MOEDA" }), campo("ofertas", { grupo: "FINANCEIRO", tipo: "MOEDA" })];
const EBD = [campo("alunosMatriculados", { comportamento: "ESTADO", semanal: true }), campo("alunosPresentes", { semanal: true }), campo("alunosAusentes", { semanal: true }),
  campo("ebdsRealizadas", { semanal: true }), campo("visitantes", { semanal: true }), campo("ofertas", { grupo: "FINANCEIRO", tipo: "MOEDA" })];

describe("o que se digita", () => {
  test("números inteiros e dinheiro em centavos; os eventos e a integração também", () => {
    expect(R.lerValores(UMA, { casasVisitadas: 12, oracoesNormais: "4", ofertas: "60,00", eventosLocal: 1, integracaoConversao: "" }))
      .toEqual({ ok: true, valores: { casasVisitadas: 12, oracoesNormais: 4, ofertas: 6000, eventosLocal: 1, integracaoConversao: 0 } });
  });
  test.each([["membrosEmComunhao", 40], ["mensalidades", "140,00"], ["total", "200,00"], ["geral", 5000], ["valorParaGeral", 1], ["nomeDoContribuinte", "x"], ["__proto__", 1], ["constructor", 1]])(
    "%s não se digita", (nome, v) => { expect(R.lerValores(UMA, JSON.parse(`{"${nome}":${JSON.stringify(v)}}`)).ok).toBe(false); });
  test.each([[-1], [1.5], ["abc"], [1000000], [{}], [[3]], [true], ["1e3"], ["12; DROP TABLE x"]])("casas visitadas = %j não vale", (v) => {
    const r = R.lerValores(UMA, { casasVisitadas: v });
    expect(r.ok).toBe(false);
    expect(r.mensagem).toContain("casasVisitadas");
  });
  test("valores que não são um objeto", () => { for (const v of [[], "x", 3]) expect(R.lerValores(UMA, v).ok).toBe(false); });
});

describe("a EBD, domingo a domingo", () => {
  const DOMS = ["2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"];
  test("os domingos do mês", () => {
    expect(R.domingosDoMes(FEV)).toEqual(DOMS);
    expect(R.domingosDoMes("2027-01-01")).toHaveLength(5);
  });
  const ler = (d, hoje = "2027-03-05") => R.lerDomingos(EBD, d, FEV, hoje);
  test("cada domingo tem os seus matriculados; os ausentes e as EBDs realizadas são conta", () => {
    expect(ler({ 1: { alunosMatriculados: 80, alunosPresentes: 62, visitantes: 4 } })).toEqual({ ok: true,
      domingos: { 1: { alunosMatriculados: 80, alunosPresentes: 62, visitantes: 4, alunosAusentes: 18, ebdsRealizadas: 1 } } });
    expect(ler({ 2: { naoTeve: true } })).toEqual({ ok: true, domingos: { 2: { ebdsRealizadas: 0 } } });
  });
  test("recusa: presentes a mais, domingo que não veio, o 5º que não existe, ausentes digitados, lixo", () => {
    for (const d of [{ 1: { alunosMatriculados: 10, alunosPresentes: 11 } }, { 5: { alunosMatriculados: 10, alunosPresentes: 1 } }, { 0: {} }, { 1: { alunosMatriculados: 10 } },
      { 1: { alunosMatriculados: 10, alunosPresentes: 5, alunosAusentes: 5 } }, { 1: "x" }, [], { 1: { ofertas: "5,00", alunosMatriculados: 10, alunosPresentes: 5 } }]) expect(ler(d).ok).toBe(false);
    expect(ler({ 4: { alunosMatriculados: 10, alunosPresentes: 5 } }, "2027-02-27").ok).toBe(false);
    expect(R.lerDomingos(UMA, { 1: { naoTeve: true } }, FEV, "2027-03-05").ok).toBe(false);
  });
  test("o mês: matriculados do último domingo (86), o resto somado; falta o domingo que não foi lançado", () => {
    const domingos = { 1: { alunosMatriculados: 80, alunosPresentes: 62, alunosAusentes: 18, ebdsRealizadas: 1 }, 2: { alunosMatriculados: 83, alunosPresentes: 58, alunosAusentes: 25, ebdsRealizadas: 1 },
      3: { alunosMatriculados: 86, alunosPresentes: 65, alunosAusentes: 21, ebdsRealizadas: 1 } };
    const f = R.fecharMes({ campos: EBD, valores: { ofertas: 1500 }, domingos, mes: FEV, regra: { mensalidade: 0, tipo: "TUDO_NO_LOCAL" } });
    expect(f.valores).toMatchObject({ alunosMatriculados: 86, alunosPresentes: 185, alunosAusentes: 64, ebdsRealizadas: 3 });
    expect(f.domingosQueFaltam).toEqual([4]);
    expect(f.conta).toMatchObject({ total: 1500, geral: 0, local: 1500 });
    // o último domingo sem aula não zera os matriculados
    const g = R.fecharMes({ campos: EBD, valores: {}, domingos: { ...domingos, 4: { ebdsRealizadas: 0 } }, mes: FEV, regra: null });
    expect(g.valores).toMatchObject({ alunosMatriculados: 86, ebdsRealizadas: 3 });
    expect(g.domingosQueFaltam).toEqual([]);
  });
});

describe("o mês fechado: o cadastro, o mês anterior e a conta", () => {
  test("UMADESPA de Vila Nova", () => {
    const f = R.fecharMes({ campos: UMA, mes: FEV, valores: { casasVisitadas: 12, ofertas: 6000 }, anteriores: { oracoesNormais: 4, contribuintes: 14, casasVisitadas: 99 },
      contagens: { membrosEmComunhao: 31, congregados: 7 }, regra: { mensalidade: 1000, tipo: "PERCENTUAL", percentual: 2500 } });
    expect(f.valores).toEqual({ membrosEmComunhao: 31, casasVisitadas: 12, oracoesNormais: 4, contribuintes: 14, mensalidades: 14000, ofertas: 6000 });
    expect(f.conta).toMatchObject({ total: 20000, geral: 5000, local: 15000 });
    expect(f.emBranco).toEqual([]);
    expect(f.domingosQueFaltam).toEqual([]);
  });
  test("o que ficou em branco vale zero, e a tela avisa", () => {
    const f = R.fecharMes({ campos: UMA, mes: FEV, valores: {}, regra: { mensalidade: 0, tipo: "TUDO_NO_LOCAL" } });
    expect(f.valores.casasVisitadas).toBe(0);
    expect(f.emBranco).toEqual(["casasVisitadas", "oracoesNormais", "ofertas"]);
    // sem mensalidade, os contribuintes não contam nem aparecem
    expect(f.valores.contribuintes).toBe(0);
  });
  test("o departamento sem mensalidade ignora o contribuinte que veio do mês anterior", () => {
    expect(R.fecharMes({ campos: UMA, mes: FEV, valores: {}, anteriores: { contribuintes: 14 }, regra: { mensalidade: 0, tipo: "TUDO_NO_LOCAL" } }).conta.total).toBe(0);
  });
});

describe("o que a Secretaria Geral olha antes de aceitar", () => {
  const ver = (x) => R.pontosParaOlhar({ campos: UMA, partes: { GERAL: "CONFERIDO", LOCAL: "NAO_PRECISA" }, corrigidoPeloLocal: false, valores: {}, anteriores: null, ...x }).map((p) => p.tipo);
  test("nada para olhar", () => expect(ver({})).toEqual([]));
  test("o comprovante e a correção do local", () => {
    expect(ver({ partes: { GERAL: "PENDENTE", LOCAL: "NAO_BATE" } })).toEqual(["COMPROVANTE", "COMPROVANTE"]);
    expect(ver({ corrigidoPeloLocal: true })).toEqual(["CORRIGIDO"]);
  });
  test("o número fora do comum: 3 vezes ou mais e diferença de 10 ou mais contra o mês anterior", () => {
    expect(ver({ valores: { casasVisitadas: 120 }, anteriores: { casasVisitadas: 12 } })).toEqual(["FORA_DO_COMUM"]);
    expect(ver({ valores: { casasVisitadas: 0 }, anteriores: { casasVisitadas: 12 } })).toEqual(["FORA_DO_COMUM"]);
    expect(ver({ valores: { casasVisitadas: 9 }, anteriores: { casasVisitadas: 2 } })).toEqual([]);
    expect(ver({ valores: { casasVisitadas: 30 }, anteriores: { casasVisitadas: 12 } })).toEqual([]);
    expect(ver({ valores: { casasVisitadas: 120 }, anteriores: {} })).toEqual([]);
  });
});

test("um campo novo de dinheiro em Ações é só informação: não entra no total do mês", () => {
  const f = R.fecharMes({ campos: [...UMA, campo("c_doacoes", { tipo: "MOEDA" })], mes: FEV, valores: { ofertas: 1000, c_doacoes: 9900 }, regra: { mensalidade: 0, tipo: "TUDO_NO_LOCAL" } });
  expect(f.valores.c_doacoes).toBe(9900);
  expect(f.conta.total).toBe(1000);
});

describe("as regras que a Secretaria Geral muda pela tela", () => {
  test("campo novo: nome, grupo, de onde vem e tipo", () => {
    expect(R.lerCampoNovo({ rotulo: " Cultos de jovens ", grupo: "ACOES", vem: "MES_ANTERIOR", tipo: "NUMERO" }, []))
      .toEqual({ ok: true, campo: { nome: "c_cultosDeJovens", rotulo: "Cultos de jovens", grupo: "ACOES", comportamento: "ESTADO", tipo: "INTEIRO" } });
    expect(R.lerCampoNovo({ rotulo: "Doações", grupo: "CONTAGEM", vem: "ANOTA", tipo: "DINHEIRO" }, ["c_doacoes"]).campo).toMatchObject({ nome: "c_doacoes2", comportamento: "FLUXO", tipo: "MOEDA" });
    for (const d of [{}, { rotulo: "x", grupo: "FINANCEIRO", vem: "ANOTA", tipo: "NUMERO" }, { rotulo: "x", grupo: "ACOES", vem: "toString", tipo: "NUMERO" }, { rotulo: "x", grupo: "ACOES", vem: "ANOTA", tipo: "constructor" },
      { rotulo: "   ", grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" }, { rotulo: "x".repeat(81), grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" }, { rotulo: "!!!", grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" }])
      expect(R.lerCampoNovo(d, []).ok).toBe(false);
  });
  test("o campo novo vale do relatório do mês de agora; se alguém já começou esse mês, do seguinte", () => {
    expect(R.mesDaMudanca("2027-03-09", false)).toBe("2027-03-01");
    expect(R.mesDaMudanca("2027-03-09", true)).toBe("2027-04-01");
    expect(R.mesDaMudanca("2026-12-22", false)).toBe("2027-01-01");
  });
});

describe("o painel do mês", () => {
  test("a sigla como a tela mostra: o código do catálogo nunca aparece", () => {
    expect(["UMADESPA", "EBD", "ACAO_DA_FE", "FAMILIA"].map(R.siglaNaTela)).toEqual(["UMADESPA", "EBD", "Ação da Fé", "Família"]);
    expect(R.siglaNaTela("OUTRO_CODIGO", "Outro nome")).toBe("Outro nome");
  });
  test("o que falta num rascunho: os domingos, as ações e a foto", () => {
    const x = { porDomingo: 0, domingos: 0, temAcoes: 1, acoes: 0, dinheiro: 0, naConta: 0, rateio: "PERCENTUAL", comprovantes: 0 };
    expect(R.faltaNoRascunho(x, FEV)).toEqual({ domingos: null, semAcoes: true, semFoto: false });
    expect(R.faltaNoRascunho({ ...x, porDomingo: 1, domingos: 3, temAcoes: 0 }, FEV)).toEqual({ domingos: [3, 4], semAcoes: false, semFoto: false });
    expect(R.faltaNoRascunho({ ...x, acoes: 5, dinheiro: 200 }, FEV)).toEqual({ domingos: null, semAcoes: false, semFoto: true });
    expect(R.faltaNoRascunho({ ...x, acoes: 5, dinheiro: 200, comprovantes: 1 }, FEV).semFoto).toBe(false);
    // na conta da igreja são duas fotos: a da Geral e a do que ficou no local; por contribuinte, sem contribuinte não há parte da Geral
    expect([1, 2].map((comprovantes) => R.faltaNoRascunho({ ...x, dinheiro: 200, naConta: 1, comprovantes }, FEV).semFoto)).toEqual([true, false]);
    expect(R.faltaNoRascunho({ ...x, dinheiro: 200, naConta: 1, percentual: 100, comprovantes: 1 }, FEV).semFoto).toBe(false);
    expect([0, 3].map((contribuintes) => R.faltaNoRascunho({ ...x, dinheiro: 200, rateio: "POR_CONTRIBUINTE", contribuintes }, FEV).semFoto)).toEqual([false, true]);
    // tudo fica no local e fora da conta da igreja: não há foto para pôr; sem o rateio cadastrado, ainda não se sabe
    expect(R.faltaNoRascunho({ ...x, dinheiro: 200, rateio: "TUDO_NO_LOCAL" }, FEV).semFoto).toBe(false);
    expect(R.faltaNoRascunho({ ...x, dinheiro: 200, rateio: "TUDO_NO_LOCAL", naConta: 1 }, FEV).semFoto).toBe(true);
    expect(R.faltaNoRascunho({ ...x, dinheiro: 200, rateio: null }, FEV).semFoto).toBe(false);
  });
  test("lembrar: só o que ninguém enviou, com o mês já aberto e no prazo do local", () => {
    const pode = (r, hoje) => R.podeLembrar(rel(r), lim, hoje);
    expect([pode({}, "2027-02-20"), pode({}, "2027-03-01"), pode({}, "2027-03-10"), pode({}, "2027-03-11"), pode({ status: "NA_AREA" }, "2027-03-05")]).toEqual([false, true, true, false, false]);
  });
});
