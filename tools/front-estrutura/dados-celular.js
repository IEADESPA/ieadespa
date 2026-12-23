// dados-celular.js — as respostas de mentira (nomes e números inventados) das rotas que as telas da Estrutura leem, nos formatos reais
// (front/src/estrutura/tipos.ts, agenda.ts, igrejas.ts e mapa.ts), para a prova-celular.js. Cada pedido fica gravado em `estado.pedidos`.
"use strict";

// "hoje": o relógio do equipamento da CSP é fixo em 04/10/2026 (tools/csp-e2e/instrumento.js); fora de dezembro, o painel do local é o da r36
const HOJE = "2026-10-04";
const AREA1 = { id: 1, nome: "Área 1" }, AREA2 = { id: 2, nome: "Área 2" };
const CONGS = {
  1: { id: 1, nome: "Sede", numero: 1, area: AREA1, site: "ieadespa.org.br/sede", bairro: "Centro", bairroId: 30 },
  7: { id: 7, nome: "Vila Nova", numero: 7, area: AREA2, site: "ieadespa.org.br/vila-nova", bairro: "Vila Nova", bairroId: 31 },
  9: { id: 9, nome: "Monte Sião", numero: 9, area: AREA2, site: "ieadespa.org.br/monte-siao", bairro: "Liberdade", bairroId: 32 },
  12: { id: 12, nome: "Cidade Jardim", numero: 12, area: AREA2, site: null, bairro: "Cidade Jardim", bairroId: 33 }
};
const curta = (c) => ({ id: c.id, nome: c.nome, numero: c.numero, areaId: c.area.id, areaNome: c.area.nome });

/** o GET estrutura/inicio de cada nível (Inicio) */
const INICIO = {
  local: { hoje: HOJE, nivel: "local", escopo: "Congregação Vila Nova · nº 7", congregacoes: [curta(CONGS[7])], areas: [], assinante: null },
  area: { hoje: HOJE, nivel: "area", escopo: "Área 2 · 3 congregações", congregacoes: [7, 9, 12].map((i) => curta(CONGS[i])), areas: [{ id: 2, nome: "Área 2", congregacoes: 3 }], assinante: null },
  geral: { hoje: HOJE, nivel: "geral", escopo: "Secretaria Geral · 4 congregações", congregacoes: [1, 7, 9, 12].map((i) => curta(CONGS[i])),
    areas: [{ id: 1, nome: "Área 1", congregacoes: 1 }, { id: 2, nome: "Área 2", congregacoes: 3 }], assinante: null }
};

const linha = (cargoId, posicao, rotulo, nome, extra = {}) => Object.assign({ cargoId, posicao, rotulo, cobrado: true, vago: !nome, ...(nome ? { membroId: 9000 + cargoId * 10 + posicao, nome, ate: "2026-12-31" } : { vagoDesde: "2026-09-30", quemSaiu: "Marcos Teste", podePreencher: true }) }, extra);
/** o GET estrutura/congregacoes/{id} (FichaCongregacao) */
function ficha(id, semDirigente = false) {
  const c = CONGS[id];
  if (!c) return null;
  return {
    congregacao: { id: c.id, nome: c.nome, ativa: true, numero: c.numero, area: c.area, abertaEm: "1998-03-14", fundacaoAno: null, conferidoEm: "2026-05-14",
      endereco: "Rua Sete, 410", bairro: c.bairro, cidade: "Parauapebas", estado: "PA", cep: "68515-000", telefone: "(94) 90000-0007", site: c.site, horariosTexto: null },
    ano: 2026,
    diretoria: { linhas: [linha(1, 1, "Dirigente", semDirigente ? null : "Pr. Abel Teste"), linha(2, 1, "1º secretário", "Débora Teste"), linha(3, 1, "1º tesoureiro", null), linha(3, 2, "2º tesoureiro", "Sueli Teste")], vagos: 1 },
    pontos: [{ id: 51, nome: "Ponto Altamira", bairro: "Altamira", diaSemana: 4, hora: "19:30", endereco: "na casa da irmã Lúcia Teste", responsavel: "Dc. Otávio Teste" }],
    pessoas: { membros: 312, emComunhao: 296, congregados: 41, criancas: 58 },
    cultos: [{ dia: 0, hora: "08:30", nome: "Escola Bíblica Dominical" }, { dia: 0, hora: "18:00", nome: "Culto da família" }, { dia: 2, hora: "19:30", nome: "Culto de oração" }]
  };
}

