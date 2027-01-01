# Quem só consulta o cadastro de membros

Um papel pode **ver** o cadastro de membros do seu lugar sem poder mudar nada. Por exemplo, o pastor de área acompanha
as fichas das congregações da área dele, mas quem cadastra e corrige é a secretaria. O acesso também pode valer só
**até um dia certo**, como 31/12/2027.

## Como a Geral dá esse acesso

1. Em **Catálogos › Papéis**, abra o papel (ou crie um) e marque **"Membros — só ver o cadastro (sem cadastrar,
   mudar nem excluir)"**. Não marque "Pessoas" no mesmo papel: "Pessoas" já inclui o ver e também deixa mudar.
2. Em **Permissões › Atribuir acesso a uma pessoa**, escolha a pessoa, o papel e o lugar (a área, por exemplo).

Ao salvar, o sistema pode pedir a **sua senha** de novo (ou a chave de acesso, para quem tem): ele pede quando a última
confirmação já tem mais de 10 minutos. Confirme, e ele salva sozinho. É assim ao mudar um papel, dar um acesso e criar
ou encerrar uma cadeira de órgão.

Para deixar a pessoa mudar o cadastro depois, basta marcar "Pessoas" no papel e desmarcar o "só ver". Quem já tem o
papel passa a mudar na próxima entrada.

## O que quem só vê encontra

- No **Membros**: o Painel, as Pessoas, as Transferências e a lista das Saídas, do seu lugar.
- A ficha abre inteira, com o CPF mascarado. O botão **Mostrar** do CPF não aparece.
- Não aparecem: Cadastrar, a fila de cadastros, o Abandono, os cuidados com o cadastro e os botões de mudar, decidir
  ou cancelar. Das Saídas, não abrem a carta nem o que fica guardado de quem saiu.
- Mesmo que alguém tente gravar por fora da tela, o sistema recusa. Também ficam fechados para quem só vê, até na
  Geral: o CPF inteiro, a carta, o certificado de apresentação, a importação e o PDF e o QR da credencial de outra
  pessoa. A própria credencial continua aberta.

## O prazo com o dia certo

Em **Permissões**, ao lado do "Duração do mandato (meses, opcional)", há o campo **"ou vale até"**. Ele aparece em
"Atribuir acesso a uma pessoa" e em "Conceder em lote".

- Escolha **os meses OU o dia**, não os dois. Sem nenhum dos dois, o acesso não vence.
- O acesso vale **até o fim daquele dia**, no horário de Belém. Se for 31/12/2027, ainda entra às 23h do dia 31 e,
  à meia-noite, o acesso acaba.
- Um dia que já passou é recusado com a mensagem "A data final do acesso (dd/mm/aaaa) já passou: escolha hoje ou um
  dia depois.". Hoje é aceito.
- No lote, o mesmo dia vale para todos. Se o dia estiver errado, ninguém do lote é gravado.

## Exemplo

A Geral quer que o pastor de área da Área Exemplo acompanhe as fichas até o fim de 2027. Primeiro, em Catálogos ›
Papéis, marca o "só ver" no papel **Pastor de Área**. Depois, em Permissões, escolhe o pastor, o papel, a Área Exemplo
e, em "ou vale até", o dia 31/12/2027. O pastor entra e vê as fichas das congregações da área. Se ele precisar
corrigir algo, pede à secretaria da congregação.
