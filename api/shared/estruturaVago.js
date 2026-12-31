// shared/estruturaVago.js — O CARGO VAGO (FASE 10, módulo 3, F6e; r36-vago, aprovado sem observação). Regras puras; as consultas em
// shared/estruturaVagoDb.js, o painel em shared/estruturaPainel.js e a rota em api/Estrutura.
//
// As regras dele (26/11/2026, na r36): não existe afastamento manual; o cargo só acaba por causa, cada uma pelo seu caminho — a disciplina (sozinho, pelo
// processo), a licença por candidatura e a saída da igreja (a carta de mudança). Quem volta não recebe o cargo de volta. Quando o 1º sai, o 2º passa a 1º
// (com a confirmação de quem põe o cargo: o dirigente ou a Geral, na congregação) e depois se escolhe o novo 2º; o cargo sem 2º (o dirigente, o vice) fica vago até
// quem põe escolher outro. Nos painéis da congregação e da área aparece só "o cargo acabou", sem a causa; a causa, só a Geral vê.
const regras = require("./estrutura");
const { numeroDe } = require("./ordemCongregacoes");

const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dataBr = (iso) => `${dataCurta(iso)}/${iso.slice(0, 4)}`;
// a data do aviso: dd/mm no ano de hoje; de outro ano, com o ano
const dataDoAviso = (iso, hoje) => (iso.slice(0, 4) === String(hoje).slice(0, 4) ? dataCurta(iso) : dataBr(iso));
const minuscula = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const maiuscula = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const primeiro = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";

// As causas (só a Geral vê; r36: a etiqueta vermelha, roxa e azul). As outras saídas do rol (o desligamento, o falecimento, o abandono) e o fim sem causa
// aparecem só em "Todos", sem cor.
const CAUSAS = {
  DISCIPLINA: { chave: "disciplina", texto: "Disciplina", curto: "Disciplina", tom: "verm", porque: "a decisão do processo disciplinar",
    depois: "o cargo não volta quando a disciplina terminar" },
  CANDIDATURA: { chave: "candidatura", texto: "Candidatura", curto: "Candidatura", tom: "roxo", porque: "a licença por candidatura",
    depois: "o cargo não volta quando a licença terminar" },
  CARTA_MUDANCA: { chave: "carta", texto: "Carta de mudança", curto: "Carta", tom: "azul", porque: "a carta de mudança", depois: "o cargo não volta" },
  SAIDA_DO_ROL: { chave: "saida", texto: "Saída do rol", curto: "Saída", tom: "cinza", porque: "a saída do rol de membros", depois: "o cargo não volta" }
};
const VENCEU = { chave: "venceu", texto: "Venceu", curto: "Venceu", tom: "cinza" };
const OUTRO_FIM = { chave: "outro", texto: "Outro fim", curto: "Outro", tom: "cinza" };
const etiquetaDaCausa = (c) => (c ? { chave: c.chave, texto: c.texto, curto: c.curto, tom: c.tom } : null);
// a causa do fim de um mandato ({ motivo, encerradoEm }): uma das quatro, "venceu" (o fim do ano ou a data marcada) ou outro fim (o engano, a troca)
function causaDoFim(m) {
  if (!m) return null;
  if (CAUSAS[m.motivo]) return CAUSAS[m.motivo];
  return !m.encerradoEm || m.motivo === "VENCIDO" ? VENCEU : OUTRO_FIM;
}
const porCausa = (m) => !!(m && CAUSAS[m.motivo]);

// ---------- o gênero do cargo ("a 2ª tesoureira", "o 2º secretário") ----------
// `sexo` da ficha ("F"/"M"); sem ele, o fim do primeiro nome (a mesma regra simples do painel)
const ehEla = (sexo, nome) => (sexo === "F" ? true : sexo === "M" ? false : /a$/i.test(primeiro(String(nome || "").replace(/^(Pr|Pb|Ev|Dc)\.\s+/, ""))));
function noGenero(rotulo, ela) {
  if (!ela) return rotulo;
  return String(rotulo).replace(/(\d)º/g, "$1ª").replace(/esoureiro/g, "esoureira").replace(/ecretário/g, "ecretária");
}
const oA = (ela) => (ela ? "a" : "o");
const doDa = (ela) => (ela ? "da" : "do");

// "o cargo do Marcos Vieira acabou" (r36: o painel diz que acabou, sem a causa); o fim sem causa continua o "o Carlos saiu" da r32
function textoDaSaida(saida) {
  if (!saida) return "";
  const m = saida.m;
  const nome = regras.nomeComTitulo(m.nome, m.cargoMinisterial);
  if (porCausa(m)) return `o cargo ${doDa(ehEla(m.sexo, m.nome))} ${nome} acabou`;
  const p = primeiro(m.nome);
  return p ? `${oA(ehEla(m.sexo, m.nome))} ${p} saiu` : "";
}

