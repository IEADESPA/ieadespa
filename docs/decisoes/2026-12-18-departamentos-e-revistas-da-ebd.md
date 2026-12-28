# Departamentos e revistas da EBD: o que já existe, o estudo de viabilidade e as perguntas (#194 e #195)

Estudo de 17/12/2026, com as respostas e as decisões do responsável de 18/12/2026 (Seções 5.3 a 5.5). Regras de Gestão, Seções 4.1 e
15: os processos de hoje e de amanhã vão para `docs/processos/` quando o desenho for aprovado.

## 1. Resumo

- O sistema **já tem** as duas coisas, feitas em 2026 nas fases 5 e 6 (antes da FASE 10): o motor dos relatórios dos 8 departamentos e
  secretarias (formulário por departamento, aprovação, consolidado) e o pedido de revistas da EBD (catálogo, pedido, aprovação, pagamento).
  As duas estão no menu da produção, na tela antiga, só para quem tem a permissão (Presidente e Secretário Geral).
- O que se **reaproveita** é o banco e as regras puras, já testadas. O que **não** serve: as telas antigas (desenho de antes da FASE 10), a
  tesouraria própria de cada departamento com rateio (bate de frente com a decisão de 03/12: todo o dinheiro está nas contas da Geral e a
  Tesouraria Geral lança no centro de custo do departamento) e o acesso pelo vínculo antigo de liderança (hoje o acesso vem do cargo).
- **Custo no Azure:** praticamente zero a mais. Nada de recurso novo; os dados cabem com folga no banco Basic de hoje.
- **Tempo:** revistas, cerca de 35 a 45 h do estudo ao portão; departamentos, cerca de 60 a 85 h. O estudo e o desenho cabem no marco de
  14/01/2027; a construção só cabe sem atrasar o Financeiro (2ª leva, 30/01) e a Estrutura (31/01) se começar em fevereiro, ou se ele mandar
  passar na frente.
- **Sugestão:** revistas primeiro (menor e com prazo natural, o pedido do próximo trimestre), departamentos em seguida.
- Faltam as **8 perguntas** da Seção 5 (4 de cada), porque o processo de hoje só está descrito nos protótipos antigos e precisa ser
  confirmado com quem faz.

## 2. O que o sistema já tem

### 2.1 Relatórios dos departamentos e das secretarias (fase 5, plano em `docs/plano/fase-5-departamentos-e-relatorios.md`)

