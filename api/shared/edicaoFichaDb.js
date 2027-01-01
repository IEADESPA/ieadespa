// shared/edicaoFichaDb.js (FASE 10, v10.1b passo 5, 18/11/2026) — a leitura e a gravação da edição CAMPO A CAMPO, o que o MEMBRO grava sozinho (Meus Dados),
// as SUGESTÕES dele, a CAIXA DE SUGESTÕES da secretaria e o HISTÓRICO de alterações da ficha (as regras puras estão em shared/edicaoFicha.js).
// Toda gravação é numa transação com a ficha travada (UPDLOCK) e confere o valor de AGORA, não o da tela: o que mudou no meio (outra secretaria, uma sugestão
// aplicada, o próprio membro) nunca é sobrescrito sem ver ("mudou enquanto você editava" = 409). A trilha (AuditLog) vai na mesma transação, com o CPF, o
// e-mail e o telefone mascarados. O endereço passa por shared/territorioDb.js (as linhas e o bairro da lista, travado antes da ficha).
const { sql } = require("./db");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const regras = require("./edicaoFicha");
const { condicaoSqlEscopoPessoa, noEscopoDaPessoa } = require("./escopoRotas");
const territorioDb = require("./territorioDb");
// #124 (04/12/2026, "tudo trava"): o nome completo, o e-mail, o celular e o CPF não repetem entre as fichas
const dadosUnicos = require("./dadosUnicos");
const dadosUnicosDb = require("./dadosUnicosDb");
const UNICOS = ["nome", "email", "telefone", "cpf"];
// A própria pessoa (Meus Dados e a sugestão, somados) confere o nome, o e-mail, o celular e o CPF de outro cadastro no máximo 10 vezes por hora (portão de
// 09/12/2026: sem freio, dava para descobrir quem é da Igreja por esses dados). O limite conta antes de procurar: depois dele, a mesma resposta para o dado
// livre e para o de outro cadastro. Contenção por instância das Functions, como os outros limites (shared/limiteTaxa.js).
const { criarLimitador } = require("./limiteTaxa");
const limiteDoMembro = criarLimitador({ janelaMs: 60 * 60 * 1000, maximo: 10 });
const MSG_LIMITE_DO_MEMBRO = "Muitas tentativas seguidas com o nome, o e-mail, o celular ou o CPF. Espere uma hora para tentar de novo, ou procure a secretaria da sua congregação.";
// Os dados únicos que mudam (o que não muda não conta no limite); null = passou do limite.
async function unicosDoMembroQueMudam(pool, membroId, unicos) {
  const muda = await dadosUnicosDb.soOQueMuda(() => pool.request(), membroId, unicos);
  if (Object.keys(muda).length && !limiteDoMembro.registrar(`membro:${Number(membroId)}`).permitido) return null;
  return muda;
}

const SAIDAS_DISCIPLINARES = new Set(["EXCLUSAO", "ABANDONO_MATERIAL", "ABANDONO_DIGITAL"]);
const MSG_CPF_REPETIDO = "Esse CPF já está na ficha de outra pessoa. Se for a mesma pessoa, as duas fichas precisam ser juntadas.";
const MSG_CPF_REPETIDO_MEMBRO = "Este CPF já está em outro cadastro. A Secretaria Geral vai conferir (pode ser uma ficha sua em dobro); se precisar, procure a secretaria da sua congregação.";
const erroNumero = (e) => e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));
const violouCpfUnico = (e) => [2601, 2627].includes(erroNumero(e)) && /UX_MembroReferencia_Cpf/i.test(String(e && e.message));

// A transação de toda gravação: a mesma de shared/territorioDb.js (trava o bairro da lista, se houver, ANTES da ficha — a ordem da renomeação do bairro).
// `fazer(rq, t)` devolve { sucesso, ... }; sucesso === false desfaz tudo.
function emTransacao(pool, prepEnd, fazer) {
  return territorioDb.gravarComBairroTravado(pool, prepEnd || null, async (rq, t) => {
    const r = await fazer(rq, t);
    return r && r.sucesso === false ? { ...r, desfazer: true } : r;
  });
}

const tipoSql = (c) => (c.tipo === "data" ? sql.Date : c.tipo === "departamento" ? sql.Int : c.tipo === "cpf" ? sql.Char(11) : c.coluna === "Sexo" ? sql.NChar(1) : sql.NVarChar(300));
const mesmo = (a, b) => (a === null || a === undefined ? null : String(a)) === (b === null || b === undefined ? null : String(b));
const COLUNAS = Object.values(regras.CAMPOS).map((c) => `m.${c.coluna}`).join(", ");

// A ficha com tudo o que as regras precisam: os campos, a congregação/Extensão (escopo), o processo de cargo em andamento e a exclusão julgada (as mesmas
// consultas do cadastro, GestaoPessoas). `travar` = UPDLOCK na ficha (dentro da transação).
async function lerFicha(rq, membroId, { travar = false } = {}) {
  const r = await rq().input("id", sql.Int, membroId).query(`
    SELECT m.MembroId, m.Status, ${COLUNAS}, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome,
           CASE WHEN EXISTS (SELECT 1 FROM Consagracoes cs LEFT JOIN TiposConsagracao tc ON tc.Nome = cs.Assunto
                             WHERE cs.MembroId = m.MembroId AND ISNULL(cs.CargoAlvo, tc.CargoMinisterialResultante) IS NOT NULL
                             AND cs.Status IN (N'PROTOCOLADO', N'EM_ANALISE_CONSELHO', N'AGUARDANDO_PLENARIO', N'HOMOLOGADO')) THEN 1 ELSE 0 END AS EmProcessoDeCargo,
           CASE WHEN EXISTS (SELECT 1 FROM ProcessosDisciplinares pdx WHERE pdx.MembroId = m.MembroId AND pdx.Resultado = N'EXCLUSAO' AND pdx.CEIRecusouEm IS NULL
                             AND pdx.Status IN (N'JULGADO', N'EM_RECURSO')) THEN 1 ELSE 0 END AS TemExclusao
    FROM MembroReferencia m ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""}
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE m.MembroId = @id`);
  const l = r.recordset[0];
  if (!l) return null;
  const valores = {};
  for (const [chave, c] of Object.entries(regras.CAMPOS)) valores[chave] = regras.valorParaTexto(l[c.coluna]);
  return { membroId: l.MembroId, status: l.Status, congregacaoNome: l.CongregacaoNome || null, extensaoNome: l.ExtensaoNome || null,
    emProcessoDeCargo: !!l.EmProcessoDeCargo, temExclusao: !!l.TemExclusao, valores };
}

// O valor como a tela da secretaria mostra: o CPF sempre mascarado (o número inteiro só pelo "Mostrar" da Geral, que registra a leitura — passo 1).
const valorParaTela = (chave, v) => (chave === "cpf" ? regras.mascarar("cpf", v) : v);

