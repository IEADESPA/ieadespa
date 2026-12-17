# Reabrir um mês fechado (#159): a ida à produção (o corpo do pull request)

Preparado em 16/12/2026 pelo construtor. Este texto é o corpo do pull request que leva o ramo `fin-reabrir-159` à `main`. A
construção seguiu o plano aprovado ([fin-reabrir-159-plano.md](fin-reabrir-159-plano.md), `a5b026bc`) e a decisão dele de
16/12/2026: **basta o voto do Conselho no novo fechamento** (a folha corrigida não volta à conferência); o Pix corrigido muda no
dia em que foi lançado, como já é hoje.

## O que vai à produção

Fecha #159. O ramo saiu da `main` de 16/12 (`a555037b`, com o PR #171 do Financeiro no celular; a mescla é o `47db2b6f`). Depois
dela, a `main` foi trazida para o ramo mais três vezes: em 16/12, com o PR #178 (a #168, `6ef49f2d`, abaixo) e com a linha do
`MUDANCAS.md` (`a77f66db`); em **17/12/2026**, com o PR #177 (a Estrutura), o #179 (as rotas) e o #180 (o site), na mescla
**`737f4be1`** (a `main` em `2ad692d3`), e depois com o PR #184 (só os roteiros do e2e, `5bbdf4ac`) e com documentos de gestão
(`ca14a8b6`, `e35b7de8` e `b9f357cc`, a `main` em `d9167201`). Na `737f4be1`, os conflitos foram só nos arquivos gerados do `app/svelte` (`carimbo.json`,
`financeiro.js` e `telas.css`, refeitos com o `npm run build` do `front/` mesclado: saem iguais aos da `main`, fora as mudanças desta
tarefa, e o `npm run conferir` confere) e na base do teste de telas (refeita, no item 5 de "Antes de mesclar"). Nenhum arquivo do
Financeiro mudou na `main`.

**Para quem usa** (o exemplo do manual, `docs/manual/financeiro/fechamento-do-mes.md`): Vila Nova (Fictícia) lançou a folha 70.054
com R$ 200,00, mas o dízimo era R$ 100,00. O Conselho Fiscal reabre janeiro (como hoje: a maioria e a autorização do Ministério).

1. **Só a Tesouraria Geral corrige** a folha de um repasse aceito, e só com o mês reaberto: a planilha de Lançamentos mostra
   **Corrigir** nas folhas desse mês só para ela. A congregação, a área e quem só vê (mesmo na Geral, com o `financeiro_ver`) continuam
   só vendo. O recibo do repasse não muda. A folha de um repasse só mandado, ainda sem o aceite, não se corrige: a mensagem manda
   conferir no aceite.
2. **No novo fechamento** (2 votos do Conselho): o painel do voto mostra a quem vota as **folhas corrigidas** no mês reaberto (a
   congregação, o valor antes e depois, quem corrigiu, o motivo e a data), e **quem corrigiu uma folha daquele mês não vota** esse novo
   fechamento ("Você corrigiu folha de janeiro na reabertura: o novo fechamento é votado pelos outros conselheiros."). Com os 2 votos,
   sozinho, na mesma transação do voto:
   - o **relatório** de Vila Nova é refeito pelas folhas (R$ 4.900,00 arrecadados; parte da Geral R$ 2.940,00), com a marca
     **"Refeito em 12/03/2027, depois da reabertura"** (na tela, no papel baixado e na lista: "fechou em 01/02 · refeito em 12/03");
     a **folha do mural**, a **conferência pública pelo QR** e os **gráficos** leem o mês refeito, com a mesma marca no mural e no QR;
   - no **saldo de Vila Nova na Geral** entra a linha **"Acerto da reabertura de janeiro"**, + R$ 60,00, no dia do voto; os 3 números
     da Igreja passam R$ 60,00 da Geral para as congregações, sem mudar o total da conta. Se a espécie "com a congregação" ficar
     negativa (o recibo foi dado pelo valor errado), a tela mostra **"falta acertar R$ …"** em vermelho e o próximo repasse não trava;
   - os **3 centros da Geral** devolvem os R$ 60,00 na proporção do rateio: Presidente − R$ 16,20, Tesouro Geral − R$ 36,00 e
     Convenção − R$ 7,80, com a linha "Acerto da reabertura de janeiro · Vila Nova", que não se estorna pelo livro;
   - o **pacote do contador** leva a marca (no resumo, na capa e no balancete de janeiro) e, no livro diário, a linha do acerto do
     relatório refeito (− R$ 100,00 de dízimo), que entra no resultado do período. O pacote já mandado que muda ganha o aviso
     **"Janeiro mudou depois do envio (refeito em 12/03/2027): mande o pacote de novo."**
