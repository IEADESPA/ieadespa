// shared/estruturaTermoDb.js — as consultas do termo de posse (FASE 10, módulo 3, F4). As regras puras em shared/estruturaTermo.js; a senha em
// shared/credencialPessoa.js; as rotas em api/EstruturaTermos e api/ConferirTermo (a página pública do QR).
//
// QUEM VÊ O QUÊ (r34-posse, com a resposta dele de 03/12):
//  - a pessoa: os termos dela (o texto inteiro, com o CPF dela) e o aceite com a senha;
//  - a secretaria (local, área ou Geral, pela permissão "estrutura"): a lista dos termos do alcance dela, a situação e o QR de cada um, e o aceite no
//    balcão (a pessoa digita a senha dela); o PDF, só de quem ela mesma pôs no cargo;
//  - o Presidente e o Secretário Geral (pelo cargo da Geral, confirmado e valendo): todos os termos, para assinar em lote, e o PDF de todos;
//  - qualquer um com o QR: a página pública, sem CPF nem endereço.
// O termo fora do alcance responde igual ao que não existe (404). Nada de consulta dentro de laço (api/CLAUDE.md, regra 1): cada lista é uma consulta.
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const { diaBrasiliaSql, relogioBrasiliaSql } = require("./dataBrasilia");
const auth = require("./auth");
const regras = require("./estruturaTermo");
const est = require("./estrutura");
const { lugaresDoNivel, papeisDaGeral } = require("./estruturaDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const acessoPeloCargo = require("./acessoPeloCargo");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("./auditoria");
const { gerarMatriz, matrizParaSvg } = require("./certificadoQr");
const { mascararCpf } = require("./fichaMembro");
const { porNumero } = require("./ordemCongregacoes");

const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const quandoIso = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
const dataBr = (v) => { const s = iso(v); return s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : ""; };
const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const NAO_ACHOU = () => recusa(404, "Termo não encontrado.");
const anoDe = (hoje) => Number(String(hoje).slice(0, 4));

// ---------- a leitura de um termo (a mesma junção para todas as telas) ----------
const SELECT_TERMO = `
  SELECT t.TermoId, t.Ano, t.Protocolo, t.Codigo, t.CriadoEm, t.AceitoEm, t.AceitoComo, t.AceitoAparelho, t.AtendidoOnde, t.Texto, t.Resumo,
         t.PresidenteEm, t.PresidenteAparelho, t.SecretarioEm, t.SecretarioAparelho,
         em.MandatoId, em.MembroId AS PessoaId, em.Posicao, em.EscopoTipo, em.EscopoId, em.Inicio, em.Fim, em.EncerradoEm, em.PostoPor, em.PostoEm,
         ec.Nome AS CargoNome, ec.Nivel AS CargoNivel, ec.Posicoes, ec.TermoModelo, tm.Nome AS ModeloNome, ${diaBrasiliaSql("tm.CriadoEm")} AS ModeloCriadoEm,
         p.Nome AS PessoaNome, p.CargoMinisterial AS PessoaTitulo,
         pp.Nome AS PostoPorNome, pp.CargoMinisterial AS PostoPorTitulo,
         pr.Nome AS PresidenteNome, pr.CargoMinisterial AS PresidenteTitulo,
         sg.Nome AS SecretarioNome, sg.CargoMinisterial AS SecretarioTitulo,
         at.Nome AS AtendidoPorNome, at.CargoMinisterial AS AtendidoPorTitulo,
         c.CongregacaoId AS CongId, c.Nome AS CongNome, c.Numero AS CongNumero, a.AreaId, a.Nome AS AreaNome
  FROM EstruturaTermos t
  JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
  JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
  LEFT JOIN EstruturaTermoModelos tm ON tm.Chave = ec.TermoModelo
  JOIN MembroReferencia p ON p.MembroId = em.MembroId
  LEFT JOIN MembroReferencia pp ON pp.MembroId = em.PostoPor
  LEFT JOIN MembroReferencia pr ON pr.MembroId = t.PresidenteId
  LEFT JOIN MembroReferencia sg ON sg.MembroId = t.SecretarioId
  LEFT JOIN MembroReferencia at ON at.MembroId = t.AtendidoPor
  LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
  LEFT JOIN Areas a ON a.AreaId = CASE WHEN em.EscopoTipo = N'AREA' THEN em.EscopoId ELSE c.AreaId END`;

const comTitulo = (nome, titulo) => (nome ? est.nomeComTitulo(nome, titulo) : "");
function mapear(x) {
  const cargo = { nome: x.CargoNome, nivel: x.CargoNivel, posicoes: Number(x.Posicoes) };
  const lugar = x.EscopoTipo === "CONGREGACAO" ? { tipo: "CONGREGACAO", id: x.CongId, nome: x.CongNome } : { tipo: "AREA", id: x.AreaId, nome: x.AreaNome };
  const rotulo = est.rotuloDoCargo(cargo, Number(x.Posicao));
  return {
    termoId: x.TermoId, ano: Number(x.Ano), protocolo: x.Protocolo, codigo: x.Codigo,
    aceitoEm: quandoIso(x.AceitoEm), aceitoComo: x.AceitoComo || null, aceitoAparelho: x.AceitoAparelho || null, atendidoOnde: x.AtendidoOnde || null,
    atendidoPorNome: comTitulo(x.AtendidoPorNome, x.AtendidoPorTitulo), texto: x.Texto || null, resumo: x.Resumo || null,
    presidenteEm: quandoIso(x.PresidenteEm), presidenteAparelho: x.PresidenteAparelho || null, presidenteNome: comTitulo(x.PresidenteNome, x.PresidenteTitulo),
    secretarioEm: quandoIso(x.SecretarioEm), secretarioAparelho: x.SecretarioAparelho || null, secretarioNome: comTitulo(x.SecretarioNome, x.SecretarioTitulo),
    mandatoId: x.MandatoId, pessoaId: x.PessoaId, posicao: Number(x.Posicao), inicio: iso(x.Inicio), fim: iso(x.Fim), encerradoEm: iso(x.EncerradoEm),
    postoPor: x.PostoPor ?? null, postoEm: quandoIso(x.PostoEm), postoPorNome: comTitulo(x.PostoPorNome, x.PostoPorTitulo),
    cargo, modeloChave: x.TermoModelo, modeloNome: x.ModeloNome || null, modeloCriadoEm: x.ModeloCriadoEm || null, lugar, rotulo: rotulo.charAt(0).toLowerCase() + rotulo.slice(1),
    pessoaNome: comTitulo(x.PessoaNome, x.PessoaTitulo), pessoaNomeSimples: x.PessoaNome || "",
    congNumero: x.CongNumero === null || x.CongNumero === undefined ? null : Number(x.CongNumero), areaId: x.AreaId || null, areaNome: x.AreaNome || null
  };
}
// "Vila Nova (7)" | "Área 2"
const onde = (t) => (t.lugar.tipo === "CONGREGACAO" ? `${t.lugar.nome}${t.congNumero ? ` (${t.congNumero})` : ""}` : t.lugar.nome || "");
// "1º secretário de Vila Nova (nº 7), Área 2" | "secretário da área da Área 2"
// na área, a função com o lugar: "secretário da Área 2", "pastor da Área 2" (o "da área" do nome do cargo sai, como no termo)
const cargoDaArea = (t) => `${regras.funcaoNoTermo(t.cargo, t.posicao).toLowerCase()} ${regras.lugarNoTermo(t.lugar)}`;
const numeroEArea = (t) => `${t.congNumero ? ` (nº ${t.congNumero})` : ""}${t.areaNome ? `, ${t.areaNome}` : ""}`;
const cargoCompleto = (t) => (t.lugar.tipo === "CONGREGACAO" ? `${t.rotulo} de ${t.lugar.nome}${numeroEArea(t)}` : cargoDaArea(t));
// a página do QR: "1º secretário da Congregação Vila Nova (nº 7), Área 2"
const cargoNoQr = (t) => (t.lugar.tipo === "CONGREGACAO" ? `${t.rotulo} da Congregação ${t.lugar.nome}${numeroEArea(t)}` : cargoDaArea(t));
// "05/01, 18h20" (a lista do lote)
const quandoCurto = (v) => { const q = regras.quando(v); return q ? `${q.slice(0, 5)}, ${q.split("às ")[1]}` : ""; };
const mandatoTexto = (t) => `${dataBr(t.inicio)} a ${dataBr(t.fim)}`;
// o termo vale enquanto o mandato vale: encerrado (troca, disciplina, erro...) ou vencido, não se aceita nem se assina mais
const mandatoAberto = (t, hoje) => !t.encerradoEm && t.fim >= hoje;

async function lerTermo(pool, termoId) {
  const r = await pool.request().input("id", sql.Int, termoId).query(`${SELECT_TERMO} WHERE t.TermoId = @id`);
  return r.recordset[0] ? mapear(r.recordset[0]) : null;
}

// Os cargos da Geral que assinam (o mandato vigente de Presidente e de Secretário Geral): shared/estruturaDb.js (o painel também usa).

// O termo está no alcance da secretaria (a visão da permissão "estrutura")? Os lugares vêm do mesmo recorte do painel.
async function noAlcance(pool, visao, t) {
  const { congs, areas, nivel } = await lugaresDoNivel(pool, visao);
  if (nivel === "geral") return { ok: true, nivel, congs, areas };
  const ok = t.lugar.tipo === "CONGREGACAO" ? congs.some((c) => c.id === t.lugar.id) : areas.some((a) => a.id === t.lugar.id);
  return { ok, nivel, congs, areas };
}

// ---------- o texto do termo para a pessoa (o pendente, montado agora; o aceito, o guardado) ----------
async function dadosDaPessoa(pool, membroId) {
  return (await pool.request().input("m", sql.Int, membroId).query(`SELECT m.Cpf, m.Endereco FROM MembroReferencia m WHERE m.MembroId = @m`)).recordset[0] || {};
}
async function lerModelo(pool, chave) {
  return (await pool.request().input("c", sql.NVarChar(20), chave).query(`SELECT Chave, Nome, Texto, Regimento FROM EstruturaTermoModelos WHERE Chave = @c`)).recordset[0] || null;
}
// `cpf` já como deve sair (inteiro ou mascarado). `data`: a data da assinatura (a do Art. 117).
function montarX(t, modelo, pessoa, cpf, data) {
  return { modelo: { chave: modelo.Chave, texto: modelo.Texto }, nome: t.pessoaNomeSimples, cpf,
    endereco: pessoa.Endereco || null, cargo: t.cargo, posicao: t.posicao, lugar: t.lugar, inicio: t.inicio, fim: t.fim, data };
}
// As partes para a tela e para o PDF. O aceito: o texto guardado, com o CPF do jeito que cpfNoTermo manda para quem abre. O texto se guarda com o CPF
// mascarado (o portão de 15/12, I-5): quem tem direito ao inteiro (a pessoa e a Geral que assina) recebe o inteiro, montado agora do cadastro; o texto
// aceito antes disso (com o inteiro, só na homologação) continua saindo mascarado para os outros. O pendente: o modelo de hoje.
async function partesDoTermo(pool, t, eu, hoje) {
  const pessoa = await dadosDaPessoa(pool, t.pessoaId);
  const cpf = regras.cpfNoTermo(pessoa.Cpf, t, eu);
  if (t.texto) {
    const cpfInteiro = regras.cpfNoTermo(pessoa.Cpf, t, { membroId: t.pessoaId });
    const cpfMascarado = regras.cpfNoTermo(pessoa.Cpf, t, {});
    const texto = t.texto.split(cpfInteiro).join(cpf).split(cpfMascarado).join(cpf);
    const p = regras.partesDoTexto(texto);
    if (p) return p;
  }
  const modelo = await lerModelo(pool, t.modeloChave);
  const x = montarX(t, modelo, pessoa, cpf, hoje);
  return { titulo: regras.tituloDoTermo(x), parte1: regras.parte1(x), parte2: regras.parte2(x), parte3: regras.parte3(x), frase: regras.FRASE };
}

// O resumo de um termo para a tela (sem o texto): os fatos, as quatro assinaturas, o que falta.
function resumoDoTermo(t) {
  return {
    termoId: t.termoId, ano: t.ano, protocolo: t.protocolo, codigo: t.codigo, rotulo: t.rotulo, onde: onde(t), cargo: cargoCompleto(t),
    funcao: regras.funcaoNoTermo(t.cargo, t.posicao), dirigente: t.modeloChave === "DIRIGENTE",
    mandato: mandatoTexto(t), inicio: t.inicio, fim: t.fim, pessoa: t.pessoaNome, postoPor: t.postoPorNome || null, postoEm: regras.quando(t.postoEm),
    aceito: !!t.aceitoEm, aceitoEm: regras.quando(t.aceitoEm), aparelho: t.aceitoAparelho, feitas: regras.feitas(t), falta: regras.falta(t),
    assinaturas: regras.assinaturas(t), resumoCurto: t.resumo ? regras.resumoCurto(t.resumo) : null
  };
}

// ---------- a pessoa: os meus termos e o aceite (r34-posse "pessoa", r35-assinar adaptada à senha) ----------
async function meusTermos(pool, membroId, hoje) {
  const r = await pool.request().input("m", sql.Int, membroId).input("hoje", sql.Date, hoje)
    .query(`${SELECT_TERMO} WHERE em.MembroId = @m AND em.EncerradoEm IS NULL AND em.Fim >= @hoje ORDER BY em.Inicio, t.TermoId`);
  return r.recordset.map(mapear).map(resumoDoTermo);
}
// r37-modelo ("pessoa"): de que modelo vem a parte 1 do termo ainda não aceito — "o modelo “Líder da EBD”, de hoje" (o criado pela Geral leva a data); o
// do dirigente é o Art. 117. O aceito não diz: o texto aceito pode ser de um modelo de antes.
function modeloDaParte1(t, hoje) {
  if (t.aceitoEm || !t.modeloNome) return null;
  if (t.modeloChave === "DIRIGENTE") return "o texto do Regimento (Art. 117)";
  const de = !t.modeloCriadoEm ? "" : t.modeloCriadoEm === hoje ? ", de hoje" : `, de ${t.modeloCriadoEm.slice(8, 10)}/${t.modeloCriadoEm.slice(5, 7)}/${t.modeloCriadoEm.slice(0, 4)}`;
  return `o modelo “${t.modeloNome}”${de}`;
}
async function meuTermo(pool, membroId, termoId, hoje) {
  const t = await lerTermo(pool, termoId);
  if (!t || Number(t.pessoaId) !== Number(membroId)) return NAO_ACHOU();
  const partes = await partesDoTermo(pool, t, { membroId }, hoje);
  return { termo: { ...resumoDoTermo(t), aberto: mandatoAberto(t, hoje), modeloDaParte1: modeloDaParte1(t, hoje), ...partes } };
}

// O aceite (a pessoa, ou no balcão): a senha da PESSOA confere (credencialPessoa), o texto de agora é guardado com o resumo, numa transação curta.
async function aceitar(pool, { t, senha, aparelho, balcao, atendente, hoje }) {
  if (t.aceitoEm) return recusa(409, "Este termo já foi aceito.");
  if (!mandatoAberto(t, hoje)) return recusa(409, "Este cargo não está mais com a pessoa: o termo não se aceita mais.");
  const conferida = await confirmarCredencial(pool, t.pessoaId, senha);
  if (!conferida.ok) {
    await registrarAuditoria({ tabela: "EstruturaTermos", registroId: t.termoId, acao: "ACEITE_RECUSADO", usuarioId: atendente || t.pessoaId,
      dadosDepois: { motivo: conferida.motivo, balcao: !!balcao } });
    return { erro: respostaDaRecusa(conferida.motivo) };
  }
  const pessoa = await dadosDaPessoa(pool, t.pessoaId);
  const modelo = await lerModelo(pool, t.modeloChave);
  // o texto guardado leva o CPF MASCARADO (o portão de 15/12, I-5): o inteiro fica só no cadastro, que a exclusão e a minimização alcançam
  const texto = regras.textoDoTermo(montarX(t, modelo, pessoa, mascararCpf(pessoa.Cpf), hoje));
  const resumo = regras.resumo(texto);
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await new sql.Request(tx).input("id", sql.Int, t.termoId).input("como", sql.NVarChar(10), balcao ? "BALCAO" : "PESSOA")
      .input("ap", sql.NVarChar(40), aparelho).input("por", sql.Int, balcao ? atendente : null).input("onde", sql.NVarChar(120), balcao ? balcao.onde : null)
      .input("txt", sql.NVarChar(sql.MAX), texto).input("res", sql.Char(64), resumo)
      .query(`UPDATE EstruturaTermos SET AceitoEm = SYSUTCDATETIME(), AceitoComo = @como, AceitoAparelho = @ap, AtendidoPor = @por, AtendidoOnde = @onde,
                Texto = @txt, Resumo = @res
              OUTPUT INSERTED.AceitoEm
              WHERE TermoId = @id AND AceitoEm IS NULL`);
    if (!r.recordset[0]) { await desfazerTransacao(tx); return recusa(409, "Este termo já foi aceito."); }
    await registrarAuditoriaNaTransacao(tx, { tabela: "EstruturaTermos", registroId: t.termoId, acao: balcao ? "ACEITO_NO_BALCAO" : "ACEITO",
      usuarioId: balcao ? atendente : t.pessoaId, dadosDepois: { mandatoId: t.mandatoId, pessoaId: t.pessoaId, via: conferida.via, aparelho, resumo, onde: balcao ? balcao.onde : null } });
    await tx.commit();
    // F5: o acesso que o aceite liga (já vale, ou a partir de quando; null quando o cargo não dá acesso por aqui)
    const acesso = await acessoPeloCargo.lerAcessoDoAceite(pool, t.mandatoId, hoje);
    return { aceitoEm: regras.quando(r.recordset[0].AceitoEm), codigo: t.codigo, aparelho, resumoCurto: regras.resumoCurto(resumo), acesso };
  } catch (e) {
    await desfazerTransacao(tx);
    throw e;
  }
}
async function aceitarMeu(pool, membroId, termoId, senha, aparelho, hoje) {
  const t = await lerTermo(pool, termoId);
  if (!t || Number(t.pessoaId) !== Number(membroId)) return NAO_ACHOU();
  return aceitar(pool, { t, senha, aparelho, balcao: null, atendente: null, hoje });
}
// No balcão: a secretaria do alcance abre o termo da pessoa e ela digita a senha dela. "secretaria de Vila Nova" | "secretaria da Área 2" | "Secretaria Geral".
async function aceitarNoBalcao(pool, visao, termoId, senha, aparelho, hoje) {
  const t = await lerTermo(pool, termoId);
  if (!t) return NAO_ACHOU();
  const alc = await noAlcance(pool, visao, t);
  if (!alc.ok) return NAO_ACHOU();
  const ondeBalcao = alc.nivel === "geral" ? "Secretaria Geral"
    : alc.nivel === "area" ? `secretaria ${regras.lugarNoTermo({ tipo: "AREA", nome: t.areaNome || "" })}`
    : `secretaria de ${t.lugar.nome}`;
  return aceitar(pool, { t, senha, aparelho, balcao: { onde: ondeBalcao }, atendente: visao.membroId, hoje });
}

