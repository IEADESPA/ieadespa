// tools/ensaio-importacao/par-juntar.js — o PAR DO JUNTAR que exercita os dois comandos que pedem o ALTER do banco (#110).
//
// O juntar só pede o ALTER em dois casos (a revisão permanente de 01/12/2026, bloco 2, I3): o DISABLE TRIGGER, quando a ficha que sai tem linha numa
// tabela com gatilho (a proteção do histórico), e o SET IDENTITY_INSERT, ao desfazer, quando a junção arquivou uma linha de tabela com número automático.
// Um par como a importação deixa (só a ficha e as pendências) junta e desfaz SEM nenhum dos dois: passaria com ou sem a permissão. Este par tem as duas
// coisas: a ficha que sai com um consentimento de comunicação (tabela com gatilho) e as duas no mesmo ministério (a linha da que sai é arquivada ao
// juntar e volta com o número de antes ao desfazer). Só dados de mentira.
//
// Quem usa: tools/e2e-localdb/e2e-110-permissao-juntar.js e o ensaio (tools/ensaio-importacao/ensaio-localdb.js).
"use strict";

/** Põe no par as duas linhas que fazem o juntar e o desfazer pedirem o ALTER. `fica` e `sai` são matrículas que já existem. */
async function prepararPar(q, { fica, sai, departamentoId }) {
  await q(`INSERT INTO MembrosMinisterios (MembroId, DepartamentoId, Desde) VALUES (@fica, @d, '2019-03-10'), (@sai, @d, '2021-08-01')`, { fica, sai, d: departamentoId });
  await q(`INSERT INTO ComunicacaoConsentimentos (MembroId, Canal, Categoria, Concedido, Origem, TextoVersao, TextoHash)
    VALUES (@sai, N'EMAIL', N'EVENTOS', 1, N'MEU_PAINEL', N'v1', REPLICATE(N'e', 64))`, { sai });
}

/** O retrato do par, para conferir que o desfazer volta tudo como era (as linhas com o mesmo número). */
async function retratoDoPar(q, { fica, sai }) {
  return JSON.stringify([
    await q("SELECT MembroId, Nome, CongregacaoId FROM MembroReferencia WHERE MembroId IN (@fica, @sai) ORDER BY MembroId", { fica, sai }),
    await q("SELECT MembroMinisterioId, MembroId, DepartamentoId, EncerradoEm FROM MembrosMinisterios WHERE MembroId IN (@fica, @sai) ORDER BY MembroMinisterioId", { fica, sai }),
    await q("SELECT ConsentimentoId, MembroId FROM ComunicacaoConsentimentos WHERE MembroId IN (@fica, @sai) ORDER BY ConsentimentoId", { fica, sai })
  ]);
}

/**
 * Conta os comandos que pedem o ALTER enquanto `fazer` roda: cada request.query do mssql (o de verdade ou a ponte do LocalDB) passa por aqui.
 * Devolve { r (o que `fazer` devolveu), desligar (DISABLE TRIGGER), religar (ENABLE TRIGGER), numero (SET IDENTITY_INSERT ... ON) }.
 */
async function contandoComandos(sql, fazer) {
  const original = sql.Request.prototype.query;
  const c = { desligar: 0, religar: 0, numero: 0 };
  sql.Request.prototype.query = function (texto, ...resto) {
    const t = String(texto || "");
    c.desligar += (t.match(/\bDISABLE TRIGGER\b/gi) || []).length;
    c.religar += (t.match(/\bENABLE TRIGGER\b/gi) || []).length;
    c.numero += (t.match(/\bSET IDENTITY_INSERT\b[^;]*\bON\b/gi) || []).length;
    return original.call(this, texto, ...resto);
  };
  try { return { r: await fazer(), ...c }; } finally { sql.Request.prototype.query = original; }
}

/** Quem fica e quem sai, como a rota decide (a comparação usa a regra dela): o par se prepara na ficha que SAI de verdade. Sem resposta, null. */
async function quemFicaPelaRota({ chamarRota, token, a, b }) {
  const c = await chamarRota("FichasRepetidas/index.js", { token: token(), metodo: "GET", binding: { acao: "comparar" }, query: { a, b } });
  const corpo = c && c.status === 200 ? c.body || {} : {};
  return corpo.fica && corpo.sai ? { fica: corpo.fica.matricula, sai: corpo.sai.matricula } : null;
}

/** Compara, junta e desfaz o par pela rota de verdade (FichasRepetidas), com a sessão da Secretaria Geral; conta os comandos de cada passo. */
async function juntarEDesfazer({ sql, chamarRota, token, fica, sai }) {
  const F = (acao, extra) => chamarRota("FichasRepetidas/index.js", { token: token(), binding: { acao }, ...extra });
  const c = await F("comparar", { metodo: "GET", query: { a: fica, b: sai } });
  const versao = c.body && c.body.versao;
  const juntar = await contandoComandos(sql, () => F("juntar", { metodo: "POST", corpo: { a: fica, b: sai, escolhas: {}, versao } }));
  const juncaoId = juntar.r && juntar.r.body && juntar.r.body.juncaoId;
  const desfazer = juncaoId
    ? await contandoComandos(sql, () => F("desfazer", { metodo: "POST", corpo: { juncaoId, motivo: "ensaio: a prova da permissão do juntar" } }))
    : null;
  return { comparar: c, juntar, desfazer };
}

module.exports = { prepararPar, retratoDoPar, contandoComandos, quemFicaPelaRota, juntarEDesfazer };
