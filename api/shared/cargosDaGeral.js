// shared/cargosDaGeral.js (#242, decisão do responsável de 22/12/2026) — os CARGOS DA GERAL postos na Estrutura: a diretoria e o Conselho Fiscal, na mesma
// tela "Preencher o cargo", já com o acesso e a cadeira.
//
// O MANDATO DA ESTRUTURA É A FONTE ÚNICA: nada é copiado para Permissões (Lideranca) nem para as cadeiras (Assentos). Quem precisa do acesso ou da cadeira lê o
// mandato por aqui; quando ele vence ou é encerrado, os dois acabam junto. O que foi dado à parte em Permissões ou em Órgãos continua como está.
//
// O MANDATO PRECISA ESTAR CONFIRMADO por quem dá os acessos (a tabela EstruturaAcessosConfirmados, migração 226): o posto pela tela nasce confirmado por quem o
// pôs; o de antes espera a confirmação no painel (shared/estruturaConfirmarDb.js). Sem ela, nem o acesso nem a cadeira; as conferências de quem entra (o
// acúmulo, o parente, a cadeira ocupada) contam também os que esperam.
//
// Cada cargo tem UM papel (Permissões > Papéis: o acesso, lido ao vivo, que só muda quem tem "permissoes") e UMA cadeira (os códigos de shared/diretoria.js).
// Quem faz o mesmo trabalho tem o mesmo papel (03/12/2026: o 1º e o 2º têm as mesmas prerrogativas). Os cargos e os papéis nascem nas migrações 002, 400 e
// 226; o nome liga os três, por isso esses papéis não se renomeiam (api/GestaoCatalogos) e a lista fixa dos cargos não tem tela de renomear.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const { tempoDeMembro } = require("./estrutura");

// a trava de aplicação de quem mexe nestas cadeiras, uma pessoa por vez: a posse e a confirmação (a Estrutura) e a cadeira nova (Órgãos, api/GestaoAssentos)
const TRAVA = "estrutura-cargos-da-geral";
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
// O suplente do Conselho Fiscal ou do CEI (os códigos das cadeiras, em shared/diretoria.js): não é titular do órgão; só entra no lugar de um.
const ehSuplente = (orgao, cadeira) => (orgao === CONSELHO || orgao === "CEI") && /^SUPLENTE/i.test(cadeira || "");
const doCargo = (nome) => CARGOS_DA_GERAL.find((c) => c.cargo === nome) || null;
const PAPEIS_DOS_CARGOS = Object.freeze([...new Set(CARGOS_DA_GERAL.map((c) => c.papel))]);
// o nome do papel quando o de sempre já é de um papel de outro nível (a 226 o cria assim); os dois são reservados em Permissões > Papéis
const comGeral = (papel) => `${papel} (Geral)`;
const PAPEIS_RESERVADOS = Object.freeze([...PAPEIS_DOS_CARGOS, ...PAPEIS_DOS_CARGOS.map(comGeral)]);

const listaDoTexto = (t) => String(t || "").split(",").map((p) => p.trim()).filter(Boolean);
const diaIso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
// num banco de antes da 226 (ou da Estrutura), ninguém tem cargo da Geral por aqui
const COM_OS_CARGOS = "IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.EstruturaAcessosConfirmados', N'U') IS NOT NULL";

// Quem EXERCE os cargos da Geral em algum dia de `de` a `ate` (sem datas, hoje): [{ membroId, nome, orgao, cadeira, inicio, fim, confirmado, fichaACompletar }], na ordem da lista. A régua é a do acesso:
// o mandato aberto e confirmado, a pessoa ATIVA no rol e com os 90 dias de membro. Com `todos`, qualquer mandato aberto, para as conferências de quem entra.
// Com `noDia`, também o mandato encerrado depois de `de`: quem estava no cargo num dia que já passou (a reunião daquele dia).
// `pedirSql` dá um pedido novo (do pool ou da transação de quem chama). `orgao` estreita a um dos dois.
const SEM_FIM = "9999-12-31";
async function ocupantes(pedirSql, { orgao, de = hojeBrasilia(), ate = de, todos = false, noDia = false } = {}) {
  const r = await pedirSql().input("de", sql.Date, de).input("ate", sql.Date, ate).query(`${COM_OS_CARGOS}
    SELECT em.MembroId, m.Nome, m.Status AS Situacao, m.SituacaoMembro, m.DataAdmissao, ec.Nome AS Cargo, em.Inicio, em.Fim,
      CASE WHEN EXISTS (SELECT 1 FROM EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId) THEN 1 ELSE 0 END AS Confirmado
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL' JOIN MembroReferencia m ON m.MembroId = em.MembroId
    WHERE em.EscopoTipo = N'GLOBAL' AND ${noDia ? "(em.EncerradoEm IS NULL OR em.EncerradoEm > @de)" : "em.EncerradoEm IS NULL"} AND em.Inicio <= @ate AND em.Fim >= @de`);
  const exerce = (x) => Number(x.Confirmado) === 1 && x.Situacao === "ATIVO" && tempoDeMembro(diaIso(x.DataAdmissao), de).pode;
  const linhas = ((r && r.recordset) || []).filter((x) => todos || exerce(x));
  return CARGOS_DA_GERAL.filter((c) => !orgao || c.orgao === orgao).flatMap((c) => linhas.filter((x) => x.Cargo === c.cargo)
    .map((x) => ({ membroId: Number(x.MembroId), nome: x.Nome, orgao: c.orgao, cadeira: c.cadeira, inicio: diaIso(x.Inicio), fim: diaIso(x.Fim), confirmado: Number(x.Confirmado) === 1,
      fichaACompletar: x.SituacaoMembro === "ARROLAMENTO" })));
}

