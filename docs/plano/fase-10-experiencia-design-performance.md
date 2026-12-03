# FASE 10 — Experiência, design e o lançamento de 01/01/2027

> **Refeito em 03/12/2026** com o que de fato aconteceu desde 11/11: o que foi adiantado, o que atrasou, o que mudou de
> decisão e o que ficou para trás sem ser trabalhado. O texto anterior, com **todas as decisões dele rodada a rodada**,
> está guardado inteiro em [`fase-10-registro-ate-02-12-2026.md`](fase-10-registro-ate-02-12-2026.md).
>
> Onde está cada coisa:
>
> - as **tarefas** e quem faz: o backlog no GitHub e o arquivo [`../gestao/BACKLOG.md`](../gestao/BACKLOG.md), gerado
>   dele (nada se faz fora dele);
> - as **datas** semana a semana: [`plano-ate-01-01-2027.md`](plano-ate-01-01-2027.md) e o [`../PROJETO.md`](../PROJETO.md);
> - as **mudanças de escopo**: [`../gestao/MUDANCAS.md`](../gestao/MUDANCAS.md);
> - o **resumo de uma página** para começar o dia: [`RESUMO-fase-10.md`](RESUMO-fase-10.md).

## 1. O que a FASE 10 era e o que ela virou

**O plano de 11/11/2026** era "pôr ordem na casa": refazer as telas do sistema inteiro, que "não prestam para um ser
humano usar", em 16 versões seguidas (v10.1 a v10.16), sem pressa, uns dois meses, e **sem trocar o motor das telas**.

**O que aconteceu de verdade:**

1. **O motor das telas mudou** (19/11): as telas novas são feitas do zero em **Svelte 5 + TypeScript** (pasta `front/`).
   O servidor (`api/`) e o banco (SQL Server) ficaram.
2. **O trabalho virou "um módulo por vez"**, com rodadas de desenho: **36 rodadas, de 11/11 a 27/11**. As telas
   principais (entrada, início, menu, avisos, busca, cores) nas rodadas 2 a 7 e 12; o Membros nas 8 a 11 e 28 a 31; o
   Financeiro nas 13 a 27 e 30; a Estrutura nas 32 a 36. A rodada 36 foi **a última de telas novas**.
3. **As versões "transversais" (v10.3 a v10.8) não foram feitas sozinhas, tela a tela, no sistema antigo.** O sistema
   de design, a linguagem limpa, a navegação e as peças padrão entraram **dentro da casca nova** e de cada módulo
   refeito. As telas antigas que ainda não foram refeitas continuam como eram.
4. **O prazo ganhou data** (25/11): o **lançamento em 01/01/2027**, com o Membros (todo o povo importado do sistema pago)
   e a entrada do dinheiro no Financeiro; a Estrutura no fim de janeiro. **Só esses 3 módulos até o lançamento** (26/11);
   o resto fica quieto.
5. **Desde 01/12 valem as Regras de Gestão de Projetos**: backlog com issues, marcos com data, a Definição de Pronto, o
   registro de tempo e a produção só por pull request.
6. **Menos agentes que a conta**: o plano supunha 3 construtores; desde 01/12 são **2 agentes ao mesmo tempo**, e desde
   02/12 os dois são construtores (o Financeiro e a Estrutura).

### As 16 versões do plano antigo, uma por uma

