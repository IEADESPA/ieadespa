// shared/estrutura.js — as regras puras da Estrutura (FASE 10, módulo 3; desenho aprovado nas rodadas 32 a 35). As consultas ficam em
// shared/estruturaDb.js; a rota em api/Estrutura.
//
// As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3"):
//  - a diretoria cobrada como vaga é uma lista fixa da Geral; o 1º e o 2º são o mesmo cargo, com a posição ("1º secretário", "2º tesoureiro");
//  - todo cargo vence em 31/12 (ou na data marcada); vencido, fica vago sozinho; o do ano seguinte pode ser cadastrado antes;
//  - a ficha mostra o vago com a data e quem saiu ("vago desde 25/11 · o Carlos saiu");
//  - a lista da área mostra a situação de cada congregação (sem dirigente, dados sem conferir há mais de 6 meses, o cargo vago, em dia).
const { ehGeral } = require("./escopoRotas");

const NIVEIS_DE_AREA = new Set(["AREA", "REGIAO", "QUADRANTE", "DISTRITO"]);

// O nível da tela de quem vê: "geral", "area" ou "local". Com várias concessões, vale a mais larga (só escolhe a tela de entrada; o escopo de cada
// dado continua sendo conferido concessão por concessão em shared/escopoRotas.js).
function nivelDaVisao(visao) {
  if (!visao) return null;
  if (ehGeral(visao)) return "geral";
  const concessoes = Array.isArray(visao._daVisao) && visao._daVisao.length ? visao._daVisao : [visao];
  return concessoes.some((c) => c && NIVEIS_DE_AREA.has(c.nivel)) ? "area" : "local";
}

// o nome do cargo no meio da frase: "pastor de área"; o do departamento guarda o nome dele: "líder local da UMADESPA" (#194)
function cargoEmMinusculas(nome) {
  const doDepartamento = /^(.+ (?:local|de área|geral) da )(.+)$/.exec(String(nome));
  return doDepartamento ? doDepartamento[1].toLowerCase() + doDepartamento[2] : String(nome).toLowerCase();
}

