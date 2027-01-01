// shared/juntarFichas.js (FASE 10, v10.1b passo 6, 18/11/2026) — as REGRAS PURAS de JUNTAR FICHAS REPETIDAS (nenhuma consulta ao banco aqui; quem lê e grava é
// shared/juntarFichasDb.js). Decisões do responsável (rodada 8 da gestão de membros e 13/11/2026):
//  - a tela mostra SÓ o que é diferente entre as duas fichas e a secretaria escolhe, campo a campo, o que fica (opção 3); os iguais ficam como estão;
//  - fica SEMPRE a matrícula mais antiga; o número que sobra vai para o PRÓXIMO cadastro novo (MatriculasLivres);
//  - o escopo é o do CPF repetido: as duas fichas na congregação (ou na área) de quem junta; fora disso, só a Secretaria Geral;
//  - a carteirinha física não é impressa enquanto a ficha tiver pendência de cadastro (REPETIDA ou NUMERO) e a assembleia geral avisa antes de abrir.
// As travas de cada campo são as MESMAS da edição campo a campo (shared/edicaoFicha.js): o nome e o CPF já gravado só a Geral, ninguém mexe no próprio
// nascimento/sexo/estado civil/admissão, processo de cargo... Os atos da Igreja (situação, cargo, dízimo, saída) só a Secretaria Geral escolhe ao juntar.
const regras = require("./edicaoFicha");
const { mascararCpf } = require("./fichaMembro");
const { porNumero } = require("./ordemCongregacoes");

// Os campos que a junção compara. Os 20 da edição campo a campo (com as mesmas travas) e os que só existem aqui: a congregação (com a Extensão), o endereço
// inteiro (a linha e as 8 partes), a foto e os atos da Igreja. `colunas` = as colunas de MembroReferencia que andam juntas; `rotulo`, `grupo` para a tela.
const ENDERECO_COLUNAS = ["Endereco", "EnderecoLogradouro", "EnderecoNumero", "EnderecoComplemento", "EnderecoBairroId", "EnderecoBairroTexto", "EnderecoCidade", "EnderecoUF", "EnderecoCep"];
const EXTRAS = {
  congregacao: { colunas: ["CongregacaoId", "ExtensaoId"], rotulo: "Congregação", grupo: "Na igreja", quem: "ESCOPO" },
  fotoUrl: { colunas: ["FotoUrl"], rotulo: "Foto", grupo: "Dados pessoais", quem: "SECRETARIA" },
  situacaoMembro: { colunas: ["SituacaoMembro"], rotulo: "Situação", grupo: "Na igreja", quem: "GERAL" },
  status: { colunas: ["Status"], rotulo: "Situação no rol", grupo: "Na igreja", quem: "GERAL" },
  cargo: { colunas: ["CargoMinisterial", "Funcao"], rotulo: "Cargo", grupo: "Na igreja", quem: "GERAL" },
  dizimistaFiel: { colunas: ["DizimistaFiel"], rotulo: "Dizimista fiel", grupo: "Na igreja", quem: "GERAL" },
  dataAfastamento: { colunas: ["DataAfastamento"], rotulo: "Data do afastamento", grupo: "Na igreja", quem: "SECRETARIA" },
  saida: { colunas: ["DataSaida", "MotivoSaida"], rotulo: "Saída do rol", grupo: "Na igreja", quem: "GERAL", disciplinar: true }
};
const CAMPOS = (() => {
  const c = {};
  for (const [chave, d] of Object.entries(regras.CAMPOS)) {
    c[chave] = { colunas: chave === "endereco" ? ENDERECO_COLUNAS : [d.coluna], rotulo: d.rotulo, grupo: d.grupo, quem: "EDICAO" };
  }
  return Object.assign(c, EXTRAS);
})();
// Todas as colunas que a junção lê da ficha (a ficha que sai é guardada inteira à parte, para desfazer)
const COLUNAS_FICHA = [...new Set(Object.values(CAMPOS).flatMap((c) => c.colunas))];
// Os campos (cada um com todas as suas colunas) que têm alguma destas colunas, na ordem dos campos: o endereço anda com as 9 partes, a congregação com a
// Extensão. E o nome que a tela dá a eles. Para desfazer uma junção com a ficha que ficou alterada depois (a decisão do responsável de 17/12/2026: a Geral
// desfaz assim mesmo, o que mudou depois fica inteiro como está e a tela diz o quê, para ela conferir).
function camposDasColunas(colunas) {
  const tem = new Set(colunas || []);
  return Object.values(CAMPOS).filter((c) => c.colunas.some((col) => tem.has(col)));
}
const rotulosDasColunas = (colunas) => [...new Set(camposDasColunas(colunas).map((c) => c.rotulo))];
const ehCampo = (chave) => typeof chave === "string" && Object.prototype.hasOwnProperty.call(CAMPOS, chave);

const SAIDAS_DISCIPLINARES = new Set(["EXCLUSAO", "ABANDONO_MATERIAL", "ABANDONO_DIGITAL"]);

