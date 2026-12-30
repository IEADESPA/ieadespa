# Quem só consulta o Financeiro

O **Secretário Geral** vê o Financeiro inteiro, mas não mexe no dinheiro: quem lança, fecha e paga é a Tesouraria Geral.
O **Presidente** continua lançando. O **pastor de área** vê, do mesmo jeito, só as congregações da área dele. [Voltar ao índice](README.md).

## O que muda

- A Secretaria Geral abre **Finanças** e vê o mesmo menu e as mesmas telas da Tesouraria Geral, de todas as
  congregações, **sem os botões de lançar, pagar e fechar**.
- Mesmo que alguém tente gravar por fora da tela, o sistema recusa: essa permissão só vale para ler.
- Na lista de permissões dos papéis, ela aparece como "Financeiro — ver, sem lançar, fechar nem pagar".

## Como cada tela fica

| Tela | O que a Secretaria Geral vê | O que não aparece |
| --- | --- | --- |
| Lançamentos | escolhe a congregação em **Vendo** e abre a planilha dela (o título "Lançamentos de Vila Exemplo", com "só consulta" embaixo), com os totais e o histórico de cada folha | Salvar, Lançar, Corrigir, desfazer a folha marcada |
| Dízimos por Pix | a lista dos Pix de cada congregação | Ligar, Excluir, Desligar |
| Repasses | escolhe a congregação em **Vendo** e vê os repasses e os recibos | Mandar, Aceitar e dar o recibo |
| Blocos de recibo | os blocos, as folhas e o livro de entrada e saída | Cadastrar lote, Registrar saída e entrada, marcar a folha |
| Caixa único | o livro do caixa e o fim do dia | Anotar: virou Pix |
| Saldos e saldos de abertura | os extratos e os saldos de abertura, com o comprovante | Lançar um saldo de abertura, Estornar |
| Saídas (as despesas) | a fila das despesas de todas as congregações | Aceitar, Não aceitar, Anotar o pagamento |
| Deptos. e secretarias | o painel e o livro de cada um | Lançar, Estornar |

## O pastor de área

Pelo cargo, o pastor de área abre **Finanças** e vê as **congregações da área dele**, só para ler (desde 30/12/2026):

- **Lançamentos:** toca numa congregação e lê a planilha dela, com o **nome** e o **valor** de cada dízimo e oferta, como a
  tesouraria da área. É informação reservada: não se comenta nem se repassa.
- **Repasses, Blocos de recibo, Dízimos por Pix, Saídas e relatórios:** os das congregações da área, sem nenhum botão de
  lançar, corrigir, mandar, autorizar ou pagar. O sistema também recusa quem tentar por fora da tela.
- **O que ele não vê:** as congregações das outras áreas e o que é só da Tesouraria Geral.
- **Se ele também é tesoureiro de uma congregação,** lança só nela; as outras da área continuam só para ler.

Quem liga e desliga é a Geral, em **Estrutura › Perfis de acesso › Pastor de área**: o Financeiro em **Só vê**. Quem já
estava com o sistema aberto precisa sair e entrar de novo. O **dirigente** e a **secretaria** da congregação veem só as
[Saídas](despesas-da-congregacao.md).

## Se quem consulta também cuida de uma congregação

Quem é dirigente, da tesouraria ou da secretaria de uma congregação cadastra as despesas dela: em **Saídas**, toque em **As
despesas de Vila Exemplo**. Veja [despesas-da-congregacao.md](despesas-da-congregacao.md).

## Exemplo

O Secretário Geral quer saber quanto a congregação Vila Exemplo lançou em janeiro de 2027: em **Finanças ›
Lançamentos**, escolhe Vila Exemplo em "Vendo" e lê os totais embaixo da planilha. Se achar algo errado, avisa a
Tesouraria Geral, que corrige com o motivo.
