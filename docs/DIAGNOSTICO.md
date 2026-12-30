# Diagnóstico do repositório (Regras de Gestão, Seções 10 e 22)

> Feito em 01/12/2026, só com leitura do código da `main` (`db73ddfd`) e dos documentos do plano. Para cada item: o
> que já existe (com o arquivo como prova), o que falta e a prioridade (MoSCoW: **must** = antes do lançamento,
> **should** = deveria, **could** = pode esperar, **wont** = não agora).
>
> **Segurança: 12 lacunas de segurança, detalhe na bancada privada.** O inventário de dados e a matriz de acesso também
> estão lá, como esboço, porque o repositório é público.
>
> Um aviso honesto: "existe no código" não quer dizer "está em uso". Boa parte do sistema antigo (FASES 0 a 9) foi
> construída a partir do Regimento Interno, que não foi aprovado, e a produção hoje tem só 2 pessoas usando (fase de
> teste).

## Parte 1 — Seção 10 (gestão do projeto)

| Pergunta | O que já existe (prova) | O que falta | Prioridade |
| --- | --- | --- | --- |
| Existe termo de abertura e escopo? | **Sim, desde hoje:** [`PROJETO.md`](PROJETO.md). Antes, o escopo estava espalhado no plano ([`plano/plano-ate-01-01-2027.md`](plano/plano-ate-01-01-2027.md), seção 1) e nas decisões do [`README.md`](../README.md) | A validação do responsável | must |
| Existe cronograma com início, marcos e término? | O plano semana a semana até 01/01 (seção 3) e as datas de "vai ou não vai" (seção 4); os 6 marcos no GitHub, com data | Os indicadores de prazo (IDP e IDC) a medir no 1º marco | must |
| Em que fase o projeto está de fato? | **Execução.** O desenho terminou (rodada 36, 27/11); a construção está na homologação e nos ramos. Nada do escopo do lançamento está na produção | — | — |
| Existe backlog priorizado e com estimativas? | Desde hoje, as issues #76 a #88, com estimativa e prioridade; antes, só o plano e os diários dos agentes | Rodar o sincronizador (`docs/gestao/BACKLOG.md`); as issues novas do plano de correção, depois do sim dele | must |
| Há código duplicado entre os repositórios? | Não conferido entre os repositórios (asaf e comep são sistemas à parte, em Postgres). Dentro deste: as telas antigas (`app/`) e as novas (`front/`) convivem de propósito até a troca | Conferir os conceitos comuns da Seção 7 (cadastro de pessoas, centros de custo, permissões) com a bancada; apagar a tela antiga quando a nova for à produção | could |
| Há funções sem viabilidade demonstrada ou sem uso? | **Sim, muitas.** Os módulos das FASES 0 a 9 (orçamento anual, PDQ, patrimônio, assembleia, EBD, menores, crise, AFM, seminário e outros) estão no código, com testes, mas quase sem uso real; o próprio plano diz que o orçamento, o PDQ, o patrimônio e a imunidade "ainda não existem na prática". Não há pasta `docs/decisoes/` com estudo de viabilidade | Depois do lançamento: uma lista dos módulos com o uso real e a decisão (manter, esconder ou tirar), porque cada módulo parado ainda custa manutenção e testes | could |
| Existe contabilidade gerencial? | **No Financeiro antigo:** plano de contas (`sql/migrations/048_plano_contas.sql`), orçamento anual com orçado × realizado e fluxo projetado (`056_orcamento_anual.sql`), conciliação (`045`, `063`, `066`), campanhas (`050`). **No Financeiro novo:** os centros de custo dos departamentos e das secretarias entram na 1ª leva (issue #86) | Recursos com destinação específica, separados dos livres (não achei); custo por atividade; indicadores para a diretoria; registro de trabalho voluntário (ele decidiu que não entra no contador) | should (depois de 01/01) |
| Algum módulo usa métodos quantitativos (PO)? | As escalas existem (`api/shared/escalas.js`) por regra simples; os relatórios "Monte o seu gráfico" estão aprovados para a 2ª leva | Estatística descritiva nas telas de gestão (totais, médias, tendência); otimização só se o ganho justificar | could |
| Existe plano de manutenção e responsável? | Desde hoje, no [`PROJETO.md`](PROJETO.md); o teste de restauração em [`HOMOLOGACAO.md`](../HOMOLOGACAO.md) | O RPO e o RTO escritos; o segundo administrador de cada serviço; o documento de continuidade (vai na bancada privada) | must (RPO/RTO); should (o resto) |
| Quais limites de planos gratuitos estão em uso e qual a folga? | O banco da produção no nível Basic tem tamanho máximo de 2 GB; o banco do painel do site está numa provável oferta gratuita; o revisor de fora usa créditos mensais que vencem | O mapa de custos e limites (`docs/gestao/CUSTOS-INFRA.md`) com o % de uso e a projeção; medir o tamanho do banco no ensaio de 05/12 | should (medir no ensaio: must) |

## Parte 2 — Seção 22 (segurança, controles, continuidade)

| Pergunta | O que já existe (prova) | O que falta | Prioridade |
| --- | --- | --- | --- |
| Existe inventário de dados pessoais com finalidade e base legal? | No sistema: o catálogo de retenção com a base legal (`sql/migrations/012_lgpd_auditoria_encarregado.sql`, `084_lgpd_base_legal_retencao.sql`), a ROPA (`api/GestaoRopa`), o consentimento (`api/GestaoConsentimentoLGPD`) e os pedidos do titular (`api/MeusDadosLGPD`, `api/ExecutarExclusaoLGPD`) | O documento: esboço na bancada privada, a validar com ele e com apoio jurídico | should |
| Todas as tabelas com dados pessoais têm política de acesso? | No SQL Server, a política é a conferência de escopo em toda rota: `api/shared/escopoRotas.js` (usado por 136 rotas) | Detalhe na bancada privada | — |
| Há segredos expostos no código ou no histórico? | O fluxo SOPS com Age (`.sops.yaml`, [`SECRETS.md`](../SECRETS.md)) | Detalhe na bancada privada | — |
| Existe segregação de funções e alçadas no Financeiro? | **No antigo:** quem pede o pagamento não aprova, e as alçadas por valor (`api/GestaoSaidas/index.js`, `sql/migrations/052_saidas_contas_a_pagar.sql`, `061_patrimonio_alcadas_depreciacao.sql`). **No novo:** a Tesouraria lança os saldos de abertura, que valem na hora e se corrigem com estorno (decisão de 29/12/2026); a congregação liga o dízimo digital e a Geral fecha o repasse | A tabela de alçadas por cargo, com os valores decididos por ele, para as saídas da 2ª leva | should (janeiro) |
| Existe trilha de auditoria imutável e bloqueio de períodos fechados? | A trilha com cadeia de hash e ancoragem externa (`api/shared/auditoria.js`, `sql/migrations/062_auditoria_compliance_indicadores.sql`); a regra dele do mês fechado (só reabre por voto do Conselho Fiscal, com a autorização do Ministério) está no plano da fase 10 | O fechamento do mês no Financeiro novo é da 2ª leva (janeiro). Os limites da trilha estão na bancada privada | should (janeiro) |
| Contas e serviços em nome da entidade, com dois administradores? | Não conferido | Conferir com ele (a lista fica na bancada privada) | should |
| Existe `CONTINUIDADE.md` e `LICENSE`? | O [`LICENSE`](../LICENSE) existe (todos os direitos reservados à IEADESPA). O `CONTINUIDADE.md` não existe; pela adaptação da IEADESPA, ele mora na bancada privada | O documento de continuidade; o termo de cessão de quem desenvolve | should |
| RPO e RTO definidos e restauração testada em até 3 meses? | O teste de restauração de 13/09/2026, registrado em [`HOMOLOGACAO.md`](../HOMOLOGACAO.md) (levou de 35 a 40 minutos) | O RPO e o RTO escritos; **o próximo teste até 13/12/2026**; uma cópia fora do Azure (a regra 3-2-1); a exportação de tudo em formato aberto (hoje só a planilha de pessoas, `api/ExportarPessoas`) | must (RPO/RTO e o teste); could (3-2-1 e a exportação) |
| Os processos foram mapeados (AS-IS e TO-BE) com quem os executa? | O "como é hoje" do dinheiro, contado por ele, está no plano da fase 10 ("A realidade do dinheiro" e "O núcleo"); o desenho aprovado é o "como deve ser" | O mapa foi feito com o responsável, não com os tesoureiros e os secretários; não há `docs/processos/` nem POP | should (o POP de lançar e do repasse antes do treinamento) |
| Existe manual, plano de treinamento e canal de suporte? | O plano marca o treinamento a partir de 15/12 e a lista de acessos até 20/12 | O manual curto por perfil (`docs/manual/`); quem dá o treinamento; o canal de suporte (quem atende, por onde, em que prazo) | should (antes de 01/01) |
| Existem indicadores de sucesso com linha de base? | Desde hoje, no [`PROJETO.md`](PROJETO.md); a velocidade medida em [`pesquisa/raio-x-velocidade-2026.md`](pesquisa/raio-x-velocidade-2026.md) | Medir as linhas de base que faltam (o tempo para fechar o mês, em dezembro) | should |
| Há ambientes de teste e produção separados, sem dados reais em teste? | **Sim:** o banco próprio da homologação com massa fictícia (`api/scripts/semear-homologacao.js`, que se recusa a rodar fora de um banco "homolog") e os testes no banco local (`tools/e2e-localdb/`, 88 roteiros) | A homologação divide o armazenamento de arquivos, o e-mail e o painel do site com a produção ([`HOMOLOGACAO.md`](../HOMOLOGACAO.md)); **o ensaio de 05/12 prevê a planilha real do sistema pago**, o que as regras proíbem em teste (dúvida para ele) | must (o ensaio); could (separar os serviços) |
| Existe mapa de custos e limites com projeção? | Os custos medidos estão nas anotações do projeto e no [`PROJETO.md`](PROJETO.md), seção Orçamento | O `docs/gestao/CUSTOS-INFRA.md` com o % do limite e a projeção de 12 e 24 meses; o alerta de orçamento do Azure estava em R$ 650 em 17/11/2026 (a conferir), acima do teto de R$ 450 | should |
| O sistema apoia estratégia, portfólio e governança? | No código antigo: o PDQ (`api/GestaoPdqPlanos`, `GestaoPdqMetas`, `GestaoPdqProjetos`), as reuniões e a minuta de ata (`api/AbrirReuniao`, `api/MinutaAta`), as enquetes da assembleia | Fora do escopo do lançamento e sem uso real; documentos institucionais com alerta de vencimento não existem | wont (até o lançamento) |
| Foi feita a autoavaliação de maturidade? | Não | O `docs/gestao/MATURIDADE.md` | could (fevereiro) |

### O que já protege o código (as provas)

- **O portão:** o revisor faz uma passada por ramo antes da homologação e outra antes da produção, com os testes
  rodados de verdade ([`CLAUDE.md`](../CLAUDE.md), seção 5). Desde 01/12, o código vai à produção só por pull request.
- **Os testes:** o jest do servidor (`api/shared/__tests__/`) roda antes de cada deploy
  (`.github/workflows/azure-static-web-apps-white-grass-048208e0f.yml`); os roteiros no banco local
  (`tools/e2e-localdb/rodar.sh` e `tudo.sh`); o teste de tela (`.github/workflows/sistema-testes-tela.yml`); a
  varredura de rotas na homologação (`api/scripts/varrer-rotas.js`).
- **Os segredos:** SOPS com Age (`.sops.yaml`, [`SECRETS.md`](../SECRETS.md)); os arquivos de segredo locais ficam no
  `.gitignore`.
- **A homologação:** o ramo `homolog`, com banco próprio e massa fictícia ([`HOMOLOGACAO.md`](../HOMOLOGACAO.md)).
- **O escopo por concessão:** `api/shared/escopoRotas.js` (o nível geral só vale quando o papel global e o escopo
  "todas" estão na mesma concessão; fora do escopo, a resposta é igual a "não existe").
- **A auditoria:** `api/shared/auditoria.js` (cadeia de hash, ancoragem externa).
- **A CSP:** `app/staticwebapp.config.json`, conferida pelo teste `api/shared/__tests__/frontCsp.test.js`.
- **As dependências:** o Dependabot semanal (`.github/dependabot.yml`), hoje só para o site e as Actions.
- **A gestão de versões:** o versionamento semântico (Seção 18.4) ainda não é usado (as versões têm nomes como v10.1 e
  vD.4); o [`CHANGELOG.md`](../CHANGELOG.md) começou em 01/12/2026. A janela de publicação (evitar culto, evento e
  fechamento do mês) ainda não está escrita.

## Plano de correção priorizado

**Aprovado pelo responsável em 01/12/2026**, os 9 itens de antes de 01/01, com as decisões dele no mesmo formulário: o
ensaio de 05/12 com massa de mentira do mesmo tamanho na nuvem de teste (a planilha real só é lida no computador local,
para conferir as colunas); o RPO de 24 h e o RTO de 48 h; até a correção de janeiro, o processo disciplinar só no nível
geral. As issues novas: #89 a #95. As horas são **estimativas** do diagnóstico, não medidas; o real
vai para [`gestao/TEMPO.md`](gestao/TEMPO.md). Quando o item já tem issue, o número está ao lado; os itens novos ficam
sem número, e as issues são criadas depois do sim dele.

### Antes de 01/01 (só o que protege o lançamento)

As lacunas de segurança aparecem só pelo código da bancada privada (S1 a S12), sem detalhe.

| Ordem | O que corrigir | Estimativa | Impacto | Issue |
| --- | --- | --- | --- | --- |
| 1 | Login parte 3: a correção apontada pelo portão, e a reconferência | 3 h (da issue) | Destrava o login e, atrás dele, os centros de custo e a Estrutura | #76 |
| 2 | O ensaio de 05/12 sem dado real em ambiente de teste (dúvida para ele); medir no ensaio o tamanho do banco contra o limite de 2 GB; reconferir a leitura da planilha, corrigida no ramo em 27/11 | 8 h (da issue) | O ensaio prova o banco da nuvem sem ferir a LGPD | #79 |
| 3 | A revisão permanente dos blocos seguintes do Membros, antes de 16/12 | 10 h (da issue) | O cadastro vai à produção revisado; nenhuma ficha perdida ou errada | #80 |
| 4 | Segurança, antes de 01/01: S4 a S7, S9 e S10 (fora a parte que já está nas issues #76 e #80) | 15 h | O cadastro e o dinheiro vão à produção sem expor dado de pessoa | — |
| 5 | Teste de restauração do banco até 13/12 e o RPO e o RTO escritos | 2,5 h | A regra dos 3 meses em dia antes da importação; saber quanto se pode perder e em quanto tempo o sistema volta | — |
| 6 | Cópia do banco e plano de volta escritos em cada pull request de produção (login, Membros, Financeiro) | 3 h (da issue, o login); 1 h em cada um dos outros | A produção pode voltar atrás sem perder nada | #77 |
| 7 | Validar a matriz de acesso com ele, junto com a lista de quem recebe acesso no dia 1º (até 20/12) | 1 h | O mínimo privilégio desde o primeiro dia; segura também as lacunas antigas até janeiro | — |
| 8 | O manual curto e o POP de dois perfis (secretaria e tesouraria da congregação), para o treinamento | 6 h | A adoção: o povo consegue usar no dia 1º | — |
| 9 | Conferir o alerta de orçamento do Azure (estava em R$ 650 em 17/11/2026) e ajustá-lo ao teto de R$ 450, com o OK dele | 0,5 h | Aviso antes de passar do teto | — |

**Total antes de 01/01:** cerca de 26 h de itens novos, mais as 24 h que já estão nas issues #76, #77, #79 e #80.

### Depois de 01/01 (should, could e wont)

| O que | Estimativa | Prioridade |
| --- | --- | --- |
| Segurança, depois de 01/01: S1 a S3, S8, S11 e S12 (as de S1 a S3 esperam por ordem dele de 26/11) | cerca de 13 h | should (janeiro) |
| O resto do mapa das tabelas contra a conferência de escopo | 6 h | should |
| As alçadas por cargo e a segregação nas saídas do Financeiro novo (2ª leva) | dentro da 2ª leva | should |
| O mapa de custos e limites com a projeção (`CUSTOS-INFRA.md`) | 3 h | should |
| O documento de continuidade, o segundo administrador e o termo de cessão | 4 h | should |
| O Dependabot para `api/` e `front/`, depois do congelamento | 1 h | could |
| Separar da produção o armazenamento, o e-mail e o painel do site da homologação | 4 h | could |
| A cópia fora do Azure (3-2-1) e a exportação de tudo em formato aberto | 6 h | could |
| A lista dos módulos antigos com o uso real e a decisão de manter, esconder ou tirar | 4 h | could |
| A estatística descritiva nas telas de gestão e os indicadores da diretoria | dentro da 2ª leva e da FASE 10 | could |
| O versionamento semântico e a janela de publicação escrita | 1 h | could |
| A autoavaliação de maturidade | 2 h | could (fevereiro) |
| Estratégia, portfólio e governança no sistema; recursos com destinação específica | — | wont (até o lançamento) |