// O valor de uma coluna como texto comparável (datas em AAAA-MM-DD, bit em "1"/"0", espaços em excesso fora).
function textoDaColuna(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "boolean") return v ? "1" : "0";
  const t = String(v).replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
}
// O valor de um campo (as colunas dele) como texto comparável: um campo de uma coluna vira o texto; de várias, a lista (JSON).
function valorDoCampo(chave, linha) {
  const cols = CAMPOS[chave].colunas;
  if (cols.length === 1) return textoDaColuna(linha[cols[0]]);
  const partes = cols.map((c) => textoDaColuna(linha[c]));
  return partes.every((p) => p === null) ? null : JSON.stringify(partes);
}
const iguais = (chave, a, b) => valorDoCampo(chave, a) === valorDoCampo(chave, b);

// Qual das duas fica: a MAIS ANTIGA. As duas do sistema antigo: a de número menor ("juntando a 15 e a 500, fica a 15"). Se alguma foi cadastrada depois da
// importação ou tem um número reaproveitado (a pessoa nova recebe a menor matrícula vaga, #342), a que entrou primeiro no sistema (CriadoEm), e no empate o
// número menor. `a`, `b` = { membroId, criadoEm, reaproveitada }.
function quemFica(a, b) {
  const menor = Number(a.membroId) < Number(b.membroId) ? a : b;
  const maior = menor === a ? b : a;
  if (!a.reaproveitada && !b.reaproveitada) return { fica: menor, sai: maior };
  const ta = a.criadoEm ? new Date(a.criadoEm).getTime() : NaN, tb = b.criadoEm ? new Date(b.criadoEm).getTime() : NaN;
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta < tb ? { fica: a, sai: b } : { fica: b, sai: a };
  return { fica: menor, sai: maior };
}

// Quem pode escolher o valor de um campo ao juntar. ctx: { papel (GERAL | SECRETARIA), ehProprio, valorFica (texto), emProcessoDeCargo, temExclusao }.
// Devolve { pode, motivo } — sem poder, fica o valor da ficha que fica (a mais antiga).
const semValor = (v) => v === null || v === undefined || String(v).trim() === "";
// O campo da data de admissão com as duas datas diferentes, fora da Geral: a dupla é da Geral (o bloqueio, antes do clique). Só por essa razão (`soDaGeral`,
// de podeEscolher): a própria ficha, que trava o campo por outra razão, não manda a dupla à Geral (a reconferência 2 do #141, R2-2).
const admissaoSoDaGeral = (campo) => !!(campo && campo.soDaGeral);
// A ficha que fica ainda espera completar e a que sai já foi completada (28/12/2026): a situação sugerida é a da completada, e quem junta pode escolher (as
// duas foram gravadas por atos já feitos). A ficha que saiu do rol não conta como completada.
const situacaoDaCompletada = (fica, sai) => fica.SituacaoMembro === "ARROLAMENTO" && !semValor(sai.SituacaoMembro) && sai.SituacaoMembro !== "ARROLAMENTO"
  && !["DESLIGADO", "FALECIDO"].includes(sai.Status);
// O cargo que é só da congregação está na ficha que sai, e a que fica não tem nenhum: a congregação sugerida é a do cargo (a outra seria recusada ao juntar).
const congregacaoDoCargoDaQueSai = (fica, sai, cargosFica, cargosSai) => cargosFica.length === 0 && cargosSai.length > 0
  && cargosSai.every((c) => Number(c.congregacaoId) === Number(sai.CongregacaoId)) && Number(fica.CongregacaoId) !== Number(sai.CongregacaoId);
function podeEscolher(chave, ctx) {
  if (!ehCampo(chave)) return { pode: false, motivo: "Campo desconhecido." };
  const c = CAMPOS[chave];
  const geral = ctx.papel === "GERAL";
  if (ctx.ehProprio) return { pode: false, motivo: "Ninguém escolhe os dados da própria ficha." };
  // a data de admissão ao juntar, fora da Geral (a decisão do responsável de 17/12/2026), a mesma resposta com e sem exclusão julgada (o portão do #141):
  // só uma das fichas tem a data -> ela vai sozinha para a ficha que fica (`automatico`: o juntar usa o sugerido); as duas com datas diferentes -> só a
  // Geral escolhe, e junta (o bloqueio em juntarFichasDb.js, avaliar, por admissaoSoDaGeral). Depois de juntar, a ficha se edita pelas regras de sempre.
  if (!geral && regras.CAMPOS[chave] && regras.CAMPOS[chave].readmissao) {
    if (semValor(ctx.valorFica) || semValor(ctx.valorSai)) return { pode: false, automatico: true, motivo: `${c.rotulo}: só uma das fichas tem a data, e ela vai para a ficha que fica.` };
    return { pode: false, soDaGeral: true, motivo: `${c.rotulo}: as duas fichas têm datas diferentes; só a Secretaria Geral escolhe.` };
  }
  if (c.quem === "EDICAO") return regras.podeSecretariaMudar(chave, { papel: ctx.papel, ehProprio: false, valorAtual: ctx.valorFica, emProcessoDeCargo: ctx.emProcessoDeCargo, temExclusao: ctx.temExclusao });
  if (chave === "situacaoMembro" && ctx.situacaoDaCompletada) return { pode: true, motivo: null };
  if (c.quem === "GERAL" && !geral) return { pode: false, motivo: `${c.rotulo}: muda por um ato da Igreja — ao juntar, só a Secretaria Geral escolhe.` };
  return { pode: true, motivo: null };
}

