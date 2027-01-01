// shared/departamentosIgreja.js (#244, 28/12/2026; rodada 41, r41-deptos) — OS DEPARTAMENTOS E AS SECRETARIAS DA IGREJA: a lista de Configurações e o "Criar outro",
// só para a Secretaria Geral. Os 8 vêm da Igreja e não se excluem; o criado pela tela (CriadoEm preenchido), só enquanto não tem história (líder, quem serve,
// relatório, dinheiro). As pessoas da ficha não seguram: voltam ao departamento da idade (decisão dele de 30/12/2026).
// Quem lidera cada um se põe na Estrutura (shared/estruturaDepartamentosDb.js). De quem é cada pessoa: shared/departamentoDaIdade.js.
const { sql } = require("./db");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { fecharTransacao } = require("./transacao");
const { obterTrava } = require("./financeiroSeguro");
const { siglaNaTela } = require("./depRelatorios");
const { nomeComTitulo, lerMotivo } = require("./estrutura");
const daIdade = require("./departamentoDaIdade");
const { criarDoDepartamento } = require("./finCentrosDb");

const TIPOS = "(N'DEPARTAMENTO', N'SECRETARIA_ADJUNTA')";
const { TRAVA } = daIdade;
const IDADE_MAXIMA = 120;   // "até 120" quer dizer sem limite: a coluna fica vazia ("em diante")
const NOME_CURTO = { UCADESPA: "Crianças", UMADESPA: "Mocidade", USADESPA: "Senhoras", UHADESPA: "Homens", EBD: "EBD", FAMILIA: "Família" };
const GENTE = { UCADESPA: "Crianças", UMADESPA: "Jovens", USADESPA: "Senhoras", UHADESPA: "Homens" };
const ALCANCES = { CONGREGACAO: "local", AREA: "de área", GERAL: "geral" };
/** "Líder local", "Superintendente geral" (na EBD) */
const cargoDoNivel = (sigla, nivel) => `${sigla === "EBD" ? "Superintendente" : "Líder"} ${ALCANCES[nivel]}`;
const curta = (x) => ({ id: Number(x.DepartamentoId), nome: x.Nome, sigla: siglaNaTela(x.Sigla, x.Nome), curto: NOME_CURTO[x.Sigla] || x.Nome, gente: GENTE[x.Sigla] || "Pessoas", tipo: x.Tipo });

// ---------- de que idade é cada um, na tela ----------
// O mais novo tira a faixa dele dos outros (a mesma regra da conta das pessoas): aqui sai o que sobra para cada um, { de, ate (null = em diante), sexo }, ou
// { sobra: false } quando não sobra uma faixa só, igual para homens e mulheres se ele é dos dois.
function faixas(deps) {
  const porIdade = [...deps].filter((d) => d.de !== null && d.de !== undefined).sort((a, b) => b.id - a.id);
  const dono = (sexo, anos) => porIdade.find((d) => anos >= d.de && (d.ate === null || anos <= d.ate) && (!d.sexo || d.sexo === sexo));
  const idades = Array.from({ length: IDADE_MAXIMA + 1 }, (_, i) => i);
  return new Map(porIdade.map((d) => {
    const [dele, outra] = (d.sexo ? [d.sexo] : ["M", "F"]).map((s) => idades.filter((a) => dono(s, a) === d));
    const de = dele[0], ate = dele.at(-1);
    const inteira = dele.length > 0 && ate - de + 1 === dele.length && (!outra || outra.join() === dele.join());
    return [d.id, inteira ? { sobra: true, de, ate: ate === IDADE_MAXIMA ? null : ate, sexo: d.sexo || null } : { sobra: false }];
  }));
}
const DE_QUEM = { F: "mulheres, ", M: "homens, " };
function textoDaFaixa(f) {
  if (!f || !f.sobra) return "";
  const idade = f.ate === null ? (f.de === 0 ? "todas as idades" : `de ${f.de} anos em diante`) : f.de === 0 ? `até ${f.ate} anos` : f.de === f.ate ? `${f.de} anos` : `de ${f.de} a ${f.ate} anos`;
  return `${DE_QUEM[f.sexo] || ""}${idade}`;
}

