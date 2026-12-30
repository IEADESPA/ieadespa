# POP — O lançamento do sistema (28/12/2026 a 05/01/2027)

- **Dono do processo:** o Presidente, com a Secretaria Geral.
- **Objetivo:** trazer os membros do sistema pago, pôr os cargos de 2027 e abrir o sistema em 01/01/2027, sem que ninguém
  fique sem entrar e sem dinheiro lançado errado.
- **Quando é executado:** uma vez só, de 28/12/2026 a 05/01/2027.
- **Entradas (documentos/dados necessários):** a planilha do sistema pago (`.csv`), já conferida; os saldos de cada conta em
  31/12/2026, com o extrato ou a planilha do fechamento; os blocos de recibo, os da gráfica e os que já estão nas congregações; a matrícula e a senha
  de quem é da Geral.
- **Passo a passo:** um dia por vez, nas seções abaixo. Faça na ordem. **Confira** antes de passar ao passo seguinte.
- **Saídas:** os membros no sistema, a diretoria de 2027 com acesso e o primeiro repasse com
  recibo.
- **Controles (quem confere/aprova):** cada passo tem o seu "Confira"; tudo o que se
  faz fica registrado, com quem fez e quando.
- **Indicador:** quantas pessoas com cargo entraram até 05/01 e quantos repasses de janeiro têm recibo.
- **Última revisão:** 30/12/2026, depois do ensaio da noite de hoje.

Os nomes dos exemplos são inventados. "A Geral" é quem tem o acesso da Secretaria Geral. "O suporte" é quem cuida do
sistema (a conversa principal, com o responsável). **"(a confirmar)"** marca o que o responsável ainda não respondeu.

**Em dezembro, quem faz o Financeiro é o Secretário Geral**, com o acesso de Finanças que ele já tem. O Tesoureiro Geral de 2027
ainda não entra: o cargo dele só começa em 01/01.

**Onde fica cada menu.** Em **Membros**, **Estrutura** e **Finanças**, o menu tem grupos. Na primeira vez eles vêm fechados: toque no
nome do grupo para abrir. Neste roteiro, "Estrutura › Diretoria › Termos de posse" quer dizer: o módulo, o grupo e a tela.

## Hoje às 19h, na ordem

A planilha chega hoje (30/12), até umas 16h. **Esta seção manda no dia de hoje;** as outras têm o detalhe de cada tela. "O suporte" não abre
a planilha: o comando dele mostra só números e nomes de congregação.

| Hora | Quem | O que faz | Confira | Leva |
| --- | --- | --- | --- | --- |
| Até 16h | O responsável | Põe a planilha `.csv` no computador dele, **sem abrir nem salvar no Excel** | Tem **Data de entrada** e **Forma de entrada**, se o sistema pago tiver | - |
| 16h | O suporte, no computador do responsável | Roda a conferência (o passo 1, abaixo) | O total bate; todas as congregações são reconhecidas | Menos de 1 minuto; ler juntos, 15 |
| Até 18h | O suporte | Publica o que já tem o sim do responsável, uma atualização por vez | "DEPLOY OK" em cada uma | - |
| 18h | O suporte | **Para de publicar** e avisa: "pode" | Nada em andamento | - |
| 18h | O Presidente e o Secretário Geral | Saem, entram com a matrícula e a senha, e **não tocam mais em Sair** | Os dois veem Membros, Finanças e Estrutura | 5 minutos |
| 18h15 | A Geral | Faz a prévia (o passo 2) | Os números são os da conferência | Até 1 minuto |
| 18h45 | O suporte | Faz a cópia do banco (o passo 3) | "Online" | Alguns minutos |
| 19h | A Geral | Confirma e traz as fichas (o passo 4) | O número de importados; três pessoas conhecidas | De 10 a 60 minutos |
| Depois | O suporte | Faz a segunda cópia do banco (o passo 5) | "Online" | Alguns minutos |
| Só então | A Geral | Põe os cargos, gera as senhas (o passo 6) | "Começa em 01/01/2027" | 2 minutos por pessoa |

**De 18h em diante ninguém publica nada,** ninguém manda comunicado e só a Geral usa o sistema.

### Passo 1: a conferência da planilha

1. O suporte põe os nomes das congregações ativas num arquivo de texto, um por linha, sem o "IEADESPA - ".
2. Na pasta do sistema: `node tools/ensaio-importacao/conferir-planilha.js planilha.csv congregacoes.txt`.
3. Leiam juntos (o detalhe está em "A conferência da planilha") e **anotem os quatro números:** pessoas, entram, ficam de fora, com a próxima
   matrícula. As duas linhas das contas do Presidente e do Secretário Geral ficam de fora na prévia: eles já têm ficha.
4. Precisa corrigir? No sistema pago, e exporte de novo. **Depois das 18h, não corrija mais: a importação passa para o dia 31.**

### Passo 2: a prévia

1. **Membros › Cuidados com o cadastro › Importar do sistema pago**, escolha a planilha e toque em **Conferir os números**. Nenhuma ficha é criada.
2. Compare com os números anotados. Só podem ficar de fora, a mais, as pessoas que já têm ficha.
3. **Demorou e deu erro?** Não escolha a planilha de novo. **Atualize a página** e abra a mesma tela: a prévia pode já estar pronta. Não
   está? Tente mais uma vez. Falhou de novo? Pare: o suporte leva a decisão ao Presidente. Nada foi criado.
4. Deu certo? **Deixe a prévia aberta.** Não toque em **Descartar a prévia**.

### Passo 3: a cópia do banco e o tamanho

