// dados-celular.js — as respostas de mentira (nomes e números inventados) das rotas que as telas do Membros leem, nos formatos reais
// (front/src/membros/tipos.ts, arrolamento.ts e carteirinhas/tipos.ts), para a prova-celular.js. Cada pedido fica gravado em `estado.pedidos`.
"use strict";
const { desenhoPadrao } = require("../../api/shared/carteirinha.js");   // o desenho de fábrica do cartão (a impressão precisa de um)
const regrasAcesso = require("../../api/shared/acessoEmail.js");   // #356: o limite, o endereço encurtado
const regrasExcluir = require("../../api/shared/excluirFicha.js");   // #341: a data, o limite e os motivos de verdade

// "hoje" na página: o relógio do equipamento da CSP é fixo em 04/10/2026 15h UTC (tools/csp-e2e/instrumento.js); a fila diz o dia de quem
// entrou sozinho por decididoEm
const HOJE = "2026-10-04";
const CONGS = [
  { congregacaoId: 7, nome: "Vila Nova", areaNome: "Área 3", total: 120 },
  { congregacaoId: 8, nome: "Jardim das Flores", areaNome: "Área 3", total: 80 },
  { congregacaoId: 12, nome: "Boa Esperança", areaNome: "Área 5", total: 40 }
];
const grupo = (nome, total) => ({ nome, total, es: Math.round(total * 0.6), aguas: Math.round(total * 0.8), cpf: Math.round(total * 0.9), comunhao: Math.round(total * 0.75), completo: Math.round(total * 0.5) });
function resumo(congs) {
  const total = congs.reduce((a, c) => a + c.total, 0);
  return {
    total, emComunhao: Math.round(total * 0.75), congregados: Math.round(total * 0.17), semComunhao: total - Math.round(total * 0.75) - Math.round(total * 0.17),
    arrolamento: 0, semCpf: 12, semNascimento: 3, semContato: 5, semDepartamento: 4, completos: Math.round(total * 0.5), batizadosEspirito: Math.round(total * 0.6),
    batizadosAguas: Math.round(total * 0.8), novosNoMes: 3, mesAtual: "2026-12", novosPorForma: [{ forma: "batismo", n: 2 }, { forma: "carta", n: 1 }],
    grupos: {
      departamento: [grupo("Círculo de Oração", Math.round(total * 0.4)), grupo("União de Mocidade", Math.round(total * 0.3)), grupo("Crianças", total - Math.round(total * 0.4) - Math.round(total * 0.3))],
      congregacao: congs.map((c) => grupo(c.nome, c.total)),
      sexo: [grupo("Mulheres", Math.round(total * 0.55)), grupo("Homens", total - Math.round(total * 0.55))],
      faixa: [grupo("Até 17", Math.round(total * 0.25)), grupo("18 ou mais", total - Math.round(total * 0.25))]
    },
    congregacoes: congs.map((c) => ({ congregacaoId: c.congregacaoId, nome: c.nome, total: c.total })),
    movimento: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((mes, i) => ({ mes, entradas: 2 + i, saidas: i % 3 }))
  };
}
const pessoa = (membroId, nome, extra = {}) => Object.assign({
  membroId, nome, funcao: null, congregacaoId: 7, congregacao: "Vila Nova", areaNome: "Área 3", status: "ATIVO", situacaoMembro: "EM_COMUNHAO", departamentoId: 1,
  dataNascimento: "1988-04-12", dataAdmissao: "2010-03-07", telefone: null, email: null, estadoCivil: "CASADO", escolaridade: "MEDIO_COMPLETO", sexo: "F",
  cpfMascarado: "***.456.789-**", extensao: null, fotoUrl: null, motivoSaida: null, dataSaida: null, nomeMae: "Maria Teste", nomePai: "José Teste", menorDeIdade: false
}, extra);
const PESSOAS = [pessoa(4101, "Ana Paula Teste"), pessoa(4102, "Bruno Teste Lima", { sexo: "M", departamentoId: 2 }), pessoa(4103, "Carla Teste Souza", { situacaoMembro: "CONGREGADO" })];
const preCad = (id, nome, situacao, extra = {}) => Object.assign({
  preCadastroId: id, origem: "SITE", congregacaoId: 7, congregacao: "Vila Nova", nome, cpfMascarado: "***.111.222-**", email: null, telefone: null, dataNascimento: "1999-01-01",
  sexo: "F", situacao, pendencias: [], matricula: null, repetido: null, criadoEm: "2026-12-11T12:00:00Z", decididoEm: null, versao: "1", podeResolver: true, pedidoPessoa: null
}, extra);
const dupla = (a, b, onde, marcada, nomeA, nomeB) => ({
  a, b, tipo: marcada ? "MARCADA" : "NOME_NASCIMENTO", onde, quemJunta: onde === "AREAS" ? "GERAL" : onde === "CONGREGACOES" ? "AREA" : "CONGREGACAO", podeJuntar: true, marcada,
  motivo: marcada ? "marcada pela secretaria" : "o mesmo nome e o mesmo nascimento",
  pessoas: [{ matricula: a, nome: nomeA, congregacao: "Vila Nova", nascimento: "1970-05-05" }, { matricula: b, nome: nomeB, congregacao: onde === "MESMA" ? "Vila Nova" : "Jardim das Flores", nascimento: "1970-05-05" }]
});
// a "foto" de quem tem: um retângulo azul desenhado aqui mesmo (nenhuma imagem de gente)
const FOTO = "/api/foto-de-teste.svg";
const FOTO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="96"><rect width="76" height="96" fill="#93b4f5"/></svg>';
const naFila = (membroId, nome, extra = {}) => Object.assign({ membroId, nome, tipo: "MEMBRO", motivo: "NOVA", detalhe: "nova · entrou em 07/03/2010", bloqueada: false, soGeral: false, semFoto: false }, extra);
const modelo = (modeloId, nome, publico, ativo, usadoPor) => ({ modeloId, nome, publico, ativo, desenho: null, arteFrente: null, arteVerso: null, versao: "1", usadoPor });