// O que a secretaria vê da ficha para editar: cada campo com o valor, se pode mudar e, se não pode, por quê.
function camposParaSecretaria(ficha, papel, ehProprio) {
  return Object.entries(regras.CAMPOS).map(([chave, c]) => {
    const p = regras.podeSecretariaMudar(chave, { papel, ehProprio, valorAtual: ficha.valores[chave], emProcessoDeCargo: ficha.emProcessoDeCargo, temExclusao: ficha.temExclusao });
    return { chave, rotulo: c.rotulo, grupo: c.grupo, tipo: c.tipo, opcoes: c.lista || null, valor: valorParaTela(chave, ficha.valores[chave]), pode: p.pode, motivo: p.motivo };
  });
}

// ---------------------------------------------------------------- a secretaria, um campo por vez
// `valorLido` = o valor que a tela mostrava (texto; para o CPF, o mascarado; para o endereço, a linha única): se a ficha já tem outro, 409. `valor` do endereço
// = as linhas (enderecoPartes). Devolve { sucesso, status, mensagem, valor?, emailAnterior? }.
async function gravarCampoSecretaria(pool, { visao, membroId, chave, valor, valorLido, hoje }) {
  if (!regras.ehCampo(chave)) return { sucesso: false, status: 422, mensagem: regras.OUTRO_CAMINHO[chave] || "Este campo não muda por aqui." };
  const papel = regras.papelNaFicha(visao);
  const c = regras.CAMPOS[chave];
  let novo, prepEnd = null;
  if (chave === "endereco") {
    if (!valor || typeof valor !== "object") return { sucesso: false, status: 200, mensagem: "Informe o endereço nas linhas (rua, número, bairro, cidade)." };
    const prep = await territorioDb.prepararEnderecoMembro(() => pool.request(), valor, { membroId });
    if (!prep.sucesso) return { sucesso: false, status: 200, mensagem: prep.mensagem };
    prepEnd = { partes: prep.partes, endereco: prep.endereco };
  } else {
    const v = regras.validar(chave, valor, hoje);
    if (!v.ok) return { sucesso: false, status: 200, mensagem: v.mensagem };
    novo = v.valor;
  }
  // o papel e as travas ANTES de qualquer outra coisa (a conferência do CPF abre caso na Geral: só para quem pode mudar o campo); a transação confere de novo
  const previa = await lerFicha(() => pool.request(), membroId);
  if (!previa || !noEscopoDaPessoa(visao, previa.congregacaoNome, previa.extensaoNome)) return { sucesso: false, status: 200, mensagem: "Matrícula não encontrada." };
  const pp = regras.podeSecretariaMudar(chave, { papel, ehProprio: Number(membroId) === Number(visao.membroId), valorAtual: previa.valores[chave], valorNovo: novo,
    emProcessoDeCargo: previa.emProcessoDeCargo, temExclusao: previa.temExclusao });
  if (!pp.pode) return { sucesso: false, status: 403, mensagem: pp.motivo };
  // o CPF que já está noutra ficha: a mesma conferência do cadastro (passo 4) — no escopo, a matrícula; fora dele, "já tem cadastro" e o caso vai à Geral
  if (chave === "cpf" && novo && novo !== previa.valores.cpf) {
    const conf = await require("./preCadastroDb").conferir(pool, visao, { cpf: novo, excluirMembroId: Number(membroId), soCpf: true });
    if (conf.bloqueia) return { sucesso: false, status: 200, mensagem: conf.cpf.mensagem, cpfRepetido: conf.cpf.situacao, ...(conf.cpf.matricula ? { matricula: conf.cpf.matricula } : {}) };
  }
  // #124 — o nome completo, o e-mail e o celular de outra ficha: a mesma régua (no escopo, a ficha; fora dele, "já está em outra ficha" e o caso à Geral)
  if (chave !== "cpf" && UNICOS.includes(chave) && novo && !dadosUnicos.mesmoValor(chave, novo, previa.valores[chave])) {
    const rep = await dadosUnicosDb.conferir(pool, visao, { [chave]: novo }, { excluirMembroId: Number(membroId), nomeInformado: previa.valores.nome });
    if (rep.bloqueia) return { status: 200, ...dadosUnicosDb.respostaRepetido(rep.repetidos[0]) };
  }
  try {
    return await emTransacao(pool, prepEnd, async (rq, t) => {
      const ficha = await lerFicha(rq, membroId, { travar: true });
      if (!ficha || !noEscopoDaPessoa(visao, ficha.congregacaoNome, ficha.extensaoNome)) return { sucesso: false, status: 200, mensagem: "Matrícula não encontrada." };
      const atual = ficha.valores[chave];
      const p = regras.podeSecretariaMudar(chave, { papel, ehProprio: Number(membroId) === Number(visao.membroId), valorAtual: atual, valorNovo: novo,
        emProcessoDeCargo: ficha.emProcessoDeCargo, temExclusao: ficha.temExclusao });
      if (!p.pode) return { sucesso: false, status: 403, mensagem: p.motivo };
      if (valorLido !== undefined && !mesmo(valorParaTela(chave, atual), valorLido === "" ? null : valorLido)) {
        return { sucesso: false, status: 409, mensagem: `${c.rotulo} mudou enquanto você editava. Abra a ficha de novo para ver o valor de agora.` };
      }
      if (chave === "endereco") {
        novo = prepEnd.endereco;   // a linha refeita sob a trava do bairro
        const gravar = rq().input("id", sql.Int, membroId).input("endereco", sql.NVarChar(300), novo);
        territorioDb.entradasEndereco(gravar, prepEnd.partes);
        await gravar.query(`UPDATE MembroReferencia SET Endereco = @endereco, ${territorioDb.SET_ENDERECO} WHERE MembroId = @id`);
      } else {
        if (mesmo(atual, novo)) return { sucesso: true, status: 200, mensagem: "Nada mudou.", valor: valorParaTela(chave, atual) };
        // o nome não tem índice único: conferido de novo aqui, com a faixa travada até o fim (outro pedido com o mesmo nome no mesmo instante espera e recusa).
        // Só quando a chave do nome muda (reconferência de 09/12/2026, N-2): acertar o acento ou a caixa do próprio nome não é repetição, mesmo na ficha que
        // já tinha homônimo de antes da 190 (a conferência de fora, acima, pula o mesmo caso).
        if (chave === "nome" && !dadosUnicos.mesmoValor("nome", novo, atual) && (await dadosUnicosDb.nomeEmOutraFicha(rq, novo, Number(membroId))) != null) {
          return { sucesso: false, status: 200, mensagem: `${dadosUnicos.CAMPOS.nome.este} acabou de ser gravado em outra ficha. Abra a ficha de novo.`, campoRepetido: "nome" };
        }
        if (chave === "departamentoId" && novo != null) {
          const d = await rq().input("d", sql.Int, novo).query(`SELECT TOP 1 1 AS x FROM Departamentos WHERE DepartamentoId = @d`);
          if (!d.recordset.length) return { sucesso: false, status: 200, mensagem: "Departamento inválido." };
        }
        await rq().input("id", sql.Int, membroId).input("v", tipoSql(c), novo).query(`UPDATE MembroReferencia SET ${c.coluna} = @v WHERE MembroId = @id`);
      }
      if (chave !== "endereco" || !mesmo(atual, novo)) {
        const [de, para] = regras.paraTrilha(chave, atual, novo);
        await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: Number(membroId), acao: `Mudou ${c.rotulo.toLowerCase()} (campo a campo)`.slice(0, 100),
          usuarioId: visao.membroId, dadosAntes: { [chave]: de }, dadosDepois: { [chave]: para } });
      }
      return { sucesso: true, status: 200, mensagem: `✅ ${c.rotulo} salvo.`, valor: valorParaTela(chave, novo), emailAnterior: chave === "email" && atual ? atual : undefined };
    });
  } catch (e) {
    if (violouCpfUnico(e)) return { sucesso: false, status: 200, mensagem: MSG_CPF_REPETIDO };
    const campoRep = dadosUnicos.campoRepetidoDoErro(e);   // #124: gravado em outra ficha no mesmo instante (o índice único da 190)
    if (campoRep) return { sucesso: false, status: 200, mensagem: `${dadosUnicos.CAMPOS[campoRep].este} acabou de ser gravado em outra ficha. Abra a ficha de novo.`, campoRepetido: campoRep };
    throw e;
  }
}

