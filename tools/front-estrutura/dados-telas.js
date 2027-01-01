// dados-telas.js — as respostas de mentira (nomes e números inventados) das telas da 2ª passada do celular (#163, 17/12/2026), nos formatos reais
// (front/src/estrutura/tipos.ts, agenda.ts, igrejas.ts e mapa.ts), para a prova-telas.js. O que não é daqui cai no dados-celular.js (a 1ª passada).
// Cada pedido fica gravado em `estado.pedidos`.
"use strict";
const base = require("./dados-celular.js");
const A = require("../../api/shared/estruturaAgenda.js");   // o texto do próprio servidor, não uma cópia
const { GERAL_FALTA, AREA_FALTA } = require("../../api/shared/estruturaVago.js");   // os textos de "O que falta" são os do servidor, não uma cópia
const { HOJE, CONGS } = base;
const json = (corpo, status = 200) => ({ status, corpo });

// ---------------------------------------------------------------- os cultos e pontos de culto (agenda.ts)
const padrao = (chave, dia, hora, nome, paraQuem, extra = {}) => Object.assign({ chave, dia, hora, nome, paraQuem, porDomingo: false, eraHora: hora, eraDia: dia,
  mudou: false, naoFaz: false, tipos: {}, pedido: null, recusa: null }, extra);
const domingo = (data, qual, nome) => ({ data, qual, hora: "18:00", nome, mudado: false, alternativo: false, ceiaGeral: null, tarde: null });
const MES = { mes: "Outubro de 2026", curto: "outubro", domingos: [domingo("2026-10-04", "1", "Santa Ceia"), domingo("2026-10-11", "2", "Culto da família"),
  domingo("2026-10-18", "3", "Culto de missões"), domingo("2026-10-25", "ULTIMO", "Culto de louvor")] };
const ponto = (id, bairro, dia, responsavel) => ({ id, nome: `Ponto ${bairro}`, bairro, dia, hora: "19:30", endereco: `Rua ${id}, casa de irmão Teste`,
  responsavel: { membroId: 9500 + id, nome: responsavel } });
/** o GET estrutura-agenda/congregacao/{id} (CultosCongregacao) */
function cultos(id) {
  const c = CONGS[id];
  if (!c) return null;
  return {
    hoje: HOJE,
    congregacao: { id: c.id, nome: c.nome, numero: c.numero, ehSede: id === 1, conferidoEm: "2026-05-14", area: c.area, site: c.site },
    temAgenda: true, valeDesde: "2026-09-06",
    padrao: [padrao("dom-ebd", 0, "08:30", "Escola Bíblica Dominical", "TODAS"),
      padrao("ter-oracao", 2, "19:30", "Culto de oração", "CONG", { recusa: { resumo: "passar para as 19h", motivo: "a hora vale para todas as congregações", em: "2026-09-10" } }),
      padrao("qui-ensino", 4, "19:30", "Culto de ensino", "TODAS", { pedido: { pedidoId: 41, oQue: "HORA", etiqueta: "pediu 20h", resumo: "passar para as 20h", pedidoEm: "2026-09-28" } }),
      // só da Sede ou só das congregações, com o pedido esperando: a etiqueta do celular mostra o pedido, e a linha de baixo diz de quem é o culto (#204)
      padrao("sex-doutrina", 5, "19:30", "Culto de doutrina", id === 1 ? "SEDE" : "CONG", { pedido: { pedidoId: 42, oQue: "HORA", etiqueta: "pediu 19h", resumo: "passar para as 19h", pedidoEm: "2026-09-29" } })],
    fora: [{ dia: 3, nome: "Culto de oração" }],
    mes: MES, proximos: [MES], fds: null, ceiaAvulsa: null,
    acrescentados: [{ id: 61, dia: 6, hora: "19:00", nome: "Culto de jovens", repete: "1", repeteTexto: "no 1º sábado", criadoEm: "2026-08-20" }],
    pontos: [ponto(51, "Altamira", 4, "Dc. Otávio Teste"), ponto(52, "Liberdade", 5, "Pb. Rui Teste"), ponto(53, "Beira Rio", 2, "Ev. Caio Teste")],
    site: c.site ? `${c.nome}: domingo, 8h30 · depois, 18h\nterça, 19h30 · quinta, 19h30` : null
  };
}
/** o GET estrutura-agenda/area/{id} (CultosArea): só Vila Nova tem algo; Monte Sião e Cidade Jardim seguem o padrão */
const CULTOS_AREA = { hoje: HOJE, area: { id: 2, nome: "Área 2" }, congregacoes: [
  { id: 7, nome: "Vila Nova", numero: 7, acrescentados: 1, pendentes: 1, aceito: null },
  { id: 9, nome: "Monte Sião", numero: 9, acrescentados: 0, pendentes: 0, aceito: null },
  { id: 12, nome: "Cidade Jardim", numero: 12, acrescentados: 0, pendentes: 0, aceito: null }] };

// ---------------------------------------------------------------- os termos de posse (tipos.ts, guardados.ts)
const assinaturas = [{ papel: "Quem tomou posse", nome: "Teste", quando: "02/10/2026", como: "no celular", feita: true },
  { papel: "Quem deu a posse", nome: "Pr. Abel Teste", quando: "01/10/2026", como: "ao pôr no cargo", feita: true },
  { papel: "Presidente", nome: "Pr. Presidente Teste", quando: "", como: "", feita: false }, { papel: "Secretário Geral", nome: "Sec. Geral Teste", quando: "", como: "", feita: false }];
const resumo = (termoId, pessoa, rotulo, onde, extra = {}) => Object.assign({ termoId, ano: 2026, protocolo: `2026-${termoId}`, codigo: `T${termoId}`, rotulo, onde, cargo: rotulo,
  funcao: rotulo, dirigente: false, mandato: "01/10/2026 a 31/12/2026", inicio: "2026-10-01", fim: "2026-12-31", pessoa, postoPor: "Pr. Abel Teste", postoEm: "01/10/2026",
  aceito: true, aceitoEm: "02/10/2026", aparelho: "celular", feitas: 2, falta: "faltam o Presidente e o Sec. Geral", assinaturas, resumoCurto: null }, extra);
