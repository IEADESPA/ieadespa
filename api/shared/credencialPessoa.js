// shared/credencialPessoa.js — "confirmar a credencial da pessoa" (FASE 10, módulo 3, F4; a resposta dele de 03/12/2026).
//
// O aceite e a assinatura do termo de posse se confirmam SÓ com a senha da pessoa: nada de código por e-mail. Desde o login novo (#120; a mescla no ramo
// da Estrutura em 04/12/2026), essa senha é a SENHA PRÓPRIA, a mesma da entrada, e a conferência é a de shared/senhaPessoa.js SEM a passagem: o PIN de 4
// números e a senha velha do cargo não assinam (quem ainda não criou a senha própria cria na entrada e depois assina), e a provisória, que a secretaria
// gerou e conhece, também não. As tentativas contam junto com as da entrada (o canal SENHA, reservado antes de conferir): a tela de assinar não vira um
// caminho para adivinhar a senha.
//
// Devolve { ok: true, via: "SENHA" } ou { ok: false, motivo: "ERRADA" | "BLOQUEADA" | "PROVISORIO" | "SEM_CREDENCIAL" }.
const senhaPessoa = require("./senhaPessoa");

const TAMANHO_MAXIMO = 200;
const MENSAGENS = {
  ERRADA: "Senha incorreta. Confira e digite de novo.",
  BLOQUEADA: "Muitas tentativas erradas. Espere um pouco e tente de novo.",
  PROVISORIO: "A senha provisória não assina. Entre com ela, crie a sua senha e depois assine.",
  SEM_CREDENCIAL: "Ainda não há uma senha sua para assinar. Entre com a sua matrícula, crie a sua senha e depois assine."
};
const MOTIVO = { ERRADA: "ERRADA", BLOQUEADA: "BLOQUEADA", PROVISORIA: "PROVISORIO", SEM_SENHA: "SEM_CREDENCIAL" };

async function confirmarCredencial(pool, membroId, senha) {
  const id = Number(membroId);
  if (!Number.isInteger(id) || id <= 0 || typeof senha !== "string" || senha.length < 1 || senha.length > TAMANHO_MAXIMO) return { ok: false, motivo: "ERRADA" };
  const r = await senhaPessoa.conferir(pool, id, senha);
  if (r.ok && !r.criarSenha) return { ok: true, via: "SENHA" };
  if (r.ok) return { ok: false, motivo: "SEM_CREDENCIAL" };                 // "certa, mas crie a sua senha" só existe na passagem da entrada
  return { ok: false, motivo: MOTIVO[r.motivo] || "ERRADA" };
}

// A resposta HTTP de uma recusa: a senha errada é 422 (não 401: a sessão continua valendo); o bloqueio é 429.
const respostaDaRecusa = (motivo) => ({ status: motivo === "BLOQUEADA" ? 429 : 422, body: { sucesso: false, motivo, mensagem: MENSAGENS[motivo] || MENSAGENS.ERRADA } });

module.exports = { confirmarCredencial, respostaDaRecusa, MENSAGENS };
