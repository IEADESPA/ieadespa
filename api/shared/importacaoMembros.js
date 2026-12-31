// shared/importacaoMembros.js (FASE 10, v10.1e, passo 9 de Membros, 21/11/2026; migração 185) — a IMPORTAÇÃO dos membros do sistema pago: as regras PURAS
// (sem banco; quem lê e grava é shared/importacaoMembrosDb.js).
//
// Decisões do responsável (18/11/2026):
//  - o arquivo: CSV com ';' e o cabeçalho MATRÍCULA;NOME;IGREJA;SEXO;NASCIMENTO;ESTADO CIVIL;E-MAIL;CELULAR;MÃE;PAI;CPF. A IGREJA vem "IEADESPA - <nome>";
//    o SEXO, FEMININO ou MASCULINO; o ESTADO CIVIL usa ".: NAO INFORMADO :." para vazio; há linhas incompletas; existe a matrícula 0;
//  - "IEADESPA - GERAL" é um cadastro errado (o da matrícula 0). Entrava SEM congregação; desde 24/11/2026 (G3, decisão dele: sem congregação não há
//    importação) a linha sem congregação (GERAL ou vazia) fica de fora, com o motivo, e a coluna da congregação é obrigatória;
//  - o arrolamento NÃO vem: quem entra fica com "Arrolamento a completar" (sem voto) e a pendência ARROLAMENTO — isso é do banco (importacaoMembrosDb.js);
//    (30/12/2026, #340) a planilha pode trazer a SITUAÇÃO: a linha que passa pelas regras de quem completa à mão (shared/arrolamento.js) entra já completa;
//    a que não passa, a de situação desconhecida e a possível repetida entram a completar, com o que veio e o aviso. Sem a coluna, nada muda;
//  - COLUNAS EXTRAS: reconhecidas pelo nome (sem acento, maiúscula ou pontuação), as desconhecidas ignoradas e mostradas; (23/11, a tela r27) a Secretaria
//    Geral pode trocar o campo de cada coluna, ou "não usar" (a escolha vem na prévia e é conferida aqui: mapearColunas);
//  - (22/11/2026) UMA VEZ SÓ, sem tela de diferenças. A matrícula do sistema pago é mantida; a repetida no arquivo ou zerada (vazia, que não é número)
//    entra com a próxima do sistema e a pendência NUMERO; a possível repetida (o mesmo CPF ou o mesmo nome e nascimento de outra linha ou ficha — a tela r27 —,
//    ou a mesma matrícula e a mesma pessoa no arquivo) entra com a pendência REPETIDA, para a secretaria juntar as fichas (ou dizer que não são a mesma);
//  - (22/11/2026, as regras da rodada 28) a matrícula que JÁ É de uma ficha do sistema (hoje só a 1 e a 2, completadas à mão) FICA DE FORA: a linha não entra
//    (o problema MATRICULA_JA_EXISTE) e a prévia mostra quantas são.
//
// O caminho: lerCsv (o texto vira linhas de células) → mapearColunas (cada coluna vira um campo, ou é ignorada) → lerLinha (cada linha vira os dados da ficha,
// com os PROBLEMAS — a linha não entra — e os AVISOS — a linha entra, sem o que estava errado) → classificar (com o que o banco já tem: a ficha da mesma
// matrícula, a ficha do mesmo CPF) → resumir (os números da prévia e os avisos gerais, sem dado pessoal).
const ficha = require("./fichaMembro");
const pre = require("./preCadastro");
const dadosUnicos = require("./dadosUnicos");
const arrolamento = require("./arrolamento");
const territorio = require("./territorio");
const { nomeSemNumero, numeroDaCongregacao, semMarcaDeSaida } = require("./estruturaIgrejas");

const LIMITE_TEXTO = 8 * 1024 * 1024;   // 8 milhões de letras (o arquivo real tem uns 5 mil membros: ~1 milhão)
const LIMITE_LINHAS = 20000;
const SALTO_MATRICULA = 1000;           // um salto maior que este entre duas matrículas seguidas do arquivo é "fora da sequência"