/** o GET estrutura-agenda/endereco/{id} (FormEndereco da aba "Endereço e site"): "Quem mudou o endereço" vem só para a Geral */
function endereco(id, nivel) {
  const c = CONGS[id];
  return Object.assign({ endereco: "Rua Sete, 410", bairroId: c.bairroId, bairro: c.bairro, cidade: "Parauapebas", estado: "PA", cep: "68515-000", telefone: "(94) 90000-0007",
    mapsUrl: "https://www.google.com/maps/@-6.0600,-49.9000,17z", temLugar: true, podeMudarLink: nivel === "geral", pedido: null, recusa: null },
  nivel === "geral" ? { quemMudou: [{ quando: "2026-09-20", quem: "Débora Teste", oQue: "o telefone" }, { quando: "2026-08-02", quem: "Secretaria Geral", oQue: "o link do mapa" }] } : {});
}
const BAIRROS = Object.values(CONGS).map((c) => ({ bairroId: c.bairroId, nome: c.bairro, rural: false }));

const aviso = (chave, icone, tom, titulo, sub, meu, acao, etiqueta = null) => ({ chave, icone, tom, titulo, sub, meu, acao, etiqueta });
const CHAVE_VAGO = "vago:C:7:3:1";
/** o GET estrutura/painel de cada nível (Painel) */
const PAINEL = {
  local: {
    hoje: HOJE, nivel: "local", onde: "em Vila Nova",
    numeros: { vagos: 1, semDirigente: 0, termos: 1, paraConferir: 1, vencem: 5, renovados: null, comGente: { feitos: 6, total: 7 } },
    precisa: [
      aviso(CHAVE_VAGO, "maleta", "verm", "1º tesoureiro vago", "desde 30/09 · o cargo do Marcos Teste acabou", true, { rotulo: "Resolver", tela: "resolver", chave: CHAVE_VAGO }),
      aviso("termo:8802", "doc", "ouro", "O termo do 2º secretário", "o Paulo Teste ainda não aceitou", true, { rotulo: "Lembrar", tela: "lembrar", mandatoId: 8802 }),
      aviso("cultos:7", "relogio", "ouro", "Cultos e pontos de culto", "conferidos em 14/05 · passou dos 6 meses", true, { rotulo: "Conferir", tela: "cultos", congregacaoId: 7 })
    ],
    resolver: [{
      chave: CHAVE_VAGO, titulo: "1º tesoureiro vago: o que fazer", desde: "desde 30/09",
      passos: [
        { titulo: "A 2ª tesoureira, Sueli Teste, passa a 1ª", sub: "com a sua confirmação; ela assina o termo de posse de 1ª tesoureira", subCurto: "com a sua confirmação e o termo de posse",
          acao: { rotulo: "Passar a 1ª", tela: "subir", mandatoId: 8801 } },
        { titulo: "Escolher o novo 2º tesoureiro", sub: "depois do passo 1 · só membro com 90 dias ou mais", depois: true }
      ],
      nota: "Enquanto isso, o Financeiro de Vila Nova não para: a Sueli continua lançando, porque o 1º e o 2º têm o mesmo perfil. Quem saiu não recebe o cargo de volta.",
      notaCurta: "Enquanto isso, a Sueli continua lançando: o 1º e o 2º têm o mesmo perfil.",
      botao: "Passar a Sueli a 1ª"
    }],
    virada: null, congregacoes: null, areas: null
  },
  area: {
    hoje: HOJE, nivel: "area", onde: "na Área 2",
    numeros: { vagos: 2, semDirigente: 1, termos: 3, paraConferir: 2, vencem: 0, renovados: null, comGente: null },
    precisa: [aviso("dir:9", "igreja", "verm", "Dirigente vago", "Monte Sião · desde 01/09 · o pastor de área ou a Geral põe", true, null)],
    resolver: [], virada: null,
    congregacoes: [
      { id: 9, numero: 9, nome: "Monte Sião", texto: "sem dirigente · 1 vago", curto: "sem dirigente", etiqueta: { texto: "sem dirigente", tom: "verm" }, emDia: false },
      { id: 7, numero: 7, nome: "Vila Nova", texto: "1 vago · 1 termo pendente", curto: "1 vago", etiqueta: { texto: "1 vago", tom: "verm" }, emDia: false }
    ],
    areas: null
  },
  geral: {
    hoje: HOJE, nivel: "geral", onde: "na igreja toda",
    numeros: { vagos: 4, semDirigente: 1, termos: 5, paraConferir: 3, vencem: 0, renovados: { feitos: 12, total: 45 }, comGente: null },
    precisa: [], resolver: [], virada: null, congregacoes: null,
    areas: [{ id: 1, nome: "Área 1", vagos: 1, semDirigente: 0, termos: 2, paraConferir: 1, renovados: { feitos: 4, total: 9 } },
      { id: 2, nome: "Área 2", vagos: 3, semDirigente: 1, termos: 3, paraConferir: 2, renovados: { feitos: 8, total: 36 } }]
  }
};

