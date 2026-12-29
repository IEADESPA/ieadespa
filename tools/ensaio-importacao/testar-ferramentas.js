// tools/ensaio-importacao/testar-ferramentas.js — os testes das ferramentas do ensaio, sem banco e sem rede (01/12/2026). Gera a massa e passa pelas MESMAS
// regras da prévia (api/shared/importacaoMembros.js), com as fichas do banco simuladas, e confere que o gabarito do plantio é o que a prévia diz:
// - na homologação (--colidir-com): só as 5 matrículas de fichas que já existem lá batem com o banco; os casos "CPF em outra ficha", "nome em outra ficha",
//   "celular em outra ficha" e "e-mail em outra ficha" não entram (lá ninguém cria essas fichas antes), e o gabarito diz o primeiro número novo (a maior
//   matrícula da homologação + 1);
// - no LocalDB: o ensaio cria as fichas do plantio antes da prévia, e os 21 casos que batem com o banco entram no gabarito;
// - desde a #124 (04/12/2026): o nome completo repetido fica de fora e o celular e o e-mail repetidos não entram (as contas nomeRepetido e contatoRepetido);
// - a massa em Windows-1252 é lida como a tela lê (cai no Windows-1252) e dá a mesma prévia, com os acentos inteiros.
// Só dados de mentira. Como rodar (da raiz do repositório):  node tools/ensaio-importacao/testar-ferramentas.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const regras = require(path.resolve(__dirname, "..", "..", "api", "shared", "importacaoMembros.js"));
const dadosUnicos = require(path.resolve(__dirname, "..", "..", "api", "shared", "dadosUnicos.js"));
const { gerarMassa } = require("./gerar-massa");
const { lerTexto } = require("./conferir-planilha");

let falhas = 0;
const ok = (cond, d, detalhe) => {
  if (!cond) { falhas++; console.log("  FALHA", d, detalhe === undefined ? "" : `→ ${JSON.stringify(detalhe)}`); } else console.log("  ok   ", d);
};
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CONGS = Array.from({ length: 49 }, (_, i) => `Congregação Teste ${String(i + 1).padStart(2, "0")} (Fictícia)`);
const HOJE = "2026-12-05";
// a homologação de 01/12/2026: as matrículas 700101 a 700105 existem (a massa grande vai de 700000 a 799999) e a maior do sistema é a 900060 (as contas de teste)
const COLIDIR = [700101, 700102, 700103, 700104, 700105];
const MAIOR_HOMOLOGACAO = 900060;

// a prévia sem banco: as mesmas regras da rota, com as fichas que "já existem" passadas à mão
function previaSemBanco(texto, { fichasPorMatricula = new Map(), fichasPorCpf = new Map(), fichasPorNome = new Map(), fichasPorEmail = new Map(),
  fichasPorTelefone = new Map(), maiorMatriculaSistema }) {
  const congs = CONGS.map((nome, i) => ({ congregacaoId: i + 1, nome, ativa: true }));
  const prep = regras.prepararArquivo(texto, { congregacoes: regras.mapaDeCongregacoes(congs), hojeISO: HOJE });
  if (prep.erro) throw new Error(prep.erro);
  regras.classificar(prep.linhas, { fichasPorMatricula, fichasPorCpf, fichasPorNome, fichasPorEmail, fichasPorTelefone });
  return regras.resumir(prep, { maiorMatriculaSistema });
}
const codigos = (resumo) => (resumo.avisosGerais || []).map((a) => a.codigo).sort();

