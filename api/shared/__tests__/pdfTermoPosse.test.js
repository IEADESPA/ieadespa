// O termo de posse em PDF (F4, r34-posse "termo" e r35-assinar "pdf"): sempre duas folhas A4, também com o Art. 117 inteiro (o texto mais longo);
// o QR leva só o endereço da página pública com o código (nunca CPF nem nome). Dados de mentira.
const t = require("../estruturaTermo");
const { gerarPdfTermo, urlDoQr, linhaDoPe } = require("../pdfTermoPosse");

function termoDe(chave, cargo) {
  const x = { modelo: { chave, texto: "manter em dia, no sistema da IEADESPA, o rol de membros e congregados, as atas e os documentos da Congregação." },
    nome: "Rui Andrade", cpf: "00000000000", endereco: "Rua das Acácias, 77, bairro Monte Sião, Parauapebas-PA", cargo, posicao: 1,
    lugar: { tipo: "CONGREGACAO", nome: "Monte Sião" }, inicio: "2027-01-05", fim: "2027-12-31", data: "2027-01-05" };
  return {
    protocolo: "TP-2027-00112", codigo: "D4M-8K2-7QX", resumo: t.resumo(t.textoDoTermo(x)),
    cabecalho: "Congregação Monte Sião (nº 12) · Área 2 · mandato 05/01/2027 a 31/12/2027",
    titulo: t.tituloDoTermo(x), parte1: t.parte1(x), parte2: t.parte2(x), parte3: t.parte3(x), frase: t.FRASE,
    assinaturas: t.assinaturas({ aceitoEm: "2027-01-05T21:20:00Z", aceitoComo: "PESSOA", aceitoAparelho: "celular Android", pessoaNome: "Rui Andrade",
      postoPor: 2, postoPorNome: "Pr. Davi Teixeira", postoEm: "2027-01-05T12:12:00Z", presidenteEm: null, secretarioEm: null })
  };
}
const paginas = (buf) => (buf.toString("latin1").match(/\/Type \/Page\b/g) || []).length;

test("o dirigente (o Art. 117 inteiro) sai em duas folhas", async () => {
  const buf = await gerarPdfTermo(termoDe("DIRIGENTE", { nome: "Dirigente", posicoes: 1, nivel: "CONGREGACAO" }), { emitidoEm: "2027-01-09" });
  expect(buf.slice(0, 5).toString()).toBe("%PDF-");
  expect(paginas(buf)).toBe(2);
});
test("o secretário também", async () => {
  const buf = await gerarPdfTermo(termoDe("SECRETARIO", { nome: "Secretário", posicoes: 2, nivel: "CONGREGACAO" }));
  expect(paginas(buf)).toBe(2);
});
test("o exemplo do modelo (r34-modelos, \"Ver como fica no PDF\"): duas folhas, e o pé diz que é exemplo, sem código de conferência", async () => {
  const termo = { ...termoDe("TESOUREIRO", { nome: "[1º ou 2º] Tesoureiro", posicoes: 1, nivel: "CONGREGACAO" }), protocolo: "EXEMPLO", codigo: "", resumo: "" };
  expect(paginas(await gerarPdfTermo(termo, { emitidoEm: "2027-01-08", exemplo: true }))).toBe(2);
  expect(linhaDoPe(termo, { exemplo: true })).toMatch(/^EXEMPLO DO MODELO, SEM VALOR/);
  expect(linhaDoPe(termo, { exemplo: true })).not.toMatch(/Código de conferência/);
  expect(linhaDoPe(termoDe("SECRETARIO", { nome: "Secretário", posicoes: 2, nivel: "CONGREGACAO" }))).toMatch(/Código de conferência: D4M-8K2-7QX\./);
});
test("o QR leva só a página pública e o código, sem o hífen", () => {
  expect(urlDoQr("D4M-8K2-7QX")).toMatch(/^https:\/\/[^/]+\/conferir-termo\.html\?c=D4M8K27QX$/);
});
