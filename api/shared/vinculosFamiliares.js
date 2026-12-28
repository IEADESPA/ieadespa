// shared/vinculosFamiliares.js (v1.11)
// Validação/criação de vínculo familiar, extraída de GestaoVinculosFamiliares
// pra ser reaproveitada também pelo autoatendimento (MeusVinculosFamiliares) —
// mesma regra pros dois: não pode vínculo consigo mesmo, as duas matrículas
// precisam existir, tipo de vínculo precisa estar ativo, sem duplicata.
const { registrarAuditoria } = require("./auditoria");

// #245 (rodada 41, aprovada em 22/12/2026) — "como fica na ficha": o que a OUTRA pessoa é da dona da ficha ("neto dela"). Liga-se de um lado só: quem foi
// ligada (MembroId) é o lado do rótulo direto ("Avô ou avó de"), e na ficha dela a outra é o neto; na ficha do neto, a outra é a avó. A ordem das chaves é a
// da lista das Configurações. Cada lado: [ele, ela, sem o sexo na ficha].
const IRMAO = ["irmão", "irmã", "irmão ou irmã"], CUNHADO = ["cunhado", "cunhada", "cunhado(a)"], CONJUGE = ["cônjuge", "cônjuge", "cônjuge"];
const CONJUGE_DO_NETO = ["cônjuge do neto(a)", "cônjuge do neto(a)", "cônjuge do neto(a)"];
const PARENTESCO = {
  CONJUGE: { doMembro: CONJUGE, doParente: CONJUGE },
  PAI_FILHO: { doMembro: ["filho", "filha", "filho(a)"], doParente: ["pai", "mãe", "pai ou mãe"] },
  SOGRO_GENRO_NORA: { doMembro: ["genro", "nora", "genro ou nora"], doParente: ["sogro", "sogra", "sogro(a)"] },
  PADRASTO_ENTEADO: { doMembro: ["enteado", "enteada", "enteado(a)"], doParente: ["padrasto", "madrasta", "padrasto ou madrasta"] },
  IRMAO: { doMembro: IRMAO, doParente: IRMAO },
  AVO_NETO: { doMembro: ["neto", "neta", "neto(a)"], doParente: ["avô", "avó", "avô ou avó"] },
  CUNHADO: { doMembro: CUNHADO, doParente: CUNHADO },
  AVO_CONJUGE: { doMembro: CONJUGE_DO_NETO, doParente: ["avô do cônjuge", "avó do cônjuge", "avô ou avó do cônjuge"] }
};
const ORDEM_DOS_TIPOS = Object.keys(PARENTESCO);
const lugar = (sexo) => (sexo === "M" ? 0 : sexo === "F" ? 1 : 2);

// `donoEhMembro`: a dona da ficha é a ponta MembroId do vínculo. Vínculo criado à mão (sem palavras aqui): null, e a tela mostra o rótulo.
function parentescoNaFicha({ tipoCodigo, donoEhMembro, sexoOutra, sexoDono }) {
  if (!ORDEM_DOS_TIPOS.includes(tipoCodigo)) return null;
  const palavra = PARENTESCO[tipoCodigo][donoEhMembro ? "doMembro" : "doParente"][lugar(sexoOutra)];
  return palavra + [" dele", " dela", ""][lugar(sexoDono)];
}

// A lista das Configurações: cada vínculo em uso, com o grau e quantas ligações tem. Na ordem do desenho; o criado à mão vai no fim.
async function listarTipos(pool) {
  const r = await pool.request().query(`
    SELECT t.TipoVinculoId AS tipoVinculoId, t.Codigo AS codigo, t.RotuloDireto AS umLado, t.RotuloInverso AS outroLado, t.Grau AS grau, COUNT(v.VinculoId) AS ligacoes
    FROM TiposVinculoFamiliar t LEFT JOIN VinculosFamiliares v ON v.TipoVinculoId = t.TipoVinculoId
    WHERE t.Ativo = 1
    GROUP BY t.TipoVinculoId, t.Codigo, t.RotuloDireto, t.RotuloInverso, t.Grau
    ORDER BY t.TipoVinculoId`);
  const posicao = (t) => { const i = ORDEM_DOS_TIPOS.indexOf(t.codigo); return i < 0 ? ORDEM_DOS_TIPOS.length : i; };
  return r.recordset.sort((a, b) => posicao(a) - posicao(b));
}