// ---------- o pedido de criar ----------
const SEXO = { TODOS: null, MULHERES: "F", HOMENS: "M" };
const anos = (v) => { const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,3}$/.test(v.trim()) ? Number(v) : NaN; return Number.isInteger(n) && n >= 0 && n <= IDADE_MAXIMA ? n : null; };
const semAcento = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
// casais, coral e banda juntam gente de vários departamentos: são equipes (r41), nunca departamento
const E_EQUIPE = /\b(casal|casais|casad[oa]s?|corais|coral|bandas?|louvor|coreografias?)\b/i;
/** a faixa escrita: { de, ate, sexo } ou { erro } */
function lerFaixa(x) {
  const de = anos(x && x.de), ate = anos(x && x.ate), quem = (x && x.paraQuem) || "TODOS";
  if (de === null) return { erro: `Escreva a partir de que idade, de 0 a ${IDADE_MAXIMA} anos.` };
  if (ate === null) return { erro: `Escreva até que idade. Se não tiver limite, escreva ${IDADE_MAXIMA}.` };
  if (ate < de) return { erro: "O \"Até\" precisa ser igual ou maior que o \"De\"." };
  if (!Object.hasOwn(SEXO, quem)) return { erro: "Escolha para quem é." };
  return { de, ate: ate === IDADE_MAXIMA ? null : ate, sexo: SEXO[quem] };
}
const texto = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
function lerNovo(corpo) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { erro: "Pedido inválido." };
  const { tipo } = corpo, nome = texto(corpo.nome), servico = texto(corpo.servico);
  if (tipo !== "DEPARTAMENTO" && tipo !== "SECRETARIA_ADJUNTA") return { erro: "Escolha se é departamento ou secretaria." };
  if (nome.length < 3 || nome.length > 60) return { erro: "Escreva o nome, com 3 a 60 letras." };
  if (E_EQUIPE.test(semAcento(nome))) return { erro: "Casais, coral, louvor, banda e coreografia são \"Equipes\", não departamento nem secretaria." };
  const sigla = semAcento(nome).toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
  if (!sigla) return { erro: "Escreva o nome com letras." };
  const faixa = tipo === "DEPARTAMENTO" ? lerFaixa(corpo) : { de: null, ate: null, sexo: null };
  if (faixa.erro) return faixa;
  if (tipo === "SECRETARIA_ADJUNTA" && (servico.length < 5 || servico.length > 100)) return { erro: "Escreva que serviço ela vai fazer, com 5 a 100 letras." };
  const { motivo, erro } = lerMotivo(corpo.porQue);
  if (erro) return { erro: "Escreva por que criar, com 10 a 500 letras (fica guardado)." };
  return { tipo, nome, sigla, ...faixa, servico: tipo === "SECRETARIA_ADJUNTA" ? servico : null, porQue: motivo };
}

// ---------- a lista ----------
async function lerDepartamentos(pedir) {
  const r = await pedir().query(`SELECT DepartamentoId, Sigla, Nome, Tipo, IdadeDe, IdadeAte, Sexo, Servico, CriadoEm FROM Departamentos
    WHERE Ativo = 1 AND Tipo IN ${TIPOS} ORDER BY ISNULL(Numero, 9999), DepartamentoId`);
  return r.recordset.map((x) => ({ ...curta(x), codigo: x.Sigla, de: x.IdadeDe ?? null, ate: x.IdadeAte ?? null, sexo: x.Sexo || null, servico: x.Servico || null, criado: !!x.CriadoEm }));
}
/** quantas pessoas em cada um: o departamento é o da ficha; na secretaria, quem serve nela (Membros › "Onde serve"). `filtro`: SQL sobre m */
const CONTAGEM = (coluna, filtro = "1 = 1") => `SELECT x.DepartamentoId, ${coluna} AS Lugar, COUNT(*) AS N FROM MembroReferencia m
  CROSS APPLY (SELECT m.DepartamentoId UNION SELECT s.DepartamentoId FROM MembrosMinisterios s WHERE s.MembroId = m.MembroId AND s.EncerradoEm IS NULL) x
  WHERE ISNULL(m.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO') AND x.DepartamentoId IS NOT NULL AND ${filtro} GROUP BY x.DepartamentoId${coluna === "NULL" ? "" : `, ${coluna}`}`;