O banco **fica no plano de hoje (Basic)**; não se aumenta. O suporte, na conta da Igreja:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
az sql db list-usages --resource-group ieadespa --server srv-app-sql --name app-db-prod -o table    # o tamanho de antes: anotar
date -u +%Y-%m-%dT%H:%M:%SZ                                                                      # a hora de antes: anotar
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-importacao
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-importacao --query status -o tsv    # esperar "Online"
```

O limite do plano é de 2 GB. No ensaio, 6.000 pessoas aumentaram a cópia do banco em 16 MB, de 24 para 40: cabe com folga.

### Passo 4: a importação

1. Só com o "pode" do suporte. Marque **Conferi os números** e toque em **Confirmar e trazer as fichas**. O sistema pede a senha.
2. **Não feche a tela nem deixe o notebook dormir.** No ensaio, no computador, 6.000 pessoas levaram 2 minutos. Na internet leva mais, e
   **ainda não foi medido**: a conta dá de 10 a 60 minutos.
3. Parou no meio? **Continuar a importação**, até três vezes: ninguém entra duas vezes. Passou de 90 minutos? Pare e chame o suporte.
4. Confira o número de importados e três pessoas conhecidas. Toque em **Baixar a lista do que aconteceu (sem CPF)**.

### Passo 5: a segunda cópia

Os mesmos comandos do passo 3, com o nome `app-db-prod-antes-cargos`. Anote de novo o tamanho. Se um cargo der errado em massa, volta-se a
esta cópia, sem importar outra vez. As duas se apagam depois de 7 dias.

### Passo 6: os cargos, as senhas e o termo

**A ordem.** Hoje não precisa pôr todo mundo:

1. O Presidente põe o Secretário Geral, e o Secretário Geral põe o Presidente.
2. O Tesoureiro Geral, os três titulares do Conselho Fiscal e os outros cargos da Geral.
3. Os pastores de área.
4. Os dirigentes.
5. O tesoureiro e o secretário das congregações que já lançam no culto de 03/01. Os das outras, o próprio dirigente põe a partir de 01/01.

**Cada pessoa, do começo ao fim:**

1. **Abra o cargo.** Em **Quem**, escreva parte do nome e toque na pessoa. Onde fica cada cargo está em "À noite: os cargos".
2. **Preencha o que falta ali mesmo:** a situação, como entrou e **quando entrou**. Confira a data com a pessoa: dela se contam os 90 dias.
3. **Confira Começa em 01/01/2027** e toque em **Completar a ficha e pôr no cargo**. Com a ficha já completa, o botão se chama **Dar a posse**
   ou, no dirigente, **Pôr o dirigente**.
4. **Gere a senha provisória** na ficha da pessoa e entregue em mãos. São 8 letras com um hífen no meio; vale 7 dias e uma vez só.
5. **A pessoa, no celular dela,** entra, cria a senha e aceita o termo em **Minha vida na igreja**. O início não avisa do termo: diga onde fica.
   Quem não usa celular cria a senha no computador da secretaria e aceita em **Termos de posse › Aceite no balcão**.

**Quanto tempo** (estimativa): 2 minutos da Geral por pessoa, com a senha; 60 pessoas, umas 2 horas. A pessoa leva uns 5 minutos no
celular dela, e pode ser amanhã. **O termo precisa estar aceito para o acesso começar em 01/01.** Os cargos da Geral não têm termo.

**A reserva: a fila.** A tela do cargo não deixou completar? Então complete antes em **Membros › Painel executivo › Arrolamento
a completar**, uma congregação por vez, em ordem de matrícula, com **Pular esta** em quem não está na lista. É mais demorado: uns 5 minutos por
congregação, 30 na Sede, quase 4 horas para 45. Nesse caso, hoje só os itens 1 a 3 da ordem; os dirigentes ficam para amanhã.

| Apareceu hoje à noite | O que fazer |
| --- | --- |
| "Ainda não pode. ... O cargo pede 90 dias de membro" | A data está certa? Então espere: a tela diz a partir de quando. Hoje só passa quem entrou até **01/10/2026**, mesmo com o cargo começando em 01/01. Data errada, corrija na ficha |
| "Em Órgãos, a cadeira de ... ainda está com ... Encerre a cadeira lá" | Há uma cadeira de 2026 aberta com **outra pessoa**. Em **Estrutura › Órgãos › Cadeiras (Assentos)**, ache a linha, toque em **Encerrar**, escreva "Fim do mandato de 2026" e confirme. Volte e ponha a de 2027: entra na hora. Encerrar a cadeira **não tira o acesso** de ninguém, mas ela acaba hoje: se a pessoa ainda precisa dela até amanhã, deixe os dois passos para 01/01 |
| A mesma situação, e na cadeira está a **mesma pessoa** | Não precisa fazer nada: o cargo de 2027 entra |
| Pôs num cargo da Geral, e o painel continua dizendo "vago" | Leia a linha: "começa em 01/01/2027". Está salvo. **Não toque de novo em Preencher:** a data viria com o dia de hoje, e a pessoa ganharia o acesso na hora |
| A pessoa é de outra congregação | Transfira primeiro. Feito pela Geral, vale na hora |
| A pessoa tem duas fichas | Junte primeiro, em **Fichas repetidas** |

**Pare e chame o suporte** se os números não baterem, se a tela der erro mais de três vezes ou se as fichas vierem com dados trocados.
**Não deu para importar hoje?** Passa para o dia 31, com os mesmos passos.

## As regras que valem todos os dias

1. **Não existe lista de quem vai entrar.** Quem tem cargo entra pelo cargo, e o cargo se põe na tela.
2. **A ficha se completa antes do cargo.** Quem veio da planilha está com o "arrolamento a completar". Dá para completar na própria tela de
   pôr no cargo; a fila do painel é a reserva.
3. **O cargo é de quem é membro daquela congregação.** De outra congregação, transfira **antes** de pôr no cargo: depois, é preciso
   tirar do cargo para transferir.
4. **Ninguém põe a si mesmo.** O Presidente põe o Secretário Geral, e o Secretário Geral põe o Presidente.
5. **Em "Começa em", escolha 01/01/2027.** Todo cargo acaba em 31/12 do ano em que começa: o cargo que começar em 30/12/2026
   acaba no dia seguinte.
6. **A primeira senha não depende de e-mail:** a secretaria gera e entrega em mãos. Quem já criou a senha não precisa de outra:
   gerar uma nova apaga a senha de agora e tira a pessoa do sistema.
7. **Cada pessoa digita a própria senha.** Ninguém anota nem manda senha em grupo.
8. **A ordem de cada pessoa:** junte as fichas repetidas **antes** de completar e de pôr no cargo; transfira **antes** do cargo;
   complete a ficha; e só então ponha no cargo.
9. **Reuniões no sistema, por enquanto, não.** O cargo posto na Estrutura dá o acesso. Mas a reunião ainda não lê esse
   cargo: ela só lê os nomes de **Estrutura › Órgãos**, na parte **Cadeiras (Assentos)**. Sem os nomes lá, ela conta a igreja toda e marca
   falta em quem não é do órgão. Por isso:
   - **Diretoria e Conselho Fiscal:** não abra reunião no sistema. Faça a ata no papel até o suporte avisar que o conserto saiu (#282 e
     #227). Pôr o nome também em Órgãos não resolve: com o cargo já posto na Estrutura, o sistema recusa.
   - **CEI:** só abra depois de pôr os nomes de 2027 em **Órgãos Centrais**, na página do CEI: a matrícula, o cargo da lista e **Adicionar**.
   - **Conselho Consultivo:** ainda não tem página própria. Fale com o suporte antes de pôr os nomes e de abrir a reunião.
10. **De 30/12 a 03/01, nenhum comunicado por e-mail.** O código de quem entra sai pelo mesmo envio, que tem limite por hora. Um
    comunicado para muita gente segura os códigos. Avise pelo celular ou no culto.

## 28/12, segunda-feira: conferir se está tudo pronto

Este dia já passou, e a planilha ficou para 30/12. **O que faltou se faz hoje, em "Hoje às 19h, na ordem".** Neste roteiro, "a planilha de 28/12" e "a prévia de 28/12" são as últimas,
mesmo que tenham ficado para o dia 29. A permissão do banco foi conferida em 28/12: "PERMISSAO OK".

| Quem | O que faz | Confira | Se der errado |
| --- | --- | --- | --- |
| O suporte | Roda a conferência da permissão do banco, na produção | A última linha diz "PERMISSAO OK" | "FALTA O ALTER": a importação pode ir; só juntar fichas espera |
| O Presidente e o Secretário Geral | Saem e entram de novo, com a matrícula e a senha | Os dois veem Membros, Finanças e Estrutura | **Pare** e chame o suporte: sem os dois, não há importação |
| O suporte | Confere, na produção, até quando vale o acesso do Presidente e do Secretário Geral. Nenhuma tela mostra essa data | Nenhum dos dois acaba em 31/12/2026 | Um acerta o acesso do outro, hoje: **Administração de Acesso › Permissões › Editar**, com a data nova em **ou vale até** |
| A Geral | Em **Estrutura › Só a Geral › Áreas e números**, confere as congregações, e abre a que faltar | A lista está completa, com os nomes certos | Abrir uma congregação faz todos os outros entrarem de novo: é normal. A congregação nova já pode receber saldo na hora |
| Quem tem a planilha | Exporta a planilha do sistema pago em `.csv`, **depois** de conferidas as congregações. **Não abra nem salve a planilha no Excel.** Daí em diante, ninguém muda mais nada no sistema pago, a não ser para corrigir a planilha | A data do arquivo é a de hoje | Alguém mudou algo, ou abriu e salvou no Excel: exporte de novo e refaça as duas linhas de baixo. Só sai em Excel (`.xlsx`)? Não abra: o suporte converte |
| Quem tem a planilha | Confere a planilha no próprio computador, com o suporte (veja "A conferência da planilha") | Todos os nomes de congregação são reconhecidos, e poucas pessoas perdem algum dado | Corrija antes do dia 30, como em "Se a planilha precisar de correção" |
| A Geral | Faz a **prévia de verdade** em **Membros › Cuidados com o cadastro › Importar do sistema pago**, **sem confirmar**, anota os números e toca em **Descartar a prévia** | Os números batem com os da conferência. A prévia não cria ficha | **Pare** se o total for outro ou se aparecer um dos avisos de "Pare, sem confirmar" (30/12) |
| O suporte | Olha, na produção, as telas Importar, Completar o arrolamento e a ficha | As três abrem e mostram o esperado | Conserta antes do dia 30, ou escreve o contorno aqui |
| O Secretário Geral | Em **Finanças › Tesouraria do dia a dia › Blocos de recibo**, cadastra o lote da gráfica e marca a chegada | Os blocos aparecem em **Os lotes** | Faixa errada: **Desfazer a chegada** e marcar de novo |

**O sistema pago continua contratado** até a importação dar certo, a primeira semana passar e os que ficaram de fora estarem
cadastrados. Fica só para consulta: é o único lugar para conferir uma ficha. Quem chegar à igreja depois da exportação se cadastra no
sistema novo, depois da importação.

### A conferência da planilha

Ela roda no computador de quem tem a planilha. Não usa internet nem o banco, e não mostra nome, CPF, celular nem e-mail de ninguém.

1. A Geral copia, de **Estrutura › Só a Geral › Áreas e números**, só as congregações **ativas**. O suporte põe num arquivo de texto, um nome por
   linha, sem o "IEADESPA - ".
2. O suporte roda, na pasta do sistema: `node tools/ensaio-importacao/conferir-planilha.js planilha.csv congregacoes.txt`.
3. **Leiam juntos o resultado:**
   - **o total** de pessoas, quantas entram e quantas ficam de fora, com o motivo;
   - **as congregações que não estão na lista.** A tela da importação só diz quantas são; é aqui que aparece **qual** é;
   - **o dado que se perde.** Quem tem a data, o celular ou o CPF escrito de um jeito que o sistema não lê entra **sem esse dado**, e a
     tela da importação não diz quantos são. Exemplos: "05/03/80" (o ano com dois números), "98888-7777" (sem o DDD) e
     "9,19889E+10" (o Excel estragou o número).
4. Muita gente no mesmo motivo quer dizer coluna errada ou planilha estragada pelo Excel: exporte de novo e confira outra vez. O limite
   é de 2 em cada 100 pessoas por motivo.
5. A prévia e a importação se fazem nesse mesmo computador, com esse mesmo arquivo.

A conferência não vê o que já está no sistema. Por isso a prévia pode deixar algumas pessoas a mais de fora: as que já têm ficha.

### As colunas da situação e do endereço (#340)

São opcionais. A planilha sem elas entra como sempre: todos com o arrolamento a completar.

| Coluna | O que se escreve |
| --- | --- |
| SITUAÇÃO | EM COMUNHÃO, SEM COMUNHÃO ou CONGREGADO |
| DATA DE ENTRADA | dia/mês/ano, a data verdadeira. Congregado: vazia |
| FORMA DE ENTRADA | BATISMO, CARTA, RECONCILIAÇÃO ou ACLAMAÇÃO. Congregado: vazia |
| DATA DE BATISMO | dia/mês/ano, se houver |
| RUA, NÚMERO, COMPLEMENTO | como estão ("S/N", "QD99 LT99") |
| BAIRRO, CIDADE, UF | o bairro só entra com a cidade e a UF juntas (UF: PA) |
| CEP | os 8 números |

- **Entra completa** a ficha com a situação e, para o membro, com a data e a forma de entrada. **Faltou algo?** Entra a completar, com o
  que veio, e a lista diz o motivo.
- **A possível ficha repetida** entra sempre a completar: a secretaria confere antes.
- **O endereço** não impede ninguém de entrar: a parte que não serve fica de fora, com aviso.
- **Na prévia,** confira a frase "fichas entram já completas": os números batem com os da planilha?

**Se a planilha precisar de correção**, siga esta ordem. **Nunca abra nem salve a planilha no Excel:** ele estraga o celular, o CPF e a
data, a pessoa entra sem o dado, e os totais da prévia continuam iguais.

1. Corrija **no próprio sistema pago** e exporte de novo.
2. Não dá para corrigir lá? O suporte corrige o arquivo **como texto**, sem o Excel.
3. Depois de **qualquer** correção, por menor que seja, rode de novo o `conferir-planilha.js`. **Só então** faça a prévia de novo.

A planilha que passar na conferência e na prévia fica separada. **É ela, sem nenhuma mudança, que entra em 30/12.**

### Onde guardar a planilha e a lista, e quando apagar (a confirmar)

As duas têm dado pessoal e não vão por e-mail nem por conversa. A lista é a que se baixa no fim da importação. A proposta:

- **Onde:** só no computador do responsável.
- **Quando apagar:** depois da primeira semana de janeiro, quando tudo estiver conferido e os que ficaram de fora, cadastrados. Apague
  também da Lixeira, com as versões antigas da planilha.

## 29/12, terça-feira: folga para acertar

Este dia também já passou. O que segue valendo está em "Hoje às 19h, na ordem".

- **O suporte publica hoje as últimas atualizações** e confere, uma por uma, se estão no ar. A partir da noite, nada mais se publica até a
  importação terminar. **Uma ficou de fora?** O suporte avisa, porque este roteiro conta com todas.
- **Depois da última atualização,** o Presidente e o Secretário Geral saem e entram de novo, no aparelho que vão usar amanhã,
  com a matrícula e a senha. O sino pode avisar que a conta entrou num aparelho novo: são eles mesmos.
- **Faça a lista de quem vai ter cargo,** a partir da planilha: a Geral, os pastores de área e as congregações que começam em janeiro.
  Ponha **uma congregação por vez, em ordem de matrícula, da menor para a maior**. É nessa ordem que o sistema mostra as fichas para
  completar, e ele não deixa procurar pelo nome.
- **Veja os cargos da Geral** em **Estrutura › Só a Geral › Perfis de acesso**, tocando em cada cargo. Já tem alguém de 2026? O de 2027 só se põe em
  01/01 (veja "Cargo da Geral que já tem alguém", em 30/12).
- **Veja também as cadeiras de 2026** em **Estrutura › Órgãos**, na parte **Cadeiras (Assentos)**. Se a cadeira da Diretoria ou do Conselho
  Fiscal está aberta com **outra pessoa**, o sistema não deixa pôr a de 2027. Se quem está lá é a mesma pessoa, não precisa fazer nada.
- Resolva o que ficou de ontem. Não deixe congregação nova, nome de congregação nem planilha para o dia 30.
- **Vai ou não vai:** à noite, o Presidente decide. **Só vai** se os dois da Geral entram, a planilha está conferida, a prévia
  de 28/12 bateu e a lista de congregações está completa. Se faltar um desses, a importação passa para o dia 31.

## 30/12, quarta-feira: a importação e os cargos

**Antes de começar, os combinados do dia:**

- **A planilha é a que passou na conferência, sem nenhuma mudança: não abra nem salve no Excel.** Precisou corrigir? Siga "Se a planilha precisar de
  correção" (28/12) inteiro, com a conferência de novo. Se não der tempo, a importação passa para o dia 31.
- **Congregação que falta (a confirmar):**
  - **Antes de tocar em Confirmar:** pare. A Geral abre a congregação, e a prévia é refeita com a mesma planilha. Quem estiver dentro do
    sistema cai e entra de novo, menos quem abriu. Nada se perde: nenhuma ficha foi criada ainda. Os números da
    prévia nova mudam só no que era dela. A congregação nova já pode receber saldo na hora.
  - **Depois do Confirmar, até terminar:** ninguém abre nem muda congregação. Se outra pessoa fizer isso, quem está importando cai, e a
    importação para no meio.
- **O suporte não publica nada durante a importação:** nenhum push na `main`, nem de documento. Publicar pode interromper a
  importação no meio.
- **Enquanto a importação roda, ninguém mais usa o sistema.** O que for gravado nessa hora espera ou falha.
- **O Presidente e o Secretário Geral entram cedo,** antes de todos. Deixam marcado **Lembrar este aparelho** e **não tocam em Sair**: assim
  não dependem de código por e-mail no meio do dia. Se o sistema pedir a senha de novo, é normal.
- **Nenhum comunicado por e-mail,** de hoje a 03/01 (regra 10).

### A importação, passo a passo

1. **O suporte anota a hora** (é o ponto de volta) e confirma que a cópia do banco está feita. Não comece sem isso. O banco fica
   no plano de hoje, sem aumentar.
2. A Geral abre **Membros › Cuidados com o cadastro › Importar do sistema pago**, escolhe a planilha já conferida e toca em **Conferir os números**. Aparece a
   prévia; nenhuma ficha foi criada ainda.
3. **Confira a prévia:** os números são os da conferência? Apareceu congregação que não foi achada? As linhas que
   ficam de fora têm motivo que faz sentido?
4. Marque **Conferi os números** e toque em **Confirmar e trazer as fichas** (o botão diz quantas). O sistema pede a senha de novo. **Não feche a tela** até terminar.
5. **Confira:** o número de importados; depois, abra três pessoas conhecidas em **Membros › Pessoas** e veja o nome, a
   congregação e o nascimento.
6. Toque em **Baixar a lista do que aconteceu (sem CPF)** e guarde só no computador do responsável **(a confirmar)**. Ela traz quem
   ficou de fora **e também quem entrou com algum aviso**.
7. O suporte faz uma **segunda cópia do banco**, antes do primeiro cargo. Se o erro for só nos cargos, volta-se a
   ela, sem importar de novo.

**Pare, sem confirmar, se:**

- a prévia avisar sobre a "maior matrícula do sistema";
- a prévia avisar que uma matrícula está **"muito acima das outras"**. Pode ser um número digitado errado no sistema pago. Se
  entrar assim, **todo cadastro novo continua a partir dela, para sempre**. Exemplo: a última é a 6.120 e uma pessoa está com a 61.200;
  o próximo membro receberia a 61.201. Confira no sistema pago a linha que o aviso mostra. Está errada? Siga "Se a planilha precisar de
  correção" (28/12), sem o Excel;
- a prévia avisar que uma congregação não foi achada. Falta no sistema? A Geral a abre, e a prévia é refeita. O nome está diferente na
  planilha? É correção da planilha;
- o total for diferente do da planilha, ou muita gente ficar de fora pelo mesmo motivo.

**Pare e chame o suporte se, depois de confirmar:**

- a tela der erro mais de três vezes seguidas, ou passar de 90 minutos. Se ela só parou no meio, abra de novo e toque em
  **Continuar a importação**: ela segue de onde parou;
- as três pessoas estiverem com dados trocados. **Não ponha nenhum cargo:** é o caso de voltar (veja "Quando voltar atrás").

**Os botões da tela, e quem decide:**

| O botão | O que ele faz | Pode tocar? |
| --- | --- | --- |
| **Descartar a prévia** | Tira a planilha do sistema. Nenhuma ficha foi criada | Sim. Depois, escolha o arquivo de novo |
| **Continuar a importação** | Segue de onde parou. Ninguém entra duas vezes | Sim, até três vezes |
| **Deixar essas linhas de fora e continuar** | Aparece quando o sistema recusa 5 linhas seguidas. As pessoas da lista na tela ficam de fora, e o resto segue | **Só com o suporte.** Anote as linhas antes. Se as seguintes também não entrarem, pare |
| **Descartar a importação** | Aparece só quando ninguém entrou ainda. Tira a planilha e volta ao começo | **Só com o suporte** |

A importação é **uma vez só**. Depois dela, gente nova se cadastra em **Membros › Cadastrar**.

**Leia a lista que você baixou** pela coluna **O que acontece**:

- **"Não entra":** a pessoa ficou de fora. Só estas se cadastram à mão, pela tabela de baixo. A congregação delas se vê na planilha.
- **"Entra":** a pessoa **já tem ficha**, com um aviso (por exemplo, entrou sem o celular). **Não cadastre de novo:** complete a ficha.

No sistema, a parte de quem ficou de fora se apaga sozinha em 90 dias.

| Quem | Quem cadastra, e quando |
| --- | --- |
| Quem vai ter cargo em 01/01 | A Geral, hoje à noite, **antes** de pôr no cargo |
| Os outros | A secretaria da congregação, a partir de 01/01, quando ela tem o acesso. A Geral passa a ela, em mãos ou por telefone, só os nomes da congregação dela |
| "A matrícula já é de uma ficha do sistema" | Ninguém cadastra de novo antes de abrir essa ficha. Se for a mesma pessoa, complete a ficha. Se for outra, cadastre: a pessoa recebe um número novo |
| O mesmo nome de outra pessoa | Confira se é a mesma. Se não for, corrija o nome (o nome completo não repete) e cadastre |

No cadastro, escreva a **data de entrada verdadeira**, a do sistema pago: é dela que se contam os 90 dias para ter cargo.

### À noite: os cargos, nesta ordem para cada pessoa

1. **Ache a pessoa** em **Membros › Pessoas**, pelo nome ou pela matrícula. Antes de completar:
   - ela tem **duas fichas?** Junte em **Membros › Cuidados com o cadastro › Fichas repetidas**: **Comparar** e **Juntar as fichas**. Não
     apareceu na lista? Toque em **Marcar duas fichas**;
   - está na **congregação errada?** Transfira em **Membros › Movimentações › Transferências**. Feita pela Geral, vale na hora.
2. **Complete a ficha** dela: a situação, como entrou e quando entrou. Faça isso na própria tela do cargo, no passo 3. **Só se a tela
   não deixar,** use a fila, que não tem busca pelo nome:
   - abra **Membros › Painel executivo** e escolha a **congregação** no alto da tela;
   - no cartão **Arrolamento a completar**, toque em **Completar, uma por uma**;
   - as fichas vêm **por matrícula, da menor para a maior**. A tela diz quem é a próxima. Não está na sua lista? Toque em **Pular
     esta**;
   - está na lista? Preencha e toque em **Completar e ir para a próxima**;
   - **faça a congregação inteira de uma vez,** com a lista de 29/12 na mão. Passou da pessoa sem querer? No fim, a fila volta ao começo.

   Quem tem menos de 90 dias de membro ainda não pode ter cargo; a tela diz a partir de quando.
3. **Ponha no cargo.** Em **Quem**, escreva parte do nome, toque na pessoa e preencha o que falta ali mesmo. **Confira se Começa em está
   em 01/01/2027** e toque em **Completar a ficha e pôr no cargo** (com a ficha já completa, **Dar a posse** ou, no dirigente, **Pôr o
   dirigente**). Se aparecer "Este cargo acaba em 31/12/2026.", a data está errada: troque. O caminho depende do cargo:
   - **dirigente e pastor de área:** **Estrutura › Diretoria › Diretoria e cargos**, **Pôr o novo**;
   - **secretário, tesoureiro e os outros da congregação:** **Estrutura › Igrejas › Ficha da congregação**. Escolha a congregação em
     **Vendo:**, abra a parte **Diretoria** e toque em **Preencher**;
   - **os outros da área:** toque na área, em **Estrutura › Só a Geral › Áreas e números**, e depois em **Preencher**;
   - **cargo da Geral,** com o Tesoureiro Geral e os titulares do Conselho Fiscal: **Estrutura › Painel da estrutura**, no quadro
     **Precisa de você**. Toque em **Ver todos** e desça até o fim da lista. Ache, por exemplo, "Tesoureiro Geral vago", e toque em
     **Preencher**.
4. **Gere a primeira senha.** Na ficha da pessoa, **Senha para entrar › Gerar a senha provisória › Gerar agora**. Ela aparece uma
   vez, vale 7 dias e serve uma vez só ([POP da senha provisória](POP-senha-provisoria.md)). Quem já tem cargo marcado
   recebe da Geral. Entregue em mãos ou por telefone, nunca em grupo. **Não gere para quem já criou a senha.**
5. **A pessoa entra** e cria a senha dela. Em **Minha vida na igreja**, no cartão **Termo de posse para aceitar**, toca em **Ler e aceitar**.
   Lê as três partes, marca a frase, **digita a própria senha** e toca em **Assinar as 3 partes**. A tela avisa que o acesso vale a
   partir de 01/01/2027. Quem não tem celular aceita na secretaria: **Estrutura › Diretoria › Termos de posse › Aceite no balcão**.
   Os cargos da Geral não têm termo para aceitar: a pessoa só cria a senha.

**O Tesoureiro Geral e o Conselho Fiscal se põem só na Estrutura,** como os outros. O acesso vem com o cargo, em
01/01. Não é preciso mexer em Permissões. Duas regras: quem é da Diretoria não pode ser do Conselho Fiscal, nem quem é parente
até o 2º grau de alguém da Diretoria (marido ou mulher, filho, irmão, neto, sogro, cunhado). O
sistema só percebe o parentesco que está cadastrado: confiram vocês também.

**Cargo da Geral que já tem alguém:** se ele está ocupado até 31/12/2026, **não aparece como vago**, e a tela ainda não deixa pôr o de 2027.
Espere: em 01/01 ele aparece vago, e então se põe. Não tire a pessoa de 2026 por causa disso.

**Apareceu "espera a confirmação" no Painel da estrutura?** Alguém já estava nesse cargo antes da atualização. É a pessoa certa? Toque em
**Confirmar** e em **Sim, confirmar**. Não é? Toque em **Não é esta pessoa? Tirar do cargo**. Ninguém confirma a si mesmo: o Presidente
confirma o Secretário Geral, e o Secretário Geral confirma o Presidente.

**Comece por estes:** os da Geral que aparecem vagos (o Presidente e o Secretário Geral, um põe o outro; o Tesoureiro Geral; os três titulares do Conselho
Fiscal), os pastores de área e, em cada congregação que começa em janeiro, o dirigente, o secretário e o tesoureiro.

**Leve as senhas ao culto.** Gere antes as senhas provisórias de quem falta e entregue no culto, uma a uma, cada uma num papel dobrado, com
o nome por fora e **só a senha** por dentro. Só recebe a própria pessoa. Assim ninguém depende do e-mail. Sobrou papel? Guarde trancado ou rasgue e gere outra depois.

**Confira no fim do dia:**

- **os dirigentes e os pastores de área:** **Estrutura › Diretoria › Diretoria e cargos** (a virada para 2027);
- **todos os cargos das congregações e das áreas:** **Estrutura › Diretoria › Termos de posse**. Toque em **Termos guardados** (no celular, **Os
  termos guardados, de todos os anos**) e escolha o ano **2027**;
- **os cargos da Geral não aparecem nos termos.** Confira em **Estrutura › Só a Geral › Perfis de acesso**: toque no cargo e veja **Quem tem
  este cargo**. Tem de dizer "começa em 01/01/2027".

**Não estranhe:** em dezembro, a diretoria da congregação diz "vago" e mostra o **Preencher**, mesmo com o cargo salvo. Olhe a linha
do cargo: se ela diz que a pessoa **começa em 01/01/2027**, está salvo. Não preencha de novo.

**Pôs a pessoa errada?** Na diretoria da congregação ou da área, toque em **Tirar**. Num cargo da Geral, o **Tirar** fica em **Perfis de
acesso**, em **Quem tem este cargo**. Escreva o motivo e confirme em **Sim, tirar do cargo**.

| Apareceu | O que fazer |
| --- | --- |
| "Só quem está em comunhão pode tomar posse de um cargo." | Complete a ficha (passo 2) e tente de novo |
| "... transfira primeiro" | Faça a transferência em **Membros › Movimentações › Transferências** |
| Ao transferir: "... tem cargo em ...: Tire do cargo primeiro, na Estrutura, e depois faça a transferência." | Em **Estrutura**, na diretoria da congregação que o aviso diz, toque em **Tirar**, com o motivo. Depois transfira e ponha no cargo na congregação certa |
| Ao aceitar uma transferência: "É preciso tirar do cargo primeiro..." | A pessoa ganhou cargo depois do pedido. Tire do cargo e aceite, ou recuse o pedido |
| "... tem cargo da área ou da Geral: só a Secretaria Geral faz esta transferência." | A Geral transfere. O cargo continua, não precisa tirar |
| Ao juntar fichas: "Esta pessoa tem cargo em ...: Ao juntar, escolha a congregação ..." | Escolha a congregação que o aviso diz. Se a certa é a outra, tire do cargo, junte e ponha no cargo de novo. As duas fichas têm cargo, em congregações diferentes? Tire um deles |
| "As duas fichas têm datas de admissão diferentes: só a Secretaria Geral junta" | A Geral junta e escolhe a data verdadeira |
| "Membro desde: a data de entrada já está na ficha, e só a Secretaria Geral apaga ou põe uma data anterior." | A congregação avisa a Geral, e a Geral corrige a data na ficha |
| "A congregação desta pessoa mudou agora há pouco." | Alguém a transferiu nesse instante. Escolha a pessoa de novo |
| O cargo foi posto com começo em dezembro | Ele acaba em 31/12. Em 01/01, ponha a pessoa de novo; ela aceita outro termo |
| "Em Órgãos, a cadeira de ... ainda está com ... Encerre a cadeira lá antes de pôr outra pessoa." | Em **Estrutura › Órgãos**, na parte **Cadeiras (Assentos)**, toque em **Encerrar** na linha dessa pessoa e escreva o motivo. Depois ponha a de 2027. A de 2026 ainda precisa do cargo até 31/12? Deixe os dois passos para 01/01 |
| "... já está na Diretoria: ninguém acumula..." ou "... é parente até o 2º grau de ..." | A regra não deixa. Escolha outra pessoa |
| "Este cargo já foi preenchido. Veja a diretoria de agora." | Outra pessoa já pôs. Confira quem está no cargo |
| A senha provisória se perdeu ou venceu | Gere outra: a anterior deixa de valer |
| "Não chegou o código" do e-mail | Veja "Não chegou o código", logo abaixo |

### Não chegou o código

O código por e-mail serve para o **Primeiro acesso** e para o **Esqueci a senha**.

1. A pessoa olha a caixa de spam e espera alguns minutos. Pedir várias vezes não ajuda.
2. Está com pressa, ou não tem e-mail na ficha? **Dê a senha provisória.** Resolve na hora.
3. A Geral quer saber o motivo? Abra **Conformidade & Auditoria › Auditoria** e procure, na coluna **Ação**, **E-mail do código não saiu**. Achou?
   O e-mail não saiu, ou porque muita gente pediu ao mesmo tempo, ou por falha no envio: avise o suporte e use a senha provisória. Não
   achou? Confira o e-mail na ficha da pessoa.
4. A tela diz sempre a mesma frase, para qualquer pessoa: "o código **deve** chegar em poucos minutos". Ela não garante que o e-mail saiu.

**Quando a Microsoft aumentar o limite de e-mails** (o suporte já pediu e avisa quando sair), a Geral conta ao sistema, em
**Estrutura › Catálogos › Prazos (Estatuto/Regimento)**. São duas linhas novas, com **Adicionar** em cada uma:

| Sigla (copie igual) | Nome | Dias |
| --- | --- | --- |
| `CODIGO_ACESSO_EMAILS_POR_HORA` | E-mails do código por hora | O número que o suporte disser |
| `CODIGO_ACESSO_EMAILS_POR_MINUTO` | E-mails do código por minuto | O número que o suporte disser |

O campo se chama "Dias", mas aqui guarda a **quantidade de e-mails**. Vale na hora. **Não faça antes do aviso do suporte:** o sistema
tentaria mandar mais do que pode, e os códigos se perderiam. Se a Microsoft não responder, nada muda: use a senha provisória.

### Os blocos

**Os blocos que já estão com as congregações** (mesmo fora de sequência ou pela metade) se registram pelo número do recibo, uma congregação
por vez. Não passam pelo lote da gráfica. Peça a cada tesoureiro, antes, um recibo de cada bloco e o próximo em branco.

1. O Secretário Geral abre **Finanças › Tesouraria do dia a dia › Blocos de recibo** e toca em **Blocos que já estão na congregação**.
2. Escolhe a congregação e quem está com os blocos. Em dezembro, o tesoureiro novo ainda não está na lista: escolha **Outra pessoa (escrever
   o nome)** e escreva o nome dele.
3. Para cada bloco, digita **um recibo** dele e, se já começou, **o próximo em branco**. Exemplo: 60.180 e 60.180. O sistema mostra "60.151 a
   60.200 · começa no 60.180: 21 em branco, 29 usados antes do sistema". **+ outro bloco** abre mais uma linha.
4. Confere a faixa com o papel e toca em **Registrar**. Se uma linha estiver errada, nada é gravado, e o motivo aparece nela.

**Confira:** os blocos aparecem à direita, em **No sistema, com** a congregação. **Errou?** Toque em **Corrigir** no bloco e escreva o motivo: dá
enquanto nenhum recibo dele foi lançado. O bloco sem nenhum recibo em branco não se registra.

**O próximo em branco vale para 01/01.** Se a congregação ainda usar recibos em dezembro, depois do registro, toque em **Corrigir** e
registre de novo com o número certo, antes do primeiro lançamento de janeiro. Senão, o sistema vai pedir em janeiro os recibos de dezembro.

**Os blocos novos, que estão na Secretaria:** cadastre o lote da gráfica, marque a chegada e entregue cada bloco em **Livro de entrada e saída ›
Registrar saída**. O lote pode ser cadastrado depois: os blocos que já estavam com as congregações não se repetem.

## 31/12, quinta-feira: a virada

1. **Hoje não se lança saldo nenhum.** Todos os caixas abrem zerados em janeiro. O saldo que veio de dezembro entra depois, no fim de
   janeiro, como uma entrada comum, com o motivo "Saldo anterior".
2. O culto de 31/12 **não** entra como lançamento: o sistema novo começa em 01/01/2027.
3. **Até a meia-noite** ninguém tem o acesso do cargo posto na Estrutura, nem o Tesoureiro Geral e o Conselho Fiscal. Não é defeito:
   ele começa sozinho em 01/01.
4. **Falta entregar senha?** Leve as provisórias ao culto da virada.

**Com o caixa zerado,** a congregação já lança e manda o repasse; só a despesa comum espera entrar o primeiro dinheiro.

## 01/01, sexta-feira: o primeiro dia

**Primeiro, os da Geral.** O Presidente, o Secretário Geral, o Tesoureiro Geral e o Conselho Fiscal **saem e entram de novo**,
com a matrícula e a senha, em qualquer aparelho.

**Depois, os cargos da Geral que ficaram para hoje:** os que estavam ocupados até 31/12 aparecem vagos no **Painel da estrutura**. Ponha a
pessoa de 2027, com **Começa em** no dia de hoje.

**Se nem o Presidente nem o Secretário Geral conseguirem entrar, pare e chame o suporte.**

**Depois, cada um faz a sua primeira tarefa.** Quem já estava com o sistema aberto no dia 31 também sai e entra de novo.

| Quem | A primeira tarefa | Confira |
| --- | --- | --- |
| A secretaria da congregação | Acha uma pessoa em **Membros › Pessoas** e completa uma ficha | Só vê a congregação dela |
| O tesoureiro | Abre **Finanças › Tesouraria do dia a dia › Blocos de recibo** | Vê os blocos que estão com ele, e o começado diz quantos faltam |
| O dirigente | Abre a **Estrutura** e preenche um cargo vago | Vê a congregação dele |
| O pastor de área | Abre a **Estrutura** e **Membros** | Vê as congregações da área, sem mudar ficha |
| O Presidente e o Secretário Geral | Em **Estrutura › Diretoria › Termos para assinar**, assinam os termos aceitos. Esta tela só aparece para eles a partir de hoje | O número de "prontos" cai |
| O membro | Abre a própria ficha e a carteirinha | Com a ficha por completar, a carteirinha diz "Ficha em atualização pela secretaria" |

Quem não tem celular aceita o termo na secretaria, em **Estrutura › Diretoria › Termos de posse › Aceite no balcão**.

O suporte liga **hoje** o "Quero me cadastrar" do site, se a importação terminou sem pendência (#100). Não se liga antes: quem cuida da
fila de cadastros só tem o acesso a partir de hoje. Até lá, a página do site diz que o cadastro abre em breve.

| Apareceu | O que fazer |
| --- | --- |
| A pessoa entra, mas só vê "Minha vida na igreja" | Ela aceitou o termo? O cargo começou em 01/01? Então saia e entre de novo |
| "Matrícula ou senha incorreta, ou acesso bloqueado..." | Pare de tentar e peça outra senha provisória: ela destrava a pessoa na hora. Sem ela, a espera é de 15 minutos na primeira vez e cresce a cada novo bloqueio: 1 hora, 4 horas, 24 horas |
| Ninguém entra no Wi-Fi da igreja, mas entra pelo 4G | Muita gente errou a senha na mesma internet, e o sistema a segurou. Passem todos para a internet do celular, que funciona na hora. O Wi-Fi volta em 15 minutos na primeira vez; se travar de novo, em 1 hora, depois 4 e 24 horas. A senha provisória não destrava o Wi-Fi. **Para evitar: não ponha todo mundo para entrar ao mesmo tempo no mesmo Wi-Fi** |
| Alguém vê o que não devia | **Pare** o uso dessa conta e chame o suporte na hora |

## 02/01, sábado: a véspera do primeiro culto

Nada a lançar hoje. Cada titular do Conselho Fiscal entra em **Finanças** e confere que o menu dele abriu. O tesoureiro deixa o bloco de
recibo e a matrícula à mão para amanhã.

## 03/01, domingo: o primeiro culto

1. O tesoureiro abre **Finanças › Tesouraria do dia a dia › Lançamentos** e digita as folhas do bloco, **na ordem do papel**.
   No bloco que já estava em uso, a planilha começa no próximo recibo em branco; os de antes não se digitam.
   Está com mais de um bloco? No alto, toque em **Trocar de bloco** e escolha o que está usando no papel ("60.151 a 60.200 · próximo 60.180").
   Da próxima vez, vem aberto o usado por último.
2. Se aparecer "dízimo por Pix para ligar", escreva o recibo na próxima folha em branco, ligue o Pix a essa folha e volte à
   planilha.
3. **Confira:** o total da tela é o do papel e o do dinheiro contado. Só então toque em **Salvar**.
4. Errou? Corrija a folha na própria tela, antes de mandar o repasse.

## 04/01, segunda-feira: o primeiro repasse

1. O tesoureiro abre **Finanças › Pessoas e repasses › Repasses**, confere a conta, diz quanto leva em dinheiro, responde **Não** em "É o último
   repasse de janeiro?" e toca em **Mandar para a Geral conferir**.
2. O Tesoureiro Geral conta o dinheiro na frente da pessoa, confere cada Pix no extrato e toca em **Aceitar e dar o recibo**.
3. **Confira:** a congregação abre o recibo no próprio sistema.
4. O valor não bate? **Não aceite.** Contem de novo os dois.

## 05/01, terça-feira: a conferência da semana

- **O saldo:** a congregação confere em **Finanças › Contas e bancos › Caixa da congregação**. Exemplo: tinha 2.450,00; mandou 435,50; a
  parte da Geral é 261,30 (60%). O saldo fica em **2.624,20**. O exemplo é de congregação sem despesa fixa e que já tinha dinheiro no caixa; em janeiro, ele começa em zero. Se a Tesouraria Geral
  pagou o aluguel dela, o aluguel sai do repasse **antes** de dividir, e os 60% são só do que sobra.
- **Quem não entrou:** a Geral vê os termos ainda não aceitos em **Estrutura › Diretoria › Termos de posse** e procura cada pessoa. A senha
  provisória gerada em 30/12 vence em 06/01.
- **O Presidente decide** quais congregações começam na semana seguinte.
- **O sistema pago:** só se encerra o contrato com a importação certa, a primeira semana passada **e todos os que ficaram de
  fora cadastrados**. Até lá, é o único lugar para conferir os dados deles.

## Quando voltar atrás

Voltar é trocar o banco pela cópia de antes da importação. **Quem decide é o Presidente; quem faz é o suporte.** O sistema fica
fora do ar por cerca de uma hora, e **tudo o que foi feito depois da cópia se perde.**

| Quando | O que fazer |
| --- | --- |
| Em 30/12, antes de pôr cargos, com os dados trocados | Voltar à cópia, corrigir a planilha como em 28/12 (sem o Excel, com a conferência de novo) e importar no dia 31 |
| Em 30 ou 31/12, com cargos já postos | Só voltar se o erro pegar quase todo mundo. Poucas fichas erradas se corrigem à mão |
| De 01/01 em diante | **Não voltar o banco:** já há termo e dinheiro lançado. O erro se corrige na tela ou com um conserto |
| Uma atualização do sistema deu defeito | O suporte volta só a atualização. Os dados ficam |

**Se a importação não puder sair até 31/12:** o sistema não abre em 01/01. As congregações seguem no papel, com os blocos, e o
lançamento passa para a semana seguinte. O que foi anotado em janeiro se lança depois, no dia certo.

## O que ainda não dá, e o contorno

Situação de 30/12/2026, com as atualizações do dia no ar. Nada disto impede o lançamento.

| O que não dá | O contorno |
| --- | --- |
| Completar a ficha pela fila escolhendo a pessoa: a fila não tem busca | Completar na tela de pôr no cargo; a reserva é a lista em ordem de matrícula, com o **Pular esta** |
| Pôr o de 2027 num cargo da Geral ocupado até 31/12 | Pôr em 01/01, quando o cargo aparece vago |
| Em dezembro, o tesoureiro novo não aparece na lista de quem recebe o bloco | Escolher **Outra pessoa (escrever o nome)** |
| Em **Órgãos Centrais**, a composição da Diretoria e do Conselho Fiscal mostra "vago", mesmo com o cargo posto na Estrutura (#227) | Não adicione o nome lá. Veja quem está no cargo em **Perfis de acesso** |
| A reunião não lê os nomes postos na Estrutura (#282 e #227) | Diretoria e Conselho Fiscal: a ata no papel. CEI e Conselho Consultivo: pôr os nomes antes, como na regra 9 |
| O Presidente e o Secretário Geral não assinam os termos em dezembro | Assinar a partir de 01/01. O termo aceito pela pessoa fica guardado |

## A prova deste roteiro

**Em 30/12/2026, a noite de hoje foi ensaiada pela tela,** no notebook e no celular, com 6.000 pessoas inventadas: a conferência, a prévia, a
importação (5.885 entraram e 115 ficaram de fora, como previsto), completar a ficha pela fila, juntar, transferir, os cargos, a senha provisória, o
termo no celular e no balcão, e a virada. Às 23h30 de 31/12 ninguém tinha o acesso novo; às 00h02 de 01/01, saindo e entrando de novo, cada um
tinha o seu. Só atualizar a página não basta. Completar a ficha na tela do cargo (#325) ficou pronto depois e não entrou neste ensaio.

A sequência inteira foi ensaiada de novo em 28/12/2026, com todas as atualizações juntas, num banco de teste, com 300 pessoas inventadas e o
relógio de cada dia. As 88 conferências deram certo:
[`e2e-079-lancamento.js`](../../tools/e2e-localdb/e2e-079-lancamento.js). O ensaio prova as regras e as respostas do servidor;
não prova o desenho das telas nem o tempo da importação na nuvem. Os detalhes de cada tela estão nos manuais da
[Estrutura](../manual/estrutura/README.md), do [Financeiro](../manual/financeiro/README.md) e da
[secretaria](../manual/secretaria-da-congregacao.md).
