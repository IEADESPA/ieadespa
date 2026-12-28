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
    const executor = { request: () => ({ input() { return this; }, query: async (t) => { q = t; return { recordset: [] }; } }) };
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

test("a 508 cria os cargos da congregação e da área e não mexe no líder geral, que segue por Permissões", () => {
  const s = fs.readFileSync(path.join(__dirname, "../../../sql/migrations/508_departamentos_acesso_pelo_cargo.sql"), "utf8");
  expect(s).toMatch(/\(N'CONGREGACAO', N' local da '\), \(N'AREA', N' de área da '\)\) AS n/);
  expect(s).not.toMatch(/N'GERAL', N' geral da '/);
});

test("no meio da frase, o cargo do departamento guarda o nome dele; os outros ficam como eram", () => {
  const { cargoEmMinusculas } = require("../estrutura");
  expect(["Líder local da UMADESPA", "Líder de área da Ação da Fé", "Superintendente local da EBD", "Pastor de área", "Secretário da área", "Secretário Geral"].map(cargoEmMinusculas))
    .toEqual(["líder local da UMADESPA", "líder de área da Ação da Fé", "superintendente local da EBD", "pastor de área", "secretário da área", "secretário geral"]);
});
