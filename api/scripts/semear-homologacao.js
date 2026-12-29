// Semeia dados FICTÍCIOS no banco de HOMOLOGAÇÃO (vD.3, 07/10/2026).
//
// Uso: SQL_CONNECTION_STRING=<conexão do ieadespa-homolog> node scripts/semear-homologacao.js
//      (o fluxo do PR de homologação roda isto logo depois das migrações, com o segredo
//       AZURE_SQL_CONNECTION_STRING_HOMOLOG; ver .github/workflows/azure-static-web-apps-white-grass-*.yml)
//
// TRAVA: só roda se a conexão apontar para um banco cujo nome contém "homolog" — nunca na
// produção, onde todo dado é real e intocável (seção 2.4 do README).
//
// Idempotente: cada peça fictícia tem uma marca ("Fictícia", matrículas 900001+, slug "fict-…")
// e só é criada se ainda não existir. Não apaga nada.
//
// O que cria (o suficiente para alguém — ou uma sessão de IA — entrar e percorrer o sistema):
//   - 1 Área ("Área Fictícia") com 3 congregações ("Fictícia - Alfa/Beta/Gama"), ligadas à área;
//   - 60 pessoas (matrículas 900001 a 900060), distribuídas nas 3 congregações, com idade,
//     admissão, batismo, estado civil, telefone e e-mail fictícios; 1 em cada 5 é menor (congregado);
//   - 20 dizimistas (adultos);
//   - lideranças com senha (a mesma para todos, "Homolog@2026" — ou SEED_SENHA): dirigente e
//     tesoureiro local de cada congregação e um pastor de área. Os papéis "Dirigente de
//     Congregação" e "Pastor de Área" são criados se não existirem.
// Lançamentos de tesouraria, EBD, escalas etc. ficam para serem gerados pelas próprias telas/API
// (as regras de termo, categoria e fechamento são do app, não deste script).
const crypto = require("crypto");
const sql = require("mssql");

const SENHA = process.env.SEED_SENHA || "Homolog@2026";
const BASE_MATRICULA = 900000;

