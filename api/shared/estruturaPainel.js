// shared/estruturaPainel.js — o PAINEL DA ESTRUTURA (FASE 10, módulo 3; r32-painel, aprovado sem mudança, com o texto da virada da r33): "o que está
// desatualizado" em cada nível — o cargo vago, o cargo vencendo, o dado velho e o termo de posse pendente. Regras puras; a consulta fica em
// shared/estruturaDb.js (painel) e a rota em api/Estrutura (GET estrutura/painel).
//
// As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3"):
//  - cada nível vê os seus tipos de aviso, como no Financeiro, e o filtro "só o que eu preciso resolver" (o `meu` de cada aviso: quem vê pode resolver);
//  - o "Preencher ›" / "Pôr ›" só para quem põe aquele cargo (a mesma conta do "Dar a posse": shared/estrutura.js, concessoesQuePoem);
//  - o aviso de "cargo vencendo" aparece em dezembro; a congregação confirma os dados a cada 6 meses (vencido, vai para o painel);
//  - a virada (r33): a Geral renova em lote só o executivo (os dirigentes e os pastores de área); a diretoria da congregação, o dirigente cadastra em
//    janeiro; "com a diretoria de 2027" e "2027 pronta" contam só os dirigentes e os pastores renovados.
// O termo de posse pendente (F4; r33: "o painel cobra o termo até o aceite"; r34: conta até a PESSOA aceitar): o mandato que vale com o termo ainda sem
// o aceite (`termoPendente`, da consulta). O que falta do Presidente e do Secretário Geral aparece no painel dos dois, como "termos para assinar".
const regras = require("./estrutura");
const vago = require("./estruturaVago");

const anoDe = (hoje) => Number(String(hoje).slice(0, 4));
const mesDe = (hoje) => Number(String(hoje).slice(5, 7));
const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// a data do aviso: dd/mm no ano de hoje; de outro ano, com o ano ("desde 25/11/2025")
const dataDoAviso = (iso, hoje) => (iso.slice(0, 4) === String(hoje).slice(0, 4) ? dataCurta(iso) : `${dataCurta(iso)}/${iso.slice(0, 4)}`);
// "o Carlos saiu", "a Sílvia saiu": o artigo pelo fim do primeiro nome (a mesma regra simples da ficha)
const artigo = (primeiro) => (/a$/i.test(primeiro) ? "a" : "o");
const NINGUEM = "ninguém no cargo ainda";

function diasAteAVirada(hoje) {
  const [a, m, d] = String(hoje).split("-").map(Number);
  return Math.round((Date.UTC(a, 11, 31) - Date.UTC(a, m - 1, d)) / 86400000);
}
function faltamAteAVirada(hoje) {
  const n = diasAteAVirada(hoje);
  return n <= 0 ? "vence hoje" : n === 1 ? "falta 1 dia" : `faltam ${n} dias`;
}

// a congregação confirma os dados a cada 6 meses: nunca conferidos, ou conferidos há 6 meses ou mais, vão para o painel
const paraConferir = (conferidoEm, hoje) => !conferidoEm || regras.mesesEntre(String(conferidoEm).slice(0, 10), hoje) >= regras.MESES_PARA_CONFERIR;

// o que perde quem não estiver na diretoria do ano que vem (r32-painel: "se não estiver em 2027, perde a tesouraria de Vila Nova"). O dirigente: "o
// acesso de dirigente" no desenho; até a F5 (o acesso pelo cargo) o acesso não vem do cargo, e a tela não promete o que ainda não acontece.
function oQuePerde(nomeDoCargo, lugar) {
  if (nomeDoCargo === regras.CARGO_DIRIGENTE) return "o cargo de dirigente";
  if (nomeDoCargo === "Secretário") return `a secretaria de ${lugar}`;
  if (nomeDoCargo === "Tesoureiro") return `a tesouraria de ${lugar}`;
  return `o cargo de ${String(nomeDoCargo).toLowerCase()}`;
}