// ---------- o caso de cada cargo vago: o que falta para resolver ----------
// `l`: a linha vaga da diretoria (shared/estrutura.montarDiretoria, com o podePreencher); `linhas`: as do lugar; `ms`: os mandatos do lugar; `cargo`: o da
// lista ({ cargoId, nome, posicoes }); `lugarTipo`: CONGREGACAO, AREA ou GLOBAL.
//   subir:    o 1º vago com o 2º no cargo (o 2º sobe a 1º);              `sobe`: a linha do 2º
//   novo2:    o 2º vago (depois que o 2º subiu, ou saído por causa);     `subiu`: o mandato do 2º que subiu; `origem`: a saída do 1º que puxou a fila
//   primeiro: o 1º vago com o 2º também vago
//   dirigente, pastor (o pastor de área), geral (um cargo da Geral), outro (o cargo sem 2º: o vice, o secretário da área)
function casoDoVago(l, linhas, ms, cargo, lugarTipo, hoje) {
  const doCargo = (pos) => (ms || []).filter((m) => m.cargoId === l.cargoId && Number(m.posicao) === pos);
  const saida = regras.ultimaSaida(doCargo(l.posicao), hoje);
  const base = { saida };
  if (Number(cargo.posicoes) >= 2) {
    if (l.posicao === 1) {
      const sobe = linhas.find((x) => x.cargoId === l.cargoId && x.posicao === 2 && !x.vago) || null;
      return sobe ? { ...base, tipo: "subir", sobe: { ...sobe, mandato: (ms || []).find((m) => m.mandatoId === sobe.mandatoId) || null } } : { ...base, tipo: "primeiro" };
    }
    const subiu = saida && saida.m.motivo === "SUBIU" ? saida.m : null;
    return { ...base, tipo: "novo2", subiu, origem: subiu ? regras.ultimaSaida(doCargo(1), hoje) : null };
  }
  if (lugarTipo === "GLOBAL") return { ...base, tipo: "geral" };
  if (cargo.nome === regras.CARGO_DIRIGENTE) return { ...base, tipo: "dirigente" };
  if (cargo.nome === regras.CARGO_PASTOR_DE_AREA) return { ...base, tipo: "pastor" };
  return { ...base, tipo: "outro" };
}

// ---------- o painel do dirigente: o 1º vago, "o que fazer" (r36 local) ----------
// O que o 1º e o 2º fazem no lugar, para a nota: o tesoureiro lança no Financeiro; o secretário cuida do cadastro.
function trabalhoDoCargo(nomeDoCargo) {
  if (/^tesoureir/i.test(nomeDoCargo)) return { area: "o Financeiro", faz: "continua lançando" };
  if (/^secretári/i.test(nomeDoCargo)) return { area: "a secretaria", faz: "continua no cadastro" };
  return { area: "o trabalho", faz: "continua no trabalho" };
}
// O cartão "1º tesoureiro vago: o que fazer": os 2 passos (o 2º passa a 1º; depois, escolher o novo 2º) e a nota. `l`: a linha do 1º vago; `caso`: o subir.
function oQueFazer(chave, l, caso, cargo, lugarNome, comTermo, hoje) {
  const s = caso.sobe;
  const mSobe = s.mandato || {};
  const ela = ehEla(mSobe.sexo, s.nome);
  const quem = `${oA(ela)} ${primeiro(String(s.nome).replace(/^(Pr|Pb|Ev|Dc)\.\s+/, ""))}`;
  const rotulo2 = noGenero(regras.rotuloDoCargo(cargo, 2), ela);
  const rotulo1 = noGenero(regras.rotuloDoCargo(cargo, 1), ela);
  const um = ela ? "1ª" : "1º";
  const t = trabalhoDoCargo(cargo.nome);
  const funcao = minuscula(cargo.nome);
  return {
    chave,
    titulo: `${l.rotulo} vago: o que fazer`,
    desde: l.vagoDesde ? `desde ${dataDoAviso(l.vagoDesde, hoje)}` : null,
    passos: [
      { titulo: `${maiuscula(oA(ela))} ${rotulo2}, ${s.nome}, passa a ${um}`,
        sub: comTermo ? `com a sua confirmação; ${ela ? "ela" : "ele"} assina o termo de posse de ${rotulo1}` : "com a sua confirmação",
        subCurto: comTermo ? "com a sua confirmação e o termo de posse" : "com a sua confirmação",
        acao: { rotulo: `Passar a ${um}`, tela: "subir", mandatoId: s.mandatoId } },
      { titulo: `Escolher o novo 2º ${funcao}`, sub: "depois do passo 1 · só membro com 90 dias ou mais", depois: true }
    ],
    nota: `Enquanto isso, ${t.area} de ${lugarNome} não para: ${quem} ${t.faz}, porque o 1º e o 2º têm o mesmo perfil. Quem saiu não recebe o cargo de volta.`,
    notaCurta: `Enquanto isso, ${quem} ${t.faz}: o 1º e o 2º têm o mesmo perfil.`,
    botao: `Passar ${quem} a ${um}`
  };
}

