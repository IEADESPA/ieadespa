// shared/quemTemOCargo.js (#238, 22/12/2026) — QUEM TEM O CARGO X NO LUGAR Y HOJE, lendo os dois cadastros: a Estrutura (EstruturaMandatos) e o antigo
// (Lideranca, a tela de Permissões). Uma função só para as listas da congregação: a entrega do bloco, o pré-cadastro lançado pela liderança, o aviso de
// transferência, as assinaturas do mural e o dirigente (a lista de congregações, o catálogo e o site).
//
// Pela ESTRUTURA vale o mandato que dá o acesso hoje, com as regras de shared/acessoPeloCargo.js: já começou, não venceu, não foi encerrado (a troca, a
// saída do rol, a medida cautelar), o termo de posse aceito (ou o do mandato de onde o 2º subiu a 1º) e 90 dias de membro. O perfil não conta aqui: sem
// módulo marcado, o cargo continua sendo dela.
// Pelo CADASTRO ANTIGO vale a linha em vigor (acessoVigente), menos a de quem já SAIU do mesmo cargo no mesmo lugar, porque a troca na Estrutura não mexe
// na Lideranca: o mandato dela venceu ou foi trocado (e a linha é de antes disso), ou a Estrutura já tem outras pessoas em todas as posições do cargo (o
// dirigente é um; o tesoureiro, dois). O fim por outra causa (a disciplina, a medida) também fecha a linha antiga: se ela está aberta, alguém a deu de novo.
// "Dada de novo" se lê em CriadoEm: em Permissões, tirar e dar outra vez faz uma linha nova; só alterar a que já existe não muda essa data.
// Nos dois, só quem está ATIVO no rol. Quem está nos dois cadastros aparece uma vez, com o cargo da Estrutura.
const { sql } = require("./db");
const { hojeBrasilia, HOJE_BRASILIA_SQL, acessoVigente, diaBrasiliaSql } = require("./dataBrasilia");
const regras = require("./estrutura");
const { permissoesDosModulos } = require("./acessoPeloCargo");

// O papel do cadastro antigo e o cargo da lista da Estrutura (migração 400) que é o mesmo; os outros papéis não têm par e nunca saem por causa de uma troca.
// O nome é comparado inteiro: "Secretária de Jovens" e "Secretário de Reuniões" não são a secretaria da congregação. O papel da secretaria é criado pela
// Geral na tela; com um nome fora desta lista, a pessoa continua aparecendo até ser tirada em Permissões.
const PAPEIS_DA_SECRETARIA = ["Secretário", "Secretária", ...["Secretário", "Secretária", "Secretaria"].flatMap((s) => [`${s} Local`, `${s} da Congregação`, `${s} de Congregação`])];
const CARGO_DO_PAPEL = `CASE WHEN p.Nome = N'Dirigente de Congregação' THEN N'${regras.CARGO_DIRIGENTE}' WHEN p.Nome = N'Pastor de Área' THEN N'${regras.CARGO_PASTOR_DE_AREA}'
      WHEN p.Nome IN (N'Tesoureiro Local', N'Tesoureiro') THEN N'Tesoureiro'
      WHEN p.Nome IN (${PAPEIS_DA_SECRETARIA.map((n) => `N'${n}'`).join(", ")}) THEN N'Secretário' END`;
const LUGARES = "(N'CONGREGACAO', N'AREA')";

// As regras valem para um dia: hoje (as listas) ou o dia da reunião (@dia), que pode já ter passado. Nele, o mandato ainda não encerrado (`aberto`), o termo já
// aceito (`aceito`) e o mandato que já tinha vencido ou sido trocado (`venceuAte`, `trocouAte`).
const HOJE = { hoje: HOJE_BRASILIA_SQL, aberto: "em.EncerradoEm IS NULL", aceito: "t.AceitoEm IS NOT NULL", venceuAte: "", trocouAte: "" };
const NO_DIA = { hoje: "@dia", aberto: "(em.EncerradoEm IS NULL OR em.EncerradoEm > @dia)", aceito: `${diaBrasiliaSql("t.AceitoEm")} <= CONVERT(varchar(10), @dia, 120)`,
  venceuAte: " AND em.Fim < @dia", trocouAte: " AND em.EncerradoEm <= @dia" };

const antigos = (d) => `SELECT l.LiderancaId, l.EscopoTipo, l.EscopoId, l.MembroId, ISNULL(${diaBrasiliaSql("l.CriadoEm")}, '') AS DadaEm, p.Nome AS Papel, p.Permissoes, ${CARGO_DO_PAPEL} AS Cargo
    FROM Lideranca l LEFT JOIN Papeis p ON p.PapelId = l.PapelId WHERE l.EscopoTipo IN ${LUGARES} AND ${acessoVigente("l", d.hoje)}`;
