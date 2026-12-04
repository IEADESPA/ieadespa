// FASE 10, módulo 3 (Estrutura), F9 — as regras puras do mapa (r33-mapa, aprovado em 25/11): a contagem por bairro usa o bairro da FICHA (a lista fixa de
// Parauapebas que a Geral cuida); os escritos à mão antes da lista ficam fora da contagem até a Geral passar para a lista ("parece Vila Nova"); o ponto de
// cada membro (só a congregação vê) começa no meio do bairro e a secretaria arrasta até a casa; se o endereço muda, o ponto arrastado deixa de valer.
const M = require("../estruturaMapa");

const BAIRROS = [
  { bairroId: 1, nome: "Vila Nova" }, { bairroId: 2, nome: "Cidade Jardim" }, { bairroId: 3, nome: "Jardim Ipê" }, { bairroId: 4, nome: "Novo Horizonte" },
  { bairroId: 5, nome: "Vila Rica" }, { bairroId: 6, nome: "Chácaras do Rio" }
];

describe("o nome do bairro escrito à mão", () => {
  test("as abreviações, os acentos, a pontuação e as maiúsculas não importam", () => {
    expect(M.normalizarNome("V. Nova")).toBe("vila nova");
    expect(M.normalizarNome("VL  Nova")).toBe("vila nova");
    expect(M.normalizarNome("Cid. Jardim")).toBe("cidade jardim");
    expect(M.normalizarNome("Jd. Ipê")).toBe("jardim ipe");
    expect(M.normalizarNome("Chacaras do rio")).toBe("chacaras do rio");
    expect(M.normalizarNome("  Novo   Horizonte ")).toBe("novo horizonte");
  });
  test("parece um bairro da lista: o igual depois de arrumar, ou um erro pequeno de digitação; o que não parece, nenhum", () => {
    expect(M.sugerirBairro("vila nova", BAIRROS)).toEqual({ bairroId: 1, nome: "Vila Nova" });
    expect(M.sugerirBairro("V. Nova", BAIRROS)).toEqual({ bairroId: 1, nome: "Vila Nova" });
    expect(M.sugerirBairro("Cid. Jardim", BAIRROS)).toEqual({ bairroId: 2, nome: "Cidade Jardim" });
    expect(M.sugerirBairro("Jd. Ipê", BAIRROS)).toEqual({ bairroId: 3, nome: "Jardim Ipê" });
    expect(M.sugerirBairro("Novo Horizone", BAIRROS)).toEqual({ bairroId: 4, nome: "Novo Horizonte" });
    expect(M.sugerirBairro("Jardim dos Ipês", BAIRROS)).toBeNull();
    expect(M.sugerirBairro("Vila", BAIRROS)).toBeNull();
    expect(M.sugerirBairro("", BAIRROS)).toBeNull();
  });
  test("os escritos à mão juntos pelo bairro que parecem (r33: “V. Nova”, “vila nova”, “VL Nova” · 183 fichas · parece Vila Nova), os maiores primeiro", () => {
    const fila = [{ texto: "V. Nova", fichas: 100 }, { texto: "vila nova", fichas: 50 }, { texto: "Cid. Jardim", fichas: 61 }, { texto: "VL Nova", fichas: 33 }, { texto: "Bairro X", fichas: 2 }];
    expect(M.agruparEscritos(fila, BAIRROS)).toEqual([
      { textos: ["V. Nova", "vila nova", "VL Nova"], fichas: 183, parece: { bairroId: 1, nome: "Vila Nova" } },
      { textos: ["Cid. Jardim"], fichas: 61, parece: { bairroId: 2, nome: "Cidade Jardim" } },
      { textos: ["Bairro X"], fichas: 2, parece: null }
    ]);
  });
});

