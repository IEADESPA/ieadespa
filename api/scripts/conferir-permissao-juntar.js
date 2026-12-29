// conferir-permissao-juntar.js — a leitura que prova, sem mudar nada no banco, se o usuário da conexão tem o ALTER que o juntar fichas e o desfazer pedem
// (#110; a regra e a consulta estão em shared/permissaoJuntar.js). Roda pela tarefa manual do GitHub (.github/workflows/sistema-permissao-juntar.yml),
// que passa no firewall do banco e usa o mesmo segredo da conexão que o deploy grava no aplicativo.
//
// Imprime só números e o veredito (o registro das Actions de um repositório público é público): nunca o usuário, o banco, o servidor nem a mensagem do
// driver. Saída: 0 = PERMISSAO OK; 2 = FALTA O ALTER; 1 = não conectou ou não leu (o motivo só pelo código).
//
// Uso: SQL_CONNECTION_STRING=... AMBIENTE=homologacao|producao node scripts/conferir-permissao-juntar.js
"use strict";
const sql = require("mssql");
const { ler, linhasDoRelatorio, veredito, motivoDaFalha } = require("../shared/permissaoJuntar");

const TENTATIVAS = 5;
const ESPERA_MS = 20000;   // o banco da homologação pausa sozinho: a primeira conexão pode levar até um minuto (o erro 40613)

async function conectar(cadeia) {
  let ultimo;
  for (let n = 1; n <= TENTATIVAS; n++) {
    try { return await sql.connect(cadeia); } catch (e) {
      ultimo = e;
      console.log(`tentativa ${n}/${TENTATIVAS} de conexão falhou: ${motivoDaFalha(e)}`);
      if (/ 40615 /.test(` ${motivoDaFalha(e)} `)) break;   // o firewall: outra tentativa no mesmo runner dá o mesmo
      if (n < TENTATIVAS) await new Promise((r) => setTimeout(r, ESPERA_MS));
    }
  }
  throw ultimo;
}

async function principal() {
  const cadeia = process.env.SQL_CONNECTION_STRING;
  if (!cadeia) { console.log("Defina SQL_CONNECTION_STRING (o segredo da conexão) antes de rodar."); return 1; }
  let pool;
  try {
    pool = await conectar(cadeia);
    const linha = await ler(pool);
    for (const l of linhasDoRelatorio(linha, process.env.AMBIENTE)) console.log(l);
    return veredito(linha).ok ? 0 : 2;
  } catch (e) {
    console.log(`NAO CONFERIDO: ${motivoDaFalha(e)}`);
    return 1;
  } finally {
    if (pool) await pool.close().catch(() => {});
  }
}

principal().then((codigo) => { process.exitCode = codigo; });