/** o GET termos-posse/lista (TermosDoNivel) da congregação: 2 grupos (as diretorias locais e outras funções) */
const TERMOS_LOCAL = { hoje: HOJE, nivel: "local", ano: 2026, lugar: "Vila Nova", numeros: { termos: 4, completos: 1, faltaGeral: 2, esperandoPessoa: 1 }, lista: [
  Object.assign(resumo(801, "Débora Teste", "1ª secretária", "Vila Nova"), { grupo: "LOCAL", pdf: true }),
  Object.assign(resumo(802, "Sueli Teste", "2ª tesoureira", "Vila Nova", { feitas: 4, falta: "completo" }), { grupo: "LOCAL", pdf: true }),
  Object.assign(resumo(803, "Paulo Teste", "2º secretário", "Vila Nova", { aceito: false, aceitoEm: "", feitas: 1, falta: "falta a pessoa aceitar" }), { grupo: "LOCAL", pdf: false }),
  Object.assign(resumo(804, "Lia Teste", "Recepção do sistema", "Vila Nova"), { grupo: "OUTRAS", pdf: false })] };
/** o GET termos-posse/assinar (LoteDoAssinante) do Presidente: 8 prontos, 2 esperando a pessoa, 1 já assinado */
const doLote = (termoId, pessoa, extra = {}) => Object.assign({ termoId, ano: 2026, pessoa, rotulo: "Dirigente", onde: `Congregação ${termoId}`, areaId: 2, area: "Área 2", grupo: "DIRIGENTE",
  aceito: true, aceitoEm: "02/10/2026", deuPosse: "Pr. Davi Teste", presidenteAssinou: false, secretarioAssinou: false, pronto: true, euAssinei: false }, extra);
const LOTE = { hoje: HOJE, papel: "PRESIDENTE", papelNome: "Presidente", ano: 2026,
  numeros: { termos: 11, aceitos: 9, prontos: 8, esperandoPessoa: 2, euAssinei: 1, presidenteAssinou: 1 },
  lista: [...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => doLote(900 + i, `Pronto${i} Teste`)),
    doLote(911, "Esperando1 Teste", { aceito: false, aceitoEm: "", pronto: false }), doLote(912, "Esperando2 Teste", { aceito: false, aceitoEm: "", pronto: false }),
    doLote(913, "Assinado Teste", { pronto: false, euAssinei: true, presidenteAssinou: true })] };
const termoAberto = (id) => Object.assign(resumo(id, "Pronto1 Teste", "Dirigente", "Congregação 901"), { modelo: "Dirigente (Art. 117)", pdf: true });
/** o GET termos-posse/guardados (Guardados) de cada nível */
const guardado = (termoId, pessoa, chave, texto) => ({ termoId, ano: 2026, pessoa, rotulo: "1º secretário", onde: "Vila Nova", situacao: { chave, texto, tom: "verde", data: "2026-12-31" },
  etiqueta: texto, pdf: false, qr: true });
function guardados(nivel) {
  const b = { hoje: HOJE, nivel, guardaAnos: 5 };
  if (nivel === "geral") return Object.assign(b, { vista: "geral", anos: [2026, 2025], anoAtual: 2026, numeros: { doAno: 312, encerradosAnoPassado: 287, naoAceitosAnoPassado: 6 },
    todos: 605, total: 2, pagina: 1, porPagina: 20, lista: [guardado(701, "Débora Teste", "VALENDO", "valendo"), guardado(702, "Marcos Teste", "ENCERRADO", "encerrado no fim do ano")] });
  if (nivel === "area") return Object.assign(b, { vista: "area", nome: "Área 2", anos: [2025, 2026], numeros: { doAno: 41, doAnoPassado: 38, meus: 9 },
    diretorias: [{ areaId: 2, nome: "Área 2", porAno: { 2025: 5, 2026: 6 }, obs: "a diretoria da área" }],
    congregacoes: [{ id: 7, nome: "Vila Nova", numero: 7, fechadaEm: null, porAno: { 2025: 12, 2026: 13 }, obs: "" }] });
  return Object.assign(b, { vista: "congregacao", lugar: { id: 7, nome: "Vila Nova", numero: 7, fechadaEm: null }, porAno: [{ ano: 2026, total: 1, resumo: "1 valendo" }], ano: 2026,
    encerrado: false, guardadoAte: null, lista: [guardado(701, "Débora Teste", "VALENDO", "valendo")] });
}
/** o GET termos-posse/modelos (ModelosDoTermo): o "+ Modelo novo" escolhe entre os cargos sem modelo */
const MODELOS = { hoje: HOJE, ano: 2026, lista: [{ chave: "dirigente", nome: "Dirigente", quemUsa: "o dirigente", texto: "", regimento: true, termos: 40, novoHoje: false, exemplo: [] }],
  novo: { prefixo: "Como [cargo] de [congregação], ", cargos: [{ id: 31, nome: "Recepção do sistema", nivel: "CONGREGACAO", modelo: null, aceitos: 0 }] } };

/** responde o pedido; null = não é daqui (a casca responde); o que for da Estrutura e não estiver aqui vai ao dados-celular.js */
// ---------------------------------------------------------------- os acessos dos cargos, os perfis e o acesso sem cargo (#163, missão 3)
const VN = { lugarTipo: "CONGREGACAO", lugarId: 7, lugarNome: "Vila Nova", cobrado: true };
/** o GET estrutura/acessos da congregação (Acessos): o dirigente (você), quem também tem cargo na área, quem espera o termo, o vago e o sem cargo */
const acessosVilaNova = (nivel) => ({ tipo: "congregacao", hoje: HOJE, nivel,
  congregacao: { id: 7, nome: "Vila Nova", numero: 7, area: { id: 2, nome: "Área 2" } },
  numeros: { comAcesso: 4, peloCargo: 3, semCargo: 1, esperando: 1, vagos: 1 },
  linhas: [
    Object.assign({ cargoId: 10, posicao: 1, rotulo: "Dirigente", situacao: "ok", mandatoId: 8801, membroId: 401, nome: "Ev. Jonas Teste", aceitoEm: "2026-02-01", voce: nivel === "local" }, VN),
    Object.assign({ cargoId: 11, posicao: 1, rotulo: "1ª secretária", situacao: "ok", mandatoId: 8803, membroId: 402, nome: "Débora Teste", aceitoEm: "2026-02-03",
      outros: [{ nivel: "AREA", texto: "tesoureira da Área 2" }] }, VN),
    Object.assign({ cargoId: 11, posicao: 2, rotulo: "2º secretário", situacao: "termo", mandatoId: 8802, membroId: 403, nome: "Paulo Teste", postoEm: "2026-09-20" }, VN),
    Object.assign({ cargoId: 13, posicao: 1, rotulo: "1º tesoureiro", situacao: "vago", vagoDesde: "2026-08-01", podePreencher: true }, VN),
    Object.assign({ cargoId: 31, posicao: 1, rotulo: "Sem cargo", situacao: "geral", mandatoId: 8805, membroId: 404, nome: "Lia Teste", aceitoEm: "2026-09-02", semCargo: true,
      perfil: "Secretário (1º e 2º) · na congregação", ate: "2026-12-31" }, VN)
  ] });