describe("o ponto de cada membro no mapa da congregação", () => {
  const casa = { lat: -6.07, lng: -49.9 };
  test("a casa é a rua e o número (o nome do bairro mudar ou o bairro repetido juntar não muda a casa); sem as linhas, a linha única", () => {
    expect(M.chaveDaCasa({ logradouro: " Rua  Dez ", numero: "233", endereco: "Rua Dez, 233 — V. Nova" })).toBe("rua dez|233");
    expect(M.chaveDaCasa({ logradouro: "Rua Dez", numero: "233", endereco: "Rua Dez, 233 — Vila Nova" })).toBe("rua dez|233");
    expect(M.chaveDaCasa({ logradouro: null, numero: null, endereco: "Rua Dez, 233 — Vila Nova" })).toBe("linha|rua dez, 233 — vila nova");
    expect(M.chaveDaCasa({})).toBe("");
  });
  test("o arrastado até a casa vale enquanto a casa é a mesma; mudou a casa, volta ao meio do bairro", () => {
    const base = { logradouro: "Rua Dez", numero: "233", bairroId: 1, bairroLat: -6.06, bairroLng: -49.89, pontoLat: casa.lat, pontoLng: casa.lng, pontoEndereco: "rua dez|233" };
    expect(M.pontoDoMembro(base)).toEqual({ lat: casa.lat, lng: casa.lng, origem: "CASA" });
    expect(M.pontoDoMembro({ ...base, endereco: "Rua Dez, 233 — Vila Nova (o nome novo)" })).toEqual({ lat: casa.lat, lng: casa.lng, origem: "CASA" });
    expect(M.pontoDoMembro({ ...base, numero: "10" })).toEqual({ lat: -6.06, lng: -49.89, origem: "MEIO_BAIRRO" });
    expect(M.pontoDoMembro({ ...base, logradouro: null, numero: null, endereco: null })).toEqual({ lat: -6.06, lng: -49.89, origem: "MEIO_BAIRRO" });
  });
  test("sem bairro da lista: sem ponto (falta escolher); o bairro sem o meio marcado: sem ponto (a Geral põe)", () => {
    expect(M.pontoDoMembro({ endereco: "Rua Dez, 233", bairroId: null })).toEqual({ lat: null, lng: null, origem: "SEM_BAIRRO" });
    expect(M.pontoDoMembro({ endereco: "Rua Dez, 233", bairroId: 4, bairroLat: null, bairroLng: null })).toEqual({ lat: null, lng: null, origem: "BAIRRO_SEM_PONTO" });
  });
  test("o resumo da congregação (r33: na casa, no meio do bairro, sem bairro)", () => {
    const pontos = [{ origem: "CASA" }, { origem: "CASA" }, { origem: "MEIO_BAIRRO" }, { origem: "SEM_BAIRRO" }, { origem: "BAIRRO_SEM_PONTO" }];
    expect(M.resumoDosPontos(pontos)).toEqual({ total: 5, naCasa: 2, meioDoBairro: 1, semBairro: 1, bairroSemPonto: 1 });
  });
});

describe("o pedido de bairro novo e o lugar arrastado (lixo não passa)", () => {
  test("o nome do bairro pedido: de 2 a 150 letras, arrumado", () => {
    expect(M.validarPedidoBairro({ nome: "  Jardim dos Ipês " })).toEqual({ nome: "Jardim dos Ipês" });
    for (const b of [null, [], "x", {}, { nome: "" }, { nome: "J" }, { nome: "x".repeat(151) }, { nome: 5 }]) expect(typeof M.validarPedidoBairro(b).erro).toBe("string");
  });
  test("o lugar arrastado: latitude e longitude de verdade, perto de Parauapebas (o alfinete não vai parar no mar)", () => {
    expect(M.validarLugar({ lat: -6.0675, lng: -49.9022 })).toEqual({ lat: -6.0675, lng: -49.9022 });
    for (const b of [null, {}, { lat: "x", lng: 1 }, { lat: -6.06 }, { lat: 91, lng: 0 }, { lat: -23.5, lng: -46.6 }, { lat: NaN, lng: -49.9 }, { lat: "-6.06", lng: "-49.9" }]) {
      expect(typeof M.validarLugar(b).erro).toBe("string");
    }
  });
});
