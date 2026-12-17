// dados-telas.js — as respostas de mentira (nomes e números inventados) das telas da 2ª passada do celular (#163, 17/12/2026), nos formatos reais
// (front/src/estrutura/tipos.ts, agenda.ts, igrejas.ts e mapa.ts), para a prova-telas.js. O que não é daqui cai no dados-celular.js (a 1ª passada).
// Cada pedido fica gravado em `estado.pedidos`.
"use strict";
const base = require("./dados-celular.js");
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
      padrao("qui-ensino", 4, "19:30", "Culto de ensino", "TODAS", { pedido: { pedidoId: 41, oQue: "HORA", etiqueta: "pediu 20h", resumo: "passar para as 20h", pedidoEm: "2026-09-28" } })],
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
const doLote = (termoId, pessoa, extra = {}) => Object.assign({ termoId, pessoa, rotulo: "Dirigente", onde: `Congregação ${termoId}`, areaId: 2, area: "Área 2", grupo: "DIRIGENTE",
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
function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const registra = () => estado.pedidos.push({ metodo, caminho: p, busca: u.search, corpo });
  let m = /^\/estrutura-agenda\/congregacao\/(\d+)$/.exec(p);
  if (m) { registra(); const c = cultos(Number(m[1])); return c ? json(c) : json({ sucesso: false, mensagem: "Não encontrada." }, 404); }
  m = /^\/estrutura-agenda\/area\/(\d+)$/.exec(p);
  if (m) { registra(); return json(CULTOS_AREA); }
  // o Presidente (o "Termos para assinar" do menu aparece para quem assina)
  if (p === "/estrutura/inicio" && estado.presidente) { const r = base.responder(estado, metodo, u, corpo); r.corpo = { ...r.corpo, assinante: "PRESIDENTE" }; return r; }
  if (p === "/termos-posse/lista") { registra(); return json(estado.nivel === "local" ? TERMOS_LOCAL : { ...TERMOS_LOCAL, nivel: estado.nivel, lugar: "Área 2" }); }
  if (p === "/termos-posse/assinar" && metodo === "GET") { registra(); return json(LOTE); }
  m = /^\/termos-posse\/termo\/(\d+)$/.exec(p);
  if (m) { registra(); return json({ termo: termoAberto(Number(m[1])) }); }
  if (p === "/termos-posse/guardados") { registra(); return json(guardados(estado.nivel)); }
  if (p === "/termos-posse/modelos" && metodo === "GET") { registra(); return json(MODELOS); }
  // o PDF de exemplo: aqui sai 403, para o navegador da prova não baixar arquivo; a prova confere só o pedido (com o texto)
  if (p === "/termos-posse/modelos/exemplo") { registra(); return json({ sucesso: false, mensagem: "Sem PDF na prova." }, 403); }
  return base.responder(estado, metodo, u, corpo);
}

module.exports = { responder };