// ---------- a secretaria: os termos do alcance (r34-area; o mesmo para o local e a Geral) ----------
// os grupos das pílulas de r34-area: a diretoria da área, os dirigentes, as diretorias locais e as outras funções com acesso (EBD, departamentos)
// o lugar do termo, para a ordem: a congregação pelo número dela; a área, pelo da área
const lugarDoTermo = (t) => ({ numero: t.congNumero, nome: t.lugar.nome });
const GRUPO = (t) => (t.lugar.tipo === "AREA" ? "AREA" : t.modeloChave === "DIRIGENTE" ? "DIRIGENTE" : t.modeloChave === "OUTRAS" ? "OUTRAS" : "LOCAL");
// Sem o ano pedido, as listas trazem o de hoje e o que vem: o termo de quem foi posto em dezembro para 01/01 já se aceita e se assina antes da virada (#256).
async function listaDoNivel(pool, visao, hoje, anoPedido) {
  const { nivel, congs, areas } = await lugaresDoNivel(pool, visao);
  const ano = anoPedido || anoDe(hoje);
  const rq = pool.request().input("ano", sql.SmallInt, ano).input("anoAte", sql.SmallInt, anoPedido || ano + 1);
  let filtro = "";
  if (nivel !== "geral") {
    rq.input("congs", sql.NVarChar(sql.MAX), JSON.stringify(congs.map((c) => c.id))).input("areas", sql.NVarChar(sql.MAX), JSON.stringify(areas.map((a) => a.id)));
    filtro = `AND ((em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@congs)))
      OR (em.EscopoTipo = N'AREA' AND em.EscopoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@areas))))`;
  }
  const [r, papeis] = await Promise.all([
    rq.query(`${SELECT_TERMO} WHERE t.Ano BETWEEN @ano AND @anoAte AND em.EncerradoEm IS NULL ${filtro}`),
    papeisDaGeral(pool, visao.membroId, hoje)
  ]);
  const eu = { membroId: visao.membroId, papeis };
  const termos = r.recordset.map(mapear);
  // a ordem: primeiro a diretoria da área, depois os dirigentes, depois as diretorias locais; dentro, pelo número da congregação e pelo cargo
  const pesoGrupo = { AREA: 0, DIRIGENTE: 1, LOCAL: 2, OUTRAS: 3 };
  termos.sort((a, b) => a.ano - b.ano || pesoGrupo[GRUPO(a)] - pesoGrupo[GRUPO(b)] || porNumero(lugarDoTermo(a), lugarDoTermo(b)) || a.termoId - b.termoId);
  const lista = termos.map((t) => ({ ...resumoDoTermo(t), grupo: GRUPO(t), pdf: regras.podeBaixarPdf(t, eu) }));
  const numeros = {
    termos: lista.length,
    // completo é o que não espera mais ninguém (o mesmo "completo" da linha): o mandato antigo, sem quem deu a posse, fecha com três; assim os números somam o total
    completos: lista.filter((x) => x.falta === "completo").length,
    faltaGeral: lista.filter((x) => x.aceito && x.falta !== "completo").length,
    esperandoPessoa: lista.filter((x) => !x.aceito).length
  };
  const titulo = nivel === "geral" ? "a Geral" : nivel === "area" ? (areas.length === 1 ? areas[0].nome : `${areas.length} áreas`)
    : (congs.length === 1 ? congs[0].nome : `${congs.length} congregações`);
  return { nivel, ano, lugar: titulo, numeros, lista };
}

