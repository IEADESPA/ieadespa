# O pacote de 31/12/2026: o bloco pela metade e a saída do Excluir congregação (#316, #333, #309)

Ramo `pacote-3112` → `main`. Marco: Lançamento (01/01/2027). Este é o texto do pull request.

**Vai depois do #343** (a situação e o endereço na importação), depois da importação da planilha e **só com o OK do responsável**. O ramo
nasce da ponta do #343 (`7838034c`). Da importação, só muda o texto de dois avisos: a congregação excluída não manda mais **Trazer de volta**,
que deixa de existir. A regra é a mesma.

## O que muda

- **O bloco de recibo já começado (#316):** entra na entrega de sempre, sem tela nova (decisão do responsável de 30/12/2026, 16h52). Em
  **Finanças › Blocos de recibo › Livro de entrada e saída › Registrar saída**, a Tesouraria Geral digita o **primeiro recibo em branco**. No começo do bloco,
  ele sai inteiro. No meio, o sistema avisa ("pela metade: começa no 60.180; 29 folhas já usadas antes do sistema") e entrega assim: o
  lançamento começa ali, e as folhas de antes não pedem lançamento nem travam o fechamento do mês. O bloco sem lote, ou que ainda não chegou,
  é recusado, com o que falta cadastrar. A entrega errada se desfaz em **Desfazer**, no livro, enquanto nenhum recibo dela foi usado.
- **A tela reprovada em 30/12, "Blocos que já estão na congregação":** a rota dela, que tinha ficado sem uso, sai.
- **Congregação não se exclui (#333):** saem o **Excluir**, o **Trazer de volta**, a tela e a rota (decisão do responsável de 30/12/2026,
  17h15). **Fechar ou juntar** continua igual: a que fecha guarda o nome e o número, e nenhuma outra muda. O cartão **Fechadas**, em **Áreas e
  números**, fica só para ver.
- **O teste que barrava a publicação por 1 milésimo de segundo (#309):** aceita a folga do temporizador do Node. O sistema não muda.

A casca do aplicativo passa da `v178` para a `v181` (a 179 e a 180 são do homolog).

## As migrações

**Nenhuma nova.** A 238 (`JaEstava`) passa a guardar a marca do bloco pela metade. A 512 (`ExcluidaEm`) fica no banco, sem uso: as listas
continuam a lê-la. As duas já estão na produção desde o pacote de 30/12.

## Antes do merge

1. O #343 no ar (DEPLOY OK), a importação **terminada** e conferida, o portão deste pacote aprovado e o **OK do responsável** escrito no PR.
2. As consultas, **só de leitura**, com o resultado anotado no PR:

   ```sql
   -- (a) alguma congregação excluída? Esperado: nenhuma linha
   SELECT CongregacaoId, Nome, Numero, ExcluidaEm FROM dbo.Congregacoes WHERE ExcluidaEm IS NOT NULL;
   -- (b) algum bloco registrado sem lote, pela rota que sai? Esperado: 0 e 0
   SELECT (SELECT COUNT(*) FROM dbo.FinBlocos WHERE LoteId IS NULL) AS BlocosSemLote,
          (SELECT COUNT(*) FROM dbo.FinLivroBlocos WHERE JaEstava = 1) AS JaEstavam;
   -- (c) importação ou prévia aberta? Esperado: nenhuma em andamento
   SELECT Situacao, COUNT(*) AS Quantos FROM dbo.ImportacoesMembros GROUP BY Situacao;
   ```

   - **(a) deu alguma linha: não publicar ainda.** Neste pacote não há mais o **Trazer de volta**, e a excluída ficaria fora de todas as
     listas. Primeiro, **pela tela**: a Geral abre **Estrutura › Áreas e números**, cartão **Excluídas**, toca em **Trazer de volta** e escreve
     a senha. Ela volta no fim da lista, com o próximo número. Se ela não funciona mais, depois se fecha em **Fechar ou juntar**. Repetir a
     consulta até não vir nenhuma linha.
   - **(b) deu algum bloco: não publicar ainda, e chamar o suporte.** O código novo só conhece bloco de um lote da gráfica: o lote que cercasse
     esse bloco seria recusado. Ninguém tem tela para isso, então o esperado é zero.
3. A cópia do banco, na conta da IEADESPA, **depois da importação**. Só com "Online" se aperta o merge:

   ```bash
   export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
   date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
   az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-pacote-3112
   az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-pacote-3112 --query status   # esperar "Online"
   ```

   A cópia fica 7 dias e depois se apaga (`az sql db delete ... --name app-db-prod-antes-pacote-3112 --yes`): enquanto existir, é um banco a
   mais na conta. **Não serve a cópia de antes da importação:** nela não estão as pessoas que entraram.

## Depois do deploy

1. `bash tools/conferir-deploy.sh`: a última linha tem de ser **DEPLOY OK**.
2. Quem está com o sistema aberto atualiza a página. Não precisa entrar de novo. A Tesouraria Geral, **antes de registrar qualquer saída**: na
   tela antiga, aberta desde antes, qualquer folha servia para achar o bloco; agora o número digitado é onde ele começa.
3. Com a Geral, só olhar: em **Estrutura › Áreas e números**, o cartão **Fechadas** não tem mais o **Excluir**; na ficha de uma congregação,
   não há **Excluir a congregação**.
4. Com a Tesouraria Geral, só olhar: em **Registrar saída**, o campo se chama **Primeiro recibo em branco**. Nada de dado de teste na produção.

## O plano de volta

**A. A volta do código (o caminho normal):** `git revert -m 1 <commit do merge>` na `main`, por pull request, com a casca num número acima de
todos os já usados, e o deploy (~10 minutos). O #343 e a importação continuam no ar. Não há banco para desfazer. Com o código de antes:

- **Bloco já entregue pela metade:** continua com a congregação, e o lançamento continua no recibo certo, porque o código de antes já lê essa
  marca (ensaiado em 31/12: veja os testes). No livro, a linha passa a dizer "Já estava na congregação", e some o **Desfazer**: desfaça
  **antes** a entrega errada.
- **Entregar outro bloco começado: não.** O código de antes aceita o recibo do meio e entrega o bloco **inteiro**, desde a primeira folha. As
  folhas usadas antes do sistema virariam pendência. Enquanto durar a volta, só blocos novos.
- **O Excluir congregação volta a aparecer**, e ninguém deve usar (decisão do responsável). Se só o bloco tiver problema, é melhor desfazer só
  ele: `git revert -m 1 6da0312c`, com as telas geradas de novo (`npm run build` em `front/`) e a casca acima.

**B. A volta do banco, só se a A não bastar:** a cópia `app-db-prod-antes-pacote-3112` no lugar do banco da produção (`az sql db rename` do
banco de agora para outro nome e da cópia para `app-db-prod`), depois da volta do código. Perde-se **tudo** o que entrou depois da cópia, em
todos os módulos.

## Os testes rodados (31/12/2026)

Só dados de mentira. No SQL Server de verdade quer dizer no LocalDB, num banco próprio do ramo.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | **10.571** testes em 381 conjuntos, todos certos |
| Tipos do front (`npm run check`) e o gerado (`npm run conferir`) | **0 erros**; o gerado é igual à fonte |
| Telas do Financeiro, os blocos (pela metade, folhas, desfazer, livro, saída, rastreio, vazias e lotes) | **723/723** |
| Telas da Estrutura, inteiras | **2.537/2.537** |
| SQL Server: o bloco pela metade (`e2e-316`) | **79/79** |
| SQL Server: a importação com a situação e o endereço (`e2e-340`) | **56/56** |
| SQL Server: as áreas e as igrejas (`e2e-412-estrutura-areas` e `-igrejas`), base `cenario-509` | **51/51** e **72/72** |
| SQL Server: mudar de área, fechar e juntar (`e2e-412-estrutura-mudancas`), base `cenario-509` | **363/363** em 31/12 e **364/364** com o relógio em 15/12 |
| SQL Server: o ensaio do lançamento (`e2e-079`) | **89/89** |
| O teste da #309 com as esperas adiantadas 1 ms | falha sem a folga (282 ms para 280) e passa com ela; sem descontar as consultas, falha |

**O ensaio da volta (31/12/2026), no LocalDB:** o código do pacote entregou blocos inteiros e pela metade, desfez uma entrega, lançou recibos e
recebeu um bloco de volta. Depois, o código da `main` de agora (`e1c2e2be`), no mesmo banco, fez **12/12**: as leituras (blocos, folhas, lotes,
livro, rastreio, planilha e repasse) sem erro e com os mesmos números, e lançar, mandar o repasse, devolver, entregar de novo e fechar o mês. Ficou
confirmado que ele entrega o bloco **inteiro** quando se digita um recibo do meio.

**A homologação (31/12/2026):** no ar com a casca `v180` (DEPLOY OK no `05588358`), só com contas e dados fictícios.

- Blocos, pela tela da Tesouraria Geral: **17/17**. O recibo do meio avisa na hora, a entrega vai ao livro como "pela metade" e o **Desfazer**
  devolve o bloco. A congregação leva 403, igual para a entrega que existe e a que não existe.
- Áreas e números, no notebook e no celular: **14/14**. Nenhum **Excluir**, nem na lista nem na ficha, e a rota de excluir e a de trazer de
  volta respondem 405. A homologação não tem congregação fechada: o cartão **Fechadas** foi visto com uma fictícia posta só na resposta que o
  navegador recebeu.
- A prévia da importação: **9/9**, com os mesmos números de antes deste pacote (20 pessoas inventadas, 16 completas e 4 a completar). Foi
  descartada no fim.

**Não foi provado na homologação:** lançar recibos no bloco pela metade (provado no LocalDB) e a volta do código (ensaiada só no LocalDB).