function hashSenha(senha) {
  // Mesmo formato de api/shared/auth.js (que não é carregado aqui porque exige AUTH_SECRET).
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(String(senha), salt, 64).toString("hex")}`;
}

const NOMES = ["Ana", "Bruno", "Carla", "Daniel", "Elisa", "Fábio", "Gabriela", "Heitor", "Isabela", "João", "Karen", "Lucas", "Marina", "Nelson", "Olívia", "Paulo", "Quitéria", "Rafael", "Sandra", "Tiago"];
const SOBRENOMES = ["Fictício", "de Teste", "Exemplo", "da Homologação", "Simulado", "Amostra"];
const nomeDe = (i) => `${NOMES[i % NOMES.length]} ${SOBRENOMES[Math.floor(i / NOMES.length) % SOBRENOMES.length]} ${String(i + 1).padStart(2, "0")}`;
const dataAnosAtras = (anos, dia) => { const d = new Date(Date.UTC(2026, 9, 7)); d.setUTCFullYear(d.getUTCFullYear() - anos); d.setUTCDate(1 + (dia % 27)); return d.toISOString().slice(0, 10); };

async function main() {
  const conexao = process.env.SQL_CONNECTION_STRING;
  if (!conexao) { console.error("Defina SQL_CONNECTION_STRING."); process.exit(1); }
  const banco = (conexao.match(/(?:Initial Catalog|Database)=([^;]+)/i) || [])[1] || "";
  if (!/homolog/i.test(banco)) { console.error(`TRAVA: o banco da conexão é "${banco || "?"}", não é de homologação. Nada feito.`); process.exit(2); }

  const pool = await sql.connect(conexao);
  const q = (texto, entradas = {}) => { const r = pool.request(); for (const [k, v] of Object.entries(entradas)) r.input(k, v); return r.query(texto); };
  const escalar = async (texto, entradas) => { const r = await q(texto, entradas); return r.recordset[0] ? Object.values(r.recordset[0])[0] : null; };
  const lerUma = async (texto, entradas) => { const r = await q(texto, entradas); return r.recordset[0] || null; };
  const feito = [];

  // 1) Área
  let areaId = await escalar("SELECT AreaId FROM dbo.Areas WHERE Nome = @n", { n: "Área Fictícia (homologação)" });
  if (!areaId) { areaId = await escalar("INSERT INTO dbo.Areas (Nome, Ativa, AtivadaEm) OUTPUT INSERTED.AreaId VALUES (@n, 1, '2026-01-01')", { n: "Área Fictícia (homologação)" }); feito.push("área"); }

  // 2) Congregações
  const congs = [];
  for (const [i, nome] of ["Alfa", "Beta", "Gama"].entries()) {
    const nomeCompleto = `Fictícia - ${nome}`;
    let id = await escalar("SELECT CongregacaoId FROM dbo.Congregacoes WHERE Nome = @n", { n: nomeCompleto });
    if (!id) {
      id = await escalar(
        "INSERT INTO dbo.Congregacoes (Nome, Ativa, AreaId, Slug, Endereco, Bairro, Cidade, Estado, Horarios, FundacaoAno) OUTPUT INSERTED.CongregacaoId VALUES (@n, 1, @a, @s, @e, @b, 'Parauapebas', 'PA', 'Dom 19h · Qua 19h30', @f)",
        { n: nomeCompleto, a: areaId, s: `fict-${nome.toLowerCase()}`, e: `Rua Fictícia, ${100 + i * 10}`, b: `Bairro ${nome}`, f: 2000 + i },
      );
      feito.push(`congregação ${nome}`);
    }
    const vinculo = await escalar("SELECT COUNT(*) FROM dbo.VinculoCongregacaoArea WHERE CongregacaoId = @c AND AreaId = @a AND DataFim IS NULL", { c: id, a: areaId });
    if (!vinculo) await q("INSERT INTO dbo.VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c, @a, '2026-01-01')", { c: id, a: areaId });
    congs.push({ id, nome });
  }

  // 3) Pessoas
  let pessoasCriadas = 0;
  const adultos = [];
  for (let i = 0; i < 60; i++) {
    const matricula = BASE_MATRICULA + i + 1;
    const cong = congs[i % congs.length];
    const menor = i % 5 === 4;
    const idade = menor ? 8 + (i % 9) : 18 + ((i * 7) % 60);
    adultos.push(...(menor ? [] : [{ matricula, cong }]));
    const existe = await escalar("SELECT COUNT(*) FROM dbo.MembroReferencia WHERE MembroId = @m", { m: matricula });
    if (existe) continue;
    await q(
      `INSERT INTO dbo.MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, DataBatismo, EstadoCivil, Telefone, Email, DizimistaFiel)
       VALUES (@m, @n, @c, 'ATIVO', @s, @nasc, @adm, @bat, @ec, @tel, @mail, @dz)`,
      {
        m: matricula, n: nomeDe(i), c: cong.id, s: menor ? "CONGREGADO" : "EM_COMUNHAO",
        nasc: dataAnosAtras(idade, i), adm: dataAnosAtras(Math.min(idade - (menor ? 0 : 12), 10), i + 3), bat: menor ? null : dataAnosAtras(Math.min(idade - 12, 8), i + 5),
        ec: menor ? "SOLTEIRO" : ["SOLTEIRO", "CASADO", "VIUVO", "DIVORCIADO"][i % 4], tel: `(94) 9${String(8000000 + i * 1237).slice(0, 4)}-${String(1000 + i * 37).slice(-4)}`,
        mail: `pessoa${i + 1}@exemplo.com`, dz: menor ? null : i % 3 === 0,
      },
    );
    pessoasCriadas++;
  }
  if (pessoasCriadas) feito.push(`${pessoasCriadas} pessoas`);

  // 4) Dizimistas (20 adultos)
  let dizimistas = 0;
  for (const { matricula, cong } of adultos.slice(0, 20)) {
    const existe = await escalar("SELECT COUNT(*) FROM dbo.Dizimistas WHERE MembroId = @m", { m: matricula });
    if (existe) continue;
    const nome = await escalar("SELECT Nome FROM dbo.MembroReferencia WHERE MembroId = @m", { m: matricula });
    await q("INSERT INTO dbo.Dizimistas (CongregacaoId, Nome, MembroId, Ativo) VALUES (@c, @n, @m, 1)", { c: cong.id, n: nome, m: matricula });
    dizimistas++;
  }
  if (dizimistas) feito.push(`${dizimistas} dizimistas`);

  // 5) Papéis e lideranças
  // Papel criado se faltar; se já existe, garante que tem ao menos as permissões listadas (só acrescenta — é o banco
  // de homologação, e as telas que a revisão automática abre precisam dessas permissões nos fictícios).
  const papel = async (nome, nivel, permissoes) => {
    const linha = await lerUma("SELECT PapelId, Permissoes FROM dbo.Papeis WHERE Nome = @n", { n: nome });
    if (!linha) { const id = await escalar("INSERT INTO dbo.Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes }); feito.push(`papel ${nome}`); return id; }
    const atuais = String(linha.Permissoes || "").split(",").map((s) => s.trim()).filter(Boolean);
    const faltam = permissoes.split(",").filter((p) => !atuais.includes(p));
    if (faltam.length) { await q("UPDATE dbo.Papeis SET Permissoes = @p WHERE PapelId = @id", { p: [...atuais, ...faltam].join(","), id: linha.PapelId }); feito.push(`papel ${nome}: +${faltam.join(",")}`); }
    return linha.PapelId;
  };
  const papelDirigente = await papel("Dirigente de Congregação", "CONGREGACAO", "reunioes,pessoas,relatorios,escalas");
  const papelTesoureiro = await papel("Tesoureiro Local", "CONGREGACAO", "financeiro");
  // psc_gestao, calendario_secretaria, canais_gestao, eventos_gestao, ebd_gestao: as telas que viraram módulos na vD.2 — o pastor
  // fictício abre cada uma de verdade na homologação (prova em navegador de cada módulo extraído). Sem "disciplina": desde a #142 (09/12/2026) ela é só
  // da Geral, e esta função só ACRESCENTA permissões (devolveria ao papel a disciplina que a migração 303 tirou)
  const papelPastorArea = await papel("Pastor de Área", "AREA", "reunioes,pessoas,relatorios,psc_gestao,calendario_secretaria,canais_gestao,eventos_gestao,ebd_gestao,consagracoes,relatorios_departamentais,assistencia_social,habilitacao_voluntarios,conquistas_gestao,trilhas_gestao,escalas");
  const lideranca = async (matricula, papelId, escopoTipo, escopoId, rotulo) => {
    const existe = await escalar("SELECT COUNT(*) FROM dbo.Lideranca WHERE MembroId = @m AND PapelId = @p", { m: matricula, p: papelId });
    if (existe) return;
    await q("INSERT INTO dbo.Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, @h)", { m: matricula, p: papelId, t: escopoTipo, e: escopoId, h: hashSenha(SENHA) });
    feito.push(rotulo);
  };
  // dirigente = 1º adulto de cada congregação; tesoureiro = 2º; pastor de área = 3º adulto da Alfa
  for (const cong of congs) {
    const daCong = adultos.filter((a) => a.cong.id === cong.id);
    if (daCong[0]) await lideranca(daCong[0].matricula, papelDirigente, "CONGREGACAO", cong.id, `dirigente ${cong.nome} (matrícula ${daCong[0].matricula})`);
    if (daCong[1]) await lideranca(daCong[1].matricula, papelTesoureiro, "CONGREGACAO", cong.id, `tesoureiro ${cong.nome} (matrícula ${daCong[1].matricula})`);
  }
  const terceiroAlfa = adultos.filter((a) => a.cong.id === congs[0].id)[2];
  if (terceiroAlfa) await lideranca(terceiroAlfa.matricula, papelPastorArea, "AREA", areaId, `pastor de área (matrícula ${terceiroAlfa.matricula})`);
  // v7.6: um login do NÍVEL GERAL fictício (Secretário Geral, o 4º adulto da Alfa). As abas "Setores Técnicos" e "Vistoria de Antecedentes" só existem para o nível
  // geral (as três permissões são da Diretoria Executiva), e a prova em navegador precisa abri-las de verdade. Sem e-mail, como o pastor: entra sem segunda etapa.
  const quartoAlfa = adultos.filter((a) => a.cong.id === congs[0].id)[3];
  if (quartoAlfa) {
    const papelSecretarioGeral = await papel("Secretário Geral", "GLOBAL", "setores_tecnicos,setores_ratificacao,vistoria_antecedentes,habilitacao_voluntarios,escalas");
    await lideranca(quartoAlfa.matricula, papelSecretarioGeral, "GLOBAL", null, `secretário geral (matrícula ${quartoAlfa.matricula})`);
    await q("UPDATE dbo.MembroReferencia SET Email = NULL WHERE MembroId = @m AND Email IS NOT NULL", { m: quartoAlfa.matricula });
  }
  // v7.7: um ministério infantil fictício (equipe com contato com menores) com cinco voluntários, cada um numa situação — em dia (2), certidão vencida, sem treinamento e sem a
  // política aceita —, para a prova em navegador abrir o painel de conformidade e para o responsável explorar a tela. Só cria se a equipe ainda não existe; fail-soft: uma
  // falha aqui nunca derruba a semeadura nem o deploy.
  try {
    const alfa = adultos.filter((a) => a.cong.id === congs[0].id);
    const NOME_EQUIPE = "Ministério Infantil (fictício)";
    if (alfa.length >= 9 && quartoAlfa && !(await escalar("SELECT EquipeId FROM dbo.EscalasEquipes WHERE Nome = @n AND CongregacaoId = @c", { n: NOME_EQUIPE, c: congs[0].id }))) {
      const crypto = require("crypto");
      const { POLITICA_HASH, POLITICA_VERSAO } = require("../shared/ministerioMenores");
      const equipeId = await escalar("INSERT INTO dbo.EscalasEquipes (Nome, CongregacaoId, LiderMembroId, ContatoComMenores, FaixaEtariaMenores) OUTPUT INSERTED.EquipeId VALUES (@n, @c, @l, 1, 'MATERNAL')",
        { n: NOME_EQUIPE, c: congs[0].id, l: alfa[2].matricula });
      const dias = (n) => new Date(Date.now() - n * 86400000);
      const hash = (texto) => crypto.createHash("sha256").update(texto).digest("hex");
      const voluntarios = [
        { a: alfa[4], certidao: 20, treino: 90, politica: true }, { a: alfa[5], certidao: 25, treino: 120, politica: true },
        { a: alfa[6], certidao: 230, treino: 90, politica: true }, { a: alfa[7], certidao: 20, treino: null, politica: true }, { a: alfa[8], certidao: 20, treino: 90, politica: false }
      ];
      for (const v of voluntarios) {
        const m = v.a.matricula;
        await q("INSERT INTO dbo.EscalasEquipeMembros (EquipeId, MembroId) VALUES (@e, @m)", { e: equipeId, m });
        await q(`INSERT INTO dbo.VoluntariosHabilitacao (MembroId, CongregacaoId, EtapaFichaInscricaoEm, EtapaReferenciasEm, EtapaEntrevistaEm, EtapaAntecedentesEm, EtapaTreinamentoEm, EtapaTermoAssinadoEm, Status, AptoDesde, AptoValidoAte, FichaAtualizadaEm)
                VALUES (@m, @c, @f, @f, @f, @f, @t, @f, 'APTO', @f, @v, @fa)`, { m, c: congs[0].id, f: dias(200), t: v.treino === null ? null : dias(v.treino), v: new Date(Date.now() + 500 * 86400000), fa: dias(30) });
        const vid = await escalar(`INSERT INTO dbo.VistoriasAntecedentes (MembroId, Motivo, Funcao, ComVulneraveis, DataVerificacao, Resultado, Parecer, DestinoOriginal, AssinadaPorMembroId)
                OUTPUT INSERTED.VistoriaId VALUES (@m, 'INVESTIDURA', N'Ministério infantil (fictício)', 1, @d, 'SEM_RESTRICAO', N'Certidões sem apontamentos (dado fictício de homologação).', 'DEVOLVIDO', @por)`, { m, d: dias(v.certidao).toISOString().slice(0, 10), por: quartoAlfa.matricula });
        for (const tipo of ["ANTECEDENTES_FEDERAL", "ANTECEDENTES_ESTADUAL"]) await q("INSERT INTO dbo.VistoriasDocumentos (VistoriaId, Tipo, HashSha256, DataEmissao) VALUES (@v, @t, @h, @d)", { v: vid, t: tipo, h: hash(`homolog-${m}-${tipo}`), d: dias(v.certidao).toISOString().slice(0, 10) });
        if (v.politica) await q("INSERT INTO dbo.MinisterioMenoresPoliticaAceites (MembroId, Versao, TextoHash, Forma, EnderecoIp) VALUES (@m, @v, @h, 'CLICKWRAP', N'anonimizado')", { m, v: POLITICA_VERSAO, h: POLITICA_HASH });
      }
      feito.push(`ministério infantil fictício com ${voluntarios.length} voluntários (v7.7)`);
    }
  } catch (e) { console.log("(ministério infantil: " + e.message.slice(0, 160) + ")"); }
  // vD.4: o pastor de área fictício fica SEM e-mail de propósito — é com ele que a prova em navegador cadastra a chave de acesso
  // (sem chave e sem e-mail a senha certa entra com aviso; depois do cadastro, a entrada passa a exigir a chave). Os demais têm e-mail
  // (@exemplo.com) e mostram o caminho do código.
  if (terceiroAlfa) await q("UPDATE dbo.MembroReferencia SET Email = NULL WHERE MembroId = @m AND Email IS NOT NULL", { m: terceiroAlfa.matricula });
  // Login novo (#120, 03/12/2026): a senha própria e os erros de entrada dos fictícios zerados a cada semeadura — quem trocou a senha de um fictício (ou
  // o bloqueou de tanto errar) não trava a prova seguinte; a senha de semeadura do cargo volta a valer na passagem (vira a senha própria na 1ª entrada).
  try {
    const temSenhas = await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = 'SenhasPessoa'");
    if (temSenhas) {
      const r2 = await q("DELETE FROM dbo.SenhasPessoa WHERE MembroId BETWEEN 900001 AND 900060");
      await q("DELETE FROM dbo.AcessoTentativas WHERE MembroId BETWEEN 900001 AND 900060");
      if (r2.rowsAffected[0]) feito.push(`${r2.rowsAffected[0]} senha(s) própria(s) dos fictícios zerada(s)`);
    }
  } catch (e) { console.log("(senhas dos fictícios: " + e.message.slice(0, 80) + ")"); }
  // vD.4: chaves de acesso dos fictícios zeradas a cada semeadura — a prova em navegador cadastra uma chave num autenticador
  // VIRTUAL que some com a sessão; sem isto o pastor (sem e-mail) ficaria trancado fora na rodada seguinte.
  try {
    const r1 = await q("UPDATE dbo.ChavesAcesso SET Ativa = 0, RemovidaEm = SYSUTCDATETIME() WHERE MembroId BETWEEN 900001 AND 900060 AND Ativa = 1");
    await q("DELETE FROM dbo.DesafiosWebAuthn WHERE MembroId BETWEEN 900001 AND 900060");
    if (r1.rowsAffected[0]) feito.push(`${r1.rowsAffected[0]} chave(s) de acesso dos fictícios zerada(s)`);
  } catch (e) { console.log("(chaves de acesso: " + e.message.slice(0, 80) + ")"); }

  // FASE 10, Financeiro novo (incremento 1b, 22/11/2026): os BLOCOS DE RECIBO fictícios, pelas mesmas funções da rota (shared/finBlocosDb.js) —
  // o lote da gráfica série 2026 (70.001 a 80.000 = 200 blocos de 50; o número de cada bloco sai da 1ª folha), a chegada das primeiras 5.000
  // folhas, 2 blocos entregues a cada congregação fictícia e algumas folhas com destino no 1º bloco da Alfa (para "Em uso" e "Esperando").
  try {
    const temFin = await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = 'FinLotesGrafica'");
    const jaTem = temFin ? await escalar("SELECT COUNT(*) FROM dbo.FinLotesGrafica WHERE Serie = 2026 AND PrimeiraFolha = 70001") : 1;
    const por = quartoAlfa && quartoAlfa.matricula;
    if (!jaTem && por) {
      const finDb = require("../shared/finBlocosDb");
      const lote = await finDb.cadastrarLote(pool, { dados: { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 }, por });
      if (!lote.sucesso) throw new Error(lote.mensagem);
      const loteId = await escalar("SELECT LoteId FROM dbo.FinLotesGrafica WHERE Serie = 2026 AND PrimeiraFolha = 70001");
      const chegada = await finDb.registrarChegada(pool, { loteId, ateFolha: 75000, data: "2026-10-28", por });
      if (!chegada.sucesso) throw new Error(chegada.mensagem);
      let primeira = 70051;
      for (const c of congs) for (let k = 0; k < 2; k++, primeira += 50) {
        const r = await finDb.entregar(pool, { primeiraFolha: primeira, congregacaoId: c.id, pessoa: { nome: `Tesouraria ${c.nome}` }, data: "2026-11-02", por });
        if (!r.sucesso) throw new Error(r.mensagem);
      }
      const blocoAlfa = await escalar("SELECT BlocoId FROM dbo.FinBlocos WHERE PrimeiraFolha = 70051");
      for (let f = 70051; f <= 70088; f++) {
        const destino = f === 70067 ? "CANCELADA" : f === 70079 ? "ARRANCADA" : "LANCADA";
        // a folha guarda a entrega que a usou (a regra de 24/11/2026: FinFolhas.SaidaId, a saída do bloco no livro)
        await q("INSERT INTO dbo.FinFolhas (BlocoId, Folha, Destino, Observacao, RegistradoPor, SaidaId) SELECT @b, @f, @d, @o, @p, (SELECT TOP 1 RegistroId FROM dbo.FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = @b ORDER BY RegistroId DESC)",
          { b: blocoAlfa, f, d: destino, o: destino === "LANCADA" ? null : "Dado fictício de homologação", p: por });
      }
      feito.push("blocos de recibo fictícios (lote 2026 de 200 blocos, 100 chegaram, 6 entregues, 38 folhas com destino)");
    }
  } catch (e) { console.log("(blocos de recibo: " + e.message.slice(0, 160) + ")"); }
  // 29/12/2026 (só no ramo homolog): TODA congregação ativa com folha em branco para lançar. Sem bloco entregue a planilha não abre folha nenhuma, e só as três
  // fictícias tinham bloco (as da massa grande, não). Quem não tem bloco com folha livre recebe um do mesmo lote, pela função da rota; quem já tem fica como está.
  try {
    const por = quartoAlfa && quartoAlfa.matricula;
    const lote = await lerUma("SELECT LoteId, UltimaFolha FROM dbo.FinLotesGrafica WHERE Serie = 2026 AND PrimeiraFolha = 70001");
    const semFolha = lote && por ? (await q(`SELECT c.CongregacaoId, c.Nome FROM dbo.Congregacoes c WHERE c.Ativa = 1 AND NOT EXISTS (
        SELECT 1 FROM dbo.FinBlocos b WHERE b.CongregacaoId = c.CongregacaoId AND b.Situacao = 'ENTREGUE'
          AND NOT EXISTS (SELECT 1 FROM dbo.FinFolhas f WHERE f.BlocoId = b.BlocoId AND f.Folha = b.UltimaFolha))
      ORDER BY c.CongregacaoId`)).recordset : [];
    if (semFolha.length) {
      const finDb = require("../shared/finBlocosDb");
      // os blocos do lote que chegaram e nunca saíram da Geral (o 1º, da folha 70.001, fica lá de exemplo)
      const naGeral = async () => (await q(`SELECT b.PrimeiraFolha FROM dbo.FinBlocos b WHERE b.LoteId = @l AND b.PrimeiraFolha > 70050 AND b.Situacao = 'NA_GERAL' AND b.ChegouEm IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM dbo.FinLivroBlocos s WHERE s.Tipo = 'SAIDA' AND s.BlocoId = b.BlocoId) ORDER BY b.PrimeiraFolha`, { l: lote.LoteId })).recordset;
      let livres = await naGeral();
      if (livres.length < semFolha.length) {
        const chegada = await finDb.registrarChegada(pool, { loteId: lote.LoteId, ateFolha: lote.UltimaFolha, por });
        if (!chegada.sucesso) throw new Error(chegada.mensagem);
        livres = await naGeral();
      }
      let entregues = 0;
      for (const [i, c] of semFolha.slice(0, livres.length).entries()) {
        const r = await finDb.entregar(pool, { primeiraFolha: livres[i].PrimeiraFolha, congregacaoId: c.CongregacaoId, pessoa: { nome: "Tesouraria (fictícia)" }, por });
        if (!r.sucesso) throw new Error(`${c.Nome}: ${r.mensagem}`);
        entregues++;
      }
      feito.push(`${entregues} bloco(s) entregue(s) a congregações sem folha em branco${entregues < semFolha.length ? ` (faltaram blocos para ${semFolha.length - entregues})` : ""}`);
    }
  } catch (e) { console.log("(blocos para todas as congregações: " + e.message.slice(0, 160) + ")"); }

  await pool.close();
  console.log(feito.length ? `Semeado em "${banco}": ${feito.join("; ")}.` : `Nada a criar em "${banco}": a massa fictícia já existia.`);
  console.log(`Acessos fictícios (senha ${process.env.SEED_SENHA ? "de SEED_SENHA" : "padrão do script"}): dirigentes/tesoureiros = 1º e 2º adulto de cada congregação; pastor de área = 3º adulto da Alfa (900007); secretário geral (nível geral) = 4º adulto da Alfa (900013). Matrículas de ${BASE_MATRICULA + 1} a ${BASE_MATRICULA + 60}.`);
}

main().catch((e) => { console.error("ERRO ao semear:", e.message); process.exit(1); });