// ------------------------------------------------------------------ o texto do arquivo
// "Mãe" -> "MAE"; "E-mail" -> "E MAIL"; "Nº Matrícula" -> "N MATRICULA": sem acento, maiúscula, só letras e números com um espaço entre eles.
function chave(texto) {
  return String(texto == null ? "" : texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

// O separador do arquivo: o que mais aparece no cabeçalho (fora de aspas), entre ';', ',' e tabulação. Empate ou nenhum: ';' (o do sistema pago).
function separadorDe(primeiraLinha) {
  const conta = { ";": 0, ",": 0, "\t": 0 };
  let aspas = false;
  for (const ch of primeiraLinha) {
    if (ch === "\"") aspas = !aspas;
    else if (!aspas && Object.prototype.hasOwnProperty.call(conta, ch)) conta[ch]++;
  }
  if (conta[";"] >= conta[","] && conta[";"] >= conta["\t"]) return ";";
  return conta["\t"] > conta[","] ? "\t" : ",";
}

// Lê o CSV (RFC 4180): campos entre aspas podem ter o separador, quebra de linha e aspas dobradas (""). Aceita CRLF, LF e a marca BOM do começo.
// Devolve { separador, linhas: [{ numero, celulas }], aspas } — numero é a linha do arquivo onde o registro COMEÇA (o cabeçalho é a 1). aspas (revisão de
// 23/11, I1): o primeiro campo entre aspas que passou para a linha de baixo ({ linha onde a aspa abriu, fechou }), a aspa que ficou aberta na última
// linha sem a quebra no fim ({ linha, fechou: false, noFim: true }, revisão permanente de 27/11), ou null. Uma aspa sem fechar engolia as
// linhas seguintes num campo só, e as pessoas sumiam da prévia sem aviso; quem recusa o arquivo é prepararArquivo.
function lerCsv(texto) {
  let t = String(texto == null ? "" : texto);
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  const fimPrimeira = t.search(/\r?\n/);
  const separador = separadorDe(fimPrimeira < 0 ? t : t.slice(0, fimPrimeira));
  const linhas = [];
  let celulas = [], campo = "", aspas = false, numero = 1, inicio = 1, i = 0, abriu = 0, quebra = null;
  const fecharCampo = () => { celulas.push(campo); campo = ""; };
  const fecharLinha = () => { fecharCampo(); linhas.push({ numero: inicio, celulas }); celulas = []; };
  while (i < t.length) {
    const ch = t[i];
    if (aspas) {
      if (ch === "\"") {
        if (t[i + 1] === "\"") { campo += "\""; i += 2; continue; }
        aspas = false; i++; continue;
      }
      if (ch === "\n" || (ch === "\r" && t[i + 1] !== "\n")) { numero++; if (!quebra) quebra = { linha: abriu, fechou: false }; }
      campo += ch; i++; continue;
    }
    if (ch === "\"" && campo.trim() === "") { campo = ""; aspas = true; abriu = numero; i++; continue; }
    if (ch === separador) { fecharCampo(); i++; continue; }
    if (ch === "\r" && t[i + 1] === "\n") { i++; continue; }
    if (ch === "\n" || ch === "\r") { fecharLinha(); numero++; inicio = numero; i++; continue; }
    campo += ch; i++;
  }
  if (campo !== "" || celulas.length) fecharLinha();
  // revisão permanente de 27/11 (I1): a aspa que abre na ÚLTIMA linha, sem a quebra de linha no fim, não atravessa linha nenhuma, mas também não fecha: o resto
  // da linha (com o CPF) entrava calado num campo só (o nome, a mãe, a congregação). noFim: ela ficou aberta até o fim do arquivo, na mesma linha
  if (aspas && !quebra) quebra = { linha: abriu, fechou: false, noFim: true };
  // fechou = a aspa que atravessou a linha fechou depois (não é a que ficou aberta até o fim do arquivo)
  if (quebra && !(aspas && abriu === quebra.linha)) quebra.fechou = true;
  return { separador, linhas, aspas: quebra };
}

// ------------------------------------------------------------------ as colunas
// Cada campo da ficha e os nomes de coluna que o representam (já passados por chave()). As 11 do sistema pago primeiro; depois as da planilha mais completa
// que ele pode trazer (decisão 3: a data e a forma de entrada, o batismo, a escolaridade).
const COLUNAS = Object.freeze([
  { campo: "matricula", rotulo: "Matrícula", nomes: ["MATRICULA", "N MATRICULA", "NO MATRICULA", "NUMERO DA MATRICULA", "MATRICULA DO MEMBRO"], padrao: true, obrigatoria: true },
  { campo: "nome", rotulo: "Nome", nomes: ["NOME", "NOME COMPLETO", "NOME DO MEMBRO"], padrao: true, obrigatoria: true },
  // a congregação é obrigatória (G3, decisão dele de 24/11/2026: sem congregação não há importação)
  { campo: "igreja", rotulo: "Congregação", nomes: ["IGREJA", "CONGREGACAO", "CONGREGACAO ATUAL"], padrao: true, obrigatoria: true },
  { campo: "sexo", rotulo: "Sexo", nomes: ["SEXO"], padrao: true },
  { campo: "nascimento", rotulo: "Nascimento", nomes: ["NASCIMENTO", "DATA DE NASCIMENTO", "DATA NASCIMENTO", "DT NASCIMENTO", "DATA NASC"], padrao: true },
  { campo: "estadoCivil", rotulo: "Estado civil", nomes: ["ESTADO CIVIL", "EST CIVIL"], padrao: true },
  { campo: "email", rotulo: "E-mail", nomes: ["E MAIL", "EMAIL"], padrao: true },
  { campo: "celular", rotulo: "Celular", nomes: ["CELULAR", "TELEFONE", "FONE", "TELEFONE CELULAR", "WHATSAPP"], padrao: true },
  { campo: "mae", rotulo: "Mãe", nomes: ["MAE", "NOME DA MAE", "FILIACAO MAE"], padrao: true },
  { campo: "pai", rotulo: "Pai", nomes: ["PAI", "NOME DO PAI", "FILIACAO PAI"], padrao: true },
  { campo: "cpf", rotulo: "CPF", nomes: ["CPF", "N CPF", "NUMERO DO CPF"], padrao: true },
  { campo: "situacao", rotulo: "Situação", nomes: ["SITUACAO", "SITUACAO DO MEMBRO", "SITUACAO DA PESSOA"] },
  { campo: "admissao", rotulo: "Data de entrada", nomes: ["ADMISSAO", "DATA DE ADMISSAO", "DATA ADMISSAO", "MEMBRO DESDE", "DATA DE ENTRADA", "DATA DO ARROLAMENTO", "DATA DE ARROLAMENTO"] },
  { campo: "formaAdmissao", rotulo: "Forma de entrada", nomes: ["FORMA DE ADMISSAO", "TIPO DE ADMISSAO", "FORMA DE ENTRADA", "TIPO DE ARROLAMENTO", "FORMA DE ARROLAMENTO", "ARROLAMENTO"] },
  { campo: "batismo", rotulo: "Batismo nas águas", nomes: ["BATISMO", "DATA DE BATISMO", "DATA DO BATISMO", "DATA BATISMO", "BATISMO NAS AGUAS"] },
  { campo: "escolaridade", rotulo: "Escolaridade", nomes: ["ESCOLARIDADE", "GRAU DE INSTRUCAO", "INSTRUCAO"] },
  { campo: "rua", rotulo: "Rua", nomes: ["RUA", "LOGRADOURO", "ENDERECO"] },
  { campo: "numeroCasa", rotulo: "Número da casa", nomes: ["NUMERO", "NUMERO DA CASA"] },
  { campo: "complemento", rotulo: "Complemento", nomes: ["COMPLEMENTO"] },
  { campo: "bairro", rotulo: "Bairro", nomes: ["BAIRRO"] },
  { campo: "cidade", rotulo: "Cidade", nomes: ["CIDADE", "MUNICIPIO"] },
  { campo: "uf", rotulo: "UF", nomes: ["UF", "ESTADO"] },
  { campo: "cep", rotulo: "CEP", nomes: ["CEP"] }
]);
const CAMPO_POR_NOME = new Map(COLUNAS.flatMap((c) => c.nomes.map((n) => [n, c])));
const CAMPO_POR_CODIGO = new Map(COLUNAS.map((c) => [c.campo, c]));
// o catálogo para a tela (o select de cada coluna): o campo, o rótulo e se é uma das 11 colunas de sempre do sistema pago (a outra é "a mais")
const CAMPOS = Object.freeze(COLUNAS.map((c) => Object.freeze({ campo: c.campo, rotulo: c.rotulo, padrao: c.padrao === true })));

// O cabeçalho vira o mapa { campo: índice da coluna }. A coluna desconhecida é ignorada (e mostrada); a segunda coluna do mesmo campo também.
// `escolha` (a tela, 23/11): um campo (ou null = "não usar") para CADA coluna do cabeçalho, na ordem; substitui o reconhecimento pelo nome. Escolha que não bate com
// o arquivo (outro número de colunas, campo que não existe, o mesmo campo em duas colunas) devolve { erro }. Sem matrícula ou sem nome, o arquivo não serve.
// `lista`: todas as colunas do cabeçalho, na ordem, com o campo ligado (ou null) — é o mapa que a tela mostra.
function mapearColunas(cabecalho, escolha) {
  const mapa = Object.create(null);
  const reconhecidas = [], ignoradas = [], lista = [];
  const cab = cabecalho || [];
  if (escolha != null) {
    if (!Array.isArray(escolha) || escolha.length !== cab.length) return { erro: "O mapa das colunas não bate com este arquivo. Escolha o arquivo de novo." };
    for (const campo of escolha) {
      if (campo === null) continue;
      if (typeof campo !== "string" || !CAMPO_POR_CODIGO.has(campo)) return { erro: "O mapa das colunas tem um campo que não existe. Escolha o arquivo de novo." };
    }
  }
  cab.forEach((bruto, indice) => {
    const nome = String(bruto == null ? "" : bruto).trim().slice(0, 80);
    const c = escolha != null ? (escolha[indice] === null ? null : CAMPO_POR_CODIGO.get(escolha[indice])) : CAMPO_POR_NOME.get(chave(nome));
    let motivo = null;
    if (!c) motivo = escolha != null ? "não usar" : "desconhecida";
    else if (mapa[c.campo] !== undefined) motivo = `repetida (já há a coluna de ${c.rotulo.toLowerCase()})`;
    if (motivo) {
      if (escolha != null && c) return;   // o mesmo campo em duas colunas: tratado abaixo (erro)
      if (nome || escolha != null) ignoradas.push({ indice, coluna: nome, motivo });
      lista.push({ indice, coluna: nome, campo: null });
      return;
    }
    mapa[c.campo] = indice;
    reconhecidas.push({ indice, coluna: nome, campo: c.campo, rotulo: c.rotulo });
    lista.push({ indice, coluna: nome, campo: c.campo });
  });
  if (escolha != null) {
    const usados = escolha.filter((x) => x !== null);
    const dobrado = usados.find((x, i) => usados.indexOf(x) !== i);
    if (dobrado) return { erro: `Duas colunas estão ligadas ao mesmo campo (${CAMPO_POR_CODIGO.get(dobrado).rotulo.toLowerCase()}). Escolha “não usar” em uma delas.` };
  }
  const faltando = COLUNAS.filter((c) => c.obrigatoria && mapa[c.campo] === undefined).map((c) => c.rotulo);
  return { mapa, reconhecidas, ignoradas, faltando, lista };
}

// ------------------------------------------------------------------ os valores de cada célula
// As datas: dd/mm/aaaa (também d/m/aaaa e com "-" ou "."), com ou sem a hora; aaaa-mm-dd. Devolve AAAA-MM-DD ou null (vazio) ou false (inválida).
function lerData(v, hojeISO) {
  const t = String(v == null ? "" : v).trim();
  if (!t) return null;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T].*)?$/.exec(t);
  let iso = null;
  if (m) iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/.exec(t))) iso = `${m[1]}-${m[2]}-${m[3]}`;
  if (!iso || !pre.dataNoCalendario(iso)) return false;
  if (iso < "1900-01-01" || (hojeISO && iso > hojeISO)) return false;
  return iso;
}

// O sexo: FEMININO/F e MASCULINO/M. Vazio -> null; outro -> false.
function lerSexo(v) {
  const k = chave(v);
  if (!k) return null;
  if (k === "F" || k === "FEMININO") return "F";
  if (k === "M" || k === "MASCULINO") return "M";
  return false;
}

// O estado civil do sistema pago ("SOLTEIRO(A)", "CASADA", ".: NAO INFORMADO :.") -> o código da ficha. Não informado -> null; desconhecido -> false.
function lerEstadoCivil(v) {
  const k = chave(v);
  if (!k || k === "NAO INFORMADO") return null;
  if (k.startsWith("SOLTEIR")) return "SOLTEIRO";
  if (k.startsWith("CASAD")) return "CASADO";
  if (k.startsWith("VIUV")) return "VIUVO";
  if (k.startsWith("DIVORCIAD")) return "DIVORCIADO";
  if (k === "UNIAO ESTAVEL" || k.startsWith("UNIAO ESTAVEL ")) return "UNIAO_ESTAVEL";
  return false;
}

// A forma de entrada (as da ficha: edicaoFicha.js). Vazio -> null; desconhecida -> false.
function lerFormaAdmissao(v) {
  const k = chave(v);
  if (!k) return null;
  if (k.startsWith("BATISMO")) return "BATISMO";
  if (k.startsWith("CARTA")) return "CARTA_MUDANCA";
  if (k.startsWith("RECONCILIA")) return "RECONCILIACAO";
  if (k.startsWith("ACLAMA")) return "ACLAMACAO";
  return false;
}

