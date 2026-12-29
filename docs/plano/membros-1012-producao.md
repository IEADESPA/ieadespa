# Membros, 10/12: a ida à produção (o corpo do pull request)

Preparado em 10/12/2026. Este texto é o corpo do pull request que leva o ramo `producao-membros-1012` à `main`. Ele junta os
ramos do Membros, do acesso e das travas que o portão de 10/12 aprovou: a matrícula que não repete, a permissão do banco para o
juntar fichas, o "só ver" do cadastro, o acesso até uma data, o "Tente de novo" quando a trava do banco não vem e os roteiros de
teste acertados. Tem **uma migração só, a 506**, que só acrescenta uma linha ao catálogo de funcionalidades.

**A ordem dos PRs: este não depende da 2ª leva do Financeiro nem do lote.** A casca do aplicativo deste ramo é a **v116**; a 2ª
leva do Financeiro (`producao-financeiro-2a`) usa a v117 e o lote (`fin-lote-155`), a v118. Quem for à `main` depois recebe a
`main` nova e resolve, conferido com `git merge-tree` em 10/12:

- com a 2ª leva: `app/service-worker.js` e `api/shared/__tests__/frontCsp.test.js` (fica a versão maior, com as duas notas) e a
  saída `app/svelte/` (não se resolve à mão: `npm run build` e `npm run conferir` no `front/`, e a saída nova vai no commit da
  mescla);
- com o lote: só o `app/svelte/carimbo.json` (o mesmo `npm run build` e `npm run conferir`).

## O que vai à produção

Fecha #143, #149, #110, #79, #146, #152, #153, #154, #158, #147 e #148.

O ramo `producao-membros-1012` saiu da `main` (`7682f094`) e recebeu, nesta ordem, cada um com `--no-ff` (o `homolog` não
entra):

| Ramo | Commit | Issue | O que traz |
| --- | --- | --- | --- |
| `membros-matricula-143` | `f3c49295` | #143, #149 | a matrícula nova debaixo de uma trava; a digitada nunca grava por cima; os roteiros `e2e-143` e `e2e-149` |
| `juntar-permissao-110` | `493080a5` | #110, #79 | a tarefa manual que lê a permissão do banco do juntar; o desfazer sem a permissão responde claro; o ensaio com 300 pessoas inventadas |
| `e2e-90-95-146` | `a76dfd4e` | #146 | só roteiros: o `e2e-90` e o `e2e-95` com celular e e-mail próprios por pessoa |
| `e2e-virada-152` | `cdf62ac8` | #152 | só o equipamento de teste: o relógio fixo nos 7 roteiros do Financeiro, com o banco junto |
| `travas-153-154` | `a62fb92a` | #153, #154, #158 | a trava que não vem vira "Tente de novo" (409) no Financeiro e no aceitar da fila; as 5 rotas só de gravar do Financeiro conferem o método |
| `acesso-147-148` | `556fc00c` | #147, #148 | o "só ver" do cadastro (`pessoas_ver`, a migração 506); o acesso até uma data; as 6 rotas só de gravar do Membros conferem o método; o manual |

Depois das mesclas, um commit só: a casca do aplicativo sobe para a **v116** (`5b9b8726`).

As mesclas tiveram dois conflitos, os dois resolvidos sem escolher um lado:

