// FASE 10, módulo 3 (Estrutura), F6e — O CARGO VAGO (r36-vago, aprovado sem observação): o painel do dirigente com o 1º vago ("o cargo do Marcos Vieira
// acabou · Resolver ›" e o "o que fazer" em 2 passos), o termo pendente com o "Lembrar ›", "O 2º passa a 1º", os cargos vagos da área e da Geral (a causa
// só na Geral) e o aviso de quem saiu. As regras puras (shared/estruturaVago.js e shared/estruturaPainel.js); o banco e a rota no e2e-435 e no
// estruturaVagoRota.test.js. Só dados de mentira (os nomes do desenho).
const { montarPainel } = require("../estruturaPainel");
const vago = require("../estruturaVago");
const regras = require("../estrutura");

const CARGOS = {
  CONGREGACAO: [
    { cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 2, nome: "Vice-dirigente", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 3, nome: "Secretário", posicoes: 2, ordem: 30, cobrado: true },
    { cargoId: 4, nome: "Tesoureiro", posicoes: 2, ordem: 40, cobrado: true }
  ],
  AREA: [
    { cargoId: 11, nome: "Pastor de área", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 12, nome: "Secretário da área", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 13, nome: "Tesoureiro da área", posicoes: 1, ordem: 30, cobrado: true }
  ],
  GERAL: [
    { cargoId: 21, nome: "Presidente", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 22, nome: "Secretário Geral", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 23, nome: "Tesoureiro Geral", posicoes: 1, ordem: 30, cobrado: true }
  ]
};
const HOJE = "2027-02-01";
let seq = 0;
const m = (escopoTipo, escopoId, cargoId, posicao, nome, extra = {}) => ({ mandatoId: ++seq, escopoTipo, escopoId, cargoId, posicao, membroId: 1000 + seq, nome,
  cargoMinisterial: null, sexo: "M", inicio: "2027-01-04", fim: "2027-12-31", encerradoEm: null, motivo: null, ...extra });

// Vila Nova (nº 7) como no desenho: em 30/01/2027 o cargo do Marcos Vieira, 1º tesoureiro, acabou pela disciplina; a Sueli Rocha é a 2ª tesoureira; o Paulo
// Mendes, 2º secretário, ainda não aceitou o termo; os cultos conferidos em 14/05/2026
const VN = { id: 2, nome: "Vila Nova", numero: 7, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-05-14" };
const LOCAL_VN = [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }];
function mandatosVN() {
  return [
    m("CONGREGACAO", 2, 1, 1, "Abel Nogueira", { cargoMinisterial: "PASTOR" }),
    m("CONGREGACAO", 2, 2, 1, "Ivan Castro", { cargoMinisterial: "PRESBITERO" }),
    m("CONGREGACAO", 2, 3, 1, "Débora Lima", { sexo: "F" }),
    m("CONGREGACAO", 2, 3, 2, "Paulo Mendes", { termoPendente: true }),
    m("CONGREGACAO", 2, 4, 1, "Marcos Vieira", { encerradoEm: "2027-01-30", motivo: "DISCIPLINA" }),
    m("CONGREGACAO", 2, 4, 2, "Sueli Rocha", { sexo: "F", inicio: "2027-01-05" })
  ];
}
// depois do "Confirmar": o mandato de 2ª fecha com SUBIU e o de 1ª nasce hoje, com o termo novo pendente
function depoisDeSubir(ms) {
  const sueli = ms.find((x) => x.nome === "Sueli Rocha");
  return ms.map((x) => (x === sueli ? { ...x, encerradoEm: HOJE, motivo: "SUBIU" } : x))
    .concat([m("CONGREGACAO", 2, 4, 1, "Sueli Rocha", { sexo: "F", membroId: sueli.membroId, inicio: HOJE, termoPendente: true, subiuDe: sueli.mandatoId })]);
}