// `soDaSecretaria` (a lista do próprio membro, M-1 da #90, decisão de 09/12/2026: "só a secretaria liga"): só o vínculo que a secretaria ligou. Fica de
// fora o do autoatendimento antigo, pela marca PeloAutoatendimento (migração 191, gravada uma vez com a regra de antes). Não se mede mais por "quem ligou
// não é nenhuma das pontas": isso escondia também o vínculo que a secretária liga na PRÓPRIA família (#144). Todo vínculo novo nasce sem a marca (o padrão 0
// da coluna): só a secretaria liga.
async function listarVinculosDeMembro(pool, sql, membroId, { soDaSecretaria = false } = {}) {
  // A lista da secretaria (GestaoVinculosFamiliares) fica com o SQL de sempre; só a do próprio membro (Meus vínculos)
  // esconde o que ele mesmo ligou pelo autoatendimento antigo (M-1 da #90, 09/12/2026; a marca da 191, #144).
  const ondeDoMembro = "v.MembroId = @membroId OR v.MembroParenteId = @membroId";
  const onde = soDaSecretaria
    ? `(${ondeDoMembro})\n      AND v.PeloAutoatendimento = 0`
    : ondeDoMembro;
  const result = await pool.request().input("membroId", sql.Int, membroId).query(`
    SELECT v.VinculoId AS vinculoId,
           CASE WHEN v.MembroId = @membroId THEN v.MembroParenteId ELSE v.MembroId END AS outraPessoaId,
           m2.Nome AS outraPessoaNome,
           t.Codigo AS tipoCodigo, t.Grau AS grau, CASE WHEN v.MembroId = @membroId THEN 1 ELSE 0 END AS donoEhMembro,
           m2.Sexo AS sexoOutra, dono.Sexo AS sexoDono,
           CASE WHEN v.MembroId = @membroId THEN t.RotuloDireto ELSE COALESCE(t.RotuloInverso, t.RotuloDireto) END AS rotulo,
           CASE WHEN v.MembroId = @membroId THEN v.ResponsavelLegal ELSE 0 END AS outraPessoaEhResponsavel
    FROM VinculosFamiliares v
    JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId
    JOIN MembroReferencia m2 ON m2.MembroId = CASE WHEN v.MembroId = @membroId THEN v.MembroParenteId ELSE v.MembroId END
    JOIN MembroReferencia dono ON dono.MembroId = @membroId
    WHERE ${onde}
    ORDER BY m2.Nome`);
  return result.recordset.map(({ donoEhMembro, sexoOutra, sexoDono, ...v }) =>
    ({ ...v, parentesco: parentescoNaFicha({ tipoCodigo: v.tipoCodigo, donoEhMembro: !!donoEhMembro, sexoOutra, sexoDono }) }));
}

async function listarTodosVinculos(pool, sql) {
  const result = await pool.request().query(`
    SELECT v.VinculoId AS vinculoId, v.MembroId AS membroId, m1.Nome AS nome,
           v.MembroParenteId AS membroParenteId, m2.Nome AS parenteNome,
           t.Codigo AS tipoCodigo, t.RotuloDireto AS rotulo, v.ResponsavelLegal AS responsavelLegal
    FROM VinculosFamiliares v
    JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId
    JOIN MembroReferencia m1 ON m1.MembroId = v.MembroId
    JOIN MembroReferencia m2 ON m2.MembroId = v.MembroParenteId
    ORDER BY m1.Nome`);
  return result.recordset;
}

