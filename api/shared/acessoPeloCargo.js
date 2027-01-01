// shared/acessoPeloCargo.js (FASE 10, módulo 3, F5, 04/12/2026) — O ACESSO PELO CARGO (r35-perfis; as decisões dele de 25/11 e 03/12/2026).
//
// O cargo da congregação ou da área carrega o acesso: o mandato que vale hoje (o início já chegou, o fim não passou, não foi encerrado), com o termo de posse
// ACEITO pela pessoa e 90 dias de membro (contados da admissão, seja qual for a forma; sem a data no cadastro, não trava — a mesma regra da posse, em
// shared/estrutura.tempoDeMembro), dá UMA concessão por mandato, no nível do lugar do cargo e com o escopo dele, com os módulos do PERFIL do cargo
// (EstruturaPerfis, migração 430; r36: membros, financeiro, estrutura; as despesas, migração 507; e os departamentos, 530: o cargo de um departamento só alcança o dele). Várias por pessoa (o 2º tesoureiro de Vila Nova e o secretário da Área 2), sem
// uma alargar a outra: a visão por permissão do auth (auth.visaoDaPermissao) só junta as concessões que têm aquela permissão.
//
// O ACESSO SEM CARGO (F6c, migração 432; shared/estruturaSemCargoDb.js) é um mandato do cargo "Outras funções com acesso", fora da lista: vale do mesmo
// jeito (o aceite do termo, os 90 dias, a data), com os módulos do perfil do cargo escolhido pela Geral (PerfilCargoId).
//
// Os cargos da GERAL (#242, 22/12/2026: a diretoria e o Conselho Fiscal) também dão o acesso, na igreja toda, com as permissões do PAPEL do cargo em Catálogos
// (shared/cargosDaGeral.js), e não com o perfil da Estrutura: o perfil muda com a permissão "estrutura", e o acesso da Geral só muda quem tem "permissoes". Não
// têm termo de posse: pedem o termo de confidencialidade na entrada, como todo cargo da Geral. A concessão vence sozinha no fim do mandato (`ate`); o fim antes da hora (a vacância: saída do rol, disciplina, licença) derruba as sessões.
// Quem lê: shared/sessaoLideranca.js (a entrada) e shared/estruturaTermoDb.js (o aceite liga o acesso na hora).
const { sql } = require("./db");
const { resolverEscopoCongregacoes } = require("./escopo");
const cargosDaGeral = require("./cargosDaGeral");
const regras = require("./estrutura");

// as despesas da congregação (#137, migração 507): uma permissão própria no perfil, "despesas" (cadastra) ou "despesas_ver" (só vê), que não abre o Financeiro
// #330 (30/12/2026): "fin_totais" são só os totais do Financeiro (quanto entrou e saiu por mês: o pastor de área); o "financeiro" é o módulo inteiro
const MODULOS = ["membros", "financeiro", "estrutura", "fin_totais", "deptos", "despesas", "despesas_ver"];
// e "deptos" (#194, migração 530): os relatórios dos departamentos e das secretarias
// o módulo da tela (r36) e a chave de acesso de hoje que as rotas conferem
const PERMISSAO_DO_MODULO = { membros: "pessoas", financeiro: "financeiro", estrutura: "estrutura", fin_totais: "financeiro_totais", deptos: "relatorios_departamentais", despesas: "despesas", despesas_ver: "despesas_ver" };
const NIVEIS_COM_ACESSO = new Set(["CONGREGACAO", "AREA"]);
const ORDEM_DO_NIVEL = { CONGREGACAO: 1, AREA: 2 };

