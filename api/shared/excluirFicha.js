// shared/excluirFicha.js — as regras de EXCLUIR A FICHA QUE NÃO DEVIA TER ENTRADO (issue #341, pedido do responsável de 30/12/2026; nenhuma consulta aqui).
//  - é para quem veio na planilha do sistema antigo e já tinha saído do ministério (o cadastro antigo não foi atualizado). NÃO é a saída do rol (#272): quem
//    sai por carta, abandono ou falecimento fica no registro, com o nome e a matrícula;
//  - vale só até o fim de janeiro (ATE, o único lugar da data): depois a função some das telas e a rota recusa;
//  - só a Geral, com a senha e um motivo da lista curta; de uma vez, até MAXIMO fichas;
//  - a ficha sai de verdade, com o que é só do acesso e do cadastro dela (SAI_JUNTO). QUALQUER outra coisa que aponte para a pessoa segura a ficha e a tela
//    diz por quê: as colunas são lidas do catálogo do banco (shared/excluirFichaDb.js), então uma tabela nova segura sozinha, sem ninguém lembrar dela;
//  - a matrícula fica vaga (shared/matriculaNova.js) e quem a receber não herda nada.
const { rotuloDaTabela } = require("./juntarFichas");

const ATE = "2027-01-31";                       // o último dia, no dia de Brasília
const valeHoje = (hoje) => hoje <= ATE;
const MAXIMO = 50;                              // fichas por pedido (uma transação só)
const MAIOR_INT = 2147483647;

const MOTIVOS = [
  { chave: "SAIU_ANTES", rotulo: "Já tinha saído do ministério" },
  { chave: "FALECEU_ANTES", rotulo: "Já tinha falecido" },
  { chave: "NAO_E_MEMBRO", rotulo: "Nunca foi membro (entrou por engano)" }
];
const motivoValido = (m) => typeof m === "string" && MOTIVOS.some((x) => x.chave === m);

/** as matrículas do pedido (a lista do corpo ou "1,2,3" do endereço): inteiras, sem repetir, em ordem; null = pedido inválido */
function lerMatriculas(v) {
  const lista = typeof v === "string" ? v.split(",") : v;
  if (!Array.isArray(lista) || !lista.length || lista.length > MAXIMO) return null;
  const ids = lista.map((x) => (typeof x === "number" ? x : typeof x === "string" && /^\d{1,10}$/.test(x) ? Number(x) : NaN));
  if (!ids.every((n) => Number.isInteger(n) && n > 0 && n <= MAIOR_INT)) return null;
  return [...new Set(ids)].sort((a, b) => a - b);
}

// O que sai com a ficha, na ordem de apagar: [tabela, colunas de quem é a linha]. A entrega de um comunicado não se apaga (o gatilho da 150): perde o nome.
const SAI_JUNTO = [
  ["SenhasPessoa", ["MembroId"]], ["MembroPins", ["MembroId"]], ["AcessoTentativas", ["MembroId"]], ["CodigosAcessoMembro", ["MembroId"]], ["AcessosPorEmail", ["MembroId"]],
  ["ChavesAcesso", ["MembroId"]], ["DesafiosWebAuthn", ["MembroId"]], ["SessoesAtivas", ["MembroId"]],
  ["Notificacoes", ["DestinatarioMembroId"]], ["NotificacaoPreferencias", ["MembroId"]], ["PushInscricoesMembro", ["MembroId"]], ["ComunicacaoEntregas", ["MembroId"]],
  ["FichasPendencias", ["MembroId", "OutroMembroId"]], ["VinculosFamiliares", ["MembroId", "MembroParenteId"]],
  ["CarteirinhasPedidos", ["MembroId"]], ["CarteirinhasImpressas", ["MembroId"]], ["CarteirinhasQr", ["MembroId"]],
  ["ConquistasDesbloqueadas", ["MembroId"]], ["ConquistasEventos", ["MembroId"]], ["CpfLeituras", ["MembroId"]],
  // a linha da planilha de onde a ficha veio guarda o nome e o número: sem ela, quem receber o número não conta como importado (o total fica no resumo)
  ["ImportacoesMembrosLinhas", ["MatriculaFinal"]]
];
const DONO = new Map(SAI_JUNTO);
const saiJunto = (tabela, coluna) => (DONO.get(tabela) || []).includes(coluna);