/** o GET estrutura/acessos da área (a Geral escolhe a área) */
const acessosArea2 = (nivel) => Object.assign({ tipo: "area", hoje: HOJE, nivel, area: { id: 2, nome: "Área 2", congregacoes: 2 },
  numeros: { comAcesso: 9, esperando: 1, vagos: 1, doisNiveis: 1 },
  congregacoes: [{ id: 7, nome: "Vila Nova", numero: 7, comAcesso: 4, esperando: 1, vagos: 1, olhar: { texto: "1 vago e 1 esperando o termo", tom: "verm" } },
    { id: 9, nome: "Monte Sião", numero: 9, comAcesso: 5, esperando: 0, vagos: 0, olhar: { texto: "em dia", tom: "verde" } }],
  diretoria: [{ cargoId: 20, posicao: 1, rotulo: "Pastor da área", situacao: "ok", mandatoId: 8901, membroId: 410, nome: "Pr. Elias Teste", aceitoEm: "2026-01-10",
    voce: nivel === "area", lugarTipo: "AREA", lugarId: 2, lugarNome: "Área 2", cobrado: true },
  { cargoId: 21, posicao: 1, rotulo: "Tesoureira da área", situacao: "ok", mandatoId: 8902, membroId: 402, nome: "Débora Teste", aceitoEm: "2026-01-12",
    lugarTipo: "AREA", lugarId: 2, lugarNome: "Área 2", cobrado: true }],
  doisNiveis: [{ membroId: 402, nome: "Débora Teste", cargos: ["1ª secretária de Vila Nova", "tesoureira da Área 2"] }] },
  nivel === "geral" ? { areas: [{ id: 2, nome: "Área 2" }, { id: 3, nome: "Área 3" }] } : {});
/** o GET estrutura/perfis (Perfis; só a Geral) e o "Quem tem este cargo" */
const perfil = (cargoId, nome, nivel, posicoes, modulos, pessoas, papel = null, soVe = []) => ({ cargoId, nome, nivel, posicoes, modulos, pessoas, soVe, papel });
const PERFIS = { hoje: HOJE, grupos: [
  { nivel: "CONGREGACAO", cargos: [perfil(10, "Dirigente", "CONGREGACAO", 1, ["membros", "financeiro", "estrutura"], 44), perfil(11, "Secretário", "CONGREGACAO", 2, ["membros"], 81)] },
  { nivel: "AREA", cargos: [perfil(20, "Pastor de área", "AREA", 1, ["membros", "fin_totais", "estrutura"], 9)] },
  { nivel: "GERAL", cargos: [perfil(29, "Presidente", "GERAL", 1, ["membros", "financeiro", "estrutura"], 1, "Presidente"), perfil(28, "1º Vice-Presidente", "GERAL", 1, [], 0, "Vice-Presidente"),
    perfil(30, "Secretário Geral", "GERAL", 1, ["membros", "estrutura"], 1, "Secretário Geral", ["financeiro"]),
    perfil(33, "1º Titular do Conselho Fiscal", "GERAL", 1, [], 1, "Conselho Fiscal", ["financeiro"])] }] };
const QUEM = { cargo: { cargoId: 11, nome: "Secretário" }, pessoas: [
  { mandatoId: 8803, nome: "Débora Teste", rotulo: "1ª secretária", lugar: "Vila Nova", numero: 7, valendo: true },
  { mandatoId: 8802, nome: "Paulo Teste", rotulo: "2º secretário", lugar: "Vila Nova", numero: 7, valendo: false }] };
/** o GET estrutura/sem-cargo (SemCargo; só a Geral) */
const SEM_CARGO = { hoje: HOJE, ateMaximo: "2026-12-31",
  semCargo: [{ mandatoId: 8805, membroId: 404, nome: "Lia Teste", lugarTipo: "CONGREGACAO", lugarId: 7, lugarNome: "Vila Nova", numero: 7,
    perfil: "Secretário (1º e 2º) · na congregação", inicio: "2026-09-01", ate: "2026-12-31", postoEm: "2026-09-01", aceitoEm: "2026-09-02", motivo: "Ajudar no cadastro" }],
  perfis: [{ cargoId: 11, nome: "Secretário", nivel: "CONGREGACAO", posicoes: 2, rotulo: "Secretário (1º e 2º) · na congregação" }],
  lugares: { congregacoes: [{ id: 7, nome: "Vila Nova", numero: 7, area: "Área 2" }], areas: [{ id: 2, nome: "Área 2" }] } };

// ---------------------------------------------------------------- áreas e números, cargos vagos, mapa e pedidos da agenda (#163, missão 4)
const cg = (id, nome, numero, dirigente) => ({ id, nome, numero, abertaEm: "2010-03-01", dirigente });
/** o GET estrutura-igrejas/areas (AreasNumeros; só a Geral): duas áreas e uma congregação sem área */
const AREAS = { hoje: HOJE, numeros: { areas: 2, congregacoes: 4, proximo: 46, proximaArea: 3 }, niveisAcima: { ligados: 0 },
  areas: [{ id: 1, nome: "Área 1", numero: 1, pastor: "Pr. Abel Teste", congregacoes: [cg(1, "Sede", 1, "Pr. Abel Teste")] },
    { id: 2, nome: "Área 2", numero: 2, pastor: "Pr. Elias Teste", congregacoes: [cg(7, "Vila Nova", 7, "Ev. Jonas Teste"), cg(9, "Monte Sião", 9, null)] }],
  semArea: [cg(12, "Cidade Jardim", 12, "Pb. Caio Teste")] };
/** o GET estrutura/vagos da Geral: três vagos, cada um com a sua causa; a Geral põe qualquer cargo (#216) */
const causa = (chave, texto, curto, tom) => ({ chave, texto, curto, tom });
const por = (cargoId, posicao, lugarTipo, lugarId, rotulo, lugarNome) => ({ tela: "preencher", alvo: { cargoId, posicao, lugarTipo, lugarId, rotulo, lugarNome, vagoDesde: null } });
const vago = (chave, tipo, cargoGeral, onde, quemSaiu, c, desdeGeral, acao) => ({ chave, tipo, lugarTipo: "CONGREGACAO", lugarId: 7, congregacao: "7 · Vila Nova",
  cargo: cargoGeral, desde: desdeGeral, oQueFalta: AREA_FALTA[tipo], quemResolve: "você", voce: true, daGeral: false, acao, quemSaiu, causa: c, cargoGeral, onde,
  desdeGeral, oQueFaltaGeral: GERAL_FALTA[tipo] });