// ---------------------------------------------------------------- o membro (Meus Dados)
// O que ele mexe sozinho: o contato (telefone, e-mail), o endereço e os campos VAZIOS (nascimento, sexo, estado civil, escolaridade, CPF, filiação).
// `valores` = { chave: valor } (sem o endereço; o que veio igual ao de agora não conta); `prepEnd` = o endereço já preparado (ou null). Tudo ou nada: um campo
// que já está preenchido (inclusive se foi preenchido no meio, por uma sugestão aplicada) recusa a gravação inteira, com a dica de sugerir.
async function gravarDoMembro(pool, { membroId, valores, prepEnd, hoje }) {
  for (const chave of Object.keys(valores || {})) {
    if (!regras.ehCampo(chave) || chave === "endereco") return { sucesso: false, mensagem: regras.OUTRO_CAMINHO[chave] || "Campo desconhecido." };
    const m = regras.CAMPOS[chave].membro;
    if (m !== "DIRETO" && m !== "VAZIO") return { sucesso: false, mensagem: `${regras.CAMPOS[chave].rotulo}: peça a mudança à secretaria ("Sugerir mudança").` };
  }
  // #124 — o e-mail e o celular de outro cadastro: a pessoa só fica sabendo que já estão em outro cadastro, e o caso vai à Geral com quem tentou (o CPF dela
  // tem o caminho próprio, abaixo, e conta no mesmo limite)
  const unicos = {};
  for (const ch of ["email", "telefone", "cpf"]) if (valores && typeof valores[ch] === "string" && valores[ch].trim()) unicos[ch] = valores[ch];
  if (Object.keys(unicos).length) {
    const muda = await unicosDoMembroQueMudam(pool, membroId, unicos);
    if (!muda) return { sucesso: false, status: 429, mensagem: MSG_LIMITE_DO_MEMBRO };
    const semCpf = { ...muda };
    delete semCpf.cpf;
    const rep = await dadosUnicosDb.conferir(pool, null, semCpf, { excluirMembroId: Number(membroId), pedidoPor: Number(membroId) });
    if (rep.bloqueia) return { sucesso: false, campo: rep.repetidos[0].campo, mensagem: rep.mensagem };
  }
  try {
    return await emTransacao(pool, prepEnd, async (rq, t) => {
      const ficha = await lerFicha(rq, membroId, { travar: true });
      if (!ficha) return { sucesso: false, mensagem: "Matrícula não encontrada." };
      const antes = {}, depois = {}, mudou = [];
      const gravar = rq().input("id", sql.Int, membroId);
      const sets = [];
      for (const [chave, bruto] of Object.entries(valores || {})) {
        const atual = ficha.valores[chave];
        // o que voltou igual ao de agora não conta (nem é conferido: um telefone antigo fora do formato não impede de salvar o resto)
        const brutoTxt = bruto === null || bruto === undefined ? null : (typeof bruto === "string" || typeof bruto === "number") ? String(bruto).replace(/\s+/g, " ").trim() || null : bruto;
        if (mesmo(atual, brutoTxt)) continue;
        const v = regras.validar(chave, bruto, hoje);
        if (!v.ok) return { sucesso: false, campo: chave, mensagem: v.mensagem };
        const novo = v.valor;
        if (mesmo(atual, novo)) continue;
        const c = regras.CAMPOS[chave];
        if (regras.modoDoMembro(chave, atual, { emProcessoDeCargo: ficha.emProcessoDeCargo }) !== "DIRETO") {
          return { sucesso: false, campo: chave, mensagem: regras.vazio(atual)
            ? `${c.rotulo}: há um processo de cargo em andamento, então a mudança vai como sugestão para a secretaria ("Sugerir mudança").`
            : `${c.rotulo} já está preenchido: para mudar, use "Sugerir mudança" (a secretaria confere).` };
        }
        gravar.input(`v${sets.length}`, tipoSql(c), novo);
        sets.push(`${c.coluna} = @v${sets.length}`);
        antes[chave] = regras.mascarar(chave, atual); depois[chave] = regras.mascarar(chave, novo); mudou.push(chave);
      }
      if (prepEnd) {
        gravar.input("endereco", sql.NVarChar(300), prepEnd.endereco || null);
        territorioDb.entradasEndereco(gravar, prepEnd.partes);
        sets.push(`Endereco = @endereco, ${territorioDb.SET_ENDERECO}`);
        if (!mesmo(ficha.valores.endereco, prepEnd.endereco || null)) { [antes.endereco, depois.endereco] = regras.paraTrilha("endereco", ficha.valores.endereco, prepEnd.endereco); mudou.push("endereco"); }
      }
      if (!sets.length) return { sucesso: true, mensagem: "Nada mudou.", mudou: [] };
      await gravar.query(`UPDATE MembroReferencia SET ${sets.join(", ")} WHERE MembroId = @id`);
      if (mudou.length) {
        await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: Number(membroId), acao: "Atualizou os próprios dados (autoatendimento)",
          usuarioId: Number(membroId), dadosAntes: antes, dadosDepois: depois });
      }
      return { sucesso: true, mensagem: "✅ Dados atualizados.", mudou, emailAnterior: mudou.includes("email") ? ficha.valores.email : undefined };
    });
  } catch (e) {
    const campoRep = dadosUnicos.campoRepetidoDoErro(e);   // #124: o e-mail ou o celular gravado em outro cadastro no mesmo instante
    if (campoRep === "email" || campoRep === "telefone") return { sucesso: false, campo: campoRep, mensagem: dadosUnicos.mensagemParaOMembro(campoRep) };
    if (!violouCpfUnico(e)) throw e;
    // o CPF dele já está noutra ficha (muitas vezes, a mesma pessoa com duas fichas): ele não fica sabendo de quem é, e o caso vai à Secretaria Geral (a
    // mensagem diz que a Geral vai conferir: o erro ao gravar o caso sobe, nunca a frase sem o caso)
    const cpf = regras.validar("cpf", valores.cpf).valor;
    const outra = cpf ? (await pool.request().input("c", sql.Char(11), cpf).input("m", sql.Int, membroId)
      .query(`SELECT TOP 1 MembroId FROM MembroReferencia WHERE Cpf = @c AND MembroId <> @m`)).recordset[0] : null;
    if (outra) await dadosUnicosDb.casoDaPropriaPessoa(() => pool.request(), membroId, "cpf", outra.MembroId);
    return { sucesso: false, campo: "cpf", mensagem: MSG_CPF_REPETIDO_MEMBRO };
  }
}

