# Sistema de Gestão da IEADESPA: o lançamento de 01/01/2027

> Documento de gestão do projeto, no modelo das Regras de Gestão de Projetos (Seção 9.1), que valem desde 01/12/2026.
> **Validado pelo responsável em 01/12/2026.** Escrito em linguagem simples para ele. O plano do dia a dia continua em
> [`plano/plano-ate-01-01-2027.md`](plano/plano-ate-01-01-2027.md); o diagnóstico está em
> [`DIAGNOSTICO.md`](DIAGNOSTICO.md); as mudanças de escopo, em [`gestao/MUDANCAS.md`](gestao/MUDANCAS.md).

## Status atual (17/12/2026)

- Fase: Execução
- % concluído: cerca de 78% (estimativa)
- Próximo marco: Membros na produção — 18/12/2026
- Atrasos / alertas: em 16/12 foram à produção o Financeiro no celular (#163, PR #171), o conserto do teste de telas (#115, PR #175, que voltou a ficar verde) e as provas do Financeiro (#168, PR #178). Em 17/12, a Estrutura (#87, PR #177), as rotas da API (#99, PR #179), o cabeçalho do site (#101 e #140, PR #180) e o conserto do e2e-216 (#181, PR #184). Com isso, os 3 módulos do lançamento (Membros, Financeiro e Estrutura) estão na produção. À tarde foram também o reabrir do mês (#159, PR #176), o falso vermelho do teste de telas (#183, PR #188), a base do e2e-83 (#185, PR #186) e o conserto do Mudar de área que travou a produção (#197, PR #199). Em 17/12 ele não conseguiu lançar um dízimo: na produção não há bloco de recibo cadastrado e nada de 2026 entra (a virada); a tela vai passar a explicar isso (#187, PR #193, em correção depois do portão). Em andamento: o juntar fichas (#141, PR #189, em correção depois da 2ª reconferência), a Estrutura no celular (#163, PR #190, teste de telas rodando), os rollbacks da API (#200) e as despesas da congregação (#137, em janeiro). Em 18/12 começa o estudo dos departamentos e da EBD (#194, #195). O ensaio da importação (#79) é a última tarefa do mês (28/12); a importação real é em 30/12. Desde 17/12, 3 agentes ao mesmo tempo (ordem dele).
- IDP: a medir no 1º marco | IDC: a medir no 1º marco

O desenho das telas terminou: a rodada 36, de 27/11, foi a última de telas novas. Nada do escopo do lançamento está
ainda na produção: Membros, o Financeiro novo e a Estrutura estão na homologação ou em construção. Os indicadores de
prazo e de custo começam a ser medidos com o registro de tempo de [`gestao/TEMPO.md`](gestao/TEMPO.md).

**Os atrasos e os alertas, um por um:**

1. **O login com senha própria (#120) entrou no caminho crítico.** A parte 3 está na produção desde 01/12; o login
   novo, decidido por ele em 03/12, tem de estar na produção antes de os membros entrarem (16 a 18/12). Em 03/12 passou
   na reconferência do portão; faltam 3 correções, a homologação, o teste dele no celular e o pull request.
2. **Menos agentes que a conta do plano.** O plano supõe 3 construtores todos os dias (seção 2). Desde 26/11 são 2
   agentes ao mesmo tempo (decisão dele, por causa da cota); desde 02/12, os dois são construtores, e o revisor entra no portão. O próprio plano diz quem
   atrasa primeiro: a **Estrutura**, que pode passar para fevereiro. O dia 1º não muda.
3. **Depende do responsável:** a resposta da rodada 36 (a F6 da Estrutura), a conferência do Financeiro na homologação e o OK para o ensaio de 05/12 (veja a dúvida
   sobre dado real no teste, no diagnóstico).
4. **O revisor de fora está desligado até janeiro.** Em dezembro, a qualidade fica só com o revisor do portão.
5. **O teste de restauração do banco foi feito em 09/12/2026** (#89), antes da importação grande: a cópia ficou no ar
   em cerca de 49 minutos e todas as tabelas bateram com a produção. O próximo vence em **09/03/2027**.

### Como foi feita a conta do % concluído

Cada pacote da EAP recebeu um peso pelo tamanho do trabalho e uma estimativa de quanto já está pronto. É uma
estimativa honesta, não uma medida: a medida virá com o registro de tempo (estimado × real).

| Pacote | Peso | Pronto | Conta |
| --- | --- | --- | --- |
| 1. Desenho das telas (rodadas até a 36) | 15 | 100% | 15 |
| 2. Login e acesso (partes 1 a 3 e a senha própria, #120) | 10 | 90% | 9 |
| 3. Membros (fichas, importação, arrolamento, saída com carta) | 25 | 80% | 20 |
| 4. Financeiro, 1ª leva (a entrada do dinheiro e os centros de custo) | 20 | 70% | 14 |
| 5. Financeiro, 2ª leva (janeiro, antes do 1º fechamento) | 10 | 0% | 0 |
| 6. Estrutura e Configurações (construção) | 15 | 25% | 3,75 |
| 7. Implantação (importação real, acessos, treinamento, produção) | 5 | 5% | 0,25 |
| **Total** | **100** | | **≈ 62, arredondado para "cerca de 60%"** |

## Termo de abertura

- **Entidade:** Igreja Evangélica Assembleia de Deus Ministério do Seta (IEADESPA), Parauapebas/PA.
- **Objetivo:** pôr a Igreja para trabalhar no sistema próprio a partir de **01/01/2027**, com **Membros** (todo o povo
  importado do sistema pago), o **Financeiro** (a entrada do dinheiro e os centros de custo dos departamentos e das
  secretarias) e, no fim de janeiro, a **Estrutura** (congregações, áreas, cargos e o acesso pelo cargo).
- **Justificativa:** nas palavras do responsável, "hoje a maior deficiência nossa é a gestão disso" (as entradas, os
  repasses, o rateio, as saídas e o tesouro). O cadastro de membros está num sistema pago, que se quer deixar; as telas
  antigas do sistema próprio "não prestam para um ser humano usar". A FASE 10 refaz as telas e põe ordem na casa.
- **Responsável pela entidade:** o Presidente da IEADESPA (aprova o escopo, as telas e cada ida à produção).
- **Responsável técnico:** o operador do computador do projeto, que coordena os agentes do Claude Code (construtor,
  desenhista e revisor) pelas regras da bancada. O nome fica registrado pelo responsável, fora deste repositório público.
- **Data de início:** o sistema existe desde 31/08/2026 (o primeiro commit). Esta etapa, a FASE 10 e o lançamento,
  começou em **11/11/2026**.
- **Data prevista de término:** **31/01/2027** (a Estrutura na produção). O lançamento de Membros e do Financeiro é em
  01/01/2027; a 2ª leva do Financeiro fica pronta antes do 1º fechamento do mês, no começo de fevereiro.

### Indicadores de sucesso e linha de base (Seção 17)

Medir de novo 30, 90 e 180 dias depois da entrega, em `docs/gestao/RESULTADOS.md`.

| Indicador | Linha de base (antes do sistema novo) | Meta (proposta, a validar por ele) |
| --- | --- | --- |
| Pessoas do sistema pago que entraram no sistema novo | a contar no ensaio de 05/12 (o total de fichas da planilha) | 100% na importação de 16 a 18/12, sem ficha perdida |
| Cadastros feitos fora do sistema novo depois da importação | hoje 100% no sistema pago | 0 (decisão dele: depois de 16 a 18/12, tudo no sistema novo) |
| Custo mensal de todo o Azure | R$ 322,76 de 22/10 a 21/11/2026 (Cost Management) | dentro do teto dele, R$ 450 por mês |
| Velocidade das telas | 579 de 629 pedidos abaixo de 0,2 s com a massa grande (raio-x de 17/11/2026, [`pesquisa/raio-x-velocidade-2026.md`](pesquisa/raio-x-velocidade-2026.md)) | todas as telas de Membros e do Financeiro abaixo de 0,2 s |
| Abertura do aplicativo no celular | 5,7 s na 1ª abertura e 3,2 s nas seguintes (raio-x de 17/11/2026) | a medir de novo depois do lançamento |
| Comprovantes de Pix enviados pelo sistema (não mais pelo telefone) | 0% (hoje vão pelo telefone) | 100% das congregações em janeiro |
| Recibos do dízimo digital ligados a um recibo do bloco ou excluídos com motivo | não existe hoje | 100% antes de fechar o repasse |
| Tempo para fechar o mês | a medir em dezembro, no jeito de hoje | menor que a linha de base, a partir do 1º fechamento (fevereiro) |
| Pessoas usando o sistema | 2 pessoas (a fase de teste) | secretarias, tesourarias e o Conselho Fiscal com acesso em 01/01 |

## Escopo

**Dentro do escopo (até o lançamento e janeiro):**

- **Membros:** as fichas, o cadastro, completar e juntar fichas, a transferência, as carteirinhas, a "Minha vida", o
  arrolamento, a saída pelo aplicativo com a carta em PDF e o QR, e a **importação única** do sistema pago (16 a 18/12).
- **Financeiro, 1ª leva (01/01):** os blocos e as folhas, lançar dízimos e ofertas, o dízimo digital, o repasse, o caixa
  único e o recibo, o saldo de cada congregação, os saldos de abertura e **os centros de custo dos departamentos e das
  secretarias** (o saldo que veio de dezembro e o lançar das entradas e das saídas de cada um, pela Tesouraria Geral).
- **Financeiro, 2ª leva (janeiro):** o rateio, o tesouro e as saídas, o mural, a auditoria e o fechamento do mês, os
  relatórios e o contador.
- **Estrutura e Configurações (fim de janeiro):** congregações, áreas, cargos (vários cargos por pessoa, cada um no seu
  nível), o cargo vago e o acesso automático pelo cargo. Até lá, o acesso é dado pelas telas de hoje.
- **O login** (a parte 3 dos ajustes de acesso), que o lançamento usa.

**Fora do escopo (até o lançamento; ordem dele de 26/11/2026):**

- Departamentos e Secretarias como módulo (relatórios, a tesouraria de cada um): o desenho começa depois de 01/01.
- Os módulos 4 a 22 da ordem fixa (EBD, Calendário, Escalas, Eventos, Vida Eclesiástica e os demais).
- As partes antigas fora dos 3 módulos, salvo correção de defeito já achado (veja o diagnóstico).
- Importação complementar depois de 16 a 18/12 (decisão dele de 26/11/2026).
- O ano de 2026 no Financeiro novo: dezembro fecha no jeito antigo; o novo começa em janeiro com os saldos de abertura.
- O "afastar do cargo" (reprovado como ideia em 27/11/2026).
- O site e o painel de conteúdo continuam como estão.

Pedido novo fora daqui vira item no backlog e, se mudar o escopo, uma linha em [`gestao/MUDANCAS.md`](gestao/MUDANCAS.md).

## EAP (entregas)

1. Gestão do projeto
   - 1.1 Plano até 01/01, conferido toda sexta-feira
   - 1.2 Documentos de gestão (este, o diagnóstico, as mudanças, o tempo, as retrospectivas)
   - 1.3 Backlog no GitHub (issues e marcos), com o arquivo local gerado dele
2. Desenho das telas (concluído)
   - 2.1 Membros e Financeiro (até a rodada 31)
   - 2.2 Estrutura (rodadas 32 a 36)
3. Login e acesso
   - 3.1 Parte 3 dos ajustes (a correção pedida pelo portão, a passada na homologação, o OK dele, a produção)
4. Membros
   - 4.1 A saída com a carta (rodadas 29 e 31)
   - 4.2 O importador e o ensaio no tamanho real (05/12)
   - 4.3 A conferência dele na homologação (08 a 12/12)
   - 4.4 A ida à produção e a importação única (16 a 18/12)
5. Financeiro, 1ª leva
   - 5.1 Parte 3: lançar dízimos e ofertas
   - 5.2 Parte 4: o dízimo digital
   - 5.3 Parte 5: o repasse e o recibo do repasse
   - 5.4 Parte 6: o caixa único e o recibo
   - 5.5 Parte 7: o saldo de cada congregação e os saldos de abertura
   - 5.6 Os centros de custo dos departamentos e das secretarias
   - 5.7 A conferência dele (15 a 19/12) e a produção (até 28/12)
6. Financeiro, 2ª leva (janeiro)
   - 6.1 Partes 8 a 13: rateio, tesouro e saídas, mural, auditoria e fechamento, relatórios, contador
7. Estrutura e Configurações
   - 7.1 Construção (de meados de dezembro a janeiro)
   - 7.2 Homologação (perto de 20/01) e produção (perto de 31/01)
8. Implantação
   - 8.1 A lista de quem recebe acesso no dia 1º (até 20/12)
   - 8.2 O treinamento das secretarias e das tesourarias
   - 8.3 O fim do contrato do sistema pago (até 28/12)
   - 8.4 Os saldos de 31/12, lançados pela Tesouraria e confirmados pelo Conselho Fiscal

## Cronograma / Marcos

A tabela abaixo é regerada do GitHub (milestones) por `C:/MCP/bancada/gestao/sincronizar-backlog.mjs`. Não edite à mão
o trecho entre as marcas: mude o marco no GitHub e rode o script.

<!-- marcos:inicio -->
| Marco | Entregas | Data prevista | Data real | Status |
| --- | --- | --- | --- | --- |
| Membros na produção | O Membros novo e a importação de todo o povo (16 a 18/12) | 18/12/2026 | — | 26 de 32 tarefas feitas |
| Congelamento | Desde 20/12, só correção | 20/12/2026 | — | 7 de 8 tarefas feitas |
| Ensaio da importação | A importação do sistema pago no tamanho real, no banco da nuvem | 28/12/2026 | — | 1 de 2 tarefas feitas |
| Financeiro, 1ª leva | A entrada do dinheiro na produção, com o OK dele | 28/12/2026 | — | 6 de 7 tarefas feitas |
| Lançamento | Membros com todo o povo e a entrada do dinheiro no ar | 01/01/2027 | — | 13 de 16 tarefas feitas |
| Departamentos e EBD: estudo e desenho | Os relatórios dos departamentos e das secretarias e os pedidos de revistas da EBD: o estudo de viabilidade, as perguntas dele e o desenho das telas (ordem dele de 17/12/2026: começar em 18/12). A construção vem depois, em marco próprio. | 14/01/2027 | — | 0 de 2 tarefas feitas |
| Financeiro, 2ª leva | O resto do Financeiro, antes do 1º fechamento (começo de fevereiro): o rateio, o tesouro e as saídas, a folha do mural, os relatórios e o contador (plano até 01/01, seção 1). Ordem dele de 04/12/2026: construir já. | 30/01/2027 | — | 3 de 4 tarefas feitas |
| Membros, 2ª leva | O que do Membros fica para depois do lançamento (decisão de 08/12/2026) | 30/01/2027 | — | 2 de 8 tarefas feitas |
| Estrutura e Configurações | Os perfis por cargo, a Estrutura e as Configurações na produção | 31/01/2027 | — | 2 de 8 tarefas feitas |
<!-- marcos:fim -->

As datas de "vai ou não vai" e o plano B de cada uma estão no plano, seção 4: se o ensaio de 05/12 falhar, há 10 dias
até a importação grande; se a 1ª leva do Financeiro não estiver inteira na homologação de 15 a 17/12, o dia 1º entra só
com o Membros e o Financeiro entra até 15/01, sem perder nada (o papel de janeiro é lançado depois).

### As semanas até o lançamento (aprovadas por ele em 01/12/2026)

Com 2 agentes (um construtor e um revisor), o prazo é apertado. Se faltar tempo, o primeiro a passar para janeiro são
os centros de custo (#86), pelo plano B: o lançar de janeiro até 10/01.

| Semana | O que entra |
| --- | --- |
| 1 (01 a 06/12) | O login: a conferência final e a ida à produção (#76, #77); o ensaio da importação em 05/12, com massa de mentira do mesmo tamanho (#79); o teste de restauração do banco (#89); começa a saída do rol com a carta (#78) |
| 2 (07 a 13/12) | Termina a saída do rol (#78); a revisão do Membros inteiro (#80); a conferência de acesso tabela por tabela (#90); o alerta do Azure (#95) |
| 3 (14 a 20/12) | O Membros na produção (15 a 18/12) e a importação real; o treinamento a partir de 15/12, com o manual curto (#94); a lista de quem recebe acesso até 20/12 (#93); o congelamento em 20/12; o Financeiro: a tela de lançar e o dízimo digital (#81, #82) |
| 4 (21 a 27/12) | O Financeiro: o repasse, o caixa único e os saldos (#83 a #85); a correção do Financeiro e os dois fatores (#91, #92) |
| 5 (28/12 a 01/01) | O Financeiro na produção em 28/12; os saldos de abertura em 31/12; os centros de custo (#86, plano B até 10/01); o lançamento em 01/01/2027 |

## Orçamento

Os números abaixo são os que estão escritos nas medições do projeto, cada um com a sua data. O que não tem número
escrito fica "a levantar"; nenhum valor foi calculado ou suposto aqui.

| Item | Custo mensal | Custo anual | Observação |
| --- | --- | --- | --- |
| Todo o Azure (medido) | R$ 322,76 (de 22/10 a 21/11/2026) | a projetar | Cost Management. **Teto dele: R$ 450 por mês, duro** (17/11/2026) |
| Banco da produção (Azure SQL, nível Basic) | R$ 32,16 (de 22/10 a 21/11/2026) | a projetar | preço fixo de tabela anotado: cerca de R$ 30,50 por mês |
| Banco da homologação (serverless, pausa sozinho) | R$ 113,28 (de 22/10 a 21/11/2026) | a projetar | sobe com os testes |
| Banco do painel do site (PostgreSQL B1ms) | R$ 0,00 (de 22/10 a 21/11/2026) | a projetar | provável oferta gratuita, que acaba um dia; preço de tabela anotado: cerca de R$ 137 por mês |
| Plano do painel do site (App Service B1) | R$ 75 a 102 (de 16/09 a 16/10/2026) | a projetar | medição antiga |
| Azure Functions | R$ 62 (de 16/09 a 16/10/2026) | a projetar | medição antiga |
| Static Web Apps Standard (2) | R$ 14 cada (de 16/09 a 16/10/2026) | a projetar | medição antiga |
| Picos (assembleia, EBD de domingo) | por hora, só no dia | — | subir o banco só por hora: cerca de R$ 1,30 por hora no S3 (estimativa anotada) |
| Assinatura do Claude (plano de organização sem fins lucrativos) | a levantar | a levantar | o revisor de fora usa os créditos mensais de API do plano, que vencem todo mês |
| Sistema pago de membros (sai) | a levantar | a levantar | fim do contrato até 28/12, para não pagar os dois |
| Domínio | a levantar | a levantar | — |
| Horas de trabalho | a medir | a medir | registro estimado × real em `gestao/TEMPO.md` |

O alerta de orçamento do Azure (`ieadespa-teto-mensal`) estava em R$ 650 por mês em 17/11/2026 (a conferir), acima do teto de R$ 450: veja o
diagnóstico. O mapa de custos com os limites e a projeção de 12 e 24 meses (Seção 19) ainda não existe.

## Riscos

| Risco | Probabilidade | Impacto | Resposta | Responsável |
| --- | --- | --- | --- | --- |
| A cota de uso do Claude acaba sem aviso e os agentes param | Alta | Médio | uma semana de folga nas datas (20 a 28/12); ponto de salvamento a cada 30 minutos; os diários dos agentes | operador técnico |
| A importação no tamanho real falha no banco da nuvem | Média | Alto | o ensaio cedo, em 05/12; plano B: o Membros fica mais um mês no sistema pago | operador técnico |
| A 1ª leva do Financeiro não fica pronta a tempo | Média | Médio | plano B: o Financeiro entra até 15/01; o papel de janeiro é lançado depois | operador técnico |
| A agenda do responsável no fim do ano atrasa as conferências | Média | Alto | duas conferências por semana marcadas (terça e sexta, cerca de 1 hora) | responsável |
| Achado grave do revisor tarde demais | Média | Alto | o congelamento em 20/12; o revisor do portão em toda parte | operador técnico |
| Só 2 agentes ao mesmo tempo (o plano supõe 3) | Alta | Médio | a Estrutura escorrega para fevereiro, sem mexer no dia 1º | responsável |
| Saída de quem mantém o sistema (quantas pessoas sabem operar: não conferido) | Média | Alto | documento de continuidade (a fazer, na bancada privada), segundo administrador nos serviços | responsável |
| Perda de dados | Baixa | Alto | cópias automáticas do Azure; teste de restauração a cada 3 meses (o último em 09/12/2026, em cerca de 49 minutos; o próximo até 09/03/2027); cópia antes de toda migração na produção | operador técnico |
| Fim da oferta gratuita do banco do painel do site | Média | Médio | já anotado o preço de tabela; entra no mapa de custos | operador técnico |
| O custo do Azure passa do teto de R$ 450 | Baixa | Médio | alerta de orçamento ajustado ao teto; subir o banco só por hora nos picos | operador técnico |
| Troca de diretoria | Baixa | Alto | contas em nome da IEADESPA, com dois administradores (a conferir) | responsável |
| Dado pessoal exposto (o repositório é público) | Baixa | Alto | segredos só no SOPS com Age; o revisor do portão olha a LGPD; detalhe de segurança só na bancada privada | operador técnico |

## Partes interessadas

| Nome/Papel | Interesse | Como comunicar |
| --- | --- | --- |
| Presidente (responsável pela entidade) | aprova o escopo, as telas e cada produção; quer a gestão do dinheiro em ordem | o formulário de perguntas, a página de propostas, a homologação e este documento |
| Secretaria Geral | o cadastro, a importação, as carteirinhas | treinamento em dezembro; conferência na homologação |
| Tesouraria Geral | a entrada do dinheiro, os repasses, os centros de custo, os saldos de abertura | treinamento em dezembro; conferência na homologação (15 a 19/12) |
| Conselho Fiscal | confirmar os saldos, auditar e fechar o mês | acesso de leitura no dia 1º; confirma os saldos de 31/12 no começo de janeiro |
| Secretarias e tesourarias das congregações | lançar a partir dos blocos de papel; o cadastro da congregação | treinamento e o acesso por papel no dia 1º |
| Dirigentes e pastores de área | ver a congregação e a área | o acesso pelo cargo, no fim de janeiro |
| Membros | a "Minha vida", os próprios dízimos, a carta de mudança | pelo aplicativo, depois da importação |
| Contador | a planilha anual no formato da ITG 2002 | na 2ª leva do Financeiro |
| Colaboradores do repositório público | entender o código e as regras | README, CLAUDE.md, o plano e este documento |
| Fornecedores (Azure; o sistema pago, que sai) | contrato e cobrança | o responsável; o fim do contrato do sistema pago até 28/12 |

## Plano de manutenção

- **Responsável:** o Presidente decide; o operador técnico executa, com os agentes, pelas regras da bancada. Quem é o segundo
  administrador de cada serviço não foi conferido (veja o diagnóstico).
- **Rotina de backup:** a cópia automática do Azure SQL (restauração a um ponto no tempo, a qualquer minuto dos últimos
  7 dias). Teste de restauração a cada 3 meses, registrado em `HOMOLOGACAO.md` (o último: 09/12/2026; o próximo: até
  **09/03/2027**). Cópia do banco antes de toda migração na produção (decisão de 01/12/2026).
- **RPO de 24 h e RTO de 48 h** (decisão dele, 01/12/2026): se o banco quebrar, perde-se no máximo 1 dia de lançamentos
  (RPO, o quanto se pode perder) e o sistema volta em até 2 dias (RTO, o tempo para voltar). O teste de 09/12/2026
  (issue #89) mostrou que cabe com folga: a cópia ficou no ar em cerca de 49 minutos e todas as 374 tabelas bateram com
  a produção.
- **Rotina de atualização de dependências:** o Dependabot, toda semana, para o site e para as Actions do GitHub. O
  servidor (`api/`) e as telas novas (`front/`) ainda não entram nessa rotina (veja o diagnóstico).
- **Revisão periódica:** o plano até 01/01 é conferido toda sexta-feira; este documento, a cada marco; o diagnóstico, a
  cada trimestre.
