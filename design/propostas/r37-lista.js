// A explicação da rodada 37 (fica na página, FORA do desenho das telas).
const EXPLICA_R37 = `x`;
const R37_EX_REP = {
  geral: 'x', area: 'x', local: 'x', desfazer: 'x', juncoes: 'x', marcar: 'x'
};
const TELAS_R37 = [
  r37T('r37-repetidas', 'Fichas repetidas: juntar, conferir o número e desfazer', 'Membros · Cuidados com o cadastro', 'x', 'x', r37Repetidas, PERFIS37_REP, R37_EX_REP),
  r37T('r37-endereco', 'x', 'Estrutura · Igrejas', 'x', 'x', r37EndTela, PERFIS37_END, { local: 'x', bairro: 'x', area: 'x', geral: 'x', ponto: 'x', areas: 'x' }, { mod3: 1 })
];
TELAS.unshift(...TELAS_R37.map(t => Object.assign({}, t, { rodada: 37 })));