const LINHAS_ANTIGAS = `SELECT 0 AS DaEstrutura, a.EscopoTipo, a.EscopoId, a.MembroId, a.Cargo, NULL AS Posicao, NULL AS Posicoes, NULL AS Ordem, NULL AS Perfil, NULL AS Modulos,
      a.Papel, a.Permissoes, a.LiderancaId AS Id FROM antigos a`;

const donos = (d) => `SELECT em.MandatoId, em.EscopoTipo, em.EscopoId, em.MembroId, em.Posicao, ec.Nome AS Cargo, ec.Posicoes, ec.Ordem, pc.Nome AS Perfil,
      (SELECT STRING_AGG(ep.Modulo, N',') FROM EstruturaPerfis ep WHERE ep.CargoId = ISNULL(em.PerfilCargoId, em.CargoId)) AS Modulos
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId JOIN MembroReferencia m ON m.MembroId = em.MembroId
    LEFT JOIN EstruturaCargos pc ON pc.CargoId = em.PerfilCargoId
    WHERE em.EscopoTipo IN ${LUGARES} AND ${d.aberto} AND em.Inicio <= ${d.hoje} AND em.Fim >= ${d.hoje}
      AND m.Status = N'ATIVO' AND (m.DataAdmissao IS NULL OR m.DataAdmissao <= DATEADD(DAY, -${regras.DIAS_DE_MEMBRO_PARA_O_CARGO}, ${d.hoje}))
      AND EXISTS (SELECT 1 FROM EstruturaTermos t WHERE ${d.aceito} AND t.MandatoId IN (em.MandatoId, em.SubiuDeMandatoId))`;
const LINHAS_DA_ESTRUTURA = `SELECT 1 AS DaEstrutura, d.EscopoTipo, d.EscopoId, d.MembroId, d.Cargo, d.Posicao, d.Posicoes, d.Ordem, d.Perfil, d.Modulos,
      NULL AS Papel, NULL AS Permissoes, d.MandatoId AS Id FROM donos d`;
// os mandatos da pessoa da linha antiga, no mesmo cargo e no mesmo lugar
const O_MESMO_CARGO = `FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      WHERE em.MembroId = a.MembroId AND em.EscopoTipo = a.EscopoTipo AND em.EscopoId = a.EscopoId AND ec.Nome = a.Cargo`;
// a saída só vale para a linha dada até ela: até o último dia do mandato que venceu, ou até o dia da troca
const saiuDepoisDeReceber = (d) => `(((${d.aberto} AND em.Fim < ${d.hoje}) OR (em.Motivo = N'VENCIDO'${d.venceuAte})) AND a.DadaEm <= CONVERT(varchar(10), em.Fim, 120))
        OR (em.Motivo = N'TROCA'${d.trocouAte} AND a.DadaEm <= CONVERT(varchar(10), em.EncerradoEm, 120))`;
const quemNaoSaiu = (d) => `NOT (EXISTS (SELECT 1 ${O_MESMO_CARGO} AND (${saiuDepoisDeReceber(d)}))
        AND NOT EXISTS (SELECT 1 ${O_MESMO_CARGO} AND ${d.aberto} AND em.Fim >= ${d.hoje}))
      AND NOT EXISTS (SELECT 1 FROM donos d WHERE d.EscopoTipo = a.EscopoTipo AND d.EscopoId = a.EscopoId AND d.Cargo = a.Cargo AND d.MembroId <> a.MembroId
        GROUP BY d.Posicoes HAVING COUNT(DISTINCT d.MembroId) >= d.Posicoes)`;

// A Estrutura primeiro, na ordem dos cargos (o 1º antes do 2º); depois o antigo, do mais novo ao mais velho.
const consulta = (partes, linhas) => `WITH ${partes}
  SELECT x.DaEstrutura, x.EscopoTipo, x.EscopoId, CASE x.EscopoTipo WHEN N'CONGREGACAO' THEN c.Nome ELSE ar.Nome END AS Lugar, x.MembroId, m.Nome, m.Sexo, m.CargoMinisterial,
    x.Cargo, x.Posicao, x.Posicoes, x.Perfil, x.Modulos, x.Papel, x.Permissoes
  FROM (${linhas}) x JOIN MembroReferencia m ON m.MembroId = x.MembroId AND m.Status = N'ATIVO'
  LEFT JOIN Congregacoes c ON x.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = x.EscopoId
  LEFT JOIN Areas ar ON x.EscopoTipo = N'AREA' AND ar.AreaId = x.EscopoId
  WHERE (@tipo IS NULL OR x.EscopoTipo = @tipo) AND (@lugar IS NULL OR x.EscopoId = @lugar) AND (@membro IS NULL OR x.MembroId = @membro) AND (@cargo IS NULL OR x.Cargo = @cargo)
  ORDER BY x.DaEstrutura DESC, x.Ordem, x.Posicao, CASE WHEN x.DaEstrutura = 1 THEN x.Id ELSE -x.Id END`;