describe("#242: o cargo da Geral que espera a confirmação, no painel da Geral", () => {
  const presidente = m("GLOBAL", null, 21, 1, "Samuel Araújo", { cargoMinisterial: "PASTOR", membroId: 900 });
  const avisoDe = (permissoes, quemVe) => montarPainel({ nivel: "geral", hoje: HOJE, concessoes: [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes }], cargos: CARGOS, mandatos: [presidente],
    congregacoes: [], areas: [], paraConfirmar: [presidente], quemVe }).precisa.find((a) => a.chave === `confirmar:${presidente.mandatoId}`);
  test("quem dá os acessos tem o \"Confirmar ›\"; quem só tem a Estrutura e a própria pessoa só veem o aviso", () => {
    expect(avisoDe(["estrutura", "permissoes"], 1)).toEqual({ chave: `confirmar:${presidente.mandatoId}`, icone: "chave", tom: "verm", titulo: "Presidente: Pr. Samuel Araújo", sub: "espera a confirmação de quem dá os acessos",
      meu: true, acao: { rotulo: "Confirmar", tela: "confirmar", mandatoId: presidente.mandatoId }, etiqueta: null, depois: "até confirmar, o cargo não dá o acesso nem a cadeira", tirar: presidente.mandatoId });
    for (const a of [avisoDe(["estrutura"], 1), avisoDe(["estrutura", "permissoes"], 900)]) { expect(a).toMatchObject({ meu: false, acao: null }); expect(a.tirar).toBeUndefined(); }
  });
});

describe("#255: os cargos vagos com quem já começa depois", () => {
  test("não contam em \"para resolver\", e a linha diz que falta só até lá; os outros seguem como eram", () => {
    const linha = (cargoId, rotulo, extra) => ({ cargoId, posicao: 1, rotulo, cobrado: true, vago: true, vagoDesde: null, quemSaiu: null, podePreencher: true, ...extra });
    const r = vago.listaDeVagos({ comCausa: true, hoje: "2026-12-30", alvoDe: () => ({}), lugares: [{ tipo: "GLOBAL", id: null, nome: "a Geral", numero: null, temArea: false, cargos: CARGOS.GERAL, mandatos: [],
      diretoria: { linhas: [linha(21, "Presidente", { proximo: { nome: "Pr. Samuel", inicio: "2027-01-01", texto: "Pr. Samuel começa em 01/01/2027" } }), linha(22, "Secretário Geral")] } }] });
    expect(r.numeros).toMatchObject({ vagos: 2, daGeral: 1, seus: 1 });
    expect(r.linhas.map((l) => [l.cargo, l.oQueFalta, l.oQueFaltaGeral, l.depois])).toEqual([["Presidente", "pôr alguém até lá", "pôr alguém até lá", "Pr. Samuel começa em 01/01/2027"], ["Secretário Geral", "a Geral põe outro", "a Geral põe outro", undefined]]);
  });
});