const VAGOS_GERAL = { hoje: HOJE, nivel: "geral", onde: "a igreja toda", areaCompleta: null,
  numeros: { vagos: 3, semDirigente: 1, esperandoSubir: 2, seus: 0, daGeral: 1 },
  linhas: [vago("v1", "subir", "1º tesoureiro", "Vila Nova · Área 2", "Rui Teste", causa("disciplina", "Disciplina", "Disciplina", "verm"), "2026-08-01", { tela: "subir", mandatoId: 8801 }),
    vago("v2", "dirigente", "Dirigente", "Monte Sião · Área 2", "Ivo Teste", causa("candidatura", "Candidatura", "Candidatura", "roxo"), "2026-07-15", por(10, 1, "CONGREGACAO", 9, "Dirigente", "Monte Sião")),
    vago("v3", "novo2", "2º secretário", "Cidade Jardim", "Ana Teste", causa("carta", "Carta de mudança", "Carta", "azul"), "2026-09-10", por(11, 2, "CONGREGACAO", 12, "2º secretário", "Cidade Jardim"))] };
// depois da importação (ninguém saiu ainda): os cargos que nunca tiveram ninguém, da congregação e da área
const VAGOS_IMPORTADOS = { ...VAGOS_GERAL, numeros: { vagos: 3, semDirigente: 0, esperandoSubir: 0, seus: 3, daGeral: 1 },
  linhas: [vago("n1", "outro", "Vice-dirigente", "Vila Nova · Área 2", null, null, null, por(12, 1, "CONGREGACAO", 7, "Vice-dirigente", "Vila Nova")),
    vago("n2", "primeiro", "Tesoureiro da área", "Área 2", null, null, null, por(21, 1, "AREA", 2, "Tesoureiro da área", "Área 2")),
    vago("n3", "pastor", "Pastor de área", "Área 2", null, null, null, por(20, 1, "AREA", 2, "Pastor de área", "Área 2"))] };
// a diretoria da Geral e o Conselho Fiscal (#242), antes da 1ª posse: os 16 cargos, todos vagos
const CARGOS_DA_GERAL = ["Presidente", "1º Vice-Presidente", "2º Vice-Presidente", "3º Vice-Presidente", "4º Vice-Presidente", "Secretário Geral", "2º Secretário Geral", "3º Secretário Geral",
  "Tesoureiro Geral", "2º Tesoureiro Geral", ...[1, 2, 3].map((n) => `${n}º Titular do Conselho Fiscal`), ...[1, 2, 3].map((n) => `${n}º Suplente do Conselho Fiscal`)];
const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const VAGOS_DA_GERAL = { ...VAGOS_GERAL, numeros: { vagos: 16, semDirigente: 0, esperandoSubir: 0, seus: 16, daGeral: 16 },
  linhas: CARGOS_DA_GERAL.map((c, i) => ({ ...vago(`g${i}`, "outro", minuscula(c), "a Geral", null, null, null, por(60 + i, 1, "GLOBAL", null, c, "a Geral")),
    lugarTipo: "GLOBAL", lugarId: null, congregacao: "a Geral", daGeral: true })) };
// a área vê os mesmos, sem poder pôr
const semPoder = (l) => ({ ...l, voce: false, quemResolve: "o dirigente ou a Geral", acao: { tela: "ficha", congregacaoId: l.lugarId } });
/** o GET estrutura-mapa/congregacao/{id} de quem vê o cadastro: os membros (um na casa, dois no meio do bairro, um sem bairro) */
const mem = (membroId, nome, origem, lat, lng, bairro) => ({ membroId, nome, casa: origem === "CASA" ? "Rua 1, casa 10" : null, bairro, lat, lng, origem });
const mapaComMembros = (id) => ({ congregacao: { id, nome: (CONGS[id] || CONGS[7]).nome, lat: -6.07, lng: -49.9 }, membrosOcultos: false,
  membros: [mem(601, "Ana Teste", "CASA", -6.071, -49.901, "Centro"), mem(602, "Bruno Teste", "MEIO_BAIRRO", -6.072, -49.903, "Centro"),
    mem(603, "Carla Teste", "MEIO_BAIRRO", -6.068, -49.898, "Rio Verde"), mem(604, "Davi Teste", "SEM_BAIRRO", null, null, null)],
  resumo: { total: 4, naCasa: 1, meioDoBairro: 2, semBairro: 1, bairroSemPonto: 0 }, pontos: [], igrejas: [], raioKm: 1.5, bairros: [] });
/** o GET estrutura-mapa/contagem (a área e a Geral) */
const bairro = (bairroId, nome, membros, distanciaKm, longe) => ({ bairroId, nome, lat: -6.06 - bairroId / 1000, lng: -49.9 + bairroId / 1000, membros, distanciaKm,
  igrejaMaisPerto: "Vila Nova", longe, temPonto: false });
const contagem = (nivel) => ({ nivel, raioKm: 1.5, membros: 300, semBairro: 12, escritos: 4,
  bairros: [bairro(1, "Centro", 80, 0.4, false), bairro(2, "Rio Verde", 60, 0.9, false), bairro(3, "Cidade Nova", 50, 1.1, false), bairro(4, "Primavera", 40, 1.2, false),
    bairro(5, "Liberdade", 30, 1.4, false), bairro(6, "Bela Vista", 20, 3.2, true)],
  unidades: [{ chave: "C7", tipo: "CONGREGACAO", nome: "Vila Nova", lat: -6.07, lng: -49.9, nossa: true },
    { chave: "E1", tipo: "EXTENSAO", nome: "Ponto do Bela Vista", lat: -6.05, lng: -49.88, nossa: true }],
  congregacoes: { total: 4, naCidade: 4 },
  ondeFalta: [{ nome: "Bela Vista", membros: 20, distanciaKm: 3.2, temPonto: true }] });