// O valor para MOSTRAR na tela de quem junta: o CPF mascarado, o e-mail e o celular mascarados (como no desenho aprovado), o motivo de uma saída disciplinar
// só para quem tem "disciplina" no escopo das duas fichas. `nomes` = { congregacoes: Map(id->nome), extensoes: Map, departamentos: Map, cargos: Map }.
function valorParaTela(chave, linha, { podeDisciplina = false, nomes = {} } = {}) {
  const v = (col) => linha[col];
  const txt = (col) => textoDaColuna(v(col));
  const pegar = (mapa, id) => (id == null ? null : (mapa && mapa.get(Number(id))) || `nº ${id}`);
  switch (chave) {
    case "cpf": return txt("Cpf") ? mascararCpf(txt("Cpf")) : null;
    case "email": return txt("Email") ? regras.mascarar("email", txt("Email")) : null;
    case "telefone": return txt("Telefone") ? regras.mascarar("telefone", txt("Telefone")) : null;
    case "endereco": return txt("Endereco");
    case "congregacao": {
      if (v("CongregacaoId") == null) return null;
      const cong = pegar(nomes.congregacoes, v("CongregacaoId"));
      return v("ExtensaoId") == null ? cong : `${cong} · ${pegar(nomes.extensoes, v("ExtensaoId"))}`;
    }
    case "departamentoId": return v("DepartamentoId") == null ? null : pegar(nomes.departamentos, v("DepartamentoId"));
    case "fotoUrl": return txt("FotoUrl") ? "tem foto" : null;
    case "cargo": return txt("CargoMinisterial") ? ((nomes.cargos && nomes.cargos.get(txt("CargoMinisterial"))) || txt("CargoMinisterial")) : txt("Funcao");
    case "dizimistaFiel": return v("DizimistaFiel") == null ? null : v("DizimistaFiel") ? "sim" : "não";
    case "saida": {
      if (!txt("DataSaida") && !txt("MotivoSaida")) return null;
      const motivo = txt("MotivoSaida");
      const mostra = motivo && SAIDAS_DISCIPLINARES.has(motivo) && !podeDisciplina ? "motivo reservado" : motivo;
      return [txt("DataSaida"), mostra].filter(Boolean).join(" · ");
    }
    default: {
      const c = CAMPOS[chave];
      return c ? txt(c.colunas[0]) : null;
    }
  }
}

// As escolhas que vieram da tela: { campo: "FICA" | "SAI" } (ou o número da matrícula de uma das duas). Só os campos diferentes contam; o que não veio fica
// como a ficha que fica. Devolve { ok, escolhas, mensagem }.
function lerEscolhas(entrada, { fica, sai }) {
  if (entrada === undefined || entrada === null) return { ok: true, escolhas: {} };
  if (typeof entrada !== "object" || Array.isArray(entrada)) return { ok: false, mensagem: "Escolhas inválidas." };
  const escolhas = Object.create(null);
  for (const [k, v] of Object.entries(entrada)) {
    if (!ehCampo(k)) return { ok: false, mensagem: "Há um campo que não existe nas escolhas." };
    const lado = v === "FICA" || String(v) === String(fica) ? "FICA" : v === "SAI" || String(v) === String(sai) ? "SAI" : null;
    if (!lado) return { ok: false, mensagem: `Escolha inválida em ${CAMPOS[k].rotulo.toLowerCase()}.` };
    escolhas[k] = lado;
  }
  return { ok: true, escolhas };
}

