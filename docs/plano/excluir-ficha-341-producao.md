# Excluir a ficha de quem já tinha saído e a menor matrícula vaga (#341, #342)

Ramo `excluir-membro-e-matricula-vaga` → `main`. Marco: Lançamento (01/01/2027). Vai ao ar **depois** da importação (#340, PR #343). Este é o
texto do pull request.

## O que muda

- **Excluir a ficha (#341):** a planilha do sistema pago traz gente que já tinha saído do ministério. Até **31/01/2027**, a Secretaria Geral e o
  Presidente tiram essas fichas, uma (na ficha, **Excluir a ficha**) ou até 50 de uma vez (em **Membros › Pessoas**, **Excluir várias**), com a senha
  e o motivo. Saem a ficha, o endereço, a senha, as entradas abertas, a chave de acesso, os avisos, as pendências, os laços de família, a
  carteirinha e a linha da importação. Fica guardado o número, com quem excluiu, quando e o motivo. **Não dá para desfazer.**
- **O que continua na trilha da Auditoria:** ela não se apaga nem muda. Se alguém já tinha cadastrado ou corrigido a ficha à mão, essa mudança antiga, que
  pode ter o nome da pessoa e o dos pais, continua guardada, e a tela avisa quando é o caso. A ficha que só veio da planilha tem na trilha a linha da
  importação, sem o nome (a congregação e parte do CPF). Só a Geral vê a Auditoria, e a lista passa a mostrar essas linhas como "ficha excluída", sem o
  nome e sem os dados, para não parecerem da pessoa que recebeu o número depois.
- **Quem não sai:** quem tem dízimo ou oferta lançado, cargo, termo aceito, saída do rol ou qualquer outro registro. A tela diz o porquê, e também
  qual matrícula do pedido não existe mais.
- **Depois de 31/01/2027** os botões somem e o servidor recusa. Quem sai da igreja não passa por aqui: sai do rol, com o nome no registro.
- **A menor matrícula vaga (#342):** depois da importação concluída, a pessoa nova recebe o menor número que ninguém usa, e não mais o maior mais 1.
  Quem recebe o número de uma ficha excluída não herda nada dela. A matrícula de quem saiu do rol não fica vaga.
- **O número que está numa planilha não vai para outra pessoa:** nem com a prévia aberta, nem com a importação andando, nem quando ela para no meio
  e falta importar o resto. A própria importação numera como antes quem veio sem matrícula (a maior mais 1).

A casca do aplicativo passa para a `v182`.

## A migração 514

Cria duas tabelas, vazias: `FichasExcluidas` (o número, o motivo, quem e quando) e `SessoesRevogadas` (as entradas que estavam abertas na ficha
excluída, para continuarem recusadas). Não muda nem apaga dado nenhum, e pode rodar mais de uma vez. O deploy roda a migração antes de publicar o
código.

## Antes do merge

1. O PR #343 no ar na produção (DEPLOY OK) e a **importação de verdade concluída**. A consulta, só de leitura, tem de mostrar uma `CONCLUIDA`, e
   nenhuma `PREVIA` nem `IMPORTANDO`:

   ```sql
   SELECT Situacao, COUNT(*) AS Quantos FROM dbo.ImportacoesMembros GROUP BY Situacao;
   ```

2. O portão aprovado, as telas aprovadas pelo responsável, a homologação conferida e o **OK dele** escrito no PR.
3. **Quem ficou de fora da importação** (a lista de problemas) não guarda o número antigo: quando ela termina, ficam só o nome e o motivo, e o
   número conta como vago. Quem tem de manter o número precisa entrar na própria importação, com a planilha corrigida antes de confirmar.
4. A cópia do banco, na conta da IEADESPA. Só depois de "Online" se aperta o merge:

   ```bash
   export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
   date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes
   az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-341
   az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-341 --query status   # esperar "Online"
   ```

   A cópia fica 7 dias e depois se apaga. Ela guarda as fichas que forem excluídas nesses dias.

## Depois do deploy

1. `bash tools/conferir-deploy.sh`: a última linha tem de ser **DEPLOY OK**.
2. Com a Secretaria Geral, em **Membros › Pessoas**, o botão **Excluir várias** aparece. Só olhar: nada de dado de teste na produção.
3. A primeira exclusão de verdade é de **uma** pessoa só; conferidos o nome e o número, siga com as outras.

## O plano de volta

- **O código:** `git revert -m 1 <o merge deste PR>` por um PR novo, com a casca num número acima. O código de antes funciona com a 514 aplicada.
  Se alguma ficha foi excluída, espere **12 horas** depois da última exclusão: é o tempo que uma entrada aberta dura, e o código de antes não lê a
  lista das que caíram.
- **Com o código de antes:** a matrícula nova volta a ser a menor das liberadas ou a maior mais 1, e quem recebeu um número reaproveitado passa a
  ver, nas alterações da ficha, as de quem saiu, que podem ter o nome. Na Auditoria, o mesmo.
- **As tabelas:** se precisar tirá-las, o bloco `VOLTA-514` do arquivo da migração, só depois do código de antes no ar.
- **A ficha excluída por engano:** cadastre a pessoa de novo; ela recebe a menor matrícula vaga, que pode não ser a dela. Nos 7 dias da cópia, os
  dados podem ser lidos lá.

## As provas

Só dados de mentira. Os números estão no pull request.