// ---------- "O 2º passa a 1º" (r36-subir): a tela ----------
// `sobe`: o mandato do 2º ({ mandatoId, nome, cargoMinisterial, sexo, admissao, inicio, fim }); `cargo`: { nome, posicoes }; `lugar`: { tipo, nome };
// `acabouEm`: quando o 1º saiu; `quemDa`: o nome (com o título) de quem confirma; `comTermo`: o cargo tem termo de posse.
function telaDoSubir({ sobe, cargo, lugar, acabouEm, quemDa, comTermo, hoje }) {
  const ela = ehEla(sobe.sexo, sobe.nome);
  const nome = regras.nomeComTitulo(sobe.nome, sobe.cargoMinisterial);
  const rotulo1 = regras.rotuloDoCargo(cargo, 1), rotulo2 = regras.rotuloDoCargo(cargo, 2);
  const rotulo1g = noGenero(rotulo1, ela), rotulo2g = noGenero(rotulo2, ela);
  const funcao = minuscula(cargo.nome);
  const lugarDe = lugar.tipo === "AREA" ? `da ${lugar.nome}` : `de ${lugar.nome}`;
  const quemConfirma = lugar.tipo === "CONGREGACAO" ? "o dirigente ou a Geral" : lugar.tipo === "AREA" ? "o pastor de área ou a Geral" : "a Geral";
  const t = trabalhoDoCargo(cargo.nome);
  return {
    titulo: `O 2º passa a 1º: ${funcao.replace(/ (da|de) área$/, "")} ${lugarDe}`,
    sub: `${acabouEm ? `o cargo do 1º acabou em ${dataDoAviso(acabouEm, hoje)} · ` : ""}quem confirma é ${quemConfirma}`,
    sobe: { mandatoId: sobe.mandatoId, nome, sub: `${sobe.admissao ? `membro desde ${sobe.admissao.slice(0, 4)} · ` : ""}${rotulo2g} desde ${dataDoAviso(sobe.inicio, hoje)}` },
    de: rotulo2, para: rotulo1, ate: sobe.fim,
    confirmo: `Confirmo que ${oA(ela)} ${nome} passa a ${rotulo1g} ${lugarDe} a partir de hoje, ${dataBr(hoje)}.`,
    termo: comTermo ? { titulo: `O termo de posse · ${rotulo1}`, assinaturas: [
      { quem: `${nome}, quem toma posse`, situacao: "a assinar", dono: true },
      { quem: `${quemDa}, quem deu a posse`, situacao: "assina agora", dono: false },
      { quem: "O Presidente", situacao: "em lote", dono: false },
      { quem: "O Secretário Geral", situacao: "em lote", dono: false }
    ] } : null,
    vai: [
      { icone: "chave", forte: `O acesso ${ela ? "dela" : "dele"} não muda:`, texto: ` o 1º e o 2º têm o mesmo perfil. ${maiuscula(ela ? "ela" : "ele")} ${t.faz}, sem parar.` },
      ...(comTermo ? [{ icone: "doc", forte: "", texto: `${maiuscula(ela ? "ela" : "ele")} recebe o termo de posse de ${rotulo1g}, para aceitar com a senha.` }] : []),
      { icone: "maleta", forte: "", texto: `O cargo de ${rotulo2} fica vago. O próximo passo é escolher quem.` }
    ],
    nota: `Confirmado, o painel troca o aviso: “${rotulo2} vago: escolher quem”.`,
    botao: "Confirmar"
  };
}

// ---------- os cargos vagos da área e da Geral (r36-area, r36-geral) ----------
const AREA_FALTA = { subir: "o 2º subir a 1º", novo2: "escolher o novo 2º", primeiro: "pôr o 1º", dirigente: "pôr o dirigente", pastor: "a Geral põe o pastor",
  geral: "a Geral põe outro", outro: "pôr outro (não tem 2º)" };