// ---------------------------------------------------------------- o que fazer com as linhas das outras tabelas
// Quando a linha da ficha que sai NÃO cabe na que fica (um índice único: a mesma presença na mesma reunião, as duas no mesmo grupo...):
//  - DESCARTAR: dado de acesso, contador ou aviso, que não é história da pessoa — a linha da que sai é apagada (a da que fica continua);
//  - ARQUIVAR: o mesmo fato registrado duas vezes — a linha da que sai vai INTEIRA para JuncoesFichasArquivo (para conferir e desfazer) e sai da tabela;
//  - o resto BLOQUEIA a junção: as duas fichas têm algo EM ANDAMENTO que só uma pode ter (liderança, cargo em aberto, matrícula ativa...) — alguém da
//    secretaria encerra o da ficha que sai antes (a tela diz o quê).
const DESCARTAR = new Set(["MembroPins", "SenhasPessoa", "AcessoTentativas", "NotificacaoPreferencias", "Notificacoes", "ConquistasDesbloqueadas", "ConquistasEventos", "DesafiosWebAuthn", "AcessosPorEmail", "ApagamentoDoRol"]);
// A senha da pessoa e o PIN (login novo, 03/12/2026) são guardados presos à matrícula (o hash leva o número): os da ficha que sai nunca passam para a que fica
// (lá não confeririam nunca, e a linha ainda tiraria da pessoa a passagem pelo PIN ou pela senha antiga). São apagados antes do movimento, haja conflito ou
// não; a pessoa entra com a senha da ficha que fica ou cria a dela pelo "Esqueci a senha" ou pela senha provisória. Desfazer a junção não os devolve.
const APAGAR_DA_QUE_SAI = new Set(["SenhasPessoa", "MembroPins", "AcessosPorEmail", "ApagamentoDoRol"]);   // a fila do apagamento de quem saiu: a rotina diária a refaz
const ARQUIVAR = new Set(["Presencas", "RespostasEnquete", "PublicoEnqueteCustom", "MinisterioMenoresPoliticaAceites", "CodigoCondutaAceites", "EscalasAlocacoes",
  "EscalasEquipeMembros", "EbdTurmaProfessores", "OficiantesBatismo", "AFMTurmaAlunos", "CerimoniasComissaoUncao", "SaidaAprovacoes", "VinculosFamiliares",
  "CredenciamentosAssembleia", "ComunicacaoEntregas", "DeclaracoesConflitoInteresse", "EscalasRodizioGrupoMembros", "CpfLeituras",
  // passo 8 (19/11/2026): as duas fichas com a segunda via da carteirinha pedida: fica o pedido da que fica; o da que sai vai para o arquivo (desfazer devolve).
  // (O QR não entra aqui: os códigos da ficha que sai passam para a que fica e continuam valendo — o cartão já impresso das duas confere a mesma pessoa.)
  "CarteirinhasPedidos",
  // sobras (19/11/2026): as duas fichas servindo no mesmo ministério: fica o registro da que fica; o da que sai vai para o arquivo
  "MembrosMinisterios"]);
// As linhas que ligam uma ficha à OUTRA (um vínculo de família entre as duas, que viraria "a pessoa é parente de si mesma"): arquivadas, como acima.
const LIGACAO_ARQUIVAR = new Set(["VinculosFamiliares"]);
// Tabelas tratadas à parte pelo banco (antes do movimento geral): as pendências da dupla, os casos da Geral, a credencial, as sessões e as chaves de acesso.
const ESPECIAIS = new Set(["FichasPendencias", "CasosCadastroGeral", "CredenciaisEclesiasticas", "SessoesAtivas"]);
// Os pares de colunas da pessoa que não podem virar a MESMA pessoa (além dos CHECK "[A]<>[B]" que o banco já tem e que são lidos do catálogo): casada com
// ela mesma, as duas partes de uma mediação, pai e mãe da mesma criança, quem denunciou e quem foi denunciado.
const PARES_PROIBIDOS = {
  Casamentos: [["MembroId", "MembroConjugeId"]],
  MediacoesArbitragens: [["ParteAId", "ParteBId"]],
  ApresentacoesCrianca: [["MembroIdMae", "MembroIdPai"]],
  DenunciasOuvidoria: [["DenunciadoMembroId", "DenuncianteMembroId"]]
};
// Colunas de membro SEM chave estrangeira que também andam (as chaves de acesso do aparelho e os desafios da chave)
const COLUNAS_SEM_FK = [{ t: "ChavesAcesso", c: "MembroId" }, { t: "DesafiosWebAuthn", c: "MembroId" }];

