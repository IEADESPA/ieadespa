// shared/estruturaAgenda.js — as regras puras da agenda da Estrutura (FASE 10, módulo 3, F8; desenho aprovado: r34-cultos, r35-agenda e a correção dele de
// 26/11, a ceia geral no SÁBADO). As consultas em shared/estruturaAgendaDb.js; a rota em api/EstruturaAgenda.
//
// As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3", rodadas 32 a 35):
//  - a Geral monta a AGENDA PADRÃO da semana e manda (um rascunho e o "Mandar"); cada culto diz para quem é: todas as igrejas, só a Sede ou só as
//    congregações; a congregação não mexe no padrão;
//  - o culto de domingo das 18h muda de tipo a cada domingo do mês (1º, 2º, 3º, 4º — só nos meses de 5 domingos — e o ÚLTIMO); o último é REGRA, não
//    número: o 5º quando o mês tem 5, o 4º quando tem 4; nele, à noite, a ceia local e, à tarde, a reunião do Ministério;
//  - a ceia geral é no SÁBADO antes do último domingo, nas datas que a Geral marca; no domingo seguinte (o último), a Sede e as congregações não fazem a
//    ceia local: o culto das 18h vira um culto local comum (o "culto alternativo"); a reunião do Ministério, à tarde, continua. Desde 08/12 (a observação
//    dele sobre a r36) as datas seguem uma REGRA configurável (shared/estruturaCeiaRegra.js) e a Geral muda qualquer uma: noutro dia da semana, a ceia
//    geral tira a ceia local do último domingo que vem até 6 dias depois dela (o campo `sabado` é o dia da ceia geral, o nome que a tabela guarda);
//  - a congregação ACRESCENTA cultos (entram na hora) e PEDE mudança de um culto do padrão (a hora, o dia, o tipo de um domingo ou não fazer ali); a Geral
//    aceita ou recusa; aceito, só aquela igreja muda; as mudanças aceitas e os acrescentados continuam quando a Geral manda uma agenda nova;
//  - o site de cada igreja mostra o que vale para ela (a mesma fonte).
// As datas são ISO (AAAA-MM-DD) e as horas "HH:MM"; o "hoje" é o de Brasília (quem chama passa).

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DIAS_MIN = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_PLURAL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
const QUAIS = ["1", "2", "3", "4", "ULTIMO"];
const PARA_QUEM = ["TODAS", "SEDE", "CONG"];
const OQUES = ["HORA", "DIA", "TIPO_DOMINGO", "NAO_FAZER"];
const REPETES = ["SEMANA", "1", "2", "3", "4", "ULTIMO", "1_3", "2_4"];
const NOME_ALTERNATIVO = "Culto local (o culto alternativo)";
const LIMITE_NOME = 80;
const LIMITE_MOTIVO = 500;

