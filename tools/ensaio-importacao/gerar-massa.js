// tools/ensaio-importacao/gerar-massa.js — a MASSA FICTÍCIA da importação do sistema pago, no tamanho da igreja inteira (missão C da FASE 10, 26/11/2026:
// o ensaio de 05/12, o "vai ou não vai" do Membros; docs/plano/ensaio-importacao-05-12.md).
//
// Só dados de mentira: os nomes saem de listas de nomes comuns combinadas por um número (nunca uma pessoa de verdade), o e-mail é do domínio reservado
// example.org, o celular é da faixa (91) 90000-xxxx, o CPF tem os dígitos certos sobre uma base inventada (97xxxxxxx), e a matrícula começa em 810001
// (fora das faixas da massa da homologação, 700000 a 799999). O mesmo número de semente dá sempre o mesmo arquivo.
//
// O formato é o da planilha do sistema pago (shared/importacaoMembros.js): CSV com ';', o cabeçalho
// MATRÍCULA;NOME;IGREJA;SEXO;NASCIMENTO;ESTADO CIVIL;E-MAIL;CELULAR;MÃE;PAI;CPF, a IGREJA como "IEADESPA - <nome>", o estado civil vazio como
// ".: NAO INFORMADO :.", linhas incompletas e a matrícula 0. Com os CASOS DIFÍCEIS plantados em quantidade conhecida (o "plantio"): a matrícula zerada,
// vazia, que não é número, repetida (de outra pessoa e da mesma pessoa); a congregação desconhecida, "GERAL" e vazia; sem nome; um ';' solto no nome; aspas
// (o ';' e as aspas dobradas dentro do campo); acentos e apóstrofo; datas ruins; CPF inválido, repetido e com pontos; o mesmo nome completo em duas
// linhas (desde a #124, 04/12/2026, a de matrícula maior fica de fora); o celular e o e-mail de outra linha (a família que divide o número: a de matrícula
// maior entra sem ele); sexo, estado civil, e-mail e celular estragados; e as linhas que batem com fichas que já existem no banco (a matrícula, o CPF, o
// nome completo, o celular e o e-mail), que o ensaio cria antes da prévia (no LocalDB) ou aponta para fichas da homologação (--colidir-com).
//
// Uso: node gerar-massa.js --linhas 6000 --semente 20261205 --congregacoes congregacoes.txt --saida massa.csv [--plantio plantio.json]
//        [--codificacao utf8|1252] [--colidir-com 700001,700002,...] [--maior-matricula-sistema 900060]
// --colidir-com (a homologação): as 5 matrículas de fichas que já existem lá. Nesse modo NÃO entram os casos "CPF em outra ficha", "nome em outra ficha",
// "celular em outra ficha" e "e-mail em outra ficha" (no LocalDB o ensaio cria essas fichas antes da prévia; na homologação ninguém as cria, e o gabarito
// erraria).
// --maior-matricula-sistema: a maior matrícula que já existe no banco; com ela, o gabarito diz também os avisos gerais e o primeiro número novo.
// congregacoes.txt: um nome por linha (os nomes do banco onde a massa vai entrar). Sem ele, usa 45 nomes "Congregação Ensaio NN".
"use strict";
const fs = require("fs");
const path = require("path");

const CABECALHO = "MATRÍCULA;NOME;IGREJA;SEXO;NASCIMENTO;ESTADO CIVIL;E-MAIL;CELULAR;MÃE;PAI;CPF";
const MATRICULA_INICIAL = 810001;
const HOJE = "2026-12-05";

const PRIMEIROS_F = ["Ana", "Maria", "Antônia", "Francisca", "Conceição", "Raimunda", "Josefa", "Luzia", "Sebastiana", "Rosângela", "Lúcia", "Cláudia",
  "Fernanda", "Juliana", "Patrícia", "Aline", "Débora", "Raquel", "Rebeca", "Sara", "Ester", "Míriam", "Noemi", "Rute", "Lídia", "Priscila", "Tânia",
  "Vitória", "Beatriz", "Letícia", "Íris", "Ângela", "Glória", "Inês", "Márcia", "Simone", "Edna", "Jéssica", "Késia", "Damares"];
const PRIMEIROS_M = ["José", "João", "Antônio", "Francisco", "Raimundo", "Sebastião", "Luís", "Paulo", "Pedro", "Carlos", "Marcos", "Lucas", "Mateus",
  "Tiago", "André", "Felipe", "Davi", "Daniel", "Samuel", "Elias", "Eliseu", "Josué", "Calebe", "Gideão", "Natanael", "Ezequiel", "Abraão", "Isaque",
  "Jônatas", "Ícaro", "Álvaro", "Otávio", "Rogério", "Márcio", "Cícero", "Valdir", "Wesley", "Jeferson", "Edvaldo", "Raí"];
const MEIOS_F = ["", "", "", "da Silva", "de Jesus", "dos Santos", "de Souza", "Conceição", "Aparecida", "Cristina", "Maria", "de Fátima", "Helena", "Lúcia"];
const MEIOS_M = ["", "", "", "da Silva", "de Jesus", "dos Santos", "de Souza", "Augusto", "Henrique", "Luiz", "Carlos", "José", "Roberto", "Batista"];
const COMBINACOES = 40 * 50 * 50 * 14;   // primeiros x sobrenome x sobrenome x meio
const SOBRENOMES = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Rodrigues", "Almeida", "Nascimento", "Lima", "Araújo", "Fernandes",
  "Carvalho", "Gomes", "Martins", "Rocha", "Ribeiro", "Alves", "Monteiro", "Mendes", "Barros", "Freitas", "Barbosa", "Pinto", "Moura", "Cavalcante",
  "Dias", "Castro", "Campos", "Cardoso", "Teixeira", "Gonçalves", "Brandão", "Assunção", "Magalhães", "Simões", "Guimarães", "Patrício", "Leão",
  "D'Ávila", "Sant'Ana", "Falcão", "Quaresma", "Furtado", "Sampaio", "Bezerra", "Tavares", "Batista", "Nogueira", "Coelho"];