/** o GET estrutura-agenda/pedidos (PedidosAgenda; só a Geral): um pedido e dois cultos acrescentados na semana */
/** o pedido de mudança do endereço de Vila Nova (#222): a rua, o CEP e o telefone; o bairro é o mesmo */
const END_HOJE = { endereco: "Rua Sete, 410", bairroId: 1, bairro: "Vila Nova", cep: "68515-000", telefone: "(94) 90000-0007" };
const END_PEDIDO = { endereco: "Avenida das Mangueiras, 1.250, ao lado da escola municipal", bairroId: 1, bairro: "Vila Nova", cep: "68515-111", telefone: "(94) 90000-0070" };
const END_CORRIGIDO = { ...END_HOJE, endereco: "Rua Corrigida pela Geral, 99" };   // a Geral mudou a ficha depois do pedido
const PEDIDO_END = { id: 71, congregacao: { id: 7, nome: "Vila Nova", numero: 7 }, area: "Área 2", hoje: END_HOJE, sugerido: END_PEDIDO,
  motivo: "A congregação mudou de casa no sábado", pedidoPor: "Débora Teste", papel: "1º secretário", pedidoEm: "2026-10-02T14:00:00" };
const PEDIDOS_AGENDA = { hoje: HOJE, enderecos: [],
  pedidos: [{ id: 71, congregacao: { id: 7, nome: "Vila Nova", numero: 7 }, area: "Área 2", doPadrao: "Quinta · 19h30 · Culto de ensino", oQue: "HORA", novaHora: "19:00",
    novoDia: null, domingo: null, novoNome: null, eraNome: null, resumo: "às 19h", motivo: "O ônibus do bairro passa mais cedo", pedidoPor: "Ev. Jonas Teste",
    papel: "dirigente", pedidoEm: "2026-10-01T10:00:00" }],
  acrescentadosDaSemana: [{ id: 81, congregacao: "Monte Sião", area: "Área 2", dia: 6, hora: "19:00", nome: "Culto de jovens", criadoEm: "2026-10-02" },
    { id: 82, congregacao: "Cidade Jardim", area: null, dia: 2, hora: "20:00", nome: "Oração", criadoEm: "2026-10-03" }] };

// ---------------------------------------------------------------- o meu acesso, a ficha da área e a área nova (#163, missão 5)
/** as abas antigas da Geral, Órgãos e Catálogos (#196): os órgãos, uma cadeira, e as congregações e as áreas para mudar o nome */
const ORGAOS_ANTIGOS = [{ orgaoId: 1, sigla: "CLI", nome: "Câmara de Liderança Institucional", quorumMinimoPct: 10, quorumDeliberativoPct: 20, faltasParaPerdaAssento: 3 },
  { orgaoId: 2, sigla: "CONSELHO_FISCAL", nome: "Conselho Fiscal" }, { orgaoId: 3, sigla: "CONSELHO_TECNICO", nome: "Conselho Técnico" }];
const CADEIRAS = [{ assentoId: 51, membroId: 410, nome: "Pr. Elias Teste", orgaoNome: "Conselho Técnico", tipoAssento: "FUNCAO", cargoOuFuncao: "Relator", dataInicio: "2026-02-01",
  dataTerminoPrevisao: null, situacaoEfetiva: "ATIVA" }];
const CATALOGOS = {
  congregacoes: [{ congregacaoId: 7, nome: "Vila Nova", ativa: true, areaId: 2, endereco: "Rua 1, 10", notaEndereco: "Entrada pela lateral", googleMapsPlaceQuery: null, fundacaoAno: 1998 },
    { congregacaoId: 13, nome: "Rio Antigo", ativa: false, areaId: null, notaEndereco: null, googleMapsPlaceQuery: null, fundacaoAno: null }],
  areas: [{ areaId: 1, nome: "Área 1" }, { areaId: 2, nome: "Área 2" }],
  statuses: [{ statusId: 1, sigla: "ATIVO", nome: "Ativo" }] };

/** o GET termos-posse/meu-acesso e o GET termos-posse/meus (MeuAcesso, na Minha vida): um cargo e dois termos (um aceito, um para aceitar) */
const MEU_ACESSO = { hoje: HOJE, acabou: null, naoVe: [], abre: ["A Estrutura abre direto em Vila Nova."],
  cargos: [{ mandatoId: 8801, titulo: "Dirigente de Vila Nova", onde: "só Vila Nova (nº 7)", modulos: "Membros e Estrutura", nivel: "CONGREGACAO", vale: true,
    falta: null, aPartirDe: null, ate: null }],
  modulos: [{ modulo: "membros", nome: "Membros", onde: "Vila Nova", pelo: "pelo cargo de dirigente" },
    { modulo: "estrutura", nome: "Estrutura", onde: "Vila Nova", pelo: "pelo cargo de dirigente" }] };
const MEUS_TERMOS = { lista: [{ termoId: 931, ano: 2026, cargo: "Dirigente de Vila Nova", aceito: true }, { termoId: 932, ano: 2026, cargo: "Recepção do sistema", aceito: false }] };
/** o GET estrutura/areas/{id} (FichaArea) */
const dir = (cargoId, posicao, rotulo, nome) => Object.assign({ cargoId, posicao, rotulo, cobrado: true, vago: !nome },
  nome ? { membroId: 9500 + cargoId, nome, ate: "2026-12-31" } : { vagoDesde: "2026-09-30" });
const fichaArea = (id, nivel) => ({ area: { id, nome: "Área 2", ativa: true }, ano: 2026,
  diretoria: { linhas: [dir(20, 1, "Pastor da área", "Pr. Elias Teste"), Object.assign(dir(21, 1, "Tesoureiro da área", null), { podePreencher: nivel === "geral" })], vagos: 1 },
  congregacoes: [cg(7, "Vila Nova", 7, "Ev. Jonas Teste"), cg(9, "Monte Sião", 9, null)].map((c) => Object.assign(c, { vagos: 0, situacao: { texto: "em dia", tom: "verde" } })),
  pontos: { total: 3, congregacoes: 2 }, pessoas: { membros: 540, congregados: 61 } });
/** o GET estrutura-igrejas/nova (CongregacaoNova): um ponto de culto com quem deixa o cargo e o dirigente (#284) e um sem ninguém */
const pontoQueVira = (id, nome, deixam, dirigentes = []) => ({ id, nome: `Ponto ${nome}`, bairro: nome, bairroId: null, congregacao: { id: 7, nome: "Vila Nova" }, areaId: 2, deixam, dirigentes });
const FORM_NOVA = { hoje: HOJE, areas: [{ id: 2, nome: "Área 2", numero: 2 }], proximoNumero: 41, pontos: [
  pontoQueVira(51, "Altamira", [{ nome: "Dc. Otávio Moreira dos Santos Teste", cargo: "2º secretário (2026)" }, { nome: "Ir. Joana Teste", cargo: "1º tesoureiro (2027)" }], ["Ev. Jonas Teste"]),
  pontoQueVira(52, "Liberdade", [])] };
