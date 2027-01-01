// shared/acessoEmail.js — o ACESSO POR E-MAIL (issue #356, pedido do responsável de 31/12/2026): quem ainda não tem senha recebe no e-mail da ficha a matrícula
// e um botão, e cria a senha dela. As regras puras; o banco e a fila em shared/acessoEmailDb.js.
//  - no e-mail nunca vai senha: vai um endereço com um número sorteado de 32 bytes, depois do # (o navegador não manda essa parte a servidor nenhum: não entra
//    em log). O banco guarda só o hash dele;
//  - vale VALIDADE_DIAS e uma vez; um envio novo cancela o anterior quando sai; abrir não gasta (há e-mail que abre os endereços sozinho), só criar a senha gasta;
//  - quem já tem senha própria não recebe: usa o "Esqueci a senha".
const crypto = require("crypto");
const { escaparHtml } = require("./comunicacao");
const { diaBrasiliaSql } = require("./dataBrasilia");

const VALIDADE_DIAS = 7;
const MAXIMO = 50;                 // pessoas por pedido, como no "Excluir várias"
const POR_MINUTO = 10;             // e-mails de acesso por minuto e por rodada da fila (o serviço aceita 30 por minuto para tudo)
const POR_HORA = 40;               // e por hora, dentro da parte dos comunicados: a do "Esqueci a senha" fica reservada (shared/codigoAcesso.js, lerTetos)

// a mesma frase para o botão usado, vencido, cancelado ou inventado: a resposta não diz se uma pessoa existe
const MENSAGEM_BOTAO = "Este botão já foi usado ou venceu. Se você já criou a sua senha, entre aqui com a matrícula e a senha. Se não, peça um novo à secretaria.";

const gerarToken = () => crypto.randomBytes(32).toString("base64url");
const tokenBemFeito = (t) => typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);
const hashDoToken = (t) => crypto.createHash("sha256").update(t).digest("hex");

const BASE_URL = () => (process.env.APP_BASE_URL || "https://app.ieadespa.org.br").replace(/\/+$/, "");
const enderecoDoAcesso = (token) => `${BASE_URL()}/#acesso=${token}`;

const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "irmão";
const diaBr = (d) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
/** "sue•••@gmail.com": o e-mail da ficha sem mostrar inteiro */
function emailCurto(email) {
  const [local = "", dominio = ""] = String(email || "").trim().split("@");
  return dominio ? `${local.slice(0, 3)}•••@${dominio}` : null;
}