// Num banco sem as tabelas da Estrutura até a 433 (as bases antigas dos roteiros), só o cadastro antigo. Vai por sp_executesql, compilada só quando roda,
// pelo mesmo motivo do acessoPeloCargo: a coluna que não existe recusaria o lote inteiro.
const texto = (s) => `N'${s.replace(/'/g, "''")}'`;
const COM_A_ESTRUTURA = `OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL
    AND COL_LENGTH(N'dbo.EstruturaMandatos', N'PerfilCargoId') IS NOT NULL AND COL_LENGTH(N'dbo.EstruturaMandatos', N'SubiuDeMandatoId') IS NOT NULL`;
const QUEM_TEM = `DECLARE @consulta NVARCHAR(MAX) = CASE WHEN ${COM_A_ESTRUTURA}
  THEN ${texto(consulta(`donos AS (${donos(HOJE)}), antigos AS (${antigos(HOJE)})`, `${LINHAS_DA_ESTRUTURA} UNION ALL ${LINHAS_ANTIGAS} WHERE ${quemNaoSaiu(HOJE)}`))}
  ELSE ${texto(consulta(`antigos AS (${antigos(HOJE)})`, LINHAS_ANTIGAS))} END;
  EXEC sp_executesql @consulta, N'@tipo NVARCHAR(12), @lugar INT, @membro INT, @cargo NVARCHAR(80)', @tipo = @tipo, @lugar = @lugar, @membro = @membro, @cargo = @cargo;`;

// As linhas antigas que não valem no dia para a Câmara e o Colégio: a de quem saiu (a mesma regra das listas) e a da pessoa que a Estrutura já pôs no mesmo cargo
// e lugar, com o mandato começado. Essa conta só pela Estrutura, com o termo aceito (investidosNoDia): a linha antiga não dispensa o termo.
const POSTA_PELA_ESTRUTURA = `EXISTS (SELECT 1 ${O_MESMO_CARGO} AND ${NO_DIA.aberto} AND em.Inicio <= @dia AND em.Fim >= @dia)`;
const NAO_VALEM = `IF ${COM_A_ESTRUTURA} EXEC sp_executesql ${texto(`WITH donos AS (${donos(NO_DIA)}), antigos AS (${antigos(NO_DIA)})
  SELECT a.LiderancaId AS NaoVale FROM antigos a WHERE (@membro IS NULL OR a.MembroId = @membro) AND (${POSTA_PELA_ESTRUTURA} OR NOT (${quemNaoSaiu(NO_DIA)}))`)},
  N'@dia DATE, @membro INT', @dia = @dia, @membro = @membro;`;

function permissoesDaLinha(l) {
  if (!l.DaEstrutura) return String(l.Permissoes || "").split(",").map((p) => p.trim()).filter(Boolean);
  return permissoesDosModulos(String(l.Modulos || "").split(","), l.EscopoTipo === "AREA" && (l.Perfil || l.Cargo) === regras.CARGO_PASTOR_DE_AREA);
}
function papelDaLinha(l) {
  if (!l.DaEstrutura) return l.Papel || "";
  return l.Perfil ? `Sem cargo, perfil de ${l.Perfil.toLowerCase()}` : regras.rotuloDoCargo({ nome: l.Cargo, posicoes: Number(l.Posicoes) }, Number(l.Posicao));
}

/** Quem tem cargo hoje: [{ tipo, lugarId, lugar, membroId, nome, sexo, cargoMinisterial, papel, permissoes }], uma linha por pessoa e lugar.
 *  `pedido`: um pedido novo do pool ou da transação de quem chama. `tipo`: CONGREGACAO, AREA ou null (as duas); `lugarId`: a congregação ou a área;
 *  `cargo`: o nome na lista da Estrutura ("Dirigente", "Tesoureiro"); `membroId`: uma pessoa só. */
