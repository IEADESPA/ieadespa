// shared/estruturaTermo.js — o termo de posse (FASE 10, módulo 3, fatia F4): as regras puras, sem banco.
//
// O desenho aprovado: r33-posse (o Art. 117 do Regimento para o dirigente, a virada), r34-posse (as três partes com um aceite só, a parte 1 por cargo, o
// balcão em qualquer nível, as quatro assinaturas, o lote do Presidente e do Secretário Geral, o PDF só para os quatro, a página do QR sem CPF nem endereço)
// e r35-assinar (a frase do aceite, o resumo do texto, o código de conferência, a trilha com o dia, a hora e o aparelho, a linha do PDF).
// A resposta dele de 03/12/2026 muda a r35 num ponto: NADA DE CÓDIGO POR E-MAIL. O aceite e a assinatura se confirmam só com a SENHA da pessoa
// (shared/credencialPessoa.js); nenhum e-mail sai daqui. Por isso a frase e o texto do acesso falam da senha, não do PIN nem do código.
const crypto = require("crypto");
const { minutoBrasilia } = require("./dataBrasilia");
const { mascararCpf, soDigitos } = require("./fichaMembro");
const { cargoEmMinusculas } = require("./estrutura");

// O nome e o CNPJ da igreja: o Estatuto, Art. 1º (app/documentos/estatuto.txt). O Art. 117 do Regimento é transcrição obrigatória: não se muda uma palavra.
const IGREJA = "IGREJA EVANGÉLICA ASSEMBLEIA DE DEUS – MINISTÉRIO DO SETA EM PARAUAPEBAS (IEADESPA)";
const CNPJ = "10.743.586/0001-38";
const FRASE = "Declaro que aceito assinar este termo pelo sistema da IEADESPA, com a minha senha, e que essa assinatura eletrônica vale como a minha.";
const FRASE_LOTE = (n, papel) => (n === 1
  ? `Assino o termo marcado pelo sistema da IEADESPA, como ${papel}, com a minha senha.`
  : `Assino os ${n} termos marcados pelo sistema da IEADESPA, como ${papel}, com a minha senha.`);
const PAPEIS = { PRESIDENTE: "Presidente", SECRETARIO: "Secretário Geral" };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const partesDaData = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number); return { a, m, d }; };
const diaPorExtenso = (d) => (d === 1 ? "1º" : String(d));
function dataPorExtenso(iso) {
  const { a, m, d } = partesDaData(iso);
  return `${diaPorExtenso(d)} de ${MESES[m - 1]} de ${a}`;
}
// "de 5 de janeiro" (o começo do mandato, sem o ano, como no desenho)
function inicioPorExtenso(iso) {
  const { m, d } = partesDaData(iso);
  return `de ${diaPorExtenso(d)} de ${MESES[m - 1]}`;
}

// A função como o termo escreve (no masculino, como o Regimento): "1º Secretário"; na área, sem o "da área", que o lugar já diz ("Secretário da Área 2").
function funcaoNoTermo(cargo, posicao) {
  let nome = String((cargo && cargo.nome) || "");
  if (cargo && cargo.nivel === "AREA") nome = nome.replace(/\s+(da|de)\s+área$/i, "");
  return Number(cargo && cargo.posicoes) >= 2 ? `${posicao}º ${nome}` : nome;
}
function lugarNoTermo(lugar) {
  if (!lugar) return "";
  if (lugar.tipo === "CONGREGACAO") return `da Congregação ${lugar.nome}`;
  return /^área\b/i.test(lugar.nome) ? `da ${lugar.nome}` : `da área ${lugar.nome}`;
}
// "de Vila Nova", "da Área 2" (o acesso, a parte 3)
const lugarCurto = (lugar) => (lugar && lugar.tipo === "CONGREGACAO" ? `de ${lugar.nome}` : lugarNoTermo(lugar));
const cpfFormatado = (cpf) => {
  const d = soDigitos(cpf);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : null;
};
const ehDirigente = (x) => x.modelo && x.modelo.chave === "DIRIGENTE";

// O título: o do Art. 117 para o dirigente; o dos outros, com a função (r34-posse, a folha 1).
function tituloDoTermo(x) {
  if (ehDirigente(x)) return "TERMO DE POSSE E ADESÃO AO REGIMENTO INTERNO - IEADESPA";
  return `TERMO DE POSSE E SERVIÇO VOLUNTÁRIO · ${funcaoNoTermo(x.cargo, x.posicao).toUpperCase()}`;
}