const desdeOuNinguem = (l, hoje, comVago) => (l.vagoDesde ? `${comVago ? "vago " : ""}desde ${dataDoAviso(l.vagoDesde, hoje)}` : NINGUEM);
const quemSaiu = (l) => (l.quemSaiu && l.vagoDesde ? ` · ${artigo(l.quemSaiu)} ${l.quemSaiu} saiu` : "");
// `subiu` (F6e): o 2º vago porque quem era o 2º subiu a 1º ("vago desde 01/02, quando a Sueli subiu")
const alvoDe = (l, lugarTipo, lugarId, lugarNome, subiu = null) => ({ cargoId: l.cargoId, posicao: l.posicao, lugarTipo, lugarId, rotulo: l.rotulo, lugarNome,
  vagoDesde: l.vagoDesde ?? null, ...(subiu ? { subiu } : {}), ...regras.jaPostoNoAlvo(l, lugarTipo) });
const acao = (l, rotulo, lugarTipo, lugarId, lugarNome, subiu = null) => (l.podePreencher ? { rotulo, tela: "preencher", alvo: alvoDe(l, lugarTipo, lugarId, lugarNome, subiu) } : null);
const aviso = (chave, icone, tom, titulo, sub, meu, acaoDoAviso, etiqueta = null) => ({ chave, icone, tom, titulo, sub, meu: !!meu, acao: acaoDoAviso, etiqueta });
// o aviso do cargo vago; com alguém já posto para depois (#255), a linha de baixo diz quem começa e quando
const avisoDoVago = (l, ...partes) => ({ ...aviso(...partes), ...(l.proximo ? { depois: l.proximo.texto } : {}) });

// A situação de cada lugar: a diretoria montada (com o "Preencher" de quem vê), os vagos cobrados, o dirigente que falta e o executivo renovado.
function lerLugares({ hoje, concessoes, cargos, mandatos, congregacoes, areas, comGeral }) {
  const ano = anoDe(hoje);
  const doLugar = (tipo, id) => (mandatos || []).filter((x) => x.escopoTipo === tipo && (x.escopoId ?? null) === (id ?? null));
  const desteAno = (lista) => lista.filter((x) => Number(String(x.inicio).slice(0, 4)) <= ano);
  const doAnoQueVem = (lista) => lista.filter((x) => Number(String(x.inicio).slice(0, 4)) === ano + 1 && !x.encerradoEm);
  const nomeDoCargo = (lista, id) => (lista.find((c) => c.cargoId === id) || {}).nome;
  const montar = (lista, ms, nivel, nomes) => regras.marcarQuemPreenche(regras.montarDiretoria(lista, ms, hoje), lista, concessoes, nivel, nomes);
  const cargosC = cargos.CONGREGACAO || [], cargosA = cargos.AREA || [], cargosG = cargos.GERAL || [];

  // os termos ainda sem o aceite da pessoa, dos mandatos que valem (deste ano e o do ano que vem, já posto)
  const termosPendentes = (lista) => lista.filter((x) => x.termoPendente && !x.encerradoEm && String(x.fim) >= String(hoje));
  const congs = (congregacoes || []).map((c) => {
    const ms = doLugar("CONGREGACAO", c.id);
    const diretoria = montar(cargosC, ms, "CONGREGACAO", [c.nome]);
    const vagos = diretoria.linhas.filter((l) => l.vago && l.cobrado);
    const dirigente = vagos.find((l) => nomeDoCargo(cargosC, l.cargoId) === regras.CARGO_DIRIGENTE) || null;
    const proximo = doAnoQueVem(ms);
    const termos = termosPendentes(ms).map((x) => ({ ...x, rotulo: regras.rotuloDoCargo(cargosC.find((k) => k.cargoId === x.cargoId) || { nome: "cargo", posicoes: 1 }, x.posicao) }));
    return { ...c, mandatos: desteAno(ms), diretoria, vagos, dirigenteVago: dirigente, outrosVagos: vagos.filter((l) => l !== dirigente), proximo, termos,
      conferir: paraConferir(c.conferidoEm, hoje),
      renovado: proximo.some((x) => nomeDoCargo(cargosC, x.cargoId) === regras.CARGO_DIRIGENTE) };
  });
  const lugaresArea = (areas || []).map((a) => {
    const nomes = congs.filter((c) => c.areaId === a.id).map((c) => c.nome);
    const ms = doLugar("AREA", a.id);
    const diretoria = montar(cargosA, ms, "AREA", nomes);
    const vagos = diretoria.linhas.filter((l) => l.vago && l.cobrado);
    return { ...a, diretoria, vagos, termos: termosPendentes(ms), pastorVago: vagos.find((l) => nomeDoCargo(cargosA, l.cargoId) === regras.CARGO_PASTOR_DE_AREA) || null,
      renovado: doAnoQueVem(ms).some((x) => nomeDoCargo(cargosA, x.cargoId) === regras.CARGO_PASTOR_DE_AREA) };
  });
  const geral = comGeral ? (() => {
    const diretoria = montar(cargosG, doLugar("GLOBAL", null), "GERAL", []);
    return { diretoria, vagos: diretoria.linhas.filter((l) => l.vago && l.cobrado) };
  })() : null;
  return { congs, areas: lugaresArea, geral, nomeDoCargo, cargosC, cargosG };
}