// O endereço em linhas (#340), pelas regras da ficha (shared/territorio.js), uma parte de cada vez: a que não serve sai sozinha. O bairro vem por último, porque
// a regra pede a cidade e a UF com ele. Devolve { endereco (null: nenhuma parte), faltou }.
const PARTES_ENDERECO = [["logradouro", "rua"], ["numero", "numeroCasa"], ["complemento", "complemento"], ["cidade", "cidade"], ["uf", "uf"], ["cep", "cep"], ["bairroTexto", "bairro"]];
function lerEndereco(cel) {
  const partes = {};
  let faltou = false;
  for (const [parte, coluna] of PARTES_ENDERECO) {
    const v = cel(coluna);
    if (!v) continue;
    const r = territorio.validarEnderecoPartes({ [parte]: v, ...(parte === "bairroTexto" ? { cidade: partes.cidade, uf: partes.uf } : {}) });
    if (r.valido) partes[parte] = r.partes[parte]; else faltou = true;
  }
  return { endereco: Object.keys(partes).length ? partes : null, faltou };
}

// A situação (#340): em comunhão, sem comunhão ou congregado. Vazia -> null; desconhecida -> false.
function lerSituacao(v) {
  const k = chave(v);
  if (!k) return null;
  return arrolamento.SITUACOES.find((s) => chave(s) === k) || false;
}

// A escolaridade, pelo rótulo ("Médio completo") ou pelo código ("MEDIO_COMPLETO"). Vazio -> null; desconhecida -> false.
const ESCOLARIDADE_POR_CHAVE = new Map(ficha.ESCOLARIDADES.flatMap((e) => [[chave(e.rotulo), e.codigo], [chave(e.codigo), e.codigo]]));
function lerEscolaridade(v) {
  const k = chave(v);
  if (!k) return null;
  return ESCOLARIDADE_POR_CHAVE.get(k) || false;
}

// O CPF: só os dígitos; o zero da frente que a planilha comeu (8 a 10 dígitos) volta, e o número tem de ser válido pelos dígitos. Vazio -> null; inválido -> false.
function lerCpf(v) {
  const d = ficha.soDigitos(String(v == null ? "" : v).trim());
  if (!d) return null;
  if (d.length < 8 || d.length > 11) return false;
  const cpf = d.padStart(11, "0");
  return ficha.cpfValido(cpf) ? cpf : false;
}

// O celular: a régua de todos os caminhos (shared/dadosUnicos.js, lerCelular; reconferência de 09/12/2026): só os números com o DDD (10 ou 11), sem o +55 e
// sem o 0. A planilha pode trazer texto junto ("91 98888-7777 zap"): a pessoa entra só com os números. Sem número nenhum -> null (vazio, como sempre, sem
// aviso); com números que não dão um celular com o DDD -> false (entra sem ele, com o aviso CELULAR_INVALIDO na conferência).
function lerCelular(v) {
  const t = String(v == null ? "" : v);
  if (!dadosUnicos.soDigitos(t)) return null;
  const r = dadosUnicos.lerCelular(t);
  return r.ok && r.valor ? r.valor : false;
}

// A matrícula: número inteiro positivo (zeros à esquerda saem). 0 -> { zero }; vazia -> { vazia }; outro texto -> { invalida }.
function lerMatricula(v) {
  const t = String(v == null ? "" : v).trim();
  if (!t) return { vazia: true, texto: "" };
  if (!/^\d{1,9}$/.test(t)) return { invalida: true, texto: t.slice(0, 20) };
  const n = Number(t);
  return n === 0 ? { zero: true, texto: t } : { numero: n, texto: t };
}

// A congregação do arquivo: "IEADESPA - Vila Nova" -> "VILA NOVA" (a chave). "IEADESPA - GERAL" e vazio -> sem congregação: a linha fica de fora (G3, decisão
// dele de 24/11/2026, que troca a de 18/11: sem congregação não há importação).
const PREFIXO_IGREJA = /^\s*IEADESPA\s*[-–—:]\s*/i;
function chaveDaIgreja(v) {
  const t = String(v == null ? "" : v).trim();
  return chave(t.replace(PREFIXO_IGREJA, ""));
}

// #333 (30/12/2026): quando uma congregação sai, as outras descem um número, e a planilha pode ser de antes ("13 - Peniel", hoje "12 - Peniel"). A
// congregação se acha pelo NOME, sem o número; o número sozinho nunca decide.
const NUMERO_NA_FRENTE = /^\s*(?:n[ºo°.]*\s*)?(\d{1,4})\s*[-–—.:)]+\s*(?=\S)/i;
const SO_NUMERO = /^(?:(?:N|NO|NUMERO|CONGREGACAO|IGREJA) )*\d{1,4}$/;
/** -> { achada } | { problema }, e o que a prévia conta: outroNumero (o número escrito não é o de hoje), mesmoNome (há outra, que já saiu, com esse nome) */
function acharCongregacao(congregacoes, v) {
  const inteira = chaveDaIgreja(v);
  if (!inteira || inteira === "GERAL") return { problema: "SEM_CONGREGACAO" };
  const bruto = String(v).trim().replace(PREFIXO_IGREJA, "");
  const das = (k) => (congregacoes && congregacoes.get(k)) || [];
  const semTraco = /^(?:NO? )?(\d{1,4}) (?=.)/.exec(inteira);
  let todas = das(chave(bruto.replace(NUMERO_NA_FRENTE, "")));
  let numero = (NUMERO_NA_FRENTE.exec(bruto) || [])[1];
  if (/^\d+$/.test(inteira) || (!todas.length && SO_NUMERO.test(inteira))) return { problema: "CONGREGACAO_SO_NUMERO" };
  if (!todas.length && semTraco) { todas = das(inteira.slice(semTraco[0].length)); numero = semTraco[1]; }
  if (!todas.length) return { problema: "CONGREGACAO_NAO_ENCONTRADA" };
  // o mesmo nome numa aberta e numa que saiu: vale a aberta. Duas abertas: só o nome inteiro desempata, e só se a numeração nunca mudou
  let abertas = todas.filter((c) => c.ativa && !c.excluida);
  if (abertas.length > 1 && (!numero || !congregacoes.numeracaoMudou)) {
    const iguais = abertas.filter((c) => chave(c.nome) === inteira);
    if (iguais.length === 1) abertas = iguais;
  }
  if (abertas.length > 1) return { problema: "CONGREGACAO_AMBIGUA" };
  if (!abertas.length) return { problema: todas.some((c) => c.excluida) ? "CONGREGACAO_EXCLUIDA" : "CONGREGACAO_INATIVA" };
  const achada = abertas[0];
  return { achada, outroNumero: !!numero && achada.numero != null && Number(numero) !== achada.numero, mesmoNome: todas.some((c) => !c.ativa || c.excluida) };
}

