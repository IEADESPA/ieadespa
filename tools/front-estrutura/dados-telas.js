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

/** responde o pedido; null = não é daqui (a casca responde); o que for da Estrutura e não estiver aqui vai ao dados-celular.js */
function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const registra = () => estado.pedidos.push({ metodo, caminho: p, busca: u.search, corpo });
  let m = /^\/estrutura-agenda\/congregacao\/(\d+)$/.exec(p);
  if (m) { registra(); const c = cultos(Number(m[1])); return c ? json(c) : json({ sucesso: false, mensagem: "Não encontrada." }, 404); }
  m = /^\/estrutura-agenda\/area\/(\d+)$/.exec(p);
  if (m) { registra(); return json(CULTOS_AREA); }
  return base.responder(estado, metodo, u, corpo);
}

module.exports = { responder };