| Versão do plano antigo | Situação em 03/12/2026 | Onde está agora |
| --- | --- | --- |
| v10.1 A homologação de verdade, o raio-x e as referências | **Feita em parte.** A massa grande (5.047 pessoas, 3 anos de dinheiro) e o "entrar como cada papel" estão na homologação desde 12/11; as referências, feitas; os 3 defeitos que a massa achou, corrigidos e na produção (o campo da oferta do departamento, o número do recibo de doação e a apuração das votações). **Não feitos:** a varredura automática de todas as telas, o mapa do sistema e o ranking dos problemas | A varredura das telas foi trocada pela conferência de cada módulo refeito (#106 no Membros); o mapa e o ranking saíram (o desenho por módulo tomou o lugar deles) |
| v10.1a a v10.1e Gestão de membros | **Na produção desde 01/12** (PR #102): a casca nova, o cadastro, as fichas, completar, juntar fichas, a transferência, as carteirinhas, a Minha vida e o importador. Faltam a saída do rol com a carta e a importação real | Seção 3.1 |
| v10.2 A porta de entrada e o login | **Feita em parte.** As partes 1 a 3 dos ajustes de acesso estão na produção (a 3 desde 01/12: os perfis de acesso, as cartas, a licença e o PIN provisório). **Não feito:** entrar sem código por e-mail a cada vez, e o registro de presença ainda está na porta | Seção 3.4 e a issue #120 (o login com senha própria, decisão dele de 03/12) |
| v10.3 Sistema de design | **Feito nas telas novas:** as cores, as letras, os ícones e os espaços estão na casca nova (`front/src/comum/tokens.css`). **Saiu:** o tema escuro (decisão dele de 24/11) | Vale em toda tela nova; as antigas mudam quando o módulo delas for refeito |
| v10.4 Linguagem limpa | **Feita nas telas novas** (nenhum código de banco na tela, o artigo do Regimento fora do texto). As antigas continuam com os códigos | Idem |
| v10.5 A estrutura da tela e a navegação | **Feita na casca nova** (o menu na cor do módulo, recolhível, o conteúdo rolando separado, os avisos e a busca do alto aprovados na rodada 7) | Idem |
| v10.6 A organização das informações | **Feita por módulo** (cada módulo refeito ganhou o seu menu aprovado; a ficha 360 da pessoa e a ficha da congregação). **Não feito:** o Meu Perfil (esperava as observações dele, que não vieram) e "toda menção a uma pessoa vira link" nas telas antigas | O Meu Perfil vai para depois do lançamento (seção 4); a Minha vida cobre o membro |
| v10.7 As peças padrão, o lançamento rápido e o celular | **Feita nas telas novas:** a planilha de lançar, a linha de lançar, o bloco de dízimo de papel, a lista e o formulário padrão, o celular com o menu em abas no alto e nada preso embaixo. Os saldos de abertura estão na parte 7 do Financeiro (#85) | Seção 3.2 |
| v10.8 A aplicação tela por tela | **Mudou:** virou "um módulo por vez", com desenho, construção e conferência | Seções 3 e 4 |
| Trava de Revisão 10-A | **Mudou:** virou o portão do revisor em cada ramo e as travas do lançamento | Seção 5 |
| v10.9 Desempenho e capacidade | **Feito em parte:** o raio-x de velocidade (17/11) e as correções 1 a 3 estão na produção. **Não feitos:** as correções 4 e 6, que ele autorizou em 18/11 (o aplicativo antigo baixar só o que usa; juntar os pedidos de cada tela), o teste de carga de 100 pessoas e o modo assembleia de 1.000 | Seção 4: a medida de novo com as telas novas, antes de janeiro terminar; o teste de 1.000 antes de qualquer assembleia online |
| v10.10 A importação periódica do sistema pago | **Mudou:** virou a **importação única** de 16 a 18/12, sem importação complementar depois (decisão dele de 26/11). O importador está na produção; o ensaio no tamanho real é em 05/12 (#79) | Seção 3.1 |
| v10.11 Os indicadores e a comparação entre congregações | **Não começou**; depende de meses de dado real depois da importação | Seção 4 |
| v10.12 O alerta de evasão e o painel do Presidente | **Não começou**, pelo mesmo motivo | Seção 4 |
| v10.13 A impressão e as planilhas padronizadas | **Feita por módulo** onde o desenho pediu (as carteirinhas, o recibo com QR, o mural do Financeiro); o padrão único para todo relatório não foi feito | Seção 4 |
| Trava de Revisão 10-B | **Mudou:** está nas travas do lançamento | Seção 5 |
| v10.14 O site vira conteúdo | **Fora do escopo até o lançamento** (o site e o painel de conteúdo continuam como estão) | Seção 4 |
| v10.15 Domínio, DNS e segurança da borda | **Não começou.** A CSP forte do sistema está no ar desde outubro; o DNS (DNSSEC, CAA, DMARC) espera | Seção 4 |
| v10.16 O Pix pela Cora | **Não começou**; vem depois da v10.15 | Seção 4 |
| Trava de Revisão 10-C | Continua: fecha a fase | Seção 5 |
| A varredura de segurança e de defeitos (o plano de 18/11 e 23/11) | **Mudou:** os 6 lotes não rodaram como planejado. A qualidade ficou com o revisor do portão em cada ramo e com o revisor permanente em blocos (o Membros, #80). O revisor de fora (com os créditos de API) ficou desligado até janeiro | Seção 5 |

**Achado ao refazer o plano:** a correção da conciliação bancária (o extrato e o sistema casando pelo valor com o
sinal), que o plano antigo e o resumo davam como "esperando o pode corrigir", **está na produção desde 13/11/2026**
(commit `21ab2f44`, junto com a votação vinculante).

## 2. O objetivo agora e as datas

**Pôr a Igreja para trabalhar no sistema próprio a partir de 01/01/2027.** O escopo inteiro, com o que fica dentro e
fora, está no [`../PROJETO.md`](../PROJETO.md), seção "Escopo". Os marcos (a tabela regerada do GitHub está lá também):

| Marco | O que entra | Data |
| --- | --- | --- |
| Ensaio da importação | A importação no tamanho real, no banco da nuvem, com massa de mentira do mesmo tamanho | 05/12/2026 |
| Membros na produção | O Membros completo e a importação de todo o povo (16 a 18/12); o login com senha própria (#120) antes de os membros entrarem | 18/12/2026 |
| Congelamento | Daí em diante, só correção | 20/12/2026 |
| Financeiro, 1ª leva | A entrada do dinheiro na produção, com o OK dele | 28/12/2026 |
| Lançamento | O Membros com todo o povo e a entrada do dinheiro no ar | 01/01/2027 |
| Estrutura e Configurações | Os cargos, o acesso pelo cargo, a ficha da congregação e da área | 31/01/2027 |
| Financeiro, 2ª leva | O rateio, o tesouro e as saídas, o mural, a auditoria e o fechamento, os relatórios e o contador | antes do 1º fechamento, começo de fevereiro de 2027 |

As datas de "vai ou não vai" e o plano B de cada uma estão no plano até 01/01, seção 4.

## 3. Os três módulos do lançamento, parte por parte

Situação em 03/12/2026. "Homologação" = no ar só no ambiente de teste (ramo `homolog`, que nunca vai para a `main`).

### 3.1 Membros (módulo 1)

Desenho aprovado nas rodadas 8 a 11 e 28 a 31. As regras estão no registro, seções "v10.1a a v10.1e", "As regras da
rodada 28", "A tela de importar os membros" e "Rodada 28: o que ele aprovou".

| Parte | Situação | Issue |
| --- | --- | --- |
| A casca nova, o painel executivo, a lista, a ficha 360, o cadastro em etapas, a edição campo a campo, as sugestões | Na produção (01/12) | PR #102 |
| A fila de cadastros e o "Quero me cadastrar" do site | Na produção; o botão do site fica escondido até a importação | #100, #101 |
| A transferência | Na produção | — |
| Juntar fichas | Na produção; faltam os ajustes e a prova da permissão do banco antes da importação | #107 a #111 |
| As carteirinhas (física, digital e a página do QR) | Na produção; falta o aviso de carteirinha sem foto e a faixa do QR de quem saiu | #117, #119 |
| A Minha vida (o membro) | Na produção | — |
| O importador do sistema pago e o arrolamento | Na produção; o ensaio no tamanho real em 05/12 | #79, #110 |
| A saída do rol com a carta em PDF e o QR (rodadas 29 e 31) | Fatia 1 na homologação; a fatia 2 (a página do QR) **pausada** por ordem dele de 02/12 | #78 |
| As telas que prometem a baixa de quem saiu antes da saída nova estar no ar | Falta; tem de estar resolvido antes de os membros entrarem | #118 |
| A congregação sem ninguém no rol não aparece para cadastrar | Falta | #113 |
| O aviso de que as matrículas novas só começam depois da importação | Falta | #114 |
| A conferência tela por tela (níveis e celular) | Missões 1 a 10 feitas, sem bloqueio; **pausada** | #106 |
| A revisão permanente dos blocos seguintes | Espera | #80 |
| A importação real e a troca do sistema pago | 16 a 18/12; o fim do contrato até 28/12 | marco "Membros na produção" |

### 3.2 Financeiro (módulo 2)

Desenho aprovado nas rodadas 13 a 27 e 30 (a 19 foi reprovada inteira por trazer do Regimento o que não existe). As
regras estão no registro, seções "Financeiro (módulo 2)" e "A realidade do dinheiro". **Nada do Financeiro novo está na
produção ainda**: o pull request das partes 1 a 4 espera a 1ª leva (o recomendado é subir junto, em 28/12).

| Parte | O que é | Situação | Issue |
| --- | --- | --- | --- |
| 1a e 1b | A base do Financeiro novo, o módulo na casca, o menu e os blocos de recibo | Homologação | — |
| 2 | As folhas, o livro do bloco, a saída e a devolução, os vazios (rodada 30) | Homologação | — |
| 3 | Lançar dízimos e ofertas (a planilha e a linha) | Homologação; falta conferir contra o desenho | #81 |
| 4 | O dízimo digital | Homologação (02/12) | #82 |
| 5 | O repasse e o recibo do repasse | Fechada no código; falta o portão e a homologação | #83 |
| 6 | O caixa único e o recibo | Em construção (faltam 5 ajustes do aprovado) | #84 |
| 7 | O saldo de cada congregação e os saldos de abertura | Não começou | #85 |
| — | Os centros de custo dos departamentos e das secretarias (fora do 60/40) | Não começou; plano B: o lançar de janeiro até 10/01 | #86 |
| — | A correção de segurança do Financeiro e os dois fatores da Geral | Falta; o segundo fator depende da decisão do login (#120) | #91, #92 |
| 8 a 13 (2ª leva) | O rateio, o tesouro e as saídas, o mural, a auditoria e o fechamento, os relatórios, o contador | Janeiro | a criar |

### 3.3 Estrutura e Configurações (módulo 3)

Desenho nas rodadas 32 a 36. A rodada 36 (os perfis refeitos, o cargo vago e a correção da agenda) **ainda não tem a
resposta dele** na página de propostas. As regras estão no registro, seção "Módulo 3 (Estrutura e Territórios)".
Construção começou em 02/12, antes do previsto (era meados de dezembro), num ramo próprio. Issue #87.

| Fatia | O que é | Situação |
| --- | --- | --- |
| F1 | A ficha da congregação e da área (só leitura), o menu, a casca | Feita no ramo |
| F2 | A ficha editável (o endereço e o contato) | Espera: o formulário do endereço não tem desenho; vai com a F8 |
| F3 | A diretoria e os cargos: pôr no cargo, quem põe, os 90 dias, a vacância | Feita no ramo |
| F4 | O termo de posse e a assinatura, confirmada só com a senha (decisão dele de 03/12) | Próxima |
| F5 | O acesso pelo cargo (cargo vigente + termo aceito + 90 dias desde a admissão) | Depois da F4 |
| F6 | Os acessos dos cargos e o acesso sem cargo | Espera a resposta da rodada 36 |
| F7 | O painel da estrutura, com o cargo vago | Em construção (03/12) |
| F8 | Os cultos, os pontos e a agenda (com a ceia geral no sábado) | Falta |
| F9 | O mapa e os bairros | Falta |
| F10 | As áreas e os números, a congregação nova, mudar, fechar e juntar, os termos guardados | Falta |

A data de conversão na ficha da pessoa (#116) entra neste marco. Até a Estrutura subir, o acesso é dado pelas telas de
hoje (a Geral dá o acesso por papel).

### 3.4 Login e acesso

| Parte | Situação | Issue |
| --- | --- | --- |
| Os ajustes de acesso, partes 1 a 3 (os perfis, as cartas, a licença por candidatura, o PIN provisório) | Na produção (a 3 em 01/12) | #76, #77 e o PR #98 |
| **O login com senha própria**, que o navegador guarda, para o membro e para a liderança, **sem código por e-mail**; o e-mail só no "esqueci a senha" | Decisão dele de 03/12; falta planejar e construir antes de os membros entrarem | #120 |
| O segundo fator dos perfis da Geral (Tesouraria Geral, Secretaria Geral, Conselho Fiscal) | Espera a decisão dele dentro da #120 | #92 |
| A matriz de acesso e a lista de quem entra no dia 1º | Até 20/12 | #93 |

**A espera de uns 30 segundos na primeira ação** que ele sente vem do banco da **homologação**, que dorme quando
ninguém usa (para custar pouco) e leva esse tempo para acordar. O banco da produção (nível Basic) não dorme.

## 4. O que estava no plano e ficou para trás

Coisas planejadas que não foram trabalhadas do jeito que estava escrito. Nenhuma entra antes do lançamento sem a ordem
dele (só 3 módulos até lá); cada uma vira issue quando chegar a vez.

| Item | De onde veio | Destino proposto |
| --- | --- | --- |
| A família como unidade (o endereço vale para a família, a família numa tela só) | Rodada de Membros aprovada em 19/11 | Depois do lançamento, numa rodada curta de desenho do Membros |
| As listas inteligentes (filtro salvo, ações em lote) | Idem | Idem |
| O assistente de movimentação (desligamento, falecimento, readmissão) | Idem | **Virou** a saída do rol com a carta (#78); o falecimento e a readmissão seguem pela ficha até lá |
| O Meu Perfil (os quatro cartões) | Rodada 7 | Depois do lançamento; a Minha vida já cobre o que é do membro |
| A entrada no sistema em vez da "Frequência Ministerial" na porta | v10.2 | Junto com o login novo (#120), se ele quiser; senão, depois do lançamento |
| As correções de velocidade 4 e 6 (autorizadas em 18/11) | v10.9 | Medir de novo com as telas novas em janeiro; só corrigir o que ainda pesar |
| O teste de carga de 100 pessoas | v10.9 | Janeiro, depois do lançamento, na homologação |
| O modo assembleia (1.000 votando) e o teste | v10.9 | Antes de qualquer assembleia online; não há assembleia marcada |
| A varredura das telas antigas (texto cortado, código na tela) | v10.1 e v10.8 | Cada tela antiga sai quando o módulo dela for refeito; até lá, só correção de defeito achado |
| Os 6 lotes da varredura de segurança do sistema antigo | Plano de 18/11 | Janeiro, com o revisor de fora (o crédito volta); o dinheiro e a importação primeiro |
| Os indicadores, a comparação entre congregações, o alerta de evasão, o painel do Presidente | v10.11 e v10.12 | Depois de uns 3 meses de dado real (a partir de abril de 2027) |
| A impressão e a planilha padronizadas em todo relatório | v10.13 | Em cada módulo, quando ele for refeito |
| O site vira conteúdo (inscrições, camisetas, mural no sistema) | v10.14 | Depois do lançamento, sem evento aberto no site |
| Domínio, DNS e segurança da borda | v10.15 | Depois do lançamento |
| O Pix pela Cora | v10.16 | Depois da v10.15 |

## 5. As travas e a qualidade

O plano antigo tinha três Travas de Revisão (10-A, 10-B e 10-C) no meio das versões. Como as versões viraram módulos,
as travas passam a ser **antes de cada ida à produção**, além do portão de sempre:

- **Em todo ramo:** o revisor do portão (uma passada antes da homologação e outra antes da produção), os testes rodados
  de verdade e o par "aprovado × construído" de toda tela.
- **Trava 10-A, antes do Membros na produção (16 a 18/12):** o ensaio de 05/12 sem perda, a #118 resolvida, o login novo
  (#120) no ar, o teste de restauração do banco (#89, até 13/12), a conferência de acesso tabela por tabela (#90) e o OK
  dele na homologação.
- **Trava 10-B, antes do Financeiro na produção (28/12):** a 1ª leva inteira na homologação até 15 a 17/12, a correção
  de segurança (#91), a conferência dele (15 a 19/12) e o pull request com a cópia do banco e o plano de volta.
- **Trava 10-C, antes de fechar a fase:** a Estrutura e a 2ª leva do Financeiro na produção; o revisor de fora no que
  subiu sem ele (o dinheiro e a importação primeiro); as metas da seção 6 medidas de novo.

## 6. As metas da fase (medidas, não adjetivos)

| Meta | Como se mede | Situação |
| --- | --- | --- |
| Entrar sem código por e-mail, com a senha que o navegador guarda | prova no navegador | #120 |
| Nenhum código técnico na tela | a conferência de cada módulo refeito | Nas telas novas, sim; nas antigas, não |
| Nenhum texto cortado, nenhuma rolagem para o lado, nenhum espaço branco sobrando | os pares e as fotos no notebook (1.366 px) e no celular (360 px) | Nas telas novas, conferido em cada parte |
| O menu e o conteúdo rolam separados | prova no navegador | Na casca nova, sim |
| Lançar 20 dízimos seguidos só com o teclado | prova no navegador | A planilha da parte 3 |
| Abrir qualquer tela em até 1 s e gravar em até 2 s, com dados reais | medido na homologação com a massa grande | A medir de novo com as telas novas |
| 100 pessoas usando ao mesmo tempo sem travar | teste de carga | Janeiro |
| Assembleia com 1.000 votando | teste com 1.000 votantes de mentira | Antes de assembleia online |
| Zero erro no console e zero violação da CSP | o teste de tela | Nas telas novas, sim; o teste de tela do CI está parado desde 25/11 (#115) |
| Leitura confortável (contraste, letra, teclado) | régua WCAG AA | Na casca nova |
| Aprovado por ele | ele viu cada tela antes da produção | Regra de sempre |

Os indicadores do lançamento (as pessoas importadas, o custo do Azure, os comprovantes de Pix pelo sistema e os demais)
estão no [`../PROJETO.md`](../PROJETO.md), "Indicadores de sucesso".

## 7. As decisões que mudaram (o que vale agora)

Quando uma decisão nova troca uma antiga, a antiga continua no registro, mas **vale a nova**:

| Antes | Agora | Desde |
| --- | --- | --- |
| Não trocar o motor das telas (HTML, CSS e JS próprio) | As telas novas em Svelte 5 + TypeScript; o servidor e o banco ficam | 19/11/2026 |
| Sem pressa, uns dois meses | O lançamento em 01/01/2027 | 25/11/2026 |
| A ordem fixa dos 22 módulos, um depois do outro | Só Membros, Financeiro e Estrutura até o lançamento; Departamentos quieto até lá | 26/11/2026 |
| Toda tela com 3 a 5 opções, em claro e escuro | Uma versão única bem explicada, só no claro; os níveis (local, área, Geral e o membro) e o notebook e o celular continuam obrigatórios | 24/11/2026 |
| O tema escuro opcional (v10.3) | Sem modo escuro | 24/11/2026 |
| Rodadas de desenho sem fim | A rodada 36 foi a última de telas novas; uma 37 só para rever tela reprovada | 27/11/2026 |
| A importação periódica do sistema pago (v10.10) | A importação única de 16 a 18/12; sem importação complementar; depois, tudo no sistema novo | 13/11 e 26/11/2026 |
| Entrar com a chave do aparelho ou com senha num aparelho de confiança, com código por e-mail na 1ª vez (v10.2); o membro com o PIN de 4 dígitos | **Uma senha própria para todos, que o navegador guarda; nenhum código por e-mail** para entrar nem para assinar; o e-mail só no "esqueci a senha" | 03/12/2026 (#120) |
| Assinar o termo de posse com o PIN + um código por e-mail (rodada 35) | Assinar dentro do sistema, só com a senha | 03/12/2026 |
| Os desligamentos como item do menu | A saída do rol com a carta (rodadas 29 e 31) | 23/11/2026 |
| A varredura em 6 lotes com muitos agentes | O portão em cada ramo e o revisor permanente em blocos; o revisor de fora desligado até janeiro | 26/11/2026 |
| 3 ou 4 agentes ao mesmo tempo | 2 agentes; desde 02/12 os dois são construtores (o Financeiro e a Estrutura) | 01/12 e 02/12/2026 |
| O teto do Azure de R$ 650 por mês | R$ 450 por mês, duro | 17/11/2026 |
| O Regimento como fonte do desenho | **A realidade da Igreja vale mais que o Regimento** (que não foi aprovado): sem culto, malote, cofre nem "oferta da ceia" no Financeiro | 19/11/2026 |
| O "afastar do cargo" | Reprovado como ideia | 27/11/2026 |
| Os 90 dias de membro para o acesso pelo cargo, "do batismo" (texto da rodada 35) | **Da data de admissão**, seja qual for a forma (batismo, carta, aclamação, reconciliação); quem entrou por batismo, a admissão é o batismo | 03/12/2026 |
| Tudo em produção só depois de ele ver | Continua; e desde 01/12 o código vai à produção só por pull request, com a cópia do banco antes de migração e o plano de volta escrito | 01/12/2026 |

## 8. Depois do lançamento: o resto da fase

A FASE 10 fica em duas partes:

1. **Parte 1, o lançamento** (até fevereiro de 2027): as seções 3 e 5 acima, fechando com a Trava 10-C.
2. **Parte 2, os outros módulos**, um por vez, na ordem fixa de 17/11, cada um com desenho, construção e conferência:
   4 Departamentos e Relatórios (o desenho começa em janeiro) → 5 EBD → 6 Calendário Oficial → 7 Escalas e Habilitação
   de Voluntários → 8 Eventos e Congressos → 9 Vida Eclesiástica → 10 Órgãos Centrais e Regionais → 11 Disciplina e
   Ética → 12 Assistência Social → 13 Saúde Congregacional e cuidado pastoral → 14 Canais e Comunicação → 15 Crise e
   Segurança → 16 Formação e Certificação → 17 Setores Técnicos → 18 Entidades Vinculadas → 19 Expansão e Missões →
   20 Conformidade e Auditoria → 21 Administração de Acesso → 22 Conquistas. Junto deles, os itens da seção 4 na
   ordem que ele escolher.

Depois da FASE 10 vêm a **FASE 11** (a escuta) e a **FASE 12** (o criador de sites), como decidido em 11/11/2026.

## 9. Onde está cada decisão (o registro)

As regras de cada módulo continuam no registro [`fase-10-registro-ate-02-12-2026.md`](fase-10-registro-ate-02-12-2026.md),
com os mesmos títulos de antes:

| Assunto | Seção do registro |
| --- | --- |
| As regras de aprovação de 11/11 (algumas trocadas: veja a seção 7) | "O que é excelente — as metas desta fase" |
| A massa grande da homologação e os papéis de teste (matrículas 700001 em diante) | "v10.1 — A homologação de verdade" |
| Membros: as rodadas 8 a 11, a ordem da construção, as 7 decisões | "v10.1a a v10.1e — Gestão de membros" |
| Membros: o que faltava em 19/11 e a rodada da família | "Membros em Svelte: aprovado no visual por ele" |
| Financeiro: a realidade do dinheiro e as rodadas 20 a 27 | "Financeiro (módulo 2)" e as seções "Rodada 20" a "Rodada 27" |
| Membros: a rodada 28, a importação e o arrolamento | "As regras da rodada 28", "A tela de importar os membros", "Rodada 28: o que ele aprovou" |
| Financeiro: os blocos de recibo | "Financeiro, blocos de recibo: as respostas dele" |
| Estrutura: as respostas antes do desenho e as rodadas 32 a 35 | "Módulo 3 (Estrutura e Territórios)" |
| As respostas da varredura antes da construção | "A varredura antes da construção" |
| O núcleo: o que a Igreja vive hoje | "O núcleo: o que a Igreja vive hoje" |
| As decisões de desenho das rodadas 13 a 17 | "As decisões de desenho das rodadas 13 a 17" |
| A porta de entrada, o design, a navegação e as peças (rodadas 1 a 7) | "v10.2" a "v10.7" |
| O plano da varredura de segurança | "Varredura de segurança e de defeitos do que já existe" |
| Os números antigos das versões (para citação antiga) | "Números antigos desta fase" |

As respostas da rodada 31 em diante (a saída do rol, a Estrutura) estão também nas issues (#78, #87) e na memória do
projeto, porque vieram depois de o registro ser escrito.
