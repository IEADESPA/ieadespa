# Histórico de mudanças (CHANGELOG)

As mudanças que a Igreja percebe, em linguagem simples, da mais nova para a mais antiga.

O histórico anterior a 01/12/2026 continua no Git (`git log`) e no plano ([`docs/plano/`](docs/plano/INDICE.md)).

## 01/01/2027

- **A busca do alto e os avisos voltam a responder ao toque (#379):** ao tocar num resultado da busca ou num aviso do sino, o painel só fechava. Agora
  o resultado abre, o aviso fica marcado como lido e a tarefa abre, no notebook e no celular. Tocar fora do painel continua fechando.
- **O acesso chega pelo e-mail, e a pessoa cria a senha dela (#356):** quem ainda não tem senha recebe um e-mail com a matrícula e o botão
  **Criar a minha senha**. Ninguém mais precisa ditar senha provisória. Na ficha, em **Senha para entrar**, o botão é **Enviar o acesso por
  e-mail**; se a ficha não tem e-mail, dá para cadastrar ali mesmo. Em **Pessoas**, **Enviar o acesso** manda a até 50 de uma vez e diz quem
  ficou de fora e por quê, e o filtro **Acesso** mostra quem já recebeu, quem já criou a senha e para quem não saiu. O botão vale 7 dias e uma
  vez só. Quem já tem senha não perde a sua. A senha provisória continua, para quem não tem e-mail. Saem até 40 por hora: o que passa disso
  espera na fila e sai sozinho, e, se algum não sair, quem enviou recebe um aviso no sino.
- **O dinheiro que fica com a congregação (#354):** o que a congregação guarda em mãos fica fora das contas da igreja. O recibo diz quanto ficou, mas
  não é dívida, não soma de um mês para o outro, e ela não lança em que gastou. Nas telas, "Com a congregação" virou **A entregar à Geral**: só o
  dinheiro em espécie que ainda não tem recibo. A divisão 60/40 não mudou.
- **Sem a nota, a Geral não paga a despesa da congregação (#354):** o que sobra do que a congregação entregou é dela e fica no caixa dela na
  Geral. Para gastar esse dinheiro, a nota é obrigatória: a congregação anexa, ou a Geral anexa a que recebeu na hora de pagar. O aluguel e as outras
  despesas fixas continuam como antes, com a nota até o fechamento do mês.
- **O caixa da congregação fecha a conta (#354):** quando entra dinheiro entre uma despesa e outra, aparece a linha **O que entrou, menos o que saiu
  no repasse**.
- **A folha corrigida depois do recibo acerta a conta da espécie (#367):** quando a Geral corrige um dízimo de um mês reaberto, o que "ficou com a
  congregação" naquele repasse e o que falta acertar passam a acompanhar a correção, para mais e para menos. O recibo continua como foi aceito, e a
  divisão 60/40 não mudou.
- **A folha do mural com o número do recibo (#322):** saiu o número do bloco, que era só do sistema e não está em papel nenhum. Agora a folha mostra
  o número do recibo e o nome, sem valor.
- **Dois blocos em uso na mesma planilha (#322):** em **Lançamentos**, a próxima folha aparece junto das linhas do mesmo bloco, e não mais no fim, depois
  das linhas do outro. O Enter continua no mesmo bloco.
- **"Quero me cadastrar" aberto (#100):** o botão e o formulário aparecem no site. Quem se cadastra espera na Fila de cadastros até a
  secretaria da congregação conferir e aceitar. A política de privacidade passa a valer desde 01/01/2027.
- **Reabrir uma congregação que fechou (#277):** em **Áreas e números**, no cartão **Fechadas**, a Secretaria Geral toca em **Reabrir**. A
  congregação volta com o mesmo nome e o mesmo número, e pode voltar em outro endereço e em outra área. Ela volta sem os membros de antes,
  que continuam onde estão, e com os cargos vagos. Se ela nasce de um ponto de culto, os membros do ponto passam para ela.
- **Totais da área pelo mês (#277):** quando uma congregação reabre em outra área ou muda de área, o dinheiro dos meses de antes continua
  com a área em que ela estava. O pastor da área nova vê só a partir do mês em que ela chegou.
- **Fechar ou juntar uma congregação (#336):** quando o fechamento vale, só entra de novo no sistema quem cuida da congregação que fechou: a
  liderança dela, o pastor da área e quem está acima. Os outros continuam trabalhando. Enquanto uma importação de planilha estiver em
  andamento, o fechamento espera ela terminar.
- **"Membro desde" (#198):** a data de entrada que já está na ficha só a Secretaria Geral corrige, para mais cedo ou para mais tarde. Antes, a
  secretaria da congregação e a da área ainda podiam trocar por uma data mais nova. Quem está sem a data continua podendo receber a data
  verdadeira pela secretaria da congregação.
- **Abrir uma ficha e voltar não perde mais a busca (#106):** em **Pessoas**, a busca, os filtros, a ordem e a página ficam como estavam quando você
  volta da ficha. Quem entra em Pessoas pelo menu ou por um aviso do Painel começa com a lista inteira.
- **A busca acha o nome sem o acento (#106):** em **Pessoas** e na busca do alto (Ctrl K), "josue" agora acha "Josué" e "jose" acha "José".
- **O cadeado da ficha diz o motivo (#106):** toque no cadeado e aparece por que aquele dado não muda ali. Antes, no celular, o motivo não aparecia.
- **Cadastro novo: o erro aparece na hora (#106):** em **Cadastrar**, o CPF errado, o celular sem o DDD, o e-mail incompleto e a data no futuro
  são avisados na própria etapa, e não só no fim, ao salvar. E o e-mail incompleto não entra mais na ficha: sem um e-mail certo, a pessoa não
  recebe o código para criar a senha.

- **Quem sai do rol (#78):** o próprio membro tira a carta de mudança no aplicativo, na hora, com a senha dele. A carta traz um QR, e
  quem a recebe confere pelo celular se é verdadeira. A secretaria pede por quem não usa o aplicativo, registra o abandono e o
  falecimento e vê os cargos que ficaram vagos.
- **O que fica guardado de quem sai (#78):** 30 dias depois da saída, o sistema apaga sozinho o telefone, o endereço, a família, a função e
  as escalas. Com 1 ano, apaga o resto, e na lista do rol ficam só o nome e a matrícula. O que a lei manda guardar, como os recibos de
  dízimos e ofertas, fica com a tesouraria até o fim do prazo. A trilha de auditoria continua como
  era, mas, daqui para a frente, não guarda o endereço de nenhum membro: mostra só que ele mudou.
- **Quem volta (#78):** recebe a mesma matrícula, sem os cargos. Antes de 30 dias, a ficha volta inteira; depois, a tela mostra o que é
  preciso preencher de novo.

## 31/12/2026

- **O acesso avulso não sai mais sozinho (#352):** em 30/12, ao abrir **Conformidade & Auditoria**, quem tinha acesso avulso (dado em Permissões)
  perdeu os módulos, porque a revisão de 3 meses tinha vencido. Agora a revisão é de **1 em 1 ano** e só avisa: a pessoa recebe um aviso no sino a
  partir dos 10 meses, uma vez por mês, até outra pessoa confirmar. Passar da data não tira o acesso. Quem recebe o acesso pelo cargo não tem essa
  revisão. O acesso com data para acabar, o cargo que termina e a delegação continuam acabando no dia.

- **Cadastro pelo site: reforço contra cadastros falsos (#338):** o "Quero me cadastrar" continua **fechado** e só abre com este reforço no
  ar. Quem se cadastra não vê nada de novo e não faz nada a mais. Há um limite de cadastros por dia, um para cada internet e um para
  o site todo: chegando perto do total, a Secretaria Geral recebe um aviso no sino; se passar, o site diz à pessoa o que fazer. Cada cadastro falso
  que a secretaria descarta abre lugar para outro.
- **Fila de cadastros: descartar vários de uma vez (#338):** quando houver mais de um cadastro do site, aparece o botão **Descartar vários do
  site**. A secretaria toca nos falsos, escolhe o motivo e confirma. Alguns cadastros chegam com a marca **conferir com atenção**: não quer dizer
  que são falsos, e sim que é bom falar com a pessoa antes de aceitar.

- **O pastor de área vê os totais do Financeiro (#330):** em Finanças, ele vê quanto entrou e quanto saiu por mês em cada congregação da
  área dele, e o total da área. Só isso: não aparece quem deu nem o valor de cada dízimo ou oferta, e ele não lança, não corrige nem
  autoriza. A congregação que fechou continua nos meses em que funcionava. A Geral pode tirar ou dar em Perfis de acesso. Para o
  dirigente e a secretaria, nada muda.

- **Pôr no cargo: a pesquisa mostra primeiro quem começa com o que foi digitado (#335):** ao digitar "Ana", vêm primeiro as que se chamam Ana;
  depois, quem tem Ana em outra parte do nome, como Maria Ana; e só então nomes como Mariana. Vale também para o pastor de área e para o acesso sem
  cargo. Acento e maiúscula não fazem diferença.

- **A hora certa em Minhas Sessões (#348):** a lista mostrava a entrada 3 horas adiantada: quem entrou às 9h lia 12h. Agora vale o horário de
  Belém, também em Meu perfil, na Auditoria (a lista e o filtro de datas), nos pedidos e consentimentos de dados pessoais, nas sugestões de ficha e
  em outras telas antigas com o mesmo defeito. Nenhum prazo mudou, nem a hora em que a sessão vence.
- **O dia certo em mais telas (#167):** o último dia da **Delegação Temporária** e o prazo da recertificação de acessos apareciam um dia antes. O
  histórico da ficha e as **Transferências**, das 21h à meia-noite, mostravam o dia seguinte. E o credenciamento da assembleia mostrava a hora 3 horas
  adiantada. Nenhum prazo mudou: na delegação recebida, o servidor passou a mandar só o dia, sem a hora.

- **O saldo anterior entra em todo caixa (#339):** a Tesouraria Geral lança o que já havia em dezembro como uma entrada comum: digita o
  valor, escolhe **Saldo anterior** e pronto. Vale para os departamentos e as secretarias, o Presidente, o Tesouro Geral, a Convenção
  e o caixa de cada congregação. Na congregação, o valor é inteiro dela: não vai para a folha de recibo, para o relatório do mês nem para
  a divisão 60/40. Nos relatórios ele aparece separado, porque não é receita do ano. Se já houver um no mesmo caixa, a tela avisa.
  Quem preferir escolher **Outra entrada** e escrever "Saldo anterior" chega ao mesmo lugar: a tela diz que vai entrar como saldo anterior. E o
  estorno que deixaria o caixa negativo avisa antes de confirmar.
  O Financeiro não fala mais em "saldo de abertura": em toda tela, aviso e relatório, o nome é **Saldo anterior**.
- **O bloco começado entra na entrega de sempre (#316):** em **Registrar saída**, a Tesouraria Geral digita o primeiro recibo em branco. No começo
  do bloco, sai inteiro; no meio, sai pela metade, e as folhas de antes ficam como usadas antes do sistema. A entrega errada se desfaz no livro.

- **Congregação desativada não se exclui (#333):** o registro das filiais fica. O botão **Excluir**, que entrou no sistema na tarde de
  30/12, saiu, e com ele o **Trazer de volta**. A congregação que deixou de funcionar se fecha, em **Fechar ou juntar**, na ficha dela.
  - **Fechar não mexe na numeração:** a congregação que fecha guarda o número dela, e nenhuma outra muda (antes, as outras desciam no dia
    seguinte). As fechadas aparecem em **Estrutura › Áreas e números**, no cartão **Fechadas**, com o número, o nome e o dia.
  - **Na importação, vale o nome da congregação**, e não o número. A linha que só traz o número fica de fora, e a prévia avisa.

## 30/12/2026

- **Excluir a ficha de quem já tinha saído (#341):** quem veio na planilha e já não era do ministério sai do sistema em poucos toques, na ficha
  da pessoa ("Excluir a ficha") ou de uma vez só para várias, em Pessoas ("Excluir várias"). Só a Secretaria Geral e o Presidente, com a senha e o motivo, e
  só até 31/01/2027. Os dados são apagados, também o nome na lista da importação, e a matrícula fica livre.
  Fica guardado o número, com quem excluiu, quando e o motivo. Se alguém já tinha mexido na ficha à mão, a mudança antiga continua na Auditoria, que só a
  Geral vê, e lá aparece como "ficha excluída", para não se confundir com a pessoa que receber o número. Quem tem dízimo, cargo ou termo no sistema não
  sai: a tela diz o porquê.
  Quem sai da igreja daqui em diante não se exclui: sai do rol, com o nome no registro.
- **A matrícula nova é a menor vaga (#342):** depois da importação, a pessoa cadastrada recebe o menor número que ninguém usa. A matrícula de
  quem saiu do rol não vai para outra pessoa.
- **A importação traz também a situação e o endereço (#340):** se a planilha disser a situação da pessoa (em comunhão, sem comunhão ou congregado)
  e, para o membro, como e quando ela entrou, a ficha entra **já completa**, e a secretaria não precisa completar de novo. A tela da
  importação diz, antes de gravar, quantas entram assim e quantas ficam a completar. A rua, o número, o complemento, o bairro, a cidade, a UF e o CEP
  também entram, para quem tem. Para votar, continuam valendo os 18 anos e os 90 dias de entrada. A planilha sem essas colunas funciona como antes.
- **A tela "Saldos de abertura" saiu do Financeiro:** não aparece mais no menu, no Painel nem nos avisos. Os caixas começam zerados em
  janeiro, e tudo funciona assim: lançar, mandar o repasse, pagar e fechar o mês. O saldo que veio de dezembro é uma entrada comum, com o motivo
  "Saldo anterior". Nos departamentos e secretarias, isso já se faz; no Tesouro Geral, na Convenção e nas congregações, vem em janeiro.
- **Finanças abre num Painel próprio (#323):** ao tocar em Finanças, a primeira tela agora é o Painel, e não mais os blocos de recibo. No
  alto, quatro números; embaixo, o que falta fazer; ao lado, os atalhos, com o principal em destaque (na congregação, "Lançar dízimo e
  oferta"). Cada um vê só o que já via: a congregação, o caixa e o repasse dela; a área, o que está pendente em cada congregação; a
  Tesouraria Geral, os repasses para conferir, as despesas e quem está sem bloco; o Conselho Fiscal, o que espera a conferência dele. Quem
  só cuida das despesas continua abrindo nelas.

- **O Conselho Fiscal abre a parte dele (#327):** em Finanças, quem é só do Conselho via o menu da Tesouraria Geral e o aviso "Você não tem
  permissão para isso". Agora vê o menu do Conselho: a conferência e os relatórios. Quem também é da tesouraria de uma congregação ou da
  área continua com a tela dela.
- **Relatório do mês: ninguém está atrasado antes de o mês acabar (#328):** com o mês em curso, a linha da congregação diz "ainda não
  fechou". Acabado o mês, quem não fechou aparece como antes.
- **Minhas contribuições mostra só o número do recibo (#322, parte):** saiu o número do bloco, que não está em papel nenhum.

- **Pôr no cargo sem sair da tela (#325):** na hora de pôr alguém num cargo, a busca acha a pessoa por parte do nome ou pela matrícula, mostra
  a congregação e a situação de cada uma e inclui quem veio da planilha e ainda não tem a ficha completa. Escolhida a pessoa, os
  campos que faltam abrem ali mesmo, e um botão só completa a ficha e põe no cargo. Não é mais preciso ir antes à fila do cadastro.

- **Os cargos da Geral para o ano que vem (#325):** o Painel não chama mais de vago o cargo que já tem alguém posto para janeiro: diz quem
  começa e quando. Ao tocar nele de novo, a data não vem mais com hoje, que daria o acesso na hora. E o cargo ocupado até 31/12 ganhou
  o "Pôr o nome de 2027", em Perfis de acesso, "Quem tem este cargo".

- **Lançamentos: a tela espera enquanto salva (#326):** depois de Salvar, por uns 3 segundos, a folha recém-salva voltava para a linha de
  digitar sem o valor, e o que se digitava na seguinte se perdia. Agora o botão diz **Salvando…** e a tela fica parada, com a folha como foi
  digitada, até ela aparecer lançada; aí o cursor vai para a próxima folha. Vale também ao corrigir e ao desfazer uma folha.
- **Lançamentos: o dia escolhido continua (#329):** a cada Salvar, o **Dia do lançamento** voltava sozinho para hoje. Agora o dia que a pessoa
  escolheu vale até ela mudar, trocar de congregação ou sair da tela. Quem lança o culto de domingo na segunda escolhe o dia uma vez só.

- **As congregações na ordem do número (#332):** toda lista de congregações do sistema aparece agora em 1, 2, 3 até a 40, e não mais 1, 11, 12,
  2, 20. Vale para o "Trocar" do Financeiro, as telas de Membros e da Estrutura, as escolhas, os relatórios, as impressões e as planilhas. As
  áreas seguem a mesma regra: a Área 2 vem antes da Área 10. No "Trocar" do Financeiro, a congregação que precisa de atenção continua com a
  marca colorida, agora no lugar dela, e o fim da lista diz quantas das escondidas precisam ("e mais 34 · 2 precisam de atenção"). A que não
  tem número fica no fim, pelo nome.

- **O alcance das leituras do Financeiro (#334):** na conciliação por congregação e no relatório de origem e destino das receitas
  acessórias, cada um vê o que é da congregação ou da área dele, como nas outras telas. A Tesouraria Geral, o Presidente e o Secretário
  Geral continuam vendo todas. A receita acessória (o bazar, a cessão do salão) que a tesouraria de uma congregação registra já entra na
  congregação dela; quem cuida de várias escolhe em qual.

## 29/12/2026

- **A senha certa sempre entra (#320):** quem tem cargo na Geral ou no Conselho Fiscal entra só com a matrícula e a senha, em qualquer
  aparelho. O sistema não pede mais a chave de acesso (a digital ou o rosto) na entrada. Quando um ato importante pede para **confirmar
  que é você**, a janela abre no campo da senha; quem cadastrou a chave pode tocar em **Usar a chave de acesso**. A chave virou opcional,
  em **Meu Perfil › Segurança**, e quem já tinha continua com a dela. A lista das chaves, que ali aparecia com erro, voltou a abrir.

- **Aviso de aparelho novo (#320):** quando a sua conta entra num aparelho em que ainda não tinha entrado, o sino avisa o dia, a hora e o
  tipo do aparelho. Se não foi você, troque a senha: os outros aparelhos saem na hora. Na primeira vez que entrar com a senha depois
  desta versão, o aviso também aparece. Lido ou arquivado num aparelho novo, ele some só ali; sai de vez no aparelho que você já usava.

- **O menu da esquerda não fecha mais sozinho (#312):** em Membros e na Minha vida, o menu encolhia ao abrir a tela. Agora ele fica como a
  pessoa deixou, em todas as telas, também depois de recarregar. Para encolher ou abrir, toque no botão ☰ do alto do menu. A ficha, a lista
  das carteirinhas para imprimir e as etapas da Minha vida foram ajustadas para caber com o menu aberto. No celular nada muda.

- **Tablet e notebook com zoom (#319):** com o menu da esquerda aberto, as telas de Membros e a Minha vida não quebram mais as palavras
  no meio nem escondem texto e botões. Quando o espaço ao lado do menu é pequeno, a tela se arruma como no celular, e a busca do alto
  vira uma lupa. O e-mail comprido da ficha aparece inteiro. No tablet em pé, onde o caminho do alto não cabe, uma seta ← volta à tela
  de antes, em todos os módulos. O que você está digitando não se perde ao abrir ou encolher o menu nem ao girar o tablet. No celular nada
  muda.

- **A busca abre o Financeiro novo (#317):** quem procura um lançamento na busca do alto cai em Finanças › Lançamentos, e não mais na
  tela antiga. As telas antigas também deixam de aceitar o dízimo, a oferta e o fechamento de 2027 e, a partir de 01/01/2027, a saída da
  congregação, da Geral ou da convenção (nova ou ainda pendente) e a despesa do fundo fixo de caixa. A mensagem diz em qual tela nova
  lançar. A Tesouraria Geral ainda consulta e cancela o que já estava nelas, e o retorno do banco de remessa já enviada continua valendo.

- **Centro de custo na hora (#313):** o departamento ou a secretaria que a Geral criar ou reativar já aparece no Financeiro na mesma hora,
  pronto para receber os lançamentos.

- **O bloco pela faixa dos recibos (#316):** o bloco agora aparece por ela ("60.151 a 60.200"), que é o que está no papel, e não por um número
  calculado. Com mais de um bloco com recibo em branco, a tesouraria escolhe em qual lança, em **Trocar de bloco**; vem aberto o usado por
  último.

- **Tabelas no celular (#305):** nas telas antigas, como a dos Órgãos, a tabela mais larga que a tela volta a andar para o lado com o
  dedo. Dá para ver todas as colunas e chegar aos botões do fim, como o "Encerrar". Vale também para as tabelas do Território, na
  Expansão. No computador nada muda.

- **Primeiro acesso (#292, PR #301):** o pedido do código por e-mail tem uma frase só, que diz o que fazer se ele não chegar: olhar o
  spam, tentar mais tarde ou pedir a senha provisória à secretaria.

## 28/12/2026

- **Cadastro pelo site (#100), pronto e ainda fechado:** o botão "Quero me cadastrar" e o formulário estão prontos, com as congregações na
  ordem do número, e só aparecem no site quando o cadastro for aberto. Quem se cadastra pelo site espera na fila até a secretaria da
  congregação aceitar; a ficha e a matrícula nascem nessa hora. O nome só aceita letras. Um culto inteiro pode enviar pelo mesmo Wi-Fi. A
  política de privacidade explica o que é guardado e quem vê. O servidor do site também confere se o cadastro está
  aberto; fechado, quem enviar recebe o aviso para procurar a secretaria da congregação.

- **Conferir e aceitar quem vem pelo site (#100):** ao abrir o cadastro na fila, a secretaria vê o nascimento com a idade, o celular, o
  e-mail, o sexo, o estado civil e a congregação, com o CPF mascarado, e toca em **Aceitar**. Se for cadastro falso, toca em **É cadastro
  falso** e em **Descartar**, sem abrir ficha. O cadastro abre à vista mesmo com a lista cheia e, resolvido um, a tela vai ao próximo. A
  primeira coluna passa a se chamar "Você confere e aceita".

- **Quem veio pelo site não some, e o descarte por engano se acha (#100):** quem a secretaria aceita continua por 7 dias na coluna da
  direita, que passa a se chamar "Entraram sozinhos ou pelo site em 7 dias", com a matrícula para passar à pessoa. O aviso com a
  matrícula é lido em voz alta pelo leitor de tela. No fim da página, "Descartados em 7 dias" mostra quem foi descartado, o motivo, o dia
  e quem descartou, com o **Ver mais** quando passa de 50. É só para ler: se foi engano, faça de novo pelo "Cadastro rápido". O descartado
  menor de idade, ou sem a data de nascimento, aparece sem o celular e sem o e-mail.

- **Política de privacidade corrigida:** ela dizia que não havia transferência de dados para fora do país. Os dados ficam guardados no
  Brasil, mas passam, no processamento, por servidores da Microsoft nos Estados Unidos. Agora a política diz isso.

- **Despesas da congregação (#137, PR #223):** a congregação cadastra a conta de luz, de água, o aluguel ou o conserto pelo sistema,
  com a foto da nota, e acompanha até a Tesouraria Geral pagar ou repor. O "Saldo na Geral" passa a se chamar "Caixa da congregação" e
  mostra as despesas do mês. As despesas grandes vão ao Presidente, que autoriza pelo sistema, e outra pessoa da Tesouraria Geral anota
  o pagamento. A Geral escolhe, em Perfis de acesso, quem cadastra e quem só vê.

- **O aluguel sai antes de dividir (#217, PR #237):** a despesa fixa que a Tesouraria Geral paga (o aluguel, a parcela do lote) é tirada
  do que a congregação arrecadou antes dos 60% e 40%. A conta se faz sozinha quando a Geral aceita o repasse e aparece no recibo, no
  caixa e no relatório do mês.

- **O Conselho Fiscal confere as despesas das congregações (#218, PR #239):** cada conta que a Tesouraria Geral paga ou repõe entra na
  fila do Conselho Fiscal, com a nota e o comprovante. A que está sem a nota espera; se a nota não chegar, o mês fecha com advertência.

- **Fila de cadastros com muita gente:** com mais de 50 esperando, a tela mostrava só 50 e dizia "50 com pendência". Agora o número é o
  verdadeiro, o mesmo do menu. A tela avisa "Mostrando 50 de 210" e o botão **Ver mais** traz os seguintes, de 50 em 50, sem pular nem
  repetir ninguém, mesmo que outra pessoa atenda alguém no meio. Se a lista de quem entrou sozinho não abrir, a tela diz isso, em vez de
  mostrar zero.

- **Fila de cadastros (#281):** a tela não promete mais um e-mail que não saía. Quem entra sozinho no rol não recebe aviso do sistema: a
  secretaria passa a matrícula, e com ela a pessoa cria a senha em "Primeiro acesso". Para ninguém se perder, a coluna de quem entrou
  sozinho mostra agora os **últimos 7 dias**, dos mais novos aos mais antigos, com o dia de cada um; antes, sumia no dia seguinte (e já às
  21h). A lista do que é preciso para entrar sozinho passou a ser a verdadeira, com o sexo, o estado civil e os 18 anos. Nada mudou em quem
  entra sozinho. No Cadastro rápido, quem lança como líder também passa a ver o que falta.

- **Cadastro rápido (#278):** a tela agora diz o que acontece de verdade. O cadastro rápido vai para a **Fila de cadastros**, onde a
  secretaria completa o sexo e o estado civil e aceita; a matrícula sai no aceite. O botão passou a ser "Enviar para a fila", e a frase
  que prometia a entrada sozinha no rol saiu. Nada mudou no que o sistema exige.

- **Transferência de quem tem cargo:** quem é da diretoria da congregação (o vice, os secretários e os tesoureiros, os de agora e os que
  começam em 01/01) sai do cargo antes de mudar de congregação, e o sistema diz qual é o cargo. Quem tem cargo da área ou da Geral é
  transferido pela Secretaria Geral, e o cargo continua.

- **"Membro desde":** a data de entrada que já está na ficha só a Secretaria Geral apaga ou troca por uma anterior. Quem está sem a
  data continua podendo recebê-la da secretaria.

- **Juntar fichas:** quando uma das fichas ainda espera completar e a outra já foi completada, o sistema já sugere a situação da
  completada. Quem tem cargo numa congregação fica nela ao juntar.

- **Importação dos membros (#79):** o último passo ficou bem mais leve, para não parar no fim com a lista inteira. Os dados pessoais
  da planilha guardados para a importação agora são apagados na hora em que cada pessoa entra, e não só no fim.

## 23/12/2026

- **Tirar do cargo (#271):** quem foi posto por engano, ou precisa sair antes do fim, já pode ser tirado do cargo na Estrutura, no
  computador e no celular, com o motivo escrito. O acesso que veio do cargo acaba na hora, o cargo fica vago e outra pessoa pode entrar
  no mesmo dia. Vale para a congregação, a área e a Geral, também para quem ainda espera a confirmação ou começa em 01/01. Só tira quem
  pode pôr aquele cargo, e ninguém tira a si mesmo.

- **O pastor de área e a Estrutura (#264):** o módulo Estrutura aparece no menu de quem tem um cargo que cuida dela, como o pastor de
  área, no computador e no celular. Quem só cadastra pessoas não vê mais o módulo, que não abria para ele.

- **Tesoureiro da congregação com cargo na área (#265):** quem tem os dois cargos lança, liga o dízimo por Pix e manda o repasse pela
  congregação dele, e só por ela; nas outras da área, continua acompanhando.

- **Acesso:** reforço da confirmação ao mudar permissões e cadeiras: o sistema pede que a pessoa confirme de novo quem é quando a
  última confirmação já tem mais de 10 minutos.

- **Entrada (#224, PR #248):** quem a Geral põe de volta num cargo, pela Estrutura ou pela Liderança, volta a entrar no sistema na
  hora. Ao renovar cargos em lote, quem tem medida cautelar fica de fora, e a lista diz por quê.

- **Cartas (#226, PR #248):** a carta de trânsito mostra a situação certa, e o Atestado Supletivo não é mais pedido pelo
  aplicativo: quem emite é o CEI. Os já emitidos continuam na lista.

- **Endereço da congregação (#222, PR #231):** a congregação e a área pedem a mudança do endereço, com o porquê, e só a Secretaria
  Geral aceita ou recusa. Quem pediu recebe a resposta no sino.

- **Carta de Recomendação (#241, PR #263):** cada pessoa tira a sua na hora, pelo aplicativo, em qualquer situação e sempre que
  precisar, sem esperar ninguém liberar nem assinar, com os botões de imprimir e baixar à vista também no celular. A carta diz a
  situação de hoje; quem tem a ficha a completar sai com "cadastro em atualização".

- **A diretoria da Geral e o Conselho Fiscal na Estrutura (#242):** o Presidente, os vices, os secretários e os tesoureiros da Geral, e os
  titulares e suplentes do Conselho Fiscal, são postos na mesma tela "Preencher o cargo". O cargo já leva a cadeira (quem vota, quem é o
  Presidente) e o acesso, com a chave do aparelho. Só põe quem também dá os acessos da Geral. Quando o cargo acaba, os dois acabam junto.
  O cargo da Geral que já estava no sistema aparece no Painel da Estrutura com o "Confirmar": até lá, não dá o acesso nem a cadeira.

- **Cargo posto no fim de dezembro (#251):** de 20 a 31 de dezembro, o "Começa em" já vem com 01/01 do ano seguinte, e dá para mudar. Se
  a data escolhida for deste ano, a tela avisa: "Este cargo acaba em 31/12/2026". Vale para a congregação, a área e a Geral.

- **Quem já foi posto para o ano que vem aparece (#255):** o cargo posto em dezembro para 01/01 mostra quem começa e quando ("Fulano
  começa em 01/01/2027"), nas telas da diretoria, dos acessos, dos cargos vagos e no painel. O cargo e o acesso só começam no dia, e o
  cargo que já tem o próximo escolhido sai da conta "para resolver".

- **Os termos do ano que vem já em dezembro (#256):** "Termos de posse", "Aceite no balcão" e "Termos para assinar" mostram também os
  termos de quem começa em 01/01, com o ano escrito em cada um. Aceitar ou assinar antes não adianta o começo do cargo.

- **O cargo posto na Estrutura vale nas listas da congregação (#238):** o tesoureiro, o secretário e o dirigente postos na
  Estrutura aparecem para receber o bloco, lançam pré-cadastro, recebem o aviso de transferência, assinam o mural, e o nome do
  dirigente sai na lista de congregações e no site. Quem saiu do cargo não aparece mais.

- **Congregação nova (#257, PR #262):** ao abrir uma congregação, o centro de custo dela já nasce junto.

- **Pedidos de mudança (#235, PR #261):** a Secretaria Geral recebe um aviso no sino quando uma congregação pede para mudar o endereço ou um
  culto, e o aviso some quando alguém responde; quem pediu a mudança do culto agora também recebe a resposta.

- **Batismo (#247, PR #253):** a Secretaria Geral escolhe na tela os meses em que pode haver batismo (antes, só maio e outubro); o batismo que já
  estava marcado continua valendo. E a lista das turmas mostra o dia certo (aparecia o dia anterior).

- **Site e manual (#100, #94, #240, PRs #266, #267 e #269):** o aviso do "Quero me cadastrar" não traz mais uma data vencida, e o
  manual foi acertado com o que está no ar.

- **Por dentro (#230, #79, PRs #250 e #258):** os roteiros de teste valem em qualquer dia do ano, com o Financeiro provado em
  janeiro; e o roteiro do lançamento, dia a dia, está pronto.

## 22/12/2026

- **Lançamentos na virada do ano (#202, PR #209):** em janeiro, o mês que já não aceita lançamento abre só para consulta, em vez
  de recusar na hora de salvar; e o aviso "sem bloco de recibo" só aparece quando não há mesmo folha em branco para digitar.

- **A Geral põe qualquer cargo (#216, PR #219):** a Geral agora põe os cargos da diretoria em qualquer congregação e área, sem
  esperar o dirigente nem o pastor de área; eles continuam podendo pôr os deles.

- **Entrada (#212, #213, PR #220):** quem teve uma medida antiga, recebeu o cargo de volta e depois viu o prazo dele acabar entra como
  membro, com a mesma senha; e a recusa da senha não mostra mais, pelo tempo, se a matrícula existe.

- **Carteirinhas (#119, #117, PRs #220 e #192):** antes de imprimir, o sistema avisa quem está sem foto, e dá para imprimir do mesmo
  jeito; na página do QR de quem saiu do rol, o aviso "Não é mais membro desta Igreja" voltou a ser legível.

- **Cuidado pastoral (#206, PR #220):** um texto estranho nos campos de escolha é recusado com aviso, sem erro do sistema.

- **Juntar fichas (#201, PR #220):** ao desfazer, a tela diz o que de fato acontece com o CPF.

- **Site (#182, PR #236):** no celular, com a leitura fácil (A+), o logotipo da igreja aparece inteiro no alto do site.

- **Estrutura (#196, #204, PR #229):** saíram da tela os restos do sistema antigo que a Estrutura nova já cobre, e os nomes compridos
  aparecem inteiros no celular.

- **Por dentro (#205, PR #208):** 12 roteiros de teste que tinham ficado velhos voltaram a valer.

## 18/12/2026

Foram à produção o juntar fichas (PR #189), um conserto de testes (PR #191), a Estrutura no celular (PR #190), uma proteção
da gravação (PR #203), o aviso de Lançamentos (PR #193) e a entrada
de quem teve um cargo que acabou (PR #210).

- **Entrada (#207):** quem teve um cargo que já acabou volta a entrar como membro, com a mesma senha de sempre; só a medida
  cautelar com o acesso suspenso continua barrando.

- **Lançamentos diz por que não se lança (#187):** a congregação sem bloco de recibo vê o recado com o caminho (pedir à Tesouraria
  Geral; a Geral entrega pelo livro de entrada e saída ou, sem nenhum bloco no sistema, começa pelo lote da gráfica), e, até
  01/01/2027, a tela avisa que os lançamentos começam na virada, antes de qualquer digitação.

- **Gravação (#200):** quando o sistema não consegue gravar no fim de uma operação, a tela agora mostra o erro (antes, em 5 módulos
  antigos, dizia "gravado" sem ter gravado); um erro no meio nunca mais deixa o sistema travado, e quem
  teve o acesso derrubado por uma operação que não gravou continua entrando.

- **Estrutura no celular (#163):** tudo o que se faz na Estrutura pelo computador agora também se faz pelo celular: escolher a
  congregação nos cultos, ver todas as congregações da área, os filtros e todos os números dos termos de posse, assinar marcando ou
  desmarcando todos, os termos guardados por situação, ver o modelo novo em PDF, quem tem cada cargo, tirar o acesso sem cargo,
  lembrar quem não aceitou o termo e escolher quem vai para o cargo vago, como fica o acesso de quem já tem cargo, as congregações sem
  área, os vagos por causa, a virada do ano com os dias que faltam, quem vence em 31/12, todas as áreas no painel da Geral, os atalhos
  e a legenda do mapa, os pontos de culto da congregação, os cultos acrescentados na semana e os meus termos de posse.

- **Juntar fichas (#141):** o histórico de cada ficha mostra quando ela foi marcada como possível repetida, quando alguém disse que
  não é a mesma pessoa e quando uma junção foi desfeita, com quem fez.
- A secretaria da congregação e a da área juntam qualquer dupla de fichas repetidas da lista; quando uma das fichas tem registro que
  só a Secretaria Geral vê, a Geral recebe um aviso no sino para conferir a junção.
- A Secretaria Geral desfaz uma junção de fichas mesmo quando a ficha que ficou foi alterada depois: o que mudou depois fica como
  está, e a tela mostra o quê, para conferir. Se a ficha que ficou recebeu depois o CPF da que saiu, o CPF volta para a que saiu e a
  que ficou fica sem CPF (a tela avisa antes; a Geral cadastra de novo).
- Ao juntar fichas, a data de admissão que só uma das fichas tem vai sozinha para a que fica; com datas diferentes, quem junta é a
  Secretaria Geral.
- **Testes (#172):** o roteiro de teste das cartas de mudança voltou a rodar inteiro. Nada muda na tela.

## 17/12/2026

Foram à produção a Estrutura (PR #177), as rotas da API (PR #179), o cabeçalho do site (PR #180) e um conserto de testes (PR #184).

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): a Estrutura é um módulo novo.
- **Estrutura (#87), o módulo novo:** cada congregação e cada área ganha a sua ficha (o número, o endereço com o bairro da lista, o
  telefone da secretaria), os cultos e os pontos de culto, o mapa dos membros por bairro e a diretoria com os cargos. Quem põe no
  cargo é quem tem a Estrutura naquele lugar, nunca a si mesmo, e confirma com a senha. A pessoa aceita o termo de posse com a senha
  dela (no celular ou no balcão); o Presidente e o Secretário Geral assinam em lote, e o QR do PDF confere que o termo é verdadeiro.
- **O acesso pelo cargo:** com o termo aceito e 90 dias de membro, o cargo dá o acesso do perfil dele (Membros, Financeiro e
  Estrutura), que a Geral ajusta em Perfis de acesso; o pastor de área só vê o cadastro. O acesso acaba sozinho no fim do mandato.
- **Só a Geral:** a agenda padrão e a regra das ceias gerais, os modelos do termo, os bairros da cidade, as áreas e os números, a
  congregação nova, mudar de área e fechar com data, e a virada do ano dos dirigentes e dos pastores de área.
- **O site:** cada congregação mostra os cultos da agenda.
- **LGPD:** o termo de posse guarda o CPF mascarado e se apaga 5 anos depois do fim do mandato; "Meus dados" traz os cargos e os
  termos da pessoa; o mapa mostra a casa de cada membro só a quem vê o cadastro; a medida cautelar que suspende o acesso tira também
  o acesso pelo cargo, e enquanto ela existir só a Geral põe a pessoa num cargo.
- **Pedido de carta (#99):** dois endereços da API voltaram a ser atendidos pela parte certa do sistema. Nada muda na tela.
- **Site, o cabeçalho (#101, #140):** o cabeçalho do site cabe na tela em toda largura, do celular ao computador: no notebook e
  no tablet o menu não passa mais da tela (fica no botão de menu), o logotipo não some e "Nossa História" não quebra com o
  "Quero me cadastrar" ligado, e com a leitura fácil ("A+") o próprio botão "A+" e a chave do tema ficam sempre à vista.

### 17/12/2026 (à tarde)

Foram à produção o reabrir do mês (PR #176) e dois consertos de testes (PRs #188 e #186). O deploy do #186 só passou na 4ª tentativa: uma mudança de área presa no banco travava a atualização; ela foi desfeita e o defeito está na #197.

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): o Financeiro mudou nas telas de
  Lançamentos, Fechamento do mês, Relatório do mês, Mural, Saldo e Para o contador.
- **Reabrir um mês fechado (#159):** com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha errada, com o
  motivo, e o Conselho vê a correção no painel antes de votar (quem corrigiu não vota, e a correção zera os votos já dados). No
  novo fechamento, o relatório da congregação, o mural, os gráficos e o pacote do contador saem refeitos, com a marca da
  reabertura. A diferença da parte da Geral volta ao saldo da congregação numa linha de acerto e sai dos 3 centros, na proporção
  do rateio. O recibo já dado não muda.
- **Teste automático de telas (#183):** não acusa mais diferença falsa quando a tela de Finanças ou de Membros demora a abrir.
- **Estrutura: mudar uma congregação de área ou fechá-la com a data de hoje (#197) volta a funcionar,** e um erro no meio
  nunca mais deixa o sistema travado. Quem tentou mudar de área hoje à tarde deve refazer a mudança.

## 16/12/2026

Foram à produção o Financeiro no celular (PR #171), o conserto do teste de telas (PR #175) e duas provas novas do Financeiro (PR #178).

- **Financeiro no celular (#163):** tudo o que se faz no Financeiro pelo computador agora também se faz pelo celular: o lote da
  gráfica inteiro (cadastrar, a chegada, os blocos que vieram e a trilha), as pílulas e os números dos blocos, o dia do lançamento,
  corrigir e desfazer uma folha, os totais do mês, o livro do caixa, os 3 números dos saldos e dos repasses, o recibo de cada
  repasse aceito, as entradas e as saídas dos departamentos e o "Vendo" dos saldos de abertura. O que saía cortado nessas telas foi
  acertado.
- **Teste de telas do CI (#115):** voltou a comparar com a versão que está no ar. Agora ele só fica vermelho quando uma tela muda de
  verdade.
- **Manual (#151):** o manual curto da tesouraria da congregação e o passo a passo (POP) de lançar e repassar.

## 15/12/2026 (à tarde)

Foram à produção o Membros no celular (PR #170), as datas no dia de Belém (PR #173) e o "Meus vínculos" da secretária (PR #174).

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): o Membros no celular mudou.
- **Membros no celular (#163):** tudo o que se faz no Membros pelo computador agora também se faz pelo celular: escolher a congregação
  e ver todos os avisos no painel, mudar a ordem da lista de pessoas, ver os dados pessoais na ficha, pular uma ficha ao completar,
  filtrar as fichas repetidas, usar um modelo de carteirinha guardado, mudar o mapa das colunas da importação, voltar ao passo 1, ver as
  listas e baixar o relatório da importação, e, para o membro, todas as partes do "Minha vida". O que saía cortado na tela pequena foi
  acertado. Só criar e editar o modelo da carteirinha continua no computador.
- **Crise (#161):** quem faz 18 anos passa a receber o aviso da crise à meia-noite do aniversário, no horário de Belém (antes, às 21h da
  véspera).
- **Órgãos, as cadeiras (#161):** o mandato vale até a meia-noite do último dia, no horário de Belém, e a cadeira criada ou encerrada à
  noite fica com a data do próprio dia (antes, às 21h o mandato já aparecia vencido e as datas da noite caíam no dia seguinte). As
  comissões e a CLI contam a pessoa até o fim do último dia do mandato, como a tela das cadeiras.
- **Recertificação de acesso (#161):** o prazo criado à noite conta do dia de Belém (antes, caía um dia depois).
- **Membros, Meus vínculos (#144):** quando a secretária liga a própria ficha a um parente, o vínculo passa a aparecer no "Meus
  vínculos" das duas pessoas (antes, só a secretaria o via). Os vínculos feitos antes disso continuam como estavam: para aparecerem,
  a secretária desliga e liga de novo.

## 15/12/2026

O Financeiro foi à produção duas vezes: o lote da gráfica (PR #166) e a 2ª leva (PR #169).

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): o Financeiro ganhou telas novas.
- **Financeiro, o rateio dos 60% (#125):** a Tesouraria Geral faz o rateio repasse por repasse, em duas páginas (escolhe os
  repasses conferidos, cada um com os 60% do que trouxe, e vê a divisão entre o Presidente, o Tesouro Geral e a Convenção, com o
  dízimo do pastor) e corrige com estorno e o motivo; a congregação vê para onde foram os 60% dela no mês, e a área, no rateio
  de hoje.
- **Financeiro, a situação do tesouro (#126):** a Tesouraria Geral e o Conselho Fiscal veem o que está nos centros do Presidente, do
  Tesouro Geral e da Convenção, o que entrou pelo rateio e o que saiu; a saída de cada centro se lança com a foto da nota e se
  corrige com estorno; a congregação vê o que os 60% dela levaram a cada centro no mês, e a área, no rateio de hoje.
- **Financeiro, a folha do mural (#127):** a folha do mural do mês fechado (50 nomes por folha, sem valor, com as contas, as
  assinaturas e um QR em cada folha) sai pronta para imprimir no Relatório do mês; quem tem o papel na mão (a folha do mural ou o
  recibo do repasse, que volta a ter o QR) confere pelo QR, sem entrar no sistema.
- **Financeiro, os gráficos (#128):** na Visão geral, cada um monta o seu gráfico (os números; barras, linhas ou faixas; o mês, 6
  meses ou o ano; a Igreja toda, por área ou por congregação), vê como tabela e guarda até 8 em Meus gráficos; cada nível vê só o
  que é dele.
- **Financeiro, Para o contador (#129):** a Tesouraria Geral vê o ano numa linha (os meses fechados pelo Conselho Fiscal, o pacote e
  os prazos da ECD e da ECF), cadastra o escritório de contabilidade, baixa a planilha do pacote (o livro diário, o razão, os
  balancetes e o resultado do período, no regime de caixa) e anota quando mandou; a área e a congregação veem os relatórios que
  faltam no ano.
- **Minha vida, Minhas contribuições (#134):** "Meus dízimos" agora é "Minhas contribuições": o membro vê, mês a mês desde
  01/01/2027, o dízimo e a oferta voluntária que a tesouraria lançou no nome dele (com o número do recibo e do bloco), o Pix que
  informou esperando o recibo e o Pix não confirmado, com o motivo; só ele vê.
- **Financeiro, o fechamento do mês (#135):** o Conselho Fiscal confere e fecha o mês no sistema (cada nota conferida por 2 dos 3
  conselheiros, o pedido de correção, o voto final por maioria e a reabertura só com a autorização do Ministério), e o Relatório do
  mês mostra o relatório fechado de cada congregação, para a congregação, a área, a Geral e o Conselho, com a impressão para a
  prestação de contas.
- **Financeiro, o saldo da congregação na Geral (muda o que já está na produção):** os 60% de cada repasse saem do saldo da
  congregação na Geral quando a Geral confere o repasse, e não mais só quando o relatório do mês fecha. No extrato do Saldo na
  Geral, no lugar da linha "Relatório de novembro", vem uma linha "Parte da Geral · repasse 11 a 20/11" por repasse conferido, e o
  saldo desce a cada conferência. O Mandar o repasse, o Receber o repasse e o recibo dizem quanto sai deste repasse e qual é a parte
  da Geral do mês.
- **Financeiro no celular:** no celular, Para o contador, os gráficos e o Fechamento do mês têm tudo o que o notebook tem, menos a
  tabela do gráfico, que não cabe no telefone.

- **Financeiro, lote da gráfica (#155):** a Tesouraria Geral cadastra o lote de blocos que a gráfica imprime e marca a
  chegada digitando as faixas que vieram de verdade; os números que a gráfica pulou não viram bloco e, se ela os mandar
  depois, entram no mesmo lote, até o tanto pedido. O sistema recusa, antes de salvar, a faixa antes do pedido, acima do
  tanto pedido ou longe dele, e a data antes do cadastro do lote. Digitou errado? "Desfazer a chegada" volta o lote a
  esperar a gráfica, enquanto nenhum bloco foi entregue.
- **Financeiro, recibo do repasse (#155):** o recibo aceito sai impresso numa folha A4, com o código e o QR.

## 11/12/2026

O Membros foi à produção de novo (PR #160).

- **Depois da publicação, recarregue a tela** (F5; no aplicativo instalado, feche e abra de novo): o menu e as telas de
  Permissões e do Membros mudaram.
- **Membros, cadastro (#143 e #149):** várias secretarias podem cadastrar ao mesmo tempo sem erro e sem matrícula repetida; a
  matrícula digitada que já é de outra ficha é recusada com um aviso, e nada é gravado por cima.
- **Membros, quem só consulta (#147):** a Geral pode dar a um papel só o "ver" do cadastro de membros (por exemplo, ao pastor
  de área), sem poder mudar nem ver o CPF inteiro.
- **Permissões, prazo (#148):** o acesso pode vencer numa data exata, como 31/12/2027, além do prazo em meses.
- **Financeiro e fila de cadastros (#153 e #154):** quando duas pessoas gravam a mesma coisa ao mesmo tempo, o sistema responde
  "Tente de novo" em vez de dar erro, e nada fica gravado pela metade.
- **Segurança (#158):** as rotas que só gravam, no Financeiro e no Membros, recusam qualquer pedido que não seja de gravar; quem
  só vê não muda nada por esse caminho.
- **Membros, juntar fichas (#110):** antes da importação, uma conferência no GitHub diz se o banco deixa juntar e desfazer as
  fichas; sem essa permissão, o desfazer explica o motivo e não estraga nada.
- **Membros, importação (#79):** o ensaio com 300 pessoas inventadas rodou e foi medido: 276 entraram e 24 ficaram de fora, como
  o esperado.

Correções do Membros e do acesso (PR #162).

- **Membros, fila de cadastros (#156):** quando outra secretaria grava no mesmo instante, o "Completar e aceitar" guarda o que
  foi digitado e pede para tentar de novo, em vez de dar erro; e, se outra pessoa já resolveu o cadastro, o aviso fica na tela
  com o nome da pessoa.
- **Acesso (#157):** o acesso que vence num dia vale até a meia-noite desse dia, no horário de Belém, em todo o sistema (antes,
  em algumas telas e avisos, acabava às 21h).

## 10/12/2026

O Membros foi à produção (PR #145).

- **Login novo (#120):** todos entram com a matrícula e a sua senha, que o navegador guarda; o aparelho fica lembrado por 30
  dias; sem PIN e sem código por e-mail (o e-mail só no "Esqueci a senha"); na Geral, a digital depois da senha. Ganhar,
  trocar ou perder um cargo não muda a senha de ninguém.
- **Membros, dados que não repetem (#124):** o nome completo, o celular e o e-mail não repetem entre as fichas (como o CPF): o
  cadastro, a ficha, Meus Dados e as sugestões recusam e dizem com quem repete; na importação, o nome repetido fica de fora e
  quem divide o celular ou o e-mail com a família entra sem ele, tudo no relatório.
- **Membros, fichas repetidas (#109 e #111):** a tela nova em 4 abas mostra as fichas que parecem da mesma pessoa, os números a
  conferir e as junções feitas, e permite desfazer uma junção e marcar duas fichas; fora da Geral, só se juntam as duplas que o
  sistema aponta.
- **Membros, cadastro (#113):** a lista de congregações do cadastro traz todas as congregações do seu alcance, mesmo a que ainda
  não tem ninguém no rol.
- **Membros, cadastro (#114):** o Cadastrar pessoa e o Cadastro rápido avisam ao abrir, antes da importação, que as matrículas
  novas só começam depois dela (antes só se descobria ao salvar).
- **Membros, desligamentos (#118):** a tela de Desligamentos diz o que fazer até a saída nova: anotar quem saiu (matrícula,
  nome, data e motivo) e guardar na secretaria da congregação; a carta de mudança sai no papel.
- **Segurança (#92):** todo envio de código passa por um verificador de segredos (senhas e chaves) no GitHub; se alguém colar
  um segredo, o envio fica vermelho sem mostrar o valor.
- **Membros, parentes da ficha (#90):** só a secretaria da congregação liga e desliga os parentes da ficha; em "Meus vínculos"
  o membro vê os parentes que a secretaria ligou.
- **Site (#90):** a pergunta "este e-mail é de membro?" só responde ao site da igreja, com a chave combinada.
- **Login (#120):** o mesmo celular escrito com o +55 ou com o 0 na frente não conta mais como troca do contato de quem tem
  cargo.

O Financeiro, 1ª leva, foi à produção (PR #150).

- **Finanças novo no ar (1ª leva):** a entrada "Finanças" abre o módulo novo. A Tesouraria Geral cadastra os blocos de recibo da
  gráfica, entrega às congregações e recebe de volta; cada folha mostra o que aconteceu com ela (lançada, cancelada, arrancada,
  extraviada ou que não veio impressa).
- **Lançar dízimos e ofertas (#81):** a congregação lança as folhas do bloco numa planilha, com os totais do mês ao vivo; a área e a
  Geral escolhem a congregação.
- **Quem deu (#90 e a decisão de 09/12):** a procura do dizimista traz só os membros da própria congregação; o visitante é lançado
  pelo nome. Ao lançar ou corrigir, só se escolhe quem aparece na procura (membro ativo, sem pedido de exclusão).
- **Dízimo por Pix (#82):** o membro informa o Pix em "Meus dízimos"; a tesouraria liga o Pix a uma folha do bloco ou o recusa com o
  motivo, e o membro é avisado.
- **Repasse e recibo (#83):** a congregação manda o repasse para a Geral e a Tesouraria Geral recebe, conta a espécie na hora e dá o
  recibo, com o código do recibo impresso; a área acompanha os repasses do mês. O fechamento do mês fica provisório até as despesas da congregação entrarem.
- **Caixa único (#84):** o caixa da Tesouraria Geral mostra o livro do dia, a espécie e o Pix em contas separadas, e anota, com a
  foto do comprovante, quando a espécie é levada ao banco e vira Pix.
- **Saldos (#85):** a Tesouraria Geral, a área e a congregação veem quanto cada congregação tem na Geral, como um extrato sem mês;
  os saldos de abertura de 31/12/2026 são lançados pela Tesouraria Geral com o comprovante e valem quando a maioria do Conselho
  Fiscal confirma.
- **Departamentos e secretarias (#86):** a Tesouraria Geral lança as entradas e as saídas de cada departamento e secretaria geral
  (com a nota na saída), o livro de cada um mostra o saldo, e o Conselho Fiscal confere o saldo de abertura dos 8 de uma vez.
- **A virada para 2027:** o que é de 2026 já está nos saldos de abertura de 31/12/2026: o lançamento, o Pix do membro, o repasse e o
  livro dos departamentos e secretarias só aceitam dia a partir de 01/01/2027. O recibo do repasse sai com o código impresso; o QR volta na 2ª leva.
- **Finanças, quem só consulta (#142):** o Secretário Geral passa a só consultar o Financeiro: vê todas as telas, sem os botões de
  lançar, pagar e fechar; o Presidente continua lançando.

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
