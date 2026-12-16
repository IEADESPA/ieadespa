# Financeiro, 2ª leva: a ida à produção (o corpo do pull request)

Preparado em 10/12/2026 pelo corretor do portão de 09/12. Este texto é o corpo do pull request que leva o ramo
`producao-financeiro-2a` à `main`. A ordem dele de 10/12 (`docs/gestao/MUDANCAS.md`): a 2ª leva, já construída, vai à
produção **antes de 01/01/2027** (era 30/01), e o QR do recibo do repasse volta junto.

**A ordem dos PRs:** a 1ª leva (PR #150), o Membros (PR #145, o PR #160, de 11/12, e o PR #162, de 15/12) e o lote da gráfica
(PR #166, de 15/12) já estão na `main`; este ramo já os tem (as mesclas abaixo).

## O que vai à produção

Fecha #125, #126, #127, #128, #129, #134 e #135. Traz também a #152 (o relógio dos roteiros e2e; se o PR próprio dela for mesclado
antes, esta parte não muda nada).

O ramo `producao-financeiro-2a` saiu de `origin/v10-financeiro-2a-metade` (`eaca1b68`, o que o portão de 09/12 revisou) e
recebeu (o `homolog` não entra):

| De onde | Commit | O que traz |
| --- | --- | --- |
| `origin/main` de 10/12 | `a1cc2cfa` (mescla de `11a1cc89`) | a 1ª leva do Financeiro (#150), o Membros e o login novo (#145), as migrações até a 504 |
| `origin/e2e-virada-152` | `53ed6ff2` (mescla de `cdf62ac8`) | #152: o relógio dos roteiros (`tools/e2e-localdb/relogio.js`; os 7 roteiros da 1ª leva andam num dia fixo e não quebram na virada) |
| as correções do portão de 09/12 | `2f081bfe`, `7f0014bd`, `3a32678b`, `eae4ec89`, `12994199`, `4b3f0a80`, `30b61380` | abaixo, em "Depois do portão" |
| a volta do QR do recibo | `659a2f1b` | o `git revert` do `235dd3ff` (abaixo) |
| `origin/main` de 11/12 | `3e673f3d` (mescla de `3ef11dca`; o M1 da reconferência de 11/12) | o Membros de 11/12 (#160: o "só ver" do cadastro, o acesso até uma data, a migração 506, o SW v116). Conflitos: o service worker fica na v117, o `frontCsp.test.js` o deste ramo, o `app/svelte` refeito (carimbo `6baf73646cb2`) |
| o rateio por repasse (o D1-2, decisões dele de 10/12 e 11/12) | `4a1ca56f` (mescla do ramo `wip-d1-2-rateio-por-repasse`: `ed79f38c`, `02d8ceb0`, `b33f0e84`, `69ff416b`, `eab10495`, `45072103`) | abaixo, em "O rateio por repasse" |
| `origin/main` de 15/12 | `c87a8a22` (mescla de `fa2a870c`; a mensagem do commit diz `4a06962c`, mas o pai da `main` é o `fa2a870c`, um commit de documento a mais) | o PR #162 (#157: o fim do acesso no dia de Belém; #156: o completar da fila sem 500) e os documentos de gestão até 15/12; sem migração. O conflito foi só no pacote gerado (`app/svelte/carimbo.json` e `membros.js`), refeito pelo `npm run build` (carimbo `2aa94cb58b82`) |
| a correção do mural (achada pela mescla de 15/12) | `8de2b64a` | `api/shared/finMuralDb.js:40`, a tesouraria da folha do mural: comparava o `AtivoAte` com o dia UTC, e das 21h à meia-noite quem tinha o cargo até hoje sumia do mural. Passa a usar `acessoVigente("l")`, como as outras consultas da #157. Pega pela guarda da #157 (`vigenciaBelem.test.js`), que deu 8.913/8.914 na mescla |
| `origin/main` de 15/12, à tarde | `4f3b263f` (mescla de `83c6347b`) | o PR #166 (#155: o lote da gráfica, a chegada com os números pulados e o Imprimir do recibo); sem migração. Conflitos: o `app/svelte` refeito pelo `npm run build` (carimbo `832681c70e93`); o `tokens.css` com os dois blocos de impressão (o mural e o recibo; os 73 tokens iguais nos dois lados); as provas dos dois lados no `navegador.js`; nos manuais saem os dois itens velhos de "O que ainda não está no sistema" (o QR e o lote, cada lado tinha apagado o seu) e o recibo impresso sai com o QR. A `prova-lotes.js` passa a esperar o QR no recibo impresso. Na mescla: jest 271 suítes, **8.992/8.992**; `check` 243 arquivos, 0/0; `conferir` ok; no Edge, `SO=lotes` **106/106**, `repasses` **76/76**, `saldos` **114/114**, `contador` **94/94**, `fechamento` **127/127**, `sover` **172/172**; e2e na `psc8` (a `cenario-200m` com a 213 a 217 duas vezes): e2e-155 **95/95**, e2e-200 **161/161** |

**Não entram:** nada da Estrutura, nada da #78 (a saída do rol) e as telas do menu sem desenho (a tela inicial com os resumos,
Dizimistas, Conciliação, Planejamento, Patrimônio, Regras etc.), que ficam para depois do lançamento (`MUDANCAS.md`, 10/12). As
despesas, a conta e os bens da congregação (#137) vêm num PR próprio.

As 7 partes da 2ª leva (o manual de cada uma em `docs/manual/financeiro/`):

- **O rateio dos 60% (parte 8, #125):** a Tesouraria Geral escolhe os repasses conferidos (cada um leva os 60% do que trouxe) e vê a
  divisão entre o Presidente (30%), o Tesouro Geral (60%) e a Convenção (10%, com o dízimo do pastor), lançada sozinha no livro de
  cada centro; o erro se corrige com estorno e o motivo. A congregação vê para onde foram os 60% dela no mês de agora; a área
  vê o rateio de hoje.
- **A situação do tesouro e as saídas dos centros da Geral (parte 9, #126):** o que está nos centros do Presidente, do Tesouro Geral e
  da Convenção, o que entrou pelo rateio e o que saiu; a saída se lança com a foto da nota e se corrige com estorno.
- **A folha do mural e a página do QR (parte 10, #127):** a folha do mês fechado (50 nomes por folha, sem valor, com as contas, as
  assinaturas e um QR), pronta para imprimir; a página pública **Conferir papel do Financeiro** (`/conferir-financeiro.html`, a rota
  `ConferirDocumentoFin`) confere a folha do mural e o recibo do repasse, sem entrar no sistema.
- **Os relatórios e o Monte o seu gráfico (parte 12, #128):** cada um monta o seu gráfico, vê como tabela e guarda até 8.
- **Para o contador e a ITG 2002 (parte 13, #129):** o ano numa linha, o escritório de contabilidade, o pacote do ano (o livro
  diário, o razão, os balancetes e o resultado do período, no regime de caixa) e as anotações da ECD, da ECF e das demonstrações.
- **Minhas contribuições (parte 11a, #134):** o "Meus dízimos" do membro vira "Minhas contribuições", mês a mês desde 01/01/2027.
- **O fechamento do mês pelo Conselho Fiscal e o Relatório do mês (parte 11b, #135):** cada nota conferida por 2 dos 3
  conselheiros, o pedido de correção, o voto final por maioria, a reabertura com a autorização do Ministério e o relatório fechado
  de cada congregação.

**A volta do QR do recibo do repasse** (o F2 do portão de 10/12, decisão dele: `docs/gestao/MUDANCAS.md`): o recibo volta a sair com
o QR e a frase "Este papel é verdadeiro?", que abrem a página de conferência da #127. Feito pelo `git revert 235dd3ff`, com o
`app/svelte` refeito.

Fora das tabelas `Fin*`, a 2ª leva muda: a rota nova `MinhasContribuicoes` e a `MeuDizimoDigital`, o menu do Financeiro, a página pública
`app/conferir-financeiro.html` (com o script dela), as peças comuns de `front/src/comum/` e a saída `app/svelte/` (reconstruída; o
carimbo confere). O service worker passa à **v117** (a `main` está na v116, do Membros de 11/12).

## Antes de mesclar (as condições)

1. As respostas dele às perguntas do portão de 09/12 que são decisão dele (o A2 e o D1; o relatório do corretor). Se ele mandar
   segurar algum ponto, este PR espera. O D1-2 está respondido e construído (o rateio por repasse, 10/12; a área com o rateio de
   hoje, 11/12; a congregação sem setas, 11/12); a diferença que sobrou nele, de propósito, está em "O rateio por repasse".
2. O portão antes da produção aprova o ramo final (o relatório na bancada privada). ✔ Aprovado na reconferência de 15/12/2026, na
   ponta `8de2b64a`; depois dela, mudaram este texto e a mescla da `main` da tarde de 15/12 (o PR #166, `4f3b263f`, com as
   provas na tabela do alto). Abaixo, "A reconferência de 15/12/2026".
3. O OK dele.
4. Ninguém no meio de um deploy (`gh run list`), e a cópia do banco tirada (abaixo).

## A cópia do banco antes (passo a passo, na hora do merge)

O merge do PR dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-fin2a
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-fin2a --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-fin2a --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`; levou ~49 minutos em
  09/12/2026, #89).

## As migrações, na ordem

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` em cada deploy, na ordem do
número; cada uma é idempotente. A 2ª leva traz **5 migrações novas, a 213 a 217**, que rodam pela 1ª vez entre a 212 e a 300: o executor
passa de 210 a **215 migrações**. A 096, a 190, a 200 a 212, a 300 a 303, a 500 a 504 e a 506 são **idênticas às da `main`** (nenhum arquivo de
`sql/` da `main` mudou neste ramo; a 506 veio com a mescla de 11/12).

| Migração | O que cria | Toca fora das `Fin*`? |
| --- | --- | --- |
| 213 | `FinRateios`, `FinRateioRepasses`; em `FinMovimentosCentro`, as colunas `RateioRepasseId` e `ParteRateio` (o tipo `RATEIO`) e os índices | só as chaves para `Congregacoes` e `MembroReferencia` |
| 214 | `FinGraficosGuardados` (os gráficos de cada pessoa) | só a chave para `MembroReferencia` |
| 215 | `FinNotas`, `FinNotasVotos`, `FinNotasRespostas`, `FinNotasCorrecoes`, `FinNotasCorrecoesVotos`, `FinMesesFechamento`, `FinMesesFechamentoVotos`, `FinMesesRelatorios`, `FinMesesReaberturas`, `FinMesesReaberturaVotos` | só as chaves para `Congregacoes` e `MembroReferencia` |
| 216 | `FinContadorEscritorio`, `FinContadorEntregas` | só a chave para `MembroReferencia` |
| 217 | em `FinRepasses` (da 207), a coluna `CodigoMural`, o índice único e o CHECK: o código próprio da folha do mural, sorteado no aceite do último repasse do mês (o fechamento que já existia ganha o dele, uma vez) | não |

Nenhuma das 5 grava linha em catálogo (`Funcionalidades`, `NotificacaoRegras`, `Papeis`) nem altera coluna, gatilho ou dado que já
existia fora das `Fin*`. Se uma migração falhar no deploy, o código novo não sobe (as migrações vêm antes da publicação) e o que já
rodou fica, inofensivo para o código de antes; o deploy seguinte completa.

**Todas rodam duas vezes sem erro** (abaixo, "Os testes"): sobre uma base igual à produção de hoje, o executor da `main` e depois o
deste ramo, duas vezes.

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai a 2ª leva **inteira**: as rotas e as
telas das 7 partes, a página pública de conferência e o QR do recibo do repasse (o recibo volta a sair só com o código, como na 1ª
leva). A 1ª leva continua no ar.

O banco **fica como está**: a 213 a 217 só acrescentam, e o código de antes não lê as tabelas e a coluna novas. Enquanto o código de antes roda:

1. **O rateio já feito fica no banco** (as linhas do tipo `RATEIO` em `FinMovimentosCentro`, que a 200 já aceitava): o código de
   antes não tem a tela do tesouro e, como diz o cabeçalho da 213, o r26 volta a tirar a parte da Geral só quando o relatório do
   mês fecha (a linha mensal da 1ª leva) e não conta as saídas do tesouro. Nada se perde; volta a aparecer na nova ida. Não se
   rateia até lá.
2. **O mês fechado pelo Conselho Fiscal deixa de travar** o lançamento da Geral (a trava é da 2ª leva). Combinar com a Tesouraria
   Geral não lançar em mês fechado até a nova ida.
3. **Os papéis do mural já impressos** mostram o QR, que abre uma página que não existe mais (a página é da 2ª leva): o papel
   continua valendo; a conferência volta com a nova ida.
4. **Se outro PR tiver mesclado depois** (o Membros e a Estrutura também reconstroem `app/svelte/` e mexem no menu), o revert pede a
   resolução à mão desses arquivos: refazer o `npm run build` do `front/` e conferir com `npm run conferir`. O service worker sobe de
   versão (a v118 ou a seguinte livre), para os aparelhos trocarem a casca.

### B. A volta do banco (só se uma migração deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda as migrações de novo.
2. **Cada migração tem o seu script de volta, no cabeçalho dela** (`VOLTA-213` a `VOLTA-217`), para rodar uma vez, na ordem inversa
   (217, 216, 215, 214, 213). Cada um **para sem mexer em nada** se a tabela já tiver uso de verdade: a 216 se houver escritório ou
   entrega anotada (erro 50216); a 215 se o Conselho Fiscal já conferiu ou votou (50215); a 213 se já houver rateio (50213). A 214
   só apaga os gráficos guardados e a 217, os códigos das folhas do mural (nenhum dinheiro). Rodados de verdade na reconferência de
   15/12, sobre uma base igual à produção com as 215 migrações: os 5 sem erro, e o esquema volta idêntico ao da produção.
3. **Com uso de verdade, o caminho seguro é ficar com a migração** (a volta A): as tabelas novas não atrapalham o código de antes.
4. **O banco inteiro de volta** (o último recurso, se as tabelas de antes tiverem sido estragadas): a cópia `app-db-prod-antes-fin2a`
   no lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da cópia para `app-db-prod`). Perde-se
   **tudo** o que entrou depois da cópia, em todos os módulos: só nas primeiras horas, e lançando de novo o que veio depois.

## Os testes rodados

Na ponta do ramo (10/12/2026). Os e2e rodaram no LocalDB `psc7`, num banco próprio, cada roteiro na sua chamada (a base restaurada
antes de cada um). Cada teste novo das correções foi visto falhando antes delas.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 266 suítes, **8.748/8.748** |
| `front`: `npm run check` e `npm run conferir` | 236 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| O executor do deploy como na produção: o da `main` (`7682f094`, 209 migrações) sobre a `cenario-189` com a 300 a 302, e o deste ramo (213) duas vezes por cima | sem erro nas três vezes; as tabelas `Fin*` passam de 15 a 30; os papéis da 303 como na produção; salva como `cenario-pf2` |
| e2e da 1ª leva, base `cenario-pf2` | e2e-200 **161/161**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **182/182**, e2e-206 **129/129**, e2e-207 **75/75** (com o QR de volta), e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-212 **156/156**, e2e-303b **93/93**, e2e-200j (o juntar fichas com as linhas `Fin*`, as tabelas novas incluídas) **17/17** |
| e2e da 2ª leva, base `cenario-pf2` | e2e-213-rateio **86/86**, e2e-213-tesouro **71/71**, e2e-214 **51/51**, e2e-215 **61/61**, e2e-216 **33/33**, e2e-217 **107/107**, e2e-218 **27/27**, e2e-219 **42/42** |
| Os mesmos da 2ª leva com o relógio em 15/01/2027 (`E2E_RELOGIO`, a #152) | todos passam (o 214 com o relógio fixo dele); nenhum depende do dia de hoje |
| Com a 217 (o A8): o executor deste ramo (214 migrações) duas vezes sobre a `cenario-pf2` | sem erro nas duas vezes; salva como `cenario-pf2b` |
| e2e com a 217, base `cenario-pf2b` | e2e-214 **57/57**, e2e-207 **75/75**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-303b **93/93**, e2e-200j **17/17**, e2e-218 **27/27** |
| A prova das telas do repasse no navegador (Edge sem janela, `--disable-gpu`, `SO=repasses`), com o QR de volta | **76/76** |
| As rotas antigas do Financeiro com quem só vê (`financeiro_ver`, #142): uma sonda em 78 rotas com GET, 278 chamadas | nenhum GET grava; toda gravação recebe o mesmo status de quem não tem a permissão, sem gravar (a única diferença, de propósito: em Monte o seu gráfico, quem só vê guarda os próprios gráficos) |

### Depois do portão de 09/12/2026 (o corretor)

| Achado | Commit | Vistos falhando antes da correção |
| --- | --- | --- |
| A4: quem lançou a nota votava a correção do valor dela | `2f081bfe` | jest 1 falha; e2e-217 99/103 (a nota de R$ 310,40 virava R$ 9.999.999,00) |
| T1: o e2e-212 e o 213-tesouro paravam sem a 215 | `7f0014bd` | os dois com saída 1 ("Invalid object name 'FinMesesFechamento'") |
| G1: a Definição de Pronto (o manual das 7 telas, a tabela das migrações 213 a 216; as linhas do CHANGELOG estão abaixo) | `3a32678b` | — |
| A1: o lançar e o estornar da Geral não esperavam o voto que fecha o mês | `eae4ec89` | e2e-217 104/107 (o lançamento entrava no mês fechado) |
| A5, A6 e A7: o contador sem a trilha, o ano velho com erro 500 e o pacote com o repasse ainda em conferência | `12994199` | jest 4 falhas; e2e-219 37/42 |
| A volta do QR do recibo (o revert do `235dd3ff`) | `659a2f1b` | jest do recibo 2 falhas |
| O e2e-214 dependia do dia de hoje | `4b3f0a80` | saída 1 com o relógio de verdade e com o de 15/01/2027 |
| A8: a folha do mural com código próprio (a 217) | `30b61380` | e2e-214 53/57 com o servidor de antes |

O A2 e o D1 do portão são decisões dele (as perguntas estão no relatório do corretor). Os outros menores e as suspeitas do portão
estão no relatório privado do corretor.

### O rateio por repasse (o D1-2, 11/12/2026)

As decisões dele: **"o rateio é POR REPASSE"** (10/12) e, na tela da área, **igual ao desenho aprovado, o rateio de "hoje", sem
o mês a mês com setas** (11/12). Pela mesma regra (construir exatamente o aprovado), a congregação também ficou sem as setas, com o
mês de agora, como o desenho (11/12).

- **A regra:** cada repasse conferido (aceito, com dinheiro) entra no rateio com os 60% do que ele trouxe (dízimos e ofertas),
  sem esperar o último repasse do mês. A conta é a do fechamento, acumulada no mês: a parte do repasse é a parte da Geral com ele
  menos a parte da Geral sem ele (os repasses de número menor do mesmo mês). A soma do mês dá a parte da Geral ao centavo.
- **A tela:** a página 1 lista os repasses (o período que cada um cobre, a conferência, o recibo); o "Não aparecem" conta as
  congregações que ainda não mandaram repasse do mês; sai a caixa "Provisório". Sem setas: a congregação vê o que foi rateado no
  mês de agora (pelo dia do rateio, como o livro dos centros: o último repasse de novembro, rateado em 02/12, aparece em dezembro e
  não some da tela); a área vê o rateio de hoje; a rota não lê mais o mês pedido. A Situação do tesouro da congregação e da área
  segue igual (a mesma rota). Sem migração nova (a 213 já guarda o rateio por repasse).
- **Os testes na ponta do ramo** (11/12; os e2e no LocalDB `psc8`, base `cenario-pf2b`, um roteiro por chamada): jest inteiro da
  `api` 266 suítes, **8.753/8.753**; `npm run check` 236 arquivos, 0 erros, 0 avisos; `npm run conferir` ok; e2e-213-rateio
  **97/97**, e2e-213-tesouro **71/71**, e2e-214 **57/57**, e2e-215 **62/62**, e2e-216 **33/33**, e2e-217 **107/107**, e2e-218
  **27/27**, e2e-219 **42/42**; no Edge sem janela (`--disable-gpu`): `SO=rateio` **112/112**, `SO=tesouro` **102/102**,
  `SO=sover` **172/172**, `SO=caixa` **77/77**, `SO=relatorio` **79/79**. A congregação sem setas mexeu só na rota do rateio
  (`daCongregacoes`) e na tela; os roteiros que não a chamam (213-tesouro, 214 a 219) rodaram antes dessa mudança. Depois da
  mescla neste ramo (`4a1ca56f`): `npm run build`, `npm run conferir` ok, `npm run check` 0/0 e o jest inteiro **8.753/8.753**.
- **Os testes vistos falhando antes:** a congregação sem setas: o e2e-213-rateio com o servidor de antes, 9 falhas; a prova
  `SO=rateio` com a tela de antes, 104/112; o jest da tela, 1 falha. O rateio por repasse: o e2e-213-rateio com o `finRateio` e o `finRateioDb` de antes, 8 falhas e para no meio; com o
  servidor da 1ª volta (a área por mês), 93/95; a prova `SO=rateio` com a tela de antes, 83/105; o jest da tela, 2 falhas; o
  e2e-215 com a conta de antes, 60/61.
- **Igual ao aprovado (os pares r21-rateio e r21-tesouro, no notebook e no celular, refeitos em 11/12):** ✔ a página 1, a página 2,
  a área (R$ 8.520,00 hoje, na ordem do desenho), a congregação (R$ 5.994,00 em novembro, sem setas, o título numa linha no
  celular) e os 3 níveis do tesouro. **A diferença que fica, de propósito:** o quadro "Não aparecem" diz "Monte Hermon (repasse a
  conferir), as 22 que ainda não mandaram repasse de novembro e os departamentos e secretarias (caixas próprios)"; o desenho diz
  "(pré-repasse a conferir), as 22 mensais (entregam em 30/11)". O motivo: com o rateio por repasse, as duas expressões do desenho
  ficam falsas no sistema. A congregação manda **o repasse**, que a Geral confere (o "Pré-repasse" do sistema é outra coisa: o
  total lançado no mês, na tela de Lançamentos). E o sistema não sabe se uma congregação é "mensal" nem quando ela entrega (ela
  manda quantos repasses quiser no mês); o que ele sabe, e a tela diz, é quantas ainda não mandaram repasse do mês. O resto do
  quadro é o texto do desenho.
- **Para a #137 (janeiro):** hoje as despesas congregacionais não entram no sistema (o fechamento é provisório, despesas = 0), e a
  soma dos repasses bate com a parte da Geral. Quando elas entrarem, a conta por repasse precisa decidir de qual repasse sai a
  despesa; até lá, nada muda.

### A reconferência de 11/12/2026 (o portão; o relatório na bancada privada)

O portão reconferiu o ramo em `003e40d0` e não passou. O que se fez, achado por achado:

| Achado | O que se fez | Commit | Visto falhando antes |
| --- | --- | --- | --- |
| M1: o ramo sem o PR #160 (o Membros de 11/12) | a mescla da `main` de 11/12 (na tabela do alto) | `3e673f3d` | — |
| R1: o r26 tirava a parte da Geral só no fim do mês, e o rateio já dividia a parte de cada repasse conferido | a decisão dele de 11/12, a opção B (abaixo) | `4ca70aff`, `1a0a7768`, `52267347`, `1220f880` | jest 26 falhas (`finSaldos` 16, `finSaldosTela` 2, `finRepasses` 4, `finRepassesTela` 2, `finRelatorioSistemaTela` 2); e2e-213-tesouro 77/81; as provas `SO=saldos` 100/106 e 112/114 (o título cortado), `SO=repasses` 70/76 |
| m1: o cabeçalho da 213 falava do rateio do mês, e o índice da página 1 servia só ao último repasse | o cabeçalho diz "por repasse"; o índice `IX_FinRepasses_Conferidos` (todo repasse aceito, pelo dia da conferência) no lugar do `IX_FinRepasses_Fechados`, que sai onde existir (a homologação e as bases de teste). A 213 ainda não foi à produção | `d397d278` | o e2e-213-rateio confere o índice novo e a saída do antigo (98/98 numa base com o antigo) |
| m2: o atalho "Pedido de correção" no celular, sem desenho | fica, pela regra nova dele de 11/12: o notebook é o padrão e toda função dele vai para o celular, adaptada, salvo o que não cabe no telefone (abaixo, "Os caminhos do celular") | — | — |
| m3 e m4: o tempo nas issues e este texto | o tempo de cada parte nas issues #125 a #129, #134 e #135 (o campo "Tempo real"); este texto com a mescla de 11/12, as 215 migrações, a v117 e os números de agora | — | — |
| m5: o comentário da `ConferirDocumentoFin` | corrigido | `d397d278` | — |

**A decisão dele de 11/12 (a opção B do R1):** os 60% de cada repasse passam a ser da Geral **quando a Geral confere o repasse**
(a mesma conta do rateio, `finRateio.parteDoRepasse`; a soma das partes do mês dá a parte da Geral do mês ao centavo). No r26,
o "É da Geral" soma a parte de cada repasse conferido e desconta as saídas do tesouro; o "É das congregações" é o mesmo dinheiro do
outro lado. O rateio e o estorno dele não mudam o r26 (o dinheiro só passa de um centro da Geral para outro). Sem migração nova.

**As diferenças do desenho que a decisão de 11/12 traz** (só as palavras que ficavam falsas; o leiaute e os valores do desenho
ficam, salvo o saldo da Vila Nova no r26, que agora tira a parte de cada repasse):

1. **O extrato do r26 (os 3 níveis, notebook e celular):** no lugar da linha mensal "Relatório de novembro · 03/12 · saiu só a
   parte da Geral", **uma linha por repasse**, no dia da conferência: "Parte da Geral · repasse 11 a 20/11", com o detalhe
   "recibo nº 2026-1191", em destaque como a do desenho. O título é mais longo e quebra em duas linhas onde não cabe (a tabela da
   congregação e o celular). O "último movimento" da área diz "parte da Geral: − R$ 4.860,00" e a linha de baixo da lista,
   "parte da Geral em 30/11" (eram "relatório de novembro: − R$ ..." e "relatório em 30/11").
2. **A ajuda do r26:** "Quando um relatório fecha, de qualquer mês, sai só a parte da Geral: o resto já é da congregação" virou
   "Quando a Geral confere um repasse, sai só a parte da Geral dele: o resto já é da congregação"; a curta do celular, "Relatório
   fechado: sai só a parte da Geral" virou "Repasse conferido: sai só a parte da Geral"; a nota do saldo de abertura, "quando um
   relatório fecha" virou "quando a Geral confere um repasse".
3. **Mandar o repasse (a congregação):** o último, "do saldo de {C} na Geral sai só a parte da Geral (R$ ...)" virou "a parte da
   Geral do mês é R$ ...; do saldo de {C} na Geral sai só a parte da Geral deste repasse"; os outros, "até lá, nada sai do saldo de
   {C} na Geral" virou "do saldo de {C} na Geral sai só a parte da Geral deste repasse (60% do que ele traz)".
4. **Receber o repasse (a Geral):** "Sai a parte da Geral (60%)" e "A parte da Geral (60% do líquido)" viraram "A parte da Geral
   do mês (60%)" e "A parte da Geral do mês (60% do líquido)"; o 5º passo, "sai do saldo de {C} só a parte da Geral" ganhou
   "deste repasse"; os avisos de quem não é o último, "Nada sai do saldo" e "Até lá, nada sai do saldo de {C} na Geral: a espécie
   de hoje só soma" viraram "Do saldo sai só a parte da Geral deste repasse (R$ ...)" e "... (R$ ...); a espécie de hoje soma".
   **A conta do saldo** ("Fica de {C} na Geral" e "Saldo de {C} na Geral: antes − parte = fica") tira só a parte deste repasse:
   "antes − parte do mês" ficaria falsa. Nos dados de mentira da prova, o saldo de antes já vem sem as partes dos repasses
   anteriores; o que fica no fim é o do desenho (R$ 8.268,00).
5. **O recibo de papel:** "Sai do saldo de {C}: só a parte da Geral (60%)" virou "A parte da Geral do mês (60%)"; o dos outros
   repasses, "Até lá, nada sai do saldo de {C}" virou "A parte da Geral deste repasse (60% do que ele trouxe) saiu do saldo de {C}
   na conferência".
6. **O Relatório do sistema:** "saiu do saldo de {C} na Geral em {dia}" virou "saiu do saldo de {C} na Geral a cada repasse
   conferido"; a nota do rateio, "já saiu ... quando a Geral aceitou o último repasse do mês" virou "sai do saldo da congregação
   quando a Geral o confere".
7. **A mensagem do aceite:** diz também quanto saiu agora: "Recibo X: a espécie entrou no saldo de {C} na Geral, e saiu dele a
   parte da Geral deste repasse, R$ ..."; no último, "a parte da Geral do mês é R$ ... Do saldo de {C} saiu agora a parte da
   Geral deste repasse, R$ ...".

**Os testes da reconferência:** o jest inteiro da `api`, 269 suítes, **8.889/8.889**; `npm run check` 236 arquivos, 0 erros, 0
avisos; `npm run conferir` ok; no Edge sem janela (`--disable-gpu`): `SO=saldos` **114/114**, `SO=repasses` **76/76**,
`SO=relatorio` **79/79**. Os e2e, numa base igual à produção de hoje: abaixo, "Na base da produção". Os pares do r26 (os 3
níveis, notebook e celular) refeitos e olhados: iguais ao aprovado, salvo as diferenças acima (e as da 1ª leva, que já estão na
produção: sem o "Já era de Vila Nova" e sem o cartão do comprovante, que é o saldo de abertura e a #137).

### Os caminhos do celular (a regra dele de 11/12, a #163; 15/12/2026)

A regra dele de 11/12: **o notebook é o padrão, e toda função do notebook vai para o celular, adaptada, mesmo sem desenho**, salvo
o que não cabe no telefone. Nas telas desta leva, o que faltava no celular e agora tem (um commit por tela, cada prova vista
falhando antes, as fotos do celular olhadas):

| Tela | O que o celular ganhou | Commit | A prova no Edge (antes → depois) |
| --- | --- | --- | --- |
| Fechamento do mês (#135) | o atalho "Pedido de correção" do conselheiro (o m2 do portão: fica) | já estava | — |
| Para o contador (#129) | o ano, nos 3 níveis; na Geral, depois de mandar: "Baixar o que já está pronto", o escritório (cadastrar e trocar) e o ano passado (anotar o dia) | `036b1b5f` | `SO=contador` 87/94 → **94/94** |
| Monte o seu gráfico (#128) | "Cada barra é" (Mês, Trimestre, Ano), embaixo do mês; na área, o "Vendo" (o seletor cobre a tela) e o "Ver as 12 da área" | `0689ad1e` | `SO=graficos` 98/105 → **105/105** |
| Fechamento do mês (#135) | os filtros da fila do Conselho (Todas, Entradas, Despesas); o comprovante da nota no pedido de correção da Geral; a data da prestação de contas no voto final (ver e informar) | `1a1c00d0` | `SO=fechamento` 119/125 → 125/125 |
| Fechamento do mês (#135) | a trilha da nota, embaixo dos cartões, no pedido de correção e na correção do Conselho (o desenho do celular não tinha) | `64025a90` | `SO=fechamento` 125/127 → **127/127** |

**Fica fora do celular, de propósito:** o "Ver como tabela" de Monte o seu gráfico. A tabela dos 13 meses não cabe no telefone; o
gráfico e a legenda com os totais ficam. Depois dos 4 commits: `SO=sover` **172/172**, `npm run check` 0 erros e 0 avisos,
`npm run conferir` ok. Nas outras telas desta leva, o celular já tinha caminho para cada função: o que o desenho do celular tira são
resumos com caminho próprio (no Tesouro, o rateio de hoje está na tela do Rateio, e as saídas, no livro de cada centro, que o
celular abre). O inventário da 1ª leva, do Membros e da Estrutura é a própria #163.

### Na base da produção (a suíte e2e de 11/12 e 15/12/2026)

A base `cenario-pf2c`: o banco como a produção de 11/12, montado pelo portão (a `cenario-189` com as migrações 300 a 302 e o
executor da `main` de 11/12, 210 migrações: 391 tabelas, 15 `Fin*`; os dados são os de mentira dos testes) e, por cima, o executor
do deploy deste ramo duas vezes (215 migrações, sem erro nas duas). Cada roteiro na sua chamada, a base restaurada antes de cada um, no
LocalDB `psc8` pela trava. O código do servidor é o da ponta do ramo (os commits de 15/12 mexem só nas telas).

| Os roteiros | Resultado |
| --- | --- |
| 1ª leva (11/12) | e2e-200 **161/161**, e2e-200j **17/17**, e2e-201 **178/178**, e2e-202 **126/126**, e2e-204 **182/182**, e2e-206 **129/129** |
| 1ª leva (15/12) | e2e-207 **75/75**, e2e-207b **29/29**, e2e-208 **50/50**, e2e-209 **122/122**, e2e-212 **156/156** |
| 2ª leva (15/12) | e2e-213-rateio **98/98**, e2e-213-tesouro **81/81**, e2e-214 **57/57**, e2e-215 **62/62**, e2e-216 **33/33**, e2e-217 **107/107**, e2e-218 **27/27**, e2e-219 **42/42** |
| Quem só vê, o login e o Membros que já está na produção (15/12) | e2e-303b **93/93**, e2e-500 **116/116**, e2e-506 **53/53**, e2e-143 **54/54**, e2e-149 **34/34** |

Na ponta do ramo (15/12, `8de2b64a`, depois da mescla da `main` de 15/12 e da correção do mural): o jest inteiro da `api`, 270
suítes, **8.914/8.914**; `npm run check` 0 erros, 0 avisos; `npm run conferir` ok.

### A reconferência de 15/12/2026 (o portão; o relatório na bancada privada)

O portão reconferiu a ponta `8de2b64a` (com a `origin/main` de 15/12, `fa2a870c`, inteira dentro) e **aprovou para a produção**:
nada que segure, 4 menores e 2 observações. Os números lidos pelo revisor:

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | na mescla `c87a8a22`, 270 suítes, 8.913/8.914 (a guarda da #157 no mural); na ponta `8de2b64a`, 270 suítes, **8.914/8.914** |
| `front`: `npm run build`, `conferir` e `check` | o build refeito é igual ao versionado, arquivo por arquivo; conferir ok; 236 arquivos, 0 erros, 0 avisos |
| O executor do deploy (215 migrações) duas vezes sobre uma base igual à produção (391 tabelas, 15 `Fin*`) | sem erro nas duas; o esquema da 1ª e da 2ª é idêntico (406 tabelas, 30 `Fin*`) |
| **O plano de volta B, rodado de verdade:** VOLTA-217, 216, 215, 214 e 213, na ordem inversa, sobre essa base | os 5 sem erro; o esquema volta **idêntico ao da produção** (as 6 impressões digitais iguais: colunas, índices, chaves, CHECKs, padrões e gatilhos; 391 tabelas); o executor de novo por cima, sem erro, 406 tabelas |
| **26 roteiros e2e**, na base da produção com este ramo | todos verdes: 200 **161/161**, 200j **17/17**, 201 **178/178**, 202 **126/126**, 204 **182/182**, 206 **129/129**, 207 **75/75**, 207b **29/29**, 208 **50/50**, 209 **122/122**, 212 **156/156**, 213-rateio **98/98**, 213-tesouro **81/81**, 214 **57/57** (com a correção do mural), 215 **62/62**, 216 **33/33**, 217 **107/107**, 218 **27/27**, 219 **42/42**, 303b **93/93**; e os que a mescla da `main` trouxe ou toca: 157 **35/35**, 153-154 **17/17**, 506 **53/53**, 500 **116/116**, 143 **54/54**, 149 **34/34** |
| A sonda do revisor para a opção B (o relógio em 15/03/2027) | **55/55** |
| As provas das telas no Edge sem janela (`--disable-gpu`) | `SO=saldos` **114/114**, `repasses` **76/76**, `relatorio` **79/79**, `rateio` **112/112**, `tesouro` **102/102**, `contador` **94/94**, `graficos` **105/105**, `fechamento` **127/127**, `sover` **172/172**, `mural` **106/106** |

Os 4 menores: o n1 e o n2 eram este texto (a mescla e a correção de 15/12, os números de agora e as linhas do CHANGELOG, abaixo). O
n3 e o n4 são dois testes que ficaram para depois, na **issue #168**: a prova de quem só vê no celular de Para o contador e um teste que
anda o relógio no último dia do cargo da tesouraria do mural (hoje, a correção do `8de2b64a` tem só a guarda da #157).

## O tempo real e os critérios de aceite

Das notas dos construtores (`docs/gestao/TEMPO.md`, 08/12), do relatório do portão de 09/12 e dos diários do corretor e do
construtor. O tempo real de cada issue (no campo dela) soma a construção e as correções do portão daquela parte.

| Issue | Estimativa (na issue) | Tempo real | De onde |
| --- | --- | --- | --- |
| #125 parte 8: o rateio | 8 h | 5,8 h | a construção 2,5 h (`TEMPO.md`, 08/12), o corretor 0,6 h (10/12), o rateio por repasse 2,5 h e o m1 0,2 h (11/12) |
| #126 parte 9: o tesouro e as saídas dos centros | 6 h | 2,3 h | a construção 1,0 h (08/12), o T1 0,1 h (10/12), o r26 por repasse 1,2 h (11/12) |
| #127 parte 10: a folha do mural e a página do QR | 8 h | 1,6 h | a construção 1,0 h (08/12), a volta do QR e o A8 0,6 h (10/12) |
| #128 parte 12: os relatórios e o Monte o seu gráfico | 8 h | 0,85 h | `TEMPO.md` (08/12), os caminhos do celular 0,1 h (15/12) |
| #129 parte 13: Para o contador | 10 h | 1,7 h | a construção 1,2 h (08/12), o A5 a A7 0,3 h (10/12), os caminhos do celular 0,2 h (15/12) |
| #134 parte 11a: Minhas contribuições | 8 h | 0,6 h | `TEMPO.md` (08/12) |
| #135 parte 11b: o fechamento do mês e o Relatório do mês | 16 h | 2,65 h | a construção 2,0 h (08/12), o A1 e o A4 0,4 h (10/12), os caminhos do celular 0,25 h (15/12) |
| O portão da 2ª leva (09/12) | — | ~0,8 h (16h35 a 17h21; o relatório foi escrito em 10/12 com o que estava no diário) | o relatório do portão |
| O corretor do portão e o ramo de produção (as 2 mesclas, A1, A4, A5 a A7, G1, T1, a volta do QR, as provas e este texto) | — | ~1,3 h (10/12, 14h05 a 15h25) | registrado (o diário do corretor) |
| O rateio por repasse (D1-2), a área com o rateio de hoje e a congregação sem setas | — | ~2,5 h (10/12, ~0,8 h, o começo; 11/12, ~1,7 h, das 08h20 às 10h00: a tela, as provas, os pares, o manual, a mescla neste ramo e este texto) | o diário do construtor |

Os critérios de aceite, um a um:

| Issue | Critério | | Prova |
| --- | --- | --- | --- |
| #125 a #129, #134, #135 | Igual ao aprovado | ✔ com ressalva | os pares de cada parte (o diário do construtor) e os do portão (r28 conselho, r28 reabrir, r21 rateio, r28 no celular: batem no leiaute); os do rateio por repasse refeitos em 11/12; as diferenças do D1 que sobram esperam a resposta dele (condição 1) |
| #125 | O rateio lança sozinho no livro de cada centro da Geral, repasse por repasse; o estorno com o motivo | ✔ | e2e-213-rateio 97/97 |
| #126 | A saída com a foto da nota, o estorno com o motivo; o r26 tira a parte de cada repasse conferido e conta as saídas (decisão de 11/12) | ✔ | e2e-213-tesouro 81/81 |
| #127 | A página do QR pública, com limitador (30 leituras por minuto por origem), sem dado pessoal além do que a folha mostra | ✔ | e2e-214; a A8 do portão fica registrada no relatório privado |
| #128, #135 | Cada nível vê só o que é dele | ✔ | e2e-215 e e2e-217/218 (a bateria de segurança de cada um) |
| #129 | A planilha do ano no formato da ITG 2002 | ✔ | e2e-219 (o diário, o razão, os balancetes e o resultado do período) |
| #134 | Cada membro vê só o próprio; nada antes de 01/01/2027; o "não confirmado" com o motivo e o aviso | ✔ | e2e-216 (o aviso no sininho é o da 1ª leva: as regras da 206 e da 211, e2e-206) |
| #135 | O voto do Conselho (2 de 3), o mês travado depois de fechado, a reabertura pelo caminho da r28 | ✔ | e2e-217 (com a A1 e a A4) |
| todas | Testes e o portão | ✔ | "Os testes rodados", acima; o portão de 09/12 aprovou para a homologação, e a reconferência de 15/12, para a produção (os 2 testes que ficaram para depois: a #168) |

## As linhas do CHANGELOG (para o dia da produção)

- **Financeiro, o rateio dos 60% (#125):** a Tesouraria Geral faz o rateio repasse por repasse, em duas páginas (escolhe os
  repasses conferidos, cada um com os 60% do que trouxe, e vê a divisão entre o Presidente, o Tesouro Geral e a Convenção, com o
  dízimo do pastor) e corrige com estorno e o motivo; a congregação vê para onde foram os 60% dela no mês, e a área, no rateio
  de hoje.
- **Financeiro, a situação do tesouro (#126):** a Tesouraria Geral e o Conselho Fiscal veem o que está nos centros do Presidente, do
  Tesouro Geral e da Convenção, o que entrou pelo rateio e o que saiu; a saída de cada centro se lança com a foto da nota e se
  corrige com estorno; a congregação vê o que os 60% dela levaram a cada centro no mês, e a área, no rateio de hoje.
- **Financeiro, a folha do mural (#127):** a folha do mural do mês fechado (50 nomes por folha, sem valor, com as contas, as
  assinaturas e um QR em cada folha) sai pronta para imprimir no Relatório do mês; quem tem o papel na mão (a folha do mural ou o
  recibo do repasse, que volta a ter o QR) confere pelo QR, sem entrar no sistema.
- **Financeiro, os gráficos (#128):** na Visão geral, cada um monta o seu gráfico (os números; barras, linhas ou faixas; o mês, 6
  meses ou o ano; a Igreja toda, por área ou por congregação), vê como tabela e guarda até 8 em Meus gráficos; cada nível vê só o
  que é dele.
- **Financeiro, Para o contador (#129):** a Tesouraria Geral vê o ano numa linha (os meses fechados pelo Conselho Fiscal, o pacote e
  os prazos da ECD e da ECF), cadastra o escritório de contabilidade, baixa a planilha do pacote (o livro diário, o razão, os
  balancetes e o resultado do período, no regime de caixa) e anota quando mandou; a área e a congregação veem os relatórios que
  faltam no ano.
- **Minha vida, Minhas contribuições (#134):** "Meus dízimos" agora é "Minhas contribuições": o membro vê, mês a mês desde
  01/01/2027, o dízimo e a oferta voluntária que a tesouraria lançou no nome dele (com o número do recibo e do bloco), o Pix que
  informou esperando o recibo e o Pix não confirmado, com o motivo; só ele vê.
- **Financeiro, o fechamento do mês (#135):** o Conselho Fiscal confere e fecha o mês no sistema (cada nota conferida por 2 dos 3
  conselheiros, o pedido de correção, o voto final por maioria e a reabertura só com a autorização do Ministério), e o Relatório do
  mês mostra o relatório fechado de cada congregação, para a congregação, a área, a Geral e o Conselho, com a impressão para a
  prestação de contas.
- **Financeiro, o saldo da congregação na Geral (muda o que já está na produção):** os 60% de cada repasse saem do saldo da
  congregação na Geral quando a Geral confere o repasse, e não mais só quando o relatório do mês fecha. No extrato do Saldo na
  Geral, no lugar da linha "Relatório de novembro", vem uma linha "Parte da Geral · repasse 11 a 20/11" por repasse conferido, e o
  saldo desce a cada conferência. O Mandar o repasse, o Receber o repasse e o recibo dizem quanto sai deste repasse e qual é a parte
  da Geral do mês.
- **Financeiro no celular:** no celular, Para o contador, os gráficos e o Fechamento do mês têm tudo o que o notebook tem, menos a
  tabela do gráfico, que não cabe no telefone.

## Para quem revisa

- A tabela de cada migração, como foi construída: `docs/plano/financeiro-construcao.md`, seção 2. O plano de volta de cada uma, com
  o script: o cabeçalho da própria migração.
- O manual das telas: `docs/manual/financeiro/README.md` (o índice das 1ª e 2ª levas).
- O relatório do portão de 09/12 e o do corretor (bancada privada).