// "Dirigente" | "1º secretário" | "2º tesoureiro"
function rotuloDoCargo(cargo, posicao) {
  if (!cargo || Number(cargo.posicoes) < 2) return cargo ? cargo.nome : "";
  return `${posicao}º ${String(cargo.nome).toLowerCase()}`;
}

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
function dataValida(s) {
  const m = DATA.exec(String(s || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

// O fim do mandato: 31/12 do ano do início, ou a data marcada se vier antes. null = data inválida ou marcada antes do início.
function fimDoMandato(inicio, marcado) {
  if (!dataValida(inicio)) return null;
  const fimDoAno = `${inicio.slice(0, 4)}-12-31`;
  if (marcado === undefined || marcado === null || marcado === "") return fimDoAno;
  if (!dataValida(marcado) || marcado < inicio) return null;
  return marcado < fimDoAno ? marcado : fimDoAno;
}

function diaSeguinte(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}
const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || null;

// O mandato vale hoje: começou, não acabou e não foi encerrado antes.
const vigente = (m, hoje) => !m.encerradoEm && m.inicio <= hoje && m.fim >= hoje;

// O último que saiu de um cargo e posição (encerrado antes da hora ou com o mandato vencido): { m, saiu } ou null. `doLugar`: os mandatos daquele cargo e
// posição no lugar. O "vago desde ... · o X saiu" da diretoria e o cargo vago (F6e, shared/estruturaVago.js).
function ultimaSaida(doLugar, hoje) {
  const saidas = (doLugar || [])
    .map((m) => ({ m, saiu: m.encerradoEm ? m.encerradoEm : m.fim < hoje ? diaSeguinte(m.fim) : null }))
    .filter((x) => x.saiu && x.saiu <= hoje && !(x.m.inicio > x.saiu))   // o desfeito antes de começar nunca esteve no cargo
    .sort((a, b) => (a.saiu < b.saiu ? 1 : a.saiu > b.saiu ? -1 : 0));
  return saidas[0] || null;
}

// Quem já foi posto e ainda não começou (#255: em dezembro se põe o cargo de 01/01), o mais próximo: { nome, inicio, texto } ou null. É só informação da
// linha: não dá o cargo antes da hora nem tira quem está hoje. `atual`: o mandato de quem está.
function proximoNoCargo(doLugar, atual, hoje) {
  const m = doLugar.filter((x) => !x.encerradoEm && x.inicio > hoje).sort((a, b) => (a.inicio < b.inicio ? -1 : 1))[0];
  if (!m) return null;
  const nome = nomeComTitulo(m.nome, m.cargoMinisterial);
  const dia = `${dataCurta(m.inicio)}/${m.inicio.slice(0, 4)}`;
  return { mandatoId: m.mandatoId ?? null, membroId: m.membroId, nome, inicio: m.inicio, texto: atual && atual.membroId === m.membroId ? `continua a partir de ${dia}` : `${nome} começa em ${dia}` };
}

// A diretoria: uma linha por cargo e posição (na ordem da lista), com quem está hoje ou o vago (desde quando e quem saiu) e, se já houver, quem começa depois.
// `cargos`: [{ cargoId, nome, posicoes, ordem, cobrado }]; `mandatos`: os do lugar, de qualquer ano, [{ cargoId, posicao, membroId, nome, inicio, fim, encerradoEm, motivo }].
function montarDiretoria(cargos, mandatos, hoje) {
  const linhas = [];
  let vagos = 0;
  const ordenados = [...(cargos || [])].sort((a, b) => a.ordem - b.ordem || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  for (const c of ordenados) {
    for (let posicao = 1; posicao <= Math.max(1, Number(c.posicoes) || 1); posicao++) {
      const doLugar = (mandatos || []).filter((m) => m.cargoId === c.cargoId && Number(m.posicao) === posicao);
      const atual = doLugar.find((m) => vigente(m, hoje));
      const proximo = proximoNoCargo(doLugar, atual, hoje);
      const base = { cargoId: c.cargoId, posicao, rotulo: rotuloDoCargo(c, posicao), cobrado: !!c.cobrado, ...(proximo ? { proximo } : {}) };
      if (atual) {
        linhas.push({ ...base, vago: false, mandatoId: atual.mandatoId ?? null, membroId: atual.membroId, nome: nomeComTitulo(atual.nome, atual.cargoMinisterial), ate: atual.fim });
        continue;
      }
      // o último que saiu (encerrado antes da hora ou com o mandato vencido), para o "vago desde ... · o X saiu"
      const ultimo = ultimaSaida(doLugar, hoje);
      if (c.cobrado) vagos++;
      linhas.push({ ...base, vago: true, vagoDesde: ultimo ? ultimo.saiu : null, quemSaiu: ultimo ? primeiroNome(ultimo.m.nome) : null });
    }
  }
  return { linhas, vagos };
}

// O que o "Preencher" leva de quem já foi posto (#255): na congregação e na área, o "Começa em" vem com hoje (o acesso só vale com o termo aceito). Na Geral o
// cargo dá o acesso sem termo (#325): a tela mostra quem começa e quando, e nunca sugere hoje.
const jaPostoNoAlvo = (l, lugarTipo) => (!l.proximo ? {} : { jaPosto: true, ...(lugarTipo === "GLOBAL" ? { proximo: { texto: l.proximo.texto, inicio: l.proximo.inicio } } : {}) });

function mesesEntre(de, ate) {
  const [a1, m1, d1] = de.split("-").map(Number);
  const [a2, m2, d2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// A situação da congregação na lista da área (a mais urgente primeiro). `info`: { semDirigente, semDirigenteDesde, vagos: [rótulos], conferidoEm,
// termosPendentes (os termos de posse da diretoria de agora ainda sem o aceite: r32, "termo pendente", depois dos vagos) }.
const MESES_PARA_CONFERIR = 6;
function situacaoDaCongregacao(info, hoje) {
  const vagos = (info && info.vagos) || [];
  if (info && (info.semDirigente || info.semDirigenteDesde)) {
    return { texto: info.semDirigenteDesde ? `sem dirigente desde ${dataCurta(info.semDirigenteDesde)}` : "sem dirigente", tom: "verm" };
  }
  const conferido = info && info.conferidoEm ? String(info.conferidoEm).slice(0, 10) : null;
  if (!conferido) return { texto: "dados sem conferir", tom: "ouro" };
  const meses = mesesEntre(conferido, hoje);
  if (meses > MESES_PARA_CONFERIR) return { texto: `sem conferir há ${meses} meses`, tom: "ouro" };
  if (meses === MESES_PARA_CONFERIR) return { texto: `conferido há ${meses} meses`, tom: "ouro" };
  if (vagos.length) {
    const nomes = new Set(vagos.map((r) => r.replace(/^\d+º\s+/, "")));
    if (nomes.size === 1) return { texto: `${[...nomes][0].toLowerCase()}${vagos.length > 1 ? "s vagos" : " vago"}`, tom: "ouro" };
    return { texto: `${vagos.length} cargos vagos`, tom: "ouro" };
  }
  const termos = Number(info && info.termosPendentes) || 0;
  if (termos > 0) return { texto: termos === 1 ? "termo pendente" : `${termos} termos pendentes`, tom: "ouro" };
  return { texto: "em dia", tom: "verde" };
}

// O nome com o título da função eclesiástica da ficha, como no desenho ("Pr. Abel Nogueira", "Pb. Ivan Castro", "Ev. Marcos Pinto", "Dc. Otávio Lima").
// Missionário e auxiliar ficam sem título (decisão da construção, "para conferir").
const TITULOS = { PASTOR: "Pr.", EVANGELISTA: "Ev.", PRESBITERO: "Pb.", DIACONO: "Dc." };
function nomeComTitulo(nome, cargoMinisterial) {
  const n = String(nome || "").trim();
  if (!n) return "";
  const t = TITULOS[cargoMinisterial];
  return t ? `${t} ${n}` : n;
}

// A função eclesiástica ao lado da matrícula de quem toma posse (r32-posse: "matrícula 0.982 · presbítero"; sem função, "em comunhão", como no desenho).
const FUNCOES = { PASTOR: "pastor", EVANGELISTA: "evangelista", PRESBITERO: "presbítero", DIACONO: "diácono", MISSIONARIO: "missionário", AUXILIAR: "auxiliar" };
function funcaoDoCandidato(cargoMinisterial) {
  return FUNCOES[cargoMinisterial] || "em comunhão";
}

// O tempo de membro para o cargo (r35-perfis, a recusa; a decisão dele de 25/11: "o cargo carrega o acesso, só para membro com o tempo exigido, 90 dias
// de membro, contados da admissão"). { pode, dias, podeAPartirDe }. "Para conferir": sem a data de admissão no cadastro, não trava (o cadastro importado
// pode vir sem ela; travar deixaria a congregação sem diretoria).
const DIAS_DE_MEMBRO_PARA_O_CARGO = 90;
function tempoDeMembro(dataAdmissao, hoje) {
  if (!dataValida(dataAdmissao)) return { pode: true, dias: null, podeAPartirDe: null };
  const [a, m, d] = dataAdmissao.split("-").map(Number);
  const aPartir = new Date(Date.UTC(a, m - 1, d + DIAS_DE_MEMBRO_PARA_O_CARGO)).toISOString().slice(0, 10);
  const [ha, hm, hd] = String(hoje).split("-").map(Number);
  const dias = Math.round((Date.UTC(ha, hm - 1, hd) - Date.UTC(a, m - 1, d)) / 86400000);
  return hoje >= aPartir ? { pode: true, dias, podeAPartirDe: null } : { pode: false, dias, podeAPartirDe: aPartir };
}

// A frase da recusa (r35-perfis), a mesma na busca de "Quem" e no "Dar a posse"; null para quem pode.
const dataBr = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
function recusaDoTempo(nome, sexo, dataAdmissao, tempo) {
  if (!tempo || tempo.pode) return null;
  const ela = sexo === "F";
  const primeiro = String(nome || "").trim().split(/\s+/)[0];
  return `Ainda não pode. ${ela ? "A" : "O"} ${primeiro} é membro desde ${dataBr(dataAdmissao)} (${tempo.dias} dias). O cargo pede ${DIAS_DE_MEMBRO_PARA_O_CARGO} dias `
    + `de membro (desde a admissão): ${ela ? "ela" : "ele"} pode ser ${ela ? "posta" : "posto"} a partir de ${dataBr(tempo.podeAPartirDe)}.`;
}

// ---------- PÔR NO CARGO (r32-posse: "Preencher o cargo" e "Pôr o dirigente") ----------
// Quem põe (as regras dele, 23/11/2026; o plano da fase 10, "Módulo 3"): a diretoria da congregação, o dirigente (o nível local da congregação); o
// dirigente, o pastor de área (a congregação na área dele); a diretoria da área, o pastor de área; o pastor de área e os cargos da Geral, a Geral.
// A GERAL PÕE QUALQUER CARGO, EM QUALQUER CONGREGAÇÃO E ÁREA (decisão dele, 22/12/2026, a #216: "o Geral tem total autonomia"), com ou sem dirigente e
// pastor de área; os dois continuam pondo os deles. A Geral é a igreja toda: o papel global de uma congregação só não conta. A conta é CONCESSÃO POR CONCESSÃO (r35: um cargo não alarga o outro): o tesoureiro local que é pastor de área põe o dirigente pela área e o
// vice só na congregação dele. A CONGREGAÇÃO SEM DIRIGENTE (decisão dele, 09/12/2026, a pergunta 14 da Estrutura: o 2º secretário de Monte Sião):
// a diretoria dela, o pastor de área também põe (generalizado do 2º secretário para a diretoria inteira: a conferir com ele).
// `concessoes`: as da visão da permissão "estrutura"; `alvo`: { nivelDoCargo: "CONGREGACAO" | "AREA" | "GERAL", cargo: o nome, congregacoesDoLugar,
// semDirigente (só na diretoria da congregação: o cargo de dirigente vago hoje) }.
const CARGO_DIRIGENTE = "Dirigente";
const CARGO_PASTOR_DE_AREA = "Pastor de área";
// #330: o "fin_totais" do perfil (só os totais do Financeiro, migração 517) é o Financeiro nas telas que dizem em que módulo o cargo entra
const moduloDaTela = (modulo) => (modulo === "fin_totais" ? "financeiro" : modulo);
const concessaoGeral = (c) => !!c && c.nivel === "GLOBAL" && c.escopoCongregacoes === "TODAS";
// OS CARGOS DA GERAL DÃO O ACESSO DA GERAL (#242, 22/12/2026): só põe quem, na mesma concessão da Geral, também tem a permissão de dar acesso ("permissoes").
// Só com a Estrutura, a pessoa daria a outra um acesso maior que o dela.
const daAcessoDaGeral = (c) => concessaoGeral(c) && Array.isArray(c.permissoes) && c.permissoes.includes("permissoes");
const alcanca = (c, nomes) => {
  if (!c || !Array.isArray(nomes) || !nomes.length) return false;
  if (c.escopoCongregacoes === "TODAS") return true;
  return Array.isArray(c.escopoCongregacoes) && nomes.every((n) => c.escopoCongregacoes.includes(n));
};
// As concessões que põem aquele cargo naquele lugar (a lista vazia = ninguém). A busca de "Quem" usa o alcance SÓ delas.
function concessoesQuePoem(concessoes, alvo) {
  if (!Array.isArray(concessoes) || !alvo) return [];
  const lista = concessoes.filter((c) => c && typeof c === "object");
  const nomes = alvo.congregacoesDoLugar;
  const daGeral = lista.filter(concessaoGeral);
  const daArea = lista.filter((c) => NIVEIS_DE_AREA.has(c.nivel) && alcanca(c, nomes));
  const doLocal = lista.filter((c) => c.nivel === "CONGREGACAO" && alcanca(c, nomes));
  if (alvo.nivelDoCargo === "CONGREGACAO") {
    if (alvo.cargo === CARGO_DIRIGENTE) return [...daGeral, ...daArea];
    return alvo.semDirigente === true ? [...daGeral, ...doLocal, ...daArea] : [...daGeral, ...doLocal];
  }
  if (alvo.nivelDoCargo === "AREA") return alvo.cargo === CARGO_PASTOR_DE_AREA ? daGeral : [...daGeral, ...daArea];
  if (alvo.nivelDoCargo === "GERAL") return daGeral.filter(daAcessoDaGeral);
  return [];
}
// A pessoa de OUTRA congregação (22/12/2026): a diretoria da congregação é só de membro dela, também quando é a Geral que põe. A recusa diz onde a pessoa é
// membro, mas só a quem já a vê na busca de "Quem" dos outros cargos: a Geral, a igreja toda; a área e o local, as congregações deles. Para os outros, a
// resposta continua igual à de quem não existe.
function congregacoesQueVe(concessoes) {
  const lista = (Array.isArray(concessoes) ? concessoes : []).filter((c) => c && typeof c === "object");
  if (lista.some(concessaoGeral)) return { todas: true };
  const locais = lista.filter((c) => (c.nivel === "CONGREGACAO" || NIVEIS_DE_AREA.has(c.nivel)) && Array.isArray(c.escopoCongregacoes));
  return { nomes: [...new Set(locais.flatMap((c) => c.escopoCongregacoes))] };
}
const recusaDeOutraCongregacao = (nome, de, para) => `${nome} é membro de ${de}. Para este cargo, transfira primeiro para ${para}.`;
const podePor = (concessoes, alvo) => concessoesQuePoem(concessoes, alvo).length > 0;
// NINGUÉM SE PÕE NUM CARGO (o portão da Estrutura de 15/12/2026, B-3 e I-1; decisão dele): fica a regra da r36 (quem tem a Estrutura naquele nível põe a
// diretoria e os cargos), mas ninguém põe a SI MESMO em cargo nenhum: no "Dar a posse", no "O 2º passa a 1º", no acesso sem cargo e na virada. Sem isso,
// quem tem a Estrutura sem o Financeiro se punha de tesoureiro e ganhava o Financeiro sozinho (a mesma pessoa não dá e recebe o acesso).
const NINGUEM_SE_POE = "Ninguém põe a si mesmo num cargo. Peça a outra pessoa que tenha a Estrutura.";
const poeASiMesmo = (visao, membroId) => !!visao && visao.membroId != null && membroId != null && Number(visao.membroId) === Number(membroId);

// O pedido de pôr no cargo: { cargoId, posicao, lugar: { tipo, id }, membroId, inicio, fim? }. Devolve os campos limpos ou { erro } (a mensagem da tela).
// "Começa em": hoje ou depois, até o ano que vem (a diretoria do ano seguinte pode ser cadastrada antes); "Termina em": 31/12 do mesmo ano, ou antes
// ("a data marcada"). O nível do cargo, a posição que ele tem e o lugar de verdade são conferidos no banco (shared/estruturaDb.js).
const LUGARES = new Set(["CONGREGACAO", "AREA", "GLOBAL"]);
// o id do banco é INT: acima de 2.147.483.647 não existe (e o driver recusaria)
const INT_MAX = 2147483647;
const idPositivo = (v) => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= INT_MAX ? v : typeof v === "string" && /^[1-9]\d{0,9}$/.test(v) && Number(v) <= INT_MAX ? Number(v) : null);
// o lugar do cargo: { tipo, id } (a Geral sem id)
function lerLugar(tipo, id) {
  if (!LUGARES.has(tipo)) return { erro: "O lugar do cargo é inválido." };
  if (tipo === "GLOBAL") return id === undefined || id === null || id === "" ? { lugarTipo: tipo, lugarId: null } : { erro: "O cargo da Geral não tem congregação nem área." };
  const lugarId = idPositivo(id);
  return lugarId ? { lugarTipo: tipo, lugarId } : { erro: "O lugar do cargo é inválido." };
}
// A busca de "Quem": o cargo e o lugar chegam na query (texto). { cargoId, lugarTipo, lugarId } ou { erro }.
function validarAlvo(q) {
  if (!q || typeof q !== "object") return { erro: "Pedido inválido." };
  const cargoId = idPositivo(q.cargoId);
  if (!cargoId) return { erro: "Escolha o cargo." };
  const l = lerLugar(q.lugarTipo, q.lugarId);
  return l.erro ? l : { cargoId, ...l };
}
function validarPosse(corpo, hoje) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { erro: "Pedido inválido." };
  const cargoId = idPositivo(corpo.cargoId);
  if (!cargoId) return { erro: "Escolha o cargo." };
  const posicao = corpo.posicao === 1 || corpo.posicao === 2 || corpo.posicao === "1" || corpo.posicao === "2" ? Number(corpo.posicao) : null;
  if (!posicao) return { erro: "A posição do cargo (1º ou 2º) é inválida." };
  const lugar = corpo.lugar;
  if (!lugar || typeof lugar !== "object" || Array.isArray(lugar)) return { erro: "O lugar do cargo é inválido." };
  const l = lerLugar(lugar.tipo, lugar.id);
  if (l.erro) return l;
  const { lugarTipo, lugarId } = l;
  const membroId = idPositivo(corpo.membroId);
  if (!membroId) return { erro: "Escolha quem toma posse." };
  const inicio = typeof corpo.inicio === "string" ? corpo.inicio : "";
  const ano = Number(String(hoje).slice(0, 4));
  if (!dataValida(inicio) || inicio < hoje || Number(inicio.slice(0, 4)) > ano + 1) return { erro: "\"Começa em\" precisa ser hoje ou depois, até o ano que vem." };
  if (corpo.fim !== undefined && corpo.fim !== null && typeof corpo.fim !== "string") return { erro: "\"Termina em\" é inválido." };
  const fim = fimDoMandato(inicio, corpo.fim);
  if (!fim || (corpo.fim && corpo.fim !== fim)) return { erro: "\"Termina em\" precisa ser depois do começo e até 31/12 do mesmo ano." };
  return { cargoId, posicao, lugarTipo, lugarId, membroId, inicio, fim };
}

// O acesso sem cargo, a exceção (F6c, r36-varios "dar"): { membroId, perfilCargoId, lugar: { tipo, id }, fim, motivo }. Só a congregação ou a área (o
// acesso pelo cargo não existe na Geral); vale de hoje até a data marcada, no máximo 31/12 do ano de hoje; o motivo fica guardado (de 10 a 500 letras, com
// os espaços juntados). O perfil (um cargo da lista, do nível do lugar), o lugar e a pessoa de verdade são conferidos no banco (shared/estruturaSemCargoDb.js).
const MOTIVO_MINIMO = 10, MOTIVO_MAXIMO = 500;
// o motivo escrito (aqui e no "Tirar do cargo", #271): { motivo } ou { erro }
function lerMotivo(texto) {
  const motivo = typeof texto === "string" ? texto.trim().split(/\s+/).join(" ") : "";
  if (motivo.length < MOTIVO_MINIMO) return { erro: "Escreva o motivo (fica guardado)." };
  if (motivo.length > MOTIVO_MAXIMO) return { erro: `O motivo passa de ${MOTIVO_MAXIMO} letras.` };
  return { motivo };
}
function validarSemCargo(corpo, hoje) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { erro: "Pedido inválido." };
  const membroId = idPositivo(corpo.membroId);
  if (!membroId) return { erro: "Escolha quem recebe o acesso." };
  const perfilCargoId = idPositivo(corpo.perfilCargoId);
  if (!perfilCargoId) return { erro: "Escolha o perfil de que cargo." };
  const lugar = corpo.lugar;
  const l = lugar && typeof lugar === "object" && !Array.isArray(lugar) && lugar.tipo !== "GLOBAL" ? lerLugar(lugar.tipo, lugar.id) : { erro: true };
  if (l.erro) return { erro: "Escolha onde: a congregação ou a área." };
  const fim = typeof corpo.fim === "string" ? corpo.fim : "";
  const ano = String(hoje).slice(0, 4);
  if (!dataValida(fim) || fim < hoje || fim > `${ano}-12-31`) return { erro: `"Até" precisa ser de hoje a 31/12/${ano}.` };
  const { motivo, erro } = lerMotivo(corpo.motivo);
  if (erro) return { erro };
  return { membroId, perfilCargoId, lugarTipo: l.lugarTipo, lugarId: l.lugarId, fim, motivo };
}

// O "Preencher ›" da ficha: cada linha VAGA diz se quem vê pode pôr alguém naquele cargo (a mesma conta do "Dar a posse"); as ocupadas ficam como vieram.
// Na congregação, o dirigente vago (a linha dele) abre a diretoria para o pastor de área (a pergunta 14).
function marcarQuemPreenche(diretoria, cargos, concessoes, nivelDoCargo, congregacoesDoLugar) {
  const nomes = new Map((cargos || []).map((c) => [c.cargoId, c.nome]));
  const semDirigente = nivelDoCargo === "CONGREGACAO" && diretoria.linhas.some((l) => l.vago && nomes.get(l.cargoId) === CARGO_DIRIGENTE);
  return { ...diretoria, linhas: diretoria.linhas.map((l) => (l.vago
    ? { ...l, podePreencher: podePor(concessoes, { nivelDoCargo, cargo: nomes.get(l.cargoId), congregacoesDoLugar, semDirigente }) }
    : l)) };
}

// O "Tirar ›" da ficha (#271): em cada linha com alguém, e no próximo já posto, `podeTirar` quando quem vê põe aquele cargo e não é ele mesmo quem está nele
// (`quemVe`: a matrícula). O servidor confere de novo ao tirar (shared/estruturaTirarDb.js).
function marcarQuemTira(diretoria, cargos, concessoes, nivelDoCargo, congregacoesDoLugar, quemVe) {
  const nomes = new Map((cargos || []).map((c) => [c.cargoId, c.nome]));
  const semDirigente = nivelDoCargo === "CONGREGACAO" && diretoria.linhas.some((l) => l.vago && nomes.get(l.cargoId) === CARGO_DIRIGENTE);
  const marcar = (x, cargo) => (x.membroId != null && !poeASiMesmo({ membroId: quemVe }, x.membroId)
    && podePor(concessoes, { nivelDoCargo, cargo, congregacoesDoLugar, semDirigente }) ? { ...x, podeTirar: true } : x);
  return { ...diretoria, linhas: diretoria.linhas.map((l) => {
    const linha = marcar(l, nomes.get(l.cargoId));
    return linha.proximo ? { ...linha, proximo: marcar(linha.proximo, nomes.get(l.cargoId)) } : linha;
  }) };
}

module.exports = { nomeComTitulo, funcaoDoCandidato, marcarQuemPreenche, marcarQuemTira, lerMotivo, tempoDeMembro, recusaDoTempo, DIAS_DE_MEMBRO_PARA_O_CARGO, nivelDaVisao, rotuloDoCargo, fimDoMandato, dataValida, jaPostoNoAlvo, montarDiretoria, ultimaSaida, situacaoDaCongregacao, mesesEntre, dataCurta, vigente,
  cargoEmMinusculas, podePor, concessoesQuePoem, congregacoesQueVe, recusaDeOutraCongregacao, NINGUEM_SE_POE, poeASiMesmo, validarPosse, validarAlvo, validarSemCargo, CARGO_DIRIGENTE, CARGO_PASTOR_DE_AREA, moduloDaTela, MESES_PARA_CONFERIR };
