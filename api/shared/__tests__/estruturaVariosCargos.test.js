// FASE 10, módulo 3 (Estrutura), F6d — VÁRIOS CARGOS AO MESMO TEMPO, CADA UM NO NÍVEL DELE (r36-varios: o João da Silva, 1º tesoureiro de Liberdade, posto
// como pastor da Área 4; e "O meu acesso no sistema", na Minha vida). Um cargo não alarga o outro: o João vê as fichas e a estrutura da Área 4 inteira, mas
// o Financeiro continua só de Liberdade. As contas são puras (shared/estruturaVariosCargos.js); o caminho no banco está no roteiro e2e-434.
const v = require("../estruturaVariosCargos");

const HOJE = "2027-02-01";
// uma fonte de acesso: um mandato que vale hoje, com os módulos do perfil do cargo
const fonte = (x = {}) => ({ mandatoId: 1, escopoTipo: "CONGREGACAO", escopoId: 31, lugar: "Liberdade", numero: 31, areaId: 4, cargo: "Tesoureiro", posicoes: 2,
  posicao: 1, ordem: 40, perfil: null, semCargo: false, modulos: ["financeiro"], aceito: true, admissao: "2009-03-01", inicio: "2027-01-01", fim: "2027-12-31", ...x });
const tesLiberdade = fonte();
const pastorArea4 = fonte({ mandatoId: 2, escopoTipo: "AREA", escopoId: 4, lugar: "Área 4", numero: null, areaId: null, cargo: "Pastor de área", posicoes: 1,
  ordem: 10, modulos: ["membros", "estrutura"] });
const secVilaNova = fonte({ mandatoId: 3, escopoId: 7, lugar: "Vila Nova", numero: 7, areaId: 2, cargo: "Secretário", ordem: 30, modulos: ["membros", "estrutura"] });

describe("onde se vê um módulo: cada cargo no nível dele", () => {
  test("a congregação: 'só Liberdade'; a área: 'a Área 4 inteira'; nenhum cargo com o módulo: null", () => {
    expect(v.ondeVe([tesLiberdade], "financeiro")).toMatchObject({ onde: "só Liberdade", pelo: "tesoureiro", pelaFrase: "pelo cargo de tesoureiro" });
    expect(v.ondeVe([pastorArea4], "membros")).toMatchObject({ onde: "a Área 4 inteira", pelo: "pastor de área", pelaFrase: "pelo cargo de pastor de área" });
    expect(v.ondeVe([tesLiberdade], "membros")).toBeNull();
  });
  test("a área cobre a congregação de dentro dela (Liberdade é da Área 4); a de fora soma", () => {
    const secLiberdade = fonte({ mandatoId: 4, cargo: "Secretário", modulos: ["membros", "estrutura"] });
    expect(v.ondeVe([pastorArea4, secLiberdade], "membros")).toMatchObject({ onde: "a Área 4 inteira", pelo: "pastor de área" });
    expect(v.ondeVe([pastorArea4, secVilaNova], "membros")).toMatchObject({ onde: "a Área 4 inteira e Vila Nova", pelo: "pastor de área e secretário",
      pelaFrase: "pelos cargos de pastor de área e secretário" });
  });
  test("duas congregações: 'só Vila Nova e Liberdade'; o cargo da Geral: 'a igreja toda'", () => {
    const secLiberdade = fonte({ mandatoId: 4, cargo: "Secretário", modulos: ["membros", "estrutura"] });
    expect(v.ondeVe([secVilaNova, secLiberdade], "estrutura").onde).toBe("só Vila Nova e Liberdade");
    const presidente = fonte({ mandatoId: 5, escopoTipo: "GLOBAL", escopoId: null, lugar: "", numero: null, areaId: null, cargo: "Presidente", posicoes: 1, ordem: 10,
      modulos: ["membros", "financeiro", "estrutura"], aceito: false });
    expect(v.ondeVe([presidente, tesLiberdade], "financeiro")).toMatchObject({ onde: "a igreja toda", pelo: "presidente" });
  });
  test("o acesso sem cargo (F6c): 'pelo acesso dado pela Geral'", () => {
    const ana = fonte({ mandatoId: 6, escopoId: 7, lugar: "Vila Nova", numero: 7, areaId: 2, cargo: "Outras funções com acesso", perfil: "Secretário", semCargo: true,
      modulos: ["membros", "estrutura"] });
    expect(v.ondeVe([ana], "membros")).toMatchObject({ onde: "só Vila Nova", pelo: "acesso dado pela Geral", pelaFrase: "pelo acesso dado pela Geral" });
    expect(v.ondeVe([ana, tesLiberdade, fonte({ mandatoId: 7, cargo: "Secretário", modulos: ["membros"] })], "membros").pelaFrase)
      .toBe("pelo cargo de secretário e pelo acesso dado pela Geral");
  });
});