/** o GET estrutura/subir/{mandatoId} (TelaDoSubir): o "O 2º passa a 1º" que o "o que fazer" abre */
const SUBIR = {
  titulo: "A 2ª tesoureira passa a 1ª", sub: "Vila Nova · o 1º tesoureiro acabou em 30/09",
  sobe: { mandatoId: 8801, nome: "Sueli Teste", sub: "2ª tesoureira desde 2025" }, de: "2ª tesoureira", para: "1ª tesoureira", ate: "2026-12-31",
  confirmo: "Confirmo que a Sueli Teste passa a 1ª tesoureira", termo: null, vai: [{ icone: "check", forte: "A Sueli passa a 1ª,", texto: "até 31/12/2026." }],
  nota: "Depois, escolha o novo 2º tesoureiro.", botao: "Passar a Sueli a 1ª", lugar: { tipo: "CONGREGACAO", id: 7, nome: "Vila Nova" }
};

/** o GET estrutura-agenda/padrao (AgendaPadrao): o rascunho com 3 mudanças (a hora da oração da Sede, um culto que sai e o tipo do 4º domingo) */
const culto = (chave, dia, hora, nome, paraQuem, porDomingo = false, mudanca = null) => ({ chave, dia, hora, nome, paraQuem, porDomingo, mudanca });
const MUDANCAS = [
  { chave: "qua-oracao", tipo: "HORA", era: "19h30", texto: "o culto de oração de quarta, só da Sede, passa das 19h30 para as 19h" },
  { chave: "sab-doutrina", tipo: "SAI", texto: "sai o culto de doutrina de sábado, só da Sede" },
  { qual: "4", tipo: "TIPO", texto: "o 4º domingo, na Sede, passa a ser Culto da vitória" }
];
const AGENDA = {
  hoje: HOJE, rascunho: true,
  semana: [culto("dom-ebd", 0, "08:30", "Escola Bíblica Dominical", "TODAS"), culto("dom-familia", 0, "18:00", "Culto de domingo", "TODAS", true),
    culto("ter-oracao", 2, "19:30", "Culto de oração", "CONG"), culto("qua-oracao", 3, "19:00", "Culto de oração", "SEDE", false, MUDANCAS[0]),
    culto("qui-ensino", 4, "19:30", "Culto de ensino", "TODAS")],
  domingos: { 1: { sede: "Santa Ceia", cong: "Santa Ceia", tardeHora: null, tardeNome: null }, 2: { sede: "Culto da família", cong: "Culto da família", tardeHora: null, tardeNome: null },
    3: { sede: "Culto de missões", cong: "Culto de missões", tardeHora: null, tardeNome: null }, 4: { sede: "Culto da vitória", cong: "Culto evangelístico", tardeHora: null, tardeNome: null },
    ULTIMO: { sede: "Culto de louvor", cong: "Culto de louvor", tardeHora: null, tardeNome: null } },
  mudancas: MUDANCAS,
  ultimaMandada: { versaoId: 3, valeDesde: "2026-09-06", mandadaEm: "2026-09-01" }, valeDesde: "2026-10-11", pedidos: 2, igrejas: { sede: true, congregacoes: 44 },
  ceias: [], comoFica: [],
  regra: { regraId: null, porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: "na Sede", valeDesde: null, salva: false,
    texto: "4 por ano, a cada 3 meses, desde fevereiro · no sábado antes do último domingo · às 19h, na Sede" }
};

