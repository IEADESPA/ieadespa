// shared/vinculosFamiliares.js (v1.11)
// Validação/criação de vínculo familiar, extraída de GestaoVinculosFamiliares
// pra ser reaproveitada também pelo autoatendimento (MeusVinculosFamiliares) —
// mesma regra pros dois: não pode vínculo consigo mesmo, as duas matrículas
// precisam existir, tipo de vínculo precisa estar ativo, sem duplicata.
const { registrarAuditoria } = require("./auditoria");

// O SENTIDO DO VÍNCULO (#245, 28/12/2026): liga-se na ficha de uma pessoa (MembroId), e o rótulo direto diz o que a OUTRA (MembroParenteId) é dela: na ficha do
// Pedro, "Rute: avó de". É assim em todo caminho que grava ou gravou: a ficha, a tela antiga, o autoatendimento antigo e o "Meus dados" (LGPD); o responsável
// legal é também a outra. Mas ninguém garante que quem ligou leu assim (a ficha nova chegou a mostrar as opções sem o nome): por isso, ao MOSTRAR, o sentido
// gravado não decide nada (naFicha, abaixo).
//
// "Como fica na ficha" (rodada 41): o que a outra pessoa é da dona da ficha ("neto dela"). A ordem das chaves é a da lista das Configurações. Cada lado: [ele,
// ela, sem o sexo na ficha]; o neutro é o que se diz quando não há sinal seguro de quem é quem. `anos`: quantos anos, ao menos, o lado direto é mais velho.
const IRMAO = ["irmão", "irmã", "irmão ou irmã"], CUNHADO = ["cunhado", "cunhada", "cunhado(a)"], CONJUGE = ["cônjuge", "cônjuge", "cônjuge"];
const PARENTESCO = {
  CONJUGE: { igual: CONJUGE },
  PAI_FILHO: { direto: ["pai", "mãe", "pai ou mãe"], inverso: ["filho", "filha", "filho(a)"], neutro: "pai/mãe ou filho(a)", anos: 10 },
  SOGRO_GENRO_NORA: { neutro: "sogro(a) ou genro/nora" },
  PADRASTO_ENTEADO: { direto: ["padrasto", "madrasta", "padrasto ou madrasta"], inverso: ["enteado", "enteada", "enteado(a)"], neutro: "padrasto/madrasta ou enteado(a)" },
  IRMAO: { igual: IRMAO },
  AVO_NETO: { direto: ["avô", "avó", "avô ou avó"], inverso: ["neto", "neta", "neto(a)"], neutro: "avô/avó ou neto(a)", anos: 20 },
  CUNHADO: { igual: CUNHADO },
  AVO_CONJUGE: { neutro: "avô/avó do cônjuge ou cônjuge do neto(a)" }
};
const ORDEM_DOS_TIPOS = Object.keys(PARENTESCO);
const doCatalogo = (codigo) => (ORDEM_DOS_TIPOS.includes(codigo) ? PARENTESCO[codigo] : null);
const lugar = (sexo) => (sexo === "M" ? 0 : sexo === "F" ? 1 : 2);

// De que lado está a OUTRA pessoa: "direto" (a mãe, a avó), "inverso" (o filho, o neto) ou null (não se sabe). Só por sinal seguro: o responsável legal (a ponta
// MembroParenteId) e a diferença de idade (`maisVelha`: quantos dias a outra nasceu antes da dona; null = falta um nascimento). Os dois têm de concordar.
// A idade sozinha só prova pai/filho e avô/neto; no sogro e no avô do cônjuge não há sinal seguro.
function ladoDaOutra({ tipoCodigo, donoEhMembro, responsavelLegal, maisVelha }) {
  const { direto, anos } = PARENTESCO[tipoCodigo];
  if (!direto) return null;
  const temIdade = maisVelha !== null && maisVelha !== undefined;
  const cabe = (lado) => (lado === "direto" ? maisVelha : -maisVelha) >= (anos || 0) * 365;
  if (responsavelLegal) {
    const lado = donoEhMembro ? "direto" : "inverso";
    return !temIdade || cabe(lado) ? lado : null;
  }
  return anos && temIdade ? ["direto", "inverso"].find(cabe) || null : null;
}

// O nome do vínculo visto da ficha da dona ("Pai ou mãe de"); sem sinal seguro, os dois lados juntos. O criado à mão fica como foi gravado.
function rotuloDaOutra(v) {
  if (!v.rotuloInverso) return v.rotuloDireto;
  const lado = doCatalogo(v.tipoCodigo) ? ladoDaOutra(v) : v.donoEhMembro ? "direto" : "inverso";
  return lado ? (lado === "direto" ? v.rotuloDireto : v.rotuloInverso) : `${v.rotuloDireto} / ${v.rotuloInverso}`;
}

// A linha do banco como a ficha a mostra. Vínculo criado à mão: parentesco null, e a tela mostra o rótulo. O sexo e os sinais não saem na resposta.
function naFicha({ donoEhMembro, sexoOutra, sexoDono, rotuloDireto, rotuloInverso, responsavelLegal, maisVelha, ...v }) {
  const sinais = { tipoCodigo: v.tipoCodigo, donoEhMembro, rotuloDireto, rotuloInverso, responsavelLegal, maisVelha };
  const p = doCatalogo(v.tipoCodigo);
  const palavras = p && (p.igual || p[ladoDaOutra(sinais)]);
  const parentesco = !p ? null : palavras ? palavras[lugar(sexoOutra)] + [" dele", " dela", ""][lugar(sexoDono)] : p.neutro;
  return { ...v, rotulo: rotuloDaOutra(sinais), parentesco };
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
           t.RotuloDireto AS rotuloDireto, t.RotuloInverso AS rotuloInverso, v.ResponsavelLegal AS responsavelLegal,
           DATEDIFF(DAY, m2.DataNascimento, dono.DataNascimento) AS maisVelha,
           CASE WHEN v.MembroId = @membroId THEN v.ResponsavelLegal ELSE 0 END AS outraPessoaEhResponsavel
    FROM VinculosFamiliares v
    JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId
    JOIN MembroReferencia m2 ON m2.MembroId = CASE WHEN v.MembroId = @membroId THEN v.MembroParenteId ELSE v.MembroId END
    JOIN MembroReferencia dono ON dono.MembroId = @membroId
    WHERE ${onde}
    ORDER BY m2.Nome`);
  return result.recordset.map(naFicha);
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

module.exports = { naFicha, rotuloDaOutra, listarTipos, listarVinculosDeMembro, listarTodosVinculos, criarVinculo, removerVinculo };
