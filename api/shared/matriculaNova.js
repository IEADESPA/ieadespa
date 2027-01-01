// shared/matriculaNova.js (FASE 10, v10.1b) — a matrícula da pessoa nova, uma regra só para o cadastro (GestaoPessoas) e para o aceite da fila (passo 4).
// Decisão do responsável (13/11/2026): o menor número liberado ao juntar fichas que ninguém usa (MatriculasLivres), senão a maior + 1.
// #342 (30/12/2026): depois da importação concluída, a pessoa nova recebe a MENOR matrícula VAGA (nunca usada, ou de uma ficha juntada ou excluída, a #341);
// sem vaga no meio, a próxima do fim. Quem saiu do rol continua com a ficha, então o número dele não fica vago. Antes da importação, e com uma importação
// andando, vale a regra de cima (é por ela que a própria importação numera quem veio sem matrícula). E nunca sai um número que esteja numa planilha em
// prévia ou importando: ele já tem dono. A importação que parou e a rotina encerrou apaga os números de quem faltou (só ficam os nomes): até a importação só
// deles, também vale a regra de cima, para um número baixo daquela planilha não ir para outra pessoa.
// #143 (10/12/2026): quem cria a ficha calcula o número DENTRO da própria transação, debaixo da trava de aplicação TRAVA_MATRICULA_NOVA (sp_getapplock, dona a
// transação, solta no commit): vários cadastros no mesmo instante saem um de cada vez, cada um com o seu número, sem erro. Os dois caminhos (o "Cadastrar" e o
// aceite da fila) pegam esta trava DEPOIS da trava do nome (dadosUnicosDb), sempre nessa ordem, para um nunca esperar o outro em roda. A chave primária
// continua de guarda (ehMatriculaRepetida): o número digitado na tela antiga não passa pela trava.

// rq = uma função que devolve um pedido novo (pool.request ou new sql.Request(tx))
async function proximaMatricula(rq) {
  const r = await rq().query(`
    WITH naPlanilha AS (
      SELECT l.Matricula AS n FROM ImportacoesMembrosLinhas l JOIN ImportacoesMembros i ON i.ImportacaoId = l.ImportacaoId
      WHERE l.Matricula IS NOT NULL AND l.NumeroNovo = 0 AND l.Estado = N'PENDENTE' AND i.Situacao IN (N'PREVIA', N'IMPORTANDO')
    ), ocupada AS (SELECT MembroId AS n FROM MembroReferencia UNION SELECT n FROM naPlanilha),
    -- a menor vaga é o 1 ou vem logo depois de uma ocupada
    vaga AS (
      SELECT c.n FROM (SELECT 1 AS n UNION SELECT n + 1 FROM ocupada WHERE n < 2147483647) c
      WHERE c.n > 0 AND NOT EXISTS (SELECT 1 FROM ocupada o WHERE o.n = c.n)
    )
    SELECT CASE WHEN EXISTS (SELECT 1 FROM ImportacoesMembros i WHERE i.Situacao = N'CONCLUIDA')
        AND NOT EXISTS (SELECT 1 FROM ImportacoesMembros i WHERE i.Situacao = N'IMPORTANDO')
        AND NOT EXISTS (SELECT 1 FROM ImportacoesMembrosLinhas l WHERE l.Estado = N'FORA' AND l.Problemas = N'NAO_TERMINOU'
          AND NOT EXISTS (SELECT 1 FROM ImportacoesMembros r WHERE r.Situacao = N'CONCLUIDA' AND r.ImportacaoId <> l.ImportacaoId))
      THEN (SELECT MIN(n) FROM vaga)
      ELSE COALESCE(
        (SELECT MIN(l.MembroId) FROM MatriculasLivres l WHERE NOT EXISTS (SELECT 1 FROM ocupada o WHERE o.n = l.MembroId)),
        (SELECT MIN(n) FROM vaga WHERE n > (SELECT ISNULL(MAX(MembroId), 0) FROM MembroReferencia)))
      END AS id`);
  return Number(r.recordset[0].id);
}
// A TRAVA DAS MATRÍCULAS (decisão do responsável, 23/11/2026: "Ninguém vai ser cadastrado antes da importação. Eu só vou liberar depois de importar."):
// enquanto não existir uma importação do sistema pago CONCLUÍDA (ImportacoesMembros, migração 185), nenhum caminho cria ficha NOVA — o "Cadastrar" (gerada ou
// digitada), o importador antigo, o aceite e o lançar na fila e o "Quero me cadastrar" do site. Fica FORA de proximaMatricula de propósito: a própria
// importação (importacaoMembrosDb) chama proximaMatricula para as linhas sem número. CONCLUIDA só nasce no último lote e nunca volta atrás, então conferir
// e depois gravar é seguro (o "liberado" não volta a "travado"). A tabela tem uma linha por prévia (poucas, para sempre): sem índice próprio.
const MSG_TRAVADA = "As matrículas novas só começam depois da importação do sistema pago.";
async function matriculasLiberadas(rq) {
  const r = await rq().query(`SELECT CASE WHEN EXISTS (SELECT 1 FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA') THEN 1 ELSE 0 END AS liberadas`);
  const l = r && r.recordset && r.recordset[0];
  return !!l && Number(l.liberadas) === 1;   // sem resposta = travada (falha fechada)
}
// O erro do banco é a chave primária repetida (outra matrícula igual), e não o CPF repetido (índice único UX_MembroReferencia_Cpf)?
const ehMatriculaRepetida = (e) => !!e && (e.number === 2627 || e.number === 2601) && !/UX_MembroReferencia_Cpf/i.test(String(e.message || "")) && /PRIMARY KEY|PK_/i.test(String(e.message || ""));
const ehCpfRepetido = (e) => !!e && (e.number === 2627 || e.number === 2601) && /UX_MembroReferencia_Cpf/i.test(String(e.message || ""));

const TRAVA_MATRICULA_NOVA = "matricula-nova";
// Quanto os dois caminhos esperam pelas travas do cadastro (a da matrícula nova e, na fila, a do CPF). Fica ABAIXO dos 15 s que o driver (mssql) põe em
// todo pedido sem limite próprio: a recusa vem da própria trava ("não veio"), não do corte do pedido (portão de 10/12/2026, I-1: com 20 s, o corte chegava
// antes e o "Tente de novo" virava um erro 500).
const ESPERA_TRAVA_MS = 12000;

module.exports = { proximaMatricula, matriculasLiberadas, MSG_TRAVADA, ehMatriculaRepetida, ehCpfRepetido, TRAVA_MATRICULA_NOVA, ESPERA_TRAVA_MS };
