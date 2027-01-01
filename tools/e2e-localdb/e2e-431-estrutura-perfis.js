// e2e-431-estrutura-perfis.js — a Estrutura (FASE 10, módulo 3), F6a: OS PERFIS DE ACESSO DE CADA CARGO (r36-perfis) contra o SQL Server de verdade.
// Só dados de mentira (nomes inventados). Prova:
//  - a leitura: os 10 cargos da lista fixa em 3 níveis, com as marcas de partida da r36 e quantas pessoas estão em cada cargo hoje;
//  - só a Secretaria Geral: a congregação e a área recebem 403; sem a confirmação recente, 428;
//  - salvar troca os módulos e deixa a trilha; vale na hora: a sessão de quem está no cargo cai e a entrada seguinte já traz o perfil novo, com a MESMA
//    senha; salvar o mesmo perfil não derruba ninguém; o cargo da Geral guarda o perfil sem derrubar sessão (o acesso dele segue pela tela de Permissões);
//  - "Quem tem este cargo": quem está no cargo, o lugar e se o acesso já vale.
// Roda sobre a base cenario-433 (desde a F6e; a 432 desde a F6c): `BASE=cenario-433 bash rodar.sh roteiro e2e-431-estrutura-perfis.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-perfis-de-acesso-" + "x".repeat(24);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E431";
const M = { sueli: 997101, abel: 997102, geral: 997103, local: 997104 };
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.44.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E431" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 260)}`;
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
const sessao = (token) => L.auth.getSessao(token);
const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");
const PERFIS = (token, metodo = "GET", id, corpo) => chamarRota("Estrutura/index.js", { metodo, binding: { acao: "perfis", ...(id ? { id: String(id) } : {}) }, token, corpo });
const geral = () => L.GERAL(M.geral, ["estrutura"]);

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const hoje = L.hojeBr();

  // o cenário: Vila Nova, a Sueli 1ª tesoureira com o termo aceito
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997101 AND 997199; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997101 AND 997199; DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E431%'`);
  await q(`INSERT INTO Congregacoes (Nome, Ativa, Numero) VALUES (@n, 1, 731)`, { n: VN });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  for (const [id, nome, sexo] of [[M.sueli, "Sueli Rocha E2E431", "F"], [M.abel, "Abel Nogueira E2E431", "M"], [M.geral, "Ester Moraes E2E431", "F"], [M.local, "Rute Sales E2E431", "F"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2015-01-01')`, { id, n: nome, c: vn, s: sexo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { tes: await cargo("CONGREGACAO", "Tesoureiro"), tesGeral: await cargo("GERAL", "Tesoureiro Geral"), secg: await cargo("GERAL", "Secretário Geral") };

  console.log("== a leitura: os 23 cargos; os da congregação e da área com as marcas da r36, os da Geral com o papel de cada um (#242) ==");
  const ler = await PERFIS(geral());
  // os departamentos (a 530) e as despesas (a 507) têm o roteiro deles (e2e-530 e e2e-218c): aqui, só a lista da r36, com as duas no banco ou sem elas
  const semDepartamentos = (r) => ((r.body && r.body.grupos) || []).map((g) => ({ ...g, cargos: g.cargos.filter((c) => !/ (local|de área|geral) da /.test(c.nome))
    .map((c) => ({ ...c, modulos: c.modulos.filter((m) => !["deptos", "despesas", "despesas_ver", "fin_totais"].includes(m)) })) }));
  const grupos = semDepartamentos(ler);
  const achar = (nome) => grupos.flatMap((g) => g.cargos).find((c) => c.nome === nome);
  ok(ler.status === 200 && grupos.map((g) => g.nivel).join(",") === "CONGREGACAO,AREA,GERAL" && grupos.map((g) => g.cargos.length).join(",") === "4,3,16",
    "os 23 cargos da lista fixa em 3 níveis (4, 3 e 16), na ordem da tela", resumo(ler));
  ok(achar("Tesoureiro").modulos.join(",") === "financeiro" && achar("Dirigente").modulos.join(",") === "membros,estrutura"
    && achar("Presidente").modulos.join(",") === "membros,financeiro,estrutura" && achar("Secretário Geral").modulos.join(",") === "membros,estrutura"
    && achar("Tesoureiro Geral").modulos.join(",") === "financeiro",
  "as marcas de partida da r36 (na ordem membros, financeiro, estrutura); o Presidente com os três, o Secretário Geral sem o Financeiro inteiro (09/12)", JSON.stringify(grupos.flatMap((g) => g.cargos).map((c) => [c.nome, c.modulos])));
  ok(achar("Secretário Geral").soVe.join(",") === "financeiro" && achar("Presidente").soVe.length === 0 && achar("Tesoureiro Geral").soVe.length === 0
    && achar("Dirigente").soVe.length === 0, "só o Secretário Geral só VÊ o Financeiro (decisão de 09/12/2026); o Presidente e os outros cargos, nada de só ver",
  JSON.stringify(grupos.flatMap((g) => g.cargos).map((c) => [c.nome, c.soVe])));
  const secgFin = await PERFIS(geral(), "POST", K.secg, { modulos: ["membros", "financeiro", "estrutura"] });
  const secgDepois = await PERFIS(geral());
  const secgAinda = semDepartamentos(secgDepois).flatMap((g) => g.cargos).find((c) => c.nome === "Secretário Geral");
  ok(secgFin.status === 409 && /papel “Secretário Geral”/.test(secgFin.body.mensagem) && secgAinda && secgAinda.modulos.join(",") === "membros,estrutura",
    "pôr o Financeiro inteiro no Secretário Geral: 409, nada muda", resumo(secgFin));

  console.log("== só a Secretaria Geral ==");
  const loc = await PERFIS(L.LIDER(M.local, ["estrutura"], [VN]));
  const area = await PERFIS(L.LIDER(M.local, ["estrutura"], [VN], "AREA"));
  const locPost = await PERFIS(L.LIDER(M.local, ["estrutura"], [VN]), "POST", K.tes, { modulos: ["membros"] });
  ok(loc.status === 403 && area.status === 403 && locPost.status === 403, "a congregação e a área: 403 (ler e salvar)", `${resumo(loc)} | ${resumo(locPost)}`);
  const velho = L.auth.reassinarSessao({ membroId: M.geral, via: "SENHA", fator: { via: "CHAVE", em: Date.now() - 11 * 60 * 1000 }, nivel: "GLOBAL",
    escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] });
  const sem = await PERFIS(velho, "POST", K.tes, { modulos: ["membros"] });
  ok(sem.status === 428 && sem.body.confirmarCom === "SENHA" && achar("Tesoureiro").modulos.join(",") === "financeiro", "a confirmação passou de 10 minutos: 428, nada muda",
    resumo(sem));

  console.log("== a Sueli no cargo, com o termo aceito ==");
  await senhas.gravarSenha(pool, M.sueli, "Senha da Sueli E2E431");
  const posse = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.LIDER(M.abel, ["estrutura"], [VN]),
    corpo: { cargoId: K.tes, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.sueli, inicio: hoje } });
  const termo = await escalar("SELECT TermoId FROM EstruturaTermos WHERE MandatoId = @m", { m: posse.body.mandatoId });
  const e1 = await entrar(M.sueli, "Senha da Sueli E2E431");
  const ac = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termo) }, token: e1.body.token,
    corpo: { frase: true, senha: "Senha da Sueli E2E431" }, headers: ip() });
  const s1 = ac.body.entrada ? sessao(ac.body.entrada.token) : null;
  ok(posse.status === 201 && ac.status === 200 && doCargo(s1).length === 1 && JSON.stringify(doCargo(s1)[0].permissoes.filter((p) => p !== "despesas")) === JSON.stringify(["financeiro"]),
    "a Sueli aceita o termo de 1ª tesoureira: o acesso do cargo com o financeiro", `${resumo(posse)} | ${resumo(ac)}`);
  const lerDeNovo = await PERFIS(geral());
  const tes = lerDeNovo.body.grupos.flatMap((g) => g.cargos).find((c) => c.nome === "Tesoureiro");
  ok(tes.pessoas >= 1, "o tesoureiro conta a Sueli entre as pessoas no cargo", JSON.stringify(tes));
  const quem = await PERFIS(geral(), "GET", K.tes);
  const linha = ((quem.body && quem.body.pessoas) || []).find((p) => /Sueli Rocha E2E431/.test(p.nome));
  ok(quem.status === 200 && !!linha && linha.rotulo === "1º tesoureiro" && linha.lugar === VN && linha.numero === 731 && linha.valendo === true,
    "quem tem este cargo: a Sueli, 1ª tesoureira de Vila Nova, com o acesso valendo", resumo(quem));
  ok((await PERFIS(geral(), "GET", 999999)).status === 404, "o cargo que não existe: 404");

  console.log("== salvar: vale na hora ==");
  const hashAntes = await escalar("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m: M.sueli });
  const salvo = await PERFIS(geral(), "POST", K.tes, { modulos: ["membros", "financeiro"] });
  ok(salvo.status === 200 && salvo.body.mudou === true && salvo.body.sessoesEncerradas >= 1 && salvo.body.cargo.modulos.join(",") === "membros,financeiro",
    "a Geral liga o Membros no tesoureiro: salvo, e as sessões de quem está no cargo caem", resumo(salvo));
  ok(!sessao(ac.body.entrada.token), "a sessão de antes da Sueli caiu");
  const e2 = await entrar(M.sueli, "Senha da Sueli E2E431");
  const s2 = sessao(e2.body.token);
  ok(e2.body.sucesso === true && doCargo(s2).length === 1 && JSON.stringify(doCargo(s2)[0].permissoes) === JSON.stringify(["pessoas", "financeiro"])
    && (await escalar("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m: M.sueli })) === hashAntes,
  "ela entra de novo com a MESMA senha e o acesso já traz o perfil novo (membros e financeiro, só Vila Nova)", JSON.stringify(doCargo(s2)));
  const trilha = await L.um(`SELECT TOP 1 DadosAntes, DadosDepois, UsuarioId FROM AuditLog WHERE Tabela = N'EstruturaPerfis' AND RegistroId = @c ORDER BY AuditId DESC`, { c: K.tes });
  ok(!!trilha && /"financeiro"/.test(trilha.DadosAntes) && /"membros","financeiro"/.test(trilha.DadosDepois) && trilha.UsuarioId === M.geral,
    "a trilha guarda o antes, o depois e quem mudou", trilha && `${trilha.DadosAntes} → ${trilha.DadosDepois}`);
  const igual = await PERFIS(geral(), "POST", K.tes, { modulos: ["membros", "financeiro"] });
  ok(igual.status === 200 && igual.body.mudou === false && igual.body.sessoesEncerradas === 0 && !!sessao(e2.body.token),
    "salvar o mesmo perfil não muda nada nem derruba ninguém", resumo(igual));
  const nada = await PERFIS(geral(), "POST", K.tes, { modulos: [] });
  const e3 = await entrar(M.sueli, "Senha da Sueli E2E431");
  ok(nada.status === 200 && (await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE CargoId = @c", { c: K.tes })) === 0 && e3.body.sucesso === true
    && doCargo(sessao(e3.body.token)).length === 0, "sem módulo nenhum, o cargo não dá acesso pelo sistema: ela entra como membro", resumo(e3));

  console.log("== o cargo da Geral ==");
  const marcasDoTesGeral = await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE CargoId = @c", { c: K.tesGeral });
  const g = await PERFIS(geral(), "POST", K.tesGeral, { modulos: ["financeiro", "estrutura"] });
  ok(g.status === 409 && /papel “Tesoureiro”, em Permissões/.test(g.body.mensagem) && (await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE CargoId = @c", { c: K.tesGeral })) === marcasDoTesGeral,
    "o Tesoureiro Geral: o acesso vem do papel, a Estrutura recusa e nada muda (#242)", resumo(g));
}

principal().then(() => L.fim("e2e-431 (a Estrutura: os perfis de acesso)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
