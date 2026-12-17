// Nenhum endereço da API pode servir a DUAS Functions (issue #99, 09/12/2026).
//
// No Azure, quando duas rotas casam com o mesmo endereço e o mesmo método, quem atende é escolhido por uma ordem que
// não está documentada (na homologação, em 01/12/2026, ganhou a Function que vem antes na ordem alfabética). Foi assim
// que `POST /api/cartas/minhas` (o pedido de carta do Meu Painel, `SolicitarCarta`) caía no `GestaoCartas`
// (`cartas/{acao?}`) e `POST /api/pessoas/importar` (o importador antigo, `ImportarPessoas`) caía no `GestaoPessoas`
// (`pessoas/{membroId?}`). Nenhum teste via: sem sessão as duas respondem o mesmo 401, e o jest e o e2e chamam as
// Functions direto, sem o roteamento.
//
// Este teste lê toda `api/*/function.json`, interpreta as rotas como o Azure (segmentos fixos sem diferença de
// maiúsculas, `{p}`, `{p?}` no fim, `{*p}`, e as restrições `int`, `alpha`, `bool`, `guid` e `regex(...)`) e acusa
// todo par de Functions com um endereço e um método em comum. Rota nova que repete o começo de outra precisa de uma
// restrição no parâmetro (por exemplo `{membroId:int?}`) ou de um endereço próprio.
const fs = require("fs");
const path = require("path");

const API = path.join(__dirname, "..", "..");
const TODOS_OS_METODOS = ["get", "post", "put", "patch", "delete", "head", "options"];

function lerRotas() {
  const rotas = [];
  for (const pasta of fs.readdirSync(API, { withFileTypes: true })) {
    if (!pasta.isDirectory()) continue;
    const arquivo = path.join(API, pasta.name, "function.json");
    if (!fs.existsSync(arquivo)) continue;
    const gatilho = (JSON.parse(fs.readFileSync(arquivo, "utf8")).bindings || []).find((b) => b.type === "httpTrigger");
    if (!gatilho) continue;
    const rota = (gatilho.route || pasta.name).replace(/^\/+|\/+$/g, "");
    const metodos = (gatilho.methods && gatilho.methods.length ? gatilho.methods : TODOS_OS_METODOS).map((m) => m.toLowerCase());
    rotas.push({ funcao: pasta.name, rota, metodos, segmentos: rota.split("/").map(lerSegmento) });
  }
  return rotas;
}

// "{acao:regex(^(a|b)$)?}" -> { tipo: "param", nome: "acao", opcional: true, restricoes: ["regex(^(a|b)$)"] }
function lerSegmento(texto) {
  if (!/^\{.*\}$/.test(texto)) return { tipo: "fixo", valor: texto.toLowerCase() };
  let corpo = texto.slice(1, -1);
  if (corpo.startsWith("*")) return { tipo: "resto", nome: corpo.slice(1).split(":")[0] };
  const opcional = corpo.endsWith("?");
  if (opcional) corpo = corpo.slice(0, -1);
  const partes = [];
  let atual = "";
  let nivel = 0;
  for (const c of corpo) {
    if (c === "(") nivel++;
    if (c === ")") nivel--;
    if (c === ":" && nivel === 0) { partes.push(atual); atual = ""; continue; }
    atual += c;
  }
  partes.push(atual);
  return { tipo: "param", nome: partes[0], opcional, restricoes: partes.slice(1) };
}

// O que cada restrição aceita (o Azure compara sem diferença de maiúsculas). Restrição desconhecida: aceita tudo
// (assim o teste erra para o lado de acusar, nunca de esconder).
function aceita(segmento, valor) {
  if (segmento.tipo === "fixo") return segmento.valor === valor.toLowerCase();
  if (segmento.tipo === "resto") return true;
  return segmento.restricoes.every((r) => {
    if (r === "int") return /^-?\d+$/.test(valor);
    if (r === "alpha") return /^[a-z]+$/i.test(valor);
    if (r === "bool") return /^(true|false)$/i.test(valor);
    if (r === "guid") return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
    const regex = /^regex\((.*)\)$/.exec(r);
    if (regex) return new RegExp(regex[1], "i").test(valor);
    return true;
  });
}

// As formas concretas de uma rota: sem cada parâmetro opcional do fim e, no lugar de cada parâmetro, os valores de
// prova (os segmentos fixos de todas as rotas, "1" e "x") que a restrição dele aceita.
function enderecosDeProva(rota, valores) {
  const formas = [[]];
  let resultado = [];
  rota.segmentos.forEach((seg, i) => {
    const fimOpcional = seg.tipo === "param" && seg.opcional && rota.segmentos.slice(i).every((s) => s.tipo === "param" && s.opcional);
    if (fimOpcional) resultado = resultado.concat(formas.map((f) => f.join("/")));
    const opcoes = seg.tipo === "fixo" ? [seg.valor] : valores.filter((v) => aceita(seg, v));
    const novas = [];
    for (const f of formas) for (const v of opcoes) novas.push(f.concat(v));
    formas.splice(0, formas.length, ...novas.slice(0, 5000));
  });
  return resultado.concat(formas.map((f) => f.join("/")));
}

function casa(rota, endereco) {
  const partes = endereco === "" ? [] : endereco.split("/");
  const segs = rota.segmentos;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg.tipo === "resto") return true;
    if (i >= partes.length) return segs.slice(i).every((s) => s.tipo === "param" && s.opcional);
    if (!aceita(seg, partes[i])) return false;
  }
  return partes.length === segs.length;
}