// ------------------------------------------------------------------ os motivos (o que a tela e a lista para baixar mostram)
const PROBLEMAS = Object.freeze({
  SEM_NOME: "Sem nome",
  NOME_INVALIDO: "O nome tem caracteres que não podem ser usados ou passa de 200 letras",
  CONGREGACAO_NAO_ENCONTRADA: "A congregação não existe no sistema (confira o nome)",
  CONGREGACAO_INATIVA: "A congregação está desativada no sistema",
  // #333 (30/12/2026): a congregação que a Geral excluiu não recebe ninguém
  CONGREGACAO_EXCLUIDA: "A congregação foi excluída do sistema: corrija a congregação na planilha, ou peça à Secretaria Geral para trazê-la de volta em Estrutura, "
    + "Áreas e números",
  CONGREGACAO_AMBIGUA: "Duas congregações do sistema têm esse nome, e o número não basta para saber qual é: mude o nome de uma delas no sistema e na planilha",
  CONGREGACAO_SO_NUMERO: "A planilha só traz o número da congregação, e a numeração pode ter mudado: escreva o nome",
  SEM_CONGREGACAO: "Sem congregação (no arquivo: GERAL ou vazio): fica de fora. Ponha a congregação na planilha e faça a prévia de novo, ou continue sem esta linha",
  COLUNAS_A_MAIS: "A linha tem mais colunas que o cabeçalho (um ';' no meio de um nome?)",
  MATRICULA_JA_EXISTE: "A matrícula já é de uma ficha do sistema: fica de fora (essa ficha se completa à mão)",
  // #124 (04/12/2026, "tudo trava"): o nome completo não repete — a 2ª ficha não nasce; a secretaria confere se é a mesma pessoa ou corrige o nome
  NOME_REPETIDO_NO_ARQUIVO: "O mesmo nome completo de outra linha do arquivo (a de matrícula menor fica): o nome não pode repetir, então esta fica de fora. "
    + "Confira se é a mesma pessoa; se não for, corrija o nome e cadastre à mão",
  NOME_EM_OUTRA_FICHA: "O nome completo já é de uma ficha do sistema: o nome não pode repetir, então esta fica de fora. Confira se é a mesma pessoa; se não for, "
    + "corrija o nome e cadastre à mão",
  // na hora de gravar (não na prévia): o banco recusou a linha sempre, e o resto da importação seguiu sem ela (shared/importacaoMembrosDb.js, revisão de 23/11)
  ERRO_AO_GRAVAR: "O sistema não conseguiu gravar esta linha na importação: ficou de fora (confira os dados e cadastre à mão)",
  // a importação que parou e passou do prazo da guarda dos dados (G2, revisão de 24/11): a rotina deixa de fora as linhas que faltavam (importacaoMembrosDb)
  NAO_TERMINOU: "A importação parou e não terminou no prazo da guarda dos dados: esta linha ficou de fora (entra na importação das linhas que faltaram, que é "
    + "uma vez só, ou se cadastra à mão)",
  // o mesmo motivo, na lista e no CSV da importação de antes, depois que a importação das linhas que faltaram foi feita: a linha achada no arquivo dela e a
  // que não veio (resumo.resto.linhasNaoAchadas do resto); e o de quem faltou no PRÓPRIO resto que parou (importacaoMembrosDb.listar e csv)
  NAO_TERMINOU_FOI_NO_RESTO: "A importação parou e não terminou no prazo da guarda dos dados: esta linha ficou de fora e foi achada no arquivo da importação das "
    + "linhas que faltaram (confira na lista dela se a pessoa entrou; se não, cadastre à mão)",
  NAO_TERMINOU_FORA_DO_RESTO: "A importação parou e não terminou no prazo da guarda dos dados: esta linha ficou de fora e não veio no arquivo da importação das "
    + "linhas que faltaram, que já foi feita e é uma vez só (cadastre à mão)",
  NAO_TERMINOU_NO_RESTO: "A importação das linhas que faltaram parou e não terminou no prazo da guarda dos dados: esta linha ficou de fora (cadastre à mão; não há "
    + "outra importação)"
});
const AVISOS = Object.freeze({
  MATRICULA_ZERO: "Matrícula 0: entra com a próxima matrícula do sistema",
  SEM_MATRICULA: "Sem matrícula: entra com a próxima matrícula do sistema",
  MATRICULA_INVALIDA: "A matrícula não é um número: entra com a próxima do sistema",
  MATRICULA_REPETIDA_NO_ARQUIVO: "A mesma matrícula de outra linha do arquivo: entra com a próxima do sistema",
  MESMA_PESSOA_NO_ARQUIVO: "Parece a mesma pessoa de outra linha do arquivo (a mesma matrícula): marcada como possível ficha repetida",
  // na importação das linhas que faltaram (G2): a matrícula do arquivo foi tomada depois (a importação de antes, um cadastro novo)
  MATRICULA_DE_OUTRA_FICHA: "A matrícula já é de outra ficha do sistema: entra com a próxima do sistema",
  MESMA_PESSOA_EM_OUTRA_FICHA: "Parece a mesma pessoa da ficha que tem essa matrícula: marcada como possível ficha repetida",
  CPF_REPETIDO_NO_ARQUIVO: "O mesmo CPF de outra linha do arquivo: entra sem o CPF, marcada como possível ficha repetida",
  CPF_EM_OUTRA_FICHA: "O CPF já está em outra ficha do sistema: entra sem o CPF, marcada como possível ficha repetida",
  // (até 04/12/2026; ficam para as listas das prévias de antes: desde a #124, o nome igual fica de fora — NOME_REPETIDO_NO_ARQUIVO e NOME_EM_OUTRA_FICHA)
  NOME_NASCIMENTO_NO_ARQUIVO: "O mesmo nome e nascimento de outra linha do arquivo: marcada como possível ficha repetida",
  NOME_NASCIMENTO_EM_OUTRA_FICHA: "O mesmo nome e nascimento de uma ficha do sistema: marcada como possível ficha repetida",
  // #124: a família que divide o celular ou o e-mail — o 1º (a menor matrícula do arquivo) fica com ele; os outros entram sem ele, para a secretaria completar
  EMAIL_REPETIDO_NO_ARQUIVO: "O mesmo e-mail de outra linha do arquivo (a de matrícula menor fica com ele): entra sem o e-mail",
  EMAIL_EM_OUTRA_FICHA: "O e-mail já é de uma ficha do sistema: entra sem o e-mail",
  CELULAR_REPETIDO_NO_ARQUIVO: "O mesmo celular de outra linha do arquivo (a de matrícula menor fica com ele): entra sem o celular",
  CELULAR_EM_OUTRA_FICHA: "O celular já é de uma ficha do sistema: entra sem o celular",
  CPF_INVALIDO: "CPF inválido: entra sem o CPF",
  NASCIMENTO_INVALIDO: "Data de nascimento inválida: entra sem ela",
  SEXO_DESCONHECIDO: "Sexo não reconhecido: entra sem ele",
  ESTADO_CIVIL_DESCONHECIDO: "Estado civil não reconhecido: entra sem ele",
  EMAIL_INVALIDO: "E-mail inválido: entra sem ele",
  CELULAR_INVALIDO: "Celular inválido (com DDD, 10 ou 11 números): entra sem ele",
  MAE_INVALIDA: "Nome da mãe inválido: entra sem ele",
  PAI_INVALIDO: "Nome do pai inválido: entra sem ele",
  ADMISSAO_INVALIDA: "Data de entrada inválida: entra sem ela",
  FORMA_ADMISSAO_DESCONHECIDA: "Forma de entrada não reconhecida: entra sem ela",
  BATISMO_INVALIDO: "Data de batismo inválida: entra sem ela",
  ENDERECO_EM_PARTE: "Uma parte do endereço não serviu e não entra (o CEP tem 8 números, a UF é a sigla, e o bairro pede a cidade e a UF); o resto entra",
  SITUACAO_DESCONHECIDA: "Situação não reconhecida: entra em “Arrolamento a completar”",
  SITUACAO_INCOMPLETA: "A situação veio, mas a forma ou a data de entrada não serve para ela (o membro precisa das duas; o congregado, de nenhuma): entra em "
    + "“Arrolamento a completar”, com o que veio",
  SITUACAO_REPETIDA: "Possível ficha repetida: entra em “Arrolamento a completar”, mesmo com a situação na planilha",
  ESCOLARIDADE_DESCONHECIDA: "Escolaridade não reconhecida: entra sem ela"
});
const textoDe = (codigo) => PROBLEMAS[codigo] || AVISOS[codigo] || codigo;

// ------------------------------------------------------------------ uma linha
// celulas: as células da linha; mapa: o de mapearColunas; congregacoes: Map(chave do nome -> [{ congregacaoId, nome, ativa }]); hojeISO: para as datas.
// Devolve { dados, matricula: { numero | zero | vazia | invalida, texto }, problemas: [], avisos: [] }.
function lerLinha(celulas, mapa, { congregacoes, hojeISO, colunasCabecalho }) {
  const cel = (campo) => (mapa[campo] === undefined ? "" : String(celulas[mapa[campo]] == null ? "" : celulas[mapa[campo]]).trim());
  const problemas = [], avisos = [];
  const dados = {};

  if (colunasCabecalho && celulas.length > colunasCabecalho && celulas.slice(colunasCabecalho).some((c) => String(c).trim() !== "")) problemas.push("COLUNAS_A_MAIS");

  const nome = pre.lerNome(cel("nome").replace(/\s+/g, " "));
  if (!nome.ok) problemas.push("NOME_INVALIDO");
  else if (!nome.valor) problemas.push("SEM_NOME");
  dados.nome = nome.ok ? nome.valor : null;

  const matricula = lerMatricula(cel("matricula"));

  dados.igrejaArquivo = cel("igreja").slice(0, 150) || null;
  dados.congregacaoId = null;
  const cong = acharCongregacao(congregacoes, cel("igreja"));
  if (cong.problema) problemas.push(cong.problema);
  else dados.congregacaoId = cong.achada.congregacaoId;

  const valor = (lido, aviso) => { if (lido === false) { avisos.push(aviso); return null; } return lido; };
  dados.sexo = valor(lerSexo(cel("sexo")), "SEXO_DESCONHECIDO");
  dados.dataNascimento = valor(lerData(cel("nascimento"), hojeISO), "NASCIMENTO_INVALIDO");
  dados.estadoCivil = valor(lerEstadoCivil(cel("estadoCivil")), "ESTADO_CIVIL_DESCONHECIDO");
  const email = pre.lerEmail(cel("email"));
  dados.email = email.ok ? email.valor : valor(false, "EMAIL_INVALIDO");
  dados.telefone = valor(lerCelular(cel("celular")), "CELULAR_INVALIDO");
  const mae = ficha.lerNomeFiliacao(cel("mae"), "da mãe");
  dados.nomeMae = mae.ok ? mae.nome : valor(false, "MAE_INVALIDA");
  const pai = ficha.lerNomeFiliacao(cel("pai"), "do pai");
  dados.nomePai = pai.ok ? pai.nome : valor(false, "PAI_INVALIDO");
  dados.cpf = valor(lerCpf(cel("cpf")), "CPF_INVALIDO");
  dados.dataAdmissao = valor(lerData(cel("admissao"), hojeISO), "ADMISSAO_INVALIDA");
  dados.formaAdmissao = valor(lerFormaAdmissao(cel("formaAdmissao")), "FORMA_ADMISSAO_DESCONHECIDA");
  dados.dataBatismo = valor(lerData(cel("batismo"), hojeISO), "BATISMO_INVALIDO");
  dados.escolaridade = valor(lerEscolaridade(cel("escolaridade")), "ESCOLARIDADE_DESCONHECIDA");
  const end = lerEndereco(cel);
  dados.endereco = end.endereco;
  if (end.faltou) avisos.push("ENDERECO_EM_PARTE");
  dados.situacao = valor(lerSituacao(cel("situacao")), "SITUACAO_DESCONHECIDA");
  if (dados.situacao) {
    // a mesma regra de quem completa à mão; a célula que não deu para ler vai como veio, para não passar por vazia (o congregado com uma data ilegível)
    const certa = arrolamento.validarCompletar({ situacao: dados.situacao, formaAdmissao: dados.formaAdmissao || cel("formaAdmissao"), dataAdmissao: dados.dataAdmissao || cel("admissao") },
      { hoje: hojeISO, nascimento: dados.dataNascimento });
    if (!certa.ok) dados.situacao = valor(false, "SITUACAO_INCOMPLETA");
  }

  return { dados, matricula, problemas, avisos, ...(cong.outroNumero ? { outroNumero: true } : {}), ...(cong.mesmoNome ? { mesmoNome: true } : {}) };
}