/** os criados que alguma linha do banco usa, fora a ficha das pessoas (que voltam): as mesmas chaves que barram o excluir(), lidas do próprio banco (tabela nova com chave entra sozinha) */
const EM_USO = `DECLARE @s NVARCHAR(MAX) = (SELECT STRING_AGG(CAST(CONCAT(N'SELECT d.DepartamentoId FROM ', QUOTENAME(OBJECT_SCHEMA_NAME(k.parent_object_id)), N'.', QUOTENAME(OBJECT_NAME(k.parent_object_id)), N' x JOIN ',
      QUOTENAME(OBJECT_NAME(k.referenced_object_id)), N' r ON r.', QUOTENAME(cr.name), N' = x.', QUOTENAME(cp.name), N' JOIN Departamentos d ON d.DepartamentoId = r.DepartamentoId AND d.CriadoEm IS NOT NULL') AS NVARCHAR(MAX)), N' UNION ')
    FROM sys.foreign_keys k JOIN sys.foreign_key_columns kc ON kc.constraint_object_id = k.object_id JOIN sys.columns cp ON cp.object_id = kc.parent_object_id AND cp.column_id = kc.parent_column_id
      JOIN sys.columns cr ON cr.object_id = kc.referenced_object_id AND cr.column_id = kc.referenced_column_id
    WHERE k.referenced_object_id IN (OBJECT_ID(N'dbo.Departamentos'), OBJECT_ID(N'dbo.EstruturaCargos'), OBJECT_ID(N'dbo.FinCentrosCusto'))
      AND k.parent_object_id NOT IN (OBJECT_ID(N'dbo.EstruturaCargos'), OBJECT_ID(N'dbo.FinCentrosCusto'), OBJECT_ID(N'dbo.EstruturaPerfis'), OBJECT_ID(N'dbo.MembroReferencia')));
  EXEC sp_executesql @s`;
async function listar(pool, hoje) {
  const [deps, gente, lideres, usados] = await Promise.all([
    lerDepartamentos(() => pool.request()),
    pool.request().query(CONTAGEM("NULL")),
    pool.request().input("hoje", sql.Date, hoje).query(`SELECT c.DepartamentoId, p.Nome, p.CargoMinisterial FROM EstruturaMandatos em
      JOIN EstruturaCargos c ON c.CargoId = em.CargoId AND c.Nivel = N'GERAL' AND c.DepartamentoId IS NOT NULL JOIN MembroReferencia p ON p.MembroId = em.MembroId
      WHERE em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje`),
    pool.request().query(EM_USO)
  ]);
  const doDep = faixas(deps), n = new Map(gente.recordset.map((x) => [Number(x.DepartamentoId), Number(x.N)]));
  const lider = new Map(lideres.recordset.map((x) => [Number(x.DepartamentoId), nomeComTitulo(x.Nome, x.CargoMinisterial)])), emUso = new Set(usados.recordset.map((x) => Number(x.DepartamentoId)));
  return deps.map((d) => ({ id: d.id, nome: d.nome, sigla: d.sigla, curto: d.curto, tipo: d.tipo, quem: d.tipo === "DEPARTAMENTO" ? textoDaFaixa(doDep.get(d.id)) : d.servico || "", pessoas: n.get(d.id) || 0,
    lider: lider.get(d.id) || null, cargo: cargoDoNivel(d.codigo, "GERAL"), podeExcluir: d.criado && !emUso.has(d.id) }));
}

// ---------- criar outro ----------
/** o que acontece se criar um departamento com esta faixa: { recusa } ou { choques: [{ nome, curto, faixa, saem, fica }], semDepartamento, total } */
async function previa(pedir, faixa, hoje) {
  const deps = await lerDepartamentos(pedir), NOVO = Number.MAX_SAFE_INTEGER;
  const antes = faixas(deps), depois = faixas([...deps, { id: NOVO, ...faixa }]);
  const mudou = deps.filter((d) => antes.has(d.id) && JSON.stringify(antes.get(d.id)) !== JSON.stringify(depois.get(d.id)));
  const semSobra = mudou.find((d) => antes.get(d.id).sobra && !depois.get(d.id).sobra);
  if (semSobra && faixa.sexo && !antes.get(semSobra.id).sexo) return { recusa: `Essa idade não dá: ${semSobra.nome} é ${textoDaFaixa(antes.get(semSobra.id))}, para homens e mulheres, e ficaria com idades diferentes para eles e para elas. Crie para homens e mulheres, ou escolha uma idade fora da faixa dela.` };
  if (semSobra) return { recusa: `Essa idade não dá: ${semSobra.nome} é ${textoDaFaixa(antes.get(semSobra.id))} e ficaria sem ninguém ou partida em dois pedaços. Escolha uma idade no começo ou no fim da faixa dela.` };
  const vao = await daIdade.quemIria(pedir, faixa, hoje), quantos = (id) => (vao.find((x) => x.departamentoId === id) || { pessoas: 0 }).pessoas;
  return {
    choques: deps.filter((d) => mudou.includes(d) || quantos(d.id)).map((d) => {
      const era = antes.get(d.id), de = Math.max(faixa.de, era.de), ate = Math.min(faixa.ate ?? IDADE_MAXIMA, era.ate ?? IDADE_MAXIMA);
      return { nome: d.nome, curto: d.curto, faixa: mudou.includes(d) ? textoDaFaixa({ sobra: true, de, ate: ate === IDADE_MAXIMA ? null : ate, sexo: null }) : "", saem: quantos(d.id), fica: textoDaFaixa(depois.get(d.id)) };
    }),
    semDepartamento: quantos(null), total: vao.reduce((s, x) => s + x.pessoas, 0)
  };
}