// O que o membro vê dos próprios campos: o modo de cada um (MUDA, SUGERE, NAO) e os que já têm sugestão esperando a secretaria.
async function regrasDoMembro(pool, membroId) {
  const ficha = await lerFicha(() => pool.request(), membroId);
  if (!ficha) return null;
  const pend = await pool.request().input("m", sql.Int, membroId).query(`
    SELECT DISTINCT c.NomeCampo FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId
    WHERE s.MembroId = @m AND c.Status = N'PENDENTE'`);
  const pendentes = new Set(pend.recordset.map((l) => l.NomeCampo));
  return Object.entries(regras.CAMPOS).map(([chave, c]) => {
    const modo = regras.modoDoMembro(chave, ficha.valores[chave], { emProcessoDeCargo: ficha.emProcessoDeCargo });
    return { chave, rotulo: c.rotulo, grupo: c.grupo, tipo: c.tipo, opcoes: c.lista || null, modo: modo === "DIRETO" ? "MUDA" : modo === "SUGERIR" ? "SUGERE" : "NAO",
      sugestaoPendente: pendentes.has(chave) };
  });
}

// A SUGESTÃO do membro: só os campos que ele sugere (o que ele muda sozinho vai por Meus Dados), com o valor conferido, e UMA sugestão pendente por campo.
// A ficha fica travada enquanto confere (duas abas mandando ao mesmo tempo não criam dois pedidos do mesmo campo). Devolve { sucesso, status, mensagem, solicitacaoId? }.
async function sugerir(pool, { membroId, campos, hoje }) {
  const chaves = Object.keys(campos || {});
  if (!chaves.length) return { sucesso: false, status: 400, mensagem: "Informe ao menos um campo para sugerir a mudança." };
  if (chaves.length > Object.keys(regras.CAMPOS).length) return { sucesso: false, status: 400, mensagem: "Campos demais num pedido só." };
  const normal = {};
  for (const chave of chaves) {
    if (!regras.ehCampo(chave)) return { sucesso: false, status: 200, mensagem: regras.OUTRO_CAMINHO[chave] || `Campo desconhecido: ${String(chave).slice(0, 40)}.` };
    const c = regras.CAMPOS[chave];
    if (c.membro === "DIRETO") return { sucesso: false, status: 200, mensagem: `${c.rotulo}: você mesmo muda em Meus Dados, sem pedido.` };
    if (c.membro === "NAO") return { sucesso: false, status: 200, mensagem: `${c.rotulo}: quem muda é a secretaria.` };
    const v = regras.validar(chave, campos[chave], hoje);
    if (!v.ok) return { sucesso: false, status: 200, mensagem: v.mensagem };
    if (v.valor === null || v.valor === undefined) return { sucesso: false, status: 200, mensagem: `${c.rotulo}: informe o valor certo.` };
    normal[chave] = String(v.valor);
  }
  // #124 — o nome completo, o e-mail, o celular ou o CPF de outro cadastro não viram sugestão (a pessoa só fica sabendo que já estão em outro cadastro)
  const unicosSugeridos = Object.fromEntries(Object.entries(normal).filter(([ch]) => UNICOS.includes(ch)));
  if (Object.keys(unicosSugeridos).length) {
    const muda = await unicosDoMembroQueMudam(pool, membroId, unicosSugeridos);
    if (!muda) return { sucesso: false, status: 429, mensagem: MSG_LIMITE_DO_MEMBRO };
    const rep = await dadosUnicosDb.conferir(pool, null, muda, { excluirMembroId: Number(membroId), pedidoPor: Number(membroId) });
    if (rep.bloqueia) return { sucesso: false, status: 200, mensagem: rep.mensagem };
  }
  return emTransacao(pool, null, async (rq, t) => {
    const ficha = await lerFicha(rq, membroId, { travar: true });
    if (!ficha) return { sucesso: false, status: 200, mensagem: "Matrícula não encontrada." };
    const criar = [];
    for (const [chave, proposto] of Object.entries(normal)) {
      const atual = ficha.valores[chave];
      if (mesmo(atual, proposto)) continue;
      if (regras.modoDoMembro(chave, atual, { emProcessoDeCargo: ficha.emProcessoDeCargo }) === "DIRETO") {
        return { sucesso: false, status: 200, mensagem: `${regras.CAMPOS[chave].rotulo} está vazio: você mesmo preenche em Meus Dados, sem pedido.` };
      }
      criar.push({ chave, anterior: atual, proposto });
    }
    if (!criar.length) return { sucesso: false, status: 200, mensagem: "Nenhum dos valores enviados é diferente do que já está cadastrado." };
    const pend = await rq().input("m", sql.Int, membroId).query(`
      SELECT DISTINCT c.NomeCampo FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId
      WHERE s.MembroId = @m AND c.Status = N'PENDENTE'`);
    const jaPendentes = criar.filter((x) => pend.recordset.some((l) => l.NomeCampo === x.chave)).map((x) => regras.CAMPOS[x.chave].rotulo);
    if (jaPendentes.length) {
      return { sucesso: false, status: 409, mensagem: `Já existe um pedido esperando a secretaria para: ${jaPendentes.join(", ")}. Espere a resposta antes de pedir de novo.` };
    }
    const s = await rq().input("m", sql.Int, membroId).query(`INSERT INTO SolicitacoesEdicaoPessoa (MembroId) OUTPUT INSERTED.SolicitacaoId VALUES (@m)`);
    const solicitacaoId = s.recordset[0].SolicitacaoId;
    for (const x of criar) {
      await rq().input("s", sql.Int, solicitacaoId).input("n", sql.NVarChar(50), x.chave).input("a", sql.NVarChar(300), x.anterior).input("p", sql.NVarChar(300), x.proposto)
        .query(`INSERT INTO SolicitacoesEdicaoCampos (SolicitacaoId, NomeCampo, ValorAnterior, ValorProposto) VALUES (@s, @n, @a, @p)`);
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "SolicitacoesEdicaoPessoa", registroId: solicitacaoId, acao: "Solicitou edição de dados (aguardando aprovação)",
      usuarioId: Number(membroId), dadosDepois: { campos: criar.map((x) => { const [valorAnterior, valorProposto] = regras.paraTrilha(x.chave, x.anterior, x.proposto); return { chave: x.chave, valorAnterior, valorProposto }; }) } });
    return { sucesso: true, status: 201, mensagem: `✅ Pedido enviado — ${criar.length} campo(s) esperando a secretaria conferir.`, solicitacaoId };
  });
}