// número pseudoaleatório com semente (mulberry32): o mesmo arquivo a cada execução
function sorteador(semente) {
  let a = semente >>> 0;
  const proximo = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { proximo, inteiro: (min, max) => min + Math.floor(proximo() * (max - min + 1)), um: (lista) => lista[Math.floor(proximo() * lista.length)] };
}

// CPF com os dígitos certos sobre uma base inventada (não é de ninguém conhecido; nunca um CPF de verdade copiado)
function cpfDe(base9) {
  const b = String(base9).padStart(9, "0");
  const dv = (s) => { let t = 0; for (let i = 0; i < s.length; i++) t += Number(s[i]) * (s.length + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(b);
  return b + d1 + dv(b + d1);
}
const comPontos = (cpf) => `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
const dataBr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
// campo com aspas no padrão do CSV (as aspas de dentro dobradas)
const entreAspas = (t) => `"${String(t).replace(/"/g, "\"\"")}"`;

// o nome da pessoa i: único por construção (o número i, embaralhado e em base mista, escolhe a combinação: 40 x 50 x 50 x 14, bem mais que 20 mil), para o "mesmo
// nome e nascimento" só acontecer onde foi plantado
function nomeDe(i, feminino) {
  const primeiros = feminino ? PRIMEIROS_F : PRIMEIROS_M;
  let k = (i * 7919) % COMBINACOES;   // 7919 é primo e não divide 1.400.000: embaralha sem repetir
  const p = primeiros[k % primeiros.length]; k = Math.floor(k / primeiros.length);
  const s1 = SOBRENOMES[k % SOBRENOMES.length]; k = Math.floor(k / SOBRENOMES.length);
  const s2 = SOBRENOMES[(k + 17) % SOBRENOMES.length]; k = Math.floor(k / SOBRENOMES.length);
  const m = (feminino ? MEIOS_F : MEIOS_M)[k % 14];
  return [p, m, s1, s2 === s1 ? "Filho" : s2].filter(Boolean).join(" ");
}

