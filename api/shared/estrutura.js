// shared/estrutura.js — as regras puras da Estrutura (FASE 10, módulo 3; desenho aprovado nas rodadas 32 a 35). As consultas ficam em
// shared/estruturaDb.js; a rota em api/Estrutura.
//
// As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3"):
//  - a diretoria cobrada como vaga é uma lista fixa da Geral; o 1º e o 2º são o mesmo cargo, com a posição ("1º secretário", "2º tesoureiro");
//  - todo cargo vence em 31/12 (ou na data marcada); vencido, fica vago sozinho; o do ano seguinte pode ser cadastrado antes;
//  - a ficha mostra o vago com a data e quem saiu ("vago desde 25/11 · o Carlos saiu");
//  - a lista da área mostra a situação de cada congregação (sem dirigente, dados sem conferir há mais de 6 meses, o cargo vago, em dia).
const { ehGeral } = require("./escopoRotas");

const NIVEIS_DE_AREA = new Set(["AREA", "REGIAO", "QUADRANTE", "DISTRITO"]);

// O nível da tela de quem vê: "geral", "area" ou "local". Com várias concessões, vale a mais larga (só escolhe a tela de entrada; o escopo de cada
// dado continua sendo conferido concessão por concessão em shared/escopoRotas.js).
function nivelDaVisao(visao) {
  if (!visao) return null;
  if (ehGeral(visao)) return "geral";
  const concessoes = Array.isArray(visao._daVisao) && visao._daVisao.length ? visao._daVisao : [visao];
  return concessoes.some((c) => c && NIVEIS_DE_AREA.has(c.nivel)) ? "area" : "local";
}

// "Dirigente" | "1º secretário" | "2º tesoureiro"
function rotuloDoCargo(cargo, posicao) {
  if (!cargo || Number(cargo.posicoes) < 2) return cargo ? cargo.nome : "";
  return `${posicao}º ${String(cargo.nome).toLowerCase()}`;
}

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
function dataValida(s) {
  const m = DATA.exec(String(s || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

// O fim do mandato: 31/12 do ano do início, ou a data marcada se vier antes. null = data inválida ou marcada antes do início.
function fimDoMandato(inicio, marcado) {
  if (!dataValida(inicio)) return null;
  const fimDoAno = `${inicio.slice(0, 4)}-12-31`;
  if (marcado === undefined || marcado === null || marcado === "") return fimDoAno;
  if (!dataValida(marcado) || marcado < inicio) return null;
  return marcado < fimDoAno ? marcado : fimDoAno;
}

function diaSeguinte(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}
const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || null;

// O mandato vale hoje: começou, não acabou e não foi encerrado antes.
const vigente = (m, hoje) => !m.encerradoEm && m.inicio <= hoje && m.fim >= hoje;

// A diretoria: uma linha por cargo e posição (na ordem da lista), com quem está hoje ou o vago (desde quando e quem saiu).
// `cargos`: [{ cargoId, nome, posicoes, ordem, cobrado }]; `mandatos`: os do lugar, de qualquer ano, [{ cargoId, posicao, membroId, nome, inicio, fim, encerradoEm, motivo }].
function montarDiretoria(cargos, mandatos, hoje) {
  const linhas = [];
  let vagos = 0;
  const ordenados = [...(cargos || [])].sort((a, b) => a.ordem - b.ordem || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  for (const c of ordenados) {
    for (let posicao = 1; posicao <= Math.max(1, Number(c.posicoes) || 1); posicao++) {
      const doLugar = (mandatos || []).filter((m) => m.cargoId === c.cargoId && Number(m.posicao) === posicao);
      const atual = doLugar.find((m) => vigente(m, hoje));
      const base = { cargoId: c.cargoId, posicao, rotulo: rotuloDoCargo(c, posicao), cobrado: !!c.cobrado };
      if (atual) {
        linhas.push({ ...base, vago: false, mandatoId: atual.mandatoId ?? null, membroId: atual.membroId, nome: nomeComTitulo(atual.nome, atual.cargoMinisterial), ate: atual.fim });
        continue;
      }
      // o último que saiu (encerrado antes da hora ou com o mandato vencido), para o "vago desde ... · o X saiu"
      const saidas = doLugar
        .map((m) => ({ m, saiu: m.encerradoEm ? m.encerradoEm : m.fim < hoje ? diaSeguinte(m.fim) : null }))
        .filter((x) => x.saiu && x.saiu <= hoje)
        .sort((a, b) => (a.saiu < b.saiu ? 1 : a.saiu > b.saiu ? -1 : 0));
      const ultimo = saidas[0] || null;
      if (c.cobrado) vagos++;
      linhas.push({ ...base, vago: true, vagoDesde: ultimo ? ultimo.saiu : null, quemSaiu: ultimo ? primeiroNome(ultimo.m.nome) : null });
    }
  }
  return { linhas, vagos };
}

function mesesEntre(de, ate) {
  const [a1, m1, d1] = de.split("-").map(Number);
  const [a2, m2, d2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// A situação da congregação na lista da área (a mais urgente primeiro). `info`: { semDirigente, semDirigenteDesde, vagos: [rótulos], conferidoEm }.
const MESES_PARA_CONFERIR = 6;
function situacaoDaCongregacao(info, hoje) {
  const vagos = (info && info.vagos) || [];
  if (info && (info.semDirigente || info.semDirigenteDesde)) {
    return { texto: info.semDirigenteDesde ? `sem dirigente desde ${dataCurta(info.semDirigenteDesde)}` : "sem dirigente", tom: "verm" };
  }
  const conferido = info && info.conferidoEm ? String(info.conferidoEm).slice(0, 10) : null;
  if (!conferido) return { texto: "dados sem conferir", tom: "ouro" };
  const meses = mesesEntre(conferido, hoje);
  if (meses > MESES_PARA_CONFERIR) return { texto: `sem conferir há ${meses} meses`, tom: "ouro" };
  if (meses === MESES_PARA_CONFERIR) return { texto: `conferido há ${meses} meses`, tom: "ouro" };
  if (vagos.length) {
    const nomes = new Set(vagos.map((r) => r.replace(/^\d+º\s+/, "")));
    if (nomes.size === 1) return { texto: `${[...nomes][0].toLowerCase()}${vagos.length > 1 ? "s vagos" : " vago"}`, tom: "ouro" };
    return { texto: `${vagos.length} cargos vagos`, tom: "ouro" };
  }
  return { texto: "em dia", tom: "verde" };
}

// O nome com o título da função eclesiástica da ficha, como no desenho ("Pr. Abel Nogueira", "Pb. Ivan Castro", "Ev. Marcos Pinto", "Dc. Otávio Lima").
// Missionário e auxiliar ficam sem título (decisão da construção, "para conferir").
const TITULOS = { PASTOR: "Pr.", EVANGELISTA: "Ev.", PRESBITERO: "Pb.", DIACONO: "Dc." };
function nomeComTitulo(nome, cargoMinisterial) {
  const n = String(nome || "").trim();
  if (!n) return "";
  const t = TITULOS[cargoMinisterial];
  return t ? `${t} ${n}` : n;
}

module.exports = { nomeComTitulo, nivelDaVisao, rotuloDoCargo, fimDoMandato, dataValida, montarDiretoria, situacaoDaCongregacao, mesesEntre, dataCurta, vigente, MESES_PARA_CONFERIR };
