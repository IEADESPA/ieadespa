// shared/saidaRol.js (FASE 10, Membros, missão B, fatia 1: o membro sai, 02/12/2026) — a função ÚNICA da saída do rol com a carta nova (rodadas 29 e 31).
// A regra dele (23/11/2026): o próprio membro sai pelo aplicativo, na hora, com a carta de mudança em PDF, seja qual for o cargo; ninguém confirma; os cargos
// ficam vagos sozinhos; os filhos menores saem com quem pediu, cada um com a sua carta. O apagamento é aos poucos: 30 dias depois (a carta vence) e 1 ano
// depois (o resto); por isso esta saída NÃO usa a minimização de uma vez (shared/minimizacaoLgpd.js::minimizarNaTransacao): os contatos ficam até lá.
//
// lerPrevia: o que a tela "Para onde e quem vai" e "Conferir e confirmar" mostram (os filhos, o cônjuge, o histórico, o que fica vago). Só leitura.
// sairDoRol: a saída de quem pediu e dos filhos escolhidos, numa transação curta (shared/transacaoCurta.js), nesta ordem, para cada pessoa:
//   a trava da escada (escada_<matrícula>, em ordem de matrícula, a mesma das cerimônias e do desligamento pela ficha) → a ficha com UPDLOCK/HOLDLOCK →
//   a fotografia da carta ANTES da vacância (saidaRolDb.lerFontesDaCarta e lerAssinaturasDaCarta; saidaMembro.montarConteudoDaCarta) → o protocolo e o
//   código curto → a linha na SaidasDoRol → a situação do cargo (o último que administra os acessos é só avisado, nunca barrado) → a carta antiga de
//   mudança cancelada (o "processar" antigo nunca a pega, D2) → o pedido de abandono aberto, arquivado → a vacância (vacancia.encerrarVinculos: o cargo, a função, as sessões) → DESLIGADO com a
//   data e a causa → a credencial recolhida → a licença por candidatura fechada → a trilha.
// Nada de e-mail nem aviso aqui dentro (regra 7 do Banco, api/CLAUDE.md): quem chama avisa depois do commit, com o que esta função devolve.
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { gerarProtocolo } = require("./protocolo");
const vacancia = require("./vacancia");
const travaPermissoes = require("./travaPermissoes");
const licencaCandidatura = require("./licencaCandidatura");
const credencialDb = require("./credencialDb");
const saidaMembro = require("./saidaMembro");
const saidaRolDb = require("./saidaRolDb");
const { ROTULO_CARGO } = require("./escada");
const { arquivarPelaSaida } = require("./abandonoDb");

const MOTIVO = "CARTA_MUDANCA";
const SAIU_DO_ROL = ["DESLIGADO", "FALECIDO"];
const TENTATIVAS_CODIGO = 5;

// As recusas, num lugar só. A mesma frase para o "filho" que não está na lista, seja qual for o caso (não é filho, já tem 18, já saiu, não existe):
// a resposta não diz quem é quem.
const MENSAGENS = Object.freeze({
  OCUPADA: "Outra alteração desta pessoa está em andamento. Tente de novo em instantes.",
  JA_SAIU: "Você já saiu do rol de membros. As suas cartas estão em “Minhas cartas”.",
  JA_SAIU_OUTRA: "Esta pessoa já saiu do rol de membros. A carta dela está na lista das saídas.",
  MUDOU: "A ficha desta pessoa mudou de congregação enquanto você olhava. Abra de novo.",
  FILHO: "Escolha só os filhos da lista: os que têm menos de 18 anos e ainda estão no rol.",
  NAO_ENCONTRADA: "Não foi possível fazer a saída agora. Procure a secretaria da sua congregação."
});