// O pastor de área só VÊ o cadastro (o portão da Estrutura, I-3, 15/12/2026; a decisão dele do #147, de 10/12): o "membros" do perfil dele vira
// "pessoas_ver", pelo cargo e pelo acesso sem cargo com o perfil de pastor de área. Os outros cargos seguem com "pessoas".
const soVeOCadastro = (cargo, nivel) => nivel === "AREA" && cargo === regras.CARGO_PASTOR_DE_AREA;
function permissoesDosModulos(modulos, soVe = false) {
  const lista = new Set((Array.isArray(modulos) ? modulos : []).filter((m) => Object.prototype.hasOwnProperty.call(PERMISSAO_DO_MODULO, m)));
  // o "despesas" já vê: com os dois (a tela não deixa), fica ele
  if (lista.has("despesas")) lista.delete("despesas_ver");
  if (lista.has("financeiro")) lista.delete("fin_totais");
  return MODULOS.filter((m) => lista.has(m)).map((m) => (soVe && m === "membros" ? "pessoas_ver" : PERMISSAO_DO_MODULO[m]));
}

const dia = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

// As linhas da consulta (um mandato × um módulo do perfil) juntas por mandato, com o que decide se vale.
function juntarPorMandato(linhas) {
  const porId = new Map();
  for (const l of linhas || []) {
    let m = porId.get(l.MandatoId);
    if (!m) {
      m = { mandatoId: Number(l.MandatoId), escopoTipo: l.EscopoTipo, escopoId: l.EscopoId == null ? null : Number(l.EscopoId), inicio: dia(l.Inicio), fim: dia(l.Fim),
        encerradoEm: dia(l.EncerradoEm), aceito: !!l.AceitoEm, admissao: dia(l.DataAdmissao), ordem: Number(l.Ordem) || 0, lugar: l.Lugar || "",
        rotulo: l.Perfil ? `Sem cargo, perfil de ${regras.cargoEmMinusculas(l.Perfil)}` : regras.rotuloDoCargo({ nome: l.Cargo, posicoes: Number(l.Posicoes) }, Number(l.Posicao)),
        departamentoId: Number(l.DepartamentoId) || null, modulos: [], soVe: soVeOCadastro(l.Perfil || l.Cargo, l.Nivel) };
      porId.set(l.MandatoId, m);
    }
    if (l.Modulo) m.modulos.push(l.Modulo);
  }
  return [...porId.values()].map(({ soVe, ...m }) => ({ ...m, permissoes: permissoesDosModulos(m.modulos, soVe) }));
}

const daEstrutura = (m) => NIVEIS_COM_ACESSO.has(m.escopoTipo) && m.permissoes.length > 0;
const valeHoje = (m, hoje) => daEstrutura(m) && m.aceito && !m.encerradoEm && !!m.inicio && m.inicio <= hoje && !!m.fim && m.fim >= hoje
  && regras.tempoDeMembro(m.admissao, hoje).pode;

// Os mandatos que dão acesso hoje: { mandatoId, escopoTipo, escopoId, fim, rotulo, lugar, permissoes, ... }.
function mandatosQueValem(linhas, hoje) {
  return juntarPorMandato(linhas).filter((m) => valeHoje(m, hoje));
}

// A concessão do mandato (o formato de auth: uma por cargo próprio, por delegação e, agora, por mandato). O escopo é o do lugar do cargo; um lugar que não
// resolve para nenhuma congregação fica vazio (nunca "TODAS": o cargo da congregação e o da área não são a igreja toda).
function concessaoDoMandato(m, escopoCongregacoes) {
  return { origem: "CARGO", mandatoId: m.mandatoId, ate: m.fim, permissoes: [...m.permissoes], nivel: m.escopoTipo,
    escopoCongregacoes: Array.isArray(escopoCongregacoes) ? [...escopoCongregacoes] : [], escopoExtensaoNome: null, departamentoId: m.departamentoId };
}

// O de maior alcance primeiro (a área antes da congregação); no mesmo nível, a ordem do cargo (o dirigente antes do tesoureiro).
const emOrdem = (ms) => [...ms].sort((x, y) => (ORDEM_DO_NIVEL[y.escopoTipo] || 0) - (ORDEM_DO_NIVEL[x.escopoTipo] || 0) || x.ordem - y.ordem || x.mandatoId - y.mandatoId);
// O "tipo" da sessão (o nome do cargo que a tela mostra): "1º secretário · Vila Nova", "Secretário da área · Área 2".
function tipoDaSessao(ms) {
  const m = emOrdem(ms)[0];
  return m ? `${m.rotulo} · ${m.lugar}` : null;
}
function nivelMaior(ms) {
  const m = emOrdem(ms)[0];
  return m ? m.escopoTipo : null;
}

