// shared/cargosDaGeral.js (#242, decisão do responsável de 22/12/2026) — os CARGOS DA GERAL postos na Estrutura: a diretoria e o Conselho Fiscal, na mesma
// tela "Preencher o cargo", já com o acesso e a cadeira.
//
// O MANDATO DA ESTRUTURA É A FONTE ÚNICA: nada é copiado para Permissões (Lideranca) nem para as cadeiras (Assentos). Quem precisa do acesso ou da cadeira lê o
// mandato por aqui; quando ele vence ou é encerrado, os dois acabam junto. O que foi dado à parte em Permissões ou em Órgãos continua como está.
//
// Cada cargo tem UM papel (Permissões > Papéis: o acesso, lido ao vivo, que só muda quem tem "permissoes") e UMA cadeira (os códigos de shared/diretoria.js).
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

// O papel do cargo, no SQL (os nomes são os da lista acima): o mandato aberto da Geral, que vale hoje (@hoje), com o papel dele em `p`.
const PAPEL_DO_CARGO = `CASE ec.Nome ${CARGOS_DA_GERAL.map((c) => `WHEN N'${c.cargo}' THEN N'${c.papel}'`).join(" ")} END`;
const MANDATOS_COM_PAPEL = `FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL'
    JOIN MembroReferencia m ON m.MembroId = em.MembroId AND m.Status = 'ATIVO'
    JOIN Papeis p ON p.PapelId = (SELECT MIN(x.PapelId) FROM Papeis x WHERE x.Nivel = N'GLOBAL' AND x.Nome = ${PAPEL_DO_CARGO})
    WHERE em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`;

// O acesso que os cargos da Geral dão à pessoa hoje: [{ mandatoId, cargo, fim, admissao, permissoes }], na ordem da lista. O papel sem permissão fica de fora
// (só a cadeira). Quem monta a concessão: shared/acessoPeloCargo.js.
const listaDoTexto = (t) => String(t || "").split(",").map((p) => p.trim()).filter(Boolean);
const diaIso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
async function acessosDaPessoa(executor, membroId, hoje) {
  const r = await executor.request().input("m", sql.Int, membroId).input("hoje", sql.Date, hoje).query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
    SELECT em.MandatoId, ec.Nome AS CargoDaGeral, em.Fim, m.DataAdmissao, p.Permissoes ${MANDATOS_COM_PAPEL} AND em.MembroId = @m
    ORDER BY ec.Ordem, em.MandatoId`);
  return ((r && r.recordset) || []).filter((x) => x.CargoDaGeral).map((x) => ({ mandatoId: Number(x.MandatoId), cargo: x.CargoDaGeral, fim: diaIso(x.Fim), admissao: diaIso(x.DataAdmissao),
    permissoes: listaDoTexto(x.Permissoes) })).filter((x) => x.permissoes.length > 0);
}

// Os três módulos da tela (Perfis de acesso, O meu acesso) que o papel dá: o módulo em que se age e o que só se vê (o Financeiro do Secretário Geral e do
// Conselho Fiscal, que confere e vota). As outras permissões do papel não são destes módulos.
const MODULO_DA_PERMISSAO = { pessoas: "membros", financeiro: "financeiro", estrutura: "estrutura" };
const SO_VE = { pessoas_ver: "membros", financeiro_ver: "financeiro", conselho_fiscal: "financeiro" };
const ORDEM_DOS_MODULOS = ["membros", "financeiro", "estrutura"];
function modulosDoPapel(permissoes) {
  const age = ORDEM_DOS_MODULOS.filter((m) => permissoes.some((p) => MODULO_DA_PERMISSAO[p] === m));
  return { modulos: age, soVe: ORDEM_DOS_MODULOS.filter((m) => !age.includes(m) && permissoes.some((p) => SO_VE[p] === m)) };
}
// o que cada papel dos cargos da Geral dá: Map nome do papel → { permissoes, modulos, soVe } (o primeiro da Geral com o nome, como no acesso)
async function lerPapeis(executor) {
  const r = await executor.request().query(`SELECT Nome, Permissoes FROM Papeis WHERE Nivel = N'GLOBAL' AND Nome IN (${PAPEIS_DOS_CARGOS.map((p) => `N'${p}'`).join(", ")}) ORDER BY PapelId DESC`);
  return new Map(((r && r.recordset) || []).map((x) => { const permissoes = listaDoTexto(x.Permissoes); return [x.Nome, { permissoes, ...modulosDoPapel(permissoes) }]; }));
}

module.exports = { CARGOS_DA_GERAL, PAPEIS_DOS_CARGOS, DIRETORIA, CONSELHO, SEM_FIM, MANDATOS_COM_PAPEL, doCargo, ocupantes, acessosDaPessoa, modulosDoPapel, lerPapeis };