// ---------- o que é puro (testado em shared/__tests__/saidaRol.test.js) ----------
/** "a sua", "a filha", "o filho" (a carta na lista "As 3 cartas"); sem o sexo na ficha, as duas formas */
function papelDaCarta({ titular, sexo }) {
  if (titular) return "a sua";
  return sexo === "F" ? "a filha" : sexo === "M" ? "o filho" : "o(a) filho(a)";
}
/** a situação curta da lista das cartas: "membro em comunhão", "congregada", "em observação", "cadastro em atualização" */
function rotuloDaSituacao(situacao, sexo) {
  const codigo = situacao && situacao.codigo;
  if (codigo === "COMUNHAO") return "membro em comunhão";
  if (codigo === "PAZ") return sexo === "F" ? "congregada" : sexo === "M" ? "congregado" : "congregado(a)";
  if (codigo === "OBSERVACAO") return "em observação";
  if (codigo === "ARROLAMENTO") return "cadastro em atualização";
  return "";
}
/** o e-mail como a tela mostra ("c••••••@gmail.com"): a primeira letra, até 6 pontos e o domínio; null sem e-mail */
function mascararEmail(email) {
  const m = /^([^@\s])([^@\s]*)(@[^@\s]+)$/.exec(String(email || "").trim());
  return m ? `${m[1]}${"•".repeat(Math.max(1, Math.min(m[2].length, 6)))}${m[3]}` : null;
}
/** a lista de filhos pedida: inteiros positivos, sem repetir; null se veio lixo (a rota recusa igual ao filho de fora da lista) */
function filhosPedidos(lista) {
  if (lista === undefined || lista === null) return [];
  if (!Array.isArray(lista) || lista.length > 20) return null;
  const ids = lista.map((x) => (typeof x === "number" || typeof x === "string") && /^[1-9]\d{0,9}$/.test(String(x)) ? Number(x) : NaN);
  if (ids.some((n) => !Number.isSafeInteger(n) || n > 2147483647)) return null;
  return new Set(ids).size === ids.length ? ids : null;
}

// ---------- a leitura ----------
// a ficha de quem sai, a credencial válida e a saída aberta, num pedido só (com a trava, dentro da transação: `travar`)
async function lerFicha(executor, membroId, { travar = false } = {}) {
  const dica = travar ? "WITH (UPDLOCK, HOLDLOCK)" : "";
  const r = await executor.request().input("id", sql.Int, membroId)
    .query(`SELECT m.MembroId, m.Nome, m.Sexo, m.Status, m.CongregacaoId, m.CargoMinisterial, m.Email,
                   (SELECT d.Nome FROM Departamentos d WHERE d.DepartamentoId = m.DepartamentoId) AS Departamento
            FROM MembroReferencia m ${dica} WHERE m.MembroId = @id;
            SELECT COUNT(*) AS N FROM CredenciaisEclesiasticas WHERE MembroId = @id AND Situacao = N'VALIDA';
            SELECT COUNT(*) AS N FROM SaidasDoRol WHERE MembroId = @id AND VoltouEm IS NULL`);
  const rs = r.recordsets || [];
  const f = (rs[0] || [])[0];
  if (!f) return null;
  return { membroId: f.MembroId, nome: f.Nome, sexo: f.Sexo || null, status: f.Status, congregacaoId: f.CongregacaoId, cargoMinisterial: f.CargoMinisterial || null,
    email: f.Email || null, departamento: f.Departamento || null, credencial: Number(((rs[1] || [])[0] || {}).N) > 0, saidaAberta: Number(((rs[2] || [])[0] || {}).N) > 0 };
}
const jaSaiu = (ficha) => SAIU_DO_ROL.includes(ficha.status) || ficha.saidaAberta;
const rotuloDaFuncao = (cargo) => (cargo && cargo !== "MEMBRO" ? ROTULO_CARGO[cargo] || cargo : null);

/**
 * A prévia da saída (só leitura). Devolve { ok: true, pessoa, filhos, conjuge, situacao, historico, curto, vagos, funcao, credencial, emailMascarado, dia,
 * ultimoDia } ou { ok: false, motivo, mensagem }. `veDisciplina: false` (a secretaria sem essa permissão sobre a pessoa): a situação da ficha, igual com e sem
 * processo; a da carta sai na carta. As recusas: (JA_SAIU, NAO_ENCONTRADA ou a situação que a carta não conhece).
 */
