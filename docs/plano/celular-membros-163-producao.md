# Membros no celular: toda função do notebook chega ao telefone (#163, 11/12/2026)

Ramo `celular-membros-163` → `main`. Issue #163. Marco: Lançamento (01/01/2027).

O ramo nasceu da `main` (42369f57) e mexe nas telas do Membros (`front/src/membros/`), em cinco peças comuns (`front/src/comum/`:
`Botao`, `Dado`, `Escolha`, `Etapas` e `Pilulas`; o Financeiro usa a `Escolha` em `Contador.svelte` e `VisaoGeral.svelte`, telas já na produção, e o comportamento delas ficou igual, medido na reconferência de 15/12), na saída
versionada (`app/svelte/`), numa regra do estilo da casca (`app/style.css`, a sombra da gaveta), na versão do service worker (v119) e na
prova (`tools/front-membros/`). Não mexe na API, no banco nem nos módulos da casca (`app/modulos/`).

## Por quê

A regra dele de 11/12/2026 (`docs/gestao/MUDANCAS.md`): **o notebook é o padrão; toda função que existe no notebook vai para o
celular**, adaptada, mesmo sem desenho. A exceção é o que não cabe no telefone, como personalizar a credencial. A varredura das
telas do Membros, nos níveis local, área e Geral, em quem só vê (#147) e no membro, a 360 e a 412 px, achou 13 pontos em que o celular não fazia o que o notebook faz (12 funções
sem caminho e a pílula "Fila", que quem só vê não devia ter). Todos foram acertados, no jeito que o celular já tem (os chips de escolha,
as pílulas, os cartões e os botões largos).

## O que vai à produção

Em linguagem de quem usa:

- **Painel:** no celular, a área e a Geral escolhem a congregação (o mesmo "Vendo" do notebook; a congregação vê o cadeado), trocam
  entre "Quantidade" e "Porcentagem" e abrem **todos os avisos** ("Ver todos os avisos (N)"), com o filtro deles; "Ver menos" volta
  aos dois primeiros.
- **Quem só vê o cadastro (#147):** a pílula "Fila" sai do celular, como já saía do menu do notebook (a fila é de quem cuida do
  cadastro).
- **Pessoas:** o chip "Ordem" escolhe a coluna da ordem (tocar de novo inverte), como clicar no título da coluna no notebook. Na ordem
  por congregação, área ou cargo, o cartão de cada pessoa mostra essa coluna (o cartão não a mostrava, e a lista mudava de ordem sem a
  pessoa ver por quê).
- **Ficha:** o resumo mostra os dois cartões do notebook ("Vida espiritual" e "Dados pessoais", com o "Mostrar" do CPF para a
  Geral). Os botões do alto quebram a linha: a 360 px, o "Senha para entrar" saía cortado na borda.
- **Fila de cadastros:** "Entraram sozinhos hoje" aparece embaixo, como no notebook.
- **Completar o cadastro:** o botão "Pular esta".
- **Fichas repetidas:** os filtros das duplas (as marcadas, entre congregações e entre áreas), na área e na Geral.
- **Carteirinhas (Geral):** os "Modelos guardados" e o "Usar este modelo".
- **Importar (Geral):** no passo 1, o mapa de **todas** as colunas: as 3 primeiras à vista e o resto num toque ("+ N colunas já
  ligadas sozinhas · Ver e mudar"), para a Geral mudar o campo de qualquer coluna; no passo 2, o "Voltar ao passo 1" (volta ao arquivo e
  ao mapa sem descartar a prévia, como a caixa do passo 1 no notebook); no passo 2, as listas "Matrícula a acertar" e "Possíveis repetidas" e o "Baixar a lista, sem CPF", antes
  do "Confirmar"; no passo 3, "A trilha" e o "Baixar a lista do que aconteceu".
- **Minha vida (o membro):** as pílulas ganham Família, Vida espiritual, Na igreja, Contato, Transferências e Escola Bíblica (as
  pílulas rolam de lado; a pílula marcada vem para a vista quando um atalho de dentro, como o "Pedir transferência", muda a parte).