const GERAL_FALTA = { subir: "o 2º subir a 1º", novo2: "escolher o novo 2º", primeiro: "pôr o 1º", dirigente: "pôr o dirigente", pastor: "a Geral põe outro",
  geral: "a Geral põe outro", outro: "pôr outro" };
// #255: já há quem comece depois; o que falta é só até lá, se for preciso
const ATE_LA = "pôr alguém até lá";
// quem resolve, pela regra (shared/estrutura.concessoesQuePoem): a diretoria da congregação, o dirigente; o dirigente, o pastor de área; a
// diretoria da área, o pastor de área; e a Geral, todos (#216; o pastor de área e os cargos da Geral, só ela). A congregação sem dirigente: a diretoria, o pastor de área (a pergunta
// 14, decisão dele de 09/12/2026)
function quemResolve(caso, lugarTipo, semDirigente) {
  if (lugarTipo === "GLOBAL" || caso.tipo === "pastor") return "a Geral";
  if (lugarTipo === "AREA") return "o pastor de área ou a Geral";
  return caso.tipo === "dirigente" || semDirigente ? "o pastor de área ou a Geral" : "o dirigente ou a Geral";
}
const ehDaGeral = (caso, lugarTipo, temArea) => lugarTipo === "GLOBAL" || caso.tipo === "pastor" || (caso.tipo === "dirigente" && !temArea);

// O que tocar na linha faz: quem pode resolver vai direto (o 2º sobe, ou pôr no cargo); quem não pode abre a ficha do lugar.
function acaoDaLinha(l, caso, lugar, alvo) {
  if (l.podePreencher) return caso.tipo === "subir" ? { tela: "subir", mandatoId: caso.sobe.mandatoId } : { tela: "preencher", alvo };
  if (lugar.tipo === "CONGREGACAO") return { tela: "ficha", congregacaoId: lugar.id };
  if (lugar.tipo === "AREA") return { tela: "area", areaId: lugar.id };
  return null;
}

// `lugares`: [{ tipo, id, nome, numero, areaNome, temArea, diretoria (com o podePreencher), mandatos, cargos }] — as congregações, as áreas e a Geral do
// recorte de quem vê; `comCausa`: só a Geral. As linhas: a área, pela congregação (o número) e o cargo; a Geral, o mais novo primeiro.
function listaDeVagos({ lugares, comCausa, hoje, alvoDe }) {
  const linhas = [];
  for (const lug of lugares) {
    const porId = new Map((lug.cargos || []).map((c) => [c.cargoId, c]));
    const semDirigente = lug.tipo === "CONGREGACAO" && lug.diretoria.linhas.some((l) => l.vago && (porId.get(l.cargoId) || {}).nome === regras.CARGO_DIRIGENTE);
    for (const l of lug.diretoria.linhas) {
      if (!l.vago || !l.cobrado) continue;
      const cargo = porId.get(l.cargoId) || { nome: l.rotulo, posicoes: 1 };
      const caso = casoDoVago(l, lug.diretoria.linhas, lug.mandatos, cargo, lug.tipo, hoje);
      const alvo = alvoDe(l, lug, caso);
      const desdeDoLugar = l.vagoDesde || null;
      const linha = {
        chave: `${lug.tipo}:${lug.id ?? 0}:${l.cargoId}:${l.posicao}`, tipo: caso.tipo, lugarTipo: lug.tipo, lugarId: lug.id ?? null,
        congregacao: lug.tipo === "CONGREGACAO" ? `${lug.numero ?? "—"} · ${lug.nome}` : lug.nome,
        cargo: l.rotulo, desde: desdeDoLugar, oQueFalta: AREA_FALTA[caso.tipo], quemResolve: l.podePreencher ? "você" : quemResolve(caso, lug.tipo, semDirigente), voce: !!l.podePreencher,
        daGeral: ehDaGeral(caso, lug.tipo, lug.temArea), ordem: [numeroDe(lug) ?? Infinity, String(lug.nome || ""), cargo.ordem ?? 0, l.posicao],
        acao: acaoDaLinha(l, caso, lug, alvo), ...(l.proximo ? { depois: l.proximo.texto, oQueFalta: ATE_LA } : {})
      };
      if (comCausa) {
        // a Geral vê a fila desde o começo: o 2º que subiu deixa o caso no 1º que saiu ("Marcos Vieira · 1º tesoureiro · Disciplina · falta o novo 2º")
        const origem = caso.tipo === "novo2" && caso.subiu && caso.origem ? caso.origem : caso.saida;
        const m = origem ? origem.m : null;
        linha.quemSaiu = m ? regras.nomeComTitulo(m.nome, m.cargoMinisterial) : null;
        linha.causa = etiquetaDaCausa(causaDoFim(m));
        linha.cargoGeral = caso.tipo === "novo2" && caso.subiu && caso.origem ? minuscula(regras.rotuloDoCargo(cargo, 1)) : minuscula(l.rotulo);
        linha.onde = lug.tipo === "CONGREGACAO" ? `${lug.nome}${lug.areaNome ? ` · ${lug.areaNome}` : ""}` : lug.tipo === "AREA" ? lug.nome : "a Geral";
        linha.desdeGeral = origem ? origem.saiu : desdeDoLugar;
        linha.oQueFaltaGeral = caso.tipo === "novo2" && caso.subiu ? "falta o novo 2º" : l.proximo ? ATE_LA : GERAL_FALTA[caso.tipo];
      }
      linhas.push(linha);
    }
  }
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };
  if (comCausa) linhas.sort((a, b) => String(b.desdeGeral || "").localeCompare(String(a.desdeGeral || "")) || cmp(a.ordem, b.ordem));
  else linhas.sort((a, b) => (a.lugarTipo === "AREA" ? -1 : 0) - (b.lugarTipo === "AREA" ? -1 : 0) || cmp(a.ordem, b.ordem));
  const numeros = {
    vagos: linhas.length,
    semDirigente: linhas.filter((x) => x.tipo === "dirigente").length,
    esperandoSubir: linhas.filter((x) => x.tipo === "subir").length,
    // o que já tem quem começa depois não está mais para resolver (o número de vagos continua contando: hoje o cargo está vago)
    seus: linhas.filter((x) => x.voce && !x.depois).length,
    daGeral: linhas.filter((x) => x.daGeral && !x.depois).length
  };
  return { numeros, linhas: linhas.map(({ ordem, ...x }) => x) };
}