async function lerPrevia(pool, membroId, dia, { pelaSecretaria = false, veDisciplina = true } = {}) {
  const ficha = await lerFicha(pool, membroId);
  if (!ficha) return { ok: false, motivo: "NAO_ENCONTRADA", mensagem: MENSAGENS.NAO_ENCONTRADA };
  if (jaSaiu(ficha)) return { ok: false, motivo: "JA_SAIU", mensagem: pelaSecretaria ? MENSAGENS.JA_SAIU_OUTRA : MENSAGENS.JA_SAIU };
  const fontes = await saidaRolDb.lerFontesDaCarta(pool, sql, membroId, dia);
  if (!veDisciplina) fontes.disciplina = null;
  const conteudo = saidaMembro.montarConteudoDaCarta(fontes, { dia, destino: saidaMembro.CIDADE_PADRAO, protocolo: null, codigo: "", pedido: null, junto: null });
  if (conteudo.pendente) return { ok: false, motivo: conteudo.pendente, mensagem: saidaMembro.MENSAGENS_PENDENTES[conteudo.pendente] };
  const familia = await saidaRolDb.lerFamiliaDaSaida(pool, sql, membroId, dia);
  return {
    ok: true,
    pessoa: { membroId: ficha.membroId, nome: ficha.nome, sexo: ficha.sexo, congregacaoId: ficha.congregacaoId, congregacao: fontes.membro.congregacao, area: fontes.membro.area,
      departamento: ficha.departamento,
      idade: saidaMembro.idadeNoDia(fontes.membro.nascimento, dia) },
    situacao: { ...conteudo.situacao, rotulo: rotuloDaSituacao(conteudo.situacao, ficha.sexo) },
    filhos: familia.filhos.map((f) => ({ membroId: f.membroId, nome: f.nome, sexo: f.sexo, idade: saidaMembro.idadeNoDia(f.nascimento, dia),
      situacao: f.situacaoMembro === "CONGREGADO" || f.situacaoMembro === "NOVO_CONVERTIDO" ? rotuloDaSituacao({ codigo: "PAZ" }, f.sexo) : null })),
    conjuge: familia.conjuge,
    historico: conteudo.historico, curto: conteudo.curto,
    vagos: (fontes.cargos || []).filter((c) => c.ativo).map((c) => c.nome),
    funcao: rotuloDaFuncao(ficha.cargoMinisterial),
    credencial: ficha.credencial,
    emailMascarado: mascararEmail(ficha.email),
    dia, ultimoDia: saidaMembro.ultimoDiaDaCarta(dia)
  };
}

// ---------- a saída ----------
// um código curto que ainda não existe (32^6: a colisão é rara; a conferência é dentro da transação, e o índice único segura o resto)
async function codigoLivre(rq) {
  for (let i = 0; i < TENTATIVAS_CODIGO; i++) {
    const codigo = saidaMembro.gerarCodigoCurto();
    const r = await rq().input("cod", sql.Char(6), codigo).query(`SELECT COUNT(*) AS N FROM SaidasDoRol WITH (UPDLOCK, HOLDLOCK) WHERE CodigoCurto = @cod`);
    if (Number(((r.recordset || [])[0] || {}).N) === 0) return codigo;
  }
  throw new Error("saidaRol: não achei um código curto livre");
}

/**
 * A saída do rol. `membroId`: quem pede por si (o titular da sessão). `filhos`: as matrículas dos filhos que saem junto (só os da lista da prévia, conferidos
 * aqui dentro). `destino`: o texto da cidade (em branco, Parauapebas - PA). `dia`: o dia de Brasília. `via`: a entrada da sessão (para a trilha).
 * `secretaria` (fatia 3, r31-pedido): quando a secretaria pede por quem não usa o aplicativo, { membroId, nome, onde, congregacaoId }: quem pediu, de onde
 * ("secretaria de Vila Nova") e a congregação da ficha que ela viu. A saída é a mesma; muda o registro de quem pediu, na linha, na carta e na trilha.
 * Devolve { ok: true, saidas: [{ saidaId, membroId, nome, papel, situacao, protocolo, codigo }], ultimoAdministrador, titular: { nome, email } } ou
 * { ok: false, motivo, mensagem } (DESTINO, FILHO, OCUPADA, JA_SAIU, NAO_ENCONTRADA, ou a situação que a carta não conhece). Na recusa, nada muda.
 */
