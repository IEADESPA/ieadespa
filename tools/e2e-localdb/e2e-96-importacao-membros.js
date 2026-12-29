// e2e-96-importacao-membros.js — A IMPORTAÇÃO DOS MEMBROS DO SISTEMA PAGO (FASE 10, v10.1e, passo 9 de Membros; migração 185; 22/11/2026), contra o SQL Server
// de verdade. Só dados de mentira. As regras do responsável (18/11 e 22/11/2026): só a Secretaria Geral; UMA VEZ SÓ; colunas extras aceitas (e o mapa escolhido
// na tela, 23/11); a matrícula que JÁ É de uma ficha do sistema fica de fora (as regras da rodada 28); a repetida no arquivo ou zerada entra com a próxima do
// sistema e a pendência NUMERO; a possível repetida, a pendência REPETIDA; o nome completo que repete (de outra linha ou de uma ficha) fica de fora (#124,
// 04/12/2026: o nome não repete; até então era só possível repetida); a linha sem congregação ("IEADESPA - GERAL" ou vazia) fica de fora (G3, 24/11); todo importado em "Arrolamento a completar" (sem
// voto) com a pendência ARROLAMENTO. E o que a tela r27 lê: os quadros, a matrícula a acertar (quem ficou com o número e o número previsto) e o retrato do fim.
// O caminho inteiro pela rota: a prévia (e a que substitui a anterior), a lista e o CSV sem dado pessoal, a confirmação (428 sem fator recente), o que mudou no
// banco DEPOIS da prévia (a matrícula usada por outro cadastro, o CPF gravado em outra ficha), os lotes (um de 4 e o resto disputado por DOIS processos ao mesmo
// tempo: a trava faz um esperar o outro e ninguém entra duas vezes), as pendências, os dados pessoais das linhas apagados no fim, a cadeia da trilha e o "uma
// vez só". Roda sobre a base cenario-187 (`bash rodar.sh preparar-187` e depois `BASE=cenario-187 bash rodar.sh roteiro e2e-96-importacao-membros.js`).
process.env.AUTH_SECRET = "segredo-da-importacao-de-membros-" + "x".repeat(24);
const { spawn } = require("child_process");
const crypto = require("crypto");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path } = L;