// ------------------------------------------------------------------ o arquivo inteiro (sem o banco)
// Devolve { erro } (o arquivo não serve) ou { separador, colunas, linhas: [{ linha, dados, matricula, problemas, avisos }], vazias, totalColunas } — as linhas
// vazias ficam de fora (e são contadas). `escolha`: o mapa das colunas escolhido na tela (mapearColunas); sem ela, cada coluna é reconhecida pelo nome.
function prepararArquivo(texto, { congregacoes, hojeISO, escolha }) {
  if (typeof texto !== "string" || !texto.trim()) return { erro: "O arquivo está vazio." };
  if (texto.length > LIMITE_TEXTO) return { erro: "O arquivo é grande demais (mais de 8 milhões de letras). Divida em partes." };
  if (texto.includes("�")) return { erro: "O arquivo tem letras que não puderam ser lidas (acentos trocados por “�”). Salve o arquivo de novo como CSV (UTF-8 ou Windows) e tente outra vez." };
  const { separador, linhas, aspas } = lerCsv(texto);
  if (!linhas.length) return { erro: "O arquivo está vazio." };
  // ninguém some calado (revisão de 23/11, I1): o campo entre aspas que atravessa a linha engoliria as pessoas de baixo; o arquivo inteiro volta, com a linha
  if (aspas && aspas.noFim) return { erro: `A linha ${aspas.linha} do arquivo abre aspas (") e não fecha: o resto dessa linha entraria num campo só. Corrija essa linha na planilha e mande o arquivo de novo.` };
  if (aspas && !aspas.fechou) return { erro: `A linha ${aspas.linha} do arquivo abre aspas (") e não fecha: as pessoas das linhas de baixo sumiriam da prévia. Corrija essa linha na planilha e mande o arquivo de novo.` };
  if (aspas) return { erro: `A linha ${aspas.linha} do arquivo tem um campo entre aspas que passa para a linha de baixo: as pessoas dessas linhas sumiriam da prévia. Corrija essa linha na planilha e mande o arquivo de novo.` };
  const [cab, ...resto] = linhas;
  const colunas = mapearColunas(cab.celulas, escolha);
  if (colunas.erro) return { erro: colunas.erro };
  if (colunas.faltando.length) {
    // o mapa vai junto (só os nomes das colunas): a tela mostra e a Geral liga a coluna que falta
    return { erro: `O arquivo não tem a coluna de ${colunas.faltando.map((f) => f.toLowerCase()).join(" nem a de ")}. A primeira linha precisa ser o cabeçalho (MATRÍCULA;NOME;IGREJA;...).`,
      colunas: { lista: colunas.lista, escolhidas: escolha != null }, totalColunas: cab.celulas.length };
  }
  const corpo = resto.filter((l) => l.celulas.some((c) => String(c).trim() !== ""));
  if (!corpo.length) return { erro: "O arquivo só tem o cabeçalho: nenhuma pessoa para importar." };
  if (corpo.length > LIMITE_LINHAS) return { erro: `O arquivo passa de ${LIMITE_LINHAS.toLocaleString("pt-BR")} pessoas. Divida em partes.` };
  const opcoes = { congregacoes, hojeISO, colunasCabecalho: cab.celulas.length };
  return {
    separador,
    colunas: { reconhecidas: colunas.reconhecidas, ignoradas: colunas.ignoradas, lista: colunas.lista, escolhidas: escolha != null },
    linhas: corpo.map((l) => ({ linha: l.numero, ...lerLinha(l.celulas, colunas.mapa, opcoes) })),
    vazias: resto.length - corpo.length,
    totalColunas: cab.celulas.length
  };
}

// ------------------------------------------------------------------ com o que o banco já tem
// "A mesma pessoa": o mesmo CPF (os dois com CPF) ou nomes parecidos (preCadastro.nomesParecidos: iguais, ou o mesmo primeiro e o mesmo último nome).
function mesmaPessoa(a, b) {
  if (a.cpf && b.cpf) return a.cpf === b.cpf;
  return pre.nomesParecidos(a.nome, b.nome);
}