// Os valores de prova: "1", "x", os segmentos fixos de todas as rotas e as palavras de cada restrição regex (sem elas,
// "x9/{a:regex(^(um|dois)$)}" × "x9/{b}" passava: nenhum valor de prova casava com o regex; portão de 16/12/2026).
function valoresDeProva(rotas) {
  const segmentos = rotas.flatMap((r) => r.segmentos);
  const fixos = segmentos.filter((s) => s.tipo === "fixo").map((s) => s.valor);
  const doRegex = segmentos
    .flatMap((s) => (s.tipo === "param" ? s.restricoes : []))
    .flatMap((r) => (/^regex\(/.test(r) ? r.slice(6, -1).match(/[a-z0-9_-]+/gi) || [] : []))
    .map((v) => v.toLowerCase());
  return [...new Set(["1", "x", ...fixos, ...doRegex])];
}

function colisoes(rotas) {
  const valores = valoresDeProva(rotas);
  const achadas = new Map();
  for (const a of rotas) {
    for (const endereco of enderecosDeProva(a, valores)) {
      for (const b of rotas) {
        if (a === b) continue;
        const metodos = a.metodos.filter((m) => b.metodos.includes(m));
        if (!metodos.length || !casa(b, endereco)) continue;
        const par = [a.funcao, b.funcao].sort().join(" × ");
        if (!achadas.has(par)) achadas.set(par, `${par}: /api/${endereco} (${metodos.join(", ")}) casa com "${a.rota}" e com "${b.rota}"`);
      }
    }
  }
  return [...achadas.values()].sort();
}

describe("roteamento da API: um endereço, uma Function (#99)", () => {
  test("as rotas foram lidas", () => {
    expect(lerRotas().length).toBeGreaterThan(200);
  });

  test("nenhum par de Functions disputa o mesmo endereço e método", () => {
    expect(colisoes(lerRotas())).toEqual([]);
  });

  test("o pedido de carta do Meu Painel e o importador antigo caem na Function certa", () => {
    const rotas = lerRotas();
    const quemAtende = (endereco, metodo) =>
      rotas.filter((r) => r.metodos.includes(metodo) && casa(r, endereco)).map((r) => r.funcao).sort();
    expect(quemAtende("cartas/minhas", "post")).toEqual(["SolicitarCarta"]);
    expect(quemAtende("cartas/minhas", "get")).toEqual(["SolicitarCarta"]);
    expect(quemAtende("pessoas/importar", "post")).toEqual(["ImportarPessoas"]);
    expect(quemAtende("pessoas/exportar", "post")).toEqual(["ExportarPessoas"]);
    // e as rotas de gestão seguem atendendo o que sempre atenderam
    expect(quemAtende("cartas", "get")).toEqual(["GestaoCartas"]);
    for (const acao of ["emitir", "cancelar", "processar"]) expect(quemAtende("cartas/" + acao, "post")).toEqual(["GestaoCartas"]);
    expect(quemAtende("pessoas", "get")).toEqual(["GestaoPessoas"]);
    expect(quemAtende("pessoas/123456", "get")).toEqual(["GestaoPessoas"]);
    expect(quemAtende("pessoas/123456", "delete")).toEqual(["GestaoPessoas"]);
  });

  test("o leitor de rotas entende as restrições (autoteste)", () => {
    const r = (rota) => ({ segmentos: rota.split("/").map(lerSegmento) });
    expect(casa(r("cartas/{acao?}"), "cartas/minhas")).toBe(true);
    expect(casa(r("cartas/{acao:regex(^(emitir|cancelar)$)?}"), "cartas/minhas")).toBe(false);
    expect(casa(r("cartas/{acao:regex(^(emitir|cancelar)$)?}"), "cartas/EMITIR")).toBe(true);
    expect(casa(r("cartas/{acao:regex(^(emitir|cancelar)$)?}"), "cartas")).toBe(true);
    expect(casa(r("pessoas/{membroId:int?}"), "pessoas/importar")).toBe(false);
    expect(casa(r("pessoas/{membroId:int?}"), "pessoas/42")).toBe(true);
    expect(casa(r("x/{*resto}"), "x/a/b")).toBe(true);
    expect(colisoes([
      { funcao: "A", rota: "a/{p?}", metodos: ["get"], segmentos: "a/{p?}".split("/").map(lerSegmento) },
      { funcao: "B", rota: "a/fixo", metodos: ["get"], segmentos: "a/fixo".split("/").map(lerSegmento) },
    ])).toHaveLength(1);
    expect(colisoes([
      { funcao: "A", rota: "a/{p?}", metodos: ["get"], segmentos: "a/{p?}".split("/").map(lerSegmento) },
      { funcao: "B", rota: "a/fixo", metodos: ["post"], segmentos: "a/fixo".split("/").map(lerSegmento) },
    ])).toHaveLength(0);
  });

  test("acusa a restrição regex que disputa com um parâmetro livre (portão de 16/12/2026)", () => {
    // No host de verdade, x9/um e x9/dois vão para a A e x9/tres para a B: as duas disputam x9/um.
    const rota = (funcao, texto) => ({ funcao, rota: texto, metodos: ["get"], segmentos: texto.split("/").map(lerSegmento) });
    expect(colisoes([rota("A", "x9/{a:regex(^(um|dois)$)}"), rota("B", "x9/{b}")])).toEqual([
      'A × B: /api/x9/um (get) casa com "x9/{a:regex(^(um|dois)$)}" e com "x9/{b}"',
    ]);
    // e uma rota nova "cartas/{qualquer}" no POST disputaria o cartas/emitir da GestaoCartas
    const gestao = rota("GestaoCartas", "cartas/{acao:regex(^(emitir|cancelar|processar)$)?}");
    gestao.metodos = ["get", "post"];
    const nova = rota("Nova", "cartas/{qualquer}");
    nova.metodos = ["post"];
    expect(colisoes([gestao, nova])).toHaveLength(1);
  });
});
