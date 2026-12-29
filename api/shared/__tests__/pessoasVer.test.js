// "pessoas_ver" (issue #147, decisão do responsável de 10/12/2026): o "só ver" do cadastro de membros, escolhível por papel em Catálogos › Papéis, do mesmo jeito
// que o "financeiro_ver" (#142). Quem tem só "pessoas_ver" (ex.: o Pastor de Área) VÊ o cadastro do seu lugar num pedido de LEITURA (GET ou HEAD), e só isso:
//  - gravar (POST, PUT, PATCH, DELETE) dá 403, como quem não tem a permissão;
//  - o GET que é ATO ou mostra o que quem só vê não vê também dá 403: o CPF inteiro (?ver=cpf), o certificado de apresentação (a 1ª emissão grava o
//    protocolo), a importação do sistema pago e a carta;
//  - os botões que a tela mostra a partir da resposta (podeDecidir e podeCancelar da transferência) saem falsos.
// Um lugar só no servidor: o mapa PERMISSAO_DE_VER do shared/auth.js; e o "para agir" (auth.visaoParaAgir / exigirPermissaoParaAgir) onde a leitura é ato.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return typeof valor === "function" ? valor(inputs) : valor;
    return { recordset: [], recordsets: [[]], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  const sql = new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) });
  return { getPool: async () => ({ request: novaRequisicao }), sql };
});
const mockAuditoria = jest.fn(async () => true);
jest.mock("../auditoria", () => ({ registrarAuditoria: (...a) => mockAuditoria(...a), registrarAuditoriaNaTransacao: (_t, d) => mockAuditoria(d), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../vacancia", () => ({ encerrarVinculos: jest.fn(async () => {}) }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(), salvarDocumento: jest.fn() }));
// a transferência pendente que a Geral (ou o destino) decide: o banco das transferências simulado por inteiro
const PEDIDO = { transferenciaId: 31, situacao: "PENDENTE", regra: "ENTRE_AREAS", origemNome: "Central", destinoNome: "Vila Nova", pedidoPor: 999, pessoaNome: "Pessoa Teste" };
jest.mock("../transferenciasDb", () => ({
  listar: jest.fn(async () => ({ itens: [{ ...PEDIDO }], total: 1, pagina: 1, porPagina: 30 })),
  lerTransferencia: jest.fn(async () => ({ ...PEDIDO })),
  congregacoesAtivas: jest.fn(async () => [])
}));

const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const ficha = require("../fichaMembro");
const hPessoas = require("../../GestaoPessoas/index.js");
const hTransferencias = require("../../GestaoTransferencias/index.js");
const hApresentacaoPdf = require("../../ApresentacaoCriancaPdf/index.js");
const hImportacao = require("../../ImportacaoMembros/index.js");
const hCartaPdf = require("../../CartaPdf/index.js");
const hCredenciais = require("../../GestaoCredenciais/index.js");

let n = 0;
const ESCOPO_AREA = ["Vila Nova", "Jardim"];
// o Pastor de Área de teste: o papel de nível Área só com "pessoas_ver" (dados de mentira)
const sessaoArea = (permissoes) => auth.reassinarSessao({ membroId: 9147, sid: `pv-${++n}`, nome: "Pastor de Teste", via: "SENHA", nivel: "AREA",
  escopoCongregacoes: ESCOPO_AREA, permissoes, termosPendentes: [] });
const sessaoGeral = (permissoes) => auth.reassinarSessao({ membroId: 9148, sid: `pv-${++n}`, nome: "Geral de Teste", via: "SENHA", nivel: "GLOBAL",
  escopoCongregacoes: "TODAS", permissoes, termosPendentes: [] });
const cab = (token) => ({ "x-forwarded-for": "177.40.1.2:5000, 40.70.146.136:6000", "x-auth-token": token });
const pedido = (method, token, extra = {}) => ({ method, headers: cab(token), query: {}, body: {}, ...extra });
const ctx = (bindingData = {}) => ({ bindingData, res: undefined, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) });
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const CPF_A = "52998224725";   // válido (exemplo público de CPF de teste)
const linhaFicha = (extra = {}) => ({ membroId: 700412, nome: "Ana Teste", congregacao: "Vila Nova", congregacaoId: 2, extensao: null, status: "ATIVO",
  situacaoMembro: "EM_COMUNHAO", dataNascimento: "1990-03-14", fotoUrl: null, cargoMinisterial: null, cpfMascarado: ficha.mascararCpf(CPF_A), ...extra });

beforeEach(() => {
  mockRegras = []; mockConsultas = []; mockAuditoria.mockClear();
  quando(/FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'/, { recordset: [{ liberadas: 1 }] });
  quando(/AS cpfMascarado[\s\S]*WHERE m\.MembroId = @id/, (i) => ({ recordset: [linhaFicha({ membroId: i.id })] }));
  quando(/SELECT m\.Cpf, c\.Nome AS CongregacaoNome/, { recordset: [{ Cpf: CPF_A, CongregacaoNome: "Vila Nova", ExtensaoNome: null }] });
});

describe("pessoas_ver no auth: vale como \"pessoas\" só na leitura (#147)", () => {
  test("GET numa rota que pede \"pessoas\" passa, com o escopo da concessão do só ver", () => {
    const c = ctx();
    const v = auth.exigirPermissao(pedido("GET", sessaoArea(["pessoas_ver"])), c, "pessoas");
    expect(v).not.toBeNull();
    expect(c.res).toBeUndefined();
    expect(v.nivel).toBe("AREA");
    expect(v.escopoCongregacoes).toEqual(ESCOPO_AREA);
    expect(auth.exigirPermissao(pedido("HEAD", sessaoArea(["pessoas_ver"])), ctx(), "pessoas")).not.toBeNull();
  });

  test.each(["POST", "PUT", "PATCH", "DELETE"])("%s numa rota que pede \"pessoas\" dá 403", (metodo) => {
    const c = ctx();
    expect(auth.exigirPermissao(pedido(metodo, sessaoArea(["pessoas_ver"])), c, "pessoas")).toBeNull();
    expect(c.res.status).toBe(403);
  });

  test("não abre nenhuma outra permissão, nem na leitura", () => {
    for (const outra of ["financeiro", "permissoes", "disciplina", "estrutura", "conselho_fiscal", "pessoas_ver_x"]) {
      expect(auth.exigirPermissao(pedido("GET", sessaoArea(["pessoas_ver"])), ctx(), outra)).toBeNull();
    }
    // e o "financeiro_ver" não abre o cadastro
    expect(auth.exigirPermissao(pedido("GET", sessaoArea(["financeiro_ver"])), ctx(), "pessoas")).toBeNull();
  });

  test("\"pessoas\" continua valendo para ver e para mudar", () => {
    expect(auth.exigirPermissao(pedido("GET", sessaoArea(["pessoas"])), ctx(), "pessoas")).not.toBeNull();
    expect(auth.exigirPermissao(pedido("POST", sessaoArea(["pessoas"])), ctx(), "pessoas")).not.toBeNull();
  });

  test("para agir (o GET que é ato): só a permissão de verdade conta", () => {
    const soVe = auth.exigirLogin(pedido("GET", sessaoArea(["pessoas_ver"])), ctx());
    expect(auth.visaoParaAgir(soVe, "pessoas")).toBeNull();
    const cuida = auth.exigirLogin(pedido("GET", sessaoArea(["pessoas"])), ctx());
    expect(auth.visaoParaAgir(cuida, "pessoas")).not.toBeNull();
    const c = ctx();
    expect(auth.exigirPermissaoParaAgir(pedido("GET", sessaoGeral(["pessoas_ver"])), c, "pessoas")).toBeNull();
    expect(c.res.status).toBe(403);
    expect(auth.exigirPermissaoParaAgir(pedido("GET", sessaoGeral(["pessoas"])), ctx(), "pessoas")).not.toBeNull();
  });

  test("duas concessões (ver a área, cuidar de uma congregação): para agir, o escopo é só o da congregação", () => {
    const token = auth.reassinarSessao({ membroId: 9149, sid: `pv-${++n}`, nome: "Dois Papéis", via: "SENHA", nivel: "AREA", escopoCongregacoes: ESCOPO_AREA,
      permissoes: ["pessoas_ver"], termosPendentes: [],
      concessoes: [
        { origem: "PROPRIA", nivel: "AREA", escopoCongregacoes: ESCOPO_AREA, escopoExtensaoNome: null, departamentoId: null, permissoes: ["pessoas_ver"] },
        { origem: "MANDATO", nivel: "CONGREGACAO", escopoCongregacoes: ["Jardim"], escopoExtensaoNome: null, departamentoId: null, permissoes: ["pessoas"] }
      ] });
    const leitura = auth.exigirPermissao(pedido("GET", token), ctx(), "pessoas");
    expect(leitura.escopoCongregacoes).toEqual(expect.arrayContaining(ESCOPO_AREA));
    const agir = auth.visaoParaAgir(leitura, "pessoas");
    expect(agir.escopoCongregacoes).toEqual(["Jardim"]);
    expect(auth.exigirPermissao(pedido("POST", token), ctx(), "pessoas").escopoCongregacoes).toEqual(["Jardim"]);
  });
});

describe("pessoas_ver nas rotas do Membros (#147)", () => {
  test("a ficha da pessoa do seu lugar: abre (200), com o CPF mascarado", async () => {
    const c = ctx({ membroId: "700412" });
    await hPessoas(c, pedido("GET", sessaoArea(["pessoas_ver"])));
    expect(c.res.status || 200).toBe(200);
    expect(JSON.stringify(c.res.body)).not.toContain(CPF_A);
  });

  // a ficha de quem está fora do lugar: o escopo vai no SQL (condicaoSqlEscopoPessoa), que o banco simulado não aplica; a prova é o e2e-147 (tools/e2e-localdb)

  test("gravar a ficha: 403, sem tocar no banco", async () => {
    const c = ctx({ membroId: "700412" });
    await hPessoas(c, pedido("POST", sessaoArea(["pessoas_ver"]), { body: { nome: "Outro Nome" } }));
    expect(c.res.status).toBe(403);
    expect(rodou(/UPDATE|INSERT/)).toHaveLength(0);
  });

  test("o CPF inteiro: 403 para quem só vê, mesmo na Geral, sem ler nem registrar", async () => {
    const c = ctx({ membroId: "700412" });
    await hPessoas(c, pedido("GET", sessaoGeral(["pessoas_ver"]), { query: { ver: "cpf" } }));
    expect(c.res.status).toBe(403);
    expect(rodou(/m\.Cpf/)).toHaveLength(0);
    expect(rodou(/CpfLeituras/)).toHaveLength(0);
  });

  test("o CPF inteiro: a Geral que cuida do cadastro continua vendo (prova de que o teste acima vale)", async () => {
    const c = ctx({ membroId: "700412" });
    await hPessoas(c, pedido("GET", sessaoGeral(["pessoas"]), { query: { ver: "cpf" } }));
    expect(c.res.status).toBe(200);
    expect(c.res.body.cpf).toBe("529.982.247-25");
  });

  test("as transferências: a lista abre, sem os botões de decidir nem cancelar", async () => {
    const c = ctx();
    await hTransferencias(c, pedido("GET", sessaoGeral(["pessoas_ver"]), { query: { caixa: "chegando" } }));
    expect(c.res.status).toBe(200);
    expect(c.res.body.itens).toHaveLength(1);
    expect(c.res.body.itens[0]).toEqual(expect.objectContaining({ podeDecidir: false, podeCancelar: false }));
    const d = ctx({ id: "31" });
    await hTransferencias(d, pedido("GET", sessaoGeral(["pessoas_ver"])));
    expect(d.res.body.transferencia).toEqual(expect.objectContaining({ podeDecidir: false, podeCancelar: false }));
  });

  test("as transferências: a Geral que cuida do cadastro decide (prova)", async () => {
    const c = ctx();
    await hTransferencias(c, pedido("GET", sessaoGeral(["pessoas"]), { query: { caixa: "chegando" } }));
    expect(c.res.body.itens[0]).toEqual(expect.objectContaining({ podeDecidir: true, podeCancelar: true }));
  });

  test("decidir a transferência: 403", async () => {
    const c = ctx({ id: "31", acao: "aceitar" });
    await hTransferencias(c, pedido("POST", sessaoGeral(["pessoas_ver"])));
    expect(c.res.status).toBe(403);
  });

  test("o certificado de apresentação (a 1ª emissão grava o protocolo): 403, sem tocar no banco", async () => {
    const c = ctx({ id: "5" });
    await hApresentacaoPdf(c, pedido("GET", sessaoArea(["pessoas_ver"])));
    expect(c.res.status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
  });

  test("a importação do sistema pago (a prévia traz o CPF do arquivo): 403 para a Geral que só vê", async () => {
    const c = ctx({ acao: "lista" });
    await hImportacao(c, pedido("GET", sessaoGeral(["pessoas_ver"]), { query: { importacaoId: "1" } }));
    expect(c.res.status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
  });

  test("a carta de outra pessoa: 403 (a carta é ato da secretaria)", async () => {
    const c = ctx({ id: "8" });
    await hCartaPdf(c, pedido("GET", sessaoArea(["pessoas_ver"]), { query: { matricula: "700412" } }));
    expect(c.res.status).toBe(403);
  });

  // B-1 do portão de 10/12/2026: o PDF para imprimir e o QR da credencial de OUTRA pessoa são da Secretaria Geral que cuida do cadastro (Art. 76 §2º)
  test.each(["pdf", "qr"])("a credencial (%s) de outra pessoa: 403 para a Geral que só vê, sem tocar no banco", async (acao) => {
    const c = ctx({ acao });
    await hCredenciais(c, pedido("GET", sessaoGeral(["pessoas_ver"]), { query: { membroId: "700412" } }));
    expect(c.res.status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
  });
  test.each(["pdf", "qr"])("a credencial (%s) de outra pessoa: a Geral que cuida passa da permissão (prova de que o teste acima vale)", async (acao) => {
    const c = ctx({ acao });
    await hCredenciais(c, pedido("GET", sessaoGeral(["pessoas"]), { query: { membroId: "700412" } }));
    expect(c.res.status).toBe(404);   // passou da permissão; o banco simulado não tem a credencial
    expect(mockConsultas.length).toBeGreaterThan(0);
  });
  test("a própria credencial continua aberta para quem só vê (é dela)", async () => {
    const c = ctx({ acao: "qr" });
    await hCredenciais(c, pedido("GET", sessaoGeral(["pessoas_ver"])));
    expect(c.res.status).toBe(404);   // passou; o banco simulado não tem a credencial
  });
});

// I-1 do portão de 10/12/2026: o GET e o HEAD levam a marca de leitura, que deixa o "só ver" passar. As rotas que só gravam conferem o método no próprio
// handler (405), e não só pelo function.json (na prova do portão, um HEAD de quem só vê gerou a senha provisória de outra pessoa).
describe("as rotas só de POST recusam outro método no próprio handler (I-1)", () => {
  const SO_POST = [["GestaoPinMembro", { membroId: "700412" }], ["UploadFotoMembro", { membroId: "700412" }], ["RegistrarMarcoMembro", { membroId: "700412" }],
    ["EditarMarcoMembro", { marcoId: "5" }], ["ImportarPessoas", {}], ["ExportarPessoas", {}]];
  test.each(SO_POST)("%s: GET, HEAD, PUT e DELETE dão 405, para quem só vê e para quem cuida, sem tocar no banco", async (nome, binding) => {
    const h = require(`../../${nome}/index.js`);
    for (const metodo of ["GET", "HEAD", "PUT", "DELETE"]) {
      for (const permissoes of [["pessoas_ver"], ["pessoas"]]) {
        for (const sessao of [sessaoArea, sessaoGeral]) {
          const c = ctx(binding);
          await h(c, pedido(metodo, sessao(permissoes), { body: { membroId: 700412, pin: "1234", linhas: [] } }));
          expect([metodo, permissoes[0], c.res && c.res.status]).toEqual([metodo, permissoes[0], 405]);
        }
      }
    }
    expect(mockConsultas).toHaveLength(0);
    expect(mockAuditoria).not.toHaveBeenCalled();
  });
  test.each(SO_POST)("%s: o POST de quem só vê continua 403", async (nome, binding) => {
    const h = require(`../../${nome}/index.js`);
    const c = ctx(binding);
    await h(c, pedido("POST", sessaoGeral(["pessoas_ver"])));
    expect(c.res.status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("as telas: quem só vê abre o Membros, sem os botões de mudar (#147)", () => {
  const RAIZ = path.join(__dirname, "..", "..", "..");
  const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");
  test("a aba \"membros\" da casca aceita pessoas_ver (e continua com pessoas)", () => {
    const m = ler("app", "script.js").match(/^\s*membros: \[([^\]]*)\]/m);
    expect(m).not.toBeNull();
    expect(m[1].split(",").map((x) => x.trim().replace(/"/g, ""))).toEqual(["pessoas", "pessoas_ver"]);
  });
  test("os botões de mudar dependem de cuidaDoCadastro(), que é só \"pessoas\"", () => {
    expect(ler("front", "src", "membros", "estado.svelte.ts")).toMatch(/export function cuidaDoCadastro\(\): boolean \{\s*return ponte\(\)\.sessao\(\)\.permissoes\.includes\("pessoas"\);/);
    // o "Mostrar" do CPF inteiro: só a Geral que cuida do cadastro
    expect(ler("front", "src", "membros", "telas", "Ficha.svelte")).toMatch(/\{#if sessao\.geral && cuidaDoCadastro\(\) && pessoa\?\.cpfMascarado && !cpfInteiro\}<Botao[^>]*onclick=\{mostrarCpf\}/);
  });
  // B-1 do portão, na tela antiga: a lista das credenciais (app/modulos/pessoas.js) mostra o PDF de outra pessoa e os atos (impressa, nova via,
  // cancelar) só a quem cuida do cadastro; quem só vê lê a lista, sem botões (o servidor já recusa com 403)
  test("a lista das credenciais: o PDF de outra pessoa e os atos só para quem tem \"pessoas\"", () => {
    const tela = ler("app", "modulos", "pessoas.js");
    const corpo = tela.slice(tela.indexOf("function credFiltrarAcao()"), tela.indexOf("function credFiltrarAcao()") + 2500);
    expect(corpo).toMatch(/const cuida = authPermissoes\.includes\("pessoas"\);/);
    expect(corpo).toMatch(/const acoes = valida && cuida \? \[\s*`<button class="btn-link" data-on-click="credPdfDeAcao"/);
  });
  test("o menu de quem só vê: o painel, as pessoas e as transferências (a fila, cadastrar, desligar e os cuidados só para quem cuida)", () => {
    const menu = ler("front", "src", "membros", "Menu.svelte");
    expect(menu).toMatch(/\.\.\.\(cadastro \? \[\{ chave: "fila"[^\]]*chave: "cadastrar"/);
    expect(menu).toMatch(/\.\.\.\(cadastro \? \[\{ chave: "desligamentos"/);
    expect(menu).toMatch(/\.\.\.\(!cadastro \? \[\] : \[\{ nome: "Cuidados com o cadastro"/);
  });
});

describe("migração 506: a funcionalidade \"pessoas_ver\" nas caixinhas de Catálogos › Papéis (#147)", () => {
  const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
  const nome = fs.readdirSync(PASTA).find((x) => x.startsWith("506_"));
  const texto = nome ? fs.readFileSync(path.join(PASTA, nome), "utf8") : "";
  const codigo = texto.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n").replace(/\s+/g, " ").trim();

  test("existe, com o nome que diz o que faz", () => {
    expect(nome).toBe("506_permissao_pessoas_ver.sql");
  });
  test("entra uma vez só (roda a cada deploy sem erro nem repetição)", () => {
    expect(codigo).toContain("IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'pessoas_ver')");
    expect(codigo).toMatch(/INSERT INTO dbo\.Funcionalidades \(Chave, Nome\) VALUES \(N'pessoas_ver', N'[^']+'\)/);
  });
  test("não regrava papel nenhum: quem escolhe é a Geral, na tela (README 2.4)", () => {
    expect(codigo).not.toMatch(/UPDATE dbo\.Papeis|UPDATE Papeis|INSERT INTO dbo\.Papeis|DELETE/i);
  });
});