// ---------- as datas ----------
const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
function dataValida(s) {
  const m = DATA.exec(String(s || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const paraData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const isoDe = (d) => d.toISOString().slice(0, 10);
const somaDias = (iso, n) => { const d = paraData(iso); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
const diaDaSemana = (iso) => paraData(iso).getUTCDay();
const dataBr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function domingosDoMes(ano, mes) {
  const lista = [];
  const d = new Date(Date.UTC(ano, mes - 1, 1));
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCMonth() === mes - 1) { lista.push(isoDe(d)); d.setUTCDate(d.getUTCDate() + 7); }
  return lista;
}

// "1" | "2" | "3" | "4" | "ULTIMO" (o último é regra: o 5º no mês de 5 domingos, o 4º no de 4); null se não é domingo
function qualDomingo(iso) {
  if (!dataValida(iso) || diaDaSemana(iso) !== 0) return null;
  const lista = domingosDoMes(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
  const i = lista.indexOf(iso);
  return i === lista.length - 1 ? "ULTIMO" : String(i + 1);
}
const rotuloQual = (q) => (q === "ULTIMO" ? "Último" : `${q}º`);
// a agenda mandada vale a partir do próximo domingo (depois de hoje)
const proximoDomingo = (hoje) => somaDias(hoje, 7 - diaDaSemana(hoje));

// ---------- as horas ----------
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const hhmm = (v) => (v === null || v === undefined ? null : String(v).slice(0, 5));
const horaValida = (s) => typeof s === "string" && HORA.test(s);
function horaBr(v) {
  const h = hhmm(v);
  if (!h || !/^\d{2}:\d{2}$/.test(h)) return "";
  const [hh, mm] = h.split(":");
  return mm === "00" ? `${Number(hh)}h` : `${Number(hh)}h${mm}`;
}

// ---------- o artigo do nome ("o Culto de oração", "a Escola Bíblica", "a Santa Ceia") ----------
const FEMININOS = new Set(["escola", "santa", "ceia", "reunião", "vigília", "oração", "consagração", "celebração", "noite", "festa", "conferência", "campanha", "escala", "missa", "semana", "manhã", "tarde", "cantata", "ebd"]);
function artigo(nome) {
  const p = String(nome || "").trim().split(/\s+/)[0].toLowerCase();
  if (FEMININOS.has(p) || /(ção|são|dade|gem)$/.test(p)) return "a";
  if (/s$/.test(p) && !/(us|is)$/.test(p)) return /as$/.test(p) ? "as" : "os";
  return /a$/.test(p) && !/(ma|ta)$/.test(p) ? "a" : "o";
}
const comArtigo = (nome) => `${artigo(nome)} ${nome}`;
const QUEM_TEXTO = { TODAS: "em todas as igrejas", SEDE: "só da Sede", CONG: "só das congregações" };

// ---------- a versão da agenda que vale numa data ----------
// `versoes`: as MANDADAS [{ versaoId, valeDesde, ... }]: vale a última com o "vale desde" até a data (no empate, a mandada por último)
function versaoNaData(versoes, iso) {
  let melhor = null;
  for (const v of versoes || []) {
    if (!v || !v.valeDesde || v.valeDesde > iso) continue;
    if (!melhor || v.valeDesde > melhor.valeDesde || (v.valeDesde === melhor.valeDesde && v.versaoId > melhor.versaoId)) melhor = v;
  }
  return melhor;
}

const porDiaHora = (a, b) => a.dia - b.dia || String(hhmm(a.hora)).localeCompare(String(hhmm(b.hora))) || String(a.nome).localeCompare(String(b.nome), "pt-BR");
// o que a igreja recebe do padrão: os de todas e os dela (a Sede, os "só da Sede"; a congregação, os "só das congregações")
function cultosDaIgreja(versao, ehSede) {
  if (!versao) return [];
  return (versao.cultos || []).filter((c) => c.paraQuem === "TODAS" || c.paraQuem === (ehSede ? "SEDE" : "CONG"))
    .map((c) => ({ ...c, hora: hhmm(c.hora) })).sort(porDiaHora);
}

// as mudanças ACEITAS pela Geral valem só para aquela igreja; a última aceita de cada tipo vence
function aplicarMudancas(cultos, aceitos) {
  const ordem = [...(aceitos || [])].sort((a, b) => String(a.respondidoEm || "").localeCompare(String(b.respondidoEm || "")) || (a.pedidoId || 0) - (b.pedidoId || 0));
  return (cultos || []).map((c) => {
    const x = { ...c, eraHora: c.hora, eraDia: c.dia, mudou: false, naoFaz: false, tipos: {} };
    for (const p of ordem) {
      if (p.cultoChave !== c.chave) continue;
      if (p.oQue === "HORA" && p.novaHora) { x.hora = hhmm(p.novaHora); x.mudou = true; }
      else if (p.oQue === "DIA" && p.novoDia !== null && p.novoDia !== undefined) { x.dia = Number(p.novoDia); x.mudou = true; }
      else if (p.oQue === "NAO_FAZER") x.naoFaz = true;
      else if (p.oQue === "TIPO_DOMINGO" && p.domingo && p.novoNome) x.tipos[p.domingo] = p.novoNome;
    }
    return x;
  });
}

// os domingos de uma igreja entre duas datas: o culto das 18h (o que "muda a cada domingo"), o tipo daquele domingo, a reunião da tarde no último e a
// ceia geral do sábado anterior (o domingo vira o culto local comum; noutro dia, a ceia geral até 6 dias antes do último domingo, ou nele).
// `ctx`: { versoes, ceias, mudancas, ehSede }.
/**
 * a próxima ceia geral que NÃO tira a ceia local (`domingo` null: a regra noutro dia, r36-agenda), de hoje até `ate` e antes do fim de semana da ceia
 * geral `fds` (o domingo que a tem), para a congregação ver também essa. `ceias` em ordem de data, como lerCeias devolve.
 */
function proximaCeiaAvulsa(ceias, hoje, ate, fds) {
  const limite = fds && fds.ceiaGeral ? fds.ceiaGeral.sabado : null;
  return (ceias || []).find((c) => c.domingo === null && c.sabado >= hoje && c.sabado <= ate && (!limite || c.sabado < limite)) || null;
}

function domingosDaIgreja(ctx, de, ate) {
  const lista = [];
  if (!dataValida(de) || !dataValida(ate)) return lista;
  let d = somaDias(de, (7 - diaDaSemana(de)) % 7);
  for (let guarda = 0; d <= ate && guarda < 400; guarda++, d = somaDias(d, 7)) {
    const versao = versaoNaData(ctx.versoes, d);
    if (!versao) continue;
    const culto = aplicarMudancas(cultosDaIgreja(versao, ctx.ehSede), ctx.mudancas).find((c) => c.porDomingo);
    if (!culto || culto.naoFaz) continue;
    const qual = qualDomingo(d);
    const dom = (versao.domingos || {})[qual] || null;
    const proprio = culto.tipos[qual];
    const padrao = dom ? (ctx.ehSede ? dom.sede : dom.cong) : null;
    const item = { data: d, qual, hora: culto.hora, nome: proprio || padrao || culto.nome, mudado: !!proprio, alternativo: false, ceiaGeral: null,
      tarde: dom && dom.tardeHora && dom.tardeNome ? { hora: hhmm(dom.tardeHora), nome: dom.tardeNome } : null };
    const ceia = qual === "ULTIMO" ? (ctx.ceias || []).find((c) => c.sabado <= d && c.sabado >= somaDias(d, -6)) : null;
    if (ceia) Object.assign(item, { nome: NOME_ALTERNATIVO, alternativo: true, ceiaGeral: { sabado: ceia.sabado, hora: hhmm(ceia.hora), onde: ceia.onde } });
    lista.push(item);
  }
  return lista;
}

// ---------- o que se grava (lixo não passa) ----------
const texto = (v, max) => (typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null);
const diaOk = (v) => Number.isInteger(v) && v >= 0 && v <= 6;
const objeto = (b) => b && typeof b === "object" && !Array.isArray(b);
const { interpretarPonto } = require("./territorio");
// os caracteres de controle e os que mudam a direção do texto (como o U+202E, que vira o texto ao contrário) não entram no que o site mostra
const INVISIVEL = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/;

function validarCulto(b) {
  if (!objeto(b)) return { erro: "Pedido inválido." };
  if (!diaOk(b.dia)) return { erro: "Escolha o dia da semana." };
  if (!horaValida(b.hora)) return { erro: "Escolha a hora (ex.: 19:30)." };
  const nome = texto(b.nome, LIMITE_NOME);
  if (!nome) return { erro: `Escreva o nome do culto (até ${LIMITE_NOME} letras).` };
  if (!PARA_QUEM.includes(b.paraQuem)) return { erro: "Escolha para quem é o culto." };
  const porDomingo = b.porDomingo === true;
  if (porDomingo && b.dia !== 0) return { erro: "Só o culto de domingo muda de tipo a cada domingo." };
  return { dia: b.dia, hora: b.hora, nome, paraQuem: b.paraQuem, porDomingo };
}

function validarDomingos(b) {
  if (!objeto(b) || !Array.isArray(b.domingos) || b.domingos.length < 1 || b.domingos.length > QUAIS.length) return { erro: "Pedido inválido." };
  const vistos = new Set();
  const domingos = [];
  for (const x of b.domingos) {
    if (!objeto(x) || !QUAIS.includes(x.qual) || vistos.has(x.qual)) return { erro: "Pedido inválido." };
    vistos.add(x.qual);
    const sede = texto(x.sede, LIMITE_NOME);
    const cong = texto(x.cong, LIMITE_NOME);
    if (!sede || !cong) return { erro: `Escreva o tipo do ${rotuloQual(x.qual).toLowerCase()} domingo na Sede e nas congregações (até ${LIMITE_NOME} letras).` };
    const temTarde = (x.tardeHora !== undefined && x.tardeHora !== null && x.tardeHora !== "") || (x.tardeNome !== undefined && x.tardeNome !== null && x.tardeNome !== "");
    let tardeHora = null;
    let tardeNome = null;
    if (temTarde) {
      if (x.qual !== "ULTIMO") return { erro: "A reunião da tarde só vai no último domingo." };
      if (!horaValida(x.tardeHora)) return { erro: "Escolha a hora da reunião da tarde (ex.: 15:00)." };
      tardeNome = texto(x.tardeNome, LIMITE_NOME);
      if (!tardeNome) return { erro: "Escreva o nome da reunião da tarde." };
      tardeHora = x.tardeHora;
    }
    domingos.push({ qual: x.qual, sede, cong, tardeHora, tardeNome });
  }
  return { domingos };
}

function validarCeia(b, hoje) {
  if (!objeto(b)) return { erro: "Pedido inválido." };
  // qualquer dia da semana (a regra configurável, 08/12): a Geral muda a data que a regra gerou para outro dia, se precisar
  if (!dataValida(b.sabado)) return { erro: "Escolha o dia da ceia geral." };
  if (b.sabado < hoje) return { erro: "Essa data já passou." };
  if (b.sabado > somaDias(hoje, 731)) return { erro: "Escolha um dia nos próximos 2 anos." };
  if (!horaValida(b.hora)) return { erro: "Escolha a hora (ex.: 19:00)." };
  const onde = texto(b.onde, LIMITE_NOME);
  if (!onde) return { erro: "Diga onde é a ceia geral." };
  return { sabado: b.sabado, hora: b.hora, onde };
}

function validarPedido(b, culto) {
  if (!objeto(b) || !OQUES.includes(b.oQue) || !culto) return { erro: "Pedido inválido." };
  const r = { oQue: b.oQue, novaHora: null, novoDia: null, domingo: null, novoNome: null };
  if (b.oQue === "HORA") {
    if (!horaValida(b.novaHora)) return { erro: "Escolha a hora nova (ex.: 20:00)." };
    if (b.novaHora === hhmm(culto.hora)) return { erro: "É a mesma hora de agora." };
    r.novaHora = b.novaHora;
  } else if (b.oQue === "DIA") {
    if (!diaOk(b.novoDia)) return { erro: "Escolha o dia novo." };
    if (b.novoDia === Number(culto.dia)) return { erro: "É o mesmo dia de agora." };
    r.novoDia = b.novoDia;
  } else if (b.oQue === "TIPO_DOMINGO") {
    if (!culto.porDomingo) return { erro: "Só o culto de domingo tem o tipo de cada domingo." };
    if (!QUAIS.includes(b.domingo)) return { erro: "Escolha qual domingo." };
    const nome = texto(b.novoNome, LIMITE_NOME);
    if (!nome) return { erro: `Escreva o tipo novo (até ${LIMITE_NOME} letras).` };
    r.domingo = b.domingo;
    r.novoNome = nome;
  }
  const motivo = texto(b.motivo, LIMITE_MOTIVO);
  if (!motivo) return { erro: `Escreva o por quê (a Geral lê; até ${LIMITE_MOTIVO} letras).` };
  return { ...r, motivo };
}

function validarAcrescentado(b) {
  if (!objeto(b)) return { erro: "Pedido inválido." };
  if (!diaOk(b.dia)) return { erro: "Escolha o dia da semana." };
  if (!horaValida(b.hora)) return { erro: "Escolha a hora (ex.: 19:30)." };
  const nome = texto(b.nome, LIMITE_NOME);
  if (!nome) return { erro: `Escreva o nome do culto (até ${LIMITE_NOME} letras).` };
  if (!REPETES.includes(b.repete)) return { erro: "Escolha quando o culto se repete." };
  return { dia: b.dia, hora: b.hora, nome, repete: b.repete };
}

// o endereço e o contato da congregação (F2): o endereço (a rua e o número) é obrigatório; o resto pode ficar vazio. Os tamanhos são os das colunas
// de Congregacoes (Endereco 300, Bairro 150, Cidade 150, Estado 2, Cep 10, Telefone 30). O CEP fica 00000-000 e o telefone (00) 0000-0000 ou (00) 00000-0000.
function validarEndereco(b) {
  if (!objeto(b)) return { erro: "Pedido inválido." };
  const opcional = (v, max) => {
    if (v === undefined || v === null) return { valor: null };
    if (typeof v !== "string" || v.trim().length > max) return { erro: true };
    return { valor: v.trim() || null };
  };
  const endereco = texto(b.endereco, 300);
  if (!endereco) return { erro: "Escreva o endereço: a rua e o número (até 300 letras)." };
  // o site mostra o endereço para todos: nada de caractere de controle nem do que inverte a direção do texto
  if (INVISIVEL.test(endereco)) return { erro: "O endereço tem um caractere que não vale. Escreva de novo." };
  if (typeof b.cidade === "string" && INVISIVEL.test(b.cidade)) return { erro: "A cidade tem um caractere que não vale. Escreva de novo." };
  // r37-endereco: o bairro se escolhe na lista fixa da cidade (a mesma da ficha do membro); o nome que o site mostra vem da lista
  const bairroId = typeof b.bairroId === "number" && Number.isInteger(b.bairroId) && b.bairroId > 0 && b.bairroId <= 2147483647 ? b.bairroId : null;
  if (!bairroId) return { erro: "Escolha o bairro da lista. Se ele não estiver lá, peça à Geral." };
  const cidade = opcional(b.cidade, 150), estado = opcional(b.estado, 2), cep = opcional(b.cep, 10), tel = opcional(b.telefone, 30);
  if (cidade.erro) return { erro: "A cidade tem até 150 letras." };
  if (estado.erro || (estado.valor && !/^[A-Za-z]{2}$/.test(estado.valor))) return { erro: "O estado são as 2 letras (ex.: PA)." };
  const digitosCep = cep.valor ? cep.valor.replace(/\D/g, "") : "";
  if (cep.erro || (cep.valor && (!/^\d{5}-?\d{3}$/.test(cep.valor) || digitosCep.length !== 8))) return { erro: "O CEP tem 8 números (ex.: 68515-000)." };
  const digitosTel = tel.valor ? tel.valor.replace(/\D/g, "") : "";
  if (tel.erro || (tel.valor && (!/^[\d\s()+-]+$/.test(tel.valor) || (digitosTel.length !== 10 && digitosTel.length !== 11)))) {
    return { erro: "O telefone tem o DDD e o número (ex.: (94) 99100-0707)." };
  }
  const telefone = digitosTel ? `(${digitosTel.slice(0, 2)}) ${digitosTel.slice(2, -4)}-${digitosTel.slice(-4)}` : null;
  return { endereco, bairroId, cidade: cidade.valor, estado: estado.valor ? estado.valor.toUpperCase() : null,
    cep: digitosCep ? `${digitosCep.slice(0, 5)}-${digitosCep.slice(5)}` : null, telefone };
}

// O pedido de mudança do endereço (#222, decisão dele de 22/12/2026: o endereço vai ao site, então só a Geral muda; a congregação e a área sugerem, com o
// porquê): a mesma conferência do endereço da Geral, mais o motivo.
const SO_A_GERAL_MUDA_O_ENDERECO = "Só a Secretaria Geral muda o endereço, o bairro, o CEP e o telefone. Mande o pedido de mudança, com o porquê.";
function validarPedidoDeEndereco(b) {
  const x = validarEndereco(b);
  if (x.erro) return x;
  const motivo = texto(b.motivo, LIMITE_MOTIVO);
  if (!motivo) return { erro: `Escreva o por quê (a Geral lê; até ${LIMITE_MOTIVO} letras).` };
  return { ...x, motivo };
}
// Os campos que diferem entre dois endereços { endereco, bairroId, bairro, cep, telefone }: o CEP e o telefone, pelos números; o bairro, pela lista (o
// escrito à mão, de antes da lista, pelo nome)
const soNumeros = (v) => String(v || "").replace(/\D/g, "");
const NOME_DO_CAMPO = { endereco: "o endereço", bairro: "o bairro", cep: "o CEP", telefone: "o telefone" };
const COMPARAVEL = { endereco: (x) => String(x.endereco || "").trim(), bairro: (x) => (x.bairroId ? `#${x.bairroId}` : String(x.bairro || "").trim().toLowerCase()),
  cep: (x) => soNumeros(x.cep), telefone: (x) => soNumeros(x.telefone) };
const camposDoEndereco = (de, para) => Object.keys(COMPARAVEL).filter((k) => COMPARAVEL[k](de) !== COMPARAVEL[k](para));
// O pedido vale SÓ para os campos que quem pediu mudou (o portão de 22/12): `antes` é a ficha na hora do pedido, `hoje` a de agora. `vale` é a ficha com o
// pedido aceito; `mudou`, os campos pedidos que a Geral alterou depois do pedido (ela confere antes de aceitar); `atendido`, a ficha já está como pediram.
function lerPedidoDeEndereco({ antes, hoje, pedido }) {
  const campos = camposDoEndereco(antes, pedido), faltam = camposDoEndereco(hoje, pedido), depois = camposDoEndereco(antes, hoje);
  const vale = { endereco: hoje.endereco, bairroId: hoje.bairroId, bairro: hoje.bairro, cep: hoje.cep, telefone: hoje.telefone };
  for (const k of campos) { vale[k] = pedido[k]; if (k === "bairro") vale.bairroId = pedido.bairroId; }
  return { campos, mudou: campos.filter((k) => faltam.includes(k) && depois.includes(k)), atendido: !campos.some((k) => faltam.includes(k)), vale };
}
// a ficha que a pessoa via na tela quando mandou o pedido ou a resposta (opcional): a gravação confere se ela ainda é a de agora
function validarVisto(v) {
  if (v === undefined) return { visto: null };
  const ok = objeto(v) && ["endereco", "bairro", "cep", "telefone"].every((k) => v[k] === null || typeof v[k] === "string") && (v.bairroId === null || Number.isInteger(v.bairroId));
  return ok ? { visto: v } : { erro: "Pedido inválido." };
}
const fichaMudouDepois = (mudou) => `A ficha mudou depois deste pedido: ${mudou.map((k) => NOME_DO_CAMPO[k]).join(", ")}. Confira o de hoje e o pedido, e responda de novo.`;

// O lugar da igreja (r37-endereco, a observação dele de 08/12): NÃO há alfinete; é o link do Google Maps, que só a Geral põe. O lugar (latitude e
// longitude) sai do próprio link, pelo mesmo jeito do Território (shared/territorio.interpretarPonto: o pino exato "!3d…!4d…" vale mais que o centro
// da tela "@lat,lng", que vale mais que "q=lat,lng"); o link curto não traz o lugar. Só https e só o Google Maps: o site mostra esse link para todos.
const HOSTS_DO_MAPA = new Set(["google.com", "www.google.com", "google.com.br", "www.google.com.br", "maps.google.com", "maps.google.com.br"]);
function validarLinkDoMapa(v) {
  const link = typeof v === "string" ? v.trim() : "";
  if (!link) return { erro: "Cole o link do Google Maps da igreja." };
  if (link.length > 500 || /[\u0000-\u001F\u007F\s]/.test(link)) return { erro: "O link do mapa tem até 500 letras, sem espaço." };
  if (/^https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(link)) {
    return { erro: "O link curto não traz o lugar: abra-o no navegador e cole o endereço completo que aparece (o que tem @ e os números)." };
  }
  let url = null;
  try { url = new URL(link); } catch (_) { url = null; }
  const host = url ? url.hostname.toLowerCase() : "";
  const doMapa = !!url && url.protocol === "https:" && !url.username && !url.password && !url.port && HOSTS_DO_MAPA.has(host)
    && (host.startsWith("maps.") || url.pathname === "/maps" || url.pathname.startsWith("/maps/"));
  if (!doMapa) return { erro: "O link tem de ser do Google Maps (o que começa com https://www.google.com/maps)." };
  const ponto = interpretarPonto(link);
  if (!ponto.valido) return { erro: "Não achei o lugar nesse link. Abra a igreja no Google Maps e copie o endereço completo da barra do navegador (o que tem @ e os números)." };
  return { mapsUrl: link, lat: ponto.lat, lng: ponto.lng };
}

// "Quem mudou o endereço" (r37-endereco, só a Geral vê): o que mudou numa gravação, na ordem do formulário, de quê para quê ("o telefone, de (94) 3346-1020
// para (94) 99100-0707"). O bairro escrito que passa a ser o da lista com o mesmo nome: "o bairro, da lista". O link do mapa só pelo nome (é longo).
// Nada mudou: null (a gravação não entra na lista).
const CAMPOS_DO_ENDERECO = [["endereco", "o endereço"], ["bairro", "o bairro"], ["cep", "o CEP"], ["telefone", "o telefone"], ["cidade", "a cidade"], ["estado", "o estado"]];
function oQueMudouNoEndereco(antes, depois) {
  const a = antes || {}, d = depois || {};
  const val = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());
  const partes = [];
  for (const [campo, nome] of CAMPOS_DO_ENDERECO) {
    const x = val(a[campo]), y = val(d[campo]);
    if (x === y) {
      if (campo === "bairro" && y && !a.bairroId && d.bairroId) partes.push("o bairro, da lista");
      continue;
    }
    partes.push(x === null ? `${nome}: ${y}` : y === null ? `${nome}, apagado` : `${nome}, de ${x} para ${y}`);
  }
  if (d.mapsUrl !== undefined && val(a.mapsUrl) !== val(d.mapsUrl)) partes.push("o link do mapa");
  return partes.length ? partes.join("; ") : null;
}

// ---------- os textos ----------
function resumoDoPedido(p) {
  if (p.oQue === "HORA") return `passar para as ${horaBr(p.novaHora)}`;
  if (p.oQue === "DIA") return `passar para ${DIAS_MIN[p.novoDia]}`;
  if (p.oQue === "TIPO_DOMINGO") return `fazer ${comArtigo(p.novoNome)} no ${rotuloQual(p.domingo).toLowerCase()} domingo`;
  return "não fazer aqui";
}
function etiquetaDoPedido(p) {
  if (p.oQue === "HORA") return `pedido: ${horaBr(p.novaHora)}`;
  if (p.oQue === "DIA") return `pedido: ${DIAS_MIN[p.novoDia]}`;
  if (p.oQue === "TIPO_DOMINGO") return `pedido: ${p.novoNome}`;
  return "pedido: não fazer";
}
function textoDoRepete(r, dia) {
  const sing = DIAS_MIN[dia] || "dia";
  if (r === "SEMANA") return "toda semana";
  if (r === "ULTIMO") return `último ${sing} do mês`;
  if (r === "1_3" || r === "2_4") return `${r[0]}º e ${r[2]}º ${DIAS_PLURAL[dia] || "dias"}`;
  return `${r}º ${sing} do mês`;
}
// "Quinta, 19h30 · Culto de ensino" (a linha do pedido e da lista)
const textoDoCulto = (c) => `${DIAS[c.dia]}, ${horaBr(c.hora)} · ${c.nome}`;

// as mudanças do rascunho em frases (o aviso amarelo da agenda padrão), comparando com a última agenda mandada
function mudancasDoRascunho(rasc, mandada) {
  const mud = [];
  const antes = new Map(((mandada && mandada.cultos) || []).map((c) => [c.chave, { ...c, hora: hhmm(c.hora) }]));
  const depois = new Map(((rasc && rasc.cultos) || []).map((c) => [c.chave, { ...c, hora: hhmm(c.hora) }]));
  for (const a of [...antes.values()].sort(porDiaHora)) {
    const d = depois.get(a.chave);
    if (!d) { mud.push({ chave: a.chave, tipo: "SAI", texto: `sai ${comArtigo(a.nome)} de ${DIAS_MIN[a.dia]}, ${QUEM_TEXTO[a.paraQuem]}` }); continue; }
    if (d.nome !== a.nome) mud.push({ chave: a.chave, tipo: "NOME", era: a.nome, texto: `${comArtigo(a.nome)} de ${DIAS_MIN[a.dia]}, ${QUEM_TEXTO[a.paraQuem]}, passa a se chamar ${d.nome}` });
    if (d.dia !== a.dia) mud.push({ chave: a.chave, tipo: "DIA", era: DIAS_MIN[a.dia], texto: `${comArtigo(d.nome)}, ${QUEM_TEXTO[a.paraQuem]}, passa de ${DIAS_MIN[a.dia]} para ${DIAS_MIN[d.dia]}` });
    if (d.hora !== a.hora) mud.push({ chave: a.chave, tipo: "HORA", era: horaBr(a.hora), texto: `${comArtigo(d.nome)} de ${DIAS_MIN[d.dia]}, ${QUEM_TEXTO[a.paraQuem]}, passa das ${horaBr(a.hora)} para as ${horaBr(d.hora)}` });
    if (d.paraQuem !== a.paraQuem) mud.push({ chave: a.chave, tipo: "QUEM", era: QUEM_TEXTO[a.paraQuem], texto: `${comArtigo(d.nome)} de ${DIAS_MIN[d.dia]} passa a ser ${QUEM_TEXTO[d.paraQuem]}` });
    if (!!d.porDomingo !== !!a.porDomingo) mud.push({ chave: a.chave, tipo: "DOMINGO", texto: d.porDomingo ? `${comArtigo(d.nome)} de domingo passa a mudar de tipo a cada domingo` : `${comArtigo(d.nome)} de domingo deixa de mudar de tipo a cada domingo` });
  }
  for (const d of [...depois.values()].sort(porDiaHora)) {
    if (!antes.has(d.chave)) mud.push({ chave: d.chave, tipo: "ENTRA", texto: `entra ${comArtigo(d.nome)}, ${DIAS_MIN[d.dia]}, ${horaBr(d.hora)}, ${QUEM_TEXTO[d.paraQuem]}` });
  }
  const domAntes = (mandada && mandada.domingos) || {};
  const domDepois = (rasc && rasc.domingos) || {};
  for (const q of QUAIS) {
    const a = domAntes[q] || {};
    const d = domDepois[q];
    if (!d) continue;
    const rot = `o ${rotuloQual(q).toLowerCase()} domingo`;
    const mudouSede = (d.sede || null) !== (a.sede || null);
    const mudouCong = (d.cong || null) !== (a.cong || null);
    if (mudouSede && mudouCong && d.sede === d.cong) mud.push({ qual: q, tipo: "TIPO", texto: `${rot} passa a ser ${d.cong}` });
    else {
      if (mudouSede) mud.push({ qual: q, tipo: "TIPO", texto: `${rot}, na Sede, passa a ser ${d.sede}` });
      if (mudouCong) mud.push({ qual: q, tipo: "TIPO", texto: `${rot}, nas congregações, passa a ser ${d.cong}` });
    }
    if ((hhmm(d.tardeHora) || null) !== (hhmm(a.tardeHora) || null) || (d.tardeNome || null) !== (a.tardeNome || null)) {
      mud.push({ qual: q, tipo: "TARDE", texto: d.tardeNome ? `${rot}, à tarde, passa a ter ${comArtigo(d.tardeNome)} às ${horaBr(d.tardeHora)}` : `${rot} deixa de ter ${a.tardeNome || "a reunião"} à tarde` });
    }
  }
  return mud;
}

// o texto do site de uma igreja (a mesma fonte): o fim de semana que vem (o domingo das 18h e o seguinte, ou o sábado da ceia geral e o domingo
// sem ceia local), os outros cultos da semana com os acrescentados e os pontos de culto (só o bairro, o dia e a hora). Sem agenda mandada valendo, null:
// o site continua com o texto antigo da congregação. `ctx`: { versoes, ceias, mudancas, ehSede, acrescentados, nome, pontos }.
function textoDoSite(ctx, hoje) {
  const versao = versaoNaData(ctx.versoes, hoje);
  if (!versao) return null;
  const linhas = [];
  const domingo = diaDaSemana(hoje) === 0 ? hoje : proximoDomingo(hoje);
  const [este, seguinte] = domingosDaIgreja(ctx, domingo, somaDias(domingo, 7));
  if (este) {
    // a ceia geral desta semana que não tira a ceia local do domingo (a regra noutro dia): uma linha só dela, antes do domingo
    const avulsa = este.ceiaGeral ? null : (ctx.ceias || []).find((c) => c.sabado >= hoje && c.sabado <= este.data);
    if (avulsa) {
      const onde = String(avulsa.onde || "").replace(/^\S/, (l) => l.toLowerCase());
      linhas.push(`${DIAS[diaDaSemana(avulsa.sabado)]}, ${dataBr(avulsa.sabado)}, às ${horaBr(avulsa.hora)}: Ceia geral, ${onde}`);
    }
    if (este.ceiaGeral && este.ceiaGeral.sabado >= hoje) {
      const onde = String(este.ceiaGeral.onde || "").replace(/^\S/, (l) => l.toLowerCase());
      const quem = ctx.ehSede ? "culto na Sede" : ctx.nome ? `culto em ${ctx.nome}` : "culto local";
      linhas.push(`${DIAS[diaDaSemana(este.ceiaGeral.sabado)]}, ${dataBr(este.ceiaGeral.sabado)}, às ${horaBr(este.ceiaGeral.hora)}: Ceia geral, ${onde} · Domingo, ${dataBr(este.data)}, às ${horaBr(este.hora)}: ${quem} (não há ceia local)`);
    } else {
      linhas.push(`Domingo, ${dataBr(este.data)}, às ${horaBr(este.hora)}: ${este.nome}${seguinte ? ` · depois, ${dataBr(seguinte.data)}: ${seguinte.nome}` : ""}`);
    }
  }
  const semana = aplicarMudancas(cultosDaIgreja(versao, ctx.ehSede), ctx.mudancas).filter((c) => !c.porDomingo && !c.naoFaz)
    .concat((ctx.acrescentados || []).map((a) => ({ dia: Number(a.dia), hora: hhmm(a.hora), nome: a.nome })))
    .sort(porDiaHora);
  if (semana.length) linhas.push(semana.map((c) => `${DIAS[c.dia]}, ${horaBr(c.hora)}: ${c.nome}`).join(" · "));
  const pontos = (ctx.pontos || []).filter((p) => p.bairro && p.dia !== null && p.dia !== undefined && p.hora);
  if (pontos.length) linhas.push(`Pontos de culto: ${pontos.map((p) => `${p.bairro}, ${DIAS_MIN[p.dia]}, às ${horaBr(p.hora)}`).join(" · ")}`);
  return linhas.length ? linhas.join("\n") : null;
}

// o site de TODAS as igrejas de uma vez (a lista do site e o hash da agenda pública): as versões e as ceias são as mesmas; as mudanças aceitas, os
// acrescentados e os pontos, cada igreja só os dela. `dados`: { versoes, ceias, igrejas: [{ id, nome, ehSede }], mudancas, acrescentados, pontos }, os três
// últimos com o congregacaoId. Devolve um Map id -> texto (null sem agenda mandada valendo).
function textosDasIgrejas(dados, hoje) {
  const porIgreja = (lista) => {
    const m = new Map();
    for (const x of lista || []) { const k = Number(x.congregacaoId); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  };
  const mud = porIgreja(dados.mudancas), acr = porIgreja(dados.acrescentados), pts = porIgreja(dados.pontos);
  const textos = new Map();
  for (const ig of dados.igrejas || []) {
    const id = Number(ig.id);
    textos.set(id, textoDoSite({ versoes: dados.versoes, ceias: dados.ceias, ehSede: !!ig.ehSede, nome: ig.nome,
      mudancas: mud.get(id) || [], acrescentados: acr.get(id) || [], pontos: pts.get(id) || [] }, hoje));
  }
  return textos;
}

// as linhas do cartão "Cultos" da ficha (r32): o dia, a hora e o nome de cada culto da igreja (a agenda que vale hoje ou, antes da primeira valer, a que
// vem); o culto de domingo com o tipo do próximo domingo; o acrescentado com a repetição quando não é toda semana. `ctx` como o de textoDoSite.
function cultosDaFicha(ctx, hoje) {
  const versao = versaoNaData(ctx.versoes, hoje)
    || [...(ctx.versoes || [])].filter((v) => v && v.valeDesde).sort((a, b) => String(a.valeDesde).localeCompare(String(b.valeDesde)) || a.versaoId - b.versaoId)[0] || null;
  if (!versao) return [];
  const domingo = diaDaSemana(hoje) === 0 ? hoje : proximoDomingo(hoje);
  const [proximo] = domingosDaIgreja({ ...ctx, versoes: [versao] }, domingo, somaDias(domingo, 6));
  return aplicarMudancas(cultosDaIgreja(versao, ctx.ehSede), ctx.mudancas).filter((c) => !c.naoFaz)
    .map((c) => ({ dia: c.dia, hora: hhmm(c.hora), nome: c.porDomingo && proximo ? proximo.nome : c.nome }))
    .concat((ctx.acrescentados || []).map((a) => ({ dia: Number(a.dia), hora: hhmm(a.hora),
      nome: a.repete && a.repete !== "SEMANA" ? `${a.nome} · ${textoDoRepete(a.repete, Number(a.dia))}` : a.nome })))
    .sort(porDiaHora);
}

module.exports = {
  DIAS, DIAS_MIN, QUAIS, PARA_QUEM, OQUES, REPETES, NOME_ALTERNATIVO,
  dataValida, somaDias, diaDaSemana, domingosDoMes, qualDomingo, rotuloQual, proximoDomingo, horaValida, horaBr, hhmm, artigo,
  versaoNaData, cultosDaIgreja, aplicarMudancas, domingosDaIgreja, proximaCeiaAvulsa,
  validarCulto, validarDomingos, validarCeia, validarPedido, validarAcrescentado, validarEndereco, validarPedidoDeEndereco, camposDoEndereco, lerPedidoDeEndereco, validarVisto, fichaMudouDepois, SO_A_GERAL_MUDA_O_ENDERECO, validarLinkDoMapa, oQueMudouNoEndereco,
  resumoDoPedido, etiquetaDoPedido, textoDoRepete, textoDoCulto, mudancasDoRascunho, textoDoSite, textosDasIgrejas, cultosDaFicha
};