const venceNaVirada = (diretoria, ano) => diretoria.linhas.filter((l) => !l.vago && l.ate === `${ano}-12-31`);

// ---------- os avisos ("Precisa de você") de cada nível ----------
// F6e (r36-vago): o vago da congregação diz que o cargo acabou ("o cargo do Marcos Vieira acabou", sem a causa); o 1º vago com o 2º no cargo tem o
// "Resolver ›" (o cartão "o que fazer", com os 2 passos: o 2º passa a 1º, depois o novo 2º); o 2º vago tem o "Escolher ›" (depois que o 2º subiu: "2º
// tesoureiro vago: escolher quem"). O fim sem causa (o mandato que venceu) continua o "o Carlos saiu" da r32. `resolver` recebe os cartões.
function avisosDoLocal(L, hoje, resolver) {
  const ano = anoDe(hoje);
  const varias = L.congs.length > 1;
  const avisos = [];
  for (const c of L.congs) {
    const pre = varias ? `${c.nome} · ` : "";
    for (const l of c.vagos) {
      const chave = `vago:C:${c.id}:${l.cargoId}:${l.posicao}`;
      if (l === c.dirigenteVago) {
        avisos.push(avisoDoVago(l, chave, "igreja", "verm", "Dirigente vago",
          `${pre}${l.vagoDesde ? `desde ${dataDoAviso(l.vagoDesde, hoje)} · ` : ""}o pastor de área ou a Geral põe`, l.podePreencher, acao(l, "Pôr", "CONGREGACAO", c.id, c.nome)));
        continue;
      }
      const cargo = L.cargosC.find((k) => k.cargoId === l.cargoId) || { nome: l.rotulo, posicoes: 1 };
      const caso = vago.casoDoVago(l, c.diretoria.linhas, c.mandatos, cargo, "CONGREGACAO", hoje);
      const saida = vago.textoDaSaida(caso.saida);
      const desde = `${pre}${desdeOuNinguem(l, hoje)}`;
      if (caso.tipo === "subir") {
        avisos.push(avisoDoVago(l, chave, "maleta", "verm", `${l.rotulo} vago`, `${desde}${saida ? ` · ${saida}` : ""}`, l.podePreencher,
          l.podePreencher ? { rotulo: "Resolver", tela: "resolver", chave } : null));
        if (l.podePreencher) resolver.push(vago.oQueFazer(chave, l, caso, cargo, c.nome, true, hoje));
      } else if (caso.tipo === "novo2" && caso.subiu) {
        const ela = vago.ehEla(caso.subiu.sexo, caso.subiu.nome);
        const quem = `${ela ? "a" : "o"} ${String(caso.subiu.nome || "").trim().split(/\s+/)[0]}`;
        avisos.push(avisoDoVago(l, chave, "maleta", "verm", `${l.rotulo} vago: escolher quem`, `${desde} · ${quem} subiu a ${ela ? "1ª" : "1º"}`, l.podePreencher,
          acao(l, "Escolher", "CONGREGACAO", c.id, c.nome, quem)));
      } else {
        avisos.push(avisoDoVago(l, chave, "maleta", "verm", `${l.rotulo} vago`, `${desde}${saida ? ` · ${saida}` : ""}`, l.podePreencher,
          acao(l, caso.tipo === "novo2" ? "Escolher" : "Preencher", "CONGREGACAO", c.id, c.nome)));
      }
    }
  }
  // o termo de posse sem o aceite (r36-vago: "O termo do 2º secretário · o Paulo Mendes ainda não aceitou · Lembrar ›"; o aviso no sino da pessoa)
  for (const c of L.congs) {
    const pre = varias ? `${c.nome} · ` : "";
    const ordem = (x) => ((L.cargosC.find((k) => k.cargoId === x.cargoId) || {}).ordem ?? 0) * 10 + Number(x.posicao);
    for (const t of [...c.termos].sort((a, b) => ordem(a) - ordem(b))) {
      const nome = regras.nomeComTitulo(t.nome, t.cargoMinisterial);
      avisos.push(aviso(`termo:${t.mandatoId}`, "doc", "ouro", `O termo do ${t.rotulo.charAt(0).toLowerCase()}${t.rotulo.slice(1)}`,
        `${pre}${vago.ehEla(t.sexo, t.nome) ? "a" : "o"} ${nome} ainda não aceitou`, true, { rotulo: "Lembrar", tela: "lembrar", mandatoId: t.mandatoId }));
    }
  }
  // a virada (r33): em dezembro, o aviso de que a diretoria vence e que em janeiro o dirigente cadastra a do ano novo (sem o "Montar")
  if (mesDe(hoje) === 12 && L.congs.some((c) => venceNaVirada(c.diretoria, ano).length)) {
    avisos.push(aviso("virada", "calendario", "ouro", "A virada do ano", `em janeiro, você cadastra a diretoria de ${ano + 1}`, true, null,
      { texto: faltamAteAVirada(hoje), tom: "ouro" }));
  }
  for (const c of L.congs) {
    if (!c.conferir) continue;
    const pre = varias ? `${c.nome} · ` : "";
    avisos.push(aviso(`conferir:${c.id}`, "relogio", "ouro", "Cultos e pontos de culto",
      `${pre}${c.conferidoEm ? `conferidos em ${dataDoAviso(String(c.conferidoEm).slice(0, 10), hoje)} · passou dos 6 meses` : "ainda não conferidos"}`, true,
      { rotulo: "Conferir", tela: "cultos", congregacaoId: c.id }));
  }
  return avisos;
}

