# Reabrir um mês fechado (#159): a ida à produção (o corpo do pull request)

Preparado em 16/12/2026 pelo construtor. Este texto é o corpo do pull request que leva o ramo `fin-reabrir-159` à `main`. A
construção seguiu o plano aprovado ([fin-reabrir-159-plano.md](fin-reabrir-159-plano.md), `a5b026bc`) e a decisão dele de
16/12/2026: **basta o voto do Conselho no novo fechamento** (a folha corrigida não volta à conferência); o Pix corrigido muda no
dia em que foi lançado, como já é hoje.

## O que vai à produção

Fecha #159. O ramo saiu da `main` de 16/12 (`a555037b`, com o PR #171 do Financeiro no celular; a mescla é o `47db2b6f`). Depois
dela, a `main` só recebeu documentos (`e3b8f500` e `f07b4e11`), sem conflito com este ramo.

**Para quem usa** (o exemplo do manual, `docs/manual/financeiro/fechamento-do-mes.md`): Vila Nova (Fictícia) lançou a folha 70.054
com R$ 200,00, mas o dízimo era R$ 100,00. O Conselho Fiscal reabre janeiro (como hoje: a maioria e a autorização do Ministério).

1. **Só a Tesouraria Geral corrige** a folha de um repasse aceito, e só com o mês reaberto: a planilha de Lançamentos mostra
   **Corrigir** nas folhas desse mês só para ela. A congregação, a área e quem só vê continuam só vendo. O recibo do repasse não muda.
2. **No novo fechamento** (2 votos do Conselho), sozinho, na mesma transação do voto:
   - o **relatório** de Vila Nova é refeito pelas folhas (R$ 4.900,00 arrecadados; parte da Geral R$ 2.940,00), com a marca
     **"Refeito em 12/03/2027, depois da reabertura"** (na tela, no papel baixado e na lista: "fechou em 01/02 · refeito em 12/03");
   - no **saldo de Vila Nova na Geral** entra a linha **"Acerto da reabertura de janeiro"**, + R$ 60,00, no dia do voto; os 3 números
     da Igreja passam R$ 60,00 da Geral para as congregações, sem mudar o total da conta;
   - os **3 centros da Geral** devolvem os R$ 60,00 na proporção do rateio: Presidente − R$ 16,20, Tesouro Geral − R$ 36,00 e
     Convenção − R$ 7,80, com a linha "Acerto da reabertura de janeiro · Vila Nova", que não se estorna pelo livro;
   - o **pacote do contador** leva a marca (no resumo, na capa e no balancete de janeiro) e, no livro diário, a linha do acerto do
     relatório refeito (− R$ 100,00 de dízimo), que entra no resultado do período.
3. Depois do novo fechamento, a folha **não se corrige mais** (só com outra reabertura). O mesmo mês reaberto de novo compara com o
   último fechamento: nunca acerta duas vezes a mesma diferença; a correção que não muda a parte da Geral (dízimo por oferta) refaz
   o relatório com a marca e não faz linha nem movimento.

**O código** (o detalhe por arquivo está no plano, "Onde mexe"): a regra pura em `finFechamentoMes.js` e `finRateio.js`; a correção
no mês reaberto em `finLancamentosDb.js` (com a trava do fechamento, para não cruzar com o voto que fecha) e
`FinLancamentos/index.js`; o novo fechamento em `finFechamentoMesDb.js`; quem lê o mês refeito em `finRelatorioMesDb.js`,
`finSaldos.js`, `finSaldosDb.js`, `finCentros.js`, `finTesouro.js`, `finContador.js` e `finContadorDb.js`; as telas de Lançamentos,
Relatório do mês, Saldo e Para o contador (`front/src/financeiro/`), com o `app/svelte` refeito (o carimbo confere). **Sem desenho
novo** (o plano: "uma linha e uma marca no padrão que as telas já têm"); no celular também. **Sem service worker novo** (as telas vêm
pela rede primeiro) e sem mexer nas peças comuns (`front/src/comum/`).