// Um termo aberto da lista (o "Abrir" da secretaria, do Presidente e do Secretário Geral): a situação, as assinaturas e o texto (a qualificação, com o CPF e
// o endereço, só para os quatro do PDF).
async function abrir(pool, usuario, termoId, hoje) {
  const t = await lerTermo(pool, termoId);
  if (!t) return NAO_ACHOU();
  const papeis = await papeisDaGeral(pool, usuario.membroId, hoje);
  const eu = { membroId: usuario.membroId, papeis };
  let pode = papeis.length > 0 || Number(t.pessoaId) === Number(usuario.membroId);
  if (!pode) {
    const visao = auth.visaoDaPermissao(usuario, ["estrutura"]);
    pode = !!visao && (await noAlcance(pool, visao, t)).ok;
  }
  if (!pode) return NAO_ACHOU();
  const podePdf = regras.podeBaixarPdf(t, eu) && !!t.aceitoEm;
  // o texto: os quatro do PDF leem tudo; a secretaria do alcance (o aceite no balcão, r34-balcao: "as três partes, para ler junto com ela") lê as três
  // partes SEM a qualificação (o CPF e o endereço ficam só no PDF; o resto é o modelo do cargo, igual para todos: r34-qr)
  const inteiro = regras.podeBaixarPdf(t, eu);
  const lidas = await partesDoTermo(pool, t, inteiro ? eu : { membroId: usuario.membroId, papeis: [] }, hoje);
  const partes = inteiro ? lidas : { ...lidas, parte1: lidas.parte1.filter(([tit]) => tit !== "QUALIFICAÇÃO:"), semQualificacao: true };
  // as duas folhas na tela (r34-termo), para quem baixa o PDF: a linha de cima e o QR (o mesmo do PDF)
  // (o módulo do PDF só carrega aqui: o pdfkit não pesa na abertura das outras rotas que usam este arquivo)
  const folhas = podePdf ? { cabecalho: cabecalhoDoTermo(t), emitidoEm: dataBr(hoje), arquivo: arquivoDoTermo(t),
    qrSvg: matrizParaSvg(gerarMatriz(require("./pdfTermoPosse").urlDoQr(t.codigo))) } : {};
  // "Modelo": o nome que a Geral dá ao modelo (r34-secg), não a chave
  return { termo: { ...resumoDoTermo(t), modelo: t.modeloNome || t.modeloChave, pdf: podePdf, ...partes, ...folhas } };
}