- **Nada cortado no telefone (o portão de 15/12):** a 360, 390 e 412 px, o "Baixar a lista do que aconteceu (sem CPF)" quebra a linha
  dentro do botão; na "Na igreja", o "Pedir transferência" desce para baixo do nome da congregação (o nome quebrava letra a letra); a
  lista dos chips "Ordem" e "Situação" vai para a esquerda o que for preciso para caber; o CPF mascarado não parte ao meio, e o
  "Mostrar" pega o toque numa faixa de 44 px; o nome da etapa de agora aparece inteiro (era "Mud…"); a sombra da gaveta fechada não
  deixa mais a faixa cinza na borda esquerda de toda tela.

## O que fica diferente do desenho aprovado do celular (por causa da regra de 11/12)

Os desenhos aprovados do celular (rodadas 29 a 37) não traziam estas partes. Elas entram no padrão visual que o celular já tem,
sem rodada de desenho nova (a regra diz que não se pergunta tela por tela):

| Tela | O que entra além do desenho do celular |
| --- | --- |
| Painel | O chip da congregação no alto, o chip "Mostrar: Quantidade/Porcentagem" e o botão "Ver todos os avisos" na faixa |
| Pessoas | O chip "Ordem" junto dos filtros; na ordem por congregação, área ou cargo, essa coluna no cartão |
| Ficha, resumo | O cartão "Dados pessoais" embaixo de "Vida espiritual" (o desenho do celular só trazia um) |
| Fila | A seção "Entraram sozinhos hoje" embaixo da lista |
| Completar | O botão de linha "Pular esta", embaixo do botão dourado |
| Fichas repetidas | Os filtros das duplas, no alto da lista |
| Carteirinhas | A lista "Modelos guardados" na pílula Modelos; o aviso diz "Os modelos se criam e se editam no computador." |
| Importar, passo 1 | Embaixo das 3 colunas, o "+ N colunas já ligadas sozinhas" vira botão, com "Ver e mudar": abre o mapa inteiro |
| Importar, passo 2 | O "Voltar ao passo 1" embaixo de "Passo 2 de 4"; as duas listas numa coluna (cada linha em duas) e o "Baixar", antes do "Confirmar" |
| Importar, passo 3 | "A trilha" e o "Baixar", embaixo da lista por área |
| Minha vida | Seis pílulas a mais, que rolam de lado; na "Na igreja", o "Pedir transferência" embaixo do nome da congregação |
| Quem só vê | Sem a pílula "Fila" (no desenho, todos a viam) |

## O que fica só no notebook, e por quê

- **Carteirinhas: "Novo modelo" e "Editar o modelo"** (a Geral). É o editor do modelo da credencial: a exceção da regra (o que não
  cabe no telefone). No celular a Geral vê os modelos, usa um modelo guardado e imprime; o aviso diz que criar e editar é no
  computador.
- O resto do notebook já tinha caminho no celular: o menu inteiro pela gaveta ☰ (Cadastrar, Desligamentos, Fichas repetidas,
  Sugestões, Carteirinhas, Importar), as páginas de Pessoas ("Anteriores" e "Próximas" no lugar do 20/40/80), as abas da ficha,
  as Transferências, as Sugestões, o Cadastrar, a Senha, o Juntar e as abas das Repetidas; e, depois do portão de 15/12, o mapa inteiro
  da importação e o "Voltar ao passo 1".
- **Informações (não funções) que o celular não mostra**, para enxugar a tela pequena: o cartão "O que o sistema já entendeu" do passo 1
  da importação (o mesmo número aparece no passo 2), a nota de cada junção feita e de cada número a conferir nas Repetidas, o aviso do
  e-mail e "Quem gera a provisória" na Senha, o subtítulo de cada aviso do painel e a prévia "Como a ficha vai ficar" do Cadastrar.

