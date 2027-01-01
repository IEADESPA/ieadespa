// shared/saidasSecretaria.js (FASE 10, Membros, missão B, fatia 3, #78) — o que a secretaria vê das saídas do rol (r29-saida, local, área e Geral, e r31-pedido):
// a lista do mês, o panorama por área da Geral e as cartas pedidas pela secretaria. Só leitura: ninguém confirma a saída de ninguém.
//
// De onde vem: a ficha DESLIGADA ou FALECIDA com a data da saída no mês (dbo.MembroReferencia) e, para quem saiu com a carta nova, a linha aberta da
// SaidasDoRol. O escopo é filtrado no banco (escopoRotas.condicaoSqlEscopoPessoa). O abandono segue a régua da lista dele (api/Abandono): quem age
// pela secretaria vê, no escopo dela; quem só vê o cadastro, não. A exclusão é disciplina: sem essa permissão, a saída aparece sem o motivo (Reg. Art. 11).
const auth = require("./auth");
const { condicaoSqlEscopoPessoa, ehGeral } = require("./escopoRotas");
const { secretariaLocalDe } = require("./transferencias");
const { ordemPorNumero } = require("./ordemCongregacoes");
const { relogioBrasiliaSql } = require("./dataBrasilia");
const { cartaVencida, idadeNoDia } = require("./saidaMembro");

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/;
const mesValido = (texto, hoje) => (typeof texto === "string" && MES.test(texto) ? texto : hoje.slice(0, 7));
const lerJson = (texto) => { try { return JSON.parse(texto); } catch (_) { return null; } };
const ABANDONOS = ["ABANDONO_MATERIAL", "ABANDONO_DIGITAL"];

/** de onde a secretaria pede: "Secretaria Geral", "secretaria de Vila Nova" ou "secretaria da Área 2" (a área faz quando a congregação não faz) */
function ondePede(visao, { congregacao, area }) {
  if (ehGeral(visao)) return "Secretaria Geral";
  if (secretariaLocalDe(visao, congregacao)) return `secretaria de ${congregacao}`;
  return area ? `secretaria da ${area}` : "secretaria da área";
}
/** "Débora Lima · Vila Nova"; sem o lugar depois do apagamento da carta */
function quemPediu(nome, onde) {
  const lugar = onde === "Secretaria Geral" ? "Geral" : String(onde || "").replace(/^secretaria d[ea] /, "");
  return lugar ? `${nome} · ${lugar}` : nome;
}

/** quem pediu esta carta, para quem imprime (r31-carta, "Pedida por"): "Débora Lima, secretaria de Vila Nova" */
function pedidaPor(pedido) {
  if (!pedido || pedido.como === "PROPRIO") return "a própria pessoa, pelo aplicativo";
  return [pedido.por, pedido.onde || "pelo aplicativo"].filter(Boolean).join(", ");
}

/** como a pessoa saiu: { como, texto, sub } (como: APLICATIVO, JUNTO, SECRETARIA, ABANDONO, FALECIMENTO ou OUTRA) */
function comoSaiu(l, { abandono, disciplina }) {
  if (l.Status === "FALECIDO") return { como: "FALECIMENTO", texto: "faleceu", sub: "a ficha fica por 1 ano" };
  if (l.SaidaId) {
    if (l.JuntoComSaidaId) {
      const idade = idadeNoDia(l.Nascimento, l.Dia);
      const com = l.SexoDoPai === "F" ? "junto com a mãe" : l.SexoDoPai === "M" ? "junto com o pai" : "junto com o responsável";
      return { como: "JUNTO", texto: com, sub: idade === null ? "" : `${idade} ano${idade === 1 ? "" : "s"}` };
    }
    const filhos = Number(l.Filhos) || 0;
    const com = filhos ? `com ${filhos === 1 ? "o filho menor" : `os ${filhos} filhos menores`}` : "";
    return l.PedidoComo === "SECRETARIA" ? { como: "SECRETARIA", texto: "carta pedida pela secretaria", sub: com || "não usa o aplicativo" }
      : { como: "APLICATIVO", texto: "carta pelo aplicativo", sub: com };
  }
  if (abandono && ABANDONOS.includes(l.MotivoSaida)) return { como: "ABANDONO", texto: "abandono confirmado", sub: "sem carta" };
  if (disciplina && l.MotivoSaida === "EXCLUSAO") return { como: "OUTRA", texto: "exclusão", sub: "sem carta" };
  if (l.MotivoSaida === "CARTA_MUDANCA") return { como: "OUTRA", texto: "carta de mudança", sub: "" };
  return { como: "OUTRA", texto: "saiu do rol", sub: "" };
}

