# O pacote de 30/12/2026: Financeiro, Membros, Estrutura e o menu (#319, #317, #313, #316, #323, #327, #328, #322, #325, #326, #329, #332, #334, #333)

Ramo `implantacao-3012` → `main`. Marco: Lançamento (01/01/2027). Este é o texto do pull request. A #320 (PR #324) já está
na main.

## O que muda

- **Saldos de dezembro (#313):** a tela **Saldos de abertura** deixa de existir (decisão do responsável de 30/12/2026, 16h09): sai do menu, do
  Painel e dos textos, e o endereço antigo leva ao Painel. Todo caixa começa zerado em janeiro, e lançar, repassar, pagar e fechar o mês
  funcionam assim. O saldo que veio de dezembro é uma entrada comum, com o motivo "Saldo anterior": nos departamentos e secretarias já se
  faz; no Tesouro Geral, na Convenção e nas congregações, vem em janeiro. A tabela, a rota e a migração 237 ficam, sem porta na tela.
- **Blocos de recibo (#316, parte):** o bloco aparece pela faixa dos recibos, e com mais de um a tesouraria escolhe em **Trocar de bloco**. A
  bloco começado entra na entrega de sempre: em **Registrar saída**, digita-se o primeiro recibo em branco, e no meio do bloco o sistema entrega
  pela metade (a migração 238 guarda essa marca). A tela "Blocos que já estão na congregação", **reprovada** em 30/12/2026, e a rota dela saíram.
- **Busca e avisos (#317):** abrem o Financeiro novo, e as telas antigas recusam o lançamento de 2027, dizendo onde lançar.
- **O Painel de Finanças (#323):** Finanças abre num Painel próprio, e não mais nos blocos de recibo: o que falta fazer, os números e os atalhos
  de cada nível. Cada um vê só o que já via. Sem migração.
- **O Conselho Fiscal abre a parte dele (#327):** quem é só do Conselho via o menu da Tesouraria Geral e o aviso "Você não tem permissão para
  isso". Sem migração.
- **Relatório do mês (#328):** com o mês em curso, nenhuma congregação aparece atrasada.
- **Minhas contribuições (#322, parte):** só o número do recibo, sem o do bloco. A folha do mural fica para depois.
- **Pôr no cargo quem falta completar (#325):** na Estrutura, a busca de **Quem** acha a pessoa que veio da planilha, e a ficha se completa no
  mesmo quadro, antes de pôr no cargo. Só completa quem já podia; os outros veem a quem pedir. Sem migração.
- **Lançamentos (#326 e #329):** enquanto salva, o botão diz "Salvando…" e a tela espera, com a folha como foi digitada. O dia do lançamento
  escolhido continua até a pessoa mudar. Sem migração.
- **As congregações na ordem do número (#332):** toda lista do sistema em 1, 2, 3 até a 40, e a Área 2 antes da Área 10. Sem migração.
- **O alcance das leituras (#334):** a conciliação por congregação e o relatório de origem e destino seguem a congregação de cada um. Quem é
  da Geral continua vendo todas. A receita acessória entra na congregação de quem registra. Sem migração.
- **Excluir a congregação desativada (#333):** a Geral tira do sistema a congregação desativada e vazia, com a senha; as outras descem um
  número, também no nome. Nada se apaga, e dá para **Trazer de volta**. **Fechar ou juntar** não muda o número de ninguém: a fechada guarda o
  dela e aparece em **Fechadas**, na tela Áreas e números, com o **Excluir**. Migração 512.
- **Tablet e notebook com zoom (#319):** com o menu da esquerda aberto, as telas do Membros e a Minha vida cabem no espaço.

A casca do aplicativo passa da `v160` para a `v175`.

## As migrações

O deploy roda as três antes de publicar o código. As três podem rodar mais de uma vez.

- **237 (saldo de abertura):** acrescenta a situação "estornado", com quem e quando. **Muda dado:** todo saldo que estiver esperando o
  Conselho Fiscal passa a valer, com o movimento em 01/01/2027. Os votos já dados ficam guardados; os devolvidos não mudam. O esperado é não
  haver nenhum: o Financeiro novo ainda não abriu. Se houver, e o valor estiver errado, corrige-se pela rota do estorno, com o suporte: não há
  mais tela.
- **238 (blocos já entregues):** `FinBlocos.LoteId` passa a aceitar vazio e `FinLivroBlocos` ganha a coluna `JaEstava` (0 em tudo o que já
  existe). Não muda nem apaga dado nenhum.
- **512 (excluir a congregação):** `Congregacoes` ganha `ExcluidaEm` e `ExcluidaPor`, vazias, e uma conferência. Não muda nem apaga dado nenhum.

## Antes do merge

1. O PR #324 no ar na produção (DEPLOY OK), o portão aprovado, a homologação conferida e o **OK do responsável** escrito no PR.
2. **Ninguém lança saldo de abertura durante a publicação** (do merge até o DEPLOY OK). Entre a migração e o código novo, o saldo lançado
   ainda entraria como "esperando o Conselho Fiscal", e no código novo ninguém mais vota. Se acontecer, rodar o deploy de novo resolve: a 237
   faz valer o que ficou esperando.
3. A consulta de antes, para anotar no PR quantos saldos vão passar a valer (só leitura):

   ```sql
   SELECT Situacao, COUNT(*) AS Quantos FROM dbo.FinSaldosAbertura GROUP BY Situacao;
   ```

4. A cópia do banco, na conta da IEADESPA. Só depois de "Online" se aperta o merge:

   ```bash
   export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
   date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
   az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-3012
   az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-3012 --query status   # esperar "Online"
   ```

   A cópia fica 7 dias e depois se apaga (`az sql db delete ... --name app-db-prod-antes-3012 --yes`): enquanto existir, é um banco a mais
   na conta. Não serve a cópia de antes da #320: entre as duas entram dados.

## Depois do deploy

1. `bash tools/conferir-deploy.sh`: a última linha tem de ser **DEPLOY OK**.
2. A mesma consulta: nenhuma linha em `CONSELHO`.
3. **Quem está com o sistema aberto precisa sair e entrar de novo.** Só atualizar a página não basta: o menu do Conselho Fiscal (#327) depende
   do que a entrada nova traz.
4. Com a Tesouraria Geral: em **Finanças**, o item **Saldos de abertura** não aparece mais no menu nem no Painel, e **Blocos de recibo** abre
   sem o botão **Blocos que já estão na congregação**. Só olhar: nada de dado de teste na produção.

## O plano de volta

**A. A volta do código (o caminho normal):** `git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). As
três migrações ficam no banco. A #320 continua no ar, porque entrou antes, em outro PR. Com o código de antes:

- **237:** os saldos que já valem continuam valendo. Os novos voltam a esperar o Conselho Fiscal. O centro com saldo **estornado** não aceita
  outro nesse código, e aparece com o **valor estornado** como se ele valesse. O esperado é não
  haver nenhum; se houver, acerta-se pela rota, com o suporte, **antes** de voltar.
- **238:** o bloco já registrado continua com a congregação, e o lançamento parte do próximo recibo em branco dele. Some a escolha
  **Trocar de bloco**, e não se entregam outros blocos pela metade. Enquanto durar a volta,
  **não devolva nem entregue de novo** um bloco entregue pela metade: o código de antes não conhece essa marca. Isto vem da
  leitura do código de antes e do ensaio de 30/12 no LocalDB, no portão da junção.
- **512:** a congregação excluída continua desativada, e os números que desceram continuam como ficaram. Somem o cartão **Excluídas** e o
  **Trazer de volta**: traga de volta **antes** a que precisar.

**B. A volta do banco, só se a A não bastar:**

- **238:** o bloco `VOLTA-238`, no fim da própria migração, desfaz a coluna e o vazio. Roda à mão, e para sem mexer em nada se algum bloco já
  foi entregue pela metade.
- **237:** não tem volta por comando: os saldos que passaram a valer não voltam a esperar o voto. Só pela cópia.
- **512:** o bloco `VOLTA-512`, no começo da própria migração, tira as duas colunas. Depois dele, a excluída vira uma desativada comum; quem
  excluiu e quando fica na trilha.
- **A cópia** `app-db-prod-antes-3012` no lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da cópia para
  `app-db-prod`), depois da volta do código. Perde-se **tudo** o que entrou depois da cópia, em todos os módulos.

## Os testes rodados (30/12/2026)

Só dados de mentira.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | o número está no pull request |
| Telas (API de mentira): o Financeiro, a Estrutura e o Membros, inteiros | o número está no pull request |
| Tipos do front (`npm run check`) e o gerado (`npm run conferir`) | **0 erros**; o gerado é igual à fonte |
| No SQL Server de verdade: excluir a congregação (#333), com a 512 duas vezes e as corridas | **200/200** |
| No SQL Server de verdade: a ordem do número (#332) | **25/25**, 62 de 62 consultas |
| No SQL Server de verdade: completar a ficha ao pôr no cargo (#325), com 5.987 pessoas | **37/37** |
| No SQL Server de verdade: o alcance do Financeiro (#334) | **33/33** |
| As migrações 237, 238 e 512 | rodaram na homologação (fluxos 52810654120 e 52821168000) |
| Na homologação: entrar só com a senha, com três contas, no notebook e no celular | **12/12** |
| Na homologação: registrar 2 blocos, lançar do meio, trocar de bloco | **7/7** |
| Na homologação: lançar e estornar um saldo; o menu do Membros | **3/3** e **5/5** |

A prova do pacote inteiro na homologação fica escrita no pull request.