## As provas

- `tools/front-membros/prova-celular.js` (os dados inventados em `dados-celular.js`), no Edge sem cabeça com `--disable-gpu`, a
  **360, 390 e 412 px**, nos perfis Geral, área, local, só-ver e membro, e a parte do notebook (1280 px): **528/528**. Desde o portão de
  15/12 cada caso termina no **medidor de corte** (o que sai da tela, o botão cujo texto não cabe, a palavra quebrada no meio e as
  reticências no nome da etapa), além de "nenhuma rolagem de lado" e "nenhum erro de script". Casos novos do portão: o mapa inteiro e o
  "Voltar ao passo 1" da importação (com a prévia de novo indo ao servidor com o mapa escolhido), a coluna da ordem no cartão, o alvo de
  44 px do "Mostrar", a pílula marcada à vista, o que a área, a local e quem só vê não podem tocar (o "Mostrar" do CPF, os botões que
  gravam, o "Usar este modelo") e o cadeado da local de uma congregação só.
- A mesma prova no build de antes das correções do portão: **481/528**; as 47 falhas são os achados (cai de verdade). Na primeira
  entrega (11/12), no build de antes do ramo: 38/140 e 10/32.
- `tools/front-membros/prova-fila.js`: **32/32**.
- `npm run check`: 243 arquivos (depois da mescla da `main` de 15/12), 0 erros e 0 avisos. `npm run conferir`: a saída `app/svelte` corresponde ao código-fonte.
- A mescla da `main` de 15/12 à tarde (8fa1a291, o PR #169 da 2ª leva), commit 8582b6b7: o jest inteiro da API (o `frontCsp.test.js`
  confere a versão da casca) **271 suítes, 8.992/8.992**; a prova do celular de novo **528/528** e a da fila **32/32**.
- As 25 provas do Financeiro no Edge (o `telas.css` é um arquivo só para todos os módulos), depois da mescla: 22 inteiras; `dizimos`
  75/76, `lancamentos` 96/102 e `livro` 105/106 falham do mesmo jeito no build de antes das correções (d513f925): não são deste ramo
  (o Financeiro só usa a `Escolha`, com o comportamento igual).
- As fotos de cada caminho, a 360, 390 e 412 px, foram olhadas (ficam no computador do construtor; só dados inventados).

## Banco, service worker e a ordem

- **Sem migração e sem mudança de dado:** não precisa da cópia do banco antes.
- **Service worker na v119:** o `style.css` da casca mudou (a sombra da gaveta). A v119 fica acima da v117 da 2ª leva do Financeiro e da
  v118 do lote, para não colidir; na mescla com a `main`, fica a v119 (no `service-worker.js` e no `frontCsp.test.js`).
- Não depende de outro PR. Se o da Estrutura for antes, este recebe a `main` e refaz o `npm run build` se houver conflito em
  `app/svelte/` (o `carimbo.json` e o `telas.css` são de todos os módulos).

## O plano de volta

1. `git revert -m 1 <o commit da mescla deste PR>` na `main` e `git push origin main`.
2. Conferir o deploy com `bash tools/conferir-deploy.sh` (vale só "DEPLOY OK" na última linha).
3. Nada a desfazer no banco. O revert devolve a versão anterior do service worker; o celular volta às telas de antes no próximo carregamento.

## A linha do CHANGELOG

> **Membros no celular:** tudo o que se faz no Membros pelo computador agora também se faz pelo celular: escolher a congregação
> e ver todos os avisos no painel, mudar a ordem da lista de pessoas, ver os dados pessoais na ficha, pular uma ficha ao completar,
> filtrar as fichas repetidas, usar um modelo de carteirinha guardado, mudar o mapa das colunas da importação, voltar ao passo 1, ver as
> listas e baixar o relatório da importação, e, para o membro, todas as partes do "Minha vida". O que saía cortado na tela pequena foi acertado.
> Só criar e editar o modelo da carteirinha continua no computador.