// o mapa da congregação de quem tem só a Estrutura (o portão, I-4, 15/12/2026): sem os membros (nem nome, nem casa), com a contagem e a marca
const mapaSemMembros = (id) => ({ congregacao: { id, nome: (CONGS[id] || CONGS[7]).nome, lat: -6.07, lng: -49.9 }, membros: [], membrosOcultos: true,
  resumo: { total: 64, naCasa: 20, meioDoBairro: 40, semBairro: 4, bairroSemPonto: 0 }, pontos: [], igrejas: [], raioKm: 1.5, bairros: [] });

const json = (corpo, status = 200) => ({ status, corpo });
function novoEstado(nivel) { return { nivel, pedidos: [] }; }

/** responde o pedido `metodo` `u` (URL) das rotas da Estrutura; null = não é daqui (a casca responde) */
function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const registra = () => estado.pedidos.push({ metodo, caminho: p, busca: u.search, corpo });
  const n = estado.nivel;
  if (p === "/estrutura/inicio") { registra(); return json({ sucesso: true, ...INICIO[n] }); }
  if (p === "/estrutura/painel") { registra(); return json(PAINEL[n]); }
  let m = /^\/estrutura\/congregacoes\/(\d+)$/.exec(p);
  if (m) { registra(); const f = ficha(Number(m[1]), !!estado.semDirigente); return f ? json(f) : json({ sucesso: false, mensagem: "Não encontrada." }, 404); }
  m = /^\/estrutura-igrejas\/troca\/(\d+)$/.exec(p);
  if (m) { registra(); return json({ hoje: HOJE, troca: null }); }
  m = /^\/estrutura-igrejas\/chegaram\/(\d+)$/.exec(p);
  if (m) { registra(); return json({ hoje: HOJE, chegada: null }); }
  m = /^\/estrutura-agenda\/endereco\/(\d+)$/.exec(p);
  if (m && metodo === "GET") { registra(); return json(endereco(Number(m[1]), n)); }
  if (p === "/estrutura-mapa/escolher") { registra(); return json({ bairros: BAIRROS }); }
  m = /^\/estrutura-mapa\/congregacao\/(\d+)$/.exec(p);
  if (m) { registra(); return json(mapaSemMembros(Number(m[1]))); }
  m = /^\/estrutura\/subir\/(\d+)$/.exec(p);
  if (m && metodo === "GET") { registra(); return json(SUBIR); }
  if (p === "/estrutura-agenda/padrao") { registra(); return json(AGENDA); }
  if (p.startsWith("/estrutura")) { registra(); return json({ sucesso: false, mensagem: "Rota sem dado de mentira na prova." }, 404); }
  return null;
}

module.exports = { endereco, novoEstado, responder, HOJE, CONGS, MUDANCAS };