// O nome de cada tabela na prévia (o que a secretaria entende). As que não estão aqui entram em "outros registros" — de propósito: o que é da disciplina, da
// proteção de menores, do cuidado pastoral ou da ouvidoria nunca aparece pelo nome a quem junta.
const ROTULOS = {
  Presencas: "presenças em reuniões", Dizimistas: "cadastro de dizimista", LancamentosTesouraria: "lançamentos da tesouraria", EbdAlunos: "matrícula na EBD",
  EbdTurmaProfessores: "professor da EBD", EscalasAlocacoes: "escalas", EscalasEquipeMembros: "equipes das escalas", EscalasIndisponibilidades: "indisponibilidades nas escalas",
  VinculosFamiliares: "vínculos de família", Casamentos: "casamentos", ApresentacoesCrianca: "apresentação de filhos", MarcosMembro: "marcos da vida espiritual",
  CandidatosBatismo: "candidato ao batismo", OficiantesBatismo: "oficiante de batismo", CartasTransito: "cartas", CertificadosEmitidos: "certificados",
  CredenciaisEclesiasticas: "credencial", CargosMinisteriaisHistorico: "histórico de cargos", Consagracoes: "consagrações", Lideranca: "acesso de liderança",
  SessoesAtivas: "sessões (encerradas)", TransferenciasCongregacao: "transferências", SolicitacoesEdicaoPessoa: "sugestões de alteração", CpfLeituras: "leituras do CPF",
  RespostasEnquete: "respostas de enquetes", PublicoEnqueteCustom: "público de enquetes", Notificacoes: "avisos", NotificacaoPreferencias: "preferências de aviso",
  PushInscricoesMembro: "avisos no celular", MembroPins: "PIN de acesso", SenhasPessoa: "senha de acesso", AcessosPorEmail: "envios do acesso por e-mail", ChavesAcesso: "chaves de acesso do aparelho", TermosAssinados: "termos assinados",
  ConsentimentosLGPD: "consentimentos (LGPD)", ComunicacaoConsentimentos: "consentimentos de comunicação", ComunicacaoEntregas: "comunicados recebidos",
  Matriculas_AFM: "matrícula na AFM", AFMTurmaAlunos: "turmas da AFM", TrilhaMatriculas: "trilhas de formação", VoluntariadoAdesoes: "adesões ao voluntariado",
  VoluntariosHabilitacao: "habilitação de voluntário", EventoOrganizadores: "organização de eventos", SetoresTecnicosMembros: "setores técnicos",
  FichasPendencias: "pendências de cadastro", PreCadastros: "pré-cadastros", Assentos: "assentos em órgãos", ComissaoMembros: "comissões",
  ConquistasDesbloqueadas: "conquistas", ConquistasEventos: "conquistas", AcessoTentativas: "tentativas de acesso", CodigosAcessoMembro: "códigos de acesso",
  LicencasCandidatura: "licença para candidatura", EnviosMissionarios: "envio missionário", ExtensaoEncarregados: "encarregado de Extensão",
  CarteirinhasQr: "QR da carteirinha", CarteirinhasImpressas: "carteirinhas impressas", CarteirinhasPedidos: "pedidos de segunda via da carteirinha",
  MembrosMinisterios: "ministérios onde serve"
};
// Os nomes nas mensagens de bloqueio (o que precisa ser encerrado antes)
const BLOQUEIO = {
  Lideranca: "as duas fichas têm acesso de liderança: encerre o da ficha que sai antes de juntar",
  CargosMinisteriaisHistorico: "as duas fichas têm um cargo em aberto no histórico de cargos: a Secretaria Geral corrige o da ficha que sai antes",
  Consagracoes: "as duas fichas têm um processo de consagração em andamento: conclua ou cancele o da ficha que sai",
  EbdAlunos: "as duas fichas estão matriculadas na EBD: tire a matrícula da ficha que sai antes",
  Matriculas_AFM: "as duas fichas têm matrícula automática na AFM: a Secretaria Geral corrige a da ficha que sai",
  CandidatosBatismo: "as duas fichas estão como candidatas ao batismo: tire a da ficha que sai",
  VoluntariosHabilitacao: "as duas fichas têm habilitação de voluntário: encerre a da ficha que sai",
  TransferenciasCongregacao: "há um pedido de transferência em andamento",
  EnviosMissionarios: "as duas fichas têm um envio missionário em andamento",
  TrilhaMatriculas: "as duas fichas estão na mesma trilha de formação em andamento: encerre a da ficha que sai",
  SetoresTecnicosMembros: "as duas fichas estão no mesmo Setor Técnico: encerre o vínculo da ficha que sai",
  ComissaoMembros: "as duas fichas estão na mesma comissão: encerre a da ficha que sai",
  SaidasDoRol: "as duas fichas já saíram do rol, cada uma com a sua carta: registre antes a volta de uma delas",
  EventoOrganizadores: "as duas fichas organizam o mesmo evento: tire a da ficha que sai"
};
const rotuloDaTabela = (t) => (Object.prototype.hasOwnProperty.call(ROTULOS, t) ? ROTULOS[t] : null);
const motivoDoBloqueio = (t) => (Object.prototype.hasOwnProperty.call(BLOQUEIO, t) ? BLOQUEIO[t] : "as duas fichas têm um registro que só uma pessoa pode ter (fale com a Secretaria Geral)");
function politicaDoConflito(tabela) {
  if (DESCARTAR.has(tabela)) return "DESCARTAR";
  if (ARQUIVAR.has(tabela)) return "ARQUIVAR";
  return "BLOQUEAR";
}

// A prévia agrupada para a tela: as tabelas com nome (ordenadas pela quantidade) e o resto somado em "outros registros". Nunca o nome de uma tabela sem rótulo.
function previaParaTela(contagens) {
  const comNome = new Map();
  let outros = 0;
  for (const { t, n } of contagens) {
    const r = rotuloDaTabela(t);
    if (r) comNome.set(r, (comNome.get(r) || 0) + n);
    else outros += n;
  }
  const itens = [...comNome.entries()].map(([rotulo, n]) => ({ rotulo, n })).sort((x, y) => y.n - x.n || x.rotulo.localeCompare(y.rotulo));
  if (outros) itens.push({ rotulo: "outros registros", n: outros });
  return itens;
}

