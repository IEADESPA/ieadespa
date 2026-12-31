# Entrada: a matrícula e a senha certas sempre entram (#320, 30/12/2026)

Ramo `entrada-senha-basta` → `main`. Issue #320. Marco: Lançamento (01/01/2027). Este é o texto do pull request.

## O que muda

- **A senha certa abre o sistema em qualquer aparelho e para qualquer cargo**, também na Geral e no Conselho Fiscal. A chave de acesso
  (a digital ou o rosto) vira um atalho opcional, em **Meu Perfil › Segurança**; quem já tem continua com a dela.
- **A confirmação dos atos importantes continua** e abre no campo da senha; quem tem a chave pode usá-la.
- **A medida cautelar com o acesso suspenso continua barrando** a entrada, como antes.
- **Aviso no sino** quando a conta entra num aparelho novo, com o dia, a hora e o tipo do aparelho. Na primeira entrada com a senha
  depois da publicação, ele aparece para todos. Lido ou arquivado num aparelho novo, some só nele; sai de vez num aparelho que a pessoa
  já usava. Se o aviso falhar, a entrada segue.
- **Quem está com o sistema aberto não precisa entrar de novo:** as sessões e os aparelhos lembrados continuam.
- A lista das chaves em **Meu Perfil** volta a abrir (dava erro).

A casca do aplicativo passa para a `v160`.

## A migração 509

Só acrescenta: duas colunas que aceitam nulo em `SessoesAtivas` (`AparelhoId`, um número sorteado pelo navegador, e `AvisosVistos`) e
uma linha em `NotificacaoRegras` (`APARELHO_NOVO`). Não muda nem apaga dado nenhum, e pode rodar mais de uma vez. O deploy roda a
migração antes de publicar o código. Se o código chegar antes, a entrada e o sino funcionam; só o aviso não sai.

## Antes do merge

1. O portão aprovado, a homologação conferida e o **OK do responsável** escrito no PR.
2. A cópia do banco, na conta da IEADESPA. Só depois de "Online" se aperta o merge:

   ```bash
   export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
   date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
   az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-320
   az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-320 --query status   # esperar "Online"
   ```

   A cópia fica 7 dias e depois se apaga (`az sql db delete ... --name app-db-prod-antes-320 --yes`): enquanto existir, é um banco a mais
   na conta.

## Depois do deploy

1. `bash tools/conferir-deploy.sh`: a última linha tem de ser **DEPLOY OK**.
2. O responsável entra com a matrícula e a senha no aparelho dele e em outro em que nunca entrou: entra nos dois, sem QR Code.
3. No sino, aparece "A sua conta entrou num aparelho novo".

## O plano de volta

**A. A volta do código (o caminho normal):** `git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos).
O banco fica como está: o código de antes não lê as colunas novas nem usa a regra do aviso. **Atenção:** com o código de antes, volta
também a regra de antes. A Geral e o Conselho Fiscal tornam a precisar da chave de acesso para entrar, e quem não a tem no aparelho pode
não conseguir. Por isso, um defeito pequeno se corrige para a frente, com um PR novo; a volta é só para defeito que impeça as pessoas de
entrar.

**B. A volta do banco:** não deve ser preciso, porque a 509 só acrescenta. O último recurso é pôr a cópia `app-db-prod-antes-320` no
lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da cópia para `app-db-prod`), depois da volta do
código. Perde-se **tudo** o que entrou depois da cópia, em todos os módulos.

## Os testes rodados (30/12/2026)

Os e2e rodaram no LocalDB, com a trava e a base restaurada antes de cada um. Só dados de mentira.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api`, em 3 partes | 364 suítes, **10.359/10.359** |
| `e2e-500-login.js`, base `cenario-500` (sem a 509) | **111/111** |
| `e2e-500b-geral-chave.js`, base `cenario-509` (a 509 mais duas vezes) | **58/58** |
| `e2e-500c-cargo-que-acabou.js`, base `cenario-500` (sem a 509) | **53/53** |
| O navegador (`tools/vd4/prova-chave-acesso.js`), notebook e celular, em 29/12, antes das mudanças de 30/12, que não mexem na tela | **29/29** |