const recusa = (status, mensagem) => ({ status, body: { sucesso: false, mensagem } });
const NOME_DO_CARGO = "CONCAT(CASE n.Nivel WHEN N'CONGREGACAO' THEN N'Líder local de ' WHEN N'AREA' THEN N'Líder de área de ' ELSE N'Líder geral de ' END, @nome)";
async function criar(pool, visao, novo, hoje) {
  const t = new sql.Transaction(pool), pedir = () => new sql.Request(t);
  await t.begin();
  let ok = false;
  try {
    await pedir().query("SET XACT_ABORT ON");
    if (!(await obterTrava(pedir, TRAVA))) return recusa(409, "Outra pessoa está mudando os departamentos agora. Tente de novo em um instante.");
    const repetido = (await pedir().input("n", sql.NVarChar(150), novo.nome).input("s", sql.NVarChar(30), novo.sigla)
      .query("SELECT TOP 1 Nome FROM Departamentos WHERE Nome = @n COLLATE Latin1_General_CI_AI OR Sigla = @s")).recordset[0];
    if (repetido) return recusa(409, `Já existe "${repetido.Nome}". Escolha outro nome.`);
    const p = novo.tipo === "DEPARTAMENTO" ? await previa(pedir, novo, hoje) : {};
    if (p.recusa) return recusa(409, p.recusa);
    // o departamento, os três cargos de quem o lidera (sem módulo nenhum: ele ainda não tem relatório; a Geral marca em Perfis de acesso) e o centro de custo
    const id = Number((await pedir().input("s", sql.NVarChar(30), novo.sigla).input("nome", sql.NVarChar(150), novo.nome).input("tipo", sql.NVarChar(30), novo.tipo)
      .input("de", sql.TinyInt, novo.de).input("ate", sql.TinyInt, novo.ate).input("sexo", sql.NChar(1), novo.sexo).input("servico", sql.NVarChar(100), novo.servico)
      .input("porque", sql.NVarChar(500), novo.porQue).input("por", sql.Int, visao.membroId || null).query(`DECLARE @id INT;
        INSERT INTO Departamentos (Sigla, Nome, Numero, Ativo, Tipo, IdadeDe, IdadeAte, Sexo, Servico, PorQue, CriadoPor, CriadoEm)
          SELECT @s, @nome, ISNULL(MAX(Numero), 0) + 1, 1, @tipo, @de, @ate, @sexo, @servico, @porque, @por, SYSUTCDATETIME() FROM Departamentos;
        SET @id = SCOPE_IDENTITY();
        INSERT INTO EstruturaCargos (Nome, Nivel, Posicoes, Ordem, Cobrado, TermoModelo, DepartamentoId)
          SELECT ${NOME_DO_CARGO}, n.Nivel, 1, 100 + 10 * d.Numero, CASE WHEN n.Nivel = N'GERAL' THEN 1 ELSE 0 END, CASE WHEN n.Nivel = N'GERAL' THEN NULL ELSE N'OUTRAS' END, @id
          FROM Departamentos d CROSS JOIN (VALUES (N'CONGREGACAO'), (N'AREA'), (N'GERAL')) n(Nivel) WHERE d.DepartamentoId = @id;
        SELECT @id AS id`)).recordset[0].id);
    await criarDoDepartamento(pedir, id);
    let passaram = 0, n = novo.tipo === "DEPARTAMENTO" ? daIdade.LOTE : 0;
    while (n === daIdade.LOTE) { n = await daIdade.passarNaTransacao(t, hoje, { soPara: id, por: visao.membroId || null }); passaram += n; }
    await registrarAuditoriaNaTransacao(t, { tabela: "Departamentos", registroId: id, acao: "Criou departamento ou secretaria", usuarioId: visao.membroId || null, dadosDepois: { ...novo, passaram } });
    ok = true;
    return { status: 201, body: { sucesso: true, id, nome: novo.nome, passaram } };
  } finally { await fecharTransacao(t, ok); }
}