| Peça | Onde | O que faz | Reaproveita? |
| --- | --- | --- | --- |
| Catálogo dos 8 | tabela `Departamentos` (migração 030) | UCADESPA, UMADESPA, USADESPA, UHADESPA (departamentos); SEMIADESPA, Ação da Fé, EBD, Família (secretarias) | Sim: é o mesmo catálogo dos centros de custo do Financeiro novo (#86) |
| Formulário por departamento | migração 092; `api/shared/relatoriosDepartamentais.js` (294 linhas) | o modelo de cada departamento com versão (muda no meio do ano sem estragar o que já foi enviado); campos de contagem, ações, eventos, integração e dinheiro; o que é "estado" vem preenchido do mês anterior | Sim, o banco e as regras (testadas no jest); os campos de cada departamento precisam ser conferidos com a realidade de hoje (pergunta D1) |
| Contagem automática | `contagemAfiliadosDepartamento` | os membros do departamento na congregação contados do cadastro, sem o líder recontar | Sim: o Membros novo guarda o departamento da pessoa. Atenção: a importação de 30/12 não traz o departamento, então o número só vale depois que as secretarias marcarem cada pessoa |
| Aprovação em 2 camadas | migração 094; rota `relatorios-departamentais/{id}/{acao}` | rascunho, enviado, aprovado pela área, aprovado pela Geral (que pode corrigir), retificação só pelo Presidente; trilha de quem fez | O banco sim; o fluxo depende da pergunta D3 |
| Tesouraria do departamento e rateio | migrações 095 e 097; `GestaoTesourariaDepartamental` | livro de caixa por departamento, 5 jeitos de dividir local e geral, saídas pelo Financeiro antigo | **Não.** Conflita com a decisão de 03/12/2026 (todo o dinheiro nas contas da Geral; a Tesouraria Geral lança). O lugar do dinheiro agora é o livro dos centros de custo do Financeiro novo (#86) |
| Consolidado de campo | `api/shared/consolidadoDepartamental.js` (289 linhas); `GestaoConsolidadoDepartamental` | a congregação, a área ou o campo com os 8 departamentos somados; quem não enviou; os últimos 12 meses | Sim, as regras; a tela é nova |
| Lista de quem paga mensalidade | `ContribuintesMensalidadeDepartamental` | nome e valor de cada contribuinte | Depende da pergunta D4 (dado pessoal: se bastar o total, melhor) |
| Tela antiga | `app/modulos/relatorios-departamentos.js` (634 linhas), aba "Relatórios de Departamentos" | a tela em JavaScript puro | **Não**: a FASE 10 pede tela nova, desenhada e aprovada, notebook e celular; a aba antiga sai do menu quando a nova entrar |

### 2.2 Pedidos de revistas da EBD (fase 6, plano em `docs/plano/fase-6-ebd.md`, v6.6 e v6.10)

| Peça | Onde | O que faz | Reaproveita? |
| --- | --- | --- | --- |
| Catálogo das revistas | migração 106, `EbdCatalogoRevistas` | revista por faixa etária e trimestre (`AAAA-T1`), com preço; desativar sem perder o histórico | Sim; o protótipo antigo da EBD falava em 3 preços (editora, congregação, aluno): pergunta R3 |
| Pedido e itens | `EbdPedidosRevistas`, `EbdPedidosRevistasItens`; `api/shared/ebdRevistas.js` (590 linhas); rota `ebd-revistas/...` (10 rotas) | quantidade por revista; o preço fica travado no dia do pedido; o total é sempre calculado | Sim, as regras. Mas o pedido antigo é **por classe** (turma), o que exige cadastrar todas as turmas, professores e alunos da EBD. Se a igreja pede por congregação (pergunta R1), muda a ligação para a congregação |
| Sugestão pela matrícula | `sugerirPedidoDaTurma` | sugere a quantidade pelos alunos e professores da classe | Só se o pedido for por classe |
| Aprovação e pagamento | `podeAprovarPedido`, `podeRegistrarPagamento` | pendente, aprovado; pagamento só como marca (não move dinheiro) | A marca sim; o dinheiro de verdade passa a ser uma entrada no centro de custo da EBD do Financeiro novo (pergunta R3) |
| Consolidado | `consolidarPedidosPorAreaCongregacao` | soma por área e congregação | Sim; falta o **total por revista** para mandar à editora e o fechamento da lista do trimestre (o protótipo antigo tinha os dois) |
| Tela antiga | `app/modulos/ebd.js` (2.385 linhas, a EBD inteira: turmas, chamada, lições, revistas, financeiro) | a tela em JavaScript puro | **Não**: tela nova, só das revistas |

### 2.3 O que o sistema novo já dá para os dois

- **Financeiro novo (#86, em produção em janeiro):** um centro de custo para cada departamento e secretaria geral (os 8, incluindo a EBD).
  Só a Tesouraria Geral lança entrada (oferta de culto, mensalidades, outra) e saída (com a foto da nota); o Conselho Fiscal confere.
  Ficou combinado em 03/12 que os centros das congregações e das áreas esperam este módulo.
- **Estrutura nova:** o acesso vem do cargo. Os cargos dos departamentos e da EBD ainda não existem lá; a própria tela de modelos diz que
  "entram com o módulo deles". Os dois módulos precisam criar esses cargos (por exemplo, líder local da UMADESPA, superintendente local da
  EBD) e o perfil de acesso de cada um.
- **Login, celular e escopo:** a senha única, a casca com o menu, a regra de que tudo do notebook vai ao celular e o filtro por congregação
  e área já existem e se reaproveitam.
- **Dados antigos:** não se sabe se as tabelas antigas têm linhas na produção. Conferir só com leitura e com o OK dele, antes do desenho.

## 3. Estudo de viabilidade: relatórios dos departamentos e das secretarias (#194)

### 3.1 Como é hoje (AS-IS, rascunho a confirmar com quem faz)

Tirado dos levantamentos do protótipo antigo, que copiou as planilhas reais dos 8 departamentos (janeiro de 2026):

1. No fim do mês, o líder do departamento na congregação preenche à mão a planilha do departamento (quantas pessoas, ações, eventos,
   conversões, mensalidades e ofertas).
2. A planilha vai para a área e para o líder geral do departamento; o líder geral confere com o dinheiro recebido.
3. Alguém soma à mão as congregações para ter o retrato do campo.

Gargalos prováveis: papel e planilha, retrabalho de somar, atraso sem controle, nenhum histórico para comparar meses, número de membros
recontado à mão e diferente do cadastro.

### 3.2 Como fica (TO-BE)

1. O líder local (pelo cargo) abre o relatório do mês no celular; o número de membros do departamento já vem do cadastro e o que não muda
   vem do mês anterior.
2. Envia; quem confere (pergunta D3) aprova ou devolve com o motivo.
3. O dinheiro não muda de lugar: o relatório informa o valor e a Tesouraria Geral lança no centro de custo (ou o relatório lança, conforme
   a pergunta D4).
4. A Geral vê, num painel, quem já mandou e quem falta, e o consolidado da congregação, da área e do campo, mês a mês.

Dono do processo: o líder geral de cada departamento. Indicador: a parte das congregações que mandou no prazo e quanto tempo leva para
fechar o mês do campo.

### 3.3 Técnica: viável

- Mesmo conjunto de hoje (Functions em Node, SQL Server, Svelte 5); nada de componente novo nem biblioteca nova.
- Reaproveita: o catálogo, o formulário com versão, a aprovação, a contagem automática e o consolidado (banco e regras testadas).
- Novo: as telas (notebook e celular, nos níveis local, área e geral), as rotas no padrão da FASE 10 (acesso pelo cargo, 403 igual para
  o que existe e o que não existe, escopo dentro da consulta), os cargos de departamento na Estrutura e a ligação com os centros do
  Financeiro novo.
- Aposenta: a tesouraria e o rateio antigos (095 e 097) e a aba antiga, com plano de volta.
- Cuidado já conhecido: em 17/11 a lista antiga levava 11 a 16 s na massa grande; foi corrigida para 0,4 a 1,9 s pondo o escopo no
  banco. As rotas novas nascem assim.

### 3.4 Econômica: viável

- Sem recurso novo no Azure: as rotas rodam nas funções do Static Web App que já existe e os dados ficam no banco Basic de hoje (fixo, cerca
  de R$ 30,50 por mês, até 2 GB).
- Volume: cerca de 40 congregações × 8 departamentos = até 320 relatórios por mês, com umas 30 respostas cada, perto de 10 mil linhas por mês
  e 120 mil por ano: poucos MB por ano.
- Pico: o fim do mês, com centenas de envios em poucos dias; leve para o Basic (não é a carga de uma assembleia).
- Custo a mais por mês: perto de R$ 0 (centavos se houver foto de comprovante). O Azure inteiro mediu R$ 322,76 de 22/10 a 21/11; o
  teto dele é R$ 450.
- Custo de construir: as horas da Seção 3.6, dentro da assinatura que já se paga. Nenhuma licença.

### 3.5 Operacional: viável, com duas condições

- Quem usa: os líderes dos departamentos nas congregações (até umas 300 pessoas, se toda congregação tiver os 8), os conferentes e a
  Secretaria Geral. Quem mantém os campos de cada departamento: a Secretaria Geral, pela tela, sem programador.
- Condição 1: as pessoas precisam estar nos cargos de departamento da Estrutura, cadastradas pelas secretarias (é o que dá o acesso).
- Condição 2: o número automático de membros só vale depois que as secretarias marcarem o departamento de cada pessoa (a importação não
  traz).
- Treino curto: um manual de uma página e o mesmo login de todos.

### 3.6 Temporal: o estudo e o desenho cabem; a construção, só em fevereiro

| Etapa | Horas (estimativa) |
| --- | --- |
| Estudo e perguntas (#194) | 3 |
| Desenho (painel do mês, formulário, conferência, consolidado, campos do departamento; notebook e celular; 3 níveis) | 10 a 14 |
| Construção (cargos e acesso, rotas novas, migração, telas Svelte, jest, e2e, bateria de segurança, provas de tela) | 40 a 55 |
| Portão do revisor e correções | 8 a 12 |
| **Total** | **cerca de 60 a 85** |

Com um construtor, são 2 a 3 semanas de calendário. Janeiro já tem o Financeiro (2ª leva, 30/01), o Membros (2ª leva, 30/01) e a Estrutura
(31/01). Por isso: o estudo e o desenho até 14/01 (o marco atual); a construção num marco próprio a partir de fevereiro, salvo ordem dele de
passar na frente. O desenho pede reativar o desenhista, parado desde a r36.

**Conclusão: viável.** Reaproveitar o motor antigo, refazer as telas e ligar o dinheiro ao Financeiro novo.

## 4. Estudo de viabilidade: pedidos de revistas da EBD (#195)

> Em 28/12/2026 as revistas ganharam estudo próprio, com o caminho, as horas e as perguntas de hoje:
> [Pedidos de revistas da EBD](2026-12-28-pedidos-de-revistas-da-ebd.md). Onde os dois divergirem, vale o novo.

### 4.1 Como é hoje (AS-IS, rascunho a confirmar com quem faz)

Tirado do protótipo antigo da EBD (`chamada-ebd/README.md`, só para ideias):

1. A cada trimestre, cada congregação conta quantas revistas precisa (por classe: adultos, jovens, crianças) e manda a lista à Geral.
2. Na Geral, alguém soma por título e preenche o pedido único da editora.
3. A congregação paga; alguém anota quem pagou; as revistas chegam e são distribuídas.

Gargalos prováveis: listas por telefone ou papel, soma à mão, cobrança de quem não pagou, pedido atrasado.

### 4.2 Como fica (TO-BE)

1. A Geral abre o pedido do trimestre com o catálogo e o preço; a congregação lança a quantidade de cada revista até o prazo.
2. A Geral vê o total por revista, pronto para a editora, e fecha a lista.
3. O pagamento da congregação entra no centro de custo da EBD (lançado pela Tesouraria Geral) e o pedido mostra quem pagou e quem falta;
   a compra da editora sai do mesmo centro, com a nota.
4. A congregação vê o pedido, o valor e se já foi pago.

Dono do processo: quem junta os pedidos na Geral (pergunta R4). Indicador: todas as congregações com pedido dentro do prazo e o pedido da
editora enviado sem soma à mão.

### 4.3 Técnica: viável

- Mesmo conjunto de hoje; reaproveita as 3 tabelas da migração 106 e as regras puras (validação, preço travado, total calculado, consolidado).
- Novo: o pedido ligado à congregação (se a resposta da R1 for "por congregação"), o prazo e o fechamento da lista do trimestre, o total
  por revista para a editora, as telas novas e a ligação com o centro de custo da EBD.
- Não precisa do resto da EBD antiga (turmas, chamada, lições), que continua parado.

### 4.4 Econômica: viável

- Sem recurso novo no Azure; volume mínimo: cerca de 40 pedidos por trimestre, umas 1.600 linhas por ano.
- Custo a mais por mês: perto de R$ 0. Construir: as horas da Seção 4.6.

### 4.5 Operacional: viável

- Quem usa: o responsável pela EBD em cada congregação (umas 40 pessoas), 4 vezes por ano; na Geral, quem junta e a Tesouraria Geral.
- Mesma condição dos departamentos: o cargo da EBD local na Estrutura, para dar o acesso.

### 4.6 Temporal: cabe, e tem prazo natural

| Etapa | Horas (estimativa) |
| --- | --- |
| Estudo e perguntas (#195) | 3 |
| Desenho (pedido da congregação, painel da Geral com o total por revista, catálogo e prazo do trimestre, pagamentos; notebook e celular) | 6 a 8 |
| Construção (cargo e acesso, ajuste da 106, rotas, telas Svelte, jest, e2e, bateria de segurança, provas de tela) | 20 a 28 |
| Portão do revisor e correções | 4 a 6 |
| **Total** | **cerca de 35 a 45** |

Cerca de 1 a 1,5 semana com um construtor. Se o próximo pedido for o do 2º trimestre de 2027 (abril a junho), ele sai por volta de fevereiro
ou março: a pergunta R2 confirma a data e diz até quando o sistema precisa estar pronto.

**Conclusão: viável**, e é o melhor primeiro passo: menor, com data, e prova a ligação com o centro de custo da EBD que os departamentos vão
usar depois.

## 5. Perguntas para ele (pelo formulário, com opções)

Lembrete: o sistema segue a realidade da igreja, não o Regimento.

### 5.1 Departamentos e secretarias

1. **D1. O que cada relatório conta.** Hoje, no fim do mês, a UMADESPA da congregação Vila Nova entrega o quê? Por exemplo: quantos
   jovens, quantos cultos e eventos, quantas conversões, quanto entrou de mensalidade e de oferta.
   Opções: as mesmas planilhas de cada departamento que o sistema antigo copiou em janeiro de 2026 / mudou, o senhor manda o modelo novo /
   um modelo só, igual para todos.
2. **D2. De quanto em quanto tempo e até quando.** Opções: todo mês, até o dia 10 do mês seguinte / todo mês, sem prazo fixo / a cada
   trimestre.
3. **D3. Quem preenche e quem confere.** Por exemplo: o líder local da UMADESPA preenche; antes de valer, alguém confere? Opções: só o
   líder geral do departamento confere (pode devolver com o motivo) / o dirigente da congregação e depois o líder geral / ninguém confere,
   a Geral só recebe.
4. **D4. O dinheiro vem junto?** Em 03/12 o senhor decidiu que todo o dinheiro fica nas contas da Geral e que a Tesouraria Geral lança no
   centro de custo do departamento. Exemplo: a mensalidade dos jovens da Vila Nova (R$ 150,00 no mês). Opções: o relatório só informa o
   valor e a Tesouraria lança e confere / o relatório conferido já lança sozinho no centro do departamento / o relatório não fala de
   dinheiro. E a lista com o nome de quem pagou a mensalidade: continua, ou basta o total?

### 5.2 Revistas da EBD

1. **R1. Quem pede e como.** Na congregação Vila Nova, quem faz o pedido? Pede por classe (adultos 12, jovens 8, juniores 5) ou o total de
   cada revista da congregação? Opções: o superintendente da EBD local, o total por revista / o superintendente, por classe / o dirigente
   ou a secretaria da congregação.
2. **R2. Quando.** Opções: uma vez por trimestre, com prazo que a Geral marca (por exemplo, até o dia 15 do mês anterior ao trimestre) /
   sem prazo, a Geral fecha quando manda à editora. E quando é o próximo pedido?
3. **R3. Como se paga.** Exemplo: a Vila Nova pediu 25 revistas a R$ 12,00 = R$ 300,00. Opções: paga à Geral (Pix na conta geral ou dinheiro
   no caixa da Geral) antes do pedido sair, e entra no centro de custo da EBD / paga à Geral quando as revistas chegam / paga direto à
   editora. O preço para a congregação é o mesmo da editora, ou tem acréscimo (frete)?
4. **R4. Quem junta e entrega.** Opções: a superintendência geral da EBD junta e manda à editora / a Secretaria Geral / a Tesouraria Geral.
   E a entrega: as revistas chegam na Sede administrativa e cada congregação busca?

### 5.3 Respostas dele às revistas (18/12/2026)

- **R1:** pedem o superintendente da EBD local, o dirigente ou a secretaria local (qualquer um dos 3). O pedido é **por revista**, não por
  classe (as classes se dividem demais): tantas de adulto aluno, tantas de adulto professor, e assim por diante.
- **R2:** uma vez por trimestre, com prazo. O ciclo: no mês 1 a congregação recebe as revistas e junta o dinheiro; no mês 2 termina de
  pagar e faz o pedido do trimestre seguinte; no mês 3 a Geral junta tudo, manda à editora, a editora entrega e a Geral distribui no fim
  do mês 3. Repete.
- **R3:** a congregação paga **depois** de receber, em até **60 dias** do recebimento, à Geral.
- **R4:** quem junta e manda à editora é a **Superintendência Geral da EBD** ou a **Secretaria Geral**. Quem recebe os pagamentos é a
  Superintendência; a **Tesouraria Geral só confirma** o recebimento.
- Sem pergunta (o simples): um preço por revista, que a Geral cadastra no trimestre.

### 5.4 Respostas dele aos departamentos (18/12/2026)

- **D1:** as mesmas planilhas que ele enviou (as de janeiro de 2026). A diferença: o que o sistema sabe vem sozinho (por exemplo, quantos
  jovens são congregados, membros sem comunhão e com comunhão). O resto a pessoa anota. O que é "estado" (os cultos que não mudaram, o
  número de contribuintes da mensalidade) vem do mês anterior; ela só confere o que variou e envia, sem redigitar tudo.
- **D2:** todo mês, até o dia **10** do mês seguinte.
- **D3 (as chancelas):** qualquer instância pode preencher, na sua esfera (local, área ou geral); quem preencheu primeiro define quem
  confere. No local, o dirigente ou o líder do departamento preenche e envia (com o comprovante, se tiver dinheiro); depois de enviar, o
  local **não edita mais**. A área pode editar **enquanto estiver no prazo**; a Geral pode confirmar ou editar enquanto estiver no prazo.
  Depois vai à **Secretaria Geral**, que faz a conferência simples (financeira e de erros); aceito, **ninguém muda mais**. Se a área
  preencheu, o local não edita nem confere: vai direto à Geral. Se a Geral preencheu, só a Secretaria Geral mexe. As janelas têm tempo
  marcado, para não virar bagunça.
- **D4:** o relatório informa o valor consolidado: o que foi para a Geral e o que ficou no local. O repasse à Geral (ex.: R$ 50,00) vai com
  a **foto do comprovante** (ou o anexo); a Tesouraria confere depois do prazo e, conferido, o valor **lança sozinho** no centro de custo do
  departamento. O que ficou no local só entra na conta se a pessoa marcar que está na conta da igreja; senão fica só como informação.
  **Sem nomes de contribuintes:** o que vale é o comprovante (um comprovante de R$ 100,00 do líder basta, mesmo que 10 pessoas tenham
  dado R$ 10,00).

### 5.5 A ordem, decidida por ele (18/12/2026)

- **Departamentos primeiro.** As revistas são um complemento da Secretaria da EBD, que é uma das secretarias: entram anexadas a ela, depois.
- **Prazo apertado:** a 2ª leva do Financeiro e da Estrutura sai **ainda em dezembro**, para os departamentos saírem **em janeiro**.
- **Base para o desenho:** os protótipos antigos na raiz, `relatorios-departamentos/` (o modo de preencher ficou bom, mas misturava as
  coisas e dava muito erro) e `chamada-ebd/` (o núcleo dos pedidos de revista e a coordenação da EBD). Só ideias; nada de código (regra do
  `REFERENCIAS.md`). As planilhas de Excel não mudaram, mas não é preciso seguir à risca: é digital, não planilha.
- **Conquistas** (medalhas para aluno e professor da EBD, também por relatório): para o futuro, das últimas coisas.

## 6. Próximos passos

1. Feito em 18/12: as 8 respostas e a ordem.
2. Os estudos vão para `docs/decisoes/` e os processos para `docs/processos/`, já com as respostas; as issues #194 e #195 ganham o tempo
   real.
3. A rodada de desenho das telas, departamentos primeiro.
4. A construção em janeiro, depois da 2ª leva do Financeiro e da Estrutura (que passa para dezembro).