// Depois do aceite: o acesso que o termo liga. { vale: true } hoje; { vale: false, aPartirDe } no mandato do ano que vem (a virada) ou antes dos 90 dias;
// null quando o cargo não dá acesso por aqui (a Geral, o perfil vazio) ou o mandato já não vale.
function acessoDoAceite(linhas, hoje) {
  const m = juntarPorMandato(linhas)[0];
  if (!m || !daEstrutura(m) || m.encerradoEm || !m.fim || m.fim < hoje) return null;
  const tempo = regras.tempoDeMembro(m.admissao, hoje);
  const aPartirDe = [m.inicio > hoje ? m.inicio : null, tempo.pode ? null : tempo.podeAPartirDe].filter(Boolean).sort().pop() || null;
  if (aPartirDe && aPartirDe > m.fim) return null;
  return { vale: !aPartirDe, rotulo: m.rotulo, aPartirDe };
}

// A consulta: os mandatos com o cargo, o lugar, a admissão, o aceite do termo e os módulos do perfil (uma linha por módulo; o do acesso sem cargo vem do
// cargo escolhido; o departamento, do cargo ou desse perfil, 530). Só roda com as tabelas da Estrutura no banco (a 402 e a 430); sem elas, ninguém ganha acesso pelo cargo (a resposta vem sem
// recordset). A consulta vai por sp_executesql, compilada só quando roda: num banco sem a coluna PerfilCargoId (a 432), o SQL Server recusaria o lote
// inteiro mesmo com o IF (visto no e2e-402, na base de antes da 430); ali também ninguém ganha acesso pelo cargo. Os roteiros da F5 e da F6: cenario-433.
// F6e (r36-vago, migração 433): "o acesso dela não muda" — o 2º que subiu a 1º continua com o acesso pelo termo de 2º que já aceitou, até aceitar o de 1º
// (SubiuDeMandatoId: o aceite do mandato de onde subiu conta). Sem a coluna (a base de antes da 433), ninguém ganha acesso pelo cargo, como acima.
const ACEITE = "(SELECT MAX(t.AceitoEm) FROM EstruturaTermos t WHERE t.MandatoId = em.MandatoId OR (em.SubiuDeMandatoId IS NOT NULL AND t.MandatoId = em.SubiuDeMandatoId))";
const COM_DEPARTAMENTO = "COL_LENGTH(N'dbo.EstruturaCargos', N'DepartamentoId') IS NOT NULL";
const consulta = (filtro, parametros, valores) => `IF OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL
    AND COL_LENGTH(N'dbo.EstruturaMandatos', N'PerfilCargoId') IS NOT NULL AND COL_LENGTH(N'dbo.EstruturaMandatos', N'SubiuDeMandatoId') IS NOT NULL
  IF ${COM_DEPARTAMENTO}
  ${executar("ISNULL(pc.DepartamentoId, ec.DepartamentoId)", filtro, parametros, valores)}
  ELSE ${executar("NULL", filtro, parametros, valores)}`;
const executar = (departamento, filtro, parametros, valores) => `EXEC sp_executesql N'${`SELECT em.MandatoId, em.EscopoTipo, em.EscopoId, CONVERT(char(10), em.Inicio, 23) AS Inicio, CONVERT(char(10), em.Fim, 23) AS Fim,
         CONVERT(char(10), em.EncerradoEm, 23) AS EncerradoEm, em.Posicao, ec.Nome AS Cargo, ec.Posicoes, ec.Nivel, ec.Ordem,
         CONVERT(char(10), m.DataAdmissao, 23) AS DataAdmissao,
         ${ACEITE} AS AceitoEm,
         p.Modulo, CASE em.EscopoTipo WHEN N'CONGREGACAO' THEN c.Nome WHEN N'AREA' THEN a.Nome END AS Lugar, pc.Nome AS Perfil, ${departamento} AS DepartamentoId
  FROM EstruturaMandatos em
  JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
  JOIN MembroReferencia m ON m.MembroId = em.MembroId
  LEFT JOIN EstruturaCargos pc ON pc.CargoId = em.PerfilCargoId
  LEFT JOIN EstruturaPerfis p ON p.CargoId = ISNULL(em.PerfilCargoId, em.CargoId)
  LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
  LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
  WHERE ${filtro}
  ORDER BY em.MandatoId, p.Modulo`.replace(/'/g, "''")}', N'${parametros}', ${valores}`;