// Os pedidos do próprio membro, com a resposta (o motivo da recusa); quem decidiu não aparece.
async function minhasSugestoes(pool, membroId) {
  const r = await pool.request().input("m", sql.Int, membroId).query(`
    SELECT TOP 200 s.SolicitacaoId, CONVERT(varchar(33), s.DataSolicitacao, 126) AS DataSolicitacao, s.Status, s.AnexoNome, c.CampoId, c.NomeCampo, c.ValorAnterior, c.ValorProposto,
           c.Status AS StatusCampo, c.MotivoDecisao, CONVERT(varchar(33), c.DataDecisao, 126) AS DataDecisao
    FROM SolicitacoesEdicaoPessoa s JOIN SolicitacoesEdicaoCampos c ON c.SolicitacaoId = s.SolicitacaoId
    WHERE s.MembroId = @m ORDER BY s.DataSolicitacao DESC, c.CampoId`);
  const porSolicitacao = new Map();
  for (const l of r.recordset) {
    if (!porSolicitacao.has(l.SolicitacaoId)) porSolicitacao.set(l.SolicitacaoId, { solicitacaoId: l.SolicitacaoId, dataSolicitacao: l.DataSolicitacao, status: l.Status, temAnexo: !!l.AnexoNome, campos: [] });
    porSolicitacao.get(l.SolicitacaoId).campos.push({ campoId: l.CampoId, nomeCampo: l.NomeCampo, rotulo: regras.ehCampo(l.NomeCampo) ? regras.CAMPOS[l.NomeCampo].rotulo : l.NomeCampo,
      valorAnterior: l.ValorAnterior, valorProposto: l.ValorProposto, status: l.StatusCampo, motivo: l.MotivoDecisao || null, dataDecisao: l.DataDecisao || null });
  }
  return [...porSolicitacao.values()];
}

