# Os blocos e as folhas

Em **Finanças › Blocos de recibo**, a primeira tela do Financeiro. O bloco de recibo de papel tem 50 folhas numeradas, e
o sistema sabe onde cada bloco está e o que aconteceu com cada folha. [Voltar ao índice](README.md).

## O que muda

- **Toda folha precisa de destino:** lançada, cancelada, arrancada, extraviada ou inexistente (a gráfica não imprimiu).
- **Normalmente é automático:** a folha lançada na planilha de Lançamentos sai daqui sozinha. A aba Folhas é só para a
  exceção.
- **O bloco só fica com a Tesouraria Geral ou com a congregação.** A área pode levar o bloco, mas é só intermediária: o
  bloco nunca fica com ela.
- **Ninguém digita o número do bloco:** ele sai da primeira folha (o bloco das folhas 70.051 a 70.100 é o bloco 1.401).

A tela tem três abas: **Blocos**, **Folhas do bloco** e **Livro de entrada e saída**.

## 1. A aba Blocos

A lista dos blocos, em páginas de 40, com a procura **pelo número do bloco ou de uma folha** e as situações: **em uso**,
**esperando** (já chegou à congregação, mas ela ainda usa outro) e **fechado** (devolvido). A congregação vê os blocos
dela, em **Seus blocos**; a área, os das congregações dela; a Tesouraria Geral, todos.

**Bloco novo:** a congregação pede à Tesouraria Geral.

### O lote da gráfica (só a Tesouraria Geral)

Os blocos novos entram no sistema pelo lote que a gráfica imprime. Quem cadastra e marca a chegada é a Tesouraria
Geral; quem só consulta o Financeiro vê os lotes, mas não vê os botões.

**Cadastrar o lote**, no botão **Cadastrar lote da gráfica** da aba Blocos:

1. Preencha os três campos: o **Ano (série)**, **Quantos blocos** e **A primeira folha** (o número impresso na 1ª
   folha do 1º bloco).
2. Em **O sistema calcula**, confira a conta (os blocos × 50 folhas), as folhas do lote e os blocos que serão
   criados. O bloco tem sempre 50 folhas: não se escolhe.
3. Toque em **Cadastrar o lote**. Os blocos entram "esperando a gráfica". Uma folha nunca repete de um lote para
   outro: se repetir, o sistema avisa antes de salvar.

Em **Os lotes**, embaixo, cada lote mostra quantos blocos chegaram e quantos foram entregues, com os links **Os
blocos ›** e **Marcar a chegada ›**.

**Marcar a chegada** (quando o pacote da gráfica chega):

1. Confira a 1ª folha do 1º bloco e a última folha do último bloco de cada pacote. Em **As folhas que vieram de
   verdade**, digite **Da folha** e **Até a folha**: uma faixa para cada sequência. Se a gráfica pulou números, use
   **+ outra faixa**.
2. Em **Quando chegaram**, a data (já vem com hoje; no celular, vale hoje). **Quem recebeu** é quem está no sistema.
3. Em **O que o sistema vê**, a régua mostra o que veio e o que foi pulado. A faixa que passa do pedido aparece como
   **fora do pedido**: ela vale, desde que não repita folha de outro lote.
4. Toque em **Confirmar a chegada e criar os blocos**. Só os blocos que vieram são criados; os números pulados não viram
   bloco, e a folha pulada não pode ser lançada.

A faixa precisa começar no início de um bloco (folha terminada em 001 ou 051): se não começar, o sistema avisa antes de
salvar. Depois da chegada, a tela **Os blocos que vieram** mostra os blocos pedidos, os criados, os números pulados, a
folha em que o próximo lote começa, a régua e a trilha do lote. Os blocos criados ficam na Tesouraria Geral, prontos
para a saída a uma congregação (a aba Livro de entrada e saída, abaixo).

## 2. A aba Folhas do bloco: a folha que não foi usada

Escolha o bloco no seletor do alto ("Bloco 1.401 · em uso"). Aparecem os 50 quadradinhos, com a legenda.

1. Toque na **folha livre** que não foi usada. O número vai sozinho para o formulário.
2. Em **O que aconteceu**, escolha:
   - **Cancelada:** preenchida errado e anulada;
   - **Arrancada:** tirada do bloco;
   - **Extraviada:** sumiu, e a congregação não sabe dela;
   - **Inexistente:** a gráfica não imprimiu.
3. Escreva a **Observação** e toque em **Registrar**.

A cancelada, a arrancada e a inexistente também se marcam na própria planilha de Lançamentos; a extraviada, só aqui.
**Marcou errado?** Só a Tesouraria Geral desfaz, com o motivo, que fica no histórico da folha. Toque na folha marcada para
ver como ela está e o histórico.

## 3. A aba Livro de entrada e saída

O livro mostra cada entrega e cada devolução. **Quem registra a entrada e a saída é a Tesouraria Geral.** A congregação e
a área veem o livro e os blocos que estão com elas agora.

**Registrar saída** (a Tesouraria Geral entrega um bloco):

1. Em **Primeira folha do bloco**, digite qualquer folha do bloco: o sistema acha o bloco e diz de onde ele veio (ou por
   que não pode sair).
2. Escolha a **Congregação** (só as ativas).
3. Em **Entregue a**, escolha alguém da liderança dela ou **Outra pessoa (escrever o nome)**.
4. Ligue a chave **Levado pela área**, se for o caso. A **Data da entrega** já vem com hoje.
5. Toque em **Registrar a saída**. Fica registrado quem entregou.

**Registrar entrada** (o bloco volta para a Tesouraria Geral):

1. Em **Primeira folha do bloco**, digite qualquer folha do bloco: o sistema diz a quem ele foi entregue e quantas folhas
   têm destino.
2. Em **Devolvido por**, escolha quem trouxe ou escreva o nome.
3. **A devolução** já vem em **Completa** (o bloco fecha). Use **Parcial** quando o bloco volta com folhas em branco: a
   **Primeira folha em branco** já vem preenchida (dá para mudar). Dela até o fim, as folhas voltam a ficar livres e o
   bloco fica na Tesouraria Geral, para sair de novo só com elas.
4. Toque em **Registrar a entrada**.

## 4. Exemplos do dia a dia

- **A congregação Vila Exemplo acabou o bloco 1.401:** a tesoureira Ana Modelo pede outro. A Tesouraria Geral registra a
  saída do bloco 1.402 para Vila Exemplo, entregue a Ana, e o livro mostra a entrega.
- **O bloco veio da gráfica sem a folha 70.150:** a congregação marca a 70.150 como Inexistente, com a observação "a
  gráfica pulou o número".
- **A folha 70.077 sumiu e ninguém sabe dela:** na aba Folhas do bloco, Extraviada, com a observação do que aconteceu.
- **A gráfica mandou o lote 2027 com um buraco:** o pedido era da 80.001 à 90.000 (200 blocos), mas vieram da 80.001 à
  85.000 e da 90.001 à 95.000. A Tesouraria Geral marca a chegada com as duas faixas: são criados 200 blocos, os 100 do
  meio ficam como pulados e a última faixa aparece como fora do pedido.
- **A congregação Monte Exemplo mudou de bloco no meio:** devolve o bloco com 20 folhas em branco. A Tesouraria Geral
  registra a entrada **Parcial**; as 20 folhas voltam livres para outra entrega.