// O texto para o nome comparável (sem acento e sem diferença de maiúscula; o banco usa a ordenação Latin1_General_CI_AI para o mesmo fim).
const chaveDoNome = (nome) => String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// O texto de uma pendência de cadastro para a tela (04/12/2026): a ficha mostrava a palavra crua ("NUMERO", "REPETIDA", "ARROLAMENTO"). O detalhe é o que a
// importação escreveu; a outra ficha da repetida só aparece com o número e o nome quando está no escopo de quem vê.
const TITULO_DA_PENDENCIA = { NUMERO: "Número a conferir", REPETIDA: "Ficha repetida", ARROLAMENTO: "Arrolamento a completar" };
const O_QUE_FAZER = {
  NUMERO: "Confira o número em Fichas repetidas → Números a conferir.",
  ARROLAMENTO: "Complete a situação, a data e a forma de entrada."
};
function textoDaPendencia({ tipo, detalhe, outra } = {}) {
  const t = Object.prototype.hasOwnProperty.call(TITULO_DA_PENDENCIA, tipo) ? tipo : null;
  if (!t) return "Pendência de cadastro: confira a ficha com a Secretaria.";
  const det = typeof detalhe === "string" && detalhe.trim() ? detalhe.trim() : null;
  if (t === "REPETIDA") {
    if (outra && outra.foraDoEscopo) return `Ficha repetida com uma ficha de fora do seu escopo. ${det ? `${det} ` : ""}A Secretaria Geral junta as fichas ou diz que não são a mesma pessoa.`;
    const com = outra && outra.matricula ? ` com a ${outra.matricula} (${outra.nome})` : "";
    return `Ficha repetida${com}. ${det ? `${det} ` : ""}Em Fichas repetidas: junte as fichas ou diga que não são a mesma pessoa.`;
  }
  return `${TITULO_DA_PENDENCIA[t]}. ${det || O_QUE_FAZER[t]}`;
}

