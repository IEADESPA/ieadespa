// shared/dadosUnicosDb.js (#124, 04/12/2026) — a PROCURA da outra ficha que já tem o nome completo, o e-mail, o celular ou o CPF, e a CONFERÊNCIA com a
// régua do CPF repetido (decisão de 17/11/2026, que o Presidente estendeu aos quatro campos em 04/12: "tudo trava"). A regra pura está em shared/dadosUnicos.js.
//
// A procura compara com as colunas calculadas da migração 190 (EmailChave, TelefoneChave, NomeChave) e com o Cpf, cada uma com o seu índice; numa ida ao
// banco, só para os campos que vieram (quem chama passa só o que muda). Volta a ficha MAIS ANTIGA (a menor matrícula) de cada campo repetido.
const { sql } = require("./db");
const regras = require("./dadosUnicos");
const { ehGeral, noEscopoDaPessoa } = require("./escopoRotas");

const ORDEM = ["nome", "email", "telefone", "cpf"];
// o parâmetro com o tipo da coluna (regra 4 do Banco: NVarChar × VARCHAR desliga o índice); o valor maior que a coluna não está em ficha nenhuma
const ate = (max, f) => (v) => { const x = f(v); return x && x.length <= max ? x : null; };
const PARAM = {
  nome: { tipo: () => sql.NVarChar(200), valor: ate(200, regras.nomeParaBanco), filtro: "NomeChave = @nome" },
  email: { tipo: () => sql.NVarChar(160), valor: ate(160, regras.chaveEmail), filtro: "EmailChave = @email" },
  telefone: { tipo: () => sql.NVarChar(24), valor: ate(24, regras.chaveTelefone), filtro: "TelefoneChave = @telefone" },
  cpf: { tipo: () => sql.Char(11), valor: (v) => { const d = regras.soDigitos(v); return d && d.length === 11 ? d : null; }, filtro: "Cpf = @cpf" }
};

// rq: () => request (do pool ou da transação). valores: { nome?, email?, telefone?, cpf? }. excluirMembroId: a ficha em edição (ela mesma não conta).
// travar (só dentro da transação de quem grava): a faixa do NOME fica presa (UPDLOCK, HOLDLOCK) até o fim da transação; outro pedido com o mesmo nome no mesmo
// instante espera e, depois, encontra a ficha gravada. Só o nome: é o único dos quatro sem índice único (o e-mail, o celular e o CPF o próprio banco barra).
// Devolve Map(campo -> { membroId, nome, congregacaoId, congregacaoNome, extensaoNome }).
async function procurar(rq, valores, { excluirMembroId = null, travar = false } = {}) {
  const campos = ORDEM.filter((c) => valores && valores[c] !== undefined && PARAM[c].valor(valores[c]) !== null);
  const achados = new Map();
  if (!campos.length) return achados;
  const pedido = rq().input("ex", sql.Int, excluirMembroId == null ? null : Number(excluirMembroId));
  for (const c of campos) pedido.input(c, PARAM[c].tipo(), PARAM[c].valor(valores[c]));
  // cada campo, a ficha mais antiga que o tem (TOP 1 pela matrícula, pelo índice do campo); o texto da consulta só leva os filtros fixos acima
  const partes = campos.map((c) => `SELECT N'${c}' AS Campo, (SELECT TOP 1 MembroId FROM MembroReferencia${travar && c === "nome" ? " WITH (UPDLOCK, HOLDLOCK)" : ""} WHERE ${PARAM[c].filtro} AND (@ex IS NULL OR MembroId <> @ex) ORDER BY MembroId) AS MembroId`);
  const r = await pedido.query(`
    SELECT x.Campo, m.MembroId, m.Nome, m.CongregacaoId, cg.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome
    FROM (${partes.join(" UNION ALL ")}) x
    JOIN MembroReferencia m ON m.MembroId = x.MembroId
    LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId`);
  for (const l of r.recordset || []) {
    if (!ORDEM.includes(l.Campo) || achados.has(l.Campo)) continue;
    achados.set(l.Campo, { membroId: Number(l.MembroId), nome: l.Nome, congregacaoId: l.CongregacaoId == null ? null : Number(l.CongregacaoId),
      congregacaoNome: l.CongregacaoNome || null, extensaoNome: l.ExtensaoNome || null });
  }
  return achados;
}

// A conferência de novo do nome, DENTRO da transação que grava, com a faixa travada (portão de 09/12/2026): a conferência de fora (conferir) responde e abre o
// caso da Geral; esta só garante que dois pedidos com o mesmo nome no mesmo instante não gravam os dois. Devolve a matrícula da outra ficha ou null.
async function nomeEmOutraFicha(rq, nome, excluirMembroId = null) {
  const f = (await procurar(rq, { nome }, { excluirMembroId, travar: true })).get("nome");
  return f ? f.membroId : null;
}

