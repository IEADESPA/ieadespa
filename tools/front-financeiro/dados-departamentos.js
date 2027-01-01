// dados-departamentos.js — a API simulada dos centros de custo dos departamentos e das secretarias (issue #86; financeiro/centros-custo/departamentos,
// livro, entrada, saida, estornar e comprovante-movimento) para o navegador.js e as fotos do construído. Tudo de mentira: sexta, 15/01/2027, 16h40;
// os 8 centros gerais do catálogo, cada um com o saldo anterior (o da União de Homens negativo; o do Ministério de Família zero, sem
// linha) e alguns lançamentos de janeiro (um estornado). Os textos saem da REGRA DE VERDADE (api/shared/finCentros.js); o formato das respostas é o
// de api/shared/finCentrosDb.js. Lançar e estornar mudam o estado da página (o que o servidor faria). Só a Geral e o Conselho Fiscal veem; só a
// Geral lança (os outros: 403, como a rota). opcoes.ataque: um nome e uma descrição com HTML (a tela escapa); opcoes.livroLongo: 46 linhas no
// livro da União de Mocidade (as páginas de 40); opcoes.departamentosFalha: a falha do servidor; opcoes.muitas: mais 25 entradas em janeiro (o
// painel mostra as 20 mais novas, com o "Ver todas"); opcoes.fechado: a União de Homens fechada, com o saldo (fica no painel, marcada).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finCentros.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
const AGORA_DEPARTAMENTOS = "2027-01-15T19:40:00Z";   // sexta, 15/01/2027, 16h40 em Brasília
const HOJE = "2027-01-15";
const POR_PAGINA = 40;
const NO_MES = 20;
const CATALOGO = [[31, "UCADESPA", "União de Crianças", "DEPARTAMENTO"], [32, "UMADESPA", "União de Mocidade", "DEPARTAMENTO"], [33, "USADESPA", "União de Senhoras", "DEPARTAMENTO"],
  [34, "UHADESPA", "União de Homens", "DEPARTAMENTO"], [35, "SEMIADESPA", "Missões", "SECRETARIA"], [36, "ACAO_DA_FE", "Ação Social", "SECRETARIA"],
  [37, "EBD", "Escola Bíblica Dominical", "SECRETARIA"], [38, "FAMILIA", "Ministério de Família", "SECRETARIA"]];