const nomeNaArea = (rotulo, area) => (/ da área$/i.test(rotulo) ? rotulo.replace(/ da área$/i, ` da ${area}`) : `${rotulo} da ${area}`);
function avisosDaArea(L, hoje) {
  const ano = anoDe(hoje);
  const avisos = [];
  for (const c of [...L.congs].sort(porNumero)) {
    const l = c.dirigenteVago;
    if (!l) continue;
    avisos.push(avisoDoVago(l, `vago:C:${c.id}:${l.cargoId}:${l.posicao}`, "igreja", "verm", `Dirigente de ${c.nome}`,
      `${l.vagoDesde ? `desde ${dataDoAviso(l.vagoDesde, hoje)} · ` : ""}você ou a Geral`, l.podePreencher, acao(l, "Pôr", "CONGREGACAO", c.id, c.nome)));
  }
  for (const a of L.areas) {
    for (const l of a.vagos) {
      const pastor = l === a.pastorVago;
      avisos.push(avisoDoVago(l, `vago:A:${a.id}:${l.cargoId}:${l.posicao}`, "maleta", "verm", pastor ? `Pastor da ${a.nome}` : nomeNaArea(l.rotulo, a.nome),
        `${desdeOuNinguem(l, hoje, true)}${pastor ? " · a Geral põe" : ""}`, l.podePreencher, acao(l, pastor ? "Pôr" : "Preencher", "AREA", a.id, a.nome)));
    }
  }
  if (mesDe(hoje) === 12 && L.areas.some((a) => venceNaVirada(a.diretoria, ano).length)) {
    avisos.push(aviso("virada", "calendario", "ouro", "A virada do ano", `em janeiro, você cadastra a diretoria da área de ${ano + 1}`, true, null,
      { texto: faltamAteAVirada(hoje), tom: "ouro" }));
  }
  return avisos;
}

