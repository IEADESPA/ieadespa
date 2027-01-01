/* ---------------- A LISTA DAS TELAS E AS EXPLICAÇÕES ---------------- */
const EXPLICA_R44 = `<p><strong>A Escola Bíblica inteira num lugar só.</strong> A chamada, as classes, a matrícula, as lições, o relatório, as revistas e o caixa ficam na mesma página, dentro de “Departamentos e Secretarias”. Ninguém mais faz a chamada num lugar e vai a outro mandar o relatório.</p>
<p><strong>O professor faz a chamada, e o resto sai dela.</strong> O relatório do mês, a oferta no caixa, quem está faltando e a sugestão de quantas revistas pedir vêm da chamada. A congregação pequena, que ainda não usa a chamada, lança só os totais de cada domingo e manda o mesmo relatório.</p>
<p><strong>O que ficou de fora da tela antiga, e por quê:</strong> “abrir” e “fechar” a lição (o domingo agora se guarda sozinho quando as classes terminam); baixar a turma antes de ficar sem internet (o celular guarda sozinho); digitar o número da pessoa para matricular (agora é pelo nome); lançar oferta solta, fora da chamada (era digitar duas vezes). As perguntas com nota, o certificado e as medalhas ficam para mais tarde.</p>
<p><strong>Lideranças e Agenda</strong> são iguais nos 8 e estão na rodada 42; o Caixa e os Resultados completos, na 45. Os nomes e os números são inventados; hoje, nos desenhos, é quinta, 06/05/2027.</p>${typeof TELAS_R44B === 'undefined' ? '<p><strong>Ainda vão entrar nesta mesma página:</strong> o relatório do mês, as revistas, o que muda no caixa e nos resultados, e a ligação com as Crianças. O que o senhor já respondeu, e o que estiver escrevendo, fica guardado.</p>' : ''}`;
const TELAS_R44 = [
  r42T('r44-chamada', 'A chamada do domingo', 'A chamada, na classe', {
    faz: 'a tela que mais se usa. O professor toca no nome de quem veio; quem não for tocado fica como falta. Depois conta as Bíblias, as revistas e a oferta, e envia. Funciona sem internet.',
    ex: 'o Marcos tem 18 jovens. Em 1 minuto ele toca nos 13 que vieram, põe 2 visitantes e envia. A capela está sem sinal: o celular guarda e manda sozinho depois.',
    quem: 'só o professor daquela classe; a superintendente e o dirigente podem fazer por ele. Dá para corrigir até o relatório do mês ser enviado.' },
  r44Chamada, [['chamar', '1. Tocar em quem veio'], ['visitante', '2. Pôr visitante'], ['semnet', '3. Sem internet'], ['fechar', '4. Bíblias e oferta'], ['pronta', '5. Enviada']], {
    chamar: 'O nome inteiro é o botão. Quem está há 3 domingos ou mais sem vir já aparece avisado.', visitante: 'Do visitante só se pede o nome. O telefone é se ele quiser.', semnet: 'Nada muda para o professor: a faixa amarela só avisa que o celular está guardando.',
    fechar: 'O que não dá para tocar no nome: quantas Bíblias, quantas revistas e a oferta da classe.', pronta: 'Enviou, acabou. Estes números já estão no relatório de maio.' }),
  r42T('r44-domingo', 'A chamada do domingo', 'O domingo da congregação', {
    faz: 'a superintendente vê as classes num quadro só: quem já fez a chamada e quem falta. Classe com a chamada no papel? Ela passa só os números. E a congregação pequena, de uma classe só, lança os totais do domingo nesta mesma tela.',
    ex: 'às 10h10 falta a classe dos Adolescentes. A Sara toca em “Passar só os números”, põe 8 presentes e pronto. No Recanto, o Pr. Josué lança os totais em 1 minuto.',
    quem: 'superintendente local e dirigente lançam; o superintendente de área vê quem ainda não lançou e pode lançar os totais por uma congregação que não conseguiu.',
    conferir: 'os dois caminhos, a chamada pelo nome e só os totais, chegam ao mesmo relatório.' },
  r44Domingo, [['manha', 'Superintendente local'], ['numeros', 'Passar só os números'], ['josue', 'Congregação pequena: só os totais'], ['renato', 'Superintendente da área']], {
    manha: 'O quadro soma sozinho. Não existe mais “abrir” nem “fechar” o domingo.', numeros: 'Para a classe que anotou no papel. Conta igual no relatório; só não dá para saber quem faltou.', josue: 'Recanto tem uma classe só, com 24 alunos. O dirigente lança os totais, sem chamar nome por nome.', renato: 'O superintendente da área vê as 12 congregações e lembra as 2 que faltam.' }),
  r42T('r44-faltas', 'A chamada do domingo', 'Quem está faltando', {
    faz: 'a lista de quem não vem há 3 domingos ou mais, feita sozinha pela chamada. Marcou a visita, ela já conta em “Alunos visitados”, no relatório.',
    ex: 'o Caio não vem há 4 domingos. O Marcos passa na casa dele na quarta, toca em “Marcar visita”, e a Sara vê que alguém já foi.',
    quem: 'o professor vê só os da classe dele; a superintendente local e o dirigente, os de todas as classes. Área e Geral não veem nomes.' },
  r44Faltas, [['prof', 'Professor'], ['local', 'Superintendente local'], ['visita', 'Marcar a visita']], { prof: 'Os alunos da classe dele que sumiram.', local: 'Os de todas as classes, com quem já visitou.', visita: 'Três respostas prontas, para não escrever a vida da pessoa no sistema.' }),
  r42T('r44-classes', 'Classes, professores e alunos', 'Classes e professores', {
    faz: 'as classes da congregação, quem ensina em cada uma e o curso de professor. Pôs o professor, ele já vê a classe no celular dele.',
    ex: 'a Sara abre a classe dos Jovens, tira um professor que se mudou e põe outro. O novo já faz a chamada no domingo.',
    quem: 'superintendente local e dirigente põem e tiram; o de área vê e avisa do curso; o geral vê tudo e pode tirar um professor, com o motivo.',
    conferir: 'o curso de professor vencido avisa, mas não impede de dar aula.' },
  r44Classes, [['local', 'Superintendente local'], ['classe', 'Abrir uma classe'], ['josue', 'Congregação de uma classe só'], ['renato', 'Superintendente da área'], ['silas', 'Superintendente geral']], {
    local: 'As 5 classes de Vila Nova. Toque nos Jovens para abrir.', classe: 'O nome, as idades, o professor e a revista da classe.', josue: 'O Recanto escolhe como funciona: uma classe só, e só os totais. Cresceu, troca com um toque.', renato: 'O superintendente da área vê quantas classes há e onde o curso venceu.', silas: 'O geral vê as 4 áreas e acha qualquer professor pelo nome.' }),
  r42T('r44-alunos', 'Classes, professores e alunos', 'Alunos e matrícula', {
    faz: 'a lista dos alunos, a matrícula pelo nome e a mudança de classe. Membro não se digita de novo: vem do cadastro. Quem é de fora entra só com o nome e a idade, e a criança, com o responsável.',
    ex: 'a Rebeca faz 12 anos em maio. A Sara toca em “Mudar de classe”, e a partir do dia 16 ela está nos Adolescentes, com as presenças dela.',
    quem: 'superintendente local e dirigente matriculam; o professor vê a classe dele. Área e Geral veem só quantos são.' },
  r44Alunos, [['lista', 'A lista'], ['membro', 'Matricular quem é da Igreja'], ['fora', 'Matricular quem é de fora'], ['crianca', 'Matricular criança'], ['mudar', 'Mudar de classe']], {
    lista: 'Todos os alunos, com a classe e quantas vezes vieram no mês.', membro: 'Digita três letras, toca no nome e pronto.', fora: 'Só o necessário para a classe saber quem é.', crianca: 'Criança tem sempre um responsável, e ele autoriza.', mudar: 'Pela idade, o sistema sugere; a superintendente confirma.' }),
  r42T('r44-inicio', 'O início e o professor', 'O início da Escola Bíblica', {
    faz: 'a primeira tela de quem cuida da EBD: quantos são, quantos vieram, se subiu ou caiu, e o que falta fazer, com o botão que já leva ao lugar.',
    ex: 'na quinta a Sara abre e vê quatro coisas: mandar o relatório, pedir as revistas, pagar o que falta e visitar quatro alunos.',
    quem: 'a superintendente local vê a congregação; o de área, as 12 dele; o geral e o Presidente, a Igreja toda.' },
  r44Inicio, [['sara', 'Superintendente local'], ['renato', 'Superintendente da área'], ['silas', 'Superintendente geral']], { sara: 'O dia a dia de uma congregação.', renato: 'Onde a presença subiu, onde caiu e quem ainda não mandou o relatório.', silas: 'As 4 áreas lado a lado e em que ponto está o trimestre das revistas.' }),
  r42T('r44-professor', 'O início e o professor', 'A página do professor', {
    faz: 'o professor entra e cai na classe dele: a lição de domingo, o botão da chamada e quem está faltando. Não vê mais nada da Escola.',
    ex: 'o Marcos é professor dos Jovens e também vice-líder da Mocidade: vê as duas páginas e troca com um toque.',
    quem: 'só o professor, e só a classe dele. O acesso nasce quando a superintendente o põe na classe.' },
  r44Prof, [['marcos', 'Professor'], ['marcos2', 'Professor com dois cargos']], { marcos: 'O menu do professor é curto, de propósito.', marcos2: 'As duas páginas dele, no alto do menu. Cada uma só com o que aquele cargo permite.' }),
  r42T('r44-licoes', 'O início e o professor', 'Lições e plano de aula', {
    faz: 'a Superintendência Geral escreve o plano de cada lição uma vez, e ele chega pronto aos professores das 45 congregações, com o arquivo para mostrar.',
    ex: 'o Pb. Silas escreve a lição 7 na quinta; no sábado os professores dos Jovens já têm o plano no celular.',
    quem: 'o geral escreve e manda; a superintendente local vê todas e manda um recado; o professor vê a da classe dele.' },
  r44Licoes, [['prof', 'Professor'], ['sara', 'Superintendente local'], ['silas', 'Superintendente geral escreve']], { prof: 'O plano curto, para ler em 2 minutos antes da aula.', sara: 'As 13 lições do trimestre, o recado aos professores e o horário.', silas: 'Um plano para cada idade. Pode guardar como rascunho.' })
];
if (typeof TELAS_R44B !== 'undefined') TELAS_R44.push(...TELAS_R44B);
TELAS.unshift(...TELAS_R44.map(t => Object.assign({}, t, { rodada: 44 })));
