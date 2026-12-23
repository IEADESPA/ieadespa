// #238 — "quem tem o cargo X no lugar Y hoje" (shared/quemTemOCargo.js): a Estrutura e o cadastro antigo numa lista só, sem repetir a pessoa. Aqui, o que
// a função monta das linhas do banco e o que ela pergunta; as regras dentro da consulta (o termo, a data, a suspensão, a troca) têm a prova contra o
// SQL Server de verdade no e2e-238.
const { quemTemOCargo, dirigentesDeHoje } = require("../quemTemOCargo");
const { criarPoolFalso } = require("./testUtils");

const daEstrutura = (extra) => ({ DaEstrutura: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, Lugar: "Vila Nova", MembroId: 10, Nome: "Lucas Moura", Sexo: "M", CargoMinisterial: null,
  Cargo: "Tesoureiro", Posicao: 1, Posicoes: 2, Perfil: null, Modulos: "financeiro", Papel: null, Permissoes: null, ...extra });
const doAntigo = (extra) => ({ DaEstrutura: 0, EscopoTipo: "CONGREGACAO", EscopoId: 7, Lugar: "Vila Nova", MembroId: 20, Nome: "Lia Fontes", Sexo: "F", CargoMinisterial: null,
  Cargo: "Tesoureiro", Posicao: null, Posicoes: null, Perfil: null, Modulos: null, Papel: "Tesoureiro Local", Permissoes: "financeiro, pessoas", ...extra });
const perguntar = async (linhas, filtro = { lugarId: 7 }) => {
  const { pool, chamadas } = criarPoolFalso([linhas]);
  return { lista: await quemTemOCargo(pool.request(), filtro), chamadas };
};

test("junta os dois cadastros: o cargo da Estrutura com a posição e os módulos; o antigo com o papel e as permissões dele", async () => {
  const { lista } = await perguntar([daEstrutura(), daEstrutura({ MembroId: 11, Cargo: "Secretário", Posicao: 2, Modulos: "estrutura,membros" }), doAntigo()]);
  expect(lista).toEqual([
    { tipo: "CONGREGACAO", lugarId: 7, lugar: "Vila Nova", membroId: 10, nome: "Lucas Moura", sexo: "M", cargoMinisterial: null, papel: "1º tesoureiro", permissoes: ["financeiro"] },
    { tipo: "CONGREGACAO", lugarId: 7, lugar: "Vila Nova", membroId: 11, nome: "Lucas Moura", sexo: "M", cargoMinisterial: null, papel: "2º secretário", permissoes: ["pessoas", "estrutura"] },
    { tipo: "CONGREGACAO", lugarId: 7, lugar: "Vila Nova", membroId: 20, nome: "Lia Fontes", sexo: "F", cargoMinisterial: null, papel: "Tesoureiro Local", permissoes: ["financeiro", "pessoas"] }
  ]);
});

test("quem está nos dois cadastros aparece uma vez, com o nome do cargo da Estrutura e as permissões dos dois", async () => {
  const { lista } = await perguntar([daEstrutura(), doAntigo({ MembroId: 10, Nome: "Lucas Moura" })]);
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatchObject({ membroId: 10, papel: "1º tesoureiro", permissoes: ["financeiro", "pessoas"] });
});

test("a mesma pessoa em dois lugares são duas linhas (um cargo não alarga o outro)", async () => {
  const { lista } = await perguntar([daEstrutura(), daEstrutura({ EscopoId: 8, Lugar: "Liberdade", Cargo: "Dirigente", Posicoes: 1, Modulos: "membros" })], { tipo: null, membroId: 10 });
  expect(lista.map((x) => [x.lugarId, x.papel, x.permissoes])).toEqual([[7, "1º tesoureiro", ["financeiro"]], [8, "Dirigente", ["pessoas"]]]);
});

test("o acesso sem cargo diz de que perfil é; o pastor de área só vê o cadastro; o papel antigo sem nome fica vazio", async () => {
  const { lista } = await perguntar([daEstrutura({ Cargo: "Outras funções com acesso", Posicoes: 1, Perfil: "Tesoureiro" }),
    daEstrutura({ MembroId: 12, EscopoTipo: "AREA", EscopoId: 2, Lugar: "Área 2", Cargo: "Pastor de área", Posicoes: 1, Modulos: "membros" }),
    doAntigo({ Papel: null, Permissoes: null })]);
  expect(lista.map((x) => [x.papel, x.permissoes])).toEqual([["Sem cargo, perfil de tesoureiro", ["financeiro"]], ["Pastor de área", ["pessoas_ver"]], ["", []]]);
});

test("o que pergunta: a congregação, salvo quando se pede outro lugar; cada filtro por parâmetro, nada no texto", async () => {
  const { chamadas } = await perguntar([], { lugarId: 7, cargo: "Tesoureiro" });
  expect(chamadas).toHaveLength(1);   // uma ida ao banco
  expect(chamadas[0].inputs).toEqual({ tipo: "CONGREGACAO", lugar: 7, membro: null, cargo: "Tesoureiro" });
  const daPessoa = await perguntar([], { tipo: null, membroId: 10 });
  expect(daPessoa.chamadas[0].inputs).toEqual({ tipo: null, lugar: null, membro: 10, cargo: null });
});

test("o acesso vale como nas outras telas: o AtivoAte até o dia, inclusive, no dia de Belém (a #157)", async () => {
  const { chamadas } = await perguntar([]);
  expect(chamadas[0].sql).toContain(require("../dataBrasilia").acessoVigente("l"));
});

test("o papel antigo que só COMEÇA com \"Secretári\" não é a secretaria da congregação: o nome é comparado inteiro (portão do PR #252)", async () => {
  const { chamadas } = await perguntar([]);
  expect(chamadas[0].sql).not.toMatch(/p\.Nome LIKE/);
  const daSecretaria = chamadas[0].sql.match(/p\.Nome IN \(([^)]*)\) THEN N''Secretário''/)[1].split(",").map((x) => x.replace(/N''|''/g, "").trim());
  expect(daSecretaria).toEqual(expect.arrayContaining(["Secretário Local", "Secretária Local", "Secretaria Local", "Secretaria da Congregação"]));
  for (const outro of ["Secretária de Jovens", "Secretário de Reuniões", "Secretário Geral"]) expect(daSecretaria).not.toContain(outro);
});

test("dirigentesDeHoje: um nome por congregação, o da Estrutura antes do antigo", async () => {
  const dirigente = { Cargo: "Dirigente", Posicoes: 1 };
  const { pool, chamadas } = criarPoolFalso([[daEstrutura({ ...dirigente, Nome: "Pr. Davi" }), doAntigo({ ...dirigente, Nome: "Pr. Abel" }), doAntigo({ ...dirigente, EscopoId: 8, Nome: "Pb. Ivo" })]]);
  expect([...(await dirigentesDeHoje(pool))]).toEqual([[7, "Pr. Davi"], [8, "Pb. Ivo"]]);
  expect(chamadas[0].inputs).toEqual({ tipo: "CONGREGACAO", lugar: null, membro: null, cargo: "Dirigente" });
});
