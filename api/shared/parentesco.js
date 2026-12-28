// shared/parentesco.js (v2.6)
// Art. 43 §3º, I — vedação de nepotismo no Conselho Fiscal: "cônjuges,
// companheiros ou parentes consanguíneos ou afins até o 2º grau... de
// membros da Diretoria Executiva ou de Tesoureiros de Departamentos".
//
// VinculosFamiliares nasceu (migração 011) com 4 tipos — CONJUGE, PAI_FILHO,
// IRMAO, SOGRO_GENRO_NORA — todos já exatamente até 2º grau isoladamente.
// BFS profundidade 2 sobre esse grafo (tratado como NÃO-DIRECIONADO: cada
// linha vale nos dois sentidos, independente de quem é MembroId/
// MembroParenteId) cobre também combinações que não têm um tipo próprio no
// catálogo — ex: avô/neto (2x PAI_FILHO em cadeia), cunhado (CONJUGE+IRMAO).
//
// #245 (migração 232): os vínculos de avô, cunhado e avô do cônjuge resumem num
// só o que antes eram dois passos da cadeia, e contam 2 (senão a avó ligada
// direto levaria ao tio, que é 3º grau). Os 4 de antes contam 1, como sempre.
//
// Limitação real, documentada: a vedação também cita "Tesoureiros de
// Departamentos" — mas esse cargo não é rastreado em lugar nenhum do sistema
// hoje (não é Assento, não é Lideranca), então só a parte "membros da
// Diretoria Executiva" é verificável aqui.
const PROFUNDIDADE_MAXIMA = 2;
const TIPOS_DE_DOIS_PASSOS = ["AVO_NETO", "CUNHADO", "AVO_CONJUGE"];

async function vizinhos(pool, sql, membroIds) {
  // Nunca interpola texto cru: só inteiros válidos entram no IN (...) — a
  // lista de ids nunca é o corpo bruto da requisição (vem sempre de
  // MembroId já existente no banco ou coagida aqui), mas blindado mesmo assim.
  const idsValidos = Array.from(membroIds).map(Number).filter(Number.isInteger);
  if (idsValidos.length === 0) return new Map();
  const lista = idsValidos.join(",");
  const result = await pool.request().query(`
    SELECT v.MembroId AS a, v.MembroParenteId AS b,
           CASE WHEN t.Codigo IN ('${TIPOS_DE_DOIS_PASSOS.join("','")}') THEN 2 ELSE 1 END AS passos
    FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId
    WHERE v.MembroId IN (${lista}) OR v.MembroParenteId IN (${lista})
  `);
  const mapa = new Map();
  const ligar = (de, para, passos) => {
    if (!mapa.has(de)) mapa.set(de, []);
    mapa.get(de).push({ id: para, passos });
  };
  for (const row of result.recordset) {
    ligar(row.a, row.b, row.passos || 1);
    ligar(row.b, row.a, row.passos || 1);
  }
  return mapa;
}

// idsAlvo: Set<number> — retorna { encontrado, comMembroId } se existir
// caminho de até `profundidadeMaxima` passos entre membroId e algum de
// idsAlvo (default 2, Art. 43 §3º/Estatuto Art. 38 §2º — Conselho Fiscal e
// CEI). v3.2 passa 3 pra suspeição de relator de Processo Disciplinar
// (Regimento Art. 91).
async function existeParentescoAte2Grau(pool, sql, membroId, idsAlvo, profundidadeMaxima = PROFUNDIDADE_MAXIMA) {
  const origem = Number(membroId);
  // quem se alcança com cada número de passos; a pessoa vale na primeira (menor) vez em que aparece
  const aPassos = Array.from({ length: profundidadeMaxima + 1 }, () => new Set());
  aPassos[0].add(origem);
  const visitados = new Set();

  for (let passos = 0; passos <= profundidadeMaxima; passos++) {
    const fronteira = new Set([...aPassos[passos]].filter((id) => !visitados.has(id)));
    for (const id of fronteira) {
      if (idsAlvo.has(id)) return { encontrado: true, comMembroId: id };
      visitados.add(id);
    }
    if (passos === profundidadeMaxima || fronteira.size === 0) continue;
    const adjacencias = await vizinhos(pool, sql, fronteira);
    for (const id of fronteira) {
      for (const vizinho of adjacencias.get(id) || []) {
        if (passos + vizinho.passos <= profundidadeMaxima) aPassos[passos + vizinho.passos].add(vizinho.id);
      }
    }
  }

  return { encontrado: false, comMembroId: null };
}

module.exports = { existeParentescoAte2Grau };