function lerCongregacoes(arquivo) {
  if (!arquivo) return Array.from({ length: 45 }, (_, i) => `Congregação Ensaio ${String(i + 1).padStart(2, "0")}`);
  return fs.readFileSync(arquivo, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

// As quantidades de cada caso difícil para um arquivo de `linhas` pessoas (proporcionais, com um mínimo). Cada linha leva no máximo UM caso que muda a
// classificação (problema, número novo, possível repetida), para o gabarito ser exato; os avisos de campo (data, sexo...) vêm em linhas sem outro caso.
function quantidades(linhas) {
  const p = (por1000, minimo) => Math.max(minimo, Math.round((linhas * por1000) / 1000));
  return {
    matriculaZero: p(4, 3), matriculaVazia: p(2.5, 2), matriculaInvalida: p(1.5, 2), repetidaOutraPessoa: p(4, 3), repetidaMesmaPessoa: p(1.5, 2),
    congregacaoDesconhecida: p(3, 2), congregacaoGeral: p(1.5, 2), congregacaoVazia: p(1.5, 2), semNome: p(1, 2), colunasAMais: p(1, 2),
    cpfRepetidoNoArquivo: p(2.5, 2), nomeRepetidoNoArquivo: p(2.5, 2), celularRepetidoNoArquivo: p(3, 2), emailRepetidoNoArquivo: p(2, 2), comAspas: p(5, 4), cpfInvalido: p(5, 3), nascimentoRuim: p(7, 5),
    sexoRuim: p(2, 2), estadoCivilRuim: p(2, 2), emailRuim: p(3, 2), celularRuim: p(3, 2), incompletas: p(35, 10),
    jaExisteMatricula: 5, jaExisteCpf: 5, jaExisteNome: 5, jaExisteCelular: 3, jaExisteEmail: 3
  };
}

function gerarMassa({ linhas = 6000, semente = 20261205, congregacoes, colidirCom = [], maiorMatriculaSistema = null, realista = false } = {}) {
  if (!Number.isInteger(linhas) || linhas < 200 || linhas > 20000) throw new Error("linhas: de 200 a 20.000 (o limite da importação)");
  const s = sorteador(semente);
  const congs = congregacoes && congregacoes.length ? congregacoes : lerCongregacoes(null);
  const qt = quantidades(linhas);
  if (colidirCom.length && colidirCom.length !== qt.jaExisteMatricula) {
    throw new Error(`--colidir-com: dê exatamente ${qt.jaExisteMatricula} matrículas de fichas que já existem (as que faltassem cairiam nas 900001 a 900005)`);
  }
  if (colidirCom.length) { qt.jaExisteCpf = 0; qt.jaExisteNome = 0; qt.jaExisteCelular = 0; qt.jaExisteEmail = 0; }
  // a congregação de cada pessoa: a primeira (a sede) com mais gente, o resto espalhado
  const congregacaoQualquer = () => (s.proximo() < 0.12 ? congs[0] : s.um(congs));

  // 1) as pessoas "boas": uma por linha, com a matrícula em sequência (com buracos pequenos, como no sistema pago)
  const pessoas = [];
  let mat = MATRICULA_INICIAL;
  for (let i = 0; i < linhas; i++) {
    mat += s.proximo() < 0.05 ? s.inteiro(2, 9) : 1;
    const feminino = s.proximo() < 0.58;
    const anoNasc = s.inteiro(1935, 2023);
    const nasc = `${anoNasc}-${String(s.inteiro(1, 12)).padStart(2, "0")}-${String(s.inteiro(1, 28)).padStart(2, "0")}`;
    const adulto = anoNasc <= 2006;
    pessoas.push({
      matricula: String(mat), nome: nomeDe(i, feminino), igreja: `IEADESPA - ${congregacaoQualquer()}`,
      sexo: feminino ? (s.proximo() < 0.1 ? "F" : "FEMININO") : (s.proximo() < 0.1 ? "M" : "MASCULINO"), nascimento: dataBr(nasc), nascIso: nasc,
      estadoCivil: adulto ? s.um(["CASADO(A)", "SOLTEIRO(A)", "CASADA", "CASADO", ".: NAO INFORMADO :.", "VIUVO(A)", "DIVORCIADO(A)", "UNIAO ESTAVEL"]) : ".: NAO INFORMADO :.",
      email: s.proximo() < 0.35 ? `pessoa${i + 1}.ensaio@example.org` : "",
      celular: s.proximo() < 0.6 ? `(91) 90000-${String((i % 9999) + 1).padStart(4, "0")}` : "",
      mae: s.proximo() < 0.7 ? nomeDe(i * 104729 + 7, true) : "", pai: s.proximo() < 0.45 ? nomeDe(i * 1299709 + 3, false) : "",
      cpf: s.proximo() < 0.4 ? (s.proximo() < 0.5 ? comPontos(cpfDe(970000000 + i)) : cpfDe(970000000 + i)) : "",
      caso: null
    });
  }
  const livres = () => {
    // escolhe uma linha ainda sem caso (sem repetir), longe do começo para o "fora da sequência" não pegar
    for (;;) { const k = s.inteiro(1, linhas - 1); if (!pessoas[k].caso) return k; }
  };
  const marcar = (caso, quantas, fazer) => { for (let n = 0; n < quantas; n++) { const k = livres(); pessoas[k].caso = caso; fazer(pessoas[k], k, n); } };
  const plantio = { semente, linhas, casos: {}, fichasNoBanco: [] };
  const conta = (caso, n) => { plantio.casos[caso] = (plantio.casos[caso] || 0) + n; };

  // 1b) (#79, decisão dele de 08/12/2026: o ensaio com 300 pessoas inventadas mas REALISTAS) a variedade de uma igreja de verdade, antes dos casos difíceis
  // (eles pegam só as linhas que sobram): as famílias que dividem o celular, a mesma pessoa com duas matrículas, os homônimos, o mesmo nome escrito sem
  // acento e os campos faltando. As pessoas já cadastradas no sistema estão no passo 5 (com o CPF e o celular delas, nesta massa).
  if (realista) plantio.realista = plantarRealista();
  function plantarRealista() {
    const R = { familias: [], mesmaPessoa: [], homonimos: [], mesmoNomeSemAcento: [], camposFaltando: [] };
    const usados = new Set(pessoas.map((p) => chave(p.nome)));
    const tomar = (caso) => { const k = livres(); pessoas[k].caso = caso; return k; };
    const quantas = (por1000, minimo) => Math.max(minimo, Math.round((linhas * por1000) / 1000));
    // um nome que ninguém do arquivo tem (sem acento e sem maiúscula), tentando com um nome do meio quando o simples já existe
    const nomeLivre = (partes) => {
      for (let t = 0; t < 40; t++) {
        const meio = t === 0 ? "" : s.um([...MEIOS_F, ...MEIOS_M].filter(Boolean));
        const nome = [partes[0], meio, ...partes.slice(1)].filter(Boolean).join(" ");
        if (!usados.has(chave(nome))) { usados.add(chave(nome)); return nome; }
      }
      throw new Error("massa realista: não achei um nome livre (troque a semente)");
    };
    const nascimento = (de, ate) => { const iso = `${s.inteiro(de, ate)}-${String(s.inteiro(1, 12)).padStart(2, "0")}-${String(s.inteiro(1, 28)).padStart(2, "0")}`; return { iso, br: dataBr(iso) }; };
    const pessoa = (k, campos) => { const p = pessoas[k]; Object.assign(p, campos); if (campos.nasc) { p.nascIso = campos.nasc.iso; p.nascimento = campos.nasc.br; delete p.nasc; } return p; };

    // as famílias: a mãe, o pai e de 0 a 3 filhos, da mesma congregação, com o mesmo celular (escrito de jeitos diferentes) e o sobrenome do pai no fim.
    // Fica com o celular a de menor matrícula; as outras entram sem ele, com o aviso (#124: o celular não repete entre as fichas)
    const nFamilias = quantas(27, 6);
    for (let f = 0; f < nFamilias; f++) {
      const tam = 2 + (f % 4);
      const ks = Array.from({ length: tam }, () => tomar("FAMILIA"));
      const sMae = s.um(SOBRENOMES), sPai = s.um(SOBRENOMES.filter((x) => x !== sMae));
      const igreja = pessoas[ks[0]].igreja;
      const digitos = `9190003${String(f + 1).padStart(4, "0")}`;
      const jeitos = [`(91) 90003-${digitos.slice(7)}`, digitos, `(91)90003-${digitos.slice(7)}`, `91 90003 ${digitos.slice(7)}`];
      const primeiros = new Set();
      const primeiro = (lista) => { let x; do { x = s.um(lista); } while (primeiros.has(x)); primeiros.add(x); return x; };
      const mae = nomeLivre([primeiro(PRIMEIROS_F), sMae, sPai]);
      const pai = nomeLivre([primeiro(PRIMEIROS_M), s.um(SOBRENOMES.filter((x) => x !== sPai)), sPai]);
      pessoa(ks[0], { nome: mae, sexo: "FEMININO", nasc: nascimento(1960, 1988), estadoCivil: "CASADO(A)", igreja, celular: jeitos[0] });
      pessoa(ks[1], { nome: pai, sexo: "MASCULINO", nasc: nascimento(1958, 1985), estadoCivil: "CASADO(A)", igreja, celular: jeitos[1] });
      for (let i = 2; i < tam; i++) {
        const fem = s.proximo() < 0.5;
        const nasc = nascimento(1994, 2018);
        pessoa(ks[i], { nome: nomeLivre([primeiro(fem ? PRIMEIROS_F : PRIMEIROS_M), sMae, sPai]), sexo: fem ? "FEMININO" : "MASCULINO", nasc, igreja,
          estadoCivil: Number(nasc.iso.slice(0, 4)) <= 2006 ? "SOLTEIRO(A)" : ".: NAO INFORMADO :.", mae, pai, celular: jeitos[i % jeitos.length] });
      }
      R.familias.push({ matriculas: ks.map((k) => pessoas[k].matricula), filhos: ks.slice(2).map((k) => pessoas[k].matricula), mae, celular: digitos });
      conta("FAMILIA_SEM_CELULAR", tam - 1);
    }

    // a mesma pessoa com DUAS matrículas (a transferência que o sistema pago cadastrou de novo): o nome escrito de outro jeito, a mesma data de nascimento,
    // outra congregação, sem o celular e o e-mail. Com o mesmo CPF (a primeira dupla), a segunda vira possível repetida; sem o CPF, as duas entram como
    // pessoas diferentes, sem aviso (a regra de hoje: mesmaPessoaSemAviso no gabarito)
    const nMesma = quantas(13, 4);
    for (let d = 0; d < nMesma; d++) {
      const a = tomar("MESMA_PESSOA_DUAS_MATRICULAS"), b = tomar("MESMA_PESSOA_DUAS_MATRICULAS");
      const A = pessoas[a], t = A.nome.split(" ");
      const variante = t.length >= 4 ? [t[0], ...t.slice(2)].join(" ") : abreviado(A.nome);
      if (usados.has(chave(variante)) || chave(variante) === chave(A.nome)) throw new Error("massa realista: a variante do nome já existe (troque a semente)");
      usados.add(chave(variante));
      const outraIgreja = `IEADESPA - ${s.um(congs.filter((c) => `IEADESPA - ${c}` !== A.igreja))}`;
      const comCpf = d === 0;
      if (comCpf && !A.cpf) A.cpf = cpfDe(986000000 + a);
      if (!comCpf) A.cpf = "";
      pessoa(b, { nome: variante, sexo: A.sexo, nascimento: A.nascimento, nascIso: A.nascIso, mae: A.mae, pai: A.pai, igreja: outraIgreja,
        cpf: comCpf ? A.cpf.replace(/\D/g, "") : "", celular: "", email: "" });
      R.mesmaPessoa.push({ matriculas: [A.matricula, pessoas[b].matricula], comCpf });
      conta(comCpf ? "MESMA_PESSOA_COM_CPF" : "MESMA_PESSOA_SEM_CPF", 1);
    }

    // os homônimos: pessoas DIFERENTES com o mesmo primeiro e o mesmo último nome, outra data de nascimento: entram as duas
    const nHomonimos = quantas(10, 3);
    for (let h = 0; h < nHomonimos; h++) {
      const a = tomar("HOMONIMO"), b = tomar("HOMONIMO");
      const A = pessoas[a], t = A.nome.split(" ");
      let nasc; do { nasc = nascimento(1940, 2015); } while (nasc.br === A.nascimento);
      pessoa(b, { nome: nomeLivre([t[0], s.um(SOBRENOMES.filter((x) => !t.includes(x))), t[t.length - 1]]), sexo: A.sexo, nasc });
      R.homonimos.push([A.matricula, pessoas[b].matricula]);
    }

    // o mesmo nome escrito sem acento e em maiúsculas (o sistema antigo), de outra pessoa: o nome completo não repete (#124), a de matrícula maior fica de fora
    const nAcento = quantas(7, 2);
    for (let h = 0; h < nAcento; h++) {
      const a = tomar("DONA_DO_NOME"), b = tomar("DONA_DO_NOME");
      const A = pessoa(a, { nome: nomeLivre([s.um(["Antônia", "Conceição", "Lúcia", "Ângela", "Márcia"]), s.um(["Araújo", "Gonçalves", "Simões", "Assunção", "Magalhães"]),
        s.um(SOBRENOMES)]), sexo: "FEMININO" });
      let nasc; do { nasc = nascimento(1945, 2010); } while (nasc.br === A.nascimento);
      pessoa(b, { nome: semAcento(A.nome).toUpperCase(), sexo: "FEMININO", nasc, cpf: "", celular: "", email: "" });
      A.cpf = "";
      const maior = Number(A.matricula) > Number(pessoas[b].matricula) ? A : pessoas[b];
      maior.caso = "NOME_REPETIDO_NO_ARQUIVO";
      R.mesmoNomeSemAcento.push([A.matricula, pessoas[b].matricula]);
      conta("NOME_REPETIDO_NO_ARQUIVO", 1);
    }

    // os campos faltando: sem o nascimento ou sem o sexo, e sem nada do que é opcional (entram assim mesmo)
    const nFaltando = quantas(17, 4);
    for (let i = 0; i < nFaltando; i++) {
      const k = tomar("CAMPOS_FALTANDO");
      pessoa(k, { estadoCivil: ".: NAO INFORMADO :.", email: "", celular: "", mae: "", pai: "", cpf: "", ...(i % 2 === 0 ? { nascimento: "", nascIso: null } : { sexo: "" }) });
      R.camposFaltando.push(pessoas[k].matricula);
    }
    return R;
  }

  // 2) a matrícula: zerada, vazia, que não é número, repetida (de outra pessoa e da mesma pessoa)
  marcar("MATRICULA_ZERO", qt.matriculaZero, (p) => { p.matricula = s.proximo() < 0.5 ? "0" : "000"; }); conta("MATRICULA_ZERO", qt.matriculaZero);
  marcar("SEM_MATRICULA", qt.matriculaVazia, (p) => { p.matricula = ""; }); conta("SEM_MATRICULA", qt.matriculaVazia);
  marcar("MATRICULA_INVALIDA", qt.matriculaInvalida, (p, k, n) => { p.matricula = ["12A", "8100-1", "N/D", "81O0O2"][n % 4]; }); conta("MATRICULA_INVALIDA", qt.matriculaInvalida);
  marcar("MATRICULA_REPETIDA_NO_ARQUIVO", qt.repetidaOutraPessoa, (p) => {
    // a segunda linha com a matrícula de uma linha "boa" anterior (pessoa diferente): entra com a próxima do sistema
    let k; do { k = s.inteiro(0, linhas - 1); } while (pessoas[k].caso || !/^\d+$/.test(pessoas[k].matricula));
    pessoas[k].caso = "DONA_DA_MATRICULA"; p.matricula = pessoas[k].matricula;
  });
  conta("MATRICULA_REPETIDA_NO_ARQUIVO", qt.repetidaOutraPessoa);
  marcar("MESMA_PESSOA_NO_ARQUIVO", qt.repetidaMesmaPessoa, (p) => {
    // a mesma matrícula E a mesma pessoa, com o nome escrito de outro jeito (o sobrenome do meio abreviado: o nome IGUAL fica de fora desde a #124): entra
    // com a próxima do sistema e a possível repetida
    let k; do { k = s.inteiro(0, linhas - 1); } while (pessoas[k].caso || !/^\d+$/.test(pessoas[k].matricula));
    pessoas[k].caso = "DONA_DA_MATRICULA"; p.matricula = pessoas[k].matricula; p.nome = abreviado(pessoas[k].nome); p.nascimento = pessoas[k].nascimento;
    p.nascIso = pessoas[k].nascIso; p.cpf = ""; pessoas[k].cpf = "";
  });
  conta("MESMA_PESSOA_NO_ARQUIVO", qt.repetidaMesmaPessoa);

  // 3) a congregação: desconhecida, GERAL e vazia (as três ficam de fora); sem nome; um ';' solto no nome (colunas a mais)
  marcar("CONGREGACAO_NAO_ENCONTRADA", qt.congregacaoDesconhecida, (p, k, n) => { p.igreja = `IEADESPA - Congregação Que Não Existe ${n + 1}`; });
  conta("CONGREGACAO_NAO_ENCONTRADA", qt.congregacaoDesconhecida);
  marcar("SEM_CONGREGACAO", qt.congregacaoGeral, (p) => { p.igreja = "IEADESPA - GERAL"; }); conta("SEM_CONGREGACAO", qt.congregacaoGeral);
  marcar("SEM_CONGREGACAO", qt.congregacaoVazia, (p) => { p.igreja = ""; }); conta("SEM_CONGREGACAO", qt.congregacaoVazia);
  marcar("SEM_NOME", qt.semNome, (p) => { p.nome = ""; }); conta("SEM_NOME", qt.semNome);
  // (a célula a mais só conta se tiver texto: o CPF, que passa a ser a 12ª coluna, vem sempre preenchido nestas)
  marcar("COLUNAS_A_MAIS", qt.colunasAMais, (p, k) => { p.nomeCru = `${p.nome.split(" ")[0]}; ${p.nome.split(" ").slice(1).join(" ")}`; p.cpf = p.cpf || cpfDe(985000000 + k); }); conta("COLUNAS_A_MAIS", qt.colunasAMais);

  // 4) as repetidas dentro do arquivo: o mesmo CPF (possível repetida); o mesmo nome completo (fica de fora); o celular e o e-mail (entra sem eles)
  marcar("CPF_REPETIDO_NO_ARQUIVO", qt.cpfRepetidoNoArquivo, (p) => {
    let k; do { k = s.inteiro(0, linhas - 1); } while (pessoas[k].caso);
    pessoas[k].caso = "DONA_DO_CPF"; if (!pessoas[k].cpf) pessoas[k].cpf = cpfDe(980000000 + k); p.cpf = pessoas[k].cpf.replace(/\D/g, "");
  });
  conta("CPF_REPETIDO_NO_ARQUIVO", qt.cpfRepetidoNoArquivo);
  marcar("NOME_REPETIDO_NO_ARQUIVO", qt.nomeRepetidoNoArquivo, (p) => {
    // o mesmo nome completo, em maiúsculas e com dois espaços (a comparação ignora), em outra matrícula: a de matrícula MAIOR fica de fora (#124). O caso fica
    // na linha que sai, para o gabarito saber quem é
    let k; do { k = s.inteiro(0, linhas - 1); } while (pessoas[k].caso);
    p.nome = pessoas[k].nome.toUpperCase().replace(" ", "  "); p.nascimento = pessoas[k].nascimento; p.nascIso = pessoas[k].nascIso;
    p.cpf = ""; pessoas[k].cpf = "";
    if (Number(p.matricula) < Number(pessoas[k].matricula)) { p.caso = "DONA_DO_NOME"; pessoas[k].caso = "NOME_REPETIDO_NO_ARQUIVO"; } else pessoas[k].caso = "DONA_DO_NOME";
  });
  conta("NOME_REPETIDO_NO_ARQUIVO", qt.nomeRepetidoNoArquivo);
  // a família que divide o celular e o e-mail (#124): a linha de matrícula maior entra SEM ele, com o aviso. O celular copiado vem só com os dígitos e o
  // e-mail em maiúsculas (a comparação ignora); quem não tinha ganha um da faixa de mentira
  marcar("CELULAR_REPETIDO_NO_ARQUIVO", qt.celularRepetidoNoArquivo, (p, k, n) => {
    let d; do { d = s.inteiro(0, linhas - 1); } while (pessoas[d].caso);
    pessoas[d].caso = "DONO_DO_CELULAR";
    if (!pessoas[d].celular) pessoas[d].celular = `(91) 90002-${String(n + 1).padStart(4, "0")}`;
    p.celular = pessoas[d].celular.replace(/\D/g, "");
  });
  conta("CELULAR_REPETIDO_NO_ARQUIVO", qt.celularRepetidoNoArquivo);
  marcar("EMAIL_REPETIDO_NO_ARQUIVO", qt.emailRepetidoNoArquivo, (p, k, n) => {
    let d; do { d = s.inteiro(0, linhas - 1); } while (pessoas[d].caso);
    pessoas[d].caso = "DONO_DO_EMAIL";
    if (!pessoas[d].email) pessoas[d].email = `familia${n + 1}.ensaio@example.org`;
    p.email = pessoas[d].email.toUpperCase();
  });
  conta("EMAIL_REPETIDO_NO_ARQUIVO", qt.emailRepetidoNoArquivo);

  // 5) as que batem com fichas do banco: a matrícula e o nome completo (ficam de fora), o CPF (possível repetida), o celular e o e-mail (entra sem eles). No
  // LocalDB, o ensaio cria essas fichas
  // antes da prévia (plantio.fichasNoBanco); na homologação, --colidir-com dá matrículas de fichas que já existem lá (sem gravar nada antes).
  marcar("MATRICULA_JA_EXISTE", qt.jaExisteMatricula, (p, k, n) => {
    if (colidirCom[n]) { p.matricula = String(colidirCom[n]); return; }
    p.matricula = String(900001 + n);
    plantio.fichasNoBanco.push({ membroId: 900001 + n, nome: `Ficha Antiga Ensaio ${n + 1}` });
  });
  conta("MATRICULA_JA_EXISTE", qt.jaExisteMatricula);
  marcar("CPF_EM_OUTRA_FICHA", qt.jaExisteCpf, (p, k, n) => {
    p.cpf = cpfDe(990000000 + n);
    plantio.fichasNoBanco.push({ membroId: 900101 + n, nome: `Ficha do CPF Ensaio ${n + 1}`, cpf: p.cpf });
  });
  conta("CPF_EM_OUTRA_FICHA", qt.jaExisteCpf);
  marcar("NOME_EM_OUTRA_FICHA", qt.jaExisteNome, (p, k, n) => {
    p.cpf = "";
    // na massa realista, a ficha que já existe é a mesma pessoa, com o CPF e o celular dela (a linha fica de fora pelo nome antes de olhar o resto)
    plantio.fichasNoBanco.push({ membroId: 900201 + n, nome: p.nome, dataNascimento: p.nascIso,
      ...(realista ? { cpf: cpfDe(991000000 + n), telefone: `9190004${String(n + 1).padStart(4, "0")}`, email: `cadastrada${n + 1}.ensaio@example.org` } : {}) });
  });
  conta("NOME_EM_OUTRA_FICHA", qt.jaExisteNome);
  marcar("CELULAR_EM_OUTRA_FICHA", qt.jaExisteCelular, (p, k, n) => {
    p.celular = `(91) 90001-${String(n + 1).padStart(4, "0")}`;
    plantio.fichasNoBanco.push({ membroId: 900301 + n, nome: `Ficha do Celular Ensaio ${n + 1}`, telefone: p.celular.replace(/\D/g, "") });
  });
  conta("CELULAR_EM_OUTRA_FICHA", qt.jaExisteCelular);
  marcar("EMAIL_EM_OUTRA_FICHA", qt.jaExisteEmail, (p, k, n) => {
    p.email = `FICHA${n + 1}.ENSAIO@EXAMPLE.ORG`;
    plantio.fichasNoBanco.push({ membroId: 900401 + n, nome: `Ficha do E-mail Ensaio ${n + 1}`, email: `ficha${n + 1}.ensaio@example.org` });
  });
  conta("EMAIL_EM_OUTRA_FICHA", qt.jaExisteEmail);

  // 6) os avisos de campo (a linha entra sem o campo errado), cada um numa linha sem outro caso
  marcar("CPF_INVALIDO", qt.cpfInvalido, (p, k, n) => { p.cpf = ["12345678900", "111.111.111-11", "123", "98765432101"][n % 4]; }); conta("CPF_INVALIDO", qt.cpfInvalido);
  marcar("NASCIMENTO_INVALIDO", qt.nascimentoRuim, (p, k, n) => { p.nascimento = ["31/02/1990", "00/00/0000", "15/13/1980", "10/10/2099", "29/02/2023", "1/1/1899"][n % 6]; });
  conta("NASCIMENTO_INVALIDO", qt.nascimentoRuim);
  marcar("SEXO_DESCONHECIDO", qt.sexoRuim, (p) => { p.sexo = "X"; }); conta("SEXO_DESCONHECIDO", qt.sexoRuim);
  marcar("ESTADO_CIVIL_DESCONHECIDO", qt.estadoCivilRuim, (p) => { p.estadoCivil = "NOIVO(A)"; }); conta("ESTADO_CIVIL_DESCONHECIDO", qt.estadoCivilRuim);
  marcar("EMAIL_INVALIDO", qt.emailRuim, (p, k, n) => { p.email = ["x@", "sem-arroba.example.org", "dois@@example.org"][n % 3]; }); conta("EMAIL_INVALIDO", qt.emailRuim);
  marcar("CELULAR_INVALIDO", qt.celularRuim, (p, k, n) => { p.celular = ["123", "(91) 9000", "0000000000000000"][n % 3]; }); conta("CELULAR_INVALIDO", qt.celularRuim);

  // 7) as aspas (o ';' e as aspas dobradas dentro do campo, sem quebra de linha: a quebra dentro de aspas recusa o arquivo) e as linhas incompletas
  marcar("COM_ASPAS", qt.comAspas, (p, k, n) => {
    const partes = p.nome.split(" ");
    p.nomeCru = n % 2 === 0 ? entreAspas(`${partes[0]} "${partes[1] || "Neto"}" ${partes.slice(2).join(" ")}`.replace(/\s+/g, " ").trim())
      : entreAspas(p.nome);
    p.igrejaCru = entreAspas(p.igreja);
    if (n % 3 === 0) p.maeCru = entreAspas(`${p.mae || "Maria das Dores"}; viúva`);
  });
  conta("COM_ASPAS", qt.comAspas);
  marcar("INCOMPLETA", qt.incompletas, (p) => { p.incompleta = s.inteiro(3, 5); }); conta("INCOMPLETA", qt.incompletas);

  // o texto: CRLF (o Excel do Windows), com a marca BOM do UTF-8 no começo
  const linhasTexto = [CABECALHO];
  for (const p of pessoas) {
    const celulas = [p.matricula, p.nomeCru != null ? p.nomeCru : p.nome, p.igrejaCru != null ? p.igrejaCru : p.igreja, p.sexo, p.nascimento, p.estadoCivil,
      p.email, p.celular, p.maeCru != null ? p.maeCru : p.mae, p.pai, p.cpf];
    linhasTexto.push((p.incompleta ? celulas.slice(0, p.incompleta) : celulas).join(";"));
  }
  const texto = "﻿" + linhasTexto.join("\r\n") + "\r\n";
  // o gabarito: o que a prévia tem de dizer (as que ficam de fora por problema; as que entram com a próxima matrícula; as possíveis repetidas)
  const c = plantio.casos;
  plantio.gabarito = {
    total: linhas,
    problemas: c.CONGREGACAO_NAO_ENCONTRADA + c.SEM_CONGREGACAO + c.SEM_NOME + c.COLUNAS_A_MAIS + c.MATRICULA_JA_EXISTE + c.NOME_REPETIDO_NO_ARQUIVO + c.NOME_EM_OUTRA_FICHA,
    numeroNovo: c.MATRICULA_ZERO + c.SEM_MATRICULA + c.MATRICULA_INVALIDA + c.MATRICULA_REPETIDA_NO_ARQUIVO + c.MESMA_PESSOA_NO_ARQUIVO,
    possivelRepetidaNoMinimo: c.MESMA_PESSOA_NO_ARQUIVO + c.CPF_REPETIDO_NO_ARQUIVO + c.CPF_EM_OUTRA_FICHA,
    // #124: as de fora pelo nome completo; as que entram sem o celular ou o e-mail (uma por par da família, e as de fichas do banco)
    nomeRepetido: c.NOME_REPETIDO_NO_ARQUIVO + c.NOME_EM_OUTRA_FICHA,
    contatoRepetido: c.CELULAR_REPETIDO_NO_ARQUIVO + c.EMAIL_REPETIDO_NO_ARQUIVO + c.CELULAR_EM_OUTRA_FICHA + c.EMAIL_EM_OUTRA_FICHA + (c.FAMILIA_SEM_CELULAR || 0),
    // (a massa realista) as duplas da mesma pessoa com duas matrículas e sem CPF: entram as duas, sem aviso (a regra de hoje)
    mesmaPessoaSemAviso: c.MESMA_PESSOA_SEM_CPF || 0
  };
  plantio.gabarito.possivelRepetidaNoMinimo += c.MESMA_PESSOA_COM_CPF || 0;
  plantio.gabarito.entram = linhas - plantio.gabarito.problemas;
  const fora = new Set(["CONGREGACAO_NAO_ENCONTRADA", "SEM_CONGREGACAO", "SEM_NOME", "COLUNAS_A_MAIS", "MATRICULA_JA_EXISTE", "NOME_REPETIDO_NO_ARQUIVO", "NOME_EM_OUTRA_FICHA"]);
  plantio.gabarito.maiorMatriculaDoArquivo = Math.max(0, ...pessoas.filter((p) => !fora.has(p.caso) && /^\d+$/.test(p.matricula)).map((p) => Number(p.matricula)));
  if (maiorMatriculaSistema != null) Object.assign(plantio.gabarito, avisosDaPrevia(plantio.gabarito, maiorMatriculaSistema));
  return { texto, plantio };
}

// #340: a mesma massa com as colunas do arrolamento e do endereço (dados de mentira). Vão na FRENTE de cada linha, para as linhas incompletas e as de coluna a
// mais continuarem como estavam. De cada 20 pessoas: 14 em comunhão, 2 sem comunhão, 2 congregadas, 1 em comunhão sem a data (entra a completar) e 1 sem nada;
// de cada 10, 7 com o endereço (60 bairros), 1 com o CEP estragado, 1 com o bairro sem a cidade e 1 sem endereço.
function comSituacao(texto) {
  const linhas = String(texto).replace(/^\uFEFF/, "").split("\r\n");
  const formas = ["BATISMO", "CARTA", "RECONCILIAÇÃO", "ACLAMAÇÃO"];
  const endereco = (i) => {
    const bairro = `Bairro Ensaio ${String((i % 60) + 1).padStart(2, "0")}`;
    if (i % 10 === 9) return ";;;;;;";
    if (i % 10 === 8) return `Rua Exemplo ${i % 300};${i % 900};;${bairro};;;`;
    return `Rua Exemplo ${i % 300};${i % 900};${i % 3 ? "" : "Casa 2"};${bairro};Cidade Exemplo;PA;${i % 10 === 7 ? "123" : `68${String(515000 + (i % 900)).padStart(6, "0")}`}`;
  };
  return "\uFEFF" + linhas.map((l, i) => {
    if (!l) return l;
    if (i === 0) return `SITUAÇÃO;DATA DE ENTRADA;FORMA DE ENTRADA;DATA DE BATISMO;RUA;NÚMERO;COMPLEMENTO;BAIRRO;CIDADE;UF;CEP;${l}`;
    const k = i % 20, data = `${String((i % 28) + 1).padStart(2, "0")}/${String((i % 12) + 1).padStart(2, "0")}/${2012 + (i % 14)}`;
    const s = k === 19 ? ";;;" : k === 18 ? "EM COMUNHÃO;;BATISMO;" : k >= 16 ? "CONGREGADO;;;"
      : `${k >= 14 ? "SEM COMUNHÃO" : "EM COMUNHÃO"};${data};${formas[i % 4]};${i % 4 === 0 ? data : ""}`;
    return `${s};${endereco(i)};${l}`;
  }).join("\r\n");
}

// A chave do nome, como a regra compara (sem acento, sem maiúscula, os espaços juntos), e o nome sem acento (o sistema antigo)
const semAcento = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const chave = (t) => semAcento(t).toLowerCase().replace(/\s+/g, " ").trim();

// O nome da mesma pessoa escrito de outro jeito: o sobrenome do meio abreviado ("Ana da Silva Costa Lima" -> "Ana da Silva C. Lima"). O primeiro e o último
// nomes ficam (a regra da possível repetida os compara); o nome completo muda (o igual fica de fora desde a #124).
function abreviado(nome) {
  const t = nome.split(" ");
  if (t.length >= 3) t[t.length - 2] = `${t[t.length - 2][0]}.`;
  return t.join(" ");
}

// O que a prévia diz além das contagens, pela maior matrícula que já existe no banco: os códigos dos avisos gerais (a massa sempre tem congregação
// desconhecida e linhas sem congregação; a maior do sistema mais de 1.000 acima da maior do arquivo dá MATRICULA_DO_SISTEMA_ACIMA) e o primeiro número novo.
// O 1.000 é o salto da regra (SALTO_MATRICULA), escrito aqui de novo de propósito: o gabarito não lê a regra que confere.
function avisosDaPrevia(gabarito, maiorMatriculaSistema) {
  const codigos = ["CONGREGACOES_NAO_ENCONTRADAS", "SEM_CONGREGACAO"];
  if (gabarito.nomeRepetido) codigos.push("NOME_REPETIDO");        // #124: o nome completo repetido fica de fora
  if (gabarito.contatoRepetido) codigos.push("CONTATO_REPETIDO");  // #124: o celular ou o e-mail repetido não entra
  if (maiorMatriculaSistema - gabarito.maiorMatriculaDoArquivo > 1000) codigos.push("MATRICULA_DO_SISTEMA_ACIMA");
  return { avisosGerais: codigos.sort(), primeiraMatriculaNova: Math.max(gabarito.maiorMatriculaDoArquivo, maiorMatriculaSistema) + 1 };
}

function argumentos(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) { a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "1"; }
  return a;
}

if (require.main === module) {
  const a = argumentos(process.argv.slice(2));
  const { texto, plantio } = gerarMassa({
    linhas: Number(a.linhas || 6000), semente: Number(a.semente || 20261205), congregacoes: lerCongregacoes(a.congregacoes),
    colidirCom: a["colidir-com"] ? String(a["colidir-com"]).split(",").map((v) => Number(v.trim())).filter(Number.isInteger) : [],
    maiorMatriculaSistema: a["maior-matricula-sistema"] ? Number(a["maior-matricula-sistema"]) : null, realista: a.realista === "1"
  });
  const saida = a.saida || "massa-ensaio.csv";
  // Windows-1252 (o padrão do Excel no Windows): os acentos do português cabem no latin1; a tela lê os dois (front/src/membros/importar/importar.ts)
  if (a.codificacao === "1252") fs.writeFileSync(saida, Buffer.from(texto.replace(/^﻿/, ""), "latin1"));
  else fs.writeFileSync(saida, texto, "utf8");
  if (a.plantio) fs.writeFileSync(a.plantio, JSON.stringify(plantio, null, 2));
  console.log(`massa: ${path.resolve(saida)} (${plantio.linhas} pessoas, ${Buffer.byteLength(texto, "utf8").toLocaleString("pt-BR")} bytes)`);
  console.log(`gabarito: ${JSON.stringify(plantio.gabarito)}`);
}

module.exports = { comSituacao, gerarMassa, avisosDaPrevia, cpfDe, CABECALHO, MATRICULA_INICIAL, HOJE, quantidades };
