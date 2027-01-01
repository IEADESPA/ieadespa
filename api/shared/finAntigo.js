// shared/finAntigo.js (#317, 29/12/2026) — o que as rotas ANTIGAS do Financeiro (LancamentosTesouraria, SaidasTesouraria e FechamentosTesouraria) deixam
// de receber quando o Financeiro novo abre, em 01/01/2027: ele não lê essas tabelas, e o dinheiro gravado nelas não entraria no caixa nem no repasse.
// - Só recusa o que TEM tela nova. O que tem mês (a entrada e o fechamento): o de 2027 em diante, em qualquer dia, porque o adiantado em dezembro
//   também ficaria de fora; o de 2026 continua, porque dezembro fecha no jeito antigo (docs/PROJETO.md). O que não tem mês (a saída, o fundo fixo):
//   a partir de 01/01/2027. Consultar e cancelar o que já existe continua.
// - Continuam sem tela nova: a revista, o congresso, a campanha e a entrada de departamento ou secretaria; a saída de departamento, do PDQ, da prebenda,
//   de campanha, o combustível (a regra do veículo presidencial, Art. 155 §3º) e o sustento missionário (gerado na tela de Missões).
const L = require("./finLancamentos");
const { hojeBrasilia } = require("./dataBrasilia");

const PRIMEIRO_MES = L.DIA_DA_ABERTURA.slice(0, 7);
const DIZIMO_E_OFERTA = ["DIZIMO", "OFERTA"];
const SAIDAS_SEM_TELA_NOVA = ["COMBUSTIVEL", "SUSTENTO_MISSIONARIO", "SUSTENTO_MISSIONARIO_LOCAL"];
const DESPESA_DA_CONGREGACAO = "A despesa da congregação agora se cadastra em Finanças › Saídas, pela congregação ou pela área.";
const TESOURO = "A saída da Geral agora se lança em Finanças › Situação do tesouro.";
const ONDE_LANCAR_A_SAIDA = Object.freeze({ __proto__: null, GERAL: TESOURO, CONVENCAO: TESOURO, LOCAL: DESPESA_DA_CONGREGACAO });
const NADA = " Nada foi gravado aqui.";

const jaVirou = () => hojeBrasilia() >= L.DIA_DA_ABERTURA;
const mesDoNovo = (mes) => mes >= PRIMEIRO_MES;
// o código como o banco o compara: sem separar a maiúscula, o espaço do fim nem a letra larga
const ehDizimoOuOferta = (codigo) => DIZIMO_E_OFERTA.includes(String(codigo).normalize("NFKC").trim().toUpperCase());
/** o mês (AAAA-MM) de uma data como o banco a lê, ou "" */
const mesDaData = (data) => { const d = new Date(data); return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 7); };

/** o dízimo ou a oferta (`codigo`: o da categoria) lançado pela tesouraria ou recebido em Contas a Receber: a mensagem da recusa, ou null */
const recusaDaEntrada = (codigo, mes) => (ehDizimoOuOferta(codigo) && mesDoNovo(mes)
  ? "O dízimo e a oferta de 2027 em diante se lançam em Finanças › Lançamentos, a partir de 01/01/2027. Nada foi gravado aqui." : null);
/** o mesmo, registrado pelo próprio membro */
const recusaDoMembro = (codigo, mes) => (ehDizimoOuOferta(codigo) && mesDoNovo(mes)
  ? "O dízimo por Pix de 2027 em diante se informa em Minha vida na igreja › Minhas contribuições, a partir de 01/01/2027. O dado em dinheiro, a tesouraria da congregação lança. Nada foi gravado aqui." : null);
/** o fechamento do mês da congregação */
const recusaDoFechamento = (mes) => (mesDoNovo(mes)
  ? "O mês de 2027 em diante se fecha em Finanças › Repasses: o repasse leva o relatório do mês. Nada foi gravado aqui." : null);
const ondeLancarASaida = (tipo, centroCusto, tipoFundo) => (tipoFundo !== "RESTRITO" && !SAIDAS_SEM_TELA_NOVA.includes(tipo) && jaVirou()
  ? ONDE_LANCAR_A_SAIDA[centroCusto] || null : null);
/** a saída nova: `categoria` é a linha de CategoriasSaida; `tipo`, o código pedido */
const recusaDaSaida = (categoria, tipo) => {
  const onde = ondeLancarASaida(tipo, categoria.CentroCusto, categoria.TipoFundo);
  return onde && onde + NADA;
};
/** a saída antiga ainda não paga, ao aprovar, pagar ou pôr em remessa (nunca no retorno do banco: aí o dinheiro já saiu) */
const recusaDaSaidaPendente = ({ tipo, centroCusto, tipoFundo }) => {
  const onde = ondeLancarASaida(tipo, centroCusto, tipoFundo);
  return onde && `${onde} Cadastre esta lá e cancele a daqui.${NADA}`;
};
/** a despesa miúda pelo fundo fixo de caixa: no novo, a congregação paga e a Geral repõe (Finanças › Saídas) */
const recusaDoFundoFixo = () => (jaVirou()
  ? `${DESPESA_DA_CONGREGACAO} Marque que a congregação já pagou, e a Geral repõe.${NADA}` : null);

module.exports = { recusaDaEntrada, recusaDoMembro, recusaDoFechamento, recusaDaSaida, recusaDaSaidaPendente, recusaDoFundoFixo, mesDaData };