// A Geral põe qualquer cargo (#216), mas a lista dela segue só com o que é dela: o dirigente e o pastor de área que faltam, os cargos da Geral e a virada.
// As diretorias vagas da igreja toda (centenas, na importação) ficam no número de vagos, que abre os cargos vagos, e não em "Precisa de você".
function avisosDaGeral(L, hoje, { paraConfirmar, concessoes, quemVe }) {
  const ano = anoDe(hoje);
  const avisos = [];
  // #242: o cargo da Geral que já existia e espera a confirmação; ninguém confirma o próprio (shared/estruturaConfirmarDb.js)
  const daAcesso = regras.podePor(concessoes, { nivelDoCargo: "GERAL" });
  for (const m of paraConfirmar) {
    const pode = daAcesso && !regras.poeASiMesmo({ membroId: quemVe }, m.membroId);
    avisos.push({ ...aviso(`confirmar:${m.mandatoId}`, "chave", "verm", `${L.nomeDoCargo(L.cargosG, m.cargoId)}: ${regras.nomeComTitulo(m.nome, m.cargoMinisterial)}`,
      "espera a confirmação de quem dá os acessos", pode, pode ? { rotulo: "Confirmar", tela: "confirmar", mandatoId: m.mandatoId } : null),
      depois: "até confirmar, o cargo não dá o acesso nem a cadeira", ...(pode ? { tirar: m.mandatoId } : {}) });
  }
  for (const c of [...L.congs].sort(porNumero)) {
    const l = c.dirigenteVago;
    if (!l) continue;
    avisos.push(avisoDoVago(l, `vago:C:${c.id}:${l.cargoId}:${l.posicao}`, "igreja", "verm", `${c.nome} sem dirigente`,
      `${c.areaNome || "Sem área"}${l.vagoDesde ? ` · desde ${dataDoAviso(l.vagoDesde, hoje)}` : ""}`, l.podePreencher, acao(l, "Pôr", "CONGREGACAO", c.id, c.nome)));
  }
  for (const a of L.areas) {
    const l = a.pastorVago;
    if (!l) continue;
    avisos.push(avisoDoVago(l, `vago:A:${a.id}:${l.cargoId}:${l.posicao}`, "igreja", "verm", `${a.nome} sem pastor de área`, desdeOuNinguem(l, hoje),
      l.podePreencher, acao(l, "Pôr", "AREA", a.id, a.nome)));
  }
  for (const l of L.geral ? L.geral.vagos : []) {
    // #325: com alguém já posto, o aviso não chama de vago; embaixo vem quem começa e quando
    const [tom, titulo, sub] = l.proximo ? ["ouro", `${l.rotulo}: já posto`, "vago até lá"] : ["verm", `${l.rotulo} vago`, `${desdeOuNinguem(l, hoje)}${quemSaiu(l)}`];
    avisos.push(avisoDoVago(l, `vago:G:${l.cargoId}:${l.posicao}`, "maleta", tom, titulo, sub,
      l.podePreencher, acao(l, "Preencher", "GLOBAL", null, "a Geral")));
  }
  if (mesDe(hoje) === 12 && L.geral && venceNaVirada(L.geral.diretoria, ano).length) {
    // o "Montar ›" (r32) abre a virada do executivo (r33-posse "virada": os dirigentes e os pastores de área que continuam no ano que vem)
    // #325: a virada é dos dirigentes e dos pastores; o cargo da Geral ocupado até 31/12 se põe um por um, em "Quem tem este cargo"
    avisos.push({ ...aviso("virada", "calendario", "ouro", `A diretoria geral de ${ano + 1}`, "os cargos da Geral vencem em 31/12", true, { rotulo: "Montar", tela: "virada" },
      { texto: faltamAteAVirada(hoje), tom: "ouro" }), depois: "os da Geral, um por um: Perfis de acesso › o cargo › Quem tem este cargo" });
  }
  return avisos;
}