// Decide o que acontece com cada linha. `fichasPorMatricula`: Map(matrícula -> { nome, cpf }) das fichas que já existem com as matrículas do arquivo;
// `fichasPorCpf`: Map(cpf -> matrícula) das fichas que já existem com os CPFs do arquivo. Muda as linhas no lugar e devolve a mesma lista; cada linha ganha:
//   acao: NOVA | PROBLEMA; matriculaNumero (a do arquivo, quando serve); numeroNovo + motivoNumero (pendência NUMERO); repetidaLinha / repetidaMembro (a
//   linha anterior ou a ficha de que ela pode ser repetida: pendência REPETIDA).
// A matrícula que JÁ É de uma ficha do sistema (as regras da rodada 28, 22/11/2026): a linha fica de fora (o problema MATRICULA_JA_EXISTE), seja quem for —
// a ficha de lá continua como está e se completa à mão. O resto entra uma vez só, marcado (NUMERO, REPETIDA) para a secretaria acertar.
// #124 (04/12/2026): `fichasPorNome` (Map(chaveNome -> matrícula)), `fichasPorEmail` e `fichasPorTelefone` (Map(chave normalizada -> matrícula)): as fichas do
// sistema com o mesmo nome completo, e-mail ou celular de alguma linha. O nome igual fica de fora (PROBLEMA); o e-mail e o celular entram vazios.
// `continuacao` (G2, a importação só das linhas que faltaram): a matrícula do arquivo pode ter sido tomada DEPOIS da importação de antes (por ela mesma, quando
// a linha repetia a matrícula de outra que entrou, ou por um cadastro novo). A linha não fica de fora por isso: entra com a próxima do sistema (NUMERO, como o
// lote faz com a matrícula tomada depois da prévia) e, se parece a mesma pessoa da ficha que tem a matrícula, é possível repetida dela.
function classificar(linhas, { fichasPorMatricula = new Map(), fichasPorCpf = new Map(), fichasPorNome = new Map(), fichasPorEmail = new Map(),
  fichasPorTelefone = new Map(), continuacao = false } = {}) {
  const primeiraDaMatricula = new Map();   // matrícula do arquivo -> a primeira linha (não PROBLEMA) que a usa
  const problema = (l, codigo) => { if (!l.problemas.includes(codigo)) l.problemas.push(codigo); };
  // a mais antiga primeiro: a menor matrícula do arquivo; sem matrícula, a primeira linha
  const antiga = (num) => (a, b) => (num(a) == null) - (num(b) == null) || (num(a) || 0) - (num(b) || 0) || a.linha - b.linha;

  // #124 — o NOME completo não repete (antes da matrícula: a linha que fica de fora pelo nome não ocupa a matrícula nem o CPF de ninguém). A matrícula que já
  // é de uma ficha deixa a linha de fora antes de tudo (ela não disputa o nome). Já é de uma ficha do sistema: fica de fora. Repetido no arquivo: fica a linha
  // da menor matrícula do arquivo; as outras ficam de fora.
  for (const l of linhas) {
    if (!continuacao && l.matricula && l.matricula.numero && fichasPorMatricula.has(l.matricula.numero)) problema(l, "MATRICULA_JA_EXISTE");
  }
  const porNome = new Map();
  for (const l of linhas) {
    if (l.problemas.length || !l.dados.nome) continue;
    const k = chaveNome(l.dados.nome);
    if (fichasPorNome.has(k)) { problema(l, "NOME_EM_OUTRA_FICHA"); continue; }
    if (!porNome.has(k)) porNome.set(k, []);
    porNome.get(k).push(l);
  }
  for (const grupo of porNome.values()) {
    if (grupo.length < 2) continue;
    for (const l of [...grupo].sort(antiga((x) => x.matricula.numero || null)).slice(1)) problema(l, "NOME_REPETIDO_NO_ARQUIVO");
  }
  const numeroNovo = (l, motivo, aviso) => { l.numeroNovo = true; l.motivoNumero = motivo; l.avisos.push(aviso); };
  const repetida = (l, { linha = null, membro = null }, aviso) => {
    if (l.repetidaLinha == null && l.repetidaMembro == null) { l.repetidaLinha = linha; l.repetidaMembro = membro; }
    l.avisos.push(aviso);
  };
  for (const l of linhas) {
    l.numeroNovo = false; l.motivoNumero = null; l.matriculaNumero = null; l.repetidaLinha = null; l.repetidaMembro = null;
    const m = l.matricula;
    const tomada = !!m.numero && fichasPorMatricula.has(m.numero);
    if (tomada && !continuacao) problema(l, "MATRICULA_JA_EXISTE");
    if (l.problemas.length) { l.acao = "PROBLEMA"; continue; }
    l.acao = "NOVA";
    if (tomada) {
      numeroNovo(l, "DE_OUTRA_FICHA", "MATRICULA_DE_OUTRA_FICHA");
      if (mesmaPessoa(l.dados, fichasPorMatricula.get(m.numero) || {})) repetida(l, { membro: m.numero }, "MESMA_PESSOA_EM_OUTRA_FICHA");
      continue;
    }
    if (m.zero) { numeroNovo(l, "ZERO", "MATRICULA_ZERO"); continue; }
    if (m.vazia) { numeroNovo(l, "VAZIA", "SEM_MATRICULA"); continue; }
    if (m.invalida) { numeroNovo(l, "INVALIDA", "MATRICULA_INVALIDA"); continue; }
    const anterior = primeiraDaMatricula.get(m.numero);
    if (anterior) {
      numeroNovo(l, "REPETIDA_NO_ARQUIVO", "MATRICULA_REPETIDA_NO_ARQUIVO");
      if (mesmaPessoa(l.dados, anterior.dados)) repetida(l, { linha: anterior.linha }, "MESMA_PESSOA_NO_ARQUIVO");
      continue;
    }
    primeiraDaMatricula.set(m.numero, l);
    l.matriculaNumero = m.numero;
  }

  // O CPF fica numa ficha só (índice único). Já está numa ficha do sistema: a linha entra sem ele, como possível repetida dessa ficha. Repetido no arquivo:
  // fica com a MENOR matrícula do arquivo (a mais antiga; sem matrícula, a primeira linha), e as outras entram sem ele, como possíveis repetidas dela.
  const porCpf = new Map();
  for (const l of linhas) {
    if (l.acao !== "NOVA" || !l.dados.cpf) continue;
    const dono = fichasPorCpf.get(l.dados.cpf);
    if (dono) { repetida(l, { membro: dono }, "CPF_EM_OUTRA_FICHA"); l.dados.cpf = null; continue; }
    if (!porCpf.has(l.dados.cpf)) porCpf.set(l.dados.cpf, []);
    porCpf.get(l.dados.cpf).push(l);
  }
  for (const grupo of porCpf.values()) {
    if (grupo.length < 2) continue;
    const ordem = [...grupo].sort(antiga((x) => x.matriculaNumero));
    const dono = ordem[0];
    for (const l of ordem.slice(1)) { repetida(l, { linha: dono.linha }, "CPF_REPETIDO_NO_ARQUIVO"); l.dados.cpf = null; }
  }

  // #124 — o E-MAIL e o CELULAR não repetem (a família que divide o número): já é de uma ficha do sistema, a linha entra sem ele; repetido no arquivo, fica com a
  // MENOR matrícula do arquivo e as outras entram sem ele. Não vira possível repetida (são pessoas diferentes): o aviso diz que entrou sem o dado.
  const semContatoRepetido = (campo, chaveDe, fichas, avisoFicha, avisoArquivo) => {
    const grupos = new Map();
    for (const l of linhas) {
      if (l.acao !== "NOVA") continue;
      const k = chaveDe(l.dados[campo]);
      if (!k) continue;
      if (fichas.has(k)) { l.avisos.push(avisoFicha); l.dados[campo] = null; continue; }
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(l);
    }
    for (const grupo of grupos.values()) {
      if (grupo.length < 2) continue;
      for (const l of [...grupo].sort(antiga((x) => x.matriculaNumero)).slice(1)) { l.avisos.push(avisoArquivo); l.dados[campo] = null; }
    }
  };
  semContatoRepetido("email", dadosUnicos.chaveEmail, fichasPorEmail, "EMAIL_EM_OUTRA_FICHA", "EMAIL_REPETIDO_NO_ARQUIVO");
  semContatoRepetido("telefone", dadosUnicos.chaveTelefone, fichasPorTelefone, "CELULAR_EM_OUTRA_FICHA", "CELULAR_REPETIDO_NO_ARQUIVO");
  // #340: a possível repetida nunca entra completa (duas fichas da mesma pessoa em comunhão votariam duas vezes): a secretaria confere antes
  for (const l of linhas) {
    if (l.dados.situacao && (l.repetidaLinha != null || l.repetidaMembro != null)) { l.dados.situacao = null; l.avisos.push("SITUACAO_REPETIDA"); }
  }
  return linhas;
}
// A chave do nome: sem acento nem maiúscula, com os espaços juntos (a mesma comparação da coluna NomeChave da migração 190 e da tela Fichas repetidas).
function chaveNome(nome) {
  return String(nome == null ? "" : nome).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
}

// ------------------------------------------------------------------ a importação só das linhas que faltaram (G2, decisão dele de 24/11/2026)
// A importação que parou e passou do prazo guardou QUAIS linhas faltaram, só o número da linha e o nome (`faltaram`: [{ linha, nome }]); os dados pessoais
// delas se apagaram, e por isso a Secretaria Geral manda o arquivo de novo: o MESMO arquivo, ou uma planilha só com essas linhas (os números mudam). Ninguém de
// fora da lista entra. 1º, a linha do arquivo com o mesmo número e o mesmo nome (sem acento nem maiúscula); 2º, para as que sobraram, o mesmo nome em outra
// linha, se o nome aparece no arquivo (entre as linhas ainda soltas) no máximo tantas vezes quanto na lista — mais vezes, não dá para saber qual é a pessoa e
// nenhuma delas entra (`ambiguas`). Devolve { achadas (as linhas do arquivo, cada uma com `linhaOriginal`), naoAchadas ([{ linha, nome }] da lista),
// ambiguas, foraDaLista (as outras linhas do arquivo) }.
function casarResto(linhas, faltaram) {
  const kDe = (l) => (l.dados && l.dados.nome ? chaveNome(l.dados.nome) : "");
  const pendentes = (faltaram || []).map((f) => ({ linha: Number(f.linha), nome: String(f.nome || ""), k: chaveNome(f.nome) })).filter((f) => f.k);
  const soltas = new Set(linhas);
  const porLinha = new Map(linhas.map((l) => [l.linha, l]));
  const casadas = new Map();   // a linha do arquivo -> a linha da lista
  const sobra = [];
  for (const f of pendentes) {
    const l = porLinha.get(f.linha);
    if (l && soltas.has(l) && kDe(l) === f.k) { casadas.set(l, f); soltas.delete(l); } else sobra.push(f);
  }
  const sobraPorNome = new Map();
  for (const f of sobra) { if (!sobraPorNome.has(f.k)) sobraPorNome.set(f.k, []); sobraPorNome.get(f.k).push(f); }
  const naoAchadas = [];
  let ambiguas = 0;
  for (const [k, fs] of sobraPorNome) {
    const candidatas = linhas.filter((l) => soltas.has(l) && kDe(l) === k);
    if (candidatas.length > fs.length) {
      ambiguas += candidatas.length;
      for (const l of candidatas) soltas.delete(l);
      naoAchadas.push(...fs);
      continue;
    }
    candidatas.forEach((l, i) => { casadas.set(l, fs[i]); soltas.delete(l); });
    naoAchadas.push(...fs.slice(candidatas.length));
  }
  const achadas = linhas.filter((l) => casadas.has(l));
  for (const l of achadas) l.linhaOriginal = casadas.get(l).linha;
  return { achadas, naoAchadas: naoAchadas.sort((a, b) => a.linha - b.linha).map((f) => ({ linha: f.linha, nome: f.nome })), ambiguas, foraDaLista: soltas.size };
}
// O que a prévia do resto diz (sem dado pessoal: o resumo guarda só números, e o aviso não leva nome): os números e o aviso que não deixa passar — quem não
// foi achado fica de fora desta importação, e ela é uma vez só.
function resumoDoResto(casado, { de, faltaram }) {
  const n = casado.naoAchadas.length;
  const amb = casado.ambiguas;
  const br = (v) => Number(v).toLocaleString("pt-BR");
  // só os NÚMEROS das linhas não achadas (da importação de antes), para marcar cada uma na lista dela depois do resto feito; nunca o nome: o resumo fica
  // guardado depois dos 90 dias da lista dos de fora
  const resto = { de, faltaram, achadas: casado.achadas.length, naoAchadas: n, ambiguas: amb, foraDaLista: casado.foraDaLista,
    linhasNaoAchadas: casado.naoAchadas.map((f) => Number(f.linha)) };
  if (!n) return { resto, aviso: null };
  const um = n === 1;
  const ambTexto = amb ? `; ${amb === 1 ? "1 linha do arquivo tem um nome que aparece mais vezes no arquivo do que na lista e não entra"
    : `${br(amb)} linhas do arquivo têm um nome que aparece mais vezes no arquivo do que na lista e não entram`}` : "";
  return { resto, aviso: { codigo: "RESTO_NAO_ACHADAS",
    texto: `${br(n)} das ${br(faltaram)} linhas que faltaram ${um ? "não foi achada" : "não foram achadas"} neste arquivo (procuramos o mesmo nome${ambTexto}): `
      + `${um ? "fica" : "ficam"} de fora desta importação, que é uma vez só. Confira o arquivo antes de confirmar; depois, `
      + `${um ? "essa pessoa só se cadastra" : "essas pessoas só se cadastram"} à mão.` } };
}

