// relogio.js — o relógio dos roteiros (issue #152, 10/12/2026). Os roteiros do Financeiro escolhiam as datas pelo relógio de verdade ("o mês de agora
// e o anterior"); em janeiro de 2027 o anterior é dezembro de 2026, que a regra da virada recusa (finLancamentos.jaNoSaldoDeAbertura), e eles
// quebrariam. Com este relógio, o roteiro anda num dia escolhido, o mesmo em todo o código do Node (os handlers, o "hoje" de Belém, as sessões) e no
// banco: o shim-mssql.js leva a hora do banco ao mesmo dia (o texto das consultas e os DEFAULTs que carimbam a hora), pela variável abaixo.
// - fixar(iso): daqui em diante, agora é `iso` (o tempo continua andando a partir dali).
// - em(iso, fn): roda `fn` com o relógio em `iso` e volta ao ponto de antes (o tempo do roteiro não anda para trás).
// - Os workers das corridas (worker.js) herdam o mesmo desvio pelo ambiente (E2E_RELOGIO_DESVIO, em milissegundos): o instante T0 da corrida é o
//   mesmo para todos.
// - Para rodar um roteiro inteiro noutro dia, sem mexer nele (a prova da #152 com o relógio em 15/01/2027):
//   E2E_RELOGIO=2027-01-15T15:00:00Z NODE_OPTIONS="--require <caminho>/relogio.js" bash rodar.sh roteiro ...
// Sem E2E_RELOGIO nem E2E_RELOGIO_DESVIO e sem fixar(), nada muda.
const DataDeVerdade = Date;
let desvio = 0;

class DataDoRelogio extends DataDeVerdade {
  constructor(...args) {
    if (args.length === 0) super(DataDeVerdade.now() + desvio);
    else super(...args);
  }
  static now() { return DataDeVerdade.now() + desvio; }
}

function usar(ms) {
  desvio = ms;
  process.env.E2E_RELOGIO_DESVIO = String(ms);
  global.Date = DataDoRelogio;
}

/** daqui em diante, agora é `iso` ("2027-03-15T15:00:00Z") */
function fixar(iso) {
  const alvo = DataDeVerdade.parse(iso);
  if (!Number.isFinite(alvo)) throw new Error(`relogio.fixar: data inválida (${iso})`);
  usar(alvo - DataDeVerdade.now());
}

/** roda `fn` com o relógio em `iso` e volta ao mesmo ponto de antes */
async function em(iso, fn) {
  const antes = desvio;
  fixar(iso);
  try { return await fn(); } finally { usar(antes); }
}

if (process.env.E2E_RELOGIO_DESVIO) usar(Number(process.env.E2E_RELOGIO_DESVIO) || 0);
else if (process.env.E2E_RELOGIO) fixar(process.env.E2E_RELOGIO);

// os dias dos roteiros do Financeiro, ao meio-dia de Belém (longe da virada do dia e do mês)
/** depois da virada: o mês de agora é março de 2027, o anterior fevereiro e dois meses atrás janeiro, todos depois do saldo de abertura */
const DEPOIS_DA_VIRADA = "2027-03-15T15:00:00Z";
/** antes da virada: dezembro de 2026, quando a produção já recusa o de 2026 (o F1 do portão de 10/12/2026) */
const ANTES_DA_VIRADA = "2026-12-15T15:00:00Z";

module.exports = { fixar, em, DEPOIS_DA_VIRADA, ANTES_DA_VIRADA };
