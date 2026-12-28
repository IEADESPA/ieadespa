// Issue #194 (28/12/2026) — os relatórios dos departamentos PELO CARGO da Estrutura (migração 508): o módulo "deptos" do perfil vira a permissão dos
// relatórios, e o cargo de um departamento dá a concessão presa a ele. O dirigente vê os 8 da congregação; o líder local, só o dele. Nunca lista de nomes.
const fs = require("fs");
const path = require("path");
const a = require("../acessoPeloCargo");
const R = require("../depRelatorios");
const { comoFica } = require("../estruturaVariosCargos");
const { donosDosRelatorios } = require("../depQuemCuida");

const HOJE = "2027-03-10";
const linha = (x = {}) => ({ MandatoId: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, Inicio: "2027-01-01", Fim: "2027-12-31", Posicao: 1, Cargo: "Líder local da UMADESPA",
  Posicoes: 1, Nivel: "CONGREGACAO", Ordem: 120, DataAdmissao: "2019-05-03", Lugar: "Vila Nova", AceitoEm: "2027-01-05T18:20:00", Modulo: "deptos", DepartamentoId: 2, ...x });
const concessoes = (linhas, escopo) => a.mandatosQueValem(linhas, HOJE).map((m) => a.concessaoDoMandato(m, escopo));

describe("a concessão do cargo de departamento", () => {
  test("o módulo deptos é a permissão dos relatórios, na ordem da tela", () => {
    expect(a.permissoesDosModulos(["deptos", "membros"])).toEqual(["pessoas", "relatorios_departamentais"]);
  });
  test("o líder local só alcança o departamento e a congregação dele", () => {
    const papeis = R.papeisDe(concessoes([linha()], ["Vila Nova"]));
    expect(papeis).toEqual([{ papel: "LOCAL", departamentoId: 2, congregacoes: ["Vila Nova"] }]);
    expect(R.papeisNoRelatorio(papeis, { departamentoId: 2, congregacaoNome: "Vila Nova" })).toHaveLength(1);
    expect(R.papeisNoRelatorio(papeis, { departamentoId: 7, congregacaoNome: "Vila Nova" })).toHaveLength(0);
    expect(R.papeisNoRelatorio(papeis, { departamentoId: 2, congregacaoNome: "Bela Vista" })).toHaveLength(0);
  });
  test("o dirigente cuida dos 8 da congregação; o líder de área confere o dele; o pastor de área só vê", () => {
    expect(R.papeisDe(concessoes([linha({ Cargo: "Dirigente", DepartamentoId: null })], ["Vila Nova"]))).toEqual([{ papel: "LOCAL", departamentoId: null, congregacoes: ["Vila Nova"] }]);
    const daArea = { EscopoTipo: "AREA", EscopoId: 2, Nivel: "AREA", Lugar: "Área 2" };
    expect(R.papeisDe(concessoes([linha({ ...daArea, Cargo: "Líder de área da UMADESPA" })], ["Vila Nova"]))[0]).toMatchObject({ papel: "AREA", departamentoId: 2 });
    expect(R.papeisDe(concessoes([linha({ ...daArea, Cargo: "Pastor de área", DepartamentoId: null })], ["Vila Nova"]))[0]).toMatchObject({ papel: "VE", departamentoId: null });
  });
  test("sem o termo aceito, ou com o mandato encerrado, não há acesso", () => {
    expect(concessoes([linha({ AceitoEm: null })], ["Vila Nova"])).toEqual([]);
    expect(concessoes([linha({ EncerradoEm: "2027-02-01" })], ["Vila Nova"])).toEqual([]);
  });
  test("a consulta só lê o departamento do cargo num banco que já tem a coluna (508)", async () => {
    let q = "";
    const executor = { request: () => ({ input() { return this; }, query: async (t) => { q += t; return { recordset: [] }; } }) };
    await a.lerAcessoDoCargo(executor, 5, HOJE);
    expect(q).toMatch(/COL_LENGTH\(N'dbo\.EstruturaCargos', N'DepartamentoId'\) IS NOT NULL\s+EXEC/);
    expect(q).toContain("ISNULL(pc.DepartamentoId, ec.DepartamentoId) AS DepartamentoId");
    expect(q).toContain("NULL AS DepartamentoId");
  });
});