3. Depois do novo fechamento, a folha **não se corrige mais** (só com outra reabertura). O mesmo mês reaberto de novo compara com o
   último fechamento: nunca acerta duas vezes a mesma diferença; a correção que não muda a parte da Geral (dízimo por oferta) refaz
   o relatório com a marca e não faz linha nem movimento.

**O código** (o detalhe por arquivo está no plano, "Onde mexe"): a regra pura em `finFechamentoMes.js` e `finRateio.js`; a correção
no mês reaberto em `finLancamentosDb.js` (com a trava do fechamento, para não cruzar com o voto que fecha) e
`FinLancamentos/index.js`; o novo fechamento em `finFechamentoMesDb.js`; quem lê o mês refeito em `finRelatorioMesDb.js`,
`finSaldos.js`, `finSaldosDb.js`, `finCentros.js`, `finTesouro.js`, `finContador.js`, `finContadorDb.js` e (do portão) `finMural.js`,
`finMuralDb.js` e `finGraficosDb.js`; o mandar que não trava na espécie negativa em `finRepasses.js`; as telas de Lançamentos,
Fechamento do mês, Relatório do mês, Mural, Saldo e Para o contador (`front/src/financeiro/`), com o `app/svelte` refeito (o carimbo
confere), e a conferência pública pelo QR (`app/conferir-financeiro.js`, uma linha). **Sem desenho
novo** (o plano: "uma linha e uma marca no padrão que as telas já têm"); no celular também. **Sem service worker novo** (as telas vêm
pela rede primeiro) e sem mexer nas peças comuns (`front/src/comum/`).

## Antes de mesclar (as condições)

1. O portão do revisor aprova o ramo (o relatório na bancada privada). O 1º portão (16/12/2026) não bloqueou; os 3 achados importantes e
   os 8 menores estão corrigidos neste ramo, um por commit (o I3, o I1, o I2, o M1, o M7, o M8, o M6, o M4 e o M5), e os menores que
   ficam só anotados estão em "O que fica como está", abaixo. A reconferência (16/12/2026) deu 10 de 11 resolvidos e achou o resto do
   I1 e 4 menores: o resto do I1, o N1 e o N2 estão corrigidos, um por commit; o N3 é o tempo na issue; o N4 virou a issue #181.