// O e-mail: texto simples e HTML (tabelas e estilo na própria linha, que é o que os programas de e-mail respeitam; nenhuma imagem, que muitos bloqueiam).
function montarEmail({ nome, matricula, token, ate }) {
  const link = enderecoDoAcesso(token);
  const entrada = BASE_URL().replace(/^https?:\/\//, "");
  const quem = primeiroNome(nome), dia = diaBr(ate);
  const texto = `Graça e paz, ${quem}!

A secretaria da IEADESPA liberou o seu acesso ao sistema da igreja. Falta só você criar a sua senha.

A sua matrícula: ${matricula}
É com ela que você entra.

Para criar a sua senha, abra este endereço:
${link}

Ele vale até ${dia} e uma vez só.

Depois, para entrar: ${entrada}, com a matrícula e a senha que você criou.

Este e-mail é só para você: não mande para ninguém. A igreja nunca pede a sua senha.
Não é você? Apague este e-mail e avise a secretaria.`;
  const h = escaparHtml;
  const letra = "font-family:Arial,Helvetica,sans-serif";
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>O seu acesso ao sistema da IEADESPA</title></head>
<body style="margin:0;padding:0;background:#EEF2F7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF2F7;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;border:1px solid #D9E1EC;">
<tr><td style="background:#0A2342;border-radius:14px 14px 0 0;padding:18px 24px;${letra};color:#FFFFFF;font-size:18px;font-weight:bold;">IEADESPA<br><span style="font-size:13px;font-weight:normal;color:#C9D6E8;">Sistema da igreja</span></td></tr>
<tr><td style="padding:24px;${letra};color:#1F2A3A;font-size:16px;line-height:1.5;">
<p style="margin:0 0 12px;font-size:20px;font-weight:bold;color:#0A2342;">Graça e paz, ${h(quem)}!</p>
<p style="margin:0 0 18px;">A secretaria liberou o seu acesso ao sistema da igreja. Falta só você <strong>criar a sua senha</strong>.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#F4F7FB;border:1px solid #D9E1EC;border-radius:10px;padding:14px;${letra};color:#1F2A3A;font-size:14px;">A sua matrícula<br><strong style="font-size:28px;letter-spacing:2px;color:#0A2342;">${h(matricula)}</strong><br>É com ela que você entra.</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 8px;"><tr><td align="center" style="background:#FFB800;border-radius:12px;"><a href="${h(link)}" style="display:block;padding:16px 20px;${letra};font-size:18px;font-weight:bold;color:#0A2342;text-decoration:none;">Criar a minha senha</a></td></tr></table>
<p style="margin:0 0 20px;font-size:14px;color:#55637A;text-align:center;">Vale até ${h(dia)} e uma vez só.</p>
<p style="margin:0 0 12px;font-size:14px;">Depois, para entrar: <strong>${h(entrada)}</strong>, com a matrícula e a senha que você criou.</p>
<p style="margin:0;font-size:14px;">Este e-mail é só para você: não mande para ninguém. A igreja nunca pede a sua senha.</p>
</td></tr>
<tr><td style="padding:14px 24px 20px;border-top:1px solid #E4EAF2;${letra};font-size:12px;line-height:1.5;color:#6B778C;">O botão não abriu? Copie este endereço no navegador:<br><span style="word-break:break-all;">${h(link)}</span><br><br>Não é você? Apague este e-mail e avise a secretaria.</td></tr>
</table></td></tr></table></body></html>`;
  return { assunto: "O seu acesso ao sistema da IEADESPA", texto, html };
}

// ---------- quem já tem senha e em que pé está o acesso (em SQL: a ficha, a lista de Pessoas e o envio usam a mesma régua) ----------
// Tem senha: a que ela criou ou, para quem ainda não passou pela entrada nova, a senha antiga do cargo (shared/senhaPessoa.js, a passagem). A provisória não é.
const TEM_SENHA = (m = "m") => `(EXISTS (SELECT 1 FROM SenhasPessoa sp WHERE sp.MembroId = ${m}.MembroId AND sp.Provisoria = 0)
  OR (NOT EXISTS (SELECT 1 FROM SenhasPessoa sp WHERE sp.MembroId = ${m}.MembroId) AND EXISTS (SELECT 1 FROM Lideranca ls WHERE ls.MembroId = ${m}.MembroId AND ls.SenhaHash IS NOT NULL)))`;
// tem e-mail na ficha (a coluna calculada da migração 190 nunca é nula: a ficha sem e-mail leva "#matrícula")
const TEM_EMAIL = (m = "m") => `${m}.EmailChave LIKE N'%_@_%'`;
// o e-mail da ficha de agora, em hash: o acesso mandado para outro endereço não vale mais
const HASH_DO_EMAIL = (m = "m") => `HASHBYTES('SHA2_256', CAST(${m}.EmailChave AS NVARCHAR(160)))`;
// Para GRAVAR nas linhas de uma pessoa (ou das pessoas de um pedido): o índice pelo nome. Com a tabela pequena o banco prefere lê-la inteira, e cada
// gravação esperaria a linha de quem está criando a senha no mesmo instante: duas pessoas se travavam, e uma caía (o erro 1205).
const SO_DA_PESSOA = "WITH (INDEX (IX_AcessosPorEmail_Membro))";
const ULTIMO_ACESSO = (m = "m") => `OUTER APPLY (SELECT TOP 1 x.Situacao, x.CriadoEm, x.EnviadoEm, x.ExpiraEm, x.EmailHash FROM AcessosPorEmail x
  WHERE x.MembroId = ${m}.MembroId AND x.Situacao NOT IN ('CANCELADO', 'USADO') ORDER BY x.AcessoId DESC) ac`;
// CRIOU | NA_FILA | NAO_SAIU | ENVIADO | VENCEU | SEM_ACESSO (pede o ULTIMO_ACESSO na mesma consulta)
const ESTADO = (m = "m") => `CASE WHEN ${TEM_SENHA(m)} THEN 'CRIOU' WHEN ac.Situacao IN ('PENDENTE', 'ENVIANDO') THEN 'NA_FILA' WHEN ac.Situacao = 'FALHOU' THEN 'NAO_SAIU'
  WHEN ac.Situacao = 'ENVIADO' AND ac.EmailHash = ${HASH_DO_EMAIL(m)} THEN CASE WHEN ac.ExpiraEm > SYSUTCDATETIME() THEN 'ENVIADO' ELSE 'VENCEU' END ELSE 'SEM_ACESSO' END`;
const DIA_DO_ENVIO = diaBrasiliaSql("ac.EnviadoEm");
// o filtro da lista de Pessoas -> os estados
const FILTROS = Object.freeze({ sem: ["SEM_ACESSO", "VENCEU"], enviado: ["ENVIADO", "NA_FILA"], falhou: ["NAO_SAIU"], criou: ["CRIOU"] });

module.exports = { VALIDADE_DIAS, MAXIMO, POR_MINUTO, POR_HORA, gerarToken, tokenBemFeito, hashDoToken, enderecoDoAcesso, diaBr, emailCurto, montarEmail,
  TEM_SENHA, TEM_EMAIL, HASH_DO_EMAIL, SO_DA_PESSOA, ULTIMO_ACESSO, ESTADO, DIA_DO_ENVIO, FILTROS, MENSAGEM_BOTAO };