async function sairDoRol(pool, { membroId, filhos = [], destino = null, dia, via = null, secretaria = null }) {
  const alvo = saidaMembro.destinoDaCarta(destino);
  if (!alvo.ok) return { ok: false, motivo: "DESTINO", mensagem: alvo.mensagem };
  const quemPediu = Number(secretaria ? secretaria.membroId : membroId);
  const pedidos = filhosPedidos(filhos);
  if (!pedidos || pedidos.includes(Number(membroId))) return { ok: false, motivo: "FILHO", mensagem: MENSAGENS.FILHO };

  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const recusar = async (motivo, mensagem) => { await desistir(); return { ok: false, motivo, mensagem: mensagem || MENSAGENS[motivo] }; };
    // as travas da escada em ordem de matrícula (duas saídas com o mesmo filho, ou a cerimônia de um deles, entram em fila sem impasse)
    for (const id of [Number(membroId), ...pedidos].sort((a, b) => a - b)) {
      if (!(await obterTrava(rq, `escada_${id}`))) return recusar("OCUPADA");
    }
    const titular = await lerFicha(executor, membroId, { travar: true });
    if (!titular) return recusar("NAO_ENCONTRADA");
    if (jaSaiu(titular)) return recusar("JA_SAIU", secretaria && MENSAGENS.JA_SAIU_OUTRA);
    if (secretaria && titular.congregacaoId !== secretaria.congregacaoId) return recusar("MUDOU");
    // os filhos conferidos aqui, depois das travas: só os da lista (a mesma consulta da prévia)
    const familia = await saidaRolDb.lerFamiliaDaSaida(executor, sql, membroId, dia);
    const daLista = new Map(familia.filhos.map((f) => [f.membroId, f]));
    if (pedidos.some((id) => !daLista.has(id))) return recusar("FILHO");
    const filhosQueSaem = familia.filhos.filter((f) => pedidos.includes(f.membroId));   // do mais velho ao mais novo
    const fichasFilhos = [];
    for (const f of filhosQueSaem) {
      const ficha = await lerFicha(executor, f.membroId, { travar: true });
      if (!ficha || jaSaiu(ficha)) return recusar("FILHO");
      fichasFilhos.push(ficha);
    }

    // as fotografias, todas ANTES de qualquer gravação (a recusa de uma desfaz sem nada escrito)
    const pessoas = [{ ficha: titular, titular: true }, ...fichasFilhos.map((ficha) => ({ ficha, titular: false }))];
    for (const p of pessoas) {
      p.fontes = await saidaRolDb.lerFontesDaCarta(executor, sql, p.ficha.membroId, dia);
      p.assinaturas = await saidaRolDb.lerAssinaturasDaCarta(executor, sql, { congregacaoId: p.ficha.congregacaoId, membroId: p.ficha.membroId,
        pedidoPorSecretariaId: secretaria ? secretaria.membroId : null, dia });
      const previo = saidaMembro.situacaoDaCarta({ situacaoMembro: p.fontes.membro.situacaoMembro, disciplina: p.fontes.disciplina,
        semComunhaoDesde: p.fontes.membro.semComunhaoDesde });
      if (previo.pendente) return recusar(previo.pendente, saidaMembro.MENSAGENS_PENDENTES[previo.pendente]);
    }

    const saidas = [];
    let ultimoAdministrador = false;
    for (const p of pessoas) {
      const id = p.ficha.membroId;
      const protocolo = await gerarProtocolo(executor, "CARTA");
      const codigo = await codigoLivre(rq);
      // quem vai junto, com a matrícula (a carta impressa: "Acompanham o portador os filhos menores Beatriz Moreira (nº 30.641)..." e "Acompanha o pai, ...")
      const junto = p.titular
        ? (filhosQueSaem.length ? { filhos: filhosQueSaem.map((f) => ({ nome: f.nome, matricula: f.membroId, sexo: f.sexo })) } : null)
        : { com: { nome: titular.nome, matricula: titular.membroId, sexo: titular.sexo } };
      const pedido = !p.titular ? { como: "RESPONSAVEL", por: titular.nome, ...(secretaria ? { onde: secretaria.onde } : {}) }
        : secretaria ? { como: "SECRETARIA", por: secretaria.nome, onde: secretaria.onde } : { como: "PROPRIO" };
      const conteudo = saidaMembro.montarConteudoDaCarta(p.fontes, { dia, destino: alvo.destino, protocolo, codigo, pedido, junto, assinaturas: p.assinaturas });
      if (conteudo.pendente) return recusar(conteudo.pendente, saidaMembro.MENSAGENS_PENDENTES[conteudo.pendente]);
      const sal = saidaMembro.gerarSal();
      const inserida = await rq()
        .input("m", sql.Int, id).input("c", sql.Int, p.ficha.congregacaoId == null ? null : Number(p.ficha.congregacaoId)).input("dia", sql.Date, dia)
        .input("como", sql.NVarChar(12), pedido.como).input("por", sql.Int, p.titular ? quemPediu : Number(membroId))
        .input("junto", sql.Int, p.titular ? null : saidas[0].saidaId).input("destino", sql.NVarChar(80), alvo.destino)
        .input("prot", sql.NVarChar(30), protocolo).input("cod", sql.Char(6), codigo).input("sal", sql.Char(32), sal)
        .input("imp", sql.Char(64), saidaMembro.impressaoDigital(conteudo, sal)).input("cont", sql.NVarChar(sql.MAX), JSON.stringify(conteudo))
        .query(`INSERT INTO SaidasDoRol (MembroId, CongregacaoId, DiaSaida, PedidoComo, PedidoPorMembroId, JuntoComSaidaId, DestinoCidade, Protocolo, CodigoCurto,
                  Sal, ImpressaoDigital, Conteudo)
                OUTPUT INSERTED.SaidaId VALUES (@m, @c, @dia, @como, @por, @junto, @destino, @prot, @cod, @sal, @imp, @cont)`);
      const saidaId = inserida.recordset[0].SaidaId;

      // o último que administra os acessos sai do mesmo jeito quando é ele quem pede (a saída é dele); a secretaria não o tira. Lido antes da vacância, com o
      // cargo ainda vigente
      if (secretaria) {
        const barra = await travaPermissoes.conferirUltimoNaTransacao(rq, sql, id, dia);
        if (barra) return recusar(barra, barra === "ULTIMO" ? travaPermissoes.MENSAGEM_ULTIMO : MENSAGENS.OCUPADA);
      }
      const ultimo = !secretaria && travaPermissoes.ficariaSemAdministrador(await travaPermissoes.situacaoDoCargo(executor, sql, id, dia));
      if (ultimo) ultimoAdministrador = true;
      await rq().input("m", sql.Int, id)
        .query(`UPDATE CartasTransito SET Status = N'CANCELADA' WHERE MembroId = @m AND Tipo = N'MUDANCA' AND Status IN (N'SOLICITADA', N'CONFIRMADA', N'EMITIDA')`);
      await arquivarPelaSaida(rq, { membroId: id, dia, por: p.titular && !secretaria ? null : quemPediu, motivo: "CARTA" });
      await vacancia.encerrarVinculos(executor, sql, id, MOTIVO, quemPediu);
      const upd = await rq().input("m", sql.Int, id).input("dia", sql.Date, dia).input("motivo", sql.NVarChar(200), MOTIVO)
        .query(`UPDATE MembroReferencia SET Status = N'DESLIGADO', SituacaoMembro = N'SEM_COMUNHAO', DataSaida = @dia, MotivoSaida = @motivo
                OUTPUT DELETED.Status AS StatusAnterior
                WHERE MembroId = @m AND Status NOT IN (N'DESLIGADO', N'FALECIDO')`);
      if (!(upd.recordset || []).length) return recusar(p.titular ? "JA_SAIU" : "FILHO");
      await credencialDb.cancelarNoDesligamento(executor, id, "Carta de mudança", quemPediu, transacao);
      const licenca = await licencaCandidatura.encerrarLicencaAberta(executor, sql, id, "Encerrada pela carta de mudança.", dia);
      await registrarAuditoriaNaTransacao(transacao, {
        tabela: "SaidasDoRol", registroId: saidaId, acao: !p.titular ? "Saiu do rol junto com o pai ou a mãe"
          : secretaria ? "Saiu do rol com a carta de mudança, pedida pela secretaria" : "Saiu do rol com a carta de mudança",
        usuarioId: quemPediu,
        dadosDepois: { membroId: id, protocolo, pedidoComo: pedido.como, via, destino: alvo.destino, ...(p.titular ? {} : { juntoCom: saidas[0].saidaId }),
          ...(p.titular && filhosQueSaem.length ? { filhos: filhosQueSaem.map((f) => f.membroId) } : {}), ...(ultimo ? { ultimoAdministrador: true } : {}),
          ...(licenca ? { licencaEncerrada: true } : {}) }
      });
      saidas.push({ saidaId, membroId: id, nome: p.ficha.nome, papel: papelDaCarta({ titular: p.titular, sexo: p.ficha.sexo }),
        situacao: rotuloDaSituacao(conteudo.situacao, p.ficha.sexo), protocolo, codigo: saidaMembro.formatarCodigoCurto(codigo) });
    }
    return { ok: true, saidas, ultimoAdministrador, titular: { nome: titular.nome, email: titular.email } };
  });
}

module.exports = { MENSAGENS, lerPrevia, sairDoRol, papelDaCarta, rotuloDaSituacao, mascararEmail, filhosPedidos };
