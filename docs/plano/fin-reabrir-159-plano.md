# Reabrir um mês fechado: o relatório refeito e o acerto (#159), o PLANO

Ramo `fin-reabrir-159` → `main`. Issue #159 (must, marco "Financeiro, 2ª leva"). Plano de 16/12/2026, **sem código**: é regra de
dinheiro, e o responsável aprova o plano antes da construção. As regras são as da linha de 15/12/2026 do `docs/gestao/MUDANCAS.md`.

## O que já existe

- O Conselho Fiscal já **reabre** o último mês fechado: a maioria (2 de 3) e a autorização do Ministério, com a data. Depois, fecha de
  novo pelo voto, numa rodada nova (`api/shared/finFechamentoMes.js` e `finFechamentoMesDb.js`).
- O que falta: no mês reaberto, **nada se corrige**. A folha que já foi num repasse aceito é recusada ("já foi num repasse à Tesouraria
  Geral"), e o novo fechamento copia os mesmos números do repasse. O relatório sairia igual. A conta do acerto já está escrita
  (`acertosDaReabertura`), mas ninguém a usa.

## O que muda para quem usa (um exemplo)

A congregação Vila Nova (Fictícia) lançou em janeiro de 2027 a folha 70.045 com **R$ 200,00** de dízimo, mas o dinheiro era
**R$ 100,00**: o mesmo valor foi somado duas vezes. O relatório de janeiro fechou com R$ 5.000,00 arrecadados, e a parte da Geral (60%)
foi R$ 3.000,00.

1. **10/02/2027:** o Conselho Fiscal fecha janeiro (como hoje).
2. **15/02:** o erro aparece. O Conselho pede a reabertura, 2 votam por ela e registram a data da reunião do Ministério. Janeiro reabre
   (como hoje).
3. **16/02:** a **Tesouraria Geral** abre os lançamentos de janeiro de Vila Nova, toca na folha 70.045 e corrige para R$ 100,00, com o
   motivo. É a mesma tela de corrigir que já existe, e a trilha guarda o antes, o depois, o motivo e quem corrigiu. **O recibo do repasse
   não muda.** A tesouraria da congregação, a área e quem só vê não corrigem.
4. **20/02:** o Conselho fecha janeiro de novo (2 votos). Nesse momento, sozinho:
   - o **relatório de janeiro de Vila Nova** passa a dizer R$ 4.900,00 arrecadados e R$ 2.940,00 de parte da Geral, com a marca
     **"Refeito em 20/02/2027, depois da reabertura"**;
   - no **saldo de Vila Nova na Geral** entra a linha **"Acerto da reabertura de janeiro: + R$ 60,00"**, no dia 20/02. É a parte da Geral
     que foi tirada a mais e volta para a congregação;
   - os **3 centros da Geral** devolvem os R$ 60,00 na proporção do rateio, no mesmo dia: Presidente − R$ 16,20, Tesouro Geral
     − R$ 36,00 e Convenção − R$ 7,80 (o fundo, R$ 6,00, mais o dízimo do pastor, R$ 1,80);
   - o **pacote do contador** mostra janeiro com a marca "Refeito em 20/02/2027, depois da reabertura" e as linhas do acerto no dia
     20/02.

Se a correção fosse para mais (a folha valia mais), tudo vai no sentido contrário: a linha de acerto tira do saldo da congregação, e os
3 centros recebem.

## Onde mexe

**Banco: a migração `sql/migrations/218_financeiro_reabertura_acerto.sql`** (a faixa 200 é do Financeiro; a última é a 217). Ela é
idempotente (`IF NOT EXISTS`) e não muda nenhum dado:

- uma **tabela nova, `FinMesesAcertos`**, com uma linha por relatório que mudou na reabertura: o fechamento novo, a congregação, o mês,
  os dízimos e as ofertas refeitos, a parte da Geral antes e depois, a diferença e o dia. Leva uma chave única (o fechamento, a
  congregação e o mês), o índice pela congregação e um `CHECK` de que a diferença é o depois menos o antes;
- nos **movimentos dos centros**, um **tipo novo, `ACERTO`**, ligado à linha do acerto (a coluna `AcertoId`, com índice). O tipo
  `RATEIO` não serve: o banco exige que ele seja positivo e ligado a um repasse (migração 213);
- a **volta** (`VOLTA-218`, no comentário do alto, como a 215): desfaz enquanto não houver acerto gravado. Com um acerto já gravado,
  ela para sem mexer em nada.

**Servidor (`api/shared/`):**

| Arquivo | O que muda |
| --- | --- |
| `finFechamentoMes.js` | A regra pura: quem corrige a folha de um repasse aceito (só a Geral, só com o relatório num mês reaberto); o retrato refeito pela soma das folhas; o acerto também compara os dízimos e as ofertas; a divisão do acerto nos 3 centros (a mesma conta do rateio, `finRateio.dividir`) |
| `finLancamentosDb.js` | O `corrigir` deixa passar a folha do repasse nesse caso, com a trava do fechamento (para não cruzar com o voto que fecha); a planilha diz à tela quais folhas se corrigem |
| `finFechamentoMesDb.js` | O voto que fecha uma rodada nova, depois de uma reabertura: o retrato pelas folhas, os acertos e os movimentos `ACERTO`, na mesma transação do fechamento |
| `finRelatorioMesDb.js` | O relatório e a lista leem o retrato refeito e devolvem o "refeito em" |
| `finSaldos.js` e `finSaldosDb.js` | A linha de acerto no extrato e nos 3 números |
| `finCentros.js`, `finTesouro.js` | A linha do acerto no livro do centro; ela não se corrige pelo livro (como a do rateio) |
| `finContador.js` e `finContadorDb.js` | O acerto no diário, no razão e no balancete; a marca no mês refeito |

**Telas (`front/src/financeiro/`):** o "Corrigir" na folha do mês reaberto, só para a Geral (`telas/lancamentos/FolhaLancada.svelte`); a
marca "Refeito em..." no Relatório do sistema (`RelatorioSistema.svelte`) e no Contador; a linha de acerto no extrato dos Saldos e no
livro dos centros; os tipos (`tipos.ts`). Não há desenho novo: são uma linha e uma marca no padrão que as telas já têm, como diz a
decisão de 15/12. Também no celular, pela regra de 11/12. Depois disso, o `npm run build` refaz o `app/svelte`.

## Casos de borda, resolvidos pelo simples (a regra dele de 26/11: o que não acontece antes do lançamento não vira pergunta)

1. **A nota do repasse não volta à conferência.** O Conselho confere no voto do novo fechamento (2 de 3) e vê a trilha da folha.
2. **Só se corrige a folha de um relatório que entrou no mês reaberto.** O relatório atrasado (que foi com o mês seguinte) segue o mês
   em que entrou.
3. **A correção que não muda a parte da Geral** (por exemplo, troca dízimo por oferta) refaz o relatório com a marca, mas não faz linha
   de acerto (R$ 0,00 não faz linha, como hoje).
4. **O mesmo mês reaberto duas vezes:** o acerto compara com o último fechamento e nunca acerta duas vezes a mesma diferença.
5. **O centro pode ficar negativo** com o acerto, e isso não segura o fechamento.
6. **O repasse ainda não rateado:** o rateio continua pelo valor do recibo, e o acerto corrige a diferença. A soma fica certa.
7. **A folha ligada a um Pix:** como hoje, desliga o Pix (com o motivo) antes de corrigir.
8. **O Pix e a espécie da folha corrigida** aparecem no saldo como em qualquer correção de hoje: o Pix na linha do dia em que foi
   lançado, a espécie em "com a congregação". Só a parte da Geral vem numa linha de acerto.
9. **O "Pedir correção" da tesouraria local** (r28) continua fora: não foi construído.

## Os testes

- **jest (`api/`):** a regra pura (quem corrige; o retrato refeito; o acerto para menos, para mais e zero; a divisão nos 3 centros, com
  o centavo do arredondamento no Tesouro); a linha do extrato; o diário e o balancete do contador; os textos das telas (o "Refeito em").
  Cada teste é visto falhando antes do código.
- **O e2e `tools/e2e-localdb/e2e-159-financeiro-reabrir.js`**, no LocalDB do Financeiro (base `cenario-200`), com o **relógio fixo em
  fevereiro de 2027** (`relogio.js`, da #152). Ele faz o exemplo acima inteiro, com os números conferidos no banco: fecha janeiro em
  10/02, reabre em 15/02, corrige em 16/02, fecha de novo em 20/02, e o recibo continua igual. Também:
  - a **migração 218** três vezes e a volta;
  - a **segurança**: a congregação, a área e quem só vê não corrigem, com a mesma resposta para a folha que existe e a que não existe;
    o mês fechado e não reaberto recusa, e depois do novo fechamento recusa de novo; o lixo e o texto de ataque no motivo nunca dão 200
    nem 500;
  - a **corrida** da correção com o voto que fecha: uma só vence, e nada fica fora do retrato.

  O e2e é visto falhando na `main` de hoje.
- **As provas das telas** (`tools/front-financeiro`): `lancamentos` (o "Corrigir" só da Geral no mês reaberto), `relatorio` e
  `contador` (a marca), `saldos` (a linha de acerto), a 360, 390, 412 e 1280 px. Depois, as 25 provas juntas e o jest inteiro.

## Produção e volta

- **Só por pull request**, depois do portão do revisor e do OK do responsável.
- **Cópia do banco antes**, porque há migração.
- **Plano de volta:**
  1. `git revert -m 1` da mescla;
  2. a `VOLTA-218` enquanto não houver acerto. Em produção nenhum mês fecha antes de fevereiro de 2027, então nada fica gravado até lá.

## Estimativa

A issue diz **4 h**. Com o que a decisão de 15/12 acrescentou (corrigir a folha no mês reaberto e o acerto nos 3 centros), o plano dá
**~6 h**:

| Parte | Tempo |
| --- | --- |
| O servidor e a regra pura | 2 h |
| A migração | 0,5 h |
| As telas | 1 h |
| O e2e e as provas | 2 h |
| O doc do PR, o manual e o CHANGELOG | 0,5 h |

As 2 h a mais vão para o `MUDANCAS.md` se ele aprovar o plano.

## A linha do CHANGELOG (rascunho)

> **Reabrir um mês fechado:** com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha errada, com o motivo. No novo
> fechamento, o relatório da congregação e o pacote do contador saem refeitos, com a marca da reabertura. A diferença da parte da Geral
> volta ao saldo da congregação numa linha de acerto e sai dos 3 centros, na proporção do rateio. O recibo já dado não muda.