// r37-modelo: o texto do serviço (o do modelo) pode ter os campos que o sistema preenche com a pessoa: [cargo], [congregação] e [data da posse]. No termo
// de EXEMPLO (x.exemplo: a lista dos modelos e "Ver como fica no PDF") os campos ficam entre colchetes, como o resto do que o sistema preenche.
const CAMPOS_DO_MODELO = /\[(cargo|congregação|data da posse)\]/g;
function servicoDoModelo(x) {
  const texto = String((x.modelo && x.modelo.texto) || "").trim();
  if (x.exemplo) return texto;
  const valor = { cargo: funcaoNoTermo(x.cargo, x.posicao), "congregação": x.lugar ? x.lugar.nome : "", "data da posse": dataPorExtenso(x.inicio) };
  return texto.replace(CAMPOS_DO_MODELO, (_, campo) => valor[campo]);
}

// A parte 1, montada para a pessoa: [título da cláusula, texto]. `x.cpf` já vem como deve sair (inteiro ou mascarado: cpfNoTermo).
function parte1(x) {
  const cpf = x.cpf && /^\d{11}$/.test(x.cpf) ? cpfFormatado(x.cpf) : (x.cpf || "não informado");
  // o endereço numa linha só (a célula de duas linhas da planilha): o texto guardado é lido de volta linha a linha (partesDoTexto)
  const endereco = String(x.endereco || "").replace(/\s+/g, " ").trim() || "endereço não informado";
  if (ehDirigente(x)) {
    return [
      ["QUALIFICAÇÃO:", `OUTORGANTE: ${IGREJA}, CNPJ nº ${CNPJ}, neste ato representada por seu Presidente. OUTORGADO (DIRIGENTE): ${x.nome}, CPF nº ${cpf}, residente em ${endereco}. FUNÇÃO: Dirigente Titular da Congregação ${x.lugar.nome}.`],
      ["CLÁUSULAS DE ADESÃO:", ""],
      ["DA ADESÃO LEGAL E ESTATUTÁRIA:", "O OUTORGADO declara, sob as penas da lei, que leu integralmente e compreendeu o Estatuto Social e o Regimento Interno da IEADESPA (registrado em Cartório), aderindo voluntariamente a todas as suas normas. O Dirigente reconhece expressamente que seus deveres, limites de gastos (restritos às despesas de custeio do Fundo de Manutenção da Congregação, no percentual definido em Resolução da CLI, na forma dos arts. 51, II e 52 do Estatuto), prazos de prestação de contas (dia 03) e proibições (uso de conta CPF, empréstimos) estão detalhados no Regimento Interno, os quais aceita como regras regentes de seu mandato."],
      ["DA NATUREZA VOLUNTÁRIA E ENTREGA:", "O OUTORGADO declara exercer função religiosa vocacional, nos termos da Lei nº 9.608/98 (Voluntariado), inexistindo vínculo empregatício ou salarial com a Igreja. Compromete-se a gerir a Congregação com probidade e a entregar o cargo, chaves e relatórios financeiros quites em 31 de dezembro do corrente ano, ou quando solicitado pela Presidência, ciente de que a infração às normas regimentais (especialmente \"gato\" de energia ou desvio de função da casa pastoral) acarreta destituição automática e responsabilização civil."],
      ["", `Parauapebas-PA, ${dataPorExtenso(x.data)}.`]
    ];
  }
  const funcao = `${funcaoNoTermo(x.cargo, x.posicao)} ${lugarNoTermo(x.lugar)}`;
  const fim = dataPorExtenso(x.fim);
  return [
    ["QUALIFICAÇÃO:", `OUTORGANTE: ${IGREJA}, CNPJ nº ${CNPJ}, neste ato representada por seu Presidente e por seu Secretário Geral. OUTORGADO: ${x.nome}, CPF nº ${cpf}, residente em ${endereco}. FUNÇÃO: ${funcao}.`],
    ["DO SERVIÇO:", `O OUTORGADO assume, ${inicioPorExtenso(x.inicio)} a ${fim}, a função de ${funcao}, para ${servicoDoModelo(x)}`],
    ["DA NATUREZA VOLUNTÁRIA:", "O OUTORGADO declara exercer a função de forma voluntária, nos termos da Lei nº 9.608/98 (Voluntariado), sem vínculo empregatício nem salário, e aderir ao Estatuto Social e ao Regimento Interno da IEADESPA."],
    ["DA ENTREGA:", `Compromete-se a entregar a função, os documentos e o acesso ao sistema em dia em ${fim}, ou antes, quando outro for posto em seu lugar.`]
  ];
}

