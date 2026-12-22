// shared/cargosDaGeral.js (#242, decisão do responsável de 22/12/2026) — os CARGOS DA GERAL postos na Estrutura: a diretoria e o Conselho Fiscal, na mesma
// tela "Preencher o cargo", já com o acesso e a cadeira.
//
// O MANDATO DA ESTRUTURA É A FONTE ÚNICA: nada é copiado para Permissões (Lideranca) nem para as cadeiras (Assentos). Quem precisa do acesso ou da cadeira lê o
// mandato por aqui; quando ele vence ou é encerrado, os dois acabam junto. O que foi dado à parte em Permissões ou em Órgãos continua como está.
//
// Cada cargo tem UM papel (Catálogos > Papéis: o acesso, lido ao vivo, que só muda quem tem "permissoes") e UMA cadeira (os códigos de shared/diretoria.js).
// Quem faz o mesmo trabalho tem o mesmo papel (03/12/2026: o 1º e o 2º têm as mesmas prerrogativas). Os cargos e os papéis nascem nas migrações 002, 400 e
// 226; o nome liga os três, por isso esses papéis não se renomeiam (api/GestaoCatalogos) e a lista fixa dos cargos não tem tela de renomear.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");

const DIRETORIA = "DIRETORIA_EXECUTIVA";
const CONSELHO = "CONSELHO_FISCAL";
const cargo = (nome, papel, orgao, cadeira) => Object.freeze({ cargo: nome, papel, orgao, cadeira });
const CARGOS_DA_GERAL = Object.freeze([
  cargo("Presidente", "Presidente", DIRETORIA, "PRESIDENTE"),
  ...[1, 2, 3, 4].map((n) => cargo(`${n}º Vice-Presidente`, "Vice-Presidente", DIRETORIA, `VICE_PRESIDENTE_${n}`)),
  cargo("Secretário Geral", "Secretário Geral", DIRETORIA, "SECRETARIO_1"),
  cargo("2º Secretário Geral", "Secretário Geral", DIRETORIA, "SECRETARIO_2"),
  cargo("3º Secretário Geral", "Secretário Geral", DIRETORIA, "SECRETARIO_3"),
  cargo("Tesoureiro Geral", "Tesoureiro", DIRETORIA, "TESOUREIRO_1"),
  cargo("2º Tesoureiro Geral", "Tesoureiro", DIRETORIA, "TESOUREIRO_2"),
  ...[1, 2, 3].map((n) => cargo(`${n}º Titular do Conselho Fiscal`, "Conselho Fiscal", CONSELHO, `TITULAR_${n}`)),
  ...[1, 2, 3].map((n) => cargo(`${n}º Suplente do Conselho Fiscal`, "Suplente do Conselho Fiscal", CONSELHO, `SUPLENTE_${n}`))
]);
const doCargo = (nome) => CARGOS_DA_GERAL.find((c) => c.cargo === nome) || null;
const PAPEIS_DOS_CARGOS = Object.freeze([...new Set(CARGOS_DA_GERAL.map((c) => c.papel))]);

// Quem está nos cargos da Geral em algum dia de `de` a `ate` (o mandato aberto; sem datas, hoje): [{ membroId, nome, ativo, orgao, cadeira }], na ordem da
// lista. `pedirSql` dá um pedido novo (do pool ou da transação de quem chama). `orgao` estreita a um dos dois. Num banco sem a Estrutura, ninguém.
const SEM_FIM = "9999-12-31";
async function ocupantes(pedirSql, { orgao, de = hojeBrasilia(), ate = de } = {}) {
  const r = await pedirSql().input("de", sql.Date, de).input("ate", sql.Date, ate).query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
    SELECT em.MembroId, m.Nome, m.Status AS Situacao, ec.Nome AS Cargo
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL' JOIN MembroReferencia m ON m.MembroId = em.MembroId
    WHERE em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Inicio <= @ate AND em.Fim >= @de`);
  const linhas = (r && r.recordset) || [];
  return CARGOS_DA_GERAL.filter((c) => !orgao || c.orgao === orgao).flatMap((c) => linhas.filter((x) => x.Cargo === c.cargo)
    .map((x) => ({ membroId: Number(x.MembroId), nome: x.Nome, ativo: x.Situacao === "ATIVO", orgao: c.orgao, cadeira: c.cadeira })));
}

module.exports = { CARGOS_DA_GERAL, PAPEIS_DOS_CARGOS, DIRETORIA, CONSELHO, SEM_FIM, doCargo, ocupantes };
