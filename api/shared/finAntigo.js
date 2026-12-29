// shared/finAntigo.js (#317, 29/12/2026) — o que as rotas ANTIGAS do Financeiro (LancamentosTesouraria, SaidasTesouraria e FechamentosTesouraria) deixam
// de receber quando o Financeiro novo abre, em 01/01/2027: ele não lê essas tabelas, e o dinheiro gravado nelas não entraria no caixa nem no repasse.
// - Só recusa o que TEM tela nova, só o de 2027 em diante e só depois da virada: até lá o novo ainda não recebe, e dezembro fecha no jeito antigo
//   (docs/PROJETO.md). Consultar, corrigir e cancelar o que já existe continua.
// - Continuam sem tela nova: a revista, o congresso, a campanha e a entrada de departamento ou secretaria; a saída de departamento, do PDQ, da prebenda,
//   de campanha e o combustível (a regra do veículo presidencial, Art. 155 §3º).
const L = require("./finLancamentos");
const { hojeBrasilia } = require("./dataBrasilia");

const PRIMEIRO_MES = L.DIA_DA_ABERTURA.slice(0, 7);
const DIZIMO_E_OFERTA = ["DIZIMO", "OFERTA"];
const TESOURO = "A saída da Geral agora se lança em Finanças › Situação do tesouro. Nada foi gravado aqui.";
const ONDE_LANCAR_A_SAIDA = Object.freeze({
  __proto__: null, GERAL: TESOURO, CONVENCAO: TESOURO,
  LOCAL: "A despesa da congregação agora se cadastra em Finanças › Saídas, pela congregação ou pela área. Nada foi gravado aqui."
});

const jaVirou = () => hojeBrasilia() >= L.DIA_DA_ABERTURA;
const mesDoNovo = (mes) => jaVirou() && mes >= PRIMEIRO_MES;

/** o dízimo ou a oferta (`codigo`: o da categoria no banco) lançado pela tesouraria: a mensagem da recusa, ou null */
const recusaDaEntrada = (codigo, mes) => (DIZIMO_E_OFERTA.includes(codigo) && mesDoNovo(mes)
  ? "O dízimo e a oferta de 2027 em diante se lançam em Finanças › Lançamentos. Nada foi gravado aqui." : null);
/** o mesmo, registrado pelo próprio membro */
const recusaDoMembro = (codigo, mes) => (DIZIMO_E_OFERTA.includes(codigo) && mesDoNovo(mes)
  ? "O dízimo por Pix agora se informa em Minha vida na igreja › Minhas contribuições. O dado em dinheiro, a tesouraria da congregação lança. Nada foi gravado aqui." : null);
/** o fechamento do mês da congregação */
const recusaDoFechamento = (mes) => (mesDoNovo(mes)
  ? "O mês de 2027 em diante se fecha em Finanças › Repasses: o repasse leva o relatório do mês. Nada foi gravado aqui." : null);
/** a saída nova: `categoria` é a linha de CategoriasSaida; `tipo`, o código pedido */
const recusaDaSaida = (categoria, tipo) => (categoria.TipoFundo !== "RESTRITO" && tipo !== "COMBUSTIVEL" && jaVirou()
  ? ONDE_LANCAR_A_SAIDA[categoria.CentroCusto] || null : null);

module.exports = { recusaDaEntrada, recusaDoMembro, recusaDoFechamento, recusaDaSaida };
