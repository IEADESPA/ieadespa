// service-worker.js (vB.5 — PWA instalável)
// Cache do "app shell" (HTML/JS/CSS/ícones) pra abrir mesmo em conexão
// ruim/offline — o CONTEÚDO (dado real) sempre vem de /api/*, isso aqui
// nunca cacheia API. A única coisa que funciona sem rede além da casca é a
// chamada da EBD (v6.10), e ela não passa por aqui: o próprio script.js
// guarda o pacote da turma e a fila de marcações no localStorage. Também recebe evento de push (shared/notificacaoPush.js
// no back-end) e mostra a notificação do sistema operacional.
// v3 (03/10/2026): a biblioteca de planilhas (SheetJS 0.20.3) passou a ser servida daqui (/vendor), não mais de um CDN de terceiros; subir a versão do cache refaz a instalação.
// v4 (04/10/2026): CSP forte — os eventos saíram do HTML (onclick="...") para o despachante /eventos.js, que entra na casca; o index.html e o script.js
// novos só funcionam com ele, então a versão do cache sobe para a instalação baixar os três juntos.
// v5 (05/10/2026): com a CSP estrita, o `connect-src 'self'` vale TAMBÉM para o service worker: o fetch() dele para as fontes do Google era recusado e a página perdia a fonte
// (a página não vê essa recusa, só o console do service worker). Agora ele só trata pedidos do PRÓPRIO endereço; os de fora o navegador atende direto, sob as regras da página.
// v6 (07/10/2026): vD.2 — o script.js começou a ser dividido em módulos (app/modulos/*.js, carregados pelo index.html depois dele); cada módulo entra na
// casca, e a versão sobe para a instalação baixar o index.html novo junto com eles (v7: + voluntariado; v8: + eventos-congressos — nome longo para não confundir com o despachante eventos.js; v9: + canais; v10: + calendario; v11: + ebd; v12: + financeiro; v13: + ouvidoria; v14: + relatorios-departamentos; v15: + escalas; v16: + assistencia; v17: + disciplina; v18: + projetos-assembleia; v19: + pessoas; v20: + doacoes; v21: + permissoes; v22: + consagracoes; v23: + enquetes; v24: + arquivos; v25: + reunioes; v26: + catalogos-estrutura; v27: + meu-painel; v28: + meus-dados).
// v29 (07/10/2026): vD.4 — a biblioteca da chave de acesso (vendor/simplewebauthn-browser.js) entra na casca.
// v30 (08/10/2026): v7.6 — o módulo setores-tecnicos.js (Setores Técnicos e Vistoria de Antecedentes) entra na casca.
// v31 (09/10/2026): v7.7 — o módulo ministerio-menores.js (Habilitação para Ministério com Menores) entra na casca.
// v32 (09/10/2026): v7.8 — o módulo protecao.js (Incidentes, notificação obrigatória e escuta protegida; inclui a tela pública "Preciso de ajuda") entra na casca.
// v33 (13/10/2026): v7.8 — correções da revisão independente da tela da proteção (protecao.js, script.js, meus-dados.js, index.html e style.css mudaram): a casca nova baixa junto.
// v34 (15/10/2026): v7.10 — o módulo checkin-infantil.js (Check-in infantil com cadeia de custódia: tela da sala, etiqueta e recibo com o código de retirada) entra na casca; index.html, script.js, meus-dados.js e style.css mudaram junto.
// v35 (21/10/2026): v7.11 — cuidado pastoral: o módulo cuidado-pastoral.js (fila com responsável, prazo e escada; notas pastorais com sigilo; pedidos de oração com moderação e sinal de risco; boletim e painel) entra na casca; index.html, script.js, meus-dados.js e style.css mudaram junto.
// v36 (21/10/2026): v7.11.1 — o pedido do mural de oração do site aparece na aba Pedidos de oração do nível geral (cuidado-pastoral.js mudou): a casca nova baixa junto.
// v37 (22/10/2026): v7.12 — comunicação: o módulo comunicacao.js (Meu Painel → Comunicações e a aba Comunicados) entra na casca; index.html, script.js, meus-dados.js e style.css mudaram junto.
// v38 (23/10/2026): v7.14 — identidade visual: o módulo identidade-visual.js (Meu Painel → Identidade Visual e a aba Identidade Visual) entra na casca; Meu Painel ganhou
// Votações (enquetes.js); index.html, script.js, meus-dados.js e style.css mudaram junto.
// v39 (23/10/2026): v7.15 — crise e segurança: o módulo crise-seguranca.js (a faixa da crise e a aba Crise e segurança) entra na casca; index.html, script.js, meus-dados.js,
// meu-painel.js, comunicacao.js e style.css mudaram junto. (A v38 é da v7.14, feita em paralelo.)
// v40 (23/10/2026): v7.14 depois da revisão adversarial (a v39 já foi usada pela v7.15 em produção): a tela da Identidade Visual mudou (votação com sugestões sem
// decisão, tema sem votação, resultado com a imagem da arte, retirada da arte até 24/12).
// v41 (23/10/2026): Trava 7-C — textos legais corrigidos (proteção: ECA arts. 13 e 70-B, não o 245; ministério com menores: a exigência da Lei 14.811/2024 é
// adotada por cautela) o aviso da crise (teto lido da configuração) e a região sem Superintendente; index.html, script.js, protecao.js, crise-seguranca.js e cuidado-pastoral.js
// mudaram junto. (A v40 é da v7.14.) As decisões de 23/10/2026 vão no mesmo deploy da v41: o fornecedor pessoa física ligado à matrícula e os avisos do dinheiro do
// voluntário na saída (financeiro.js), as funções com menores — departamentos e cargos marcados, quem não está apto (ministerio-menores.js, aba aberta também à Proteção
// de crianças em script.js) — e o cartão da tesouraria em Meus Dados (meu-painel.js); index.html mudou junto.
// v42 (27/10/2026): v8.1 — Academia (AFM) e faltas da CLI: o módulo novo modulos/afm.js (aba Academia, quadro "Faltas e cadeiras" da CLI, catálogo da justificativa
// e a situação no Meu Painel) e as telas de reunião, frequência e comissões que passaram a usá-lo.
// v43 (28/10/2026): v8.2 — Escada ministerial: Consagrações (modalidade, "Conferir requisitos", destino e veto), cadastro da pessoa (Sexo, "No cargo desde"), Academia
// (CHM, candidatos, nivelamento e a seção "Escada e veto"), Meus Dados (histórico de cargos; data pura sem o dia a menos) e o estilo da lista de requisitos.
// v44 (28/10/2026): v8.3 — Consagração e documentação: Consagrações (documentos da indicação, pareceres do CEI, homologação em lote, taxa, cerimônias com a
// Comissão de Unção, o roteiro, os diplomas e a presença), o CHM com o link do certificado na Academia e os processos de consagração em Meus Dados.
// v45 (28/10/2026): v8.4 — Credencial digital: "Minha Credencial" no Meu Painel (o cartão com o QR, o PDF e o pedido de impressão) e a sub-aba Credenciais da
// Pessoas (só a Secretaria Geral). A página pública do QR (credencial.html) não entra na casca: é autônoma, como a verificar.html.
// v46 (29/10/2026): Trava 8-A — Consagrações (a homologação da CIADSETA, "Virar nomeação", os motivos de encerramento da vacância e a lista da tesouraria),
// o rótulo da Sessão Magna, a recusa do CEI na Disciplina.
// v47 (29/10/2026): v8.5 — Trilha de discipulado: o módulo novo modulos/discipulado.js (sub-aba Discipulado da Pessoas, aba Caminhada do perfil, Minha caminhada em
// Minha Formação) e os tipos do marco vindos do catálogo.
// v48 (30/10/2026): v8.6 — Educação continuada: o módulo novo modulos/educacao-continuada.js (seção da Academia, Minha educação continuada, a formação no perfil) e o
// "sob observação" na página do QR (credencial.js, fora da casca).
// v49 (30/10/2026): v8.7 — o Seminário como sistema acadêmico: o módulo novo modulos/seminario.js (seção Seminário da Academia, Meu histórico escolar e Turmas em que
// leciono, o histórico no perfil) e o nível que vem do histórico na lista da Academia.
// v50 (02/11/2026): Trava 8-B — o botão da urgência do batismo (consagracoes.js), "habilitado(a) para oficiar" só para quem celebra (meu-painel.js),
// o quadro "credencial suspensa" da Academia (afm.js), os avisos de quem celebra no casamento e na apresentação (index.html) e o motivo do
// cancelamento sem saúde (seminario.js); a página do QR diz se a pessoa celebra ofícios (credencial.js, fora da casca).
// v51 (03/11/2026): v9.1 — Entidades vinculadas: o módulo novo modulos/entidades-vinculadas.js (aba Entidades Vinculadas: painel, ficha, tipos) e o card no portal.
// v52 (04/11/2026): v9.2 — Expansão: o módulo novo modulos/expansao.js (aba Expansão: painel, pedidos com o parecer da CME e a decisão da CLI, Extensões) e o card no portal.
// v53 (04/11/2026): v9.3 — Distritos: o módulo novo modulos/distritos.js (a pílula Distritos na aba Expansão: decretos da CLI, Dízimo Institucional, balanço ao NIF e intervenção).
// v54 (05/11/2026): Trava 9-A — a troca do Interventor, os atos da pessoa em Meus Dados (pedidos de expansão, balanços analisados, decretos) e o aviso da CME sem acesso.
// v55 (05/11/2026): v9.4 — Missões: o módulo novo modulos/missoes.js (a pílula Missões na aba Expansão: campos, envio de missionários, sustento do mês e relatórios de campo).
// v56 (06/11/2026): v9.5 — Território: os módulos novos modulos/territorio.js (a pílula Território na aba Expansão: mapa de cobertura, simulação de emancipação, bairros,
// critérios e pontos das Extensões) e modulos/endereco.js (o endereço em linhas na Pessoas e no Meus Dados). A página do mapa do Google (mapa-territorial.*) não
// entra na casca nem no cache: é autônoma, presa numa moldura com sandbox.
// v57 (11/11/2026): Trava 9-B — a reunião da CLI no aumento do sustento e a versão do campo (missoes.js), o cartão completo do missionário em Meus Dados, a ajuda
// da pílula Território (script.js) e o texto da prestação de contas da Assistência Social (index.html).
// v58 (13/11/2026): v10.1 — o "Cadastrar Pessoa" que ficava em branco: o formulário aparece na hora e cada lista dele carrega por conta própria (pessoas.js,
// meus-dados.js).
// v59 (13/11/2026): FASE 10 — a votação vinculante com o tipo (proposta ou escolha): o seletor e a ajuda no formulário (index.html), os papéis das opções e o
// resultado com o placar, a escolhida ou o empate (modulos/enquetes.js). Feita no ramo v10-votacao como v58; subiu para v59 porque a main já tinha usado a v58.
// v60 (17/11/2026): FASE 10 — a casca nova (modulos/casca.js: claro/escuro, a entrada como primeira tela, as pílulas do celular; o estilo novo em style.css),
// por enquanto só no ramo v10-casca e na homologação.
// v61 (17/11/2026): FASE 10, incremento 4 da casca — o visual novo em todas as telas (style.css), o menu de cada módulo na cor do módulo e os números
// das tabelas à direita (modulos/casca.js). Também só no ramo v10-casca e na homologação.
// v62 (18/11/2026): FASE 10, v10.1b passo 7a — o módulo Membros na casca nova: o painel executivo, a lista em páginas e a ficha 360 com a edição campo
// a campo (modulos/membros.js, index.html, style.css, pessoas.js); o incremento 2 (modulos/membros-cadastro.js: o cadastro em etapas, a fila de cadastros e o
// pré-cadastro rápido) e o 3 (modulos/membros-movimento.js: as mudanças de congregação, a caixa de sugestões e a minha ficha em Minha vida) entram na mesma
// v62, que ainda não foi para a produção. Só no ramo v10-membros e na homologação.
// v63 (18/11/2026): FASE 10, conformidade da casca com o desenho aprovado — os ícones de traço, o menu principal limpo, o Início com as pendências
// de cada módulo, as duas colunas, o caminho no topo, o menu recolhível, Meu trabalho, Minha vida e Meu Perfil (index.html, style.css, modulos/casca.js).
// Pula a v62 porque o ramo v10-membros (na homologação) já a usou. Só no ramo v10-casca e na homologação.
// v64 (18/11/2026): FASE 10, etapa 2 da casca — as letras servidas de dentro (app/fontes, licença OFL), o seletor "Fonte (teste)" fora da produção e os
// efeitos (afundar ao tocar, painéis que entram suaves, a troca de tela deslizando), com movimento reduzido. Só no ramo v10-casca e na homologação.
// v65 (19/11/2026): FASE 10 — Membros refeito do zero em Svelte: o index.html (os pontos de montagem), a casca (abrirModuloSvelte, a ponte), o script.js
// (o módulo Membros com uma aba só; o Cuidado Pastoral com o cartão dele) e o style.css mudaram. As telas novas (app/svelte/membros.js e .css) NÃO entram na
// instalação: são baixadas só quando a pessoa entra em Membros e ficam guardadas pelo fetch abaixo (rede primeiro). As telas do passo 7a em JavaScript
// (modulos/membros.js, membros-cadastro.js e membros-movimento.js) saíram da casca. Só no ramo v10-membros-svelte e na homologação.
// v66 (19/11/2026): FASE 10, passo 8 — as carteirinhas: a casca (os atalhos "Minha carteirinha" abrem a digital nova na Minha vida) e as telas Svelte (fora da
// instalação, como as outras). A página pública conferir.html (o QR fixo) não entra no cache: é aberta por quem confere, sem o app (de verdade só desde a v72).
// v71 (25/11/2026): FASE 10, Membros volta 9 — a casca (abrirAba: o aviso da Geral abre Estrutura -> Órgãos) e os módulos reunioes.js e
// catalogos-estrutura.js (encerrar a cadeira e a vaga de comissão pedem o motivo). Pula a v67 a v70 (usadas no ramo do acesso). Só no ramo
// v10-membros-svelte e na homologação.
// v72 (25/11/2026): FASE 10, Membros volta 10 — a página pública do QR da carteirinha (conferir.html e conferir.js) passa direto pelo fetch abaixo, como a da
// credencial: o endereço leva o código do QR, que nunca vence, e não pode ficar guardado no aparelho de quem confere (importante 3 do portão v9; até a v71 ela
// caía no cache, ao contrário do que dizia o comentário da v66). A troca de versão apaga o cache antigo no activate, e com ele os endereços já guardados.
// Mudaram também o script.js (o pedido de texto com o rótulo do botão e o limite) e os módulos pessoas.js, reunioes.js, catalogos-estrutura.js e
// projetos-assembleia.js (encerrar a cadeira pede o motivo em todos os botões; a carta de quem está em arrolamento não se imprime). Só no ramo
// v10-membros-svelte e na homologação.
// v70 (25/11/2026): acesso parte 3 — a situação na ficha da pessoa: a licença por candidatura fora do seletor e só para leitura de quem está nela, com a dica
// (pessoas.js, index.html). Número bem acima da v66 dos ramos em construção, para não colidir.
// v73 (26/11/2026): a mescla do acesso parte 3 (v70) no ramo v10-membros-svelte (v72): os dois lados mudaram o pessoas.js, o meu-painel.js e o index.html,
// e a casca nova baixa tudo junto. Acima da v72 deste ramo e da v71 da homologação.
// v105 (09/12/2026): #142, os papéis de acesso de 09/12 — o script.js (a aba Financeiro abre também com "financeiro_ver", só para ver). Número bem acima
// da v97 da homologação e dos ramos em construção, para não colidir.
// v106 (09/12/2026): #142 no Financeiro novo — o script.js (a aba "financas" abre também com "financeiro_ver"; as telas escondem lançar, fechar e
// pagar de quem só vê). Acima da v105 do ramo acesso-papeis-0912.
// v80 (04/12/2026): #118 — a tela antiga das cartas sem a carta de mudança (index.html, pessoas.js). Acima da v76 da homologação e da v75 do login;
// abaixo da v90 da Estrutura, para não colidir.
// v74 e v75 (03/12/2026): o login novo (#120) — a entrada com a matrícula e a senha, o aparelho lembrado e o "Sair" que se repete quando volta a internet.
// v90 (02/12/2026): FASE 10, a Estrutura nova (módulo 3) — o index.html (os pontos de montagem; o conteúdo antigo da aba Estrutura foi para Catálogos),
// a casca (abrirEstruturaSvelte e o telas.css único), o script.js e o meus-dados.js (os ganchos). As telas (app/svelte/estrutura.js) ficam fora da
// instalação, como as de Membros. Número bem acima da homologação (v75) e dos outros ramos em construção, para não colidir. Só no ramo v10-estrutura-svelte.
// v91 (04/12/2026): a mescla do login novo (v76) no ramo da Estrutura (v90): os dois mudaram a casca, o script.js e o index.html; acima dos dois.
// v92 (04/12/2026): a Estrutura F5 (o acesso pelo cargo). v93 (08/12/2026): a mescla do login sem o link de criar a senha (v77; a senha nunca cai por
// causa de cargo, decisão final do Presidente): a casca nova troca o script.js; acima das duas. v94 (09/12/2026): a Estrutura F6d, "O meu acesso no
// sistema" aberto da Minha vida (a casca ganhou abrirMeuAcesso).
// v76 (04/12/2026): o link de criar a senha quando o cargo chega. v77 (08/12/2026): o link sai (a senha nunca cai por causa de cargo, decisão final do
// Presidente); a casca nova troca o script.js sem a página do link.
// v78 (08/12/2026): "Crie a sua senha" no jeito da r37-senha (a matrícula fixa, o olho, as conferências ao vivo, o "Lembrar") e a tela da senha
// provisória na ficha (Svelte); a casca nova baixa o index.html, o script.js, o style.css e o casca.js juntos.
// v107 (09/12/2026): o ramo de produção do Membros (as pendências, v80, e o login novo com o juntar fichas, v78, juntos). Acima da v106 dos ramos do Financeiro, para não colidir.
// v109 (09/12/2026): "Meus vínculos" só lê (M-1 da #90, só a secretaria liga): o index.html, o script.js e o meus-dados.js. Número bem acima da v106 do
// Financeiro e dos outros ramos, para não colidir.
// v110 (10/12/2026): a v107 e a v109 juntas no ramo de produção do Membros (os ajustes de 09/12 mesclados). Acima de todos os ramos, para não colidir.
// v115 (10/12/2026): o ramo de produção do Financeiro (a v106) com a main do Membros (a v110) mesclada: os dois lados mudaram o script.js, o
// index.html, o meus-dados.js e o casca.js. Acima da v110 da main e da v111 que um ramo em construção sobre a main pode pegar, para não colidir.
// v116 (10/12/2026): o ramo de produção do Membros de 10/12 (o “só ver” do cadastro, #147, e o acesso até uma data, #148, mudam o index.html,
// o script.js, o permissoes.js e o pessoas.js). A 2ª leva do Financeiro usa a v117 e o lote, a v118, para não colidir.
// v117 (10/12/2026): o ramo de produção da 2ª leva do Financeiro (a v106) com a main (a v115: a 1ª leva e o Membros) mesclada; em 11/12,
// com a main de novo (a v116 do Membros). Acima da v116 da main, para não colidir.
// v119 (15/12/2026): o celular do Membros (#163, o portão de 15/12): o style.css (a sombra da gaveta só com ela aberta). Acima da v117 da 2ª leva
// do Financeiro (já na main, PR #169) e da v118 do lote, para não colidir.
// v120 (11/12/2026): a main de 11/12 (o Membros e o Financeiro da 1ª leva) mesclada no ramo da Estrutura (v94): os dois lados mudaram a casca, o
// script.js, o index.html e o meus-dados.js. Acima da v117 da 2ª leva do Financeiro e da v118 do lote, para não colidir.
// v121 (15/12/2026): a main de 15/12 (a 2ª leva do Financeiro e o lote, a v117) mesclada no ramo da Estrutura (a v120): os dois lados mudaram a casca
// (o registrarAcoes) e as páginas públicas de conferir. Acima da v120 do ramo e da v119 do Membros no celular, para não colidir.
// v122 (16/12/2026): o M-2 do portão da Estrutura: no index.html, Órgãos e Catálogos do menu do módulo só para a Geral (so-geral).
// v123 (16/12/2026): a main de 16/12 (o Membros e o Financeiro no celular, a v119; a migração 191) mesclada no ramo da Estrutura (a v122): os dois
// lados mudaram a casca (o style.css da main; o index.html do ramo). Acima da v122 do ramo, para não colidir.
// v124 (22/12/2026): #196, os restos do sistema antigo saíram da Estrutura (o botão antigo, os órgãos locais, os níveis e o formulário grande das
// congregações): index.html, script.js, casca.js, catalogos-estrutura.js, meus-dados.js, reunioes.js, distritos.js e territorio.js mudaram junto.
// v125 (22/12/2026): as cartas do membro (#226) mudam o index.html, o script.js e o pessoas.js. Acima da v124 do ramo da Estrutura, para não colidir.
// v126 (22/12/2026): a Carta de Recomendação sem empecilho (#241) muda o index.html, o script.js, o pessoas.js e o style.css. Acima da v125 do ramo das cartas (#226).
// v127 (22/12/2026): os meses do batismo (#247): o index.html e o consagracoes.js. Acima da v126 da Carta (#241), para não colidir.
// v130 (23/12/2026): a Estrutura com a diretoria da Geral (#242), sobre os meses do batismo (a v127). A 128 e a 129 são de outros ramos.
// v131 (23/12/2026): a Estrutura no menu de quem tem o acesso do cargo (#264) e as telas do Financeiro de quem tem dois cargos (#265). Sobre a v130 da Estrutura (#242).
// v132 (23/12/2026): o "Tirar do cargo" na Estrutura (#271), sobre a v131 do acesso (#264, #265).
// v134 (28/12/2026): as despesas da congregação (#137): o ícone do clipe (modulos/casca.js) e o script.js. Sobre a v132; a 133 é de outro ramo.
// v140 (28/12/2026): os textos do Cadastro rápido (#278), sobre a v132 do "Tirar do cargo" (#271). Da 133 à 139 são de outros ramos.
// v142 (28/12/2026): a fila de cadastros sem promessa de e-mail e com os 7 dias de quem entrou sozinho (#281), sobre a v140 (#278). A 141 é de outro ramo.
// v143 (28/12/2026): a fila de cadastros com mais de 50, com o "Ver mais" (o I-2 do portão da #281), sobre a v142 (#281).
// v145 (28/12/2026): na fila, os dados de quem vem pelo site para conferir e aceitar (#100), sobre a v143. A 144 é de outro ramo.
// v147 (28/12/2026): a publicação do PR #239.
// v148 (28/12/2026): na fila, os 7 dias também com quem veio pelo site, os descartados e o aviso lido em voz alta (#100), sobre a v145. A 146 e a 147 são de outros ramos.
// v152 (29/12/2026): as tabelas antigas voltam a rolar de lado no celular (#305), só o style.css. Da 133 à 151 são de outros ramos.
// v153 (29/12/2026): o menu da esquerda não encolhe mais sozinho (#312): casca.js, meus-dados.js e as telas Svelte.
// v160 (29/12/2026): a senha sempre basta (#320): o index.html, o script.js e os módulos que falam da confirmação. Da 153 à 159 são de outros ramos.
// v159 (29/12/2026): com o menu aberto no tablet e no notebook com zoom, as telas do Membros e a Minha vida cabem no espaço (#319): style.css e as telas Svelte. Da 154 à 158 são de outros ramos.
// v157 (29/12/2026): a busca do alto abre o Financeiro novo (#317): o script.js e o casca.js. Da 153 à 156 são de outros ramos.
// v155 (29/12/2026): os saldos de abertura, um centro de custo por vez e valendo na hora (#313), sobre a v152. A 153 e a 154 são de outros ramos.
// v156 (29/12/2026): os blocos de recibo que já estavam com as congregações (#316), a tela nova e os textos dos blocos (svelte/). A 153 à 155 são de outros ramos.
// v164 (30/12/2026): o Painel de Finanças (#323), com os saldos de abertura (#313, a v155). A 154 e da 156 à 163 são de outros ramos e da homologação.
// v165 (30/12/2026): o Conselho Fiscal no Financeiro abre a parte dele (#327) e o Relatório do mês com o mês em curso (#328); Minhas contribuições sem o número do bloco (#322): casca.js e as telas Svelte. Da 154 à 164 são de outros ramos.
// v166 (30/12/2026): completar a ficha na hora de pôr no cargo (#325): só as telas Svelte. Da 154 à 165 são de outros ramos.
// v173 (30/12/2026): o pacote de 30/12, sobre a v160: a #319 (v159), a #317 (v157), a #313 (v155), a #316 (v156), a #323 (v164) e a #327, a #328 e a #322 (v165), a #325 (v166), a #326, a #329, a #332, a #333 e a #334 juntas. Da 161 à 163, a 166, a 168, a 170 e a 172 são do homolog e de outros ramos; a 167, a 169 e a 171 foram o começo do pacote.
// v175 (30/12/2026): a tela "Saldos de abertura" saiu do Financeiro (o menu, o Painel e os textos): a casca nova baixa junto.
// v178 (30/12/2026): a importação com a situação e o endereço (#340): o aviso da prévia e do resultado. A 176 e a 177 são de outros ramos.
// v181 (31/12/2026): o pacote de depois da importação, sobre a v178: o bloco pela metade na entrega (#316) e a saída do Excluir congregação (#333). A 177 foi a desses dois ramos; a 176, a 179 e a 180 são do homolog.
// v182 (30/12/2026): excluir a ficha que não devia ter entrado, uma ou várias, em Membros (#341): a casca nova baixa junto.
// v183 (31/12/2026): a Fila de cadastros descarta vários do site de uma vez e marca o que conferir com atenção (#338), sobre a v181: só as telas Svelte. A 182 é de outro ramo.
// v184 (31/12/2026): #330 — "Totais da área" em Finanças para o pastor de área, e a escolha em Perfis de acesso: a casca nova baixa junto.
// v186 (31/12/2026): pôr no cargo, a pesquisa mostra primeiro quem começa com o que foi digitado (#335; a ordem é do servidor). Da 182 à 185, são de outros ramos do dia.
// v187 (31/12/2026): a hora de Belém em Minhas Sessões e nas outras telas que liam a hora em UTC (#348): script.js e módulos. Da 182 à 186 são de outros ramos.
// v188 (31/12/2026): o saldo anterior como entrada em todo centro (#339): só as telas Svelte do Financeiro. Da 182 à 187 são de outros ramos.
// v189 (31/12/2026): a revisão do acesso avulso de 1 em 1 ano, que só avisa (#352): os textos da Conformidade, no index.html.
// v190 (01/01/2027): o dinheiro que fica com a congregação e a nota antes de pagar (#354): só as telas Svelte do Financeiro.
// v191 (01/01/2027): reabrir a congregação fechada, em Áreas e números (#277); a casca muda para as telas novas da Estrutura chegarem a todos.
// v192 (01/01/2027): o acesso por e-mail no lugar da senha provisória (#356): a tela de entrada pelo botão, Pessoas, Senha para entrar e Enviar o acesso.
// v193 (01/01/2027): a saída do rol com a carta, o abandono, o falecimento, o que fica guardado e a volta (#78): as telas Svelte do Membros, a página /carta e o index.html.
// v199 (01/01/2027): o painel da busca do alto e o dos avisos recebem o toque (#379): index.html e style.css. Da 194 à 198 são de outros ramos.
// v200 (01/01/2027): a conferência do Membros (#106): a lista guarda a busca ao voltar, o cadastro avisa o erro na etapa e o cadeado diz o motivo.
// v201 (01/01/2027): a folha do mural com o número do recibo e a planilha com dois blocos (#322): só as telas Svelte do Financeiro.
const CACHE_NOME = "ieadespa-app-shell-v201";
const ARQUIVOS_SHELL = ["/", "/index.html", "/eventos.js", "/script.js", "/modulos/afm.js", "/modulos/arquivos.js", "/modulos/assistencia.js", "/modulos/calendario.js", "/modulos/canais.js", "/modulos/casca.js", "/modulos/catalogos-estrutura.js", "/modulos/checkin-infantil.js", "/modulos/comunicacao.js", "/modulos/consagracoes.js", "/modulos/crise-seguranca.js", "/modulos/cuidado-pastoral.js", "/modulos/disciplina.js", "/modulos/discipulado.js", "/modulos/distritos.js", "/modulos/doacoes.js", "/modulos/ebd.js", "/modulos/educacao-continuada.js", "/modulos/endereco.js", "/modulos/enquetes.js", "/modulos/entidades-vinculadas.js", "/modulos/escalas.js", "/modulos/eventos-congressos.js", "/modulos/expansao.js", "/modulos/financeiro.js", "/modulos/identidade-visual.js", "/modulos/meu-painel.js", "/modulos/meus-dados.js", "/modulos/ministerio-menores.js", "/modulos/missoes.js", "/modulos/ouvidoria.js", "/modulos/permissoes.js", "/modulos/pessoas.js", "/modulos/projetos-assembleia.js", "/modulos/protecao.js", "/modulos/psc.js", "/modulos/relatorios-departamentos.js", "/modulos/reunioes.js", "/modulos/seminario.js", "/modulos/setores-tecnicos.js", "/modulos/territorio.js", "/modulos/voluntariado.js", "/style.css", "/manifest.json", "/vendor/xlsx.full.min.js", "/vendor/simplewebauthn-browser.js"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE_NOME).then((cache) => cache.addAll(ARQUIVOS_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE_NOME).map((n) => caches.delete(n))))
  );
  self.clients.claim();
});

