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
    quem: 'Presidente e Secretaria Geral veem a Igreja toda; o pastor de área, as congregações da área dele; o dirigente, a congregação dele. O líder de um departamento não passa por aqui: cai direto na página dele.' },
  r42Entrada, r42Pf('pres', 'sg', 'jonas', 'abel'), {
    pres: 'O Presidente olha, compara e abre qualquer um. Não precisa preencher nada.', sg: 'A Secretaria Geral vê a mesma tela e ainda o botão de cobrar: o lembrete vai só para quem falta mandar o relatório de abril.',
    jonas: 'O pastor da área vê os 8 só nas congregações dele: quem mandou e onde falta líder.', abel: 'O dirigente vê os 8 dentro da congregação dele, com o nome de cada líder e a situação do relatório. Onde falta líder, ele põe pela Estrutura.' }),
  r42T('r42-duas', 'A entrada', 'Quem tem dois cargos', {
    faz: 'em congregação pequena a mesma pessoa lidera um departamento e ajuda em outro. Ela vê as duas páginas no alto do menu e troca com um toque, sem sair nem entrar de novo.',
    ex: 'a Ir. Ester é líder das Senhoras e vice das Crianças em Recanto. Ela faz o relatório das Senhoras, toca em “Crianças” e já está na outra página.',
    quem: 'qualquer pessoa com mais de um cargo. Em cada página, ela pode só o que aquele cargo permite.' },
  r42Duas, [['ester', 'Na página das Senhoras'], ['ester2', 'Depois do toque: Crianças']], { ester: 'Toque em “Crianças”, no menu do lado (no celular, no alto), para ver a troca.', ester2: 'Agora ela está nas Crianças. O menu é o mesmo; mudam o nome, os números e o que o cargo de vice permite.' }),
  r42T('r42-inicio', 'Início', 'O início da página', {
    faz: 'a primeira tela de cada líder. Em cima, quatro números; no meio, “O que fazer agora”, em ordem; ao lado, os próximos dias. Cada linha tem o botão que já leva ao lugar certo.',
    ex: 'na quinta, a Ir. Lídia abre o celular e vê três coisas: mandar o relatório de abril, anotar quantas vieram ao círculo de oração e visitar três irmãs que não têm vindo.',
    quem: 'a líder local vê a congregação; a líder de área, as congregações dela; a líder geral e o Presidente, a Igreja toda; a tesoureira cai no que é dela, o caixa. Vice e secretária veem o mesmo que a líder e podem ajudar a preencher.' },
  r42Inicio, r42Pf('lidia', 'neide', 'edna', 'marlene', 'pres'), {
    lidia: 'A líder local cuida da congregação dela: a agenda, as visitas e o relatório.', neide: 'A tesoureira entra e já pode lançar entrada ou saída. O que voltou da Tesouraria Geral aparece em primeiro lugar.', edna: 'A líder de área confere os relatórios que chegam, lembra quem não começou e vê onde falta líder.',
    marlene: 'A líder geral vê as 4 áreas lado a lado e confirma o que as áreas já conferiram.', pres: 'O Presidente vê a mesma página, sem nada para preencher: só o que chama a atenção.' }),
  r42T('r42-pessoas', 'Início', 'As pessoas do departamento', {
    faz: 'a lista de quem faz parte, tirada do cadastro de Membros pela idade e pelo estado civil. Ninguém digita nome aqui. Dá para ver quem não tem vindo e marcar a visita.',
    ex: 'a Dalva não vem há 5 semanas. A Ir. Lídia toca em “Marcar as visitas”, e a visita já entra na agenda e conta no relatório.',
    quem: 'os nomes e o telefone, só a líder local, a vice e a secretária daquela congregação, e o dirigente. Área e Geral veem quantas são, sem os nomes.' },
  r42Pessoas, r42Pf('lidia', 'edna'), { lidia: 'A líder local vê os nomes, porque é ela quem cuida de cada uma.', edna: 'A líder de área vê quantas há em cada congregação.' }),
  r42T('r42-lideres', 'Lideranças', 'Quem lidera e onde falta', {
    faz: 'quem é líder, vice, secretária e tesoureira em cada congregação, na área e na Geral, e onde está vago. O cargo se põe num lugar só, a Estrutura; aqui ele aparece sozinho.',
    ex: 'Bela Vista ficou sem líder em março. A Ir. Edna toca na linha, avisa o dirigente, e ele põe a nova líder. No mesmo dia o nome dela aparece aqui.',
    quem: 'cada um vê o seu nível. Quem põe: o dirigente, o líder local; o pastor da área, o líder de área; o Presidente, os gerais. Só o líder é obrigatório.' },
  r42Lideres, [['lidia', 'Líder local'], ['edna', 'Líder de área'], ['vago', 'Ela toca em Bela Vista'], ['por', 'O dirigente põe, na Estrutura'], ['marlene', 'Líder geral']], {
    lidia: 'A líder local vê quem serve com ela e para quem ligar na área e na Geral.', edna: 'A líder de área vê as 12 congregações numa tela só, com o que está vago.', vago: 'O que acontece quando ela toca numa congregação sem líder.',
    por: 'O dirigente põe o líder pela tela que já existe na Estrutura. O acesso da pessoa nasce do cargo, sem mais nenhum passo.', marlene: 'A líder geral vê a diretoria dela, as 4 áreas e a lista de onde falta.' })
];
TELAS.unshift(...TELAS_R42.map(t => Object.assign({}, t, { rodada: 42 })));