// ---------- o Presidente e o Secretário Geral: assinar em lote (r34-pres, r34-secg, r35-pres) ----------
async function loteDoAssinante(pool, membroId, hoje, anoPedido) {
  const papeis = await papeisDaGeral(pool, membroId, hoje);
  if (!papeis.length) return NAO_ACHOU();
  const papel = papeis[0];
  const ano = anoPedido || anoDe(hoje);
  const r = await pool.request().input("ano", sql.SmallInt, ano).input("anoAte", sql.SmallInt, anoPedido || ano + 1)
    .query(`${SELECT_TERMO} WHERE t.Ano BETWEEN @ano AND @anoAte AND em.EncerradoEm IS NULL`);
  const termos = r.recordset.map(mapear);
  termos.sort((a, b) => porNumero({ nome: a.areaNome }, { nome: b.areaNome })
    || (a.lugar.tipo === "AREA" ? -1 : 0) - (b.lugar.tipo === "AREA" ? -1 : 0) || porNumero(lugarDoTermo(a), lugarDoTermo(b)) || a.termoId - b.termoId);
  const meu = (t) => (papel === "PRESIDENTE" ? t.presidenteEm : t.secretarioEm);
  const lista = termos.map((t) => ({
    termoId: t.termoId, ano: t.ano, pessoa: t.pessoaNome, rotulo: t.rotulo, onde: onde(t), areaId: t.areaId, area: t.areaNome || "Sem área", grupo: GRUPO(t),
    aceito: !!t.aceitoEm, aceitoEm: t.aceitoEm ? (t.aceitoComo === "BALCAO" ? `${quandoCurto(t.aceitoEm).slice(0, 5)}, no balcão` : quandoCurto(t.aceitoEm)) : "",
    deuPosse: t.postoPorNome || "", presidenteAssinou: !!t.presidenteEm, secretarioAssinou: !!t.secretarioEm,
    pronto: !!t.aceitoEm && !meu(t) && mandatoAberto(t, hoje), euAssinei: !!meu(t)
  }));
  const numeros = {
    termos: lista.length, aceitos: lista.filter((x) => x.aceito).length, prontos: lista.filter((x) => x.pronto).length,
    esperandoPessoa: lista.filter((x) => !x.aceito).length, euAssinei: lista.filter((x) => x.euAssinei).length,
    presidenteAssinou: lista.filter((x) => x.presidenteAssinou).length
  };
  return { papel, papelNome: regras.PAPEIS[papel], ano, numeros, lista };
}
async function assinarLote(pool, membroId, pedido, aparelho, hoje) {
  const papeis = await papeisDaGeral(pool, membroId, hoje);
  if (!papeis.length) return NAO_ACHOU();
  const papel = papeis[0];
  const conferida = await confirmarCredencial(pool, membroId, pedido.senha);
  if (!conferida.ok) {
    await registrarAuditoria({ tabela: "EstruturaTermos", registroId: 0, acao: "ASSINATURA_RECUSADA", usuarioId: membroId, dadosDepois: { motivo: conferida.motivo, papel } });
    return { erro: respostaDaRecusa(conferida.motivo) };
  }
  const col = papel === "PRESIDENTE" ? { id: "PresidenteId", em: "PresidenteEm", ap: "PresidenteAparelho" } : { id: "SecretarioId", em: "SecretarioEm", ap: "SecretarioAparelho" };
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    // só o que está pronto: aceito pela pessoa, ainda sem a minha assinatura, com o mandato valendo. O resto fica de fora, sem erro (a lista mudou no meio).
    const r = await new sql.Request(tx).input("ids", sql.NVarChar(sql.MAX), JSON.stringify(pedido.termoIds)).input("eu", sql.Int, membroId)
      .input("ap", sql.NVarChar(40), aparelho).input("hoje", sql.Date, hoje)
      .query(`UPDATE t SET ${col.id} = @eu, ${col.em} = SYSUTCDATETIME(), ${col.ap} = @ap
              OUTPUT INSERTED.TermoId
              FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
              WHERE t.TermoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND t.AceitoEm IS NOT NULL AND t.${col.em} IS NULL
                AND em.EncerradoEm IS NULL AND em.Fim >= @hoje`);
    const assinados = r.recordset.map((x) => x.TermoId).sort((a, b) => a - b);
    await registrarAuditoriaNaTransacao(tx, { tabela: "EstruturaTermos", registroId: 0, acao: papel === "PRESIDENTE" ? "ASSINADO_PRESIDENTE" : "ASSINADO_SECRETARIO",
      usuarioId: membroId, dadosDepois: { termos: assinados, pedidos: pedido.termoIds.length, via: conferida.via, aparelho } });
    await tx.commit();
    return { assinados: assinados.length, deFora: pedido.termoIds.length - assinados.length };
  } catch (e) {
    await desfazerTransacao(tx);
    throw e;
  }
}