- `tools/e2e-localdb/README.md` (a #143 e a #110): ficam as entradas dos dois lados;
- `api/shared/auth.js` (a #158 e o acesso): o `exigirPost` chegava igual dos dois ramos e fica uma cópia; entram o
  `exigirPermissaoParaAgir` e a lista de exportações do acesso. O arquivo final é igual ao do ramo do acesso.

O que muda para quem usa:

- **Vários cadastros no mesmo instante (#143).** A matrícula nova sai debaixo de uma trava do banco. Com muitas secretarias
  cadastrando ao mesmo tempo (depois da importação de 30/12), ninguém recebe erro e nenhum número se repete. A trava espera no
  máximo 12 s, abaixo do corte de 15 s do driver; se não vier, a resposta é 409 "Tente de novo", sem gravar nada.
- **A matrícula digitada (#149).** Quem cadastra pessoa nova com uma matrícula digitada que já é de outra ficha recebe 409 "A
  matrícula N já é de outra ficha. Nada foi gravado: confira o número (ou deixe o sistema gerar a matrícula)." Antes, se dois
  cadastros caíssem no mesmo instante, a digitada podia dar 500 ou gravar por cima da ficha que o outro acabava de criar.
- **A permissão do banco para o juntar fichas (#110).** Entra uma tarefa manual no GitHub, "Sistema - permissão do banco do
  juntar fichas (só leitura)", que pergunta ao banco se o usuário dele tem o `ALTER` que o juntar e o desfazer pedem. Ela
  imprime só números e, na última linha, "PERMISSAO OK" ou "FALTA O ALTER (...)". O desfazer sem essa permissão responde com a
  mensagem clara, sem estragar nada.
- **O ensaio com 300 pessoas inventadas (#79).** As ferramentas (`tools/ensaio-importacao/`) e o resultado medido (39/39) no
  item 0 de `docs/plano/ensaio-importacao-05-12.md`. Não mudam o sistema.
- **Os roteiros de teste (#146 e #152).** Só o equipamento de teste: nada do que roda na produção muda.
- **A trava que não vem (#153 e #154).** O Financeiro espera a trava no máximo 12 s; se ela não vem, a resposta é 409 "Tente de
  novo", sem nada gravado pela metade. O aceitar da fila de cadastros faz o mesmo: "Outro cadastro está sendo gravado agora: nada
  foi aceito. Tente de novo em instantes." Só o pedido da trava cortado vira essa resposta; outro erro do banco continua erro, com
  o registro no log (o I-1 do portão).
- **As rotas só de gravar (#158 e o I-1 do portão do acesso).** 11 rotas respondem 405 a qualquer método que não seja POST, antes
  de olhar a sessão: 5 do Financeiro (fechar o mês, confirmar o autolançamento, confirmar os dados bancários do fornecedor, o
  retorno da remessa e o registro do repasse) e 6 do Membros (o PIN, a foto, os marcos, importar e exportar). Assim quem só vê não grava por um
  GET ou um HEAD, mesmo que o `function.json` mude um dia.
- **Só ver o cadastro (#147).** A funcionalidade nova `pessoas_ver` (a 506). Na tela Catálogos › Papéis, a Geral escolhe, papel
  por papel, "Pessoas" (cuida do cadastro) ou "Membros — só ver o cadastro (sem cadastrar, mudar nem excluir)". Quem só vê, no seu lugar, consulta a lista, a ficha com o CPF
  mascarado, o painel e as transferências. Não cadastra, não muda, não exclui, não vê o CPF inteiro, não emite carta, certificado
  nem o PDF ou o QR da credencial de outra pessoa, e não importa. O manual: `docs/manual/quem-so-consulta-o-cadastro.md`.
- **O acesso até uma data (#148).** Em Permissões (uma a uma e em lote), o acesso vale por meses, como sempre, ou até uma data
  exata, como 31/12/2027: até o fim daquele dia, no horário de Belém. Data passada é recusada; no lote, uma data errada recusa o
  lote inteiro, antes de gravar.

**Não entram:** a 2ª leva do Financeiro e o lote (#155), nada da Estrutura (a 505 fica no ramo dela), a saída do rol com a carta
(#78) e a carteirinha (#117, #119).

Fora do Membros, o ramo muda: `api/shared/financeiroSeguro.js` e as 5 rotas do Financeiro acima, `api/shared/auth.js`, o fluxo
novo `.github/workflows/sistema-permissao-juntar.yml` (só roda à mão), a casca (`app/index.html`, `app/script.js`,
`app/modulos/permissoes.js`, `app/modulos/pessoas.js`, `app/service-worker.js`), o `front/src/membros/` e a saída `app/svelte/`
(reconstruída; o carimbo confere).

## Antes de mesclar (as condições)

1. **O portão antes da produção.** Em 10/12 ele aprovou o `acesso-147-148`, o `membros-matricula-143`, o `juntar-permissao-110` e o
   `travas-153-154` (este com 1 importante, o I-1). Os relatórios estão na bancada privada. Falta:
   - a reconferência curta do I-1 e da #158 no `travas-153-154` (`c7eb55eb` e `a62fb92a`: o teste novo e as mutações E e G de
     novo, como o relatório pede);
   - uma passada no ramo final (as mesclas e a casca).
2. **O OK dele.**
3. Ninguém no meio de um deploy (`gh run list`), e **a cópia do banco tirada** (abaixo): a 506 é uma migração.

## A cópia do banco antes (passo a passo, na hora do merge)

O merge do PR dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-membros1012
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-membros1012 --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-membros1012 --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`; levou ~49 minutos em
  09/12/2026, #89).

## A migração, na ordem

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` em cada deploy, na ordem
do número; cada uma é idempotente. A `main` termina hoje (10/12, depois do #150) na 504; a **506** roda depois dela. A 505 é do
ramo da Estrutura e não vem aqui: os números não colidem, e a ordem entre os PRs não muda o banco.

| Migração | O que faz | Toca em quê? |
| --- | --- | --- |
| 506 | a funcionalidade `pessoas_ver` ("Membros — só ver o cadastro (sem cadastrar, mudar nem excluir)"), só se ainda não existe | **1 linha** em `Funcionalidades`. Nenhum papel muda: a Geral escolhe na tela |

**Roda duas vezes sem erro**, sobre uma base igual à produção (abaixo, nos testes): o executor da `main` (209 migrações) e o deste
ramo (210) duas vezes por cima, sem erro nas três. Se a 506 falhar no deploy, o código novo não sobe (as migrações vêm antes da
publicação) e o deploy seguinte completa.

## Depois de publicar

1. **Recarreguem a tela depois de publicar.** Quem estiver com o sistema aberto, no computador ou no celular, recarrega a página
   (F5; no aplicativo instalado, fechar e abrir de novo) depois do "DEPLOY OK". A casca mudou (v116), e o menu e as telas de
   Permissões e do Membros vêm novos. Sem recarregar, a tela velha pode mostrar um botão que o servidor novo recusa.
2. `bash tools/conferir-deploy.sh`: vale só "DEPLOY OK" na última linha.
3. **O papel que só vê** (a decisão de 10/12: o Pastor de Área só vê o cadastro). A Geral, em Catálogos › Papéis, no papel do
   Pastor de Área (e em qualquer outro que deva só consultar), desmarca "Pessoas" e marca "Membros — só ver o cadastro". Nenhuma
   migração faz isso: é escolha da tela (o passo a passo está no manual).
4. **Antes da importação de 30/12:** rodar a tarefa manual do #110 na produção (Actions › "Sistema - permissão do banco do juntar
   fichas (só leitura)" › Run workflow › `producao`) e anotar a última linha. Com "FALTA O ALTER", o juntar e o desfazer não rodam
   na produção: avisar antes da importação. Se o firewall recusar o IP do runner (40615), é só disparar de novo.

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai tudo o que está acima: o "só ver",
o acesso até uma data, a trava da matrícula, o 409 da trava que não vem, os 405 das 11 rotas, a tarefa manual do juntar e a casca
v116. O banco **fica como está**. Enquanto o código de antes roda:

1. **Quem tem só o "Membros — só ver o cadastro" perde a consulta do cadastro.** O código de antes não conhece o `pessoas_ver`. Antes do
   revert, ver quais papéis o têm (só leitura): `SELECT Nome FROM dbo.Papeis WHERE Permissoes LIKE N'%pessoas_ver%'`. Para esses
   continuarem vendo, a Geral marca "Pessoas" no papel (com isso, voltam também a cadastrar e mudar) ou espera a nova ida. A linha
   da 506 fica no catálogo, sem efeito.
2. **O acesso até uma data continua valendo.** A data fica na mesma coluna do prazo em meses (`Lideranca.AtivoAte`), que o código
   de antes lê do mesmo jeito: o acesso vence no mesmo dia. Nada a fazer.
3. **A casca:** o revert volta o arquivo à v115, que os aparelhos já têm. No PR do revert, subir a casca para uma versão nova,
   acima de todas as que estiverem em uso (a próxima livre depois da v118), e avisar: "recarreguem a tela depois de publicar".
4. **Se outro PR tiver mesclado depois** (a 2ª leva e o lote também reconstroem `app/svelte/` e mudam a casca), o revert pede a
   resolução à mão desses arquivos: refazer o `npm run build` do `front/` e conferir com `npm run conferir`.
5. **A volta tira também os 405 das 5 rotas do Financeiro** (#158). Não abre brecha nova: o host só entrega POST a elas
   (`"methods": ["post"]` nos `function.json`), como antes deste PR.

### B. A volta do banco (só se a migração deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda a 506 de novo.
2. **A 506 não tem script de volta:** a linha que ela acrescenta é inofensiva ao código de antes, e deixá-la é o caminho seguro.
   Tirá-la, só numa missão própria, com o script provado no LocalDB antes.
3. **O banco inteiro de volta** (o último recurso, se as tabelas de antes tiverem sido estragadas): a cópia
   `app-db-prod-antes-membros1012` no lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da cópia
   para `app-db-prod`). Perde-se **tudo** o que entrou depois da cópia, em todos os módulos (o Financeiro também): só nas
   primeiras horas, e lançando de novo o que veio depois.

## Os testes rodados (10/12/2026, no código final `5b9b8726`)

Os e2e rodaram no LocalDB `psc8`, num banco próprio, com a trava da `psc8`; cada roteiro na sua chamada, com a base restaurada
antes. Os roteiros do Financeiro andam no dia fixo deles (#152), rodados hoje, com o relógio de verdade de 10/12 por fora.

| O que | Resultado |
| --- | --- |
| `node --check` nos `.js` mudados (fora a saída `app/svelte/`) | 62 arquivos, 0 falhas |
| jest inteiro da `api` | 253 suítes, **8.515/8.515** |
| O teste da casca (`frontCsp.test.js`) com a v116 | visto falhando antes de subir a casca (36/37); depois, 37/37 |
| `front`: `npm run check` e `npm run conferir` | 211 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte, e o `npm run build` de novo dá a mesma saída do commit |
| O executor do deploy como na produção: o da `main` (209 migrações) sobre a `cenario-200m` (o retrato da produção depois do #150: a `cenario-189` com a 300 a 302, o Membros e o Financeiro) e o deste ramo (210, com a 506) duas vezes por cima | sem erro nas três vezes (saída 0); salva como `cenario-pm1012` |
| e2e, base `cenario-prod-membros` (a mesma dos ramos e do portão) | e2e-143 **54/54**, e2e-149 **34/34** (1 lançamento da fila contado à parte, o limite da ponte já descrito no README: modo RCSI, parte 3, rodada 1), e2e-110 (a permissão do juntar) **29/29**, e2e-93 **117/117**, e2e-90 **81/81**, e2e-95 **84/84**, e2e-506 **53/53** (a 506 aplicada duas vezes pelo roteiro), e2e-153-154 **7/7** |
| e2e, base `cenario-500-190` | e2e-110 (a secretária por um papel da Geral) **21/21** |
| e2e do Financeiro (#152), base `cenario-200m` | e2e-200j **17/17**, e2e-204 **182/182**, e2e-206 **129/129**, e2e-207 **75/75**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122** |

Os registros estão na máquina do construtor (`C:/tmp/ieadespa-pm1012-logs/`). Os testes de cada ramo, com a prova de que cada um
falha na versão de antes, estão nas issues e nos relatórios do portão: o e2e-143 dá 36/54 no código de antes, o e2e-149 19/34, o
e2e-506 29/50 (e 50/53 antes das correções do portão), o e2e-153-154 5/7, e o e2e-110 cai na parte 5 com o desfazer de antes.

## O tempo real

Das notas dos construtores (os diários de 09 e 10/12), dos campos "Tempo real" das issues e dos horários dos commits. Onde a nota
não deu a hora, a conta vem dos horários e está marcada **(estimado)**. O corretor do portão da #143 e da #110 trabalhou das 10h15
às 11h30 de 10/12 nos dois ramos; a divisão entre as issues é pelos commits **(estimado)**.

| Issue | Estimativa | Tempo real | De onde |
| --- | --- | --- | --- |
| #143 a matrícula sob trava | 2 h | ~1,5 h: 1,1 h da construção (0,3 h em 09/12 e 0,8 h em 10/12), ~0,3 h do I-1 e do M-1 do portão **(estimado)** e 0,1 h da tolerância do `e2e-149` na reconferência | a issue, o diário do corretor e o do construtor |
| #149 a matrícula digitada | 1,5 h | ~0,5 h **(estimado)** | o diário do corretor (0aa740d4, 29031c95) |
| #110 a permissão do juntar | 2 h | ~1,65 h: 1,2 h (0,7 h em 09/12, **estimado**, e 0,5 h em 10/12) e ~0,45 h do M-1 ao M-3 do portão **(estimado)** | a issue e o diário do corretor |
| #79 o ensaio com 300 pessoas | 8 h | ~1,3 h (0,8 h em 09/12, **estimado**, e 0,5 h em 10/12) | a issue |
| #146 os e2e-90 e 95 | 1 h | 0,3 h | a issue |
| #152 o relógio dos e2e do Financeiro | 1 h | 0,5 h | a issue |
| #153 a espera de 12 s no Financeiro | 1 h | ~0,2 h | o diário (13h55 às 14h16, com a #154) |
| #154 o aceitar da fila sem a trava | 1 h | ~0,35 h: ~0,2 h e ~0,15 h do I-1 do portão | o diário (com a #153 e a #158) |
| #158 as 5 rotas só de POST | 0,5 h | ~0,15 h | o diário (14h45 às 14h58, com o I-1) |
| #147 e #148 o "só ver" e o prazo com data | 5 h e 1,5 h | ~1,4 h de trabalho: a construção das 10h45 às 11h21, o `e2e-506` das 13h30 às 14h00 e o portão das 14h20 às 14h40 (com o manual e a credencial da tela antiga); mais ~2 h parado, esperando a trava do LocalDB (11h21 às 13h30) | o diário do construtor e os commits; a divisão, ~2/3 na #147 e ~1/3 na #148 **(estimado)** |
| O ramo de produção (as mesclas, as provas e este texto) | — | ~0,6 h (10/12, 14h59 às 15h35) | registrado (o diário do construtor) |

## As linhas do CHANGELOG (para o dia da produção)

No dia do merge, numa seção com a data e "O Membros foi à produção de novo (PR #N).":

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): o menu e as telas de
  Permissões e do Membros mudaram.
- **Membros, cadastro (#143 e #149):** várias secretarias podem cadastrar ao mesmo tempo sem erro e sem matrícula repetida; a
  matrícula digitada que já é de outra ficha é recusada com um aviso, e nada é gravado por cima.
- **Membros, quem só consulta (#147):** a Geral pode dar a um papel só o "ver" do cadastro de membros (por exemplo, ao pastor
  de área), sem poder mudar nem ver o CPF inteiro.
- **Permissões, prazo (#148):** o acesso pode vencer numa data exata, como 31/12/2027, além do prazo em meses.
- **Financeiro e fila de cadastros (#153 e #154):** quando duas pessoas gravam a mesma coisa ao mesmo tempo, o sistema responde
  "Tente de novo" em vez de dar erro, e nada fica gravado pela metade.
- **Segurança (#158):** as rotas que só gravam, no Financeiro e no Membros, recusam qualquer pedido que não seja de gravar; quem
  só vê não muda nada por esse caminho.
- **Membros, juntar fichas (#110):** antes da importação, uma conferência no GitHub diz se o banco deixa juntar e desfazer as
  fichas; sem essa permissão, o desfazer explica o motivo e não estraga nada.
- **Membros, importação (#79):** o ensaio com 300 pessoas inventadas rodou e foi medido: 276 entraram e 24 ficaram de fora, como
  o esperado.

A #146 e a #152 são só do equipamento de teste: não mudam o que a Igreja vê e não entram no CHANGELOG.