const SQL_DA_PESSOA = consulta(`em.MembroId = @m AND m.Status = 'ATIVO' AND em.EncerradoEm IS NULL AND em.Inicio <= @hoje AND em.Fim >= @hoje
    AND em.EscopoTipo IN (N'CONGREGACAO', N'AREA')
    AND ${ACEITE} IS NOT NULL`, "@m INT, @hoje DATE", "@m = @m, @hoje = @hoje");
const SQL_DO_MANDATO = consulta(`em.MandatoId = @id`, "@id INT", "@id = @id");

const NADA = () => ({ concessoes: [], tipo: null, nivel: null });

// As concessões dos cargos da Geral da pessoa hoje (a igreja toda, até o fim do mandato; a do líder geral, só o departamento dele, #194), o nome do primeiro e o
// maior nível para a sessão.
async function lerAcessoDaGeral(executor, membroId, hoje) {
  const acessos = (await cargosDaGeral.acessosDaPessoa(executor, membroId, hoje)).filter((a) => regras.tempoDeMembro(a.admissao, hoje).pode);
  const daIgreja = acessos.find((a) => !a.departamentoId);
  return { tipo: acessos.length ? (daIgreja || acessos[0]).cargo : null, nivel: daIgreja ? "GLOBAL" : acessos.length ? "DEPARTAMENTO" : null, concessoes: acessos.map((a) => ({ origem: "CARGO", mandatoId: a.mandatoId, ate: a.fim, permissoes: a.permissoes,
    nivel: a.departamentoId ? "DEPARTAMENTO" : "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: a.departamentoId })) };
}

// As concessões do cargo da pessoa hoje, o nome do cargo para a sessão e o maior nível. `executor`: o pool (a entrada).
async function lerAcessoDoCargo(executor, membroId, hoje) {
  const id = Number(membroId);
  if (!Number.isInteger(id) || id <= 0) return NADA();
  const [r, daGeral] = await Promise.all([
    executor.request().input("m", sql.Int, id).input("hoje", sql.Date, hoje).query(SQL_DA_PESSOA),
    lerAcessoDaGeral(executor, id, hoje)
  ]);
  const ms = mandatosQueValem((r && r.recordset) || [], hoje);
  if (!ms.length && !daGeral.concessoes.length) return NADA();
  const escopos = await Promise.all(ms.map((m) => resolverEscopoCongregacoes(executor, m.escopoTipo, m.escopoId)));
  return { concessoes: [...daGeral.concessoes, ...ms.map((m, i) => concessaoDoMandato(m, escopos[i]))], tipo: daGeral.tipo || tipoDaSessao(ms),
    nivel: daGeral.nivel || nivelMaior(ms) };
}

// O acesso que o aceite do termo deste mandato liga (a resposta do aceite).
async function lerAcessoDoAceite(executor, mandatoId, hoje) {
  const r = await executor.request().input("id", sql.Int, mandatoId).query(SQL_DO_MANDATO);
  return acessoDoAceite((r && r.recordset) || [], hoje);
}

module.exports = { MODULOS, PERMISSAO_DO_MODULO, permissoesDosModulos, mandatosQueValem, concessaoDoMandato, tipoDaSessao, nivelMaior, acessoDoAceite,
  lerAcessoDaGeral, lerAcessoDoCargo, lerAcessoDoAceite };
