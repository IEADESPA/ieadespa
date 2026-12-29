# Financeiro no celular: toda função do notebook chega ao telefone (#163, 15/12/2026)

Ramo `celular-financeiro-163` → `main`. Issue #163. Marco: Lançamento (01/01/2027).

O ramo nasceu da `main` (7d5611ae, já com a 2ª leva do Financeiro e o lote da gráfica na produção) e mexe só nas telas da **1ª leva** e
do **lote da gráfica** (`front/src/financeiro/`), na saída versionada (`app/svelte/`), em dois testes da API que leem os textos das telas
(`finAberturasTela` e `finLotesTela`) e nas provas (`tools/front-financeiro/`). Não mexe na API, no banco, na casca (`app/modulos/`,
`app/style.css`) nem no service worker, e não toca nas peças comuns (`front/src/comum/`) que o PR do Membros no celular muda.

Em 16/12/2026 o ramo recebeu a `main` de 6126bb97 (os PRs #166, #169, #170, #173 e #174) na mescla c09c9f0b. O conflito foi só nos
dois arquivos gerados pelo build (`app/svelte/carimbo.json` e `app/svelte/telas.css`, que são de todos os módulos), resolvido refazendo
o `npm run build` sobre o fonte mesclado: o `financeiro.js` é o deste ramo, e o `comum.js`, o `membros.js` e os pedaços do Membros são
os da `main`.

## Por quê

A regra dele de 11/12/2026 (`docs/gestao/MUDANCAS.md`): **o notebook é o padrão; toda função que existe no notebook vai para o
celular**, adaptada, mesmo sem desenho. A varredura das telas da 1ª leva e do lote, nos níveis local, área e Geral, a 360 e a 412 px,
achou as funções que o celular não tinha. Todas entraram no jeito que o celular já tem (o cartão, a lista, as caixas dos números e os
botões largos).

## O que vai à produção

Em linguagem de quem usa:

- **Lote da gráfica (a Geral):** o botão dourado "Cadastrar lote da gráfica" aparece no fim da lista dos blocos, e é a porta do lote
  inteiro no celular: cadastrar (com a prévia dos blocos: o primeiro, "+ N blocos" e o último), a chegada (com "Quando chegaram", "Quem
  recebeu", a conta e "O próximo lote começa na"), os blocos que vieram (os 4 números e o lugar de cada bloco) e "A trilha do lote". O
  link "Os blocos ›" leva do lote aos blocos dele (só no celular: no notebook ele ficou fora pelo m4 da #155, como diz o MUDANCAS).
- **Blocos, a lista:** as 4 pílulas sempre (com o "Fechado"), e o quadro do lado embaixo da lista: na Geral, "Lote da gráfica" com os
  números; na congregação, "Seus blocos" com os números e o aviso "Toda folha precisa de destino". O aviso da lista vazia aponta para o
  botão do fim da página.
- **Blocos, o livro:** a área e a congregação veem "os blocos delas agora"; quem só vê vê o aviso de só ver.
- **Lançamentos:** o "Dia do lançamento" (lançar noutro dia do mês ou no mês anterior); tocar numa folha lançada abre a folha embaixo
  dela (corrigir com o motivo; a fechada mostra o cadeado) e a Geral desfaz a folha marcada; os totais do mês (dízimos, ofertas e o
  pré-repasse) e a nota do mês.
- **Caixa único (a Geral):** o livro do caixa embaixo do cartão, com a espécie e o Pix de cada linha, de onde veio, o dia e a nota do
  rateio.
- **Saldos:** a Geral vê os 3 números; a área vê os 3 números e, na lista, o último movimento e a observação de cada congregação; a
  congregação vê o cartão do saldo de abertura; quem abre uma congregação vê o extrato e o cartão dela embaixo.
- **Repasses:** a congregação vê "Os repasses do mês", com o "Ver" do recibo de cada aceito (o recibo com o QR), e quando a Geral aceita;
  a área vê os 3 números (com o "Esperando") e, na lista, o recebido no mês e a espécie com a congregação.
- **Departamentos (a Geral e o Conselho Fiscal):** embaixo dos centros, as entradas e as saídas do mês e o aviso "O dinheiro está na
  conta geral".
- **Saldos de abertura (a área):** o "Vendo" para escolher a congregação e os 3 números (começaram, no Conselho Fiscal e não começaram).
- **Nada cortado nas telas deste ramo:** a 360, 390 e 412 px, as linhas de baixo das listas quebram em vez de cortar com reticências
  (por exemplo, "começou em 11/01 · Conselho Fiscal: 1 de 3" nos saldos de abertura da área e "veio sozinha · nada a digitar" nos
  lançamentos), e os botões de tocar têm 44 px (também o "comprovante" do livro do caixa). Fora do ramo ainda há corte: os Saldos de
  abertura da Geral e do Conselho Fiscal ("Anexar a planilha do fechamento", o nome do comprovante e "(você)" a 360 px), que este
  ramo não mexeu.

## O que fica diferente do desenho aprovado do celular (por causa da regra de 11/12)

Os desenhos aprovados do celular não traziam estas partes. Elas entram no padrão visual que o celular já tem, sem rodada de desenho nova:

| Tela | O que entra além do desenho do celular |
| --- | --- |
| Blocos, lista | O botão dourado "Cadastrar lote da gráfica" no fim da página; as 4 pílulas; o quadro do lado embaixo da lista |
| Lote | O link "Os blocos ›", só no celular (a linha do #155 no MUDANCAS de 11/12 dizia que saía; a regra geral do mesmo dia o põe de volta no celular; no notebook segue fora) |
| Lote, chegada | A data, quem recebeu, a conta e "O próximo lote começa na", um embaixo do outro |
| Lote pronto | Os 4 números em 2 colunas; o lugar do bloco na linha de baixo; "A trilha do lote" |
| Blocos, livro | "Os blocos delas agora" embaixo do livro |
| Lançamentos | A tira do "Dia do lançamento"; a folha aberta embaixo da linha tocada; os totais em 2 colunas; a nota |
| Caixa único | O livro embaixo do cartão, com "Espécie" ou "Pix" antes do valor |
| Saldos | O 3º número (o primeiro na largura inteira, os outros 2 lado a lado); o último movimento e a observação na lista da área |
| Repasses | A lista do mês com o "Ver"; na área, o 3º número e o recebido na lista |
| Departamentos | As entradas e as saídas do mês embaixo dos centros |
| Saldos de abertura | O "Vendo" no alto; o 3º número |

## O que fica só no notebook, e por quê

São informações, não funções, que o desenho do celular já tirava para enxugar a tela pequena:

- as linhas de baixo dos números e o "+ entrou" dos centros nos Departamentos (peças comuns com o Tesouro da 2ª leva);
- a coluna do saldo no livro do centro (o saldo aparece no alto do cartão);
- a planilha dos lançamentos (no celular é o cartão de lançar com a lista das folhas; o "Ver a planilha" dos Dízimos por Pix volta ao
  cartão);
- o aviso amarelo da chegada do lote;
- o "Recebido por" e o "Entregue por" dos formulários de entrada e de saída de blocos (`FormEntrada.svelte` e `FormSaida.svelte`).

## As provas

- As provas de cada tela, no Edge sem cabeça com `--disable-gpu`, a **360, 390 e 412 px**, com o **medidor de corte** novo
  (`tools/front-financeiro/cortes.js`: o que sai da borda e as reticências), cada uma vista falhando no build de antes:

  | Prova | Depois | No build de antes |
  | --- | --- | --- |
  | `lotes` | 154/154 | os casos novos do celular falhavam (e o "Os blocos ›" no notebook, a 1280 px: 152/154 antes da condição do portão) |
  | `livro` (e a lista dos blocos) | 174/174 | 151/174 |
  | `vazios` | 56/56 | o texto novo falhava |
  | `lancamentos` | 134/134 | os casos novos falhavam |
  | `caixa` | 96/96 | 86/93 (e os 3 casos novos do toque do "comprovante", vistos falhando com 15 px) |
  | `saldos` | 131/131 | 120/126 (e o caso novo do 1º número negativo, visto falhando com "R$ -50,00") |
  | `repasses` | 84/84 | 78/84 |
  | `departamentos` | 107/107 | 106/107 |
  | `aberturas` | 143/143 | 139/143 |

- As 25 provas do Financeiro juntas (a 1ª leva, a 2ª leva, o lote e o membro), no fim do ramo: **2.426/2.426**, nenhuma falha. Depois da condição do portão (15/12), as 3 provas tocadas de novo
  (lotes 154/154, saldos 131/131, caixa 96/96), mais o `npm run check` e o `npm run conferir`.
- **Depois da mescla da `main` (16/12, c09c9f0b):** as 25 provas juntas, **2.434/2.434**, nenhuma falha. São os 2.426 de antes mais os
  8 casos da condição do portão, que entraram depois daquela corrida: 3 no `caixa` (o toque do "comprovante" a 360, 390 e 412 px) e 5
  nos `saldos` (o 1º número negativo e as 4 conferências da página nova: erro de script, CSP, texto que vira código e rolagem para o
  lado). As peças comuns que o #170 mudou (`Botao`, `Dado`, `Escolha`, `Etapas` e `Pilulas`) também aparecem nas telas do Financeiro, e
  as provas passam com elas.
- O R-3 do revisor (15/12): a API de mentira dos lançamentos passou a rodar como a homologação (`homologacao: true`, como a do tesouro);
  as 7 falhas antigas das provas `lancamentos` e `dizimos` (os dados de mentira de 2026 contra a regra da virada) passam.
- O jest inteiro da API: **271 suítes, 8.993/8.993** em 15/12; depois da mescla da `main` (16/12), **273 suítes, 9.010/9.010** (as 2
  suítes e os 17 testes a mais vieram da `main`). `npm run check`: 243 arquivos, 0 erros e 0 avisos (também depois da mescla).
  `npm run conferir`: a saída `app/svelte` corresponde ao código-fonte.
- **Quem só vê o Financeiro no celular:** a prova dela em cada tela do celular fica para a #168; aqui só onde a prova da tela já tinha
  caso (os botões que ela não vê).
- As fotos de cada caminho foram olhadas (ficam no computador do construtor; só dados inventados).

## Banco, service worker e a ordem

- **Sem migração e sem mudança de dado:** não precisa da cópia do banco antes.
- **Sem service worker novo:** a casca não muda; as telas (`app/svelte/`) vêm pela rede primeiro.
- Não depende de outro PR. O do Membros no celular (#170) entrou antes: este já recebeu a `main` (16/12, c09c9f0b) e refez o
  `npm run build`. Se a `main` receber outra mudança nas telas antes deste PR, repete-se o mesmo: mesclar a `main`, `npm run build` e as
  provas.

## O plano de volta

1. `git revert -m 1 <o commit da mescla deste PR>` na `main` e `git push origin main`.
2. Conferir o deploy com `bash tools/conferir-deploy.sh` (vale só "DEPLOY OK" na última linha).
3. Nada a desfazer no banco. O celular volta às telas de antes no próximo carregamento.

## A linha do CHANGELOG

> **Financeiro no celular:** tudo o que se faz no Financeiro pelo computador agora também se faz pelo celular: o lote da gráfica
> inteiro (cadastrar, a chegada, os blocos que vieram e a trilha), as pílulas e os números dos blocos, o dia do lançamento, corrigir e
> desfazer uma folha, os totais do mês, o livro do caixa, os 3 números dos saldos e dos repasses, o recibo de cada repasse aceito, as
> entradas e as saídas dos departamentos e o "Vendo" dos saldos de abertura. O que saía cortado nessas telas foi acertado.