// Os dois órgãos destes cargos no cadastro: Map sigla → { orgaoId, nome }.
async function orgaosDosCargos(pedirSql) {
  const r = await pedirSql().query(`SELECT OrgaoId, Nome, Sigla FROM Orgaos WHERE Sigla IN ('${DIRETORIA}', '${CONSELHO}')`);
  return new Map(r.recordset.map((o) => [o.Sigla, { orgaoId: Number(o.OrgaoId), nome: o.Nome }]));
}

// O papel do cargo, no SQL (os nomes são os da lista acima): o mandato aberto e confirmado da Geral, que vale hoje (@hoje), com o papel dele em `p` (o nome
// exato, o mais curto, antes do "(Geral)"). Quem usa põe o COM_OS_CARGOS antes.
const PAPEL_DO_CARGO = `CASE ec.Nome ${CARGOS_DA_GERAL.map((c) => `WHEN N'${c.cargo}' THEN N'${c.papel}'`).join(" ")} END`;
const MANDATOS_COM_PAPEL = `FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL'
    JOIN EstruturaAcessosConfirmados ac ON ac.MandatoId = em.MandatoId
    JOIN MembroReferencia m ON m.MembroId = em.MembroId AND m.Status = 'ATIVO'
    JOIN Papeis p ON p.PapelId = (SELECT TOP 1 x.PapelId FROM Papeis x WHERE x.Nivel = N'GLOBAL' AND x.Nome IN (${PAPEL_DO_CARGO}, ${PAPEL_DO_CARGO} + N' (Geral)')
      ORDER BY LEN(x.Nome), x.PapelId)
    WHERE em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`;

// O acesso que os cargos da Geral dão à pessoa hoje: [{ mandatoId, cargo, fim, admissao, permissoes }], na ordem da lista. O papel sem permissão fica de fora
// (só a cadeira). Quem monta a concessão: shared/acessoPeloCargo.js.
async function acessosDaPessoa(executor, membroId, hoje) {
  const r = await executor.request().input("m", sql.Int, membroId).input("hoje", sql.Date, hoje).query(`${COM_OS_CARGOS}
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
// o que cada papel dos cargos da Geral dá: Map nome do papel → { permissoes, modulos, soVe } (o nome exato e, na falta, o "(Geral)", como no acesso)
async function lerPapeis(executor) {
  const r = await executor.request().query(`SELECT Nome, Permissoes FROM Papeis WHERE Nivel = N'GLOBAL' AND Nome IN (${PAPEIS_RESERVADOS.map((p) => `N'${p}'`).join(", ")}) ORDER BY LEN(Nome) DESC, PapelId DESC`);
  return new Map(((r && r.recordset) || []).map((x) => { const permissoes = listaDoTexto(x.Permissoes); return [x.Nome.replace(/ \(Geral\)$/, ""), { permissoes, ...modulosDoPapel(permissoes) }]; }));
}

// Os mandatos da Geral, abertos e que ainda não acabaram, que esperam a confirmação: Set de mandatoId.
async function idsQueEsperam(executor, hoje) {
  const r = await executor.request().input("hoje", sql.Date, hoje).query(`${COM_OS_CARGOS}
    SELECT em.MandatoId AS EsperaConfirmacao FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'GERAL' AND ec.Ativo = 1
    WHERE em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Fim >= @hoje
      AND NOT EXISTS (SELECT 1 FROM EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId)`);
  return new Set(((r && r.recordset) || []).filter((x) => x.EsperaConfirmacao != null).map((x) => Number(x.EsperaConfirmacao)));
}
// Guarda quem confirmou, na transação de quem põe no cargo ou confirma.
const gravarConfirmacao = (pedirSql, mandatoId, por) => pedirSql().input("id", sql.Int, mandatoId).input("por", sql.Int, por)
  .query("INSERT INTO EstruturaAcessosConfirmados (MandatoId, ConfirmadoPor) VALUES (@id, @por)");

module.exports = { CARGOS_DA_GERAL, PAPEIS_DOS_CARGOS, PAPEIS_RESERVADOS, TRAVA, DIRETORIA, CONSELHO, SEM_FIM, COM_OS_CARGOS, MANDATOS_COM_PAPEL, ehSuplente, doCargo, ocupantes, orgaosDosCargos, acessosDaPessoa,
  modulosDoPapel, lerPapeis, idsQueEsperam, gravarConfirmacao };