function conferirGabarito(nome, resumo, g) {
  ok(resumo.total === g.total, `${nome}: o total (${g.total})`, resumo.total);
  ok(resumo.problemas === g.problemas, `${nome}: as de fora (${g.problemas})`, resumo.problemas);
  ok(resumo.novas === g.entram, `${nome}: as que entram (${g.entram})`, resumo.novas);
  ok(resumo.numeroNovo === g.numeroNovo, `${nome}: com a próxima matrícula (${g.numeroNovo})`, resumo.numeroNovo);
  // sem banco de verdade não há outra coincidência: a conta é exata (no dia, "pelo menos")
  ok(resumo.possivelRepetida === g.possivelRepetidaNoMinimo, `${nome}: as possíveis repetidas (${g.possivelRepetidaNoMinimo})`, resumo.possivelRepetida);
  ok(resumo.nomeRepetido === g.nomeRepetido, `${nome}: as de fora pelo nome completo repetido (${g.nomeRepetido})`, resumo.nomeRepetido);
  ok(resumo.contatoRepetido === g.contatoRepetido, `${nome}: as que entram sem o celular ou o e-mail repetido (${g.contatoRepetido})`, resumo.contatoRepetido);
  ok(igual(codigos(resumo), g.avisosGerais), `${nome}: os avisos gerais ${JSON.stringify(g.avisosGerais)}`, codigos(resumo));
  ok(resumo.primeiraMatriculaNova === g.primeiraMatriculaNova, `${nome}: o primeiro número novo (${g.primeiraMatriculaNova})`, resumo.primeiraMatriculaNova);
}

