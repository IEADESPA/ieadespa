// O PDF da carta de mudança nova (shared/cartaMudancaPdf.js): os textos de shared/cartaMudanca.js desenhados numa página A4 só (o desenho da r31: a carta
// cabe numa folha, com o rodapé do QR no pé). Aqui se confere o que dá para conferir sem olhar: é PDF, é UMA página mesmo com a carta cheia, e leva os
// metadados (título e idioma). O desenho em si se confere pela foto (os pares aprovado × construído).
const { textosDaCarta } = require("../cartaMudanca");
const { desenharCarta } = require("../cartaMudancaPdf");

const CARLOS = {
  v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2", emitidaEm: "2026-11-25",
  pessoa: { nome: "Carlos Moreira", matricula: 2317, sexo: "M", menor: false }, tratamento: "o irmão",
  situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" }, congregacao: "Vila Nova", area: "Área 2", destino: "Marabá - PA",
  historico: {
    chegada: { data: "2009-03-12", forma: "BATISMO", congregacao: "Vila Nova" }, batismoAguas: { data: "2009-03-12", local: "Congregação Vila Nova" },
    batismoEspirito: { data: "2010-09-20", aproximada: false }, consagracoes: [], cargos: [], estadoCivil: "CASADO", saida: { dia: "2026-11-25" }
  },
  curto: { funcao: { nome: "Diácono", data: "2017-12-10" }, cargos: [{ nome: "Tesoureiro de Vila Nova", grau: 1, inicio: "2021-01-05", fim: "2026-11-25" }] },
  junto: { filhos: [{ nome: "Beatriz Moreira", matricula: 30641, sexo: "F" }, { nome: "Lucas Moreira", matricula: 30640, sexo: "M" }] }, pedido: { como: "PROPRIO" },
  assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } }
};
const ENDERECO = { url: (p, s) => `https://app.exemplo.org/carta.html?p=${p}&s=${s}`, curto: "app.exemplo.org/carta" };
const SELO = "0123456789abcdef0123456789abcdef";
const paginas = (buffer) => (buffer.toString("latin1").match(/\/Type \/Page\b/g) || []).length;

describe("o PDF da carta de mudança", () => {
  test("é um PDF de uma página", async () => {
    const pdf = await desenharCarta(textosDaCarta(CARLOS, { selo: SELO, endereco: ENDERECO }));
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(paginas(pdf)).toBe(1);
  });
  test("a carta cheia (o maior grau com vários cargos, nomes compridos e a situação longa) continua numa página só", async () => {
    const cheia = {
      ...CARLOS, pessoa: { ...CARLOS.pessoa, nome: "Carlos Eduardo Moreira dos Santos Albuquerque Filho" },
      situacao: { codigo: "OBSERVACAO", membro: true, texto: "em Observação (em disciplina por 1 ano e 6 meses, até 25/05/2027)" },
      curto: { funcao: { nome: "Presbítero", data: "2019-06-02" }, cargos: Array.from({ length: 6 }, (_, i) => ({
        nome: `Coordenador do departamento de número ${i + 1} da Congregação Vila Nova e das extensões`, grau: 2, inicio: "2020-02-01" })) },
      junto: { filhos: Array.from({ length: 5 }, (_, i) => ({ nome: `Filho Comprido de Nome Número ${i + 1} Moreira`, matricula: 30640 + i, sexo: "M" })) }
    };
    const pdf = await desenharCarta(textosDaCarta(cheia, { selo: SELO, endereco: ENDERECO }));
    expect(paginas(pdf)).toBe(1);
  });
  test("a carta de quem está em arrolamento (sem caixa marcada, com a frase) e sem assinaturas cadastradas sai sem erro", async () => {
    const arrolamento = { ...CARLOS, situacao: { codigo: "ARROLAMENTO", membro: null, texto: null, frase: "Cadastro em atualização." },
      historico: { chegada: null, batismoAguas: null, batismoEspirito: null, estadoCivil: null, saida: { dia: "2026-11-25" } }, curto: { funcao: null, cargos: [] },
      junto: null, assinaturas: { pastor: { nome: null, rotulo: "pastor da congregação" }, secretaria: { nome: null, rotulo: "secretaria" } } };
    const pdf = await desenharCarta(textosDaCarta(arrolamento, { selo: SELO, endereco: ENDERECO }));
    expect(paginas(pdf)).toBe(1);
  });
  test("os metadados: o título da carta e o português", async () => {
    const pdf = (await desenharCarta(textosDaCarta(CARLOS, { selo: SELO, endereco: ENDERECO }))).toString("latin1");
    expect(pdf).toMatch(/\/Lang \(pt-BR\)/);
    expect(pdf).toMatch(/\/Author \d+ 0 R/);
    expect(pdf).toMatch(/\(IEADESPA\)/);
  });
});