// o Presidente e o Secretário Geral (r34): "3 termos para assinar · já aceitos pela pessoa · Área 4 e Área 6 · Assinar ›" (a página deles)
function avisoParaAssinar(paraAssinar) {
  const n = paraAssinar ? Number(paraAssinar.total) || 0 : 0;
  if (!n) return [];
  const nomes = paraAssinar.areas || [];
  const ondeEstao = nomes.length <= 2 ? nomes.join(" e ") : `${nomes.slice(0, 2).join(", ")} e mais ${nomes.length - 2}`;
  return [aviso("assinar", "doc", "ouro", n === 1 ? "1 termo para assinar" : `${n} termos para assinar`, `já aceitos pela pessoa${ondeEstao ? ` · ${ondeEstao}` : ""}`, true,
    { rotulo: "Assinar", tela: "assinar" })];
}

// ---------- a lista da área: quem precisa de atenção primeiro ----------
const porNumero = (a, b) => (a.numero ?? 99999) - (b.numero ?? 99999) || String(a.nome).localeCompare(String(b.nome), "pt-BR");
function textoDosVagos(vagos, sozinho, hoje, nomeDoCargo, cargosC) {
  if (vagos.length === 1) {
    const l = vagos[0];
    return `${l.rotulo} vago${sozinho && l.vagoDesde ? ` desde ${dataDoAviso(l.vagoDesde, hoje)}` : ""}`;
  }
  const nomes = new Set(vagos.map((l) => nomeDoCargo(cargosC, l.cargoId)));
  if (nomes.size === 1) {
    const datas = vagos.map((l) => l.vagoDesde).filter(Boolean).sort();
    return `os ${vagos.length} ${String([...nomes][0]).toLowerCase()}s vagos${sozinho && datas.length ? ` desde ${dataDoAviso(datas[0], hoje)}` : ""}`;
  }
  return `${vagos.length} cargos vagos`;
}
function linhaDaCongregacao(c, hoje, L) {
  const partes = [];
  if (c.dirigenteVago) partes.push("sem dirigente");
  const temCultos = c.conferir;
  if (c.outrosVagos.length) {
    partes.push(c.dirigenteVago ? `${c.outrosVagos.length} ${c.outrosVagos.length === 1 ? "vago" : "vagos"}`
      : textoDosVagos(c.outrosVagos, !temCultos, hoje, L.nomeDoCargo, L.cargosC));
  }
  if (temCultos) partes.push(c.conferidoEm ? `cultos há ${regras.mesesEntre(String(c.conferidoEm).slice(0, 10), hoje)} meses` : "cultos sem conferir");
  // o termo de posse sem o aceite (r32-painel: "o secretário novo ainda não aceitou o termo", com a etiqueta "termo")
  if (c.termos.length === 1) partes.push(`o ${c.termos[0].rotulo.charAt(0).toLowerCase()}${c.termos[0].rotulo.slice(1)} ainda não aceitou o termo`);
  else if (c.termos.length) partes.push(`${c.termos.length} termos sem o aceite`);
  const emDia = !partes.length;
  const n = c.outrosVagos.length;
  const etiqueta = c.dirigenteVago ? { texto: "sem dirigente", tom: "verm" } : n ? { texto: `${n} ${n === 1 ? "vago" : "vagos"}`, tom: "ouro" }
    : temCultos ? { texto: "conferir", tom: "ouro" } : c.termos.length ? { texto: "termo", tom: "ouro" } : { texto: "em dia", tom: "verde" };
  return { id: c.id, numero: c.numero ?? null, nome: c.nome, texto: emDia ? "em dia" : partes.join(" · "), curto: emDia ? "em dia" : partes[0], etiqueta, emDia };
}
// a ordem: sem dirigente primeiro; depois mais vagos; depois os cultos mais velhos (nunca conferidos antes); as em dia no fim; o número desempata
const mesesSemConferir = (c, hoje) => (!c.conferir ? -1 : c.conferidoEm ? regras.mesesEntre(String(c.conferidoEm).slice(0, 10), hoje) : 9999);
function listaDaArea(L, hoje) {
  return [...L.congs]
    .sort((a, b) => Number(!!b.dirigenteVago) - Number(!!a.dirigenteVago) || b.outrosVagos.length - a.outrosVagos.length
      || mesesSemConferir(b, hoje) - mesesSemConferir(a, hoje) || Number(b.termos.length > 0) - Number(a.termos.length > 0) || porNumero(a, b))
    .map((c) => linhaDaCongregacao(c, hoje, L));
}