describe("o painel do dirigente com o 1º vago (r36-vago, local)", () => {
  const ms = mandatosVN();
  const p = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms, congregacoes: [VN], areas: [] });

  test("os números: 1 cargo vago, 1 termo pendente, 1 dado para conferir e \"5 de 6 cargos com gente\"", () => {
    expect(p.numeros).toMatchObject({ vagos: 1, termos: 1, paraConferir: 1, comGente: { feitos: 5, total: 6 } });
  });

  test("Precisa de você: o vago (o cargo acabou, sem a causa), o termo com o Lembrar e os cultos", () => {
    expect(p.precisa.map((x) => x.titulo)).toEqual(["1º tesoureiro vago", "O termo do 2º secretário", "Cultos e pontos de culto"]);
    const [v, termo] = p.precisa;
    expect(v).toMatchObject({ icone: "maleta", tom: "verm", sub: "desde 30/01 · o cargo do Marcos Vieira acabou", meu: true,
      acao: { rotulo: "Resolver", tela: "resolver", chave: "vago:C:2:4:1" } });
    expect(JSON.stringify(p)).not.toMatch(/disciplin/i);   // a causa, só a Geral vê
    const paulo = ms.find((x) => x.nome === "Paulo Mendes");
    expect(termo).toEqual({ chave: `termo:${paulo.mandatoId}`, icone: "doc", tom: "ouro", titulo: "O termo do 2º secretário", sub: "o Paulo Mendes ainda não aceitou",
      meu: true, acao: { rotulo: "Lembrar", tela: "lembrar", mandatoId: paulo.mandatoId }, etiqueta: null });
  });

  test("\"1º tesoureiro vago: o que fazer\": a Sueli passa a 1ª (o passo 1, com o Passar a 1ª) e depois o novo 2º; a nota", () => {
    const sueli = ms.find((x) => x.nome === "Sueli Rocha");
    expect(p.resolver).toEqual([{
      chave: "vago:C:2:4:1", titulo: "1º tesoureiro vago: o que fazer", desde: "desde 30/01",
      passos: [
        { titulo: "A 2ª tesoureira, Sueli Rocha, passa a 1ª", sub: "com a sua confirmação; ela assina o termo de posse de 1ª tesoureira",
          subCurto: "com a sua confirmação e o termo de posse", acao: { rotulo: "Passar a 1ª", tela: "subir", mandatoId: sueli.mandatoId } },
        { titulo: "Escolher o novo 2º tesoureiro", sub: "depois do passo 1 · só membro com 90 dias ou mais", depois: true }
      ],
      nota: "Enquanto isso, o Financeiro de Vila Nova não para: a Sueli continua lançando, porque o 1º e o 2º têm o mesmo perfil. Quem saiu não recebe o cargo de volta.",
      notaCurta: "Enquanto isso, a Sueli continua lançando: o 1º e o 2º têm o mesmo perfil.",
      botao: "Passar a Sueli a 1ª"
    }]);
  });

  test("o secretário que sobe é \"o 2º secretário\" e continua no cadastro", () => {
    const ms2 = mandatosVN().map((x) => (x.nome === "Débora Lima" ? { ...x, encerradoEm: "2027-01-28", motivo: "CANDIDATURA" } : x));
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms2, congregacoes: [VN], areas: [] });
    const r = q.resolver.find((x) => x.chave === "vago:C:2:3:1");
    expect(r.passos[0].titulo).toBe("O 2º secretário, Paulo Mendes, passa a 1º");
    expect(r.passos[0].acao.rotulo).toBe("Passar a 1º");
    expect(r.botao).toBe("Passar o Paulo a 1º");
    expect(r.notaCurta).toBe("Enquanto isso, o Paulo continua no cadastro: o 1º e o 2º têm o mesmo perfil.");
    expect(q.precisa.find((x) => x.titulo === "1º secretário vago").sub).toBe("desde 28/01 · o cargo da Débora Lima acabou");
  });

  test("quem não põe o cargo (a área vendo a congregação no nível local não existe; aqui, o tesoureiro): o vago sem o Resolver e sem o cartão", () => {
    const tesoureiro = [{ nivel: "AREA", escopoCongregacoes: ["Vila Nova"] }];
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: tesoureiro, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [VN], areas: [] });
    expect(q.precisa.find((x) => x.titulo === "1º tesoureiro vago")).toMatchObject({ meu: false, acao: null });
    expect(q.resolver).toEqual([]);
  });

  test("depois do Confirmar: \"2º tesoureiro vago: escolher quem\" (a Sueli subiu a 1ª), com o Escolher; o termo novo dela pendente; nada para resolver", () => {
    const ms2 = depoisDeSubir(mandatosVN());
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms2, congregacoes: [VN], areas: [] });
    expect(q.precisa.map((x) => x.titulo)).toEqual(["2º tesoureiro vago: escolher quem", "O termo do 2º secretário", "O termo do 1º tesoureiro", "Cultos e pontos de culto"]);
    expect(q.precisa[0]).toMatchObject({ sub: "desde 01/02 · a Sueli subiu a 1ª", meu: true,
      acao: { rotulo: "Escolher", tela: "preencher", alvo: { cargoId: 4, posicao: 2, lugarTipo: "CONGREGACAO", lugarId: 2, rotulo: "2º tesoureiro", lugarNome: "Vila Nova",
        vagoDesde: "2027-02-01", subiu: "a Sueli" } } });
    expect(q.precisa[2].sub).toBe("a Sueli Rocha ainda não aceitou");
    expect(q.resolver).toEqual([]);
    expect(q.numeros).toMatchObject({ vagos: 1, termos: 2, comGente: { feitos: 5, total: 6 } });
  });

  test("o 2º saído por causa (sem ninguém subir): o Escolher, e o vago de antes deste ano com o ano", () => {
    const ms2 = mandatosVN().map((x) => (x.nome === "Paulo Mendes" ? { ...x, termoPendente: false, encerradoEm: "2027-01-15", motivo: "DISCIPLINA" } : x));
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms2, congregacoes: [VN], areas: [] });
    expect(q.precisa.find((x) => x.titulo === "2º secretário vago")).toMatchObject({ sub: "desde 15/01 · o cargo do Paulo Mendes acabou", acao: { rotulo: "Escolher", tela: "preencher" } });
  });

  test("em dezembro, os números continuam os da r32 (vencem em 31/12); comGente vem igual (a tela escolhe)", () => {
    const dez = montarPainel({ nivel: "local", hoje: "2027-12-02", concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [VN], areas: [] });
    expect(dez.numeros.vencem).toBe(5);
    expect(dez.numeros.comGente).toEqual({ feitos: 5, total: 6 });
  });
});

