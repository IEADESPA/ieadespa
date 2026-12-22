// A explicação da rodada 40 (fica na página, FORA do desenho): a da rodada com as 3 perguntas, a de cada tela e a lista que junta as telas.
const r40Perguntas = itens => `<div style="margin:8px 0 10px;padding:10px 14px;border-radius:12px;background:#FFF4D1;border:1.5px solid #FFB800;color:#1B2430;font-weight:400"><strong style="color:#0A2342">${itens.length} perguntas curtas. Desenhei a resposta (a) de cada uma; se for outra, eu mudo.</strong><ol style="margin:6px 0 0 18px;padding:0">${itens.map(x => `<li style="margin:6px 0"><strong>${x[0]}</strong><ul style="margin:3px 0 3px 16px;padding:0">${x[1].map(o => `<li>${o}</li>`).join('')}</ul></li>`).join('')}</ol><div style="margin-top:4px;font-size:13px">Responda na observação geral, por exemplo: “1 a, 2 a, 3 a”.</div></div>`;
const EXPLICA_R40 = `<p><strong>São 4 telas pequenas</strong>, com as suas 4 respostas de 17/12. Elas ficam no lugar das abas antigas “Órgãos” e “Catálogos”. Os níveis acima da área, que a igreja não usa hoje, saem da tela e os dados ficam guardados, como o senhor decidiu.</p>
${r40Perguntas([
  ['O quórum deliberativo de um conselho. No Conselho de Obras e Templos, com 5 cadeiras e 60%, os 3 são:', ['<strong>(a)</strong> quantos precisam estar <strong>presentes</strong> na hora de votar (recomendo);', '<strong>(b)</strong> quantos precisam <strong>votar a favor</strong> para aprovar.']],
  ['A pessoa bateu as 3 faltas num conselho que não é a CLI. O sistema:', ['<strong>(a)</strong> <strong>avisa a Secretaria Geral</strong>, e ela tira a cadeira (recomendo: ninguém perde a cadeira por engano);', '<strong>(b)</strong> tira a cadeira sozinho, como já faz na CLI pelo Estatuto.']],
  ['Status e situação do membro. A Geral pode:', ['<strong>(a)</strong> só <strong>mudar o nome</strong> (recomendo: é por eles que o sistema sabe quem vota e quem entra);', '<strong>(b)</strong> também criar um status novo. Aí, para cada um, ela diz se a pessoa vota, se entra no aplicativo e se conta no rol.']]
])}
<ol>
<li><strong>O cadastro dos conselhos</strong>, em Órgãos Centrais, só para a Secretaria Geral: a sigla, o nome, o quórum e as faltas.</li>
<li><strong>As listas do sistema: os departamentos</strong>, em Configurações, só para a Secretaria Geral: criar, mudar e parar de usar.</li>
<li><strong>As outras listas:</strong> cargos ministeriais, tipos de consagração, status e situação, vínculos de família e prazos.</li>
<li><strong>O nome e o “Como chegar”</strong>, na Estrutura: em “Endereço e site” da congregação e na ficha da área.</li>
</ol>
<p><strong>Uma regra vale para todas as listas.</strong> Cada linha tem uma etiqueta: <strong>do sistema</strong> (o sistema precisa: muda o nome, nunca sai), <strong>em uso</strong> (alguém usa: não se exclui, mas dá para parar de usar) e <strong>ninguém usa</strong> (pode excluir).</p>`;
const R40_EX_CONS = {
  lista: '<strong>A Ester, da Secretaria Geral, abre Órgãos Centrais.</strong> As reuniões de cada conselho continuam no menu, como hoje. Embaixo entra “Só a Geral”, com “Conselhos e regras”; quem não é da Geral não vê esse item. Cada linha mostra a conta pronta: no Colégio de Dirigentes, 40% das 45 cadeiras são 18 presentes para abrir. O “Conselho de Música” é um exemplo de conselho que ninguém usa.',
  mudar: '<strong>Mudar um conselho que a Geral criou:</strong> a sigla, o nome, o quórum e as faltas. Ao lado da porcentagem, a conta com as cadeiras de hoje. À direita, quem tem cadeira. <em>Para conferir: as cadeiras ficam aqui para os conselhos que não têm tela própria (o Conselho Técnico, o Colégio de Dirigentes e os novos). A Diretoria, o Conselho Fiscal, o de Ética e a CLI continuam com as cadeiras na tela deles.</em>',
  cli: '<strong>A CLI e a Assembleia Geral seguem o Estatuto.</strong> O sistema já conta assim: metade mais um na 1ª chamada; meia hora depois, com quantos vierem. Por isso essas regras aparecem com o cadeado, só para ler. Na CLI, 3 faltas seguidas tiram a cadeira. O nome pode mudar; a sigla, não.',
  novo: '<strong>Um conselho novo:</strong> a sigla, o nome, o quórum e as faltas (se quiser). Ao criar, ele entra no menu e abre a tela para pôr as cadeiras. <em>Exemplo: o Conselho da Juventude.</em>'
};
const R40_EX_LISTAS = {
  todas: '<strong>O começo das Configurações:</strong> as listas, com quantos itens tem cada uma e onde ela aparece. O status e a situação ficam juntos numa página. Embaixo, as três etiquetas e as últimas mudanças, com quem mudou.',
  deps: '<strong>Os departamentos e as secretarias.</strong> Os 8 de sempre são “do sistema”: a Geral muda o nome, mas eles não saem. O Coral está em uso por 36 pessoas: não se exclui. O Libras ninguém usa: pode excluir. O Teatro foi parado: não aparece mais para escolher, e as 5 pessoas dele continuam com ele na ficha.',
  novo: '<strong>Criar o “Ministério de Casais”:</strong> o nome, a sigla e se é departamento ou secretaria. O número vem sozinho. À direita, o que acontece: aparece na ficha do membro na hora e ganha o centro de custo no Financeiro.',
  parar: '<strong>Tirar o que está em uso.</strong> No Coral, 36 pessoas servem: o sistema não deixa excluir e diz por quê, com o caminho para ver quem são. O que dá para fazer é “Parar de usar”: some da lista de escolher, e quem já está nele não perde nada.',
  local: '<strong>A congregação não muda as listas; ela usa.</strong> A Débora, da secretaria de Vila Nova, muda a ficha da Rute e já encontra o “Ministério de Casais”, criado hoje. O Teatro, parado, não aparece. No pastor da área é igual.'
};
const R40_EX_OUTRAS = {
  cargos: '<strong>Os 7 cargos ministeriais, na ordem da escada.</strong> Todos são do sistema: a consagração e a carteirinha usam. A Geral muda o nome (por exemplo, “Missionário(a)” para “Missionária”) e pode criar um cargo novo, dizendo depois de qual ele vem.',
  tipos: '<strong>O que se escolhe ao abrir uma proposta nas Consagrações.</strong> Cada tipo diz a que cargo a pessoa passa. Na “Integração”, nenhum. As propostas que já usam o tipo acompanham o nome novo.',
  status: '<strong>Duas perguntas diferentes:</strong> o status diz se a pessoa está no rol; a situação diz se está em comunhão. Aqui a Geral só muda o nome, porque é por estas listas que o sistema sabe quem vota e quem entra (a pergunta 3).',
  familia: '<strong>Como uma pessoa é ligada à outra.</strong> Cada vínculo tem dois lados: “Pai/Mãe de” de um lado é “Filho(a) de” do outro. O exemplo cria “Avô/Avó de” e “Neto(a) de”.',
  prazos: '<strong>Quantos dias (ou horas) o sistema espera antes de avisar.</strong> Os prazos ficam separados por assunto, para não virar uma lista comprida. Aqui só se muda o número. O exemplo: o pedido de visita passa de 7 para 5 dias. Os do Estatuto aparecem com o cadeado, só para ler.'
};
const R40_EX_NOMES = {
  geral: '<strong>A Secretaria Geral muda o nome de “Vila Nova” para “Vila Nova II”.</strong> É a mesma aba “Endereço e site” que já está no ar, com dois campos novos: o nome, no alto, e o “Como chegar”. À direita, o site como vai ficar e o que muda com o nome. <em>Para conferir: só a Secretaria Geral muda o nome; o sistema não deixa duas congregações com o mesmo nome.</em>',
  local: '<strong>A Débora, da secretaria de Vila Nova, escreve o “Como chegar”:</strong> “Entrada pela lateral, ao lado da padaria”. Aparece no site, embaixo do endereço. O nome ela só vê, com o cadeado.',
  area: '<strong>O pastor da Área 2 cuida de Monte Sião,</strong> que está sem dirigente: muda o endereço e o “Como chegar”. O nome, só a Secretaria Geral.',
  nomearea: '<strong>A Secretaria Geral muda o nome da área</strong> na ficha dela, aberta em “Áreas e números”: de “Área 2” para “Área 2 · Cidade Nova”. O número não muda. O resto da ficha fica como está no ar.',
  pastor: '<strong>O pastor da Área 2 vê o nome novo na ficha,</strong> com o aviso de quem mudou e qual era o nome antes. Ele não muda o nome.'
};
const R40_ROT = { rot: 'Quem está vendo e em que passo', mod3: 1 };
const TELAS_R40 = [
  r37T('r40-conselhos', 'O cadastro dos conselhos', 'Órgãos Centrais · Só a Geral', 'Versão única: a lista com as regras de cada conselho, mudar um, a CLI pelo Estatuto e um conselho novo.', 'Versão única, só a Secretaria Geral vê.', r40Conselhos, PERFIS40_CONS, R40_EX_CONS, R40_ROT),
  r37T('r40-listas', 'As listas do sistema: o começo e os departamentos', 'Configurações · Só a Geral', 'Versão única: todas as listas, os departamentos, um novo, parar de usar o que está em uso e onde a lista aparece na congregação.', 'Versão única, com o departamento como exemplo.', r40Listas, PERFIS40_LISTAS, R40_EX_LISTAS, R40_ROT),
  r37T('r40-outras', 'As outras listas: cargos, consagração, status, família e prazos', 'Configurações · Só a Geral', 'Versão única: cada lista na sua página, com as mesmas etiquetas e o mesmo jeito de mudar.', 'Versão única, uma lista por vez.', r40Outras, PERFIS40_OUTRAS, R40_EX_OUTRAS, R40_ROT),
  r37T('r40-nomes', 'O nome e o “Como chegar” da congregação, e o nome da área', 'Estrutura · Fichas', 'Versão única: dois campos novos na aba “Endereço e site” e o nome na ficha da área.', 'Versão única, nos três níveis.', r40Nomes, PERFIS40_NOMES, R40_EX_NOMES, R40_ROT)
];
TELAS.unshift(...TELAS_R40.map(t => Object.assign({}, t, { rodada: 40 })));
