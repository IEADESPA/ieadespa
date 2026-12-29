# Financeiro, 1ª leva: a ida à produção (o corpo do pull request)

Preparado em 09/12/2026 (issue #86, condições N1 e N2 da reconferência do portão de 04/12). Este texto é o corpo do pull request
que leva o ramo `producao-financeiro-0912` à `main`. A ordem dele de 09/12 (`docs/gestao/MUDANCAS.md`): o Financeiro é a
prioridade máxima e a 1ª leva vai à produção logo, sem a conferência na homologação, depois das pendências e do portão antes da
produção. A 2ª metade fica para janeiro.

**A ordem dos PRs: este vai DEPOIS do PR do Membros.** A chave obrigatória da Geral (o login novo, #120, pedido pela #92) vem no
ramo do Membros; sem ela no ar, a Tesouraria Geral e o Conselho Fiscal mexeriam no dinheiro com o login de hoje (condição 1,
abaixo).

## O que vai à produção

Fecha #81, #82, #83, #84, #85, #86 e #91, e a parte do Financeiro da #90 e da #142.

O ramo `producao-financeiro-0912` saiu da `main` (`aeb6b775`) e recebeu, cada um com `--no-ff` (o `homolog` não entra):

| Ramo | Commit | Issue | O que traz |
| --- | --- | --- | --- |
| `v10-financeiro-svelte` | `00794820` | #81 a #86 | a 1ª leva inteira (abaixo) e as migrações 200 a 212 |
| `fin-seguranca-91` | `29e718ed` | #91 | a prova de que a pessoa da saída e da entrada do bloco é só da liderança ativa da congregação (só testes: o código já fazia) |
| `escopo-fin-s7` | `87b7de42` | #90 | ao lançar e ao corrigir, só se escolhe o dizimista que a procura traz; a procura e a gravação só na congregação de quem lança (a decisão dele de 09/12) |
| `fin-so-ver` | `4177653d` | #142 | o Secretário Geral só vê o Financeiro; o Presidente continua agindo; a disciplina só na Geral (com o `acesso-papeis-0912`, `0b69d9af`); a migração 303 e a guarda na 096 |
| `fin-1a-pendencias` | `6a0a90ef` | #81, #86 (N1 e N2) | os pares de 09/12 e este texto (só documentos) |

**Não entram:** a 2ª metade (`v10-financeiro-2a-metade`), nada da Estrutura e nada da fatia 1 da #78.

**Fica para a 2ª leva (janeiro), além das partes dela:**

- **A volta do QR no recibo do repasse** (o F2 do portão de 10/12, decisão dele: `docs/gestao/MUDANCAS.md`). A página pública de
  conferência (`/conferir-financeiro.html` e a rota `ConferirDocumentoFin`) nasceu com o mural da 2ª leva; até ela chegar, o recibo
  sai com o código impresso (ex.: R4VN-27KD), sem o QR e sem a frase "Este papel é verdadeiro?". Quando o ramo da 2ª leva receber a
  `main` com este PR, a mescla traz a retirada do QR: reverter nele o commit `235dd3ff` (`git revert`), refazer o `app/svelte`
  (`npm run build` e `npm run conferir`) e rodar o jest do recibo, o e2e-207 e a prova das telas do repasse, que voltam a pedir o QR.

O módulo **Finanças** novo (as telas das rodadas 17 a 30, em Svelte), com tabelas próprias (`Fin*`). A entrada "Finanças" do
menu passa a abrir o módulo novo; a aba antiga "financeiro" continua dentro dele (as Saídas da tesouraria de departamento).

- **Blocos de recibo** (incrementos 1 e 2): a Tesouraria Geral cadastra o lote da gráfica, entrega os blocos às congregações e
  recebe de volta (inteiro ou em parte); cada folha tem o destino (lançada, cancelada, arrancada, extraviada ou que não veio
  impressa) e o livro de entrada e saída fica registrado.
- **Lançar dízimos e ofertas** (parte 3, #81): a folha do bloco numa planilha, com a linha de lançar e os totais ao vivo; a área e
  a Geral escolhem a congregação no seletor. A procura do dizimista traz só os membros ativos, sem exclusão pela LGPD, da
  congregação de quem lança (a Geral alcança a Igreja inteira); a gravação segue a mesma régua, e quem já está na folha continua
  nela (#90 e a decisão dele de 09/12). O visitante e quem não é membro dali vão pelo nome digitado.
- **Quem só vê o Financeiro** (#142): o Secretário Geral vê todas as telas, sem os botões de lançar, pagar e fechar (a permissão
  nova `financeiro_ver`, que só vale nos pedidos de leitura); o Presidente continua lançando.
- **O dízimo por Pix** (parte 4, #82): o membro informa o Pix em "Meus dízimos"; a tesouraria liga o Pix a uma folha do bloco ou
  recusa com o motivo, e o membro é avisado; a folha ligada a um Pix só se corrige depois de desligar o Pix, com o motivo.
- **O repasse e o recibo** (parte 5, #83): a congregação manda o repasse; a Tesouraria Geral recebe, conta a espécie e dá o recibo
  com o código (o QR volta com a 2ª leva, acima). O fechamento do mês fica **provisório** até as despesas da congregação (parte 8, na 2ª leva).
- **O caixa único e o recibo** (parte 6, #84): o livro do dia da Tesouraria Geral, a espécie e o Pix em contas separadas, e a
  espécie que vira Pix, com a foto do comprovante.
- **O saldo de cada congregação e os saldos de abertura** (parte 7, #85): o saldo de cada congregação na Geral (r26) e os saldos de
  abertura de 31/12/2026, lançados pela Tesouraria Geral com o comprovante e confirmados pelo Conselho Fiscal (2 dos 3 titulares).
- **Departamentos e secretarias** (#86): os 8 centros gerais; só a Tesouraria Geral lança a entrada e a saída (com a nota), o
  Conselho Fiscal confere o saldo de abertura dos 8 de uma vez; a conta geral mostra à parte o dinheiro deles.
- **A virada (o I1 do portão de 03/12 e o F1 do de 10/12):** nada de 2026 entra na produção, nem em dezembro, porque o de 2026 já
  está nos saldos de abertura de 31/12/2026. Uma regra só (`api/shared/finLancamentos.js`, `jaNoSaldoDeAbertura`) no lançamento, no
  Pix que o membro informa, no repasse e no livro dos departamentos e secretarias: na produção, só dia a partir de 01/01/2027; na
  homologação (o banco "homolog"), o de 2026 vale até a virada, para os testes de dezembro.

Fora das tabelas `Fin*`, o ramo muda: `api/GestaoCatalogos` (excluir o que outra tabela usa dá a recusa "em uso", não erro 500),
`api/shared/storage.js` e `certificadoQr.js` (a foto da nota; o caminho do QR, que o recibo volta a usar na 2ª leva), `api/shared/ambiente.js` (o banco diz se é
homologação), `api/shared/auth.js` (o `financeiro_ver` da #142), a rota `MeuDizimoDigital`, o menu (`app/script.js`, `app/modulos/casca.js`, `app/index.html`, `app/style.css`), as
peças comuns de `front/src/comum/` e a saída `app/svelte/` (reconstruída; o carimbo confere).

## Antes de mesclar (as condições)

1. **O PR do Membros, com o login novo (#120), mesclado e no ar antes deste.** (Mesclado na `main` em 10/12, #145; este ramo já o
   recebeu: a 2ª mescla, abaixo.) A #92 (S9) pede que a Tesouraria Geral, a Secretaria Geral e o
   Conselho Fiscal entrem com a senha **e** a chave do aparelho. Isso só existe no login novo (`api/shared/entradaPessoa.js`,
   `pedeChave`; a prova é o `tools/e2e-localdb/e2e-500b-geral-chave.js`, ramo `seguranca-92-chave-geral`). O login da produção
   de hoje (`api/LoginSecretaria`) deixa a Geral entrar com a chave, com o código por e-mail ou, sem os dois, sem fator nenhum.
2. As pendências mescladas no ramo e provadas: #90 (o escopo tabela por tabela), #91 e o "só ver" da #142 (os pares
   da #81, de 09/12, não acharam defeito: nada a mesclar deles). Feito em 09/12 (a tabela do começo); a 303 e a 096 estão na
   tabela das migrações.
3. O portão antes da produção aprovou o ramo final (o relatório na bancada privada).
4. O OK dele.
5. Ninguém no meio de um deploy (`gh run list`), e a cópia do banco tirada (abaixo).

## A cópia do banco antes (passo a passo, na hora do merge)

O merge do PR dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-fin1a
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-fin1a --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-fin1a --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`; levou ~49 minutos em
  09/12/2026, #89).

## As migrações, na ordem

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` em cada deploy, na ordem do
número; cada uma é idempotente (só cria o que falta e nunca regrava o que a tela edita). As do Financeiro são a **200 a 212**;
a issue #142 traz a **303** e muda a **096**. A `main` termina hoje (10/12, depois do #145) na 190, na 300 a 302 e na 500 a 504: a 200 a 212 rodam pela 1ª vez entre
a 190 e a 300, e a 303 depois da 302.

**Todas rodam duas vezes sem erro.** No LocalDB, a `preparar-200` aplica cada uma da 200 à 212 **duas vezes** (o e2e-212 de 04/12,
156/156, rodou sobre essa base) e o e2e-303 aplica a 303 duas vezes (e uma 3ª depois de uma mudança na tela, que fica). No ramo
final, em 09/12, sobre a base `cenario-189` com a 300 a 302 (como a produção de hoje), **o executor do deploy de verdade rodou
duas vezes seguidas**: as 203 migrações, nas duas vezes, sem erro (saída 0).

| Migração | O que cria | Toca fora das `Fin*`? |
| --- | --- | --- |
| 200 | `FinCentrosCusto` (os 3 da Geral e um por congregação, semeados), `FinMovimentosCentro`, `FinLotesGrafica`, `FinBlocos`, `FinFolhas`, `FinLivroBlocos` | chaves para `Congregacoes`, `Areas` e `MembroReferencia` |
| 201 | os índices, `FinFolhasDesfeitas` e a devolução parcial do bloco | chave para `MembroReferencia` |
| 202 | a saída e a faixa conferidas no banco (chaves compostas e CHECKs nas tabelas de blocos) | não |
| 203 | a folha inexistente (o destino em `NVARCHAR(12)`) | não |
| 204 | `FinLancamentos`, `FinLancamentosCorrecoes`, `FinRelatoriosMes` | chaves para `Congregacoes` e `MembroReferencia` |
| 205 | o papel na hora no histórico da folha | não |
| 206 | `FinDizimosDigitais` | chaves; **1 linha** em `NotificacaoRegras` (`DIZIMO_DIGITAL_EXCLUIDO`) |
| 207 | `FinRepasses` e `FinLancamentos.RepasseId` | chaves |
| 208 | `FinCaixaViradas` | chave para `MembroReferencia` |
| 209 | `FinSaldosAbertura`, `FinSaldosAberturaVotos` | **1 linha** em `Funcionalidades` (a permissão `conselho_fiscal`) |
| 210 | `FinRepasses.FechamentoProvisorio` | não |
| 211 | a regra do aviso do Pix desligado | **1 linha** em `NotificacaoRegras` (`DIZIMO_DIGITAL_DESLIGADO`) |
| 212 | os 8 centros dos departamentos e secretarias gerais, a entrada e a saída, o grupo da abertura | chave `FK_FinCentrosCusto_Departamento` para `Departamentos` |
| 096 (alterada, #142) | a concessão da `tesouraria_departamental` ao Presidente e ao Secretário Geral, que roda a cada deploy, **para** quando a 303 já rodou (a marca é a funcionalidade `financeiro_ver`) | `Papeis` (só enquanto a 303 não rodou) |
| 303 (#142) | os papéis de 09/12: a `disciplina` sai de todo papel abaixo da Geral; o Secretário Geral perde `financeiro` e `tesouraria_departamental` e ganha `financeiro_ver`; cada permissão tirada fica guardada em `PapeisPermissoesRetiradas` (nova). Age **uma vez só** (quando `financeiro_ver` ainda não existe), numa transação; depois não repete e respeita o que a Geral mudar na tela | **sim:** `Papeis.Permissoes`, 1 linha em `Funcionalidades` e a tabela nova |

Fora das `Fin*`, a 200 a 212 só acrescentam as chaves estrangeiras que apontam para as tabelas de antes e as 3 linhas de catálogo;
nenhuma altera coluna, gatilho ou dado que já existia. A **303 é a exceção**: muda as permissões dos papéis (o que ela tira fica
guardado para voltar). Se uma migração falhar no deploy, o código novo não sobe (as migrações vêm antes da publicação) e o que já
rodou fica, inofensivo para o código de antes; o deploy seguinte completa.

### A 2ª mescla: o que este ramo e o do Membros mudam em comum

**Feita em 10/12/2026** (o merge `01e754fa`, a `main` 855b92b4 com o #145). Os conflitos foram os previstos abaixo e mais o
`tools/e2e-localdb/shim-mssql.js` (ficam o `VarBinary` da `main` e o `Decimal` por `parseFloat`, do C1); a casca foi para a **v115**
(acima da v110 da `main` e da v111 que um ramo em construção sobre a `main` pode pegar). As provas depois dela estão em "Depois do
portão de 10/12", no fim dos testes. O texto abaixo é o plano de 09/12, mantido como registro.

O ramo de produção do Membros também sai da `main`, e este PR vai depois dele: este ramo vai precisar receber a `main` nova e
resolver estes arquivos (conferido com `git merge-tree` contra `v10-membros-unicos`, `v10-juntar-fichas` com o login,
`seguranca-92-chave-geral` e `v10-membros-pendencias`, em 09/12):

- **Os números das migrações não colidem:** o Financeiro traz a 096 (alterada), a 200 a 212 e a 303; o Membros, a 190 e a 500 a
  504 (a Estrutura, a faixa 4xx). A 303 e a 500 a 504 não mexem nas mesmas linhas (a 504 só lê `Papeis`). A ordem entre os PRs não
  muda o banco: o executor roda tudo, pelo número, a cada deploy.
- **A #142 (a 303) já está aqui** pelo `fin-so-ver`. Se o ramo do Membros também trouxer o `acesso-papeis-0912`, são os mesmos
  commits e a mescla é limpa.
- **Conflitos esperados** (os dois lados mudam o mesmo trecho):
  - `app/svelte/` (a saída do `front`: o `carimbo.json`, o `membros.js`, o `comum.js`, o `membros.css` e os arquivos com hash):
    não se resolve à mão. Fica o fonte dos dois lados em `front/`, roda-se `npm run build` e `npm run conferir`, e a saída nova vai
    no commit da mescla.
  - `app/service-worker.js` (a versão do cache) e `api/shared/__tests__/frontCsp.test.js`: ficam as duas mudanças, com uma versão
    do cache nova, maior que as duas.
  - `tools/e2e-localdb/README.md` e `tools/e2e-localdb/rodar.sh`: ficam os dois textos e os dois preparos.
- **Mudam nos dois e mesclam sozinhos:** `api/shared/auth.js`, `api/scripts/semear-homologacao.js`,
  `api/shared/__tests__/escopoCatalogos.test.js`, `app/index.html`, `app/modulos/casca.js`, `app/script.js`, `app/style.css`,
  `front/src/comum/tipos.ts`, `app/modulos/meus-dados.js`, `tools/e2e-localdb/shim-mssql.js` e `tools/e2e-localdb/worker.js` (o
  `meus-dados.js` faltava nesta lista: o portão de 10/12, G2).
- **Depois da mescla:** rodar de novo o jest inteiro, o `check` e o `conferir` do `front`, os e2e do login e os do Financeiro; o
  **executor das migrações duas vezes** sobre a base com as migrações do Membros (a 190 e a 500 a 504, que já estarão na produção
  quando o Financeiro for); e o **e2e do juntar fichas com linhas `Fin*`** (o juntar acha as chaves por `sys.foreign_keys`, e 13 das 15
  tabelas novas têm, juntas, 20 chaves para `MembroReferencia`; o `e2e-200j`).

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

(O plano de volta do cabeçalho da 212 e da seção 2 de `financeiro-construcao.md` foi escrito para tirar só a #86 de um Financeiro
que já estivesse na produção. A `main` não tem nada do Financeiro novo: neste PR vale o que segue.)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai o Financeiro novo **inteiro**: as
rotas `Fin*` e `MeuDizimoDigital`, as telas, a entrada nova do menu e as mudanças de fora listadas acima. A entrada "Finanças"
volta a abrir as telas antigas, com as tabelas antigas, que o Financeiro novo nunca regravou.

O banco **fica como está**: as 200 a 212 só acrescentaram, e o código de antes não lê nenhuma tabela `Fin*`. O que foi lançado no
tempo em que o Financeiro novo esteve no ar fica guardado e volta a aparecer se o código voltar (as migrações rodam de novo sem
mexer no que já existe). Enquanto o código de antes roda:

1. **Não excluir no catálogo uma congregação, uma área ou um departamento ou secretaria geral.** Toda congregação tem o centro de
   custo dela (a 200 semeia um para cada uma) e os 8 departamentos e secretarias gerais têm o deles (a 212); o catálogo antigo não
   trata a chave estrangeira e responde com erro 500. Desativar continua funcionando.
2. **A permissão "Conselho Fiscal"** (`conselho_fiscal`, da 209) continua na lista de funcionalidades da tela de Permissões, sem
   efeito no código de antes. As 2 regras de aviso do dízimo por Pix (206 e 211) ficam no catálogo de avisos, sem ninguém que as
   dispare.
3. **Juntar fichas** (o código de antes) lê as chaves estrangeiras do próprio banco e leva para a ficha que fica as linhas `Fin*` da
   ficha que sai: nada se perde (provado no `e2e-200j`, 10/12: juntar e desfazer).
4. **O saldo de abertura em grupo:** se um grupo estiver esperando o Conselho Fiscal (a consulta da 212:
   `SELECT COUNT(*) FROM dbo.FinSaldosAbertura WHERE GrupoId IS NOT NULL AND Situacao = N'CONSELHO'` maior que 0), o Conselho confere
   ou devolve o grupo antes da volta; senão, quando o código voltar, ele está como estava.
5. **Se outro PR tiver mesclado depois** (o Membros e a Estrutura também reconstroem `app/svelte/` e mexem no menu), o revert pede
   a resolução à mão desses arquivos: refazer o `npm run build` do `front/` e conferir com `npm run conferir`.
6. **Os papéis (303) não voltam sozinhos com o código.** O código de antes não conhece o `financeiro_ver`: o Secretário Geral fica
   sem ver o Financeiro; a 096 antiga volta e lhe devolve a `tesouraria_departamental` no deploy seguinte; a `disciplina` continua
   fora dos papéis abaixo da Geral. Para o Secretário Geral ver o Financeiro de novo, a Geral devolve o `financeiro` ao papel na
   tela Catálogos › Papéis (ou uma migração nova devolve o que está em `PapeisPermissoesRetiradas`, como diz o cabeçalho da 303).
   A `disciplina` fica fora, como ele decidiu, até o Regimento.

   **Ao levar o código de novo (a ida depois de uma volta), tirar a `tesouraria_departamental` do Secretário Geral.** A 096 antiga, no
   código que voltou, devolveu-lhe essa permissão; na nova ida, a 303 **não roda de novo** (a marca dela, a funcionalidade
   `financeiro_ver`, ficou no banco) e a 096 nova só deixa de dar, não tira (provado no portão de 10/12, a prova P2). Sem este passo, o
   Secretário Geral, que por decisão de 09/12 só vê o Financeiro, continua lançando e pagando nas Saídas dos departamentos. No mesmo
   dia da nova ida, a Geral, na tela Catálogos › Papéis, tira do papel "Secretário Geral" a `tesouraria_departamental` (e o
   `financeiro`, se foi devolvido a ele durante a volta) e confere que ficou o `financeiro_ver`. Para conferir no banco, só leitura:
   `SELECT Permissoes FROM dbo.Papeis WHERE Nome = N'Secretário Geral'` tem `financeiro_ver` e não tem `financeiro` nem
   `tesouraria_departamental`.

### B. A volta do banco (só se uma migração deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda as migrações de novo.
2. **Só a 212:** o script `VOLTA-212`, no cabeçalho da própria migração (`sql/migrations/212_financeiro_centros_departamentos.sql`),
   uma vez. Ele só anda se nada foi lançado nos departamentos; se já houver, para sem mexer em nada (erro 50212). Provado no LocalDB
   em 04/12/2026: o esquema volta igual ao da 211, a 212 roda de novo por cima e, com lançamento, o script para.
3. **As 200 a 211 não têm script de volta:** são tabelas novas que o código de antes não lê, e deixá-las no banco é o caminho
   seguro. Tirá-las só numa missão própria, com o script provado no LocalDB antes.
4. **A 303:** a volta é devolver as permissões guardadas em `PapeisPermissoesRetiradas` aos papéis (o item A.6); nada se apagou.
5. **O banco inteiro de volta** (o último recurso, se as tabelas de antes tiverem sido estragadas): a cópia `app-db-prod-antes-fin1a`
   no lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da cópia para `app-db-prod`). Perde-se
   **tudo** o que entrou depois da cópia, em todos os módulos: só nas primeiras horas, e lançando de novo o que veio depois.

## Os testes rodados (até 04/12/2026, no 00794820)

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 236 suítes, **8.099/8.099** (reconferência do portão, 04/12) |
| e2e no LocalDB, base `cenario-200` | e2e-204 **158/158**, e2e-206 **125/125**, e2e-207 **70/70**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **112/112**, e2e-212 **156/156** |
| A prova das telas no navegador (Edge sem janela, `--disable-gpu`, com a CSP, 390 e 1.280 px) | **1.139/1.139** |
| `front`: `npm run check` e `npm run conferir` | 204 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| A volta da 212 no LocalDB | os 6 casos da reconferência (sem lançamento, de novo, por cima, com lançamento) |

### No ramo final `producao-financeiro-0912` (10/12/2026, no código final `96e14023`)

Depois do `96e14023`, o ramo só recebeu este texto. Os e2e rodaram no LocalDB `psc7`, num banco próprio, cada roteiro na sua
chamada (a base restaurada antes de cada um).

| O que | Resultado |
| --- | --- |
| `node --check` nos arquivos `.js` mudados (fora a saída `app/svelte/`) | 87 arquivos, 0 falhas |
| `front`: `npm run check` e `npm run conferir` | 205 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte, e o `npm run build` de novo dá a mesma saída do commit |
| jest inteiro da `api` | 239 suítes, **8.139/8.139** |
| O executor do deploy duas vezes sobre a `cenario-189` com a 300 a 302 (como a produção) | 203 migrações nas duas vezes, sem erro (09/12, no LocalDB `psc8`; a pasta `sql/` não mudou depois) |
| e2e, base `cenario-200` | e2e-200 **161/161**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **177/177** (com a decisão do dizimista de 09/12), e2e-206 **125/125**, e2e-207 **70/70**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **112/112**, e2e-212 **156/156**, e2e-303b **93/93** |
| e2e-303, base `cenario-189` | **46/46** |

A prova das telas no navegador do "só ver" (`tools/front-financeiro`, `SO=sover`) foi rodada no ramo `fin-so-ver`; o portão antes
da produção roda a bateria inteira sobre o ramo final.

### Depois do portão de 10/12/2026 (o corretor; no código final `cc7829f4`)

Os achados C1, F1, F2, F3 e G2 corrigidos (um commit cada) e a 2ª mescla feita. Cada teste novo foi visto falhando antes da
correção. Os e2e rodaram no LocalDB `psc8`, num banco próprio, cada roteiro na sua chamada.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 250 suítes, **8.386/8.386** |
| `front`: `npm run check` e `npm run conferir` | 211 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| O executor do deploy como na produção: o da `main` (o deploy do Membros, 195 migrações) sobre a `cenario-189` com a 300 a 302, e o deste ramo (209) duas vezes por cima | sem erro nas três vezes; a 303 tira do Secretário Geral o `financeiro` e a `tesouraria_departamental`; 15 tabelas `Fin*`; salva como `cenario-200m` |
| e2e, base `cenario-200m` | e2e-200 **161/161**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **182/182**, e2e-206 **129/129**, e2e-207 **75/75** (de novo depois do F2), e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-212 **156/156**, e2e-303b **93/93**, e2e-200j (o juntar fichas com as linhas `Fin*`) **17/17** |
| e2e do login e do Membros sobre a mescla | base `cenario-500-190`: e2e-500 **116/116**, e2e-152 **174/174**, e2e-109 **16/16**, e2e-110 **21/21**, e2e-103 **27/27**; base `cenario-500`: e2e-500b **29/29**, e2e-107-juntar-guarda **63/63** (o e2e-500 pede a 190: na `cenario-500`, sem ela, para na coluna `EmailChave`) |
| A prova das telas do repasse no navegador (Edge sem janela, `--disable-gpu`, `SO=repasses`) | **76/76** |
| Vistos falhando antes da correção | C1: e2e-209 116/122 (−2.150,50 virava −2.150,00; o simulador do LocalDB agora lê o decimal como o driver da produção); F1: o e2e-204, o 206 e o 207 gravaram o de 2026 com o código anterior; F2: jest do recibo 5 falhas, e2e-207 74/75, a prova das telas 71/76 |

## O tempo real e os critérios de aceite (N2)

Das notas dos construtores (o diário do Financeiro, `docs/gestao/TEMPO.md`), dos comentários das issues e dos relatórios do portão.
Onde a nota não deu a hora, a conta vem dos horários dos commits e está marcada **(estimado)**.

| Issue | Estimativa | Tempo real | De onde |
| --- | --- | --- | --- |
| #81 parte 3: conferir a tela de lançar | 4 h | ~1,3 h: ~1,0 h em 27/11 **(estimado)** + 0,3 h em 09/12 (registrado, 16h45 a 17h02: os pares de novo, das 6 telas) | os pares de 27/11 (c500a21a, 09h33); a construção da parte 3, antes da issue existir, levou ~5 h em 26/11 **(estimado: 10h18 a 17h27, menos a correção da parte 2)** |
| #82 parte 4: o dízimo digital | 12 h | ~3,0 h | o servidor em 27/11 (~0,8 h, **estimado** pelos commits, 09h33 a 10h22), a tela em 01/12 (~1,0 h, **estimado** pelos commits, até 16h38) e a retomada de 02/12 (1,2 h, registrado) |
| #83 parte 5: o repasse e o recibo | 12 h | ~2,5 h + a parte dele no corretor | registrado (02/12, 15h20 a 17h00) |
| #84 parte 6: o caixa único e o recibo | 10 h | ~1,1 h + a parte dele no corretor | registrado (0,8 h em 02/12 e 0,3 h em 03/12) |
| #85 parte 7: os saldos | 10 h | ~2,1 h + a parte dele no corretor | registrado (03/12, 09h15 a 11h20) |
| #83 a #85: o corretor do portão das partes 3 a 7 | — | 1,6 h | registrado (03/12, 11h39 a 13h13); dividido igual, ~0,5 h em cada |
| #86 os centros de custo | 26 h (era 32 h; `MUDANCAS.md`, 03/12) | ~6,4 h | registrado: o construtor 4,0 h em 03/12 e 1,45 h em 04/12 (diário), o portão 0,4 h (`TEMPO.md`) e a reconferência 0,5 h (11h15 a 11h45) |
| #90 o escopo tabela por tabela (a parte do Financeiro, com a decisão do dizimista de 09/12) | 4 h (com o Membros) | ~0,7 h: 16h15 a 16h48, com o inventário do Membros (`3e9fb938` às 16h35), e ~17h02 a 17h11, a decisão do dizimista (`87b7de42`) **(estimado)** | o diário do construtor (09/12, desde 16h15; as horas do meio foram estimadas) e os horários dos commits |
| #91 e #142 (a parte do Financeiro) | — | o registrado em cada issue | os agentes de cada ramo |
| O ramo de produção (as mesclas, as provas e este texto) | — | ~0,7 h: 0,4 h em 09/12 (16h48 a 17h12) e 0,3 h em 10/12 (09h05 a 09h20: as provas de novo no código final e este preenchimento) | registrado (os diários do construtor de 09 e 10/12) |
| O corretor do portão de 10/12 (C1, F1, F2, F3, G2 e a 2ª mescla) | — | ~1,1 h (10/12, 09h45 a 10h50) | registrado (o diário do corretor) |

Os critérios de aceite, um a um:

| Issue | Critério | | Prova |
| --- | --- | --- | --- |
| #81 | A lista ✔/✘ da tela de lançar | ✔ | os pares de 27/11 (c500a21a) e os de 09/12, das 6 telas, refeitos na ponta do ramo (abaixo e no comentário da issue) |
| #81 | As divergências corrigidas | ✔ | c500a21a (27/11); os pares de 09/12 não acharam defeito novo: os ✘ que ficam são decisões ou partes de depois (abaixo) |
| #82 a #85 | Igual ao aprovado | ✔ | os pares aprovado × construído de cada parte (r22, r24, r27, r21-caixa, r26) |
| #82 a #84 | e2e e bateria rápida | ✔ | e2e-206, 207, 207b e 208 (acima) |
| #85 | O Conselho Fiscal confirma o saldo | ✔ | a regra dos 2 dos 3 titulares (e2e-209, 112/112) |
| #82 a #85 | O portão aprova | ✔ | o portão das partes 3 a 7 (03/12, aprovado com condições) e a correção I1 a I7 |
| #86 | O saldo de abertura de cada centro | ✔ | o grupo dos 8, conferido pelo Conselho numa vez só (e2e-212) |
| #86 | O lançar de entradas e saídas no livro do centro | ✔ | a entrada e a saída com a nota (e2e-212) |
| #86 | Fora do 60/40 | ✔ | o dinheiro dos departamentos fica à parte na conta geral (r26) |

### Os pares aprovado × construído de 09/12 (#81, no lugar da conferência dele)

As fotos do construído foram tiradas de novo da ponta do ramo (00794820), no notebook e no celular, em cada nível (a congregação, a
área, a Geral, o Conselho Fiscal e o membro), com dados de mentira, ao lado das fotos do aprovado (claro: o sistema não tem escuro,
decisão de 24/11). Comparadas pixel a pixel com as de 03 e 04/12, que já tinham a lista ✔/✘ de cada parte: 54 de 68 iguais; o que
mudou é só o que a #86 trouxe (o item "Deptos. e secretarias" no menu, o grupo dos departamentos nos saldos de abertura) e os
contadores do menu. **Nenhum defeito novo.** Os ✘ que ficam, nenhum é defeito:

| Tela | ✔ | ✘ que fica, e por quê |
| --- | --- | --- |
| Lançar (r24) e o seletor (r20) | a planilha, a tira do bloco, a linha de lançar, os totais, a área, o seletor | "marcada em novembro" saiu (decisão 5 de 26/11); Tipo e Forma em pílulas no celular, a "Sede administrativa" fora do seletor e o seletor sobre Lançamentos (para conferir); o nome comprido ao lado do chip "Pix ligado" ganha reticências (o desenho passa 4 px da coluna) |
| Dízimo digital (r22) | os 3 passos, ligar à folha, a área, os "Meus dízimos" do membro | sem "Comprovante que ela mandou · ver" (o servidor não guarda arquivo); o 3º passo "Conferido no extrato" espera o extrato |
| Repasse e o recibo (r27) | os 5 passos, o recibo com o QR, a congregação que manda, a área | desde 10/12, o recibo sem o QR e sem a frase da conferência até a 2ª leva (o F2, decisão dele; o código continua impresso); despesas congregacionais R$ 0,00 com o aviso "Provisório" e o menu sem elas (parte 8); o Pix "lançados, para conferir no extrato" (o extrato vem depois); no papel, "Tesouraria Geral" na assinatura e sem a linha "Fica de Vila Nova na Geral" |
| Caixa único (r21-caixa) | o livro do dia, a espécie e o Pix separados, a espécie que vira Pix, o fim do dia | receber e dar o recibo é o "Receber o repasse" (o recorte; por isso os passos 1 e 2 do desenho não estão no caixa); sem "Ver o rateio de hoje" (o rateio é de janeiro) |
| Saldos (r26) e saldos de abertura (r27) | o extrato sem mês, as 3 caixas, a área, a congregação, o voto do Conselho Fiscal | Vila Nova sem "Já era" e sem a conta de luz (despesas, parte 8); a ordem da lista; o comprovante pelo nome do arquivo |
| Departamentos e secretarias (#86) | o painel, o livro, o grupo da abertura, o estorno, o Conselho só vê | sem rodada própria (o modelo é o r21-tesouro): as entradas do mês no lugar do rateio, sem a Convenção (não é centro), pelo plano aprovado |

Em todas: a barra do telefone não sai na foto (o arnês não a desenha) e o rodapé do menu mostra a sessão de mentira do arnês.

## As linhas do CHANGELOG (para o dia da produção)

- **Finanças novo no ar (1ª leva):** a entrada "Finanças" abre o módulo novo. A Tesouraria Geral cadastra os blocos de recibo da
  gráfica, entrega às congregações e recebe de volta; cada folha mostra o que aconteceu com ela (lançada, cancelada, arrancada,
  extraviada ou que não veio impressa).
- **Lançar dízimos e ofertas (#81):** a congregação lança as folhas do bloco numa planilha, com os totais do mês ao vivo; a área e a
  Geral escolhem a congregação.
- **Quem deu (#90 e a decisão de 09/12):** a procura do dizimista traz só os membros da própria congregação; o visitante é lançado
  pelo nome. Ao lançar ou corrigir, só se escolhe quem aparece na procura (membro ativo, sem pedido de exclusão).
- **Dízimo por Pix (#82):** o membro informa o Pix em "Meus dízimos"; a tesouraria liga o Pix a uma folha do bloco ou o recusa com o
  motivo, e o membro é avisado.
- **Repasse e recibo (#83):** a congregação manda o repasse para a Geral e a Tesouraria Geral recebe, conta a espécie na hora e dá o
  recibo, com o código do recibo impresso; a área acompanha os repasses do mês. O fechamento do mês fica provisório até as despesas da congregação entrarem.
- **Caixa único (#84):** o caixa da Tesouraria Geral mostra o livro do dia, a espécie e o Pix em contas separadas, e anota, com a
  foto do comprovante, quando a espécie é levada ao banco e vira Pix.
- **Saldos (#85):** a Tesouraria Geral, a área e a congregação veem quanto cada congregação tem na Geral, como um extrato sem mês;
  os saldos de abertura de 31/12/2026 são lançados pela Tesouraria Geral com o comprovante e valem quando a maioria do Conselho
  Fiscal confirma.
- **Departamentos e secretarias (#86):** a Tesouraria Geral lança as entradas e as saídas de cada departamento e secretaria geral
  (com a nota na saída), o livro de cada um mostra o saldo, e o Conselho Fiscal confere o saldo de abertura dos 8 de uma vez.
- **A virada para 2027:** o que é de 2026 já está nos saldos de abertura de 31/12/2026: o lançamento, o Pix do membro, o repasse e o
  livro dos departamentos e secretarias só aceitam dia a partir de 01/01/2027.
- **Finanças, quem só consulta (#142):** o Secretário Geral passa a só consultar o Financeiro: vê todas as telas, sem os botões de
  lançar, pagar e fechar; o Presidente continua lançando.

## Para quem revisa

- A tabela de cada migração, como foi construída: `docs/plano/financeiro-construcao.md`, seção 2. O plano de volta da 212, com o
  script: o cabeçalho da própria 212; o da 303, o cabeçalho dela.
- Os relatórios do portão (bancada privada): partes 3 a 7 (03/12), #86 (03/12), a reconferência da #86 (04/12, que pediu este
  texto: N1 e N2), o da #91 (09/12) e o mapa do escopo da #90 (09/12).
- Ficam para depois do lançamento, já registrados pelo portão (N3 a N8 da reconferência): o estorno num centro fechado, a leitura do
  Conselho Fiscal por permissão em qualquer nível, a saída sem a confirmação recente, o Conselho sem ver quem lançou, o teste do M1 e
  o lançamento mandado duas vezes.
