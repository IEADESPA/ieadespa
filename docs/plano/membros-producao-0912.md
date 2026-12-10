# Membros na produção: as pendências, o juntar fichas, os dados que não repetem e o login novo (09/12/2026)

Ramo `producao-membros-0912` → `main`. Issues #113, #114, #118, #109, #111, #124, #120, #92 (S9 e S10) e #90 (M-1 e M-2).
Marco: Membros na produção (18/12/2026).

O ramo nasceu da `main` (aeb6b775) e recebeu, com `--no-ff`, **os ramos de cada mudança**, nunca o `homolog` (regra do
`CLAUDE.md`). O que está na homologação e não vai aqui fica listado em "O que NÃO vai neste PR".

## A ordem de produção: este PR vai ANTES do PR do Financeiro

Hoje, na produção, quem tem cargo entra com a senha velha do cargo e, depois dela, com a chave do aparelho (se já tem) ou com um
código de 6 números no e-mail (se tem e-mail); só quem não tem nem chave nem e-mail entra só com a senha, com um aviso
(`api/LoginSecretaria` da `main`). O login novo (#120), que vai neste PR, é o que **exige** a chave do aparelho (a digital ou o
rosto) da Geral e do Conselho Fiscal, sem o código por e-mail, e a confirmação dos atos de dinheiro grande pela chave. O
Financeiro (1ª leva) depende disso. Com o login novo, quem é da Geral e ainda não tem chave entra com a senha e cadastra a 1ª
chave ali mesmo (decisão de 03/12): então cada conta da Geral cadastra a chave **no mesmo dia** do deploy (ver "Depois do
deploy"). A ordem:

1. Mesclar **este PR primeiro** e esperar o "DEPLOY OK" e a conferência "Depois do deploy" (abaixo).
2. Só então o PR do Financeiro. O ramo de produção do Financeiro recebe a `main` (com este PR) antes de ir; a versão da casca do
   service worker dele fica acima da **v110** deste ramo (era a v107 antes dos ajustes de 09/12).
3. Se for preciso voltar este PR depois que o Financeiro já estiver na produção, volta-se o Financeiro primeiro (ele perderia a
   chave da Geral).

## O que vai à produção

Em linguagem de quem usa:

- **O login novo (#120):** todos entram com a matrícula e a sua senha, que o navegador guarda; o aparelho fica lembrado por 30
  dias; sem PIN e sem código por e-mail (o e-mail só no "Esqueci a senha"). Na Geral e no Conselho Fiscal, a digital depois da
  senha. A senha provisória, a troca do e-mail e do celular e a junção de fichas de quem tem cargo só pela própria pessoa ou pela
  secretaria do nível de cima (na Geral, outra pessoa da Geral, com o aviso ao Presidente). Na Geral não há delegação. Ganhar,
  trocar ou perder um cargo não muda a senha de ninguém (decisão final de 08/12). O detalhe inteiro está no rascunho do PR do
  login (as decisões de 03, 04 e 08/12 já estão no `docs/gestao/MUDANCAS.md`).
- **Os dados que não repetem (#124):** o nome completo, o celular e o e-mail não repetem entre as fichas (como o CPF). O
  cadastro, a ficha, Meus Dados e as sugestões recusam e dizem com quem repete; na importação, o nome repetido fica de fora e
  quem divide o celular ou o e-mail com a família entra sem ele, tudo no relatório. O celular se grava só com os números e o
  DDD.
- **O juntar fichas (#109 e #111):** a tela "Fichas repetidas" do desenho aprovado na rodada 37, em 4 abas (Parecem a mesma
  pessoa, Números a conferir, Junções feitas, Marcar duas fichas): a lista das junções, desfazer, conferir o número e marcar
  como conferido. Fora da Geral, a comparação e a junção aceitam só a dupla da lista "Parecem a mesma pessoa".
- **As pendências do Membros:** a lista de congregações do cadastro mostra todas as congregações ativas do alcance, mesmo a
  que ainda não tem ninguém no rol (#113); o Cadastrar pessoa e o Cadastro rápido avisam ao abrir que as matrículas novas só
  começam depois da importação (#114); a tela de Desligamentos diz o que fazer até a saída nova (#118).
- **Segurança (#92):** o roteiro que prova que todo perfil da Geral e o Conselho Fiscal entram só com a chave (S9; a regra
  está no login); e o verificador de segredos (gitleaks) em todo envio de código ao GitHub (S10).
- **Os ajustes de 09/12 (#90 e a régua do celular da #124):** só a secretaria liga e desliga os parentes da ficha; a tela
  "Meus vínculos" do membro só mostra os parentes que a secretaria ligou (M-1). A pergunta do site "este e-mail é de membro?"
  só responde com a chave combinada entre o site e o sistema; sem ela, recusa (M-2). O mesmo celular escrito com o +55 ou o
  0 não conta como troca do contato de quem tem cargo (não pede a secretaria do nível de cima à toa). A secretária da
  congregação pode ser um papel criado na tela de Papéis, só com "pessoas", preso à congregação: o roteiro `e2e-110` prova
  que ela fica só na congregação dela (nada novo construído).

### As mesclas, nesta ordem

| Commit | O que entrou | Observação |
| --- | --- | --- |
| 61b8b75d | `origin/v10-membros-pendencias` (40d64b3d): #118, #113, #114 | Sem conflito |
| 87446895 | `origin/v10-juntar-fichas` (13302da5): #109, #111, parte da #124 e o login #120 | Conflito só na versão da casca do service worker (fica a **v107**, acima da v106 dos ramos do Financeiro) e no README do e2e (os dois parágrafos ficam) |
| e340feda | `origin/v10-membros-unicos` (98409a31): #124, com a migração 190 | O `const telefoneAnterior` declarado duas vezes no `api/GestaoPessoas/index.js` (o M-3, sem conflito de texto; o `node --check` pegou): fica a declaração de cima, como no `homolog` 6e60c4d2 |
| df168a1f | `cherry-pick -x 5e482d18`: os roteiros `e2e-152` e `e2e-103` pelo login novo | Escolhido em vez de mesclar o `origin/e2e-login-roteiros`, que é o `homolog` 113ede23 mais esse commit (mesclá-lo traria o `homolog`) |
| 77b2642d | O `e2e-500` espera o celular só com os números e o DDD | O roteiro do login é de antes da régua do celular da #124 (b97615bf); só a expectativa muda. No `homolog`, o mesmo roteiro tem a mesma expectativa velha |
| 18b0b452 | `origin/seguranca-92-chave-geral` (5a5d4d34): o `e2e-500b-geral-chave.js` | Conflito só de posição no README do e2e |
| 18aaa5b5 | `origin/ci-verificador-segredos` (d132fc7d): o fluxo do gitleaks, `.gitleaks.toml`, `.gitleaksignore` e a seção 11 do `SECRETS.md` | Sem conflito |
| ad5c18c1 | `origin/membros-ajustes-0912` (cbb569ba, 10/12): o +55, o M-2, o M-1 e os roteiros `e2e-109` e `e2e-110` | Conflito na casca (fica a **v110**: a v107 daqui e a v109 dos ajustes juntas; nenhum ramo usa a v110), no README do e2e (os dois lados; a frase do `e2e-152` que os dois tinham fica uma só) e no `app/svelte` (fica o daqui: o `front/` mesclado é idêntico ao deste ramo) |

Cada mescla foi comparada, arquivo por arquivo, com o diff do próprio ramo: as únicas diferenças são a versão da casca e o M-3.
O `app/svelte` foi gerado de novo (`npm run build` e `npm run conferir`) depois de cada mescla que mexeu no `front/`. Na ad5c18c1,
o diff dos commits próprios dos ajustes (8ee395a2..cbb569ba, menos os três arquivos resolvidos à mão) se aplica ao contrário
sem erro (`git apply --check -R`): nada deles se perdeu; e o `npm run build` não mudou nada no `app/svelte`.

### Ainda entra neste ramo

- [x] `membros-ajustes-0912` (cbb569ba), mesclado em 10/12 (ad5c18c1). Depois da mescla: `node --check` (18 arquivos, nenhuma
  falha), o jest inteiro e os e2e (ver "Os testes").

### O que NÃO vai neste PR

- A fatia 1 da saída do rol com a carta (#78; c2f60fa8 e a31fa2ee): fica para depois do lançamento. Quem levá-la à `main`
  refaz a integração com o login que o `homolog` tem (o merge 496d851c: `entradaPessoa.lerPessoaQueEntra` e a sessão restrita às
  cartas).
- Nada da Estrutura (`v10-estrutura-svelte`).
- Os papéis de acesso (#142, ramo `acesso-papeis-0912`): espera o "Presidente age".
- O Financeiro: vai no PR dele, **depois** deste.
- O ensaio da importação (#79) e a massa da homologação.

## Conferências (Regras de Gestão, Seção 3.3, e `CLAUDE.md`, regra 1)

- [x] O portão aprovou (o `revisor` no ramo, antes da produção): aprovado em 10/12 na ponta e6dfcfe4, sem achado que bloqueie;
  os menores P-1, P-2, P-3 e P-5 (do documento) estão acertados aqui; o P-4 (a secretária que liga a própria família) vai numa
  issue
- [x] Homologação dispensada por ordem do responsável (09/12); valem os e2e no LocalDB e o portão do revisor
- [ ] O responsável deu o OK
- [x] Os testes rodaram de verdade: ver "Os testes"
- [ ] A cópia do banco antes de mesclar, a consulta da 504, a chave do site (só o nome) e a contagem da 190 (abaixo), com o
  nome, a hora e os resultados anotados
- [ ] As linhas no `CHANGELOG.md` (abaixo) e o tempo real nas issues
- [x] As mudanças de escopo do login e da #111 já estão no `docs/gestao/MUDANCAS.md`

## Os testes

### 10/12/2026, depois da mescla dos ajustes (ad5c18c1)

- jest inteiro (`api/`): **231 suítes, 7.821 de 7.821**.
- `node --check` nos 18 `.js` que a mescla trouxe: nenhuma falha.
- `front/`: `npm run check` sem erro nem aviso (152 arquivos); `npm run build` não muda nada no `app/svelte`; `npm run conferir`
  diz que a saída corresponde ao fonte.
- e2e no LocalDB, na ponta ad5c18c1, sobre a mesma base `cenario-prod-membros` (a de 09/12, abaixo), cada roteiro com a base
  restaurada:

| Roteiro | O que prova | Resultado |
| --- | --- | --- |
| `e2e-109-meus-vinculos.js` | Só a secretaria liga os parentes; "Meus vínculos" só lê (M-1 da #90) | **16/16** |
| `e2e-110-papel-secretaria.js` | A secretária da congregação por um papel criado na tela de Papéis, presa à congregação | **21/21** |
| `e2e-108-dados-unicos.js` | Os dados que não repetem (#124) | **101/101** |
| `e2e-91-edicao-campo-a-campo.js` | A edição campo a campo e a caixa de sugestões | **93/93** |
| `e2e-152-acesso.js` | O e-mail, o celular e a provisória de quem tem cargo; o mesmo celular com o +55 ou o 0 não é troca | **174/174** (os 171 de 09/12 mais 3 do +55) |
| `e2e-500-login.js` | O login novo inteiro (#120) | **116/116** |
| `e2e-500b-geral-chave.js` | Todo perfil da Geral e o Conselho Fiscal só com a chave (#92, S9) | **29/29** |
| `e2e-107-pendencias-membros.js` | As pendências #113, #114 e #118 | **35/35** |
| `e2e-107-juntar-guarda.js` | O juntar fichas: o contato único e o que a junção guarda | **63/63** |
| `e2e-93-juntar-fichas.js` | O juntar fichas (#109 e #111) | **117/117** |

Os registros de 10/12 estão na máquina do construtor (`C:/tmp/ieadespa-membros-1012-logs/`). O portão do revisor (10/12, na
ponta e6dfcfe4) rodou de novo os roteiros e o código da `main` sobre o banco migrado (a janela do deploy e a volta).

### 09/12/2026

- `node --check` em todos os `.js` mudados no ramo: nenhuma falha (sem o ajuste do M-3:
  `SyntaxError: Identifier 'telefoneAnterior' has already been declared`).
- jest inteiro (`api/`) no topo do ramo (18aaa5b5): **230 suítes, 7.807 de 7.807**.
- e2e no LocalDB, sobre a base `cenario-prod-membros`: a `cenario-189` com a 300, a 301 e a 302 (o retrato da produção de hoje)
  e, por cima, **dois deploys seguidos na ordem do executor** (190, 300, 301, 302, 500, 501, 502, 503 e 504, e de novo), sem
  erro.

| Roteiro | O que prova | Resultado |
| --- | --- | --- |
| `e2e-500-login.js` | O login novo inteiro (#120) | **116/116** (115/116 antes da expectativa do celular, 77b2642d) |
| `e2e-500b-geral-chave.js` | Todo perfil da Geral e o Conselho Fiscal só com a chave (#92, S9) | **29/29** |
| `e2e-107-pendencias-membros.js` | As pendências #113, #114 e #118 | **35/35** |
| `e2e-107-juntar-guarda.js` | O juntar fichas: o contato único e o que a junção guarda | **63/63** |
| `e2e-93-juntar-fichas.js` | O juntar fichas (#109 e #111) | **117/117** |
| `e2e-108-dados-unicos.js` | Os dados que não repetem (#124) | **101/101** |
| `e2e-91-edicao-campo-a-campo.js` | A edição campo a campo e a caixa de sugestões | **93/93** |
| `e2e-103-volta10-carta-e-encerrar.js` | A carta e o encerrar, pela porta única do login novo (5e482d18) | **27/27** |
| `e2e-152-acesso.js` | O e-mail, o celular e a provisória de quem tem cargo, pelo login novo (5e482d18) | **171/171** |

Os registros estão na máquina do construtor (`C:/tmp/ieadespa-producao-membros-logs/`). Os testes de cada ramo, com a prova
de que cada um falha na versão de antes, estão nos PRs e nas issues deles.

## Banco de dados

- [ ] Há migração: a cópia do banco foi feita antes (o nome e a hora da cópia):
  `app-db-prod-copia-pr-membros-AAAAMMDD` (dd/mm/aaaa, hh:mm)

Como fazer a cópia, ANTES de mesclar (fica Online em alguns minutos; anotar o nome e a hora acima):

```powershell
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod `
  --dest-name app-db-prod-copia-pr-membros-AAAAMMDD
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-copia-pr-membros-AAAAMMDD --query status
```

O executor do deploy roda **todas** as migrações em ordem de número, a cada deploy. Na produção, a `main` vai até a 189 mais a
300 a 302; este PR traz a 190 e a 500 a 504. A ordem fica: 190, 300 a 302 (de novo, sem mudar nada), 500 a 504. Todas foram
aplicadas **duas vezes** no LocalDB, nessa ordem, sem erro e sem mudança na 2ª vez, e rodaram no deploy da homologação.

| Migração | O que faz | Veredito para o `app-db-prod` (Basic, 5 DTU, 2 pessoas) |
| --- | --- | --- |
| 190 | `MembroReferencia`: 3 colunas calculadas e guardadas (`EmailChave`, `TelefoneChave`, `NomeChave`); o índice único do e-mail e o do celular **só se não houver repetição hoje** (em TRY/CATCH; havendo, só um AVISO com a contagem, nunca o dado); o índice comum do nome; a CHECK de `CasosCadastroGeral` com os tipos `NOME_`, `EMAIL_` e `TELEFONE_FORA_DO_ESCOPO` | Segura: nunca apaga nem altera linha. Antes da importação (30/12) a tabela é pequena. Na homologação, com a massa grande: cerca de 3 s, os dois índices únicos criados e o AVISO de 33 nomes repetidos (a massa inventada). Idempotente |
| 500 | `SenhasPessoa` (nova): a senha própria, a marca de provisória, o prazo e quem gerou | Segura: tabela nova, vazia. O PIN e a senha velha do cargo ficam, para a passagem na hora da entrada. Idempotente. Segundos |
| 501 | `SessoesAtivas`: 4 colunas novas e nulas (o aparelho lembrado) e um índice filtrado | Segura: colunas nulas são só metadado. Idempotente. Segundos |
| 502 | `SessoesAtivas.LembradoComChave` (nova, nula) | Segura: só metadado. Idempotente. Segundos |
| 503 | Regra nova do sino `SENHA_PROVISORIA_NA_GERAL` | Segura: uma linha, só se não existir. Idempotente. Segundos |
| 504 | Regra nova do sino `ACESSO_DE_CARGO_DA_GERAL`; as delegações ATIVAS de papel da Geral passam a `CANCELADA` | **Muda dado:** o `Status` das delegações da Geral ativas (decisão de 03/12: na Geral não há delegação). Antes de mesclar, anotar quais são (a consulta abaixo). Idempotente. Segundos |

Antes de mesclar, a consulta só de leitura das delegações que a 504 vai cancelar (anotar os números; vazio é o esperado):

```sql
SELECT d.DelegacaoId, d.DeleganteMembroId, d.DelegadoMembroId, d.DataFim
FROM dbo.DelegacoesAcesso d
JOIN dbo.Lideranca l ON l.LiderancaId = d.LiderancaId
JOIN dbo.Papeis p ON p.PapelId = l.PapelId
WHERE d.Status = N'ATIVA' AND p.Nivel = N'GLOBAL';
```

Delegações da Geral canceladas pela 504: `(anotar: nenhuma / os números)`.

Antes de mesclar, também:

- [ ] **A chave do site na produção (M-2), só pelo NOME, nunca o valor.** Com este PR, a pergunta "este e-mail é de membro?"
  (`VerificarContaMembro`) responde 401 se a `CHAVE_SITE_SISTEMA` faltar no aplicativo do sistema; o site, então, cria a conta
  de visitante sem conferir, em silêncio (só um aviso no log). Os dois comandos respondem só `true` ou `false`:

  ```powershell
  az staticwebapp appsettings list --name app-meusite-web --resource-group ieadespa --query "contains(keys(properties), 'CHAVE_SITE_SISTEMA')"
  az staticwebapp appsettings list --name site-institucional --resource-group ieadespa --query "contains(keys(properties), 'CHAVE_SITE_SISTEMA')"
  ```

  Resultado: `(anotar: true / false nos dois)`. Com `false`, não mesclar: cadastrar a chave pelo `SECRETS.md` (seção da
  `CHAVE_SITE_SISTEMA`) antes.
- [ ] **Os e-mails e os celulares repetidos de hoje (a 190), na cópia do banco.** Se houver repetidos, o índice único deles não
  nasce no deploy (a regra continua pela API; ver acima). Para saber antes, rodar na cópia (só leitura; devolve só as duas
  contagens, nunca o dado; usa a mesma conta da 190, porque as colunas dela ainda não existem antes do deploy):

  ```sql
  SELECT
    (SELECT COUNT(*) FROM (
       SELECT e.Chave FROM dbo.MembroReferencia m
       CROSS APPLY (SELECT LOWER(REPLACE(m.Email, N' ', N'')) AS Chave) e
       WHERE e.Chave LIKE N'%_@_%'
       GROUP BY e.Chave HAVING COUNT(*) > 1) x) AS EmailsRepetidos,
    (SELECT COUNT(*) FROM (
       SELECT t.Chave FROM dbo.MembroReferencia m
       CROSS APPLY (SELECT REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(m.Telefone, N' ', N''), N'(', N''), N')', N''),
                           N'-', N''), N'.', N''), N'+', N''), N'/', N'') AS D) d
       CROSS APPLY (SELECT SUBSTRING(d.D, 1 + CASE WHEN LEN(d.D) >= 14 AND d.D LIKE N'0055%' THEN 4
                                                   WHEN LEN(d.D) >= 13 AND d.D LIKE N'550%' THEN 3
                                                   WHEN LEN(d.D) >= 12 AND d.D LIKE N'55%' THEN 2
                                                   WHEN LEN(d.D) >= 11 AND d.D LIKE N'0%' THEN 1 ELSE 0 END, 24) AS Chave) t
       WHERE d.D LIKE N'%[0-9]%' AND d.D NOT LIKE N'%[^0-9]%'
       GROUP BY t.Chave HAVING COUNT(*) > 1) y) AS CelularesRepetidos;
  ```

  Conferida no LocalDB em 10/12, numa transação desfeita: nas 66 fichas da base e em 10 casos de borda (o +55, o 0055, o 55 0,
  o 0 do DDD, o DDD 55, letras, vazio, e-mail sem arroba, com caixa e espaço), a conta dá a mesma chave das colunas da 190; com
  2 celulares e 1 e-mail repetidos de propósito, ela dá 2 e 1, como as consultas do cabeçalho da 190.
  Resultado: `(anotar: e-mails N, celulares N)`. Com um número acima de 0, avisar a Secretaria (juntar as fichas ou corrigir o
  dado); o deploy pode seguir.

A 190 diz sozinha, no registro do deploy, se algum índice único não nasceu (só a contagem). Se nascer com AVISO, a regra continua
valendo pela API; o índice nasce no próximo deploy depois que a Secretaria resolver os repetidos (juntar as fichas ou corrigir o
dado).

## Plano de volta

1. **Antes de mesclar:** a cópia do banco (acima), com o nome e a hora anotados; ou, no mínimo, a hora exata do merge, para a
   restauração a um ponto no tempo (a produção guarda 7 dias).
2. **Se algo der errado depois do deploy:** `git revert -m 1 <merge>` na `main`, por um PR curto, e conferir o deploy ("DEPLOY
   OK" na última linha do `tools/conferir-deploy.sh`). Não há migração de volta: as migrações ficam no banco, e o código antigo
   convive com elas. Por migração:
   - **190:** as colunas calculadas, o índice do nome e a CHECK com os tipos novos não atrapalham o código antigo (ele não as lê
     e não grava os tipos novos). Os dois índices únicos continuam valendo: no código antigo, gravar um e-mail ou um celular que
     já está noutra ficha dá erro (sem a mensagem de com quem repete). É a mesma regra que o Presidente decidiu; se ele quiser
     tirá-la na volta, só com o sim dele:
     `DROP INDEX UX_MembroReferencia_EmailChave ON dbo.MembroReferencia; DROP INDEX UX_MembroReferencia_TelefoneChave ON dbo.MembroReferencia;`
     (depois do revert a 190 sai do repositório e não roda mais, então eles não voltam sozinhos).
     O **juntar fichas do código antigo** também esbarra neles: a junção que leva o celular ou o e-mail da ficha que sai para a
     que fica é recusada inteira ("Nada foi alterado"), sem dano, porque a transação volta (o portão de 10/12 viu isso no
     e2e-93 da `main` sobre o banco migrado). Vale na janela do deploy (minutos) e depois de um revert, enquanto os dois índices
     existirem; o `DROP INDEX` acima resolve, com o sim dele.
   - **500 a 503:** só acrescentam (uma tabela, colunas nulas, uma regra do sino); o código antigo não lê nenhuma.
   - **504:** a regra do sino fica sem uso. As delegações da Geral anotadas antes ficam `CANCELADA`; o código antigo volta a
     aceitar delegação da Geral. Se o responsável quiser alguma de volta, só com o sim dele:
     `UPDATE dbo.DelegacoesAcesso SET Status = N'ATIVA' WHERE DelegacaoId IN (<os números anotados>) AND Status = N'CANCELADA'`
     (as vencidas não voltam a valer: o crachá confere a data).
   - **O que a pessoa sente na volta:** pode ter de entrar de novo; o aparelho lembrado deixa de valer. Quem já criou a senha
     própria **perdeu o PIN** (o login novo apaga o PIN quando grava a senha da pessoa): no código antigo, ela entra pelo
     "Primeiro acesso" (o código no e-mail cria um PIN novo) ou a secretaria gera o PIN provisório. A liderança continua com a
     senha velha do cargo (`Lideranca.SenhaHash` nunca é mexida). Com as 2 pessoas de hoje, isso se resolve em minutos.
   - Se o Financeiro já estiver na produção, volta-se ele primeiro (ver "A ordem de produção").
3. **Se uma migração falhar no meio do deploy:** o deploy para nas migrações, antes de publicar, e o sistema continua com o
   código antigo (a 190 e a 500 a 504 são inofensivas para ele). Corrigir e publicar de novo; não é preciso restaurar.
4. **Só se houver dano a dado** (não esperado: nenhuma das seis apaga dado; só a 504 muda o `Status` das delegações anotadas):
   restaurar a cópia do passo 1 (cerca de 40 min no teste de 13/09/2026; ver `HOMOLOGACAO.md`).
5. **O `AUTH_SECRET` não se troca sem combinar:** com o login novo, trocá-lo invalida TODAS as senhas (cada pessoa volta pelo
   "Esqueci a senha" ou pela provisória). Ver `SECRETS.md`.

## Depois do deploy, conferir na produção

- O registro do deploy mostra a 190 e a 500 a 504, sem erro, e o "DEPLOY OK" na última linha do `tools/conferir-deploy.sh`.
  Se a 190 der AVISO de índice único não criado, anotar a contagem (nunca o dado) e avisar a Secretaria.
- As duas contas de hoje entram com a matrícula e a senha de hoje: a senha boa do cargo entra direto (vira a senha da pessoa);
  a fraca pede "Crie a sua senha". Na Geral, depois da senha, a digital (ou o cadastro da chave, se ainda não tiver).
- **Cada conta da Geral entra e cadastra a chave do aparelho logo depois do "DEPLOY OK", no mesmo dia.** Com o login novo, a
  senha velha sozinha cadastra a 1ª chave de quem ainda não tem (decisão de 03/12); cadastrar logo fecha essa janela.
- Fechar a aba e abrir de novo: entra sozinho (aparelho lembrado), sem pedir a digital. "Sair" e abrir de novo: pede a senha.
- Membros → Fichas repetidas abre nas 4 abas; Cadastrar pessoa mostra o aviso das matrículas e todas as congregações do
  alcance.
- No GitHub, o fluxo "Sistema - verificador de segredos" verde no envio da `main`.

## As linhas do `CHANGELOG.md`

Para a seção do dia da produção:

- **Login novo (#120):** todos entram com a matrícula e a sua senha, que o navegador guarda; o aparelho fica lembrado por 30
  dias; sem PIN e sem código por e-mail (o e-mail só no "Esqueci a senha"); na Geral, a digital depois da senha. Ganhar,
  trocar ou perder um cargo não muda a senha de ninguém.
- **Membros, dados que não repetem (#124):** o nome completo, o celular e o e-mail não repetem entre as fichas (como o CPF): o
  cadastro, a ficha, Meus Dados e as sugestões recusam e dizem com quem repete; na importação, o nome repetido fica de fora e
  quem divide o celular ou o e-mail com a família entra sem ele, tudo no relatório.
- **Membros, fichas repetidas (#109 e #111):** a tela nova em 4 abas mostra as fichas que parecem da mesma pessoa, os números a
  conferir e as junções feitas, e permite desfazer uma junção e marcar duas fichas; fora da Geral, só se juntam as duplas que o
  sistema aponta.
- **Membros, cadastro (#113):** a lista de congregações do cadastro traz todas as congregações do seu alcance, mesmo a que ainda
  não tem ninguém no rol.
- **Membros, cadastro (#114):** o Cadastrar pessoa e o Cadastro rápido avisam ao abrir, antes da importação, que as matrículas
  novas só começam depois dela (antes só se descobria ao salvar).
- **Membros, desligamentos (#118):** a tela de Desligamentos diz o que fazer até a saída nova: anotar quem saiu (matrícula,
  nome, data e motivo) e guardar na secretaria da congregação; a carta de mudança sai no papel.
- **Segurança (#92):** todo envio de código passa por um verificador de segredos (senhas e chaves) no GitHub; se alguém colar
  um segredo, o envio fica vermelho sem mostrar o valor.
- **Membros, parentes da ficha (#90):** só a secretaria da congregação liga e desliga os parentes da ficha; em "Meus vínculos"
  o membro vê os parentes que a secretaria ligou.
- **Site (#90):** a pergunta "este e-mail é de membro?" só responde ao site da igreja, com a chave combinada.
- **Login (#120):** o mesmo celular escrito com o +55 ou com o 0 na frente não conta mais como troca do contato de quem tem
  cargo.

## Tempo real

| Issue | Estimativa | Tempo real |
| --- | --- | --- |
| #113 | 3 h | ~0,4 h |
| #114 | 1 h | ~15 min |
| #118 | 2 h | ~0,65 h |
| #109 | 6 h | ~5 h (~4 h do servidor em 08/12 e ~1 h da tela em 09/12) |
| #111 | 1 h | ~10 min (dentro do juntar fichas) |
| #120 | 12 h | ~11,3 h (~6,3 h em 03/12, ~2,5 h e ~2,5 h nas reconferências) |
| #124 | 6 h | ~3,25 h (~1,5 h da construção e 1,75 h das correções) |
| #92 S9 e S10 | (na issue) | anotado pelos agentes da #92 na issue |
| Este ramo de produção | — | ~0,5 h (09/12, 16:47 às 17:15: as 7 entradas, a base na ordem do deploy, os testes e este documento) |
| #90 (M-1 e M-2) | ~1 h (M-1, no `MUDANCAS.md`) | ~0,4 h (09/12, de 16:51 a 17:18, pelos commits: o M-2, o M-1 e o conserto da lista da secretaria) |
| A mescla de 10/12 (os ajustes) | — | ~0,7 h (10/12: a mescla, o jest, os 10 e2e, a contagem da 190 e os acertos do portão neste documento) |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
