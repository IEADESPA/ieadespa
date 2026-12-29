# Os blocos e as folhas

Em **Finanças › Blocos de recibo**, a primeira tela do Financeiro. O bloco de recibo de papel tem 50 folhas numeradas, e
o sistema sabe onde cada bloco está e o que aconteceu com cada folha. [Voltar ao índice](README.md).

## O que muda

- **Toda folha precisa de destino:** lançada, cancelada, arrancada, extraviada ou inexistente (a gráfica não imprimiu).
- **Normalmente é automático:** a folha lançada na planilha de Lançamentos sai daqui sozinha. A aba Folhas é só para a
  exceção.
- **O bloco só fica com a Tesouraria Geral ou com a congregação.** A área pode levar o bloco, mas é só intermediária: o
  bloco nunca fica com ela.
- **O que vale é o número do recibo:** o bloco aparece pela faixa dos recibos dele ("70.051 a 70.100"). O número da capa não
  entra. Só as telas do lote da gráfica numeram os blocos, pela primeira folha.

A tela tem três abas: **Blocos**, **Folhas do bloco** e **Livro de entrada e saída**.

## 1. A aba Blocos

A lista dos blocos, em páginas de 40, com a procura **pelo número de um recibo do bloco** e as situações: **em uso**,
**esperando** (já chegou à congregação, mas ela ainda usa outro) e **fechado** (devolvido). A congregação vê os blocos
dela, em **Seus blocos**; a área, os das congregações dela; a Tesouraria Geral, todos.

**Bloco novo:** a congregação pede à Tesouraria Geral.

### Os blocos que já estão na congregação (só a Tesouraria Geral)

Quando o sistema começou, as congregações já tinham blocos em casa, fora de sequência e alguns pela metade. O botão
**Blocos que já estão na congregação**, na aba Blocos, registra esses blocos direto com ela, sem o lote da gráfica nem a
chegada. O que vale é o **número do recibo**: o da capa não é pedido.