// A conferência: visao = a sessão de quem cadastra ou edita (a secretaria); null = a própria pessoa (Meus Dados, a sugestão).
//  - no escopo de quem cadastra (ou a Geral): o nome e a matrícula da outra ficha, para ir até ela (NO_ESCOPO);
//  - fora dele: só "já está em outra ficha", e o caso vai à Secretaria Geral (FORA_DO_ESCOPO; tipo <CAMPO>_FORA_DO_ESCOPO);
//  - a própria pessoa: só "já está em outro cadastro" (OUTRO_CADASTRO); com pedidoPor, o caso vai à Geral com quem tentou (portão de 09/12/2026).
// congregacaoId / nomeInformado / nascimento: o que vai no caso da Geral (de onde veio o pedido e quem se queria cadastrar; a congregação só entra se existir e
// estiver no alcance de quem confere: preCadastroDb.registrarCasoForaDoEscopo).
// Devolve { bloqueia, repetidos: [{ campo, situacao, mensagem, matricula?, nome?, enviadoGeral? }], mensagem (a do primeiro) }.
// pedidoPor: a matrícula da própria pessoa (visao null): quando repete, o caso vai à Secretaria Geral com quem tentou (casoDaPropriaPessoa); a resposta não muda.
async function conferir(pool, visao, valores, { excluirMembroId = null, congregacaoId = null, nomeInformado = null, nascimento = null, rq = null, pedidoPor = null } = {}) {
  const pedir = rq || (() => pool.request());
  const achados = await procurar(pedir, valores, { excluirMembroId });
  const repetidos = [];
  for (const campo of ORDEM) {
    const f = achados.get(campo);
    if (!f) continue;
    if (!visao) {
      if (pedidoPor) await casoDaPropriaPessoa(pedir, pedidoPor, campo, f.membroId);
      repetidos.push({ campo, situacao: "OUTRO_CADASTRO", mensagem: regras.mensagemParaOMembro(campo) });
    } else if (ehGeral(visao) || noEscopoDaPessoa(visao, f.congregacaoNome, f.extensaoNome)) {
      repetidos.push({ campo, situacao: "NO_ESCOPO", matricula: f.membroId, nome: f.nome, mensagem: regras.mensagemNoEscopo(campo, { nome: f.nome, matricula: f.membroId }) });
    } else {
      // a resposta diz "o caso foi enviado à Secretaria Geral": o caso nasce antes dela, e o erro ao gravá-lo sobe (nunca a frase sem o caso)
      await require("./preCadastroDb").registrarCasoForaDoEscopo(pedir, visao, { tipo: regras.tipoDoCaso(campo), membroIdExistente: f.membroId, congregacaoId,
        nome: nomeInformado, nascimento });
      repetidos.push({ campo, situacao: "FORA_DO_ESCOPO", mensagem: regras.mensagemForaDoEscopo(campo), enviadoGeral: true });
    }
  }
  return { bloqueia: repetidos.length > 0, repetidos, mensagem: repetidos.length ? repetidos[0].mensagem : null };
}

// A própria pessoa (Meus Dados, a sugestão) tentou um dado que já está em outro cadastro (portão de 09/12/2026): ela só fica sabendo que já está em outro
// cadastro, e o caso vai à Secretaria Geral com quem tentou, a congregação e o nome dela (a mesma régua do CPF dela, de 17/11). Pode ser uma ficha dela em
// dobro; se não for, é o rastro de quem anda testando os dados dos outros. Erro ao gravar sobe.
async function casoDaPropriaPessoa(rq, membroId, campo, membroIdExistente) {
  const eu = (await rq().input("eu", sql.Int, Number(membroId))
    .query("SELECT Nome, CongregacaoId, CONVERT(varchar(10), DataNascimento, 120) AS Nasc FROM MembroReferencia WHERE MembroId = @eu")).recordset[0];
  await require("./preCadastroDb").registrarCaso(rq, { tipo: regras.tipoDoCaso(campo), membroIdExistente: Number(membroIdExistente),
    congregacaoQuePediuId: eu && eu.CongregacaoId != null ? Number(eu.CongregacaoId) : null, pedidoPor: Number(membroId), nome: eu ? eu.Nome : null,
    nascimento: eu ? eu.Nasc || null : null });
}

// Só o que MUDA na ficha que já existe: o valor igual ao de agora (pela mesma chave normalizada) não é conferido — a ficha antiga que já repetia continua
// editável no resto (o que não mudou não trava). Ficha nova (membroId null): tudo o que veio.
async function soOQueMuda(rq, membroId, valores) {
  if (membroId == null) return { ...valores };
  const atual = (await rq().input("id", sql.Int, Number(membroId)).query("SELECT Nome, Email, Telefone, Cpf FROM MembroReferencia WHERE MembroId = @id")).recordset[0];
  if (!atual) return { ...valores };
  const coluna = { nome: "Nome", email: "Email", telefone: "Telefone", cpf: "Cpf" };
  const muda = {};
  for (const [campo, v] of Object.entries(valores || {})) {
    if (!coluna[campo]) continue;
    if (!regras.mesmoValor(campo, v, atual[coluna[campo]])) muda[campo] = v;
  }
  return muda;
}

// O corpo da resposta da rota quando repete (a tela mostra `mensagem`; `matricula` só quando quem cadastra alcança a outra ficha, para ir até ela).
function respostaRepetido(r) {
  return { sucesso: false, mensagem: r.mensagem, campoRepetido: r.campo, ...(r.situacao === "NO_ESCOPO" && r.matricula ? { matricula: r.matricula } : {}) };
}

module.exports = { procurar, nomeEmOutraFicha, conferir, casoDaPropriaPessoa, soOQueMuda, respostaRepetido };