// A parte 2 (LGPD) e a parte 3 (o acesso): iguais para todos, com o nome, a função e o lugar (os textos da r34; o acesso com a senha: a resposta de 03/12).
const parte2 = (x) => `Eu, ${x.nome}, sei que, na função, posso ver dados pessoais de membros e congregados: nome, telefone, endereço, a situação na igreja e, às vezes, dados de crianças e de saúde. Comprometo-me a: (a) usar esses dados só para o trabalho da igreja e da minha função; (b) não copiar, fotografar, imprimir nem passar a ninguém sem necessidade do trabalho; (c) guardar segredo do que souber, também depois de deixar a função; (d) avisar a Secretaria Geral na hora se um dado vazar ou se eu perder o celular. Sei que a IEADESPA trata os dados pela Lei nº 13.709/2018 (LGPD).`;
const parte3 = (x) => `Recebo o acesso de ${cargoEmMinusculas(funcaoNoTermo(x.cargo, x.posicao))} ${lugarCurto(x.lugar)} no sistema da IEADESPA. Sei que: (a) o acesso é pessoal: a minha senha não se empresta a ninguém; (b) vejo e mudo só o que a função permite, e o sistema registra quem fez o quê e quando; (c) o acesso acaba sozinho em 31/12 ou quando outro for posto no meu lugar; (d) o uso errado pode tirar o acesso na hora, além do que diz o Regimento.`;

const SECOES = ["PARTE 1 DE 3 · O SERVIÇO DO CARGO", "PARTE 2 DE 3 · PROTEÇÃO DE DADOS PESSOAIS (LGPD)", "PARTE 3 DE 3 · ACESSO AO SISTEMA"];
// O texto que a pessoa assina, numa forma só (é dele que sai o resumo): o título, as três partes e a frase.
function textoDoTermo(x) {
  const p1 = parte1(x).map(([tit, txt]) => [tit, txt].filter(Boolean).join(" ")).filter(Boolean);
  return [tituloDoTermo(x), SECOES[0], ...p1, SECOES[1], parte2(x), SECOES[2], parte3(x), FRASE].join("\n");
}
// O texto guardado, lido de volta em partes (o termo aceito mostra o que foi aceito, não o modelo de hoje). null se não tiver a forma de textoDoTermo.
const CLAUSULA = /^([A-ZÁÀÂÃÉÊÍÓÔÕÚÇ ]+:)(?: (.*))?$/;
function partesDoTexto(texto) {
  const l = String(texto || "").split("\n");
  const [i1, i2, i3] = SECOES.map((s) => l.indexOf(s));
  if (i1 !== 1 || i2 < i1 || i3 !== i2 + 2 || l.length !== i3 + 3) return null;
  const parte1 = l.slice(i1 + 1, i2).map((x) => { const m = CLAUSULA.exec(x); return m ? [m[1], m[2] || ""] : ["", x]; });
  return { titulo: l[0], parte1, parte2: l[i2 + 1], parte3: l[i3 + 1], frase: l[i3 + 2] };
}
// A exclusão LGPD (o portão de 15/12, I-5): o texto guardado sem o CPF e o endereço da qualificação; o resto (as cláusulas aceitas) fica igual. O texto que
// já não tem os dados volta igual. O endereço pode ter quebra de linha no texto guardado antes de 16/12/2026 (a célula de duas linhas da planilha): [\s\S].
const QUALIFICACAO = /CPF nº .+?, residente em [\s\S]+?\. FUNÇÃO: /;
const SEM_DADOS = "CPF nº eliminado a pedido do titular (LGPD), residente em endereço eliminado a pedido do titular (LGPD). FUNÇÃO: ";
const textoSemDadosPessoais = (texto) => String(texto).replace(QUALIFICACAO, SEM_DADOS);
// O resumo criptográfico (SHA-256) do texto: se uma letra mudar, o resumo não confere (r35-assinar, a linha do PDF).
const resumo = (texto) => crypto.createHash("sha256").update(String(texto), "utf8").digest("hex").toUpperCase();
const resumoCurto = (hex) => {
  const h = String(hex || "");
  return h.length < 16 ? h : `${h.slice(0, 4)} ${h.slice(4, 8)} … ${h.slice(-8, -4)} ${h.slice(-4)}`;
};

