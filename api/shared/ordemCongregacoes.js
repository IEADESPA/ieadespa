// shared/ordemCongregacoes.js — a ordem de TODA lista de congregações (e de áreas): pelo número, 1, 2, 3 ... 40 (a #332, 30/12/2026).
// O nome guarda o número como texto ("11 - Nova Jerusalém"), e a ordem pelo nome saía 1, 11, 12, 2, 20. A regra, uma só para o servidor:
//   1. a coluna Numero (Congregacoes e Areas), quando preenchida;
//   2. sem ela, o número do começo do nome ("11 - Nova Jerusalém", "Área 2");
//   3. sem nenhum dos dois, no fim, pelo nome.
// No SQL: `ORDER BY ${ordemPorNumero("c")}` (c é o apelido de Congregacoes ou de Areas). No JavaScript: `lista.sort(porNumero)`.
// O teste ordemCongregacoesGuarda varre a API e acusa um ORDER BY de congregação ou de área só pelo nome.
// A tela tem a mesma regra em front/src/comum/ordem.ts.
const SEM_NUMERO = 2147483647;   // o maior INT: sem número, no fim

// o número do começo do nome, no SQL Server; sem número no começo, NULL
const numeroDoNomeSql = (nome) => {
  const limpo = `REPLACE(${nome}, N'Área ', N'')`;
  return `TRY_CONVERT(INT, NULLIF(LEFT(${limpo}, PATINDEX(N'%[^0-9]%', ${limpo} + N'x') - 1), N''))`;
};

/** só a chave do número (para o GROUP BY e o DISTINCT, que pedem a mesma expressão nos dois lugares) */
const chaveDoNumero = (apelido) => `COALESCE(${apelido}.Numero, ${numeroDoNomeSql(`${apelido}.Nome`)}, ${SEM_NUMERO})`;

/** o trecho do ORDER BY: o número e, no empate, o nome */
const ordemPorNumero = (apelido) => `${chaveDoNumero(apelido)}, ${apelido}.Nome`;

/** o número de um lugar { numero?, nome }; sem número, null */
function numeroDe({ numero, nome } = {}) {
  if (numero !== null && numero !== undefined && numero !== "" && Number.isFinite(Number(numero))) return Number(numero);
  const m = /^(?:Área )?(\d+)/i.exec(String(nome || ""));
  return m ? Number(m[1]) : null;
}

/** compara dois lugares { numero?, nome } pela mesma regra do SQL */
function porNumero(a, b) {
  return (numeroDe(a) ?? SEM_NUMERO) - (numeroDe(b) ?? SEM_NUMERO)
    || String((a && a.nome) || "").localeCompare(String((b && b.nome) || ""), "pt-BR", { numeric: true });
}

module.exports = { ordemPorNumero, chaveDoNumero, numeroDe, porNumero };