// ---------- quem saiu: o aviso na Minha vida (r36-saiu) ----------
// O cargo que acabou por causa há pouco (a disciplina e a licença por candidatura: quem sai da igreja não entra mais), para o aviso na Minha vida, por
// DIAS_DO_AVISO dias. `m`: { cargo, posicoes, posicao, escopoTipo, lugar, encerradoEm, motivo, modulos: [membros|financeiro|estrutura] }.
const DIAS_DO_AVISO = 30;
const NOME_DO_MODULO = { membros: "os Membros", financeiro: "o Financeiro", estrutura: "a Estrutura" };
function diasEntre(de, ate) {
  const [a1, m1, d1] = de.split("-").map(Number);
  const [a2, m2, d2] = ate.split("-").map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}
function cargoQueAcabou(m, hoje) {
  if (!m || !m.encerradoEm || !["DISCIPLINA", "CANDIDATURA"].includes(m.motivo)) return null;
  const dias = diasEntre(m.encerradoEm, hoje);
  if (dias < 0 || dias > DIAS_DO_AVISO) return null;
  const causa = CAUSAS[m.motivo];
  const rotulo = regras.rotuloDoCargo({ nome: m.cargo, posicoes: m.posicoes }, m.posicao);
  const lugarDe = m.escopoTipo === "AREA" ? `da ${m.lugar}` : `de ${m.lugar}`;
  const cargo = `${rotulo.replace(/ (da|de) área$/i, "")} ${lugarDe}`;
  const doCargo = (m.modulos || []).map(regras.moduloDaTela);
  const mods = ["membros", "financeiro", "estrutura"].filter((x) => doCargo.includes(x)).map((x) => NOME_DO_MODULO[x]);
  const juntos = mods.length <= 1 ? mods[0] : `${mods.slice(0, -1).join(", ")} e ${mods[mods.length - 1]}`;
  const menu = mods.length ? ` ${maiuscula(juntos)} ${lugarDe} ${mods.length === 1 ? "saiu" : "saíram"} do seu menu.` : "";
  return {
    aviso: { forte: `O seu cargo de ${minuscula(cargo)} acabou`, texto: ` em ${dataBr(m.encerradoEm)}, com ${causa.porque}.${menu}` },
    fatos: [["Cargo", cargo], ["Acabou em", dataBr(m.encerradoEm)], ["Por quê", causa.porque], ["Depois", causa.depois]]
  };
}

module.exports = { CAUSAS, causaDoFim, etiquetaDaCausa, noGenero, ehEla, textoDaSaida, casoDoVago, oQueFazer, telaDoSubir, listaDeVagos, cargoQueAcabou,
  DIAS_DO_AVISO, AREA_FALTA, GERAL_FALTA };