1. Escolha a **Congregação** e **Quem está com os blocos** (alguém da liderança dela ou outra pessoa, escrita).
2. Em **Um recibo do bloco**, digite o número de qualquer recibo dele. O sistema mostra do primeiro ao último ("60.151 a
   60.200"): confira com o papel.
3. Se o bloco já começou, digite **o próximo em branco**. O lançamento começa nele, e os recibos de antes ficam "usados
   antes do sistema": não viram pendência nem entram em conta nenhuma. Bloco inteiro: deixe vazio.
4. Use **+ outro bloco** para os outros da mesma congregação (até 20 de cada vez, em qualquer ordem) e toque em
   **Registrar**. Ou entram todos, ou nenhum: a linha errada mostra o motivo (o recibo repetido, o bloco que já está com
   outra congregação, o próximo em branco que não é daquele bloco).

Ao lado aparecem os blocos que a congregação já tem no sistema. **Registrou errado?** Toque em **Corrigir** e escreva o
motivo: o registro sai e os números voltam para as linhas, para acertar. Só dá enquanto nenhum recibo do bloco foi
lançado, marcado ou ligado a um Pix.

Com mais de um bloco com recibo em branco, a tesouraria escolhe em qual lança, em **Trocar de bloco**
([lancar-dizimos-e-ofertas.md](lancar-dizimos-e-ofertas.md)); registrar outro bloco não muda o que está em uso. Na aba Folhas, os recibos de antes
aparecem em cinza, "usada antes do sistema", e não se marcam. O bloco volta à Tesouraria Geral como os outros. O **lote
da gráfica** pode ser cadastrado depois, mesmo que cerque esses blocos: eles ficam como estão, sem repetir recibo, e o
lote diz quantos "já estavam nas congregações".

### O lote da gráfica (só a Tesouraria Geral)

Os blocos novos entram no sistema pelo lote que a gráfica imprime. Quem cadastra, marca e desfaz a chegada é a
Tesouraria Geral, no computador: o botão **Cadastrar lote da gráfica** só aparece para ela, e não aparece no celular.
Quem só consulta o Financeiro não chega às telas do lote.

**Cadastrar o lote**, no botão **Cadastrar lote da gráfica** da aba Blocos:

1. Preencha os três campos: o **Ano (série)**, **Quantos blocos** e **A primeira folha** (o número impresso na 1ª
   folha do 1º bloco).
2. Em **O sistema calcula**, confira a conta (os blocos × 50 folhas), as folhas do lote e os blocos que serão
   criados. O bloco tem sempre 50 folhas: não se escolhe.
3. Toque em **Cadastrar o lote**. Os blocos entram "esperando a gráfica". Uma folha nunca repete de um lote para
   outro: se repetir, o sistema avisa antes de salvar.

Em **Os lotes**, embaixo, cada lote mostra quantos blocos chegaram e quantos foram entregues. **Marcar a chegada ›**
aparece enquanto não chegou o tanto que foi pedido; **Desfazer a chegada** aparece enquanto nenhum bloco do lote foi
entregue.

**Marcar a chegada** (quando o pacote da gráfica chega):

1. Confira a 1ª folha do 1º bloco e a última folha do último bloco de cada pacote. Em **As folhas que vieram de
   verdade**, digite **Da folha** e **Até a folha**: uma faixa para cada sequência. Nada vem preenchido: o sistema não
   adivinha o que veio. Se a gráfica pulou números, use **+ outra faixa**.
2. Em **Quando chegaram**, a data (já vem com hoje; no celular, vale hoje). A data não pode ser depois de hoje nem antes
   do dia em que o lote foi cadastrado. **Quem recebeu** é quem está no sistema.
3. Em **O que o sistema vê**, a régua mostra o que veio e o que foi pulado. A faixa que passa do pedido aparece como
   **fora do pedido**: ela vale se continuar logo depois do pedido, só até cobrir o que a gráfica pulou, e se não
   repetir folha de outro lote.
4. O botão **Confirmar a chegada e criar os blocos** só liga depois que as faixas conferem. Só os blocos que vieram são
   criados; os números pulados não viram bloco, e a folha pulada não pode ser lançada.

**O sistema recusa, antes de salvar** (a trava, decisão de 11/12/2026):

- a faixa que não começa no início de um bloco (folha terminada em 001 ou 051) ou não termina no fim de um (000 ou 050);
- a faixa que começa antes da primeira folha do pedido;
- mais blocos do que o lote pediu (somando o que já tinha chegado);
- a faixa fora do pedido que fica longe dele (por exemplo, um zero a mais: 600.001 no lugar de 60.001);
- as folhas 1 a 50 (seriam o bloco 0, que não existe) e o número com zero na frente (060.001).

**A gráfica mandou o resto depois** (o pedido veio em duas remessas, ou ela mandou os números que tinha pulado): toque
de novo em **Marcar a chegada ›** no mesmo lote e digite só a faixa que chegou agora. Os blocos dela são criados, e os
blocos da primeira remessa continuam como estavam, mesmo os que já foram entregues. Vale até o tanto pedido: se a gráfica
já tinha mandado, fora do pedido, blocos no lugar dos pulados, o lote já está completo e o sistema recusa o que passar dele.

Logo depois de confirmar, a tela **Os blocos que vieram** mostra os blocos pedidos, os criados, os números pulados, a
folha em que o próximo lote começa, a régua e a trilha do lote. Os blocos criados ficam na Tesouraria Geral, prontos
para a saída a uma congregação (a aba Livro de entrada e saída, abaixo).

**Desfazer a chegada** (digitou a faixa errada): em **Os lotes**, toque em **Desfazer a chegada** no lote. O sistema
pergunta antes; toque em **Desfazer a chegada** de novo para confirmar, ou em **Cancelar**. O lote volta a "esperando a
gráfica", como no cadastro: os blocos que chegaram voltam a esperar, os que vieram fora do pedido saem e os pulados
voltam a existir. Depois, marque a chegada de novo, com todas as faixas. Só se desfaz enquanto nenhum bloco do lote saiu
da Tesouraria Geral nem tem folha registrada; senão, o sistema diz qual bloco impede. Na trilha do lote (na tela **Os
blocos que vieram**), a chegada desfeita aparece com quem desfez e as faixas que saíram; a auditoria guarda o resto.

## 2. A aba Folhas do bloco: a folha que não foi usada

Escolha o bloco no seletor do alto ("70.051 a 70.100 · em uso"). Aparecem os 50 quadradinhos, com a legenda.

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

- **A congregação Vila Exemplo acabou o bloco 70.051 a 70.100:** a tesoureira Ana Modelo pede outro. A Tesouraria Geral registra a
  saída do bloco 70.101 a 70.150 para Vila Exemplo, entregue a Ana, e o livro mostra a entrega.
- **A congregação Vila Exemplo está com três blocos, um deles pela metade:** a Tesouraria Geral registra um recibo de cada
  um e, no que já começou, o próximo em branco, o 60.180. Em janeiro, Ana Modelo começa a lançar no 60.180.
- **O bloco veio da gráfica sem a folha 70.150:** a congregação marca a 70.150 como Inexistente, com a observação "a
  gráfica pulou o número".
- **A folha 70.077 sumiu e ninguém sabe dela:** na aba Folhas do bloco, Extraviada, com a observação do que aconteceu.
- **A gráfica mandou o lote 2027 com um buraco:** o pedido era da 80.001 à 90.000 (200 blocos), mas vieram da 80.001 à
  85.000 e da 90.001 à 95.000. A Tesouraria Geral marca a chegada com as duas faixas: são criados 200 blocos, os 100 do
  meio ficam como pulados e a última faixa aparece como fora do pedido.
- **A gráfica mandou o lote 2028 em duas vezes:** o pedido era da 100.001 à 105.000 (100 blocos), e primeiro vieram
  da 100.001 à 102.500. A Tesouraria Geral marca a chegada com essa faixa e já entrega blocos às congregações. Quando o
  resto chega, ela marca a chegada de novo no mesmo lote, com a faixa 102.501 a 105.000, e os 50 blocos são criados.
- **A congregação Monte Exemplo mudou de bloco no meio:** devolve o bloco com 20 folhas em branco. A Tesouraria Geral
  registra a entrada **Parcial**; as 20 folhas voltam livres para outra entrega.