const JA_TEM_HISTORIA = "Este departamento já tem líder, quem serve, relatório ou dinheiro: não dá mais para excluir.";
async function oQueSeExclui(pedir, id) {
  const d = (await pedir().input("id", sql.Int, id).query("SELECT Nome, Tipo, IdadeDe, IdadeAte, Sexo, Servico, PorQue, CriadoEm FROM Departamentos WITH (UPDLOCK) WHERE DepartamentoId = @id")).recordset[0];
  if (!d) return { erro: recusa(404, "Departamento não encontrado.") };
  if (!d.CriadoEm) return { erro: recusa(409, "Este é um dos 8 da Igreja: não se exclui.") };
  return { d };
}
/** o que acontece se excluir: { nome, tipo, total, destinos: [{ nome, curto, pessoas }], semDepartamento, voltam: [{ nome, curto, fica }] } */
async function previaDeExcluir(pool, id, hoje) {
  const pedir = () => pool.request(), { d, erro } = await oQueSeExclui(pedir, id);
  if (erro) return erro;
  if ((await pedir().query(EM_USO)).recordset.some((x) => Number(x.DepartamentoId) === id)) return recusa(409, JA_TEM_HISTORIA);
  const deps = await lerDepartamentos(pedir), antes = faixas(deps), depois = faixas(deps.filter((x) => x.id !== id)), vao = await daIdade.paraOndeVoltam(pedir, id, hoje);
  const quantos = (x) => (vao.find((v) => v.departamentoId === x) || { pessoas: 0 }).pessoas;
  return { status: 200, body: { sucesso: true, nome: d.Nome, tipo: d.Tipo, total: vao.reduce((s, v) => s + v.pessoas, 0), semDepartamento: quantos(null),
    destinos: deps.filter((x) => quantos(x.id)).map((x) => ({ nome: x.nome, curto: x.curto, pessoas: quantos(x.id) })),
    voltam: deps.filter((x) => x.id !== id && antes.has(x.id) && textoDaFaixa(antes.get(x.id)) !== textoDaFaixa(depois.get(x.id))).map((x) => ({ nome: x.nome, curto: x.curto, fica: textoDaFaixa(depois.get(x.id)) })) } };
}
/** só o criado pela tela, e só enquanto não tem história: as chaves do banco dizem (quem serve, cargos, dinheiro, relatórios). As pessoas voltam antes, na mesma transação */
async function excluir(pool, visao, id, porQue, hoje) {
  const t = new sql.Transaction(pool), pedir = () => new sql.Request(t), por = visao.membroId || null;
  await t.begin();
  let ok = false;
  try {
    await pedir().query("SET XACT_ABORT ON");
    if (!(await obterTrava(pedir, TRAVA))) return recusa(409, "Outra pessoa está mudando os departamentos agora. Tente de novo em um instante.");
    const { d, erro } = await oQueSeExclui(pedir, id);
    if (erro) return erro;
    const voltaram = await daIdade.voltarNaTransacao(t, id, hoje, por);
    await pedir().input("id", sql.Int, id).query(`DELETE p FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId WHERE c.DepartamentoId = @id;
      DELETE FROM EstruturaCargos WHERE DepartamentoId = @id; DELETE FROM FinCentrosCusto WHERE DepartamentoId = @id; DELETE FROM Departamentos WHERE DepartamentoId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "Departamentos", registroId: id, acao: "Excluiu departamento ou secretaria", usuarioId: por, dadosAntes: d, dadosDepois: { porQueExcluiu: porQue, voltaram } });
    ok = true;
    return { status: 200, body: { sucesso: true, nome: d.Nome, voltaram } };
  } catch (e) {
    if (e && e.number === 547) return recusa(409, JA_TEM_HISTORIA);
    throw e;
  } finally { await fecharTransacao(t, ok); }
}

/** mudar o nome (Catálogos): o centro de custo geral leva o nome junto, e os cargos do criado também; os cargos dos 8 têm a sigla no nome */
const levarONome = (pool, id, nome) => pool.request().input("id", sql.Int, id).input("nome", sql.NVarChar(150), nome)
  .query(`UPDATE n SET Nome = LEFT(${NOME_DO_CARGO}, 80) FROM EstruturaCargos n JOIN Departamentos d ON d.DepartamentoId = n.DepartamentoId WHERE d.DepartamentoId = @id AND d.CriadoEm IS NOT NULL;
    UPDATE FinCentrosCusto SET Nome = @nome WHERE DepartamentoId = @id AND CongregacaoId IS NULL AND AreaId IS NULL`);

module.exports = { TRAVA, cargoDoNivel, curta, faixas, textoDaFaixa, lerFaixa, lerNovo, lerDepartamentos, CONTAGEM, listar, previa, criar, previaDeExcluir, excluir, levarONome };