/** o GET estrutura-igrejas/area-nova (AreaNova) */
const AREA_NOVA = { hoje: HOJE, proximoNumero: 3, nomeSugerido: "Área 3",
  congregacoes: [{ id: 12, nome: "Cidade Jardim", numero: 12, area: null, mudancaMarcada: null }, { id: 9, nome: "Monte Sião", numero: 9, area: { id: 2, nome: "Área 2" }, mudancaMarcada: null }] };

// dezembro (#163, I-3 do portão): o painel do local com a virada (quem vence em 31/12), o da Geral com uma área em dia e o aviso da
// virada do executivo, e a própria virada (GET estrutura/virada)
function dezembro(nivel, p) {
  if (nivel === "local") return { ...p, resolver: [], precisa: p.precisa.filter((a) => a.acao?.tela !== "resolver"),
    virada: { ano: 2027, faltam: "faltam 14 dias", nota: "Em janeiro, o dirigente põe a diretoria de 2027.",
      vencem: [{ nome: "Pr. Abel Teste", sub: "Dirigente · desde 2023" }, { nome: "Débora Teste", sub: "1ª secretária · desde 2025" }] } };
  if (nivel === "geral") return { ...p,
    precisa: [{ chave: "virada:2027", icone: "maleta", tom: "ouro", titulo: "A diretoria geral de 2027", sub: "faltam 14 dias", meu: true, acao: { rotulo: "Montar", tela: "virada" }, etiqueta: null }],
    areas: [...p.areas, { id: 3, nome: "Área 3", vagos: 0, semDirigente: 0, termos: 0, paraConferir: 0, renovados: { feitos: 5, total: 5 } }] };
  return p;
}
const linhaVirada = (chave, lugarTipo, lugarId, numero, titulo, sub, estado, mandatoId) => ({ chave, lugarTipo, lugarId, numero, titulo, sub, estado,
  marcada: estado === "A_MANDAR", podeMarcar: estado === "A_MANDAR", mandatoId, porONovo: null });
const VIRADA = { hoje: "2026-12-17", ano: 2027, deAno: 2026,
  numeros: { dirigentes: { continuam: 1, total: 3 }, pastores: { continuam: 1, total: 1 }, paraPor: 2, aMandar: { total: 2, dirigentes: 1, pastores: 1 }, dias: 14 },
  areas: [{ id: 2, nome: "Área 2", continuam: 1, total: 3, linhas: [
    linhaVirada("c7", "CONGREGACAO", 7, 7, "7 · Vila Nova", "Pr. Abel Teste · continua em 2027", "A_MANDAR", 9101),
    linhaVirada("c9", "CONGREGACAO", 9, 9, "9 · Monte Sião", "Pb. Caio Teste não continua · sai em 31/12", "NAO_CONTINUA", 9102),
    { ...linhaVirada("c12", "CONGREGACAO", 12, 12, "12 · Cidade Jardim", "Pb. Caio Pereira dos Santos não continua · sai em 31/12", "NAO_CONTINUA", 9104),
      porONovo: { cargoId: 1, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 12, rotulo: "Dirigente", lugarNome: "Cidade Jardim", vagoDesde: null, inicio: "2027-01-01" } }] }],
  pastores: { continuam: 1, total: 1, linhas: [linhaVirada("a2", "AREA", 2, null, "Área 2", "Pr. Elias Teste · continua em 2027", "A_MANDAR", 9103)] } };

// a 2ª parte do I-3 do portão (#163): quem já tem cargo no "Pôr no cargo", os pontos da congregação no ponto novo, quem chegou numa
// junção e o modelo do termo salvo
const CANDIDATA = { membroId: 620, nome: "Ana Teste", matricula: 1620, funcao: "Membro", congregacao: "Vila Nova", membroDesde: "2015-02-01",
  diasDeMembro: 4000, podeAPartirDe: null, aindaNaoPode: null };
const JA_TEM = { cargos: [{ mandatoId: 8890, texto: "1ª secretária de Monte Sião (nº 9)", acessoDe: "secretária de Monte Sião", nivel: "CONGREGACAO", semCargo: false }],
  onde: "Vila Nova (nº 7)", regra: null, modulos: [
    { modulo: "membros", nome: "Membros", hoje: "só Monte Sião", depois: "Monte Sião e Vila Nova", pelo: "secretária e tesoureira", muda: true },
    { modulo: "financeiro", nome: "Financeiro", hoje: null, depois: "só Vila Nova", pelo: "tesoureira", muda: true },
    { modulo: "estrutura", nome: "Estrutura", hoje: "só Monte Sião", depois: "só Monte Sião", pelo: "secretária", muda: false }] };
const FORM_PONTO = { hoje: HOJE, congregacao: { id: 7, nome: "Vila Nova" }, pontos: [
  { id: 51, nome: "Ponto Altamira", bairro: "Altamira", bairroId: 3, dia: 4, hora: "19:30", endereco: "na casa da irmã Lúcia Teste", responsavel: { membroId: 610, nome: "Dc. Otávio Teste" }, desdeAno: 2019 },
  { id: 52, nome: "Ponto Liberdade", bairro: "Liberdade", bairroId: 4, dia: 2, hora: "19:30", endereco: null, responsavel: null, desdeAno: 2024 }] };
const CHEGADA = { hoje: HOJE, chegada: { mudancaId: 1, em: "2026-12-10", de: { id: 15, nome: "Recanto", numero: 15 }, recebe: "Vila Nova", membros: 1, pontos: 1,
  pessoas: [{ membroId: 701, nome: "Rita Teste", desde: "2019-03-01", congregado: false }, { membroId: 702, nome: "Davi Moura Teste", desde: null, congregado: true }] } };
const MODELO_SALVO = { chave: "recepcao", nome: "Recepção", quemUsa: "a recepção do sistema", cargos: ["recepção do sistema"], aceitos: 2, ano: 2026 };