// a importação do sistema pago (só a Geral): a prévia (o passo 2) ou a feita (o resultado); as listas sem CPF nem contato
const resumoImp = (extra = {}) => Object.assign({
  total: 210, vazias: 0, totalColunas: 11, novas: 205, quadros: { comMatricula: 202, acertar: 2, repetidas: 1 }, congregacoesReconhecidas: 3, jaExistem: 0,
  primeiraMatriculaNova: 5001, problemas: 5, numeroNovo: 2, possivelRepetida: 1, semCongregacao: 0, separador: ";",
  colunas: { lista: [{ indice: 0, coluna: "MATRICULA", campo: "matricula" }, { indice: 1, coluna: "NOME", campo: "nome" }], escolhidas: true }, avisosGerais: []
}, extra);
const itemImp = (linha, nome, extra) => Object.assign({ linha, matricula: "0", nome, acao: "NOVA", matriculaFinal: null, motivos: [],
  detalhe: { motivoNumero: "ZERO", dono: null, repetidaDe: null, recebe: 5000 + linha, prevista: true } }, extra);
// o passo 1 (o portão de 15/12, B-1): a planilha de 8 colunas, todas das de sempre; a prévia liga cada coluna ao campo que a Geral escolheu
const COLUNAS8 = ["MATRICULA", "NOME", "CPF", "NASCIMENTO", "SEXO", "ESTADO_CIVIL", "IGREJA", "TELEFONE"];
const CAMPOS8 = [["matricula", "Matrícula"], ["nome", "Nome"], ["cpf", "CPF"], ["dataNascimento", "Nascimento"], ["sexo", "Sexo"], ["estadoCivil", "Estado civil"],
  ["igreja", "Congregação"], ["telefone", "Celular"]].map(([campo, rotulo]) => ({ campo, rotulo, padrao: true }));