// O código de conferência (vai no PDF e no QR): 9 letras e números sem os que se confundem (0, O, 1, I), em três grupos — ~45 bits, e a página pública
// tem limite de leituras por minuto (api/ConferirTermo).
const ALFABETO = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function gerarCodigo() {
  let s = "";
  for (let i = 0; i < 9; i++) s += ALFABETO[crypto.randomInt(ALFABETO.length)];
  return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
}
function normalizarCodigo(v) {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== 9 || [...s].some((c) => !ALFABETO.includes(c))) return null;
  return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
}

// As quatro assinaturas: quem tomou posse (o aceite), quem deu a posse (automática, ao pôr no cargo), o Presidente e o Secretário Geral.
const feitas = (x) => [x.aceitoEm, x.postoPor, x.presidenteEm, x.secretarioEm].filter((v) => v !== null && v !== undefined).length;
function falta(x) {
  if (!x.aceitoEm) return "falta a pessoa aceitar";
  if (!x.presidenteEm && !x.secretarioEm) return "faltam o Presidente e o Sec. Geral";
  if (!x.secretarioEm) return "falta o Secretário Geral";
  if (!x.presidenteEm) return "falta o Presidente";
  return "completo";
}
// "05/01/2027, às 18h20" na hora de Brasília (UTC-3, sem horário de verão desde 2019)
function quando(v) {
  if (!v) return "";
  const m = minutoBrasilia(v instanceof Date ? v : String(v));   // "AAAA-MM-DDTHH:MM" no relógio de Belém (shared/dataBrasilia.js)
  if (!m) return "";
  return `${m.slice(8, 10)}/${m.slice(5, 7)}/${m.slice(0, 4)}, às ${Number(m.slice(11, 13))}h${m.slice(14, 16)}`;
}
// O aparelho, curto, pela assinatura do navegador (a trilha da r35: "celular Android", "notebook"). Notebook e computador de mesa não se distinguem.
function aparelhoDe(ua) {
  const s = typeof ua === "string" ? ua : "";
  if (!s) return "aparelho não identificado";
  if (/Android/i.test(s)) return "celular Android";
  if (/iPhone|iPad/i.test(s)) return "iPhone";
  if (/Mobile/i.test(s)) return "celular";
  return "computador";
}
function assinaturas(x) {
  const como = (aparelho) => `com a senha · ${aparelho || "aparelho não identificado"}`;
  const tomou = x.aceitoComo === "BALCAO"
    ? `com a senha, no balcão da ${x.atendidoOnde || "secretaria"}, atendida por ${x.atendidoPorNome || "a secretaria"}`
    : como(x.aceitoAparelho);
  return [
    { papel: "Tomou posse", nome: x.pessoaNome || "", quando: quando(x.aceitoEm), como: x.aceitoEm ? tomou : "", feita: !!x.aceitoEm },
    { papel: "Deu a posse", nome: x.postoPor ? (x.postoPorNome || "") : "", quando: x.postoPor ? quando(x.postoEm) : "", como: x.postoPor ? "ao pôr no cargo" : "", feita: !!x.postoPor },
    { papel: "Presidente", nome: x.presidenteEm ? (x.presidenteNome || "") : "", quando: quando(x.presidenteEm), como: x.presidenteEm ? como(x.presidenteAparelho) : "", feita: !!x.presidenteEm },
    { papel: "Secretário Geral", nome: x.secretarioEm ? (x.secretarioNome || "") : "", quando: quando(x.secretarioEm), como: x.secretarioEm ? como(x.secretarioAparelho) : "", feita: !!x.secretarioEm }
  ];
}

// O PDF tem o CPF e o endereço: baixam a própria pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral (r34). `eu` = { membroId, papeis }.
const souDaGeral = (eu) => Array.isArray(eu.papeis) && (eu.papeis.includes("PRESIDENTE") || eu.papeis.includes("SECRETARIO"));
function podeBaixarPdf(termo, eu) {
  const id = Number(eu && eu.membroId);
  if (!id) return false;
  return id === Number(termo.pessoaId) || (termo.postoPor != null && id === Number(termo.postoPor)) || souDaGeral(eu);
}
// O CPF inteiro só para a própria pessoa e para a Geral que assina (a regra de 13/11: o CPF nunca sai inteiro em PDF, só para a Secretaria Geral e para a
// pessoa); quem a pôs no cargo recebe o PDF com o CPF mascarado.
function cpfNoTermo(cpf, termo, eu) {
  if (!cpf || soDigitos(cpf).length !== 11) return "não informado";
  const inteiro = Number(eu && eu.membroId) === Number(termo.pessoaId) || souDaGeral(eu || {});
  return inteiro ? cpfFormatado(cpf) : mascararCpf(cpf);
}

