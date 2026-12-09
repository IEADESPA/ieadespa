# Histórico de mudanças (CHANGELOG)

As mudanças que a Igreja percebe, em linguagem simples, da mais nova para a mais antiga.

O histórico anterior a 01/12/2026 continua no Git (`git log`) e no plano ([`docs/plano/`](docs/plano/INDICE.md)).

## 09/12/2026

- **Site em dia (#136):** as 9 atualizações de peças do site, que o robô do GitHub tinha aberto uma a uma, entraram
  num pedido só. O site foi publicado e passou nos testes contra o site no ar. Nada muda para quem o visita.
- **Robô de atualizações (#138):** a cada semana, as atualizações pequenas chegam num pedido só, um para o site e um
  para as ações do GitHub. As grandes, que podem quebrar alguma coisa, continuam vindo uma a uma.

## 03/12/2026

Nada novo no ar hoje; o que segue está em teste na homologação, para ele conferir antes da produção.

- **O plano da FASE 10 foi refeito** (#121) com o que de fato aconteceu; o texto antigo ficou como registro.
- **Login com senha própria (#120), em teste:** a pessoa entra com a matrícula e uma senha que o navegador guarda; o
  aparelho fica lembrado; nada de código por e-mail (o e-mail só no "esqueci a senha"). A Geral entra com a senha e a
  digital do aparelho. A senha provisória, a troca do telefone e do e-mail e a junção de fichas de quem tem cargo só
  pela própria pessoa ou pela secretaria do nível de cima; a Geral não se delega; o "Sair" sem internet termina quando
  a internet volta.
- **Finanças, tela nova "Deptos. e secretarias" (#86), em teste:** a Tesouraria Geral lança as entradas e as saídas
  de cada departamento e secretaria geral (com a nota na saída), o livro de cada um mostra o saldo, e o saldo de
  abertura dos 8 é conferido pelo Conselho Fiscal de uma vez.

## 01/12/2026

- **As Regras de Gestão de Projetos passam a valer.** O projeto ganhou os documentos de gestão:
  - [`docs/PROJETO.md`](docs/PROJETO.md): a fase, o % concluído, os marcos, o orçamento, os riscos e o plano de
    manutenção;
  - [`docs/DIAGNOSTICO.md`](docs/DIAGNOSTICO.md): o que já existe, o que falta e o plano de correção;
  - [`docs/gestao/MUDANCAS.md`](docs/gestao/MUDANCAS.md): as mudanças de escopo já decididas;
  - [`docs/gestao/TEMPO.md`](docs/gestao/TEMPO.md) e [`docs/gestao/RETROSPECTIVAS.md`](docs/gestao/RETROSPECTIVAS.md).
- **A partir de agora, o código vai à produção só por pull request,** com a cópia do banco antes de qualquer migração
  e o plano de volta escrito. Os documentos continuam indo direto para a `main`.
- **Ficha da pessoa:** um campo maior que o permitido mostra o que corrigir, em vez de dar erro; as datas da ficha valem
  de 01/01/1900 em diante e são conferidas do mesmo jeito em qualquer horário do servidor; no PIN provisório, o aviso de
  que o e-mail não saiu aparece em destaque.
- **O envio automático ficou mais seguro (#96):** abrir um pedido de ida à produção só roda os testes; o banco da
  produção só muda no merge, depois da cópia do banco.
- **Login, parte 3, no ar (#76, #77):** os perfis de acesso, as cartas, a licença por candidatura e o PIN provisório.
- **Membros novo no ar (#102):** a casca nova, o cadastro, as fichas, as carteirinhas e o importador do sistema pago. As
  matrículas novas só começam depois da importação de 16 a 18/12. As telas antigas de Cartas e de Perda de Membresia
  saíram do menu; a carta de mudança nova vem com a #78.
- **Perfis de acesso (#103):** salvar um cargo com todas as funções (como o Secretário Geral e o Presidente) não dá
  mais erro 500; se a lista passar do tamanho que o sistema guarda, aparece o que fazer.
- **Membros (#104):** quem é da Secretaria Geral ou da área não vê mais a Sede com cadeado no painel; o nível geral
  aparece como "Sede administrativa" e pode ver o todo ou escolher uma congregação.
- **O botão "Quero me cadastrar" do site fica escondido até a importação do cadastro de membros;** quem abrir a página
  vê que o cadastro abre depois de 18/12.