2. O OK dele.
3. **Para ele conferir: as 2 decisões que a coordenação tomou no portão** (16/12/2026, pela regra dele de não perguntar caso de borda;
   a linha está no `docs/gestao/MUDANCAS.md`, e ele pode mudá-las aqui):
   - **o Conselho vê a correção antes de votar:** o painel do voto do novo fechamento lista as folhas corrigidas no mês reaberto (a
     congregação, o valor antes e depois, quem corrigiu, o motivo e a data; de quem deu o dízimo, nem a ficha nem o nome, só "o nome
     de quem deu" quando ele mudou: o N1 da reconferência, LGPD), e quem corrigiu uma folha daquele mês não vota o novo
     fechamento dele (a recusa com a frase acima). A trilha completa da folha (`lancamentos/historico`) continua só para quem lança;
     o conselheiro vê a correção pela lista do painel;
   - **o voto dado antes da correção não vale** (a reconferência, 16/12/2026): quando a Geral corrige uma folha no mês reaberto, os
     votos já dados no novo fechamento daquele mês são **zerados**, na mesma transação da correção e com a trilha na auditoria
     (`FIN_MES_VOTOS_ZERADOS`), e todos votam de novo, vendo a correção; quem corrigiu continua sem votar. Quem corrige vê o aviso
     ("O voto já dado no novo fechamento de janeiro foi zerado: o Conselho Fiscal vota de novo, vendo a correção.");
   - **o mural lê o mês refeito:** a folha do mural, a conferência pública pelo QR e os gráficos usam os números do relatório refeito,
     com a marca "Refeito em…" no mural e no QR, como o relatório. Estes três estavam fora do "onde mexe" do plano.
4. Ninguém no meio de um deploy (`gh run list`), e **a cópia do banco tirada** (abaixo).
5. **A base do teste de telas** (`tools/csp-e2e/base/commit.txt`) já aponta para o app deste ramo, pela regra do PR #175: desde
   17/12/2026, a mescla **`737f4be1`** (o app da `main` com a Estrutura mais o desta tarefa), no commit `5c712da8`; antes foi a
   `5d6cce57` (16/12). Se outra mudança de tela chegar à `main` antes desta mesclagem, trazer a `main` para o ramo e refazer os
   passos 1 a 5 do `tools/csp-e2e/README.md`.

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
de 230 (a `main` de 17/12, já com as 14 da Estrutura, da 400 à 435) a **231 arquivos `.sql`** (é o número que o log do deploy mostra).
Nenhum outro arquivo de `sql/` muda.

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
  centro, mas não mostra o acerto no saldo da congregação nem a marca no relatório, e o mural, o QR e os gráficos voltam aos números
  do repasse. Combinar com o Conselho Fiscal **não reabrir mês**
  até a nova ida; nada se perde, e tudo volta a aparecer com ela.
- **Se outro PR tiver mesclado depois** (as telas também refazem `app/svelte/`), o revert pede a resolução à mão desses arquivos:
  refazer o `npm run build` do `front/` e conferir com `npm run conferir`.

### B. A volta do banco (só se a própria 218 deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda a 218 de novo.
2. **O script `VOLTA-218`, no cabeçalho da migração**, uma vez, num lote só: tira a coluna, os `CHECK`s, o índice e a tabela, e
   devolve o `CHECK` dos tipos de antes. Ele **para sem mexer em nada** (erro 50218) se já houver acerto gravado. Rodado de verdade no
   e2e: desfaz sem acerto (e a 218 roda de novo depois) e para com acerto, sem mudar nada.
3. **A ordem com a 215:** se for preciso voltar também o fechamento do mês (a 215, da 2ª leva), a `VOLTA-218` vem **antes** da
   `VOLTA-215`. Com a 218 no banco, a `VOLTA-215` para sem mexer em nada, com o erro 3726 (a `FinMesesAcertos` aponta para a
   `FinMesesFechamento`); o portão viu isso rodando o e2e-217 com a 218 antes. A ordem está também no cabeçalho da 218.
4. **Com acerto gravado, o caminho seguro é ficar com a 218** (a volta A).
5. **O banco inteiro de volta** (o último recurso): a cópia `app-db-prod-antes-159` no lugar do banco da produção (`az sql db rename`
   do banco de agora para outro nome e da cópia para `app-db-prod`). Perde-se **tudo** o que entrou depois da cópia, em todos os
   módulos: só nas primeiras horas, e lançando de novo o que veio depois.

## O que fica como está (anotado no portão)

- **O pacote do contador só de janeiro** (o M4 do portão, item b): se janeiro for refeito em 12/03, o livro diário do pacote "até
  janeiro" traz a linha do acerto de 12/03, mas os 3 movimentos dos centros da Geral só aparecem no pacote que chega a março, como o
  rateio de hoje (o manual `para-o-contador.md` explica).
- **Dezembro reaberto no ano seguinte** (o M4, item c): dezembro de 2027 reaberto e fechado de novo em fevereiro de 2028 muda o resultado
  de 2027 depois de entregue (o pacote de 2027 ganha o aviso para mandar de novo), e os 3 movimentos dos centros caem em 2028, no dia
  do voto. Combinar com o contador quando acontecer.
- **A mescla com a #168 (feita):** o `tools/e2e-localdb/e2e-214-financeiro-mural.js` mudou também no PR #178 (a #168, o relógio do
  mural no último dia do cargo), que entrou na `main` em 16/12 (`c5af0050`). A `main` foi mesclada neste ramo (`6ef49f2d`), e as duas
  mudanças do roteiro juntaram sem conflito: o relógio da #168 e, desta, as migrações até a 218 com o `refeito: null` esperado. O
  e2e-214 depois da mescla: **61/61** (as 57 de antes e as 4 da #168).
- **O e2e-216 (Minhas contribuições) era um falso verde** (o N4 da reconferência, a issue #181): ele parava no erro SQL 208
  (`FinMesesFechamento`) e mesmo assim imprimia "6/6 ok" e saía com 0, igual na `main`, desde a 2ª leva (#135). A #181 o corrigiu na
  `main` (o PR #184, `6a74804b`, de 17/12/2026: ele aplica a 213 a 215 e sai com erro quando para no meio), e a `main` foi trazida para
  este ramo (`5bbdf4ac`): aqui ele roda inteiro, **33/33** (abaixo).

## Os testes rodados

### Depois da mescla da `main` de 17/12/2026

Na ponta `5bbdf4ac` (as mesclas `737f4be1` e `5bbdf4ac`, acima), em 17/12/2026. Nenhum arquivo do Financeiro mudou na `main`; o
que mudou no ramo foram os arquivos gerados do `app/svelte` (refeitos com o build) e os roteiros do e2e trazidos da `main`.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 319 suítes, **9.656/9.656** |
| `front`: `npm run check` e `npm run conferir` | 323 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte (o carimbo `0905d939`) |
| Todas as provas das telas do Financeiro juntas (`tools/front-financeiro/navegador.js`, sem `SO`), no Edge sem janela (`--disable-gpu`) | **2.593/2.593** |
| Os 22 roteiros do Financeiro, um a um, com a base restaurada (LocalDB do Financeiro, base `cenario-200`), de novo depois do PR #184, que mudou o relógio do e2e (`shim-mssql.js`: o `DEFAULT` criado com o relógio desviado) | e2e-159 **119/119**, e2e-155 **95/95**, e2e-200 **161/161**, e2e-200j **17/17**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **182/182**, e2e-206 **129/129**, e2e-207 **75/75**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-212 **156/156**, e2e-213-financeiro-rateio **98/98**, e2e-213-financeiro-tesouro **81/81**, e2e-214 **61/61**, e2e-215 **62/62**, e2e-216 **33/33** (a correção da #181), e2e-217 **107/107**, e2e-218 **27/27**, e2e-219 **42/42**, e2e-303b **93/93**; todos com a saída 0 |
| e2e-181 (o relógio no banco), trazido pelo PR #184 | **4/4** |
| O teste de telas do CI (`Sistema - testes de tela (vD.1)`, modo rápido), refeita a base pelos passos 1 a 5 do `tools/csp-e2e/README.md` | contra a base da `main` (`a4f5c31d`), na ponta `737f4be1` (a execução 196, `50082755807`): no notebook, **1.095 iguais, 0 divergências**; no celular, **164 iguais, 0 divergências**; 0 violação de CSP e nada "só na versão nova", como na 193 (a #159 não muda o que o teste percorre). A base passou a `737f4be1` (o commit `5c712da8`); com ela, a conferência (a execução 198, `50099757323`, na ponta `5c712da8`): no notebook, **1.095 iguais, 0 divergências**; no celular, **164 iguais, 0 divergências**; 0 violação de CSP, código 0. Nas duas, as falhas do equipamento de sempre (`geral:559` e `membro:180`; no celular, `membro:201`: tempo esgotado no navegador), também na base |

### Na entrega e no portão (16/12/2026)

Na ponta do ramo, em 16/12/2026, depois das correções da reconferência e da mescla da `main` (`6ef49f2d`). O e2e rodou no LocalDB
próprio do Financeiro (`E2E_INSTANCIA=fin`, base `cenario-200`; cada roteiro aplica as migrações até a 218, como o deploy), com o relógio
fixo em 2027 (`relogio.js`, a #152). Cada teste novo foi visto falhando antes do código (os números de antes e depois de cada achado
estão no commit dele).

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 275 suítes, **9.049/9.049** |
| `front`: `npm run check` e `npm run conferir` | 243 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| e2e-159 (`tools/e2e-localdb/e2e-159-financeiro-reabrir.js`): a 218 três vezes e a volta; antes da reabertura, ninguém corrige; com janeiro reaberto, só a Geral (a congregação, a área, quem só vê, sem sessão e sem a permissão recusados; a folha de outra congregação é o mesmo 404 da que não existe; o lixo na folha e no motivo nunca dá 200 nem 500; a folha de um repasse só mandado manda conferir no aceite); o recibo igual; o painel do voto com as folhas corrigidas, sem quem deu o dízimo; a correção zera os votos já dados, com a trilha (nas duas ordens: um vota, a Geral corrige, outro vota; e quem votou e depois corrige), e quem corrigiu não vota; o novo fechamento (o retrato, a linha do acerto, os 3 movimentos, a auditoria); a espécie negativa que não trava o próximo repasse; a 2ª reabertura (diferença zero); quem lê o mês refeito pelas rotas (o relatório, o extrato, os 3 números, o livro do Tesouro Geral, o pacote do contador com o aviso de mandar de novo, também no mesmo dia do envio, o mural, a conferência pelo QR e os gráficos); a corrida de verdade do voto que fecha com a correção (4 rodadas, as duas ordens, sem e com o `READ_COMMITTED_SNAPSHOT`; a correção que vem antes zera o voto dado); a volta com acerto para | **119/119** |
| O e2e-159 da 1ª entrega (74 verificações) com o servidor da `main` | o núcleo (a correção e o novo fechamento): **41/56, 15 falhas**; só os leitores da `main` (`finRelatorioMesDb`, `finSaldos`, `finSaldosDb`, `finCentros`, `finContador`, `finContadorDb`): **60/74, 14 falhas** |
| Os checks novos da reconferência, antes do código | o e2e-159 com eles: **106/119** (o resto do I1 e a corrida caem; o N1 e o N2 também) |
| Os outros roteiros do Financeiro, um a um, com a base restaurada (o e2e-155 também na `cenario-200`: a base dele, a `cenario-200m`, não está no LocalDB do Financeiro) | e2e-155 **95/95**, e2e-200 **161/161**, e2e-200j **17/17**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **182/182**, e2e-206 **129/129**, e2e-207 **75/75**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-212 **156/156**, e2e-213-financeiro-rateio **98/98**, e2e-213-financeiro-tesouro **81/81**, e2e-214 **61/61** (depois da mescla com a #168), e2e-215 **62/62**, e2e-217 **107/107**, e2e-218 **27/27**, e2e-219 **42/42**, e2e-303b **93/93**. O e2e-216 ficou fora: era um falso verde, da `main` também (a issue #181; ele passou em 17/12, acima) |
| Os roteiros antigos que leem o que a #159 mudou (o I3 do portão): cada um aplicava só as migrações da parte dele e parava no erro SQL 208 (`FinMesesAcertos`, `FinMesesFechamento`); agora aplicam até a 218 | os 10: e2e-200j, 204, 207, 207b, 209, 212, 213-financeiro-tesouro, 218, 219 e 303b, com os mesmos números da `main` (acima) |
| As provas das telas no Edge sem janela (`--disable-gpu`) | na reconferência: `SO=fechamento` **149/149** (147/149 antes do build), `SO=contador` **110/110**, `SO=sover` **220/220** (o da #168, depois da mescla); no portão: `SO=relatorio` **103/103**, `SO=lancamentos` **153/153**, `SO=saldos` **151/151**, `SO=mural` **111/111**, `SO=conferir` **56/56** |
| As mesmas com o `app/svelte` da `main` (na 1ª entrega) ou antes do código de cada achado (no portão) | `relatorio` 96/103, `lancamentos` 152/153, `saldos` 148/150 e, no portão, 150/151, `contador` 104/108 e, no portão, 108/110, `fechamento` 143/147, `mural` 110/111, `conferir` 55/56 |
| As 25 provas juntas (no portão, antes da reconferência) | **2.543/2.543** |
| O teste de telas do CI (`Sistema - testes de tela (vD.1)`, modo rápido: 1.097 das 5.394 ações), com a base trocada neste PR (a regra do PR #175) | contra a base antiga (`a555037b`), na ponta `a77f66db` (a execução 192): na 1ª tentativa, 1.094 iguais e 1 divergência, a `geral:16` (o cartão "Finanças" ainda em "Abrindo Finanças…" na versão nova, sem erro de script nem pedido falho: a espera do teste não conta o `import()` do módulo, uma corrida, não a #159); repetida, **1.095 iguais, 0 divergências**, 0 violação de CSP. A base passou a `5d6cce57`, o último commit do ramo em `app/` (o commit `3ba8c5cd`); com ela, a execução 193: **1.095 iguais, 0 divergências**, 0 violação de CSP, código 0. Nas três, as mesmas 2 falhas do equipamento (`geral:590` e `membro:180`, tempo esgotado no navegador), também na base |

Na 1ª entrega, uma vez, `SO=contador` deu 107/108 ("área notebook: sem rolagem para o lado", num caso que este ramo não muda); a 2ª
rodada deu 108/108.

**Os pares aprovado × construído:** não há desenho novo para esta tarefa (o plano aprovado: a linha e a marca no padrão das telas
de hoje). As provas acima conferem o texto, a cor de atenção da marca, o destaque da linha de acerto e que nada fica cortado no
celular. Do portão, o cartão "Corrigido na reabertura" no painel do voto (notebook e celular) e a marca "Refeito em…" na folha do mural
foram conferidos também em foto, no padrão dos cartões e das marcas de hoje.

## Para o registro (Definição de Pronto)

- **O manual:** `docs/manual/financeiro/` (fechamento do mês, lançar dízimos e ofertas, relatório do mês, saldos das congregações,
  situação do tesouro, para o contador e, do portão, os gráficos).
- **A linha do `CHANGELOG.md`:**

  > **Reabrir um mês fechado (#159):** com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha errada, com o
  > motivo, e o Conselho vê a correção no painel antes de votar (quem corrigiu não vota, e a correção zera os votos já dados). No
  > novo fechamento, o relatório da congregação, o mural, os gráficos e o pacote do contador saem refeitos, com a marca da
  > reabertura. A diferença da parte da Geral volta ao saldo da congregação numa linha de acerto e sai dos 3 centros, na proporção
  > do rateio. O recibo já dado não muda.

- **O tempo:** estimado 6 h (o plano); real **~1,2 h** na 1ª entrega (das 10h25 às 11h35 de 16/12/2026), **~1,7 h** nas correções
  do portão (das 12h10 às 13h50), **~0,7 h** nas da reconferência (das 14h15 às 14h55) e **~0,2 h** na base do teste de telas
  (a regra do PR #175; o resto foi a máquina do CI, cerca de 3 h em três execuções), **~3,8 h** até 16/12; em 17/12, **~0,8 h** na
  mescla da `main` (as 4 mesclas, as provas de novo, a base do teste de telas e este texto; das 11h59 às 14h40, e o resto foi a espera
  do CI, cerca de 2,5 h em duas execuções), **~4,6 h** ao todo, pelo diário e pelos commits; o plano, das 09h26 de 16/12, é à parte.
- **O escopo:** o do plano e, do portão, a folha do mural, a conferência pelo QR e os gráficos lendo o mês refeito, a lista das folhas
  corrigidas no painel do voto e quem corrigiu não vota (a linha de 16/12/2026 do `docs/gestao/MUDANCAS.md`, já registrada); da
  reconferência, a correção que zera os votos já dados no novo fechamento (a decisão da coordenação de 16/12, para a linha do
  `MUDANCAS.md`).