// ---------------------------------------------------------------- o histórico de alterações da ficha (lido da trilha)
const CHAVES_FORA = /senha|hash|token|codigo|pin$|chave|fotoUrl|url$/i;
// Um valor da trilha em texto curto para a tela (objetos, como as linhas do endereço, viram um resumo).
function resumo(v) {
  if (v === null || v === undefined) return v === undefined ? undefined : null;
  if (typeof v === "object") {
    try { return Object.values(v).filter((x) => x !== null && x !== "" && typeof x !== "object").join(", ").slice(0, 200) || null; } catch (_) { return null; }
  }
  return String(v).slice(0, 300);
}
// CPF, e-mail e telefone nunca saem inteiros no histórico, mesmo das linhas antigas da trilha (o que já veio mascarado fica como está).
function mascaraTrilha(k, v) {
  if (typeof v !== "string" && typeof v !== "number") return v;
  const s = String(v);
  if (/\*/.test(s)) return s;
  if (/^cpf/i.test(k)) return regras.mascarar("cpf", s);
  if (/^email/i.test(k)) return regras.mascarar("email", s);
  if (/^telefone/i.test(k)) return regras.mascarar("telefone", s);
  return v;
}
// As mudanças de UMA linha da trilha. `podeDisciplina` = quem lê tem "disciplina" no escopo da pessoa (sem ela, o motivo de uma saída disciplinar é sigiloso).
function mudancasDaLinha(antesTxt, depoisTxt, podeDisciplina) {
  const ler = (txt) => { try { const o = txt ? JSON.parse(txt) : {}; return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (_) { return {}; } };
  const antes = ler(antesTxt), depois = ler(depoisTxt);
  const temAntes = (k) => Object.prototype.hasOwnProperty.call(antes, k);
  const chaves = [...new Set([...Object.keys(antes), ...Object.keys(depois)])].filter((k) => !CHAVES_FORA.test(k));
  const lista = [];
  for (const k of chaves) {
    let a = antes[k], d = depois[k];
    if (/motivo|causa/i.test(k) && !podeDisciplina && (SAIDAS_DISCIPLINARES.has(a) || SAIDAS_DISCIPLINARES.has(d))) {
      a = a == null ? a : "(sigiloso)"; d = d == null ? d : "(sigiloso)";
    }
    a = resumo(mascaraTrilha(k, a)); d = resumo(mascaraTrilha(k, d));
    if (temAntes(k) && a === d) continue;
    lista.push({ campo: k, rotulo: regras.ehCampo(k) ? regras.CAMPOS[k].rotulo : k, ...(temAntes(k) ? { antes: a === undefined ? null : a } : {}), depois: d === undefined ? null : d });
  }
  return lista;
}
async function lerAlteracoes(pool, membroId, { pagina = 1, porPagina = 30, podeDisciplina = false } = {}) {
  // v10.1b passo 6 (juntar fichas, migração 179): a trilha de um número que SAIU numa junção e foi dado a outra pessoa (MatriculasLivres) é da ficha antiga —
  // a pessoa nova não vê o que era da outra (só o que veio depois da junção). E a ficha que FICOU mostra também a trilha da que saiu (de antes da junção),
  // marcada com o número dela. O mesmo com o número de uma ficha excluída (#341): a trilha de antes é da outra pessoa. Quem mudou: o nome só se a ficha de quem mudou já existia naquela hora (um número reaproveitado não "assina" o que não fez).
  const r = await pool.request().input("id", sql.Int, membroId).input("pular", sql.Int, (pagina - 1) * porPagina).input("trazer", sql.Int, porPagina).query(`
    WITH trilha AS (
      SELECT a.AuditId, a.DataHora, a.Acao, a.UsuarioId, a.DadosAntes, a.DadosDepois, CAST(NULL AS INT) AS DaFicha
      FROM AuditLog a
      WHERE a.RegistroId = @id AND a.Tabela = N'MembroReferencia'
        AND NOT EXISTS (SELECT 1 FROM JuncoesFichas j WHERE j.MatriculaSai = @id AND j.Situacao = N'FEITA' AND a.DataHora < j.JuntadaEm)
        AND NOT EXISTS (SELECT 1 FROM FichasExcluidas x WHERE x.MembroId = @id AND a.DataHora <= x.ExcluidaEm)
      UNION ALL
      SELECT a.AuditId, a.DataHora, a.Acao, a.UsuarioId, a.DadosAntes, a.DadosDepois, j.MatriculaSai
      FROM JuncoesFichas j JOIN AuditLog a ON a.RegistroId = j.MatriculaSai AND a.Tabela = N'MembroReferencia' AND a.DataHora < j.JuntadaEm
      WHERE j.MatriculaFica = @id AND j.Situacao = N'FEITA'
    )
    SELECT COUNT(*) AS total FROM trilha;
    WITH trilha AS (
      SELECT a.AuditId, a.DataHora, a.Acao, a.UsuarioId, a.DadosAntes, a.DadosDepois, CAST(NULL AS INT) AS DaFicha
      FROM AuditLog a
      WHERE a.RegistroId = @id AND a.Tabela = N'MembroReferencia'
        AND NOT EXISTS (SELECT 1 FROM JuncoesFichas j WHERE j.MatriculaSai = @id AND j.Situacao = N'FEITA' AND a.DataHora < j.JuntadaEm)
        AND NOT EXISTS (SELECT 1 FROM FichasExcluidas x WHERE x.MembroId = @id AND a.DataHora <= x.ExcluidaEm)
      UNION ALL
      SELECT a.AuditId, a.DataHora, a.Acao, a.UsuarioId, a.DadosAntes, a.DadosDepois, j.MatriculaSai
      FROM JuncoesFichas j JOIN AuditLog a ON a.RegistroId = j.MatriculaSai AND a.Tabela = N'MembroReferencia' AND a.DataHora < j.JuntadaEm
      WHERE j.MatriculaFica = @id AND j.Situacao = N'FEITA'
    )
    SELECT t.AuditId, CONVERT(varchar(33), t.DataHora, 126) AS DataHora, t.Acao, t.UsuarioId, u.Nome AS UsuarioNome, t.DadosAntes, t.DadosDepois, t.DaFicha
    FROM trilha t LEFT JOIN MembroReferencia u ON u.MembroId = t.UsuarioId AND (u.CriadoEm IS NULL OR u.CriadoEm <= t.DataHora)
    ORDER BY t.DataHora DESC, t.AuditId DESC OFFSET @pular ROWS FETCH NEXT @trazer ROWS ONLY`);
  const total = r.recordsets[0][0].total;
  const itens = r.recordsets[1].map((l) => ({ id: Number(l.AuditId), quando: l.DataHora, acao: l.Acao, ...(l.DaFicha ? { daFichaJuntada: l.DaFicha } : {}),
    quem: l.UsuarioId ? { matricula: l.UsuarioId, nome: l.UsuarioNome || null } : null, mudancas: mudancasDaLinha(l.DadosAntes, l.DadosDepois, podeDisciplina) }));
  return { total, pagina, porPagina, itens };
}

// ---------------------------------------------------------------- a caixa de sugestões
// As sugestões no escopo de quem vê (filtradas NO BANCO pela congregação/Extensão da pessoa; a segunda trava em memória), sem as do próprio usuário.
// situacao: PENDENTE (padrão) ou DECIDIDAS. Cada campo diz se quem vê pode aplicar e, se não pode, por quê (a área acompanha; o CPF preenchido é da Geral...).
async function listarSugestoes(pool, visao, { situacao = "PENDENTE", limite = 300 } = {}) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoPessoa(pool, visao, pedido, "m.CongregacaoId", "ex.Nome");
  if (cond === "") return [];
  pedido.input("eu", sql.Int, visao.membroId).input("limite", sql.Int, limite);
  const decididas = situacao === "DECIDIDAS";
  const r = await pedido.query(`
    SELECT TOP (@limite) s.SolicitacaoId, s.MembroId, m.Nome, CONVERT(varchar(33), s.DataSolicitacao, 126) AS DataSolicitacao, s.Status, s.AnexoNome,
           c.CampoId, c.NomeCampo, c.ValorAnterior, c.ValorProposto, c.Status AS StatusCampo, c.MotivoDecisao, c.DecididoPor, dp.Nome AS DecididoPorNome,
           CONVERT(varchar(33), c.DataDecisao, 126) AS DataDecisao, cg.Nome AS CongregacaoNome, ex.Nome AS ExtensaoNome,
           CASE WHEN EXISTS (SELECT 1 FROM Consagracoes cs LEFT JOIN TiposConsagracao tc ON tc.Nome = cs.Assunto
                             WHERE cs.MembroId = m.MembroId AND ISNULL(cs.CargoAlvo, tc.CargoMinisterialResultante) IS NOT NULL
                             AND cs.Status IN (N'PROTOCOLADO', N'EM_ANALISE_CONSELHO', N'AGUARDANDO_PLENARIO', N'HOMOLOGADO')) THEN 1 ELSE 0 END AS EmProcessoDeCargo,
           CASE WHEN EXISTS (SELECT 1 FROM ProcessosDisciplinares pdx WHERE pdx.MembroId = m.MembroId AND pdx.Resultado = N'EXCLUSAO' AND pdx.CEIRecusouEm IS NULL
                             AND pdx.Status IN (N'JULGADO', N'EM_RECURSO')) THEN 1 ELSE 0 END AS TemExclusao
    FROM SolicitacoesEdicaoPessoa s
    JOIN MembroReferencia m ON m.MembroId = s.MembroId
    JOIN SolicitacoesEdicaoCampos c ON c.SolicitacaoId = s.SolicitacaoId
    LEFT JOIN MembroReferencia dp ON dp.MembroId = c.DecididoPor
    LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId
    LEFT JOIN ExtensoesTenda ex ON ex.ExtensaoId = m.ExtensaoId
    WHERE ${decididas ? "c.Status <> N'PENDENTE'" : "c.Status = N'PENDENTE'"} AND s.MembroId <> @eu ${cond ? `AND ${cond}` : ""}
    ORDER BY ${decididas ? "c.DataDecisao DESC" : "s.DataSolicitacao ASC"}, c.CampoId`);
  const papel = regras.papelNaFicha(visao);
  const geral = papel === "GERAL";
  const porSolicitacao = new Map();
  for (const l of r.recordset) {
    if (!noEscopoDaPessoa(visao, l.CongregacaoNome, l.ExtensaoNome) || Number(l.MembroId) === Number(visao.membroId)) continue;   // a segunda trava
    const aplica = regras.podeAplicarSugestao(visao, l.CongregacaoNome);
    if (!porSolicitacao.has(l.SolicitacaoId)) {
      porSolicitacao.set(l.SolicitacaoId, { solicitacaoId: l.SolicitacaoId, membroId: l.MembroId, nome: l.Nome, congregacao: l.CongregacaoNome, dataSolicitacao: l.DataSolicitacao,
        status: l.Status, podeAplicar: aplica, temAnexo: !!l.AnexoNome, campos: [] });
    }
    const chave = l.NomeCampo;
    const masc = (v) => (chave === "cpf" && !geral && !/\*/.test(String(v || "")) ? regras.mascarar("cpf", v) : v);   // (o decidido já está mascarado no banco)
    let pode = aplica, motivoNao = aplica ? null : "A área acompanha: quem aplica ou recusa é a secretaria da congregação ou a Secretaria Geral.";
    if (aplica && l.StatusCampo === "PENDENTE") {
      const p = !regras.ehCampo(chave) || chave === "endereco" ? { pode: false, motivo: "Este campo não se aplica por aqui: recuse com o motivo." }
        : regras.podeSecretariaMudar(chave, { papel, ehProprio: false, valorAtual: regras.valorParaTexto(l.ValorAnterior), valorNovo: l.ValorProposto, emProcessoDeCargo: !!l.EmProcessoDeCargo, temExclusao: !!l.TemExclusao });
      if (!p.pode) { pode = false; motivoNao = p.motivo; }
    }
    porSolicitacao.get(l.SolicitacaoId).campos.push({ campoId: l.CampoId, nomeCampo: chave, rotulo: regras.ehCampo(chave) ? regras.CAMPOS[chave].rotulo : chave,
      valorAnterior: masc(l.ValorAnterior), valorProposto: masc(l.ValorProposto), status: l.StatusCampo, motivo: l.MotivoDecisao || null,
      podeAplicar: l.StatusCampo === "PENDENTE" ? pode : false, podeRecusar: l.StatusCampo === "PENDENTE" ? aplica : false, motivoNaoAplica: l.StatusCampo === "PENDENTE" ? motivoNao : null,
      decididoPor: l.DecididoPor ? { matricula: l.DecididoPor, nome: l.DecididoPorNome || null } : null, dataDecisao: l.DataDecisao || null });
  }
  return [...porSolicitacao.values()];
}

