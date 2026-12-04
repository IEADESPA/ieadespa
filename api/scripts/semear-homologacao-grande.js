// Semeia uma MASSA GRANDE de dados FICTÍCIOS no banco de HOMOLOGAÇÃO (v10.1, 11/11/2026): uma igreja grande inteira, para o raio-x
// rodar sobre volume de verdade e para "entrar como" cada papel. Complementa (não substitui) o semeador pequeno, semear-homologacao.js.
//
// USO
//   Homologação:  SQL_CONNECTION_STRING=<conexão do ieadespa-homolog> node scripts/semear-homologacao-grande.js [opções]
//   LocalDB (prova, pelo equipamento tools/e2e-localdb):
//       cd tools/e2e-localdb && E2E_LOCALDB=1 node -r ./shim-mssql.js ../../api/scripts/semear-homologacao-grande.js [opções]
//
// OPÇÕES
//   (nenhuma)               cria o que falta (todas as etapas); rodar de novo NÃO duplica nada
//   --apagar                remove SÓ o que este gerador cria (pelas marcas abaixo), numa transação; nada mais
//   --contar                só conta as linhas fictícias por tabela
//   --etapas=a,b            só estas etapas, na ordem fixa: territorio, membros, lideranca, reunioes, financeiro, prestacoes, distritos,
//                           relatorios, psc, ebd, escalas, calendario, cuidado, missoes, expansao, entidades, ministerio,
//                           seguranca, consentimentos, enquetes, campanhas, comunicacao, conquistas, menores, protecao, crise,
//                           identidade, prebenda, conciliacao
//   --semente=N             semente do gerador pseudoaleatório (padrão 20261111): a MESMA semente gera a MESMA massa
//   --data-base=AAAA-MM-DD  o "hoje" da massa (padrão 2026-11-08, um domingo): idades, datas, o mês aberto da tesouraria e a EBD
//   --membros=N             tamanho aproximado da igreja (padrão 5000; mínimo 1500)
//   --meses=N               meses fechados da tesouraria antes do mês da data-base (padrão 36)
//   --ebd-domingos=N        domingos de chamada da EBD até a data-base (padrão 52)
//   SEED_SENHA              senha de todos os logins de teste (padrão: a mesma do semeador pequeno)
//   Para "atualizar" a massa para outra data: --apagar e rodar de novo com --data-base nova (rodar por cima só completa o que falta).
//
// TRAVA (igual à do semeador pequeno): só roda se o banco da conexão tem "homolog" no nome — conferido na cadeia de conexão E no
// DB_NAME() depois de conectar. A única exceção é E2E_LOCALDB=1 com o shim do equipamento (node -r ./shim-mssql.js), num LocalDB de
// verdade (SERVERPROPERTY('IsLocalDB') = 1): nunca a produção, onde todo dado é real e intocável (README, seção 2.4).
//
// MARCAS (o que --apagar reconhece; nada fora delas é tocado)
//   - pessoas: matrículas 700000 a 799999 (o semeador pequeno usa 900001+; o equipamento e2e, 1001 a 9999);
//   - território: Regiões, Áreas, Congregações e Extensões com o nome terminando em " (Fictícia)"; Bairros, Quadrantes e Distritos em " (Fictício)";
//   - fornecedores: CNPJ "99.999.999/xxxx-00" (dígito verificador inválido de propósito: nunca é empresa real) e nome em " (Fictício)";
//   - reuniões da CLI com " (Fictícia)" na descrição e todas as reuniões dos órgãos locais fictícios;
//   - o resto (lançamentos, fechamentos, saídas, relatórios, PSC, EBD, escalas, vínculos, liderança, assentos...) é achado pela peça fictícia
//     (congregação, turma, equipe, Distrito) ou, quando é da ficha da própria pessoa, pela matrícula fictícia;
//   - e-mails em @example.org (domínio reservado, RFC 2606: nenhum e-mail chega a ninguém) e telefones com DDD (00), que não existe.
//   Se o app foi usado na homologação com essas pessoas FORA das peças fictícias (um casamento, um aluno noutra congregação...), o --apagar
//   recusa INTEIRO (desfaz tudo) e diz a tabela que ainda aponta para elas: nada fica pela metade. Os rastros do login (sessões, tentativas,
//   chaves, PIN, avisos do sininho, os termos assinados no primeiro acesso) das matrículas fictícias são apagados junto; o AuditLog fica (não
//   tem chave para a pessoa e a trilha de auditoria não se apaga).
//
// O QUE CRIA (data-base 2026-11-08, padrão) — uma história com tendência, não ruído: cada congregação cresce, fica estável ou cai no seu
// ritmo (admissões, saídas, ofertas e dízimos acompanham), dezembro forte (13º), janeiro e julho fracos, e ~5% das pessoas se afastam aos
// poucos (presença na EBD, dízimo e escala minguando até sumir, ainda ATIVAS no cadastro: o padrão do alerta de evasão da v10.12).
//   territorio: 2 cidades, 3 Regiões, 9 Áreas, 45 Congregações (com a Sede), 2 Quadrantes, 1 Distrito (a Região Metropolitana na capital),
//      10 Extensões da Tenda, 48 Bairros e os órgãos automáticos (JAI, JEA/JUC, CRA/TER/CRAF, CEQ/CAQ, como a tela de catálogos faz);
//   membros: ~5.000 pessoas em famílias (cônjuge, pai/mãe e filhos, irmãos), 0 a 90 anos, situação, desligados, falecidos e inativos, batismo
//      e admissão coerentes (e nunca antes da fundação da congregação), endereço em linhas com bairro, departamento pela idade e cargo pela
//      escada do Art. 72 (obreira até Missionária), com o histórico do cargo respeitando o interstício;
//   lideranca: logins com senha (SEED_SENHA), todos sem e-mail: Presidente 700001, Secretário Geral 700002, Tesouraria Geral 700003,
//      Superintendentes Regionais 700011-700013, Pastores de Área 700021-700029, Pastor Distrital 700031, Tesoureiro de Distrito 700032,
//      Vice-Presidentes de Quadrante 700035-700036, Dirigente da congregação k = 700100+k e Tesoureiro Local = 700200+k (k = 1 é a Sede);
//      assentos da Diretoria (Presidente, 1º Vice, 1º Secretário, 1º Tesoureiro) e do Conselho Fiscal (700041-700043), encarregados das Extensões;
//   reunioes: a CLI todo mês (ordinária, encerrada, só faltas justificadas) e a JAI de cada congregação no último ano, com presenças;
//   financeiro: dizimistas (os que saíram, inativos), dízimos e ofertas de cada culto por 36 meses, Termo nº contínuo, PIX conciliado,
//      fechamentos como o FecharMesTesouraria (com o Distrito do repasse gravado desde o decreto) e liberados pela Tesouraria Geral, o mês da
//      data-base aberto; fornecedores e saídas locais aprovadas pela Geral (quem solicita nunca aprova) e pagas sem passar do saldo liberado;
//   prestacoes: a prestação de contas mensal (completa, com Ata de Pendência, ou faltando);
//   distritos: o decreto da CLI (período do dinheiro desde o mês do registro, CDE), o Dízimo Institucional de cada mês (10% do Total Final,
//      calculado do banco) e o balanço anual (devolvido e aprovado pelo Conselho Fiscal);
//   relatorios: 18 meses de relatórios dos departamentos (no prazo, atrasados, parados em rascunho ou faltando), com valores, trilha de
//      aprovação (congregação → Área → Geral) e o rateio congelado na aprovação geral;
//   psc: a avaliação do Programa de Saúde Congregacional do exercício (respostas pelo catálogo, esteira com segregação, nível pela Escada
//      Bloqueada de shared/psc.js);
//   ebd: revistas, turmas por faixa etária, alunos, professores, um ano de lições, chamadas, ofertas e cadernetas (turmas sem a marca "com menores");
//   escalas: equipes só de adultos, os domingos de 26 semanas antes a 4 depois da data-base (confirmados, recusas com o convite ao próximo, abertos).
// O lote é por transação: cada bloco de pessoas e cada congregação de cada etapa entra inteiro ou não entra.
//   calendario: 4 anos do calendário oficial (o ciclo da CLI e da Santa Ceia, batismos, assembleia, congressos, vigílias, cruzadas, eventos de
//      Área e de congregação, com deferidos, indeferidos, cancelados, absorvidos e propostas tardias; o ano seguinte em planejamento), presença dos
//      dirigentes na Ceia Geral, organizadores, convidados (ética e nada-consta), caixas de evento com lançamentos e destino do saldo; nada vai ao site;
//   cuidado: pedidos de oração (boletim, risco, o mural do site), a fila do cuidado (afastamento das pessoas que se afastam, visitantes, novos
//      convertidos, visitas, pós-internação), a história de cada item, notas pastorais e leituras;
//   missoes: campos (local a transcultural), envios em cada etapa (parecer da CME, CLI, Presidente; ativos, encerrado, rejeitado), sustento com
//      reajuste aprovado pela CLI, relatórios de campo e o sustento de cada mês no Contas a Pagar (pago só com saldo local);
//   expansao: pedidos de Extensão e de congregação (a Extensão e a congregação criadas pela CLI, pendentes, rejeitado, desistência);
//   entidades: Assembleias Gerais de março, entidades vinculadas (ativa ratificada, aguardando a AG, proposta, não aprovada), dirigentes,
//      prestações de contas apreciadas e verificadas pelo Conselho Fiscal, uma intervenção ratificada e encerrada;
//   ministerio: marcos da caminhada, credencial digital (algumas na 2ª via), matrícula da AFM, corpo docente, seminário (disciplinas, turmas e
//      notas), exame bienal e consagrações em andamento e reprovadas pelo CEI (a reciclagem anual não entra: pegaria os oficiais reais); a
//      matrícula AUTOMÁTICA que o app cria sozinho sem nível de escolaridade recebe o nível pelo cargo (sem ele a AFM não a conta);
//   seguranca: plano de segurança (1ª e 2ª versão), simulados, vistorias com os 10 itens (pendências, parte resolvida), equipe; o templo como
//      imóvel com AVCB (vigente, a vencer, vencido) e parte com apólice de seguro; profissionais nos Setores Técnicos com a adesão por ficha física;
//   consentimentos: só dos MEMBROS (matrícula 700300+), nunca dos logins de liderança de teste: LGPD por ficha da Secretaria, comunicação por
//      e-mail por ficha de papel (texto e hash de shared/comunicacao.js) e a adesão ao Termo do Voluntário de quem serve nas escalas;
//   enquetes: votações das Assembleias Gerais (contas do exercício, reforma da Sede por dois terços) com o resultado apurado como o app apura,
//      consultas aos membros (uma encerrada e uma aberta) e as respostas dos adultos em comunhão;
//   campanhas: campanha ativa (metas por congregação, ofertas no mês aberto) e uma encerrada, doações com recibo próprio (REC-FICT, fora da
//      numeração DOA-ano do app; acima do limite de identificação, doador pessoa jurídica fictícia), contas a receber previstas e canceladas,
//      cessões de templo (a autorizada com taxa nasce com a conta a receber e a receita acessória, como o app faz) e os orçamentos anuais do ano
//      anterior e do ano da data-base que faltarem (o realizado do ano anterior com acréscimo);
//   comunicacao: modelos (aprovados, um arquivado, um rascunho) e envios JÁ TERMINADOS (concluídos e um cancelado), com cada entrega em situação
//      final calculada como o app calcula (consentimento, e-mail, aparelho). NADA é enviado: nunca envio na FILA nem entrega PENDENTE (a fila do
//      app não acha nada da massa) e nenhuma linha em Notificacoes;
//   conquistas: cada presença/falta das chamadas da EBD vira o evento EBD_PRESENCA do app e as conquistas são reavaliadas, domingo a domingo,
//      pelas funções puras do próprio motor (shared/conquistas.js), com o pré-requisito em cadeia;
//   menores: nas 6 maiores congregações, duas salas com menores (Maternal e Infantil) com voluntários habilitados (esteira, vistoria com as certidões,
//      política aceita por ficha; um com a habilitação pendente, fora da escala), a proporção de cada culto e 13 domingos de check-in (voluntários,
//      crianças entregues e retiradas pelos pais ou por autorizados, visitantes, código errado, retirada divergente aprovada), responsáveis legais,
//      autorizados, ficha de saúde e o consentimento do crachá;
//   protecao: ~30 incidentes de proteção (quase acidentes, quebras de política, alegações comunicadas ao Conselho Tutelar com afastamento cautelar);
//   crise: dois regimes de crise JÁ ENCERRADOS (um com porta-voz designado), manifestações, demandas da imprensa e respostas (nunca uma crise ativa);
//   identidade: os temas já usados nos anos anteriores (o ciclo de 2028 só abre em 2027: as etapas do app são pela data);
//   prebenda: o Rateio Geral (malote) de cada mês, prebendados com Ato de Designação e CPF de dígito IMPOSSÍVEL, cada mês gerado como o app gera e
//      pago só com o caixa da Prebenda, riscos de vínculo;
//   conciliacao: 6 meses de extrato bancário fictício da conta única, conciliados pela função do próprio app (shared/conciliação.js).
// O lote é por transação: cada bloco de pessoas e cada congregação (ou ano) de cada etapa entra inteiro ou não entra.
//
// O QUE FICA PARA SEMPRE (o banco proíbe apagar — gatilhos): itens e eventos do cuidado pastoral (CuidadoItens, CuidadoEventos), os pedidos de
// oração (PedidosOracao), a segurança das congregações (SegurancaPlanos, SegurancaSimulados, SegurancaVistorias e os itens, SegurancaEquipe),
// os Setores Técnicos (vínculos e adesões), as adesões ao Termo do Voluntário (VoluntariadoAdesoes), os modelos de comunicação aprovados ou
// arquivados (ComunicacaoModelos com a chave "massa-ficticia-..."; o rascunho sai) e, da parte 6: os incidentes de proteção inteiros (relatos,
// envolvidos, decisões, leituras, comunicações, reclassificações), as crises e tudo delas, o check-in infantil (registros, eventos, autorizados),
// os responsáveis legais, as vistorias de antecedentes e certidões, a política de menores aceita e o consentimento do crachá. Com eles ficam as
// salas com menores e os cultos em que houve check-in (o --apagar refaz o resto da escala em cima deles). O --apagar não falha por causa deles:
// deixa essas linhas e, pelas chaves estrangeiras, as peças fictícias de que elas dependem — as pessoas citadas (≈1.800), as congregações,
// Áreas, Regiões, Quadrantes, o Distrito, os Bairros e as Extensões. Também fica o ano do calendário em planejamento que a massa criou (sem
// marca possível). As notas pastorais e os consentimentos de comunicação saem (com a marca de purga do próprio app). Rodar de novo recria o
// resto em cima do que ficou, sem duplicar.
// Fica de fora (e por quê): ver HOMOLOGACAO.md, "Massa grande" (as etapas da segunda leva entram em partes).
"use strict";
const crypto = require("crypto");
const sql = require("mssql");

// ------------------------------------------------------------------ opções ------------------------------------------------------------------
const ARGS = process.argv.slice(2);
function opcao(nome, padrao) {
  const a = ARGS.find((x) => x === `--${nome}` || x.startsWith(`--${nome}=`));
  if (!a) return padrao;
  const i = a.indexOf("=");
  return i < 0 ? true : a.slice(i + 1);
}
const ETAPAS_TODAS = ["territorio", "membros", "lideranca", "reunioes", "financeiro", "prestacoes", "distritos", "relatorios", "psc", "ebd", "escalas", "calendario", "cuidado", "missoes", "expansao", "entidades", "ministerio", "seguranca", "consentimentos", "enquetes", "campanhas", "comunicacao", "conquistas", "menores", "protecao", "crise", "identidade", "prebenda", "conciliacao"];
const SEMENTE = String(opcao("semente", "20261111"));
const DATA_BASE = String(opcao("data-base", "2026-11-08"));
const TOTAL_MEMBROS = Math.max(1500, Number(opcao("membros", 5000)) || 5000);
const MESES_FECHADOS = Math.max(3, Math.min(60, Number(opcao("meses", 36)) || 36));
const EBD_DOMINGOS = Math.max(1, Math.min(104, Number(opcao("ebd-domingos", 52)) || 52));
const SENHA = process.env.SEED_SENHA || "Homolog@2026";

const MATRICULA_MIN = 700000;
const MATRICULA_MAX = 799999;
const SUF_F = " (Fictícia)";
const SUF_M = " (Fictício)";
const LIKE_F = "N'% (Fictícia)'";
const LIKE_M = "N'% (Fictício)'";
const CNPJ_PREFIXO = "99.999.999/";

// ------------------------------------------------------------------ sorteio com semente (mulberry32) ------------------------------------------------------------------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash32(texto) {
  let h = 2166136261;
  for (const ch of texto) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// Um gerador por assunto ("membros:3", "fin:12"...): mexer numa etapa não desloca o sorteio das outras.
function criarRng(rotulo) {
  const f = mulberry32(hash32(`${SEMENTE}:${rotulo}`));
  const r = {
    real: f,
    int: (a, b) => a + Math.floor(f() * (b - a + 1)),
    chance: (p) => f() < p,
    pick: (lista) => lista[Math.floor(f() * lista.length)],
    pesos: (pares) => {
      const total = pares.reduce((s, [, w]) => s + w, 0);
      let x = f() * total;
      for (const [v, w] of pares) { x -= w; if (x < 0) return v; }
      return pares[pares.length - 1][0];
    }
  };
  return r;
}

// ------------------------------------------------------------------ datas (dias UTC desde 1970) ------------------------------------------------------------------
const DIA_MS = 86400000;
const diaDe = (iso) => Math.floor(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DIA_MS);
const isoDe = (d) => new Date(d * DIA_MS).toISOString().slice(0, 10);
const momento = (d, hora, minuto = 0, segundo = 0) => `${isoDe(d)}T${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}:${String(segundo).padStart(2, "0")}`;
const diaSemana = (d) => new Date(d * DIA_MS).getUTCDay();
const mesDe = (d) => isoDe(d).slice(0, 7);
const primeiroDiaMes = (ano, mes) => Math.floor(Date.UTC(ano, mes - 1, 1) / DIA_MS);
function idadeEm(nasc, dia) {
  const a = isoDe(nasc), b = isoDe(dia);
  let anos = Number(b.slice(0, 4)) - Number(a.slice(0, 4));
  if (b.slice(5) < a.slice(5)) anos--;
  return anos;
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATA_BASE) || isoDe(diaDe(DATA_BASE)) !== DATA_BASE) { console.error(`--data-base inválida: ${DATA_BASE}`); process.exit(1); }
const BASE = diaDe(DATA_BASE);
const ANO_BASE = Number(DATA_BASE.slice(0, 4));
const MES_BASE = Number(DATA_BASE.slice(5, 7));
// meses da tesouraria: MESES_FECHADOS fechados + o mês da data-base (aberto)
const MESES = [];
for (let k = MESES_FECHADOS; k >= 0; k--) {
  const total = ANO_BASE * 12 + (MES_BASE - 1) - k;
  const ano = Math.floor(total / 12), mes = (total % 12) + 1;
  MESES.push({ chave: `${ano}-${String(mes).padStart(2, "0")}`, ano, mes, inicio: primeiroDiaMes(ano, mes), fim: primeiroDiaMes(mes === 12 ? ano + 1 : ano, mes === 12 ? 1 : mes + 1) - 1, aberto: k === 0 });
}
const INICIO_FIN = MESES[0].inicio;

// ------------------------------------------------------------------ listas (nomes comuns, combinados ao acaso: ninguém de verdade) ------------------------------------------------------------------
const NOMES_M = ["João", "José", "Antônio", "Francisco", "Carlos", "Paulo", "Pedro", "Lucas", "Luiz", "Marcos", "Gabriel", "Rafael", "Daniel", "Marcelo", "Bruno", "Eduardo",
  "Felipe", "Raimundo", "Rodrigo", "Manoel", "Mateus", "André", "Fernando", "Fábio", "Leonardo", "Gustavo", "Guilherme", "Leandro", "Tiago", "Anderson", "Ricardo",
  "Márcio", "Jorge", "Sebastião", "Alexandre", "Roberto", "Edson", "Diego", "Vitor", "Sérgio", "Cláudio", "Renato", "Samuel", "Davi", "Josué", "Elias", "Isaque",
  "Jonas", "Natanael", "Enzo", "Miguel", "Arthur", "Heitor", "Bernardo", "Benjamin", "Joaquim", "Wesley", "Adriano", "Emanuel", "Ezequiel", "Josias", "Moisés",
  "Abraão", "Calebe", "Levi", "Murilo", "Otávio", "Henrique", "Caio", "Igor", "Valdir", "Wilson", "Gilberto", "Nilson", "Reginaldo", "Silas", "Jeferson", "Kauã"];
const NOMES_F = ["Maria", "Ana", "Francisca", "Antônia", "Adriana", "Juliana", "Márcia", "Fernanda", "Patrícia", "Aline", "Sandra", "Camila", "Amanda", "Bruna",
  "Jéssica", "Letícia", "Júlia", "Luciana", "Vanessa", "Mariana", "Gabriela", "Vera", "Vitória", "Larissa", "Cláudia", "Beatriz", "Raimunda", "Rita", "Tereza",
  "Josefa", "Sara", "Rebeca", "Raquel", "Ester", "Débora", "Rute", "Miriam", "Lídia", "Priscila", "Eunice", "Joana", "Isabel", "Helena", "Alice", "Laura",
  "Valentina", "Sophia", "Manuela", "Lorena", "Lívia", "Cecília", "Heloísa", "Yasmin", "Kelly", "Simone", "Elaine", "Rosângela", "Cristiane", "Daniela",
  "Tatiane", "Keila", "Noemi", "Abigail", "Elisabete", "Marta", "Lúcia", "Edna", "Socorro", "Graça", "Ivone", "Nazaré", "Rosa", "Clara", "Isadora", "Lara"];
const SOBRENOMES = ["Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira", "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho",
  "Almeida", "Lopes", "Soares", "Fernandes", "Vieira", "Barbosa", "Rocha", "Dias", "Nascimento", "Andrade", "Moreira", "Nunes", "Marques", "Machado", "Mendes",
  "Freitas", "Cardoso", "Ramos", "Gonçalves", "Santana", "Teixeira", "Araújo", "Pinto", "Correia", "Monteiro", "Moura", "Cavalcante", "Batista", "Campos",
  "Farias", "Sousa", "Brito", "Miranda", "Reis", "Castro", "Pires", "Sales", "Macedo", "Aguiar", "Bezerra", "Leite", "Lacerda", "Tavares", "Xavier", "Coelho", "Borges"];
const LOGRADOUROS = ["Rua das Acácias", "Rua dos Ipês", "Rua da Esperança", "Rua São José", "Avenida Principal", "Travessa da Paz", "Rua Sete", "Rua Dez", "Rua Quinze",
  "Rua das Palmeiras", "Rua dos Girassóis", "Avenida das Nações", "Rua Bela Vista", "Rua do Sol", "Rua da Alegria", "Rua Boa Vista", "Rua das Flores", "Rua Nova",
  "Travessa Primavera", "Rua do Comércio", "Rua Santa Luzia", "Rua Alvorada", "Rua Liberdade", "Avenida Castanheira", "Rua dos Cedros", "Rua Aroeira",
  "Rua das Mangueiras", "Rua Jatobá", "Rua Pau-Brasil", "Rua Andiroba"];
const COMPLEMENTOS = ["Casa 2", "Fundos", "Apto 101", "Apto 203", "Bloco B", "Quadra 3, Lote 12", "Quadra 8, Lote 4", "Casa A"];
const BAIRROS = ["Jardim das Palmeiras", "Vila Esperança", "Novo Horizonte", "Parque dos Ipês", "Bela Vista", "Jardim Primavera", "Nova Aliança", "Morada do Sol",
  "Recanto Verde", "Vale do Sol", "Jardim Europa", "Vila Rica", "Monte Castelo", "Bom Retiro", "Santa Luzia", "São Francisco", "Jardim Tropical", "Residencial Araguaia",
  "Parque das Nações", "Vila Nova", "Jardim Canaã", "Alto Bonito", "Boa Esperança", "Cidade Nova", "Jardim Itacaiúnas", "Liberdade", "Paraíso", "Rio Verde",
  "Serra Azul", "Sol Nascente", "União", "Vitória", "Floresta", "Ipiranga", "Castanheiras", "Bosque Azul"];
// Bairros inventados da segunda cidade (a do Distrito): nenhum nome de bairro de verdade.
const BAIRROS_DISTRITO = ["Jardim das Mangueiras", "Vila do Açaí", "Parque Guajará", "Conjunto Maracajá", "Residencial Baía Azul", "Vila Marajoara", "Jardim Tapajós",
  "Parque das Garças", "Conjunto Bela Maré", "Vila Tucunaré", "Jardim Samaúma", "Residencial Rio Azul"];
const CONGREGACOES = ["Betel", "Betânia", "Canaã", "Monte Sinai", "Jerusalém", "Filadélfia", "Getsêmani", "Siloé", "Ebenézer", "Peniel", "Hebrom", "Monte Sião",
  "Jordão", "Galileia", "Belém", "Nazaré", "Emaús", "Gileade", "Monte Moriá", "Horebe", "Monte Carmelo", "Berseba", "Efraim", "Shalom", "Maranata", "Elim",
  "Reobote", "Antioquia", "Éfeso", "Corinto", "Tessalônica", "Bereia", "Esmirna", "Pérgamo", "Laodiceia", "Sardes", "Tiatira", "Filipos", "Colossos",
  "Monte Hermom", "Rocha Eterna", "Lírio dos Vales", "Rosa de Saron", "Alfa e Ômega"];
const EXTENSOES = ["Vale da Bênção", "Nova Vida", "Água Viva", "Pão da Vida", "Luz do Mundo", "Sal da Terra", "Fonte de Vida", "Boas Novas", "Semente", "Videira"];
// O território: 2 cidades, 3 Regiões, 2 Quadrantes e 1 Distrito (a Região Metropolitana, numa capital fora da sede: o gatilho do Art. 126-K §2º, a).
// Cidades com o centro aproximado (só para o mapa); a população da capital é um número redondo de referência, não um dado oficial.
const CIDADES = [
  { nome: "Parauapebas", uf: "PA", lat: -6.0675, lng: -49.9025, cep: (i) => `68515-${String(100 + i * 7).padStart(3, "0")}`, bairros: BAIRROS },
  { nome: "Belém", uf: "PA", lat: -1.4558, lng: -48.4902, cep: (i) => `66${String(100 + i * 9).padStart(3, "0")}-000`, bairros: BAIRROS_DISTRITO }
];
const DISTRITOS = [{ nome: "Distrito Metropolitano de Belém", cidade: 1, decretoCli: "2025-03-15", registradoEm: "2025-04-02", desdeMes: "2025-04" }];
const QUADRANTES = [["Quadrante Carajás", null, false], ["Quadrante Guajará", 0, true]]; // [nome, distrito, ativo] — o de Carajás segue latente (Regimento: nível 4)
const REGIOES = [["Região Norte", 0, 0], ["Região Sul", 0, 0], ["Região Metropolitana de Belém", 1, 1]]; // [nome, cidade, quadrante]
const AREAS = [["Área Norte I", 0], ["Área Norte II", 0], ["Área Norte III", 0], ["Área Sul I", 1], ["Área Sul II", 1], ["Área Sul III", 1],
  ["Área Belém Centro", 2], ["Área Belém Norte", 2], ["Área Belém Sul", 2]];
const CONGS_POR_AREA = [5, 6, 5, 6, 5, 6, 4, 3, 4]; // + a Sede, na Área Norte I = 45
const UF = "PA";
const ESCADA = ["MEMBRO", "AUXILIAR", "MISSIONARIO", "DIACONO", "PRESBITERO", "EVANGELISTA", "PASTOR"];
// Art. 72: anos mínimos no degrau de baixo (Auxiliar→Missionário 1, Missionário→Diácono 2, Diácono→Presbítero 2). Evangelista e Pastor: 2 anos — escolha do gerador
// (não há interstício escrito; a subida é por indicação do Presidente).
const INTERSTICIO_ANOS = [0, 0, 1, 2, 2, 2, 2];

// ------------------------------------------------------------------ SQL em lote (valores literais; nada vem de fora) ------------------------------------------------------------------
const cru = (texto) => ({ __sql: texto });
const reais = (centavos) => cru((centavos / 100).toFixed(2));
function lit(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "object" && v.__sql) return v.__sql;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error("número inválido no lote"); return String(v); }
  if (typeof v === "boolean") return v ? "1" : "0";
  return `N'${String(v).replace(/'/g, "''")}'`;
}
async function inserir(req, tabela, colunas, linhas, porVez = 500) {
  for (let i = 0; i < linhas.length; i += porVez) {
    const parte = linhas.slice(i, i + porVez);
    await req().query(`INSERT INTO dbo.${tabela} (${colunas.join(", ")}) VALUES\n${parte.map((l) => `(${l.map(lit).join(", ")})`).join(",\n")}`);
  }
  return linhas.length;
}
const ler = async (req, texto) => (await req().query(texto)).recordset;
async function emTransacao(pool, fn) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await fn(() => new sql.Request(tx));
    await tx.commit();
    return r;
  } catch (e) {
    try { await tx.rollback(); } catch { /* a transação já foi desfeita pelo banco */ }
    throw e;
  }
}
function hashSenha(senha) {
  // Mesmo formato de api/shared/auth.js (que não é carregado aqui porque exige AUTH_SECRET) — igual ao semeador pequeno.
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(String(senha), salt, 64).toString("hex")}`;
}
// O mesmo cálculo de shared/tesouraria.js::calcularFechamento (copiado: aquele módulo carrega auth.js, que exige AUTH_SECRET).
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function calcularFechamento({ totalRecebido, valorAluguel, valorLote, percentualRetencao }) {
  const totalFinal = round2(totalRecebido - (valorAluguel || 0) - (valorLote || 0));
  const valorRetidoLocal = round2(totalFinal * (percentualRetencao / 100));
  const valorRepasseGeral = round2(totalFinal - valorRetidoLocal);
  return { totalFinal, valorRetidoLocal, valorRepasseGeral };
}
// a chave do nome que não repete (#124): sem acento, sem maiúscula, os espaços juntos; e os nomes do meio para desempatar (os comuns, sem sorteio)
const chaveDoNome = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const MEIOS_F = ["Maria", "de Jesus", "Aparecida", "Cristina", "de Fátima", "Helena", "Luiza", "Regina"];
const MEIOS_M = ["José", "de Jesus", "Augusto", "Henrique", "Luiz", "Carlos", "Roberto", "Eduardo"];
const semAcento = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

// =========================================================================================================================================
// O MODELO: a massa inteira gerada em memória, só a partir da semente e da data-base (nada do banco entra aqui) — por isso é determinística.
// =========================================================================================================================================
function gerarModelo() {
  const rT = criarRng("territorio");
  const arred6 = (n) => Math.round(n * 1e6) / 1e6;
  const bairros = [];
  CIDADES.forEach((cid, ci) => cid.bairros.forEach((n, j) => bairros.push({
    i: bairros.length, cidade: ci, nomeCidade: cid.nome, nome: `${n}${SUF_M}`, cep: cid.cep(j),
    lat: arred6(cid.lat + (rT.real() - 0.5) * 0.09), lng: arred6(cid.lng + (rT.real() - 0.5) * 0.10)
  })));
  const bairrosDa = (ci) => bairros.filter((b) => b.cidade === ci);
  const distritos = DISTRITOS.map((d, i) => ({ i, ...d, nome: `${d.nome}${SUF_M}`, nomeCidade: CIDADES[d.cidade].nome }));
  const quadrantes = QUADRANTES.map(([n, dist, ativo], i) => ({ i, nome: `${n}${SUF_M}`, distrito: dist, ativo }));
  const regioes = REGIOES.map(([n, cidade, quad], i) => ({ i, nome: `${n}${SUF_F}`, cidade, quadrante: quad }));
  const areas = AREAS.map(([n, reg], i) => ({ i, nome: `${n}${SUF_F}`, regiao: reg, congs: [] }));
  const congs = [];
  const novaCong = (nome, area, sede) => {
    const cidade = regioes[areas[area].regiao].cidade;
    const doLugar = bairrosDa(cidade);
    const bairro = sede ? doLugar[0].i : rT.pick(doLugar).i;
    const noDistrito = distritos.find((d) => d.cidade === cidade) || null;
    // A tendência de cada congregação (crescendo, estável, caindo) e o seu ritmo ao ano: dá forma à história (admissões, saídas, ofertas, relatórios).
    const tendencia = sede ? "ESTAVEL" : noDistrito ? rT.pesos([["CRESCE", 70], ["ESTAVEL", 30]]) : rT.pesos([["CRESCE", 30], ["ESTAVEL", 45], ["CAI", 25]]);
    const taxa = tendencia === "CRESCE" ? 0.07 + rT.real() * 0.08 : tendencia === "CAI" ? -(0.06 + rT.real() * 0.06) : -0.02 + rT.real() * 0.05;
    const c = {
      i: congs.length, k: congs.length + 1, nome: `${nome}${SUF_F}`, area, sede, bairro, cidade, nomeCidade: CIDADES[cidade].nome, distrito: noDistrito,
      extensoes: [], pessoas: [], tendencia, taxa,
      // pontualidade nos relatórios dos departamentos: quem está caindo costuma atrasar mais
      pontualidade: tendencia === "CAI" ? rT.pesos([["RUIM", 50], ["MEDIA", 35], ["BOA", 15]]) : rT.pesos([["BOA", 55], ["MEDIA", 35], ["RUIM", 10]]),
      endereco: `${rT.pick(LOGRADOUROS)}, ${rT.int(10, 1999)}`,
      lat: arred6(bairros[bairro].lat + (rT.real() - 0.5) * 0.006), lng: arred6(bairros[bairro].lng + (rT.real() - 0.5) * 0.006),
      fundacao: sede ? 1972 : noDistrito ? rT.int(2012, 2022) : rT.int(1982, 2021),
      horarios: sede ? "Dom 9h (EBD) · Dom 18h · Qua 19h30 · Sex 19h30 (oração)" : "Dom 9h (EBD) · Dom 19h · Qua 19h30"
    };
    congs.push(c);
    areas[area].congs.push(c);
    return c;
  };
  novaCong("Sede", 0, true);
  let n = 0;
  CONGS_POR_AREA.forEach((qtd, a) => { for (let j = 0; j < qtd; j++) novaCong(CONGREGACOES[n++], a, false); });

  // Tamanho de cada congregação: a Sede ~9,5% da igreja; as outras com pesos desiguais (há congregação de 30 e de 250 pessoas).
  const alvoSede = Math.round(TOTAL_MEMBROS * 0.095);
  const pesos = congs.slice(1).map(() => 0.15 + Math.pow(rT.real(), 1.6));
  const somaPesos = pesos.reduce((s, x) => s + x, 0);
  congs[0].alvo = alvoSede;
  congs.slice(1).forEach((c, j) => { c.alvo = Math.max(25, Math.round((TOTAL_MEMBROS - alvoSede) * pesos[j] / somaPesos)); });
  // Aluguel (algumas alugam o templo) e lote (algumas pagam o terreno em parcelas): só onde a arrecadação esperada cobre com folga.
  for (const c of congs) {
    c.aluguel = !c.sede && c.alvo >= 70 && c.i % 5 === 3 ? Math.min(1400, Math.round(c.alvo * 8 / 50) * 50) * 100 : 0;
    c.lote = !c.sede && c.alvo >= 60 && c.i % 7 === 5 ? (300 + 50 * rT.int(0, 8)) * 100 : 0;
  }
  // Extensões da Tenda: nas 10 maiores congregações (fora a Sede), uma em cada.
  const maiores = congs.slice(1).sort((a, b) => b.alvo - a.alvo || a.i - b.i).slice(0, EXTENSOES.length);
  const extensoes = maiores.map((mae, i) => {
    const bairro = rT.pick(bairrosDa(mae.cidade)).i;
    const e = {
      i, nome: `Extensão ${EXTENSOES[i]}${SUF_F}`, mae, bairro, endereco: `${rT.pick(LOGRADOUROS)}, ${rT.int(10, 1999)}`,
      aberta: diaDe(`${rT.int(2015, 2024)}-${String(rT.int(1, 12)).padStart(2, "0")}-${String(rT.int(1, 28)).padStart(2, "0")}`),
      lat: arred6(bairros[bairro].lat + (rT.real() - 0.5) * 0.006), lng: arred6(bairros[bairro].lng + (rT.real() - 0.5) * 0.006)
    };
    mae.extensoes.push(e);
    return e;
  });

  // ---------------------------------------------------------- pessoas, por família ----------------------------------------------------------
  const pessoas = [];
  const vinculos = []; // { a, b, tipo } — a/b são pessoas; PAI_FILHO: a = pai/mãe, b = filho(a) (o rótulo direto "Pai/Mãe de" é o de a)
  for (const c of congs) {
    const r = criarRng(`membros:${c.i}`);
    while (c.pessoas.length < c.alvo) gerarFamilia(r, c, bairros, pessoas, vinculos);
  }
  // Quem perdeu o cônjuge (falecido) fica viúvo(a).
  for (const v of vinculos) {
    if (v.tipo !== "CONJUGE") continue;
    if (v.a.status === "FALECIDO" && v.b.status !== "FALECIDO") v.b.estadoCivil = "VIUVO";
    if (v.b.status === "FALECIDO" && v.a.status !== "FALECIDO") v.a.estadoCivil = "VIUVO";
  }
  // Cargo ministerial pela escada, a partir da idade, do sexo e do tempo de casa.
  const rC = criarRng("cargos");
  for (const p of pessoas) atribuirCargo(rC, p);

  // ---------------------------------------------------------- liderança (escolhida, com o cargo à altura) ----------------------------------------------------------
  const rL = criarRng("lideranca");
  const lideres = [];
  const apto = (p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && !p.lider && !p.assento;
  const escolher = (lista, filtro, cargoMin, cargoAlvo, papel, escopo, matricula) => {
    let cands = lista.filter((p) => apto(p) && filtro(p));
    const prontos = cands.filter((p) => ESCADA.indexOf(p.cargo || "MEMBRO") >= cargoMin);
    let p = prontos.length ? rL.pick(prontos) : null;
    if (!p && cargoAlvo > 0) {
      cands = cands.filter((x) => planejarCarreira(rL, x, cargoAlvo));
      if (cands.length) { p = rL.pick(cands); aplicarCarreira(p, planejarCarreira(rL, p, cargoAlvo), cargoAlvo); }
    }
    if (!p && cargoAlvo === 0 && cands.length) p = rL.pick(cands);
    if (!p) return null;
    p.lider = { papel, escopo };
    p.matricula = matricula;
    lideres.push(p);
    return p;
  };
  const daCong = (c) => c.pessoas;
  const daArea = (a) => a.congs.flatMap((c) => c.pessoas);
  const homem = (min, max) => (p) => p.sexo === "M" && p.idade >= min && p.idade <= max;
  const adulto = (min, max) => (p) => p.idade >= min && p.idade <= max;
  const PASTOR = 6, EVANGELISTA = 5, PRESBITERO = 4;
  const sede = congs[0];
  escolher(daCong(sede), homem(50, 72), PASTOR, PASTOR, "Presidente", { tipo: "GLOBAL" }, MATRICULA_MIN + 1);
  escolher(daCong(sede), homem(35, 66), PRESBITERO, PRESBITERO, "Secretário Geral", { tipo: "GLOBAL" }, MATRICULA_MIN + 2);
  escolher(daCong(sede), adulto(30, 65), 0, 0, "Tesoureiro", { tipo: "GLOBAL" }, MATRICULA_MIN + 3);
  regioes.forEach((reg, i) => {
    const doReg = areas.filter((a) => a.regiao === reg.i).flatMap(daArea);
    escolher(doReg, homem(45, 72), PASTOR, PASTOR, "Superintendente Regional", { tipo: "REGIAO", regiao: reg }, MATRICULA_MIN + 11 + i);
  });
  areas.forEach((a, i) => {
    escolher(a.congs[0].pessoas, homem(38, 70), PASTOR, PASTOR, "Pastor de Área", { tipo: "AREA", area: a }, MATRICULA_MIN + 21 + i)
      || escolher(daArea(a), homem(38, 70), PASTOR, PASTOR, "Pastor de Área", { tipo: "AREA", area: a }, MATRICULA_MIN + 21 + i);
  });
  // O Distrito (Pastor Distrital e Tesoureiro de Distrito, da cidade dele) e os Quadrantes (o Vice-Presidente de cada um).
  distritos.forEach((d) => {
    const doDist = regioes.filter((g) => g.cidade === d.cidade).flatMap((g) => areas.filter((a) => a.regiao === g.i)).flatMap(daArea);
    escolher(doDist, homem(40, 70), PASTOR, PASTOR, "Pastor Distrital", { tipo: "DISTRITO", distrito: d }, MATRICULA_MIN + 31 + d.i * 2);
    escolher(doDist, adulto(28, 65), 0, 0, "Tesoureiro de Distrito", { tipo: "DISTRITO", distrito: d }, MATRICULA_MIN + 32 + d.i * 2);
  });
  quadrantes.forEach((q, i) => {
    const doQuad = regioes.filter((g) => g.quadrante === q.i).flatMap((g) => areas.filter((a) => a.regiao === g.i)).flatMap(daArea);
    escolher(doQuad, homem(40, 72), PASTOR, PASTOR, "Vice-Presidente de Quadrante", { tipo: "QUADRANTE", quadrante: q }, MATRICULA_MIN + 35 + i);
  });
  // O Conselho Fiscal (o NIF, que analisa o balanço do Distrito): 3 titulares, oficiais de congregações diferentes, sem cargo na Diretoria (Estatuto Art. 43).
  const conselhoFiscal = [];
  for (const c of congs.slice(1)) {
    if (conselhoFiscal.length >= 3) break;
    const cand = c.pessoas.filter((p) => apto(p) && p.idade >= 35 && ["DIACONO", "PRESBITERO"].includes(p.cargo));
    if (!cand.length) continue;
    const p = rL.pick(cand);
    p.matricula = MATRICULA_MIN + 41 + conselhoFiscal.length;
    p.assento = { orgao: "CONSELHO_FISCAL", cargo: `TITULAR_${conselhoFiscal.length + 1}` };
    conselhoFiscal.push(p);
  }
  for (const c of congs) {
    const alvo = c.sede ? PASTOR : rL.pesos([[PRESBITERO, 60], [EVANGELISTA, 25], [PASTOR, 15]]);
    escolher(daCong(c), homem(32, 72), alvo, alvo, "Dirigente de Congregação", { tipo: "CONGREGACAO", cong: c }, MATRICULA_MIN + 100 + c.k)
      || escolher(daCong(c), homem(25, 80), PRESBITERO, PRESBITERO, "Dirigente de Congregação", { tipo: "CONGREGACAO", cong: c }, MATRICULA_MIN + 100 + c.k);
    escolher(daCong(c), adulto(25, 66), 0, 0, "Tesoureiro Local", { tipo: "CONGREGACAO", cong: c }, MATRICULA_MIN + 200 + c.k)
      || escolher(daCong(c), adulto(18, 80), 0, 0, "Tesoureiro Local", { tipo: "CONGREGACAO", cong: c }, MATRICULA_MIN + 200 + c.k);
  }
  // Assentos da Diretoria Executiva (o Presidente em exercício é quem tem o assento PRESIDENTE: diretoria.js::ehPresidenteAtual).
  const lider = (papel, k = 0) => lideres.filter((p) => p.lider.papel === papel)[k];
  for (const [papel, k, cargo] of [["Presidente", 0, "PRESIDENTE"], ["Superintendente Regional", 0, "VICE_PRESIDENTE_1"], ["Secretário Geral", 0, "SECRETARIO_1"], ["Tesoureiro", 0, "TESOUREIRO_1"]]) {
    const p = lider(papel, k);
    if (p) p.assento = { orgao: "DIRETORIA_EXECUTIVA", cargo };
  }
  // Quem está se afastando aos poucos (o padrão que o alerta de evasão da v10.12 precisa achar): segue ATIVO no cadastro, mas a presença na EBD, o dízimo e a
  // escala vão minguando a partir de `inicio` até sumir em `duracao` dias. Mais comum na congregação que cai. Nunca a liderança.
  const rV = criarRng("evasao");
  for (const p of pessoas) {
    if (p.lider || p.assento || p.status !== "ATIVO" || p.situacao !== "EM_COMUNHAO" || p.idade < 16) continue;
    if (!rV.chance(p.cong.tendencia === "CAI" ? 0.09 : p.cong.tendencia === "CRESCE" ? 0.03 : 0.05)) continue;
    p.evasao = { inicio: BASE - rV.int(45, 330), duracao: rV.int(90, 210) };
  }
  // Matrículas: liderança nos números fixos; o resto a partir de 701001, na ordem em que nasceu no modelo.
  let proxima = MATRICULA_MIN + 1001;
  for (const p of pessoas) if (!p.matricula) p.matricula = proxima++;
  if (proxima - 1 > MATRICULA_MAX) throw new Error("matrículas passaram da faixa fictícia");
  pessoas.sort((a, b) => a.matricula - b.matricula);

  // Encarregado de cada Extensão (alguém da própria Extensão, de preferência com cargo).
  const rE = criarRng("extensoes");
  for (const e of extensoes) {
    const daExt = e.mae.pessoas.filter((p) => p.extensao === e && p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 21);
    const comCargo = daExt.filter((p) => ESCADA.indexOf(p.cargo || "MEMBRO") >= 1 && !p.lider);
    const pool = comCargo.length ? comCargo : daExt.filter((p) => !p.lider);
    const enc = pool.length ? rE.pick(pool) : null;
    if (enc) e.encarregado = { pessoa: enc, desde: Math.max(e.aberta, enc.admissao || e.aberta) };
  }

  // Dizimistas: metade dos adultos em comunhão (a liderança, todos), cada um com o seu jeito de dizimar.
  const rD = criarRng("dizimistas");
  const RENDAS = [[1300, 14], [1500, 16], [1700, 14], [2000, 13], [2400, 10], [2800, 8], [3200, 7], [3800, 6], [4500, 4], [5500, 3], [7000, 2], [9000, 2], [12000, 1]];
  // Quem saiu (desligado ou falecido) também dizimava até sair: o cadastro de dizimista fica inativo e os lançamentos param na data da saída — é daí
  // que vem a queda da arrecadação na congregação que perde gente.
  for (const p of pessoas) {
    const saiu = (p.status === "DESLIGADO" || p.status === "FALECIDO") && p.admissao && p.saida && p.saida > INICIO_FIN;
    if (!saiu && (p.status !== "ATIVO" || p.situacao !== "EM_COMUNHAO" || p.idade < 18)) continue;
    if (saiu && idadeEm(p.nasc, p.saida) < 18) continue;
    if (!p.lider && !p.assento && !rD.chance(0.5)) continue;
    const renda = rD.pesos(RENDAS) * (0.9 + rD.real() * 0.25);
    p.dizimista = {
      regular: p.lider || p.assento ? true : rD.chance(0.75),
      mensal: Math.max(5000, Math.round(renda * 10)), // 10% da renda, em centavos
      pix: rD.chance(p.idade < 40 ? 0.7 : p.idade < 60 ? 0.5 : 0.25),
      desde: Math.max(INICIO_FIN, p.admissao || INICIO_FIN),
      ate: saiu ? p.saida : null,
      ativo: !saiu
    };
    if (!saiu) p.dizimistaFiel = p.evasao ? false : p.dizimista.regular;
  }
  // #124 (04/12/2026, "tudo trava"): o nome completo NÃO repete entre as fichas (sem acento, sem maiúscula, os espaços juntos: a régua da API e da migração
  // 190). A combinação ao acaso repete uns poucos nomes (33 na semente padrão): na ordem da matrícula, o primeiro fica com o nome e o seguinte ganha um nome do
  // meio comum, o primeiro livre da lista. Sem sorteio: a mesma semente continua dando a mesma massa. O e-mail e o celular já não repetem (têm a matrícula).
  const nomesUsados = new Set();
  for (const p of pessoas) {
    let nome = p.nome;
    if (nomesUsados.has(chaveDoNome(nome))) {
      const meio = (p.sexo === "F" ? MEIOS_F : MEIOS_M).find((m) => !nomesUsados.has(chaveDoNome(`${p.primeiro} ${m} ${p.sobrenomes.join(" ")}`)));
      if (!meio) throw new Error("um nome da massa ficou sem nome do meio livre: aumente a lista");
      p.nomeGerado = p.nome;   // o nome de antes da #124, para acertar a ficha que já foi criada com ele (etapaMembros)
      nome = p.nome = `${p.primeiro} ${meio} ${p.sobrenomes.join(" ")}`;
    }
    nomesUsados.add(chaveDoNome(nome));
  }
  return { bairros, distritos, quadrantes, regioes, areas, congs, extensoes, pessoas, vinculos, lideres, conselhoFiscal };
}

// Uma família (ou pessoa sozinha) na congregação c: mesmo endereço, sobrenomes que se herdam, vínculos.
function gerarFamilia(r, c, bairros, pessoas, vinculos) {
  const daCidade = bairros.filter((b) => b.cidade === c.cidade);
  const casa = {
    bairro: r.chance(0.55) ? c.bairro : r.pick(daCidade).i,
    logradouro: r.pick(LOGRADOUROS), numero: String(r.int(1, 2500)), complemento: r.chance(0.12) ? r.pick(COMPLEMENTOS) : null,
    extensao: c.extensoes.length && r.chance(0.3) ? r.pick(c.extensoes) : null
  };
  const sob = () => r.pick(SOBRENOMES);
  const nova = (sexo, idade, sobrenomes, estadoCivil) => {
    const p = {
      sexo, cong: c, casa, extensao: casa.extensao, sobrenomes,
      primeiro: r.pick(sexo === "M" ? NOMES_M : NOMES_F),
      nasc: BASE - Math.floor(idade * 365.25) - r.int(1, 360),
      estadoCivil
    };
    p.nome = `${p.primeiro} ${sobrenomes.join(" ")}`;
    p.idade = idadeEm(p.nasc, BASE);
    vidaEclesial(r, p);
    pessoas.push(p);
    c.pessoas.push(p);
    return p;
  };
  const filhos = (pai, mae, qtd, sobrenomes) => {
    const ref = mae || pai;
    const lista = [];
    for (let j = 0; j < qtd; j++) {
      const idade = ref.idade - r.int(19, 40);
      if (idade < 0) continue;
      const f = nova(r.chance(0.5) ? "M" : "F", idade, sobrenomes, idade >= 16 ? "SOLTEIRO" : null);
      if (pai) vinculos.push({ a: pai, b: f, tipo: "PAI_FILHO" });
      if (mae) vinculos.push({ a: mae, b: f, tipo: "PAI_FILHO" });
      lista.push(f);
    }
    return lista;
  };
  const tipo = r.pesos([["casal_filhos", 42], ["casal", 10], ["mae_solo", 12], ["pai_solo", 2], ["so", 24], ["irmaos", 5], ["idosos", 5]]);
  if (tipo === "casal_filhos" || tipo === "casal" || tipo === "idosos") {
    const jovem = tipo === "casal" && r.chance(0.5);
    const hIdade = tipo === "idosos" ? r.int(62, 88) : tipo === "casal" ? (jovem ? r.int(20, 34) : r.int(60, 85)) : r.int(24, 68);
    const mIdade = Math.max(19, Math.min(90, hIdade + r.int(-6, 3)));
    const ec = r.chance(0.08) ? "UNIAO_ESTAVEL" : "CASADO";
    const hs = [sob(), sob()], ms = [sob(), sob()];
    const marido = nova("M", hIdade, hs, ec);
    const esposa = nova("F", mIdade, r.chance(0.5) ? [ms[0], hs[1]] : ms, ec);
    vinculos.push({ a: marido, b: esposa, tipo: "CONJUGE" });
    if (tipo === "casal_filhos") filhos(marido, esposa, r.pesos([[1, 30], [2, 40], [3, 20], [4, 10]]), [ms[1], hs[1]]);
    if (tipo === "idosos" && r.chance(0.4)) filhos(marido, esposa, 1, [ms[1], hs[1]]);
  } else if (tipo === "mae_solo" || tipo === "pai_solo") {
    const sexo = tipo === "mae_solo" ? "F" : "M";
    const s = [sob(), sob()];
    const chefe = nova(sexo, r.int(21, 55), s, r.pesos([["SOLTEIRO", 45], ["DIVORCIADO", 40], ["VIUVO", 15]]));
    filhos(sexo === "M" ? chefe : null, sexo === "F" ? chefe : null, r.pesos([[1, 45], [2, 40], [3, 15]]), [s[1], sob()]);
  } else if (tipo === "irmaos") {
    const s = [sob(), sob()];
    const irmaos = [];
    const qtd = r.chance(0.3) ? 3 : 2;
    for (let j = 0; j < qtd; j++) irmaos.push(nova(r.chance(0.5) ? "M" : "F", r.int(18, 35), s, "SOLTEIRO"));
    for (let x = 0; x < irmaos.length; x++) for (let y = x + 1; y < irmaos.length; y++) vinculos.push({ a: irmaos[x], b: irmaos[y], tipo: "IRMAO" });
  } else {
    const faixa = r.pesos([["jovem", 40], ["meia", 35], ["idoso", 25]]);
    const idade = faixa === "jovem" ? r.int(18, 29) : faixa === "meia" ? r.int(30, 59) : r.int(60, 90);
    const ec = faixa === "jovem" ? "SOLTEIRO" : faixa === "meia" ? r.pesos([["SOLTEIRO", 55], ["DIVORCIADO", 45]]) : r.pesos([["VIUVO", 65], ["SOLTEIRO", 20], ["DIVORCIADO", 15]]);
    nova(r.chance(0.55) ? "F" : "M", idade, [sob(), sob()], ec);
  }
}

// Batismo, admissão, situação e status coerentes com a idade (Estatuto Art. 7º: comunhão = batizado e 12 anos ou mais).
function vidaEclesial(r, p) {
  const idade = p.idade;
  p.status = "ATIVO";
  let batizado = false;
  if (idade >= 18) batizado = r.chance(0.88);
  else if (idade >= 12) batizado = r.chance((idade - 11) * 0.1);
  if (!batizado) { p.situacao = "CONGREGADO"; return; }
  const anoMin = Math.max(p.nasc + Math.ceil(12 * 365.25), diaDe("1968-01-01"));
  const forma = r.pesos([["BATISMO", 72], ["CARTA_MUDANCA", 18], ["RECONCILIACAO", 5], ["ACLAMACAO", 5]]);
  const entre = (a, b) => (b <= a ? a : a + r.int(0, b - a));
  // A tendência da congregação puxa as datas: a que cresce tem mais gente chegando nos últimos anos; a que cai, mais gente antiga. Ninguém entra antes
  // da fundação da congregação (quem é mais antigo que ela veio por carta de outra).
  const tend = p.cong.tendencia;
  const puxar = (a, b) => (b <= a ? a : a + Math.floor(Math.pow(r.real(), tend === "CRESCE" ? 0.55 : tend === "CAI" ? 1.7 : 1) * (b - a)));
  const fundada = diaDe(`${p.cong.fundacao}-01-01`);
  p.forma = forma;
  if (forma === "BATISMO") {
    p.batismo = puxar(Math.max(anoMin, fundada), BASE - 20);
    p.admissao = p.batismo;
  } else {
    p.batismo = entre(anoMin, BASE - 400);
    p.admissao = puxar(Math.max(p.batismo + 200, fundada), BASE - 20);
    if (forma === "CARTA_MUDANCA" || forma === "ACLAMACAO") p.igrejaAnterior = `Igreja de origem ${r.int(1, 40)} (fictícia)`;
  }
  // Quem acabou de fazer 12 anos: nada depois da data-base, e o batismo nunca depois da admissão.
  p.admissao = Math.min(p.admissao, BASE - 1);
  p.batismo = Math.min(p.batismo, p.admissao);
  p.situacao = r.chance(0.03) ? "SEM_COMUNHAO" : "EM_COMUNHAO";
  // Saídas: falecidos (sobretudo idosos), desligados e inativos — com a data depois da admissão.
  const desde = Math.max(p.admissao + 30, BASE - 6 * 365);
  if (desde < BASE - 10) {
    if (idade >= 65 ? r.chance(0.05) : idade >= 40 && r.chance(0.004)) {
      p.status = "FALECIDO"; p.saida = entre(desde, BASE - 10); p.motivoSaida = "FALECIMENTO";
    } else if (r.chance(tend === "CAI" ? 0.07 : tend === "CRESCE" ? 0.015 : 0.025)) {
      // na congregação que cai, as saídas se concentram nos anos recentes
      p.status = "DESLIGADO"; p.situacao = "SEM_COMUNHAO"; p.saida = tend === "CAI" ? puxar(Math.max(desde, BASE - 3 * 365), BASE - 10) : entre(desde, BASE - 10);
      p.motivoSaida = r.pesos([["DESLIGAMENTO", 30], ["CARTA_MUDANCA", 40], ["ABANDONO_MATERIAL", 30]]);
    } else if (r.chance(0.01)) {
      p.status = "INATIVO"; p.afastamento = entre(desde, BASE - 10);
    }
  }
}

// O plano da carreira até o degrau `alvo` (índice da ESCADA): a data de entrada em cada degrau, respeitando a idade mínima (17), um ano de
// casa para Auxiliar e o interstício entre os degraus; null se não cabe até a data-base.
function planejarCarreira(r, p, alvo) {
  if (!p.admissao || alvo < 1) return null;
  if (p.sexo === "F" && alvo > 2) return null; // Art. 71, III: Missionária é o teto das obreiras
  const inicio = Math.max(p.admissao + 366, p.nasc + Math.ceil(17 * 365.25) + 1, diaDe("1975-01-01"));
  const limite = BASE - 60;
  let minimo = 0;
  for (let i = 2; i <= alvo; i++) minimo += INTERSTICIO_ANOS[i] * 366;
  const folga = limite - inicio - minimo;
  if (folga < 0) return null;
  const w = Array.from({ length: alvo + 1 }, () => 0.2 + r.real());
  const s = w.reduce((a, b) => a + b, 0);
  let d = inicio + Math.floor((folga * w[0]) / s);
  const datas = [d];
  for (let i = 2; i <= alvo; i++) { d += INTERSTICIO_ANOS[i] * 366 + Math.floor((folga * w[i - 1]) / s); datas.push(d); }
  return datas;
}
function aplicarCarreira(p, datas, alvo) {
  p.cargo = ESCADA[alvo];
  p.carreira = datas.map((desde, k) => ({ cargo: ESCADA[k + 1], desde, ate: k + 1 < datas.length ? datas[k + 1] : null }));
}
function atribuirCargo(r, p) {
  if (p.status !== "ATIVO" || p.situacao === "CONGREGADO") { p.cargo = null; return; }
  p.cargo = "MEMBRO";
  if (p.situacao !== "EM_COMUNHAO" || p.idade < 18) return;
  const i = p.idade;
  let pesos;
  if (p.sexo === "M") {
    pesos = i < 25 ? [[0, 86], [1, 12], [2, 2]] : i < 35 ? [[0, 62], [1, 16], [2, 6], [3, 12], [4, 4]]
      : i < 50 ? [[0, 48], [1, 10], [2, 5], [3, 17], [4, 17], [5, 2.5], [6, 0.5]] : [[0, 45], [1, 7], [2, 4], [3, 17], [4, 22], [5, 4], [6, 1]];
  } else pesos = i < 25 ? [[0, 92], [1, 7], [2, 1]] : [[0, 82], [1, 11], [2, 7]];
  for (let alvo = r.pesos(pesos); alvo >= 1; alvo--) {
    const datas = planejarCarreira(r, p, alvo);
    if (datas) { aplicarCarreira(p, datas, alvo); return; }
  }
}
function departamentoDe(p) {
  if (p.status === "FALECIDO" || p.status === "DESLIGADO") return null;
  if (p.idade < 12) return "UCADESPA";
  const casado = p.estadoCivil === "CASADO" || p.estadoCivil === "UNIAO_ESTAVEL";
  if (p.idade < 18 || (p.idade < 30 && !casado)) return "UMADESPA";
  return p.sexo === "F" ? "USADESPA" : "UHADESPA";
}
function enderecoDe(p, bairros) {
  const b = bairros[p.casa.bairro];
  const rua = [p.casa.logradouro, p.casa.numero, p.casa.complemento].filter(Boolean).join(", ");
  return { linha: `${rua} — ${b.nome} — ${b.nomeCidade}/${UF} — CEP ${b.cep}`.slice(0, 300), bairro: b };
}
// Quanto a pessoa ainda "está" na igreja no dia d: 1 antes de começar a se afastar, caindo até 0 (evasão aos poucos).
const atividade = (p, d) => (!p.evasao || d < p.evasao.inicio ? 1 : Math.max(0, 1 - (d - p.evasao.inicio) / p.evasao.duracao));
// Sazonalidade e tendência da arrecadação: dezembro forte, janeiro e julho (férias) fracos; a congregação cresce ou cai no seu ritmo ao ano.
const fatorMesAno = (d) => { const m = Number(isoDe(d).slice(5, 7)); return m === 12 ? 1.25 : m === 1 ? 0.9 : m === 7 ? 0.85 : m === 6 ? 0.95 : 1; };
const tendenciaEm = (c, d) => Math.pow(1 + c.taxa, (d - BASE) / 365);
const telefoneDe = (m) => { const s = String(m).padStart(8, "0"); return `(00) 9${s.slice(0, 4)}-${s.slice(4)}`; };
const emailDe = (p) => `${semAcento(p.primeiro)}.${semAcento(p.sobrenomes[p.sobrenomes.length - 1])}.${p.matricula}@example.org`;

// A tesouraria de UMA congregação (pura: só o modelo e a semente da congregação).
function gerarFinanceiro(c) {
  const r = criarRng(`fin:${c.i}`);
  const ativos = c.pessoas.filter((p) => p.status === "ATIVO" && p.idade >= 12).length;
  const dizimistas = c.pessoas.filter((p) => p.dizimista);
  const lancs = [];
  const domingos = [], quartas = [];
  for (let d = INICIO_FIN; d <= BASE; d++) { if (diaSemana(d) === 0) domingos.push(d); else if (diaSemana(d) === 3) quartas.push(d); }
  const fatorMes = fatorMesAno;
  // inflação (~4% ao ano) × a tendência da congregação (crescendo, estável ou caindo: a oferta acompanha o tamanho da igreja naquele dia)
  const crescimento = (d) => (1 + 0.04 * ((d - INICIO_FIN) / 365)) * tendenciaEm(c, d);
  const forma = (prefPix) => {
    const f = prefPix ? r.pesos([["PIX", 90], ["MISTO", 3], ["DINHEIRO", 7]]) : r.pesos([["DINHEIRO", 85], ["PIX", 12], ["MISTO", 3]]);
    return f;
  };
  const novo = (dia, seq, dados) => lancs.push({ ...dados, dia, criadoEm: momento(dia, 22, Math.floor(seq / 60) % 60, seq % 60), ordem: lancs.length });
  // Ofertas de cada culto (domingo e quarta), com parte por PIX.
  const oferta = (dia, base, rotulo, seq) => {
    const valor = Math.max(1000, Math.round(base * fatorMes(dia) * crescimento(dia) * (0.75 + r.real() * 0.5) * 100 + r.int(0, 99)));
    const misto = r.chance(0.55);
    novo(dia, seq, { tipo: "OFERTA", valor, forma: misto ? "MISTO" : "DINHEIRO", valorPix: misto ? Math.round(valor * (0.2 + r.real() * 0.3)) : null, descricao: rotulo });
  };
  for (const d of domingos) oferta(d, ativos * 2.2, "Oferta do culto de domingo", 0);
  for (const d of quartas) oferta(d, ativos * 1.0, "Oferta do culto de quarta", 0);
  // Por mês: o culto de departamento (3º domingo) e, às vezes, a oferta de um visitante.
  for (const m of MESES) {
    const doMes = domingos.filter((d) => d >= m.inicio && d <= m.fim);
    if (doMes[2]) {
      oferta(doMes[2], ativos * 0.7, `Oferta do culto da ${r.pick(["União de Mocidade", "União de Senhoras", "União de Homens", "União de Crianças"])}`, 1);
      // "DEPARTAMENTO" (Entrada de Departamento): a categoria própria, OFERTA_CULTO_DEPARTAMENTO, tem 25 letras e LancamentosTesouraria.Tipo é NVARCHAR(20) —
      // o banco recusa (nem a tela consegue lançá-la hoje).
      lancs[lancs.length - 1].tipo = "DEPARTAMENTO";
    }
    if (doMes.length && r.chance(0.5)) {
      const valor = (r.int(2, 30) * 1000);
      novo(r.pick(doMes), 2, { tipo: "OFERTA", valor, forma: r.chance(0.5) ? "PIX" : "DINHEIRO", valorPix: null, nomeAvulso: `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)} (visitante)`, descricao: "Oferta de visitante" });
    }
  }
  // Dízimos: cada dizimista, no domingo do mês em que costuma entregar (regular: quase todo mês; irregular: metade dos meses).
  dizimistas.forEach((p, j) => {
    const z = p.dizimista;
    for (const m of MESES) {
      if (m.fim < z.desde) continue;
      if (z.ate && m.inicio >= z.ate) break; // saiu (desligado/falecido): os dízimos param ali
      // quem está se afastando dizima cada vez menos vezes e menos (atividade caindo até 0)
      const at = atividade(p, m.inicio);
      if (!r.chance((z.regular ? 0.93 : 0.45) * at)) continue;
      const doMes = domingos.filter((d) => d >= Math.max(m.inicio, z.desde) && d <= m.fim && (!z.ate || d < z.ate));
      if (!doMes.length) continue;
      // o valor de cada pessoa (regular ou não, e minguando se está se afastando); a curva do mês (inflação, 13º, tendência) vem na normalização abaixo
      const total = Math.round(z.mensal * (z.regular ? 1 : 0.5 + r.real() * 0.5) * (0.4 + 0.6 * at));
      const partes = z.regular && r.chance(0.15) && doMes.length >= 2 ? 2 : 1;
      const dias = partes === 2 ? [doMes[0], doMes[doMes.length - 1]] : [doMes[r.pesos([[0, 60], [Math.min(1, doMes.length - 1), 25], [doMes.length - 1, 15]])]];
      for (let k = 0; k < partes; k++) {
        const valor = partes === 2 ? (k === 0 ? Math.round(total / 2) : total - Math.round(total / 2)) : total;
        const f = forma(z.pix);
        novo(dias[k], 10 + j, { tipo: "DIZIMO", valor, forma: f, pixFrac: f === "MISTO" ? 0.3 + r.real() * 0.4 : null, dizimista: p });
      }
    }
  });
  // A curva da congregação no total do dízimo de cada mês: inflação (~5% ao ano), dezembro com o 13º, janeiro e julho fracos, e a TENDÊNCIA (crescendo,
  // estável ou caindo no seu ritmo). Sem isto as admissões dentro da janela faziam quase toda congregação "crescer". O nível dos últimos 12 meses fechados
  // fica o que as pessoas deram; os meses de antes se ajustam à curva — e quem se afasta continua minguando em relação aos outros.
  const curva = (mm) => (1 + 0.05 * ((mm.inicio - INICIO_FIN) / 365)) * (mm.mes === 12 ? 1.3 : mm.mes === 1 ? 0.92 : mm.mes === 7 ? 0.95 : 1) * tendenciaEm(c, mm.inicio);
  const somaDz = new Map();
  for (const l of lancs) if (l.tipo === "DIZIMO") somaDz.set(mesDe(l.dia), (somaDz.get(mesDe(l.dia)) || 0) + l.valor);
  const fechadosDz = MESES.filter((mm) => !mm.aberto && somaDz.get(mm.chave));
  const ult12 = fechadosDz.slice(-12);
  const K = ult12.reduce((s, mm) => s + somaDz.get(mm.chave), 0) / Math.max(1e-9, ult12.reduce((s, mm) => s + curva(mm), 0));
  const fatorDz = new Map(fechadosDz.map((mm) => [mm.chave, (K * curva(mm)) / somaDz.get(mm.chave)]));
  const ultimoFator = fechadosDz.length ? fatorDz.get(fechadosDz[fechadosDz.length - 1].chave) : 1;
  for (const l of lancs) {
    if (l.tipo !== "DIZIMO") continue;
    l.valor = Math.max(500, Math.round(l.valor * (fatorDz.get(mesDe(l.dia)) || ultimoFator)));
    l.valorPix = l.forma === "MISTO" ? Math.min(l.valor - 100, Math.max(100, Math.round(l.valor * l.pixFrac))) : null;
  }
  // Folhas canceladas (lançado em duplicidade): ~0,3% dos dízimos ganham uma cópia cancelada logo depois.
  for (const l of lancs.slice()) {
    if (l.tipo === "DIZIMO" && r.chance(0.003)) {
      novo(l.dia, 0, { ...l, cancelado: true });
      lancs[lancs.length - 1].criadoEm = momento(l.dia, 23, r.int(0, 58), r.int(0, 59)); // depois do original; cancelado às 23:59
    }
  }
  // Termo nº: contínuo na congregação, na ordem do registro.
  lancs.sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : a.criadoEm > b.criadoEm ? 1 : a.ordem - b.ordem));
  lancs.forEach((l, i) => { l.termo = i + 1; l.mes = mesDe(l.dia); });

  // Conciliação do PIX em lote (último dia do mês, antes do fechamento) e fechamento de cada mês fechado.
  const conciliacoes = [], fechamentos = [];
  const fechados = MESES.filter((m) => !m.aberto);
  const ultimoFechado = fechados[fechados.length - 1].chave;
  const esperaLiberacao = r.chance(0.6);
  for (const m of fechados) {
    const doMes = lancs.filter((l) => l.mes === m.chave);
    const pix = doMes.filter((l) => !l.cancelado && (l.forma === "PIX" || l.forma === "MISTO"));
    if (pix.length) {
      conciliacoes.push({ mes: m.chave, valorTotal: pix.reduce((s, l) => s + (l.forma === "PIX" ? l.valor : l.valorPix), 0), criadoEm: momento(m.fim, 23, 10) });
      for (const l of pix) l.conciliado = true;
    }
    const totalCent = doMes.filter((l) => !l.cancelado).reduce((s, l) => s + l.valor, 0);
    if (!doMes.length) continue;
    const calc = calcularFechamento({ totalRecebido: totalCent / 100, valorAluguel: c.aluguel / 100, valorLote: c.lote / 100, percentualRetencao: 40 });
    // No Distrito (desde o mês do decreto) o repasse vai para ele (RepasseDistritoId, gravado no fechamento como faz o FecharMesTesouraria) e o
    // tesoureiro fecha cedo: o Dízimo Institucional do mês vence no dia 5 do mês seguinte e só é calculado com todas as congregações fechadas.
    const noDistrito = !!(c.distrito && m.chave >= c.distrito.desdeMes);
    const diaFech = m.fim + (noDistrito ? r.int(1, 3) : r.int(2, 5));
    const repassado = !(m.chave === ultimoFechado && esperaLiberacao);
    const diaRep = diaFech + r.int(1, 6);
    fechamentos.push({
      mes: m.chave, totalRecebido: totalCent, ...calc, dataFechamento: momento(diaFech, 21, r.int(0, 59)),
      repassado, dataRepasse: repassado ? momento(diaRep, 15, r.int(0, 59)) : null, diaRepasse: repassado ? diaRep : null,
      formaRepasse: repassado ? r.pick(["PIX", "DEPOSITO"]) : null, distrito: noDistrito ? c.distrito : null
    });
    for (const l of doMes) l.fechado = true;
  }

  // Saídas locais (Contas a Pagar), pagas só até o saldo local já liberado (ValorRetidoLocal dos fechamentos REPASSADOS antes do pagamento).
  const escala = Math.max(0.6, Math.min(3, ativos / 90));
  const CONTAS = [
    { forn: 0, tipo: "MANUTENCAO", desc: "Conta de energia", min: 150, max: 420, p: 1 },
    { forn: 1, tipo: "MANUTENCAO", desc: "Conta de água", min: 60, max: 160, p: 1 },
    { forn: 2, tipo: "MANUTENCAO", desc: "Material de limpeza", min: 80, max: 260, p: 0.6 },
    { forn: 3, tipo: "CULTO_EVENTO", desc: "Pão e suco da Santa Ceia", min: 50, max: 140, p: 1 },
    { forn: 4, tipo: "MANUTENCAO", desc: "Manutenção do som", min: 120, max: 480, p: 0.12 },
    { forn: 5, tipo: "MANUTENCAO", desc: "Material de construção (reparos)", min: 150, max: 700, p: 0.18 },
    { forn: 6, tipo: "CULTO_EVENTO", desc: "Material de papelaria", min: 40, max: 160, p: 0.25 },
    { forn: 7, tipo: "MANUTENCAO", desc: "Internet do templo", min: 99, max: 99, p: c.alvo >= 80 ? 1 : 0 },
    { forn: 8, tipo: "CULTO_EVENTO", desc: "Flores e decoração", min: 80, max: 300, p: 0.1 },
    { forn: 9, tipo: "CULTO_EVENTO", desc: "Impressão de folhetos", min: 60, max: 250, p: 0.15 }
  ];
  const repasses = fechamentos.filter((f) => f.repassado).map((f) => ({ dia: f.diaRepasse, valor: Math.round(f.valorRetidoLocal * 100) })).sort((a, b) => a.dia - b.dia);
  const liberadoAte = (dia) => repasses.filter((x) => x.dia < dia).reduce((s, x) => s + x.valor, 0);
  const saidas = [];
  let pago = 0;
  for (const m of MESES.slice(1)) {
    for (const conta of CONTAS) {
      if (!r.chance(conta.p)) continue;
      const valor = Math.round((conta.min + r.real() * (conta.max - conta.min)) * (conta.min === conta.max ? 1 : escala) * 100);
      if (valor >= 100000) continue; // abaixo de R$ 1.000: sem as 3 cotações (Reg. Art. 62), alçada da congregação
      const dia = m.aberto ? m.inicio + r.int(0, Math.max(0, BASE - m.inicio)) : m.inicio + r.int(8, 20);
      if (m.aberto) {
        // o mês da data-base: a fila de aprovação (a aprovação, 25 h depois da solicitação, nunca depois da data-base)
        saidas.push({ conta, valor, solicitado: momento(dia, 13, r.int(0, 59)), status: dia <= BASE - 2 && r.chance(0.4) ? "APROVADA" : "PENDENTE", pago: null });
        continue;
      }
      const diaPago = dia + r.int(2, 4);
      if (pago + valor > liberadoAte(diaPago)) continue;
      pago += valor;
      saidas.push({ conta, valor, solicitado: momento(dia, 13, r.int(0, 59)), status: "PAGA", pago: momento(diaPago, 16, r.int(0, 59)) });
    }
  }
  return { lancs, conciliacoes, fechamentos, saidas };
}

const FORNECEDORES = [
  ["Energia Exemplo Distribuidora", "energia"], ["Saneamento Exemplo", "agua"], ["Limpeza Total Comércio", "limpeza"], ["Panificadora Pão Nosso", "padaria"],
  ["Som e Luz Manutenção", "som"], ["Rocha Materiais de Construção", "construcao"], ["Papelaria Boa Nova", "papelaria"], ["Exemplo Telecom Internet", "internet"],
  ["Lírio Flores e Decoração", "flores"], ["Gráfica Luz do Mundo", "grafica"]
].map(([nome, chave], i) => ({ i, nome: `${nome}${SUF_M}`, chave, cnpj: `${CNPJ_PREFIXO}${1001 + i}-00` }));

// A EBD de uma congregação (pura): turmas por faixa etária, alunos (membros), professores, lições, chamadas, ofertas, cadernetas.
const TURMAS_EBD = [
  { nome: "Berçário e Maternal", faixa: "0 a 3 anos", min: 0, max: 3, menores: true },
  { nome: "Jardim de Infância", faixa: "4 a 6 anos", min: 4, max: 6, menores: true },
  { nome: "Primários", faixa: "7 a 8 anos", min: 7, max: 8, menores: true },
  { nome: "Juniores", faixa: "9 a 11 anos", min: 9, max: 11, menores: true },
  { nome: "Adolescentes", faixa: "12 a 14 anos", min: 12, max: 14, menores: true },
  { nome: "Juvenis", faixa: "15 a 17 anos", min: 15, max: 17, menores: true },
  { nome: "Jovens", faixa: "18 a 29 anos", min: 18, max: 29, menores: false },
  { nome: "Adultos", faixa: "30 a 59 anos", min: 30, max: 59, menores: false },
  { nome: "Melhor Idade", faixa: "60 anos ou mais", min: 60, max: 200, menores: false }
];
function gerarEbd(c) {
  const r = criarRng(`ebd:${c.i}`);
  const vivos = c.pessoas.filter((p) => p.status === "ATIVO");
  const pequena = c.pessoas.length < 80;
  // Congregação pequena junta as turmas infantis e as de adultos (menos turmas, como na vida real).
  const turmas = (pequena ? [
    { nome: "Crianças", faixa: "0 a 11 anos", min: 0, max: 11, menores: true }, { nome: "Adolescentes e Juvenis", faixa: "12 a 17 anos", min: 12, max: 17, menores: true },
    { nome: "Jovens", faixa: "18 a 29 anos", min: 18, max: 29, menores: false }, { nome: "Adultos", faixa: "30 anos ou mais", min: 30, max: 200, menores: false }
  ] : TURMAS_EBD).map((t) => ({ ...t, alunos: [], professores: [] }));
  const turmaDe = (p) => turmas.find((t) => p.idade >= t.min && p.idade <= t.max);
  // Professores: adultos em comunhão (de preferência com cargo), 1 ou 2 por turma; um professor não é aluno.
  const professores = new Set();
  for (const t of turmas) {
    const cands = vivos.filter((p) => p.situacao === "EM_COMUNHAO" && p.idade >= 21 && p.idade <= 70 && !professores.has(p) && !p.lider);
    const qtd = pequena ? 1 : (t.max - t.min >= 10 || t.min >= 18 ? 2 : 1);
    for (let j = 0; j < qtd && cands.length; j++) {
      const comCargo = cands.filter((p) => !professores.has(p) && (p.cargo && p.cargo !== "MEMBRO"));
      const pool = (comCargo.length && r.chance(0.6) ? comCargo : cands.filter((p) => !professores.has(p)));
      if (!pool.length) break;
      const prof = r.pick(pool);
      professores.add(prof);
      t.professores.push({ pessoa: prof, principal: j === 0 });
    }
  }
  // Alunos: ~60% dos vivos ativos (crianças de família na igreja quase todas), cada um com a sua assiduidade.
  for (const p of vivos) {
    if (professores.has(p)) continue;
    const t = turmaDe(p);
    if (!t) continue;
    if (!r.chance(p.idade < 12 ? 0.85 : p.idade < 18 ? 0.7 : 0.5)) continue;
    t.alunos.push({ pessoa: p, assiduidade: r.pesos([[0.92, 45], [0.75, 30], [0.5, 15], [0.2, 10]]) });
  }
  // Lições: os últimos EBD_DOMINGOS domingos até a data-base, todas fechadas (a da data-base também: a aula já aconteceu).
  const domingos = [];
  for (let d = BASE; domingos.length < EBD_DOMINGOS; d--) if (diaSemana(d) === 0) domingos.unshift(d);
  const licoes = domingos.map((d, n) => {
    const chamadas = [];
    const cadernetas = [];
    let ofertaCent = 0;
    for (const t of turmas) {
      let presentes = 0, ausentes = 0, visitantes = 0;
      for (const a of t.alunos) {
        const presente = r.chance(a.assiduidade * atividade(a.pessoa, d) * ([1, 7].includes(Number(isoDe(d).slice(5, 7))) ? 0.85 : 1));
        chamadas.push({ turma: t, aluno: a, status: presente ? "PRESENTE" : "AUSENTE" });
        if (presente) presentes++; else ausentes++;
      }
      if (r.chance(0.25)) { chamadas.push({ turma: t, visitante: `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)} (visitante)`, status: "VISITANTE" }); visitantes++; }
      ofertaCent += presentes * r.int(80, 350);
      cadernetas.push({ turma: t, biblias: Math.max(0, presentes - r.int(0, Math.ceil(presentes / 4))), revistas: Math.max(0, presentes - r.int(0, Math.ceil(presentes / 3))), matriculados: t.alunos.length });
    }
    return { dia: d, n, chamadas, cadernetas, oferta: ofertaCent, titulo: `Lição ${(n % 13) + 1}: ${r.pick(TEMAS_LICAO)}` };
  });
  return { turmas, licoes };
}
// As escalas de uma congregação (pura): equipes só de ADULTOS e sem a marca de menores (assim nenhuma regra de adesão do menor nem de aptidão da v7.7 entra em
// jogo — a marca é decisão da liderança na tela), e os cultos de domingo das 8 semanas antes da data-base (confirmados, com alguma recusa e o convite seguinte)
// e das 4 depois (convidados ou aceitos).
const EQUIPES_ESCALA = [["Recepção e Portaria", "PORTARIA"], ["Louvor e Liturgia", "LITURGIA"], ["Limpeza do Templo", "ZELADORIA"], ["Cozinha e Cantina", "COZINHA"]];
function gerarEscalas(c) {
  const r = criarRng(`escalas:${c.i}`);
  const livres = c.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 18 && p.idade <= 72);
  const usados = new Set();
  const equipes = [];
  for (const [nome, natureza] of EQUIPES_ESCALA.slice(0, c.pessoas.length >= 60 ? 4 : 2)) {
    const tam = Math.min(r.int(4, 8), livres.length - usados.size);
    if (tam < 2) break;
    const membros = [];
    while (membros.length < tam) {
      const p = r.pick(livres);
      if (usados.has(p)) continue;
      usados.add(p);
      membros.push({ pessoa: p, frequencia: r.pick([14, 30, 30, 30, 60]) });
    }
    equipes.push({ nome, natureza, membros, lider: membros[0].pessoa });
  }
  const servicos = [];
  let primeiro = BASE - 7 * 26;
  while (diaSemana(primeiro) !== 0) primeiro++;
  for (let d = primeiro; d <= BASE + 7 * 4; d += 7) {
    const publicada = Math.min(d - 10, BASE - 1);
    const passado = d <= BASE;
    const alocs = [];
    for (const e of equipes) {
      const vez = Math.round((d - primeiro) / 7);
      for (let j = 0; j < Math.min(2, e.membros.length); j++) {
        const m = e.membros[(vez * 2 + j) % e.membros.length].pessoa;
        if (passado && (r.chance(0.08) || atividade(m, d) < 0.6) && e.membros.length > 3) {
          // recusou: a cadeia convida o seguinte, que confirma
          alocs.push({ equipe: e, pessoa: m, status: "RECUSADO", ordem: 1, respondido: publicada + 1 });
          const subst = e.membros[(vez * 2 + j + 2) % e.membros.length].pessoa;
          alocs.push({ equipe: e, pessoa: subst, status: "CONFIRMADO", ordem: 2, convidado: publicada + 1, respondido: publicada + 2, confirmado: d - 2 });
        } else if (passado) alocs.push({ equipe: e, pessoa: m, status: "CONFIRMADO", ordem: 1, respondido: publicada + 1, confirmado: d - 2 });
        else alocs.push({ equipe: e, pessoa: m, status: r.chance(0.5) ? "ACEITO" : "CONVIDADO", ordem: 1, respondido: null });
      }
    }
    // a mesma pessoa não serve duas vezes no mesmo culto pela mesma equipe (índice único): a substituta pode já estar na escala
    const vistos = new Set();
    servicos.push({ dia: d, publicada, alocs: alocs.filter((a) => { const k = `${a.equipe.nome}:${a.pessoa.matricula}`; if (vistos.has(k)) return false; vistos.add(k); return true; }) });
  }
  return { equipes, servicos };
}

const TEMAS_LICAO = ["A fé que agrada a Deus", "O fruto do Espírito", "A oração do justo", "O amor ao próximo", "A Palavra como lâmpada", "Servir com alegria",
  "A família segundo a Bíblia", "Mordomia cristã", "O perdão", "A esperança da volta de Jesus", "Os dons espirituais", "A santificação", "O testemunho cristão"];
const REVISTAS_EBD = ["Berçário", "Maternal", "Jardim de Infância", "Primários", "Juniores", "Adolescentes", "Juvenis", "Jovens", "Adultos"];

// =========================================================================================================================================
// O BANCO
// =========================================================================================================================================
function recusar(msg, codigo = 2) { console.error(msg); process.exit(codigo); }
async function conectar() {
  if (process.env.E2E_LOCALDB === "1") {
    // Prova local: só pelo shim do equipamento (que fala com o LocalDB por uma ponte .NET) e só num LocalDB de verdade.
    if (typeof sql.__encerrar !== "function") recusar("TRAVA: E2E_LOCALDB=1 só vale pelo equipamento: cd tools/e2e-localdb && E2E_LOCALDB=1 node -r ./shim-mssql.js <script>. Nada feito.");
    const cs = process.env.E2E_CS || "";
    if (!/Server=\(localdb\)\\/i.test(cs)) recusar("TRAVA: E2E_LOCALDB=1, mas E2E_CS não aponta para um (localdb). Nada feito.");
    if (process.env.SQL_CONNECTION_STRING && !/\(localdb\)/i.test(process.env.SQL_CONNECTION_STRING)) recusar("TRAVA: E2E_LOCALDB=1 com SQL_CONNECTION_STRING apontando para fora do LocalDB. Nada feito.");
    const pool = await sql.connect(cs);
    const quem = (await pool.request().query("SELECT DB_NAME() AS banco, CAST(SERVERPROPERTY('IsLocalDB') AS int) AS localdb")).recordset[0];
    if (!quem || quem.localdb !== 1) { await pool.close(); recusar("TRAVA: a conexão não é um LocalDB. Nada feito."); }
    return { pool, banco: `${quem.banco} (LocalDB)` };
  }
  const conexao = process.env.SQL_CONNECTION_STRING;
  if (!conexao) recusar("Defina SQL_CONNECTION_STRING (a conexão do banco de HOMOLOGAÇÃO).", 1);
  const banco = (conexao.match(/(?:Initial Catalog|Database)=([^;]+)/i) || [])[1] || "";
  if (!/homolog/i.test(banco)) recusar(`TRAVA: o banco da conexão é "${banco || "?"}", não é de homologação. Nada feito.`);
  // Lotes grandes: 5 minutos por comando (o padrão do driver, 15 s, não basta para um bloco de mil linhas num banco que acabou de acordar).
  const pool = await sql.connect(/request timeout/i.test(conexao) ? conexao : `${conexao.replace(/;\s*$/, "")};Request Timeout=300000`);
  const real = (await pool.request().query("SELECT DB_NAME() AS banco")).recordset[0].banco;
  if (!/homolog/i.test(real || "")) { await pool.close(); recusar(`TRAVA: conectado em "${real}", que não é de homologação. Nada feito.`); }
  return { pool, banco: real };
}

// As marcas, em SQL (subconsultas) — usadas por --apagar e --contar.
const M_PESSOA = `BETWEEN ${MATRICULA_MIN} AND ${MATRICULA_MAX}`;
const Q_CONG = `SELECT CongregacaoId FROM dbo.Congregacoes WHERE Nome LIKE ${LIKE_F}`;
const Q_AREA = `SELECT AreaId FROM dbo.Areas WHERE Nome LIKE ${LIKE_F}`;
const Q_REG = `SELECT RegiaoId FROM dbo.Regioes WHERE Nome LIKE ${LIKE_F}`;
const Q_EXT = `SELECT ExtensaoId FROM dbo.ExtensoesTenda WHERE Nome LIKE ${LIKE_F}`;
// o fornecedor fictício: CNPJ "99.999.999/..." ou (prebenda) CPF de dígito impossível "999.99x.xxx-xx", sempre com o nome em " (Fictício)"
const Q_FORN = `SELECT FornecedorId FROM dbo.Fornecedores WHERE (CpfCnpj LIKE '${CNPJ_PREFIXO}%' OR CpfCnpj LIKE '999.99_.___-__') AND Nome LIKE ${LIKE_M}`;
const Q_SAIDA = `SELECT SaidaId FROM dbo.SaidasTesouraria WHERE CongregacaoId IN (${Q_CONG}) OR FornecedorId IN (${Q_FORN})`;
const Q_TURMA = `SELECT TurmaId FROM dbo.EbdTurmas WHERE CongregacaoId IN (${Q_CONG})`;
const Q_LICAO = `SELECT LicaoId FROM dbo.EbdLicoes WHERE CongregacaoId IN (${Q_CONG})`;
const Q_ALUNO = `SELECT AlunoId FROM dbo.EbdAlunos WHERE TurmaId IN (${Q_TURMA})`;
const Q_EQUIPE = `SELECT EquipeId FROM dbo.EscalasEquipes WHERE CongregacaoId IN (${Q_CONG})`;
const Q_SERVICO = `SELECT ServicoId FROM dbo.EscalasServicos WHERE CongregacaoId IN (${Q_CONG})`;
const Q_DIST = `SELECT DistritoId FROM dbo.Distritos WHERE Nome LIKE ${LIKE_M}`;
const Q_QUAD = `SELECT QuadranteId FROM dbo.Quadrantes WHERE Nome LIKE ${LIKE_M}`;
const Q_REL = `SELECT RelatorioDepartamentalId FROM dbo.RelatoriosDepartamentais WHERE CongregacaoId IN (${Q_CONG})`;
// as reuniões: as da CLI com a marca no nome e TODAS as dos órgãos locais fictícios (JAI, JEA...: são peças fictícias)
const Q_SESSAO = `SELECT SessaoId FROM dbo.Sessoes WHERE (Descricao LIKE ${LIKE_F} AND OrgaoId IN (SELECT OrgaoId FROM dbo.Orgaos WHERE Sigla IN (N'CLI', N'ASSEMBLEIA_GERAL')))
  OR OrgaoLocalId IN (SELECT OrgaoLocalId FROM dbo.OrgaosLocais WHERE (Nivel = 1 AND ReferenciaId IN (${Q_CONG})) OR (Nivel = 2 AND ReferenciaId IN (${Q_AREA}))
    OR (Nivel = 3 AND ReferenciaId IN (${Q_REG})) OR (Nivel = 4 AND ReferenciaId IN (SELECT QuadranteId FROM dbo.Quadrantes WHERE Nome LIKE ${LIKE_M}))
    OR (Nivel = 5 AND ReferenciaId IN (SELECT DistritoId FROM dbo.Distritos WHERE Nome LIKE ${LIKE_M})))`;
// [tabela, condição] na ordem de APAGAR (filhos antes dos pais). --contar usa a mesma lista.
// Regra: sai o que pertence às peças fictícias (congregações, turmas, equipes, lições...) e o que é da PRÓPRIA ficha da pessoa fictícia (liderança, histórico do
// cargo, vínculos, rastros do login); uma linha que o app criou com a pessoa fictícia FORA das peças fictícias (um dízimo, um aluno, uma escala em outra
// congregação, uma reunião...) faz o --apagar recusar inteiro e dizer a tabela.
const Q_EVENTO = `SELECT EventoId FROM dbo.CalendarioEventos WHERE Titulo LIKE ${LIKE_M}`;
const Q_NOTA = `SELECT NotaId FROM dbo.NotasPastorais WHERE MembroId ${M_PESSOA} OR AutorMembroId ${M_PESSOA} OR ItemId IN (SELECT ItemId FROM dbo.CuidadoItens WHERE CongregacaoId IN (${Q_CONG}))`;
const PURGA = "EXEC sp_set_session_context N'cuidado_purga', 1; "; // a marca de sessão com que o próprio app apaga notas pastorais (gatilho TR_NotasPastorais_Imutavel)
// O que o banco proíbe apagar (gatilhos): FICA, e prende as peças fictícias de que depende (ver apagar()).
const Q_INC = `SELECT IncidenteId FROM dbo.IncidentesProtecao WHERE Protocolo LIKE N'PRO-FICT-%' OR CongregacaoId IN (${Q_CONG})`;
const Q_CRISE = `SELECT CriseId FROM dbo.CriseRegimes WHERE Motivo LIKE N'%(situação fictícia)%'`;
const Q_DEMANDA = `SELECT DemandaId FROM dbo.CriseDemandasImprensa WHERE CriseId IN (${Q_CRISE}) OR Pedido LIKE N'%(pedido fictício)%'`;
const Q_CHECKIN = `SELECT RegistroId FROM dbo.CheckinInfantilRegistros WHERE CongregacaoId IN (${Q_CONG}) OR MenorMembroId ${M_PESSOA}`;
const PERMANENTES = [
  ["IncidentesProtecao", `IncidenteId IN (${Q_INC})`],
  ["IncidenteRelatos", `IncidenteId IN (${Q_INC})`],
  ["IncidenteEnvolvidos", `IncidenteId IN (${Q_INC}) OR MembroId ${M_PESSOA}`],
  ["IncidenteDecisoesCautelares", `EnvolvidoId IN (SELECT EnvolvidoId FROM dbo.IncidenteEnvolvidos WHERE IncidenteId IN (${Q_INC}) OR MembroId ${M_PESSOA})`],
  ["IncidenteLeituras", `IncidenteId IN (${Q_INC}) OR MembroId ${M_PESSOA}`],
  ["IncidenteComunicacoes", `IncidenteId IN (${Q_INC})`],
  ["IncidenteReclassificacoes", `IncidenteId IN (${Q_INC})`],
  ["CriseRegimes", `CriseId IN (${Q_CRISE})`],
  ["CriseHistorico", `CriseId IN (${Q_CRISE})`],
  ["CriseManifestacoes", `CriseId IN (${Q_CRISE})`],
  ["CriseDemandasImprensa", `DemandaId IN (${Q_DEMANDA})`],
  ["CriseDemandaRespostas", `DemandaId IN (${Q_DEMANDA})`],
  ["CheckinInfantilRegistros", `RegistroId IN (${Q_CHECKIN})`],
  ["CheckinInfantilEventos", `RegistroId IN (${Q_CHECKIN}) OR EquipeId IN (SELECT EquipeId FROM dbo.EscalasEquipes WHERE CongregacaoId IN (${Q_CONG}))`],
  ["CheckinInfantilAutorizados", `MenorMembroId ${M_PESSOA}`],
  ["CheckinInfantilAutorizadosVisita", `RegistroId IN (${Q_CHECKIN})`],
  ["CheckinInfantilSegundasVias", `RegistroId IN (${Q_CHECKIN})`],
  ["VoluntariadoResponsaveis", `MenorMembroId ${M_PESSOA} OR ResponsavelMembroId ${M_PESSOA}`],
  ["VistoriasAntecedentes", `MembroId ${M_PESSOA}`],
  ["VistoriasDocumentos", `VistoriaId IN (SELECT VistoriaId FROM dbo.VistoriasAntecedentes WHERE MembroId ${M_PESSOA})`],
  ["MinisterioMenoresPoliticaAceites", `MembroId ${M_PESSOA}`],
  ["MinisterioMenoresConsentimentos", `MenorMembroId ${M_PESSOA} OR ResponsavelMembroId ${M_PESSOA}`],
  ["CuidadoItens", `CongregacaoId IN (${Q_CONG})`],
  ["CuidadoEventos", `ItemId IN (SELECT ItemId FROM dbo.CuidadoItens WHERE CongregacaoId IN (${Q_CONG}))`],
  ["PedidosOracao", `CongregacaoId IN (${Q_CONG}) OR (Origem = N'SITE' AND Texto LIKE N'%(pedido fictício do mural do site)%')`],
  ["SegurancaPlanos", `CongregacaoId IN (${Q_CONG})`],
  ["SegurancaSimulados", `CongregacaoId IN (${Q_CONG})`],
  ["SegurancaVistorias", `CongregacaoId IN (${Q_CONG})`],
  ["SegurancaVistoriaItens", `VistoriaId IN (SELECT VistoriaId FROM dbo.SegurancaVistorias WHERE CongregacaoId IN (${Q_CONG}))`],
  ["SegurancaEquipe", `CongregacaoId IN (${Q_CONG}) OR MembroId ${M_PESSOA}`],
  ["SetoresTecnicosMembros", `MembroId ${M_PESSOA}`],
  ["SetoresTecnicosAdesoes", `MembroId ${M_PESSOA}`],
  ["VoluntariadoAdesoes", `MembroId ${M_PESSOA}`],
  ["ComunicacaoModelos", `Chave LIKE N'massa-ficticia-%' AND Status <> N'RASCUNHO'`]
];
const Q_ENVCOM = `SELECT EnvioId FROM dbo.ComunicacaoEnvios WHERE ModeloId IN (SELECT ModeloId FROM dbo.ComunicacaoModelos WHERE Chave LIKE N'massa-ficticia-%')`;
const Q_ENVIO = `SELECT EnvioId FROM dbo.EnviosMissionarios WHERE CampoId IN (SELECT CampoId FROM dbo.CamposMissionarios WHERE Nome LIKE ${LIKE_M}) OR MembroId ${M_PESSOA}`;
const Q_ENTIDADE = `SELECT EntidadeId FROM dbo.EntidadesVinculadas WHERE RazaoSocial LIKE ${LIKE_F}`;
const Q_BEM = `SELECT BemId FROM dbo.BensPatrimoniais WHERE CongregacaoId IN (${Q_CONG})`;
const Q_ENQ = `SELECT EnqueteId FROM dbo.Enquetes WHERE Titulo LIKE ${LIKE_F}`;
const Q_PERG = `SELECT PerguntaId FROM dbo.PerguntasEnquete WHERE EnqueteId IN (${Q_ENQ})`;
const Q_CAMP = `SELECT CampanhaId FROM dbo.Campanhas WHERE Nome LIKE ${LIKE_F}`;
const Q_ORC = `SELECT OrcamentoId FROM dbo.OrcamentosAnuais WHERE CriadoPor ${M_PESSOA}`;
const Q_EXTR = `SELECT ExtratoId FROM dbo.ExtratosBancarios WHERE ArquivoUrl LIKE N'homolog-ficticio-extrato-%'`;
const Q_CONCB = `SELECT c.ConciliacaoId FROM dbo.ConciliacoesBancarias c JOIN dbo.ExtratosBancarios e ON e.FonteId = c.FonteId AND e.MesReferencia = c.MesReferencia
  WHERE e.ArquivoUrl LIKE N'homolog-ficticio-extrato-%'`;
const Q_PREB = `SELECT PrebendadoId FROM dbo.Prebendados WHERE MembroId ${M_PESSOA}`;
const ALVOS = [
  ["ConciliacaoDivergencias", `ConciliacaoId IN (${Q_CONCB}) OR LancamentoId IN (SELECT LancamentoId FROM dbo.LancamentosTesouraria WHERE CongregacaoId IN (${Q_CONG})) OR SaidaId IN (${Q_SAIDA})`],
  ["ConciliacoesBancarias", `ConciliacaoId IN (${Q_CONCB})`],
  ["ExtratoLinhas", `ExtratoId IN (${Q_EXTR})`],
  ["ExtratosBancarios", `ExtratoId IN (${Q_EXTR})`],
  ["PrebendaRiscosVinculo", `PrebendadoId IN (${Q_PREB})`],
  ["PrebendaGeracoes", `PrebendadoId IN (${Q_PREB})`],
  ["Prebendados", `PrebendadoId IN (${Q_PREB})`],
  ["AtosDesignacao", `NumeroAto LIKE N'ATO-FICT-%' OR MembroId ${M_PESSOA}`],
  ["RateioGeralValores", `RateioGeralId IN (SELECT RateioGeralId FROM dbo.RateiosGerais WHERE FechadoPor ${M_PESSOA})`],
  ["RateioGeralItens", `RateioGeralId IN (SELECT RateioGeralId FROM dbo.RateiosGerais WHERE FechadoPor ${M_PESSOA}) OR FechamentoId IN (SELECT FechamentoId FROM dbo.FechamentosTesouraria WHERE CongregacaoId IN (${Q_CONG}))`],
  ["RateiosGerais", `FechadoPor ${M_PESSOA}`],
  ["IdentidadeTemasUsados", `Origem = N'MANUAL' AND Tema LIKE N'%(tema fictício)%'`],
  ["CheckinInfantilSaude", `MenorMembroId ${M_PESSOA}`],
  ["CheckinInfantilVoluntarios", `EquipeId IN (${Q_EQUIPE}) OR MembroId ${M_PESSOA}`],
  ["MinisterioMenoresSalas", `EquipeId IN (${Q_EQUIPE}) OR ServicoId IN (${Q_SERVICO})`],
  ["VoluntariosHabilitacao", `MembroId ${M_PESSOA}`],
  ["RespostasEnquete", `PerguntaId IN (${Q_PERG}) OR MembroId ${M_PESSOA}`],
  ["OpcoesEnquete", `PerguntaId IN (${Q_PERG})`],
  ["PerguntasEnquete", `EnqueteId IN (${Q_ENQ})`],
  ["PublicoEnqueteCustom", `EnqueteId IN (${Q_ENQ})`],
  ["Enquetes", `Titulo LIKE ${LIKE_F}`],
  ["ConquistasDesbloqueadas", `MembroId ${M_PESSOA}`],
  ["ConquistasEventos", `MembroId ${M_PESSOA}`],
  ["ReceitasAcessorias", `CongregacaoId IN (${Q_CONG}) OR BemId IN (${Q_BEM})`],
  ["CessoesTemplo", `CongregacaoId IN (${Q_CONG})`],
  ["ContasAReceber", `CongregacaoId IN (${Q_CONG}) OR CampanhaId IN (${Q_CAMP})`],
  ["Doacoes", `CongregacaoId IN (${Q_CONG})`],
  ["CampanhaMetas", `CampanhaId IN (${Q_CAMP}) OR CongregacaoId IN (${Q_CONG})`],
  ["OrcamentoLinhas", `OrcamentoId IN (${Q_ORC})`],
  ["OrcamentosAnuais", `CriadoPor ${M_PESSOA}`],
  ["ApolicesSeguro", `BemId IN (${Q_BEM})`],
  ["ImoveisSituacaoFiscal", `BemId IN (${Q_BEM})`],
  ["BensPatrimoniais", `BemId IN (${Q_BEM})`],
  ["ConsentimentosLGPD", `MembroId ${M_PESSOA}`],
  ["ComunicacaoConsentimentos", `MembroId ${M_PESSOA}`, false, "EXEC sp_set_session_context N'comunicacao_purga', 1; "],
  ["ComunicacaoEntregas", `EnvioId IN (${Q_ENVCOM}) OR MembroId ${M_PESSOA}`, false, "EXEC sp_set_session_context N'comunicacao_purga', 1; "],
  ["ComunicacaoEnvios", `EnvioId IN (${Q_ENVCOM})`],
  ["ComunicacaoModelos", `Chave LIKE N'massa-ficticia-%'`],
  ["AFMExameResultados", `MembroId ${M_PESSOA} OR ExameId IN (SELECT ExameId FROM dbo.AFMExames WHERE Observacao LIKE ${LIKE_M})`],
  ["AFMExames", `Observacao LIKE ${LIKE_M}`],
  ["AFMTurmaAlunos", `MembroId ${M_PESSOA} OR TurmaId IN (SELECT TurmaId FROM dbo.AFMTurmas WHERE DisciplinaId IN (SELECT DisciplinaId FROM dbo.AFMDisciplinas WHERE Nome LIKE ${LIKE_F}))`],
  ["AFMTurmas", `DisciplinaId IN (SELECT DisciplinaId FROM dbo.AFMDisciplinas WHERE Nome LIKE ${LIKE_F}) OR DocenteMembroId ${M_PESSOA}`],
  ["AFMCursoMatriculas", `MembroId ${M_PESSOA}`],
  ["AFMDisciplinas", `Nome LIKE ${LIKE_F}`],
  ["AFMCorpoDocente", `MembroId ${M_PESSOA}`],
  ["PareceresCEIConsagracao", `ConsagracaoId IN (SELECT ConsagracaoId FROM dbo.Consagracoes WHERE MembroId ${M_PESSOA})`],
  ["Consagracoes", `MembroId ${M_PESSOA}`],
  ["CredenciaisEclesiasticas", `MembroId ${M_PESSOA}`],
  ["Matriculas_AFM", `MembroId ${M_PESSOA}`],
  ["MarcosMembro", `MembroId ${M_PESSOA}`],
  ["SustentoGeracoes", `EnvioId IN (${Q_ENVIO})`],
  ["RelatoriosCampo", `EnvioId IN (${Q_ENVIO})`],
  ["EnvioSustentoValores", `EnvioId IN (${Q_ENVIO})`],
  ["EnviosMissionarios", `EnvioId IN (${Q_ENVIO})`],
  ["CamposMissionarios", `Nome LIKE ${LIKE_M}`],
  ["PedidosExpansao", `Nome LIKE ${LIKE_F} OR CongregacaoMaeId IN (${Q_CONG}) OR ExtensaoId IN (${Q_EXT})`],
  ["EntidadeDirigentes", `EntidadeId IN (${Q_ENTIDADE})`],
  ["EntidadePrestacoes", `EntidadeId IN (${Q_ENTIDADE})`],
  ["EntidadeIntervencoes", `EntidadeId IN (${Q_ENTIDADE})`],
  ["EntidadesVinculadas", `EntidadeId IN (${Q_ENTIDADE})`],
  ["NotasPastoraisLeituras", `NotaId IN (${Q_NOTA}) OR MembroId ${M_PESSOA}`, false, PURGA],
  ["NotasPastorais", `NotaId IN (${Q_NOTA})`, false, PURGA],
  ["EventoCaixaDestinos", `EventoId IN (${Q_EVENTO})`],
  ["EventoCaixaLancamentos", `EventoId IN (${Q_EVENTO})`],
  ["EventoCaixas", `EventoId IN (${Q_EVENTO})`],
  ["EventoConvidados", `EventoId IN (${Q_EVENTO})`],
  ["EventoOrganizadores", `EventoId IN (${Q_EVENTO})`],
  ["CalendarioPresencasDirigente", `EventoId IN (${Q_EVENTO})`],
  ["CalendarioEventoAreas", `EventoId IN (${Q_EVENTO})`],
  ["CalendarioEventos", `EventoId IN (${Q_EVENTO})`],
  ["CalendarioAnos", `AtaReferencia LIKE ${LIKE_F} AND NOT EXISTS (SELECT 1 FROM dbo.CalendarioEventos ce WHERE ce.Ano = dbo.CalendarioAnos.Ano)`],
  ["PscRespostas", `AvaliacaoId IN (SELECT AvaliacaoId FROM dbo.PscAvaliacoes WHERE CongregacaoId IN (${Q_CONG}))`],
  ["PscReclassificacoes", `CongregacaoId IN (${Q_CONG})`],
  ["PscAvaliacoes", `CongregacaoId IN (${Q_CONG})`],
  ["PrestacoesContas", `CongregacaoId IN (${Q_CONG})`],
  ["AprovacoesRelatorioDepartamental", `RelatorioDepartamentalId IN (${Q_REL})`],
  ["ValoresCampoRelatorioDepartamental", `RelatorioDepartamentalId IN (${Q_REL})`],
  ["RelatoriosDepartamentais", `CongregacaoId IN (${Q_CONG})`],
  ["RepassesInstitucionais", `OrigemTipo = N'DISTRITO' AND OrigemId IN (${Q_DIST})`],
  ["DistritoBalancos", `DistritoId IN (${Q_DIST})`],
  ["DistritoIntervencoes", `DistritoId IN (${Q_DIST})`],
  ["DistritoPeriodos", `DistritoId IN (${Q_DIST})`],
  ["Presencas", `SessaoId IN (${Q_SESSAO})`],
  ["Sessoes", `SessaoId IN (${Q_SESSAO})`],
  ["EscalasAlocacoes", `ServicoId IN (${Q_SERVICO}) OR EquipeId IN (${Q_EQUIPE})`],
  ["EscalasServicos", `CongregacaoId IN (${Q_CONG})`],
  ["EscalasEquipeMembros", `EquipeId IN (${Q_EQUIPE})`],
  ["EscalasEquipes", `CongregacaoId IN (${Q_CONG})`],
  ["EbdCadernetas", `LicaoId IN (${Q_LICAO}) OR TurmaId IN (${Q_TURMA})`],
  ["EbdOfertas", `LicaoId IN (${Q_LICAO})`],
  ["EbdChamadas", `LicaoId IN (${Q_LICAO}) OR TurmaId IN (${Q_TURMA}) OR AlunoId IN (${Q_ALUNO})`],
  ["EbdLicoes", `CongregacaoId IN (${Q_CONG})`],
  ["EbdAlunos", `TurmaId IN (${Q_TURMA})`],
  ["EbdTurmaProfessores", `TurmaId IN (${Q_TURMA})`],
  ["EbdTurmas", `CongregacaoId IN (${Q_CONG})`],
  ["EbdCatalogoRevistas", `Nome LIKE ${LIKE_F}`],
  ["SaidaAprovacoes", `SaidaId IN (${Q_SAIDA})`],
  ["SaidaCotacoes", `SaidaId IN (${Q_SAIDA})`],
  ["SaidasTesouraria", `CongregacaoId IN (${Q_CONG}) OR FornecedorId IN (${Q_FORN})`],
  ["LancamentosTesouraria", `CongregacaoId IN (${Q_CONG})`],
  ["Campanhas", `Nome LIKE ${LIKE_F}`],
  ["ConciliacoesTesouraria", `CongregacaoId IN (${Q_CONG})`],
  ["FechamentosTesouraria", `CongregacaoId IN (${Q_CONG})`],
  ["Dizimistas", `CongregacaoId IN (${Q_CONG})`],
  ["Fornecedores", `FornecedorId IN (${Q_FORN})`],
  ["Lideranca", `MembroId ${M_PESSOA}`],
  ["Assentos", `MembroId ${M_PESSOA}`],
  ["ExtensaoEncarregados", `ExtensaoId IN (${Q_EXT})`],
  ["CargosMinisteriaisHistorico", `MembroId ${M_PESSOA}`],
  ["VinculosFamiliares", `MembroId ${M_PESSOA} OR MembroParenteId ${M_PESSOA}`],
  // rastros do login de quem "entrou como" um papel fictício na homologação
  ["SessoesAtivas", `MembroId ${M_PESSOA}`, true],
  ["AcessoTentativas", `MembroId ${M_PESSOA}`, true],
  ["MembroPins", `MembroId ${M_PESSOA} OR DefinidoPorMembroId ${M_PESSOA}`, true],
  ["CodigosAcessoMembro", `MembroId ${M_PESSOA}`, true],
  ["DesafiosWebAuthn", `MembroId ${M_PESSOA}`, true],
  ["ChavesAcesso", `MembroId ${M_PESSOA}`, true],
  ["Notificacoes", `DestinatarioMembroId ${M_PESSOA}`, true],
  ["NotificacaoPreferencias", `MembroId ${M_PESSOA}`, true],
  ["TermosAssinados", `MembroId ${M_PESSOA}`, true], // os termos que a liderança fictícia assina no primeiro acesso (POST /api/termos/{tipo})
  ["MembroReferencia", `MembroId ${M_PESSOA}`],
  ["OrgaosLocais", `(Nivel = 1 AND ReferenciaId IN (${Q_CONG})) OR (Nivel = 2 AND ReferenciaId IN (${Q_AREA})) OR (Nivel = 3 AND ReferenciaId IN (${Q_REG}))
    OR (Nivel = 4 AND ReferenciaId IN (${Q_QUAD})) OR (Nivel = 5 AND ReferenciaId IN (${Q_DIST}))`],
  ["VinculoCongregacaoArea", `CongregacaoId IN (${Q_CONG}) OR AreaId IN (${Q_AREA})`],
  ["ExtensoesTenda", `ExtensaoId IN (${Q_EXT})`],
  ["Congregacoes", `CongregacaoId IN (${Q_CONG})`],
  ["Areas", `AreaId IN (${Q_AREA})`],
  ["Regioes", `RegiaoId IN (${Q_REG})`],
  ["Quadrantes", `QuadranteId IN (${Q_QUAD})`],
  ["Distritos", `DistritoId IN (${Q_DIST})`],
  ["Bairros", `Nome LIKE ${LIKE_M}`]
];
async function tabelasExistentes(pool) {
  return new Set((await pool.request().query("SELECT name FROM sys.tables")).recordset.map((x) => x.name));
}
async function contar(pool) {
  const existem = await tabelasExistentes(pool);
  const linhas = [];
  for (const [tabela, cond] of PERMANENTES.concat(ALVOS.slice().reverse())) {
    if (!existem.has(tabela)) continue;
    const n = (await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${tabela} WHERE ${cond}`)).recordset[0].n;
    linhas.push([tabela, n]);
  }
  return linhas;
}
async function apagar(pool) {
  const existem = await tabelasExistentes(pool);
  const feito = [];
  try {
    await emTransacao(pool, async (req) => {
      // O que o banco proíbe apagar (gatilhos: itens e eventos do cuidado pastoral, pedidos de oração, vistorias...) FICA — e prende, para sempre, as
      // peças fictícias de que essas linhas dependem (a pessoa, a congregação, a área, o bairro...): o fecho é calculado pelas chaves estrangeiras do
      // próprio banco, a partir das linhas permanentes, subindo até não achar mais nada. Tudo o mais sai.
      const pks = new Map((await ler(req, `SELECT t.name AS t, c.name AS c FROM sys.tables t JOIN sys.indexes i ON i.object_id = t.object_id AND i.is_primary_key = 1
        JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = t.object_id AND c.column_id = ic.column_id
        WHERE (SELECT COUNT(*) FROM sys.index_columns x WHERE x.object_id = i.object_id AND x.index_id = i.index_id) = 1 AND TYPE_NAME(c.user_type_id) IN ('int', 'smallint', 'bigint')`)).map((x) => [x.t, x.c]));
      await req().query("IF OBJECT_ID('tempdb..#Fixos') IS NOT NULL DROP TABLE #Fixos; CREATE TABLE #Fixos (Tabela SYSNAME NOT NULL, Id BIGINT NOT NULL, PRIMARY KEY (Tabela, Id));");
      for (const [tabela, cond] of PERMANENTES) {
        if (!existem.has(tabela) || !pks.has(tabela)) continue;
        await req().query(`INSERT INTO #Fixos (Tabela, Id) SELECT N'${tabela}', [${pks.get(tabela)}] FROM dbo.${tabela} WHERE ${cond}`);
      }
      const fks = await ler(req, `SELECT OBJECT_NAME(fc.parent_object_id) AS filho, COL_NAME(fc.parent_object_id, fc.parent_column_id) AS col, OBJECT_NAME(fc.referenced_object_id) AS pai
        FROM sys.foreign_key_columns fc WHERE (SELECT COUNT(*) FROM sys.foreign_key_columns x WHERE x.constraint_object_id = fc.constraint_object_id) = 1`);
      const alvosNomes = new Set(ALVOS.map((a) => a[0]));
      for (let volta = 0; volta < 12; volta++) {
        let novos = 0;
        for (const fk of fks) {
          if (!alvosNomes.has(fk.pai) || !pks.has(fk.filho) || !pks.has(fk.pai)) continue;
          const r = await req().query(`INSERT INTO #Fixos (Tabela, Id) SELECT DISTINCT N'${fk.pai}', c.[${fk.col}] FROM dbo.[${fk.filho}] c
            JOIN #Fixos f ON f.Tabela = N'${fk.filho}' AND f.Id = c.[${pks.get(fk.filho)}]
            WHERE c.[${fk.col}] IS NOT NULL AND NOT EXISTS (SELECT 1 FROM #Fixos g WHERE g.Tabela = N'${fk.pai}' AND g.Id = c.[${fk.col}])`);
          novos += r.rowsAffected.reduce((s, x) => s + x, 0);
        }
        if (!novos) break;
      }
      const fixos = (await ler(req, "SELECT Tabela, COUNT(*) AS n FROM #Fixos GROUP BY Tabela ORDER BY Tabela")).map((x) => `${x.Tabela}: ${x.n}`);
      if (fixos.length) feito.push(`FICAM (o banco proíbe apagar, ou são peças de que isso depende) — ${fixos.join(", ")}`);
      for (const [tabela, condBase, , prefixo] of ALVOS) {
        if (!existem.has(tabela)) continue;
        const cond = pks.has(tabela) ? `(${condBase}) AND NOT EXISTS (SELECT 1 FROM #Fixos fx WHERE fx.Tabela = N'${tabela}' AND fx.Id = dbo.${tabela}.[${pks.get(tabela)}])` : condBase;
        // Em fatias (cada comando curto, longe do prazo do driver), todas na MESMA transação: ou sai tudo, ou nada. A pessoa é a mais cara (o banco confere
        // as ~400 chaves estrangeiras que apontam para MembroReferencia a cada linha).
        const fatia = tabela === "MembroReferencia" ? 1000 : 20000;
        const t0 = Date.now();
        let n = 0;
        for (;;) {
          const r = await req().query(`${prefixo || ""}DELETE TOP (${fatia}) FROM dbo.${tabela} WHERE ${cond}`);
          const k = r.rowsAffected.reduce((s, x) => s + x, 0);
          n += k;
          if (k < fatia) break;
        }
        if (n) feito.push(`${tabela}: ${n}${Date.now() - t0 > 2000 ? ` (${((Date.now() - t0) / 1000).toFixed(0)} s)` : ""}`);
      }
      await req().query("EXEC sp_set_session_context N'cuidado_purga', NULL; EXEC sp_set_session_context N'comunicacao_purga', NULL; DROP TABLE #Fixos;");
    });
  } catch (e) {
    const m = /table "([^"]+)", column '([^']+)'/i.exec(e.message || "");
    console.error(`NADA FOI APAGADO (a transação foi desfeita): ${e.message}`);
    if (m) console.error(`→ a tabela ${m[1]} (coluna ${m[2]}) ainda aponta para dado fictício — algo foi criado pelo app com essas pessoas/congregações. Apague isso antes (ou deixe a massa como está).`);
    process.exitCode = 1;
    return null;
  }
  return feito;
}

// ------------------------------------------------------------------ etapas ------------------------------------------------------------------
async function etapaTerritorio(pool, mod) {
  const feito = [];
  await emTransacao(pool, async (req) => {
    const temBairro = new Set((await ler(req, `SELECT Nome FROM dbo.Bairros WHERE Nome LIKE ${LIKE_M} AND Ativo = 1`)).map((x) => x.Nome));
    const nb = await inserir(req, "Bairros", ["Nome", "Cidade", "UF", "Lat", "Lng"],
      mod.bairros.filter((b) => !temBairro.has(b.nome)).map((b) => [b.nome, b.nomeCidade, UF, cru(b.lat.toFixed(6)), cru(b.lng.toFixed(6))]));
    if (nb) feito.push(`${nb} bairros`);
    // Distrito (nasce inativo: só o decreto da CLI, na etapa "distritos", o ativa — como a tela faz) e Quadrantes ligados a ele.
    const temDist = new Set((await ler(req, `SELECT Nome FROM dbo.Distritos WHERE Nome LIKE ${LIKE_M}`)).map((x) => x.Nome));
    const nd = await inserir(req, "Distritos", ["Nome", "Ativo"], mod.distritos.filter((d) => !temDist.has(d.nome)).map((d) => [d.nome, false]));
    if (nd) feito.push(`${nd} distrito`);
    const distId = new Map((await ler(req, `SELECT DistritoId, Nome FROM dbo.Distritos WHERE Nome LIKE ${LIKE_M}`)).map((x) => [x.Nome, x.DistritoId]));
    const temQuad = new Set((await ler(req, `SELECT Nome FROM dbo.Quadrantes WHERE Nome LIKE ${LIKE_M}`)).map((x) => x.Nome));
    const nq = await inserir(req, "Quadrantes", ["Nome", "Ativo", "DistritoId"], mod.quadrantes.filter((q) => !temQuad.has(q.nome))
      .map((q) => [q.nome, q.ativo, q.distrito === null ? null : distId.get(mod.distritos[q.distrito].nome)]));
    if (nq) feito.push(`${nq} quadrantes`);
    const quadId = new Map((await ler(req, `SELECT QuadranteId, Nome FROM dbo.Quadrantes WHERE Nome LIKE ${LIKE_M}`)).map((x) => [x.Nome, x.QuadranteId]));
    const temReg = new Set((await ler(req, `SELECT Nome FROM dbo.Regioes WHERE Nome LIKE ${LIKE_F}`)).map((x) => x.Nome));
    const nr = await inserir(req, "Regioes", ["Nome", "Subsede", "Ativa", "QuadranteId"],
      mod.regioes.filter((x) => !temReg.has(x.nome)).map((x) => [x.nome, x.cidade === 1, true, quadId.get(mod.quadrantes[x.quadrante].nome)]));
    if (nr) feito.push(`${nr} regiões`);
    const regId = new Map((await ler(req, `SELECT RegiaoId, Nome FROM dbo.Regioes WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.RegiaoId]));
    const temArea = new Set((await ler(req, `SELECT Nome FROM dbo.Areas WHERE Nome LIKE ${LIKE_F}`)).map((x) => x.Nome));
    const na = await inserir(req, "Areas", ["Nome", "Ativa", "AtivadaEm", "RegiaoId"],
      mod.areas.filter((a) => !temArea.has(a.nome)).map((a) => [a.nome, true, "2018-01-01", regId.get(mod.regioes[a.regiao].nome)]));
    if (na) feito.push(`${na} áreas`);
    const areaId = new Map((await ler(req, `SELECT AreaId, Nome FROM dbo.Areas WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.AreaId]));
    const temCong = new Set((await ler(req, `SELECT Nome FROM dbo.Congregacoes WHERE Nome LIKE ${LIKE_F}`)).map((x) => x.Nome));
    const nc = await inserir(req, "Congregacoes",
      ["Nome", "Ativa", "AreaId", "ValorAluguelMensal", "ValorLoteMensal", "Endereco", "Bairro", "Cidade", "Estado", "Cep", "Horarios", "Lat", "Lng", "FundacaoAno", "Categoria"],
      mod.congs.filter((c) => !temCong.has(c.nome)).map((c) => [c.nome, true, areaId.get(mod.areas[c.area].nome), c.aluguel ? reais(c.aluguel) : null, c.lote ? reais(c.lote) : null,
        c.endereco, mod.bairros[c.bairro].nome, c.nomeCidade, UF, mod.bairros[c.bairro].cep, c.horarios, cru(c.lat.toFixed(6)), cru(c.lng.toFixed(6)), c.fundacao, "CONGREGACAO"]));
    if (nc) feito.push(`${nc} congregações`);
    const congId = new Map((await ler(req, `SELECT CongregacaoId, Nome FROM dbo.Congregacoes WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.CongregacaoId]));
    const comVinculo = new Set((await ler(req, `SELECT CongregacaoId FROM dbo.VinculoCongregacaoArea WHERE DataFim IS NULL AND CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
    const nv = await inserir(req, "VinculoCongregacaoArea", ["CongregacaoId", "AreaId", "DataInicio"],
      mod.congs.filter((c) => !comVinculo.has(congId.get(c.nome))).map((c) => [congId.get(c.nome), areaId.get(mod.areas[c.area].nome), `${Math.max(2018, c.fundacao)}-01-01`]));
    if (nv) feito.push(`${nv} vínculos congregação × área`);
    // Os órgãos que a tela de catálogos cria junto com a unidade (GestaoCatalogos::criarOrgaosAutomaticos).
    const orgaos = [];
    for (const c of mod.congs) orgaos.push(["JAI", `Junta de Articulação Institucional — ${c.nome}`, 1, congId.get(c.nome)]);
    for (const a of mod.areas) { orgaos.push(["JEA", `Junta Executiva de Área — ${a.nome}`, 2, areaId.get(a.nome)]); orgaos.push(["JUC", `Junta de Contas de Área — ${a.nome}`, 2, areaId.get(a.nome)]); }
    for (const g of mod.regioes) for (const [s, n] of [["CRA", "Conselho Regional de Administração"], ["TER", "Tribunal Eclesiástico Regional"], ["CRAF", "Conselho Regional de Auditoria e Fiscalização"]]) orgaos.push([s, `${n} — ${g.nome}`, 3, regId.get(g.nome)]);
    for (const q of mod.quadrantes) for (const [s, n] of [["CEQ", "Colegiado Estratégico de Quadrante"], ["CAQ", "Câmara de Arbitragem do Quadrante"]]) orgaos.push([s, `${n} — ${q.nome}`, 4, quadId.get(q.nome)]);
    const temOrgao = new Set((await ler(req, "SELECT Nivel, ReferenciaId, Sigla FROM dbo.OrgaosLocais WHERE ReferenciaId IS NOT NULL")).map((x) => `${x.Nivel}:${x.ReferenciaId}:${x.Sigla}`));
    const no = await inserir(req, "OrgaosLocais", ["Sigla", "Nome", "Nivel", "ReferenciaId", "Ativo"], orgaos.filter((o) => !temOrgao.has(`${o[2]}:${o[3]}:${o[0]}`)).map((o) => [...o, true]));
    if (no) feito.push(`${no} órgãos locais`);
    const temExt = new Set((await ler(req, `SELECT Nome FROM dbo.ExtensoesTenda WHERE Nome LIKE ${LIKE_F}`)).map((x) => x.Nome));
    const ne = await inserir(req, "ExtensoesTenda", ["Nome", "CongregacaoMaeId", "Ativa", "Endereco", "Bairro", "Cidade", "UF", "AbertaEm", "Lat", "Lng"],
      mod.extensoes.filter((e) => !temExt.has(e.nome)).map((e) => [e.nome, congId.get(e.mae.nome), true, e.endereco, mod.bairros[e.bairro].nome, e.mae.nomeCidade, UF, isoDe(e.aberta), cru(e.lat.toFixed(6)), cru(e.lng.toFixed(6))]));
    if (ne) feito.push(`${ne} extensões`);
  });
  return feito;
}

async function mapas(pool) {
  const req = () => pool.request();
  const m = {
    cong: new Map((await ler(req, `SELECT CongregacaoId, Nome FROM dbo.Congregacoes WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.CongregacaoId])),
    area: new Map((await ler(req, `SELECT AreaId, Nome FROM dbo.Areas WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.AreaId])),
    regiao: new Map((await ler(req, `SELECT RegiaoId, Nome FROM dbo.Regioes WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.RegiaoId])),
    distrito: new Map((await ler(req, `SELECT DistritoId, Nome FROM dbo.Distritos WHERE Nome LIKE ${LIKE_M}`)).map((x) => [x.Nome, x.DistritoId])),
    quadrante: new Map((await ler(req, `SELECT QuadranteId, Nome FROM dbo.Quadrantes WHERE Nome LIKE ${LIKE_M}`)).map((x) => [x.Nome, x.QuadranteId])),
    ext: new Map((await ler(req, `SELECT ExtensaoId, Nome FROM dbo.ExtensoesTenda WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Nome, x.ExtensaoId])),
    bairro: new Map((await ler(req, `SELECT BairroId, Nome FROM dbo.Bairros WHERE Nome LIKE ${LIKE_M} AND Ativo = 1`)).map((x) => [x.Nome, x.BairroId])),
    depto: new Map((await ler(req, "SELECT DepartamentoId, Sigla FROM dbo.Departamentos")).map((x) => [x.Sigla, x.DepartamentoId])),
    papel: new Map((await ler(req, "SELECT PapelId, Nome FROM dbo.Papeis")).map((x) => [x.Nome, x.PapelId]))
  };
  return m;
}
function exigirTerritorio(mod, m) {
  const faltam = mod.congs.filter((c) => !m.cong.has(c.nome)).length + mod.extensoes.filter((e) => !m.ext.has(e.nome)).length + mod.bairros.filter((b) => !m.bairro.has(b.nome)).length;
  if (faltam) throw new Error(`faltam ${faltam} peças do território fictício: rode a etapa "territorio" antes`);
}

async function etapaMembros(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const feito = [];
  const existentes = new Set((await ler(() => pool.request(), `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  const faltam = mod.pessoas.filter((p) => !existentes.has(p.matricula));
  const COLS = ["MembroId", "Nome", "CongregacaoId", "Status", "SituacaoMembro", "DataNascimento", "DataAdmissao", "DataBatismo", "FormaAdmissao", "IgrejaAnterior",
    "EstadoCivil", "Sexo", "Telefone", "Email", "DepartamentoId", "CargoMinisterial", "DizimistaFiel", "ExtensaoId", "DataSaida", "MotivoSaida", "DataAfastamento",
    "Endereco", "EnderecoLogradouro", "EnderecoNumero", "EnderecoComplemento", "EnderecoBairroId", "EnderecoCidade", "EnderecoUF", "EnderecoCep"];
  const linha = (p) => {
    const end = enderecoDe(p, mod.bairros);
    const depto = departamentoDe(p);
    const temContato = p.idade >= 13 && p.status !== "FALECIDO";
    return [p.matricula, p.nome, m.cong.get(p.cong.nome), p.status, p.situacao, isoDe(p.nasc), p.admissao ? isoDe(p.admissao) : null, p.batismo ? isoDe(p.batismo) : null,
      p.forma || null, p.igrejaAnterior || null, p.estadoCivil || null, p.sexo, temContato && (p.lider || (p.matricula % 100) < 85) ? telefoneDe(p.matricula) : null,
      temContato && !p.lider && p.idade >= 16 && (p.matricula % 100) < 55 ? emailDe(p) : null, depto ? m.depto.get(depto) || null : null, p.cargo,
      p.dizimistaFiel === undefined ? null : p.dizimistaFiel, p.extensao ? m.ext.get(p.extensao.nome) : null, p.saida ? isoDe(p.saida) : null, p.motivoSaida || null,
      p.afastamento ? isoDe(p.afastamento) : null, end.linha, p.casa.logradouro, p.casa.numero, p.casa.complemento, m.bairro.get(end.bairro.nome), end.bairro.nomeCidade, UF, end.bairro.cep];
  };
  for (let i = 0; i < faltam.length; i += 500) {
    const bloco = faltam.slice(i, i + 500);
    await emTransacao(pool, (req) => inserir(req, "MembroReferencia", COLS, bloco.map(linha), 250));
  }
  if (faltam.length) feito.push(`${faltam.length} pessoas`);
  // #124: a ficha que já existia com um nome que repete (criada antes da regra) recebe o nome único do modelo — só se ainda tem o nome gerado (o que alguém
  // mudou na homologação fica como está)
  const renomear = mod.pessoas.filter((p) => p.nomeGerado && existentes.has(p.matricula));
  let renomeadas = 0;
  for (const p of renomear) {
    const r = await pool.request().input("m", sql.Int, p.matricula).input("novo", sql.NVarChar(200), p.nome).input("antigo", sql.NVarChar(200), p.nomeGerado)
      .query("UPDATE dbo.MembroReferencia SET Nome = @novo WHERE MembroId = @m AND Nome = @antigo");
    renomeadas += r.rowsAffected[0] || 0;
  }
  if (renomeadas) feito.push(`${renomeadas} nome(s) repetido(s) acertado(s) com um nome do meio (#124)`);

  // Vínculos familiares: uma linha por par (o app recusa o par repetido em qualquer sentido). Responsável Legal fica 0: na tela, a marca vale para
  // "a outra pessoa" da linha, o contrário do sentido do rótulo "Pai/Mãe de" — a massa não força esse caso ambíguo.
  const tipos = new Map((await ler(() => pool.request(), "SELECT TipoVinculoId, Codigo FROM dbo.TiposVinculoFamiliar")).map((x) => [x.Codigo, x.TipoVinculoId]));
  const temPar = new Set((await ler(() => pool.request(), `SELECT MembroId, MembroParenteId FROM dbo.VinculosFamiliares WHERE MembroId ${M_PESSOA} OR MembroParenteId ${M_PESSOA}`))
    .flatMap((x) => [`${x.MembroId}:${x.MembroParenteId}`, `${x.MembroParenteId}:${x.MembroId}`]));
  const novos = mod.vinculos.filter((v) => tipos.has(v.tipo) && !temPar.has(`${v.a.matricula}:${v.b.matricula}`))
    .map((v) => [v.a.matricula, v.b.matricula, tipos.get(v.tipo), false, MATRICULA_MIN + 2]);
  for (let i = 0; i < novos.length; i += 2000) await emTransacao(pool, (req) => inserir(req, "VinculosFamiliares", ["MembroId", "MembroParenteId", "TipoVinculoId", "ResponsavelLegal", "CriadoPor"], novos.slice(i, i + 2000), 1000));
  if (novos.length) feito.push(`${novos.length} vínculos familiares`);

  // Histórico do cargo (a escada da v8.2): as linhas fechadas dos degraus de baixo e a aberta do cargo de hoje, como a 157 grava ("LEGADO").
  const comHist = new Set((await ler(() => pool.request(), `SELECT DISTINCT MembroId FROM dbo.CargosMinisteriaisHistorico WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  const hist = [];
  for (const p of mod.pessoas) {
    if (!p.carreira || comHist.has(p.matricula)) continue;
    for (const h of p.carreira) hist.push([p.matricula, h.cargo, isoDe(h.desde), h.ate ? isoDe(h.ate) : null, "LEGADO", "Massa fictícia de homologação (semear-homologacao-grande)."]);
  }
  for (let i = 0; i < hist.length; i += 2000) await emTransacao(pool, (req) => inserir(req, "CargosMinisteriaisHistorico", ["MembroId", "Cargo", "Desde", "Ate", "Origem", "Observacao"], hist.slice(i, i + 2000), 1000));
  if (hist.length) feito.push(`${hist.length} linhas de histórico de cargo`);
  return feito;
}

async function etapaLideranca(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const existentes = new Set((await ler(() => pool.request(), `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  if (mod.lideres.some((p) => !existentes.has(p.matricula))) throw new Error('faltam pessoas fictícias: rode a etapa "membros" antes');
  const feito = [];
  const avisos = [];
  await emTransacao(pool, async (req) => {
    const temLid = new Set((await ler(req, `SELECT MembroId FROM dbo.Lideranca WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
    const linhas = [];
    for (const p of mod.lideres) {
      if (temLid.has(p.matricula)) continue;
      const papelId = m.papel.get(p.lider.papel);
      if (!papelId) { avisos.push(`papel "${p.lider.papel}" não existe neste banco: ${p.matricula} ficou sem login`); continue; }
      const e = p.lider.escopo;
      const escopoId = e.tipo === "CONGREGACAO" ? m.cong.get(e.cong.nome) : e.tipo === "AREA" ? m.area.get(e.area.nome) : e.tipo === "REGIAO" ? m.regiao.get(e.regiao.nome)
        : e.tipo === "DISTRITO" ? m.distrito.get(e.distrito.nome) : e.tipo === "QUADRANTE" ? m.quadrante.get(e.quadrante.nome) : null;
      linhas.push([p.matricula, papelId, e.tipo, escopoId, hashSenha(SENHA)]);
    }
    const n = await inserir(req, "Lideranca", ["MembroId", "PapelId", "EscopoTipo", "EscopoId", "SenhaHash"], linhas);
    if (n) feito.push(`${n} lideranças com senha`);
    // Encarregado de cada Extensão da Tenda (um vigente por Extensão).
    const temEnc = new Set((await ler(req, `SELECT ExtensaoId FROM dbo.ExtensaoEncarregados WHERE Ate IS NULL AND ExtensaoId IN (${Q_EXT})`)).map((x) => x.ExtensaoId));
    const enc = mod.extensoes.filter((e) => e.encarregado && !temEnc.has(m.ext.get(e.nome)))
      .map((e) => [m.ext.get(e.nome), e.encarregado.pessoa.matricula, isoDe(e.encarregado.desde), MATRICULA_MIN + 2, momento(e.encarregado.desde, 15)]);
    const ne = await inserir(req, "ExtensaoEncarregados", ["ExtensaoId", "MembroId", "Desde", "RegistradoPor", "RegistradoEm"], enc);
    if (ne) feito.push(`${ne} encarregados de Extensão`);
    // Assentos da Diretoria Executiva e do Conselho Fiscal (mandato 2023–2027). Assento já ocupado por outra pessoa (o índice único do cargo) fica como está:
    // a massa nunca tira ninguém de um assento.
    const orgaoId = new Map((await ler(req, "SELECT OrgaoId, Sigla FROM dbo.Orgaos")).map((x) => [x.Sigla, x.OrgaoId]));
    const ocupados = new Set((await ler(req, "SELECT OrgaoId, CargoOuFuncao, MembroId FROM dbo.Assentos WHERE DataFim IS NULL"))
      .flatMap((x) => [`${x.OrgaoId}:${x.CargoOuFuncao}`, `p:${x.MembroId}:${x.OrgaoId}`]));
    const assentos = [];
    for (const p of mod.pessoas.filter((x) => x.assento)) {
      const oid = orgaoId.get(p.assento.orgao);
      if (!oid || ocupados.has(`p:${p.matricula}:${oid}`)) continue;
      if (ocupados.has(`${oid}:${p.assento.cargo}`)) { avisos.push(`o assento ${p.assento.cargo} (${p.assento.orgao}) já tem titular: ${p.matricula} ficou sem ele`); continue; }
      assentos.push([oid, p.matricula, "FUNCAO", p.assento.cargo, "2023-01-15", "2027-01-14"]);
    }
    const na = await inserir(req, "Assentos", ["OrgaoId", "MembroId", "TipoAssento", "CargoOuFuncao", "DataInicio", "DataTerminoPrevisao"], assentos);
    if (na) feito.push(`${na} assentos (Diretoria e Conselho Fiscal)`);
  });
  for (const a of avisos) console.log(`  (aviso: ${a})`);
  return feito;
}

// ------------------------------------------------------------------ reuniões (CLI e JAI) ------------------------------------------------------------------
// A CLI: uma reunião ordinária por mês (o 3º sábado), encerrada, com a presença de quem é dela (pastores, evangelistas e dirigentes, cada um desde que está no
// cargo). Ninguém leva falta sem justificativa: a ausência vem justificada (com o motivo do catálogo do Art. 149 §2º) — assim a apuração das 3 faltas da v8.1
// nunca exclui ninguém da massa. A JAI de cada congregação: uma por mês no último ano, com o dirigente, o tesoureiro e os oficiais dela.
const MOTIVOS_FALTA = [["SAUDE", "Consulta médica (dado fictício)."], ["VIAGEM_PROFISSIONAL", "Viagem a trabalho (dado fictício)."], ["EMERGENCIA_FAMILIAR", "Emergência na família (dado fictício)."], ["LUTO", "Falecimento na família (dado fictício)."]];
const terceiroSabado = (ano, mes) => { let d = primeiroDiaMes(ano, mes); while (diaSemana(d) !== 6) d++; return d + 14; };
function gerarReunioes(mod) {
  const r = criarRng("reunioes");
  const cli = [];
  const oficiais = mod.pessoas.filter((p) => p.status === "ATIVO" && (["PASTOR", "EVANGELISTA"].includes(p.cargo) || (p.lider && p.lider.papel === "Dirigente de Congregação")));
  const desdeNoCargo = (p) => (p.carreira && p.carreira.length ? p.carreira[p.carreira.length - 1].desde : BASE - 3650);
  for (const mes of MESES) {
    const dia = terceiroSabado(mes.ano, mes.mes);
    if (dia > BASE) continue;
    const pres = [];
    for (const p of oficiais) {
      if (!(p.lider && p.lider.papel === "Dirigente de Congregação") && desdeNoCargo(p) > dia) continue;
      const presente = r.chance(0.88 * (0.3 + 0.7 * atividade(p, dia)));
      const motivo = presente ? null : r.pick(MOTIVOS_FALTA);
      pres.push({ pessoa: p, presente, motivo });
    }
    const decreto = mod.distritos.find((d) => d.decretoCli === isoDe(dia));
    cli.push({ dia, pres, decreto: decreto || null,
      pauta: decreto ? `Leitura da ata anterior; relatórios das Áreas; decreto de ativação do ${decreto.nome} (Art. 126-K); consagrações; avisos.`
        : r.pick(["Leitura da ata anterior; relatórios das Áreas; calendário do trimestre; consagrações; avisos.", "Leitura da ata anterior; prestação de contas do mês; missões; avisos.",
          "Leitura da ata anterior; relatórios dos departamentos; escalas da Santa Ceia; avisos."]) });
  }
  const jai = [];
  for (const c of mod.congs) {
    const membrosJai = c.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && (p.lider || ["PRESBITERO", "DIACONO", "EVANGELISTA", "PASTOR"].includes(p.cargo))).slice(0, 9);
    for (const mes of MESES.slice(-12)) {
      const dia = terceiroSabado(mes.ano, mes.mes) - 7; // o 2º sábado
      if (dia > BASE || membrosJai.length < 2) continue;
      jai.push({ cong: c, dia, pres: membrosJai.map((p) => ({ pessoa: p, presente: r.chance(0.85 * (0.3 + 0.7 * atividade(p, dia))) })) });
    }
  }
  return { cli, jai };
}
async function etapaReunioes(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const orgaoCli = (await ler(req0, "SELECT OrgaoId FROM dbo.Orgaos WHERE Sigla = N'CLI'"))[0];
  if (!orgaoCli) return ["(sem o órgão CLI neste banco: reuniões puladas)"];
  const reun = gerarReunioes(mod);
  const feito = [];
  // CLI: identificadas pela descrição com a marca; refazer pula as que já existem (pela data).
  const temCli = new Set((await ler(req0, `SELECT CONVERT(char(10), DataSessao, 23) AS d FROM dbo.Sessoes WHERE OrgaoId = ${orgaoCli.OrgaoId} AND Descricao LIKE ${LIKE_F}`)).map((x) => x.d));
  const novasCli = reun.cli.filter((s) => !temCli.has(isoDe(s.dia)));
  if (novasCli.length) {
    await emTransacao(pool, async (req) => {
      await inserir(req, "Sessoes", ["OrgaoId", "Descricao", "DataSessao", "TipoSessao", "Status", "QuorumAtingido", "DataConvocacao", "DataPrevista", "Pauta", "ContaFaltasCLI"],
        novasCli.map((s) => [orgaoCli.OrgaoId, `Reunião ordinária da CLI — ${isoDe(s.dia).split("-").reverse().join("/")}${SUF_F}`, isoDe(s.dia), "ORDINARIA", "ENCERRADA", true,
          isoDe(s.dia - 15), isoDe(s.dia), s.pauta, true]));
      const sid = new Map((await ler(req, `SELECT SessaoId, CONVERT(char(10), DataSessao, 23) AS d FROM dbo.Sessoes WHERE OrgaoId = ${orgaoCli.OrgaoId} AND Descricao LIKE ${LIKE_F}`)).map((x) => [x.d, x.SessaoId]));
      const pres = novasCli.flatMap((s) => s.pres.map((x) => [sid.get(isoDe(s.dia)), x.pessoa.matricula, x.presente, !x.presente, x.motivo ? x.motivo[1] : null, true, x.motivo ? x.motivo[0] : null]));
      await inserir(req, "Presencas", ["SessaoId", "MembroId", "Presente", "FaltaJustificada", "MotivoJustificativa", "EsperadoCLI", "MotivoCodigo"], pres, 1000);
      feito.push(`${novasCli.length} reuniões da CLI com ${pres.length} presenças`);
    });
  }
  // JAI: por congregação, numa transação cada; congregação que já tem reunião da JAI fictícia é pulada.
  const jaiId = new Map((await ler(req0, `SELECT OrgaoLocalId, ReferenciaId FROM dbo.OrgaosLocais WHERE Nivel = 1 AND Sigla = N'JAI' AND ReferenciaId IN (${Q_CONG})`)).map((x) => [x.ReferenciaId, x.OrgaoLocalId]));
  const comJai = new Set((await ler(req0, `SELECT DISTINCT OrgaoLocalId FROM dbo.Sessoes WHERE OrgaoLocalId IS NOT NULL AND Descricao LIKE ${LIKE_F}`)).map((x) => x.OrgaoLocalId));
  let nj = 0, np = 0;
  for (const c of mod.congs) {
    const olId = jaiId.get(m.cong.get(c.nome));
    if (!olId || comJai.has(olId)) continue;
    const sessoes = reun.jai.filter((s) => s.cong === c);
    if (!sessoes.length) continue;
    await emTransacao(pool, async (req) => {
      await inserir(req, "Sessoes", ["OrgaoLocalId", "Descricao", "DataSessao", "TipoSessao", "Status", "QuorumAtingido", "DataConvocacao", "DataPrevista", "Pauta", "ContaFaltasCLI"],
        sessoes.map((s) => [olId, `Reunião da JAI — ${c.nome.replace(SUF_F, "")} — ${isoDe(s.dia).split("-").reverse().join("/")}${SUF_F}`, isoDe(s.dia), "ORDINARIA", "ENCERRADA", true,
          isoDe(s.dia - 7), isoDe(s.dia), "Leitura da ata anterior; tesouraria do mês; relatórios dos departamentos; manutenção do templo; avisos.", false]));
      const sid = new Map((await ler(req, `SELECT SessaoId, CONVERT(char(10), DataSessao, 23) AS d FROM dbo.Sessoes WHERE OrgaoLocalId = ${olId} AND Descricao LIKE ${LIKE_F}`)).map((x) => [x.d, x.SessaoId]));
      const pres = sessoes.flatMap((s) => s.pres.map((x) => [sid.get(isoDe(s.dia)), x.pessoa.matricula, x.presente]));
      await inserir(req, "Presencas", ["SessaoId", "MembroId", "Presente"], pres, 1000);
      nj += sessoes.length; np += pres.length;
    });
  }
  if (nj) feito.push(`${nj} reuniões da JAI com ${np} presenças`);
  return feito;
}

// ------------------------------------------------------------------ o Distrito (decreto, Dízimo Institucional, balanço) ------------------------------------------------------------------
// Depois da tesouraria: o decreto da CLI (a reunião de março/2025) ativa o Distrito com o período do dinheiro desde o mês do registro (como distritosDb.ativar), o CDE
// nasce junto; o Dízimo Institucional de cada mês (10% do Total Final dos fechamentos com o repasse gravado para o Distrito — calculado do banco, nunca digitado)
// é registrado e repassado pelo Tesoureiro de Distrito até o dia 5 do mês seguinte; o balanço de 2025 foi devolvido uma vez pelo NIF (Conselho Fiscal) e aprovado na
// segunda versão (quem analisa nunca é quem enviou).
async function etapaDistritos(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const feito = [];
  const orgaoCli = (await ler(req0, "SELECT OrgaoId FROM dbo.Orgaos WHERE Sigla = N'CLI'"))[0];
  const param = (await ler(req0, "SELECT PercentualDizimoInstitucional AS p FROM dbo.ParametrosRepasseInstitucional WHERE ParametroId = 1"))[0];
  const percentual = param ? Number(param.p) : 10;
  const pastor = (d) => mod.lideres.find((p) => p.lider.papel === "Pastor Distrital" && p.lider.escopo.distrito === d);
  const tesoureiro = (d) => mod.lideres.find((p) => p.lider.papel === "Tesoureiro de Distrito" && p.lider.escopo.distrito === d);
  for (const d of mod.distritos) {
    const did = m.distrito.get(d.nome);
    if (!did) throw new Error('falta o Distrito fictício: rode a etapa "territorio" antes');
    const sessao = orgaoCli && (await ler(req0, `SELECT SessaoId FROM dbo.Sessoes WHERE OrgaoId = ${orgaoCli.OrgaoId} AND DataSessao = '${d.decretoCli}' AND Status = N'ENCERRADA' AND Descricao LIKE ${LIKE_F}`))[0];
    if (!sessao) throw new Error('falta a reunião da CLI do decreto: rode a etapa "reunioes" antes');
    const pd = pastor(d), td = tesoureiro(d);
    const quemRegistra = td ? td.matricula : MATRICULA_MIN + 3;
    await emTransacao(pool, async (req) => {
      if (!(await ler(req, `SELECT TOP 1 1 AS x FROM dbo.DistritoPeriodos WHERE DistritoId = ${did}`)).length) {
        await inserir(req, "DistritoPeriodos", ["DistritoId", "Legado", "AtivadoEm", "FinanceiroDesdeMes", "AtivacaoSessaoId", "Gatilho", "Cidade", "UF", "Fundamentacao", "AtivacaoRegistradaPor", "AtivacaoRegistradaEm"],
          [[did, false, d.decretoCli, d.desdeMes, sessao.SessaoId, "METROPOLE", d.nomeCidade, UF,
            `Capital fora da sede de origem, com congregações bastantes para a administração própria (decreto da CLI de ${d.decretoCli.split("-").reverse().join("/")}; dado fictício).`, MATRICULA_MIN + 2, `${d.registradoEm}T14:00:00`]]);
        await req().query(`UPDATE dbo.Distritos SET Ativo = 1 WHERE DistritoId = ${did}`);
        await req().query(`IF NOT EXISTS (SELECT 1 FROM dbo.OrgaosLocais WHERE Nivel = 5 AND ReferenciaId = ${did} AND Sigla = N'CDE')
          INSERT INTO dbo.OrgaosLocais (Sigla, Nome, Nivel, ReferenciaId, Ativo) VALUES (N'CDE', ${lit(`Conselho Distrital Eclesiástico — ${d.nome}`)}, 5, ${did}, 1)`);
        feito.push(`${d.nome}: decreto, período desde ${d.desdeMes} e CDE`);
      }
      // Dízimo Institucional: um por mês fechado do período (todas as congregações do território fecharam), do banco.
      const meses = await ler(req, `SELECT f.MesReferencia AS mes, SUM(f.TotalFinal) AS soma, MAX(f.DataFechamento) AS ultimo FROM dbo.FechamentosTesouraria f
        WHERE f.RepasseDistritoId = ${did} AND NOT EXISTS (SELECT 1 FROM dbo.RepassesInstitucionais ri WHERE ri.OrigemTipo = N'DISTRITO' AND ri.OrigemId = ${did} AND ri.MesReferencia = f.MesReferencia)
        GROUP BY f.MesReferencia ORDER BY f.MesReferencia`);
      const r = criarRng(`distrito:${d.i}`);
      const linhas = meses.map((x) => {
        const soma = Math.round(Number(x.soma) * 100);
        const valor = Math.round(soma * percentual / 100);
        const fech = new Date(x.ultimo).getTime() / DIA_MS;
        // um mês de 2025 repassado com atraso (o aviso de retenção da v9.3 o mostraria), os outros no prazo
        const atraso = x.mes === `${d.desdeMes.slice(0, 4)}-12` ? r.int(6, 10) : 0;
        const dia = Math.floor(fech) + 1 + atraso;
        return [N_DISTRITO, did, d.nome, x.mes, reais(soma), cru(percentual.toFixed(2)), reais(valor), "REPASSADO", momento(dia, 16, r.int(0, 59)), quemRegistra, quemRegistra, momento(dia, 11, r.int(0, 59))];
      });
      await inserir(req, "RepassesInstitucionais", ["OrigemTipo", "OrigemId", "OrigemNome", "MesReferencia", "ValorArrecadadoLiquido", "Percentual", "ValorRepasse", "Status", "DataRepasse",
        "RepassadoPor", "RegistradoPor", "CriadoEm"], linhas);
      if (linhas.length) feito.push(`${d.nome}: ${linhas.length} meses de Dízimo Institucional`);
      // Balanço de cada ano inteiro do período até o ano anterior à data-base (prazo 31/03 do ano seguinte): devolvido uma vez, aprovado na 2ª versão.
      const anos = (await ler(req, `SELECT DISTINCT LEFT(MesReferencia, 4) AS ano FROM dbo.FechamentosTesouraria WHERE RepasseDistritoId = ${did}`)).map((x) => Number(x.ano)).filter((a) => a < ANO_BASE);
      const cf = mod.conselhoFiscal[0];
      for (const ano of anos) {
        if ((await ler(req, `SELECT TOP 1 1 AS x FROM dbo.DistritoBalancos WHERE DistritoId = ${did} AND Ano = ${ano}`)).length) continue;
        const t = (await ler(req, `SELECT (SELECT ISNULL(SUM(ValorRepasseGeral), 0) FROM dbo.FechamentosTesouraria WHERE RepasseDistritoId = ${did} AND Status = 'REPASSADO' AND LEFT(MesReferencia, 4) = '${ano}') AS rec,
          (SELECT ISNULL(SUM(ValorRepasse), 0) FROM dbo.RepassesInstitucionais WHERE OrigemTipo = N'DISTRITO' AND OrigemId = ${did} AND Status = N'REPASSADO' AND LEFT(MesReferencia, 4) = '${ano}') AS diz`))[0];
        const rec = Math.round(Number(t.rec) * 100), desp = Math.round(Number(t.diz) * 100) + Math.round(rec * 0.55);
        const enviou = pd ? pd.matricula : quemRegistra;
        const analisa = cf ? cf.matricula : MATRICULA_MIN + 3;
        await inserir(req, "DistritoBalancos", ["DistritoId", "Ano", "Versao", "Receitas", "Despesas", "SaldoFinal", "Observacoes", "Status", "EnviadoPor", "EnviadoEm", "AnalisadoPor", "AnalisadoEm", "MotivoDevolucao"], [
          [did, ano, 1, reais(rec), reais(desp), reais(rec - desp), "Balanço anual do Distrito (dado fictício).", "DEVOLVIDO", enviou, `${ano + 1}-02-20T15:00:00`, analisa, `${ano + 1}-03-02T10:00:00`,
            "Faltou o extrato da conta do Distrito de dezembro (dado fictício)."],
          [did, ano, 2, reais(rec), reais(desp), reais(rec - desp), "Balanço anual do Distrito, com o extrato de dezembro (dado fictício).", "APROVADO", enviou, `${ano + 1}-03-10T15:00:00`, analisa, `${ano + 1}-03-20T10:00:00`, null]
        ]);
        feito.push(`${d.nome}: balanço de ${ano}`);
      }
    });
  }
  return feito;
}
const N_DISTRITO = "DISTRITO";

// ------------------------------------------------------------------ prestação de contas mensal (Reg. Art. 120, migração 062) ------------------------------------------------------------------
// Cada mês fechado: os comprovantes de água e luz até o dia 5 do mês seguinte (COMPLETA); quem atrasa fica com a Ata de Pendência (ATA_PENDENCIA) — com o
// repasse bloqueado só nos 2 últimos meses (os antigos já foram regularizados e desbloqueados); alguns meses, nas congregações menos pontuais, nem têm
// prestação (o aviso PRESTACAO_CONTAS_ATRASADA as acharia). Os arquivos são nomes de mentira (o link abre vazio, como os comprovantes da tesouraria).
async function etapaPrestacoes(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const comPrest = new Set((await ler(() => pool.request(), `SELECT DISTINCT CongregacaoId FROM dbo.PrestacoesContas WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const fechados = MESES.filter((x) => !x.aberto);
  let n = 0, atas = 0, faltam = 0, nc = 0;
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comPrest.has(cid)) continue;
    const r = criarRng(`prestacoes:${c.i}`);
    const tes = mod.lideres.find((p) => p.lider.papel === "Tesoureiro Local" && p.lider.escopo.cong === c);
    const quem = tes ? tes.matricula : MATRICULA_MIN + 3;
    const completa = { BOA: 0.95, MEDIA: 0.85, RUIM: 0.65 }[c.pontualidade];
    const linhas = [];
    fechados.forEach((mes, j) => {
      if (r.chance(c.pontualidade === "RUIM" ? 0.08 : 0.02)) { faltam++; return; }
      const ok = r.chance(completa);
      const recentes = j >= fechados.length - 2;
      const arq = (t) => `homolog-ficticio-${t}-${c.k}-${mes.chave}.pdf`;
      const semAgua = !ok && r.chance(0.5);
      linhas.push([cid, mes.chave, semAgua ? null : arq("agua"), ok || semAgua ? arq("luz") : null, ok ? "COMPLETA" : "ATA_PENDENCIA", ok ? null : arq("ata-pendencia"),
        !ok && recentes, quem, momento(mes.fim + (ok ? r.int(1, 5) : r.int(6, 20)), 14, r.int(0, 59))]);
      if (!ok) atas++;
    });
    await emTransacao(pool, (req) => inserir(req, "PrestacoesContas", ["CongregacaoId", "MesReferencia", "ComprovanteAguaUrl", "ComprovanteLuzUrl", "Status", "AtaPendenciaUrl",
      "BloqueioRepasse", "RegistradoPor", "CriadoEm"], linhas));
    n += linhas.length; nc++;
  }
  return nc ? [`prestações de contas de ${nc} congregações: ${n} meses (${atas} com Ata de Pendência, ${faltam} meses sem prestação)`] : [];
}

// ------------------------------------------------------------------ PSC: Programa de Saúde Congregacional (v7.1, migração 113) ------------------------------------------------------------------
// Uma avaliação por congregação e exercício, desde o primeiro exercício obrigatório (PscParametros) até o da data-base. As respostas copiam o catálogo
// vigente (como a tela faz ao abrir) e sobem a Escada Bloqueada até o nível que a congregação sustenta (pela tendência): tudo atendido até ali, alguma
// alínea não atendida no degrau seguinte, o resto bloqueado. O nível, a classificação e o JSON dos sinais vêm de shared/psc.js::montarEscada (o mesmo
// cálculo da homologação). Esteira com segregação: o Dirigente preenche e envia, o Pastor de Área valida, o Presidente homologa. Ninguém fica reprovado no
// Nível 1 em dois exercícios seguidos (a reclassificação compulsória é decisão da CLI, não da massa).
async function etapaPsc(pool, mod) {
  const psc = require("../shared/psc");
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const param = (await ler(req0, "SELECT PrimeiroExercicio FROM dbo.PscParametros WHERE ParametroId = 1"))[0];
  const primeiro = param ? Number(param.PrimeiroExercicio) : ANO_BASE;
  const criterios = await ler(req0, `SELECT c.CriterioId, c.SinalId, c.Nivel, c.Codigo, c.Texto, c.Orientacao FROM dbo.PscCriterios c JOIN dbo.PscSinaisVitais s ON s.SinalId = c.SinalId
    WHERE c.Ativo = 1 AND s.Ativo = 1 ORDER BY c.SinalId, c.Nivel, c.Codigo`);
  const sinaisMeta = (await ler(req0, "SELECT SinalId, Codigo, Nome, Ordem FROM dbo.PscSinaisVitais")).map((s) => ({ sinalId: s.SinalId, codigo: s.Codigo, nome: s.Nome, ordem: s.Ordem }));
  if (!criterios.length) return ["(catálogo do PSC vazio: PSC pulado)"];
  const sinais = [...new Set(criterios.map((x) => x.SinalId))];
  const anos = [];
  for (let a = Math.max(primeiro, ANO_BASE - 2); a <= ANO_BASE; a++) anos.push(a);
  const tem = new Set((await ler(req0, `SELECT CongregacaoId, Ano FROM dbo.PscAvaliacoes WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => `${x.CongregacaoId}:${x.Ano}`));
  const tot = { aval: 0, resp: 0, homolog: 0 };
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    const r = criarRng(`psc:${c.i}`);
    const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
    const pa = mod.lideres.find((p) => p.lider.papel === "Pastor de Área" && p.lider.escopo.area === mod.areas[c.area]);
    const prep = dir ? dir.matricula : MATRICULA_MIN + 2, valida = pa ? pa.matricula : MATRICULA_MIN + 2;
    const base = c.tendencia === "CRESCE" ? 4 : c.tendencia === "CAI" ? 2 : 3;
    let reprovouAntes = false;
    for (const ano of anos) {
      if (tem.has(`${cid}:${ano}`)) continue;
      const atual = ano === ANO_BASE;
      const status = !atual ? r.pesos([["HOMOLOGADA", 90], ["VALIDADA", 10]]) : r.pesos([["RASCUNHO", 55], ["ENVIADA", 25], ["VALIDADA", 15], ["HOMOLOGADA", 5]]);
      // o nível que cada Sinal sustenta; 0 = reprovado no Nível 1 (só a congregação que cai, no exercício da data-base, e nunca dois seguidos)
      const reprova = atual && !reprovouAntes && c.tendencia === "CAI" && r.chance(0.25);
      const alvo = new Map(sinais.map((s) => [s, reprova && s === sinais[0] ? 0 : Math.max(1, Math.min(5, base + r.int(-1, 1)))]));
      reprovouAntes = reprova;
      const parcial = status === "RASCUNHO";
      const respostas = criterios.map((x) => {
        const L = alvo.get(x.SinalId);
        let sit = "PENDENTE";
        if (x.Nivel <= L) sit = "ATENDIDO";
        else if (x.Nivel === L + 1) sit = "ATENDIDO_OU_NAO";
        if (parcial && x.Nivel > Math.max(1, L - 1)) sit = "PENDENTE";
        return { ...x, sit };
      });
      // no degrau de parada: pelo menos uma alínea não atendida em cada Sinal
      for (const s of sinais) {
        const doDegrau = respostas.filter((x) => x.SinalId === s && x.sit === "ATENDIDO_OU_NAO");
        doDegrau.forEach((x, k) => { x.sit = k === 0 || r.chance(0.4) ? "NAO_ATENDIDO" : "ATENDIDO"; });
      }
      const esc = psc.montarEscada(respostas.map((x) => ({ sinalId: x.SinalId, nivel: x.Nivel, situacao: x.sit, codigo: x.Codigo })), sinaisMeta);
      const homologada = status === "HOMOLOGADA" && esc.concluido && esc.classificacao != null;
      const st = status === "HOMOLOGADA" && !homologada ? "VALIDADA" : status;
      const aberta = atual ? BASE - r.int(40, 120) : diaDe(`${ano}-11-20`) + r.int(0, 20);
      const enviada = st !== "RASCUNHO" ? Math.min(BASE - 3, atual ? aberta + r.int(10, 30) : diaDe(`${ano + 1}-01-10`) + r.int(0, 40)) : null;
      const validada = st === "VALIDADA" || st === "HOMOLOGADA" ? Math.min(BASE - 2, enviada + r.int(3, 20)) : null;
      const homolog = st === "HOMOLOGADA" ? Math.min(BASE - 1, validada + r.int(5, 30)) : null;
      const json = homologada ? JSON.stringify(esc.sinais.map((s) => ({ sinalId: s.sinalId, codigo: s.codigo, nivel: s.nivel, nivelDeParada: s.nivelDeParada,
        niveis: s.niveis.map((nv) => ({ nivel: nv.nivel, situacao: nv.situacao, atendidos: nv.atendidos, naoAtendidos: nv.naoAtendidos, total: nv.total })) }))) : null;
      await emTransacao(pool, async (req) => {
        await inserir(req, "PscAvaliacoes", ["CongregacaoId", "Ano", "Status", "AbertaPorMembroId", "AbertaEm", "EnviadaPorMembroId", "EnviadaEm", "ValidadaPorMembroId", "ValidadaEm",
          "ParecerValidacao", "HomologadaPorMembroId", "HomologadaEm", "ResolucaoReferencia", "NivelFinal", "ReprovadaNivel1", "Classificacao", "ResultadoSinaisJson", "AtualizadaEm"],
        [[cid, ano, st, prep, momento(aberta, 13), enviada ? prep : null, enviada ? momento(enviada, 15) : null, validada ? valida : null, validada ? momento(validada, 16) : null,
          validada ? "Conferido com a Secretaria da congregação (dado fictício)." : null, homologada ? MATRICULA_MIN + 1 : null, homologada ? momento(homolog, 17) : null,
          homologada ? `Resolução CLI nº ${r.int(10, 99)}/${ano + 1} (fictícia)` : null, homologada ? esc.nivelFinal : null, homologada ? esc.reprovadaNivel1 : null,
          homologada ? esc.classificacao : null, json, momento(homolog || validada || enviada || aberta, 18)]]);
        const aid = (await ler(req, `SELECT AvaliacaoId FROM dbo.PscAvaliacoes WHERE CongregacaoId = ${cid} AND Ano = ${ano}`))[0].AvaliacaoId;
        const resp = respostas.map((x) => [aid, x.CriterioId, x.SinalId, x.Nivel, x.Codigo, x.Texto, x.Orientacao, x.sit === "PENDENTE" ? "PENDENTE" : x.sit,
          x.sit === "PENDENTE" ? null : prep, x.sit === "PENDENTE" ? null : momento(aberta + r.int(1, 9), 14)]);
        await inserir(req, "PscRespostas", ["AvaliacaoId", "CriterioId", "SinalId", "Nivel", "Codigo", "Texto", "Orientacao", "Situacao", "RespondidaPorMembroId", "RespondidaEm"], resp);
        tot.aval++; tot.resp += resp.length; if (homologada) tot.homolog++;
      });
    }
  }
  return tot.aval ? [`PSC: ${tot.aval} avaliações (${tot.homolog} homologadas, exercícios ${anos.join(", ")}), ${tot.resp} respostas`] : [];
}

// ------------------------------------------------------------------ relatórios mensais dos departamentos (v5.3/v5.8, migração 094) ------------------------------------------------------------------
// Os últimos 18 meses fechados, por congregação e departamento que ela tem (pelo número de pessoas de cada um). Prazo: o último dia do mês seguinte
// (relatoriosDepartamentais.calcularPrazoEnvio). Cada congregação tem a sua pontualidade: a boa manda quase tudo no prazo; a ruim atrasa (Atrasado = 1) ou
// nem manda (rascunho parado, ou nenhum relatório: o "pendente" do semáforo da v10.12). A trilha (Aprovações) segue a máquina de estados do app: ENVIAR
// (congregação) → APROVAR_AREA (Pastor de Área) → APROVAR_GERAL (Secretaria Geral) → às vezes RETIFICAR; o rateio (ValorParaGeral/Local) é congelado na
// aprovação geral com o perfil do departamento, como GestaoRelatoriosDepartamentais::congelarRateio.
const PONTUALIDADE = { BOA: { envia: 0.97, noPrazo: 0.92 }, MEDIA: { envia: 0.88, noPrazo: 0.7 }, RUIM: { envia: 0.7, noPrazo: 0.4 } };
function rateioDoPerfil(perfil, total, manual) {
  // o mesmo de shared/tesourariaDepartamental.js::calcularRateio (copiado: aquele módulo depende do banco do app)
  if (!perfil) return { geral: 0, local: total };
  const met = perfil.Metodo;
  if (met === "INTEGRAL_GERAL") return { geral: total, local: 0 };
  if (met === "INTEGRAL_LOCAL") return { geral: 0, local: total };
  if (met === "VARIAVEL_MANUAL") return { geral: manual || 0, local: total - (manual || 0) };
  if (met === "PERCENTUAL" || met === "MENSALIDADE_FIXA") {
    if (perfil.ModoEntrada === "LIQUIDO_MANUAL") return { geral: total, local: null };
    const geral = Math.round(total * (Number(perfil.PercentualGeral) || 0) / 100);
    return { geral, local: total - geral };
  }
  return { geral: 0, local: total };
}
async function etapaRelatorios(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const schemas = await ler(req0, `SELECT s.SchemaRelatorioId, s.DepartamentoId, d.Sigla FROM dbo.SchemasRelatorioDepartamental s JOIN dbo.Departamentos d ON d.DepartamentoId = s.DepartamentoId
    WHERE s.DataVigenciaFim IS NULL`);
  const campos = await ler(req0, "SELECT CampoFormularioId, SchemaRelatorioId, NomeCampo, Grupo, Comportamento, TipoDado, PermiteSemanal FROM dbo.CamposFormularioDepartamental ORDER BY Ordem, CampoFormularioId");
  const perfis = new Map((await ler(req0, "SELECT * FROM dbo.PerfisRateioDepartamental")).map((x) => [x.SchemaRelatorioId, x]));
  const schemaDe = new Map(schemas.map((s) => [s.Sigla, s]));
  const comRel = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.RelatoriosDepartamentais WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const meses = MESES.filter((x) => !x.aberto).slice(-18);
  const tot = { cong: 0, rel: 0, valores: 0, trilha: 0, atrasados: 0, pendentes: 0 };
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comRel.has(cid)) continue;
    const r = criarRng(`relatorios:${c.i}`);
    const vivos = c.pessoas.filter((p) => p.status === "ATIVO");
    const porDepto = new Map();
    for (const p of vivos) { const s = departamentoDe(p); if (s) porDepto.set(s, (porDepto.get(s) || 0) + 1); }
    const deptos = ["UCADESPA", "UMADESPA", "USADESPA", "UHADESPA"].filter((s) => (porDepto.get(s) || 0) >= 3);
    deptos.push("EBD");
    if (vivos.length >= 60) deptos.push("SEMIADESPA");
    if (vivos.length >= 80) deptos.push("FAMILIA");
    if (vivos.length >= 100) deptos.push("ACAO_DA_FE");
    const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
    const pa = mod.lideres.find((p) => p.lider.papel === "Pastor de Área" && p.lider.escopo.area === mod.areas[c.area]);
    const quem = dir ? dir.matricula : MATRICULA_MIN + 2;
    const pont = PONTUALIDADE[c.pontualidade];
    const rels = [];
    for (const sigla of deptos) {
      const sch = schemaDe.get(sigla);
      if (!sch) continue;
      const cs = campos.filter((x) => x.SchemaRelatorioId === sch.SchemaRelatorioId);
      const n = sigla === "EBD" ? Math.round(vivos.length * 0.6) : (porDepto.get(sigla) || Math.round(vivos.length * 0.15));
      for (const mes of meses) {
        const t2 = mes.ano * 12 + (mes.mes - 1) + 2; // o 1º dia de dois meses depois, menos um = o último dia do mês seguinte
        const prazo = primeiroDiaMes(Math.floor(t2 / 12), (t2 % 12) + 1) - 1;
        const venceu = prazo < BASE;
        let status = null, envio = null;
        if (venceu) {
          if (r.chance(pont.envia)) {
            envio = r.chance(pont.noPrazo) ? mes.fim + r.int(1, prazo - mes.fim) : prazo + r.int(1, 45);
            if (envio > BASE - 1) envio = BASE - 1;
            status = "ENVIADO";
          } else if (r.chance(0.5)) status = "RASCUNHO";
        } else if (r.chance(0.7)) {
          status = r.chance(0.5) && BASE > mes.fim + 1 ? "ENVIADO" : "RASCUNHO";
          if (status === "ENVIADO") envio = mes.fim + r.int(1, BASE - mes.fim - 1);
        }
        if (!status) { tot.pendentes++; continue; }
        const trilha = [];
        let ultimo = envio || mes.fim + r.int(1, 10);
        if (status === "ENVIADO") {
          trilha.push(["ENVIAR", "CONGREGACAO", quem, envio]);
          const area = envio + r.int(3, 12), geral = area + r.int(2, 12);
          if (pa && area < BASE) { status = "APROVADO_AREA"; trilha.push(["APROVAR_AREA", "AREA", pa.matricula, area]); ultimo = area; }
          if (status === "APROVADO_AREA" && geral < BASE && r.chance(0.95)) { status = "APROVADO_GERAL"; trilha.push(["APROVAR_GERAL", "GLOBAL", MATRICULA_MIN + 2, geral]); ultimo = geral; }
          const retif = geral + r.int(5, 20);
          if (status === "APROVADO_GERAL" && retif < BASE && r.chance(0.03)) { status = "RETIFICADO"; trilha.push(["RETIFICAR", "GLOBAL", MATRICULA_MIN + 2, retif]); ultimo = retif; }
        }
        const prazoIso = isoDe(prazo);
        const atrasado = !!envio && isoDe(envio) > prazoIso;
        if (atrasado) tot.atrasados++;
        // valores do formulário (os semanais, um por domingo do mês)
        const domingos = [];
        for (let d = mes.inicio; d <= mes.fim; d++) if (diaSemana(d) === 0) domingos.push(d);
        const valores = [];
        let financeiro = 0;
        const sazonal = fatorMesAno(mes.inicio) * tendenciaEm(c, mes.inicio);
        for (const f of cs) {
          const gera = () => {
            if (f.Grupo === "FINANCEIRO") return Math.round(r.int(0, 30) * 500 * Math.max(0.5, n / 25) * sazonal); // centavos
            if (f.Comportamento === "ESTADO") return Math.max(0, Math.round(n * (0.85 + r.real() * 0.2) * Math.min(1.2, sazonal)));
            if (/presen/i.test(f.NomeCampo)) return Math.round(n * (0.55 + r.real() * 0.25) * sazonal);
            if (/ausen/i.test(f.NomeCampo)) return Math.round(n * (0.1 + r.real() * 0.2));
            return r.int(0, Math.max(2, Math.round(n / 6)));
          };
          if (f.PermiteSemanal) {
            domingos.forEach((d, k) => { const v = gera(); valores.push([f.CampoFormularioId, k + 1, f.TipoDado === "MOEDA" ? reais(v) : v]); });
          } else {
            const v = gera();
            if (f.Grupo === "FINANCEIRO") financeiro += v;
            valores.push([f.CampoFormularioId, null, f.TipoDado === "MOEDA" ? reais(v) : v]);
          }
        }
        let paraGeral = null, paraLocal = null, manual = null;
        const perfil = perfis.get(sch.SchemaRelatorioId);
        if (perfil && perfil.Metodo === "VARIAVEL_MANUAL") manual = Math.round(financeiro * 0.5);
        if (status === "APROVADO_GERAL" || status === "RETIFICADO") {
          const rt = rateioDoPerfil(perfil, financeiro, manual);
          paraGeral = rt.geral; paraLocal = rt.local;
        }
        rels.push({ sch, sigla, mes, status, envio, atrasado, trilha, valores, paraGeral, paraLocal, manual, criado: Math.min(envio || ultimo, mes.fim + r.int(1, 8)), ultimo,
          eventos: [r.int(0, 4), r.int(0, 2), r.int(0, 1)], integracao: [r.int(0, 3), r.int(0, 1), r.int(0, 1)] });
      }
    }
    if (!rels.length) continue;
    await emTransacao(pool, async (req) => {
      await inserir(req, "RelatoriosDepartamentais", ["CongregacaoId", "DepartamentoId", "MesReferencia", "AnoReferencia", "SchemaRelatorioId", "Status", "Atrasado", "EventosLocal", "EventosArea",
        "EventosGeral", "IntegracaoConversao", "IntegracaoReconciliacao", "IntegracaoDeOutraIgreja", "CriadoPor", "DataEnvio", "CriadoEm", "AtualizadoEm", "ValorManualParaGeral", "ValorParaGeral", "ValorParaLocal"],
      rels.map((x) => [cid, x.sch.DepartamentoId, x.mes.mes, x.mes.ano, x.sch.SchemaRelatorioId, x.status, x.atrasado, ...x.eventos, ...x.integracao, quem,
        x.envio ? momento(x.envio, 18, 30) : null, momento(x.criado, 12), momento(x.ultimo, 19), x.manual === null ? null : reais(x.manual),
        x.paraGeral === null ? null : reais(x.paraGeral), x.paraLocal === null ? null : reais(x.paraLocal)]));
      const relId = new Map((await ler(req, `SELECT RelatorioDepartamentalId AS id, DepartamentoId AS d, MesReferencia AS m, AnoReferencia AS a FROM dbo.RelatoriosDepartamentais WHERE CongregacaoId = ${cid}`))
        .map((x) => [`${x.d}:${x.m}:${x.a}`, x.id]));
      const idDe = (x) => relId.get(`${x.sch.DepartamentoId}:${x.mes.mes}:${x.mes.ano}`);
      const vals = rels.flatMap((x) => x.valores.map((v) => [idDe(x), ...v]));
      await inserir(req, "ValoresCampoRelatorioDepartamental", ["RelatorioDepartamentalId", "CampoFormularioId", "NumeroDomingo", "Valor"], vals, 1000);
      const trilha = rels.flatMap((x) => x.trilha.map(([acao, nivel, por, dia]) => [idDe(x), nivel, acao, acao === "RETIFICAR" ? "Correção de digitação (dado fictício)." : null, por, momento(dia, 19)]));
      await inserir(req, "AprovacoesRelatorioDepartamental", ["RelatorioDepartamentalId", "NivelAprovador", "Acao", "Comentario", "MembroId", "CriadoEm"], trilha, 1000);
      tot.cong++; tot.rel += rels.length; tot.valores += vals.length; tot.trilha += trilha.length;
    });
  }
  return tot.cong ? [`relatórios de ${tot.cong} congregações: ${tot.rel} relatórios (${tot.atrasados} entregues com atraso, ${tot.pendentes} meses sem relatório), ${tot.valores} valores, ${tot.trilha} passos da trilha`] : [];
}

async function etapaFinanceiro(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const existentes = new Set((await ler(req0, `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  if (mod.pessoas.some((p) => !existentes.has(p.matricula))) throw new Error('faltam pessoas fictícias: rode a etapa "membros" antes');
  const feito = [];
  // Dizimistas (um por pessoa, na congregação dela).
  const temDiz = new Set((await ler(req0, `SELECT MembroId FROM dbo.Dizimistas WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  const diz = mod.pessoas.filter((p) => p.dizimista && !temDiz.has(p.matricula)).map((p) => [m.cong.get(p.cong.nome), p.nome, p.matricula, p.dizimista.ativo, momento(p.dizimista.desde, 12)]);
  if (diz.length) { await emTransacao(pool, (req) => inserir(req, "Dizimistas", ["CongregacaoId", "Nome", "MembroId", "Ativo", "CriadoEm"], diz, 1000)); feito.push(`${diz.length} dizimistas`); }
  // Fornecedores (cadastrados pela Secretaria Geral, dados bancários confirmados pelo Presidente: quem aprova as saídas — a Tesouraria Geral — não cadastrou nenhum).
  const temForn = new Set((await ler(req0, `SELECT CpfCnpj FROM dbo.Fornecedores WHERE CpfCnpj LIKE '${CNPJ_PREFIXO}%'`)).map((x) => x.CpfCnpj));
  const forn = FORNECEDORES.filter((f) => !temForn.has(f.cnpj)).map((f) => [f.nome, f.cnpj, "PJ", `(00) 3000-${String(1001 + f.i).slice(-4)}`, `contato.${f.chave}@example.org`,
    "Banco Exemplo (fictício)", "0001", `${10000 + f.i * 137}-${f.i % 10}`, "CORRENTE", true, MATRICULA_MIN + 1, momento(INICIO_FIN - 20, 14), true, MATRICULA_MIN + 2, momento(INICIO_FIN - 25, 13)]);
  if (forn.length) {
    await emTransacao(pool, (req) => inserir(req, "Fornecedores", ["Nome", "CpfCnpj", "Tipo", "Telefone", "Email", "Banco", "Agencia", "Conta", "TipoConta", "DadosBancariosConfirmados",
      "ConfirmadoPor", "ConfirmadoEm", "Ativo", "CriadoPor", "CriadoEm"], forn));
    feito.push(`${forn.length} fornecedores`);
  }
  const fornId = new Map((await ler(req0, `SELECT FornecedorId, CpfCnpj FROM dbo.Fornecedores WHERE CpfCnpj LIKE '${CNPJ_PREFIXO}%'`)).map((x) => [x.CpfCnpj, x.FornecedorId]));
  // Por congregação, numa transação: conciliações, fechamentos, lançamentos, saídas e aprovações. Congregação que já tem lançamento é pulada inteira.
  // migração 172: com Tipo NVARCHAR(30) a oferta do culto de departamento vai na categoria própria (antes, 25 letras não cabiam em 20)
  const tipoLargo = Number((await ler(req0, "SELECT COL_LENGTH('dbo.LancamentosTesouraria', 'Tipo') AS n"))[0].n) >= 60;
  const comLanc = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.LancamentosTesouraria WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const tot = { lanc: 0, fech: 0, conc: 0, saidas: 0, cong: 0 };
  const tesGeral = MATRICULA_MIN + 3;
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comLanc.has(cid)) continue;
    const tes = mod.lideres.find((p) => p.lider.papel === "Tesoureiro Local" && p.lider.escopo.cong === c);
    if (!tes) { console.log(`  (aviso: ${c.nome} sem tesoureiro local no modelo: tesouraria pulada)`); continue; }
    const fin = gerarFinanceiro(c);
    await emTransacao(pool, async (req) => {
      await inserir(req, "ConciliacoesTesouraria", ["CongregacaoId", "MesReferencia", "ValorTotal", "ComprovanteUrl", "CriadoPor", "CriadoEm"],
        fin.conciliacoes.map((x) => [cid, x.mes, reais(x.valorTotal), `homolog-ficticio-extrato-pix-${c.k}-${x.mes}.pdf`, tes.matricula, x.criadoEm]));
      await inserir(req, "FechamentosTesouraria", ["CongregacaoId", "MesReferencia", "TotalRecebido", "ValorAluguel", "ValorLote", "TotalFinal", "PercentualRetencaoLocal",
        "ValorRetidoLocal", "ValorRepasseGeral", "Status", "DataFechamento", "FechadoPor", "DataRepasse", "RepassadoPor", "FormaRepasse", "RepasseDistritoId"],
        fin.fechamentos.map((f) => [cid, f.mes, reais(f.totalRecebido), reais(c.aluguel), reais(c.lote), cru(f.totalFinal.toFixed(2)), cru("40.00"), cru(f.valorRetidoLocal.toFixed(2)),
          cru(f.valorRepasseGeral.toFixed(2)), f.repassado ? "REPASSADO" : "FECHADO", f.dataFechamento, tes.matricula, f.dataRepasse, f.repassado ? tesGeral : null, f.formaRepasse,
          f.distrito ? m.distrito.get(f.distrito.nome) : null]));
      const fechId = new Map((await ler(req, `SELECT FechamentoId, MesReferencia FROM dbo.FechamentosTesouraria WHERE CongregacaoId = ${cid}`)).map((x) => [x.MesReferencia, x.FechamentoId]));
      const concId = new Map((await ler(req, `SELECT ConciliacaoId, MesReferencia FROM dbo.ConciliacoesTesouraria WHERE CongregacaoId = ${cid}`)).map((x) => [x.MesReferencia, x.ConciliacaoId]));
      const dizId = new Map((await ler(req, `SELECT DizimistaId, MembroId FROM dbo.Dizimistas WHERE CongregacaoId = ${cid} AND MembroId IS NOT NULL`)).map((x) => [x.MembroId, x.DizimistaId]));
      await inserir(req, "LancamentosTesouraria", ["CongregacaoId", "DizimistaId", "NomeAvulso", "TermoNumero", "Tipo", "Descricao", "Valor", "FormaPagamento", "ValorPix",
        "MesReferencia", "FechamentoId", "RegistradoPor", "CriadoEm", "Status", "MotivoCancelamento", "CanceladoPor", "CanceladoEm", "ConciliacaoId", "Origem", "StatusConfirmacao"],
      fin.lancs.map((l) => [cid, l.dizimista ? dizId.get(l.dizimista.matricula) || null : null, l.dizimista ? null : l.nomeAvulso || null, l.termo, l.tipo === "DEPARTAMENTO" && tipoLargo ? "OFERTA_CULTO_DEPARTAMENTO" : l.tipo, l.descricao || null,
        reais(l.valor), l.forma, l.valorPix ? reais(l.valorPix) : null, l.mes, l.fechado ? fechId.get(l.mes) || null : null, tes.matricula, l.criadoEm,
        l.cancelado ? "CANCELADO" : "ATIVO", l.cancelado ? "Lançado em duplicidade (dado fictício)." : null, l.cancelado ? tes.matricula : null,
        l.cancelado ? `${l.criadoEm.slice(0, 11)}23:59:00` : null, l.conciliado && !l.cancelado ? concId.get(l.mes) || null : null, "TESOUREIRO", "CONFIRMADO"]), 400);
      await inserir(req, "SaidasTesouraria", ["CongregacaoId", "FornecedorId", "Tipo", "Descricao", "Valor", "DocumentoFiscalUrl", "ComprovantePagamentoUrl", "Status",
        "SolicitadoPor", "SolicitadoEm", "PagoPor", "PagoEm"],
      fin.saidas.map((s, j) => [cid, fornId.get(FORNECEDORES[s.conta.forn].cnpj), s.conta.tipo, `${s.conta.desc} (${s.solicitado.slice(5, 7)}/${s.solicitado.slice(0, 4)})`, reais(s.valor),
        `homolog-ficticio-nota-${c.k}-${j + 1}.pdf`, s.status === "PAGA" ? `homolog-ficticio-pagamento-${c.k}-${j + 1}.pdf` : null, s.status, tes.matricula, s.solicitado,
        s.status === "PAGA" ? tes.matricula : null, s.pago]));
      // Aprovação da Tesouraria Geral (nunca quem solicitou): um dia depois da solicitação, antes do pagamento.
      await req().query(`INSERT INTO dbo.SaidaAprovacoes (SaidaId, AprovadoPor, AprovadoEm)
        SELECT SaidaId, ${tesGeral}, DATEADD(HOUR, 25, SolicitadoEm) FROM dbo.SaidasTesouraria WHERE CongregacaoId = ${cid} AND Status IN (N'APROVADA', N'PAGA')`);
    });
    tot.cong++; tot.lanc += fin.lancs.length; tot.fech += fin.fechamentos.length; tot.conc += fin.conciliacoes.length; tot.saidas += fin.saidas.length;
  }
  if (tot.cong) feito.push(`tesouraria de ${tot.cong} congregações: ${tot.lanc} lançamentos, ${tot.fech} fechamentos, ${tot.conc} conciliações PIX, ${tot.saidas} saídas`);
  return feito;
}

async function etapaEbd(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const existentes = new Set((await ler(req0, `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  if (mod.pessoas.some((p) => !existentes.has(p.matricula))) throw new Error('faltam pessoas fictícias: rode a etapa "membros" antes');
  const feito = [];
  // Catálogo de revistas do trimestre da data-base (marcado com " (Fictícia)" no nome).
  const tri = `${ANO_BASE}-T${Math.ceil(MES_BASE / 3)}`;
  const temRev = new Set((await ler(req0, `SELECT Nome FROM dbo.EbdCatalogoRevistas WHERE Nome LIKE ${LIKE_F} AND Trimestre = N'${tri}'`)).map((x) => x.Nome));
  const revs = REVISTAS_EBD.map((n, i) => [`Revista ${n}${SUF_F}`, n, tri, reais(i < 6 ? 1290 : 1590), true, MATRICULA_MIN + 2]).filter((x) => !temRev.has(x[0]));
  if (revs.length) { await emTransacao(pool, (req) => inserir(req, "EbdCatalogoRevistas", ["Nome", "FaixaEtaria", "Trimestre", "PrecoUnitario", "Ativa", "CriadoPorMembroId"], revs)); feito.push(`${revs.length} revistas no catálogo`); }
  const comEbd = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.EbdTurmas WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const tot = { cong: 0, turmas: 0, alunos: 0, prof: 0, licoes: 0, chamadas: 0 };
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comEbd.has(cid)) continue;
    const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
    const quem = dir ? dir.matricula : MATRICULA_MIN + 2;
    const ebd = gerarEbd(c);
    await emTransacao(pool, async (req) => {
      const inicioEbd = ebd.licoes.length ? ebd.licoes[0].dia - 30 : BASE - 200;
      await inserir(req, "EbdTurmas", ["CongregacaoId", "Nome", "FaixaEtaria", "Ativa", "CriadoPorMembroId", "CriadoEm", "ContatoComMenores"],
        // ContatoComMenores = 0, como a turma nasce na tela: a marca é decisão da liderança e, com ela, só professor APTO (v7.7) age na turma (Trava 7-B).
        ebd.turmas.map((t) => [cid, t.nome, t.faixa, true, quem, momento(inicioEbd, 12), false]));
      const turmaId = new Map((await ler(req, `SELECT TurmaId, Nome FROM dbo.EbdTurmas WHERE CongregacaoId = ${cid}`)).map((x) => [x.Nome, x.TurmaId]));
      const profs = ebd.turmas.flatMap((t) => t.professores.map((p) => [turmaId.get(t.nome), p.pessoa.matricula, p.principal, true, quem, momento(inicioEbd, 12, 30)]));
      await inserir(req, "EbdTurmaProfessores", ["TurmaId", "MembroId", "Principal", "Ativo", "DesignadoPorMembroId", "DesignadoEm"], profs);
      const alunos = ebd.turmas.flatMap((t) => t.alunos.map((a) => [a.pessoa.matricula, turmaId.get(t.nome), `EBD-FICT-${a.pessoa.matricula}`, true, momento(inicioEbd, 13), quem]));
      await inserir(req, "EbdAlunos", ["MembroId", "TurmaId", "Matricula", "Ativo", "MatriculadoEm", "CriadoPorMembroId"], alunos, 1000);
      const alunoId = new Map((await ler(req, `SELECT AlunoId, MembroId FROM dbo.EbdAlunos WHERE TurmaId IN (SELECT TurmaId FROM dbo.EbdTurmas WHERE CongregacaoId = ${cid})`)).map((x) => [x.MembroId, x.AlunoId]));
      await inserir(req, "EbdLicoes", ["CongregacaoId", "Data", "Status", "AbertaPorMembroId", "AbertaEm", "FechadaPorMembroId", "FechadaEm", "Titulo"],
        ebd.licoes.map((l) => [cid, isoDe(l.dia), "FECHADA", quem, momento(l.dia, 11, 45), quem, momento(l.dia, 13, 50), l.titulo]));
      const licaoId = new Map((await ler(req, `SELECT LicaoId, CONVERT(char(10), Data, 23) AS Data FROM dbo.EbdLicoes WHERE CongregacaoId = ${cid}`)).map((x) => [x.Data, x.LicaoId]));
      const chamadas = [], ofertas = [], cadernetas = [];
      for (const l of ebd.licoes) {
        const lid = licaoId.get(isoDe(l.dia));
        for (const ch of l.chamadas) {
          chamadas.push(ch.aluno
            ? [lid, turmaId.get(ch.turma.nome), alunoId.get(ch.aluno.pessoa.matricula), null, ch.status, quem, momento(l.dia, 12, 30)]
            : [lid, turmaId.get(ch.turma.nome), null, ch.visitante, ch.status, quem, momento(l.dia, 12, 30)]);
        }
        ofertas.push([lid, reais(l.oferta), quem, momento(l.dia, 13, 40)]);
        for (const cd of l.cadernetas) cadernetas.push([lid, turmaId.get(cd.turma.nome), cd.biblias, cd.revistas, "SISTEMA", cd.matriculados, quem, momento(l.dia, 13, 45)]);
      }
      await inserir(req, "EbdChamadas", ["LicaoId", "TurmaId", "AlunoId", "VisitanteNome", "Status", "RegistradoPorMembroId", "RegistradoEm"], chamadas, 1000);
      await inserir(req, "EbdOfertas", ["LicaoId", "Valor", "RegistradoPorMembroId", "RegistradoEm"], ofertas, 1000);
      await inserir(req, "EbdCadernetas", ["LicaoId", "TurmaId", "Biblias", "Revistas", "Origem", "MatriculadosRegistrado", "RegistradoPorMembroId", "RegistradoEm"], cadernetas, 1000);
      tot.cong++; tot.turmas += ebd.turmas.length; tot.alunos += alunos.length; tot.prof += profs.length; tot.licoes += ebd.licoes.length; tot.chamadas += chamadas.length;
    });
  }
  if (tot.cong) feito.push(`EBD de ${tot.cong} congregações: ${tot.turmas} turmas, ${tot.alunos} alunos, ${tot.prof} professores, ${tot.licoes} lições, ${tot.chamadas} chamadas`);
  return feito;
}

// ------------------------------------------------------------------ calendário oficial e eventos (v7.2/v7.4, migrações 114 e 116) ------------------------------------------------------------------
// Do ano da data-base −2 ao +1. O ano que já existe no banco é respeitado (o status dos eventos segue o dele); o que a massa cria nasce com a ata marcada.
// Ciclo do Art. 79 (REGRA, chave canônica: o "Gerar ciclo" do app as reconhece): a Santa Ceia (Geral em maio e outubro) e a CLI no último domingo. Propostas:
// batismos, assembleia e congressos (Nível 1), vigílias, cruzadas e capacitação no campo (2), cruzadas e intercâmbios por Área (3), aniversários, campanhas e
// cultos de ensino (4) e casamentos, 15 anos e formaturas (5) por congregação — sem choque entre eventos ativos (as regras de território e de Festividade).
// Nos homologados: deferidos, indeferidos, cancelados, absorvidos e propostas tardias; no ano seguinte (planejamento): propostas abertas. Nada vai ao site
// (PublicoNoSite = 0, sem SlugSite). Eventos de campo e de Área ganham organizadores, convidados (com ética e nada-consta quando exigem) e o caixa
// (aberto, encerrado ou conferido, com lançamentos e o destino do saldo).
const pad2 = (n) => String(n).padStart(2, "0");
const diasDoMes = (ano, mes, dow) => { const out = []; for (let d = primeiroDiaMes(ano, mes); mesDe(d) === `${ano}-${pad2(mes)}`; d++) if (diaSemana(d) === dow) out.push(d); return out; };
function gerarCalendario(mod, ano, statusAno) {
  const r = criarRng(`calendario:${ano}`);
  const cicloEm = statusAno === "PLANEJAMENTO" ? BASE - 10 : diaDe(`${ano - 1}-12-01`);
  const consolidadoEm = diaDe(`${ano}-01-20`);
  const homologadoEm = diasDoMes(ano, 1, 0).pop();
  const evs = [], campo = new Set(), areaDias = new Map(), congDias = new Map();
  const dias = (e) => { const out = []; for (let d = e.ini; d <= e.fim; d++) out.push(d); return out; };
  const congsDaArea = (a) => mod.areas[a].congs;
  const choca = (e) => dias(e).some((d) => {
    if (campo.has(d)) return true;
    if (e.abr === "CAMPO") return [...areaDias.values()].some((s) => s.has(d)) || [...congDias.values()].some((s) => s.has(d));
    if (e.abr === "AREAS") return e.areas.some((a) => (areaDias.get(a) || new Set()).has(d) || congsDaArea(a).some((c) => (congDias.get(c.i) || new Set()).has(d)));
    return (congDias.get(e.cong.i) || new Set()).has(d) || (areaDias.get(e.cong.area) || new Set()).has(d);
  });
  const marcar = (e) => dias(e).forEach((d) => {
    if (e.abr === "CAMPO") campo.add(d);
    else if (e.abr === "AREAS") e.areas.forEach((a) => { if (!areaDias.has(a)) areaDias.set(a, new Set()); areaDias.get(a).add(d); });
    else { if (!congDias.has(e.cong.i)) congDias.set(e.cong.i, new Set()); congDias.get(e.cong.i).add(d); }
  });
  const lider = (papel, f) => mod.lideres.find((p) => p.lider.papel === papel && f(p.lider.escopo));
  const add = (e) => {
    e.areas = e.areas || [];
    e.fim = e.fim || e.ini;
    if (e.ini > diaDe(`${ano}-12-31`) || e.ini < diaDe(`${ano}-01-01`)) return;
    if (e.origem === "REGRA") {
      e.status = statusAno === "HOMOLOGADO" ? "HOMOLOGADO" : "DEFERIDO";
      e.proposto = MATRICULA_MIN + 2; e.propostaEm = cicloEm; e.decididoEm = cicloEm; e.homologadoEm = e.status === "HOMOLOGADO" ? homologadoEm : null;
      marcar(e); evs.push(e); return;
    }
    // a decisão (a do ano manda)
    let st;
    if (statusAno === "PLANEJAMENTO") st = "PROPOSTO";
    else if (statusAno === "CONSOLIDADO") st = r.pesos([["DEFERIDO", 92], ["INDEFERIDO", 8]]);
    else st = e.nivel === 1 ? r.pesos([["HOMOLOGADO", 96], ["CANCELADO", 4]]) : r.pesos([["HOMOLOGADO", 84], ["INDEFERIDO", 7], ["CANCELADO", 5], ["ABSORVIDO", 4]]);
    const ativo = ["PROPOSTO", "DEFERIDO", "HOMOLOGADO"].includes(st);
    if (ativo) {
      for (let k = 0; k < 5 && choca(e); k++) { e.ini += 7; e.fim += 7; }
      if (choca(e) || e.ini > diaDe(`${ano}-12-31`)) return;
      marcar(e);
    }
    e.status = st;
    const tardia = statusAno === "HOMOLOGADO" && st === "HOMOLOGADO" && e.nivel > 1 && e.ini - 40 > homologadoEm && r.chance(0.1);
    if (statusAno === "PLANEJAMENTO") e.propostaEm = Math.min(BASE - 1, diaDe(`${ano - 1}-10-01`) + r.int(0, 45));
    else if (tardia) e.propostaEm = Math.min(BASE - 1, e.ini - r.int(15, 40));
    else e.propostaEm = diaDe(`${ano - 1}-11-01`) + r.int(0, 70);
    if (e.propostaEm >= e.ini) e.propostaEm = e.ini - 20;
    e.tardia = tardia;
    if (st !== "PROPOSTO") {
      e.decididoPor = tardia ? null : MATRICULA_MIN + 2;
      e.decididoEm = tardia ? e.propostaEm : consolidadoEm;
      if (st === "HOMOLOGADO" || st === "CANCELADO" || st === "ABSORVIDO") e.homologadoEm = tardia ? e.propostaEm : (statusAno === "HOMOLOGADO" ? homologadoEm : null);
      if (st === "INDEFERIDO") { e.motivo = "DECISAO_SECRETARIA"; e.detalhe = "A data foi reservada para outra atividade da igreja (dado fictício)."; }
      if (st === "ABSORVIDO") { e.motivo = "DECISAO_CLI"; e.detalhe = `Unificado com a programação geral (Resolução CLI nº ${r.int(1, 9)}/${ano}, fictícia)`; e.decididoEm = Math.min(BASE - 1, homologadoEm + r.int(20, 120)); }
      if (st === "CANCELADO") { e.canceladoEm = Math.max(homologadoEm + 1, Math.min(BASE - 1, e.ini - r.int(3, 20))); e.canceladoPor = e.proposto; e.motivoCanc = "Cancelado pela organização: mudança de agenda (dado fictício)."; }
    }
    evs.push(e);
  };
  // 1) o ciclo (REGRA): Ceia e CLI no último domingo de cada mês
  for (let mes = 1; mes <= 12; mes++) {
    const dom = diasDoMes(ano, mes, 0).pop();
    const geral = mes === 5 || mes === 10;
    add({ codigo: geral ? "SANTA_CEIA_GERAL" : "SANTA_CEIA_LOCAL", nivel: 1, origem: "REGRA", chave: `CEIA:${ano}-${pad2(mes)}`, ini: dom, abr: "CAMPO", titulo: `Santa Ceia${geral ? " Geral" : ""} do Senhor` });
    add({ codigo: "REUNIAO_CLI", nivel: 1, origem: "REGRA", chave: `CLI:${ano}-${pad2(mes)}`, ini: dom, abr: "CAMPO", hi: "14:00", hf: "17:00", orgao: "CLI", local: "Templo da Sede", titulo: "Reunião ordinária da CLI" });
  }
  // 2) campo (Nível 1 e 2), propostos pela Secretaria Geral
  const sg = MATRICULA_MIN + 2;
  const segundo = (mes, dow) => diasDoMes(ano, mes, dow)[1], primeiro = (mes, dow) => diasDoMes(ano, mes, dow)[0];
  for (const mes of [3, 6, 11]) add({ codigo: "BATISMO", nivel: 1, origem: "PROPOSTA", ini: segundo(mes, 0), abr: "CAMPO", hi: "09:00", hf: "12:00", proposto: sg, titulo: `Batismo nas águas — ${pad2(mes)}/${ano}` });
  add({ codigo: "ASSEMBLEIA_GERAL", nivel: 1, origem: "PROPOSTA", ini: segundo(3, 6), abr: "CAMPO", hi: "09:00", hf: "13:00", proposto: sg, local: "Templo da Sede", titulo: `Assembleia Geral Ordinária ${ano}` });
  add({ codigo: "CONGRESSO_UNIFICADO_DEPARTAMENTOS", nivel: 1, origem: "PROPOSTA", ini: segundo(7, 5), fim: segundo(7, 5) + 2, abr: "CAMPO", proposto: sg, titulo: `Congresso Unificado dos Departamentos ${ano}` });
  add({ codigo: "CONGRESSO_UNIFICADO_SECRETARIAS", nivel: 1, origem: "PROPOSTA", ini: segundo(9, 5), fim: segundo(9, 5) + 1, abr: "CAMPO", proposto: sg, titulo: `Congresso das Secretarias ${ano}` });
  for (const mes of [2, 8]) add({ codigo: "VIGILIA_GERAL", nivel: 2, origem: "PROPOSTA", ini: primeiro(mes, 5), abr: "CAMPO", hi: "22:00", proposto: sg, titulo: `Vigília Geral — ${pad2(mes)}/${ano}` });
  for (const mes of [4, 10]) add({ codigo: "CRUZADA_GERAL", nivel: 2, origem: "PROPOSTA", ini: primeiro(mes, 6), abr: "CAMPO", hi: "19:00", hf: "21:30", proposto: sg, titulo: `Cruzada Evangelística Geral — ${pad2(mes)}/${ano}` });
  for (const mes of [2, 6, 9]) add({ codigo: "CAPACITACAO_LIDERANCA", nivel: 2, origem: "PROPOSTA", ini: primeiro(mes, 6), abr: "CAMPO", hi: "08:00", hf: "12:00", proposto: sg, titulo: `Capacitação de Lideranças — ${pad2(mes)}/${ano}` });
  // 3) Áreas: um evento a cada 3 meses por Área (3º sábado) e o pré-congresso de cada Região
  mod.areas.forEach((a, ai) => {
    const pa = lider("Pastor de Área", (e) => e.area === a);
    for (let mes = 1 + (ai % 3); mes <= 12; mes += 3) {
      const codigo = r.pick(["CRUZADA_AREA", "INTERCAMBIO_PULPITO", "REUNIAO_ADMINISTRATIVA_AREA"]);
      const nome = { CRUZADA_AREA: "Cruzada Evangelística", INTERCAMBIO_PULPITO: "Intercâmbio de Púlpito", REUNIAO_ADMINISTRATIVA_AREA: "Reunião Administrativa" }[codigo];
      add({ codigo, nivel: 3, origem: "PROPOSTA", ini: diasDoMes(ano, mes, 6)[2], abr: "AREAS", areas: [ai], hi: "19:00", hf: "21:30", proposto: pa ? pa.matricula : sg, titulo: `${nome} — ${a.nome.replace(SUF_F, "")}` });
    }
  });
  mod.regioes.forEach((g, gi) => {
    const doReg = mod.areas.filter((a) => a.regiao === g.i).map((a) => a.i);
    add({ codigo: "PRE_CONGRESSO_REGIONAL", nivel: 3, origem: "PROPOSTA", ini: diasDoMes(ano, 6, 6)[2] - 7 + gi * 0, abr: "AREAS", areas: doReg, hi: "18:30", hf: "21:30", proposto: sg, titulo: `Pré-congresso — ${g.nome.replace(SUF_F, "")}` });
  });
  // 4) e 5) congregações: aniversário (Festividade: semanas diferentes na mesma Área), campanhas de oração, culto de ensino, casamentos, 15 anos, formaturas
  for (const c of mod.congs) {
    const dir = lider("Dirigente de Congregação", (e) => e.cong === c);
    const prop = dir ? dir.matricula : sg;
    const j = mod.areas[c.area].congs.indexOf(c);
    const nomeC = c.nome.replace(SUF_F, "");
    add({ codigo: "ANIVERSARIO_CONGREGACAO", nivel: 4, origem: "PROPOSTA", ini: diaDe(`${ano}-01-01`) + 7 * (3 + j * 6) + ((5 - diaSemana(diaDe(`${ano}-01-01`)) + 7) % 7), abr: "CONGREGACAO", cong: c, hi: "19:00", hf: "21:30", proposto: prop, titulo: `Aniversário da Congregação ${nomeC}` });
    for (const mes of [r.int(1, 6), r.int(7, 12)]) add({ codigo: "CAMPANHA_ORACAO", nivel: 4, origem: "PROPOSTA", ini: diasDoMes(ano, mes, 3)[1], fim: diasDoMes(ano, mes, 3)[1] + 4, abr: "CONGREGACAO", cong: c, hi: "19:30", hf: "21:00", proposto: prop, titulo: `Campanha de oração — ${nomeC} — ${pad2(mes)}/${ano}` });
    const mesE = r.int(2, 11);
    add({ codigo: "CULTO_ENSINO_FAMILIA", nivel: 4, origem: "PROPOSTA", ini: diasDoMes(ano, mesE, 4)[2], abr: "CONGREGACAO", cong: c, hi: "19:30", hf: "21:00", proposto: prop, titulo: `Culto de ensino para a família — ${nomeC} — ${pad2(mesE)}/${ano}` });
    for (let k = r.int(0, 3); k > 0; k--) {
      const mes = r.int(1, 12);
      const codigo = r.pick(["CASAMENTO_BODAS", "CASAMENTO_BODAS", "ANIVERSARIO_15_ANOS", "FORMATURA"]);
      const nome = { CASAMENTO_BODAS: "Casamento", ANIVERSARIO_15_ANOS: "Culto de 15 anos", FORMATURA: "Culto de formatura" }[codigo];
      add({ codigo, nivel: 5, origem: "PROPOSTA", ini: diasDoMes(ano, mes, 6)[r.pick([1, 3])] || diasDoMes(ano, mes, 6)[1], abr: "CONGREGACAO", cong: c, hi: "18:00", hf: "20:00", proposto: prop, titulo: `${nome} — ${nomeC} — ${pad2(mes)}/${ano} (${k})` });
    }
  }
  return { evs, cicloEm, consolidadoEm, homologadoEm };
}
async function etapaCalendario(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const tipos = new Map((await ler(req0, "SELECT TipoId, Codigo, Nivel FROM dbo.CalendarioTiposEvento")).map((x) => [x.Codigo, x]));
  if (!tipos.size) return ["(sem catálogo de tipos de evento: calendário pulado)"];
  const orgao = new Map((await ler(req0, "SELECT OrgaoId, Sigla FROM dbo.Orgaos")).map((x) => [x.Sigla, x.OrgaoId]));
  const anos = [ANO_BASE - 2, ANO_BASE - 1, ANO_BASE, ANO_BASE + 1];
  const statusAno = new Map((await ler(req0, `SELECT Ano, Status FROM dbo.CalendarioAnos WHERE Ano IN (${anos.join(",")})`)).map((x) => [x.Ano, x.Status]));
  const jaTem = new Set((await ler(req0, `SELECT DISTINCT Ano FROM dbo.CalendarioEventos WHERE Titulo LIKE ${LIKE_M}`)).map((x) => x.Ano));
  const chaves = new Set((await ler(req0, "SELECT RegraChave FROM dbo.CalendarioEventos WHERE RegraChave IS NOT NULL")).map((x) => x.RegraChave));
  const tot = { anos: 0, novosAnos: 0, ev: 0, pres: 0, org: 0, conv: 0, caixas: 0, lanc: 0 };
  for (const ano of anos) {
    if (jaTem.has(ano)) continue;
    const st = statusAno.get(ano) || (ano <= ANO_BASE ? "HOMOLOGADO" : "PLANEJAMENTO");
    const cal = gerarCalendario(mod, ano, st);
    const r = criarRng(`eventos:${ano}`);
    const evs = cal.evs.filter((e) => tipos.has(e.codigo) && !(e.chave && chaves.has(e.chave)));
    await emTransacao(pool, async (req) => {
      if (!statusAno.has(ano)) {
        const homolog = st === "HOMOLOGADO";
        await inserir(req, "CalendarioAnos", ["Ano", "Status", "PrazoPropostas", "CicloGeradoEm", "ConsolidadoPorMembroId", "ConsolidadoEm", "HomologadoPorMembroId", "HomologadoEm", "AtaReferencia", "CriadoEm"],
          [[ano, st, `${ano}-01-15`, momento(cal.cicloEm, 13), homolog ? MATRICULA_MIN + 2 : null, homolog ? momento(cal.consolidadoEm, 14) : null, homolog ? MATRICULA_MIN + 1 : null,
            homolog ? momento(cal.homologadoEm, 20) : null, homolog ? `Ata da CLI de ${isoDe(cal.homologadoEm).split("-").reverse().join("/")}${SUF_F}` : null, momento(cal.cicloEm - 1, 12)]]);
        tot.novosAnos++;
      }
      const hm = (h) => (h ? `${h}:00` : null);
      await inserir(req, "CalendarioEventos", ["Ano", "TipoId", "Nivel", "Titulo", "Descricao", "DataInicio", "DataFim", "HoraInicio", "HoraFim", "Abrangencia", "CongregacaoId", "Local", "OrgaoId",
        "Origem", "RegraChave", "Status", "Tardia", "MotivoIndeferimento", "DetalheDecisao", "PropostoPorMembroId", "PropostaEm", "DecididoPorMembroId", "DecididoEm", "HomologadoEm",
        "CanceladoPorMembroId", "CanceladoEm", "MotivoCancelamento", "PublicoNoSite", "AtualizadoEm"],
      evs.map((e, k) => [ano, tipos.get(e.codigo).TipoId, tipos.get(e.codigo).Nivel, `${e.titulo}${SUF_M}`, "Evento da massa fictícia da homologação.", isoDe(e.ini), isoDe(e.fim), hm(e.hi), hm(e.hf), e.abr,
        e.abr === "CONGREGACAO" ? m.cong.get(e.cong.nome) : null, e.local || null, e.orgao ? orgao.get(e.orgao) || null : null, e.origem, e.chave || null, e.status, !!e.tardia,
        e.motivo || null, e.detalhe || null, e.proposto, momento(e.propostaEm, 13, Math.floor(k / 60) % 60, k % 60), e.decididoPor || null, e.decididoEm ? momento(e.decididoEm, 14) : null,
        e.homologadoEm ? momento(e.homologadoEm, 20, 30) : null, e.canceladoPor || null, e.canceladoEm ? momento(e.canceladoEm, 15) : null, e.motivoCanc || null, false,
        momento(e.canceladoEm || e.homologadoEm || e.decididoEm || e.propostaEm, 21)]), 300);
      const ids = new Map((await ler(req, `SELECT EventoId, Titulo, CONVERT(char(10), DataInicio, 23) AS d, ISNULL(CongregacaoId, 0) AS c FROM dbo.CalendarioEventos WHERE Ano = ${ano} AND Titulo LIKE ${LIKE_M}`))
        .map((x) => [`${x.Titulo}|${x.d}|${x.c}`, x.EventoId]));
      const idDe = (e) => ids.get(`${e.titulo}${SUF_M}|${isoDe(e.ini)}|${e.abr === "CONGREGACAO" ? m.cong.get(e.cong.nome) : 0}`);
      await inserir(req, "CalendarioEventoAreas", ["EventoId", "AreaId"], evs.filter((e) => e.abr === "AREAS").flatMap((e) => e.areas.map((a) => [idDe(e), m.area.get(mod.areas[a].nome)])));
      // presença do dirigente na Santa Ceia Geral já acontecida
      const pres = [];
      for (const e of evs.filter((x) => x.codigo === "SANTA_CEIA_GERAL" && ["DEFERIDO", "HOMOLOGADO"].includes(x.status) && x.ini <= BASE)) {
        for (const c of mod.congs) {
          const s = r.pesos([["PRESENTE", 85], ["AUSENTE_JUSTIFICADA", 10], ["AUSENTE_INJUSTIFICADA", 5]]);
          pres.push([idDe(e), m.cong.get(c.nome), s, s === "AUSENTE_JUSTIFICADA" ? "Viagem de trabalho comunicada à Secretaria (dado fictício)." : null, MATRICULA_MIN + 2, momento(e.ini + 1, 15)]);
        }
      }
      await inserir(req, "CalendarioPresencasDirigente", ["EventoId", "CongregacaoId", "Situacao", "Justificativa", "RegistradoPorMembroId", "RegistradoEm"], pres, 1000);
      // o painel de eventos: organizadores, convidados e caixa dos ativos de campo e de Área (fora o ciclo)
      const orgs = [], convs = [], caixas = [], lancs = [], destinos = [], fechar = [];
      const ativos = evs.filter((e) => e.origem === "PROPOSTA" && ["PROPOSTO", "DEFERIDO", "HOMOLOGADO"].includes(e.status) && (e.nivel <= 3 || e.abr !== "CONGREGACAO"));
      for (const e of ativos) {
        const eid = idDe(e);
        const base = e.abr === "AREAS" ? mod.areas[e.areas[0]].congs[0] : mod.congs[0];
        const cands = base.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 21 && !p.lider && !p.assento);
        if (cands.length < 2) continue;
        const o = r.pick(cands); let t = r.pick(cands); if (t === o) t = cands[(cands.indexOf(o) + 1) % cands.length];
        const designado = Math.min(BASE - 1, (e.decididoEm || e.propostaEm) + r.int(1, 10));
        orgs.push([eid, o.matricula, "ORGANIZADOR", e.proposto, momento(designado, 15)], [eid, t.matricula, "TESOUREIRO", e.proposto, momento(designado, 15, 5)]);
        for (let k = r.int(1, 3); k > 0; k--) {
          const tipo = r.pick(["PRELETOR", "PRELETOR", "CANTOR", "BANDA"]);
          const nome = tipo === "BANDA" ? `Banda ${r.pick(["Louvor Eterno", "Vozes do Céu", "Novo Cântico", "Ágape"])}${SUF_F}` : `${tipo === "PRELETOR" ? "Pr." : "Cantor(a)"} ${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)}${SUF_M}`;
          const rep = r.chance(0.8), etica = !rep, nada = e.nivel <= 2;
          const submetido = Math.min(BASE - 1, designado + r.int(1, 5));
          const sit = e.status === "PROPOSTO" ? r.pick(["RASCUNHO", "EM_ANALISE"]) : (submetido + 4 < BASE && (!etica || e.ini - submetido >= 10)) ? r.pesos([["AUTORIZADO", 92], ["CANCELADO", 5], ["VETADO", etica || nada ? 3 : 0]]) : "EM_ANALISE";
          const sub = sit !== "RASCUNHO", parecer = sit === "AUTORIZADO" || sit === "VETADO" || sit === "CANCELADO";
          const veta = sit === "VETADO";
          convs.push([eid, nome, tipo, rep ? null : "Ministério Exemplo (fictício)", null, rep, false, sit, sub ? etica : false, sub ? nada : false, sub ? momento(submetido, 16) : null, sub ? o.matricula : null,
            parecer && etica ? (veta ? "DESFAVORAVEL" : "FAVORAVEL") : null, parecer && etica && veta ? "Testemunho público incompatível com a doutrina (dado fictício)." : null,
            parecer && etica ? MATRICULA_MIN + 1 : null, parecer && etica ? momento(submetido + 2, 10) : null,
            parecer && nada ? (veta && !etica ? "NEGADO" : "CONCEDIDO") : null, parecer && nada && veta && !etica ? "Pendência registrada na convenção de origem (dado fictício)." : null,
            parecer && nada ? MATRICULA_MIN + 1 : null, parecer && nada ? momento(submetido + 3, 10) : null,
            sit === "AUTORIZADO" || sit === "CANCELADO" ? momento(submetido + 4, 11) : null, sit === "AUTORIZADO" || sit === "CANCELADO" ? MATRICULA_MIN + 1 : null,
            sit === "CANCELADO" ? momento(Math.min(BASE - 1, submetido + 6), 12) : null, sit === "CANCELADO" ? o.matricula : null, sit === "CANCELADO" ? "A agenda do convidado mudou (dado fictício)." : null,
            o.matricula, momento(designado, 16)]);
        }
        // caixa: só evento de campo ou de Área, deferido ou homologado, já com data
        if (e.abr === "CONGREGACAO" || e.status === "PROPOSTO" || e.ini > BASE) continue;
        const abertoEm = Math.max(e.ini - 30, (e.decididoEm || e.propostaEm) + 1);
        caixas.push([eid, "ABERTO", momento(abertoEm, 14), t.matricula, momento(abertoEm, 14), t.matricula, isoDe(e.fim + 15), 1]);
        let ent = 0, sai = 0;
        const ultimo = Math.min(BASE, e.fim + 10);
        for (let k = r.int(2, 6); k > 0; k--) {
          const v = r.int(80, 2500) * 100 + r.int(0, 99); ent += v;
          lancs.push([eid, "ENTRADA", r.pick(["OFERTA_VOLUNTARIA", "OFERTA_VOLUNTARIA", "VENDAS_CANTINA", "CAMPANHA"]), reais(v), isoDe(Math.min(ultimo, e.ini + r.int(0, e.fim - e.ini))), "Entrada do evento (dado fictício).", null, t.matricula, momento(Math.min(ultimo, e.fim), 22)]);
        }
        for (let k = r.int(1, 5); k > 0; k--) {
          const v = r.int(50, 1800) * 100; sai += v;
          lancs.push([eid, "SAIDA", r.pick(["ESTRUTURA", "ALIMENTACAO", "SOM_E_MIDIA", "OFERTA_A_CONVIDADO", "MATERIAL", "TRANSPORTE"]), reais(v), isoDe(Math.max(abertoEm, e.ini - r.int(0, 20))),
            "Despesa do evento (dado fictício).", `NF-FICT-${eid}-${k}`, t.matricula, momento(Math.max(abertoEm, e.ini - 1), 12)]);
        }
        if (e.fim + 20 < BASE) fechar.push({ eid, ent, sai, encerrado: Math.min(BASE - 2, e.fim + r.int(3, 14)), por: t.matricula, conferir: r.chance(0.8) });
      }
      await inserir(req, "EventoOrganizadores", ["EventoId", "MembroId", "Papel", "DesignadoPorMembroId", "DesignadoEm"], orgs, 1000);
      await inserir(req, "EventoConvidados", ["EventoId", "Nome", "Tipo", "MinisterioOrigem", "Contato", "ReputacaoConhecida", "DivulgacaoAutorizada", "Status", "ExigeEtica", "ExigeNadaConsta",
        "SubmetidoEm", "SubmetidoPorMembroId", "EticaParecer", "EticaMotivo", "EticaPorMembroId", "EticaEm", "NadaConsta", "NadaConstaMotivo", "NadaConstaPorMembroId", "NadaConstaEm",
        "OficializadoEm", "OficializadoPorMembroId", "CanceladoEm", "CanceladoPorMembroId", "MotivoCancelamento", "CriadoPorMembroId", "CriadoEm"], convs, 300);
      await inserir(req, "EventoCaixas", ["EventoId", "Status", "AbertoEm", "AbertoPorMembroId", "DeclaracaoSemContaEm", "DeclaracaoSemContaPorMembroId", "PrazoEncerramentoEm", "Ciclo"], caixas);
      // os lançamentos entram com o caixa aberto (gatilho TR_EventoCaixaLancamentos_SoAberto); só depois o caixa é encerrado e conferido
      await inserir(req, "EventoCaixaLancamentos", ["EventoId", "Tipo", "Categoria", "Valor", "DataLancamento", "Descricao", "Comprovante", "RegistradoPorMembroId", "RegistradoEm"], lancs, 1000);
      for (const f of fechar) {
        const saldo = f.ent - f.sai;
        await req().query(`UPDATE dbo.EventoCaixas SET Status = N'${f.conferir ? "CONFERIDO" : "ENCERRADO"}', EncerradoEm = '${momento(f.encerrado, 18)}', EncerradoPorMembroId = ${f.por},
          TotalEntradas = ${(f.ent / 100).toFixed(2)}, TotalSaidas = ${(f.sai / 100).toFixed(2)}, Saldo = ${(saldo / 100).toFixed(2)},
          JustificativaDeficit = ${saldo < 0 ? lit("As despesas passaram das entradas; a diferença foi coberta pela Sede (dado fictício).") : "NULL"},
          ConferidoEm = ${f.conferir ? `'${momento(f.encerrado + 1, 15)}'` : "NULL"}, ConferidoPorMembroId = ${f.conferir ? MATRICULA_MIN + 3 : "NULL"} WHERE EventoId = ${f.eid}`);
        if (saldo > 0) destinos.push([f.eid, "RECOLHIDO_SEDE", reais(saldo), isoDe(f.encerrado), `DEP-FICT-${f.eid}`, null, momento(f.encerrado, 19)]);
      }
      await inserir(req, "EventoCaixaDestinos", ["EventoId", "Tipo", "Valor", "DataDestino", "Comprovante", "Descricao", "RegistradoEm"], destinos);
      tot.anos++; tot.ev += evs.length; tot.pres += pres.length; tot.org += orgs.length; tot.conv += convs.length; tot.caixas += caixas.length; tot.lanc += lancs.length;
    });
  }
  return tot.anos ? [`calendário de ${tot.anos} anos (${tot.novosAnos} anos criados): ${tot.ev} eventos, ${tot.pres} presenças de dirigente na Ceia Geral, ${tot.org} organizadores, ${tot.conv} convidados, ${tot.caixas} caixas com ${tot.lanc} lançamentos`] : [];
}

// ------------------------------------------------------------------ cuidado pastoral (v7.11, migração 148; mural do site, 149) ------------------------------------------------------------------
// Por congregação: pedidos de oração (moderados para o boletim, não publicados, aguardando; alguns com sinal de risco e o item urgente), e a fila do
// cuidado: afastamento detectado das pessoas que estão se afastando (o mesmo padrão da massa), visitantes, novos convertidos, pedidos de visita e
// pós-internação, pedidos de oração com contato — abertos (no prazo ou já subidos à Área), concluídos e cancelados, com a história (criado, atribuído,
// contatos e visitas com acompanhante, escalonado, encerrado), notas pastorais nos três níveis de sigilo e quem as leu. Mais alguns pedidos do mural do site.
// PERMANENTE (gatilhos): itens, eventos e pedidos não se apagam — prendem a pessoa e a congregação. As notas e as leituras saem pela marca de purga do app.
const TEXTOS_PEDIDO = { SAUDE: "Peço oração pela minha saúde; vou fazer exames nesta semana.", FAMILIA: "Peço oração pela paz na minha família.", TRABALHO: "Peço oração por uma porta de emprego.",
  LUTO: "Peço oração pela família que perdeu um ente querido.", ESPIRITUAL: "Peço oração para crescer na fé e na oração.", GRATIDAO: "Quero agradecer a Deus pela cura recebida.", OUTRO: "Peço oração por um pedido especial." };
function gerarCuidado(mod, c) {
  const r = criarRng(`cuidado:${c.i}`);
  const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
  const pa = mod.lideres.find((p) => p.lider.papel === "Pastor de Área" && p.lider.escopo.area === mod.areas[c.area]);
  const ativos = c.pessoas.filter((p) => p.status === "ATIVO" && p.idade >= 14 && p !== dir);
  const pedidos = [], itens = [];
  let seq = 0;
  const nomeCong = c.nome.replace(SUF_F, "");
  // pedidos de oração do último ano
  for (let k = r.int(4, 10); k > 0 && ativos.length; k--) {
    const sol = r.pick(ativos);
    const cat = r.pick(Object.keys(TEXTOS_PEDIDO));
    const para = cat === "LUTO" || r.chance(0.3) ? "OUTRA_PESSOA" : "PROPRIO";
    const criado = BASE - r.int(1, 360);
    const viaLider = r.chance(0.25) && dir;
    const risco = c.tendencia === "CAI" && r.chance(0.06);
    const quer = risco || r.chance(0.3);
    const pode = !risco && r.chance(0.7);
    let mod_ = risco ? r.pick(["AGUARDANDO", "NAO_PUBLICAR"]) : criado > BASE - 10 ? "AGUARDANDO" : pode ? r.pesos([["APROVADO", 75], ["NAO_PUBLICAR", 25]]) : "NAO_PUBLICAR";
    const moderado = mod_ === "AGUARDANDO" ? null : criado + r.int(0, 3);
    const tb = mod_ === "APROVADO" ? (cat === "GRATIDAO" ? `Alguém da Congregação ${nomeCong} agradece a Deus e pede que a igreja agradeça junto.` : `Alguém da Congregação ${nomeCong} pede oração ${para === "OUTRA_PESSOA" ? "por uma pessoa querida" : cat === "SAUDE" ? "pela saúde" : "por um pedido especial"}.`).slice(0, 200) : null;
    const p = { seq: seq++, sol, para, cat, criado, viaLider, risco, quer, pode, moderacao: mod_, moderado, tb, texto: risco ? "Estou num momento muito difícil e às vezes penso em desistir de tudo (texto fictício de teste)." : `${TEXTOS_PEDIDO[cat]} (pedido fictício)` };
    pedidos.push(p);
    if (quer) itens.push({ tipo: "PEDIDO_ORACAO", membro: sol, origem: "PEDIDO_ORACAO", pedido: p, criado, urgente: risco, motivo: risco ? "Pedido de oração com SINAL DE RISCO (o texto está em Pedidos de oração → Sinal de risco)." : `Pedido de oração: ${cat === "SAUDE" ? "Saúde" : "Família e outros"} (pediu contato).`, prazoDias: risco ? 1 : 3 });
  }
  // afastamento detectado (as pessoas da massa que estão se afastando)
  for (const p of c.pessoas.filter((x) => x.evasao && x.status === "ATIVO" && x.situacao !== "SEM_COMUNHAO")) {
    const criado = p.evasao.inicio + r.int(42, 70);
    if (criado > BASE - 2) continue;
    itens.push({ tipo: "AFASTAMENTO", membro: p, origem: "DETECCAO", criado, motivo: "A frequência caiu em relação ao costume da própria pessoa.", resumo: `EBD e reuniões: antes ${r.int(16, 22)} de 24 (${r.int(70, 92)}%); nas últimas 6 semanas ${r.int(0, 1)} de 6 (${r.int(0, 17)}%).`, prazoDias: 14 });
  }
  // visitantes, novos convertidos, visitas e pós-internação
  for (let k = r.int(2, 6); k > 0; k--) itens.push({ tipo: "VISITANTE", nome: `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)} (visitante fictício)`, origem: "LIDERANCA", criado: BASE - r.int(2, 330), motivo: "Visitou o culto de domingo e deixou o contato.", prazoDias: 2 });
  for (const p of c.pessoas.filter((x) => x.status === "ATIVO" && x.forma === "BATISMO" && x.batismo > BASE - 200)) itens.push({ tipo: "NOVO_CONVERTIDO", membro: p, origem: "LIDERANCA", criado: p.batismo + 1, motivo: "Batizado recentemente: acompanhar os primeiros passos.", prazoDias: 7 });
  const idosos = c.pessoas.filter((x) => x.status === "ATIVO" && x.idade >= 60 && x !== dir);
  for (let k = Math.min(idosos.length, r.int(0, 3)); k > 0; k--) {
    const p = r.pick(idosos);
    const tipo = r.chance(0.5) ? "PEDIDO_VISITA" : "POS_INTERNACAO";
    itens.push({ tipo, membro: p, origem: r.chance(0.5) ? "PEDIDO_MEMBRO" : "LIDERANCA", criado: BASE - r.int(3, 300), motivo: tipo === "PEDIDO_VISITA" ? "Pediu uma visita em casa — Melhor contato/horário: à tarde." : "Teve alta do hospital e pediu visita.", prazoDias: tipo === "PEDIDO_VISITA" ? 7 : 3 });
  }
  // desfecho de cada item (um aberto por pessoa e tipo); a história de cada um
  const abertos = new Set();
  for (const it of itens) {
    it.seq = seq++;
    const chave = it.membro ? `${it.tipo}:${it.membro.matricula}` : null;
    const recente = it.criado > BASE - 25;
    let status = recente ? "ABERTO" : r.pesos([["CONCLUIDO", 80], ["ABERTO", 12], ["CANCELADO", 8]]);
    if (it.urgente && status === "CANCELADO") status = "CONCLUIDO";
    if (status === "ABERTO" && chave) { if (abertos.has(chave)) status = "CONCLUIDO"; else abertos.add(chave); }
    it.status = status;
    it.responsavel = dir && it.membro !== dir ? dir : null;
    it.nivel = it.responsavel ? "CONGREGACAO" : "AREA";
    it.prazo = it.criado + it.prazoDias;
    it.eventos = [{ tipo: "CRIADO", membro: it.origem === "DETECCAO" ? null : it.origem === "PEDIDO_MEMBRO" ? it.membro : dir, em: it.criado, prazo: it.prazo }];
    if (it.responsavel) it.eventos.push({ tipo: "ATRIBUIDO", membro: null, em: it.criado, resp: it.responsavel });
    if (status === "ABERTO" && it.prazo < BASE) {
      // venceu sem contato: subiu um degrau (a rotina das 7h faz isto todo dia)
      it.eventos.push({ tipo: "ESCALONADO", membro: null, em: it.prazo + 1, de: it.nivel, para: "AREA", prazo: it.prazo + 4 });
      it.nivel = "AREA"; it.escal = 1; it.prazo = it.prazo + 4;
    }
    if (status !== "ABERTO" || r.chance(0.5)) {
      const visita = it.tipo === "PEDIDO_VISITA" || it.tipo === "POS_INTERNACAO";
      const forma = visita ? (it.tipo === "POS_INTERNACAO" ? "VISITA_HOSPITAL" : "VISITA_LAR") : r.pick(["LIGACAO", "MENSAGEM", "NO_CULTO"]);
      const em = Math.min(BASE - 1, it.criado + r.int(1, Math.max(1, it.prazoDias)));
      const conseguiu = r.chance(0.8);
      const acomp = visita ? `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)}` : null;
      it.eventos.push({ tipo: "CONTATO", membro: it.responsavel || pa || null, em, forma, conseguiu, acomp, obs: "Conversa de acompanhamento (dado fictício)." });
      if (conseguiu) it.primeiroContato = em;
    }
    if (status !== "ABERTO") {
      it.encerrado = Math.min(BASE - 1, it.criado + r.int(2, 30));
      it.desfecho = status === "CANCELADO" ? r.pick(["DUPLICADO", "ENGANO"]) : it.tipo === "AFASTAMENTO" ? r.pick(["ACOMPANHADO", "INTEGRADO", "NAO_LOCALIZADO", "RECUSOU_CONTATO"]) : r.pick(["ACOMPANHADO", "INTEGRADO", "ENCAMINHADO"]);
      it.encerradoPor = it.responsavel || (pa || null);
      it.eventos.push({ tipo: status === "CANCELADO" ? "CANCELADO" : "CONCLUIDO", membro: it.encerradoPor, em: it.encerrado, obs: status === "CANCELADO" ? "Registrado em duplicidade (dado fictício)." : null });
    }
    it.eventos.sort((a, b) => a.em - b.em);
  }
  // notas pastorais (o autor é o Dirigente ou o Pastor de Área; nunca sobre si mesmo) e as leituras
  const notas = [];
  for (const it of itens) {
    if (!r.chance(0.35)) continue;
    const autor = r.chance(0.6) && dir && it.membro !== dir ? dir : pa;
    if (!autor || it.membro === autor) continue;
    const nivel = r.pesos([["EQUIPE", 50], ["LIDERANCA", 35], ["PASTORAL", 15]]);
    const nota = { seq: seq++, item: it, autor, nivel, em: Math.min(BASE - 1, it.criado + r.int(1, 20)), texto: `${nivel === "PASTORAL" ? "Conversa reservada" : "Acompanhamento"}: a pessoa está sendo cuidada; retomar o contato em breve (nota fictícia).` };
    nota.leitores = [pa, mod.lideres.find((p) => p.lider.papel === "Secretário Geral")].filter((x) => x && x !== autor && x !== it.membro && (nivel !== "PASTORAL" || x.cargo === "PASTOR")).filter(() => r.chance(0.6));
    notas.push(nota);
  }
  return { pedidos, itens, notas, dir, pa };
}
async function etapaCuidado(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const comItens = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.CuidadoItens WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const tot = { cong: 0, ped: 0, itens: 0, ev: 0, notas: 0, leit: 0 };
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    const g = gerarCuidado(mod, c);
    if (comItens.has(cid)) {
      // os itens, os eventos e os pedidos ficaram (o banco não os apaga); as notas e as leituras saíram com o --apagar: refaz só elas, se faltam
      const temNota = (await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.NotasPastorais WHERE ItemId IN (SELECT ItemId FROM dbo.CuidadoItens WHERE CongregacaoId = ${cid})
        OR MembroId IN (SELECT MembroId FROM dbo.MembroReferencia WHERE CongregacaoId = ${cid})`)).length;
      if (temNota || !g.notas.length) continue;
      await emTransacao(pool, async (req) => {
        const itemId = new Map((await ler(req, `SELECT ItemId, CONVERT(varchar(19), CriadoEm, 126) AS em FROM dbo.CuidadoItens WHERE CongregacaoId = ${cid}`)).map((x) => [x.em, x.ItemId]));
        const idDoItem = (it) => itemId.get(momento(it.criado, 13, Math.floor(it.seq / 60) % 60, it.seq % 60));
        await inserir(req, "NotasPastorais", ["MembroId", "ItemId", "Nivel", "Texto", "AutorMembroId", "CriadaEm"],
          g.notas.map((n) => [n.item.membro ? n.item.membro.matricula : null, n.item.membro ? null : idDoItem(n.item), n.nivel, n.texto, n.autor.matricula, momento(n.em, 16, Math.floor(n.seq / 60) % 60, n.seq % 60)]));
        const notaId = new Map((await ler(req, `SELECT NotaId, CONVERT(varchar(19), CriadaEm, 126) AS em FROM dbo.NotasPastorais WHERE MembroId IN (SELECT MembroId FROM dbo.MembroReferencia WHERE CongregacaoId = ${cid}) OR ItemId IN (SELECT ItemId FROM dbo.CuidadoItens WHERE CongregacaoId = ${cid})`)).map((x) => [x.em, x.NotaId]));
        const leit = g.notas.flatMap((n) => n.leitores.map((l, k) => [notaId.get(momento(n.em, 16, Math.floor(n.seq / 60) % 60, n.seq % 60)), l.matricula, momento(Math.min(BASE, n.em + 1 + k), 18)]));
        await inserir(req, "NotasPastoraisLeituras", ["NotaId", "MembroId", "LidaEm"], leit);
        tot.notas += g.notas.length; tot.leit += leit.length; tot.cong++;
      });
      continue;
    }
    if (!g.itens.length && !g.pedidos.length) continue;
    await emTransacao(pool, async (req) => {
      await inserir(req, "PedidosOracao", ["CongregacaoId", "SolicitanteMembroId", "RegistradoPorMembroId", "ParaQuem", "Categoria", "Texto", "PodeBoletim", "QuerContato", "Moderacao", "ModeradoPorMembroId",
        "ModeradoEm", "TextoBoletim", "BoletimAte", "Risco", "RiscoOrigem", "RiscoJaTeve", "RiscoMarcadoEm", "Origem", "CriadoEm"],
      g.pedidos.map((p) => [cid, p.sol.matricula, p.viaLider ? g.dir.matricula : p.sol.matricula, p.para, p.cat, p.texto, p.pode, p.quer, p.moderacao,
        p.moderado !== null ? (g.dir && g.dir !== p.sol ? g.dir.matricula : (g.pa ? g.pa.matricula : MATRICULA_MIN + 2)) : null, p.moderado !== null ? momento(p.moderado, 17) : null,
        p.tb, p.moderacao === "APROVADO" ? isoDe(p.moderado + 14) : null, p.risco, p.risco ? "AUTOMATICO" : null, p.risco, p.risco ? momento(p.criado, 12, 0, p.seq % 60) : null, "SISTEMA",
        momento(p.criado, 12, Math.floor(p.seq / 60) % 60, p.seq % 60)]));
      const pedId = new Map((await ler(req, `SELECT PedidoId, CONVERT(varchar(19), CriadoEm, 126) AS em FROM dbo.PedidosOracao WHERE CongregacaoId = ${cid}`)).map((x) => [x.em, x.PedidoId]));
      await inserir(req, "CuidadoItens", ["Tipo", "CongregacaoId", "MembroId", "PessoaNome", "PessoaContato", "Motivo", "Origem", "PedidoOracaoId", "Urgente", "DeteccaoResumo", "ResponsavelMembroId",
        "PrazoEm", "Nivel", "Escalonamentos", "Status", "Desfecho", "EncerradoEm", "EncerradoPorMembroId", "PrimeiroContatoEm", "CriadoEm", "CriadoPorMembroId"],
      g.itens.map((it) => [it.tipo, cid, it.membro ? it.membro.matricula : null, it.nome || null, it.nome ? "(00) 90000-0000" : null, it.motivo, it.origem,
        it.pedido ? pedId.get(momento(it.pedido.criado, 12, Math.floor(it.pedido.seq / 60) % 60, it.pedido.seq % 60)) : null, !!it.urgente, it.resumo || null,
        it.responsavel ? it.responsavel.matricula : null, momento(it.prazo, 20), it.nivel, it.escal || 0, it.status, it.desfecho || null, it.encerrado ? momento(it.encerrado, 19) : null,
        it.encerradoPor ? it.encerradoPor.matricula : null, it.primeiroContato ? momento(it.primeiroContato, 15) : null, momento(it.criado, 13, Math.floor(it.seq / 60) % 60, it.seq % 60),
        it.origem === "DETECCAO" ? null : it.origem === "PEDIDO_MEMBRO" ? it.membro.matricula : (g.dir ? g.dir.matricula : MATRICULA_MIN + 2)]));
      const itemId = new Map((await ler(req, `SELECT ItemId, CONVERT(varchar(19), CriadoEm, 126) AS em FROM dbo.CuidadoItens WHERE CongregacaoId = ${cid}`)).map((x) => [x.em, x.ItemId]));
      const idDoItem = (it) => itemId.get(momento(it.criado, 13, Math.floor(it.seq / 60) % 60, it.seq % 60));
      const evs = g.itens.flatMap((it) => it.eventos.map((e, k) => [idDoItem(it), e.tipo, e.membro ? e.membro.matricula : null, momento(e.em, e.tipo === "CRIADO" ? 13 : 15, k), e.forma || null,
        e.forma ? e.conseguiu : null, e.acomp || null, e.obs || null, e.de || null, e.para || null, e.prazo ? momento(e.prazo, 20) : null, e.resp ? e.resp.matricula : null]));
      await inserir(req, "CuidadoEventos", ["ItemId", "Tipo", "MembroId", "Em", "Forma", "Conseguiu", "Acompanhante", "Observacao", "NivelDe", "NivelPara", "PrazoNovo", "ResponsavelMembroId"], evs, 500);
      await inserir(req, "NotasPastorais", ["MembroId", "ItemId", "Nivel", "Texto", "AutorMembroId", "CriadaEm"],
        g.notas.map((n) => [n.item.membro ? n.item.membro.matricula : null, n.item.membro ? null : idDoItem(n.item), n.nivel, n.texto, n.autor.matricula, momento(n.em, 16, Math.floor(n.seq / 60) % 60, n.seq % 60)]));
      const notaId = new Map((await ler(req, `SELECT NotaId, CONVERT(varchar(19), CriadaEm, 126) AS em FROM dbo.NotasPastorais WHERE MembroId IN (SELECT MembroId FROM dbo.MembroReferencia WHERE CongregacaoId = ${cid}) OR ItemId IN (SELECT ItemId FROM dbo.CuidadoItens WHERE CongregacaoId = ${cid})`)).map((x) => [x.em, x.NotaId]));
      const leit = g.notas.flatMap((n) => n.leitores.map((l, k) => [notaId.get(momento(n.em, 16, Math.floor(n.seq / 60) % 60, n.seq % 60)), l.matricula, momento(Math.min(BASE, n.em + 1 + k), 18)]));
      await inserir(req, "NotasPastoraisLeituras", ["NotaId", "MembroId", "LidaEm"], leit);
      tot.cong++; tot.ped += g.pedidos.length; tot.itens += g.itens.length; tot.ev += evs.length; tot.notas += g.notas.length; tot.leit += leit.length;
    });
  }
  // o mural de oração do site (só o confidencial ou com risco chega; sem congregação; só o nível geral vê)
  const marcaSite = "(pedido fictício do mural do site)";
  if (!(await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.PedidosOracao WHERE Origem = N'SITE' AND Texto LIKE N'%${marcaSite}%'`)).length) {
    const r = criarRng("mural-site");
    const linhas = [];
    for (let k = 0; k < 6; k++) linhas.push([null, null, null, "PROPRIO", "OUTRO", `Peço oração em sigilo por uma situação na família ${marcaSite}`, false, false, k < 3 ? "AGUARDANDO" : "NAO_PUBLICAR",
      k < 3 ? null : MATRICULA_MIN + 2, k < 3 ? null : momento(BASE - 20 + k, 17), null, null, false, null, false, null, "SITE", momento(BASE - r.int(5, 90), 11, k), true, r.chance(0.5) ? "Visitante do site (fictício)" : null]);
    await emTransacao(pool, (req) => inserir(req, "PedidosOracao", ["CongregacaoId", "SolicitanteMembroId", "RegistradoPorMembroId", "ParaQuem", "Categoria", "Texto", "PodeBoletim", "QuerContato", "Moderacao",
      "ModeradoPorMembroId", "ModeradoEm", "TextoBoletim", "BoletimAte", "Risco", "RiscoOrigem", "RiscoJaTeve", "RiscoMarcadoEm", "Origem", "CriadoEm", "SoNivelGeral", "SolicitanteNome"], linhas));
    tot.ped += linhas.length;
  }
  return tot.cong ? [`cuidado pastoral de ${tot.cong} congregações: ${tot.ped} pedidos de oração (com o mural do site), ${tot.itens} itens, ${tot.ev} eventos, ${tot.notas} notas, ${tot.leit} leituras`] : [];
}

// ------------------------------------------------------------------ missões, expansão e entidades vinculadas (v9.4, v9.2, v9.1) ------------------------------------------------------------------
// As deliberações citam as reuniões fictícias (a CLI de cada mês, da etapa "reunioes"; a Assembleia Geral de março de cada ano, criada aqui).
async function reunioesFicticias(req, sigla) {
  return (await ler(req, `SELECT s.SessaoId, s.DataSessao FROM dbo.Sessoes s JOIN dbo.Orgaos o ON o.OrgaoId = s.OrgaoId WHERE o.Sigla = N'${sigla}' AND s.Status = N'ENCERRADA'
    AND s.Descricao LIKE ${LIKE_F} ORDER BY s.DataSessao`)).map((x) => ({ id: x.SessaoId, dia: Math.round(new Date(x.DataSessao).getTime() / DIA_MS) }));
}
const primeiraDepois = (lista, dia) => lista.find((s) => s.dia >= dia) || null;
async function garantirAssembleias(req) {
  const org = (await ler(req, "SELECT OrgaoId FROM dbo.Orgaos WHERE Sigla = N'ASSEMBLEIA_GERAL'"))[0];
  if (!org) return 0;
  const tem = new Set((await reunioesFicticias(req, "ASSEMBLEIA_GERAL")).map((s) => s.dia));
  const linhas = [];
  for (let ano = ANO_BASE - 2; ano <= ANO_BASE; ano++) {
    const dia = diasDoMes(ano, 3, 6)[1];
    if (dia > BASE || tem.has(dia)) continue;
    linhas.push([org.OrgaoId, `Assembleia Geral Ordinária ${ano}${SUF_F}`, isoDe(dia), "ORDINARIA", "ENCERRADA", true, isoDe(dia - 30), isoDe(dia),
      "Prestação de contas; ratificação dos atos da CLI (entidades vinculadas); eleições internas; avisos.", false]);
  }
  return inserir(req, "Sessoes", ["OrgaoId", "Descricao", "DataSessao", "TipoSessao", "Status", "QuorumAtingido", "DataConvocacao", "DataPrevista", "Pauta", "ContaFaltasCLI"], linhas);
}
const JUSTIFICATIVA_LONGA = "Envio para um campo de fronteira, com igrejas parceiras locais, escola bíblica e atendimento social às famílias; o missionário tem formação teológica, " +
  "experiência de campo e o apoio da família; o sustento cobre moradia, transporte e o seguro de saúde, e a congregação acompanhará o campo com relatórios regulares e visitas " +
  "periódicas da Secretaria de Missões (dado fictício de homologação).";
async function etapaMissoes(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.CamposMissionarios WHERE Nome LIKE ${LIKE_M}`)).length) return [];
  const cli = await reunioesFicticias(req0, "CLI");
  if (!cli.length) throw new Error('faltam as reuniões da CLI fictícias: rode a etapa "reunioes" antes');
  const r = criarRng("missoes");
  const sede = mod.congs[0], segunda = mod.congs.slice(1).sort((a, b) => b.alvo - a.alvo)[0];
  const campos = [
    { nome: "Ribeirinhos do Rio Verde", pais: "Brasil", uf: "PA", cidade: "Parauapebas", zona: true, abr: "LOCAL", mant: sede, aberto: "2023-02-10" },
    { nome: "Aldeias do Xingu", pais: "Brasil", uf: "PA", cidade: "Altamira", abr: "ESTADUAL", mant: sede, aberto: "2023-06-05" },
    { nome: "Missão Manaus Norte", pais: "Brasil", uf: "AM", cidade: "Manaus", abr: "NACIONAL", mant: segunda, aberto: "2024-01-20" },
    { nome: "Missão Nampula", pais: "Moçambique", uf: null, cidade: "Nampula", abr: "TRANSCULTURAL", mant: null, aberto: "2024-08-01" },
    { nome: "Missão Cochabamba", pais: "Bolívia", uf: null, cidade: "Cochabamba", abr: "TRANSCULTURAL", mant: null, aberto: "2025-05-12" },
    { nome: "Missão Sertão do Piauí", pais: "Brasil", uf: "PI", cidade: "Picos", abr: "NACIONAL", mant: sede, aberto: "2023-03-01", encerrado: "2025-07-15" }
  ];
  const missionarios = mod.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.cargo === "MISSIONARIO" && !p.lider && !p.assento && !p.evasao && p.idade >= 25);
  const escolhidos = [];
  while (escolhidos.length < 8 && escolhidos.length < missionarios.length) { const p = r.pick(missionarios); if (!escolhidos.includes(p)) escolhidos.push(p); }
  // [campo, situação, sustento, fonte, solicitado, periodicidade]
  const planos = [[0, "ATIVO", 0, null, "2025-02-03", "MENSAL"], [1, "ATIVO", 1200, "CONGREGACAO", "2025-01-13", "MENSAL"], [2, "ATIVO", 1800, "CONGREGACAO", "2025-06-02", "TRIMESTRAL"],
    [3, "ATIVO", 2500, "GERAL", "2026-06-01", "MENSAL"], [4, "EM_PARECER", 2200, "GERAL", isoDe(BASE - 6), "MENSAL"], [2, "AGUARDANDO_CLI", 1500, "CONGREGACAO", isoDe(BASE - 25), "MENSAL"],
    [1, "REJEITADO", 1000, "CONGREGACAO", "2025-09-01", "MENSAL"], [5, "ENCERRADO", 900, "CONGREGACAO", "2023-09-04", "MENSAL"]];
  const tot = { campos: 0, envios: 0, valores: 0, relatorios: 0, geracoes: 0 };
  await emTransacao(pool, async (req) => {
    await inserir(req, "CamposMissionarios", ["Nome", "Pais", "UF", "Cidade", "ZonaRuralAdjacente", "Abrangencia", "CongregacaoMantenedoraId", "Divulgacao", "Descricao", "Status", "AbertoEm", "AbertoPor",
      "EncerradoEm", "EncerradoPor", "MotivoEncerramento"],
    campos.map((c) => [`${c.nome}${SUF_M}`, c.pais, c.uf, c.cidade, !!c.zona, c.abr, c.mant ? m.cong.get(c.mant.nome) : null, r.chance(0.7) ? "PUBLICA" : "RESTRITA",
      "Campo da massa fictícia da homologação.", c.encerrado ? "ENCERRADO" : "ATIVO", c.aberto, MATRICULA_MIN + 2, c.encerrado || null, c.encerrado ? MATRICULA_MIN + 2 : null,
      c.encerrado ? "A igreja local do campo foi emancipada (dado fictício)." : null]));
    tot.campos = campos.length;
    const campoId = new Map((await ler(req, `SELECT CampoId, Nome FROM dbo.CamposMissionarios WHERE Nome LIKE ${LIKE_M}`)).map((x) => [x.Nome, x.CampoId]));
    // o recebedor do sustento: o próprio missionário como fornecedor PF (Fornecedores.MembroId), dados bancários confirmados
    const comSustento = planos.map((p, i) => ({ p, pes: escolhidos[i] })).filter((x) => x.pes && x.p[2] > 0);
    await inserir(req, "Fornecedores", ["Nome", "CpfCnpj", "Tipo", "Telefone", "Email", "Banco", "Agencia", "Conta", "TipoConta", "DadosBancariosConfirmados", "ConfirmadoPor", "ConfirmadoEm", "Ativo", "CriadoPor", "CriadoEm", "MembroId"],
      comSustento.map((x, k) => [`${x.pes.nome}${SUF_M}`, `${CNPJ_PREFIXO}${2001 + k}-00`, "PF", telefoneDe(x.pes.matricula), null, "Banco Exemplo (fictício)", "0001", `${30000 + k * 71}-${k % 10}`,
        "CORRENTE", true, MATRICULA_MIN + 1, momento(diaDe(x.p[4]) - 3, 14), true, MATRICULA_MIN + 2, momento(diaDe(x.p[4]) - 5, 13), x.pes.matricula]));
    const fornDe = new Map((await ler(req, `SELECT FornecedorId, MembroId FROM dbo.Fornecedores WHERE MembroId ${M_PESSOA} AND CpfCnpj LIKE '${CNPJ_PREFIXO}%'`)).map((x) => [x.MembroId, x.FornecedorId]));
    const envios = [];
    planos.forEach(([ci, sit, sust, fonte, solic, period], i) => {
      const pes = escolhidos[i];
      if (!pes) return;
      const c = campos[ci];
      const pj = false, local = c.abr === "LOCAL";
      const precisaCME = !local || pj, precisaCLI = precisaCME || sust > 0, precisaPres = ["NACIONAL", "TRANSCULTURAL"].includes(c.abr) || pj || sust > 0;
      const e = { pes, c, sit, sust, fonte, period, solic: diaDe(solic), precisaCME, precisaCLI, precisaPres };
      if (precisaCME && sit !== "EM_PARECER") { e.parecerEm = e.solic + r.int(3, 12); e.parecer = sit === "REJEITADO" ? "CONTRARIO" : "FAVORAVEL"; }
      const depois = e.parecerEm || e.solic;
      if (precisaCLI && ["ATIVO", "REJEITADO", "ENCERRADO"].includes(sit)) { const s = primeiraDepois(cli, depois); e.cli = s; }
      if (precisaPres && ["ATIVO", "ENCERRADO"].includes(sit)) e.presEm = (e.cli ? e.cli.dia : depois) + r.int(2, 6);
      if (["ATIVO", "ENCERRADO"].includes(sit)) { e.ativado = e.presEm || (e.cli ? e.cli.dia : e.solic); e.inicio = mesDe(e.ativado); }
      if (sit === "ENCERRADO") { e.encerrado = diaDe(c.encerrado); e.fim = mesDe(e.encerrado); }
      envios.push(e);
    });
    await inserir(req, "EnviosMissionarios", ["CampoId", "MembroId", "Status", "PrecisaCME", "PrecisaCLI", "PrecisaPresidente", "SustentoMensal", "Fonte", "CongregacaoFonteId", "FornecedorId", "DocumentoUrl",
      "Periodicidade", "DivulgarNome", "Justificativa", "SolicitadoPor", "SolicitadoEm", "ParecerCME", "ParecerFundamentacao", "ParecerPor", "ParecerEm", "DecisaoSessaoId", "DecisaoEm",
      "DecisaoResultado", "DecisaoUrgencia", "DecisaoMotivo", "DecisaoRegistradaPor", "DecisaoRegistradaEm", "PresidenteResultado", "PresidentePor", "PresidenteEm", "AtivadoEm", "InicioMes",
      "EncerradoEm", "FimMes", "EncerradoPor", "MotivoEncerramento"],
    envios.map((e, k) => [campoId.get(`${e.c.nome}${SUF_M}`), e.pes.matricula, e.sit, e.precisaCME, e.precisaCLI, e.precisaPres, reais(e.sust * 100), e.sust ? e.fonte : null,
      e.sust && e.fonte === "CONGREGACAO" ? m.cong.get(e.c.mant.nome) : null, e.sust ? fornDe.get(e.pes.matricula) : null, e.sust ? `homolog-ficticio-termo-envio-${k + 1}.pdf` : null,
      e.period, true, e.c.abr === "TRANSCULTURAL" && e.sust ? JUSTIFICATIVA_LONGA : "Envio para o campo, com o acompanhamento da Secretaria de Missões (dado fictício).",
      MATRICULA_MIN + 2, isoDe(e.solic), e.parecer || null, e.parecer ? "Campo com base local e plano de trabalho claro (dado fictício)." : null, e.parecer ? MATRICULA_MIN + 21 : null,
      e.parecerEm ? isoDe(e.parecerEm) : null, e.cli ? e.cli.id : null, e.cli ? isoDe(e.cli.dia) : null, e.cli ? (e.sit === "REJEITADO" ? "REJEITADO" : "APROVADO") : null,
      false, e.sit === "REJEITADO" ? "A CLI pediu um plano de sustento conjunto com outra congregação (dado fictício)." : null, e.cli ? MATRICULA_MIN + 2 : null,
      e.cli ? momento(e.cli.dia + 1, 14) : null, e.presEm ? "CONCORDA" : null, e.presEm ? MATRICULA_MIN + 1 : null, e.presEm ? momento(e.presEm, 15) : null,
      e.ativado ? isoDe(e.ativado) : null, e.inicio || null, e.encerrado ? isoDe(e.encerrado) : null, e.fim || null, e.encerrado ? MATRICULA_MIN + 2 : null,
      e.encerrado ? "Campo emancipado: a igreja local assumiu o trabalho (dado fictício)." : null]));
    tot.envios = envios.length;
    const envioId = new Map((await ler(req, `SELECT EnvioId, MembroId FROM dbo.EnviosMissionarios WHERE CampoId IN (SELECT CampoId FROM dbo.CamposMissionarios WHERE Nome LIKE ${LIKE_M})`)).map((x) => [x.MembroId, x.EnvioId]));
    for (const e of envios.filter((x) => x.inicio)) {
      const eid = envioId.get(e.pes.matricula);
      const fonteCong = e.sust && e.fonte === "CONGREGACAO" ? m.cong.get(e.c.mant.nome) : null;
      const forn = e.sust ? fornDe.get(e.pes.matricula) : null;
      const valores = [[eid, e.inicio, reais(e.sust * 100), e.sust ? e.fonte : null, fonteCong, forn, "Ativação do envio", MATRICULA_MIN + 1, momento(e.ativado, 15, 5), null, null]];
      // um reajuste (aumento, com a reunião da CLI que o aprovou) depois de um ano de envio
      const reaj = primeiraDepois(cli, e.ativado + 300);
      let vigente = [{ desde: e.inicio, v: e.sust }];
      if (e.sust && e.sit === "ATIVO" && reaj && reaj.dia + 3 < BASE) {
        const desde = mesDe(reaj.dia + 20), novo = Math.round(e.sust * 1.12);
        valores.push([eid, desde, reais(novo * 100), e.fonte, fonteCong, forn, "Reajuste anual aprovado pela CLI (dado fictício).", MATRICULA_MIN + 1, momento(reaj.dia + 3, 16), reaj.id, isoDe(reaj.dia)]);
        vigente.push({ desde, v: novo });
      }
      await inserir(req, "EnvioSustentoValores", ["EnvioId", "DesdeMes", "Valor", "Fonte", "CongregacaoFonteId", "FornecedorId", "Motivo", "RegistradoPor", "RegistradoEm", "CliSessaoId", "CliEm"], valores);
      tot.valores += valores.length;
      // relatórios de campo: todo período com prazo (dia 10 do mês seguinte ao fim) antes da data-base; recebidos entre os dias 1 e 8
      const n = e.period === "TRIMESTRAL" ? 3 : 1;
      const rels = [];
      const ultimoMes = e.fim || mesDe(BASE);
      for (let t = MESES.findIndex((x) => x.chave === e.inicio) >= 0 ? 0 : 0, mm = e.inicio; mm <= ultimoMes; t++) {
        const [a, mes] = mm.split("-").map(Number);
        const fimTotal = a * 12 + (mes - 1) + n; // o 1º mês depois do período
        const prazo = primeiroDiaMes(Math.floor(fimTotal / 12), (fimTotal % 12) + 1) + 9;
        const recebido = prazo - 9 + r.int(0, 7);
        if (recebido > BASE - 1) break;
        rels.push([eid, mm, r.int(0, 6), r.int(0, 15), r.int(0, 12), "Cultos nas casas, escola bíblica e visitas às famílias do campo (dado fictício).", r.chance(0.5) ? "Oração pela saúde da equipe." : null,
          null, isoDe(recebido), MATRICULA_MIN + 2, momento(recebido, 17)]);
        const prox = a * 12 + (mes - 1) + n;
        mm = `${Math.floor(prox / 12)}-${pad2((prox % 12) + 1)}`;
      }
      await inserir(req, "RelatoriosCampo", ["EnvioId", "PeriodoInicio", "Batismos", "Conversoes", "Discipulado", "Atividades", "Pedidos", "AnexoUrl", "RecebidoEm", "RegistradoPor", "RegistradoEm"], rels);
      tot.relatorios += rels.length;
      if (!e.sust) continue;
      // o sustento de cada mês (dia 15 a 20): a Saída já aprovada no Contas a Pagar; paga quando o caixa local da mantenedora tem saldo
      for (const mes of MESES.filter((x) => x.chave >= e.inicio && x.chave <= (e.fim || mesDe(BASE)))) {
        const gerada = mes.inicio + r.int(14, 19);
        if (gerada > BASE - 1 || gerada < e.ativado) continue;
        const v = vigente.filter((x) => x.desde <= mes.chave).pop().v * 100;
        const congSaida = fonteCong || m.cong.get(e.pes.cong.nome);
        let status = "APROVADA";
        if (fonteCong) {
          const disp = (await ler(req, `SELECT (SELECT ISNULL(SUM(ValorRetidoLocal), 0) FROM dbo.FechamentosTesouraria WHERE CongregacaoId = ${congSaida} AND Status = 'REPASSADO' AND DataRepasse < '${momento(gerada + 2, 16)}')
            - (SELECT ISNULL(SUM(s.Valor), 0) FROM dbo.SaidasTesouraria s JOIN dbo.CategoriasSaida cs ON cs.Codigo = s.Tipo WHERE s.CongregacaoId = ${congSaida} AND s.Status = 'PAGA' AND cs.CentroCusto = 'LOCAL') AS d`))[0].d;
          if (Number(disp) * 100 >= v) status = "PAGA";
        }
        const tipo = fonteCong ? "SUSTENTO_MISSIONARIO_LOCAL" : "SUSTENTO_MISSIONARIO";
        await inserir(req, "SaidasTesouraria", ["CongregacaoId", "FornecedorId", "Tipo", "Descricao", "Valor", "DocumentoFiscalUrl", "ComprovantePagamentoUrl", "Status", "SolicitadoPor", "SolicitadoEm", "PagoPor", "PagoEm"],
          [[congSaida, forn, tipo, `Sustento missionário — ${mes.chave.slice(5)}/${mes.chave.slice(0, 4)} — ${e.pes.nome} (campo ${e.c.nome})`.slice(0, 300), reais(v),
            `homolog-ficticio-termo-envio-${envios.indexOf(e) + 1}.pdf`, status === "PAGA" ? `homolog-ficticio-sustento-${eid}-${mes.chave}.pdf` : null, status, MATRICULA_MIN + 3,
            momento(gerada, 10), status === "PAGA" ? MATRICULA_MIN + 3 : null, status === "PAGA" ? momento(gerada + 2, 16) : null]]);
        const sid = (await ler(req, `SELECT TOP 1 SaidaId FROM dbo.SaidasTesouraria WHERE CongregacaoId = ${congSaida} AND Tipo = N'${tipo}' AND SolicitadoEm = '${momento(gerada, 10)}' AND FornecedorId = ${forn} ORDER BY SaidaId DESC`))[0].SaidaId;
        await inserir(req, "SustentoGeracoes", ["EnvioId", "MesReferencia", "Valor", "SaidaId", "GeradaPor", "GeradaEm"], [[eid, mes.chave, reais(v), sid, MATRICULA_MIN + 3, momento(gerada, 10)]]);
        tot.geracoes++;
      }
    }
  });
  return [`missões: ${tot.campos} campos, ${tot.envios} envios, ${tot.valores} valores de sustento, ${tot.relatorios} relatórios de campo, ${tot.geracoes} meses de sustento gerados`];
}

async function etapaExpansao(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.PedidosExpansao WHERE Nome LIKE ${LIKE_F}`)).length) return [];
  const cli = await reunioesFicticias(req0, "CLI");
  const r = criarRng("expansao");
  const dirDe = (c) => mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
  const semExt = mod.congs.filter((c) => !c.sede && !c.extensoes.length && c.pessoas.length >= 80);
  const maeA = semExt[0], maeB = semExt[1] || semExt[0], maeC = semExt[2] || semExt[0];
  const enc = (c) => c.pessoas.find((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 25 && !p.lider && !p.assento);
  const extExistente = mod.extensoes[0];
  let n = 0;
  await emTransacao(pool, async (req) => {
    // 1) Abertura de Extensão aprovada pela CLI: a Extensão nasce e o Encarregado abre no mesmo dia
    const solA = diaDe("2025-08-04"), cliA = primeiraDepois(cli, solA + 10);
    const bairroA = mod.bairros[maeA.bairro];
    await inserir(req, "ExtensoesTenda", ["Nome", "CongregacaoMaeId", "Ativa", "Endereco", "Bairro", "Cidade", "UF", "AbertaEm", "Lat", "Lng"],
      [[`Extensão Ponto de Luz${SUF_F}`, m.cong.get(maeA.nome), true, "Rua da Esperança, 77", bairroA.nome, bairroA.nomeCidade, UF, isoDe(cliA.dia), cru(bairroA.lat.toFixed(6)), cru(bairroA.lng.toFixed(6))]]);
    const extId = (await ler(req, `SELECT ExtensaoId FROM dbo.ExtensoesTenda WHERE Nome = N'Extensão Ponto de Luz${SUF_F}'`))[0].ExtensaoId;
    await inserir(req, "ExtensaoEncarregados", ["ExtensaoId", "MembroId", "Desde", "RegistradoPor", "RegistradoEm"], [[extId, enc(maeA).matricula, isoDe(cliA.dia), MATRICULA_MIN + 2, momento(cliA.dia + 1, 15)]]);
    // 2) Nova congregação aprovada: a congregação nasce com a JAI
    const solN = diaDe("2025-10-06"), parN = solN + 9, cliN = primeiraDepois(cli, parN);
    const area = mod.areas[maeC.area];
    await inserir(req, "Congregacoes", ["Nome", "Ativa", "AreaId", "Endereco", "Bairro", "Cidade", "Estado", "FundacaoAno", "Categoria"],
      [[`Nova Esperança${SUF_F}`, true, m.area.get(area.nome), "Avenida Principal, 1500", mod.bairros[maeC.bairro].nome, maeC.nomeCidade, UF, Number(isoDe(cliN.dia).slice(0, 4)), "CONGREGACAO"]]);
    const novaId = (await ler(req, `SELECT CongregacaoId FROM dbo.Congregacoes WHERE Nome = N'Nova Esperança${SUF_F}'`))[0].CongregacaoId;
    await inserir(req, "OrgaosLocais", ["Sigla", "Nome", "Nivel", "ReferenciaId", "Ativo"], [["JAI", `Junta de Articulação Institucional — Nova Esperança${SUF_F}`, 1, novaId, true]]);
    const L = [];
    const linha = (o) => L.push([o.tipo, o.status, o.nome, o.end || null, o.bairro || null, o.cidade || null, o.uf || null, o.just, o.mae || null, o.ext || null, o.area || null, o.enc || null,
      o.solPor, isoDe(o.sol), o.parecer || null, o.parecer ? "Há público e liderança local; parecer da CME favorável (dado fictício)." : null, o.parecer ? MATRICULA_MIN + 22 : null,
      o.parecerEm ? isoDe(o.parecerEm) : null, o.cli ? o.cli.id : null, o.cli ? isoDe(o.cli.dia) : null, o.res || null, false, o.motivo || null,
      o.cli ? MATRICULA_MIN + 2 : null, o.cli ? momento(o.cli.dia + 1, 14) : null, o.extCriada || null, o.congCriada || null, o.desistido ? isoDe(o.desistido) : null,
      o.desistido ? o.solPor : null, o.desistido ? "A família que cedia a casa mudou de cidade (dado fictício)." : null]);
    const dA = dirDe(maeA), dB = dirDe(maeB), dX = dirDe(extExistente.mae);
    linha({ tipo: "ABERTURA_EXTENSAO", status: "APROVADO", nome: `Extensão Ponto de Luz${SUF_F}`, end: "Rua da Esperança, 77", bairro: bairroA.nome, cidade: bairroA.nomeCidade, uf: UF,
      just: "Grupo de famílias reunido nas casas há dois anos (dado fictício).", mae: m.cong.get(maeA.nome), enc: enc(maeA).matricula, solPor: dA ? dA.matricula : MATRICULA_MIN + 2, sol: solA,
      cli: cliA, res: "APROVADO", extCriada: extId });
    linha({ tipo: "ABERTURA_EXTENSAO", status: "AGUARDANDO_CLI", nome: `Extensão Bom Pastor${SUF_F}`, just: "Ponto de pregação no bairro novo (dado fictício).", mae: m.cong.get(maeB.nome),
      enc: enc(maeB).matricula, solPor: dB ? dB.matricula : MATRICULA_MIN + 2, sol: BASE - 12 });
    linha({ tipo: "EMANCIPACAO", status: "EM_PARECER", nome: `${extExistente.nome.replace("Extensão ", "Congregação ")}`, just: "A Extensão se sustenta e tem liderança própria (dado fictício).",
      mae: m.cong.get(extExistente.mae.nome), ext: m.ext.get(extExistente.nome), solPor: dX ? dX.matricula : MATRICULA_MIN + 2, sol: BASE - 5 });
    linha({ tipo: "NOVA_CONGREGACAO", status: "APROVADO", nome: `Nova Esperança${SUF_F}`, end: "Avenida Principal, 1500", just: "Plantação de igreja em bairro sem congregação (dado fictício).",
      area: m.area.get(area.nome), solPor: MATRICULA_MIN + 2, sol: solN, parecer: "FAVORAVEL", parecerEm: parN, cli: cliN, res: "APROVADO", congCriada: novaId });
    const solR = diaDe("2026-03-02"), cliR = primeiraDepois(cli, solR + 10);
    linha({ tipo: "NOVA_CONGREGACAO", status: "REJEITADO", nome: `Monte das Oliveiras${SUF_F}`, just: "Pedido de nova congregação no distrito industrial (dado fictício).", area: m.area.get(area.nome),
      solPor: MATRICULA_MIN + 2, sol: solR, parecer: "FAVORAVEL", parecerEm: solR + 7, cli: cliR, res: "REJEITADO", motivo: "A Área já tem congregação a 2 km; atender como Extensão (dado fictício)." });
    linha({ tipo: "ABERTURA_EXTENSAO", status: "DESISTIDO", nome: `Extensão Água da Vida${SUF_F}`, just: "Ponto de pregação na casa de uma família (dado fictício).", mae: m.cong.get(maeC.nome),
      enc: enc(maeC).matricula, solPor: dirDe(maeC) ? dirDe(maeC).matricula : MATRICULA_MIN + 2, sol: diaDe("2025-04-07"), desistido: diaDe("2025-04-20") });
    n = await inserir(req, "PedidosExpansao", ["Tipo", "Status", "Nome", "Endereco", "Bairro", "Cidade", "UF", "Justificativa", "CongregacaoMaeId", "ExtensaoId", "AreaId", "EncarregadoMembroId",
      "SolicitadoPor", "SolicitadoEm", "ParecerCME", "ParecerFundamentacao", "ParecerPor", "ParecerEm", "DecisaoSessaoId", "DecisaoEm", "DecisaoResultado", "DecisaoUrgencia", "DecisaoMotivo",
      "DecisaoRegistradaPor", "DecisaoRegistradaEm", "ExtensaoCriadaId", "CongregacaoCriadaId", "DesistidoEm", "DesistidoPor", "DesistenciaMotivo"], L);
  });
  return [`expansão: ${n} pedidos (uma Extensão e uma congregação criadas pela decisão da CLI, pendentes, rejeitado e desistência)`];
}

async function etapaEntidades(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const feito = [];
  await emTransacao(pool, async (req) => { const n = await garantirAssembleias(req); if (n) feito.push(`${n} Assembleias Gerais`); });
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.EntidadesVinculadas WHERE RazaoSocial LIKE ${LIKE_F}`)).length) return feito;
  const cli = await reunioesFicticias(req0, "CLI"), ag = await reunioesFicticias(req0, "ASSEMBLEIA_GERAL");
  const tipos = await ler(req0, "SELECT TipoId, Natureza FROM dbo.EntidadeTipos WHERE Ativo = 1 ORDER BY TipoId");
  const tipoDe = (nat) => (tipos.find((t) => t.Natureza === nat) || {}).TipoId;
  const formacao = async (tid) => ((await ler(req0, `SELECT TOP 1 Formacao FROM dbo.EntidadeTipoFormacoes WHERE TipoId = ${tid || 0}`))[0] || {}).Formacao || null;
  const r = criarRng("entidades");
  const membros = mod.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 30 && !p.lider && !p.assento && !p.evasao);
  const quem = () => r.pick(membros).matricula;
  const ents = [
    { razao: "Hospital Bom Samaritano", nat: "SAUDE", st: "ATIVA", vinc: "2024-04-01", ratif: true, period: "ANUAL" },
    { razao: "Escola Cristã Caminho", nat: "EDUCACAO", st: "ATIVA", vinc: "2026-05-04", ratif: false, period: "SEMESTRAL" },
    { razao: "Associação Mãos Estendidas", nat: "ASSISTENCIA_SOCIAL", st: "ATIVA", vinc: "2024-02-05", ratif: true, period: "ANUAL", intervencao: true },
    { razao: "Instituto Luz do Saber", nat: "OUTRA", st: "PROPOSTA", vinc: null, period: "ANUAL" },
    { razao: "Casa de Apoio Esperança", nat: "ASSISTENCIA_SOCIAL", st: "NAO_APROVADA", vinc: "2025-07-07", period: "ANUAL" }
  ].filter((e) => tipoDe(e.nat));
  let nd = 0, np = 0, ni = 0;
  await emTransacao(pool, async (req) => {
    const linhas = ents.map((e, k) => {
      const s = e.vinc ? primeiraDepois(cli, diaDe(e.vinc) + 7) : null;
      e.cli = s;
      e.ag = e.ratif && s ? primeiraDepois(ag, s.dia + 1) : null;
      const ativa = e.st === "ATIVA";
      return [`${e.razao}${SUF_F}`, e.razao, `99999${String(101 + k).padStart(3, "0")}000100`, tipoDe(e.nat), "Atendimento à comunidade em parceria com a igreja (dado fictício).", "Parauapebas", UF, e.st,
        MATRICULA_MIN + 2, momento(e.vinc ? diaDe(e.vinc) : BASE - 20, 12), ativa ? s.id : null, ativa ? isoDe(s.dia) : null, ativa ? MATRICULA_MIN + 2 : null,
        e.st === "NAO_APROVADA" ? isoDe(s.dia) : null, e.st === "NAO_APROVADA" ? s.id : null, e.st === "NAO_APROVADA" ? "A CLI pediu o plano de sustentabilidade antes do vínculo (dado fictício)." : null,
        e.ag ? e.ag.id : null, e.ag ? "RATIFICADA" : null, e.ag ? isoDe(e.ag.dia) : null, e.period];
    });
    await inserir(req, "EntidadesVinculadas", ["RazaoSocial", "NomeFantasia", "Cnpj", "TipoId", "Finalidade", "Municipio", "UF", "Status", "CadastradaPor", "CadastradaEm", "VinculoSessaoId", "VinculoEm",
      "VinculoRegistradoPor", "NaoAprovadaEm", "NaoAprovadaSessaoId", "NaoAprovadaMotivo", "VinculoAGSessaoId", "VinculoAGResultado", "VinculoAGEm", "Periodicidade"], linhas);
    const entId = new Map((await ler(req, `SELECT EntidadeId, RazaoSocial FROM dbo.EntidadesVinculadas WHERE RazaoSocial LIKE ${LIKE_F}`)).map((x) => [x.RazaoSocial, x.EntidadeId]));
    for (const e of ents.filter((x) => x.st === "ATIVA")) {
      const id = entId.get(`${e.razao}${SUF_F}`);
      const vinc = e.cli.dia;
      // intervenção (só a Associação): apuração, notificação, decreto, ratificação pela CLI dentro de 15 dias e encerramento
      if (e.intervencao) {
        const rat = primeiraDepois(cli, diaDe("2025-05-10"));
        const decretada = rat.dia - 7, notificado = decretada - 8, aberta = notificado - 3;
        await inserir(req, "EntidadeIntervencoes", ["EntidadeId", "Status", "Motivo", "Fatos", "AbertaEm", "AbertaPor", "NotificadoEm", "NotificacaoForma", "NotificacaoRegistradaPor", "Urgencia",
          "DecretadaEm", "DecretadaPor", "Fundamentacao", "InterventorMembroId", "AfastaDiretoria", "PrazoRatificacao", "RatificacaoSessaoId", "RatificacaoEm", "RatificacaoRegistradaPor",
          "EncerradaEm", "EncerradaPor", "EncerramentoMotivo"],
        [[id, "ENCERRADA", "INADIMPLENCIA_FISCAL", "Certidões fiscais vencidas há mais de seis meses (dado fictício).", isoDe(aberta), MATRICULA_MIN + 1, isoDe(notificado), "Carta registrada",
          MATRICULA_MIN + 2, false, isoDe(decretada), MATRICULA_MIN + 1, "Risco à imagem e ao patrimônio pela situação fiscal, sem resposta à notificação (dado fictício).", quem(), false,
          isoDe(decretada + 15), rat.id, isoDe(rat.dia), MATRICULA_MIN + 2, isoDe(rat.dia + 90), MATRICULA_MIN + 1, "Situação fiscal regularizada; a diretoria retomou a gestão (dado fictício)."]]);
        ni++;
      }
      // dirigentes: presidente (membro) e gestor técnico (de fora, com a formação do tipo) homologados pela CLI; um conselheiro fiscal indicado
      const hom = primeiraDepois(cli, vinc + 20);
      const form = await formacao(tipoDe(e.nat));
      const d = [[id, "DIRETOR_PRESIDENTE", null, quem(), null, false, null, null, false, hom ? "HOMOLOGADO" : "INDICADO", isoDe(vinc + 5), "Indicação da Presidência (ata fictícia)", MATRICULA_MIN + 1,
        hom ? hom.id : null, hom ? isoDe(hom.dia) : null, hom ? MATRICULA_MIN + 2 : null, `${Number(isoDe(vinc).slice(0, 4)) + 3}-12-31`]];
      d.push([id, "GESTOR_TECNICO", null, null, `${r.pick(NOMES_F)} ${r.pick(SOBRENOMES)}${SUF_M}`, true, form, "REG-FICT-0001", true, hom ? "HOMOLOGADO" : "INDICADO", isoDe(vinc + 6),
        "Indicação da Presidência (ata fictícia)", MATRICULA_MIN + 1, hom ? hom.id : null, hom ? isoDe(hom.dia) : null, hom ? MATRICULA_MIN + 2 : null, `${Number(isoDe(vinc).slice(0, 4)) + 3}-12-31`]);
      d.push([id, "CONSELHEIRO_FISCAL", null, quem(), null, false, null, null, false, "INDICADO", isoDe(BASE - 15), "Indicação da Presidência (ata fictícia)", MATRICULA_MIN + 1, null, null, null,
        `${ANO_BASE + 2}-12-31`]);
      if (!form) d.splice(1, 1);
      await inserir(req, "EntidadeDirigentes", ["EntidadeId", "Funcao", "FuncaoDescricao", "MembroId", "NomeExterno", "Remunerado", "Formacao", "RegistroProfissional", "DeclaracaoParentesco", "Status",
        "IndicadoEm", "IndicacaoAto", "IndicacaoRegistradaPor", "HomologacaoSessaoId", "HomologadoEm", "HomologacaoRegistradaPor", "MandatoAte"], d);
      nd += d.length;
      // prestações de contas dos períodos já vencidos (entregues, apreciadas pela CLI e, no fim do ano, verificadas pelo Conselho Fiscal)
      const pres = [];
      for (let ano = Number(isoDe(vinc).slice(0, 4)); ano <= ANO_BASE; ano++) {
        const per = e.period === "ANUAL" ? [[`${ano}`, `${ano}-01-01`, `${ano}-12-31`]] : [[`${ano}-S1`, `${ano}-01-01`, `${ano}-06-30`], [`${ano}-S2`, `${ano}-07-01`, `${ano}-12-31`]];
        for (const [p, ini, fim] of per) {
          const f = diaDe(fim);
          if (f < vinc || f + 30 > BASE) continue;
          const entregue = f + r.int(20, 100);
          if (entregue > BASE - 1) continue;
          const apr = primeiraDepois(cli, entregue + 3);
          const anual = fim.endsWith("12-31");
          const cfm = mod.conselhoFiscal[0];
          pres.push([id, p, ini, fim, isoDe(entregue), true, true, "Auditoria Exemplo (fictícia)", null, MATRICULA_MIN + 2, momento(entregue, 15), apr && apr.dia < BASE ? apr.id : null,
            apr && apr.dia < BASE ? isoDe(apr.dia) : null, apr && apr.dia < BASE ? r.pesos([["APROVADA", 80], ["APROVADA_COM_RESSALVAS", 20]]) : null, null, apr && apr.dia < BASE ? MATRICULA_MIN + 2 : null,
            anual && cfm && entregue + 10 < BASE ? isoDe(entregue + 10) : null, anual && cfm && entregue + 10 < BASE ? "SEM_CONFUSAO" : null, null, anual && cfm && entregue + 10 < BASE ? cfm.matricula : null]);
        }
      }
      pres.forEach((x) => { if (x[13] === "APROVADA_COM_RESSALVAS") x[14] = "Ressalva: conciliação bancária de dezembro entregue depois (dado fictício)."; });
      await inserir(req, "EntidadePrestacoes", ["EntidadeId", "Periodo", "Inicio", "Fim", "EntregueEm", "RelatorioAtividades", "BalancoAuditado", "AuditoriaOrgao", "Observacao", "RegistradaPor", "RegistradaEm",
        "ApreciacaoSessaoId", "ApreciadaEm", "Resultado", "ApreciacaoObs", "ApreciacaoRegistradaPor", "CFVerificadaEm", "CFResultado", "CFObs", "CFRegistradaPor"], pres);
      np += pres.length;
    }
  });
  feito.push(`entidades vinculadas: ${ents.length} entidades, ${nd} dirigentes, ${np} prestações de contas, ${ni} intervenção`);
  return feito;
}

// ------------------------------------------------------------------ ministério: discipulado, credencial, AFM, seminário, consagração (v8.1 a v8.7) ------------------------------------------------------------------
// Os marcos da caminhada (conversão, curso de discipulado, batismo no Espírito Santo — todo oficial a partir de Diácono tem —, departamento), a credencial
// digital de oficiais e de parte dos membros (algumas na 2ª via), a matrícula da AFM de cada oficial no nível do cargo, o corpo docente (Reitor homologado
// pela CLI e docentes), as disciplinas e turmas do seminário (encerradas, com notas, e abertas), o exame bienal com resultados e as consagrações em
// andamento (protocoladas, no Conselho, com parecer do CEI, homologadas) e algumas reprovadas pelo CEI. A reciclagem anual NÃO entra: uma edição do ano
// passado deixaria pendentes também os oficiais reais da homologação.
const ALFABETO_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROTULO = { MEMBRO: "Membro", AUXILIAR: "Auxiliar", MISSIONARIO: "Missionário(a)", DIACONO: "Diácono", PRESBITERO: "Presbítero", EVANGELISTA: "Evangelista", PASTOR: "Pastor" };
const ASSUNTO = { AUXILIAR: "Consagração a Auxiliar", MISSIONARIO: "Consagração a Missionário(a)", DIACONO: "Separação ao Diaconato", PRESBITERO: "Consagração a Presbítero" };
const NIVEL_AFM = { AUXILIAR: "BASICO", MISSIONARIO: "MEDIO", DIACONO: "MEDIO", PRESBITERO: "AVANCADO", EVANGELISTA: "AVANCADO", PASTOR: "AVANCADO" };
async function etapaMinisterio(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  // A matrícula AUTOMATICA que a rotina do app cria (afmDb.garantirMatriculas) nasce sem o nível de escolaridade: na massa, ele segue o cargo. Roda sempre e só
  // onde está vazio (na homologação as matrículas dos oficiais fictícios já existiam quando a etapa rodou pela 1ª vez: "0 matrículas").
  const acerto = await req0().query(`UPDATE ma SET NivelEscolaridade = CASE m.CargoMinisterial WHEN 'AUXILIAR' THEN 'BASICO' WHEN 'MISSIONARIO' THEN 'MEDIO' WHEN 'DIACONO' THEN 'MEDIO' ELSE 'AVANCADO' END
    FROM dbo.Matriculas_AFM ma JOIN dbo.MembroReferencia m ON m.MembroId = ma.MembroId
    WHERE ma.MembroId ${M_PESSOA} AND ma.NivelEscolaridade IS NULL AND m.CargoMinisterial IN ('AUXILIAR', 'MISSIONARIO', 'DIACONO', 'PRESBITERO', 'EVANGELISTA', 'PASTOR')`);
  const acertadas = acerto.rowsAffected.reduce((s, x) => s + x, 0);
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.MarcosMembro WHERE MembroId ${M_PESSOA}`)).length) return acertadas ? [`ministério: nível de escolaridade preenchido em ${acertadas} matrículas da AFM`] : [];
  const cli = await reunioesFicticias(req0, "CLI");
  const cursos = new Map((await ler(req0, "SELECT CursoId, Nivel FROM dbo.AFMCursos")).map((x) => [x.Nivel, x.CursoId]));
  const usados = new Set((await ler(req0, "SELECT Codigo AS c FROM dbo.CredenciaisEclesiasticas UNION SELECT CodigoVerificacao FROM dbo.CertificadosEmitidos WHERE CodigoVerificacao IS NOT NULL")).map((x) => x.c));
  const r = criarRng("ministerio");
  const codigo = () => { for (;;) { let s = ""; for (let i = 0; i < 16; i++) s += ALFABETO_CODIGO[r.int(0, ALFABETO_CODIGO.length - 1)]; if (!usados.has(s)) { usados.add(s); return s; } } };
  const dirDe = (c) => mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
  const vivos = mod.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.batismo);
  const oficiais = vivos.filter((p) => p.cargo && p.cargo !== "MEMBRO" && p.carreira);
  const desdeCargo = (p, cargo) => { const h = (p.carreira || []).find((x) => x.cargo === cargo); return h ? h.desde : null; };
  const tot = {};
  await emTransacao(pool, async (req) => {
    // 1) marcos da caminhada
    const marcos = [];
    for (const p of vivos) {
      const quem = dirDe(p.cong) ? dirDe(p.cong).matricula : MATRICULA_MIN + 2;
      const conv = p.batismo - r.int(60, 400);
      marcos.push([p.matricula, "CONVERSAO", "Aceitou a Cristo num culto de domingo (dado fictício).", isoDe(Math.max(p.nasc + 3650, conv)), r.chance(0.4), quem, momento(Math.min(BASE - 1, p.batismo + 1), 12)]);
      if (r.chance(0.8)) marcos.push([p.matricula, "CURSO_DISCIPULADO", "Concluiu o curso de discipulado da congregação (dado fictício).", isoDe(p.batismo - r.int(10, 50)), false, quem, momento(Math.min(BASE - 1, p.batismo + 1), 13)]);
      const diac = desdeCargo(p, "DIACONO");
      const temEspirito = diac || (r.chance(0.35) && p.batismo + 400 < BASE);
      if (temEspirito) {
        const ate = diac ? diac - 30 : BASE - 200;
        const dia = Math.min(ate, p.batismo + r.int(30, 900));
        if (dia > p.batismo) marcos.push([p.matricula, "BATISMO_ESPIRITO_SANTO", "Batizado no Espírito Santo (dado fictício).", isoDe(dia), false, MATRICULA_MIN + 2, momento(Math.min(BASE - 1, dia + 5), 14)]);
      }
      if (r.chance(0.3)) marcos.push([p.matricula, "PARTICIPACAO_DEPARTAMENTO", "Participa do departamento da sua faixa (dado fictício).", isoDe(Math.min(BASE - 200, p.batismo + r.int(60, 700))), true, quem, momento(BASE - 190, 15)]);
    }
    tot.marcos = await inserir(req, "MarcosMembro", ["MembroId", "Tipo", "Descricao", "DataMarco", "DataAproximada", "CriadoPor", "CriadoEm"], marcos, 1000);
    // 2) credencial digital: oficiais e 40% dos membros adultos; algumas na 2ª via
    const cred = [];
    for (const p of vivos.filter((x) => x.idade >= 18 && (x.cargo !== "MEMBRO" || r.chance(0.4)))) {
      const emitida = BASE - r.int(20, 700);
      if (r.chance(0.06)) {
        const v2 = Math.min(BASE - 2, emitida + r.int(30, 300));
        cred.push([p.matricula, 1, codigo(), "SUBSTITUIDA", momento(emitida, 14), MATRICULA_MIN + 2, momento(v2, 14), MATRICULA_MIN + 2, "Perda do celular; nova via emitida (dado fictício).", null, null, null]);
        cred.push([p.matricula, 2, codigo(), "VALIDA", momento(v2, 14, 1), MATRICULA_MIN + 2, null, null, null, null, null, null]);
      } else {
        const pede = r.chance(0.2), imprime = pede && r.chance(0.5);
        cred.push([p.matricula, 1, codigo(), "VALIDA", momento(emitida, 14), MATRICULA_MIN + 2, null, null, null, pede ? momento(emitida + 5, 10) : null, imprime ? momento(emitida + 12, 11) : null, imprime ? MATRICULA_MIN + 2 : null]);
      }
    }
    tot.credenciais = await inserir(req, "CredenciaisEclesiasticas", ["MembroId", "Via", "Codigo", "Situacao", "EmitidaEm", "EmitidaPor", "EncerradaEm", "EncerradaPor", "MotivoEncerramento",
      "ImpressaoSolicitadaEm", "ImpressaEm", "ImpressaPor"], cred, 1000);
    // 3) matrícula da AFM de cada oficial (só quem ainda não tem: a rotina do app também cria a AUTOMATICA)
    const temMat = new Set((await ler(req, `SELECT DISTINCT MembroId FROM dbo.Matriculas_AFM WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
    const mats = oficiais.filter((p) => !temMat.has(p.matricula)).map((p) => [p.matricula, ROTULO[p.cargo], "ATIVA", false, NIVEL_AFM[p.cargo], "AUTOMATICA", isoDe(p.carreira[0].desde),
      ["EVANGELISTA", "PASTOR"].includes(p.cargo), MATRICULA_MIN + 2, momento(p.carreira[0].desde, 12)]);
    tot.matriculas = await inserir(req, "Matriculas_AFM", ["MembroId", "NivelAtual", "StatusMatricula", "CertificadoHabilitacao", "NivelEscolaridade", "Origem", "DataMatricula", "NivelConcluido", "CriadoPor", "CriadoEm"], mats, 1000);
    // 4) corpo docente: o Reitor do ano (mandato até 31/12, homologado pela CLI de janeiro) e quatro docentes
    const pastores = oficiais.filter((p) => ["PASTOR", "EVANGELISTA", "PRESBITERO"].includes(p.cargo) && p.idade >= 35 && !p.lider);
    const reitor = pastores.find((p) => p.cargo === "PASTOR") || pastores[0];
    const docentes = pastores.filter((p) => p !== reitor).slice(0, 4);
    const cliJan = primeiraDepois(cli, diaDe(`${ANO_BASE}-01-01`));
    const corpo = [];
    if (reitor && cliJan) corpo.push([reitor.matricula, "REITOR", "Mestre em Teologia (fictício)", `${ANO_BASE}-01-05`, `${ANO_BASE}-12-31`, isoDe(cliJan.dia), `Ata da CLI de ${isoDe(cliJan.dia).split("-").reverse().join("/")} (fictícia)`, MATRICULA_MIN + 1]);
    for (const d of docentes) corpo.push([d.matricula, "DOCENTE", "Bacharel em Teologia (fictício)", `${ANO_BASE - 2}-02-01`, null, null, null, MATRICULA_MIN + 1]);
    tot.docentes = await inserir(req, "AFMCorpoDocente", ["MembroId", "Papel", "Titulacao", "DataInicio", "MandatoAte", "HomologadoCLIEm", "HomologacaoAto", "CriadoPor"], corpo);
    // 5) seminário: disciplinas de cada nível, turmas encerradas (com notas) e abertas, alunos com a matrícula do curso do seu nível
    const DISC = { BASICO: [["Introdução à Bíblia", "TEOLOGIA", 20], ["Vida de oração", "LITURGIA", 12], ["Ética cristã", "TEOLOGIA", 16], ["Mordomia e finanças", "ADMINISTRACAO", 12]],
      MEDIO: [["Doutrinas bíblicas", "TEOLOGIA", 24], ["Liderança servidora", "LIDERANCA", 16], ["Integridade e conformidade", "COMPLIANCE", 12], ["Homilética", "LITURGIA", 20]],
      AVANCADO: [["Teologia sistemática", "TEOLOGIA", 32], ["Gestão eclesiástica", "ADMINISTRACAO", 20], ["Aconselhamento pastoral", "LIDERANCA", 24], ["História da Igreja", "TEOLOGIA", 24]] };
    const discs = [];
    for (const [nivel, lista] of Object.entries(DISC)) if (cursos.has(nivel)) for (const [nome, area, ch] of lista) discs.push([cursos.get(nivel), `${nome}${SUF_F}`, area, ch, true, true, "Disciplina da massa fictícia.", MATRICULA_MIN + 2]);
    tot.disciplinas = await inserir(req, "AFMDisciplinas", ["CursoId", "Nome", "Area", "CargaHoraria", "Obrigatoria", "Ativa", "Ementa", "CriadaPor"], discs);
    const discId = (await ler(req, `SELECT d.DisciplinaId, d.CargaHoraria, c.Nivel FROM dbo.AFMDisciplinas d JOIN dbo.AFMCursos c ON c.CursoId = d.CursoId WHERE d.Nome LIKE ${LIKE_F} ORDER BY d.DisciplinaId`));
    const alunosPorNivel = { BASICO: [], MEDIO: [], AVANCADO: [] };
    for (const p of oficiais.filter((x) => x !== reitor && !docentes.includes(x))) if (r.chance(0.6) && alunosPorNivel[NIVEL_AFM[p.cargo]]) alunosPorNivel[NIVEL_AFM[p.cargo]].push(p);
    const cmat = Object.entries(alunosPorNivel).flatMap(([nivel, ps]) => ps.map((p) => [cursos.get(nivel), p.matricula, "CURSANDO", `${ANO_BASE - 1}-02-01`, MATRICULA_MIN + 2]));
    tot.cursoMatriculas = await inserir(req, "AFMCursoMatriculas", ["CursoId", "MembroId", "Situacao", "DataInicio", "CriadaPor"], cmat, 1000);
    const turmas = [];
    discId.forEach((d, k) => {
      const doc = docentes.length ? docentes[k % docentes.length] : reitor;
      if (!doc) return;
      const ini1 = diaDe(`${ANO_BASE - 1}-03-01`) + (k % 4) * 60, ini2 = diaDe(`${ANO_BASE}-08-01`) + (k % 3) * 14;
      turmas.push({ d, doc, ini: ini1, fim: ini1 + 40, enc: true }, { d, doc, ini: ini2, fim: Math.max(ini2 + 40, BASE + 20), enc: false });
    });
    await inserir(req, "AFMTurmas", ["DisciplinaId", "DocenteMembroId", "DataInicio", "DataFim", "Local", "CargaHoraria", "NotaMinima", "FrequenciaMinimaPct", "Situacao", "EncerradaEm", "EncerradaPor", "PrimeiroEncerramentoEm", "CriadaPor", "CriadaEm"],
      turmas.map((t) => [t.d.DisciplinaId, t.doc.matricula, isoDe(t.ini), isoDe(t.fim), `Templo da Sede${SUF_M}`, t.d.CargaHoraria, cru("7.0"), 75, t.enc ? "ENCERRADA" : "ABERTA",
        t.enc ? momento(t.fim + 5, 18) : null, t.enc ? t.doc.matricula : null, t.enc ? momento(t.fim + 5, 18) : null, MATRICULA_MIN + 2, momento(t.ini - 20, 12)]));
    const turmaId = new Map((await ler(req, `SELECT TurmaId, DisciplinaId, CONVERT(char(10), DataInicio, 23) AS d FROM dbo.AFMTurmas WHERE DisciplinaId IN (SELECT DisciplinaId FROM dbo.AFMDisciplinas WHERE Nome LIKE ${LIKE_F})`)).map((x) => [`${x.DisciplinaId}:${x.d}`, x.TurmaId]));
    const alunos = [];
    for (const t of turmas) {
      for (const p of alunosPorNivel[t.d.Nivel] || []) {
        if (!r.chance(0.5)) continue;
        if (!t.enc) { alunos.push([turmaId.get(`${t.d.DisciplinaId}:${isoDe(t.ini)}`), p.matricula, "INSCRITO", null, null, null, null, null, MATRICULA_MIN + 2, momento(t.ini - 5, 12)]); continue; }
        const horas = Math.round(t.d.CargaHoraria * (0.6 + r.real() * 0.4) * 10) / 10, nota = Math.round((5 + r.real() * 5) * 10) / 10;
        const res = horas < t.d.CargaHoraria * 0.75 ? "REPROVADO_FREQ" : nota < 7 ? "REPROVADO_NOTA" : "APROVADO";
        alunos.push([turmaId.get(`${t.d.DisciplinaId}:${isoDe(t.ini)}`), p.matricula, "INSCRITO", cru(nota.toFixed(1)), cru(horas.toFixed(1)), res, t.doc.matricula, momento(t.fim + 3, 17), MATRICULA_MIN + 2, momento(t.ini - 5, 12)]);
      }
    }
    tot.alunosSeminario = await inserir(req, "AFMTurmaAlunos", ["TurmaId", "MembroId", "Situacao", "Nota", "HorasPresentes", "Resultado", "LancadoPor", "LancadoEm", "InscritoPor", "InscritoEm"], alunos, 1000);
    // 6) exame bienal (a maioria aprovada; alguns em observação, ausentes justificados)
    await inserir(req, "AFMExames", ["Tipo", "DataExame", "Observacao", "CriadoPor"], [["BIENAL", `${ANO_BASE - 1}-09-13`, `Exame bienal ${ANO_BASE - 1}${SUF_M}`, MATRICULA_MIN + 2]]);
    const exameId = (await ler(req, `SELECT ExameId FROM dbo.AFMExames WHERE Observacao = N'Exame bienal ${ANO_BASE - 1}${SUF_M}'`))[0].ExameId;
    const exr = oficiais.filter((p) => p.carreira[0].desde < diaDe(`${ANO_BASE - 1}-09-13`)).map((p) => {
      const res = r.pesos([["APROVADO", 90], ["REPROVADO", 4], ["AUSENTE_JUSTIFICADO", 6]]);
      return [exameId, p.matricula, res, res === "AUSENTE_JUSTIFICADO" ? "Internação comprovada (dado fictício)." : null, MATRICULA_MIN + 2, momento(diaDe(`${ANO_BASE - 1}-09-20`), 12)];
    });
    tot.examesResultados = await inserir(req, "AFMExameResultados", ["ExameId", "MembroId", "Resultado", "Justificativa", "RegistradoPor", "RegistradoEm"], exr, 1000);
    // 7) consagrações: o próximo degrau de quem já cumpre o interstício; uma por pessoa em andamento
    const prox = { MEMBRO: "AUXILIAR", AUXILIAR: "MISSIONARIO", MISSIONARIO: "DIACONO", DIACONO: "PRESBITERO" };
    const anos = { AUXILIAR: 1, MISSIONARIO: 1, DIACONO: 2, PRESBITERO: 2 };
    const cands = vivos.filter((p) => !p.lider && !p.assento && !p.evasao && prox[p.cargo || "MEMBRO"] && (p.sexo === "M" || ["AUXILIAR", "MISSIONARIO"].includes(prox[p.cargo || "MEMBRO"])) && p.idade >= 18
      && ((p.cargo || "MEMBRO") === "MEMBRO" ? p.admissao + 400 < BASE - 200 : desdeCargo(p, p.cargo) + anos[prox[p.cargo]] * 366 < BASE - 200));
    const cons = [], escolhidos = new Set();
    const plano = [["PROTOCOLADO", 6], ["EM_ANALISE_CONSELHO", 6], ["AGUARDANDO_PLENARIO", 5], ["HOMOLOGADO", 5], ["REPROVADO", 3]];
    for (const [st, q] of plano) {
      for (let k = 0; k < q && cands.length; k++) {
        const p = r.pick(cands);
        if (escolhidos.has(p)) continue;
        escolhidos.add(p);
        const alvo = prox[p.cargo || "MEMBRO"];
        const dir = dirDe(p.cong);
        const prot = BASE - r.int(30, 180);
        const sab = prot + r.int(10, 20), hom = sab + r.int(5, 15);
        const cliHom = alvo === "PRESBITERO" ? primeiraDepois(cli, sab + 1) : null;
        const homologado = st === "HOMOLOGADO" && (alvo !== "PRESBITERO" || (cliHom && cliHom.dia < BASE));
        cons.push({ p, alvo, st: st === "HOMOLOGADO" && !homologado ? "AGUARDANDO_PLENARIO" : st, prot, sab, hom: cliHom ? cliHom.dia : hom, cliHom, dir });
      }
    }
    for (const c of cons) {
      c.retrato = JSON.stringify({ em: isoDe(c.prot), alvo: c.alvo, modalidade: "INDICACAO", itens: [["degrau", "ATENDE"], ["comunhao", "ATENDE"], ["disciplina", "ATENDE"], ["dizimo", "ATENDE"], ["intersticio", "ATENDE"], ["sexo", "ATENDE"], ["matricula", "ATENDE"], ["escolaridade", "ATENDE"]] });
    }
    await inserir(req, "Consagracoes", ["MembroId", "CargoAtual", "Assunto", "ProponenteMembroId", "Status", "DataProtocolo", "DataConclusao", "CargoAlvo", "Modalidade", "RequisitosRetrato", "MotivoEncerramento",
      "HomologadoEm", "HomologadoPor", "HomologacaoSessaoId", "HomologacaoAto"],
    cons.map((c) => [c.p.matricula, ROTULO[c.p.cargo || "MEMBRO"], ASSUNTO[c.alvo], c.dir && c.dir !== c.p ? c.dir.matricula : MATRICULA_MIN + 2, c.st, isoDe(c.prot), c.st === "REPROVADO" ? isoDe(c.sab) : null,
      c.alvo, "INDICACAO", c.retrato, c.st === "REPROVADO" ? "INAPTO_CEI" : null, c.st === "HOMOLOGADO" ? isoDe(c.hom) : null, c.st === "HOMOLOGADO" ? (c.cliHom ? MATRICULA_MIN + 2 : MATRICULA_MIN + 1) : null,
      c.st === "HOMOLOGADO" && c.cliHom ? c.cliHom.id : null, c.st === "HOMOLOGADO" && !c.cliHom ? `Ato da Presidência nº ${r.int(10, 99)}/${isoDe(c.hom).slice(0, 4)} (fictício)` : null]));
    tot.consagracoes = cons.length;
    const consId = new Map((await ler(req, `SELECT ConsagracaoId, MembroId FROM dbo.Consagracoes WHERE MembroId ${M_PESSOA}`)).map((x) => [x.MembroId, x.ConsagracaoId]));
    const pareceres = cons.filter((c) => ["AGUARDANDO_PLENARIO", "HOMOLOGADO", "REPROVADO"].includes(c.st)).map((c) => {
      const apto = c.st !== "REPROVADO", alto = c.alvo === "PRESBITERO";
      return [consId.get(c.p.matricula), apto ? "APTO" : "INAPTO", isoDe(c.sab), apto ? "Sabatina sem ressalvas (fundamentação fictícia)." : "Pendências na vida pregressa a esclarecer (fundamentação fictícia).",
        apto && alto ? true : null, apto && alto ? true : null, apto && alto ? true : null, false, MATRICULA_MIN + 3, momento(c.sab, 16)];
    });
    tot.pareceresCEI = await inserir(req, "PareceresCEIConsagracao", ["ConsagracaoId", "Resultado", "SabatinaEm", "Fundamentacao", "SabatinaVidaPregressa", "SabatinaFinanceira", "SabatinaDoutrina", "EscrutinioConjugal", "EmitidoPor", "EmitidoEm"], pareceres);
  });
  return [`ministério: ${Object.entries(tot).map(([k, v]) => `${v} ${k}`).join(", ")}`];
}

// ------------------------------------------------------------------ segurança da congregação, AVCB/seguro e setores técnicos (v7.15, v4.x, v7.6) ------------------------------------------------------------------
// PERMANENTE (gatilhos): planos, simulados, vistorias e itens, equipe de segurança, vínculos e adesões dos setores técnicos não se apagam.
const ITENS_VISTORIA = ["EXTINTORES", "SAIDAS", "ILUMINACAO_EMERGENCIA", "QUADRO_ELETRICO", "ACESSIBILIDADE", "SINALIZACAO", "ALARME_INCENDIO", "KIT_PRIMEIROS_SOCORROS", "GAS", "ESTRUTURA"];
async function etapaSeguranca(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const com = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.SegurancaPlanos WHERE CongregacaoId IN (${Q_CONG})`)).map((x) => x.CongregacaoId));
  const tot = { cong: 0, planos: 0, simulados: 0, vistorias: 0, itens: 0, equipe: 0, imoveis: 0 };
  // o templo como imóvel (sai no --apagar; os planos e vistorias ficam): refeito à parte quando falta, mesmo onde a segurança já existe
  const comImovel = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.BensPatrimoniais WHERE CongregacaoId IN (${Q_CONG}) AND Descricao LIKE N'Templo da congregação %'`)).map((x) => x.CongregacaoId));
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comImovel.has(cid)) continue;
    const r = criarRng(`imovel:${c.i}`);
    await emTransacao(pool, async (req) => {
      await inserir(req, "BensPatrimoniais", ["CongregacaoId", "Tipo", "Descricao", "ValorAquisicao", "DataAquisicao", "VidaUtilMeses", "EhTemploSede", "Status", "RegistradoPor", "CriadoEm"],
        [[cid, "IMOVEL", `Templo da congregação ${c.nome}`, reais(r.int(80, 900) * 100000), `${c.fundacao}-06-01`, 600, !!c.sede, "ATIVO", MATRICULA_MIN + 3, momento(BASE - 700, 12)]]);
      const bem = (await ler(req, `SELECT TOP 1 BemId FROM dbo.BensPatrimoniais WHERE CongregacaoId = ${cid} AND Descricao = ${lit(`Templo da congregação ${c.nome}`)} ORDER BY BemId DESC`))[0].BemId;
      const avcb = r.pesos([[BASE + r.int(90, 700), 75], [BASE + r.int(5, 55), 12], [BASE - r.int(5, 200), 13]]);
      await inserir(req, "ImoveisSituacaoFiscal", ["BemId", "RegistradoPor", "AvcbNumero", "AvcbVigenciaFim", "AvcbDocumentoUrl"], [[bem, MATRICULA_MIN + 3, `AVCB-FICT-${c.k}`, isoDe(avcb), `homolog-ficticio-avcb-${c.k}.pdf`]]);
      if (c.sede || r.chance(0.4)) await inserir(req, "ApolicesSeguro", ["Tipo", "Seguradora", "NumeroApolice", "DataInicio", "DataFim", "Coberturas", "BemId", "Status", "RegistradoPor"],
        [[c.sede ? "TEMPLO_SEDE" : "OUTROS", `Seguradora Exemplo${SUF_F}`, `AP-FICT-${c.k}`, isoDe(BASE - r.int(30, 300)), isoDe(BASE + r.int(30, 330)), "Incêndio, danos elétricos e responsabilidade civil (fictício).", bem, "ATIVA", MATRICULA_MIN + 3]]);
      tot.imoveis++;
    });
  }
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (com.has(cid)) continue;
    const r = criarRng(`seguranca:${c.i}`);
    const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
    const quem = dir ? dir.matricula : MATRICULA_MIN + 2;
    const adultos = c.pessoas.filter((p) => p.status === "ATIVO" && p.situacao !== "SEM_COMUNHAO" && p.idade >= 21 && p.idade <= 65 && !p.evasao);
    await emTransacao(pool, async (req) => {
      const v1 = BASE - r.int(500, 700), v2 = BASE - r.int(30, 330);
      const plano = (v, em) => [cid, v, "Saída principal pela porta da frente; saída lateral pelo corredor da cantina (dado fictício).", "Estacionamento em frente ao templo.",
        "Bombeiros 193; SAMU 192 (fictício)", `Dirigente e ${r.pick(["dois diáconos", "a equipe de recepção", "os porteiros"])} (dado fictício)`, quem, momento(em, 14)];
      tot.planos += await inserir(req, "SegurancaPlanos", ["CongregacaoId", "Versao", "RotasEvacuacao", "PontosEncontro", "ContatosLocais", "Responsaveis", "RegistradoPorMembroId", "RevisadoEm"],
        r.chance(0.7) ? [plano(1, v1), plano(2, v2)] : [plano(1, v1)]);
      const sim = [];
      for (let k = r.int(0, 3); k > 0; k--) { const d = BASE - r.int(20, 900); sim.push([cid, isoDe(d), r.pick(["EVACUACAO", "INCENDIO", "PRIMEIROS_SOCORROS"]), r.int(20, 180), r.int(10, 60), "Saída em ordem e rápida.", "Sinalizar melhor a saída lateral.", quem, momento(d, 20)]); }
      tot.simulados += await inserir(req, "SegurancaSimulados", ["CongregacaoId", "Data", "Tipo", "Participantes", "DuracaoMinutos", "CorreuBem", "Melhorar", "RegistradoPorMembroId", "RegistradoEm"], sim);
      // vistorias do último ano (as 10 linhas de itens em cada; alguma pendência, parte resolvida)
      for (let k = r.int(0, 2); k > 0; k--) {
        const d = BASE - r.int(15, 360);
        await inserir(req, "SegurancaVistorias", ["CongregacaoId", "Data", "Observacoes", "RegistradoPorMembroId", "RegistradoEm"], [[cid, isoDe(d), `Vistoria de rotina${SUF_F}`, quem, momento(d, 16, k)]]);
        const vid = (await ler(req, `SELECT TOP 1 VistoriaId FROM dbo.SegurancaVistorias WHERE CongregacaoId = ${cid} AND RegistradoEm = '${momento(d, 16, k)}'`))[0].VistoriaId;
        const itens = ITENS_VISTORIA.map((it) => {
          const res = it === "GAS" && r.chance(0.5) ? "NAO_SE_APLICA" : r.chance(0.15) ? "PENDENTE" : "OK";
          const resolvida = res === "PENDENTE" && d + 40 < BASE && r.chance(0.6);
          return [vid, it, res, res === "PENDENTE" ? "Item precisa de reparo (dado fictício)." : null, resolvida ? momento(d + r.int(5, 35), 15) : null, resolvida ? quem : null, resolvida ? "Reparo feito pela equipe (dado fictício)." : null];
        });
        tot.itens += await inserir(req, "SegurancaVistoriaItens", ["VistoriaId", "Item", "Resultado", "Pendencia", "ResolvidaEm", "ResolvidaPorMembroId", "ComoResolvida"], itens);
        tot.vistorias++;
      }
      const eq = [];
      const usados = new Set();
      for (const f of ["COORDENACAO", "BRIGADA", "PRIMEIROS_SOCORROS", "PORTARIA"]) {
        const p = adultos.length ? r.pick(adultos) : null;
        if (!p || usados.has(p)) continue;
        usados.add(p);
        eq.push([cid, p.matricula, f, isoDe(BASE - r.int(60, 600)), quem, momento(BASE - 30, 12)]);
      }
      tot.equipe += await inserir(req, "SegurancaEquipe", ["CongregacaoId", "MembroId", "Funcao", "Desde", "RegistradoPorMembroId", "RegistradoEm"], eq);
      tot.cong++;
    });
  }
  // setores técnicos: profissionais da massa em setores, com a adesão ao Termo por ficha física (registrada pela Secretaria) e a cláusula do setor
  const feito = [];
  if (!(await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.SetoresTecnicosMembros WHERE MembroId ${M_PESSOA}`)).length) {
    const setores = await ler(req0, "SELECT SetorId, Codigo, ExigeRegistro, PodeInterditar, PodeSolicitarRemocao FROM dbo.SetoresTecnicos WHERE Ativo = 1");
    const r = criarRng("setores");
    const cands = mod.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 25 && p.idade <= 65 && !p.lider && !p.assento && !p.evasao);
    const vinc = [];
    for (const s of setores) for (let k = r.int(0, 3); k > 0; k--) { const p = r.pick(cands); if (!vinc.some((v) => v.p === p && v.s === s)) vinc.push({ p, s, ativo: r.chance(0.8), em: BASE - r.int(20, 500) }); }
    await emTransacao(pool, async (req) => {
      await inserir(req, "SetoresTecnicosMembros", ["SetorId", "MembroId", "Status", "Origem", "Formacao", "ConselhoSigla", "RegistroNumero", "CriadoPorMembroId", "CriadoEm", "AprovadoPorMembroId", "AprovadoEm", "AtivadoEm"],
        vinc.map((v) => [v.s.SetorId, v.p.matricula, v.ativo ? "ATIVO" : "AGUARDANDO_TERMO", "INDICACAO", `Formação em ${v.s.Codigo.toLowerCase().replace(/_/g, " ")} (fictícia)`,
          v.s.ExigeRegistro ? "CONSELHO-PA" : null, v.s.ExigeRegistro ? `FICT${v.p.matricula}` : null, MATRICULA_MIN + 2, momento(v.em, 12), MATRICULA_MIN + 2, momento(v.em, 12, 5), v.ativo ? momento(v.em + 7, 15) : null]));
      const vid = new Map((await ler(req, `SELECT VinculoId, SetorId, MembroId FROM dbo.SetoresTecnicosMembros WHERE MembroId ${M_PESSOA}`)).map((x) => [`${x.SetorId}:${x.MembroId}`, x.VinculoId]));
      const espec = (s) => (s.Codigo === "JURIDICO" ? "LIMITES_JURIDICOS" : s.PodeInterditar ? "INTERDICAO" : s.PodeSolicitarRemocao ? "REMOCAO_POSTAGEM" : "");
      const ades = vinc.filter((v) => v.ativo).map((v) => [vid.get(`${v.s.SetorId}:${v.p.matricula}`), v.p.matricula, v.s.SetorId, "FICHA_FISICA", espec(v.s), isoDe(v.em + 7), `Ficha de adesão nº ${v.p.matricula} (fictícia)`, MATRICULA_MIN + 1, momento(v.em + 7, 15)]);
      await inserir(req, "SetoresTecnicosAdesoes", ["VinculoId", "MembroId", "SetorId", "Forma", "TermoEspecificos", "DataAceite", "Referencia", "RegistradoPorMembroId", "RegistradoEm"], ades);
      feito.push(`setores técnicos: ${vinc.length} vínculos, ${ades.length} adesões`);
    });
  }
  return (tot.cong ? [`segurança de ${tot.cong} congregações: ${tot.planos} planos, ${tot.simulados} simulados, ${tot.vistorias} vistorias (${tot.itens} itens), ${tot.equipe} na equipe`] : [])
    .concat(tot.imoveis ? [`${tot.imoveis} templos como imóvel, com AVCB e parte com seguro`] : []).concat(feito);
}

// ------------------------------------------------------------------ consentimentos e adesões dos MEMBROS (LGPD, comunicação, voluntariado) ------------------------------------------------------------------
// Nunca dos logins de liderança de teste (700001..700299): o primeiro acesso deles continua pedindo os termos, como na produção. LGPD (dados de contato) por
// ficha da Secretaria; comunicação por ficha de papel (o hash do texto aceito vem de shared/comunicacao.js, sem segredo); adesão ao Termo do Voluntário por
// ficha física de quem serve nas escalas. PERMANENTE (gatilho): a adesão do voluntário. O consentimento de comunicação sai com a marca de purga do app.
async function etapaConsentimentos(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.ConsentimentosLGPD WHERE MembroId BETWEEN ${MATRICULA_MIN + 300} AND ${MATRICULA_MAX}`)).length) return [];
  let com = null;
  try { com = require("../shared/comunicacao"); } catch (e) { console.log(`  (aviso: shared/comunicacao não carregou — consentimentos de comunicação pulados: ${e.message.slice(0, 80)})`); }
  const r = criarRng("consentimentos");
  const alvo = mod.pessoas.filter((p) => p.matricula >= MATRICULA_MIN + 300 && p.status === "ATIVO" && p.idade >= 18 && p.situacao !== "CONGREGADO");
  const secr = (p) => { const d = mod.lideres.find((x) => x.lider.papel === "Dirigente de Congregação" && x.lider.escopo.cong === p.cong); return d && d !== p ? d.matricula : MATRICULA_MIN + 2; };
  const lgpd = [], comu = [], ades = [];
  for (const p of alvo) {
    if (r.chance(0.85)) lgpd.push([p.matricula, "DADOS_CONTATO", true, "CONSENTIMENTO", "Registrado pela Secretaria. Ficha de cadastro (fictícia).", secr(p), momento(BASE - r.int(30, 600), 13)]);
    if (com && r.chance(0.4)) {
      const ficha = BASE - r.int(10, 600);
      for (const cat of com.CATEGORIAS_COM_CONSENTIMENTO || []) if (r.chance(0.7)) comu.push([p.matricula, "EMAIL", cat, true, "FICHA_PAPEL", "2026-10-22", com.hashDoTexto(cat), isoDe(ficha), `Ficha ${p.matricula} (fictícia)`, secr(p), momento(ficha + 1, 14)]);
    }
  }
  // adesão ao Termo do Voluntário de quem serve nas escalas (ficha física)
  const naEscala = new Set((await ler(req0, `SELECT DISTINCT em.MembroId FROM dbo.EscalasEquipeMembros em WHERE em.MembroId BETWEEN ${MATRICULA_MIN + 300} AND ${MATRICULA_MAX}`)).map((x) => x.MembroId));
  // a adesão é permanente: depois de um --apagar ela continua lá e não se repete
  const jaAderiu = new Set((await ler(req0, `SELECT DISTINCT MembroId FROM dbo.VoluntariadoAdesoes WHERE MembroId BETWEEN ${MATRICULA_MIN + 300} AND ${MATRICULA_MAX}`)).map((x) => x.MembroId));
  for (const p of alvo.filter((x) => naEscala.has(x.matricula) && !jaAderiu.has(x.matricula))) { const d = BASE - r.int(60, 500); ades.push([p.matricula, "FICHA_FISICA", isoDe(d), `Ficha do voluntário nº ${p.matricula} (fictícia)`, secr(p), momento(d, 15)]); }
  await emTransacao(pool, async (req) => {
    await inserir(req, "ConsentimentosLGPD", ["MembroId", "Tipo", "Concedido", "BaseLegal", "Observacao", "RegistradoPor", "DataRegistro"], lgpd, 1000);
    await inserir(req, "ComunicacaoConsentimentos", ["MembroId", "Canal", "Categoria", "Concedido", "Origem", "TextoVersao", "TextoHash", "DataFicha", "FichaReferencia", "RegistradoPorMembroId", "CriadoEm"], comu, 1000);
    await inserir(req, "VoluntariadoAdesoes", ["MembroId", "Forma", "DataAceite", "Referencia", "RegistradoPorMembroId", "RegistradoEm"], ades, 1000);
  });
  return [`consentimentos dos membros: ${lgpd.length} de LGPD, ${comu.length} de comunicação (ficha de papel), ${ades.length} adesões de voluntário`];
}

// ------------------------------------------------------------------ enquetes e votações (governança) ------------------------------------------------------------------
// Votações das Assembleias Gerais fictícias (encerradas, ligadas à sessão) e consultas aos membros (encerradas e uma aberta), com as respostas dos adultos
// em comunhão. Sem gatilho nem CHECK: tudo sai no --apagar (título com a marca).
async function etapaEnquetes(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  // Migração 173 (quando o banco já a tem): a vinculante sabe o tipo — PROPOSTA, com o papel de cada opção (Sim aprova, Não rejeita, Abstenção é branco e não
  // conta) — e guarda quando foi apurada. As votações da massa que já existiam ganham o instante da apuração (o resultado delas é o mesmo pelas duas regras).
  const temTipo = Number((await ler(req0, "SELECT ISNULL(COL_LENGTH('dbo.Enquetes', 'TipoApuracao'), 0) AS n"))[0].n) > 0;
  let acerto = "";
  if (temTipo) {
    const n = (await req0().query(`UPDATE dbo.Enquetes SET ApuradaEm = DataFechamento WHERE Titulo LIKE ${LIKE_F} AND Vinculante = 1 AND Status = N'ENCERRADA'
      AND ApuradaEm IS NULL AND TipoApuracao IS NOT NULL AND DataFechamento IS NOT NULL`)).rowsAffected.reduce((s, x) => s + x, 0);
    if (n) acerto = `enquetes: instante da apuração gravado em ${n} votações vinculantes da massa (migração 173)`;
  }
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.Enquetes WHERE Titulo LIKE ${LIKE_F}`)).length) return acerto ? [acerto] : [];
  const PAPEL = { "Sim": "APROVA", "Não": "REJEITA", "Abstenção": "BRANCO" };
  const ag = await reunioesFicticias(req0, "ASSEMBLEIA_GERAL");
  const orgAg = (await ler(req0, "SELECT OrgaoId FROM dbo.Orgaos WHERE Sigla = N'ASSEMBLEIA_GERAL'"))[0];
  const r = criarRng("enquetes");
  const eleitores = mod.pessoas.filter((p) => p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 18);
  const lista = [];
  ag.forEach((s, k) => {
    lista.push({ titulo: `Aprovação das contas do exercício ${isoDe(s.dia).slice(0, 4) - 1}`, perg: "Aprova as contas apresentadas?", ops: ["Sim", "Não", "Abstenção"], vis: "SECRETA", quorum: "MAIORIA_SIMPLES",
      orgao: orgAg && orgAg.OrgaoId, sessao: s.id, abre: s.dia, fecha: s.dia, part: 0.35, pesos: [80, 12, 8] });
    if (k === ag.length - 1) lista.push({ titulo: `Reforma do templo da Sede`, perg: "Aprova a reforma com recursos do fundo de obras?", ops: ["Sim", "Não"], vis: "SECRETA", quorum: "DOIS_TERCOS",
      orgao: orgAg && orgAg.OrgaoId, sessao: s.id, abre: s.dia, fecha: s.dia, part: 0.3, pesos: [74, 26] });
  });
  lista.push({ titulo: "Melhor horário para o culto de doutrina", perg: "Qual horário você prefere?", ops: ["Quarta 19h30", "Quinta 19h30", "Sexta 19h30"], vis: "PUBLICA", quorum: "MAIORIA_SIMPLES",
    abre: BASE - 120, fecha: BASE - 90, part: 0.25, pesos: [55, 25, 20] });
  lista.push({ titulo: "Tema do próximo congresso de famílias", perg: "Qual tema você prefere?", ops: ["Família e oração", "Família e trabalho", "Família e missões"], vis: "PUBLICA", quorum: "MAIORIA_SIMPLES",
    abre: BASE - 6, fecha: null, prevista: BASE + 20, part: 0.12, pesos: [40, 30, 30] });
  let nr = 0;
  await emTransacao(pool, async (req) => {
    for (const e of lista) {
      const aberta = e.fecha === null;
      await inserir(req, "Enquetes", ["Titulo", "Descricao", "Visibilidade", "PublicoTipo", "Vinculante", "QuorumTipo", "OrgaoId", "SessaoId", "Status", "ResultadoAprovado", "CriadoPor", "DataAbertura", "DataFechamento", "DataFechamentoPrevista"],
        [[`${e.titulo}${SUF_F}`, "Votação da massa fictícia da homologação.", e.vis, "TODOS_ATIVOS", !!e.sessao, e.quorum, e.orgao || null, e.sessao || null, aberta ? "ABERTA" : "ENCERRADA",
          aberta ? null : e.pesos[0] > 50, MATRICULA_MIN + 2, momento(e.abre, 12), aberta ? null : momento(e.fecha, 22), e.prevista ? momento(e.prevista, 23) : null]]);
      const eid = (await ler(req, `SELECT EnqueteId FROM dbo.Enquetes WHERE Titulo = ${lit(`${e.titulo}${SUF_F}`)}`))[0].EnqueteId;
      await inserir(req, "PerguntasEnquete", ["EnqueteId", "Ordem", "Titulo", "Tipo"], [[eid, 1, e.perg, "OPCOES"]]);
      const pid = (await ler(req, `SELECT PerguntaId FROM dbo.PerguntasEnquete WHERE EnqueteId = ${eid}`))[0].PerguntaId;
      if (temTipo && e.sessao) {
        await inserir(req, "OpcoesEnquete", ["PerguntaId", "Texto", "Papel"], e.ops.map((o) => [pid, o, PAPEL[o]]));
        await req().query(`UPDATE dbo.Enquetes SET TipoApuracao = N'PROPOSTA' WHERE EnqueteId = ${eid}`);
      } else await inserir(req, "OpcoesEnquete", ["PerguntaId", "Texto"], e.ops.map((o) => [pid, o]));
      const ops = (await ler(req, `SELECT OpcaoId FROM dbo.OpcoesEnquete WHERE PerguntaId = ${pid} ORDER BY OpcaoId`)).map((x) => x.OpcaoId);
      const resp = eleitores.filter((p) => r.chance(e.part * atividade(p, e.abre))).map((p) => [pid, p.matricula, ops[e.ops.indexOf(r.pesos(e.ops.map((o, i) => [o, e.pesos[i]])))], momento(Math.min(BASE, e.abre + (aberta ? r.int(0, 5) : 0)), 14, r.int(0, 59))]);
      nr += await inserir(req, "RespostasEnquete", ["PerguntaId", "MembroId", "OpcaoId", "DataResposta"], resp, 1000);
      if (!aberta && temTipo && e.sessao) { // a PROPOSTA (migração 173, estatuto.apurarVotacao): o Sim sobre os votos válidos; a abstenção não conta
        const votos = (txt) => resp.filter((x) => x[2] === ops[e.ops.indexOf(txt)]).length;
        const aprova = votos("Sim"), validos = aprova + votos("Não");
        const aprovado = validos > 0 && (e.quorum === "DOIS_TERCOS" ? aprova >= Math.ceil(validos * 2 / 3) : aprova > validos / 2);
        await req().query(`UPDATE dbo.Enquetes SET ResultadoAprovado = ${aprovado ? 1 : 0}, ApuradaEm = '${momento(e.fecha, 22)}' WHERE EnqueteId = ${eid}`);
      } else if (!aberta) { // o resultado como o app apura sem a 173 (estatuto.avaliarAprovacaoEnquete): a opção mais votada sobre o total; só a vinculante tem resultado
        const total = resp.length, mais = Math.max(0, ...ops.map((o) => resp.filter((x) => x[2] === o).length));
        const aprovado = total > 0 && (e.quorum === "DOIS_TERCOS" ? mais >= Math.ceil(total * 2 / 3) : mais > total / 2);
        await req().query(`UPDATE dbo.Enquetes SET ResultadoAprovado = ${e.sessao ? (aprovado ? 1 : 0) : "NULL"} WHERE EnqueteId = ${eid}`);
      }
    }
  });
  return [`enquetes: ${lista.length} votações (Assembleias e consultas; uma aberta), ${nr} respostas`];
}

// ------------------------------------------------------------------ campanhas, doações, contas a receber, orçamento e cessão de templo ------------------------------------------------------------------
// ------------------------------------------------------------------ comunicação (nada é enviado) ------------------------------------------------------------------
// Modelos (aprovados, um arquivado e um rascunho) e envios JÁ TERMINADOS (CONCLUIDO ou CANCELADO), com as entregas em situação final por canal, calculada como o
// app calcula (consentimento, e-mail cadastrado, aparelho). Nunca FILA nem entrega PENDENTE/ENVIANDO: a fila do app (que roda junto de qualquer envio feito na tela)
// não acha nada da massa para mandar. Sem Notificacoes (o sininho de verdade): só o registro da entrega. PERMANENTE (gatilho): o modelo aprovado ou arquivado.
async function etapaComunicacao(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const cm = require("../shared/comunicacao");
  const MODELOS = [
    { chave: "massa-ficticia-eventos", versao: 1, cat: "EVENTOS", titulo: `Congresso de famílias${SUF_M}`, status: "ARQUIVADO", cria: BASE - 320, aprova: BASE - 318, arquiva: BASE - 200 },
    { chave: "massa-ficticia-eventos", versao: 2, cat: "EVENTOS", titulo: `Congresso de famílias — inscrições abertas${SUF_M}`, status: "APROVADO", cria: BASE - 202, aprova: BASE - 200 },
    { chave: "massa-ficticia-devocional", versao: 1, cat: "DEVOCIONAL", titulo: `Palavra da semana${SUF_F}`, status: "APROVADO", cria: BASE - 230, aprova: BASE - 228 },
    { chave: "massa-ficticia-financeiro", versao: 1, cat: "FINANCEIRO", titulo: `Prestação de contas da campanha${SUF_F}`, status: "APROVADO", cria: BASE - 215, aprova: BASE - 214 },
    { chave: "massa-ficticia-convocacao", versao: 1, cat: "CONVOCACAO", titulo: `Convocação da Assembleia Geral${SUF_F}`, status: "APROVADO", cria: BASE - 300, aprova: BASE - 299 },
    { chave: "massa-ficticia-cruzada", versao: 1, cat: "EVENTOS", titulo: `Cruzada evangelística${SUF_F}`, status: "RASCUNHO", cria: BASE - 12 }
  ];
  const modelos = await ler(req0, "SELECT ModeloId, Chave, Versao, Categoria, Status FROM dbo.ComunicacaoModelos WHERE Chave LIKE N'massa-ficticia-%'");
  const doModelo = (x) => modelos.find((y) => y.Chave === x.chave && y.Versao === x.versao);
  const faltam = MODELOS.filter((x) => !doModelo(x));
  if (faltam.length) {
    await emTransacao(pool, async (req) => {
      await inserir(req, "ComunicacaoModelos", ["Chave", "Versao", "Categoria", "Titulo", "Corpo", "Status", "CriadoPorMembroId", "CriadoEm", "AprovadoPorMembroId", "AprovadoEm", "ArquivadoEm"],
        faltam.map((x) => [x.chave, x.versao, x.cat, x.titulo, `Paz do Senhor, {{primeiro_nome}}! Este é um comunicado de teste da {{congregacao}} (texto fictício da homologação; nada foi enviado).`,
          x.status, MATRICULA_MIN + 2, momento(x.cria, 10), x.status === "RASCUNHO" ? null : MATRICULA_MIN + 1, x.status === "RASCUNHO" ? null : momento(x.aprova, 11), x.arquiva ? momento(x.arquiva, 11) : null]));
    });
    modelos.push(...(await ler(req0, `SELECT ModeloId, Chave, Versao, Categoria, Status FROM dbo.ComunicacaoModelos WHERE Chave LIKE N'massa-ficticia-%'`)).filter((y) => !modelos.some((z) => z.ModeloId === y.ModeloId)));
  }
  const idsModelo = modelos.map((x) => x.ModeloId);
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.ComunicacaoEnvios WHERE ModeloId IN (${idsModelo.join(",")})`)).length) return faltam.length ? [`comunicação: ${faltam.length} modelos`] : [];
  const r = criarRng("comunicacao");
  const comEmail = new Set((await ler(req0, `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA} AND Email IS NOT NULL AND LTRIM(RTRIM(Email)) <> ''`)).map((x) => x.MembroId));
  const consent = new Set((await ler(req0, `SELECT MembroId, Categoria FROM dbo.ComunicacaoConsentimentos WHERE MembroId ${M_PESSOA} AND Canal = N'EMAIL' AND Concedido = 1`)).map((x) => `${x.MembroId}:${x.Categoria}`));
  const modeloAtual = (cat) => modelos.find((x) => x.Categoria === cat && x.Status === "APROVADO").ModeloId;
  const dirDe = (c) => (mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c) || { matricula: MATRICULA_MIN + 2 }).matricula;
  const envios = [];
  envios.push({ cat: "CONVOCACAO", congs: null, por: MATRICULA_MIN + 2, dia: BASE - r.int(240, 250), adultos: true });
  for (const c of mod.congs.filter(() => r.chance(0.18))) envios.push({ cat: "EVENTOS", congs: [c], por: dirDe(c), dia: BASE - r.int(5, 190) });
  for (const c of mod.congs.filter(() => r.chance(0.1))) envios.push({ cat: "DEVOCIONAL", congs: [c], por: dirDe(c), dia: BASE - r.int(3, 220) });
  envios.push({ cat: "FINANCEIRO", congs: mod.congs.filter(() => r.chance(0.08)).slice(0, 4), por: MATRICULA_MIN + 3, dia: BASE - r.int(10, 200) });
  envios[envios.length - 2].cancelado = true; // um envio cancelado no meio: o que ainda esperava a vez ficou CANCELADO
  const tot = { envios: 0, entregas: 0 };
  for (const e of envios.filter((x) => !x.congs || x.congs.length)) {
    const obrig = !!(cm.CATEGORIAS[e.cat] || {}).obrigatoria;
    const pessoas = mod.pessoas.filter((p) => p.status === "ATIVO" && p.idade >= (e.adultos ? 18 : 12) && (!e.congs || e.congs.includes(p.cong)));
    if (!pessoas.length) continue;
    const terr = e.congs ? { tipo: "CONGREGACAO", ids: e.congs.map((c) => m.cong.get(c.nome)) } : { tipo: "TODAS" };
    const v = cm.validarCriterios({ territorio: terr });
    const nomes = { territorio: Object.fromEntries((e.congs || []).map((c) => [m.cong.get(c.nome), c.nome])) };
    const ent = [];
    for (const p of pessoas) {
      const at = atividade(p, e.dia);
      const viu = r.chance(0.65 * at), leu = viu && r.chance(0.6);
      ent.push([p.matricula, "SININHO", "ACEITO", obrig && viu ? momento(Math.min(BASE, e.dia + r.int(0, 3)), 20) : null, !obrig && leu ? momento(Math.min(BASE, e.dia + r.int(0, 6)), 21) : null]);
      const email = !obrig && !consent.has(`${p.matricula}:${e.cat}`) ? "SEM_CONSENTIMENTO" : !comEmail.has(p.matricula) ? "SEM_CONTATO" : e.cancelado ? "CANCELADO" : r.chance(0.04) ? "FALHOU" : "ACEITO";
      ent.push([p.matricula, "EMAIL", email, null, null]);
      ent.push([p.matricula, "PUSH", obrig ? "SEM_APARELHO" : "SEM_CONSENTIMENTO", null, null]);
    }
    await emTransacao(pool, async (req) => {
      await inserir(req, "ComunicacaoEnvios", ["ModeloId", "Categoria", "CriteriosJson", "GrupoDescricao", "EnviadoPorMembroId", "CriadoEm", "Total", "Status", "ConcluidoEm", "CanceladoPorMembroId"],
        [[modeloAtual(e.cat), e.cat, JSON.stringify(v.criterios), cm.descreverCriterios(v.criterios, nomes), e.por, momento(e.dia, 9, 30), pessoas.length, e.cancelado ? "CANCELADO" : "CONCLUIDO",
          momento(e.dia, 9, e.cancelado ? 41 : 30 + r.int(5, 25)), e.cancelado ? e.por : null]]);
      const id = (await ler(req, `SELECT TOP 1 EnvioId FROM dbo.ComunicacaoEnvios WHERE EnviadoPorMembroId = ${e.por} AND CriadoEm = '${momento(e.dia, 9, 30)}' ORDER BY EnvioId DESC`))[0].EnvioId;
      tot.entregas += await inserir(req, "ComunicacaoEntregas", ["EnvioId", "MembroId", "Canal", "Situacao", "AtualizadoEm", "CienciaEm", "LidaEm"],
        ent.map(([mid, canal, sit, ci, li]) => [id, mid, canal, sit, momento(e.dia, 9, 45), ci, li]), 1000);
      tot.envios++;
    });
  }
  return [`comunicação (nada enviado): ${faltam.length} modelos, ${tot.envios} envios terminados (um cancelado), ${tot.entregas} entregas em situação final`];
}

// ------------------------------------------------------------------ conquistas (a partir das chamadas da EBD) ------------------------------------------------------------------
// Cada presença/falta de aluno-membro nas chamadas da massa vira o evento EBD_PRESENCA que o app grava (shared/ebdChamada.js: um por lição, chave "licao:N"), e as
// conquistas são reavaliadas na ordem do tempo pelas MESMAS funções puras do motor (shared/conquistas.js: avaliarRegra, pré-requisito em cadeia), com a data do
// domingo. Sem gatilho: sai no --apagar pela matrícula.
async function etapaConquistas(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.ConquistasEventos WHERE MembroId ${M_PESSOA} AND ChaveOrigem LIKE N'licao:%'`)).length) return [];
  const motor = require("../shared/conquistas");
  const regras = (await ler(req0, `SELECT r.RegraId, r.ConquistaId, r.TipoRegra, r.TipoEvento, r.ConfigJson, c.PreRequisitoConquistaId FROM dbo.RegrasConquista r
    JOIN dbo.CatalogoConquistas c ON c.ConquistaId = r.ConquistaId WHERE r.Ativa = 1 AND c.Ativa = 1 AND r.TipoEvento = N'EBD_PRESENCA'`))
    .map((x) => ({ regraId: x.RegraId, conquistaId: x.ConquistaId, tipoRegra: x.TipoRegra, config: JSON.parse(x.ConfigJson || "{}"), pre: x.PreRequisitoConquistaId }));
  const linhas = await ler(req0, `SELECT a.MembroId, c.LicaoId, CONVERT(char(10), l.Data, 23) AS dia, c.Status FROM dbo.EbdChamadas c JOIN dbo.EbdAlunos a ON a.AlunoId = c.AlunoId
    JOIN dbo.EbdLicoes l ON l.LicaoId = c.LicaoId WHERE a.MembroId ${M_PESSOA} AND l.CongregacaoId IN (${Q_CONG}) AND c.Status IN (N'PRESENTE', N'AUSENTE') ORDER BY a.MembroId, l.Data, c.LicaoId`);
  const porMembro = new Map();
  for (const x of linhas) {
    if (!porMembro.has(x.MembroId)) porMembro.set(x.MembroId, new Map());
    porMembro.get(x.MembroId).set(x.LicaoId, x); // uma presença por lição (corrigir substitui), como a chave do app
  }
  const eventos = [], desbl = [];
  for (const [mid, mapa] of porMembro) {
    const hist = [];
    const tem = new Set();
    for (const x of mapa.values()) {
      const payload = { status: x.Status, licaoId: x.LicaoId, contaParaScore: x.Status !== "AUSENTE" };
      eventos.push([mid, "EBD_PRESENCA", JSON.stringify(payload), x.dia, `licao:${x.LicaoId}`]);
      hist.push({ tipoEvento: "EBD_PRESENCA", payload, ocorridoEm: new Date(`${x.dia}T12:00:00`) });
      for (let mudou = true; mudou;) {
        mudou = false;
        for (const rg of regras) {
          if (tem.has(rg.conquistaId) || (rg.pre && !tem.has(rg.pre))) continue;
          if (motor.avaliarRegra(rg, hist, new Date(`${x.dia}T12:00:00`))) { tem.add(rg.conquistaId); desbl.push([rg.conquistaId, mid, rg.regraId, momento(diaDe(x.dia), 12, 30)]); mudou = true; }
        }
      }
    }
  }
  await emTransacao(pool, async (req) => {
    await inserir(req, "ConquistasEventos", ["MembroId", "TipoEvento", "PayloadJson", "OcorridoEm", "ChaveOrigem"], eventos, 1000);
    await inserir(req, "ConquistasDesbloqueadas", ["ConquistaId", "MembroId", "RegraId", "DesbloqueadoEm"], desbl, 1000);
  });
  const porConquista = {};
  for (const d of desbl) porConquista[d[0]] = (porConquista[d[0]] || 0) + 1;
  return [`conquistas: ${eventos.length} presenças/faltas da EBD como evento, ${desbl.length} desbloqueios (${Object.entries(porConquista).map(([k, n]) => `#${k}: ${n}`).join(", ")})`];
}

// ------------------------------------------------------------------ parte 6: menores e check-in, proteção, crise, identidade visual, prebenda, conciliação bancária ------------------------------------------------------------------
const SALAS_INFANTIS = [
  { faixa: "MATERNAL", nome: "Ministério infantil — Sala Maternal (3 a 5 anos)", min: 3, max: 5 },
  { faixa: "INFANTIL", nome: "Ministério infantil — Sala Infantil (6 a 9 anos)", min: 6, max: 9 }
];
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const hm = (dia, minutosNoDia) => momento(dia, Math.floor(minutosNoDia / 60), minutosNoDia % 60);
const dirigenteDe = (mod, c) => mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);

// Ministério com menores e check-in infantil, nas 6 maiores congregações: duas salas (Maternal e Infantil) como equipes "com menores", voluntários com a habilitação
// completa (esteira, Termo de Vistoria com as certidões federal e estadual, política aceita por ficha), um com a habilitação ainda pendente (fora da escala), a
// proporção da sala em cada culto, e 13 domingos de check-in: entrada e saída dos voluntários, cada criança entregue pelo pai ou pela mãe e retirada pelo
// responsável ou por um autorizado da ficha, visitantes, um código errado de vez em quando e uma retirada divergente aprovada. Os responsáveis legais, autorizados,
// a ficha de saúde e o consentimento do crachá entram por ficha física (nunca dos logins de liderança de teste). PERMANENTE (gatilhos): os registros e eventos do
// check-in, os responsáveis, os autorizados, as vistorias e certidões, a política aceita e o consentimento. Cada pedaço é completado só se faltar.
async function etapaMenores(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const mm = require("../shared/ministerioMenores");
  const mc = require("../shared/menoresConsentimento");
  const congs = mod.congs.slice().sort((a, b) => b.pessoas.length - a.pessoas.length || a.k - b.k).slice(0, 6);
  const pais = new Map();
  for (const v of mod.vinculos) if (v.tipo === "PAI_FILHO" && v.a.status === "ATIVO" && v.a.idade >= 18) { if (!pais.has(v.b)) pais.set(v.b, []); pais.get(v.b).push(v.a); }
  const tot = { equipes: 0, voluntarios: 0, habil: 0, alocacoes: 0, salas: 0, registros: 0, eventos: 0, resp: 0, autorizados: 0, saude: 0 };
  for (const c of congs) {
    const cid = m.cong.get(c.nome);
    const dir = dirigenteDe(mod, c);
    const quem = dir ? dir.matricula : MATRICULA_MIN + 2;
    const servs = (await ler(req0, `SELECT MIN(ServicoId) AS ServicoId, CONVERT(char(10), DataHora, 23) AS Dia FROM dbo.EscalasServicos WHERE CongregacaoId = ${cid}
      GROUP BY CONVERT(char(10), DataHora, 23) ORDER BY 2`)).map((x) => ({ id: x.ServicoId, dia: diaDe(x.Dia) }));
    if (!servs.length) continue;
    const passados = servs.filter((s) => s.dia <= BASE).slice(-13), futuros = servs.filter((s) => s.dia > BASE).slice(0, 4);
    const ocupados = new Set((await ler(req0, `SELECT DISTINCT em.MembroId FROM dbo.EscalasEquipeMembros em JOIN dbo.EscalasEquipes e ON e.EquipeId = em.EquipeId
      WHERE e.CongregacaoId = ${cid} AND e.ContatoComMenores = 0`)).map((x) => x.MembroId));
    const rV = criarRng(`menores:vol:${c.i}`);
    const cand = c.pessoas.filter((p) => p.matricula >= MATRICULA_MIN + 300 && p.status === "ATIVO" && p.situacao === "EM_COMUNHAO" && p.idade >= 21 && p.idade <= 65 && !p.evasao
      && !p.lider && !p.assento && p.admissao && p.admissao <= BASE - 400 && !ocupados.has(p.matricula));
    const usados = new Set();
    const salas = [];
    for (const s of SALAS_INFANTIS) {
      const vols = [];
      for (let t = 0; t < 60 && vols.length < 4 && cand.length; t++) { const p = rV.pick(cand); if (!usados.has(p)) { usados.add(p); vols.push(p); } }
      if (vols.length < 3) continue;
      salas.push({ ...s, vols, pendente: rV.chance(0.35) ? vols[vols.length - 1] : null, ini: new Map(vols.map((p) => [p, BASE - rV.int(150, 170)])) });
    }
    const jaHab = new Set((await ler(req0, `SELECT MembroId FROM dbo.VoluntariosHabilitacao WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
    const jaVist = new Set((await ler(req0, `SELECT DISTINCT MembroId FROM dbo.VistoriasAntecedentes WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
    const jaPol = new Set((await ler(req0, `SELECT MembroId FROM dbo.MinisterioMenoresPoliticaAceites WHERE MembroId ${M_PESSOA} AND Versao = ${mm.POLITICA_VERSAO}`)).map((x) => x.MembroId));
    for (const s of salas) {
      const aptos = s.vols.filter((p) => p !== s.pendente);
      const r = criarRng(`menores:sala:${c.i}:${s.faixa}`);
      // o plano da sala (puro: o mesmo a cada rodada)
      const elegiveis = (dia) => c.pessoas.filter((p) => p.status === "ATIVO" && (pais.get(p) || []).length && idadeEm(p.nasc, dia) >= s.min && idadeEm(p.nasc, dia) <= s.max);
      const alocs = [], salasLin = [], presencas = [], regs = [];
      let nVis = 0;
      for (const sv of passados.concat(futuros)) {
        const futuro = sv.dia > BASE;
        const escala = [];
        for (let t = 0; t < 20 && escala.length < (r.chance(0.5) ? 3 : 2); t++) { const p = r.pick(aptos); if (!escala.includes(p)) escala.push(p); }
        for (const p of escala) alocs.push([sv.id, null, p.matricula, futuro ? (r.chance(0.5) ? "ACEITO" : "CONVIDADO") : "CONFIRMADO", 1, momento(Math.min(sv.dia - 10, BASE - 1), 20, 5),
          futuro ? null : momento(sv.dia - 9, 18), futuro ? null : momento(sv.dia - 2, 18, 30)]);
        const criancas = elegiveis(sv.dia);
        salasLin.push([sv.id, null, Math.max(1, Math.round(criancas.length * 0.6)), quem, momento(sv.dia - 3, 19)]);
        if (futuro) continue;
        const op = escala[0];
        for (const p of escala) presencas.push({ sv, p, entrou: 20 * 60 + 30 + r.int(0, 10), saiu: 22 * 60 + 50 + r.int(10, 40) });
        for (const k of criancas) {
          if (!r.chance(0.55)) continue;
          const rk = criarRng(`menores:crianca:${k.matricula}`);
          const autorizado = rk.chance(0.25) ? `${rk.pick(rk.chance(0.5) ? NOMES_F : NOMES_M)} ${k.sobrenomes[0]}${SUF_M}` : null;
          const trouxe = r.pick(pais.get(k));
          const porAutorizado = autorizado && r.chance(0.2);
          const quemRetira = porAutorizado ? null : r.pick(pais.get(k));
          regs.push({ sv, k, idade: idadeEm(k.nasc, sv.dia), trouxe, autorizado, porAutorizado, quemRetira, op, entregue: 20 * 60 + 35 + r.int(0, 25), retirado: 22 * 60 + 50 + r.int(0, 25),
            errou: r.chance(0.04), divergente: !porAutorizado && r.chance(0.01) });
        }
        if (r.chance(0.25)) {
          nVis++;
          regs.push({ sv, visitante: `Visitante ${nVis} (criança fictícia)`, idade: r.int(s.min, s.max), op, entregue: 20 * 60 + 40 + r.int(0, 20), retirado: 22 * 60 + 55 + r.int(0, 20),
            trouxeNome: `${r.pick(NOMES_F)} ${r.pick(SOBRENOMES)}${SUF_F}` });
        }
      }
      await emTransacao(pool, async (req) => {
        let eid = ((await ler(req, `SELECT EquipeId FROM dbo.EscalasEquipes WHERE CongregacaoId = ${cid} AND Nome = ${lit(s.nome)}`))[0] || {}).EquipeId;
        if (!eid) {
          await inserir(req, "EscalasEquipes", ["Nome", "CongregacaoId", "LiderMembroId", "Ativa", "CriadaEm", "ContatoComMenores", "Natureza", "FaixaEtariaMenores"],
            [[s.nome, cid, aptos[0].matricula, true, momento(BASE - 180, 12), true, "OUTRA", s.faixa]]);
          eid = (await ler(req, `SELECT EquipeId FROM dbo.EscalasEquipes WHERE CongregacaoId = ${cid} AND Nome = ${lit(s.nome)}`))[0].EquipeId;
          tot.equipes++;
        }
        const tem = async (t, cond) => (await ler(req, `SELECT TOP 1 1 AS x FROM dbo.${t} WHERE ${cond}`)).length > 0;
        if (!(await tem("EscalasEquipeMembros", `EquipeId = ${eid}`))) tot.voluntarios += await inserir(req, "EscalasEquipeMembros", ["EquipeId", "MembroId", "FrequenciaPreferidaDias", "Ativo", "CriadoEm"],
          s.vols.map((p) => [eid, p.matricula, 14, true, momento(BASE - 150, 12)]));
        // a habilitação de cada voluntário (o pendente parou no treinamento)
        const hab = [], vist = [], docs = [], pol = [];
        for (const p of s.vols) {
          const ini = s.ini.get(p), pend = p === s.pendente;
          if (!jaHab.has(p.matricula)) {
            hab.push([p.matricula, cid, momento(ini, 10), momento(ini + 3, 10), "Duas referências da congregação, ambas favoráveis (dado fictício).", momento(ini + 6, 19), quem,
              "Entrevista sem ressalvas (dado fictício).", momento(ini + 8, 15), pend ? null : momento(ini + 12, 15), pend ? null : momento(ini + 14, 15), pend ? "PENDENTE" : "APTO",
              pend ? null : momento(ini + 15, 9), pend ? null : isoDe(ini + 15 + 730), quem, momento(ini, 10), momento(pend ? ini + 8 : ini + 15, 15), momento(ini + 10, 11)]);
            jaHab.add(p.matricula);
          }
          if (!jaVist.has(p.matricula)) { vist.push({ p, ini }); jaVist.add(p.matricula); }
          if (!pend && !jaPol.has(p.matricula)) {
            pol.push([p.matricula, mm.POLITICA_VERSAO, mm.POLITICA_HASH, "FICHA_FISICA", momento(ini + 14, 15), `Ficha da política nº ${p.matricula} (fictícia)`, quem]);
            jaPol.add(p.matricula);
          }
        }
        tot.habil += await inserir(req, "VoluntariosHabilitacao", ["MembroId", "CongregacaoId", "EtapaFichaInscricaoEm", "EtapaReferenciasEm", "EtapaReferenciasObservacao", "EtapaEntrevistaEm",
          "EtapaEntrevistaEntrevistadorId", "EtapaEntrevistaObservacao", "EtapaAntecedentesEm", "EtapaTreinamentoEm", "EtapaTermoAssinadoEm", "Status", "AptoDesde", "AptoValidoAte",
          "CriadoPorMembroId", "CriadoEm", "AtualizadoEm", "FichaAtualizadaEm"], hab);
        for (const { p, ini } of vist) {
          await inserir(req, "VistoriasAntecedentes", ["MembroId", "Motivo", "Funcao", "ComVulneraveis", "DataVerificacao", "Resultado", "Parecer", "DestinoOriginal", "AssinadaPorMembroId", "AssinadaEm"],
            [[p.matricula, "MUDANCA_FUNCAO", "Voluntário(a) do ministério infantil", true, isoDe(ini + 8), "SEM_RESTRICAO", "Certidões federal e estadual conferidas, sem restrição (dado fictício).",
              "DEVOLVIDO", MATRICULA_MIN + 1, momento(ini + 8, 15)]]);
          const vid = (await ler(req, `SELECT TOP 1 VistoriaId FROM dbo.VistoriasAntecedentes WHERE MembroId = ${p.matricula} ORDER BY VistoriaId DESC`))[0].VistoriaId;
          for (const t of ["ANTECEDENTES_FEDERAL", "ANTECEDENTES_ESTADUAL"]) docs.push([vid, t, sha(`certidao-ficticia:${p.matricula}:${t}`), isoDe(ini + 2)]);
        }
        await inserir(req, "VistoriasDocumentos", ["VistoriaId", "Tipo", "HashSha256", "DataEmissao"], docs);
        await inserir(req, "MinisterioMenoresPoliticaAceites", ["MembroId", "Versao", "TextoHash", "Forma", "AceitoEm", "Referencia", "RegistradoPorMembroId"], pol);
        if (!(await tem("EscalasAlocacoes", `EquipeId = ${eid}`))) tot.alocacoes += await inserir(req, "EscalasAlocacoes", ["ServicoId", "EquipeId", "MembroId", "Status", "OrdemConvite", "ConvidadoEm",
          "RespondidoEm", "ConfirmadoEm"], alocs.map((a) => [a[0], eid, ...a.slice(2)]));
        if (!(await tem("MinisterioMenoresSalas", `EquipeId = ${eid}`))) tot.salas += await inserir(req, "MinisterioMenoresSalas", ["ServicoId", "EquipeId", "CriancasPrevistas", "DefinidoPorMembroId", "DefinidoEm"],
          salasLin.map((x) => [x[0], eid, ...x.slice(2)]));
        if (!(await tem("CheckinInfantilVoluntarios", `EquipeId = ${eid}`))) await inserir(req, "CheckinInfantilVoluntarios", ["ServicoId", "EquipeId", "MembroId", "EntrouEm", "SaiuEm"],
          presencas.map((x) => [x.sv.id, eid, x.p.matricula, hm(x.sv.dia, x.entrou), hm(x.sv.dia, x.saiu)]));
        // os responsáveis legais, autorizados, saúde e consentimento das crianças que aparecem (só o que falta)
        const criancas = [...new Set(regs.filter((x) => x.k).map((x) => x.k))];
        if (criancas.length) {
          const ids = criancas.map((k) => k.matricula).join(",");
          const jaResp = new Set((await ler(req, `SELECT MenorMembroId, ResponsavelMembroId FROM dbo.VoluntariadoResponsaveis WHERE MenorMembroId IN (${ids})`)).map((x) => `${x.MenorMembroId}:${x.ResponsavelMembroId}`));
          const jaAut = new Set((await ler(req, `SELECT DISTINCT MenorMembroId FROM dbo.CheckinInfantilAutorizados WHERE MenorMembroId IN (${ids})`)).map((x) => x.MenorMembroId));
          const jaSau = new Set((await ler(req, `SELECT MenorMembroId FROM dbo.CheckinInfantilSaude WHERE MenorMembroId IN (${ids})`)).map((x) => x.MenorMembroId));
          const jaCon = new Set((await ler(req, `SELECT DISTINCT MenorMembroId FROM dbo.MinisterioMenoresConsentimentos WHERE MenorMembroId IN (${ids}) AND Finalidade = N'SAUDE_CRACHA'`)).map((x) => x.MenorMembroId));
          const resp = [], aut = [], sau = [], con = [];
          const texto = mc.TEXTOS.SAUDE_CRACHA;
          for (const k of criancas) {
            const rk = criarRng(`menores:crianca:${k.matricula}`);
            const autorizado = rk.chance(0.25) ? `${rk.pick(rk.chance(0.5) ? NOMES_F : NOMES_M)} ${k.sobrenomes[0]}${SUF_M}` : null;
            const saude = rk.chance(0.12) ? rk.pick(["Alergia a amendoim (dado fictício).", "Asma leve: tem bombinha na mochila (dado fictício).", "Intolerância à lactose (dado fictício).", "Alergia a picada de inseto (dado fictício)."]) : null;
            const ficha = BASE - 120 - rk.int(0, 60);
            for (const pa of pais.get(k)) if (!jaResp.has(`${k.matricula}:${pa.matricula}`)) resp.push([k.matricula, pa.matricula, pa.sexo === "M" ? "PAI" : "MAE", "Certidão de nascimento conferida pela Secretaria (dado fictício).", quem, momento(ficha, 10)]);
            if (autorizado && !jaAut.has(k.matricula)) aut.push([k.matricula, null, autorizado, "AVO", null, "FICHA_FISICA", `Ficha de autorização nº ${k.matricula} (fictícia)`, quem, momento(ficha, 10, 30)]);
            const responsavel = pais.get(k).find((pa) => pa.matricula >= MATRICULA_MIN + 300);
            if (saude && !jaSau.has(k.matricula)) sau.push([k.matricula, saude, "FICHA_FISICA", `Ficha de saúde nº ${k.matricula} (fictícia)`, quem, momento(ficha, 11)]);
            if (saude && responsavel && responsavel.matricula !== quem && !jaCon.has(k.matricula)) con.push([k.matricula, responsavel.matricula, "SAUDE_CRACHA", true, texto.versao, texto.hash, "FICHA_FISICA",
              momento(ficha, 11, 5), `Ficha de saúde nº ${k.matricula} (fictícia)`, quem]);
            k.saudeFicha = saude;
          }
          tot.resp += await inserir(req, "VoluntariadoResponsaveis", ["MenorMembroId", "ResponsavelMembroId", "Vinculo", "Documento", "RegistradoPorMembroId", "RegistradoEm"], resp);
          tot.autorizados += await inserir(req, "CheckinInfantilAutorizados", ["MenorMembroId", "AutorizadoMembroId", "Nome", "Parentesco", "ValidoAte", "Forma", "Referencia", "RegistradoPorMembroId", "RegistradoEm"], aut);
          tot.saude += await inserir(req, "CheckinInfantilSaude", ["MenorMembroId", "Texto", "Forma", "Referencia", "RegistradoPorMembroId", "AtualizadoEm"], sau);
          await inserir(req, "MinisterioMenoresConsentimentos", ["MenorMembroId", "ResponsavelMembroId", "Finalidade", "Concedido", "TextoVersao", "TextoHash", "Forma", "RegistradoEm", "Referencia", "RegistradoPorMembroId"], con);
        }
        // o check-in em si (permanente): só se a sala ainda não tem nenhum
        if (await tem("CheckinInfantilRegistros", `EquipeId = ${eid}`)) return;
        const parentesco = (p) => (p.sexo === "M" ? "PAI" : "MAE");
        tot.registros += await inserir(req, "CheckinInfantilRegistros", ["ServicoId", "EquipeId", "CongregacaoId", "MenorMembroId", "VisitanteNome", "VisitanteNascimento", "IdadeAnos", "FaixaSala",
          "IdadeForaDaFaixa", "TrouxeMembroId", "TrouxeNome", "TrouxeParentesco", "TrouxeContato", "TrouxeDocumento", "SaudeTexto", "SaudeOrigem", "CodigoHash", "CodigoGeracao", "Tentativas", "Travado",
          "Situacao", "EntregueEm", "EntreguePorMembroId", "RetiradoEm", "RetiradoTipo", "RetiradoMembroId", "RetiradoNome", "RetiradoParentesco", "RetiradoDocumento", "RetiradoPorOperadorId",
          "Divergente", "DivergenciaPedidaEm", "DivergenciaDecididaPorId", "DivergenciaDecididaEm", "DivergenciaMotivo", "DivergenciaPedidoMotivo"],
        regs.map((x) => {
          const vis = !x.k;
          const tipo = vis ? "TROUXE" : x.divergente ? "OUTRO" : x.porAutorizado ? "AUTORIZADO" : "RESPONSAVEL";
          const retNome = vis ? x.trouxeNome : x.divergente ? `${x.k.sobrenomes[0] === "Silva" ? "Ana" : "Maria"} ${x.k.sobrenomes[0]} (tia, fictícia)` : x.porAutorizado ? x.autorizado : null;
          return [x.sv.id, eid, cid, vis ? null : x.k.matricula, vis ? x.visitante : null, vis ? isoDe(x.sv.dia - x.idade * 365 - 100) : null, x.idade, s.faixa, false,
            vis ? null : x.trouxe.matricula, vis ? x.trouxeNome : null, vis ? "MAE" : parentesco(x.trouxe), vis ? "(00) 90000-0000" : null, vis ? "RG" : null,
            !vis && x.k.saudeFicha ? x.k.saudeFicha : null, !vis && x.k.saudeFicha ? "CADASTRO" : null, sha(`codigo-ficticio:${x.sv.id}:${vis ? x.visitante : x.k.matricula}`), 1, x.errou ? 1 : 0, false,
            "RETIRADA", hm(x.sv.dia, x.entregue), x.op.matricula, hm(x.sv.dia, x.retirado), tipo, tipo === "RESPONSAVEL" ? x.quemRetira.matricula : null, retNome,
            tipo === "RESPONSAVEL" ? parentesco(x.quemRetira) : tipo === "AUTORIZADO" ? "AVO" : tipo === "OUTRO" ? "TIO" : "MAE", tipo === "RESPONSAVEL" ? null : "RG", x.op.matricula,
            !!x.divergente, x.divergente ? hm(x.sv.dia, x.retirado - 5) : null, x.divergente ? quem : null, x.divergente ? hm(x.sv.dia, x.retirado - 1) : null,
            x.divergente ? "A mãe avisou por telefone; documento conferido (dado fictício)." : null, x.divergente ? "A tia veio buscar no lugar da mãe (dado fictício)." : null];
        }), 500);
        const regId = new Map((await ler(req, `SELECT RegistroId, ServicoId, MenorMembroId, VisitanteNome FROM dbo.CheckinInfantilRegistros WHERE EquipeId = ${eid}`))
          .map((x) => [`${x.ServicoId}:${x.MenorMembroId || x.VisitanteNome}`, x.RegistroId]));
        const ev = [];
        for (const x of regs) {
          const id = regId.get(`${x.sv.id}:${x.k ? x.k.matricula : x.visitante}`);
          ev.push([id, x.sv.id, eid, "CHECKIN", x.op.matricula, hm(x.sv.dia, x.entregue), null]);
          if (x.errou) ev.push([id, x.sv.id, eid, "CODIGO_ERRADO", x.op.matricula, hm(x.sv.dia, x.retirado - 2), "tentativa=1"]);
          if (x.divergente) {
            ev.push([id, x.sv.id, eid, "RETIRADA_DIVERGENTE_PEDIDA", x.op.matricula, hm(x.sv.dia, x.retirado - 5), null]);
            ev.push([id, x.sv.id, eid, "RETIRADA_DIVERGENTE_APROVADA", quem, hm(x.sv.dia, x.retirado - 1), null]);
          }
          ev.push([id, x.sv.id, eid, "RETIRADA", x.op.matricula, hm(x.sv.dia, x.retirado), null]);
        }
        for (const x of presencas) {
          ev.push([null, x.sv.id, eid, "VOLUNTARIO_ENTROU", x.p.matricula, hm(x.sv.dia, x.entrou), null]);
          ev.push([null, x.sv.id, eid, "VOLUNTARIO_SAIU", x.p.matricula, hm(x.sv.dia, x.saiu), null]);
        }
        for (const sv of passados) {
          const daSala = presencas.filter((x) => x.sv === sv);
          if (daSala.length) ev.push([null, sv.id, eid, "SALA_ENCERRADA", daSala[0].p.matricula, hm(sv.dia, Math.max(...daSala.map((x) => x.saiu)) + 1), `baixadas=0;voluntarios=${daSala.length}`]);
        }
        tot.eventos += await inserir(req, "CheckinInfantilEventos", ["RegistroId", "ServicoId", "EquipeId", "Tipo", "AtorMembroId", "Em", "Detalhe"], ev, 1000);
      });
    }
  }
  return tot.equipes || tot.voluntarios || tot.habil || tot.registros || tot.resp
    ? [`menores e check-in: ${tot.equipes} salas com menores, ${tot.voluntarios} voluntários (${tot.habil} habilitações), ${tot.alocacoes} escalas, ${tot.salas} salas por culto, ` +
      `${tot.registros} check-ins (${tot.eventos} eventos), ${tot.resp} responsáveis, ${tot.autorizados} autorizados, ${tot.saude} fichas de saúde`] : [];
}

// Incidentes de proteção (~30, em vários estados): quase acidentes, quebras de política e alegações (estas sempre comunicadas ao Conselho Tutelar no prazo, com o
// afastamento cautelar de quem foi citado e, quando encerrada sem conteúdo de proteção, a liberação), relatos, adendos, leituras e reclassificações. Ninguém da
// sala infantil é citado em alegação aberta. PERMANENTE (gatilhos): tudo. Protocolo "PRO-FICT-...".
async function etapaProtecao(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.IncidentesProtecao WHERE Protocolo LIKE N'PRO-FICT-%'`)).length) return [];
  const r = criarRng("protecao");
  const salas = await ler(req0, `SELECT EquipeId, CongregacaoId FROM dbo.EscalasEquipes WHERE CongregacaoId IN (${Q_CONG}) AND ContatoComMenores = 1`);
  const naSala = new Set((await ler(req0, `SELECT em.MembroId FROM dbo.EscalasEquipeMembros em JOIN dbo.EscalasEquipes e ON e.EquipeId = em.EquipeId WHERE e.ContatoComMenores = 1`)).map((x) => x.MembroId));
  const congsComSala = mod.congs.filter((c) => salas.some((s) => s.CongregacaoId === m.cong.get(c.nome)));
  const ONDE = ["Sala infantil", "Corredor do templo", "Pátio da congregação", "Entrada do templo", "Banheiro do templo", "Estacionamento"];
  const DESC = {
    QUASE_ACIDENTE: ["Criança saiu da sala sozinha e foi encontrada no corredor (dado fictício).", "Porta da sala ficou destrancada durante o culto (dado fictício).", "Criança quase caiu da escada do pátio (dado fictício)."],
    QUEBRA_POLITICA: ["Voluntário ficou sozinho com as crianças por alguns minutos (dado fictício).", "Adulto sem habilitação entrou na sala para ajudar (dado fictício).", "Foto das crianças publicada sem autorização (dado fictício)."],
    ALEGACAO: ["Relato de conduta inadequada de um adulto com uma criança (alegação fictícia).", "Responsável relatou comportamento estranho de um adulto (alegação fictícia)."]
  };
  const lista = [];
  for (let k = 1; k <= 30; k++) {
    const c = congsComSala.length && r.chance(0.6) ? r.pick(congsComSala) : r.pick(mod.congs);
    const nivel = r.pesos([["QUASE_ACIDENTE", 50], ["QUEBRA_POLITICA", 35], ["ALEGACAO", 15]]);
    const ocorr = BASE - r.int(3, 500), conhecido = Math.min(BASE - 1, ocorr + r.int(0, 2));
    const aberto = conhecido > BASE - 25 || r.chance(0.2);
    const sala = salas.find((s) => s.CongregacaoId === m.cong.get(c.nome));
    const dir = dirigenteDe(mod, c);
    const canal = nivel === "ALEGACAO" && r.chance(0.3);
    const adultos = c.pessoas.filter((p) => p.status === "ATIVO" && p.idade >= 18 && p.matricula >= MATRICULA_MIN + 300 && !naSala.has(p.matricula) && !p.lider);
    const envolvido = nivel !== "QUASE_ACIDENTE" && adultos.length ? r.pick(adultos) : null;
    const resultado = nivel === "ALEGACAO" ? r.pesos([["ENCAMINHADO_AUTORIDADE", 65], ["SEM_CONTEUDO_DE_PROTECAO", 35]]) : nivel === "QUEBRA_POLITICA" ? "MEDIDA_INTERNA" : r.pesos([["MEDIDA_INTERNA", 60], ["SEM_CONTINUIDADE", 40]]);
    lista.push({ k, c, nivel, ocorr, conhecido, aberto, sala, dir, canal, envolvido, resultado, encerra: aberto ? null : Math.min(BASE - 1, conhecido + r.int(5, 60)),
      reclass: nivel === "QUEBRA_POLITICA" && k % 2 === 0, foraDoPrazo: nivel === "ALEGACAO" && r.chance(0.1), desc: r.pick(DESC[nivel]), onde: r.pick(ONDE),
      relatadoPor: nivel === "ALEGACAO" ? r.pick(["RESPONSAVEL", "VOLUNTARIO", "OUTRA_PESSOA", "PROPRIA_CRIANCA"]) : r.chance(0.7) ? "VOLUNTARIO" : null, adendo: nivel === "ALEGACAO" && r.chance(0.5) });
  }
  // ninguém fica com alegação ABERTA e a pessoa citada servindo: o citado já não está em sala nenhuma (filtro acima)
  const tot = { inc: 0, rel: 0, env: 0, dec: 0, com: 0, lei: 0, rec: 0 };
  await emTransacao(pool, async (req) => {
    const proto = (x) => `PRO-FICT-${isoDe(x.conhecido).slice(0, 4)}-${String(x.k).padStart(4, "0")}`;
    const quemEncerra = (x) => (x.nivel === "ALEGACAO" || !x.dir ? MATRICULA_MIN + 1 : x.dir.matricula);
    tot.inc = await inserir(req, "IncidentesProtecao", ["Protocolo", "Nivel", "Origem", "CongregacaoId", "EquipeId", "DataOcorrencia", "Onde", "Descricao", "RelatadoPor", "ContatoCanal", "ConhecidoEm",
      "ExigeComunicacao", "PrazoNotificacaoEm", "RegistradoPorMembroId", "RegistradoEm", "Status", "EncerradoEm", "EncerradoPorMembroId", "EncerramentoResultado", "EncerramentoProvidencia", "EnvolvidoDaLideranca"],
    lista.map((x) => [proto(x), x.nivel, x.canal ? "CANAL_AJUDA" : "MEMBRO", m.cong.get(x.c.nome), x.sala && x.onde === "Sala infantil" ? x.sala.EquipeId : null, isoDe(x.ocorr), x.onde, x.desc,
      x.relatadoPor, x.canal ? "(00) 90000-0000 (contato fictício)" : null, momento(x.conhecido, 13), x.nivel === "ALEGACAO", x.nivel === "ALEGACAO" ? momento(x.conhecido + 1, 13) : null,
      x.canal ? null : x.dir ? x.dir.matricula : MATRICULA_MIN + 2, momento(x.conhecido, 13, 20), x.aberto ? "ABERTO" : "ENCERRADO", x.aberto ? null : momento(x.encerra, 16),
      x.aberto ? null : quemEncerra(x), x.aberto ? null : x.resultado, x.aberto ? null : "Conversa com a família, reforço das regras da sala e registro no Comitê (dado fictício).", false]));
    const idDe = new Map((await ler(req, `SELECT IncidenteId, Protocolo FROM dbo.IncidentesProtecao WHERE Protocolo LIKE N'PRO-FICT-%'`)).map((y) => [y.Protocolo, y.IncidenteId]));
    const rel = [], env = [], com = [], lei = [], rec = [];
    for (const x of lista) {
      const id = idDe.get(proto(x));
      rel.push([id, "RELATO", `${x.desc} Relato registrado como foi contado (texto fictício).`, x.canal ? null : x.dir ? x.dir.matricula : MATRICULA_MIN + 2, momento(x.conhecido, 13, 25)]);
      if (x.adendo) rel.push([id, "ADENDO", "Informação nova trazida pela família na conversa com a Diretoria (texto fictício).", MATRICULA_MIN + 1, momento(Math.min(BASE - 1, x.conhecido + 2), 15)]);
      if (x.envolvido) env.push({ id, x });
      if (x.nivel === "ALEGACAO") com.push([id, "CONSELHO_TUTELAR", r.pick(["TELEFONE", "PRESENCIAL", "OFICIO"]), x.foraDoPrazo ? momento(Math.min(BASE - 1, x.conhecido + 2), 10) : momento(x.conhecido, 17),
        `CT-FICT-${x.k}`, null, "Comunicação feita pela Diretoria (dado fictício).", x.foraDoPrazo, MATRICULA_MIN + 1, momento(x.foraDoPrazo ? Math.min(BASE - 1, x.conhecido + 2) : x.conhecido, 17, 30)]);
      if (x.nivel !== "QUASE_ACIDENTE") for (const leitor of [MATRICULA_MIN + 1, MATRICULA_MIN + 2].slice(0, r.int(1, 2))) lei.push([id, leitor, momento(Math.min(BASE - 1, x.conhecido + r.int(0, 3)), 18, r.int(0, 59))]);
      if (x.reclass) rec.push([id, "QUASE_ACIDENTE", "QUEBRA_POLITICA", "A apuração mostrou que a regra dos dois adultos não foi cumprida (dado fictício).", MATRICULA_MIN + 1, momento(Math.min(BASE - 1, x.conhecido + 2), 11)]);
    }
    tot.rel = await inserir(req, "IncidenteRelatos", ["IncidenteId", "Tipo", "Texto", "RegistradoPorMembroId", "RegistradoEm"], rel);
    tot.env = await inserir(req, "IncidenteEnvolvidos", ["IncidenteId", "MembroId", "Nome", "RegistradoEm"], env.map(({ id, x }) => [id, x.envolvido.matricula, null, momento(x.conhecido, 13, 25)]));
    const envId = new Map((await ler(req, `SELECT e.EnvolvidoId, e.IncidenteId FROM dbo.IncidenteEnvolvidos e JOIN dbo.IncidentesProtecao i ON i.IncidenteId = e.IncidenteId WHERE i.Protocolo LIKE N'PRO-FICT-%'`))
      .map((y) => [y.IncidenteId, y.EnvolvidoId]));
    const dec = [];
    for (const { id, x } of env.filter((e) => e.x.nivel === "ALEGACAO")) {
      dec.push([envId.get(id), "MANTIDO_AFASTADO", "Afastado do contato com crianças por cautela, enquanto se apura (dado fictício).", MATRICULA_MIN + 1, momento(x.conhecido, 14)]);
      if (!x.aberto && x.resultado === "SEM_CONTEUDO_DE_PROTECAO") dec.push([envId.get(id), "LIBERADO", "Apuração encerrada sem conteúdo de proteção (dado fictício).", MATRICULA_MIN + 1, momento(x.encerra, 16, 30)]);
    }
    tot.dec = await inserir(req, "IncidenteDecisoesCautelares", ["EnvolvidoId", "Decisao", "Observacao", "DecididaPorMembroId", "DecididaEm"], dec);
    tot.com = await inserir(req, "IncidenteComunicacoes", ["IncidenteId", "Orgao", "Forma", "ComunicadoEm", "ProtocoloExterno", "ReferenciaArquivo", "Observacao", "ForaDoPrazo", "RegistradoPorMembroId", "RegistradoEm"], com);
    tot.lei = await inserir(req, "IncidenteLeituras", ["IncidenteId", "MembroId", "LidoEm"], lei);
    tot.rec = await inserir(req, "IncidenteReclassificacoes", ["IncidenteId", "NivelAnterior", "NivelNovo", "Motivo", "ReclassificadoPorMembroId", "ReclassificadoEm"], rec);
  });
  const abertos = lista.filter((x) => x.aberto).length;
  return [`proteção: ${tot.inc} incidentes (${abertos} abertos; ${lista.filter((x) => x.nivel === "ALEGACAO").length} alegações comunicadas ao Conselho Tutelar), ${tot.rel} relatos, ${tot.env} envolvidos, ` +
    `${tot.dec} decisões cautelares, ${tot.lei} leituras, ${tot.rec} reclassificações`];
}

// Crise e porta-voz: dois regimes de crise JÁ ENCERRADOS (nunca um ativo: só pode haver um, e ele mudaria o sistema inteiro da homologação), um com o Presidente como
// porta-voz e outro com porta-voz designado, a história de cada um, notas e entrevistas (com uma correção), demandas da imprensa (dentro e fora da crise) com
// respostas. Sem o envio do aviso de crise (nada é enviado). PERMANENTE (gatilhos): tudo. Motivo e pedidos com "(fictícia)".
async function etapaCrise(pool, mod) {
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.CriseRegimes WHERE Motivo LIKE N'%(situação fictícia)%'`)).length) return [];
  const pres = mod.lideres.find((p) => p.lider.papel === "Presidente");
  const pa = mod.lideres.find((p) => p.lider.papel === "Pastor de Área");
  const contatoPres = "imprensa.presidencia@example.org";
  const CRISES = [
    { motivo: "Boato nas redes sociais sobre as contas da igreja (situação fictícia).", abre: BASE - 400, fecha: BASE - 386, designado: null,
      resumo: "Prestação de contas publicada e boato desmentido; nenhuma nova menção em 7 dias (dado fictício)." },
    { motivo: "Acidente com ônibus da caravana da juventude, sem feridos graves (situação fictícia).", abre: BASE - 150, fecha: BASE - 139, designado: pa,
      resumo: "Todos os jovens em casa; seguradora acionada; comunicação encerrada com nota final (dado fictício)." }
  ];
  const tot = { crises: 0, manif: 0, demandas: 0, respostas: 0 };
  await emTransacao(pool, async (req) => {
    for (const cr of CRISES) {
      const pv = cr.designado || pres;
      await inserir(req, "CriseRegimes", ["Status", "Motivo", "Alcance", "OrdenadoPorMembroId", "RegistradoPorMembroId", "PortaVozTipo", "PortaVozMembroId", "PortaVozNome", "PortaVozContato",
        "DesignacaoAto", "AbertaEm", "EncerradaEm", "EncerradaPorMembroId", "ResumoEncerramento"],
      [["ENCERRADA", cr.motivo, "CAMPO", pres.matricula, MATRICULA_MIN + 2, cr.designado ? "DESIGNADO" : "PRESIDENTE", pv.matricula, pv.nome, cr.designado ? `${semAcento(pv.primeiro)}.${pv.matricula}@example.org` : contatoPres,
        cr.designado ? "Ato da Diretoria nº 7/2026 designa o porta-voz da crise (dado fictício)." : null, momento(cr.abre, 9), momento(cr.fecha, 18), pres.matricula, cr.resumo]]);
      const id = (await ler(req, `SELECT CriseId FROM dbo.CriseRegimes WHERE Motivo = ${lit(cr.motivo)}`))[0].CriseId;
      tot.crises++;
      const hist = [[id, "ABERTA", "PRESIDENTE", pres.matricula, pres.nome, contatoPres, null, "Regime de crise aberto pela Presidência (dado fictício).", pres.matricula, momento(cr.abre, 9, 5)]];
      if (cr.designado) hist.push([id, "PORTA_VOZ", "DESIGNADO", pv.matricula, pv.nome, `${semAcento(pv.primeiro)}.${pv.matricula}@example.org`, "Ato da Diretoria nº 7/2026 designa o porta-voz da crise (dado fictício).",
        "Porta-voz designado por ato da Diretoria (dado fictício).", pres.matricula, momento(cr.abre, 15)]);
      hist.push([id, "ENCERRADA", cr.designado ? "DESIGNADO" : "PRESIDENTE", pv.matricula, pv.nome, cr.designado ? `${semAcento(pv.primeiro)}.${pv.matricula}@example.org` : contatoPres,
        cr.designado ? "Ato da Diretoria nº 7/2026 designa o porta-voz da crise (dado fictício)." : null, cr.resumo, pres.matricula, momento(cr.fecha, 18, 5)]);
      await inserir(req, "CriseHistorico", ["CriseId", "Evento", "PortaVozTipo", "PortaVozMembroId", "PortaVozNome", "PortaVozContato", "DesignacaoAto", "Texto", "MembroId", "Em"], hist);
      // manifestações: nota, depois rede social ou entrevista; a primeira nota ganha uma correção (linha nova)
      const manif = [[id, momento(cr.abre, 12), "NOTA", pv.nome, "Nota oficial: a Igreja acompanha o caso e presta todas as informações (texto fictício).", null, `homolog-ficticio-nota-crise-${id}.pdf`, pres.nome, null, MATRICULA_MIN + 2, momento(cr.abre, 12, 10)],
        [id, momento(cr.abre + 1, 10), cr.designado ? "ENTREVISTA" : "REDE_SOCIAL", pv.nome, "Esclarecimento aos membros e à imprensa (texto fictício).", "https://example.org/nota-ficticia", null, pres.nome, null, MATRICULA_MIN + 2, momento(cr.abre + 1, 10, 30)]];
      await inserir(req, "CriseManifestacoes", ["CriseId", "DataHora", "Canal", "QuemFalou", "Resumo", "Link", "Documento", "AutorizadoPor", "CorrigeManifestacaoId", "RegistradoPorMembroId", "RegistradoEm"], manif);
      const primeira = (await ler(req, `SELECT MIN(ManifestacaoId) AS id FROM dbo.CriseManifestacoes WHERE CriseId = ${id}`))[0].id;
      await inserir(req, "CriseManifestacoes", ["CriseId", "DataHora", "Canal", "QuemFalou", "Resumo", "Link", "Documento", "AutorizadoPor", "CorrigeManifestacaoId", "RegistradoPorMembroId", "RegistradoEm"],
        [[id, momento(cr.abre, 12), "NOTA", pv.nome, "Nota oficial corrigida: data do ocorrido ajustada (texto fictício).", null, `homolog-ficticio-nota-crise-${id}-v2.pdf`, pres.nome, primeira, MATRICULA_MIN + 2, momento(cr.abre, 16)]]);
      tot.manif += 3;
      // demandas da imprensa dentro da crise, uma respondida e outra recusada
      for (const [j, veic] of ["Jornal Exemplo (fictício)", "Rádio Exemplo FM (fictícia)"].entries()) {
        await inserir(req, "CriseDemandasImprensa", ["CriseId", "Veiculo", "Contato", "Pedido", "PrazoEm", "RegistradoPorMembroId", "RecebidaEm"],
          [[id, veic, `(00) 3000-000${j + 1}`, "Pede posicionamento oficial sobre o caso (pedido fictício).", momento(cr.abre + 1, 18), MATRICULA_MIN + 2, momento(cr.abre, 14 + j)]]);
        const did = (await ler(req, `SELECT MAX(DemandaId) AS id FROM dbo.CriseDemandasImprensa WHERE CriseId = ${id}`))[0].id;
        await inserir(req, "CriseDemandaRespostas", ["DemandaId", "Situacao", "Resposta", "RespondidoPorMembroId", "Em"],
          [[did, j === 0 ? "RESPONDIDA" : "RECUSADA", j === 0 ? "Enviada a nota oficial e o contato do porta-voz (texto fictício)." : "Entrevista recusada: o porta-voz fala só por nota nesta fase (texto fictício).", pv.matricula, momento(cr.abre + 1, 11 + j)]]);
        tot.demandas++; tot.respostas++;
      }
    }
    // uma demanda fora de crise (pauta comum), respondida
    await inserir(req, "CriseDemandasImprensa", ["CriseId", "Veiculo", "Contato", "Pedido", "PrazoEm", "RegistradoPorMembroId", "RecebidaEm"],
      [[null, "TV Exemplo (fictícia)", "pauta.tv@example.org", "Pede entrevista sobre o congresso de famílias (pedido fictício).", momento(BASE - 30, 18), MATRICULA_MIN + 2, momento(BASE - 33, 10)]]);
    const did = (await ler(req, `SELECT MAX(DemandaId) AS id FROM dbo.CriseDemandasImprensa WHERE CriseId IS NULL AND Pedido LIKE N'%(pedido fictício)%'`))[0].id;
    await inserir(req, "CriseDemandaRespostas", ["DemandaId", "Situacao", "Resposta", "RespondidoPorMembroId", "Em"], [[did, "RESPONDIDA", "Entrevista marcada com o Presidente (texto fictício).", pres.matricula, momento(BASE - 31, 15)]]);
    tot.demandas++; tot.respostas++;
  });
  return [`crise: ${tot.crises} regimes de crise já encerrados (um com porta-voz designado), ${tot.manif} manifestações (uma correção), ${tot.demandas} demandas da imprensa, ${tot.respostas} respostas`];
}

// Identidade visual: os temas já usados nos anos anteriores, cadastrados à mão pela Secretaria (com a marca "(tema fictício)"). O ciclo NÃO entra: o app só abre o
// ciclo da identidade do ano seguinte e o primeiro no sistema é o de 2028 (aberto a partir de 2027), e as etapas são pela data (sugestões de 01 a 15/11/2027) —
// um ciclo em novembro de 2026 contradiria a tela. Saem no --apagar.
async function etapaIdentidade(pool, mod) {
  const req0 = () => pool.request();
  const iv = require("../shared/identidadeVisual");
  const ja = new Set((await ler(req0, "SELECT Ano FROM dbo.IdentidadeTemasUsados")).map((x) => x.Ano));
  const FRASES = ["Unidos em Cristo", "Avivamento que transforma", "Família, projeto de Deus", "Firmes na Palavra", "Igreja que ora", "Semeando esperança", "Missão sem fronteiras",
    "Servir com alegria", "Raízes e frutos", "Geração que adora", "Fé que move", "Luz para as nações", "Renovo e santidade", "Caminhando em obediência", "Celebrando a fidelidade de Deus"];
  const linhas = [];
  for (let ano = Math.max(iv.PRIMEIRO_ANO_TEMAS, ANO_BASE - 12); ano <= ANO_BASE + 1 && ano < iv.PRIMEIRO_CICLO; ano++) {
    if (ja.has(ano)) continue;
    const tema = `${FRASES[(ano - 2006) % FRASES.length]} (tema fictício)`;
    linhas.push([ano, tema, iv.normalizar(tema), "MANUAL", null, MATRICULA_MIN + 2, momento(BASE - 300 + (ano % 30), 10)]);
  }
  if (!linhas.length) return [];
  await emTransacao(pool, async (req) => {
    await inserir(req, "IdentidadeTemasUsados", ["Ano", "Tema", "TemaNormalizado", "Origem", "CicloId", "RegistradoPorMembroId", "RegistradoEm"], linhas);
  });
  return [`identidade visual: ${linhas.length} temas de anos anteriores cadastrados pela Secretaria (o ciclo de 2028 só abre em 2027)`];
}

// CPF de propósito IMPOSSÍVEL: base 99999NNNN e o 1º dígito verificador trocado (nunca confere), marcado como fictício no fornecedor. Não é CPF de ninguém.
function cpfImpossivel(k) {
  const base = `99999${String(k).padStart(4, "0")}`;
  const dv = (b) => { let s = 0; for (let i = 0; i < b.length; i++) s += Number(b[i]) * (b.length + 1 - i); const x = (s * 10) % 11; return x === 10 ? 0 : x; };
  const d1 = dv(base), d2 = dv(base + d1);
  return `${base.slice(0, 3)}.${base.slice(3, 6)}.${base.slice(6, 9)}-${(d1 + 5) % 10}${d2}`;
}

// Prebenda pastoral: os pastores da liderança fictícia com o Ato de Designação (ata da Diretoria), o fornecedor PF com o CPF impossível e dados bancários
// confirmados, o valor de referência dentro do ato, e cada mês gerado como o app gera (IRRF pela tabela FaixasIrrf, a Saída PREBENDA_PASTORAL já aprovada pela
// ata, paga no fim do mês); um prebendado suspenso; riscos de vínculo (um ativo, que vira alerta nas gerações seguintes, e um resolvido). Tudo sai no --apagar.
async function etapaPrebenda(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.AtosDesignacao WHERE NumeroAto LIKE N'ATO-FICT-%'`)).length) return [];
  const prebenda = require("../shared/prebenda");
  const r = criarRng("prebenda");
  const pastores = mod.lideres.filter((p) => ["Pastor de Área", "Pastor Distrital", "Superintendente Regional"].includes(p.lider.papel));
  const comForn = new Set((await ler(req0, `SELECT MembroId FROM dbo.Fornecedores WHERE MembroId IS NOT NULL`)).map((x) => x.MembroId));
  const fechados = MESES.filter((x) => !x.aberto);
  const lista = pastores.filter((p) => !comForn.has(p.matricula)).map((p, i) => {
    const k = i + 1, valor = r.int(30, 60) * 100;
    const ini = fechados[fechados.length - r.int(6, 20)];
    const suspenso = r.chance(0.12) ? fechados[fechados.length - r.int(1, 3)] : null;
    return { p, k, valor, ato: Math.min(valor + r.int(0, 5) * 100, valor + 500), ini, suspenso, cpf: cpfImpossivel(k), risco: null };
  });
  if (!lista.length) return [];
  if (lista[0]) lista[0].risco = { tipo: "JORNADA", ativo: true, desc: "Cumpre horário fixo na secretaria da Área, como empregado (dado fictício)." };
  if (lista[1]) lista[1].risco = { tipo: "CONTROLE_HORARIO", ativo: false, desc: "Assinava folha de ponto; prática encerrada (dado fictício)." };
  const irrf = new Map();
  for (const x of lista) irrf.set(x.valor, await prebenda.calcularIrrf(pool, sql, x.valor));
  const tot = { prebendados: 0, geracoes: 0, pagas: 0, rateios: 0 };
  // O Rateio Geral (o "malote" da Tesouraria Geral, GestaoRateioGeral): no dia 6 de cada mês fecha tudo o que foi repassado e ainda não rateado (fora o repasse que
  // é do Distrito), em Convenção, Prebenda Pastoral, PDQ e Tesouro Geral pelos percentuais de RateioGeralDestinos. É dele que sai o saldo da prebenda.
  if (!(await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.RateiosGerais WHERE FechadoPor ${M_PESSOA}`)).length) {
    const destinos = await ler(req0, "SELECT Codigo, Nome, Percentual FROM dbo.RateioGeralDestinos WHERE Ativo = 1 ORDER BY DestinoId");
    const fech = await ler(req0, `SELECT f.FechamentoId, f.CongregacaoId, f.MesReferencia, f.ValorRepasseGeral AS v, CONVERT(char(10), f.DataRepasse, 23) AS d FROM dbo.FechamentosTesouraria f
      WHERE f.Status = 'REPASSADO' AND f.CongregacaoId IN (${Q_CONG}) AND f.RepasseDistritoId IS NULL AND f.DataRepasse IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM dbo.RateioGeralItens ri WHERE ri.FechamentoId = f.FechamentoId) ORDER BY f.DataRepasse, f.FechamentoId`);
    const usados = new Set();
    for (const mes of fechados) {
      const fechadoEm = mes.fim + 6;
      if (fechadoEm > BASE - 1) break;
      const itens = fech.filter((f) => !usados.has(f.FechamentoId) && diaDe(f.d) < fechadoEm);
      if (!itens.length) continue;
      itens.forEach((f) => usados.add(f.FechamentoId));
      const base = Math.round(itens.reduce((a, f) => a + Number(f.v) * 100, 0));
      const valores = destinos.map((d) => ({ d, v: Math.round(base * Number(d.Percentual) / 100) }));
      await emTransacao(pool, async (req) => {
        await inserir(req, "RateiosGerais", ["MesReferencia", "TotalBase", "ValorTesouroGeral", "TotalItens", "FechadoPor", "FechadoEm"],
          [[mes.chave, reais(base), reais(base - valores.reduce((a, x) => a + x.v, 0)), itens.length, MATRICULA_MIN + 3, momento(fechadoEm, 11)]]);
        const rid = (await ler(req, `SELECT TOP 1 RateioGeralId FROM dbo.RateiosGerais WHERE MesReferencia = '${mes.chave}' AND FechadoPor = ${MATRICULA_MIN + 3} ORDER BY RateioGeralId DESC`))[0].RateioGeralId;
        await inserir(req, "RateioGeralValores", ["RateioGeralId", "DestinoCodigo", "DestinoNome", "Percentual", "Valor"], valores.map((x) => [rid, x.d.Codigo, x.d.Nome, x.d.Percentual, reais(x.v)]));
        await inserir(req, "RateioGeralItens", ["RateioGeralId", "FechamentoId", "CongregacaoId", "MesReferenciaCongregacao", "Valor"], itens.map((f) => [rid, f.FechamentoId, f.CongregacaoId, f.MesReferencia, f.v]), 1000);
      });
      tot.rateios++;
    }
  }
  const caixaPrebenda = (await ler(req0, `SELECT CONVERT(char(10), r.FechadoEm, 23) AS d, v.Valor FROM dbo.RateioGeralValores v JOIN dbo.RateiosGerais r ON r.RateioGeralId = v.RateioGeralId
    WHERE v.DestinoCodigo = N'PREBENDA_PASTORAL'`)).map((x) => ({ dia: diaDe(x.d), v: Math.round(Number(x.Valor) * 100) }));
  const jaPago = Math.round(Number((await ler(req0, "SELECT ISNULL(SUM(Valor), 0) AS v FROM dbo.SaidasTesouraria WHERE Tipo = N'PREBENDA_PASTORAL' AND Status = N'PAGA'"))[0].v) * 100);
  let pagoAcum = jaPago;
  const podePagar = (dia, valor) => caixaPrebenda.filter((x) => x.dia < dia).reduce((a, x) => a + x.v, 0) - pagoAcum >= valor;
  const geracoes = [];
  await emTransacao(pool, async (req) => {
    for (const x of lista) {
      const cong = m.cong.get(x.p.cong.nome);
      const desde = x.ini.inicio;
      await inserir(req, "Fornecedores", ["Nome", "CpfCnpj", "Tipo", "Telefone", "Email", "Banco", "Agencia", "Conta", "TipoConta", "DadosBancariosConfirmados", "ConfirmadoPor", "ConfirmadoEm",
        "Ativo", "CriadoPor", "CriadoEm", "Estrangeiro", "MembroId"],
      [[`${x.p.nome}${SUF_M}`, x.cpf, "PF", `(00) 98000-${String(x.k).padStart(4, "0")}`, `prebenda.${x.p.matricula}@example.org`, "Banco Exemplo (fictício)", "0001", `${String(x.k).padStart(5, "0")}-0`,
        "CORRENTE", true, MATRICULA_MIN + 3, momento(desde - 20, 11), true, MATRICULA_MIN + 3, momento(desde - 20, 10), false, x.p.matricula]]);
      const forn = (await ler(req, `SELECT FornecedorId FROM dbo.Fornecedores WHERE CpfCnpj = '${x.cpf}'`))[0].FornecedorId;
      const numero = `ATO-FICT-${String(x.k).padStart(3, "0")}/${isoDe(desde - 15).slice(0, 4)}`, ata = `homolog-ficticio-ata-prebenda-${x.k}.pdf`;
      await inserir(req, "AtosDesignacao", ["NumeroAto", "OrgaoColegiado", "DataDeliberacao", "ValorMensal", "MembroId", "AtaUrl", "CriadoPor", "CriadoEm"],
        [[numero, "Diretoria Executiva (dado fictício)", isoDe(desde - 15), reais(x.ato * 100), x.p.matricula, ata, MATRICULA_MIN + 2, momento(desde - 15, 17)]]);
      const ato = (await ler(req, `SELECT AtoDesignacaoId FROM dbo.AtosDesignacao WHERE NumeroAto = '${numero}'`))[0].AtoDesignacaoId;
      await inserir(req, "Prebendados", ["MembroId", "FornecedorId", "Cpf", "ValorMensalReferencia", "DataInicio", "DataFim", "Status", "AtoDesignacaoId", "Observacao", "CriadoPor", "CriadoEm"],
        [[x.p.matricula, forn, x.cpf, reais(x.valor * 100), isoDe(desde), null, x.suspenso ? "SUSPENSO" : "ATIVO", ato, x.suspenso ? "Suspenso a pedido da Diretoria (dado fictício)." : null, MATRICULA_MIN + 3, momento(desde - 10, 12)]]);
      const pid = (await ler(req, `SELECT PrebendadoId FROM dbo.Prebendados WHERE Cpf = '${x.cpf}'`))[0].PrebendadoId;
      tot.prebendados++;
      let riscoDesde = null;
      if (x.risco) {
        riscoDesde = desde + 70;
        await inserir(req, "PrebendaRiscosVinculo", ["PrebendadoId", "TipoRisco", "Descricao", "Status", "RegistradoPor", "CriadoEm", "ResolvidoEm"],
          [[pid, x.risco.tipo, x.risco.desc, x.risco.ativo ? "ATIVO" : "RESOLVIDO", MATRICULA_MIN + 3, momento(riscoDesde, 12), x.risco.ativo ? null : momento(riscoDesde + 60, 12)]]);
      }
      const ir = irrf.get(x.valor), liq = Math.round((x.valor - ir) * 100);
      for (const mes of fechados.filter((y) => y.inicio >= desde && (!x.suspenso || y.inicio < x.suspenso.inicio))) geracoes.push({ x, mes, cong, forn, pid, numero, ata, ir, liq, riscoDesde });
    }
    // cada mês na ordem do tempo: a Saída nasce aprovada pela ata (dia 25) e é paga no dia 28 só se o caixa da Prebenda (o rateio já fechado) cobre
    geracoes.sort((a, b) => a.mes.inicio - b.mes.inicio || a.pid - b.pid);
    for (const g of geracoes) {
      const gerada = g.mes.inicio + 24, pago = g.mes.inicio + 27;
      const paga = pago < BASE && podePagar(pago, g.liq);
      if (paga) { pagoAcum += g.liq; tot.pagas++; }
      await inserir(req, "SaidasTesouraria", ["CongregacaoId", "FornecedorId", "Tipo", "Descricao", "Valor", "DocumentoFiscalUrl", "ComprovantePagamentoUrl", "Status", "SolicitadoPor", "SolicitadoEm", "PagoPor", "PagoEm"],
        [[g.cong, g.forn, "PREBENDA_PASTORAL", `Prebenda Pastoral — ${g.mes.chave} (Ato ${g.numero})`, reais(g.liq), g.ata, paga ? `homolog-ficticio-prebenda-${g.pid}-${g.mes.chave}.pdf` : null, paga ? "PAGA" : "APROVADA",
          MATRICULA_MIN + 3, momento(gerada, 10), paga ? MATRICULA_MIN + 3 : null, paga ? momento(pago, 15) : null]]);
      const sid = (await ler(req, `SELECT TOP 1 SaidaId FROM dbo.SaidasTesouraria WHERE FornecedorId = ${g.forn} AND SolicitadoEm = '${momento(gerada, 10)}' ORDER BY SaidaId DESC`))[0].SaidaId;
      const alerta = g.x.risco && g.x.risco.ativo && gerada >= g.riscoDesde ? `⚠️ ATENÇÃO — risco de descaracterização de vínculo: ${g.x.risco.tipo} (${g.x.risco.desc})` : null;
      tot.geracoes += await inserir(req, "PrebendaGeracoes", ["MesReferencia", "PrebendadoId", "ValorBruto", "IrrfRetido", "ValorLiquido", "SaidaId", "AlertaRisco", "GeradaPor", "GeradaEm"],
        [[g.mes.chave, g.pid, reais(g.x.valor * 100), reais(Math.round(g.ir * 100)), reais(g.liq), sid, alerta, MATRICULA_MIN + 3, momento(gerada, 10)]]);
    }
  });
  return [`prebenda: ${tot.rateios} rateios gerais do malote, ${tot.prebendados} prebendados (CPF de dígito impossível), ${tot.geracoes} meses gerados (${tot.pagas} pagos com o caixa da Prebenda), 2 riscos de vínculo`];
}

// Conciliação bancária por extrato: para os 6 últimos meses fechados, um extrato da conta única (OFX fictício) que o banco "mandou" a partir do que passou pela
// conta (PIX e parte PIX do misto, saídas pagas), com 0 a 2 lançamentos que o banco não mostrou e 1 ou 2 tarifas que o sistema não tem; a conciliação é a do
// PRÓPRIO app (shared/conciliação.js::conciliarExtrato) e as divergências dos meses mais antigos estão resolvidas. Sai no --apagar (extrato "homolog-ficticio-extrato-...").
async function etapaConciliacao(pool, mod) {
  const req0 = () => pool.request();
  const conc = require("../shared/conciliação");
  const fonte = (await ler(req0, "SELECT TOP 1 FonteId FROM dbo.FontesCaixa WHERE Tipo = N'CONTA_BANCARIA' AND Ativa = 1 ORDER BY Centralizadora DESC, FonteId"))[0];
  if (!fonte) return [];
  const meses = MESES.filter((x) => !x.aberto).slice(-6);
  const tot = { meses: 0, linhas: 0, div: 0, batidas: 0 };
  for (const [i, mes] of meses.entries()) {
    if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.ConciliacoesBancarias WHERE FonteId = ${fonte.FonteId} AND MesReferencia = '${mes.chave}'`)).length) continue;
    const r = criarRng(`conciliacao:${mes.chave}`);
    const url = `homolog-ficticio-extrato-${mes.chave}.ofx`;
    let ext = (await ler(req0, `SELECT ExtratoId FROM dbo.ExtratosBancarios WHERE ArquivoUrl = '${url}'`))[0];
    if (!ext) {
      const fim = isoDe(mes.fim);
      const sistema = (await ler(req0, `SELECT N'E' AS t, LancamentoId AS id, CASE WHEN FormaPagamento = 'MISTO' THEN ISNULL(ValorPix, 0) ELSE Valor END AS v, CONVERT(char(10), CriadoEm, 23) AS d
        FROM dbo.LancamentosTesouraria WHERE Status = 'ATIVO' AND StatusConfirmacao = 'CONFIRMADO' AND CAST(CriadoEm AS date) BETWEEN '${isoDe(mes.inicio)}' AND '${fim}' AND FormaPagamento IN ('PIX', 'MISTO')
        UNION ALL SELECT N'S', SaidaId, -Valor, CONVERT(char(10), PagoEm, 23) FROM dbo.SaidasTesouraria WHERE Status = 'PAGA' AND CAST(PagoEm AS date) BETWEEN '${isoDe(mes.inicio)}' AND '${fim}'
        ORDER BY 1, 2`)).filter((x) => Number(x.v) !== 0);
      const linhas = [];
      const omitir = new Set();
      for (let k = r.int(0, 2); k > 0; k--) omitir.add(r.int(0, sistema.length - 1));
      sistema.forEach((x, j) => {
        if (omitir.has(j)) return;
        const d = Math.min(mes.fim, diaDe(x.d) + (x.t === "E" && r.chance(0.3) ? 1 : 0));
        linhas.push([isoDe(d), x.v, x.t === "E" ? "PIX RECEBIDO (extrato fictício)" : "TED/PIX ENVIADO (extrato fictício)", `FICT-${mes.chave}-${j + 1}`]);
      });
      for (let k = r.int(1, 2); k > 0; k--) linhas.push([isoDe(mes.fim - r.int(0, 3)), -r.int(1290, 4990) / 100, "TARIFA PACOTE DE SERVIÇOS (extrato fictício)", `FICT-${mes.chave}-T${k}`]);
      await emTransacao(pool, async (req) => {
        await inserir(req, "ExtratosBancarios", ["FonteId", "MesReferencia", "TipoArquivo", "ArquivoUrl", "SaldoFinal", "TotalLinhas", "ImportadoPor", "CriadoEm"],
          [[fonte.FonteId, mes.chave, "OFX", url, Math.round(linhas.reduce((a, l) => a + Number(l[1]), 0) * 100) / 100, linhas.length, MATRICULA_MIN + 3, momento(mes.fim + 5, 10)]]);
        const id = (await ler(req, `SELECT ExtratoId FROM dbo.ExtratosBancarios WHERE ArquivoUrl = '${url}'`))[0].ExtratoId;
        tot.linhas += await inserir(req, "ExtratoLinhas", ["ExtratoId", "DataLancamento", "Valor", "Historico", "Identificador"], linhas.map((l) => [id, ...l]), 1000);
      });
      ext = (await ler(req0, `SELECT ExtratoId FROM dbo.ExtratosBancarios WHERE ArquivoUrl = '${url}'`))[0];
    }
    const res = await conc.conciliarExtrato(pool, sql, ext.ExtratoId, fonte.FonteId, mes.chave);
    const resolvida = i < meses.length - 1;
    const batidas = conc.round2(res.batidas.reduce((a, b) => a + Math.abs(Number(b.valor)), 0));
    await emTransacao(pool, async (req) => {
      await inserir(req, "ConciliacoesBancarias", ["FonteId", "MesReferencia", "Status", "TotalExtrato", "TotalSistema", "TotalBatidas", "CriadoEm"],
        [[fonte.FonteId, mes.chave, res.soBanco.length || res.soSistema.length ? "DIVERGENTE" : "BATIDO", res.totalExtrato, res.totalSistema, batidas, momento(mes.fim + 5, 10, 30)]]);
      const cid = (await ler(req, `SELECT ConciliacaoId FROM dbo.ConciliacoesBancarias WHERE FonteId = ${fonte.FonteId} AND MesReferencia = '${mes.chave}'`))[0].ConciliacaoId;
      const quando = resolvida ? momento(mes.fim + 12, 16) : null, por = resolvida ? MATRICULA_MIN + 3 : null;
      const div = res.soBanco.map((d) => [cid, "SO_BANCO", d.valor, d.referencia || null, d.linhaId, null, null, resolvida ? "RESOLVIDA" : "PENDENTE", por, quando])
        .concat(res.soSistema.map((d) => [cid, "SO_SISTEMA", d.valor, d.referencia || null, null, d.tipo === "ENTRADA" ? d.id : null, d.tipo === "SAIDA" ? d.id : null, resolvida ? "RESOLVIDA" : "PENDENTE", por, quando]));
      tot.div += await inserir(req, "ConciliacaoDivergencias", ["ConciliacaoId", "Tipo", "Valor", "Referencia", "LinhaExtratoId", "LancamentoId", "SaidaId", "Status", "ResolvidoPor", "ResolvidoEm"], div);
    });
    tot.meses++; tot.batidas += res.batidas.length;
  }
  return tot.meses ? [`conciliação bancária: ${tot.meses} meses (${tot.linhas} linhas de extrato, ${tot.batidas} batidas, ${tot.div} divergências; as dos meses antigos resolvidas)`] : [];
}

async function etapaFinancasExtra(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  if ((await ler(req0, `SELECT TOP 1 1 AS x FROM dbo.Campanhas WHERE Nome LIKE ${LIKE_F}`)).length) return [];
  const r = criarRng("financasextra");
  const tes = (c) => mod.lideres.find((p) => p.lider.papel === "Tesoureiro Local" && p.lider.escopo.cong === c);
  const tot = { metas: 0, lanc: 0, doacoes: 0, contas: 0, linhas: 0, cessoes: 0, orcamentos: 0 };
  const mesAberto = MESES[MESES.length - 1];
  await emTransacao(pool, async (req) => {
    // campanhas (a ativa recebe no mês aberto; a encerrada fica como histórico) e as metas por congregação
    await inserir(req, "Campanhas", ["Nome", "Descricao", "DataInicio", "DataFim", "Status", "CriadoPor"], [
      [`Campanha do templo novo${SUF_F}`, "Arrecadação para a construção (dado fictício).", isoDe(mesAberto.inicio), isoDe(BASE + 90), "ATIVA", MATRICULA_MIN + 3],
      [`Campanha de missões ${ANO_BASE - 1}${SUF_F}`, "Oferta missionária anual (dado fictício).", `${ANO_BASE - 1}-03-01`, `${ANO_BASE - 1}-05-31`, "ENCERRADA", MATRICULA_MIN + 3]]);
    const camp = new Map((await ler(req, `SELECT CampanhaId, Status FROM dbo.Campanhas WHERE Nome LIKE ${LIKE_F}`)).map((x) => [x.Status, x.CampanhaId]));
    const metas = mod.congs.filter(() => r.chance(0.6)).map((c) => [camp.get("ATIVA"), m.cong.get(c.nome), reais(r.int(20, 200) * 10000)]);
    tot.metas = await inserir(req, "CampanhaMetas", ["CampanhaId", "CongregacaoId", "MetaValor"], metas);
    // lançamentos da campanha ativa no mês aberto (Termo nº continua o da congregação; nenhum mês fechado muda)
    const maxTermo = new Map((await ler(req, `SELECT CongregacaoId, MAX(TermoNumero) AS t FROM dbo.LancamentosTesouraria WHERE CongregacaoId IN (${Q_CONG}) GROUP BY CongregacaoId`)).map((x) => [x.CongregacaoId, x.t]));
    const lanc = [];
    for (const c of mod.congs) {
      const cid = m.cong.get(c.nome), t = tes(c);
      if (!t || !maxTermo.has(cid) || !r.chance(0.5)) continue;
      let termo = maxTermo.get(cid);
      for (let k = r.int(1, 4); k > 0; k--) {
        const dia = mesAberto.inicio + r.int(0, Math.max(0, BASE - mesAberto.inicio));
        lanc.push([cid, null, `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)} (oferta fictícia)`, ++termo, "CAMPANHA", "Oferta para a campanha do templo novo", reais(r.int(20, 500) * 100), "PIX", null, mesAberto.chave,
          null, t.matricula, momento(dia, 23, k), "ATIVO", null, null, null, null, "TESOUREIRO", "CONFIRMADO", camp.get("ATIVA")]);
      }
    }
    tot.lanc = await inserir(req, "LancamentosTesouraria", ["CongregacaoId", "DizimistaId", "NomeAvulso", "TermoNumero", "Tipo", "Descricao", "Valor", "FormaPagamento", "ValorPix", "MesReferencia",
      "FechamentoId", "RegistradoPor", "CriadoEm", "Status", "MotivoCancelamento", "CanceladoPor", "CanceladoEm", "ConciliacaoId", "Origem", "StatusConfirmacao", "CampanhaId"], lanc);
    // doações (recibo próprio da massa, fora da numeração DOA-ano do app; acima do limite de identificação, doador pessoa jurídica fictícia), contas a receber
    // (previstas e canceladas, nas categorias de entrada) e cessões do templo como o app faz: a autorizada com taxa nasce com a conta a receber e a receita acessória
    const limite = Number(((await ler(req, "SELECT Valor FROM dbo.ValoresMonetarios WHERE Sigla = N'LIMITE_IDENTIFICACAO_DOADOR' AND Ativo = 1"))[0] || { Valor: 2000 }).Valor);
    const doa = [], contas = [], cess = [];
    let nRec = 0, nCess = 0;
    const nome = () => `${r.pick(NOMES_M.concat(NOMES_F))} ${r.pick(SOBRENOMES)}${SUF_M}`;
    for (const c of mod.congs) {
      const cid = m.cong.get(c.nome), t = tes(c);
      if (!t) continue;
      const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c) || t;
      for (let k = r.int(0, 5); k > 0; k--) {
        const d = BASE - r.int(5, 700), v = r.chance(0.15) ? r.int(limite, limite * 4) : r.int(50, Math.max(60, limite - 1)), n = ++nRec;
        const pj = v >= limite;
        doa.push([cid, reais(v * 100), r.pick(["ESPECIE", "PIX", "TRANSFERENCIA"]), isoDe(d), pj ? `Comércio ${r.pick(SOBRENOMES)} Ltda${SUF_M}` : r.chance(0.3) ? null : nome(),
          pj ? `99.999.999/4${String(n).padStart(3, "0")}-00` : null, `REC-FICT-${String(n).padStart(5, "0")}`, t.matricula, momento(d, 15)]);
      }
      for (let k = r.int(0, 3); k > 0; k--) {
        const venc = BASE + r.int(-30, 90), canc = venc < BASE && r.chance(0.5);
        const tipo = r.pesos([["REVISTA", 40], ["CONGRESSO", 35], ["CAMPANHA", 15], ["SECRETARIA", 10]]);
        const desc = { REVISTA: "Revistas da EBD entregues a prazo", CONGRESSO: "Inscrição do congresso a pagar", CAMPANHA: "Promessa para a campanha do templo novo", SECRETARIA: "Segunda via de documento" }[tipo];
        contas.push([cid, null, nome(), tipo, `${desc} (dado fictício)`, reais(r.int(30, 600) * 100), isoDe(venc), tipo === "CAMPANHA" ? camp.get("ATIVA") : null,
          canc ? "CANCELADO" : "PREVISTO", canc ? "Desistência (dado fictício)." : null, t.matricula, momento(venc - 30, 12), canc ? t.matricula : null, canc ? momento(Math.min(BASE - 1, venc + 2), 12) : null]);
      }
      for (let k = r.int(0, 2); k > 0; k--) {
        const d = BASE + r.int(-200, 60), st = d > BASE ? "SOLICITADA" : r.pesos([["AUTORIZADA", 75], ["REJEITADA", 25]]);
        const tipo = r.pesos([["CASAMENTO", 45], ["EVENTO_SOCIAL", 30], ["VELORIO", 10], ["OUTROS", 15]]), taxa = r.int(1, 6) * 50;
        cess.push({ cid, t, dir, d, st, tipo, taxa, isenta: tipo === "VELORIO" || r.chance(0.15), nome: nome(), n: ++nCess });
      }
    }
    tot.doacoes = await inserir(req, "Doacoes", ["CongregacaoId", "Valor", "FormaPagamento", "DataRecebimento", "DoadorNome", "DoadorCpfCnpj", "NumeroRecibo", "RegistradoPor", "CriadoEm"], doa, 1000);
    const descCessao = (x) => `Taxa de Zeladoria — Cessão de templo (nº ${x.n}, fictícia)`;
    const cobradas = cess.filter((x) => x.st === "AUTORIZADA" && !x.isenta);
    for (const x of cobradas) contas.push([x.cid, null, x.nome, "CESSAO_TEMPLO", descCessao(x), reais(x.taxa * 100), isoDe(x.d), null, "PREVISTO", null, x.dir.matricula, momento(x.d - 15, 12), null, null]);
    tot.contas = await inserir(req, "ContasAReceber", ["CongregacaoId", "DizimistaId", "NomeAvulso", "Tipo", "Descricao", "Valor", "DataVencimento", "CampanhaId", "Status", "MotivoCancelamento",
      "RegistradoPor", "CriadoEm", "CanceladoPor", "CanceladoEm"], contas);
    const contaDe = new Map((await ler(req, `SELECT ContaReceberId, Descricao FROM dbo.ContasAReceber WHERE CongregacaoId IN (${Q_CONG}) AND Tipo = N'CESSAO_TEMPLO'`)).map((x) => [x.Descricao, x.ContaReceberId]));
    tot.cessoes = await inserir(req, "CessoesTemplo", ["CongregacaoId", "SolicitanteNome", "SolicitanteContato", "TipoEvento", "DataEvento", "HoraInicio", "HoraFim", "TaxaZeladoria", "IsencaoTaxa",
      "ListaMusicalAprovada", "TermoResponsabilidadeUrl", "ContaReceberId", "Status", "AprovadoPor", "MotivoRejeicao", "RegistradoPor", "CriadoEm"],
    cess.map((x) => [x.cid, x.nome, `(00) 9${String(x.n).padStart(4, "0")}-0000`, x.tipo, isoDe(x.d), x.tipo === "VELORIO" ? "08:00" : "18:00", x.tipo === "VELORIO" ? "16:00" : "22:00", reais(x.taxa * 100), x.isenta,
      x.st === "AUTORIZADA", x.st === "AUTORIZADA" ? `homolog-ficticio-termo-cessao-${x.n}.pdf` : null, x.st === "AUTORIZADA" && !x.isenta ? contaDe.get(descCessao(x)) || null : null, x.st,
      x.st === "AUTORIZADA" ? x.dir.matricula : null, x.st === "REJEITADA" ? "A data coincide com o culto da congregação (dado fictício)." : null, x.t.matricula, momento(Math.min(BASE - 1, x.d - 20), 12)]));
    const cessaoDe = new Map((await ler(req, `SELECT CessaoId, ContaReceberId FROM dbo.CessoesTemplo WHERE CongregacaoId IN (${Q_CONG}) AND ContaReceberId IS NOT NULL`)).map((x) => [x.ContaReceberId, x.CessaoId]));
    await inserir(req, "ReceitasAcessorias", ["CongregacaoId", "Tipo", "CessaoTemploId", "EventoDescricao", "Valor", "DataRecebimento", "AplicacaoFinalisticaDescricao", "RegistradoPor", "CriadoEm"],
      cobradas.map((x) => [x.cid, "CESSAO_SALAO", cessaoDe.get(contaDe.get(descCessao(x))), `${x.tipo} — ${x.nome}`, reais(x.taxa * 100), isoDe(x.d),
        "Taxa de Zeladoria — ressarcimento de custos de manutenção do templo (dado fictício).", x.dir.matricula, momento(x.d - 15, 12)]));
    // orçamentos anuais (do ano anterior e do ano da data-base) que ainda não existem: o realizado do ano anterior com um acréscimo por categoria
    const codigos = { ENTRADA: new Set((await ler(req, "SELECT Codigo FROM dbo.CategoriasEntrada")).map((x) => x.Codigo)), SAIDA: new Set((await ler(req, "SELECT Codigo FROM dbo.CategoriasSaida")).map((x) => x.Codigo)) };
    const real = await ler(req, `SELECT N'ENTRADA' AS mov, CAST(LEFT(MesReferencia, 4) AS int) AS ano, Tipo, SUM(Valor) AS v FROM dbo.LancamentosTesouraria WHERE Status = N'ATIVO' AND StatusConfirmacao = N'CONFIRMADO'
      GROUP BY LEFT(MesReferencia, 4), Tipo UNION ALL SELECT N'SAIDA', YEAR(SolicitadoEm), Tipo, SUM(Valor) FROM dbo.SaidasTesouraria WHERE Status = N'PAGA' GROUP BY YEAR(SolicitadoEm), Tipo`);
    for (const ano of [ANO_BASE - 1, ANO_BASE]) {
      if ((await ler(req, `SELECT TOP 1 1 AS x FROM dbo.OrcamentosAnuais WHERE Ano = ${ano}`)).length) continue;
      const linhas = real.filter((x) => x.ano === ano - 1 && codigos[x.mov].has(x.Tipo) && Number(x.v) > 0);
      if (!linhas.length) continue;
      await inserir(req, "OrcamentosAnuais", ["Ano", "CriadoPor", "CriadoEm"], [[ano, MATRICULA_MIN + 3, momento(diaDe(`${ano - 1}-12-10`), 12)]]);
      const oid = (await ler(req, `SELECT OrcamentoId FROM dbo.OrcamentosAnuais WHERE Ano = ${ano}`))[0].OrcamentoId;
      tot.linhas += await inserir(req, "OrcamentoLinhas", ["OrcamentoId", "TipoMovimento", "CategoriaCodigo", "ValorOrcado"],
        linhas.map((x) => [oid, x.mov, x.Tipo, reais(Math.round(Number(x.v) * (1.03 + r.real() * 0.09) / 100) * 10000)]));
      tot.orcamentos++;
    }
  });
  return [`finanças: 2 campanhas (${tot.metas} metas, ${tot.lanc} ofertas no mês aberto), ${tot.doacoes} doações, ${tot.contas} contas a receber, ${tot.cessoes} cessões de templo,`
    + ` ${tot.orcamentos} orçamentos anuais (${tot.linhas} linhas)`];
}

async function etapaEscalas(pool, mod) {
  const m = await mapas(pool);
  exigirTerritorio(mod, m);
  const req0 = () => pool.request();
  const existentes = new Set((await ler(req0, `SELECT MembroId FROM dbo.MembroReferencia WHERE MembroId ${M_PESSOA}`)).map((x) => x.MembroId));
  if (mod.pessoas.some((p) => !existentes.has(p.matricula))) throw new Error('faltam pessoas fictícias: rode a etapa "membros" antes');
  // as salas com menores (etapa "menores") e os cultos do check-in ficam depois de um --apagar: não contam como "a escala já existe" e o culto que ficou é reaproveitado
  const comEscala = new Set((await ler(req0, `SELECT DISTINCT CongregacaoId FROM dbo.EscalasEquipes WHERE CongregacaoId IN (${Q_CONG}) AND ContatoComMenores = 0`)).map((x) => x.CongregacaoId));
  const tot = { cong: 0, equipes: 0, membros: 0, servicos: 0, alocacoes: 0 };
  for (const c of mod.congs) {
    const cid = m.cong.get(c.nome);
    if (comEscala.has(cid)) continue;
    const dir = mod.lideres.find((p) => p.lider.papel === "Dirigente de Congregação" && p.lider.escopo.cong === c);
    const quem = dir ? dir.matricula : MATRICULA_MIN + 2;
    const esc = gerarEscalas(c);
    if (!esc.equipes.length) continue;
    await emTransacao(pool, async (req) => {
      const criada = momento(BASE - 120, 12);
      await inserir(req, "EscalasEquipes", ["Nome", "CongregacaoId", "LiderMembroId", "Ativa", "CriadaEm", "ContatoComMenores", "Natureza"],
        esc.equipes.map((e) => [e.nome, cid, e.lider.matricula, true, criada, false, e.natureza]));
      const eqId = new Map((await ler(req, `SELECT EquipeId, Nome FROM dbo.EscalasEquipes WHERE CongregacaoId = ${cid}`)).map((x) => [x.Nome, x.EquipeId]));
      const membros = esc.equipes.flatMap((e) => e.membros.map((x) => [eqId.get(e.nome), x.pessoa.matricula, x.frequencia, true, criada]));
      await inserir(req, "EscalasEquipeMembros", ["EquipeId", "MembroId", "FrequenciaPreferidaDias", "Ativo", "CriadoEm"], membros);
      const jaCulto = new Set((await ler(req, `SELECT CONVERT(char(10), DataHora, 23) AS Dia FROM dbo.EscalasServicos WHERE CongregacaoId = ${cid}`)).map((x) => x.Dia));
      await inserir(req, "EscalasServicos", ["CongregacaoId", "DataHora", "Descricao", "Status", "PublicadaEm", "PrazoConfirmacaoDias", "CriadoPorMembroId", "CriadoEm"],
        esc.servicos.filter((s) => !jaCulto.has(isoDe(s.dia))).map((s) => [cid, momento(s.dia, 21), "Culto de domingo", "PUBLICADA", momento(s.publicada, 20), 3, quem, momento(s.publicada - 2, 20)]));
      const svId = new Map((await ler(req, `SELECT ServicoId, CONVERT(char(10), DataHora, 23) AS Dia FROM dbo.EscalasServicos WHERE CongregacaoId = ${cid}`)).map((x) => [x.Dia, x.ServicoId]));
      const alocs = esc.servicos.flatMap((s) => s.alocs.map((a) => [svId.get(isoDe(s.dia)), eqId.get(a.equipe.nome), a.pessoa.matricula, a.status, a.ordem,
        momento(a.convidado || s.publicada, 20, 5), a.respondido ? momento(a.respondido, 18) : null, a.confirmado ? momento(a.confirmado, 18, 30) : null]));
      await inserir(req, "EscalasAlocacoes", ["ServicoId", "EquipeId", "MembroId", "Status", "OrdemConvite", "ConvidadoEm", "RespondidoEm", "ConfirmadoEm"], alocs, 1000);
      tot.cong++; tot.equipes += esc.equipes.length; tot.membros += membros.length; tot.servicos += esc.servicos.length; tot.alocacoes += alocs.length;
    });
  }
  return tot.cong ? [`escalas de ${tot.cong} congregações: ${tot.equipes} equipes, ${tot.membros} voluntários, ${tot.servicos} cultos, ${tot.alocacoes} convites`] : [];
}

// ------------------------------------------------------------------ principal ------------------------------------------------------------------
async function main() {
  const t0 = Date.now();
  const { pool, banco } = await conectar();
  try {
    if (opcao("contar", false)) {
      for (const [t, n] of await contar(pool)) console.log(`${t.padEnd(30)} ${n}`);
      return;
    }
    if (opcao("apagar", false)) {
      const feito = await apagar(pool);
      if (feito) console.log(feito.length ? `Apagado em "${banco}" (${((Date.now() - t0) / 1000).toFixed(1)} s): ${feito.join("; ")}.` : `Nada a apagar em "${banco}".`);
      return;
    }
    const pedidas = String(opcao("etapas", ETAPAS_TODAS.join(","))).split(",").map((s) => s.trim()).filter(Boolean);
    const invalidas = pedidas.filter((e) => !ETAPAS_TODAS.includes(e));
    if (invalidas.length) recusar(`Etapa(s) desconhecida(s): ${invalidas.join(", ")}. Use: ${ETAPAS_TODAS.join(", ")}.`, 1);
    const tm = Date.now();
    const mod = gerarModelo();
    console.log(`Modelo (semente ${SEMENTE}, data-base ${DATA_BASE}): ${mod.congs.length} congregações, ${mod.pessoas.length} pessoas, ${mod.vinculos.length} vínculos, ${mod.lideres.length} lideranças — ${((Date.now() - tm) / 1000).toFixed(1)} s`);
    const FUNCOES = { territorio: etapaTerritorio, membros: etapaMembros, lideranca: etapaLideranca, reunioes: etapaReunioes, financeiro: etapaFinanceiro, distritos: etapaDistritos,
      relatorios: etapaRelatorios, prestacoes: etapaPrestacoes, psc: etapaPsc, ebd: etapaEbd, escalas: etapaEscalas,
      calendario: etapaCalendario, cuidado: etapaCuidado, missoes: etapaMissoes, expansao: etapaExpansao, entidades: etapaEntidades, ministerio: etapaMinisterio,
      seguranca: etapaSeguranca, consentimentos: etapaConsentimentos, enquetes: etapaEnquetes, campanhas: etapaFinancasExtra, comunicacao: etapaComunicacao, conquistas: etapaConquistas,
      menores: etapaMenores, protecao: etapaProtecao, crise: etapaCrise, identidade: etapaIdentidade, prebenda: etapaPrebenda, conciliacao: etapaConciliacao };
    for (const etapa of ETAPAS_TODAS.filter((e) => pedidas.includes(e))) {
      const te = Date.now();
      const feito = await FUNCOES[etapa](pool, mod);
      console.log(`[${etapa}] ${feito.length ? feito.join("; ") : "nada a criar (já existia)"} — ${((Date.now() - te) / 1000).toFixed(1)} s`);
    }
    console.log(`Pronto em "${banco}" (${((Date.now() - t0) / 1000).toFixed(1)} s).`);
    if (pedidas.includes("lideranca")) {
      console.log(`Logins de teste (senha ${process.env.SEED_SENHA ? "de SEED_SENHA" : "padrão do semeador pequeno"}; sem e-mail: entram só com a senha):`);
      const papeis = ["Presidente", "Secretário Geral", "Tesoureiro", "Superintendente Regional", "Pastor de Área"];
      for (const p of mod.lideres.filter((x) => papeis.includes(x.lider.papel))) {
        const e = p.lider.escopo;
        console.log(`  ${p.matricula}  ${p.lider.papel.padEnd(26)} ${e.tipo === "AREA" ? e.area.nome : e.tipo === "REGIAO" ? e.regiao.nome : "Geral"}`);
      }
      console.log(`  ${MATRICULA_MIN + 101}..${MATRICULA_MIN + 100 + mod.congs.length}  Dirigente de Congregação (k = 1 é a Sede)`);
      console.log(`  ${MATRICULA_MIN + 201}..${MATRICULA_MIN + 200 + mod.congs.length}  Tesoureiro Local`);
    }
  } finally {
    await pool.close();
  }
}

main().catch((e) => { console.error("ERRO na massa grande:", e.message); process.exit(1); });
