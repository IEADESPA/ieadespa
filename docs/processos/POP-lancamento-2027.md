# POP — O lançamento do sistema (28/12/2026 a 05/01/2027)

- **Dono do processo:** o Presidente, com a Secretaria Geral.
- **Objetivo:** trazer os membros do sistema pago, pôr os cargos de 2027 e abrir o sistema em 01/01/2027, sem que ninguém
  fique sem entrar e sem dinheiro lançado errado.
- **Quando é executado:** uma vez só, de 28/12/2026 a 05/01/2027.
- **Entradas (documentos/dados necessários):** a planilha do sistema pago (`.csv`), já conferida; os saldos de cada conta em
  31/12/2026, com o extrato ou a planilha do fechamento; os blocos de recibo da gráfica; o celular ou o notebook com a
  chave do aparelho de quem é da Geral.
- **Passo a passo:** um dia por vez, nas seções abaixo. Faça na ordem. **Confira** antes de passar ao passo seguinte.
- **Saídas:** os membros no sistema, a diretoria de 2027 com acesso, os saldos de abertura valendo e o primeiro repasse com
  recibo.
- **Controles (quem confere/aprova):** cada passo tem o seu "Confira"; os saldos passam pelo Conselho Fiscal; tudo o que se
  faz fica registrado, com quem fez e quando.
- **Indicador:** quantas pessoas com cargo entraram até 05/01 e quantos repasses de janeiro têm recibo.
- **Última revisão:** 28/12/2026.

Os nomes dos exemplos são inventados. "A Geral" é quem tem o acesso da Secretaria Geral. "O suporte" é quem cuida do
sistema (a conversa principal, com o responsável). **"(a confirmar)"** marca o que o responsável ainda não respondeu.

**Em dezembro, quem faz o Financeiro é o Secretário Geral**, com o acesso de Finanças que se confere em 28/12. O Tesoureiro Geral de 2027
ainda não entra: em 28/12 ele nem está no sistema, e o cargo dele só começa em 01/01.

## As regras que valem todos os dias

1. **Não existe lista de quem vai entrar.** Quem tem cargo entra pelo cargo, e o cargo se põe na tela.
2. **A ficha vem antes do cargo.** Quem veio da planilha está com o "arrolamento a completar": complete a ficha da pessoa e só
   depois ponha no cargo.
3. **O cargo é de quem é membro daquela congregação.** De outra congregação, transfira **antes** de pôr no cargo: depois, é preciso
   tirar do cargo para transferir.
4. **Ninguém põe a si mesmo.** O Presidente põe o Secretário Geral, e o Secretário Geral põe o Presidente.
5. **Em "Começa em", escolha 01/01/2027.** Todo cargo acaba em 31/12 do ano em que começa: o cargo que começar em 30/12/2026
   acaba no dia seguinte.
6. **A primeira senha não depende de e-mail:** a secretaria gera e entrega em mãos.
7. **Cada pessoa digita a própria senha.** Ninguém anota nem manda senha em grupo.
8. **A ordem de cada pessoa:** junte as fichas repetidas **antes** de completar e de pôr no cargo; transfira **antes** do cargo;
   complete a ficha; e só então ponha no cargo.
9. **Não abra no sistema reunião** da Diretoria, do Conselho Fiscal, do CEI nem do Conselho Consultivo antes de pôr os nomes de 2027
   em **Órgãos**.

## 28/12, segunda-feira: conferir se está tudo pronto