const lista8 = (escolha) => COLUNAS8.map((coluna, indice) => ({ indice, coluna, campo: escolha ? escolha[indice] ?? null : CAMPOS8[indice].campo }));
function estadoImp(feita, passo1) {
  if (passo1) return { feita: false, emAndamento: false, restantes: null, retrato: null, campos: CAMPOS8, guarda: { diasPrevia: 7, diasFora: 30 }, importacao: null };
  if (!feita) return { feita: false, emAndamento: false, restantes: null, retrato: null, campos: [], guarda: { diasPrevia: 7, diasFora: 30 },
    importacao: { importacaoId: 9, situacao: "PREVIA", nomeArquivo: "membros.csv", criadaEm: "2026-10-04T12:00:00Z", confirmadaEm: null, concluidaEm: null, resumo: resumoImp() } };
  return { feita: true, emAndamento: false, restantes: 0, campos: [], guarda: { diasPrevia: 7, diasFora: 30 }, resto: null,
    importacao: { importacaoId: 9, situacao: "CONCLUIDA", nomeArquivo: "membros.csv", criadaEm: "2026-10-03T12:00:00Z", confirmadaEm: "2026-10-03T13:00:00Z", concluidaEm: "2026-10-03T13:20:00Z",
      resumo: resumoImp({ resultado: { importadas: 205, fora: 5, numeroNovo: 2, possivelRepetida: 1, semCongregacao: 0 } }) },
    retrato: { confirmadaPor: "João da Silva", matriculasNovas: { total: 2, de: 5001, ate: 5002 }, quadros: { comMatricula: 202, acertar: 2, repetidas: 1 },
      porArea: [{ area: "Área 3", semCongregacao: false, congregacoes: 2, fichas: 160, completas: 10 }, { area: "Área 5", semCongregacao: false, congregacoes: 1, fichas: 45, completas: 0 }] } };
}

/** o estado de uma página: os pedidos gravados e o que cada rota responde (as provas mudam o que precisarem) */
const CONTATO_MEMBRO = {
  dados: { nome: "Rute Teste Membro", telefone: "63900000000", email: "rute.teste.membro@exemplo.invalid", endereco: "Rua das Acácias de Teste, 100, Setor Sul" },
  campos: [["telefone", "Celular"], ["email", "E-mail"], ["endereco", "Endereço"]].map(([chave, rotulo]) => ({ chave, rotulo, grupo: "Contato", tipo: chave, opcoes: null, modo: "MUDA", sugestaoPendente: false }))
};
function novoEstado() {
  return {
    pedidos: [],
    congs: CONGS,
    fila: [preCad(301, "Débora Teste Fila", "PENDENTE", { pendencias: [{ codigo: "FALTA_NASCIMENTO", rotulo: "Falta a data de nascimento", quem: "a secretaria" }] })],
    sozinhos: [preCad(311, "Elias Teste Sozinho", "ACEITO", { matricula: 4201, decididoEm: HOJE + "T15:00:00" }), preCad(312, "Fabiana Teste Sozinha", "ACEITO", { matricula: 4202, decididoEm: HOJE + "T15:00:00" })],
    duplas: [dupla(4301, 4302, "MESMA", false, "Gabriel Teste", "Gabriel Teste"), dupla(4303, 4304, "CONGREGACOES", true, "Helena Teste", "Helena Teste R."), dupla(4305, 4306, "CONGREGACOES", false, "Igor Teste", "Igor Teste")],
    filaCarteirinhas: [naFila(4101, "Ana Paula Teste"), naFila(4102, "Bruno Teste Lima", { semFoto: true }), naFila(4103, "Carla Teste Souza", { tipo: "CONGREGADO", detalhe: "nova" }),
      naFila(4104, "Davi Teste Conceição dos Santos", { semFoto: true, motivo: "SEGUNDA_VIA", detalhe: "segunda via (perdeu na mudança)" }),
      naFila(4105, "Ester Teste Repetida", { semFoto: true, bloqueada: true, detalhe: "duas fichas a juntar (4105 e 4106)" })],
    modelos: [modelo(51, "Credencial de Membro", "MEMBRO", true, 180), modelo(52, "Credencial de Congregado", "CONGREGADO", true, 40), modelo(53, "Credencial de Obreiro", "OBREIRO", true, 20),
      modelo(54, "Membro 2025", "MEMBRO", false, 0)]
  };
}

