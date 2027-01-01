// shared/dadosUnicos.js (#124, 04/12/2026) — e-mail, celular, CPF e nome completo NÃO repetem entre as fichas: a regra PURA (sem banco; a procura está em
// shared/dadosUnicosDb.js).
//
// Decisão do Presidente (04/12/2026, na reconferência do login #120): "tudo trava". O e-mail é o caminho para criar a senha de quem recebe cargo e não pode
// servir a duas fichas; o celular, o CPF e o nome completo também não repetem. Quando repete, o sistema recusa e diz com quem repete — o nome e a matrícula
// da outra ficha só para quem alcança essa ficha (o escopo); fora dele, só "já está em outra ficha" e o caso vai à Secretaria Geral (a mesma régua do CPF
// repetido, decidida em 17/11/2026). A própria pessoa (Meus Dados, a sugestão) só fica sabendo que o dado já está em outro cadastro.
//
// A comparação é normalizada, igual à das colunas calculadas da migração 190 (o banco é a última palavra):
//   e-mail  — minúsculas e sem espaço nenhum;
//   celular — só os dígitos, sem o +55 e sem o 0 da frente do DDD (chaveTelefone);
//   nome    — sem acento, sem diferença de maiúscula e sem espaço repetido (no banco, a coluna NomeChave com COLLATE Latin1_General_100_CI_AI).
// O CPF já era único desde a migração 174 (UX_MembroReferencia_Cpf); continua com a conferência própria (shared/preCadastroDb.js, conferir).

const CAMPOS = Object.freeze({
  nome: Object.freeze({ rotulo: "nome completo", este: "Este nome completo", coluna: "NomeChave", indice: null }),
  email: Object.freeze({ rotulo: "e-mail", este: "Este e-mail", coluna: "EmailChave", indice: "UX_MembroReferencia_EmailChave" }),
  telefone: Object.freeze({ rotulo: "celular", este: "Este celular", coluna: "TelefoneChave", indice: "UX_MembroReferencia_TelefoneChave" }),
  cpf: Object.freeze({ rotulo: "CPF", este: "Este CPF", coluna: "Cpf", indice: "UX_MembroReferencia_Cpf" })
});

const texto = (v) => (v === null || v === undefined ? "" : typeof v === "string" || typeof v === "number" ? String(v) : "");

// "  Maria.Teste@Exemplo.COM " -> "maria.teste@exemplo.com"
function chaveEmail(v) {
  const s = texto(v).replace(/\s+/g, "").toLowerCase();
  return s || null;
}

// Só os dígitos ("529.982.247-25" -> "52998224725"): a chave do CPF.
function soDigitos(v) {
  const s = texto(v).replace(/\D/g, "");
  return s || null;
}

// O celular: os dígitos, sem o código do país e sem o 0 da frente do DDD (portão de 09/12/2026: o número copiado do WhatsApp vem com +55, e o da planilha
// às vezes com o 0 do DDD). O número nacional tem 10 ou 11 dígitos (o DDD, que nunca começa com 0, e o número), então só o que passa disso perde a frente,
// na ordem: "0055", "55" + "0", "55", "0". O DDD 55 (11 dígitos) fica. A coluna TelefoneChave da migração 190 faz a mesma conta.
//   "(91) 98888-7777", "+55 (91) 98888-7777", "091 98888-7777", "0055 91 98888-7777" -> "91988887777"
function chaveTelefone(v) {
  const d = soDigitos(v);
  if (!d) return null;
  const n = d.length;
  const corte = n >= 14 && d.startsWith("0055") ? 4 : n >= 13 && d.startsWith("550") ? 3 : n >= 12 && d.startsWith("55") ? 2 : n >= 11 && d.startsWith("0") ? 1 : 0;
  return d.slice(corte);
}

// O celular que se GRAVA, a mesma régua em todos os caminhos (o cadastro completo, o rápido e a fila, a ficha campo a campo, Meus Dados, a sugestão e a
// importação). Reconferência de 09/12/2026: o cadastro completo gravava o celular como veio, e um "91 98888-7777 zap" (ou com um espaço especial) ganhava no
// banco a chave "#matrícula", que nunca colide: o mesmo número, limpo, entrava em outra ficha. Agora só os números do número nacional são gravados (a própria
// chaveTelefone), e a coluna TelefoneChave do banco dá sempre o mesmo valor que a API. Com o DDD: 10 (fixo) ou 11 (celular) números; o resto é recusado.
//   "91 98888-7777 zap", "+55 (91) 98888-7777", "091 98888-7777" -> { ok: true, valor: "91988887777" }; vazio -> { ok: true, valor: null }
const MSG_CELULAR_INVALIDO = "Celular inválido: informe o número com o DDD (10 ou 11 números).";
function lerCelular(v) {
  if (v === null || v === undefined || (typeof v === "string" && !v.trim())) return { ok: true, valor: null };
  if (typeof v !== "string" && typeof v !== "number") return { ok: false, mensagem: MSG_CELULAR_INVALIDO };
  const n = chaveTelefone(v);
  return n && (n.length === 10 || n.length === 11) ? { ok: true, valor: n } : { ok: false, mensagem: MSG_CELULAR_INVALIDO };
}