function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const registra = () => estado.pedidos.push({ metodo, caminho: p, busca: u.search, corpo });
  let m = /^\/estrutura-agenda\/congregacao\/(\d+)$/.exec(p);
  if (m) { registra(); const c = cultos(Number(m[1])); return c ? json(c) : json({ sucesso: false, mensagem: "Não encontrada." }, 404); }
  m = /^\/estrutura-agenda\/area\/(\d+)$/.exec(p);
  if (m) { registra(); return json(CULTOS_AREA); }
  // as abas antigas da Geral (#196)
  if (p === "/orgaos" && metodo === "GET") { registra(); return json(ORGAOS_ANTIGOS); }
  if (p === "/assentos" && metodo === "GET") { registra(); return json(CADEIRAS); }
  m = /^\/catalogos\/(\w+)$/.exec(p);
  if (m && metodo === "GET") { registra(); return json(CATALOGOS[m[1]] || []); }
  if (m) { registra(); return json({ sucesso: true, mensagem: "Salvo." }); }
  // o Presidente (o "Termos para assinar" do menu aparece para quem assina)
  if (p === "/estrutura/painel" && estado.dezembro) { const r = base.responder(estado, metodo, u, corpo); r.corpo = dezembro(estado.nivel, r.corpo); return r; }
  if (p === "/estrutura/virada" && metodo === "GET") { registra(); return json(VIRADA); }
  if (p === "/estrutura/inicio" && estado.presidente) { const r = base.responder(estado, metodo, u, corpo); r.corpo = { ...r.corpo, assinante: "PRESIDENTE" }; return r; }
  if (p === "/termos-posse/lista") { registra(); return json(estado.nivel === "local" ? TERMOS_LOCAL : { ...TERMOS_LOCAL, nivel: estado.nivel, lugar: "Área 2" }); }
  if (p === "/termos-posse/assinar" && metodo === "GET") { registra(); return json(LOTE); }
  m = /^\/termos-posse\/termo\/(\d+)$/.exec(p);
  if (m) { registra(); return json({ termo: termoAberto(Number(m[1])) }); }
  if (p === "/termos-posse/guardados") { registra(); return json(guardados(estado.nivel)); }
  if (p === "/termos-posse/modelos" && metodo === "GET") { registra(); return json(MODELOS); }
  if (p === "/termos-posse/modelos" && metodo === "POST") { registra(); return json(MODELO_SALVO); }
  if (p === "/estrutura/candidatos" && /lia/i.test(u.searchParams.get("busca") || "")) {
    registra(); return json({ lista: [], deFora: ["Lia Teste é membro de Monte Sião. Para este cargo, transfira primeiro para Vila Nova."] });
  }
  if (p === "/estrutura/candidatos") { registra(); return json({ lista: /an/i.test(u.searchParams.get("busca") || "") ? [CANDIDATA] : [] }); }
  // a posse num cargo da Geral (#242): a resposta de verdade (sem termo), ou a recusa de quem não tem as Permissões da Geral
  if (p === "/estrutura/mandatos" && metodo === "POST" && estado.daGeral) {
    registra();
    if (estado.semPermissoes) return json({ sucesso: false, mensagem: "Os cargos da Geral dão o acesso da Geral: só põe quem tem, na Geral, a Estrutura e as Permissões." }, 403);
    return json({ sucesso: true, mandatoId: 9901, termoId: null, rotulo: "1º Titular do Conselho Fiscal", lugar: "a Geral", nome: "Ana Teste", inicio: corpo.inicio, fim: corpo.fim || `${corpo.inicio.slice(0, 4)}-12-31` }, 201);
  }
  if (p === "/estrutura/candidatos/620" && estado.daGeral) { registra(); return json({ jaTem: null }); }
  if (p === "/estrutura/candidatos/620") { registra(); return json({ jaTem: JA_TEM }); }
  if (p === "/estrutura-igrejas/ponto/7" && metodo === "GET") { registra(); return json(FORM_PONTO); }
  if (p === "/estrutura-igrejas/chegaram/7" && estado.chegaram) { registra(); return json(CHEGADA); }
  // o PDF de exemplo: aqui sai 403, para o navegador da prova não baixar arquivo; a prova confere só o pedido (com o texto)
  if (p === "/termos-posse/modelos/exemplo") { registra(); return json({ sucesso: false, mensagem: "Sem PDF na prova." }, 403); }
  if (p === "/estrutura/acessos") {
    registra();
    const q = u.searchParams;
    if (q.get("congregacao") || estado.nivel === "local") return json(acessosVilaNova(estado.nivel));
    return json(acessosArea2(estado.nivel));
  }
  m = /^\/estrutura\/lembrar\/(\d+)$/.exec(p);
  if (m && metodo === "POST") { registra(); return json({ criada: true, nome: "Paulo Teste" }); }
  if (p === "/estrutura/perfis" && metodo === "GET") { registra(); return json(PERFIS); }
  m = /^\/estrutura\/perfis\/(\d+)$/.exec(p);
  if (m && metodo === "GET") { registra(); return json(QUEM); }
  // salvar o perfil (as despesas, #137): devolve o cargo com os módulos que vieram
  if (m && metodo === "POST") {
    registra();
    const c = PERFIS.grupos.flatMap((g) => g.cargos).find((x) => x.cargoId === Number(m[1]));
    return json({ mudou: true, sessoesEncerradas: 2, cargo: { ...c, modulos: (corpo && corpo.modulos) || [] } });
  }
  if (p === "/estrutura/sem-cargo" && metodo === "GET") { registra(); return json(SEM_CARGO); }
  m = /^\/estrutura\/sem-cargo\/(\d+)$/.exec(p);
  if (m && metodo === "POST") { registra(); return json({ nome: "Lia Teste", sessoesEncerradas: 0 }); }
  if (p === "/estrutura-igrejas/areas") { registra(); return json({ ...AREAS, fechadas: estado.comFechadas ? [{ id: 29, nome: "Nova Betânia", numero: 29, fechadaEm: null }, { id: 31, nome: "Monte Belo", numero: 31, fechadaEm: "2026-08-20" }] : [] }); }
  if (p === "/estrutura-igrejas/reabrir/31") {   // #277
    registra();
    const pontos = [{ ...FORM_NOVA.pontos[0], bairroId: 32 }, { id: 52, nome: "Ponto Liberdade", bairro: "Liberdade", bairroId: 32, areaId: 2, congregacao: { id: 7, nome: "Vila Nova" }, deixam: [], dirigentes: [] }];   // o 51, com cargos na mãe (#284)
    if (metodo === "POST") return json({ nome: "Monte Belo", numero: 31, area: "Área 2", membrosDoPonto: 14, deixaram: corpo.pontoId === 51 ? pontos[0].deixam : [], mae: "Vila Nova" });
    return json({ pontos, hoje: HOJE, congregacao: { id: 31, nome: "Monte Belo", numero: 31, fechadaEm: "2026-08-20" }, antes: { areaId: 1, endereco: "Rua Antiga, 10", bairroId: 31 }, areas: AREAS.areas.map(({ id, nome, numero }) => ({ id, nome, numero })) });
  }
  if (p === "/estrutura-igrejas/juntar/12" && metodo === "GET") {
    registra();
    return json({ hoje: HOJE, congregacao: { id: 12, nome: "Cidade Jardim", numero: 12, area: null }, numero: 12, marcada: null, vaiReceber: null,
      fatos: { membros: 12, congregados: 0, pessoas: 12, pontos: [], cargos: 1, semDirigente: false }, recebem: [{ id: 200, nome: "Peniel", numero: 13, area: null, fecha: null }] });
  }
  if (p === "/estrutura/vagos" && estado.nivel === "geral") { registra(); return json(estado.daGeral ? VAGOS_DA_GERAL : estado.importado ? VAGOS_IMPORTADOS : VAGOS_GERAL); }
  // a área vê os mesmos vagos, sem as pílulas da causa (só a Geral as tem): o caso negativo da prova
  if (p === "/estrutura/vagos" && estado.nivel === "area") { registra(); return json({ ...VAGOS_GERAL, nivel: "area", onde: "da Área 2", linhas: VAGOS_GERAL.linhas.map(semPoder) }); }
  m = /^\/estrutura-mapa\/congregacao\/(\d+)$/.exec(p);
  if (m && estado.mapaComMembros) { registra(); return json(mapaComMembros(Number(m[1]))); }
  if (p === "/estrutura-mapa/contagem") { registra(); return json(contagem(estado.nivel)); }
  if (p === "/estrutura-agenda/pedidos") { registra(); return json({ ...PEDIDOS_AGENDA, enderecos: estado.pedidoEndereco ? [{ ...PEDIDO_END, hoje: estado.fichaMudou ? END_CORRIGIDO : END_HOJE }] : [] }); }
  // o endereço (#222): o que espera, a recusa, o pedido que a congregação manda e a resposta da Geral
  if (p === "/estrutura-agenda/endereco/7" && metodo === "GET") {
    registra();
    return json({ ...base.endereco(7, estado.nivel), pedido: estado.pedidoEndereco ? { id: 71, ...END_PEDIDO, motivo: PEDIDO_END.motivo, pedidoPor: PEDIDO_END.pedidoPor, pedidoEm: PEDIDO_END.pedidoEm } : null,
      recusa: estado.recusaEndereco ? { motivo: "O número está errado: confira a conta de luz", em: "2026-10-01T12:00:00" } : null });
  }
  if (p === "/estrutura-agenda/pedir-endereco/7" && metodo === "POST") { registra(); estado.pedidoEndereco = true; estado.recusaEndereco = false; return json({ sucesso: true, pedidoId: 71 }, 201); }
  if (p === "/estrutura-agenda/responder-endereco/71" && metodo === "POST") {
    registra();
    if (estado.jaRespondido) { estado.pedidoEndereco = false; return json({ sucesso: false, mensagem: "Este pedido já foi respondido." }, 409); }
    if (estado.fichaMudou !== undefined && corpo.aceitar && !(corpo.visto && corpo.visto.endereco === END_CORRIGIDO.endereco)) {
      estado.fichaMudou = true;
      return json({ sucesso: false, mensagem: A.fichaMudouDepois(["endereco"]) }, 409);
    }
    estado.pedidoEndereco = false; return json({ sucesso: true, estado: corpo && corpo.aceitar ? "ACEITO" : "RECUSADO" });
  }
  if (p === "/termos-posse/meu-acesso") { registra(); return json(MEU_ACESSO); }
  if (p === "/termos-posse/meus") { registra(); return json(MEUS_TERMOS); }
  m = /^\/estrutura\/areas\/(\d+)$/.exec(p);
  if (m) { registra(); return json(fichaArea(Number(m[1]), estado.nivel)); }
  if (p === "/estrutura-igrejas/area-nova" && metodo === "GET") { registra(); return json(AREA_NOVA); }
  if (p === "/estrutura-igrejas/nova" && metodo === "GET") { registra(); return json(FORM_NOVA); }
  // a gravação: entre o aviso e o sim, mais uma pessoa ganhou cargo (o fim diz os nomes de quem deixou)
  if (p === "/estrutura-igrejas/nova" && metodo === "POST") { registra(); const doPonto = Number(corpo.pontoId) === 51; return json({ sucesso: true, congregacaoId: 77, nome: corpo.nome,
    numero: 41, slug: "altamira", area: "Área 2", membrosDoPonto: corpo.pontoId ? 12 : 0, mae: corpo.pontoId ? "Vila Nova" : null,
    deixaram: doPonto ? [...FORM_NOVA.pontos[0].deixam, { nome: "Lúcia Teste", cargo: "1º secretário (2026)" }] : [] }, 201); }
  // a agenda padrão com a prévia dos próximos meses (os domingos do mês, "Como fica nos próximos meses")
  // a agenda já mandada e sem mudança no rascunho: nada a mandar (a nota "A agenda que vale foi mandada em")
  if (p === "/estrutura-agenda/padrao" && estado.semRascunho) { const r = base.responder(estado, metodo, u, corpo); r.corpo = { ...r.corpo, rascunho: false, mudancas: [] }; return r; }
  if (p === "/estrutura-agenda/padrao" && estado.comoFica) {
    const r = base.responder(estado, metodo, u, corpo);
    const dom = (data, qual, nome) => ({ data, qual, hora: "18:00", nome, mudado: false, alternativo: false, ceiaGeral: null, tarde: null });
    r.corpo = { ...r.corpo, comoFica: [{ mes: "Novembro", curto: "nov", domingos: [dom("2026-11-01", "1", "Culto de doutrina"), dom("2026-11-08", "2", "Culto de missões"),
      dom("2026-11-15", "3", "Culto da família"), dom("2026-11-29", "ULTIMO", "Santa Ceia (a ceia local)")] },
      { mes: "Dezembro", curto: "dez", domingos: [dom("2026-12-06", "1", "Culto de doutrina"), dom("2026-12-27", "ULTIMO", "Santa Ceia (a ceia local)")] }] };
    return r;
  }
  return base.responder(estado, metodo, u, corpo);
}

// os nomes do tamanho real (#163, I-4 do portão): as mesmas respostas, com "Teste" e "Vila Nova" trocados por nomes compridos, também
// inventados. É com eles que o medidor de corte do grupo "longos" confere que nada sai com "…" a 360 px.
const LONGOS = [[/ Teste\b/g, " das Chagas Albuquerque Cavalcante"], [/Vila Nova/g, "Residencial Jardim das Palmeiras"]];
function responderLongos(estado, metodo, u, corpo) {
  const r = responder(estado, metodo, u, corpo);
  if (!r || !r.corpo || typeof r.corpo !== "object") return r;
  let j = JSON.stringify(r.corpo);
  for (const [de, para] of LONGOS) j = j.replace(de, para);
  return { ...r, corpo: JSON.parse(j) };
}

module.exports = { responder, responderLongos };
