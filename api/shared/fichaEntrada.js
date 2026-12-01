// shared/fichaEntrada.js — a conferência de entrada da ficha de pessoas (GestaoPessoas, POST). Portão de 27/11/2026.
//
// Roda logo no começo, antes de qualquer consulta e de qualquer leitura da pessoa, e só olha o que veio no pedido: a resposta (400) é a mesma, qualquer que
// seja a pessoa. Confere o que o banco recusaria na gravação: cada texto é texto e cabe no parâmetro da gravação (o mesmo tamanho da coluna de
// MembroReferencia), e cada número de cadastro (congregação, departamento, extensão) é um número inteiro que o banco guarda. Assim nenhum pedido passa
// pelas recusas que dependem da pessoa e depois falha na gravação por causa do que ele mesmo mandou.
//
// O vazio continua valendo como "sem o dado" (a gravação faz `valor || null`): vazio, nulo, zero e falso passam. O texto não é mexido aqui (nem aparado):
// a gravação guarda o que veio, como antes. As datas da ficha têm a conferência abaixo (conferirDatasDaFicha, também antes de ler a pessoa); a situação
// no rol, o sexo, o cargo desde, a data de saída e o endereço em linhas têm a conferência própria na rota.
const { idDe } = require("./entidadesVinculadas");
const { dataIsoValida } = require("./financeiroSeguro");

// [campo do pedido, como a mensagem o chama, tamanho]. O teste shared/__tests__/fichaEntrada.test.js lê a gravação da rota e falha se um tamanho daqui não
// for o do parâmetro (ou se um texto do pedido gravado na ficha ficar sem conferência).
const TEXTOS_DA_FICHA = [
  ["nome", "O nome", 200],
  ["telefone", "O telefone", 20],
  ["email", "O e-mail", 150],
  ["origem", "A origem", 150],
  ["igrejaAnterior", "A igreja anterior", 150],
  ["nomeLidoRito", "O nome lido no rito", 200],
  ["ministranteRito", "O ministrante do rito", 150],
  ["situacaoMembro", "A situação do membro", 30],
  ["cargoMinisterial", "O cargo ministerial", 30],
  ["formaAdmissao", "A forma de admissão", 30],
  ["estadoCivil", "O estado civil", 20],
  ["motivoSaida", "A causa da saída", 200],
  ["endereco", "O endereço", 300]
];
const NUMEROS_DA_FICHA = [
  ["congregacaoId", "A congregação"],
  ["departamentoId", "O departamento"],
  ["extensaoId", "A extensão"]
];

// As outras datas da ficha: um dia que existe (AAAA-MM-DD), de 01/01/1900 em diante; nascimento, admissão e batismo nunca no futuro (dia de Brasília).
// O piso de 1900 vale em qualquer fuso do servidor (issue #76): a gravação confere o ano da data pela hora local do processo, e o primeiro dia que a
// coluna DATE guarda (01/01 do ano 1) vira o ano 0 num fuso atrás do UTC. Ninguém da ficha nasceu, foi batizado nem admitido antes de 1900. A conferência
// só compara texto (AAAA-MM-DD) e o dia de hoje vem de Brasília: o resultado não depende do fuso.
const DATA_MINIMA_DA_FICHA = "1900-01-01";
const DATAS_DA_FICHA = [
  ["dataNascimento", "a data de nascimento", true],
  ["dataAdmissao", "a data de admissão", true],
  ["dataBatismo", "a data do batismo", true],
  ["dataRitoRecebimento", "a data do rito de recebimento", false],
  ["dataAfastamento", "a data do afastamento", false]
];
function conferirDatasDaFicha(corpo, hoje) {
  const c = corpo || {};
  for (const [campo, nome, naoNoFuturo] of DATAS_DA_FICHA) {
    const valor = c[campo];
    if (valor === undefined || valor === null || valor === "") continue;   // sem a data, como sempre
    if (!dataIsoValida(valor)) return `Informe ${nome} (dia/mês/ano).`;
    const Nome = `${nome[0].toUpperCase()}${nome.slice(1)}`;
    if (valor < DATA_MINIMA_DA_FICHA) return `${Nome} não pode ser antes de 01/01/1900.`;
    if (naoNoFuturo && valor > hoje) return `${Nome} não pode ser no futuro.`;
  }
  return null;
}

// Devolve a mensagem da primeira recusa, ou null quando a entrada serve.
function conferirEntradaDaFicha(corpo) {
  const c = corpo || {};
  for (const [campo, rotulo, maximo] of TEXTOS_DA_FICHA) {
    // com o endereço em linhas, a linha única é montada com elas (a que veio junto não é usada)
    if (campo === "endereco" && c.enderecoPartes !== undefined && c.enderecoPartes !== null) continue;
    const valor = c[campo];
    if (!valor) continue;
    if (typeof valor !== "string") return `${rotulo} veio num formato inválido.`;
    if (valor.length > maximo) return `${rotulo} passa de ${maximo} caracteres: confira o que foi digitado.`;
  }
  for (const [campo, rotulo] of NUMEROS_DA_FICHA) {
    const valor = c[campo];
    if (!valor) continue;
    if (!idDe(valor)) return `${rotulo} veio num formato inválido.`;
  }
  return null;
}

module.exports = { TEXTOS_DA_FICHA, NUMEROS_DA_FICHA, DATAS_DA_FICHA, DATA_MINIMA_DA_FICHA, conferirEntradaDaFicha, conferirDatasDaFicha };