// Network-first pro shell (sempre pega a versão mais nova quando online),
// cache como fallback (offline ainda abre alguma coisa). Nunca intercepta
// /api/ — chamada à API sem rede precisa falhar de verdade (o script.js já
// trata isso com toast de erro), não devolver um cache velho de dado.
self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  if (url.origin !== self.location.origin) return;   // fontes do Google etc.: o navegador busca direto (o fetch() do service worker cairia no connect-src 'self')
  if (url.pathname.startsWith("/api/")) return;
  if (evento.request.method !== "GET") return;
  // v6.9 — a página pública de verificação de certificado nunca passa pelo
  // cache: a URL carrega o código do certificado, e o cache do aparelho (às
  // vezes compartilhado) não deve guardá-lo. Também nunca cai no index.html
  // quando offline: melhor o erro do navegador do que o app no lugar dela.
  if (url.pathname === "/verificar.html") return;
  // v8.4 — a página do QR da credencial também passa direto: o endereço leva o código de segurança, que não pode ficar guardado no aparelho de quem leu (revisão independente)
  if (url.pathname === "/credencial.html" || url.pathname === "/credencial.js") return;
  // v72 — a página pública do QR da carteirinha (o QR fixo) também passa direto: o endereço leva o código, que nunca vence (portão v9, importante 3)
  if (url.pathname === "/conferir.html" || url.pathname === "/conferir.js") return;
  // Estrutura F4 (04/12/2026) — a página pública do QR do termo de posse também passa direto: o endereço leva o código de conferência do termo
  if (url.pathname === "/conferir-termo.html" || url.pathname === "/conferir-termo.js") return;
  // Membros, missão B, fatia 2 (#78) — a página pública do QR da carta de mudança também passa direto: o endereço leva o selo da carta
  if (url.pathname === "/carta" || url.pathname === "/carta.html" || url.pathname === "/carta.js") return;
  // FASE 10, Financeiro, parte 10 (#127) — a página pública do QR do recibo do repasse e das folhas do mural também passa direto: o endereço leva o código do papel
  if (url.pathname === "/conferir-financeiro.html" || url.pathname === "/conferir-financeiro.js") return;
  // v9.5 — a página do mapa do Google (moldura com sandbox) passa direto: nunca cai no index.html nem fica guardada
  if (url.pathname.startsWith("/mapa-territorial.")) return;

  evento.respondWith(
    fetch(evento.request)
      .then((resposta) => {
        const copia = resposta.clone();
        // a cópia fica com o endereço sem o que vem depois do "#": essa parte é só da tela
        caches.open(CACHE_NOME).then((cache) => cache.put(evento.request.url.includes("#") ? evento.request.url.split("#")[0] : evento.request, copia));
        return resposta;
      })
      // v6.10 — só uma NAVEGAÇÃO cai no index.html quando offline; um script ou
      // folha de estilo de fora (CDN, fontes) sem cache falha de verdade, em vez
      // de receber HTML no lugar (que virava erro de sintaxe no console).
      .catch(() => caches.match(evento.request).then((r) => r || (evento.request.mode === "navigate" ? caches.match("/index.html") : Response.error())))
  );
});

self.addEventListener("push", (evento) => {
  let dados = { titulo: "IEADESPA", mensagem: "Você tem uma notificação nova." };
  try { dados = evento.data.json(); } catch (e) { /* payload sem JSON — usa o padrão acima */ }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo || "IEADESPA", {
      body: dados.mensagem || "",
      icon: "/icones/icone-192.png",
      badge: "/icones/icone-192.png"
    })
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(
    self.clients.matchAll({ type: "window" }).then((lista) => {
      const existente = lista.find((c) => "focus" in c);
      if (existente) return existente.focus();
      return self.clients.openWindow("/");
    })
  );
});