test("'Como fica o acesso': o módulo aparece com o nome da tela", () => {
  const nova = { mandatoId: 0, cargo: "Líder local da UMADESPA", posicoes: 1, posicao: 1, escopoTipo: "CONGREGACAO", escopoId: 7, lugar: "Vila Nova", modulos: ["deptos"] };
  expect(comoFica([], nova).modulos).toEqual([expect.objectContaining({ modulo: "deptos", nome: "Departamentos", depois: "só Vila Nova", muda: true })]);
});

describe("quem cuida dos relatórios de uma congregação, pela Estrutura (os avisos e o nome do líder no painel)", () => {
  const pedidoCom = (recordset) => { const p = { entradas: {}, input(k, _t, v) { p.entradas[k] = v; return p; }, query: async (t) => { p.q = t; return { recordset }; } }; return p; };
  test("o líder com o departamento, o dirigente sem; só o cargo que dá acesso hoje e com o módulo no perfil", async () => {
    const p = pedidoCom([{ EscopoId: 7, MembroId: 51, Nome: "Lia", DepartamentoId: 2 }, { EscopoId: 7, MembroId: 52, Nome: "Davi", DepartamentoId: null }]);
    expect(await donosDosRelatorios(p, [7])).toEqual([{ congregacaoId: 7, membroId: 51, nome: "Lia", departamentoId: 2 }, { congregacaoId: 7, membroId: 52, nome: "Davi", departamentoId: null }]);
    expect(p.entradas).toEqual({ congs: "[7]" });
    for (const parte of ["t.AceitoEm IS NOT NULL", "em.EncerradoEm IS NULL", "m.Status = N''ATIVO''", "p.Modulo = N''deptos''"]) expect(p.q).toContain(parte);
  });
  test("sem congregação, ou num banco sem a 508, ninguém", async () => {
    const p = pedidoCom(undefined);
    expect(await donosDosRelatorios(p, [])).toEqual([]);
    expect(p.q).toBeUndefined();
    expect(await donosDosRelatorios(p, [7])).toEqual([]);
  });
});