## Antes de mesclar (as condições)

1. O portão do revisor aprova o ramo (o relatório na bancada privada).
2. O OK dele.
3. Ninguém no meio de um deploy (`gh run list`), e **a cópia do banco tirada** (abaixo).

## A cópia do banco antes (passo a passo, na hora do merge)

O merge dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-159
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-159 --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-159 --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`).

## A migração 218

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` em cada deploy, na ordem do
número; cada uma é idempotente. Este ramo traz **uma migração nova, a 218**, que roda pela 1ª vez entre a 217 e a 300: o executor passa
de 215 a **216 migrações**. Nenhum outro arquivo de `sql/` muda.

| O que cria | Toca fora das `Fin*`? |
| --- | --- |
| A tabela `FinMesesAcertos` (uma linha por relatório refeito no novo fechamento: o fechamento, a congregação, o mês, os dízimos e as ofertas refeitos, a parte da Geral antes e depois, a diferença e o dia), com a chave única (o fechamento, a congregação e o mês), o índice pela congregação e os `CHECK`s (a diferença é o depois menos o antes) | só as chaves para `Congregacoes` |
| Em `FinMovimentosCentro`: o tipo `ACERTO` no `CHECK` dos tipos, a coluna `AcertoId` (a chave para a linha do acerto, com índice) e o `CHECK` de que o `ACERTO` sempre tem a linha dele | não |

Não grava linha em catálogo (`Funcionalidades`, `NotificacaoRegras`, `Papeis`) nem muda dado que já existe. **Roda três vezes sem
erro** no e2e (abaixo). Se falhar no deploy, o código novo não sobe e o que já rodou fica, inofensivo para o código de antes.

**Nada fica gravado nela antes de fevereiro de 2027:** o 1º mês que o Conselho Fiscal pode fechar é janeiro de 2027, e o acerto só
nasce quando um mês fechado é reaberto e fecha de novo.

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai a #159 inteira: a correção no mês
reaberto volta a ser recusada, e o novo fechamento volta a copiar os números do repasse. O banco **fica como está** (a 218 só
acrescenta; o código de antes não lê a `FinMesesAcertos`).

- **Sem acerto gravado** (até um mês reaberto fechar de novo): nada mais a fazer.
- **Com acerto gravado:** o código de antes mostra a linha `ACERTO` no livro do centro só com a descrição e a soma dela no saldo do
  centro, mas não mostra o acerto no saldo da congregação nem a marca no relatório. Combinar com o Conselho Fiscal **não reabrir mês**
  até a nova ida; nada se perde, e tudo volta a aparecer com ela.
- **Se outro PR tiver mesclado depois** (as telas também refazem `app/svelte/`), o revert pede a resolução à mão desses arquivos:
  refazer o `npm run build` do `front/` e conferir com `npm run conferir`.

### B. A volta do banco (só se a própria 218 deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda a 218 de novo.
2. **O script `VOLTA-218`, no cabeçalho da migração**, uma vez, num lote só: tira a coluna, os `CHECK`s, o índice e a tabela, e
   devolve o `CHECK` dos tipos de antes. Ele **para sem mexer em nada** (erro 50218) se já houver acerto gravado. Rodado de verdade no
   e2e: desfaz sem acerto (e a 218 roda de novo depois) e para com acerto, sem mudar nada.
3. **Com acerto gravado, o caminho seguro é ficar com a 218** (a volta A).
4. **O banco inteiro de volta** (o último recurso): a cópia `app-db-prod-antes-159` no lugar do banco da produção (`az sql db rename`
   do banco de agora para outro nome e da cópia para `app-db-prod`). Perde-se **tudo** o que entrou depois da cópia, em todos os
   módulos: só nas primeiras horas, e lançando de novo o que veio depois.

## Os testes rodados

