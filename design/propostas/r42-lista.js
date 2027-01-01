/* ---------------- A LISTA DAS TELAS E AS EXPLICAÇÕES ---------------- */
const EXPLICA_R42 = `<p><strong>Um módulo só, com uma página para cada um dos 8.</strong> A líder das Senhoras entra e cai direto na página das Senhoras, com o nome e o menu dela. O Presidente e a Secretaria Geral entram vendo os 8 e tocam em qualquer um para abrir. Usei as <strong>Senhoras como modelo</strong>: as Crianças, a Mocidade e os Homens têm as mesmas telas, com o nome deles.</p>
<p><strong>Cada coisa se lança uma vez só.</strong> O culto que a líder marcou na agenda já conta no relatório do mês; a oferta que a tesoureira lançou no caixa também. No relatório ela só confere e digita o que falta.</p>
<p><strong>Onde está cada coisa:</strong> aqui ficam a entrada, o início, as lideranças, a agenda e os relatórios dos 4 departamentos. O <strong>Caixa</strong> e os <strong>Resultados</strong> estão na rodada 45; a <strong>sala das crianças</strong> e a Família, na 46; Missões e Ação da Fé, na 43; a Escola Bíblica, na 44. Os nomes e os números são inventados.</p>`;
const R42_PF = { lidia: 'Líder local', neide: 'Tesoureira local', edna: 'Líder de área', marlene: 'Líder geral', pres: 'Presidente', sg: 'Secretaria Geral', jonas: 'Pastor da área', abel: 'Dirigente' };
const r42Pf = (...L) => L.map(x => (Array.isArray(x) ? x : [x, R42_PF[x]]));
const TELAS_R42 = [
  r42T('r42-entrada', 'A entrada', 'Todos os 8', {
    faz: 'a primeira tela de quem vê tudo. Os 4 departamentos de um lado e as 4 secretarias do outro, cada um com quantas pessoas tem, o que fez no mês, se subiu ou caiu, e quantas congregações já mandaram o relatório. Tocou, abre a página dele.',
    ex: 'o Presidente abre e vê, sem procurar, que os Homens fizeram 9 cultos a menos que em fevereiro e que a Família está sem líder em 12 congregações.',
    quem: 'Presidente e Secretaria Geral veem a Igreja toda; o pastor de área, as congregações da área dele; o dirigente, a congregação dele. O líder de um departamento não passa por aqui: cai direto na página dele.', ja: 'o painel do mês, com os departamentos separados das secretarias.', novo: 'tocar em um dos 8 e abrir a página dele; o aviso do que precisa de atenção.' },
  r42Entrada, r42Pf('pres', 'sg', 'jonas', 'abel'), {
    pres: 'O Presidente olha, compara e abre qualquer um. Não precisa preencher nada.', sg: 'A Secretaria Geral vê a mesma tela e ainda o botão de cobrar: o lembrete vai só para quem falta mandar o relatório de abril.',
    jonas: 'O pastor da área vê os 8 só nas congregações dele: quem mandou e onde falta líder.', abel: 'O dirigente vê os 8 dentro da congregação dele, com o nome de cada líder e a situação do relatório. Onde falta líder, ele põe pela Estrutura.' }),
  r42T('r42-duas', 'A entrada', 'Quem tem dois cargos', {
    faz: 'em congregação pequena a mesma pessoa lidera um departamento e ajuda em outro. Ela vê as duas páginas no alto do menu e troca com um toque, sem sair nem entrar de novo.',
    ex: 'a Ir. Ester é líder das Senhoras e vice das Crianças em Recanto. Ela faz o relatório das Senhoras, toca em “Crianças” e já está na outra página.',
    quem: 'qualquer pessoa com mais de um cargo. Em cada página, ela pode só o que aquele cargo permite.', novo: 'a tela inteira.' },
  r42Duas, [['ester', 'Na página das Senhoras'], ['ester2', 'Depois do toque: Crianças']], { ester: 'Toque em “Crianças”, no menu do lado (no celular, no alto), para ver a troca.', ester2: 'Agora ela está nas Crianças. O menu é o mesmo; mudam o nome, os números e o que o cargo de vice permite.' }),
  r42T('r42-inicio', 'Início', 'O início da página', {
    faz: 'a primeira tela de cada líder. Em cima, quatro números; no meio, “O que fazer agora”, em ordem; ao lado, os próximos dias. Cada linha tem o botão que já leva ao lugar certo.',
    ex: 'na quinta, a Ir. Lídia abre o celular e vê três coisas: mandar o relatório de abril, anotar quantas vieram ao círculo de oração e visitar três irmãs que não têm vindo.',
    quem: 'a líder local vê a congregação; a líder de área, as congregações dela; a líder geral e o Presidente, a Igreja toda; a tesoureira cai no que é dela, o caixa. Vice e secretária veem o mesmo que a líder e podem ajudar a preencher.', ja: 'o painel que mostra o que falta no relatório.', novo: 'o resto: a agenda, o caixa, as pessoas e as lideranças juntas.' },
  r42Inicio, r42Pf('lidia', 'neide', 'edna', 'marlene', 'pres'), {
    lidia: 'A líder local cuida da congregação dela: a agenda, as visitas e o relatório.', neide: 'A tesoureira entra e já pode lançar entrada ou saída. O que voltou da Tesouraria Geral aparece em primeiro lugar.', edna: 'A líder de área confere os relatórios que chegam, lembra quem não começou e vê onde falta líder.',
    marlene: 'A líder geral vê as 4 áreas lado a lado e confirma o que as áreas já conferiram.', pres: 'O Presidente vê a mesma página, sem nada para preencher: só o que chama a atenção.' }),
  r42T('r42-pessoas', 'Início', 'As pessoas do departamento', {
    faz: 'a lista de quem faz parte, tirada do cadastro de Membros pela idade e pelo estado civil. Ninguém digita nome aqui. Dá para ver quem não tem vindo e marcar a visita.',
    ex: 'a Dalva não vem há 5 semanas. A Ir. Lídia toca em “Marcar as visitas”, e a visita já entra na agenda e conta no relatório.',
    quem: 'os nomes e o telefone, só a líder local, a vice e a secretária daquela congregação, e o dirigente. Área e Geral veem quantas são, sem os nomes.', ja: 'a conta das pessoas pela idade e pelo casamento.', novo: 'a lista com os nomes e quem não tem vindo.' },
  r42Pessoas, r42Pf('lidia', 'edna'), { lidia: 'A líder local vê os nomes, porque é ela quem cuida de cada uma.', edna: 'A líder de área vê quantas há em cada congregação.' }),
  r42T('r42-lideres', 'Lideranças', 'Quem lidera e onde falta', {
    faz: 'quem é líder, vice, secretária e tesoureira em cada congregação, na área e na Geral, e onde está vago. O cargo se põe num lugar só, a Estrutura; aqui ele aparece sozinho.',
    ex: 'Bela Vista ficou sem líder em março. A Ir. Edna toca na linha, avisa o dirigente, e ele põe a nova líder. No mesmo dia o nome dela aparece aqui.',
    quem: 'cada um vê o seu nível. Quem põe: o dirigente, o líder local; o pastor da área, o líder de área; o Presidente, os gerais. Só o líder é obrigatório.', ja: 'pôr o líder local, de área e geral, na Estrutura.', novo: 'esta vista dentro da página, e os cargos de vice, secretário e tesoureiro.' },
  r42Lideres, [['lidia', 'Líder local'], ['edna', 'Líder de área'], ['vago', 'Ela toca em Bela Vista'], ['por', 'O dirigente põe, na Estrutura'], ['marlene', 'Líder geral']], {
    lidia: 'A líder local vê quem serve com ela e para quem ligar na área e na Geral.', edna: 'A líder de área vê as 12 congregações numa tela só, com o que está vago.', vago: 'O que acontece quando ela toca numa congregação sem líder.',
    por: 'O dirigente põe o líder pela tela que já existe na Estrutura. O acesso da pessoa nasce do cargo, sem mais nenhum passo.', marlene: 'A líder geral vê a diretoria dela, as 4 áreas e a lista de onde falta.' }),
  r42T('r42-rel', 'Relatórios', 'O relatório, campo por campo', {
    faz: 'o relatório do mês de cada departamento, com todos os campos. As pessoas vêm do cadastro; os cultos, as visitas e a integração, da agenda; as entradas, do caixa; a mensalidade e a divisão são conta do sistema. O líder confere e envia.',
    ex: 'em abril as Senhoras de Vila Nova fizeram 10 cultos. A Ir. Lídia não digitou 10: ela foi anotando cada um no dia, e o relatório somou.',
    quem: 'preenche o líder local, com a ajuda do vice e do secretário. Sem líder, preenche o dirigente ou a área. O tesoureiro cuida só do dinheiro, no caixa.',
    ja: 'a tela inteira, com estes mesmos campos, prazos e divisão (rodada 39).',
    novo: 'os números da agenda e do caixa já chegam somados. As fotos do Pix ficam no caixa, não mais aqui. Quem não anotou durante o mês põe tudo de uma vez no fim: “8 círculos de oração”.', rot: 'Qual departamento' },
  r42Rel, [['sen', 'Senhoras'], ['cri', 'Crianças'], ['moc', 'Mocidade'], ['hom', 'Homens']], {
    sen: 'Senhoras: contam também as matriculadas e a tarde de louvor. Os R$ 60,00 em “Outros” são os convites do Chá das mães.', cri: 'Crianças: não há “em comunhão”; contam as crianças, os visitantes e as evangelizadas.', moc: 'Mocidade: contam os jovens evangelizados. Os R$ 80,00 em “Outros” são da venda de lanches.', hom: 'Homens: os mesmos campos das Senhoras; a divisão é outra, metade para a Geral.' }),
  r42T('r42-enviar', 'Relatórios', 'Enviar e acompanhar', {
    faz: 'antes de enviar, o mês aparece ao lado do mês passado, para a líder ver se cresceu ou caiu. Depois, ela acompanha onde o relatório está e vê se alguém corrigiu algum número, com o motivo.',
    ex: 'a Ir. Lídia vê que fez 1 culto a mais e 2 visitas a mais que em março, e que a integração caiu de 3 para 2. Ela envia e, no dia 08, vê a correção da área.',
    quem: 'envia o líder local. O dirigente vê tudo o que foi enviado na congregação dele.', ja: 'o resumo antes de enviar e os 5 passos.', novo: 'a comparação com o mês passado na hora de enviar e a lista dos meses ao lado.', rot: 'O momento' },
  r42Enviar, [['envia', 'Na hora de enviar'], ['foi', 'Enviado'], ['corr', 'A área corrigiu']], { envia: 'O sistema mostra o resumo e pergunta uma vez só.', foi: 'O caminho até ser aceito e os meses anteriores.', corr: 'A líder não perde o que escreveu: vê o número de antes, o novo e o motivo.' }),
  r42T('r42-conferir', 'Relatórios', 'Conferir, confirmar e aceitar', {
    faz: 'o caminho do relatório depois que o local envia. A área confere, a liderança geral confirma e a Secretaria Geral aceita. O que está muito diferente do mês passado aparece primeiro, com a etiqueta “olhe”.',
    ex: 'Cidade Jardim mandou 21 casas visitadas, e em março eram 12. A Ir. Edna liga para a líder, descobre que 9 foram de Vila Nova e corrige, com o motivo.',
    quem: 'líder de área, liderança geral e Secretaria Geral, cada um no seu passo. Quem preencheu no lugar do local não confere o próprio relatório.',
    ja: 'a fila, o que aconteceu, corrigir com o motivo, aceitar e travar, devolver à Geral.', novo: 'o mês passado embaixo de cada número, a etiqueta “olhe” e aceitar de uma vez os que não têm aviso.' },
  r42Conferir, [['edna', 'Líder de área'], ['corrige', 'A área corrige um número'], ['marlene', 'Líder geral'], ['sg', 'Secretaria Geral']], { edna: 'À esquerda, o que chegou; no meio, o relatório com o mês passado embaixo.', corrige: 'Corrigir pede o motivo. O local e a Geral veem.', marlene: 'A líder geral confirma de uma vez os que estão certos e abre só os que têm aviso.', sg: 'A Secretaria Geral confere os dos 8. Depois de aceito, ninguém muda mais.' }),
  r42T('r42-cobrar', 'Relatórios', 'Quem falta, e a cobrança', {
    faz: 'a lista de quem ainda não mandou, com o botão de lembrar. O lembrete já sai escrito, com o nome do departamento e da congregação.',
    ex: 'faltam 5 na Área 2. A Ir. Edna toca uma vez em “Lembrar os 5”. Em Bela Vista, que está sem líder, o aviso vai ao dirigente.',
    quem: 'a líder de área cobra as congregações dela; a líder geral, as áreas; a Secretaria Geral, os 8.', ja: 'a contagem de quem falta, no painel.', novo: 'o botão de lembrar e o lembrete que sai sozinho.' },
  r42Cobrar, r42Pf('edna', 'marlene', 'sg'), { edna: 'A líder de área vê cada congregação e a quem o aviso vai.', marlene: 'A líder geral cobra por área.', sg: 'A Secretaria Geral vê em qual dos 8 falta mais.' }),
  r42T('r42-papel', 'Relatórios', 'O relatório no papel', {
    faz: 'uma folha só, pronta para imprimir ou guardar em PDF: a da congregação, com as assinaturas, e a da Geral, com a soma das áreas.',
    ex: 'a Ir. Marlene leva a folha de março para a reunião da diretoria das Senhoras.',
    quem: 'cada um imprime o do seu nível.', ja: 'imprimir e baixar.', novo: 'a folha com o rosto do departamento e o lugar das assinaturas.', rot: 'Qual folha' },
  r42Papel, [['lidia', 'A da congregação'], ['marlene', 'A da Geral']], { lidia: 'O relatório de abril de Vila Nova.', marlene: 'A soma de março, já aceita.' }),
  r42T('r42-campos', 'Relatórios', 'O que cada relatório pede', {
    faz: 'os 4 departamentos lado a lado: o que cada um pede e de onde vem cada número. E a mensalidade, a divisão com a Geral e os prazos. A Secretaria Geral muda por aqui, sem programador.',
    ex: 'só as Crianças contam visitantes; só as Senhoras e os Homens contam matriculados e tarde de louvor.',
    quem: 'só a Secretaria Geral muda. O Presidente vê.', ja: 'os campos, a divisão e os prazos, cada um na sua tela.', novo: 'os 4 lado a lado. Nenhum campo de hoje some: muda só de onde vem o número.', rot: 'A aba' },
  r42Campos, [['sg', 'O que cada um pede'], ['regra', 'Mensalidade, divisão e prazos']], { sg: 'Quase nada se digita: o que foi anotado na agenda e no caixa já vem.', regra: 'São os valores que estão hoje na tela de regras; a Secretaria Geral muda quando quiser.' })
];
TELAS.unshift(...TELAS_R42.map(t => Object.assign({}, t, { rodada: 42 })));
