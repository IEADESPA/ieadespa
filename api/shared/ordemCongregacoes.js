// shared/ordemCongregacoes.js — a ordem de TODA lista de congregações (e de áreas): pelo número, 1, 2, 3 ... 40 (a #332, 30/12/2026).
// O nome guarda o número como texto ("11 - Nova Jerusalém"), e a ordem pelo nome saía 1, 11, 12, 2, 20. A regra, uma só para o servidor:
//   1. a coluna Numero (Congregacoes e Areas), quando preenchida;
//   2. sem ela, o número do nome: até 4 algarismos no começo, seguidos de traço ("11 - Nova Jerusalém"), ou "Área 2". A "3ª Igreja" não tem número;
//   3. sem nenhum dos dois, no fim, pelo nome.
// No SQL: `ORDER BY ${ordemPorNumero("c")}` (c é o apelido de Congregacoes ou de Areas). No JavaScript: `lista.sort(porNumero)`.
// O teste ordemCongregacoesGuarda varre a API e acusa um ORDER BY de congregação ou de área só pelo nome.
// A tela tem a mesma regra em front/src/comum/ordem.ts.
const SEM_NUMERO = 2147483647;   // o maior INT: sem número, no fim

// o número do nome, no SQL Server; sem número, NULL (o traço somado no fim é só para o LEFT nunca receber um tamanho negativo)
const numeroDoNomeSql = (coluna) => {
  const nome = `LTRIM(${coluna})`, daArea = `SUBSTRING(${nome}, 6, 4)`, antesDoTraco = `LEFT(${nome}, CHARINDEX(N'-', ${nome} + N'-') - 1)`;
  return `CASE WHEN ${nome} LIKE N'Área [0-9]%' THEN NULLIF(TRY_CONVERT(INT, LEFT(${daArea}, PATINDEX(N'%[^0-9]%', ${daArea} + N'x') - 1)), 0)`
    + ` WHEN ${nome} LIKE N'[0-9]%-%' AND LEN(${antesDoTraco}) <= 4 THEN NULLIF(TRY_CONVERT(INT, ${antesDoTraco}), 0) END`;
};

/** só a chave do número (para o GROUP BY e o DISTINCT, que pedem a mesma expressão nos dois lugares) */
const chaveDoNumero = (apelido) => `COALESCE(${apelido}.Numero, ${numeroDoNomeSql(`${apelido}.Nome`)}, ${SEM_NUMERO})`;

/** o trecho do ORDER BY: o número e, no empate, o nome */
const ordemPorNumero = (apelido) => `${chaveDoNumero(apelido)}, ${apelido}.Nome`;

/** o número de um lugar { numero?, nome }; sem número, null */
function numeroDe({ numero, nome } = {}) {
  if (numero !== null && numero !== undefined && numero !== "" && Number.isFinite(Number(numero))) return Number(numero);
  const m = /^\s*(?:(\d{1,4})\s*-|Área (\d{1,4}))/i.exec(String(nome || ""));
  return (m && Number(m[1] || m[2])) || null;
}

/** compara dois lugares { numero?, nome } pela mesma regra do SQL */
function porNumero(a, b) {
  return (numeroDe(a) ?? SEM_NUMERO) - (numeroDe(b) ?? SEM_NUMERO)
    || String((a && a.nome) || "").localeCompare(String((b && b.nome) || ""), "pt-BR", { numeric: true });
}

module.exports = { ordemPorNumero, chaveDoNumero, numeroDe, porNumero };
