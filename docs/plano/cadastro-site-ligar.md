# Ligar o "Quero me cadastrar" do site: o roteiro (#338 e #100)

Escrito em 31/12/2026. São **duas publicações, nesta ordem, nunca juntas**:

1. **O reforço** (#338, ramo `cadastro-site-reforco`): o sistema e o site, com o cadastro ainda **fechado**.
2. **A abertura** (#100, PR #298, ramo `cadastro-site-ligar`): só as duas chaves, a política de privacidade e os testes delas.

O reforço marca e atrasa o envio automático; o que segura são os limites e o descarte pela secretaria. Por isso, nas primeiras
semanas, a Fila se olha todos os dias.

Assim, no dia de abrir, tudo já está no ar e conferido, e fechar é desfazer só as chaves.

## Antes de tudo

- [ ] O pacote de 31/12 (PR #345) e o de excluir a ficha (PR #346) na `main`, nesta ordem, cada um com "DEPLOY OK". O ramo do reforço já traz o #345:
  antes disso, o PR dele mostra os dois trabalhos juntos. A importação com a situação e o endereço (PR #343) já está na `main`.
- [ ] A importação de verdade **terminada e conferida**, sem prévia nem importação aberta (só leitura):

  ```sql
  SELECT Situacao, COUNT(*) AS Quantos FROM dbo.ImportacoesMembros GROUP BY Situacao;
  ```

- [ ] O portão do reforço aprovado e as fotos da Fila aprovadas pelo responsável, por escrito no PR.

## Parte 1: publicar o reforço, com o cadastro fechado

1. **Juntar a `main`** no ramo e conferir a casca (`app/service-worker.js`): tem de ser **maior** que a do ar. No ramo é a `v183`; se outra maior
   entrou antes, subir o número também no teste (`api/shared/__tests__/frontCsp.test.js`). Se `app/svelte/` der conflito, gerar de novo
   (`npm run build` em `front/`), nunca escolher um lado à mão.
2. **A cópia do banco**, antes da migração 515. Só depois de "Online" se aperta o merge:

   ```bash
   export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
   date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes
   az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-338
   az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-338 --query status   # esperar "Online"
   ```

   Tem de ser uma cópia **nova**, de depois da importação: a de antes dela não tem as fichas. Fica 7 dias e depois se apaga
   (`az sql db delete ... --name app-db-prod-antes-338 --yes`).
3. **O merge.** Um merge só dispara os dois fluxos, o do sistema ("Governanca - CI/CD") e o do site ("Site institucional - CI/CD"). O do sistema roda a **515
   antes** de publicar o código. Os dois correm ao mesmo tempo, e o site costuma terminar primeiro. Com o cadastro fechado, a ordem entre eles
   não importa: ninguém consegue enviar.
4. **Conferir:**
   - `bash tools/conferir-deploy.sh`: a última linha tem de ser **DEPLOY OK**. E o fluxo do site, verde:
     `gh run list --workflow azure-static-web-apps-salmon-bay-0efd06d0f.yml --branch main --limit 1`.
   - A 515 no banco (só leitura; tem de dar 1 e 1):

     ```sql
     SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID('dbo.PreCadastros') AND name = 'ConferirAtencao';
     SELECT COUNT(*) FROM dbo.NotificacaoRegras WHERE Chave = 'CADASTROS_DO_SITE_NO_LIMITE' AND Ativa = 1;
     ```

   - O site continua **fechado**: `/quero-me-cadastrar/` mostra o aviso, e o envio vazio, que não grava nada, responde **409**:

     ```bash
     curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Content-Type: application/json" -d "{}" https://ieadespa.org.br/api/quero-me-cadastrar
     ```

   - A lista do formulário responde com as congregações (o site e o sistema se falam): **200**, e a resposta traz `congregacoes` e `bilhete`:

     ```bash
     curl -s https://ieadespa.org.br/api/quero-me-cadastrar | grep -o '"congregacoes"\|"bilhete"' | sort -u
     ```

   - Em **Membros › Fila de cadastros**, com a Secretaria Geral: a fila abre como antes. O botão novo só aparece com dois ou mais cadastros do site.

## Parte 2: abrir (PR #298)

Só com o reforço no ar e conferido, e com:

- [ ] O **sim do responsável** no dia.
- [ ] As secretarias com acesso à Fila de cadastros. Pelo [POP do lançamento](../processos/POP-lancamento-2027.md), o acesso delas começa em
      **01/01/2027**. Abrindo antes, quem se cadastrar espera, e só a Secretaria Geral atende.
- [ ] Os **prazos** da política aprovados por ele (90 dias para o envio não aceito; 30 dias para o menor de 18 anos sem a autorização do
      responsável; a exclusão automática até 30/01/2027, na #291). Se não aprovar, desfazer só esse commit: `git revert 3ec4baaa`.
- [ ] A data da política: o ramo diz "1º de janeiro de 2027". Abrindo em outro dia, trocar `VIGENCIA` em `site/src/pages/privacidade.astro` e a data
      do `CHANGELOG.md`.

1. **Juntar a `main`** no `cadastro-site-ligar`. O único conflito esperado é no `CHANGELOG.md`: ficam os dois textos. Conferir que o PR mostra
   **só 6 arquivos** e que o reforço não saiu:

   ```bash
   git diff --name-only origin/main...origin/cadastro-site-ligar
   # CHANGELOG.md, api/shared/__tests__/siteQueroMeCadastrar.test.js, site/api/src/lib/cadastroPeloSite.js,
   # site/scripts/testes/cadastro-pelo-site.cjs, site/src/config/site.ts, site/src/pages/privacidade.astro
   git show origin/cadastro-site-ligar:site/api/QueroMeCadastrar/index.js | grep -c provaDoEnvio   # maior que 0
   ```

2. **Os testes:** o jest da `api`; em `site/`, `npm run build` e `node scripts/testes/cadastro-pelo-site.cjs`.
3. **Sem migração.** Não precisa de outra cópia do banco: este PR não toca nele.
4. **O merge é a abertura:** o site abre em 2 a 3 minutos. O sistema também publica, porque o PR mexe num teste da `api`; nada muda nele.
5. **Conferir:** os dois fluxos verdes; o botão amarelo no alto do site, no computador e no celular; o envio vazio agora responde **400**; e o primeiro
   cadastro de verdade aparece na Fila da congregação escolhida, "pelo site" e **sem** a marca "conferir com atenção". Se os primeiros
   vierem todos com a marca, avisar o suporte: ninguém se perde, mas a marca deixa de ajudar.

## Como desligar

**Fechar em minutos:** um PR com as duas chaves em `false`, e só elas: `cadastroPeloSite` em `site/src/config/site.ts` e `ABERTO_NA_PRODUCAO` em
`site/api/src/lib/cadastroPeloSite.js`. O site publica em 2 a 3 minutos, e o envio vazio volta a responder **409**. As chaves têm de combinar: se não
combinarem, o site não monta e fica como estava.

O que já chegou continua na Fila, para aceitar ou descartar. A política continua com os prazos do que já chegou e diz que o cadastro está fechado.

**Muitos cadastros falsos de uma vez?** Primeiro feche; depois, na Fila, **Descartar vários do site**.

## O plano de volta do reforço

1. **Feche o cadastro antes**, se estiver aberto. Nunca tire o reforço com o cadastro aberto.
2. `git revert -m 1 <o merge do reforço>`, por pull request, com a casca num número **acima** da que está no ar. O código de antes funciona com
   a 515 aplicada: a marca nasce com valor padrão, e a regra do aviso fica parada.
3. A 515 pode ficar. Para tirar também, **só depois** de o código de antes estar no ar: o bloco `VOLTA-515`, no começo do arquivo da migração. A marca
   dos cadastros que a tinham se perde; os cadastros ficam.
4. A cópia `app-db-prod-antes-338` no lugar do banco é o último caso: perde-se tudo o que entrou depois dela, em todos os módulos.
