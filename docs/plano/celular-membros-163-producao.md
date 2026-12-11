# Membros no celular: toda função do notebook chega ao telefone (#163, 11/12/2026)

Ramo `celular-membros-163` → `main`. Issue #163. Marco: Membros na produção (18/12/2026).

O ramo nasceu da `main` (42369f57) e só mexe nas telas do Membros (`front/src/membros/`), na saída versionada (`app/svelte/`) e
na prova nova (`tools/front-membros/`). Não mexe na API, no banco, na casca (`app/modulos/`) nem nas peças comuns
(`front/src/comum/`, que o Financeiro também usa).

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
- **Pessoas:** o chip "Ordem" escolhe a coluna da ordem (tocar de novo inverte), como clicar no título da coluna no notebook.
- **Ficha:** o resumo mostra os dois cartões do notebook ("Vida espiritual" e "Dados pessoais", com o "Mostrar" do CPF para a
  Geral). Os botões do alto quebram a linha: a 360 px, o "Senha para entrar" saía cortado na borda.
- **Fila de cadastros:** "Entraram sozinhos hoje" aparece embaixo, como no notebook.
- **Completar o cadastro:** o botão "Pular esta".
- **Fichas repetidas:** os filtros das duplas (as marcadas, entre congregações e entre áreas), na área e na Geral.
- **Carteirinhas (Geral):** os "Modelos guardados" e o "Usar este modelo".
- **Importar (Geral):** no passo 2, as listas "Matrícula a acertar" e "Possíveis repetidas" e o "Baixar a lista, sem CPF", antes
  do "Confirmar"; no passo 3, "A trilha" e o "Baixar a lista do que aconteceu".
- **Minha vida (o membro):** as pílulas ganham Família, Vida espiritual, Na igreja, Contato, Transferências e Escola Bíblica (as
  pílulas rolam de lado).

## O que fica diferente do desenho aprovado do celular (por causa da regra de 11/12)

Os desenhos aprovados do celular (rodadas 29 a 37) não traziam estas partes. Elas entram no padrão visual que o celular já tem,
sem rodada de desenho nova (a regra diz que não se pergunta tela por tela):

| Tela | O que entra além do desenho do celular |
| --- | --- |
| Painel | O chip da congregação no alto, o chip "Mostrar: Quantidade/Porcentagem" e o botão "Ver todos os avisos" na faixa |
| Pessoas | O chip "Ordem" junto dos filtros |
| Ficha, resumo | O cartão "Dados pessoais" embaixo de "Vida espiritual" (o desenho do celular só trazia um) |
| Fila | A seção "Entraram sozinhos hoje" embaixo da lista |
| Completar | O botão de linha "Pular esta", embaixo do botão dourado |
| Fichas repetidas | Os filtros das duplas, no alto da lista |
| Carteirinhas | A lista "Modelos guardados" na pílula Modelos; o aviso diz "Os modelos se criam e se editam no computador." |
| Importar, passo 2 | As duas listas numa coluna (cada linha em duas) e o "Baixar", antes do "Confirmar" |
| Importar, passo 3 | "A trilha" e o "Baixar", embaixo da lista por área |
| Minha vida | Seis pílulas a mais, que rolam de lado |
| Quem só vê | Sem a pílula "Fila" (no desenho, todos a viam) |

## O que fica só no notebook, e por quê

- **Carteirinhas: "Novo modelo" e "Editar o modelo"** (a Geral). É o editor do modelo da credencial: a exceção da regra (o que não
  cabe no telefone). No celular a Geral vê os modelos, usa um modelo guardado e imprime; o aviso diz que criar e editar é no
  computador.
- O resto do notebook já tinha caminho no celular: o menu inteiro pela gaveta ☰ (Cadastrar, Desligamentos, Fichas repetidas,
  Sugestões, Carteirinhas, Importar), as páginas de Pessoas ("Anteriores" e "Próximas" no lugar do 20/40/80), as abas da ficha,
  as Transferências, as Sugestões, o Cadastrar, a Senha, o Juntar e as abas das Repetidas. A prévia "Como a ficha vai ficar" do
  Cadastrar é ajuda, não função.

Ficou anotado, sem mexer: a pílula ativa do "Minha vida" não rola sozinha para a vista quando é uma das últimas (a peça é a
comum `Pilulas`, que o Financeiro também usa; mexer nela muda o Financeiro).

## As provas

- `tools/front-membros/prova-celular.js` (os dados inventados em `dados-celular.js`), no Edge sem cabeça com `--disable-gpu`, a
  360 e a 412 px, nos perfis Geral, área, local, só-ver e membro: **194/194**. A mesma prova no build de antes: **38/140** nos
  casos das telas e **10/32** nos da importação (cai de verdade). Ela também confere que nenhuma tela rola de lado e que não há
  erro de script, e a parte do notebook (1280 px) confere que os pedaços que passaram a servir aos dois continuam iguais
  (**20/20**).
- `tools/front-membros/prova-fila.js`: **32/32**.
- `npm run check`: 0 erros e 0 avisos. `npm run conferir`: a saída `app/svelte` corresponde ao código-fonte.
- As fotos de cada caminho novo, antes e depois, a 360 e a 412 px, foram olhadas uma a uma (ficam no computador do construtor;
  só dados inventados).
- A API não mudou: o jest da API não é preciso para este ramo.

## Banco, service worker e a ordem

- **Sem migração e sem mudança de dado:** não precisa da cópia do banco antes.
- **Sem versão nova do service worker:** a casca não mudou, e `app/svelte/` vai pela rede primeiro.
- Não depende de outro PR. Se o PR do Financeiro (2ª leva) ou o da Estrutura for antes, este recebe a `main` e refaz o
  `npm run build` só se houver conflito em `app/svelte/` (o `carimbo.json` e o `telas.css` são de todos os módulos).

## O plano de volta

1. `git revert -m 1 <o commit da mescla deste PR>` na `main` e `git push origin main`.
2. Conferir o deploy com `bash tools/conferir-deploy.sh` (vale só "DEPLOY OK" na última linha).
3. Nada a desfazer no banco nem no service worker. O celular volta às telas de antes no próximo carregamento.

## A linha do CHANGELOG

> **Membros no celular:** tudo o que se faz no Membros pelo computador agora também se faz pelo celular: escolher a congregação
> e ver todos os avisos no painel, mudar a ordem da lista de pessoas, ver os dados pessoais na ficha, pular uma ficha ao completar,
> filtrar as fichas repetidas, usar um modelo de carteirinha guardado, ver as listas e baixar o relatório da importação, e, para o
> membro, todas as partes do "Minha vida". Só criar e editar o modelo da carteirinha continua no computador.