// Retorna { sucesso: false, mensagem } em caso de erro, ou { sucesso: true, mensagem, vinculoId }.
async function criarVinculo(pool, sql, { membroId, membroParenteId, tipoVinculoId, responsavelLegal, criadoPor }) {
  if (!membroId || !membroParenteId || !tipoVinculoId) {
    return { sucesso: false, mensagem: "Campos obrigatórios: membroId, membroParenteId, tipoVinculoId." };
  }
  if (Number(membroId) === Number(membroParenteId)) {
    return { sucesso: false, mensagem: "Uma pessoa não pode ter vínculo familiar consigo mesma." };
  }
  const membrosExistem = await pool.request().input("a", sql.Int, membroId).input("b", sql.Int, membroParenteId)
    .query(`SELECT MembroId FROM MembroReferencia WHERE MembroId IN (@a, @b)`);
  if (membrosExistem.recordset.length < 2) {
    return { sucesso: false, mensagem: "Cadastre as duas pessoas antes de vincular." };
  }
  const tipo = await pool.request().input("id", sql.Int, tipoVinculoId).query(`SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE TipoVinculoId = @id AND Ativo = 1`);
  if (tipo.recordset.length === 0) {
    return { sucesso: false, mensagem: "Tipo de vínculo inválido." };
  }
  const duplicado = await pool.request().input("a", sql.Int, membroId).input("b", sql.Int, membroParenteId)
    .query(`SELECT 1 FROM VinculosFamiliares WHERE (MembroId = @a AND MembroParenteId = @b) OR (MembroId = @b AND MembroParenteId = @a)`);
  if (duplicado.recordset.length > 0) {
    return { sucesso: false, mensagem: "Já existe um vínculo familiar cadastrado entre essas duas pessoas." };
  }

  const result = await pool.request()
    .input("membroId", sql.Int, membroId)
    .input("membroParenteId", sql.Int, membroParenteId)
    .input("tipoVinculoId", sql.Int, tipoVinculoId)
    .input("responsavelLegal", sql.Bit, responsavelLegal === true)
    .input("criadoPor", sql.Int, criadoPor)
    .query(`
      INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal, CriadoPor)
      OUTPUT INSERTED.VinculoId
      VALUES (@membroId, @membroParenteId, @tipoVinculoId, @responsavelLegal, @criadoPor)`);
  const vinculoId = result.recordset[0].VinculoId;

  await registrarAuditoria({
    tabela: "VinculosFamiliares",
    registroId: vinculoId,
    acao: "Criou vínculo familiar",
    usuarioId: criadoPor,
    dadosDepois: { membroId, membroParenteId, tipoVinculoId, responsavelLegal: responsavelLegal === true }
  });

  return { sucesso: true, mensagem: "✅ Vínculo familiar cadastrado.", vinculoId };
}

async function removerVinculo(pool, sql, vinculoId, usuarioId) {
  const antes = await pool.request().input("id", sql.Int, vinculoId).query(`SELECT MembroId, MembroParenteId, TipoVinculoId FROM VinculosFamiliares WHERE VinculoId = @id`);
  if (antes.recordset.length === 0) {
    return { sucesso: false, mensagem: "Vínculo não encontrado." };
  }
  await pool.request().input("id", sql.Int, vinculoId).query(`DELETE FROM VinculosFamiliares WHERE VinculoId = @id`);
  await registrarAuditoria({ tabela: "VinculosFamiliares", registroId: Number(vinculoId), acao: "Removeu vínculo familiar", usuarioId, dadosAntes: antes.recordset[0] });
  return { sucesso: true, mensagem: "✅ Vínculo removido.", registroAntes: antes.recordset[0] };
}

module.exports = { parentescoNaFicha, listarTipos, listarVinculosDeMembro, listarTodosVinculos, criarVinculo, removerVinculo };