// O que aponta para o número e não é da pessoa de hoje: o livro dos números e o registro da junção de onde ele saiu (a ficha que ficou responde por ele)
const NAO_CONTA = new Set(["MatriculasLivres.MembroId", "JuncoesFichas.MatriculaSai", "FichasExcluidas.MembroId"]);

// Na trilha (AuditLog a), a linha que é da ficha excluída, e não de quem recebeu o número depois: as tabelas em que o RegistroId é a matrícula (na chave de
// acesso, menos a linha que leva o número da chave) e a data até a exclusão. A trilha não se apaga nem muda; quem a mostra é que separa.
const DA_FICHA_EXCLUIDA = `(a.Tabela IN (N'MembroReferencia', N'SenhasPessoa', N'SessoesAtivas', N'Lideranca', N'Consagracoes')
    OR (a.Tabela = N'ChavesAcesso' AND a.Acao <> N'CHAVE_ACESSO_REMOVIDA'))
  AND EXISTS (SELECT 1 FROM FichasExcluidas x WHERE x.MembroId = a.RegistroId AND a.DataHora <= x.ExcluidaEm)`;

const SAIU = "a saída do rol registrada: o nome e a matrícula ficam no registro";
const FEZ = "algo que esta pessoa lançou ou registrou no sistema";
const OUTRO = "outro registro no sistema";
const DITO = new Map([
  ...["FinLancamentos", "FinDizimosDigitais"].map((t) => [`${t}.MembroId`, "dízimo ou oferta lançado"]),
  ...["Lideranca", "EstruturaMandatos"].map((t) => [`${t}.MembroId`, "cargo ou acesso no sistema"]),
  ...["TermosAssinados", "CodigoCondutaAceites", "ConsentimentosLGPD", "ComunicacaoConsentimentos", "MinisterioMenoresPoliticaAceites", "SetoresTecnicosAdesoes",
    "VoluntariadoAdesoes"].map((t) => [`${t}.MembroId`, "termo aceito no sistema"]),
  ["SaidasDoRol.MembroId", SAIU]
]);
const ORDEM = ["dízimo ou oferta lançado", "cargo ou acesso no sistema", "termo aceito no sistema", SAIU];
const POR_ALGUEM = /Por(MembroId|Id)?$|^UsuarioId$/;   // "CriadoPor", "RegistradoPorMembroId"...: o que ela fez para os outros

function textoDe(tabela, coluna) {
  const dito = DITO.get(`${tabela}.${coluna}`);
  if (dito) return dito;
  if (POR_ALGUEM.test(coluna)) return FEZ;
  return rotuloDaTabela(tabela) || OUTRO;   // o que é reservado não tem rótulo
}

/** por que a ficha não pode ser excluída: a contagem de cada coluna que aponta para ela ([{ t, c, n }]) e a situação dela -> os textos, sem repetir */
function recusas(contagens, { status } = {}) {
  const textos = new Set(["DESLIGADO", "FALECIDO"].includes(status) ? [SAIU] : []);
  for (const { t, c, n } of contagens) if (Number(n) > 0) textos.add(textoDe(t, c));
  const lugar = (x) => { const i = ORDEM.indexOf(x); return i < 0 ? ORDEM.length : i; };
  return [...textos].sort((a, b) => lugar(a) - lugar(b));
}

module.exports = { ATE, valeHoje, MAXIMO, MOTIVOS, motivoValido, lerMatriculas, SAI_JUNTO, DONO, NAO_CONTA, saiJunto, DA_FICHA_EXCLUIDA, recusas };