const CONTAS = { APLICATIVO: "aplicativo", JUNTO: "aplicativo", SECRETARIA: "secretaria", ABANDONO: "abandono", FALECIMENTO: "falecimento" };
/** os números do alto; o filho que sai junto conta no caminho de quem pediu; o abandono, null para quem não o vê */
function contar(itens, { abandono }) {
  const n = { total: itens.length, aplicativo: 0, secretaria: 0, abandono: abandono ? 0 : null, falecimento: 0 };
  for (const i of itens) {
    const chave = i.como === "JUNTO" && i.pelaSecretaria ? "secretaria" : CONTAS[i.como];
    if (chave) n[chave]++;
  }
  return n;
}

/** as congregações ativas de quem olha: [{ id, nome, area }] (o título "Saídas da Área 2", o filtro da área) */
async function congregacoesDe(pool, visao) {
  const r = await pool.request().query(`SELECT c.CongregacaoId, c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1 ORDER BY ${ordemPorNumero("c")}`);
  return (r.recordset || []).filter((c) => auth.estaNoEscopo(visao, c.Nome)).map((c) => ({ id: c.CongregacaoId, nome: c.Nome, area: c.Area || null }));
}

/** `visaoDisciplina`: a visão da permissão "disciplina" de quem olha, ou null (o motivo só aparece nas congregações dela).
 * `visaoAgir`: a de quem age pela secretaria (abre a carta e vê o abandono), ou null para quem só vê o cadastro. As saídas do mês no escopo: { mes, numeros, itens } e, para a Geral, { mes, numeros, areas } */
async function lerSaidasDoMes(pool, sql, visao, { mes, hoje, visaoDisciplina = null, visaoAgir = null }) {
  const noAlcance = (v, l) => !!v && auth.estaNoEscopo(v, l.Congregacao);
  const pedido = pool.request().input("ini", sql.Date, `${mes}-01`);
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  const linhas = escopo === "" ? [] : (await pedido.query(`
    SELECT m.MembroId, m.Nome, m.Sexo, m.Status, m.MotivoSaida, CONVERT(char(10), m.DataSaida, 23) AS Dia, CONVERT(char(10), m.DataNascimento, 23) AS Nascimento,
           c.Nome AS Congregacao, a.Nome AS Area, s.SaidaId, s.PedidoComo, s.JuntoComSaidaId, s.Conteudo, pai.PedidoComo AS PaiPedidoComo, mp.Sexo AS SexoDoPai,
           (SELECT COUNT(*) FROM SaidasDoRol f WHERE f.JuntoComSaidaId = s.SaidaId) AS Filhos,
           CASE m.Status WHEN N'FALECIDO' THEN (SELECT TOP 1 f.CargosNaSaida FROM Falecimentos f WHERE f.MembroId = m.MembroId ORDER BY f.FalecimentoId DESC)
             ELSE (SELECT TOP 1 pa.CargosNaSaida FROM ProcedimentosAbandono pa WHERE pa.MembroId = m.MembroId AND pa.Status = N'HOMOLOGADO' AND pa.DataHomologacao = m.DataSaida
                   ORDER BY pa.ProcedimentoId DESC) END AS CargosSemCarta,
           CASE WHEN EXISTS (SELECT 1 FROM ProcedimentosAbandono pa WHERE pa.MembroId = m.MembroId AND pa.Status = N'HOMOLOGADO' AND pa.VoltouEm IS NULL AND pa.CienciaEm IS NOT NULL)
             THEN 1 ELSE 0 END AS AbandonoAberto
      FROM MembroReferencia m
      LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      LEFT JOIN Areas a ON a.AreaId = c.AreaId
      LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
      LEFT JOIN SaidasDoRol s ON s.MembroId = m.MembroId AND s.VoltouEm IS NULL
      LEFT JOIN SaidasDoRol pai ON pai.SaidaId = s.JuntoComSaidaId
      LEFT JOIN MembroReferencia mp ON mp.MembroId = pai.MembroId
     WHERE m.Status IN (N'DESLIGADO', N'FALECIDO') AND m.DataSaida >= @ini AND m.DataSaida < DATEADD(MONTH, 1, @ini)${escopo ? ` AND ${escopo}` : ""}
     ORDER BY m.DataSaida DESC, COALESCE(s.JuntoComSaidaId, s.SaidaId) DESC, s.SaidaId, m.Nome`)).recordset || [];
  const vagos = [];
  const itens = linhas.map((l) => {
    const temCarta = !!l.Conteudo && !cartaVencida(l.Dia, hoje);
    const conteudo = temCarta && l.PedidoComo !== "RESPONSAVEL" ? lerJson(l.Conteudo) : null;
    // quem saiu com a carta: os cargos da fotografia dela; sem carta (o falecimento e o abandono), os que o registro guardou
    const cargos = conteudo ? ((conteudo.historico && conteudo.historico.cargos) || []).filter((c) => c.ativo).map((c) => c.nome) : lerJson(l.CargosSemCarta || "[]") || [];
    for (const cargo of cargos) vagos.push({ cargo, de: l.Nome, congregacao: l.Congregacao, dia: l.Dia });
    return { membroId: l.MembroId, nome: l.Nome, sexo: l.Sexo || null, congregacao: l.Congregacao || null, area: l.Area || null, dia: l.Dia,
      ...comoSaiu(l, { abandono: noAlcance(visaoAgir, l), disciplina: noAlcance(visaoDisciplina, l) }),
      pelaSecretaria: (l.PaiPedidoComo || l.PedidoComo) === "SECRETARIA", cartaId: temCarta && noAlcance(visaoAgir, l) ? l.SaidaId : null,
      guardado: l.Status === "DESLIGADO" && (!!l.SaidaId || Number(l.AbandonoAberto) === 1) && noAlcance(visaoAgir, l) };   // o nome abre "o que fica guardado"
  });
  const numeros = contar(itens, { abandono: !!visaoAgir });
  if (!ehGeral(visao)) {
    const congregacoes = (await congregacoesDe(pool, visao)).map(({ nome, area }) => ({ nome, area }));
    return { mes, numeros, itens, vagos, congregacoes };
  }
  const porArea = new Map();
  for (const i of itens) { const k = i.area || "Sem área"; porArea.set(k, [...(porArea.get(k) || []), i]); }
  const areas = [...porArea].map(([nome, lista]) => ({ nome, ...contar(lista, { abandono: !!visaoAgir }) })).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR", { numeric: true }));
  return { mes, numeros, areas };
}