// a Área 2 do desenho (r36-area e r36-geral): Vila Nova (a Sueli já subiu: o 2º tesoureiro vago), Monte Sião (sem dirigente desde 02/11/2026, pela
// candidatura; o 2º secretário vago desde 15/01, pela disciplina), Bela Vista (o vice saiu pela carta em 20/01), Betel (a 1ª tesoureira saiu pela carta em
// 28/01, o 2º no cargo); a diretoria da área com o tesoureiro vago (12/01, a candidatura); a Área 6 sem pastor desde 10/01 (outra saída do rol)
const MS = { id: 3, nome: "Monte Sião", numero: 12, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-12-01" };
const BV = { id: 4, nome: "Bela Vista", numero: 15, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-12-01" };
const BT = { id: 7, nome: "Betel", numero: 27, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-12-01" };
const VN2 = { ...VN, conferidoEm: "2026-12-01" };
const cheia = (id, menos = []) => [
  [1, 1, "Dirigente " + id], [2, 1, "Vice " + id], [3, 1, "Sec1 " + id], [3, 2, "Sec2 " + id], [4, 1, "Tes1 " + id], [4, 2, "Tes2 " + id]
].filter(([c, pos]) => !menos.some(([mc, mp]) => mc === c && mp === pos)).map(([c, pos, nome]) => m("CONGREGACAO", id, c, pos, nome));
function mandatosArea() {
  return [
    ...depoisDeSubir(mandatosVN()).map((x) => ({ ...x, termoPendente: false })),
    ...cheia(3, [[1, 1], [3, 2]]),
    m("CONGREGACAO", 3, 1, 1, "Jairo Matos", { cargoMinisterial: "EVANGELISTA", inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: "2026-11-02", motivo: "CANDIDATURA" }),
    m("CONGREGACAO", 3, 3, 2, "Rute Campos", { sexo: "F", encerradoEm: "2027-01-15", motivo: "DISCIPLINA" }),
    ...cheia(4, [[2, 1]]),
    m("CONGREGACAO", 4, 2, 1, "Davi Lopes", { cargoMinisterial: "PRESBITERO", encerradoEm: "2027-01-20", motivo: "CARTA_MUDANCA" }),
    ...cheia(7, [[4, 1]]),
    m("CONGREGACAO", 7, 4, 1, "Ana Lúcia Prado", { sexo: "F", encerradoEm: "2027-01-28", motivo: "CARTA_MUDANCA" }),
    m("AREA", 5, 11, 1, "Davi Teixeira", { cargoMinisterial: "PASTOR" }),
    m("AREA", 5, 12, 1, "Lia Moura", { sexo: "F" }),
    m("AREA", 5, 13, 1, "Otávio Lima", { encerradoEm: "2027-01-12", motivo: "CANDIDATURA" }),
    m("AREA", 6, 12, 1, "Sec 6"), m("AREA", 6, 13, 1, "Tes 6"),
    m("AREA", 6, 11, 1, "Ciro Nunes", { cargoMinisterial: "PASTOR", encerradoEm: "2027-01-10", motivo: "SAIDA_DO_ROL" }),
    m("GLOBAL", null, 21, 1, "Presidente X"), m("GLOBAL", null, 22, 1, "Secretária Y", { sexo: "F" }), m("GLOBAL", null, 23, 1, "Tesoureiro Z")
  ];
}
const AREA2 = [{ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião", "Bela Vista", "Betel"] }];
const GERAL = [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }];

// os lugares de quem vê, como o shared/estruturaVagoDb.js monta (a diretoria com o "Preencher ›" de quem vê)
function lugares(concessoes, comAreas, comGeral) {
  const ms = mandatosArea();
  const doLugar = (tipo, id) => ms.filter((x) => x.escopoTipo === tipo && (x.escopoId ?? null) === (id ?? null));
  const congs = [VN2, MS, BV, BT].map((c) => ({ tipo: "CONGREGACAO", id: c.id, nome: c.nome, numero: c.numero, areaNome: c.areaNome, temArea: true,
    cargos: CARGOS.CONGREGACAO, mandatos: doLugar("CONGREGACAO", c.id),
    diretoria: regras.marcarQuemPreenche(regras.montarDiretoria(CARGOS.CONGREGACAO, doLugar("CONGREGACAO", c.id), HOJE), CARGOS.CONGREGACAO, concessoes, "CONGREGACAO", [c.nome]) }));
  const areas = comAreas.map((a) => ({ tipo: "AREA", id: a.id, nome: a.nome, numero: null, temArea: true, cargos: CARGOS.AREA, mandatos: doLugar("AREA", a.id),
    diretoria: regras.marcarQuemPreenche(regras.montarDiretoria(CARGOS.AREA, doLugar("AREA", a.id), HOJE), CARGOS.AREA, concessoes, "AREA", a.congs) }));
  const geral = comGeral ? [{ tipo: "GLOBAL", id: null, nome: "a Geral", numero: null, temArea: false, cargos: CARGOS.GERAL, mandatos: doLugar("GLOBAL", null),
    diretoria: regras.marcarQuemPreenche(regras.montarDiretoria(CARGOS.GERAL, doLugar("GLOBAL", null), HOJE), CARGOS.GERAL, concessoes, "GERAL", []) }] : [];
  return [...congs, ...areas, ...geral];
}
const alvoDe = (l, lug) => ({ cargoId: l.cargoId, posicao: l.posicao, lugarTipo: lug.tipo, lugarId: lug.id, rotulo: l.rotulo, lugarNome: lug.nome, vagoDesde: l.vagoDesde ?? null });

describe("os cargos vagos da Área 2 (r36-area): o pastor de área", () => {
  const AREAS = [{ id: 5, nome: "Área 2", congs: ["Vila Nova", "Monte Sião", "Bela Vista", "Betel"] }];
  const r = vago.listaDeVagos({ lugares: lugares(AREA2, AREAS, false), comCausa: false, hoje: HOJE, alvoDe });

  test("as linhas: a diretoria da área primeiro, depois pelo número da congregação e a ordem do cargo; o que falta e quem resolve", () => {
    expect(r.linhas.map((x) => [x.congregacao, x.cargo, x.desde, x.oQueFalta, x.quemResolve])).toEqual([
      ["Área 2", "Tesoureiro da área", "2027-01-12", "pôr outro (não tem 2º)", "você"],
      ["7 · Vila Nova", "2º tesoureiro", "2027-02-01", "escolher o novo 2º", "o dirigente ou a Geral"],
      ["12 · Monte Sião", "Dirigente", "2026-11-02", "pôr o dirigente", "você"],
      ["12 · Monte Sião", "2º secretário", "2027-01-15", "escolher o novo 2º", "você"],
      ["15 · Bela Vista", "Vice-dirigente", "2027-01-20", "pôr outro (não tem 2º)", "o dirigente ou a Geral"],
      ["27 · Betel", "1º tesoureiro", "2027-01-28", "o 2º subir a 1º", "o dirigente ou a Geral"]
    ]);
  });

  // Monte Sião está sem dirigente: o 2º secretário, quem põe é o pastor de área (a pergunta 14, decisão dele de 09/12/2026)
  test("os números: 6 vagos, 1 sem dirigente, 1 esperando o 2º subir, 3 seus para resolver (o 2º secretário de Monte Sião, sem dirigente)", () => {
    expect(r.numeros).toMatchObject({ vagos: 6, semDirigente: 1, esperandoSubir: 1, seus: 3 });
  });

  test("a área nunca vê a causa nem quem saiu", () => {
    for (const l of r.linhas) { expect(l.causa).toBeUndefined(); expect(l.quemSaiu).toBeUndefined(); }
    expect(JSON.stringify(r)).not.toMatch(/disciplin|candidatura|carta/i);
  });

  test("tocar: o que é seu abre o pôr no cargo; o que é do dirigente abre a ficha da congregação", () => {
    expect(r.linhas[2].acao).toEqual({ tela: "preencher", alvo: { cargoId: 1, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 3, rotulo: "Dirigente", lugarNome: "Monte Sião", vagoDesde: "2026-11-02" } });
    expect(r.linhas[5].acao).toEqual({ tela: "ficha", congregacaoId: 7 });
    expect(r.linhas[3].acao).toMatchObject({ tela: "preencher", alvo: { cargoId: 3, posicao: 2, lugarId: 3 } });
  });
});

describe("os cargos vagos da igreja toda (r36-geral): a Geral vê a causa", () => {
  const AREAS = [{ id: 5, nome: "Área 2", congs: ["Vila Nova", "Monte Sião", "Bela Vista", "Betel"] }, { id: 6, nome: "Área 6", congs: [] }];
  const r = vago.listaDeVagos({ lugares: lugares(GERAL, AREAS, true), comCausa: true, hoje: HOJE, alvoDe });
  const ver = (x) => [x.quemSaiu, x.cargoGeral, x.onde, x.causa && x.causa.texto, x.desdeGeral, x.oQueFaltaGeral];

  test("o mais novo primeiro; a fila do 2º que subiu fica no 1º que saiu (o Marcos, a disciplina, falta o novo 2º)", () => {
    expect(r.linhas.map(ver)).toEqual([
      ["Marcos Vieira", "1º tesoureiro", "Vila Nova · Área 2", "Disciplina", "2027-01-30", "falta o novo 2º"],
      ["Ana Lúcia Prado", "1º tesoureiro", "Betel · Área 2", "Carta de mudança", "2027-01-28", "o 2º subir a 1º"],
      ["Pb. Davi Lopes", "vice-dirigente", "Bela Vista · Área 2", "Carta de mudança", "2027-01-20", "pôr outro"],
      ["Rute Campos", "2º secretário", "Monte Sião · Área 2", "Disciplina", "2027-01-15", "escolher o novo 2º"],
      ["Otávio Lima", "tesoureiro da área", "Área 2", "Candidatura", "2027-01-12", "pôr outro"],
      ["Pr. Ciro Nunes", "pastor de área", "Área 6", "Saída do rol", "2027-01-10", "a Geral põe outro"],
      ["Ev. Jairo Matos", "dirigente", "Monte Sião · Área 2", "Candidatura", "2026-11-02", "pôr o dirigente"]
    ]);
    expect(r.linhas[0].causa).toEqual({ chave: "disciplina", texto: "Disciplina", curto: "Disciplina", tom: "verm" });
    expect(r.linhas[1].causa).toMatchObject({ chave: "carta", curto: "Carta", tom: "azul" });
    expect(r.linhas[4].causa).toMatchObject({ chave: "candidatura", tom: "roxo" });
  });

  test("os números: 7 vagos, 1 sem dirigente, 1 esperando o 2º subir, 1 é da Geral (o pastor da Área 6)", () => {
    expect(r.numeros).toMatchObject({ vagos: 7, semDirigente: 1, esperandoSubir: 1, daGeral: 1 });
  });

  test("quem resolve: a Geral resolve todos (#216)", () => {
    expect(r.linhas.map((x) => [x.quemResolve, x.voce])).toEqual(r.linhas.map(() => ["você", true]));
  });
  test("quem resolve, para quem só vê: a diretoria da congregação sem dirigente é do pastor de área (Monte Sião); com dirigente, do dirigente; ou a Geral", () => {
    const so = vago.listaDeVagos({ lugares: lugares([], AREAS, true), comCausa: false, hoje: HOJE, alvoDe }).linhas;
    expect(so.find((x) => x.cargo === "2º secretário" && x.lugarId === 3).quemResolve).toBe("o pastor de área ou a Geral");
    expect(so.find((x) => x.cargo === "1º tesoureiro" && x.lugarId === 7).quemResolve).toBe("o dirigente ou a Geral");
    expect(so.find((x) => x.cargo === "Tesoureiro da área").quemResolve).toBe("o pastor de área ou a Geral");
    expect(so.find((x) => x.cargo === "Pastor de área").quemResolve).toBe("a Geral");
  });
  test("tocar: a Geral põe qualquer cargo; o 1º vago com o 2º no cargo abre o \"O 2º passa a 1º\" (#216)", () => {
    expect(r.linhas.find((x) => x.cargo === "Pastor de área").acao).toMatchObject({ tela: "preencher" });
    expect(r.linhas.find((x) => x.cargo === "Dirigente").acao).toMatchObject({ tela: "preencher" });
    expect(r.linhas.find((x) => x.cargo === "1º tesoureiro" && x.lugarId === 7).acao).toMatchObject({ tela: "subir" });
    expect(r.linhas.find((x) => x.cargo === "Vice-dirigente").acao).toMatchObject({ tela: "preencher", alvo: { lugarTipo: "CONGREGACAO", lugarId: 4 } });
    expect(r.linhas.find((x) => x.cargo === "Tesoureiro da área").acao).toMatchObject({ tela: "preencher", alvo: { lugarTipo: "AREA", lugarId: 5 } });
  });
});

describe("O 2º passa a 1º (r36-subir): a tela", () => {
  const t = vago.telaDoSubir({ sobe: { mandatoId: 9, nome: "Sueli Rocha", cargoMinisterial: null, sexo: "F", admissao: "2011-03-02", inicio: "2027-01-05", fim: "2027-12-31" },
    cargo: { nome: "Tesoureiro", posicoes: 2 }, lugar: { tipo: "CONGREGACAO", nome: "Vila Nova" }, acabouEm: "2027-01-30", quemDa: "Pr. Abel Nogueira", comTermo: true, hoje: HOJE });

  test("o título, a sub, quem sobe e a confirmação", () => {
    expect(t.titulo).toBe("O 2º passa a 1º: tesoureiro de Vila Nova");
    expect(t.sub).toBe("o cargo do 1º acabou em 30/01 · quem confirma é o dirigente ou a Geral");
    expect(t.sobe).toEqual({ mandatoId: 9, nome: "Sueli Rocha", sub: "membro desde 2011 · 2ª tesoureira desde 05/01" });
    expect([t.de, t.para, t.ate]).toEqual(["2º tesoureiro", "1º tesoureiro", "2027-12-31"]);
    expect(t.confirmo).toBe("Confirmo que a Sueli Rocha passa a 1ª tesoureira de Vila Nova a partir de hoje, 01/02/2027.");
  });

  test("o termo de posse de 1º (as 4 assinaturas) e o que vai acontecer, sem o PIN", () => {
    expect(t.termo.titulo).toBe("O termo de posse · 1º tesoureiro");
    expect(t.termo.assinaturas.map((x) => [x.quem, x.situacao])).toEqual([["Sueli Rocha, quem toma posse", "a assinar"], ["Pr. Abel Nogueira, quem deu a posse", "assina agora"],
      ["O Presidente", "em lote"], ["O Secretário Geral", "em lote"]]);
    expect(t.vai.map((x) => x.forte + x.texto)).toEqual([
      "O acesso dela não muda: o 1º e o 2º têm o mesmo perfil. Ela continua lançando, sem parar.",
      "Ela recebe o termo de posse de 1ª tesoureira, para aceitar com a senha.",
      "O cargo de 2º tesoureiro fica vago. O próximo passo é escolher quem."
    ]);
    expect(JSON.stringify(t)).not.toMatch(/PIN/);
    expect(t.nota).toBe("Confirmado, o painel troca o aviso: “2º tesoureiro vago: escolher quem”.");
  });
});

describe("quem saiu do cargo (r36-saiu): o aviso na Minha vida", () => {
  const base = { cargo: "Tesoureiro", posicoes: 2, posicao: 1, escopoTipo: "CONGREGACAO", lugar: "Vila Nova", encerradoEm: "2027-01-30", motivo: "DISCIPLINA", modulos: ["financeiro"] };
  test("a disciplina: o aviso, o menu e os fatos", () => {
    expect(vago.cargoQueAcabou(base, HOJE)).toEqual({
      aviso: { forte: "O seu cargo de 1º tesoureiro de Vila Nova acabou", texto: " em 30/01/2027, com a decisão do processo disciplinar. O Financeiro de Vila Nova saiu do seu menu." },
      fatos: [["Cargo", "1º tesoureiro de Vila Nova"], ["Acabou em", "30/01/2027"], ["Por quê", "a decisão do processo disciplinar"],
        ["Depois", "o cargo não volta quando a disciplina terminar"]]
    });
  });
  test("a candidatura, com dois módulos; depois de 30 dias, a carta, o fim do ano e o engano não avisam", () => {
    const c = vago.cargoQueAcabou({ ...base, motivo: "CANDIDATURA", modulos: ["membros", "estrutura"], cargo: "Secretário da área", posicoes: 1, escopoTipo: "AREA", lugar: "Área 2" }, HOJE);
    expect(c.aviso.texto).toBe(" em 30/01/2027, com a licença por candidatura. Os Membros e a Estrutura da Área 2 saíram do seu menu.");
    expect(c.aviso.forte).toBe("O seu cargo de secretário da Área 2 acabou");
    expect(vago.cargoQueAcabou(base, "2027-03-02")).toBeNull();
    for (const motivo of ["CARTA_MUDANCA", "VENCIDO", "ERRO", "SUBIU", "TIRADO"]) expect(vago.cargoQueAcabou({ ...base, motivo }, HOJE)).toBeNull();
  });
});
