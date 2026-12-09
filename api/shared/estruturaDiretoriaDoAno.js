// shared/estruturaDiretoriaDoAno.js — A DIRETORIA DE JANEIRO (FASE 10, módulo 3; r33-posse "janeiro", aprovada em 25/11/2026): as regras puras da tela
// "A diretoria de Vila Nova para 2027". A consulta fica em shared/estruturaDiretoriaDoAnoDb.js e a rota em api/Estrutura (GET estrutura/diretoria-do-ano/{id}).
//
// As regras dele (docs/plano/fase-10-registro-ate-02-12-2026.md, a virada aprovada na r33):
//  - a Geral renova só o executivo (os dirigentes e os pastores de área); a diretoria não se renova em lote nem é cadastrada antes pelo dirigente que sai:
//    no ano novo, o dirigente (o mesmo ou o novo) cadastra a dele, cargo por cargo (o pastor de área, a da área);
//  - de 01/01 até ele preencher, o cargo vago fica sem o acesso que dava (o tesoureiro não entra na tesouraria);
//  - o acesso de cada um vale desde o aceite do termo (r34): a linha diz "valendo" com o aceite e "termo pendente" sem ele.
// A linha de cada cargo e posição (a mesma lista da ficha: shared/estrutura.js, montarDiretoria):
//  - VAGO: "Vice-dirigente: vago" · "vago desde 01/01", com o "Preencher ›" (o servidor marca quem pode, como na ficha);
//  - VALENDO / TERMO: "1º secretário · Débora Lima" · "posta hoje · esperando o aceite dela" ("renovado pela Geral", só do executivo; "aceitou às 10h02").
const regras = require("./estrutura");

const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const DO_EXECUTIVO = new Set([regras.CARGO_DIRIGENTE, regras.CARGO_PASTOR_DE_AREA]);
const dois = (n) => String(n).padStart(2, "0");

// o dia e a hora em Brasília de um instante do banco (UTC; o Brasil está sem horário de verão desde 2019)
function emBrasilia(v) {
  if (!v) return null;
  const d = new Date(v instanceof Date ? v.getTime() : String(v));
  if (Number.isNaN(d.getTime())) return null;
  const b = new Date(d.getTime() - 3 * 3600 * 1000);
  return { dia: `${b.getUTCFullYear()}-${dois(b.getUTCMonth() + 1)}-${dois(b.getUTCDate())}`, hora: `${b.getUTCHours()}h${dois(b.getUTCMinutes())}` };
}
const dataCurta = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

// a linha de baixo de quem está no cargo: quem pôs (ou "renovado pela Geral") e o aceite
function subDeQuemEsta(l, e, hoje) {
  const partes = [];
  const posto = emBrasilia(e.postoEm);
  const f = e.sexo === "F";
  if (e.renovado && DO_EXECUTIVO.has(l.rotulo)) partes.push("renovado pela Geral");
  else if (posto) partes.push(`${f ? "posta" : "posto"} ${posto.dia === hoje ? "hoje" : `em ${dataCurta(posto.dia)}`}`);
  const aceito = emBrasilia(e.aceitoEm);
  if (aceito) partes.push(aceito.dia === hoje ? `aceitou às ${aceito.hora}` : `aceito em ${dataCurta(aceito.dia)}`);
  else if (e.temTermo) partes.push(`esperando o aceite ${f ? "dela" : "dele"}`);
  return partes.join(" · ");
}

// `lugar`: { tipo: "CONGREGACAO" | "AREA", id, nome, numero }; `diretoria`: a da ficha, com o "podePreencher" marcado (shared/estrutura.js);
// `extras`: Map mandatoId -> { postoEm, aceitoEm, temTermo, sexo, renovado } (o mandato de quem está, lido no banco); `membroId`: quem vê.
function montarDiretoriaDoAno({ hoje, lugar, diretoria, extras, membroId }) {
  const ano = anoDe(hoje);
  const info = extras || new Map();
  let voceRenovado = false;
  const linhas = ((diretoria && diretoria.linhas) || []).map((l) => {
    const base = { chave: `${l.cargoId}-${l.posicao}`, cargoId: l.cargoId, posicao: l.posicao, rotulo: l.rotulo, cobrado: !!l.cobrado };
    if (l.vago) {
      return { ...base, estado: "VAGO", titulo: `${l.rotulo}: vago`, sub: l.vagoDesde ? `vago desde ${dataCurta(l.vagoDesde)}` : "vago",
        vagoDesde: l.vagoDesde || null, podePreencher: !!l.podePreencher };
    }
    const e = info.get(l.mandatoId);
    if (e && e.renovado && DO_EXECUTIVO.has(l.rotulo) && membroId != null && Number(l.membroId) === Number(membroId)) voceRenovado = true;
    const valendo = !e || !e.temTermo || !!e.aceitoEm;
    return { ...base, estado: valendo ? "VALENDO" : "TERMO", titulo: `${l.rotulo} · ${l.nome}`, sub: e ? subDeQuemEsta(l, e, hoje) : "",
      nome: l.nome, mandatoId: l.mandatoId ?? null, podePreencher: false };
  });
  const tesoureiro = linhas.find((l) => l.estado === "VAGO" && /tesoureiro/i.test(l.rotulo));
  return {
    ano, deAno: ano - 1, lugar,
    linhas,
    vagos: linhas.filter((l) => l.estado === "VAGO" && l.cobrado).length,
    total: linhas.length,
    voceRenovado,
    // o exemplo do aviso ("o 2º tesoureiro não entra na tesouraria"): o primeiro tesoureiro vago, se houver
    tesoureiroVago: tesoureiro ? tesoureiro.rotulo : null
  };
}

module.exports = { montarDiretoriaDoAno };