// ------------------------------------------------------------------ os números da prévia (sem dado pessoal)
// O texto livre do arquivo que vai para o resumo guardado (o nome da congregação que não bateu) ou para a tela da ferramenta da planilha: sem o número comprido
// (CPF, celular: 4 algarismos ou mais, com ponto, traço, barra, espaço ou parênteses no meio) e sem o e-mail (revisão permanente de 27/11, I1 e M4).
const semDadoPessoal = (texto) => String(texto == null ? "" : texto).replace(/[^\s;,]+@[^\s;,]+/g, "[e-mail]")
  .replace(/\(?\d[\d.\-\/() ]*\d\)?/g, (m) => (m.replace(/\D/g, "").length >= 4 ? "[número]" : m));

// maiorMatriculaSistema: a maior matrícula que já existe no sistema. Devolve as contagens, os avisos gerais (a matrícula fora da sequência, as congregações não
// encontradas, com quantas pessoas cada uma) e a matrícula que o próximo cadastro novo vai receber.
function resumir(prep, { maiorMatriculaSistema = 0 } = {}) {
  const ls = prep.linhas;
  const conta = (f) => ls.filter(f).length;
  const novas = ls.filter((l) => l.acao === "NOVA");
  const comNumero = novas.filter((l) => l.matriculaNumero != null).map((l) => ({ m: l.matriculaNumero, linha: l.linha })).sort((a, b) => a.m - b.m);
  const avisosGerais = [];
  // a matrícula muito alta, fora da sequência: depois dela, todo cadastro novo continua dali (a maior + 1)
  for (let i = 1; i < comNumero.length; i++) {
    if (comNumero[i].m - comNumero[i - 1].m > SALTO_MATRICULA) {
      const altas = comNumero.slice(i);
      avisosGerais.push({ codigo: "MATRICULA_FORA_DA_SEQUENCIA", linhas: altas.slice(0, 20).map((x) => x.linha),
        texto: `${altas.length === 1 ? "A matrícula" : `${altas.length} matrículas a partir da`} ${altas[0].m.toLocaleString("pt-BR")} (linha ${altas[0].linha}) ${altas.length === 1 ? "está" : "estão"} muito acima das outras (a anterior é a ${comNumero[i - 1].m.toLocaleString("pt-BR")}). Se ${altas.length === 1 ? "ficar" : "ficarem"} assim, o próximo cadastro novo recebe a ${(Math.max(comNumero[comNumero.length - 1].m, maiorMatriculaSistema) + 1).toLocaleString("pt-BR")}. Confira no sistema pago antes de importar.` });
      break;
    }
  }
  // revisão permanente de 27/11 (M3): a maior matrícula do SISTEMA muito acima da maior do arquivo também muda o primeiro número novo (a homologação, com a
  // massa de 700 mil): avisa, para a Geral conferir antes de confirmar
  const maiorArquivo = comNumero.length ? comNumero[comNumero.length - 1].m : 0;
  if (maiorMatriculaSistema - maiorArquivo > SALTO_MATRICULA) {
    const sistema = maiorMatriculaSistema.toLocaleString("pt-BR"), primeira = (maiorMatriculaSistema + 1).toLocaleString("pt-BR");
    avisosGerais.push({ codigo: "MATRICULA_DO_SISTEMA_ACIMA", texto: (maiorArquivo
      ? `A maior matrícula que já existe no sistema (${sistema}) está muito acima da maior do arquivo (${maiorArquivo.toLocaleString("pt-BR")})`
      : `A maior matrícula que já existe no sistema é a ${sistema}`)
      + `: quem recebe número novo começa na ${primeira}. Confira no sistema pago e no sistema antes de importar.` });
  }
  const naoAchadas = new Map();
  for (const l of ls) {
    if (!l.problemas.includes("CONGREGACAO_NAO_ENCONTRADA") && !l.problemas.includes("CONGREGACAO_INATIVA") && !l.problemas.includes("CONGREGACAO_AMBIGUA")) continue;
    // revisão permanente de 27/11 (M4): a linha com colunas a mais fica fora desta lista — o ';' solto empurra as células, e a "congregação" dela seria um
    // pedaço do nome da pessoa, guardado no resumo para sempre (a ferramenta da planilha já fazia assim). Ela continua de fora, com o motivo, na lista
    if (l.problemas.includes("COLUNAS_A_MAIS")) continue;
    const nome = semDadoPessoal(String(l.dados.igrejaArquivo || "").replace(PREFIXO_IGREJA, "").trim()) || "(vazio)";
    naoAchadas.set(nome, (naoAchadas.get(nome) || 0) + 1);
  }
  if (naoAchadas.size) {
    avisosGerais.push({ codigo: "CONGREGACOES_NAO_ENCONTRADAS", texto: `${naoAchadas.size === 1 ? "Uma congregação do arquivo não foi achada" : `${naoAchadas.size} congregações do arquivo não foram achadas`} no sistema: essas pessoas ficam de fora até o nome bater (confira o nome no sistema ou no arquivo e faça a prévia de novo).` });
  }
  // quem está numa congregação excluída (#333): fica de fora, com o aviso
  const naExcluida = conta((l) => l.problemas.includes("CONGREGACAO_EXCLUIDA"));
  if (naExcluida) {
    avisosGerais.push({ codigo: "CONGREGACAO_EXCLUIDA", texto: (naExcluida === 1
      ? "1 pessoa está numa congregação que foi excluída do sistema e fica de fora"
      : `${naExcluida.toLocaleString("pt-BR")} pessoas estão em congregação que foi excluída do sistema e ficam de fora`)
      + ": corrija a congregação na planilha, ou traga a congregação de volta (Estrutura, Áreas e números), e faça a prévia de novo." });
  }
  // o número da planilha e a numeração de hoje (#333): só o número fica de fora; o número diferente e o nome que também é de uma que saiu entram, com o aviso
  const pessoas = (n, um, varias) => (n === 1 ? `1 pessoa ${um}` : `${n.toLocaleString("pt-BR")} pessoas ${varias}`);
  const soNumero = conta((l) => l.problemas.includes("CONGREGACAO_SO_NUMERO"));
  if (soNumero) {
    avisosGerais.push({ codigo: "CONGREGACAO_SO_NUMERO", texto: pessoas(soNumero, "está só com o número da congregação e fica de fora", "estão só com o número da congregação e ficam de fora")
      + ": a numeração pode ter mudado. Escreva o nome da congregação na planilha e faça a prévia de novo." });
  }
  const outroNumero = conta((l) => l.acao === "NOVA" && l.outroNumero);
  if (outroNumero) {
    avisosGerais.push({ codigo: "CONGREGACAO_OUTRO_NUMERO", texto: pessoas(outroNumero, "está com um número de congregação diferente do de hoje e entra", "estão com um número de congregação diferente do de hoje e entram")
      + " pelo nome da congregação: o número da planilha não vale." });
  }
  const mesmoNome = conta((l) => l.acao === "NOVA" && l.mesmoNome);
  if (mesmoNome) {
    avisosGerais.push({ codigo: "CONGREGACAO_MESMO_NOME", texto: pessoas(mesmoNome, "está", "estão") + " numa congregação que tem o mesmo nome de outra já excluída ou fechada: "
      + (mesmoNome === 1 ? "entra" : "entram") + " na que está aberta. Confira se é essa mesmo." });
  }
  // as linhas sem congregação (G3): ficam de fora; a Geral corrige a planilha ou continua sem elas
  const semCong = conta((l) => l.problemas.includes("SEM_CONGREGACAO"));
  if (semCong) {
    avisosGerais.push({ codigo: "SEM_CONGREGACAO", texto: semCong === 1
      ? "1 linha está sem congregação (no arquivo: GERAL ou vazio) e fica de fora: ponha a congregação na planilha e faça a prévia de novo, ou continue sem ela."
      : `${semCong.toLocaleString("pt-BR")} linhas estão sem congregação (no arquivo: GERAL ou vazio) e ficam de fora: ponha a congregação na planilha e faça a prévia de novo, ou continue sem elas.` });
  }
  // #124: os dois casos do nome e do contato repetidos, para a secretaria corrigir (a lista mostra quem é)
  const nomeRepetido = conta((l) => l.problemas.includes("NOME_REPETIDO_NO_ARQUIVO") || l.problemas.includes("NOME_EM_OUTRA_FICHA"));
  if (nomeRepetido) {
    avisosGerais.push({ codigo: "NOME_REPETIDO", texto: (nomeRepetido === 1 ? "1 linha tem" : nomeRepetido.toLocaleString("pt-BR") + " linhas têm") + " o nome completo de outra linha ou de "
      + "uma ficha do sistema e " + (nomeRepetido === 1 ? "fica" : "ficam") + " de fora: o nome não pode repetir. Veja na lista quem é, confira se é a mesma pessoa e, se não "
      + "for, corrija o nome e cadastre à mão." });
  }
  const CONTATO = ["EMAIL_REPETIDO_NO_ARQUIVO", "EMAIL_EM_OUTRA_FICHA", "CELULAR_REPETIDO_NO_ARQUIVO", "CELULAR_EM_OUTRA_FICHA"];
  const contatoRepetido = conta((l) => l.acao === "NOVA" && l.avisos.some((a) => CONTATO.includes(a)));
  if (contatoRepetido) {
    avisosGerais.push({ codigo: "CONTATO_REPETIDO", texto: (contatoRepetido === 1 ? "1 pessoa entra" : contatoRepetido.toLocaleString("pt-BR") + " pessoas entram") + " sem o "
      + "celular ou o e-mail, que já são de outra pessoa (a família que divide o número): o celular e o e-mail não repetem entre as fichas. A secretaria completa depois." });
  }
  const ehRepetida = (l) => l.repetidaLinha != null || l.repetidaMembro != null;
  const naSituacao = (s) => conta((l) => l.acao === "NOVA" && l.dados.situacao === s);
  return {
    // #340: só quando a planilha traz a coluna da situação
    ...(prep.colunas && prep.colunas.lista.some((c) => c.campo === "situacao")
      ? { situacoes: { emComunhao: naSituacao("EM_COMUNHAO"), semComunhao: naSituacao("SEM_COMUNHAO"), congregados: naSituacao("CONGREGADO"), aCompletar: naSituacao(null) } } : {}),
    nomeRepetido,
    contatoRepetido,
    total: ls.length,
    vazias: Number(prep.vazias) || 0,
    totalColunas: Number(prep.totalColunas) || 0,
    novas: novas.length,
    // os quadros da tela (r27): cada linha que entra conta numa caixa só — a matrícula a acertar primeiro, depois a possível repetida, e o resto entra como está
    quadros: {
      comMatricula: conta((l) => l.acao === "NOVA" && !l.numeroNovo && !ehRepetida(l)),
      acertar: conta((l) => l.acao === "NOVA" && l.numeroNovo),
      repetidas: conta((l) => l.acao === "NOVA" && !l.numeroNovo && ehRepetida(l))
    },
    congregacoesReconhecidas: new Set(novas.map((l) => l.dados.congregacaoId).filter((c) => c != null)).size,
    jaExistem: conta((l) => l.problemas.includes("MATRICULA_JA_EXISTE")),
    primeiraMatriculaNova: Math.max(maiorArquivo, maiorMatriculaSistema) + 1,
    problemas: conta((l) => l.acao === "PROBLEMA"),
    comAviso: conta((l) => l.acao === "NOVA" && l.avisos.length > 0),
    numeroNovo: conta((l) => l.acao === "NOVA" && l.numeroNovo),
    possivelRepetida: conta((l) => l.acao === "NOVA" && ehRepetida(l)),
    // as linhas que ficam de fora por falta de congregação (G3)
    semCongregacao: conta((l) => l.problemas.includes("SEM_CONGREGACAO")),
    separador: prep.separador === "\t" ? "tabulação" : prep.separador,
    colunas: prep.colunas,
    congregacoesNaoEncontradas: [...naoAchadas.entries()].map(([nome, pessoas]) => ({ nome: nome.slice(0, 150), pessoas })).sort((a, b) => b.pessoas - a.pessoas).slice(0, 100),
    avisosGerais,
    proximaMatricula: Math.max(maiorArquivo, maiorMatriculaSistema) + 1 + conta((l) => l.acao === "NOVA" && l.numeroNovo)
  };
}