// ---------- a lista das áreas (a Geral) ----------
function listaDasAreas(L, mostrarRenovados) {
  const conta = (congs, extraVagos, renovadoPastor, comPastor, extraTermos) => ({
    vagos: congs.reduce((s, c) => s + c.vagos.length, 0) + extraVagos,
    semDirigente: congs.filter((c) => c.dirigenteVago).length,
    termos: congs.reduce((s, c) => s + c.termos.length, 0) + extraTermos,
    paraConferir: congs.filter((c) => c.conferir).length,
    renovados: mostrarRenovados ? { feitos: congs.filter((c) => c.renovado).length + (renovadoPastor ? 1 : 0), total: congs.length + (comPastor ? 1 : 0) } : null
  });
  const linhas = L.areas.map((a) => ({ id: a.id, nome: a.nome, ...conta(L.congs.filter((c) => c.areaId === a.id), a.vagos.length, a.renovado, true, a.termos.length) }))
    .sort((x, y) => String(x.nome).localeCompare(String(y.nome), "pt-BR", { numeric: true }));
  const ids = new Set(L.areas.map((a) => a.id));
  const soltas = L.congs.filter((c) => !c.areaId || !ids.has(c.areaId));
  if (soltas.length) linhas.push({ id: null, nome: "Sem área", ...conta(soltas, 0, false, false, 0) });
  return linhas;
}