async function quemTemOCargo(pedido, { tipo = "CONGREGACAO", lugarId = null, cargo = null, membroId = null } = {}) {
  const r = await pedido.input("tipo", sql.NVarChar(12), tipo).input("lugar", sql.Int, lugarId).input("membro", sql.Int, membroId).input("cargo", sql.NVarChar(80), cargo).query(QUEM_TEM);
  const porPessoa = new Map();
  for (const l of r.recordset || []) {
    const chave = `${l.EscopoTipo} ${l.EscopoId} ${l.MembroId}`;
    const ja = porPessoa.get(chave);
    if (ja) ja.permissoes = [...new Set([...ja.permissoes, ...permissoesDaLinha(l)])];
    else porPessoa.set(chave, { tipo: l.EscopoTipo, lugarId: Number(l.EscopoId), lugar: l.Lugar || "", membroId: Number(l.MembroId), nome: l.Nome, sexo: l.Sexo || null,
      cargoMinisterial: l.CargoMinisterial || null, papel: papelDaLinha(l), permissoes: permissoesDaLinha(l) });
  }
  return [...porPessoa.values()];
}

/** O dirigente de cada congregação: Map(congregacaoId → nome). Só o nome: é o que a lista de congregações e o site mostram. */
async function dirigentesDeHoje(pool) {
  const nomes = new Map();
  for (const d of await quemTemOCargo(pool.request(), { cargo: regras.CARGO_DIRIGENTE })) if (!nomes.has(d.lugarId)) nomes.set(d.lugarId, d.nome);
  return nomes;
}

// #227, decisão do responsável de 30/12/2026 — quem entra na Câmara e no Colégio de Dirigentes pelo cargo posto na Estrutura: SÓ depois de aceitar o termo de
// posse, que é a condição da investidura (Estatuto, Art. 57; Regimento, Art. 116-A, IV). O nome é o do papel do cadastro antigo, o que as listas já mostram.
const NOME_NO_ORGAO = { [regras.CARGO_DIRIGENTE]: "Dirigente de Congregação", [regras.CARGO_PASTOR_DE_AREA]: "Pastor de Área" };

/** Quem estava investido em algum dos `cargos` da congregação ou da área no `dia` (hoje, sem ele): o cargo já começado e não acabado, o termo deste mandato
 *  aceito até esse dia, a pessoa ativa e com os 90 dias de membro. [{ membroId, nome, congregacao (o lugar), situacaoMembro, cargoOuFuncao }], uma linha por
 *  mandato. `pedido`: um pedido novo. `membroId`: uma pessoa só. */
async function investidosNoDia(pedido, { cargos, dia, membroId = null }) {
  const noDia = dia || hojeBrasilia();
  const r = await pedido.input("cargos", sql.NVarChar(200), JSON.stringify(cargos)).input("dia", sql.Date, noDia).input("membro", sql.Int, membroId).query(`
    IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL
    SELECT em.MembroId, m.Nome, m.SituacaoMembro, CONVERT(char(10), m.DataAdmissao, 23) AS DataAdmissao, ec.Nome AS Cargo, COALESCE(c.Nome, ar.Nome) AS Congregacao,
      ${diaBrasiliaSql("t.AceitoEm")} AS Aceito
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = em.EscopoTipo
    JOIN MembroReferencia m ON m.MembroId = em.MembroId AND m.Status = N'ATIVO'
    LEFT JOIN EstruturaTermos t ON t.MandatoId = em.MandatoId
    LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
    LEFT JOIN Areas ar ON em.EscopoTipo = N'AREA' AND ar.AreaId = em.EscopoId
    WHERE em.EscopoTipo IN ${LUGARES} AND ec.Nome IN (SELECT value FROM OPENJSON(@cargos)) AND (@membro IS NULL OR em.MembroId = @membro)
      AND em.Inicio <= @dia AND em.Fim >= @dia AND (em.EncerradoEm IS NULL OR em.EncerradoEm > @dia)
    ORDER BY em.MandatoId`);
  return (r.recordset || []).filter((x) => x.Aceito && x.Aceito <= noDia && regras.tempoDeMembro(x.DataAdmissao, noDia).pode)
    .map((x) => ({ membroId: Number(x.MembroId), nome: x.Nome, congregacao: x.Congregacao, situacaoMembro: x.SituacaoMembro, cargoOuFuncao: NOME_NO_ORGAO[x.Cargo] || x.Cargo }));
}

/** As linhas de Permissões (LiderancaId) que não contam na Câmara nem no Colégio no `dia` (hoje, sem ele), como a lista em JSON que a consulta de quem chama
 *  recebe: `l.LiderancaId NOT IN (SELECT value FROM OPENJSON(@naoValem))`. `pedido`: um pedido novo. `membroId`: uma pessoa só. */
async function linhasQueNaoValem(pedido, { dia, membroId = null } = {}) {
  const r = await pedido.input("dia", sql.Date, dia || hojeBrasilia()).input("membro", sql.Int, membroId).query(NAO_VALEM);
  return JSON.stringify((r.recordset || []).filter((x) => x.NaoVale != null).map((x) => Number(x.NaoVale)));
}

module.exports = { quemTemOCargo, dirigentesDeHoje, investidosNoDia, linhasQueNaoValem };