// ---- os pedidos ----
const objeto = (b) => b && typeof b === "object" && !Array.isArray(b);
const senhaValida = (s) => typeof s === "string" && s.length >= 1 && s.length <= 200;
function validarAceite(body) {
  if (!objeto(body)) return { erro: "Pedido inválido." };
  if (body.frase !== true) return { erro: "Marque a frase para assinar." };
  if (!senhaValida(body.senha)) return { erro: "Digite a sua senha." };
  return { senha: body.senha };
}
const LOTE_MAXIMO = 500;
function validarLote(body) {
  if (!objeto(body)) return { erro: "Pedido inválido." };
  const lista = Array.isArray(body.termoIds) ? body.termoIds : [];
  const ids = [...new Set(lista.filter((v) => Number.isInteger(v) && v > 0 && v <= 2147483647))].sort((a, b) => a - b);
  if (!ids.length || ids.length !== new Set(lista).size) return { erro: "Marque pelo menos um termo." };
  if (ids.length > LOTE_MAXIMO) return { erro: "No máximo 500 termos de uma vez." };
  if (body.frase !== true) return { erro: "Marque a frase para assinar." };
  if (!senhaValida(body.senha)) return { erro: "Digite a sua senha." };
  return { termoIds: ids, senha: body.senha };
}
function validarModelo(body) {
  if (!objeto(body) || typeof body.texto !== "string") return { erro: "Escreva o texto do modelo." };
  const texto = body.texto.replace(/\s+/g, " ").trim();
  if (/[<>]/.test(texto)) return { erro: "O texto não pode ter < nem >." };
  if (texto.length < 20 || texto.length > 1500) return { erro: "O texto do modelo tem de ter de 20 a 1.500 letras." };
  if (/[[\]]/.test(texto.replace(CAMPOS_DO_MODELO, ""))) return { erro: "Entre colchetes, só [cargo], [congregação] e [data da posse]." };
  return { texto };
}
// r37-modelo: "+ Modelo novo" (só a Geral): o nome, para quais cargos (de 1 a 30, sem repetir; o servidor confere que cada um usa "Outras funções com
// acesso") e o texto do serviço.
function validarModeloNovo(body) {
  if (!objeto(body) || typeof body.nome !== "string") return { erro: "Escreva o nome do modelo." };
  const nome = body.nome.replace(/\s+/g, " ").trim();
  if (/[<>]/.test(nome)) return { erro: "O nome não pode ter < nem >." };
  if (nome.length < 3 || nome.length > 60) return { erro: "O nome do modelo tem de ter de 3 a 60 letras." };
  const ids = body.cargoIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 30 || !ids.every((i) => Number.isInteger(i) && i > 0 && i <= 2147483647) || new Set(ids).size !== ids.length) {
    return { erro: "Escolha para quais cargos é o modelo." };
  }
  const m = validarModelo(body);
  return m.erro ? m : { nome, cargoIds: ids, texto: m.texto };
}
// a chave do modelo, tirada do nome: "Líder da EBD" -> "LIDER_DA_EBD" (só letras sem acento e _, de 3 a 20; a repetida o banco desempata)
function chaveDoNome(nome) {
  const base = String(nome || "").normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z]+/g, "_").replace(/^_+|_+$/g, "");
  return (base.length >= 3 ? base : `MODELO${base ? `_${base}` : ""}`).slice(0, 20).replace(/_+$/, "");
}
// "quem usa" o modelo (a linha de baixo na lista): os cargos escolhidos, "líder da EBD e vice-líder da EBD"; se não couber, "8 cargos"
function quemUsaDosCargos(nomes) {
  const n = nomes.map((x) => (/^\p{Lu}\p{Ll}/u.test(x) ? x[0].toLowerCase() + x.slice(1) : x));
  const t = n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
  return t.length <= 80 ? t : `${nomes.length} cargos`;
}

module.exports = {
  IGREJA, CNPJ, FRASE, FRASE_LOTE, PAPEIS, SECOES, LOTE_MAXIMO,
  dataPorExtenso, funcaoNoTermo, lugarNoTermo, tituloDoTermo, parte1, parte2, parte3, textoDoTermo, partesDoTexto, textoSemDadosPessoais, resumo, resumoCurto,
  gerarCodigo, normalizarCodigo, feitas, falta, quando, aparelhoDe, assinaturas, podeBaixarPdf, cpfNoTermo,
  validarAceite, validarLote, validarModelo, validarModeloNovo, chaveDoNome, quemUsaDosCargos
};