Na ponta do ramo, em 16/12/2026. O e2e rodou no LocalDB próprio do Financeiro (`E2E_INSTANCIA=fin`, base `cenario-200`, com a 207
a 217 por cima), com o relógio fixo em 2027 (`relogio.js`, a #152). Cada teste novo foi visto falhando antes do código.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 275 suítes, **9.041/9.041** |
| `front`: `npm run check` e `npm run conferir` | 243 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| e2e-159 (`tools/e2e-localdb/e2e-159-financeiro-reabrir.js`): a 218 três vezes e a volta; antes da reabertura, ninguém corrige; com janeiro reaberto, só a Geral (a congregação, a área, sem sessão e sem a permissão recusados; a folha de outra congregação é o mesmo 404 da que não existe; o lixo na folha e no motivo nunca dá 200 nem 500); o recibo igual; o novo fechamento (o retrato, a linha do acerto, os 3 movimentos, a auditoria); a corrida da correção com o voto que fecha; a 2ª reabertura (diferença zero); quem lê o mês refeito pelas rotas (o relatório, o extrato, os 3 números, o livro do Tesouro Geral, o pacote do contador); a volta com acerto para | **74/74** |
| O mesmo e2e com o servidor da `main` | o núcleo (a correção e o novo fechamento): **41/56, 15 falhas**; só os leitores da `main` (`finRelatorioMesDb`, `finSaldos`, `finSaldosDb`, `finCentros`, `finContador`, `finContadorDb`): **60/74, 14 falhas** |
| Os 6 roteiros antigos que leem o que a #159 mudou (o I3 do portão: cada um aplicava só as migrações da parte dele e parava no erro SQL 208, `FinMesesAcertos`; agora aplicam até a 218, como o deploy), base `cenario-200` | e2e-204 **182/182**, e2e-207 **75/75**, e2e-209 **122/122**, e2e-213-financeiro-tesouro **81/81**, e2e-218 **27/27**, e2e-219 **42/42** (os mesmos números da `main`); antes da correção, o e2e-219 parava: `Invalid object name 'FinMesesAcertos'` |
| As provas das telas no Edge sem janela (`--disable-gpu`), uma a uma, com os casos novos (notebook 1280 px e celular 390 px; o extrato a 360, 390 e 412 px) | `SO=relatorio` **103/103**, `SO=lancamentos` **153/153**, `SO=saldos` **150/150**, `SO=contador` **108/108** |
| As mesmas com o `app/svelte` da `main` | `relatorio` 96/103, `lancamentos` 152/153, `saldos` 148/150, `contador` 104/108 |
| As 25 provas juntas | **2.510/2.510** |

Uma vez, `SO=contador` deu 107/108 ("área notebook: sem rolagem para o lado", num caso que este ramo não muda); a 2ª rodada deu
108/108.

**Os pares aprovado × construído:** não há desenho novo para esta tarefa (o plano aprovado: a linha e a marca no padrão das telas
de hoje). As provas acima conferem o texto, a cor de atenção da marca, o destaque da linha de acerto e que nada fica cortado no
celular.

## Para o registro (Definição de Pronto)

- **O manual:** `docs/manual/financeiro/` (fechamento do mês, lançar dízimos e ofertas, relatório do mês, saldos das congregações,
  situação do tesouro e para o contador).
- **A linha do `CHANGELOG.md`:**

  > **Reabrir um mês fechado (#159):** com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha errada, com o
  > motivo. No novo fechamento, o relatório da congregação e o pacote do contador saem refeitos, com a marca da reabertura. A
  > diferença da parte da Geral volta ao saldo da congregação numa linha de acerto e sai dos 3 centros, na proporção do rateio. O
  > recibo já dado não muda.

- **O tempo:** estimado 6 h (o plano); real **~1,2 h** (das 10h25 às 11h35 de 16/12/2026, pelo diário e pelos commits; o plano, das 09h26, é à parte).
- **O escopo:** o do plano, sem mudança.