/** as cartas pedidas pela secretaria no mês ("Ver quem pediu"): quem saiu, para onde, quem pediu, quando, para onde foi o aviso e a carta, se ainda abre */
async function lerPedidasNoMes(pool, sql, visao, { mes, hoje, visaoAgir = null }) {
  const pedido = pool.request().input("ini", sql.Date, `${mes}-01`);
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  if (escopo === "") return [];
  const r = await pedido.query(`
    SELECT s.SaidaId, m.Nome, c.Nome AS Congregacao, a.Nome AS Area, s.DestinoCidade, q.Nome AS PedidaPor, s.Conteudo, s.AvisoPorEmail, s.VoltouEm, CONVERT(char(10), s.DiaSaida, 23) AS Dia,
           CONVERT(varchar(16), ${relogioBrasiliaSql("s.SaiuEm")}, 120) AS Quando
      FROM SaidasDoRol s
      JOIN MembroReferencia m ON m.MembroId = s.MembroId
      JOIN MembroReferencia q ON q.MembroId = s.PedidoPorMembroId
      LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      LEFT JOIN Areas a ON a.AreaId = c.AreaId
      LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
     WHERE s.PedidoComo = N'SECRETARIA' AND s.DiaSaida >= @ini AND s.DiaSaida < DATEADD(MONTH, 1, @ini)${escopo ? ` AND ${escopo}` : ""}
     ORDER BY s.SaidaId DESC`);
  return (r.recordset || []).map((l) => {
    const c = l.Conteudo ? lerJson(l.Conteudo) : null;
    return { saidaId: l.SaidaId, nome: l.Nome, congregacao: l.Congregacao || null, area: l.Area || null, cidade: l.DestinoCidade || null,
      pedidaPor: quemPediu(l.PedidaPor, c && c.pedido && c.pedido.onde), quando: l.Quando, aviso: l.AvisoPorEmail === true ? "EMAIL" : l.AvisoPorEmail === false ? "NAO_SAIU" : "SEM_EMAIL",
      cartaId: visaoAgir && auth.estaNoEscopo(visaoAgir, l.Congregacao) && l.Conteudo && !l.VoltouEm && !cartaVencida(l.Dia, hoje) ? l.SaidaId : null };
  });
}

/** a linha da carta viva para a secretaria imprimir (a de quem está no escopo dela), ou null: vencida, apagada, de quem voltou, de fora ou que não existe */
async function lerCartaDaSecretaria(pool, sql, visao, { saidaId, hoje }) {
  const pedido = pool.request().input("id", sql.Int, saidaId);
  const escopo = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "e.Nome");
  if (escopo === "") return null;
  const r = await pedido.query(`
    SELECT s.SaidaId, s.MembroId, s.Protocolo, s.ImpressaoDigital, s.Conteudo, CONVERT(char(10), s.DiaSaida, 23) AS DiaSaida,
           CONVERT(varchar(16), ${relogioBrasiliaSql("s.SaiuEm")}, 120) AS Quando
      FROM SaidasDoRol s
      JOIN MembroReferencia m ON m.MembroId = s.MembroId
      LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
     WHERE s.SaidaId = @id AND s.VoltouEm IS NULL AND s.Conteudo IS NOT NULL${escopo ? ` AND ${escopo}` : ""}`);
  const l = (r.recordset || [])[0];
  return l && !cartaVencida(l.DiaSaida, hoje) ? l : null;
}

module.exports = { mesValido, congregacoesDe, ondePede, quemPediu, pedidaPor, comoSaiu, contar, lerSaidasDoMes, lerPedidasNoMes, lerCartaDaSecretaria };