| Quem | O que faz | Confira | Se der errado |
| --- | --- | --- | --- |
| O suporte | Confere quais consertos da tabela "O que ainda trava" já estão na produção | A resposta por escrito, um por um | O que não estiver se faz pelo contorno da mesma tabela |
| O suporte | Roda a conferência da permissão do banco, na produção | A última linha diz "PERMISSAO OK" | "FALTA O ALTER": a importação pode ir; só juntar fichas espera |
| O Presidente e o Secretário Geral | Saem e entram de novo, com a senha e a chave do aparelho | Os dois veem Membros, Finanças e Estrutura | **Pare** e chame o suporte: sem os dois, não há importação |
| O Presidente | Em **Permissões**, olha até quando vale o acesso dos dois | Nenhum dos dois acaba em 31/12/2026 | Um acerta o acesso do outro, hoje |
| A Geral | Em **Estrutura › Áreas e números**, confere as congregações, e abre a que faltar | A lista está completa, com os nomes certos | Abrir uma congregação faz todos os outros entrarem de novo: é normal. Avise o suporte: ela só recebe saldo depois da próxima atualização do sistema (#257) |
| Quem tem a planilha | Exporta a planilha do sistema pago em `.csv`, **depois** de conferidas as congregações. **Não abra nem salve a planilha no Excel.** Daí em diante, ninguém muda mais nada no sistema pago, a não ser para corrigir a planilha | A data do arquivo é a de hoje | Alguém mudou algo, ou abriu e salvou no Excel: exporte de novo e refaça as duas linhas de baixo. Só sai em Excel (`.xlsx`)? Não abra: o suporte converte |
| Quem tem a planilha | Confere a planilha no próprio computador, com o suporte (veja "A conferência da planilha") | Todos os nomes de congregação são reconhecidos, e poucas pessoas perdem algum dado | Corrija antes do dia 30, como em "Se a planilha precisar de correção" |
| A Geral | Faz a **prévia de verdade** em **Membros › Importar do sistema pago**, **sem confirmar**, anota os números e toca em **Descartar a prévia** | Os números batem com os da conferência. A prévia não cria ficha | **Pare** se o total for outro ou se aparecer um dos avisos de "Pare, sem confirmar" (30/12) |
| O suporte | Olha, na produção, as telas Importar, Completar o arrolamento e a ficha | As três abrem e mostram o esperado | Conserta antes do dia 30, ou escreve o contorno aqui |
| O Secretário Geral | Em **Finanças › Blocos de recibo**, cadastra o lote da gráfica e marca a chegada | Os blocos aparecem em **Os lotes** | Faixa errada: **Desfazer a chegada** e marcar de novo |

**O sistema pago continua contratado** até a importação dar certo, a primeira semana passar e os que ficaram de fora estarem
cadastrados. Fica só para consulta: é o único lugar para conferir uma ficha. Quem chegar à igreja depois da exportação se cadastra no
sistema novo, depois da importação.

### A conferência da planilha

Ela roda no computador de quem tem a planilha. Não usa internet nem o banco, e não mostra nome, CPF, celular nem e-mail de ninguém.

1. A Geral copia, de **Estrutura › Áreas e números**, só as congregações **ativas**. O suporte põe num arquivo de texto, um nome por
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

- Resolva o que ficou de ontem. Não deixe congregação nova, nome de congregação nem planilha para o dia 30.
- Combine com o Conselho Fiscal a conferência dos saldos em 02/01, com o aparelho de cada um na mão.
- **Vai ou não vai:** à noite, o Presidente decide. **Só vai** se os dois da Geral entram, a planilha está conferida, a prévia
  de 28/12 bateu e a lista de congregações está completa. Se faltar um desses, a importação passa para o dia 31.

## 30/12, quarta-feira: a importação e os cargos

**Antes de começar, os combinados do dia:**

- **A planilha é a de 28/12, sem nenhuma mudança: não abra nem salve no Excel.** Precisou corrigir? Siga "Se a planilha precisar de
  correção" (28/12) inteiro, com a conferência de novo. Se não der tempo, a importação passa para o dia 31.
- **Congregação que falta (a confirmar):**
  - **Antes de tocar em Confirmar:** pare. A Geral abre a congregação, e a prévia é refeita com a mesma planilha. Quem estiver dentro do
    sistema cai e entra de novo, menos quem abriu. Nada se perde: nenhuma ficha foi criada ainda. Os números da
    prévia nova mudam só no que era dela. Avise o suporte, por causa do saldo (#257, na tabela de 28/12).
  - **Depois do Confirmar, até terminar:** ninguém abre nem muda congregação. Se outra pessoa fizer isso, quem está importando cai, e a
    importação para no meio.
- **O suporte não publica nada durante a importação:** nenhum push na `main`, nem de documento. Publicar pode interromper a
  importação no meio.
- **Enquanto a importação roda, ninguém mais usa o sistema.** O que for gravado nessa hora espera ou falha.

### De manhã: a importação

1. **O suporte anota a hora** (é o ponto de volta) e confirma que a cópia do banco está feita. Não comece sem isso. Depois da cópia,
   aumenta o banco, **só hoje**; o preço ele diz ao responsável antes. O sistema falha por instantes na troca: espere o suporte avisar.
2. A Geral abre **Membros › Importar do sistema pago**, escolhe a planilha já conferida e toca em **Conferir os números**. Aparece a
   prévia; nenhuma ficha foi criada ainda.
3. **Confira a prévia:** os números são os de 28/12? Apareceu congregação que não foi achada? As linhas que
   ficam de fora têm motivo que faz sentido?
4. Marque **Conferi os números** e toque em **Confirmar e trazer as fichas** (o botão diz quantas). O sistema pede a chave do aparelho. **Não feche a tela** até terminar.
5. **Confira:** o número de importados; depois, abra três pessoas conhecidas em **Membros › Pessoas** e veja o nome, a
   congregação e o nascimento.
6. Toque em **Baixar a lista do que aconteceu (sem CPF)** e guarde só no computador do responsável **(a confirmar)**. Ela traz quem
   ficou de fora **e também quem entrou com algum aviso**.
7. O suporte faz uma **segunda cópia do banco**, antes do primeiro cargo. Se o erro for só nos cargos, volta-se a
   ela, sem importar de novo. No fim do dia, põe o banco de volta no tamanho de antes.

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
| Quem vai ter cargo em 01/01 | A Geral, hoje à tarde, **antes** de pôr no cargo |
| Os outros | A secretaria da congregação, a partir de 01/01, quando ela tem o acesso. A Geral passa a ela, em mãos ou por telefone, só os nomes da congregação dela |
| "A matrícula já é de uma ficha do sistema" | Ninguém cadastra de novo antes de abrir essa ficha. Se for a mesma pessoa, complete a ficha. Se for outra, cadastre: a pessoa recebe um número novo |
| O mesmo nome de outra pessoa | Confira se é a mesma. Se não for, corrija o nome (o nome completo não repete) e cadastre |

No cadastro, escreva a **data de entrada verdadeira**, a do sistema pago: é dela que se contam os 90 dias para ter cargo.

### À tarde: os cargos, nesta ordem para cada pessoa

1. **Ache a pessoa** em **Membros › Pessoas**, pelo nome ou pela matrícula. Antes de completar:
   - ela tem **duas fichas?** Junte em **Membros › Fichas repetidas**;
   - está na **congregação errada?** Transfira em **Membros › Transferências**.
2. **Complete a ficha** dela em **Arrolamento a completar**: a situação, como entrou e quando entrou. Quem tem menos de 90 dias
   de membro ainda não pode ter cargo; a tela diz a partir de quando.
3. **Ponha no cargo**, em **Estrutura**. Escolha a pessoa, confira se **Começa em** está em **01/01/2027** e toque em **Pôr no
   cargo**. O caminho depende do cargo:
   - **dirigente e pastor de área:** **Diretoria e cargos › Pôr o novo**. A data já vem certa;
   - **secretário, tesoureiro e os outros:** na ficha da congregação ou da área, **Preencher**. Se a data vier com o dia de
     hoje, troque;
   - **cargo da Geral:** no **Painel da estrutura**, **Preencher**. Aqui também, troque a data.
4. **Gere a primeira senha.** Na ficha da pessoa, **Senha para entrar › Gerar a senha provisória › Gerar agora**. Ela aparece uma
   vez, vale 7 dias e serve uma vez só ([POP da senha provisória](POP-senha-provisoria.md)). Quem já tem cargo marcado
   recebe da Geral.
5. **A pessoa entra**, cria a senha dela e aceita o termo em **Minha vida**: lê as três partes, marca a frase e toca em
   **Assinar as 3 partes**. A tela avisa que o acesso vale a partir de 01/01/2027. Os cargos da Geral não têm termo para
   aceitar: a pessoa só cria a senha.

**Comece por estes:** o Presidente e o Secretário Geral (um põe o outro), o Tesoureiro Geral, os três titulares do Conselho
Fiscal, os pastores de área e, em cada congregação que começa em janeiro, o dirigente, o secretário e o tesoureiro.

**Confira no fim do dia:**

- os dirigentes e os pastores de área, em **Estrutura › Diretoria e cargos** (a virada para 2027);
- todos os cargos, em **Estrutura › Termos de posse › Os termos guardados, de todos os anos**, no ano **2027**.

**Não estranhe:** até a #255 ser corrigida, a diretoria da congregação continua dizendo "vago" em dezembro, mesmo com o cargo
salvo. Se você tentar de novo e aparecer "Este cargo já foi preenchido", está certo: já foi salvo.

| Apareceu | O que fazer |
| --- | --- |
| "Só quem está em comunhão pode tomar posse de um cargo." | Complete a ficha (passo 2) e tente de novo |
| "... transfira primeiro" | Faça a transferência em **Membros › Transferências** |
| Ao transferir: "... tem cargo em ...: Tire do cargo primeiro, na Estrutura, e depois faça a transferência." | Em **Estrutura**, na congregação que o aviso diz, **Tirar do cargo**, com o motivo. Depois transfira e ponha no cargo na congregação certa |
| Ao aceitar uma transferência: "É preciso tirar do cargo primeiro..." | A pessoa ganhou cargo depois do pedido. Tire do cargo e aceite, ou recuse o pedido |
| "... tem cargo da área ou da Geral: só a Secretaria Geral faz esta transferência." | A Geral transfere. O cargo continua, não precisa tirar |
| Ao juntar fichas: "Esta pessoa tem cargo em ...: Ao juntar, escolha a congregação ..." | Escolha a congregação que o aviso diz. Se a certa é a outra, tire do cargo, junte e ponha no cargo de novo. As duas fichas têm cargo, em congregações diferentes? Tire um deles |
| "As duas fichas têm datas de admissão diferentes: só a Secretaria Geral junta" | A Geral junta e escolhe a data verdadeira |
| "Membro desde: a data de entrada já está na ficha, e só a Secretaria Geral apaga ou põe uma data anterior." | A congregação avisa a Geral, e a Geral corrige a data na ficha |
| "A congregação desta pessoa mudou agora há pouco." | Alguém a transferiu nesse instante. Escolha a pessoa de novo |
| O cargo foi posto com começo em dezembro | Ele acaba em 31/12. Em 01/01, ponha a pessoa de novo; ela aceita outro termo |
| A senha provisória se perdeu ou venceu | Gere outra: a anterior deixa de valer |

### Os blocos

O Secretário Geral entrega um bloco a cada congregação que começa: **Finanças › Blocos de recibo › Livro de entrada e saída ›
Registrar saída**. **Confira:** o bloco aparece com a congregação e com o nome de quem recebeu. Em
dezembro, o tesoureiro novo ainda não está na lista de quem recebe: escolha outra pessoa e escreva o nome dele.

## 31/12, quinta-feira: os saldos e a virada

1. O Secretário Geral abre **Finanças › Saldos de abertura** e lança o que cada conta tinha no fim do dia 31/12, com o
   comprovante: os gerais, os departamentos e secretarias, e as congregações que começam em janeiro. Quem devia vai como
   **Negativo (devia)**.
2. **Confira:** cada um aparece com "Conselho Fiscal: 0 de 3". O saldo ainda não vale: vale depois da conferência, em 02/01.
   Lançou errado? O Conselho devolve em 02/01, e a Tesouraria Geral lança de novo.
3. O culto de 31/12 **não** entra como lançamento: já está no saldo de abertura.
4. **O Presidente dá o acesso** do Tesoureiro Geral e do Conselho Fiscal: são os quatro passos no fim deste roteiro, enquanto a
   #242 não estiver na produção.
5. **Até a meia-noite** ninguém tem o acesso do cargo posto na Estrutura. Não é defeito.

**Se o fechamento de uma congregação não estiver pronto,** deixe-a para depois. Não invente valor: cada uma pode começar em
um dia.

## 01/01, sexta-feira: o primeiro dia

**Primeiro, os da Geral.** O Presidente, o Secretário Geral, o Tesoureiro Geral e o Conselho Fiscal **saem e entram de novo**.
O sistema pede a chave do aparelho.

**Na primeira entrada com um papel da Geral** (o Tesoureiro Geral e os três do Conselho, se ainda não entraram em 31/12), a pessoa
não tem a chave: o sistema pede para criá-la logo depois da senha. A chave fica naquele celular ou notebook. Por isso, faça essa
entrada no aparelho que a pessoa vai usar.

**Se nem o Presidente nem o Secretário Geral conseguirem entrar, pare e chame o suporte.**

**Depois, cada um faz a sua primeira tarefa.** Quem já estava com o sistema aberto no dia 31 também sai e entra de novo.

| Quem | A primeira tarefa | Confira |
| --- | --- | --- |
| A secretaria da congregação | Acha uma pessoa em **Membros › Pessoas** e completa uma ficha | Só vê a congregação dela |
| O tesoureiro | Abre **Finanças › Blocos de recibo** | Vê o bloco que recebeu |
| O dirigente | Abre a **Estrutura** e preenche um cargo vago | Vê a congregação dele |
| O pastor de área | Abre a **Estrutura** e **Membros** | Vê as congregações da área, sem mudar ficha |
| O Presidente e o Secretário Geral | Em **Estrutura › Termos para assinar**, assinam os termos aceitos | O número de "prontos" cai |
| O membro | Abre a própria ficha e a carteirinha | Com a ficha por completar, a carteirinha diz "Ficha em atualização pela secretaria" |

Quem não tem celular aceita o termo na secretaria, em **Estrutura › Termos de posse › Aceite no balcão**.

O suporte liga **hoje** o "Quero me cadastrar" do site, se a importação terminou sem pendência (#100). Não se liga antes: quem cuida da
fila de cadastros só tem o acesso a partir de hoje. Até lá, a página do site diz que o cadastro abre em breve.

| Apareceu | O que fazer |
| --- | --- |
| A pessoa entra, mas só vê "Minha vida" | Ela aceitou o termo? O cargo começou em 01/01? Então saia e entre de novo |
| "Matrícula ou senha incorreta, ou acesso bloqueado..." | Pare de tentar e peça outra senha provisória: ela destrava a pessoa na hora. Sem ela, a espera é de 15 minutos na primeira vez e cresce a cada novo bloqueio: 1 hora, 4 horas, 24 horas |
| Ninguém entra no Wi-Fi da igreja, mas entra pelo 4G | Muita gente errou a senha na mesma internet, e o sistema a segurou. Passem todos para a internet do celular, que funciona na hora. O Wi-Fi volta em 15 minutos na primeira vez; se travar de novo, em 1 hora, depois 4 e 24 horas. A senha provisória não destrava o Wi-Fi. **Para evitar: não ponha todo mundo para entrar ao mesmo tempo no mesmo Wi-Fi** |
| Alguém vê o que não devia | **Pare** o uso dessa conta e chame o suporte na hora |

## 02/01, sábado: o Conselho Fiscal

1. Cada titular abre **Finanças › Saldos de abertura**, toca no saldo, abre o comprovante e escolhe **Confere: confirmo** ou
   **Não confere: devolver**, com o motivo.
2. **Confira:** com 2 dos 3 votos, o saldo aparece em **Já valem**.
3. Saldo devolvido: a Tesouraria Geral corrige e lança de novo. Saldo que já vale só se corrige com estorno.

## 03/01, domingo: o primeiro culto

1. O tesoureiro abre **Finanças › Lançamentos** e digita as folhas do bloco, **na ordem do papel**.
2. Se aparecer "dízimo por Pix para ligar", escreva o recibo na próxima folha em branco, ligue o Pix a essa folha e volte à
   planilha.
3. **Confira:** o total da tela é o do papel e o do dinheiro contado. Só então toque em **Salvar**.
4. Errou? Corrija a folha na própria tela, antes de mandar o repasse.

## 04/01, segunda-feira: o primeiro repasse

1. O tesoureiro abre **Finanças › Repasses**, confere a conta, diz quanto leva em dinheiro, responde **Não** em "É o último
   repasse de janeiro?" e toca em **Mandar para a Geral conferir**.
2. O Tesoureiro Geral conta o dinheiro na frente da pessoa, confere cada Pix no extrato e toca em **Aceitar e dar o recibo**.
3. **Confira:** a congregação abre o recibo no próprio sistema.
4. O valor não bate? **Não aceite.** Contem de novo os dois.

## 05/01, terça-feira: a conferência da semana

- **O saldo:** a congregação confere **Finanças › Saldo na Geral**. Exemplo: tinha 2.450,00; mandou 435,50; a parte da Geral é
  261,30 (60%). O saldo fica em **2.624,20**. O exemplo é de congregação sem despesa fixa. **Se a #217 já estiver na produção**
  e a Tesouraria Geral tiver pago o aluguel dela, o aluguel sai do repasse antes de dividir, e os 60% são só do que sobra.
- **Quem não entrou:** a Geral vê os termos ainda não aceitos em **Estrutura › Termos de posse** e procura cada pessoa. A senha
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

## O que ainda trava, e o contorno

Situação medida em 22/12/2026. O suporte atualiza esta tabela em 28/12: o que já estiver na produção sai dela.

| O que não dá certo | Conserto | O contorno, até lá |
| --- | --- | --- |
| O Conselho Fiscal não se põe na Estrutura, e o Tesoureiro Geral posto só nela entra como membro | #242 | Os quatro passos abaixo |
| A tela do cargo sugere a data de hoje, e o cargo acaba em 31/12 | #251 | Trocar **Começa em** para 01/01/2027. Só o "Pôr o novo" já vem com a data certa |
| Em dezembro, a diretoria diz "vago" para o cargo de janeiro já posto | #255 | Conferir em **Diretoria e cargos** (dirigentes e pastores de área) e em **Os termos guardados**, ano 2027 |
| Em dezembro, o balcão não mostra os termos de 2027 | #256 | A pessoa entra e aceita em **Minha vida**, no celular ou no computador da secretaria; ou no balcão, a partir de 01/01 |
| O tesoureiro posto na Estrutura não aparece na lista de quem recebe o bloco; o dirigente não aparece na lista de congregações nem no site | #238 | Escrever o nome de quem recebeu o bloco. O site mostra o dirigente depois do conserto |
| Quem perdeu o acesso por uma medida e foi reposto pela Geral não entra | #224 | Falar com o suporte antes de pôr essa pessoa em cargo |
| A congregação aberta agora não recebe saldo de abertura | #257 | Abrir até 28/12 e pedir ao suporte uma atualização do sistema antes do dia 31 |

**O Tesoureiro Geral e o Conselho Fiscal, enquanto a #242 não estiver na produção.** Quem faz é o Presidente, em 31/12:

1. Em **Catálogos › Papéis**, confira se existe o papel da Geral "Conselho Fiscal", com a permissão do Conselho Fiscal. Se não
   existir, crie.
2. Em **Permissões**, dê o papel de Tesoureiro ao Tesoureiro Geral e o de Conselho Fiscal a cada um dos três titulares.
3. Em **Órgãos Centrais**, na página do Conselho Fiscal, ponha os três nas cadeiras de 1º, 2º e 3º titular. Sem a cadeira, o voto
   deles nos saldos não vale.
4. **Confira:** cada um entra no próprio aparelho, cria a chave (é a primeira vez dele na Geral) e abre **Finanças › Saldos de abertura**.

## A prova deste roteiro

A sequência inteira foi ensaiada em 22/12/2026, num banco de teste, com 300 pessoas inventadas e o relógio de cada dia:
[`e2e-079-lancamento.js`](../../tools/e2e-localdb/e2e-079-lancamento.js). O ensaio prova as regras e as respostas do servidor;
não prova o desenho das telas nem o tempo da importação na nuvem. Os detalhes de cada tela estão nos manuais da
[Estrutura](../manual/estrutura/README.md), do [Financeiro](../manual/financeiro/README.md) e da
[secretaria](../manual/secretaria-da-congregacao.md).