// O e-mail que se GRAVA, a mesma régua no cadastro completo e na ficha campo a campo (#106): sem os espaços das pontas; vazio -> null
const MSG_EMAIL_INVALIDO = "E-mail inválido: confira se está completo (nome@exemplo.com).";
function lerEmail(v) {
  const s = texto(v).trim();
  if (!s) return { ok: true, valor: null };
  return s.length <= 150 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s) ? { ok: true, valor: s } : { ok: false, mensagem: MSG_EMAIL_INVALIDO };
}

// "  José   da  Conceição " -> "jose da conceicao" (a régua da comparação; nunca é gravada)
function chaveNome(v) {
  const s = texto(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return s || null;
}

// O nome que vai ao banco na procura (o parâmetro comparado com NomeChave): as pontas e os espaços juntos; o acento e a caixa ficam, porque a coluna compara
// sem os dois (o COLLATE ..._CI_AI dela vale na comparação).
function nomeParaBanco(v) {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s || null;
}

// O mesmo valor escrito de outro jeito (caixa e espaços no e-mail; pontuação no celular e no CPF; acento, caixa e espaços no nome) não é mudança.
const CHAVE = { nome: chaveNome, email: chaveEmail, telefone: chaveTelefone, cpf: soDigitos };
const mesmoValor = (campo, a, b) => CHAVE[campo](a) === CHAVE[campo](b);

// O erro do banco é a recusa de um destes índices únicos? Devolve o campo ("email" | "telefone" | "cpf") ou null. A mensagem do erro traz o VALOR repetido:
// nunca vai para a resposta nem para o log.
function campoRepetidoDoErro(e) {
  if (!e) return null;
  const numero = e.number !== undefined ? e.number : e.originalError && e.originalError.info ? e.originalError.info.number : e.originalError ? e.originalError.number : undefined;
  if (numero !== 2601 && numero !== 2627) return null;
  const msg = String(e.message || "");
  for (const [campo, c] of Object.entries(CAMPOS)) if (c.indice && msg.includes(c.indice)) return campo;
  return null;
}

// O tipo do caso que vai à Secretaria Geral quando a outra ficha está fora do alcance de quem cadastra (CPF_FORA_DO_ESCOPO é o de antes, de 17/11).
const tipoDoCaso = (campo) => `${String(campo).toUpperCase()}_FORA_DO_ESCOPO`;

// Quem cadastra alcança a outra ficha: o nome e a matrícula dela, para ir até lá em vez de cadastrar de novo.
function mensagemNoEscopo(campo, { nome, matricula }) {
  if (campo === "nome") {
    return `Já há uma ficha com este nome completo: ${nome} (matrícula ${matricula}). O nome completo não pode repetir; se for a mesma pessoa, abra essa ficha.`;
  }
  return `${CAMPOS[campo].este} já está na ficha de ${nome} (matrícula ${matricula}). O ${CAMPOS[campo].rotulo} não pode repetir entre as fichas.`;
}

// A outra ficha está fora do alcance: nada dela (nome, congregação, matrícula); o caso vai à Secretaria Geral.
function mensagemForaDoEscopo(campo) {
  return `${CAMPOS[campo].este} já está em outra ficha. O caso foi enviado à Secretaria Geral, que confere e corrige.`;
}

// A própria pessoa: só que o dado já está em outro cadastro.
function mensagemParaOMembro(campo) {
  return `${CAMPOS[campo].este} já está em outro cadastro e não pode repetir. Use outro, ou procure a secretaria da sua congregação (pode ser uma ficha sua em dobro).`;
}

module.exports = { CAMPOS, chaveEmail, chaveTelefone, lerCelular, MSG_CELULAR_INVALIDO, lerEmail, soDigitos, chaveNome, nomeParaBanco, mesmoValor, campoRepetidoDoErro, tipoDoCaso, mensagemNoEscopo, mensagemForaDoEscopo,
  mensagemParaOMembro };