// A linha para a lista de problemas (tela e arquivo para baixar): só o necessário para achar a pessoa no sistema pago — nunca o CPF nem o contato.
// A linha que NÃO entra mostra só o que a impede (os avisos dela dizem "entra sem...", o que confundiria).
function linhaParaLista(l) {
  const problemas = l.problemas || [];
  return {
    linha: l.linha, matricula: l.matriculaArquivo != null ? l.matriculaArquivo : (l.matricula && l.matricula.texto) || "", nome: l.nome || (l.dados && l.dados.nome) || "",
    acao: l.acao, matriculaFinal: l.matriculaFinal == null ? null : l.matriculaFinal,
    motivos: (l.acao === "PROBLEMA" && problemas.length ? problemas : [...problemas, ...(l.avisos || [])]).map(textoDe)
  };
}

// O CSV da lista de problemas (para abrir no Excel): ';', a marca BOM e as células que começam com = + - @ protegidas (injeção de fórmula).
function csvDaLista(itens) {
  const celula = (v) => {
    let t = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, "\"\"")}"` : t;
  };
  const cab = ["Linha", "Matrícula no arquivo", "Nome", "O que acontece", "Matrícula no sistema", "Motivos"];
  const oQue = { NOVA: "Entra", PROBLEMA: "Não entra" };
  const linhas = itens.map((i) => [i.linha, i.matricula, i.nome, oQue[i.acao] || i.acao, i.matriculaFinal == null ? "" : i.matriculaFinal, i.motivos.join(" | ")].map(celula).join(";"));
  return "﻿" + [cab.join(";"), ...linhas].join("\r\n") + "\r\n";
}

// Para o mapa das congregações: Map(chave do nome SEM o número -> [{ congregacaoId, nome, ativa, excluida, numero }]) a partir das linhas do banco.
// `numeracaoMudou`: alguma já saiu, e as outras desceram (também se vê por haver uma fechada ou excluída na lista)
function mapaDeCongregacoes(lista, { numeracaoMudou = false } = {}) {
  const m = new Map();
  m.numeracaoMudou = numeracaoMudou || (lista || []).some((c) => c.excluida || !c.ativa);
  for (const c of lista || []) {
    const k = chave(nomeSemNumero(semMarcaDeSaida(c.nome)));
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push({ congregacaoId: Number(c.congregacaoId), nome: c.nome, ativa: c.ativa === true || c.ativa === 1, excluida: !!c.excluida,
      numero: numeroDaCongregacao(c) });
  }
  return m;
}

module.exports = { LIMITE_TEXTO, LIMITE_LINHAS, SALTO_MATRICULA, COLUNAS, CAMPOS, PROBLEMAS, AVISOS, semDadoPessoal, chave, chaveNome, casarResto, resumoDoResto, lerCsv, mapearColunas, lerData, lerSexo, lerEstadoCivil,
  lerFormaAdmissao, lerSituacao, lerEndereco, lerEscolaridade, lerCpf, lerCelular, lerMatricula, chaveDaIgreja, lerLinha, prepararArquivo, mesmaPessoa, classificar, resumir, linhaParaLista,
  csvDaLista, mapaDeCongregacoes, textoDe };