function apiDepartamentos(nivel, opcoes = {}) {
  const estado = { pedidos: [] };
  const centros = new Map(CATALOGO.map(([id, sigla, nome, tipo]) => [id, { id, sigla, nome: opcoes.ataque && id === 36 ? `Ação ${ATAQUE}` : nome, tipo, ativo: !(opcoes.fechado && id === 34) }]));
  let proximo = 500;
  const mov = (centro, dia, tipo, valor, extra = {}) => ({ id: proximo++, centro, dia, tipo, valor, categoria: null, descricao: null, arquivo: null, estornoDe: null, ...extra });
  // o saldo anterior no tipo antigo (ABERTURA), que a tela mostra como "Saldo anterior" (#339; o zero não entra no livro), e os lançamentos de janeiro
  const movimentos = [
    mov(31, "2027-01-01", "ABERTURA", c(850)), mov(32, "2027-01-01", "ABERTURA", c(3400.5)), mov(33, "2027-01-01", "ABERTURA", c(2100)),
    mov(34, "2027-01-01", "ABERTURA", -c(150)), mov(35, "2027-01-01", "ABERTURA", c(12800)), mov(36, "2027-01-01", "ABERTURA", c(1950)),
    mov(37, "2027-01-01", "ABERTURA", c(600)),
    mov(36, "2027-01-05", "ENTRADA", c(410), { categoria: "OFERTA_CULTO", descricao: opcoes.ataque ? `culto ${ATAQUE}` : "culto de quinta" }),
    mov(33, "2027-01-08", "ENTRADA", c(640), { categoria: "MENSALIDADES", descricao: "as mensalidades de janeiro" }),
    mov(32, "2027-01-09", "ENTRADA", c(300), { categoria: "OFERTA_CULTO", descricao: "culto de sábado" }),
    mov(35, "2027-01-10", "ENTRADA", c(2500), { categoria: "OUTRA", descricao: "oferta da campanha de missões" }),
    mov(31, "2027-01-11", "SAIDA", -c(320), { descricao: "material da escola bíblica de férias", arquivo: "ccm-nota-material.jpg" }),
    mov(32, "2027-01-12", "SAIDA", -c(4000), { descricao: "aluguel do ônibus do congresso", arquivo: "ccm-recibo-onibus.pdf" }),
    mov(35, "2027-01-13", "SAIDA", -c(1500), { descricao: "sustento do missionário", arquivo: "ccm-recibo-sustento.pdf" }),
    mov(32, "2027-01-14", "ENTRADA", c(1240), { categoria: "MENSALIDADES", descricao: "" })
  ];
  // o estorno da entrada lançada em dobro (a de 05/01 da Ação Social)
  movimentos.push(mov(36, "2027-01-06", "ESTORNO", -c(410), { descricao: "lançada em dobro", estornoDe: movimentos.find((x) => x.centro === 36 && x.tipo === "ENTRADA").id }));
  if (opcoes.muitas) {
    for (let i = 0; i < 25; i++) movimentos.push(mov(33, `2027-01-${String(2 + (i % 12)).padStart(2, "0")}`, "ENTRADA", c(5 + i), { categoria: "OFERTA_CULTO", descricao: `oferta ${i + 1}` }));
  }
  if (opcoes.livroLongo) {
    for (let i = 0; i < 39; i++) movimentos.push(mov(32, `2027-01-${String(2 + (i % 12)).padStart(2, "0")}`, "ENTRADA", c(10 + i), { categoria: "OFERTA_CULTO", descricao: `culto ${i + 1}` }));
  }
  const estornado = (m) => movimentos.some((x) => x.tipo === "ESTORNO" && x.estornoDe === m.id);
  // o livro começa no saldo anterior (sempre em primeiro, como o servidor), depois por dia e por lançamento
  const primeiro = (m) => (m.tipo === "ABERTURA" ? 0 : 1);
  const doCentro = (id) => movimentos.filter((m) => m.centro === id).sort((a, b) => primeiro(a) - primeiro(b) || (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.id - b.id));
  const saldoDe = (id) => doCentro(id).reduce((t, m) => t + m.valor, 0);
  const doMes = (m) => m.dia >= "2027-01-01" && m.dia < "2027-02-01";
  const linhaDoMes = (m) => ({ id: m.id, centro: m.centro, centroNome: centros.get(m.centro).nome, dia: m.dia,
    ...regra.linhaDoLivro({ tipo: m.tipo, categoria: m.categoria, descricao: m.descricao }), valor: m.valor, estornado: estornado(m) });
  const recente = (a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : b.id - a.id);

  // como o servidor: todos os centros contam; o fechado fica na lista enquanto tem saldo ou movimento no mês; as 20 mais novas (todas: todas)
  function painel(todas) {
    const lista = [...centros.values()].map((x) => {
      const doJan = doCentro(x.id).filter((m) => doMes(m) && !estornado(m) && m.categoria !== "ANTERIOR");   // #339: fora do "Entrou"
      const ent = doJan.filter((m) => m.tipo === "ENTRADA"), sai = doJan.filter((m) => m.tipo === "SAIDA");
      return { id: x.id, tipo: x.tipo, ativo: x.ativo, ...regra.nomeDoCentro(x), saldo: saldoDe(x.id), entrou: ent.reduce((t, m) => t + m.valor, 0),
        saiu: -sai.reduce((t, m) => t + m.valor, 0), nEntradas: ent.length, nSaidas: sai.length };
    }).filter((x) => x.ativo || x.saldo !== 0 || x.nEntradas || x.nSaidas);
    const doMesDe = (tipo) => movimentos.filter((m) => m.tipo === tipo && doMes(m)).sort(recente);
    const limite = todas ? 1000 : NO_MES;
    const soma = (f) => lista.reduce((t, x) => t + f(x), 0);
    return { sucesso: true, hoje: HOJE, mes: "2027-01", categorias: regra.CATEGORIAS.map(([chave, nome]) => ({ chave, nome })),
      numeros: regra.numerosDoPainel({ saldo: soma((x) => x.saldo), entrou: soma((x) => x.entrou), saiu: soma((x) => x.saiu), nEntradas: soma((x) => x.nEntradas),
        nSaidas: soma((x) => x.nSaidas), mes: "2027-01", anteriores: movimentos.some((m) => m.categoria === "ANTERIOR" && doMes(m) && !estornado(m)) }),
      centros: lista,
      entradas: doMesDe("ENTRADA").slice(0, limite).map(linhaDoMes), saidas: doMesDe("SAIDA").slice(0, limite).map(linhaDoMes),
      totais: { entradas: doMesDe("ENTRADA").length, saidas: doMesDe("SAIDA").length } };
  }
  // #339: o saldo anterior que vale no centro (o servidor devolve para o aviso)
  const anterior = (id) => { const m = doCentro(id).filter((x) => (x.tipo === "ABERTURA" || x.categoria === "ANTERIOR") && !estornado(x)).sort((a, b) => a.id - b.id).pop(); return m ? { dia: m.dia, valor: m.valor } : null; };
  function livro(id, paginaPedida) {
    const x = centros.get(id);
    if (!x) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    let saldo = 0;
    const todas = doCentro(id).map((m) => {
      saldo += m.valor;
      const est = estornado(m);
      return { id: m.id, dia: m.dia, tipo: m.tipo, ...regra.linhaDoLivro({ tipo: m.tipo, categoria: m.categoria, descricao: m.descricao }), valor: m.valor, saldo,
        arquivo: m.arquivo, estornado: est, estornoDe: m.estornoDe, estornavel: (m.tipo === "ENTRADA" || m.tipo === "SAIDA") && !est };
    });
    const total = todas.length, paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const pagina = Number.isInteger(paginaPedida) && paginaPedida >= 1 && paginaPedida <= paginas ? paginaPedida : paginas;
    return { corpo: { sucesso: true, hoje: HOJE, centro: { id: x.id, tipo: x.tipo, ativo: x.ativo, ...regra.nomeDoCentro(x) }, saldo, pagina, paginas, total, anterior: anterior(id),
      linhas: todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA) } };
  }

  const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "O livro dos departamentos e das secretarias é da Tesouraria Geral e do Conselho Fiscal." } };
  const SO_GERAL = { status: 403, corpo: { sucesso: false, mensagem: "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral." } };
  const ROTAS = ["departamentos", "livro", "entrada", "saida", "estornar", "comprovante-movimento"].map((a) => `/api/financeiro/centros-custo/${a}`);

  function responder(metodo, u, corpo) {
    const p = u.pathname, q = u.searchParams;
    if (!ROTAS.includes(p)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()), corpo });
    if (opcoes.departamentosFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    const ve = nivel === "geral" || nivel === "conselho" || nivel === "localConselho";
    if (!ve) return NEGADO;
    if (p.endsWith("/departamentos") && metodo === "GET") return { corpo: painel(q.get("todas") === "1") };
    if (p.endsWith("/livro") && metodo === "GET") {
      const id = Number(q.get("centro"));
      return livro(id, q.has("pagina") ? Number(q.get("pagina")) : null);
    }
    if (p.endsWith("/comprovante-movimento") && metodo === "GET") {
      const m = movimentos.find((x) => String(x.id) === q.get("id") && x.arquivo);
      return m ? { corpo: { sucesso: true, url: "about:blank", tipo: "image/jpeg" } } : { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    }
    if (metodo !== "POST") return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    if (nivel !== "geral") return SO_GERAL;
    if (p.endsWith("/entrada") || p.endsWith("/saida")) {
      const saida = p.endsWith("/saida");
      if (saida && !corpo.comprovante) return { status: 422, corpo: { sucesso: false, mensagem: "Anexe a foto da nota ou do recibo." } };
      const v = (saida ? regra.validarSaida : regra.validarEntrada)(corpo, { centros, hoje: HOJE });
      if (!v.ok) return { status: 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const m = mov(v.centro, v.dia, saida ? "SAIDA" : "ENTRADA", v.valor, { categoria: v.categoria || null, descricao: v.descricao, arquivo: corpo.comprovante ? `ccm-${corpo.comprovante.nome}` : null });
      movimentos.push(m);
      return { corpo: { sucesso: true, id: m.id, mensagem: `${saida ? "Saída" : "Entrada"} lançada no livro de ${centros.get(v.centro).nome}.` } };
    }
    if (p.endsWith("/estornar")) {
      const m = movimentos.find((x) => x.id === corpo.movimento);
      const v = regra.validarEstorno(corpo, { movimento: m ? { tipo: m.tipo, valor: m.valor, estornado: estornado(m) } : null });
      if (v.naoExiste) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const e = mov(m.centro, HOJE, "ESTORNO", v.valor, { descricao: v.motivo, estornoDe: m.id });
      movimentos.push(e);
      return { corpo: { sucesso: true, id: e.id, mensagem: `Estornado no livro de ${centros.get(m.centro).nome}, com o motivo.` } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  }
  return { estado, responder };
}

module.exports = { apiDepartamentos, AGORA_DEPARTAMENTOS };