// Decide UM campo de uma sugestão: APROVADO (aplica na ficha) ou REJEITADO (com motivo, que a pessoa lê). Numa transação, com o pedido e a ficha travados.
// Não aplica por cima: se a ficha mudou depois do pedido, 409 (quem decide vê o valor de agora e recusa, ou a pessoa pede de novo).
async function decidirCampo(pool, { visao, solicitacaoId, campoId, decisao, motivo, hoje }) {
  if (decisao !== "APROVADO" && decisao !== "REJEITADO") return { sucesso: false, status: 400, mensagem: "Decisão inválida: APROVADO ou REJEITADO." };
  const motivoLimpo = typeof motivo === "string" ? motivo.replace(/\s+/g, " ").trim() : "";
  if (decisao === "REJEITADO" && !motivoLimpo) return { sucesso: false, status: 200, mensagem: "Escreva o motivo da recusa: a pessoa recebe a resposta." };
  if (motivoLimpo.length > 300) return { sucesso: false, status: 200, mensagem: "O motivo passa de 300 letras." };
  if (/[<>]/.test(motivoLimpo)) return { sucesso: false, status: 200, mensagem: "O motivo tem caracteres que não podem ser usados." };
  try {
    return await emTransacao(pool, null, async (rq, t) => {
      const cr = await rq().input("c", sql.Int, campoId).input("s", sql.Int, solicitacaoId).query(`
        SELECT c.CampoId, c.NomeCampo, c.ValorAnterior, c.ValorProposto, c.Status, s.MembroId
        FROM SolicitacoesEdicaoCampos c WITH (UPDLOCK, ROWLOCK) JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId
        WHERE c.CampoId = @c AND c.SolicitacaoId = @s`);
      const campo = cr.recordset[0];
      if (!campo) return { sucesso: false, status: 200, mensagem: "Sugestão não encontrada." };
      const ficha = await lerFicha(rq, campo.MembroId, { travar: true });
      if (!ficha || !noEscopoDaPessoa(visao, ficha.congregacaoNome, ficha.extensaoNome)) return { sucesso: false, status: 200, mensagem: "Sugestão não encontrada." };
      if (Number(campo.MembroId) === Number(visao.membroId)) return { sucesso: false, status: 403, mensagem: "Você não pode decidir o seu próprio pedido — peça a outra pessoa da Secretaria." };
      if (campo.Status !== "PENDENTE") return { sucesso: false, status: 409, mensagem: "Esta sugestão já foi decidida." };
      if (!regras.podeAplicarSugestao(visao, ficha.congregacaoNome)) {
        return { sucesso: false, status: 403, mensagem: "A área acompanha as sugestões; quem aplica ou recusa é a secretaria da congregação ou a Secretaria Geral." };
      }
      const chave = campo.NomeCampo;
      const c = regras.ehCampo(chave) ? regras.CAMPOS[chave] : null;
      const rotulo = c ? c.rotulo.toLowerCase() : "campo";
      if (decisao === "REJEITADO") {
        await rq().input("c", sql.Int, campoId).input("por", sql.Int, visao.membroId).input("m", sql.NVarChar(300), motivoLimpo)
          .query(`UPDATE SolicitacoesEdicaoCampos SET Status = N'REJEITADO', DecididoPor = @por, DataDecisao = SYSUTCDATETIME(), MotivoDecisao = @m WHERE CampoId = @c AND Status = N'PENDENTE'`);
        const [de, sugerido] = regras.paraTrilha(chave, campo.ValorAnterior, campo.ValorProposto);
        await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: Number(campo.MembroId), acao: `Recusou a sugestão de ${rotulo}`.slice(0, 100),
          usuarioId: visao.membroId, dadosAntes: { [chave]: de }, dadosDepois: { [`${chave}Sugerido`]: sugerido, motivoRecusa: motivoLimpo } });
        await fecharSeDecidida(rq, solicitacaoId);
        return { sucesso: true, status: 200, mensagem: "Sugestão recusada.", aplicado: false };
      }
      if (!c || c.tipo === "endereco") return { sucesso: false, status: 422, mensagem: "Este campo não se aplica por aqui: recuse com o motivo." };
      const v = regras.validar(chave, campo.ValorProposto, hoje);
      const p = regras.podeSecretariaMudar(chave, { papel: regras.papelNaFicha(visao), ehProprio: false, valorAtual: ficha.valores[chave], valorNovo: v.ok ? v.valor : undefined,
        emProcessoDeCargo: ficha.emProcessoDeCargo, temExclusao: ficha.temExclusao });
      if (!p.pode) return { sucesso: false, status: 403, mensagem: p.motivo };
      if (!v.ok) return { sucesso: false, status: 200, mensagem: `${v.mensagem} Recuse a sugestão com o motivo.` };
      const anterior = c.tipo === "cpf" ? (campo.ValorAnterior ? String(campo.ValorAnterior).replace(/\D/g, "") || null : null) : regras.valorParaTexto(campo.ValorAnterior);
      if (!mesmo(ficha.valores[chave], anterior)) {
        return { sucesso: false, status: 409, mensagem: `${c.rotulo} mudou depois do pedido (agora: ${valorParaTela(chave, ficha.valores[chave]) || "vazio"}). Se a sugestão não vale mais, recuse com o motivo.` };
      }
      if (chave === "departamentoId" && v.valor != null) {
        const d = await rq().input("d", sql.Int, v.valor).query(`SELECT TOP 1 1 AS x FROM Departamentos WHERE DepartamentoId = @d`);
        if (!d.recordset.length) return { sucesso: false, status: 200, mensagem: "Departamento inválido: recuse com o motivo." };
      }
      // #124 — o nome completo, o e-mail, o celular ou o CPF que, nesse meio-tempo, já estão em outra ficha: não aplica. A conferência vai pelo pool (fora desta
      // transação, que se desfaz na recusa): o caso aberto para a Geral, quando a outra ficha está fora do alcance, fica. Só quando a chave muda (reconferência
      // de 09/12/2026, N-2): acertar o acento ou a caixa do próprio nome não é repetição, mesmo na ficha que já tinha homônimo de antes da 190.
      const mudaAChave = UNICOS.includes(chave) && !!v.valor && !dadosUnicos.mesmoValor(chave, v.valor, ficha.valores[chave]);
      if (mudaAChave) {
        const rep = await dadosUnicosDb.conferir(pool, visao, { [chave]: v.valor }, { excluirMembroId: Number(campo.MembroId), nomeInformado: ficha.valores.nome });
        if (rep.bloqueia) return { status: 200, ...dadosUnicosDb.respostaRepetido(rep.repetidos[0]), mensagem: `${rep.mensagem} Recuse a sugestão com o motivo.` };
      }
      // o nome (sem índice único) de novo, aqui dentro, com a faixa travada até o fim: outro pedido com o mesmo nome no mesmo instante espera e recusa
      if (chave === "nome" && mudaAChave && (await dadosUnicosDb.nomeEmOutraFicha(rq, v.valor, Number(campo.MembroId))) != null) {
        return { sucesso: false, status: 200, mensagem: `${dadosUnicos.CAMPOS.nome.este} já está em outra ficha. Recuse a sugestão com o motivo.`, campoRepetido: "nome" };
      }
      await rq().input("id", sql.Int, campo.MembroId).input("v", tipoSql(c), v.valor).query(`UPDATE MembroReferencia SET ${c.coluna} = @v WHERE MembroId = @id`);
      await rq().input("c", sql.Int, campoId).input("por", sql.Int, visao.membroId)
        .query(`UPDATE SolicitacoesEdicaoCampos SET Status = N'APROVADO', DecididoPor = @por, DataDecisao = SYSUTCDATETIME() WHERE CampoId = @c AND Status = N'PENDENTE'`);
      await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: Number(campo.MembroId), acao: `Aplicou a sugestão de ${rotulo}`.slice(0, 100), usuarioId: visao.membroId,
        dadosAntes: { [chave]: regras.mascarar(chave, ficha.valores[chave]) }, dadosDepois: { [chave]: regras.mascarar(chave, v.valor) } });
      await fecharSeDecidida(rq, solicitacaoId);
      return { sucesso: true, status: 200, mensagem: "Sugestão aplicada.", aplicado: true };
    });
  } catch (e) {
    if (violouCpfUnico(e)) return { sucesso: false, status: 200, mensagem: `${MSG_CPF_REPETIDO} Recuse a sugestão com o motivo.` };
    const campoRep = dadosUnicos.campoRepetidoDoErro(e);   // #124: gravado em outra ficha no mesmo instante
    if (campoRep) return { sucesso: false, status: 200, mensagem: `${dadosUnicos.CAMPOS[campoRep].este} já está em outra ficha. Recuse a sugestão com o motivo.`, campoRepetido: campoRep };
    throw e;
  }
}