const PERM = ["pessoas"];
const fator = () => ({ via: "CHAVE", em: Date.now() });
const C = { VN: "Vila Nova E2E96", MS: "Monte Sião E2E96", FE: "Fechada E2E96" };
const tok = {
  geral: () => L.sessao(9601, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM }),
  // outra pessoa da Geral: a prévia tem o limite de 10 por minuto por pessoa, e as prévias do roteiro já usam o de 9601
  geralOutra: () => L.sessao(9604, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM }),
  geralSemFator: () => L.sessao(9601, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: PERM }),
  local: () => L.sessao(9602, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [C.VN], permissoes: PERM }),
  semPessoas: () => L.sessao(9603, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["reunioes"] })
};
// CPF de mentira com os dígitos certos (não é de ninguém)
function cpfDe(base9) {
  const b = String(base9).padStart(9, "0");
  const dv = (s) => { let t = 0; for (let i = 0; i < s.length; i++) t += Number(s[i]) * (s.length + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(b); return b + d1 + dv(b + d1);
}
const CPF_A = cpfDe(960000001), CPF_B = cpfDe(960000002);
const CAB = "MATRÍCULA;NOME;IGREJA;SEXO;NASCIMENTO;ESTADO CIVIL;E-MAIL;CELULAR;MÃE;PAI;CPF;COR FAVORITA";
const ARQUIVO = [CAB,
  `960101;Ana Importada;IEADESPA - ${C.VN};FEMININO;14/03/1990;CASADA;ana.e2e96@example.org;(91) 98888-7777;Mae Ficticia;Pai Ficticio;${CPF_B};azul`,  // 2
  `0;Bia Zerada;IEADESPA - ${C.VN};FEMININO`,                                      // 3  matrícula 0
  `960103;Caio Souza;IEADESPA - ${C.MS};MASCULINO`,                               // 4
  `960103;Caio Mendes Souza;IEADESPA - ${C.MS}`,                                  // 5  repetida no arquivo, parece a mesma pessoa da 4
  `960001;Rui Lima;IEADESPA - ${C.VN}`,                                           // 6  a matrícula já é de "Rui Barbosa Lima": fica de fora
  `960002;Sara Nova;IEADESPA - ${C.VN}`,                                          // 7  a matrícula já é de outra pessoa: fica de fora
  `960108;Tito Novo;IEADESPA - ${C.VN};;;;;;;;${CPF_A}`,                          // 8  o CPF já está na ficha 960003
  `960109;;IEADESPA - ${C.VN}`,                                                   // 9  sem nome: não entra
  `960110;Uma Fechada;IEADESPA - ${C.FE}`,                                        // 10 congregação desativada: não entra
  "960111;Vera Extra;IEADESPA - Lugar Nenhum E2E96",                              // 11 congregação que não existe: não entra
  `;Wagner Vazio;IEADESPA - ${C.VN}`,                                             // 12 sem matrícula
  `960113;Xavier Dados Ruins;IEADESPA - ${C.VN};X;31/02/1990;NOIVO;x@;123;;;12345678900`,  // 13 valores estragados; a matrícula vai ser usada depois da prévia
  `960114;tito  antigo;IEADESPA - ${C.VN};MASCULINO;20/05/1980`,                 // 14 o mesmo nome da ficha 960003 (sem maiúscula, espaço a mais): fica de fora (#124)
  `960115;Ana Importada;IEADESPA - ${C.MS};FEMININO;14/03/1990`,                  // 15 o mesmo nome da linha 2: fica de fora (#124)
  "960190;Gil Geral;IEADESPA - GERAL;MASCULINO",                                  // 16 sem congregação (G3, 24/11): não entra
  "960191;Lia Sem Igreja;;FEMININO"                                               // 17 a igreja vazia: não entra
].join("\r\n");
const sha256 = (t) => crypto.createHash("sha256").update(String(t), "utf8").digest("hex");

async function principal() {
  const { chamarRota } = require("./lib-afm");
  await obterPool();
  // E2E96_GRAVAR=<arquivo>: grava as respostas da rota (para as fotos da tela com o contrato de verdade; só dados de mentira)
  const gravadas = [];
  const R = async (token, { metodo = "GET", acao = "", corpo, query } = {}) => {
    const res = await chamarRota("ImportacaoMembros/index.js", { metodo, token, binding: { acao }, corpo: corpo || {}, query: query || {} });
    if (process.env.E2E96_GRAVAR) gravadas.push({ metodo, acao, query: query || {}, colunas: corpo && corpo.colunas ? true : false, status: res.status, body: res.body });
    return res;
  };

  console.log("== a migração 185 ==");
  ok(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name IN ('ImportacoesMembros', 'ImportacoesMembrosLinhas')") === 2, "as duas tabelas");
  ok(await escalar("SELECT COUNT(*) FROM sys.indexes WHERE name IN ('UX_ImportacoesMembros_Andamento', 'UX_ImportacoesMembros_Previa') AND has_filter = 1 AND is_unique = 1") === 2,
    "os índices únicos filtrados (uma prévia e uma em andamento por vez)");
  ok(await escalar("SELECT COUNT(*) FROM SituacoesMembro WHERE Sigla = N'ARROLAMENTO'") === 1, "a situação ARROLAMENTO uma vez só (a migração rodou duas vezes)");

  console.log("== o cenário ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área E2E96'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = {};
  for (const [k, nome] of [["VN", C.VN], ["MS", C.MS], ["FE", C.FE]]) cong[k] = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: nome, a: area }))[0].id;
  await q("UPDATE Congregacoes SET Ativa = 0 WHERE CongregacaoId = @c", { c: cong.FE });
  const ficha = (id, nome, cpf = null) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Cpf)
    VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', '1980-05-20', @cpf)`, { id, n: nome, c: cong.VN, cpf });
  await ficha(960001, "Rui Barbosa Lima");
  await ficha(960002, "Outra Pessoa Antiga");
  await ficha(960003, "Tito Antigo", CPF_A);
  // quem importa (o nome vai para o retrato do resultado)
  await q(`IF NOT EXISTS (SELECT 1 FROM MembroReferencia WHERE MembroId = 9601) INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro)
    VALUES (9601, N'Secretaria Geral E2E96', @c, N'ATIVO', N'EM_COMUNHAO')`, { c: cong.VN });
  const nomeDe9601 = await escalar("SELECT Nome FROM MembroReferencia WHERE MembroId = 9601");
  const fichasAntes = JSON.stringify(await q("SELECT MembroId, Nome, CongregacaoId, SituacaoMembro, Cpf FROM MembroReferencia WHERE MembroId IN (960001, 960002) ORDER BY MembroId"));
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros") === 0, "nenhuma importação ainda");

  console.log("== quem pode ==");
  ok((await R(null)).status === 401, "sem sessão: 401");
  ok((await R(tok.local())).status === 403, "a liderança local: 403 (só a Secretaria Geral)");
  ok((await R(tok.semPessoas())).status === 403, "sem a permissão de pessoas: 403");
  const e0 = await R(tok.geral());
  ok(e0.status === 200 && e0.body.feita === false && e0.body.emAndamento === false && e0.body.importacao === null && e0.body.retrato === null, "o estado: nada feito", e0.body);
  ok(Array.isArray(e0.body.campos) && e0.body.campos.filter((c) => c.padrao).length === 11 && e0.body.campos.some((c) => c.campo === "escolaridade" && !c.padrao),
    "o catálogo do mapa das colunas: as 11 de sempre e as a mais", e0.body.campos);

  console.log("== a prévia ==");
  ok((await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: {} })).status === 400, "sem o texto: 400");
  const soCab = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: CAB } });
  ok(soCab.status === 400 && /só tem o cabeçalho/.test(soCab.body.mensagem), "só o cabeçalho: 400 com o motivo", soCab.body);
  const semMat = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: "NOME;IGREJA\r\nAna;IEADESPA - GERAL" } });
  ok(semMat.status === 400 && /matrícula/.test(semMat.body.mensagem), "sem a coluna de matrícula: 400", semMat.body);
  ok(semMat.body.colunas && JSON.stringify(semMat.body.colunas.lista) === JSON.stringify([{ indice: 0, coluna: "NOME", campo: "nome" }, { indice: 1, coluna: "IGREJA", campo: "igreja" }]) && !semMat.body.linhas,
    "o mapa volta junto (só os nomes do cabeçalho): a tela mostra e a Geral liga a coluna que falta", semMat.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros") === 0, "o arquivo que não serve não grava nada");
  // revisão permanente de 27/11 (I1): a aspa aberta na última linha, sem a quebra de linha no fim, passava calada (o CPF ia para o nome da mãe da ficha)
  const aspaFim = await R(tok.geralOutra(), { metodo: "POST", acao: "previa",
    corpo: { texto: `${CAB}\r\n960190;Ana Aspas;IEADESPA - ${C.VN};FEMININO;01/01/1990;;;;"Mae Aspas;Pai Aspas;${CPF_B};` } });
  ok(aspaFim.status === 400 && aspaFim.body.mensagem === "A linha 2 do arquivo abre aspas (\") e não fecha: o resto dessa linha entraria num campo só. Corrija essa linha na "
    + "planilha e mande o arquivo de novo." && !JSON.stringify(aspaFim.body).includes(CPF_B), "a aspa aberta na última linha, sem a quebra no fim: 400 com a linha, sem o CPF",
  aspaFim.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros") === 0 && await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = 960190") === 0,
    "... e nada gravado (nem a importação, nem a ficha)");

  const p1 = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { nomeArquivo: "membros<script>.csv", texto: ARQUIVO } });
  const s1 = p1.body.resumo || {};
  ok(p1.status === 200 && p1.body.sucesso === true && Number.isInteger(p1.body.importacaoId), "a prévia é aceita", p1.body);
  ok(s1.total === 16 && s1.novas === 7 && s1.problemas === 9 && s1.jaExistem === 2 && s1.nomeRepetido === 2,
    "16 linhas: 7 entram; 9 não entram, 2 delas porque a matrícula já existe e 2 porque o nome repete (#124)", s1);
  ok(s1.numeroNovo === 3 && s1.possivelRepetida === 2 && s1.semCongregacao === 2, "3 com número novo, 2 possíveis repetidas (a 5 e a 8), 2 de fora sem congregação (G3)", s1);
  ok((s1.avisosGerais || []).some((a) => a.codigo === "NOME_REPETIDO" && /^2 linhas têm o nome completo de outra linha ou de uma ficha do sistema e ficam de fora/.test(a.texto)),
    "o aviso geral das 2 do nome repetido: ficam de fora (#124)", s1.avisosGerais);
  ok((s1.avisosGerais || []).some((a) => a.codigo === "SEM_CONGREGACAO" && /2 linhas estão sem congregação/.test(a.texto) && /ficam de fora/.test(a.texto)),
    "o aviso geral das 2 sem congregação: ficam de fora (corrija a planilha ou continue sem elas)", s1.avisosGerais);
  ok(JSON.stringify(s1.quadros) === JSON.stringify({ comMatricula: 3, acertar: 3, repetidas: 1 }), "os quadros da tela: cada uma numa caixa só (3 + 3 + 1 = 7)", s1.quadros);
  ok(s1.vazias === 0 && s1.totalColunas === 12 && s1.primeiraMatriculaNova === 960114 && s1.congregacoesReconhecidas === 2, "as vazias, as colunas, a primeira matrícula nova", s1);
  ok(JSON.stringify(s1.colunas || s1).includes("COR FAVORITA"), "a coluna extra desconhecida é aceita e mostrada", s1.colunas);
  ok(s1.colunas.lista.length === 12 && s1.colunas.lista[11].campo === null && s1.colunas.lista[10].campo === "cpf" && s1.colunas.escolhidas === false,
    "o mapa das colunas na ordem do cabeçalho (a COR FAVORITA sem campo)", s1.colunas.lista);
  ok(!/Ana Importada|Xavier|example\.org|98888|Mae Ficticia/.test(JSON.stringify(s1)) && !JSON.stringify(s1).includes(CPF_B), "o resumo não tem dado pessoal");
  const id1 = p1.body.importacaoId;
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i", { i: id1 }) === 16, "as 16 linhas gravadas na prévia");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId BETWEEN 960100 AND 960199") === 0, "na prévia ninguém entra ainda");
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE ImportacaoId = @i AND NomeArquivo = N'membrosscript.csv'", { i: id1 }) === 1, "o nome do arquivo sem os sinais < >");
  const linhaDe = async (id, n) => (await q("SELECT * FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Linha = @l", { i: id, l: n }))[0];
  const l5 = await linhaDe(id1, 5), l6 = await linhaDe(id1, 6), l8 = await linhaDe(id1, 8), l3 = await linhaDe(id1, 3);
  ok(l5.NumeroNovo === true && l5.MotivoNumero === "REPETIDA_NO_ARQUIVO" && l5.RepetidaLinha === 4, "a linha 5: matrícula repetida no arquivo, possível repetida da 4", l5);
  ok(l6.Acao === "PROBLEMA" && l6.Problemas === "MATRICULA_JA_EXISTE" && l6.NumeroNovo === false && l6.RepetidaMembro === null,
    "a linha 6: a matrícula já é de uma ficha do sistema — fica de fora (mesmo parecendo a mesma pessoa)", l6);
  const l7 = await linhaDe(id1, 7);
  ok(l7.Acao === "PROBLEMA" && l7.Problemas === "MATRICULA_JA_EXISTE", "a linha 7: a matrícula já é de outra pessoa — fica de fora", l7);
  ok(l8.Cpf === null && l8.RepetidaMembro === 960003 && l8.NumeroNovo === false, "a linha 8: o CPF já é da ficha 960003 — entra sem ele, como possível repetida", l8);
  const idVN = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: C.VN });
  ok(l3.MotivoNumero === "ZERO" && l3.CongregacaoId === idVN, "a linha 3: matrícula 0, com a congregação", l3);
  const l16 = await linhaDe(id1, 16), l17 = await linhaDe(id1, 17);
  ok([l16, l17].every((l) => l.Acao === "PROBLEMA" && l.Problemas === "SEM_CONGREGACAO" && l.CongregacaoId === null), "as linhas 16 (GERAL) e 17 (vazia): de fora, sem congregação (G3)", [l16, l17]);
  const l14 = await linhaDe(id1, 14), l15 = await linhaDe(id1, 15);
  ok(l14.Acao === "PROBLEMA" && l14.Problemas === "NOME_EM_OUTRA_FICHA" && l14.NumeroNovo === false && l14.RepetidaMembro === null,
    "a linha 14: o nome da ficha 960003 (sem maiúscula, espaço a mais) — fica de fora (#124)", l14);
  ok(l15.Acao === "PROBLEMA" && l15.Problemas === "NOME_REPETIDO_NO_ARQUIVO" && l15.NumeroNovo === false && l15.RepetidaLinha === null,
    "a linha 15: o nome da linha 2 (a de matrícula menor fica) — fica de fora (#124)", l15);

  console.log("== a lista para conferir e o CSV ==");
  const lp = await R(tok.geral(), { acao: "lista", query: { importacaoId: id1, filtro: "problemas" } });
  ok(lp.status === 200 && lp.body.total === 9 && lp.body.itens.map((i) => i.linha).join(",") === "6,7,9,10,11,14,15,16,17", "os 9 que não entram", lp.body);
  ok(lp.body.itens.filter((i) => i.linha >= 16).every((i) => i.motivos.length === 1 && /^Sem congregação \(no arquivo: GERAL ou vazio\): fica de fora/.test(i.motivos[0])),
    "o motivo das linhas sem congregação na lista", lp.body.itens.slice(-2));
  ok(/já é de uma ficha do sistema: fica de fora/.test(lp.body.itens[0].motivos.join(" ")), "o motivo da linha 6 na lista", lp.body.itens[0]);
  const lac = await R(tok.geral(), { acao: "lista", query: { importacaoId: String(id1), filtro: "acertar" } });
  const porLinha = (lista, n) => lista.body.itens.find((i) => i.linha === n) || {};
  ok(lac.status === 200 && lac.body.total === 3 && lac.body.itens.map((i) => i.linha).join(",") === "3,5,12", "a matrícula a acertar: as linhas 3, 5 e 12", lac.body);
  ok(JSON.stringify(porLinha(lac, 3).detalhe) === JSON.stringify({ motivoNumero: "ZERO", dono: null, repetidaDe: null, recebe: 960114, prevista: true }),
    "a linha 3: matrícula 0, recebe a 960.114 (prevista; a linha 14, que tinha esse número no arquivo, ficou de fora)", porLinha(lac, 3));
  ok(porLinha(lac, 5).detalhe.dono && porLinha(lac, 5).detalhe.dono.linha === 4 && porLinha(lac, 5).detalhe.dono.nome === "Caio Souza" && porLinha(lac, 5).detalhe.dono.sexo === "M" && porLinha(lac, 5).detalhe.recebe === 960115
    && porLinha(lac, 5).detalhe.repetidaDe.linha === 4, "a linha 5: a 960103 ficou com o Caio Souza (linha 4, masculino: a tela diz do Caio), que veio antes; recebe a 960.115", porLinha(lac, 5));
  ok(porLinha(lac, 12).detalhe.motivoNumero === "VAZIA" && porLinha(lac, 12).detalhe.recebe === 960116, "a linha 12: sem matrícula, recebe a 960.116", porLinha(lac, 12));
  const lrp = await R(tok.geral(), { acao: "lista", query: { importacaoId: String(id1), filtro: "repetidas" } });
  ok(lrp.status === 200 && lrp.body.total === 1 && lrp.body.itens.map((i) => i.linha).join(",") === "8" && porLinha(lrp, 8).detalhe.repetidaDe.matricula === 960003 && porLinha(lrp, 8).detalhe.repetidaDe.nome === "Tito Antigo",
    "a possível repetida do quadro: a 8 (o CPF da ficha 960003); a 14 e a 15, do nome repetido, não entram (#124)", lrp.body);
  const la = await R(tok.geral(), { acao: "lista", query: { importacaoId: id1, filtro: "avisos" } });
  ok(la.status === 200 && la.body.total === 5 && la.body.itens.map((i) => i.linha).join(",") === "3,5,8,12,13", "os 5 que entram com aviso", la.body.total);
  const lt = await R(tok.geral(), { acao: "lista", query: { importacaoId: id1 } });
  const txtLista = JSON.stringify(lt.body);
  ok(lt.body.total === 16 && !txtLista.includes(CPF_B) && !txtLista.includes(CPF_A) && !/example\.org|98888/.test(txtLista), "a lista inteira: nunca o CPF nem o contato");
  const cv = await R(tok.geral(), { acao: "lista.csv", query: { importacaoId: id1 } });
  ok(cv.status === 200 && /text\/csv/.test(cv.headers["Content-Type"]) && String(cv.body).startsWith("﻿Linha;") && !String(cv.body).includes(CPF_B), "o CSV para o Excel, sem CPF", cv.status);
  ok((await R(tok.local(), { acao: "lista", query: { importacaoId: id1 } })).status === 403, "a liderança local não vê a lista");

  ok(porLinha(lp, 14).motivos.length === 1 && /^O nome completo já é de uma ficha do sistema: o nome não pode repetir, então esta fica de fora/.test(porLinha(lp, 14).motivos[0])
    && porLinha(lp, 15).motivos.length === 1 && /^O mesmo nome completo de outra linha do arquivo \(a de matrícula menor fica\)/.test(porLinha(lp, 15).motivos[0]),
    "o nome repetido na lista (#124): a 14 da ficha 960003 (sem maiúscula, espaço a mais) e a 15 da linha 2", [porLinha(lp, 14), porLinha(lp, 15)]);

  console.log("== o mapa das colunas escolhido na tela ==");
  const escolha = ["matricula", "nome", "igreja", "sexo", "nascimento", "estadoCivil", "email", "celular", "mae", "pai", null, null];   // o CPF: "não usar"
  const pe = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { nomeArquivo: "membros.csv", texto: ARQUIVO, colunas: escolha } });
  ok(pe.status === 200 && pe.body.resumo.colunas.escolhidas === true && pe.body.resumo.possivelRepetida === 1, "sem o CPF, a linha 8 não é mais possível repetida (fica a 5)", pe.body.resumo);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Cpf IS NOT NULL", { i: pe.body.importacaoId }) === 0, "a coluna 'não usar' não entra");
  const pRuim = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: ARQUIVO, colunas: ["matricula", "nome", "nome"] } });
  ok(pRuim.status === 400 && /não bate com este arquivo/.test(pRuim.body.mensagem), "o mapa que não bate com o arquivo: 400", pRuim.body);
  const pDobra = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: ARQUIVO, colunas: escolha.map((c, i) => (i === 11 ? "nome" : c)) } });
  ok(pDobra.status === 400 && /mesmo campo/.test(pDobra.body.mensagem), "duas colunas no mesmo campo: 400", pDobra.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE Situacao = N'PREVIA' AND ImportacaoId = @i", { i: pe.body.importacaoId }) === 1, "o mapa recusado não mexe na prévia aberta");

  console.log("== a nova prévia substitui a anterior ==");
  const p2 = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { nomeArquivo: "membros.csv", texto: ARQUIVO } });
  const id2 = p2.body.importacaoId;
  ok(p2.status === 200 && id2 !== id1, "a segunda prévia", p2.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE ImportacaoId = @i AND Situacao = N'DESCARTADA'", { i: id1 }) === 1
    && await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i", { i: id1 }) === 0, "a anterior descartada, com as linhas (e os dados pessoais) apagadas");
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE Situacao = N'PREVIA'") === 1, "uma prévia aberta só");

  console.log("== a confirmação ==");
  const cAntiga = await R(tok.geral(), { metodo: "POST", acao: "confirmar", corpo: { importacaoId: id1 } });
  ok(cAntiga.status === 409 && /não é mais a atual/.test(cAntiga.body.mensagem), "confirmar a prévia antiga: 409", cAntiga.body);
  const cSem = await R(tok.geralSemFator(), { metodo: "POST", acao: "confirmar", corpo: { importacaoId: id2 } });
  ok(cSem.status === 428 && cSem.body.precisaFator === true, "sem a confirmação recente de quem é: 428", cSem.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE ImportacaoId = @i AND Situacao = N'PREVIA'", { i: id2 }) === 1, "o 428 não mexe em nada");
  const c1 = await R(tok.geral(), { metodo: "POST", acao: "confirmar", corpo: { importacaoId: id2 } });
  ok(c1.status === 200 && c1.body.restantes === 7, "confirmada: 7 a importar", c1.body);
  const c2 = await R(tok.geral(), { metodo: "POST", acao: "confirmar", corpo: { importacaoId: id2 } });
  ok(c2.status === 200 && c2.body.jaConfirmada === true && c2.body.restantes === 7, "confirmar de novo (o duplo clique): a mesma, sem erro", c2.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Estado = N'FORA'", { i: id2 }) === 9,
    "as 9 ficam de fora (5 com problema, as 2 que já existem e as 2 do nome repetido)");
  const pAnd = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: ARQUIVO } });
  ok(pAnd.status === 409 && /em andamento/.test(pAnd.body.mensagem), "outra prévia com a importação em andamento: 409", pAnd.body);
  ok((await R(tok.geral(), { metodo: "POST", acao: "descartar", corpo: { importacaoId: id2 } })).status === 409, "descartar depois de confirmada: 409 (daqui não volta)");
  const e1 = await R(tok.geral());
  ok(e1.body.emAndamento === true && e1.body.restantes === 7 && e1.body.retrato === null, "o estado: em andamento, 7 faltando", e1.body);

  console.log("== o que mudou no banco DEPOIS da prévia ==");
  await ficha(960113, "Zelia Cadastrada Depois");                 // alguém cadastrou com a matrícula da linha 13
  await ficha(960050, "Dona do CPF Depois", CPF_B);               // e outro gravou o CPF da linha 2
  const auditAntes = await escalar("SELECT ISNULL(MAX(AuditId), 0) FROM AuditLog");

  console.log("== o primeiro lote (4) ==");
  const db = require(path.join(L.API, "shared/importacaoMembrosDb"));
  const { getPool } = require(path.join(L.API, "shared/db"));
  const b1 = await db.importarLote(await getPool(), { membroId: 9601 }, id2, { tamanho: 4 });
  ok(b1.sucesso === true && b1.importadas === 3 && b1.restantes === 4 && b1.concluida === false, "das 4 do lote, 3 importadas (a 13 foi para o fim da fila), 4 faltando", b1);
  const ana = (await q("SELECT MembroId, Cpf, SituacaoMembro, CongregacaoId, Email FROM MembroReferencia WHERE MembroId = 960101"))[0];
  ok(ana && ana.Cpf === null && ana.SituacaoMembro === "ARROLAMENTO" && ana.CongregacaoId === cong.VN && ana.Email === "ana.e2e96@example.org",
    "a linha 2 entrou com a matrícula do arquivo, SEM o CPF (gravado em outra ficha depois da prévia), em ARROLAMENTO", ana);
  const xav0 = (await q("SELECT Estado, MatriculaFinal, NumeroNovo, MotivoNumero FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Linha = 13", { i: id2 }))[0];
  ok(xav0.Estado === "PENDENTE" && xav0.MatriculaFinal === null && xav0.NumeroNovo === true && xav0.MotivoNumero === "DE_OUTRA_FICHA",
    "a linha 13: a matrícula foi usada depois da prévia — virou de número novo e foi para o fim da fila (não toma a 960.114, que a prévia previu para a linha 3)", xav0);
  ok(await escalar("SELECT Nome FROM MembroReferencia WHERE MembroId = 960113") === "Zelia Cadastrada Depois", "a ficha de quem usou a matrícula ficou como estava");

  console.log("== o resto, disputado por DOIS processos ao mesmo tempo ==");
  const corrida = await disparar([{ lotes: id2 }, { lotes: id2 }]);
  ok(corrida.every((r) => r.ok && r.concluida === true), "os dois terminam com a importação concluída", corrida);
  ok(corrida.reduce((s, r) => s + (r.importadas || 0), 0) === 4, "os dois juntos importaram 4 (ninguém entrou duas vezes)", corrida.map((r) => r.importadas));

  console.log("== o resultado ==");
  const linhas = await q("SELECT Linha, Estado, MatriculaFinal, NumeroNovo, RepetidaLinha, RepetidaMembro FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i ORDER BY Linha", { i: id2 });
  const finais = linhas.filter((l) => l.Estado === "IMPORTADA").map((l) => l.MatriculaFinal);
  ok(finais.length === 7 && new Set(finais).size === 7, "7 fichas, cada uma com a sua matrícula", finais);
  const fin = (n) => linhas.find((l) => l.Linha === n).MatriculaFinal;
  ok(fin(2) === 960101 && fin(4) === 960103 && fin(8) === 960108, "as matrículas do arquivo que serviam ficaram (960101, 960103, 960108)");
  ok([3, 5, 12, 13].map(fin).join(",") === "960114,960115,960116,960117",
    "as de número novo, na ordem das linhas, a partir da maior + 1 — as 3 como a prévia previu e a 13 (a matrícula usada depois) por último");
  ok(fin(6) === null && fin(7) === null && linhas.filter((l) => [6, 7].includes(l.Linha)).every((l) => l.Estado === "FORA"), "as linhas 6 e 7 (a matrícula já existia) ficaram de fora");
  ok(fin(14) === null && fin(15) === null && linhas.filter((l) => [14, 15].includes(l.Linha)).every((l) => l.Estado === "FORA"), "as linhas 14 e 15 (o nome repetido, #124) ficaram de fora");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = N'Ana Importada'") === 1
    && await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE LOWER(REPLACE(Nome, N'  ', N' ')) = N'tito antigo'") === 1,
  "nenhuma 2ª ficha com o nome repetido: uma Ana Importada (a da linha 2) e um Tito Antigo (a ficha 960003)");
  ok(JSON.stringify(await q("SELECT MembroId, Nome, CongregacaoId, SituacaoMembro, Cpf FROM MembroReferencia WHERE MembroId IN (960001, 960002) ORDER BY MembroId")) === fichasAntes,
    "as fichas 960001 e 960002 continuam como estavam");
  ok(await escalar("SELECT COUNT(*) FROM FichasPendencias WHERE MembroId IN (960001, 960002) OR OutroMembroId IN (960001, 960002)") === 0,
    "nenhuma pendência aberta contra elas (nem REPETIDA)");
  const novos = [3, 5, 12, 13].map(fin);
  ok(novos.every((m) => m > 0 && ![0, 960001, 960002, 960003, 960050, 960101, 960103, 960108, 960113].includes(m)), "as de número novo receberam a próxima do sistema", novos);
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (" + finais.join(",") + ") AND SituacaoMembro = N'ARROLAMENTO'") === 7,
    "todo importado em 'Arrolamento a completar'");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (" + finais.join(",") + ") AND SituacaoMembro = N'EM_COMUNHAO'") === 0,
    "nenhum importado EM_COMUNHAO (sem voto até completar)");
  ok(await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: fin(3) }) === idVN, "a da matrícula 0 entrou com a congregação dela");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (960190, 960191) OR Nome IN (N'Gil Geral', N'Lia Sem Igreja')") === 0, "as sem congregação não entraram (G3)");
  ok(await escalar(`SELECT COUNT(*) FROM ImportacoesMembrosLinhas l JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal
    WHERE l.ImportacaoId = @i AND l.Estado = N'IMPORTADA' AND m.CongregacaoId IS NULL`, { i: id2 }) === 0, "nenhuma ficha importada sem congregação (G3)");
  const xavF = (await q("SELECT Sexo, DataNascimento, EstadoCivil, Email, Telefone, Cpf FROM MembroReferencia WHERE MembroId = @m", { m: fin(13) }))[0];
  ok(xavF.Sexo === null && xavF.DataNascimento === null && xavF.EstadoCivil === null && xavF.Email === null && xavF.Telefone === null && xavF.Cpf === null,
    "os valores estragados ficaram de fora (a pessoa entrou sem eles)", xavF);

  const pend = await q("SELECT MembroId, Tipo, OutroMembroId, Origem, Situacao FROM FichasPendencias WHERE MembroId IN (" + finais.join(",") + ")");
  const deTipo = (t) => pend.filter((p) => p.Tipo === t);
  ok(deTipo("ARROLAMENTO").length === 7 && deTipo("ARROLAMENTO").every((p) => p.Origem === "IMPORTACAO" && p.Situacao === "ABERTA"), "7 pendências ARROLAMENTO, abertas", deTipo("ARROLAMENTO").length);
  ok(deTipo("NUMERO").length === 4 && new Set(deTipo("NUMERO").map((p) => p.MembroId)).size === 4 && deTipo("NUMERO").every((p) => novos.includes(p.MembroId)),
    "4 pendências NUMERO (as 3 da prévia e a da matrícula usada depois)", deTipo("NUMERO").map((p) => p.MembroId));
  const rep = deTipo("REPETIDA").map((p) => `${p.MembroId}>${p.OutroMembroId}`).sort();
  const repEsperado = [`960101>960050`, `960108>960003`, `${fin(5)}>960103`].sort();
  ok(JSON.stringify(rep) === JSON.stringify(repEsperado), "3 pendências REPETIDA: o CPF de depois, o CPF de antes e a repetida no arquivo (o nome repetido fica de fora: #124)", { rep, repEsperado });

  const imp = (await q("SELECT Situacao, ConcluidaEm, Resumo FROM ImportacoesMembros WHERE ImportacaoId = @i", { i: id2 }))[0];
  const res = JSON.parse(imp.Resumo).resultado || {};
  ok(imp.Situacao === "CONCLUIDA" && imp.ConcluidaEm, "a importação concluída");
  ok(res.importadas === 7 && res.fora === 9 && res.numeroNovo === 4 && res.possivelRepetida === 3 && res.semCongregacao === 0, "o resultado final", res);
  const eF = await R(tok.geral());
  const ret = eF.body.retrato || {};
  ok(ret.confirmadaPor === nomeDe9601 && ret.matriculasNovas.total === 4 && ret.matriculasNovas.de === Math.min(...novos) && ret.matriculasNovas.ate === Math.max(...novos),
    "o retrato: quem importou e a faixa das matrículas novas", ret);
  ok(JSON.stringify(ret.porArea) === JSON.stringify([{ area: "Área E2E96", semCongregacao: false, congregacoes: 2, fichas: 7, completas: 0 }]),
    "o retrato: as 7 fichas na Área E2E96, em 2 congregações, nenhuma sem congregação (G3)", ret.porArea);
  ok(JSON.stringify(ret.quadros) === JSON.stringify({ comMatricula: 1, acertar: 4, repetidas: 2 }), "o retrato: os quadros do resultado (1 + 4 + 2 = 7)", ret.quadros);
  const laF = await R(tok.geral(), { acao: "lista", query: { importacaoId: String(id2), filtro: "acertar" } });
  ok(laF.body.itens.every((i) => i.detalhe.prevista === false && i.detalhe.recebe === i.matriculaFinal) && laF.body.total === 4,
    "depois de importada, a lista mostra o número de verdade (as 4, com a da matrícula usada depois)", laF.body.itens.map((i) => i.detalhe));
  ok(await escalar(`SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND (Cpf IS NOT NULL OR Email IS NOT NULL OR Telefone IS NOT NULL OR NomeMae IS NOT NULL
    OR NomePai IS NOT NULL OR DataNascimento IS NOT NULL OR IgrejaArquivo IS NOT NULL OR CongregacaoId IS NOT NULL OR Sexo IS NOT NULL)`, { i: id2 }) === 0,
    "no fim, os dados pessoais das linhas apagados (fica a lista para conferir)");
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Nome IS NOT NULL", { i: id2 }) === 15, "o nome fica para a lista (a linha sem nome não tinha)");

  console.log("== a trilha ==");
  const trilha = await q("SELECT AuditId, Tabela, RegistroId, Acao, UsuarioId, DadosAntes, DadosDepois, HashRegistro FROM AuditLog WHERE AuditId > @a AND Tabela = N'MembroReferencia' ORDER BY AuditId", { a: auditAntes });
  const imps = trilha.filter((t) => t.Acao === "Importou pessoa do sistema pago");
  ok(imps.length === 7 && new Set(imps.map((t) => t.RegistroId)).size === 7, "7 registros 'Importou pessoa do sistema pago'", imps.length);
  ok(!trilha.some((t) => String(t.DadosDepois || "").includes(CPF_B) || String(t.DadosDepois || "").includes(CPF_A)), "a trilha sem o CPF inteiro");
  // a cadeia de hashes: cada registro da tabela confere com o anterior da MESMA tabela
  let cadeiaOk = true;
  for (const t of trilha) {
    const ant = await escalar("SELECT TOP 1 HashRegistro FROM AuditLog WHERE Tabela = N'MembroReferencia' AND AuditId < @a ORDER BY AuditId DESC", { a: t.AuditId });
    const payload = JSON.stringify({ tabela: t.Tabela, registroId: t.RegistroId, acao: t.Acao, usuarioId: t.UsuarioId || null, dadosAntes: t.DadosAntes, dadosDepois: t.DadosDepois });
    if (sha256(payload + (ant || "")) !== t.HashRegistro) cadeiaOk = false;
  }
  ok(cadeiaOk, "a cadeia de hashes da trilha confere");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'ImportacoesMembros' AND RegistroId = @i AND Acao LIKE N'Concluiu%'", { i: id2 }) === 1, "a conclusão na trilha");

  console.log("== uma vez só ==");
  const e2 = await R(tok.geral());
  ok(e2.body.feita === true && e2.body.emAndamento === false && e2.body.importacao.situacao === "CONCLUIDA", "o estado: feita", e2.body);
  const p3 = await R(tok.geral(), { metodo: "POST", acao: "previa", corpo: { texto: ARQUIVO } });
  ok(p3.status === 409 && /uma vez só/.test(p3.body.mensagem), "outra prévia depois de concluída: 409 'é uma vez só'", p3.body);
  ok((await R(tok.geral(), { metodo: "POST", acao: "confirmar", corpo: { importacaoId: id2 } })).status === 409, "confirmar de novo: 409");
  const b9 = await R(tok.geral(), { metodo: "POST", acao: "lote", corpo: { importacaoId: id2 } });
  ok(b9.status === 200 && b9.body.concluida === true && b9.body.importadas === 0, "mais um lote (a tela que chamou de novo): nada entra", b9.body);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE Situacao IN (N'PREVIA', N'IMPORTANDO')") === 0, "nada aberto");

  // #281: quem veio na importação não passa pela fila de cadastros, então não aparece em "Entraram sozinhos em 7 dias"
  const s7 = await chamarRota("PreCadastros/index.js", { metodo: "GET", token: L.sessao(9601, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }),
    binding: {}, query: { caixa: "sozinhos" } });
  ok(s7.status === 200 && s7.body.total === 0 && s7.body.hoje === 0 && await escalar("SELECT COUNT(*) FROM PreCadastros") === 0, "a importação não enche a coluna de quem entrou sozinho", s7.body);

  if (process.env.E2E96_GRAVAR) require("fs").writeFileSync(process.env.E2E96_GRAVAR, JSON.stringify(gravadas, null, 1));
  fim("e2e-96 (a importação dos membros)");
}

// ---- os processos filhos da corrida (cada um com a sua conexão; a ponte do shim é uma conexão só, então Promise.all não prova corrida)
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  await obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  let saida;
  try {
    const { chamarRota } = require("./lib-afm");
    let importadas = 0, concluida = false, voltas = 0, ultimo = null;
    while (!concluida && voltas++ < 20) {
      const r = await chamarRota("ImportacaoMembros/index.js", { metodo: "POST", token: tok.geral(), binding: { acao: "lote" }, corpo: { importacaoId: spec.lotes } });
      ultimo = { status: r.status, body: r.body };
      if (r.status !== 200) break;
      importadas += r.body.importadas || 0;
      concluida = r.body.concluida === true;
    }
    saida = { ok: concluida, importadas, concluida, ultimo };
  } catch (e) { saida = { ok: false, erro: e && e.message }; }
  process.stdout.write("@@RESULTADO@@" + JSON.stringify(saida) + "\n");
  L.shimEncerrar();
}
function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((s, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ n: i, t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exitCode = 1; L.shimEncerrar(); });