describe("o líder GERAL de cada departamento: um cargo da Geral, preso ao departamento dele", () => {
  const G = require("../cargosDaGeral");
  const auth = require("../auth");
  const LIDER = { MandatoId: 9, CargoDaGeral: "Líder geral da UMADESPA", Permissoes: "relatorios_departamentais", Fim: "2027-12-31", DataAdmissao: "2019-05-03", DepartamentoId: 2 };
  const TESOUREIRO = { MandatoId: 5, CargoDaGeral: "2º Tesoureiro Geral", Permissoes: "financeiro", Fim: "2027-12-31", DataAdmissao: "2019-05-03", DepartamentoId: null };
  const com = (linhas) => ({ request: () => ({ input() { return this; }, query: async (t) => ({ recordset: /AS CargoDaGeral/.test(t) ? linhas : [] }) }) });

  test("os 8, com o mesmo papel, sem órgão nem cadeira, e fora da lista da Diretoria e do Conselho", () => {
    expect(G.LIDERES_GERAIS.map((c) => c.cargo)).toEqual(["Líder geral da UCADESPA", "Líder geral da UMADESPA", "Líder geral da USADESPA", "Líder geral da UHADESPA",
      "Líder geral da SEMIADESPA", "Líder geral da Ação da Fé", "Superintendente geral da EBD", "Líder geral da Família"]);
    for (const c of G.LIDERES_GERAIS) expect(G.doCargo(c.cargo)).toMatchObject({ papel: G.PAPEL_DO_LIDER_GERAL, orgao: null, cadeira: null });
    expect(G.CARGOS_DA_GERAL.some((c) => /geral da /.test(c.cargo))).toBe(false);
    expect(G.PAPEIS_RESERVADOS).toContain(G.PAPEL_DO_LIDER_GERAL);
  });
  test("a concessão: a igreja toda, só o departamento dele; confere e nunca aceita", async () => {
    const r = await a.lerAcessoDoCargo(com([LIDER]), 5, HOJE);
    expect(r).toMatchObject({ tipo: "Líder geral da UMADESPA", nivel: "DEPARTAMENTO" });
    expect(r.concessoes).toEqual([expect.objectContaining({ origem: "CARGO", nivel: "DEPARTAMENTO", departamentoId: 2, escopoCongregacoes: "TODAS", permissoes: ["relatorios_departamentais"], ate: "2027-12-31" })]);
    const papeis = R.papeisDe(r.concessoes);
    expect(papeis).toEqual([{ papel: "GERAL", departamentoId: 2, congregacoes: "TODAS" }]);
    expect(R.papeisNoRelatorio(papeis, { departamentoId: 7, congregacaoNome: "Vila Nova" })).toHaveLength(0);
  });
  test("com outro cargo da Geral, um não alarga o outro, e a sessão é a da Geral", async () => {
    const r = await a.lerAcessoDoCargo(com([TESOUREIRO, LIDER]), 5, HOJE);
    expect(r).toMatchObject({ tipo: "2º Tesoureiro Geral", nivel: "GLOBAL" });
    expect(r.concessoes.map((c) => [c.nivel, c.departamentoId, c.permissoes.join()])).toEqual([["GLOBAL", null, "financeiro"], ["DEPARTAMENTO", 2, "relatorios_departamentais"]]);
  });
  test("sem os 90 dias de membro, nada", async () => {
    expect((await a.lerAcessoDoCargo(com([{ ...LIDER, DataAdmissao: "2027-02-20" }]), 5, HOJE)).concessoes).toEqual([]);
  });
  test("a confirmação dos atos sensíveis é com a chave do aparelho, como em todo cargo da Geral", async () => {
    const { concessoes: daGeral } = await a.lerAcessoDoCargo(com([LIDER]), 5, HOJE);
    expect(auth.confirmarCom({ concessoes: daGeral })).toBe("CHAVE");
    expect(auth.confirmarCom({ concessoes: concessoes([linha()], ["Vila Nova"]) })).toBe("SENHA");
  });
  test("não é cadeira: a posse não passa pelas regras da Diretoria e do Conselho", async () => {
    const pedir = () => { throw new Error("não devia consultar as cadeiras"); };
    expect(await require("../diretoria").recusaDaCadeira(pedir, { cargo: "Líder geral da UMADESPA", membroId: 5, nome: "Lia", de: HOJE, ate: "2027-12-31" })).toBeNull();
  });
  test("o papel mostra o módulo Departamentos nos Perfis de acesso", () => {
    expect(G.modulosDoPapel(["relatorios_departamentais"])).toEqual({ modulos: ["deptos"], soVe: [] });
  });
  test("o comprovante que não bate avisa a Secretaria Geral e o líder geral postos na Estrutura; o de outro departamento e o de menos de 90 dias, não", async () => {
    const vistos = [];
    const pedido = { input(k, _t, v) { vistos.push([k, v]); return pedido; }, query: async (t) => { pedido.q = t; return { recordset: [{ MembroId: 61, DataAdmissao: "2019-01-01" }, { MembroId: 62, DataAdmissao: "2027-03-01" }] }; } };
    expect(await require("../depQuemCuida").donosNaGeral(pedido, 2, HOJE)).toEqual([61]);
    expect(vistos).toEqual(expect.arrayContaining([["dep", 2], ["hoje", HOJE]]));
    expect(pedido.q).toContain("d.DepartamentoId = @dep");
    expect(pedido.q).toContain("ec.Nome <> N'Presidente'");
  });
});

test("a 508 cria os cargos dos 8 nos três níveis, e o papel do líder geral só com os relatórios", () => {
  const G = require("../cargosDaGeral");
  const s = fs.readFileSync(path.join(__dirname, "../../../sql/migrations/508_departamentos_acesso_pelo_cargo.sql"), "utf8");
  expect(s).toMatch(/\(N'CONGREGACAO', N' local da '\), \(N'AREA', N' de área da '\), \(N'GERAL', N' geral da '\)\) AS n/);
  for (const c of G.LIDERES_GERAIS) expect(s).toContain(`(N'${c.departamento}', N'${c.cargo.split(" geral da ")[1]}', `);
  expect(s).toContain(`SELECT N'${G.PAPEL_DO_LIDER_GERAL}', N'DEPARTAMENTO', N'relatorios_departamentais'`);
});

test("no meio da frase, o cargo do departamento guarda o nome dele; os outros ficam como eram", () => {
  const { cargoEmMinusculas } = require("../estrutura");
  expect(["Líder local da UMADESPA", "Líder de área da Ação da Fé", "Superintendente local da EBD", "Líder geral da Ação da Fé", "Pastor de área", "Secretário da área", "Secretário Geral"].map(cargoEmMinusculas))
    .toEqual(["líder local da UMADESPA", "líder de área da Ação da Fé", "superintendente local da EBD", "líder geral da Ação da Fé", "pastor de área", "secretário da área", "secretário geral"]);
});