// Fecha o pedido quando nenhum campo dele está mais pendente (dentro da transação de quem decidiu o último). O CPF de um pedido decidido não fica inteiro guardado
// no pedido (minimização: depois da decisão ele só serve de registro, e a ficha é o lugar do número).
// As duas consultas vão pelo índice da solicitação (IX_SolicitacoesEdicaoCampos_Solicitacao, migração 178): cada decisão só toca as linhas do próprio
// pedido. Sem a dica, a tabela pequena era varrida pela chave primária e o pedido esbarrava na linha do campo que OUTRA decisão segura (UPDLOCK) desde o
// começo — duas decisões ao mesmo tempo davam impasse (achado na corrida da sugestão do e2e-108, reconferência de 09/12/2026). O SQL Server não aceita
// FORCESEEK no alvo de um UPDATE nem a dica de índice fora do FROM: no UPDATE, INDEX no FROM com apelido; na leitura do NOT EXISTS, FORCESEEK.
async function fecharSeDecidida(rq, solicitacaoId) {
  await rq().input("s", sql.Int, solicitacaoId).query(`
    UPDATE c
    SET ValorAnterior = CASE WHEN c.ValorAnterior IS NULL OR LEN(c.ValorAnterior) <> 11 THEN c.ValorAnterior ELSE N'***.' + SUBSTRING(c.ValorAnterior, 4, 3) + N'.' + SUBSTRING(c.ValorAnterior, 7, 3) + N'-**' END,
        ValorProposto = CASE WHEN LEN(c.ValorProposto) <> 11 THEN c.ValorProposto ELSE N'***.' + SUBSTRING(c.ValorProposto, 4, 3) + N'.' + SUBSTRING(c.ValorProposto, 7, 3) + N'-**' END
    FROM SolicitacoesEdicaoCampos c WITH (INDEX(IX_SolicitacoesEdicaoCampos_Solicitacao))
    WHERE c.SolicitacaoId = @s AND c.NomeCampo = N'cpf' AND c.Status <> N'PENDENTE'`);
  await rq().input("s", sql.Int, solicitacaoId).query(`
    UPDATE SolicitacoesEdicaoPessoa SET Status = N'CONCLUIDA'
    WHERE SolicitacaoId = @s AND Status = N'PENDENTE' AND NOT EXISTS (SELECT 1 FROM SolicitacoesEdicaoCampos WITH (FORCESEEK) WHERE SolicitacaoId = @s AND Status = N'PENDENTE')`);
}

module.exports = { lerFicha, camposParaSecretaria, gravarCampoSecretaria, gravarDoMembro, regrasDoMembro, sugerir, minhasSugestoes, lerAlteracoes, mudancasDaLinha,
  listarSugestoes, decidirCampo, valorParaTela, violouCpfUnico, MSG_CPF_REPETIDO };