describe("Pôr no cargo quem já tem um cargo: como fica o acesso (r36-varios, a Secretaria Geral põe o João como pastor da Área 4)", () => {
  test("o exemplo do desenho: Membros e Estrutura passam à Área 4 inteira; o Financeiro fica só de Liberdade (não muda)", () => {
    const r = v.comoFica([tesLiberdade], pastorArea4);
    expect(r.modulos).toEqual([
      { modulo: "membros", nome: "Membros", hoje: null, depois: "a Área 4 inteira", pelo: "pastor de área", muda: true },
      { modulo: "financeiro", nome: "Financeiro", hoje: "só Liberdade", depois: "só Liberdade", pelo: "tesoureiro", muda: false },
      { modulo: "estrutura", nome: "Estrutura", hoje: null, depois: "a Área 4 inteira", pelo: "pastor de área", muda: true }
    ]);
    expect(r.regra).toEqual({ ganha: "as fichas e a estrutura da Área 4 inteira", fica: "o Financeiro continua só de Liberdade",
      naoTraz: "o cargo de pastor não traz o Financeiro", soDe: "o de tesoureiro é só da congregação" });
  });
  test("o novo cargo dentro da área que ele já tem: nada muda e não há regra a explicar", () => {
    const secLiberdade = fonte({ mandatoId: 9, cargo: "Secretário", modulos: ["membros", "estrutura"] });
    const r = v.comoFica([pastorArea4], secLiberdade);
    expect(r.modulos.map((x) => [x.modulo, x.hoje, x.depois, x.muda])).toEqual([["membros", "a Área 4 inteira", "a Área 4 inteira", false],
      ["estrutura", "a Área 4 inteira", "a Área 4 inteira", false]]);
    expect(r.regra).toBeNull();
  });
  test("duas congregações: o Financeiro de Liberdade chega; os Membros e a Estrutura continuam só de Vila Nova", () => {
    const r = v.comoFica([secVilaNova], tesLiberdade);
    expect(r.regra).toEqual({ ganha: "o Financeiro só de Liberdade", fica: "os Membros e a Estrutura continuam só de Vila Nova",
      naoTraz: "o cargo de tesoureiro não traz os Membros e a Estrutura", soDe: "o de secretário é só da congregação" });
  });
  test("o módulo que ninguém dá não aparece; o cargo de antes na área: 'é só da área'", () => {
    const tesArea2 = fonte({ mandatoId: 8, escopoTipo: "AREA", escopoId: 2, lugar: "Área 2", numero: null, areaId: null, cargo: "Tesoureiro da área", posicoes: 1, ordem: 30 });
    const r = v.comoFica([tesArea2], secVilaNova);
    expect(r.modulos.map((x) => x.modulo)).toEqual(["membros", "financeiro", "estrutura"]);
    expect(r.modulos[1]).toMatchObject({ hoje: "a Área 2 inteira", depois: "a Área 2 inteira", muda: false });
    expect(r.regra).toEqual({ ganha: "as fichas e a estrutura só de Vila Nova", fica: "o Financeiro continua da Área 2 inteira",
      naoTraz: "o cargo de secretário não traz o Financeiro", soDe: "o de tesoureiro é só da área" });
    expect(v.comoFica([tesLiberdade], fonte({ mandatoId: 10, escopoId: 9, lugar: "Primavera", cargo: "Tesoureiro" })).modulos)
      .toEqual([{ modulo: "financeiro", nome: "Financeiro", hoje: "só Liberdade", depois: "só Liberdade e Primavera", pelo: "tesoureiro", muda: true }]);
  });
});

