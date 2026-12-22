// A explicação da rodada 41 (fica na página, FORA do desenho): o que mudou com as respostas dele, as 4 perguntas e a de cada tela.
const EXPLICA_R41 = `<p><strong>Refiz a rodada 40 com as suas respostas.</strong> Cada órgão ganhou a sua tela, e todas têm a mesma forma: quem ocupa as cadeiras, a reunião com a presença e a pauta, e as votações. Quem aprende uma, sabe usar as outras. As pessoas e os números são inventados.</p>
${r40Perguntas([
  ['Na Assembleia Geral, a maioria se conta sobre quem? Podem votar 3.812 pessoas. Contando todas, precisa de 1.907 a favor; se vierem só 1.500, nada se aprova.', ['<strong>(a)</strong> só na Assembleia, sobre <strong>quem assinou a chegada naquele dia</strong> (recomendo: com 1.500 presentes, 751 a favor aprovam);', '<strong>(b)</strong> sobre <strong>todos os que podem votar</strong>, como nos outros órgãos. É assim que está desenhado, porque foi a sua regra.']],
  ['O nome do cadastro de louvor, casais, bandas e coreografia, sem a palavra que o senhor quer largar:', ['<strong>(a)</strong> <strong>Equipes</strong> (recomendo: “Equipe de Louvor”, “Equipe de Casais”);', '<strong>(b)</strong> <strong>Grupos</strong>;', '<strong>(c)</strong> outro nome: escreva qual.']],
  ['O nome de quem lidera cada departamento e secretaria:', ['<strong>(a)</strong> <strong>Líder local</strong>, <strong>Líder de área</strong> e <strong>Líder geral</strong>; na EBD, <strong>Superintendente</strong> local, de área e geral (recomendo);', '<strong>(b)</strong> outros nomes: escreva quais.']],
  ['A idade de cada departamento:', ['<strong>(a)</strong> Crianças até 11 anos; Mocidade de 12 a 35; Senhoras e Homens de 36 em diante (sugestão);', '<strong>(b)</strong> outras idades: escreva quais. Diga também se a moça que casa com 25 anos já passa para as Senhoras.']]
]).replace('Desenhei a resposta (a) de cada uma; se for outra, eu mudo.', 'Na 1, está desenhada a (b), a sua regra; nas outras, a (a).').replace('“1 a, 2 a, 3 a”', '“1 a, 2 a, 3 a, 4 a”')}
<p><strong>O que mudou, pedido por pedido:</strong></p>
<ol>
<li><strong>Os órgãos com tela própria:</strong> Câmara, Assembleia, Diretoria, Conselho Fiscal, Conselho de Ética e o Colégio de Dirigentes (este só opina).</li>
<li><strong>A votação conta sobre o total do órgão.</strong> Com 5 pessoas, 2 a favor não aprovam: precisa de 3. A barra de cada votação mostra isso.</li>
<li><strong>Com 3 faltas, o sistema avisa a Secretaria Geral,</strong> e é ela quem decide a troca. Ele nunca tira ninguém sozinho.</li>
<li><strong>Não se cria conselho:</strong> só comissão, dentro da Câmara, com o motivo e o dia de acabar.</li>
<li><strong>4 departamentos</strong> (pessoas, por idade) <strong>e 4 secretarias</strong> (serviço). Criar outro pede o porquê.</li>
<li><strong>Louvor, casais, bandas e coreografia</strong> num cadastro só deles.</li>
<li><strong>O endereço:</strong> a congregação sugere, a Geral aprova. Sem o sim da Geral, o site não muda.</li>
<li><strong>A família até o 2º grau.</strong> As outras listas ficam como o senhor aprovou na rodada 40.</li>
</ol>`;
const R41_EX_CAM = {
  cadeiras: '<strong>A Ester, da Secretaria Geral, abre a Câmara.</strong> A cadeira vem do cargo: quem é pastor, evangelista ou presbítero, quem dirige congregação, quem lidera um departamento. Ninguém é posto à mão, e a lista se acerta sozinha. O Ev. Caio Barbosa aparece com 3 faltas.',
  reuniao: '<strong>A reunião de domingo, 28/02:</strong> quem veio, quem justificou, quem faltou, e o resumo da pauta, uma linha por assunto. A ata inteira continua no editor de texto. Quem está sem poder ir manda a justificativa pelo celular, e ela aparece aqui para aceitar ou recusar.',
  votacao: '<strong>A barra inteira é a Câmara toda, com 181 pessoas.</strong> A risca marca as 91 que aprovam. O terreno passou, com 96. O congresso em julho teve 84 a favor: foi a maioria de quem veio, mas não da Câmara, e não passou.',
  local: '<strong>O Pr. Abel, dirigente de Vila Nova, tem cadeira na Câmara.</strong> Ele vota pelo celular ou pelo notebook e avisa que não vai à próxima reunião, com o motivo. Vê só os órgãos dele. <em>Para o pastor da área é igual.</em>'
};
const R41_EX_COM = {
  lista: '<strong>As 6 comissões de sempre e as que têm prazo.</strong> O “Conselho de Obras” da rodada 40 virou a comissão da obra de Monte Sião, que acaba em 31/08/2027.',
  nova: '<strong>Criar uma comissão:</strong> o nome, para quê, quando acaba (no máximo 12 meses) e quem faz parte. No dia de acabar, ela se encerra sozinha e fica guardada.',
  votar: '<strong>O exemplo que o senhor deu:</strong> são 5 pessoas, vieram 3, 2 votaram a favor e 1 contra. Não aprova: precisa de 3 das 5.'
};
const R41_EX_FALT = {
  lista: '<strong>Um lugar só para os avisos de todos os órgãos.</strong> Com 2 faltas, a Geral pode lembrar a pessoa. Com 3 seguidas, sem justificativa, aparece “Decidir”.',
  trocar: '<strong>A Ester decide.</strong> O sistema sugere o 1º suplente, mas ela pode pôr outra pessoa, ou deixar o Dc. Jair continuar, com o motivo. <em>Para conferir: quem é trocado deixa só esta cadeira; os outros cargos dele na igreja não mudam.</em>',
  justificar: '<strong>O Pr. Davi, pastor da Área 2, faltou e conta por quê.</strong> Se a Geral aceitar, a falta não entra na conta das 3.'
};
const R41_EX_AG = {
  geral: '<strong>Quem está em comunhão e quem não está, na Igreja toda.</strong> A Geral abre a área, depois a congregação, e chega à pessoa. O motivo de alguém estar sem comunhão não aparece aqui: é reservado.',
  area: '<strong>O pastor da Área 2 vê só as 12 congregações dele.</strong> Os mesmos números, congregação por congregação.',
  local: '<strong>A Débora, da secretaria de Vila Nova, vê as pessoas pelo nome.</strong> A Tânia está em comunhão, mas só vota depois de 90 dias de membro. O Otávio está com a ficha incompleta, e daqui ela completa.',
  reuniao: '<strong>O dia da Assembleia.</strong> Na porta, a pessoa mostra a carteirinha ou diz o nome, e o sistema diz se ela vota ou só assiste. A chegada aparece por área, na hora.',
  votacao: '<strong>Duas votações com a sua regra, sobre todos os que podem votar.</strong> As contas passaram, com 2.180. O nome do 4º Vice-Presidente teve 1.840, mais do que a maioria de quem veio, e mesmo assim não passou. É o caso da <strong>pergunta 1</strong>.'
};
const R41_EX_DIR = {
  cadeiras: '<strong>As 10 cadeiras da Diretoria,</strong> com quem ocupa, até quando e as faltas. A de 4º Vice-Presidente está vaga. “Quem já passou” guarda quem entrou e quem saiu.',
  reuniao: '<strong>Uma reunião com 9 pessoas:</strong> 7 vieram, 1 justificou, 1 faltou. A tela diz se já dá para votar.',
  votacao: '<strong>A reforma do telhado passou com 5 a favor.</strong> Cada quadrado é uma pessoa. <em>Para conferir: a cadeira vaga não entra na conta. São 9 pessoas, e não 10.</em> A troca do carro, com 4 a 3, não passou.'
};
const R41_EX_CF = {
  cadeiras: '<strong>3 titulares e 3 suplentes.</strong> Ao pôr alguém, o sistema olha a família na ficha e avisa se for parente até o 2º grau de alguém da Diretoria.',
  reuniao: '<strong>A Vera não pôde ir, e a Neide, 1ª suplente, entrou no lugar.</strong> O outro suplente pode assistir, mas não vota.',
  votacao: '<strong>São 3 votos: precisa de 2 a favor.</strong> O suplente só vota quando está no lugar do titular.'
};
const R41_EX_CEI = {
  cadeiras: '<strong>7 titulares e 2 suplentes.</strong> A Geral põe e troca as pessoas, como nos outros órgãos. O Dc. Jair chegou a 3 faltas, e o aviso já está com a Geral.',
  reuniao: '<strong>Quem vê esta reunião é o próprio Conselho.</strong> No resumo da pauta vai só o número do caso, nunca o nome de quem responde. <em>Para conferir: a Secretaria Geral vê as cadeiras e as faltas, mas não os casos.</em>',
  votacao: '<strong>3 a favor e 2 contra não aprovam,</strong> porque são 7 pessoas: precisa de 4. O caso continua aberto.'
};
const R41_EX_CDC = {
  cadeiras: '<strong>O Colégio são os pastores de área e os dirigentes.</strong> A cadeira vem do cargo. São 45 congregações, 5 sem dirigente.',
  opiniao: '<strong>O Colégio dá a opinião.</strong> A pergunta sobre o horário teve 29 que acham bom e 8 que não. Isso não obriga: vai junto com o assunto para a Câmara, que decide.'
};
const R41_EX_DEP = {
  lista: '<strong>Os 4 departamentos cuidam de pessoas, pela idade; as 4 secretarias cuidam de um serviço.</strong> Estes 8 não se excluem. O “Ministério de Família” passou a “Secretaria da Família”. As idades são sugestão (pergunta 4).',
  novo: '<strong>Criar outro pede o porquê.</strong> No exemplo, um departamento de adolescentes: o sistema mostra que 12 a 17 anos já é da Mocidade e quantas pessoas mudariam. “Departamento de casais” ele não deixa.',
  ficha: '<strong>Quem lidera a Mocidade em toda a Igreja.</strong> A Geral põe qualquer líder, em qualquer lugar. Os nomes dos cargos são sugestão (pergunta 3).',
  area: '<strong>O pastor da Área 2 põe o líder de área</strong> e vê onde falta líder local. Onde não há dirigente, como em Monte Sião, ele põe também o local.',
  local: '<strong>O dirigente de Vila Nova põe quem lidera cada um dos 8 na congregação.</strong> Falta o líder local da União de Homens. A congregação não cria nem muda o nome.'
};
const R41_EX_EQ = {
  local: '<strong>As 4 equipes de Vila Nova.</strong> Cada uma com quem lidera, as pessoas e o dia do ensaio. A Rute canta no Louvor e continua na União de Senhoras: a equipe não tira ninguém do departamento.',
  nova: '<strong>Criar é simples:</strong> o que é, o nome, quem lidera e quando se reúne. A própria congregação cria, sem pedir à Geral. <em>Para conferir: a equipe não tem caixa próprio.</em>',
  area: '<strong>O pastor da Área 2 vê as equipes das congregações dele</strong> e cria a que junta gente de várias, como o Coral da Área 2.',
  geral: '<strong>A Igreja toda, por tipo e por área.</strong> A Secretaria Geral pode criar, mudar e encerrar qualquer uma. O nome “Equipes” é sugestão (pergunta 2).'
};
const R41_EX_END = {
  local: '<strong>A Débora, da secretaria de Vila Nova, sugere:</strong> o número certo é 418. Ela diz por quê e manda. O site continua com 410 até a Geral aprovar.',
  area: '<strong>O pastor da Área 2 sugeriu o endereço de Monte Sião,</strong> que está sem dirigente, e acompanha: enviada, a Geral confere, resposta. Dá para mudar ou desistir enquanto ninguém respondeu.',
  aprova: '<strong>A Ester vê o de hoje e o sugerido, lado a lado.</strong> O que muda está em amarelo. Confere no mapa e aprova, acerta ou não aprova, com o motivo. Só aí o site muda.',
  nome: '<strong>A Secretaria Geral muda direto, sem pedido,</strong> e só ela muda o nome da congregação. É a tela da rodada 40 que o senhor gostou, com os avisos do que muda.',
  nomearea: '<strong>O nome da área,</strong> também só a Secretaria Geral. O número não muda.'
};
const R41_EX_FAM = { lista: '<strong>A lista agora vai até o 2º grau,</strong> com o grau de cada vínculo: avós, netos, irmãos, cunhados. Tio, sobrinho e primo passam do 2º grau e ficam de fora por enquanto. As outras listas (cargos, consagração, status e prazos) ficam como o senhor aprovou.' };
const R41_ROT = { rot: 'Quem está vendo e em que passo', mod3: 1 };
const TELAS_R41 = [
  r37T('r41-camara', 'A Câmara', 'Órgãos · 1', 'Versão única: as cadeiras, a reunião, as votações e o que vê quem tem cadeira.', 'Versão única: é o modelo dos outros órgãos.', r41Camara, PERFIS41_CAM, R41_EX_CAM, R41_ROT),
  r37T('r41-comissoes', 'As comissões, dentro da Câmara', 'Órgãos · 2', 'Versão única: a lista, uma comissão nova e a votação com 5 pessoas.', 'Versão única: não se cria conselho, cria-se comissão.', r41Comissoes, PERFIS41_COM, R41_EX_COM, R41_ROT),
  r37T('r41-faltas', 'As 3 faltas: o aviso e a troca', 'Órgãos · 3', 'Versão única: os avisos, a decisão da Geral e a justificativa de quem faltou.', 'Versão única: o sistema avisa, a Geral decide.', r41Faltas, PERFIS41_FALT, R41_EX_FALT, R41_ROT),
  r37T('r41-assembleia', 'A Assembleia Geral', 'Órgãos · 4', 'Versão única: quem está em comunhão nos três níveis, a reunião e as votações.', 'Versão única, nos três níveis.', r41Assembleia, PERFIS41_AG, R41_EX_AG, R41_ROT),
  r37T('r41-diretoria', 'A Diretoria', 'Órgãos · 5', 'Versão única: as 10 cadeiras, a reunião e as votações.', 'Versão única, na mesma forma da Câmara.', r41Tres('dir'), PERFIS41_TRES, R41_EX_DIR, R41_ROT),
  r37T('r41-fiscal', 'O Conselho Fiscal', 'Órgãos · 6', 'Versão única: titulares e suplentes, a reunião e as votações.', 'Versão única, na mesma forma da Câmara.', r41Tres('cf'), PERFIS41_TRES, R41_EX_CF, R41_ROT),
  r37T('r41-cei', 'O Conselho de Ética e Integridade', 'Órgãos · 7', 'Versão única: as cadeiras, a reunião e as votações, com os casos reservados.', 'Versão única: os casos só o Conselho vê.', r41Tres('cei'), PERFIS41_CEI, R41_EX_CEI, R41_ROT),
  r37T('r41-colegio', 'O Colégio de Dirigentes', 'Órgãos · 8', 'Versão única: quem faz parte, a reunião e a opinião.', 'Versão única: opina, não obriga.', r41Colegio, PERFIS41_CDC, R41_EX_CDC, R41_ROT),
  r37T('r41-deptos', 'Os departamentos e as secretarias', 'Configurações e Estrutura', 'Versão única: os 8, criar outro e quem lidera em cada nível.', 'Versão única, nos três níveis.', r41Deptos, PERFIS41_DEP, R41_EX_DEP, R41_ROT),
  r37T('r41-equipes', 'As equipes: louvor, casais, bandas e coreografia', 'Estrutura · nome a decidir', 'Versão única: as equipes em cada nível e uma nova.', 'Versão única; o nome “Equipes” é sugestão.', r41Equipes, PERFIS41_EQ, R41_EX_EQ, R41_ROT),
  r37T('r41-endereco', 'O endereço: a congregação sugere, a Geral aprova', 'Estrutura · Fichas', 'Versão única: a sugestão, a aprovação e o nome, que só a Geral muda.', 'Versão única, nos três níveis.', r41Endereco, PERFIS41_END, R41_EX_END, R41_ROT),
  r37T('r41-familia', 'A família até o 2º grau', 'Configurações · Outras listas', 'Versão única: a lista dos vínculos com o grau.', 'Versão única: só o que mudou nas listas já aprovadas.', r41Familia, PERFIS41_FAM, R41_EX_FAM, R41_ROT)
];
TELAS.unshift(...TELAS_R41.map(t => Object.assign({}, t, { rodada: 41 })));