// ---------- o painel ----------
// `nivel`: "local" | "area" | "geral"; `concessoes`: as da visão da permissão "estrutura"; `cargos`: { CONGREGACAO, AREA, GERAL } (a lista fixa da Geral);
// `mandatos`: os dos lugares do painel, deste ano, do anterior e do que vem ({ escopoTipo, escopoId, cargoId, posicao, membroId, nome, cargoMinisterial,
// inicio, fim, encerradoEm, motivo }); `congregacoes`: as do painel ({ id, nome, numero, areaId, areaNome, conferidoEm }); `areas`: as da área e da Geral.
// `paraAssinar` (só o Presidente e o Secretário Geral): { total, areas } — os termos já aceitos pela pessoa que esperam a assinatura de quem vê.
// `paraConfirmar` (só a Geral): os mandatos da Geral que esperam a confirmação; `quemVe`: a matrícula de quem abre o painel.
function montarPainel({ nivel, hoje, concessoes, cargos, mandatos, congregacoes, areas, paraAssinar = null, paraConfirmar = [], quemVe = null }) {
  const ano = anoDe(hoje);
  const L = lerLugares({ hoje, concessoes, cargos: cargos || {}, mandatos, congregacoes, areas: nivel === "local" ? [] : areas, comGeral: nivel === "geral" });
  const vencem = [...L.congs.map((c) => c.diretoria), ...L.areas.map((a) => a.diretoria), ...(L.geral ? [L.geral.diretoria] : [])]
    .reduce((s, d) => s + venceNaVirada(d, ano).length, 0);
  const feitos = L.congs.filter((c) => c.renovado).length + L.areas.filter((a) => a.renovado).length;
  const mostrarRenovados = nivel === "geral" && (mesDe(hoje) === 12 || feitos > 0);
  const numeros = {
    vagos: L.congs.reduce((s, c) => s + c.vagos.length, 0) + L.areas.reduce((s, a) => s + a.vagos.length, 0) + (L.geral ? L.geral.vagos.length : 0),
    semDirigente: L.congs.filter((c) => c.dirigenteVago).length,
    termos: L.congs.reduce((s, c) => s + c.termos.length, 0) + L.areas.reduce((s, a) => s + a.termos.length, 0),
    paraConferir: L.congs.filter((c) => c.conferir).length,
    vencem,
    renovados: mostrarRenovados ? { feitos, total: L.congs.length + L.areas.length } : null,
    // F6e (r36-vago, o local fora de dezembro): "6 de 7 cargos com gente" (os cobrados da diretoria das congregações de quem vê)
    comGente: nivel === "local" ? (() => {
      const linhas = L.congs.flatMap((c) => c.diretoria.linhas.filter((l) => l.cobrado));
      return { feitos: linhas.filter((l) => !l.vago).length, total: linhas.length };
    })() : null
  };
  let onde;
  if (nivel === "geral") onde = "na igreja toda";
  else if (nivel === "area") onde = L.areas.length === 1 ? `na ${L.areas[0].nome}` : `nas suas ${L.areas.length} áreas`;
  else onde = L.congs.length === 1 ? `em ${L.congs[0].nome}` : `nas suas ${L.congs.length} congregações`;

  let virada = null;
  if (nivel === "local") {
    const varias = L.congs.length > 1;
    const linhas = [];
    for (const c of L.congs) {
      for (const l of venceNaVirada(c.diretoria, ano)) {
        const renovou = c.proximo.some((x) => x.cargoId === l.cargoId && Number(x.posicao) === l.posicao && x.membroId === l.membroId);
        const cargo = L.nomeDoCargo(L.cargosC, l.cargoId);
        linhas.push({ nome: l.nome, sub: `${varias ? `${c.nome} · ` : ""}${l.rotulo} · ${renovou ? `renovado para ${ano + 1}` : `se não estiver em ${ano + 1}, perde ${oQuePerde(cargo, c.nome)}`}` });
      }
    }
    virada = { ano: ano + 1, faltam: faltamAteAVirada(hoje), vencem: linhas,
      nota: `O dirigente, a Geral renova em dezembro. A diretoria de ${ano + 1}, você cadastra em janeiro, um cargo por vez.` };
  }
  const resolver = [];
  const precisa = nivel === "geral" ? [...avisoParaAssinar(paraAssinar), ...avisosDaGeral(L, hoje, { paraConfirmar, concessoes, quemVe })] : nivel === "area" ? avisosDaArea(L, hoje) : avisosDoLocal(L, hoje, resolver);
  return { nivel, onde, numeros, precisa, resolver, virada, congregacoes: nivel === "area" ? listaDaArea(L, hoje) : null,
    areas: nivel === "geral" ? listaDasAreas(L, mostrarRenovados) : null };
}

module.exports = { montarPainel, faltamAteAVirada, diasAteAVirada, paraConferir };