describe("os cargos que a pessoa já tem (o aviso: 'O João já tem um cargo: 1º tesoureiro de Liberdade (nº 31)')", () => {
  test("o cargo da congregação com o número; o da área; o da Geral; o acesso sem cargo", () => {
    expect(v.descreverCargo(tesLiberdade)).toEqual({ mandatoId: 1, texto: "1º tesoureiro de Liberdade (nº 31)", acessoDe: "tesoureiro de Liberdade", nivel: "CONGREGACAO",
      semCargo: false });
    expect(v.descreverCargo(pastorArea4)).toMatchObject({ texto: "pastor da Área 4", acessoDe: "pastor da Área 4", nivel: "AREA" });
    expect(v.descreverCargo(fonte({ escopoTipo: "GLOBAL", escopoId: null, lugar: "", numero: null, cargo: "Tesoureiro Geral", posicoes: 1 })))
      .toMatchObject({ texto: "tesoureiro Geral", acessoDe: "tesoureiro Geral", nivel: "GLOBAL" });
    expect(v.descreverCargo(fonte({ escopoId: 7, lugar: "Vila Nova", numero: 7, cargo: "Outras funções com acesso", perfil: "Secretário", semCargo: true, fim: "2027-03-31" })))
      .toMatchObject({ texto: "um acesso sem cargo de secretário em Vila Nova, até 31/03/2027", acessoDe: "secretário em Vila Nova, dado pela Geral", semCargo: true });
  });
});

describe("O meu acesso no sistema (r36-varios, o João: 2 cargos, cada um no nível dele)", () => {
  const congsDaArea = new Map([[4, 7], [2, 12]]);
  test("os cargos, onde vê cada módulo, o que não vê e onde o módulo abre", () => {
    const r = v.meuAcesso([tesLiberdade, pastorArea4], congsDaArea, HOJE);
    expect(r.cargos).toEqual([
      { mandatoId: 2, titulo: "Pastor da Área 4", onde: "as 7 congregações da Área 4", modulos: "Membros e Estrutura", nivel: "AREA", vale: true, falta: null, aPartirDe: null, ate: null },
      { mandatoId: 1, titulo: "1º tesoureiro de Liberdade", onde: "só Liberdade (nº 31)", modulos: "Financeiro", nivel: "CONGREGACAO", vale: true, falta: null, aPartirDe: null, ate: null }
    ]);
    expect(r.modulos).toEqual([
      { modulo: "membros", nome: "Membros", onde: "a Área 4 inteira", pelo: "pelo cargo de pastor de área" },
      { modulo: "financeiro", nome: "Financeiro", onde: "só Liberdade", pelo: "pelo cargo de tesoureiro" },
      { modulo: "estrutura", nome: "Estrutura", onde: "a Área 4 inteira", pelo: "pelo cargo de pastor de área" }
    ]);
    expect(r.naoVe).toEqual(["O Financeiro das outras 6 congregações da Área 4: o cargo de pastor não traz o Financeiro."]);
    expect(r.abre).toEqual(["O Financeiro abre direto em Liberdade; o seletor de congregação não mostra as outras."]);
  });
  test("o termo que falta e os 90 dias: o cargo aparece, mas não conta no que se vê", () => {
    const r = v.meuAcesso([tesLiberdade, { ...pastorArea4, aceito: false }], congsDaArea, HOJE);
    expect(r.cargos[0]).toMatchObject({ titulo: "Pastor da Área 4", vale: false, falta: "termo", aPartirDe: null });
    expect(r.modulos.map((x) => x.modulo)).toEqual(["financeiro"]);
    expect(r.naoVe).toEqual([]);
    expect(r.abre).toEqual([]);
    const novo = v.meuAcesso([{ ...tesLiberdade, admissao: "2026-12-01" }], congsDaArea, HOJE);
    expect(novo.cargos[0]).toMatchObject({ vale: false, falta: "tempo", aPartirDe: "2027-03-01" });
    expect(novo.modulos).toEqual([]);
  });
  test("um cargo só (a congregação): sem 'não vê' e sem a nota do seletor; a área de uma congregação só", () => {
    const r = v.meuAcesso([secVilaNova], congsDaArea, HOJE);
    expect(r.cargos).toHaveLength(1);
    expect(r.naoVe).toEqual([]);
    expect(r.abre).toEqual([]);
    expect(v.meuAcesso([{ ...pastorArea4, escopoId: 9, lugar: "Área 9" }], new Map([[9, 1]]), HOJE).cargos[0].onde).toBe("a congregação da Área 9");
  });
  test("o cargo da Geral (sem termo) vale e vem primeiro; o acesso sem cargo vem por último, com a data", () => {
    const presidente = fonte({ mandatoId: 5, escopoTipo: "GLOBAL", escopoId: null, lugar: "", numero: null, areaId: null, cargo: "Presidente", posicoes: 1, ordem: 10,
      modulos: ["membros", "financeiro", "estrutura"], aceito: false });
    const ana = fonte({ mandatoId: 6, escopoId: 7, lugar: "Vila Nova", numero: 7, areaId: 2, cargo: "Outras funções com acesso", perfil: "Secretário", semCargo: true,
      modulos: ["membros", "estrutura"], fim: "2027-03-31", ordem: 999 });
    const r = v.meuAcesso([ana, tesLiberdade, presidente], congsDaArea, HOJE);
    expect(r.cargos.map((c) => [c.titulo, c.nivel, c.vale])).toEqual([["Presidente", "GLOBAL", true], ["1º tesoureiro de Liberdade", "CONGREGACAO", true],
      ["Sem cargo, perfil de secretário", "SEM_CARGO", true]]);
    expect(r.cargos[0].onde).toBe("a igreja toda");
    expect(r.cargos[2]).toMatchObject({ onde: "só Vila Nova (nº 7)", ate: "2027-03-31" });
    expect(r.modulos.every((x) => x.onde === "a igreja toda" && x.pelo === "pelo cargo de presidente")).toBe(true);
  });
  test("sem cargo nenhum: tudo vazio", () => {
    expect(v.meuAcesso([], congsDaArea, HOJE)).toEqual({ cargos: [], modulos: [], naoVe: [], abre: [] });
  });
  test("o perfil sem módulo: 'nenhum módulo ainda'", () => {
    expect(v.meuAcesso([{ ...tesLiberdade, modulos: [] }], congsDaArea, HOJE).cargos[0].modulos).toBe("nenhum módulo ainda");
  });
});

