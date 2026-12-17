// A issue #200 (regra 7 do api/CLAUDE.md): toda transação da API se desfaz pelo `desfazerTransacao` do shared/transacao.js, nunca por um
// `rollback()` direto. O rollback recusado (EREQINPROG, com um pedido em curso na transação) e engolido deixou uma transação ABERTA na produção
// por mais de 1 hora (a #197, 17/12/2026); o direto também, quando o `catch` de quem chama não o desfaz de novo (o M1 do portão do #199).
// Este teste varre o código da API e aponta cada `rollback(` fora do shared/transacao.js.
const fs = require("fs");
const path = require("path");

const API = path.join(__dirname, "..", "..");
// O juntar fichas está no PR #189, aberto em 17/12/2026: a troca dele vem depois da mescla, para não dar conflito (está anotado no PR da #200).
const ESPERANDO_OUTRO_PR = new Set(["shared/juntarFichasDb.js"]);

function arquivosJs(pasta, saida = []) {
  for (const nome of fs.readdirSync(pasta, { withFileTypes: true })) {
    if (nome.name === "node_modules" || nome.name === "__tests__" || nome.name.startsWith(".")) continue;
    const caminho = path.join(pasta, nome.name);
    if (nome.isDirectory()) arquivosJs(caminho, saida);
    else if (nome.name.endsWith(".js")) saida.push(caminho);
  }
  return saida;
}

test("nenhum rollback() direto na API: só o desfazerTransacao do shared/transacao.js desfaz a transação", () => {
  const achados = [];
  for (const arquivo of arquivosJs(API)) {
    const relativo = path.relative(API, arquivo).split(path.sep).join("/");
    if (relativo === "shared/transacao.js" || ESPERANDO_OUTRO_PR.has(relativo)) continue;
    fs.readFileSync(arquivo, "utf8").split(/\r?\n/).forEach((linha, i) => {
      if (/\.rollback\s*\(/.test(linha)) achados.push(`${relativo}:${i + 1}`);
    });
  }
  expect(achados).toEqual([]);
});

test("o shared/transacao.js é o único que chama o rollback do driver, dentro do desfazerTransacao", () => {
  const texto = fs.readFileSync(path.join(API, "shared", "transacao.js"), "utf8");
  const chamadas = texto.match(/\.rollback\s*\(/g) || [];
  expect(chamadas).toHaveLength(1);
  expect(texto).toMatch(/async function desfazerTransacao\(transacao\) \{\s*try \{\s*await transacao\.rollback\(\);/);
});