console.log("== a massa da homologação (--colidir-com, a maior matrícula 900060) ==");
const homolog = gerarMassa({ linhas: 6000, congregacoes: CONGS, colidirCom: COLIDIR, maiorMatriculaSistema: MAIOR_HOMOLOGACAO });
{
  const g = homolog.plantio.gabarito;
  ok(homolog.plantio.fichasNoBanco.length === 0, "nenhuma ficha para criar antes (a homologação não grava nada antes da prévia)", homolog.plantio.fichasNoBanco.length);
  const c = homolog.plantio.casos;
  ok(c.CPF_EM_OUTRA_FICHA === 0 && c.NOME_EM_OUTRA_FICHA === 0 && c.CELULAR_EM_OUTRA_FICHA === 0 && c.EMAIL_EM_OUTRA_FICHA === 0,
    "sem os casos de CPF, nome, celular e e-mail em outra ficha (lá ninguém as cria)", c);
  ok(c.NOME_REPETIDO_NO_ARQUIVO > 0 && c.CELULAR_REPETIDO_NO_ARQUIVO > 0 && c.EMAIL_REPETIDO_NO_ARQUIVO > 0,
    "com o nome completo, o celular e o e-mail repetidos dentro do arquivo (#124)", c);
  ok(g.primeiraMatriculaNova === MAIOR_HOMOLOGACAO + 1, "o gabarito diz que o número novo começa na 900.061", g.primeiraMatriculaNova);
  const fichasPorMatricula = new Map();
  for (const m of COLIDIR) fichasPorMatricula.set(m, { nome: `Ficha da Massa Grande ${m}` });
  for (let m = 900001; m <= MAIOR_HOMOLOGACAO; m++) fichasPorMatricula.set(m, { nome: `Conta de Teste ${m}` });
  conferirGabarito("homologação", previaSemBanco(homolog.texto, { fichasPorMatricula, maiorMatriculaSistema: MAIOR_HOMOLOGACAO }), g);

  // em Windows-1252, como o Excel grava: a tela não lê como UTF-8, cai no Windows-1252 e chega ao mesmo texto
  const arq = path.join(os.tmpdir(), `massa-teste-1252-${process.pid}.csv`);
  fs.writeFileSync(arq, Buffer.from(homolog.texto.replace(/^﻿/, ""), "latin1"));
  try {
    const lido = lerTexto(arq);
    ok(lido.codificacao === "Windows-1252", "a massa em 1252 é lida como Windows-1252", lido.codificacao);
    ok(lido.texto === homolog.texto.replace(/^﻿/, ""), "o texto lido é o gerado, letra por letra (os acentos e o apóstrofo inteiros)");
    ok(/Antônia|Conceição|D'Ávila/.test(lido.texto), "tem nomes com acento e apóstrofo");
    conferirGabarito("homologação em 1252", previaSemBanco(lido.texto, { fichasPorMatricula, maiorMatriculaSistema: MAIOR_HOMOLOGACAO }), g);
  } finally { fs.rmSync(arq, { force: true }); }
}

console.log("== a massa do LocalDB (as fichas do plantio criadas antes) ==");
{
  const local = gerarMassa({ linhas: 6000, congregacoes: CONGS });
  const fichas = local.plantio.fichasNoBanco;
  ok(fichas.length === 21, "21 fichas para criar antes: 5 da matrícula, 5 do CPF, 5 do nome completo, 3 do celular e 3 do e-mail", fichas.length);
  const maior = Math.max(...fichas.map((f) => f.membroId));
  const fichasPorMatricula = new Map(fichas.map((f) => [f.membroId, { nome: f.nome, cpf: f.cpf || null }]));
  const fichasPorCpf = new Map(fichas.filter((f) => f.cpf).map((f) => [f.cpf, f.membroId]));
  // as chaves da prévia de verdade (importacaoMembrosDb.criarPrevia): o nome pela chave da regra, o e-mail e o celular pelas da migração 190
  const fichasPorNome = new Map(fichas.map((f) => [regras.chaveNome(f.nome), f.membroId]));
  const fichasPorEmail = new Map(fichas.filter((f) => f.email).map((f) => [dadosUnicos.chaveEmail(f.email), f.membroId]));
  const fichasPorTelefone = new Map(fichas.filter((f) => f.telefone).map((f) => [dadosUnicos.chaveTelefone(f.telefone), f.membroId]));
  const { avisosDaPrevia } = require("./gerar-massa");
  const g = { ...local.plantio.gabarito, ...avisosDaPrevia(local.plantio.gabarito, maior) };
  conferirGabarito("LocalDB", previaSemBanco(local.texto, { fichasPorMatricula, fichasPorCpf, fichasPorNome, fichasPorEmail, fichasPorTelefone, maiorMatriculaSistema: maior }), g);
}

console.log("== a maior matrícula do arquivo (o banco sem ficha nenhuma) ==");
{
  // com o banco vazio, o primeiro número novo é a maior matrícula das linhas que entram + 1: a conta do gabarito tem de ser a da regra
  const g = homolog.plantio.gabarito;
  const fichasPorMatricula = new Map(COLIDIR.map((m) => [m, { nome: `Ficha da Massa Grande ${m}` }]));
  const r = previaSemBanco(homolog.texto, { fichasPorMatricula, maiorMatriculaSistema: 0 });
  ok(g.maiorMatriculaDoArquivo > 810000, "a maior matrícula do arquivo é da faixa da massa (810001 em diante)", g.maiorMatriculaDoArquivo);
  const { avisosDaPrevia } = require("./gerar-massa");
  const esperado = avisosDaPrevia(g, 0);
  ok(r.primeiraMatriculaNova === esperado.primeiraMatriculaNova && esperado.primeiraMatriculaNova === g.maiorMatriculaDoArquivo + 1,
    `sem fichas no banco, o primeiro número novo é a maior do arquivo + 1 (${g.maiorMatriculaDoArquivo + 1})`, r.primeiraMatriculaNova);
  ok(igual(codigos(r), esperado.avisosGerais) && !esperado.avisosGerais.includes("MATRICULA_DO_SISTEMA_ACIMA"),
    "sem fichas no banco, sem o aviso da maior matrícula do sistema", codigos(r));
}

console.log("== a massa realista de 300 pessoas (#79, decisão de 08/12/2026) ==");
{
  // as fichas do plantio, como o ensaio cria antes da prévia; o mesmo caminho da prévia de verdade
  const mapas = (fichas) => ({
    fichasPorMatricula: new Map(fichas.map((f) => [f.membroId, { nome: f.nome, cpf: f.cpf || null }])),
    fichasPorCpf: new Map(fichas.filter((f) => f.cpf).map((f) => [f.cpf, f.membroId])),
    fichasPorNome: new Map(fichas.map((f) => [regras.chaveNome(f.nome), f.membroId])),
    fichasPorEmail: new Map(fichas.filter((f) => f.email).map((f) => [dadosUnicos.chaveEmail(f.email), f.membroId])),
    fichasPorTelefone: new Map(fichas.filter((f) => f.telefone).map((f) => [dadosUnicos.chaveTelefone(f.telefone), f.membroId]))
  });
  const real = gerarMassa({ linhas: 300, congregacoes: CONGS, realista: true });
  const { plantio } = real;
  const R = plantio.realista || {};
  const celulas = real.texto.replace(/^﻿/, "").split("\r\n").slice(1).filter(Boolean).map((l) => l.split(";"));
  const porMatricula = new Map(celulas.map((c) => [c[0], c]));
  const digitos = (v) => String(v || "").replace(/\D/g, "");
  const ultimo = (nome) => String(nome || "").trim().split(/\s+/).pop();

  ok(plantio.linhas === 300 && celulas.length === 300, "300 pessoas no arquivo", celulas.length);
  ok(Array.isArray(R.familias) && R.familias.length >= 6, "pelo menos 6 famílias", R.familias && R.familias.length);
  ok((R.familias || []).every((f) => f.matriculas.length >= 2 && f.matriculas.length <= 5), "cada família com 2 a 5 pessoas", (R.familias || []).map((f) => f.matriculas.length));
  ok((R.familias || []).every((f) => new Set(f.matriculas.map((m) => digitos(porMatricula.get(m)[7]))).size === 1 && digitos(porMatricula.get(f.matriculas[0])[7]).length === 11),
    "a família divide o mesmo celular (escrito de jeitos diferentes)");
  ok((R.familias || []).every((f) => new Set(f.matriculas.map((m) => ultimo(porMatricula.get(m)[1]))).size === 1), "a família tem o mesmo último sobrenome");
  ok((R.familias || []).every((f) => new Set(f.matriculas.map((m) => porMatricula.get(m)[2])).size === 1), "a família é da mesma congregação");
  ok((R.familias || []).filter((f) => f.filhos.length).every((f) => f.filhos.every((m) => porMatricula.get(m)[8] === f.mae)),
    "os filhos trazem o nome da mãe da família");
  ok(Array.isArray(R.mesmaPessoa) && R.mesmaPessoa.length >= 3, "a mesma pessoa com duas matrículas, o nome escrito de outro jeito (pelo menos 3)", R.mesmaPessoa && R.mesmaPessoa.length);
  ok((R.mesmaPessoa || []).every((d) => porMatricula.get(d.matriculas[0])[4] === porMatricula.get(d.matriculas[1])[4]
    && porMatricula.get(d.matriculas[0])[1] !== porMatricula.get(d.matriculas[1])[1]
    && porMatricula.get(d.matriculas[0])[2] !== porMatricula.get(d.matriculas[1])[2]), "a mesma data de nascimento, o nome diferente e outra congregação");
  ok(Array.isArray(R.homonimos) && R.homonimos.length >= 2, "pessoas diferentes com o mesmo primeiro e último nome (pelo menos 2 pares)", R.homonimos && R.homonimos.length);
  ok(Array.isArray(R.mesmoNomeSemAcento) && R.mesmoNomeSemAcento.length >= 2, "pessoas diferentes com o mesmo nome, uma escrita sem acento (pelo menos 2 pares)", R.mesmoNomeSemAcento && R.mesmoNomeSemAcento.length);
  ok(Array.isArray(R.camposFaltando) && R.camposFaltando.length >= 4 && R.camposFaltando.every((m) => porMatricula.get(m)[4] === "" || porMatricula.get(m)[3] === ""),
    "linhas sem o nascimento ou sem o sexo (pelo menos 4)", R.camposFaltando && R.camposFaltando.length);
  ok(plantio.fichasNoBanco.some((f) => f.cpf && f.telefone && f.nome && !/Ensaio/.test(f.nome)), "pessoas já cadastradas no sistema com o nome, o CPF e o celular de verdade (de mentira)");

  // o gabarito é exato pelas regras da prévia
  const fichas = plantio.fichasNoBanco;
  const maior = Math.max(...fichas.map((f) => f.membroId));
  const { avisosDaPrevia } = require("./gerar-massa");
  const g = { ...plantio.gabarito, ...avisosDaPrevia(plantio.gabarito, maior) };
  conferirGabarito("realista 300", previaSemBanco(real.texto, { ...mapas(fichas), maiorMatriculaSistema: maior }), g);

  // linha por linha (a regra de hoje): a família entra inteira, só a de menor matrícula com o celular; a mesma pessoa com duas matrículas e sem CPF entra
  // DUAS vezes, sem aviso de possível repetida (o gabarito diz quantas: mesmaPessoaSemAviso); os homônimos entram os dois; o mesmo nome sem acento fica de fora
  const congs = CONGS.map((nome, i) => ({ congregacaoId: i + 1, nome, ativa: true }));
  const prep = regras.prepararArquivo(real.texto, { congregacoes: regras.mapaDeCongregacoes(congs), hojeISO: HOJE });
  regras.classificar(prep.linhas, { ...mapas(fichas) });
  const linhaDe = new Map(prep.linhas.map((l) => [String(l.matricula && l.matricula.texto != null ? l.matricula.texto : ""), l]));
  const L = (m) => prep.linhas.find((l) => l.matricula && l.matricula.numero === Number(m));
  void linhaDe;
  ok((R.familias || []).every((f) => {
    const ls = f.matriculas.map(L); const ordem = [...ls].sort((a, b) => a.matricula.numero - b.matricula.numero);
    return ls.every((l) => l.acao === "NOVA") && ordem[0].dados.telefone && ordem.slice(1).every((l) => !l.dados.telefone && l.avisos.includes("CELULAR_REPETIDO_NO_ARQUIVO"));
  }), "a família entra inteira; só a de menor matrícula fica com o celular, as outras entram sem ele (com o aviso)");
  const semAviso = (R.mesmaPessoa || []).filter((d) => !d.comCpf);
  ok(semAviso.every((d) => d.matriculas.map(L).every((l) => l.acao === "NOVA" && l.repetidaLinha == null && l.repetidaMembro == null)),
    "a mesma pessoa com duas matrículas e sem CPF: as duas entram, sem aviso (a regra de hoje)");
  ok(plantio.gabarito.mesmaPessoaSemAviso === semAviso.length && semAviso.length >= 2, "o gabarito diz quantas duplas entram sem aviso", plantio.gabarito.mesmaPessoaSemAviso);
  ok((R.mesmaPessoa || []).filter((d) => d.comCpf).every((d) => d.matriculas.map(L).some((l) => l.avisos.includes("CPF_REPETIDO_NO_ARQUIVO"))),
    "com o mesmo CPF, a segunda vira possível repetida");
  ok((R.homonimos || []).every((par) => par.map(L).every((l) => l.acao === "NOVA" && l.repetidaLinha == null)), "os homônimos (primeiro e último nome iguais) entram os dois");
  ok((R.mesmoNomeSemAcento || []).every((par) => { const [a, b] = par.map(L).sort((x, y) => x.matricula.numero - y.matricula.numero); return a.acao === "NOVA" && b.problemas.includes("NOME_REPETIDO_NO_ARQUIVO"); }),
    "o mesmo nome escrito sem acento: a de matrícula maior fica de fora (a regra da #124)");
  ok((R.camposFaltando || []).every((m) => L(m).acao === "NOVA"), "sem o nascimento ou o sexo, entra assim mesmo");
  const outra = gerarMassa({ linhas: 300, congregacoes: CONGS, realista: true });
  ok(outra.texto === real.texto, "a mesma semente dá o mesmo arquivo");
  const sem = gerarMassa({ linhas: 300, congregacoes: CONGS });
  ok(!sem.plantio.realista, "sem --realista, a massa é a de antes (sem as famílias)");
}

console.log("== as recusas ==");
{
  let erro = "";
  try { gerarMassa({ linhas: 6000, congregacoes: CONGS, colidirCom: [700101, 700102] }); } catch (e) { erro = e.message; }
  ok(/--colidir-com/.test(erro), "--colidir-com com menos de 5 matrículas: recusa (as que faltassem cairiam nas contas de teste 900001 a 900005)", erro);
}

console.log("== o roteiro do navegador (as partes sem navegador) ==");
{
  const rn = require("./roteiro-navegador");
  const { lerHar, resumir } = require("./ler-har");
  const H = rn.HOMOLOGACAO;
  ok(!rn.conferirAlvo(`https://${H}/`).erro && rn.conferirAlvo(`https://${H}/`).base === `https://${H}`, "a homologação é aceita");
  ok(!!rn.conferirAlvo("http://localhost:4280").local, "localhost é aceito");
  for (const fora of [`http://${H}`, `https://${H}.exemplo.com`, `https://x${H}`, "https://exemplo.azurestaticapps.net", "lixo"]) {
    ok(!!rn.conferirAlvo(fora).erro, `outro alvo é recusado: ${fora}`);
  }
  let erroOpcao = "";
  try { rn.lerOpcoes(["--confirmar"]); } catch (e) { erroOpcao = e.message; }
  ok(/--previa/.test(erroOpcao), "--confirmar sozinho é recusado (a prévia vem na mesma vez)", erroOpcao);
  ok(rn.estadoVazio({ feita: false, emAndamento: false, importacao: null }), "o estado vazio");
  ok(!rn.estadoVazio({ feita: false, emAndamento: false, importacao: { situacao: "PREVIA" } }) && !rn.estadoVazio({ feita: true }) && !rn.estadoVazio(null),
    "com prévia guardada, feita ou sem resposta, não é vazio");

  // a prévia da massa da homologação (sem banco, como acima) contra o gabarito do dia: tudo bate; um a mais de fora ou um aviso a menos, não
  const fichasPorMatricula = new Map();
  for (const m of COLIDIR) fichasPorMatricula.set(m, { nome: `Ficha da Massa Grande ${m}` });
  for (let m = 900001; m <= MAIOR_HOMOLOGACAO; m++) fichasPorMatricula.set(m, { nome: `Conta de Teste ${m}` });
  const r = previaSemBanco(homolog.texto, { fichasPorMatricula, maiorMatriculaSistema: MAIOR_HOMOLOGACAO });
  const g = homolog.plantio.gabarito;
  ok(rn.conferirPrevia(r, g).every((c) => c.ok), "a prévia da homologação bate com o gabarito", rn.conferirPrevia(r, g).filter((c) => !c.ok));
  ok(rn.conferirPrevia({ ...r, possivelRepetida: r.possivelRepetida + 6 }, g).every((c) => c.ok), "repetidas a mais que o gabarito ainda batem (pelo menos)");
  ok(!rn.conferirPrevia({ ...r, problemas: r.problemas + 1 }, g).every((c) => c.ok), "uma de fora a mais não bate");
  ok(!rn.conferirPrevia({ ...r, avisosGerais: r.avisosGerais.slice(1) }, g).every((c) => c.ok), "um aviso geral a menos não bate");
  ok(!rn.conferirPrevia({ ...r, primeiraMatriculaNova: 900062 }, g).every((c) => c.ok), "outro primeiro número novo não bate");

  // o HAR dos eventos do protocolo: só a rota da importação, sem corpo nem cabeçalho, e o ler-har.js lê
  const API = `https://${H}/api`;
  const SEGREDO = "token-de-mentira-que-nao-pode-ir";
  const cdp = [];
  const pedido = (id, s, metodo, url, extra = {}) => cdp.push(["Network.requestWillBeSent", { requestId: id, wallTime: 1764939600 + s, timestamp: 1000 + s, request: { url, method: metodo, headers: { "x-auth-token": SEGREDO }, ...extra } }]);
  const resposta = (id, status, espera) => cdp.push(["Network.responseReceived", { requestId: id, response: { status, headers: { a: SEGREDO }, timing: espera == null ? undefined : { sendEnd: 1, receiveHeadersEnd: 1 + espera } } }]);
  const fim = (id, s, falhou) => cdp.push([falhou ? "Network.loadingFailed" : "Network.loadingFinished", { requestId: id, timestamp: 1000 + s }]);
  pedido("L", 0, "POST", `${API}/auth/login`, { postData: JSON.stringify({ senha: SEGREDO }) }); resposta("L", 200, 50); fim("L", 0.1);
  pedido("E", 1, "GET", `${API}/importacao-membros`); resposta("E", 200, 800); fim("E", 1.9);
  cdp.push(["Network.requestWillBeSentExtraInfo", { requestId: "P", headers: { "Content-Length": "1234567", "x-auth-token": SEGREDO } }]);
  pedido("P", 2, "POST", `${API}/importacao-membros/previa`); resposta("P", 200, 41000); fim("P", 44);
  pedido("C1", 60, "POST", `${API}/importacao-membros/confirmar`, { postData: '{"importacaoId":7}' }); resposta("C1", 428, 120); fim("C1", 60.2);
  pedido("C2", 63, "POST", `${API}/importacao-membros/confirmar`, { postData: '{"importacaoId":7}' }); resposta("C2", 200, 900); fim("C2", 64);
  [12000, 31000, 9000].forEach((ms, i) => { const id = "T" + i; pedido(id, 70 + i * 40, "POST", `${API}/importacao-membros/lote`, { postData: '{"importacaoId":7}' }); resposta(id, 200, ms); fim(id, 70 + i * 40 + ms / 1000 + 0.1); });
  pedido("T3", 200, "POST", `${API}/importacao-membros/lote`); resposta("T3", 200, null); fim("T3", 201);
  pedido("T4", 210, "POST", `${API}/importacao-membros/lote`); fim("T4", 211, true);
  const eventos = cdp.map(([metodo, p]) => ({ metodo, params: rn.enxugarEvento(metodo, p) })).filter((e) => e.params);
  const textoEventos = JSON.stringify(eventos);
  ok(!textoEventos.includes(SEGREDO) && !textoEventos.includes("auth/login"), "os eventos guardados não têm cabeçalho, corpo nem o login");
  const har = rn.montarHar(eventos);
  const texto = JSON.stringify(har);
  ok(har.log.entries.length === 9 && !texto.includes(SEGREDO) && !texto.includes("postData"), "o HAR tem só os 9 pedidos da importação, sem corpo nem segredo", har.log.entries.length);
  const pedidos = lerHar(texto);
  const prev = pedidos.find((x) => x.acao === "previa");
  ok(prev && prev.esperaMs === 41000 && prev.corpoPedidoBytes === 1234567 && prev.totalMs === 42000, "a prévia: a espera, o tamanho pelo Content-Length e o total", prev);
  ok(igual(pedidos.filter((x) => x.acao === "confirmar").map((x) => x.status), [428, 200]), "o confirmar: o 428 e depois o 200");
  const s = resumir(pedidos);
  ok(s.lotes.quantos === 5 && s.lotes.comErro === 1 && s.lotes.maxMs === 31000 && s.lotes.acima30s === 1, "os lotes: 5, um caído, o maior 31 s, um acima de 30 s", s.lotes);
  ok(pedidos.find((x) => x.acao === "lote" && x.inicio === new Date((1764939600 + 200) * 1000).toISOString()).esperaMs === 0, "o lote sem tempos do navegador fica com espera 0");
  ok(s.previa.corpoPedidoBytes === 1234567 && s.duracaoTotalMin === 3.5, "o resumo: a prévia e a duração da prévia ao último lote", s);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo ok");
process.exitCode = falhas ? 1 : 0;