describe("as linhas do banco viram fontes (um mandato × um módulo por linha)", () => {
  test("junta por mandato, com o lugar, o número, a área e o aceite", () => {
    const linha = (x) => ({ MandatoId: 1, MembroId: 50, EscopoTipo: "CONGREGACAO", EscopoId: 31, Posicao: 1, Inicio: "2027-01-01", Fim: "2027-12-31", Cargo: "Tesoureiro",
      Posicoes: 2, Ordem: 40, Perfil: null, DataAdmissao: "2009-03-01", AceitoEm: new Date("2027-01-05T10:00:00Z"), Modulo: "financeiro", Congregacao: "Liberdade",
      Numero: 31, AreaId: 4, Area: null, ...x });
    const porMembro = v.fontesDasLinhas([linha(), linha({ MandatoId: 2, EscopoTipo: "AREA", EscopoId: 4, Cargo: "Pastor de área", Posicoes: 1, Ordem: 10, Modulo: "membros",
      Congregacao: null, Numero: null, AreaId: null, Area: "Área 4", AceitoEm: null }), linha({ MandatoId: 2, EscopoTipo: "AREA", EscopoId: 4, Cargo: "Pastor de área",
      Posicoes: 1, Ordem: 10, Modulo: "estrutura", Congregacao: null, Numero: null, AreaId: null, Area: "Área 4", AceitoEm: null })]);
    expect(porMembro.get(50)).toEqual([
      { mandatoId: 1, escopoTipo: "CONGREGACAO", escopoId: 31, lugar: "Liberdade", numero: 31, areaId: 4, cargo: "Tesoureiro", posicoes: 2, posicao: 1, ordem: 40,
        perfil: null, semCargo: false, modulos: ["financeiro"], aceito: true, admissao: "2009-03-01", inicio: "2027-01-01", fim: "2027-12-31" },
      { mandatoId: 2, escopoTipo: "AREA", escopoId: 4, lugar: "Área 4", numero: null, areaId: null, cargo: "Pastor de área", posicoes: 1, posicao: 1, ordem: 10,
        perfil: null, semCargo: false, modulos: ["membros", "estrutura"], aceito: false, admissao: "2009-03-01", inicio: "2027-01-01", fim: "2027-12-31" }
    ]);
  });
  test("módulo desconhecido não entra (falha fechada)", () => {
    const m = v.fontesDasLinhas([{ MandatoId: 1, MembroId: 50, EscopoTipo: "CONGREGACAO", EscopoId: 31, Posicao: 1, Cargo: "Tesoureiro", Posicoes: 2, Modulo: "permissoes" }]);
    expect(m.get(50)[0].modulos).toEqual([]);
  });
});