// ================================================================ a tela "Fichas repetidas" da rodada 37 (r37-repetidas, aprovada em 08/12/2026)
// "dd/mm" de uma data AAAA-MM-DD (ou de um carimbo ISO); null se não for data.
function dataCurta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}` : null;
}
// Onde está a dupla: na MESMA congregação, em duas CONGREGACOES da mesma área, ou em AREAS diferentes (a ficha sem congregação ou sem área conta como de
// outra área: só a Secretaria Geral alcança as duas). Quem junta, por onde está.
function ondeEstaDupla({ congA, congB, areaA, areaB } = {}) {
  if (congA != null && Number(congA) === Number(congB)) return "MESMA";
  if (areaA != null && Number(areaA) === Number(areaB)) return "CONGREGACOES";
  return "AREAS";
}
const QUEM_JUNTA = Object.freeze({ MESMA: "CONGREGACAO", CONGREGACOES: "AREA", AREAS: "GERAL" });
// O texto do motivo, na linha da dupla (os textos do desenho aprovado).
function motivoDaDupla({ motivo, onde, areaNome, marcadaPor, marcadaEm } = {}) {
  if (motivo === "MARCADA") {
    const d = dataCurta(marcadaEm);
    return `${marcadaPor ? `marcada por ${marcadaPor}` : "marcada como repetida"}${d ? ` em ${d}` : ""}`;
  }
  const base = motivo === "NOME_PARECIDO" ? "mesmo nascimento, nome parecido" : onde === "MESMA" ? "mesmo nome e mesma data de nascimento" : "mesmo nome e nascimento";
  if (onde === "MESMA") return base;
  return `${base} · ${onde === "CONGREGACOES" ? `duas congregações da ${areaNome || "mesma área"}` : "áreas diferentes"}`;
}
// A ordem da lista: a Geral vê primeiro as duplas de áreas diferentes (que só ela junta); a área e a congregação, primeiro as que elas mesmas juntam (a que vai
// para a Secretaria Geral fica no fim). Depois, pelo nome.
function ordenarDuplas(itens, { geral = false } = {}) {
  const peso = geral ? (d) => (d.onde === "AREAS" ? 0 : 1) : (d) => (d.podeJuntar ? 0 : 1);
  const nome = (d) => chaveDoNome((d.pessoas && d.pessoas[0] && d.pessoas[0].nome) || "");
  return [...itens].sort((x, y) => peso(x) - peso(y) || nome(x).localeCompare(nome(y)));
}
// A nota da linha do número a conferir: o que a importação escreveu, dizendo que a pessoa ganhou o número novo (na própria ficha, que outra pessoa confere).
function notaDoNumero(detalhe, propria) {
  const d = typeof detalhe === "string" && detalhe.trim() ? detalhe.trim() : null;
  if (!d) return "Confira o número da matrícula.";
  const fim = propria ? ": outra pessoa da secretaria confere." : ": ganhou o número novo.";
  return /: confira o número\.$/.test(d) ? d.replace(/: confira o número\.$/, fim) : d;
}
// Os fatos do cartão "Conferindo o número" (o que a importação gravou na linha do arquivo). A outra ficha só aparece com o nome quando está no escopo de quem
// vê. `outras` = as outras linhas do arquivo com a mesma matrícula ({ matricula, nome, noEscopo }); `dono` = a ficha que já tinha o número do arquivo.
function fatosDoNumero({ matricula, motivo, matriculaArquivo, vezes, outras, dono } = {}) {
  const fatos = [{ rotulo: "Número novo", valor: `${matricula} · fica com ele` }];
  const arq = matriculaArquivo == null ? "" : String(matriculaArquivo).slice(0, 20);
  const pago = {
    ZERO: () => "0",
    VAZIA: () => "sem matrícula",
    INVALIDA: () => `${arq} (não é um número)`,
    REPETIDA_NO_ARQUIVO: () => `${arq}, que veio ${!(Number(vezes) > 2) ? "duas" : Number(vezes)} vezes`,
    DE_OUTRA_FICHA: () => `${arq}, que já era de outra ficha`
  };
  if (!Object.prototype.hasOwnProperty.call(pago, motivo)) return fatos;
  fatos.push({ rotulo: "No sistema pago", valor: pago[motivo]() });
  if (motivo === "REPETIDA_NO_ARQUIVO" && Array.isArray(outras) && outras.length) {
    const o = outras[0];
    const quem = o.noEscopo ? `${o.nome} · ${Number(o.matricula) === Number(arq) ? `ficou com a ${arq}` : `ganhou a ${o.matricula}`}` : "uma ficha de outra congregação";
    fatos.push({ rotulo: outras.length > 1 ? `As outras ${arq}` : `A outra ${arq}`, valor: `${quem}${outras.length > 1 ? ` · e mais ${outras.length - 1}` : ""}` });
  }
  if (motivo === "DE_OUTRA_FICHA" && dono) {
    fatos.push({ rotulo: `A ${arq}`, valor: dono.noEscopo ? `${dono.nome} · já tinha a ${arq}` : "é de uma ficha de outra congregação" });
  }
  return fatos;
}
// O cartão "Onde estão os N" da aba dos números a conferir (r37-repetidas): a Geral vê por área (a congregação sem área vale pelo próprio nome), a área vê
// por congregação. As três com mais números e as outras somadas numa linha só (sobrou uma, ela aparece com o nome); na primeira linha da Geral, a congregação
// com mais números daquela área. `grupos` = [{ area, congregacao, n }] (a contagem do banco, no escopo de quem vê).
const milhar = (n) => Number(n).toLocaleString("pt-BR");
function ondeEstaoOsNumeros(grupos, { geral = false } = {}) {
  const porLugar = new Map();
  for (const g of Array.isArray(grupos) ? grupos : []) {
    const n = Number(g && g.n) || 0;
    if (n <= 0) continue;
    const cong = (g.congregacao && String(g.congregacao)) || "Sem congregação";
    const rotulo = geral ? (g.area && String(g.area)) || cong : cong;
    const lugar = porLugar.get(rotulo) || { rotulo, area: geral && !!g.area, n: 0, congs: new Map() };
    lugar.n += n;
    lugar.congs.set(cong, (lugar.congs.get(cong) || 0) + n);
    porLugar.set(rotulo, lugar);
  }
  const ordem = [...porLugar.values()].sort((x, y) => y.n - x.n || porNumero({ nome: x.rotulo }, { nome: y.rotulo }));
  const linhas = ordem.length <= 4 ? ordem : ordem.slice(0, 3);
  const fatos = linhas.map((l, i) => {
    let valor = milhar(l.n);
    if (geral && i === 0 && l.congs.size > 1) {
      const [nome, n] = [...l.congs.entries()].sort((x, y) => y[1] - x[1] || porNumero({ nome: x[0] }, { nome: y[0] }))[0];
      valor += ` · ${nome} tem ${milhar(n)}`;
    }
    return { rotulo: l.rotulo, valor };
  });
  if (ordem.length > 4) {
    const resto = ordem.slice(3);
    const soAreas = resto.every((l) => l.area);
    fatos.push({ rotulo: `As outras ${resto.length}${soAreas ? " áreas" : ""}`, valor: milhar(resto.reduce((s, l) => s + l.n, 0)) });
  }
  return fatos;
}
// O estado de uma junção feita, para a lista "Junções feitas": PODE desfazer (até o dia `prazoAte`, faltando `faltamDias`), MEXEU (alguém mudou a ficha que
// ficou depois: a Geral desfaz assim mesmo, desde 17/12/2026, e vê o que mudou), OCUPADO (o número que saiu já foi dado a outra pessoa), PRAZO (passou dos dias, ou a limpeza já tirou o que a junção guardava) ou DESFEITA.
// Os dias contam no calendário de Brasília (shared/dataBrasilia.js); o prazo vale até a hora exata (a mesma conta do desfazer).
const { diaBrasilia: diaDeBrasilia } = require("./dataBrasilia");
function estadoDaJuncao({ situacao, juntadaEm, temArquivo, mexeu, numeroOcupado, hoje = new Date(), dias = 30 } = {}) {
  const fim = new Date(juntadaEm).getTime() + dias * 86400000;
  const agora = new Date(hoje).getTime();
  const prazoAte = Number.isFinite(fim) ? diaDeBrasilia(fim) : null;
  const aberto = Number.isFinite(fim) && fim > agora;
  const faltamDias = aberto ? Math.max(0, Math.round((Date.parse(prazoAte) - Date.parse(diaDeBrasilia(agora))) / 86400000)) : 0;
  if (situacao === "DESFEITA") return { estado: "DESFEITA", prazoAte, faltamDias: 0 };
  if (!temArquivo || !aberto) return { estado: "PRAZO", prazoAte, faltamDias: 0 };
  if (numeroOcupado) return { estado: "OCUPADO", prazoAte, faltamDias };
  if (mexeu) return { estado: "MEXEU", prazoAte, faltamDias };
  return { estado: "PODE", prazoAte, faltamDias };
}

// O registro reservado (processo disciplinar, abandono, medida cautelar, incidente de proteção). Fora da Secretaria Geral, a dupla que tem um deles se junta
// como qualquer outra e a resposta é a MESMA com e sem ele (#141, a decisão A do responsável, 17/12/2026; antes, desde a #111, essa dupla era só da
// Secretaria Geral): ele vai junto para a ficha que fica, sem a secretaria ver, e a Secretaria Geral recebe um aviso no sino para conferir (e desfazer em até
// 30 dias, se for o caso).
const RESERVADAS = new Set(["ProcessosDisciplinares", "ProcedimentosAbandono", "MedidasCautelares", "IncidenteEnvolvidos"]);
// A conta do que vai junto que a secretaria vê fora da Geral (a prévia da comparação, "Junções feitas" e a linha da junção no histórico da ficha): só as
// tabelas com nome (ROTULOS). As sem nome (o registro reservado, as tabelas filhas dele e o que é do cuidado pastoral, da ouvidoria, da proteção de menores)
// não entram nem como "outros registros": a resposta é a mesma com e sem elas (o portão de 17/12/2026). A Geral vê a conta inteira.
const soComNome = (contagens) => contagens.filter((x) => rotuloDaTabela(x.t) !== null);
// O aviso no sino da Secretaria Geral: quem juntou e as fichas, nunca que registro é.
function avisoDaJuncaoParaConferir({ quem, matricula, fica, sai }) {
  return { titulo: "Junção de fichas para conferir",
    mensagem: `${quem || "A secretaria"} (matrícula ${matricula}) juntou as fichas ${fica} e ${sai} (a ${sai} deixou de existir). Uma delas tinha registro que só a `
      + `Secretaria Geral vê; depois da junção, ele está na ${fica}. Confira logo em "Fichas repetidas": dá para desfazer em até 30 dias.` };
}

// Ao desfazer, como fica na ficha que ficou cada coluna que volta para a que sai (#201): a que tinha valor antes da junção volta a ele; a que estava vazia fica
// vazia, como era. As `perdidas` (o CPF de antes que não ficou guardado) não entram: têm o aviso delas.
function comoFicaAoDesfazer(voltam, antes, perdidas) {
  const resto = voltam.filter((col) => !perdidas.includes(col));
  const tinha = (col) => textoDaColuna((antes || {})[col]) !== null;
  return { aoDeAntes: resto.filter(tinha), semComoAntes: resto.filter((col) => !tinha(col)) };
}

module.exports = { CAMPOS, COLUNAS_FICHA, ENDERECO_COLUNAS, ehCampo, textoDaColuna, valorDoCampo, iguais, quemFica, podeEscolher, valorParaTela, lerEscolhas,
  DESCARTAR, APAGAR_DA_QUE_SAI, ARQUIVAR, LIGACAO_ARQUIVAR, ESPECIAIS, COLUNAS_SEM_FK, PARES_PROIBIDOS, politicaDoConflito, rotuloDaTabela, motivoDoBloqueio, previaParaTela, chaveDoNome, SAIDAS_DISCIPLINARES, textoDaPendencia,
  dataCurta, ondeEstaDupla, QUEM_JUNTA, motivoDaDupla, ordenarDuplas, notaDoNumero, fatosDoNumero, ondeEstaoOsNumeros, estadoDaJuncao, RESERVADAS, soComNome,
  avisoDaJuncaoParaConferir, camposDasColunas, rotulosDasColunas, comoFicaAoDesfazer, admissaoSoDaGeral, situacaoDaCompletada, congregacaoDoCargoDaQueSai };