// ---------- os modelos da parte 1 (r34-modelos; só a Geral) ----------
// exemplo: true — os campos do texto do serviço ([cargo], [congregação], [data da posse]) ficam entre colchetes (estruturaTermo.servicoDoModelo)
const EXEMPLO = { nome: "[nome]", cpf: "[CPF]", endereco: "[endereço]", data: null, exemplo: true };
const exemploDoAno = (ano) => ({ inicio: `${ano}-01-01`, fim: `${ano}-12-31`, data: `${ano}-01-01` });
// A lista (r34-modelos) e o que o "+ Modelo novo" pede (r37-modelo). Os termos de cada modelo no ano: os do cargo que usa o modelo; o termo ACEITO antes de o
// cargo ganhar o modelo novo ficou com o texto de antes ("Outras funções com acesso", o único de onde um cargo sai para um modelo novo). O "Outras funções"
// fica por último. Os cargos do modelo novo: os da lista com termo (Ativo = 1; os da Geral não têm termo nesta fatia); os que usam "Outras funções com
// acesso" se escolhem, os outros "já têm modelo". O "acesso sem cargo" (os dois cargos fora da lista, da 432) não entra: ele é o próprio "Outras funções".
async function modelos(pool, hoje) {
  const ano = anoDe(hoje);
  const [lista, cargos] = (await pool.request().input("ano", sql.SmallInt, ano).input("hoje", sql.Date, hoje).query(`
    WITH doAno AS (
      SELECT CASE WHEN t.AceitoEm IS NOT NULL AND cm.CriadoEm IS NOT NULL AND t.AceitoEm < cm.CriadoEm THEN N'OUTRAS' ELSE ec.TermoModelo END AS Modelo
      FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      JOIN EstruturaTermoModelos cm ON cm.Chave = ec.TermoModelo
      WHERE t.Ano = @ano AND em.EncerradoEm IS NULL)
    SELECT m.Chave, m.Nome, m.QuemUsa, m.Texto, m.Regimento, m.Ordem,
           CASE WHEN m.CriadoEm IS NOT NULL AND CAST(${relogioBrasiliaSql("m.CriadoEm")} AS DATE) = @hoje THEN 1 ELSE 0 END AS NovoHoje,
           (SELECT COUNT(*) FROM doAno WHERE doAno.Modelo = m.Chave) AS Termos
    FROM EstruturaTermoModelos m ORDER BY CASE WHEN m.Chave = N'OUTRAS' THEN 1 ELSE 0 END, m.Ordem;
    SELECT ec.CargoId, ec.Nome, ec.Nivel, ec.TermoModelo, mm.Nome AS ModeloNome,
           (SELECT COUNT(*) FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
             WHERE em.CargoId = ec.CargoId AND t.Ano = @ano AND em.EncerradoEm IS NULL AND t.AceitoEm IS NOT NULL) AS Aceitos
    FROM EstruturaCargos ec JOIN EstruturaTermoModelos mm ON mm.Chave = ec.TermoModelo
    WHERE ec.Ativo = 1
    ORDER BY CASE WHEN ec.TermoModelo = N'OUTRAS' THEN 0 ELSE 1 END, CASE ec.Nivel WHEN N'CONGREGACAO' THEN 0 WHEN N'AREA' THEN 1 ELSE 2 END, ec.Ordem, ec.Nome`)).recordsets;
  // o começo da cláusula do serviço, igual em todos os modelos (o editor do modelo novo escreve depois do "para")
  const servico = regras.parte1({ ...EXEMPLO, modelo: { chave: "MODELO_NOVO", texto: "" }, ...exemploDoCargo("MODELO_NOVO"), ...exemploDoAno(ano) })
    .find(([tit]) => tit === "DO SERVIÇO:");
  return { ano,
    lista: lista.map((m) => ({ chave: m.Chave, nome: m.Nome, quemUsa: m.QuemUsa, texto: m.Texto, regimento: !!m.Regimento, termos: Number(m.Termos) || 0,
      novoHoje: !!m.NovoHoje,
      exemplo: regras.parte1({ ...EXEMPLO, modelo: { chave: m.Chave, texto: m.Texto }, ...exemploDoCargo(m.Chave), ...exemploDoAno(ano) })
        .map(([tit, txt]) => [tit, exemploMarcado(txt, ano)]) })),
    novo: { prefixo: exemploMarcado(servico[1], ano),
      cargos: cargos.map((c) => ({ id: c.CargoId, nome: c.Nome, nivel: c.Nivel, modelo: c.TermoModelo === "OUTRAS" ? null : c.ModeloNome, aceitos: Number(c.Aceitos) || 0 })) } };
}
// o cargo e o lugar de exemplo de cada modelo (o que está entre colchetes o sistema preenche com a pessoa)
function exemploDoCargo(chave) {
  const cong = { tipo: "CONGREGACAO", nome: "[congregação]" };
  const area = { tipo: "AREA", nome: "Área [número]" };
  const m = {
    DIRIGENTE: { cargo: { nome: "Dirigente", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong },
    VICE: { cargo: { nome: "Vice-dirigente", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong },
    SECRETARIO: { cargo: { nome: "[1º ou 2º] Secretário", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong },
    TESOUREIRO: { cargo: { nome: "[1º ou 2º] Tesoureiro", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong },
    PASTOR_AREA: { cargo: { nome: "Pastor de área", posicoes: 1, nivel: "AREA" }, lugar: area },
    DIRETORIA_AREA: { cargo: { nome: "[Secretário ou Tesoureiro] da área", posicoes: 1, nivel: "AREA" }, lugar: area },
    OUTRAS: { cargo: { nome: "[função]", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong }
  };
  // os modelos novos (r37-modelo): o cargo que cada pessoa tem
  return m[chave] || { cargo: { nome: "[cargo]", posicoes: 1, nivel: "CONGREGACAO" }, lugar: cong };
}
// "Ver como fica no PDF" (r34-modelos): o termo de EXEMPLO do modelo, com o texto de hoje e os colchetes no lugar da pessoa. Sem CPF, sem endereço, sem
// código e sem assinatura: o PDF sai marcado "EXEMPLO DO MODELO, SEM VALOR" e sem o QR (pdfTermoPosse, { exemplo: true }).
async function exemploDoModelo(pool, chave, hoje) {
  const m = await lerModelo(pool, chave);
  if (!m) return recusa(404, "Modelo não encontrado.");
  return { termo: termoDeExemplo(m, `do modelo ${m.Nome}`, `exemplo-termo-${m.Chave.toLowerCase().replace(/_/g, "-")}.pdf`, anoDe(hoje)) };
}
// r37-modelo: "Ver como fica no PDF" do modelo novo, antes de salvar (o texto do rascunho; nada se guarda)
function exemploDoRascunho(texto, hoje) {
  return { termo: termoDeExemplo({ Chave: "MODELO_NOVO", Nome: "novo", Texto: texto }, "do modelo novo", "exemplo-termo-modelo-novo.pdf", anoDe(hoje)) };
}
function termoDeExemplo(m, deQue, arquivo, ano) {
  const x = { ...EXEMPLO, modelo: { chave: m.Chave, texto: m.Texto }, ...exemploDoCargo(m.Chave), ...exemploDoAno(ano) };
  const marcar = (txt) => exemploMarcado(txt, ano);
  return {
    protocolo: "EXEMPLO", codigo: "", resumo: "", cabecalho: `Exemplo ${deQue} · mandato de [data da posse] a 31/12/${ano}`,
    titulo: marcar(regras.tituloDoTermo(x)), parte1: regras.parte1(x).map(([tit, txt]) => [tit, marcar(txt)]), parte2: marcar(regras.parte2(x)), parte3: marcar(regras.parte3(x)),
    frase: regras.FRASE, assinaturas: ["Tomou posse", "Deu a posse", "Presidente", "Secretário Geral"].map((papel) => ({ papel, nome: "", quando: "", como: "", feita: false })),
    arquivo
  };
}
// as datas do exemplo também vão entre colchetes: "de [data da posse]"
const exemploMarcado = (txt, ano) => String(txt).replace(`de 1º de janeiro a 31 de dezembro de ${ano}`, `de [data da posse] a 31 de dezembro de ${ano}`)
  .replace(`Parauapebas-PA, 1º de janeiro de ${ano}.`, "Parauapebas-PA, [data da assinatura].");
// r37-modelo: "+ Modelo novo" (só a Geral; a rota confere). Numa transação: os cargos escolhidos, travados (dois "Salvar" ao mesmo tempo com o mesmo cargo:
// um vale, o outro 409), têm de ser da lista e usar hoje "Outras funções com acesso"; o nome não se repete; a chave sai do nome. O modelo nasce com o
// texto, e os cargos passam a usá-lo: os termos novos (e os ainda não aceitos) saem com ele; os aceitos ficam como foram aceitos (EstruturaTermos.Texto).
async function criarModelo(pool, visao, pedido, hoje) {
  const ano = anoDe(hoje);
  const tx = new sql.Transaction(pool);
  await tx.begin();
  const nao = async (status, mensagem) => { await desfazerTransacao(tx); return recusa(status, mensagem); };
  try {
    const rq = () => new sql.Request(tx);
    const ids = JSON.stringify(pedido.cargoIds);
    const cargos = (await rq().input("ids", sql.NVarChar(sql.MAX), ids).input("ano", sql.SmallInt, ano).query(`
      SELECT c.CargoId, c.Nome, c.TermoModelo, c.Ativo,
             (SELECT COUNT(*) FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
               WHERE em.CargoId = c.CargoId AND t.Ano = @ano AND em.EncerradoEm IS NULL AND t.AceitoEm IS NOT NULL) AS Aceitos
      FROM EstruturaCargos c WITH (UPDLOCK, HOLDLOCK)
      WHERE c.CargoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`)).recordset;
    const porId = new Map(cargos.map((c) => [c.CargoId, c]));
    const escolhidos = pedido.cargoIds.map((id) => porId.get(id));
    if (escolhidos.some((c) => !c || !c.Ativo || !c.TermoModelo)) return await nao(409, "Escolha só os cargos da lista.");
    const comModelo = escolhidos.find((c) => c.TermoModelo !== "OUTRAS");
    if (comModelo) return await nao(409, `O cargo ${comModelo.Nome} já tem modelo: cada cargo tem um modelo só.`);
    // a tabela dos modelos inteira, travada até o fim (é pequena): o nome repetido e a chave que já existe
    const modelos = (await rq().query(`SELECT Chave, Ordem FROM EstruturaTermoModelos WITH (UPDLOCK, HOLDLOCK)`)).recordset;
    const mesmoNome = (await rq().input("n", sql.NVarChar(80), pedido.nome).query(`SELECT 1 AS Ha FROM EstruturaTermoModelos WHERE Nome = @n`)).recordset[0];
    if (mesmoNome) return await nao(409, "Já existe um modelo com esse nome.");
    const usadas = new Set(modelos.map((m) => m.Chave));
    const base = regras.chaveDoNome(pedido.nome);
    let chave = base;
    for (let i = 0; usadas.has(chave); i++) {
      if (i >= 25) return await nao(409, "Já existe um modelo com um nome parecido: mude o nome.");
      chave = `${base.slice(0, 18).replace(/_+$/, "")}_${"BCDEFGHIJKLMNOPQRSTUVWXYZ"[i]}`;
    }
    const ordem = Math.min(32000, Math.max(0, ...modelos.map((m) => Number(m.Ordem) || 0)) + 10);
    const nomes = escolhidos.map((c) => c.Nome);
    const quemUsa = regras.quemUsaDosCargos(nomes);
    const por = visao.membroId || null;
    await rq().input("c", sql.NVarChar(20), chave).input("n", sql.NVarChar(80), pedido.nome).input("q", sql.NVarChar(80), quemUsa)
      .input("t", sql.NVarChar(1500), pedido.texto).input("o", sql.SmallInt, ordem).input("por", sql.Int, por)
      .query(`INSERT INTO EstruturaTermoModelos (Chave, Nome, QuemUsa, Texto, Regimento, Ordem, AtualizadoEm, AtualizadoPor, CriadoEm, CriadoPor)
              VALUES (@c, @n, @q, @t, 0, @o, SYSUTCDATETIME(), @por, SYSUTCDATETIME(), @por)`);
    const u = await rq().input("c", sql.NVarChar(20), chave).input("ids", sql.NVarChar(sql.MAX), ids)
      .query(`UPDATE EstruturaCargos SET TermoModelo = @c WHERE CargoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids)) AND TermoModelo = N'OUTRAS' AND Ativo = 1`);
    if (u.rowsAffected[0] !== escolhidos.length) return await nao(409, "Os cargos mudaram enquanto você escrevia. Abra o modelo novo de novo.");
    await registrarAuditoriaNaTransacao(tx, { tabela: "EstruturaTermoModelos", registroId: 0, acao: "INSERT", usuarioId: por,
      dadosDepois: { chave, nome: pedido.nome, quemUsa, texto: pedido.texto, cargos: escolhidos.map((c) => ({ id: c.CargoId, nome: c.Nome, antes: "OUTRAS" })) } });
    await tx.commit();
    return { chave, nome: pedido.nome, quemUsa, cargos: nomes, aceitos: escolhidos.reduce((n, c) => n + (Number(c.Aceitos) || 0), 0), ano };
  } catch (e) {
    await desfazerTransacao(tx);
    // o mesmo nome criado por outro no mesmo instante (o índice único da 434)
    if (e && (e.number === 2627 || e.number === 2601)) return recusa(409, "Já existe um modelo com esse nome.");
    throw e;
  }
}
async function salvarModelo(pool, visao, chave, texto) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await new sql.Request(tx).input("c", sql.NVarChar(20), chave).input("t", sql.NVarChar(1500), texto).input("por", sql.Int, visao.membroId || null)
      .query(`UPDATE EstruturaTermoModelos SET Texto = @t, AtualizadoEm = SYSUTCDATETIME(), AtualizadoPor = @por
              OUTPUT DELETED.Texto AS Antes, DELETED.Regimento
              WHERE Chave = @c AND Regimento = 0`);
    if (!r.recordset[0]) {
      await desfazerTransacao(tx);
      const existe = (await pool.request().input("c", sql.NVarChar(20), chave).query(`SELECT Regimento FROM EstruturaTermoModelos WHERE Chave = @c`)).recordset[0];
      return existe ? recusa(409, "O modelo do dirigente é o texto do Regimento (Art. 117) e não se muda aqui.") : recusa(404, "Modelo não encontrado.");
    }
    await registrarAuditoriaNaTransacao(tx, { tabela: "EstruturaTermoModelos", registroId: 0, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { chave, texto: r.recordset[0].Antes }, dadosDepois: { chave, texto } });
    await tx.commit();
    return { salvo: true };
  } catch (e) {
    await desfazerTransacao(tx);
    throw e;
  }
}

// ---------- o PDF (só os quatro) ----------
// o nome do arquivo: "termo-2027-debora-lima.pdf" (sem acento, só letras, números e hífens)
const arquivoDoTermo = (t) => `termo-${t.ano}-${String(t.pessoaNomeSimples).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`;
// a linha de cima das duas folhas: "Congregação Vila Nova (nº 7) · Área 2 · mandato 05/01/2027 a 31/12/2027"
const cabecalhoDoTermo = (t) => (t.lugar.tipo === "CONGREGACAO"
  ? `Congregação ${t.lugar.nome}${t.congNumero ? ` (nº ${t.congNumero})` : ""}${t.areaNome ? ` · ${t.areaNome}` : ""} · mandato ${mandatoTexto(t)}`
  : `${t.lugar.nome} · mandato ${mandatoTexto(t)}`);
async function dadosDoPdf(pool, usuario, termoId, hoje) {
  const t = await lerTermo(pool, termoId);
  if (!t) return NAO_ACHOU();
  const papeis = await papeisDaGeral(pool, usuario.membroId, hoje);
  const eu = { membroId: usuario.membroId, papeis };
  if (!regras.podeBaixarPdf(t, eu) || !t.aceitoEm) return NAO_ACHOU();
  const partes = await partesDoTermo(pool, t, eu, hoje);
  const pessoa = await dadosDaPessoa(pool, t.pessoaId);
  const cpfInteiro = regras.cpfNoTermo(pessoa.Cpf, t, eu) === regras.cpfNoTermo(pessoa.Cpf, t, { membroId: t.pessoaId });
  await registrarAuditoria({ tabela: "EstruturaTermos", registroId: t.termoId, acao: "PDF_BAIXADO", usuarioId: usuario.membroId, dadosDepois: { cpfInteiro } });
  return { termo: { ...resumoDoTermo(t), resumo: t.resumo, ...partes,
    cabecalho: cabecalhoDoTermo(t), arquivo: arquivoDoTermo(t) } };
}

// ---------- a página pública do QR (r34-qr): sem CPF, sem endereço, sem o texto ----------
async function conferir(pool, codigoBruto, hoje) {
  const codigo = regras.normalizarCodigo(codigoBruto);
  if (!codigo) return null;
  const r = await pool.request().input("c", sql.Char(11), codigo).query(`${SELECT_TERMO} WHERE t.Codigo = @c`);
  if (!r.recordset[0]) return null;
  const t = mapear(r.recordset[0]);
  const integro = !t.texto || regras.resumo(t.texto) === t.resumo;
  let situacao;
  if (!t.aceitoEm) situacao = "PENDENTE";
  else if (!integro) situacao = "NAO_CONFERE";
  else if (t.encerradoEm || t.fim < hoje) situacao = "ENCERRADO";
  else situacao = "VALENDO";
  return {
    situacao, protocolo: t.protocolo, nome: t.pessoaNome, cargo: cargoNoQr(t), mandato: mandatoTexto(t),
    fimEm: t.encerradoEm ? dataBr(t.encerradoEm) : dataBr(t.fim), completo: regras.feitas(t) === 4, falta: regras.falta(t),
    documento: t.modeloChave === "DIRIGENTE" ? "Termo de posse e adesão ao Regimento Interno, com a LGPD e o acesso ao sistema" : "Termo de posse e serviço voluntário, com a LGPD e o acesso ao sistema",
    assinaturas: regras.assinaturas(t).map((a) => ({ papel: a.papel, nome: a.nome, quando: a.quando, feita: a.feita }))
  };
}

// ---------- o direito de acesso do titular (LGPD art. 18, I e V; api/MeusDadosLGPD; o portão de 15/12, I-5) ----------
// Os cargos da pessoa (os mandatos de qualquer ano, também os encerrados) e o termo de cada um, com o texto guardado (o CPF já mascarado). De fora, o que
// outra pessoa escreveu ou fez (o motivo do acesso sem cargo, quem deu a posse): o critério da v7.5, sai a pedido pelo Encarregado. Uma consulta só; a
// guarda pela tabela deixa a rota funcionar no banco ainda sem a Estrutura (a 400 e a 402 entram antes da produção).
async function dadosDoTitular(pool, membroId) {
  const r = await pool.request().input("m", sql.Int, membroId).query(`
    IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL
      SELECT em.MandatoId, em.Posicao, em.EscopoTipo, em.Inicio, em.Fim, em.EncerradoEm, em.Motivo, em.PostoEm,
             ec.Nome AS CargoNome, ec.Nivel AS CargoNivel, ec.Posicoes, COALESCE(c.Nome, a.Nome) AS LugarNome,
             t.TermoId, t.Protocolo, t.Codigo, t.AceitoEm, t.AceitoComo, t.AceitoAparelho, t.AtendidoOnde, t.PresidenteEm, t.SecretarioEm, t.Texto, t.Resumo
      FROM EstruturaMandatos em
      JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
      LEFT JOIN EstruturaTermos t ON t.MandatoId = em.MandatoId
      LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId
      LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
      WHERE em.MembroId = @m
      ORDER BY em.Inicio DESC, em.MandatoId DESC`);
  const cargos = (r.recordset || []).map((x) => {
    const rotulo = est.rotuloDoCargo({ nome: x.CargoNome, nivel: x.CargoNivel, posicoes: Number(x.Posicoes) }, Number(x.Posicao));
    return {
      cargo: rotulo.charAt(0).toLowerCase() + rotulo.slice(1), lugar: x.EscopoTipo === "GLOBAL" ? "a Geral" : x.LugarNome || null,
      inicio: iso(x.Inicio), fim: iso(x.Fim), encerradoEm: iso(x.EncerradoEm), motivoDoFim: x.Motivo || null, postoEm: quandoIso(x.PostoEm),
      termo: x.TermoId == null ? null : {
        protocolo: x.Protocolo, codigo: x.Codigo, aceitoEm: quandoIso(x.AceitoEm), aceitoComo: x.AceitoComo || null, aparelho: x.AceitoAparelho || null,
        atendidoOnde: x.AtendidoOnde || null, presidenteAssinouEm: quandoIso(x.PresidenteEm), secretarioAssinouEm: quandoIso(x.SecretarioEm),
        texto: x.Texto || null, resumo: x.Resumo || null
      }
    };
  });
  return { cargos };
}

// ---------- a exclusão LGPD (api/ExecutarExclusaoLGPD, na transação dela; o portão de 15/12, I-5) ----------
// O texto guardado dos termos da pessoa perde o CPF e o endereço (regras.textoSemDadosPessoais); o resto do que ela aceitou fica. A CHECK da 402 não deixa o termo
// aceito sem texto, e o resumo passa a ser o do texto novo: o do aceite continua na trilha encadeada (o ACEITO de AuditLog), e a página do QR não acusa "não
// confere" num termo que vale. `r` = () => new sql.Request(transação). Uma leitura e uma gravação (nada de consulta em laço). Devolve { termos: quantos }.
async function exclusaoLgpd(r, membroId) {
  const lidos = await r().input("mat", sql.Int, membroId).query(`
    IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL
      SELECT t.TermoId, t.Texto FROM EstruturaTermos t WITH (UPDLOCK)
      JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
      WHERE em.MembroId = @mat AND t.Texto IS NOT NULL`);
  const novos = (lidos.recordset || []).map((x) => ({ id: Number(x.TermoId), texto: regras.textoSemDadosPessoais(x.Texto), antes: x.Texto }))
    .filter((x) => x.texto !== x.antes).map(({ id, texto }) => ({ id, texto, resumo: regras.resumo(texto) }));
  if (!novos.length) return { termos: 0 };
  await r().input("termos", sql.NVarChar(sql.MAX), JSON.stringify(novos)).query(`
    UPDATE t SET t.Texto = j.texto, t.Resumo = j.resumo
    FROM EstruturaTermos t JOIN OPENJSON(@termos) WITH (id INT '$.id', texto NVARCHAR(MAX) '$.texto', resumo CHAR(64) '$.resumo') j ON j.id = t.TermoId`);
  return { termos: novos.length };
}

module.exports = { dadosDoTitular, exclusaoLgpd, lerTermo, papeisDaGeral, meusTermos, meuTermo, aceitarMeu, aceitarNoBalcao, listaDoNivel, abrir, loteDoAssinante, assinarLote,
  modelos, exemploDoModelo, exemploDoRascunho, criarModelo, salvarModelo, dadosDoPdf, conferir, resumoDoTermo };
