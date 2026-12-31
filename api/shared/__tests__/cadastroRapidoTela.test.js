// O cadastro rápido de Membros (#278): a tela diz o que o servidor faz. O desenho aprovado (rodada 9, "uma tela só") manda o cadastro para a fila, e a
// secretaria completa e aceita; a tela não pergunta o sexo nem o estado civil, que o mínimo do servidor (shared/preCadastro.js) exige.
const fs = require("fs");
const path = require("path");
const regras = require("../preCadastro");

const tela = fs.readFileSync(path.join(__dirname, "..", "..", "..", "front", "src", "membros", "telas", "CadastroRapido.svelte"), "utf8");
const visivel = tela.slice(tela.indexOf("</script>"));

test("mesmo com tudo preenchido, o que a tela envia fica na fila: faltam o sexo e o estado civil", () => {
  const corpo = /pedir<[^(]*\("\/pre-cadastros", \{ metodo: "POST", corpo: \{([\s\S]*?)\} \}\)/.exec(tela)[1];
  const tudo = { nome: "Ana Teste Rápido", dataNascimento: "1990-05-10", cpf: "52998224725", email: "ana@exemplo.invalid", telefone: "00988880000", sexo: "F",
    estadoCivil: "SOLTEIRO", congregacaoId: 7 };
  const enviado = Object.fromEntries(Object.entries(tudo).filter(([campo]) => new RegExp(`\\b${campo}:`).test(corpo)));
  const lido = regras.lerEntrada(enviado, { hojeISO: "2026-12-28" });
  expect(lido.ok).toBe(true);
  expect(regras.pendenciasSemBanco(lido.dados, { hojeISO: "2026-12-28" })).toEqual(["FALTA_SEXO", "FALTA_ESTADO_CIVIL"]);
});

test("a tela não promete a entrada sozinha, e o botão e o resultado dizem que vai para a fila", () => {
  expect(visivel).not.toMatch(/entra sozinh/i);
  expect(visivel).not.toContain("Enviar para a secretaria");
  expect(visivel).toMatch(/>Enviar para a fila<\/Botao>/);
  expect(visivel).toContain("<strong>Está na fila de cadastros.</strong>");
  expect(visivel).toContain("confere e aceita. A matrícula sai no aceite.");
});