const acessoDaPessoa = (estado, id) => (estado.acessos || {})[id] || { estado: "SEM_ACESSO", em: null };
const json = (corpo, status = 200) => ({ status, corpo });
/** a resposta de cada rota de Membros; null = não é desta prova (segue para a API simulada da CSP) */
function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const q = (k) => u.searchParams.get(k);
  const registra = () => estado.pedidos.push({ metodo, caminho: p, busca: u.search, corpo });
  if (p === "/pessoas" && metodo === "GET") {
    registra();
    if (q("resumo")) {
      const id = q("congregacaoId");
      return json({ resumo: resumo(id ? estado.congs.filter((c) => String(c.congregacaoId) === id) : estado.congs) });
    }
    if (q("lista") === "congregacoes") return json({ sucesso: true, congregacoes: estado.congs, matriculasLiberadas: true });
    const mat = q("matricula");
    const PESSOAS_AGORA = PESSOAS.filter((x) => !(estado.excluidas || []).includes(x.membroId));
    const itens = mat ? PESSOAS.filter((x) => String(x.membroId) === mat).concat(mat && !PESSOAS.some((x) => String(x.membroId) === mat) ? [pessoa(Number(mat), "Pessoa Teste " + mat)] : []) : PESSOAS_AGORA;
    // #356: a lista com o acesso de cada um (estado.acessos: matrícula -> { estado, em }), e o filtro
    const acesso = q("acesso");
    if (acesso) {
      const lista = (estado.gente || itens).map((x) => ({ ...x, acesso: acessoDaPessoa(estado, x.membroId) }));
      const vale = lista.filter((x) => acesso === "todos" || (regrasAcesso.FILTROS[acesso] || []).includes(x.acesso.estado));
      return json({ itens: vale, total: vale.length, pagina: 1, porPagina: Number(q("porPagina") || 20) });
    }
    if (mat && estado.gente && estado.gente.some((x) => String(x.membroId) === mat)) return json({ itens: estado.gente.filter((x) => String(x.membroId) === mat), total: 1, pagina: 1, porPagina: 20 });
    return json({ itens, total: itens.length, pagina: 1, porPagina: Number(q("porPagina") || 20) });
  }
  // #356: enviar o acesso por e-mail (a ficha e várias), nos formatos de api/shared/acessoEmailDb.js
  if (p === "/acesso-email") {
    registra();
    const quem = (id) => { const x = (estado.gente || PESSOAS).find((y) => y.membroId === id) || pessoa(id, "Pessoa Teste " + id); const a = acessoDaPessoa(estado, id);
      const outro = (estado.impedem || {})[id] || (a.estado === "CRIOU" ? "já tem senha; se esqueceu, use \"Esqueci a senha\"" : null);
      return { membroId: id, nome: x.nome, congregacao: x.congregacao, email: regrasAcesso.emailCurto(x.email), acesso: a,
        impede: outro || (x.email ? null : "não tem e-mail na ficha"), soFaltaEmail: !outro && !x.email }; };
    const ids = metodo === "GET" ? regrasExcluir.lerMatriculas(q("ids")) : corpo.matriculas;
    if (metodo === "GET") return json({ sucesso: true, pessoas: ids.map(quem), naoAchadas: [] });
    const r = { sucesso: true, enviados: [], naFila: [], naoSairam: [], ficam: [], naoAchadas: [], ate: "2026-10-11" };
    for (const id of ids) {
      const x = quem(id);
      if (x.impede) { r.ficam.push(x); continue; }
      const como = (estado.falham || []).includes(id) ? "NAO_SAIU" : r.enviados.length >= (estado.vagas ?? 10) ? "NA_FILA" : "ENVIADO";
      estado.acessos = { ...estado.acessos, [id]: { estado: como, em: "2026-10-04" } };
      r[{ NAO_SAIU: "naoSairam", NA_FILA: "naFila", ENVIADO: "enviados" }[como]].push(quem(id));
    }
    estado.falham = [];
    return json(r);
  }
  const campo = /^\/pessoas\/(\d+)\/ficha\/campo$/.exec(p);
  if (campo && metodo === "POST" && corpo.campo === "email") {
    registra();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(corpo.valor)) return json({ sucesso: false, mensagem: "E-mail inválido. Confira e tente de novo." });
    if (corpo.valor === "repetido@exemplo.com") return json({ sucesso: false, mensagem: "Este e-mail já está na ficha de Bruno Teste Lima (matrícula 4102)." });
    estado.gente = (estado.gente || PESSOAS).map((x) => (String(x.membroId) === campo[1] ? { ...x, email: corpo.valor } : x));
    return json({ sucesso: true, mensagem: "E-mail salvo.", valor: corpo.valor });
  }
  if (p === "/auth/acesso") {
    registra();
    return corpo.acesso === estado.acessoBom ? json({ sucesso: true, criarSenha: "ACESSO", matricula: 4104, nome: "Sueli Teste Rocha" })
      : json({ sucesso: false, mensagem: "Este botão já foi usado ou venceu. Se você já criou a sua senha, entre aqui com a matrícula e a senha. Se não, peça um novo à secretaria." });
  }
  if (p === "/auth/criar-senha") { registra(); return json({ sucesso: true, token: "tok-membro-simulado", nome: "Sueli Teste Rocha", permissoes: [], nivel: null, escopo: null, geral: false, matricula: 4104, termosPendentes: [] }); }
  // a conferência ao digitar do cadastro novo: o CPF só pela forma (aqui, o de números repetidos é o inválido)
  if (p === "/cadastro/conferir") { registra(); return json({ sucesso: true, cpf: { situacao: !corpo.cpf ? "SEM_CPF" : /^(\d)\1{10}$/.test(corpo.cpf) ? "INVALIDO" : "LIVRE" }, parecidos: [], repetidos: [], bloqueia: false }); }
  // #341: excluir a ficha que não devia ter entrado (a rota de verdade só responde à Geral; com `semExclusao`, o prazo já passou)
  if (p === "/excluir-fichas") {
    registra();
    const base = { sucesso: true, pode: !estado.semExclusao, ate: regrasExcluir.ATE, maximo: estado.maximoExcluir || regrasExcluir.MAXIMO, motivos: regrasExcluir.MOTIVOS };
    const nomes = (ids) => ids.map((id) => ({ membroId: id, nome: (PESSOAS.find((x) => x.membroId === id) || { nome: "Pessoa Teste " + id }).nome, congregacao: "Vila Nova", impede: (estado.seguram || {})[id] || [], naTrilha: (estado.mexidas || []).includes(id) }));
    if (metodo === "GET") return json(q("ids") && base.pode ? { ...base, fichas: nomes(regrasExcluir.lerMatriculas(q("ids"))), naoAchadas: estado.sumiram || [] } : base);
    if (corpo.senha !== "senha-de-mentira") return json({ sucesso: false, mensagem: "Senha errada. Confira e tente de novo." }, 422);
    estado.excluidas = corpo.matriculas;
    return json({ sucesso: true, excluidas: corpo.matriculas, ficam: [], naoAchadas: [] });
  }
  // a aba Auditoria: a linha de quem teve a matrícula antes (a ficha excluída) e a da pessoa nova
  if (p === "/auditoria") return json([{ auditId: 2, tabela: "MembroReferencia", registroId: 4102, fichaExcluida: false, acao: "Cadastrou pessoa", usuarioId: 1, usuarioNome: "Secretária Teste", dataHora: "2027-01-05T12:00:00" },
    { auditId: 1, tabela: "MembroReferencia", registroId: 4102, fichaExcluida: true, acao: "Atualizou pessoa", usuarioId: 1, usuarioNome: "Secretária Teste", dataHora: "2027-01-04T12:00:00" }]);
  let m = /^\/pessoas\/(\d+)$/.exec(p);
  if (m && metodo === "GET") { registra(); return json({ cpf: q("ver") === "cpf" ? "123.456.789-09" : null }); }
  m = /^\/pessoas\/(\d+)\/linha-do-tempo$/.exec(p);
  if (m) {
    registra();
    return json({ membroId: Number(m[1]), nome: "Ana Paula Teste", eventos: [{ data: "2010-03-07", tipo: "ADMISSAO", categoria: "IGREJA", titulo: "Entrou no rol", detalhe: "por batismo" }], total: 1, pagina: 1, porPagina: 200,
      vidaEspiritual: { conversao: { data: "2005-06-01" }, batismoAguas: { data: "2010-03-07", local: "Vila Nova" }, batismoEspiritoSanto: { data: "2011-08-15" }, procedencia: { formaAdmissao: "BATISMO", dataAdmissao: "2010-03-07" } } });
  }
  if (p === "/estrutura-mapa/escolher") { registra(); return json({ bairros: [{ bairroId: 1, nome: "Bairro Teste Norte" }, { bairroId: 2, nome: "Vila Teste Rural", rural: true }] }); }
  if (/^\/estrutura-mapa\/membro\/\d+$/.test(p)) { registra(); return json({ membro: { lat: -6.07, lng: -49.9, origem: "CASA" }, bairro: null, bairros: [{ bairroId: 1, nome: "Bairro Teste Norte", lat: -6.07, lng: -49.9 }, { bairroId: 2, nome: "Vila Teste Rural", lat: -6.09, lng: -49.88 }] }); }
  if (/^\/pessoas\/\d+\/ficha\/(campos|alteracoes)$/.test(p)) { registra(); return json(p.endsWith("campos") ? { membroId: 4101, papel: "GERAL", emProcessoDeCargo: false, campos: estado.camposFicha || [] } : { itens: [], total: 0 }); }
  if (p === "/pre-cadastros" && metodo === "GET") {
    registra();
    const itens = q("caixa") === "fila" ? estado.fila : q("caixa") === "sozinhos" ? estado.sozinhos : [];
    return json({ itens, total: itens.length, ...(q("caixa") === "sozinhos" ? { hoje: itens.length } : {}) });
  }
  // as saídas do mês, como a Geral recebe (#78); a prova delas é a prova-saidas.js
  if (p === "/saidas-do-rol" && metodo === "GET") { registra(); const numeros = { total: 11, aplicativo: 7, secretaria: 2, abandono: 1, falecimento: 1 }; return json({ hoje: "2026-10-04", mes: "2026-10", numeros, areas: [{ nome: "Área 3", ...numeros }] }); }
  if (p === "/transferencias" && metodo === "GET") { registra(); return json({ itens: [], total: 0, congregacoes: estado.congs }); }
  if (p === "/fichas-repetidas" && metodo === "GET") { registra(); return json({ itens: estado.duplas, total: estado.duplas.length, escopo: estado.escopoRep || { nivel: "AREA", area: "Área 3", congregacao: null, congregacoes: 2 } }); }
  if (p === "/fichas-repetidas/numeros") { registra(); return json({ itens: estado.numeros || [], total: (estado.numeros || []).length, ondeEstao: [] }); }
  if (p === "/fichas-repetidas/juncoes") { registra(); return json({ itens: estado.juncoes || [], total: (estado.juncoes || []).length, diasParaDesfazer: 30 }); }
  if (p === "/fichas-repetidas/comparar") {
    registra();
    const lado = (matricula, nome, congregacao) => ({ matricula, nome, congregacao, criadaEm: "2026-01-10" });
    const c = (campo, rotulo, fica, sai) => ({ campo, rotulo, grupo: "Dados", fica, sai, sugerido: "FICA", pode: true, motivo: null });
    return json({ fica: lado(4301, "Gabriel Teste Conceição dos Santos", "Vila Nova"), sai: lado(4302, "Gabriel Teste", "Jardim das Flores"), iguais: 9, bloqueios: [], podeJuntar: true, versao: "v1",
      campos: [c("nome", "Nome completo", "Gabriel Teste Conceição dos Santos", "Gabriel Teste"), c("congregacao", "Congregação", "Vila Nova", "Jardim das Flores"), c("email", "E-mail", "gabriel.teste@exemplo.invalid", null)] });
  }
  if (p === "/fichas-repetidas/alerta") { registra(); return json({ precisaConfirmar: false }); }
  if (p === "/fichas-repetidas/pendencias") { registra(); return json({ pendencias: [], impressaoFisicaBloqueada: false }); }
  if (p === "/fila-aprovacoes") { registra(); return json(estado.sugestoes || []); }
  if (p === "/arrolamento" && metodo === "GET") { registra(); return json({ andamento: { vieram: 0, completadas: 0, faltam: 0 }, veioEm: null, porCongregacao: [], proximas: [], porArea: null, semCongregacao: 0 }); }
  if (p === "/arrolamento/ficha") {
    registra();
    const mat = Number(q("matricula") || 4401);
    const ficha = { matricula: mat, nome: mat === 4401 ? "Joana Teste Arrol" : "Lucas Teste Arrol", nascimento: "1980-02-02", idade: 46, sexo: mat === 4401 ? "F" : "M", congregacaoId: 7,
      congregacao: "Vila Nova", departamento: "Círculo de Oração", formaAdmissao: null, dataAdmissao: null, funcao: null };
    return json({ ficha, proxima: mat === 4401 ? { matricula: 4402, nome: "Lucas Teste Arrol" } : null, andamento: { vieram: 10, completadas: 3, faltam: 7 } });
  }
  if (p === "/catalogos/departamentos") { registra(); return json([{ departamentoId: 1, nome: "Círculo de Oração" }, { departamentoId: 2, nome: "União de Mocidade" }]); }
  if (p === "/carteirinhas/modelos" && metodo === "GET") { registra(); return json({ modelos: estado.modelos }); }
  if (p === "/carteirinhas/resumo") {
    registra();
    return json({ congregacoes: estado.congs.map((c) => ({ congregacaoId: c.congregacaoId, congregacao: c.nome, area: c.areaNome, prontas: 5, bloqueadas: 0 })), prontas: 15, bloqueadas: 0, repetidas: 0, numeros: 0, geral: estado.carteirinhasGeral !== false });
  }
  // #119: a lista para imprimir de Vila Nova (duas pessoas sem foto, uma bloqueada), o preparar, o confirmar e a carteirinha da ficha
  if (p === "/foto-de-teste.svg") return { status: 200, texto: FOTO_SVG, tipo: "image/svg+xml" };
  if (p === "/carteirinhas/fila") { registra(); return json({ itens: estado.filaCarteirinhas }); }
  if (p === "/carteirinhas/preparar" && metodo === "POST") {
    registra();
    const dono = (id) => estado.filaCarteirinhas.find((x) => x.membroId === id) || { nome: "Bruno Teste Lima", tipo: "MEMBRO", semFoto: true };
    return json({ cartoes: corpo.membroIds.map((id) => ({ membroId: id, nome: dono(id).nome, nascimento: "1988-04-12", matricula: id, mae: "Maria Teste", pai: "José Teste", tipo: dono(id).tipo,
      tipoRotulo: "Membro", modeloId: 51, foto: dono(id).semFoto ? null : FOTO, qrSvg: null })), recusadas: [], material: corpo.material, mensagem: "",
    modelos: [Object.assign({}, estado.modelos[0], { desenho: desenhoPadrao("MEMBRO") })] });
  }
  if (p === "/carteirinhas/confirmar" && metodo === "POST") { registra(); return json({ registradas: corpo.membroIds, recusadas: [], mensagem: "Registradas." }); }
  m = /^\/carteirinhas\/ficha\/(\d+)$/.exec(p);
  if (m) {
    registra();
    return json({ carteirinha: { membroId: Number(m[1]), nome: "Bruno Teste Lima", tipo: "MEMBRO", tipoRotulo: "Membro", impressoes: [], pedido: null, podeImprimir: true, porQueNao: null,
      precisaDeNova: true, congregacaoId: 7, podePedirSegundaVia: true, semFoto: m[1] === "4102" } });
  }
  m = /^\/carteirinhas\/ativar\/(\d+)$/.exec(p);
  if (m && metodo === "POST") {
    registra();
    const alvo = estado.modelos.find((x) => x.modeloId === Number(m[1]));
    estado.modelos = estado.modelos.map((x) => (x.publico === alvo.publico ? Object.assign({}, x, { ativo: x.modeloId === alvo.modeloId }) : x));
    return json({ mensagem: `"${alvo.nome}" passa a sair para os membros.` });
  }
  if (p === "/importacao-membros") { registra(); const e = estadoImp(!!estado.importacaoFeita, !!estado.passo1); if (estado.situacoes) e.importacao.resumo.situacoes = estado.situacoes; return json(e); }
  if (p === "/importacao-membros/previa" && metodo === "POST") {
    registra();
    return json({ importacaoId: 9, resumo: resumoImp({ totalColunas: 8, colunas: { lista: lista8(corpo && corpo.colunas), escolhidas: true } }) });
  }
  if (p === "/importacao-membros/lista") {
    registra();
    const itens = q("filtro") === "repetidas"
      ? [itemImp(40, "Quitéria Teste Planilha", { detalhe: { motivoNumero: null, dono: null, repetidaDe: { linha: 12, matricula: null, nome: "Quitéria Teste" }, recebe: null, prevista: false } })]
      : [itemImp(7, "Otávio Teste Planilha"), itemImp(9, "Priscila Teste Planilha")];
    return json({ total: itens.length, pagina: 1, porPagina: 100, itens });
  }
  if (p === "/importacao-membros/lista.csv") { registra(); return { status: 200, texto: "linha;nome;o que aconteceu\n7;Otávio Teste Planilha;matrícula nova\n", tipo: "text/csv; charset=utf-8" }; }
  // a minha vida (o membro comum)
  if (p === "/carteirinhas/minha") {
    registra();
    return json({ carteirinha: { nome: "Rute Teste Membro", matricula: 4501, tipo: "MEMBRO", tipoRotulo: "Membro", cargo: null, funcao: null, congregacao: "Vila Nova", area: "Área 3",
      membroDesde: "2015-05-05", situacao: "EM_COMUNHAO", exerceCargo: null, foto: null, qrSvg: FOTO_SVG, url: "https://exemplo.invalid/conferir" } });
  }
  if (/^\/meus-dados\//.test(p) && metodo === "GET") { registra(); return json(estado.contatoMembro ? CONTATO_MEMBRO : { dados: { nome: "Rute Teste Membro" }, campos: [] }); }
  if (/^\/minha-linha-do-tempo\//.test(p)) { registra(); return json({ membroId: 4501, nome: "Rute Teste Membro", congregacao: "Vila Nova", situacao: "EM_COMUNHAO", dataAdmissao: "2015-05-05", eventos: [], total: 0, vidaEspiritual: null }); }
  if (/^\/solicitacoes-edicao\//.test(p) && metodo === "GET") { registra(); return json([]); }
  if (/^\/minha-transferencia\//.test(p) && metodo === "GET") { registra(); return json({ congregacaoAtual: "Vila Nova", pedidos: [], congregacoes: estado.congs.map((c) => ({ congregacaoId: c.congregacaoId, nome: c.nome })) }); }
  if (/^\/meus-vinculos\//.test(p)) { registra(); return json([]); }
  return null;
}

module.exports = { novoEstado, responder, pessoa };
