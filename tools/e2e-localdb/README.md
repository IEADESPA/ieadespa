# Verificação ponta a ponta contra o SQL Server local (LocalDB)

Roda os **handlers reais** (`api/Gestao…/index.js`) contra um SQL Server de verdade, sem tocar na produção nem
na homologação. Nasceu na v7.5 e foi refeito na v7.6 como ferramenta guardada aqui, para a próxima versão não
precisar recriá-lo. Só funciona no Windows com o **SQL Server Express LocalDB** (`sqllocaldb`) instalado.

## Por que existe

Os testes de unidade (`npx jest` em `api/`) simulam o banco: não exercitam os gatilhos, os `CHECK`, os índices
únicos, as transações nem as corridas. Cada versão com migração achou, aqui, defeitos que os testes de unidade não
viam (na v7.6: o nome de uma permissão acima do limite da coluna, que derrubaria o deploy).

## Como funciona

- `shim-mssql.js` troca o módulo `mssql` (com `node -r`) por uma ponte para `ponte.ps1`, um PowerShell que mantém
  **uma** conexão `System.Data.SqlClient` aberta e conversa por linhas JSON. O driver do Node não conecta no LocalDB.
  A transação do shim segue a do driver (desde a #197, 17/12/2026): um pedido por vez; o 2º em paralelo e o rollback com um pedido em curso
  são recusados (EREQINPROG), e o rollback recusado deixa a transação aberta, como na produção. Desde a #200 (18/12/2026), como no driver,
  o pedido guarda em `parent` a transação (ou o pool) e a transação avisa "commit" só no commit que gravou (o `auth.js` marca aí a sessão derrubada).
  Desde a #205 (18/12/2026), a transação que não começou ou já fechou recusa o commit e o rollback com ENOTBEGUN, sem aviso, como o driver
  (`e2e-205-simulador-transacao.js`, em qualquer base: antes, o fecho dobrado passava calado e o commit de uma transação velha gravava a nova).
  O que a ponte ainda não imita: depois de um erro de SQL ela reabre a conexão e esquece a transação, e o commit seguinte passa sem aviso; no driver,
  a transação abortada recusa o commit (EABORT). E o PEDIDO numa transação que não começou ou já fechou roda calado, fora dela; no driver,
  ele é recusado (ENOTBEGUN).
- `lib.js` tem os ajudantes dos roteiros (sessões assinadas, `chamar`, o fuzz com lixo em todo campo, o "retrato" do banco).
- `worker.js` + `e2e-6-corridas.js` fazem **corridas de verdade**: cada processo tem a sua conexão.
- `bases.ps1` salva e restaura cópias do banco (LocalDB Express não aceita `COMPRESSION`).
- Instância padrão: `(localdb)\psc7`, banco `ieadespa_local` (mude com a variável `E2E_CS`). Banco próprio (dois trabalhos ao mesmo
  tempo): `E2E_CS` com o banco, e `E2E_INSTANCIA` e `E2E_BANCO` para o `bases.ps1` e o `recriar-banco.ps1` (o `preparar`; antes da #200 ele
  apagava o `ieadespa_local` de quem estivesse nele). Desde a #205, o `preparar` para na hora quando o `recriar-banco.ps1` não recria o banco (antes
  seguia e só caía no `base salvar`).

## Uso

```bash
sqllocaldb start psc7                       # uma vez
bash rodar.sh preparar                      # ~15 min: migra do zero (executor do deploy) + cenário + salva a base
bash rodar.sh roteiro e2e-3-atos.js e2e-5-seguranca.js   # segundos para restaurar; o 5 continua o estado do 3
bash rodar.sh roteiro e2e-2-vinculos.js
bash rodar.sh roteiro e2e-4-vistoria.js
bash rodar.sh roteiro e2e-6-corridas.js
```

Os roteiros 2 a 6 são os da **v7.6** (Setores Técnicos e Termo de Vistoria); servem de modelo para os das versões seguintes.
O cenário (`e2e-1-setup.js`) cria congregações, pessoas e lideranças fictícias, confere as garantias da migração
142 (gatilhos, `CHECK`, permissões, idempotência) e grava `cenario.json` (ignorado pelo git).

Cada versão parte da base da anterior (`BASE=...`):

- **v7.7** (ministério com menores), base `cenario-menores`: `e2e-7` (setup) e `e2e-8` a `e2e-12`.
- **v7.8** (incidentes de proteção), base `cenario-protecao`: `e2e-13` (setup e migração 144), `e2e-14` (fluxos), `e2e-15` (segurança),
  `e2e-16` (corridas com vários processos) e `e2e-17` (o que a revisão independente pediu: vínculo do envolvido, tetos, regra obrigatória,
  rotina horária, reenvio de e-mail).
- **v7.10** (check-in infantil), base `cenario-checkin` (`bash rodar.sh preparar-checkin` a refaz a partir da `cenario-protecao`): `e2e-18` (migração 145 e cenário),
  `e2e-19` (fluxos), `e2e-20` (segurança), `e2e-21` (corridas com vários processos) e `e2e-22` (a revisão adversarial do servidor: encerrar a sala, autorizados × responsável
  revogado, portão da EBD, retenção, avisos que não falham em silêncio, cache dos prazos). **Cada um parte da base sozinho** (não rode dois no mesmo banco).

- **v7.11** (cuidado pastoral), base `cenario-pastoral` (`bash rodar.sh preparar-pastoral` a refaz a partir da `cenario-protecao`, aplicando a 148, a 149, a 150 e a 151 duas vezes): `e2e-23` (migração 148:
  esquema, CHECK, gatilhos, a marca de purga das notas, permissão, papel, prazos, avisos, retenção; e o cenário com a Região, o Superintendente e 30 domingos de EBD), `e2e-24` (fluxos:
  detecção, território, pessoa acompanhada, responsável por PIN, notas e leituras, pedidos, risco, escada, regra dos 30 dias, retenção, LGPD), `e2e-25` (segurança), `e2e-26` (corridas) e `e2e-27` (o que a revisão adversarial
  independente pediu: mudança de congregação, licença, Extensão, urgente, liderança citada, socorro que não se perde, fila com 410 itens, sonda do cadastro, anonimização) e `e2e-28` (v7.11.1, o mural de oração do site: esquema da 149, rota que falha
  fechada, o comum que não grava, o confidencial e o com risco guardados só no nível geral, aviso na hora sem o texto, quem vê, marcação à mão que não cala outro aviso, rotina e retenção),
  `e2e-29` (v7.12, comunicação: esquema da 150, consentimento com a impressão digital do texto, ficha em papel, modelos, grupo vivo cortado pelo território, envio com a fila e as
  cotas, 429, consentimento retirado no meio, cancelamento, convocação com ciência e "não alcançados", link de saída sem login, retenção e exclusão LGPD) e `e2e-30` (corridas: seis
  rodadas da fila juntas sem e-mail repetido e dentro do teto da hora, o mesmo envio em quatro processos, quatro mudanças de consentimento da mesma pessoa),
  `e2e-31` (v7.14, identidade visual: esquema e gatilhos da 151, a porta, o ciclo aberto pela Diretoria, temas já usados, sugestões com igual e parecido, triagem sem
  o nome de quem mandou, a votação que abre sozinha no dia 22 e é votada pela Enquete, o fechamento e a apuração depois da meia-noite do dia 30, cores e artes, o resultado
  do culto, os avisos só à Diretoria, empate e desempate, o botão, LGPD, Meus Dados, retenção e lixo em cada campo; o relógio da regra vai a 2027 e 2028 por
  `usarRelogio`) e `e2e-32` (corridas: seis sugestões da mesma pessoa, o mesmo tema por seis pessoas, a votação aberta por quatro acessos, quatro votos da mesma pessoa,
  a rotina e acessos apurando juntos, quatro artes e dois resultados ao mesmo tempo, cancelar o ciclo e sugerir juntos) e `e2e-39` (o banco com
  READ_COMMITTED_SNAPSHOT ligado, como o Azure SQL: o voto em curso entra na contagem do encerramento e o "no máximo 3" e o tema único seguem valendo; liga e desliga sozinho).
- **v7.15** (crise e porta-voz único; segurança da congregação), base `cenario-crise` (`bash rodar.sh preparar-crise` a refaz a partir da `cenario-pastoral`, aplicando a 152 duas
  vezes): `e2e-33` (esquema da 152 e a categoria CRISE na comunicação; quem entra; abrir com o aviso a toda a liderança — sininho na hora, celular na primeira rodada, e-mail na
  fila passando na frente de um comunicado e dentro do teto da hora —, o motivo que nunca vai no aviso, a crise única no banco, a faixa, o modelo do aviso fora da tela de
  comunicados, a ciência "Li o aviso"; manifestações e correções; pedidos da imprensa com o encaminhamento, a resposta e a correção; trocar o porta-voz cancelando o aviso velho da
  fila; encerrar, com quem saiu da liderança no meio recebendo o fim; a segurança: território, plano em versões, simulado, vistoria com pendência, AVCB e seguro, equipe só de adultos
  da congregação e a saída automática; os avisos do sininho; retenção, exclusão LGPD e Meus Dados; lixo em cada campo; auditoria) e `e2e-34` (corridas: quatro aberturas, seis
  manifestações, quatro correções da mesma, quatro primeiras respostas ao mesmo pedido, dois planos na mesma versão, a mesma pessoa na equipe por quatro, troca de porta-voz × fim
  e quatro encerramentos). Os roteiros `e2e-29` e `e2e-30` (v7.12) também passam sobre a `cenario-crise`.

- **Trava 7-C** (migração 153): `e2e-35` sobre a `cenario-crise` (as migrações rodando de novo não desfazem a base legal editada na tela; a 153, duas
  vezes, troca só o texto original; o esquema novo) e, sobre a `cenario-trava7c` (`bash rodar.sh preparar-trava7c`: a 153 duas vezes sobre a
  `cenario-crise`), `e2e-36` (as retenções da v7.2 a v7.4: justificativa da Ceia, ocorrência e administrador de canal, contato do convidado, com o
  gatilho do relógio e a rotina diária de verdade) e `e2e-37` (a rodada da madrugada só com o aviso de crise; a região sem Superintendente; o teto de
  e-mails da crise lido da configuração). Os roteiros da v7.11 a v7.15 (`e2e-24` a `e2e-30`, `e2e-33`, `e2e-34`) passam sobre a `cenario-crise`.
- **Trava 7-C** (costuras entre a proteção, o cuidado pastoral, a comunicação e a crise), sobre a `cenario-trava7c` (a mesma do
  `preparar-trava7c`, que aplica a 153 e a 154 duas vezes): `e2e-40` (o cuidado pastoral × a proteção de crianças: a liderança com pendência reservada fora do item, da nota, do pedido e da busca do menor, o item que sai
  dela e sobe ao degrau de cima; o sinal de risco sobre criança só com o nível geral e o aviso à Proteção; o reenvio do mesmo item do site; a concessão de departamento; a exclusão
  LGPD de quem era o responsável), `e2e-41` (a crise e a comunicação: o menor fora do aviso, o suspenso fora da fila e do fim, a delegação que avisa, a equipe de segurança, a
  leitura que vira prova na exclusão LGPD, os contatos das versões antigas do plano, Meus Dados sem corte, o IP do consentimento) e `e2e-42` (corridas: os tetos do dia do
  pedido de visita e do pedido da imprensa contados dentro da trava).
- **Trava 7-C** (a saúde do check-in, item I1), sobre a `cenario-checkin` (`bash rodar.sh preparar-checkin`): `e2e-38` (revogar o consentimento de saúde e
  apagar a saúde e as cópias na MESMA transação, pelo responsável e pela ficha; o apagar que falha no meio — um gatilho de teste — não deixa a revogação pela metade;
  corridas de revogar × gravar a saúde × check-in em vários processos, sem 500, sem deadlock e sem saúde órfã; e, com READ_COMMITTED_SNAPSHOT ligado como no Azure, a revogação
  a meio caminho segurando a trava enquanto outro processo grava a saúde e faz o check-in — prova determinística da trava). `E2E38_RODADAS` muda o número de rodadas (padrão 6).
- **Trava 7-C, as decisões de 23/10/2026** (migração 155, aplicada duas vezes no `preparar-trava7c`), sobre a `cenario-trava7c`: `e2e-43` (o dinheiro do voluntário só avisa:
  o fornecedor pessoa física ligado à matrícula no território, os avisos de voluntário ativo, pagamento habitual e cachê/comissão que só gravam depois da confirmação, a saída e
  os avisos numa transação, o resumo do mês, Meus Dados), `e2e-44` (funções com menores: as marcas de departamento e cargo, a nomeação que avisa sem o motivo, o painel da
  Diretoria × da Proteção, o aviso pelo motor que nunca vai à própria pessoa e se repete no mês seguinte), `e2e-45` (atores, território, sondas e lixo) e `e2e-46` (corridas).

- **v8.1** (AFM e faltas da CLI, migração 156), base `cenario-afm` (`bash rodar.sh preparar-afm`: a `cenario-trava7c` com a 153 a 155 reaplicadas e a 156 duas
  vezes) — hoje só o degrau da `cenario-escada`: desde a v8.3 o código da AFM lê as colunas do CHM (158), então os roteiros da v8.1 rodam com
  `BASE=cenario-escada` (Trava 8-A). Cada roteiro monta o próprio cenário (`lib-afm.js`): `e2e-47` (esquema da 156; tipo da reunião; 3 faltas seguidas com exclusão só pelo sistema, sem perder o
  cargo; providências, comunicação e readmissão que recomeça a contagem pela ordem das reuniões; catálogo da justificativa no pedido e na Secretaria; Extraordinária que não
  conta; Sessão Magna com as duas turmas e a falta dupla; desmatrícula, reprovação, licença para oficiar no batismo, rematrícula; Reitor, docentes e CDER; Meu Painel, Meus
  Dados, avisos, rotina, retenção e auditoria — com `E2E_CONTRATO=1` grava as respostas reais para `tools/front-afm`), `e2e-48` (401 em toda ação, PIN, território, nível
  geral, 404, justificativa só a própria e no território, lixo em cada campo) e `e2e-49` (corridas: seis apurações, justificativas × apurações, readmissões, reprovações,
  rematrículas, nomeações de Reitor, mestres da CDER, matrícula automática) e `e2e-50` (o que a revisão independente do servidor pediu: só o nível geral mexe no que conta
  falta, ninguém na própria falta, uma reunião que conta por dia e "não conta falta", período fora que interrompe, pedido pendente que segura a exclusão, exclusão refeita
  na apuração atrasada, Seminário só da AFM, quórum da Magna só da Câmara, motivo fora da trilha e do nível local, CEI e o certificado na rematrícula).
  Os roteiros põem cada reunião que conta numa data passada diferente (uma por dia, como no sistema).
- **v8.2** (Escada ministerial, migração 157), base `cenario-escada` (`bash rodar.sh preparar-escada`: a `cenario-afm` com a 157 duas vezes). Cada roteiro monta o
  próprio cenário (`lib-escada.js`): `e2e-51` (esquema da 157; prévia, protocolo e cada avanço conferindo os requisitos; a conclusão que troca cargo, Função e histórico
  juntos; interstício pelo histórico; queima de etapas; teto das obreiras; nomeação do Presidente com o nivelamento; outra convenção; Evangelista e Pastor só por indicação
  do Presidente; disciplina com o motivo só ao nível geral; "no cargo desde"; candidato, CHM concedido e revogado no meio do processo; veto técnico; cadastro com cargo e
  dízimo só no nível geral; vacância e minimização; Meus Dados — com `E2E_CONTRATO=1` grava as respostas reais para `tools/front-escada`), `e2e-52` (401, PIN, geral sem
  a permissão, Dirigente fora do escopo e sem os atos do geral; lixo em todo campo sem 500 nem mudança no banco) e `e2e-53` (corridas: quatro protocolos, quatro
  "avançar" na última etapa, vetos contra avanços, "no cargo desde", trocas de cargo, matrículas de candidato e CHM ao mesmo tempo) e `e2e-54` (o que as revisões
  independentes pediram: o próprio no cadastro, a ficha velha que não desfaz a promoção, o sexo que não se apaga, a data antes de 2000, a 157 reaplicada sem refazer o
  preenchimento, o CHM usado na promoção e levado na rematrícula, o teto das obreiras em toda modalidade, veto só em processo de cargo, candidato, data de Brasília,
  conclusão refeita dentro da trava). Desde a v8.3, `concluir()` percorre a esteira nova inteira (CEI, homologação, taxa e cerimônia).
- **v8.3** (Consagração e documentação, migração 158), mesma base `cenario-escada` (a `preparar-escada` aplica a 158 duas vezes). `e2e-55` (documentos da indicação; fila
  e parecer do CEI com sabatina, escrutínio do divorciado e INAPTO; processo antigo sem parecer; homologação do Presidente e da CLI, em lote; taxa com centavos, remoção e
  quem registra; CHM como documento — emitido, substituído, usado na subida, quem baixa; cerimônia — comissão, candidatos, roteiro com casal e diplomação, diplomas
  impressos com o código reservado, presença, ausência que perde no ano, taxa fora do prazo, retirar, cancelar; diploma verificável; Meus Dados; minimização), `e2e-56`
  (401, PIN, liderança local, geral sem a permissão certa; ids ruins; ninguém no próprio processo; a disciplina que não vaza pelo parecer; lixo em todo campo sem 500 nem
  mudança no banco) e `e2e-57` (corridas: pareceres, homologações, o mesmo processo em duas cerimônias, impressões dos diplomas, registrar × cancelar × retirar, CHM) e
  `e2e-58` (o que a revisão independente do servidor pediu: a lista inteira da cerimônia, presentes e ausentes; a cerimônia não antes da homologação; o dossiê da
  indicação; o CEI fora do próprio processo; a homologação não anterior ao parecer; reprovar solta a cerimônia e o código; ex-cônjuges; dois casamentos e o escrutínio).
  O cadastro assina o link da foto: o `lib.js` usa a conexão pública de desenvolvimento do armazenamento (`UseDevelopmentStorage=true`), que assina sem rede.
- **v8.4** (Credencial digital, migração 159), mesma base `cenario-escada` (a `preparar-escada` aplica a 159 duas vezes). `e2e-59` (emitir; a credencial no Meu
  Painel com o QR e o PDF; a leitura pública do QR só com o mínimo e a situação de agora — AFM inativa, processo só aberto que não aparece, afastamento, sem comunhão —;
  códigos ruins; o limitador; nova via, cancelar; pedido e registro de impressão; lote; Meus Dados; a minimização que recolhe a credencial; quem pode o quê; lixo; e o
  que a revisão pediu: exclusão e Disciplina Rigorosa lidas do processo, recurso que não suspende, exclusão pendente do CEI que não vale, recolhimento na exclusão
  homologada, no desligamento e no abandono, o lote que não desfaz um cancelamento e anda de 60 em 60, licença como membro ativo) e
  `e2e-60` (corridas: emitir, nova via, emitir × cancelar × nova via, dois lotes). Com `E2E_CONTRATO=1` o `e2e-59` grava as respostas reais para
  `tools/front-credencial`.
- **Trava 8-A** (migração 160), mesma base `cenario-escada` (a `preparar-escada` aplica a 160 duas vezes). `e2e-61`: a regra única de "quem está nas funções" (a
  licença para oficiar, a Comissão de Unção e o QR dizem o mesmo do suspenso, do de licença, do que tem a AFM inativa e da exclusão pendente do CEI); a recusa do CEI
  gravada e sem efeito; ninguém mexe no que conta para a própria escada (AFM, batismo no Espírito Santo, nascimento, admissão, estado civil); a matrícula inativa que
  recomeça como candidato; a saída que fecha os processos de cargo e revoga o CHM (a licença de candidatura não); a CLI que não homologa no Seminário nem na reunião
  "não conta"; a CIADSETA; a indicação antiga que vira nomeação; o processo antigo sem destino; a lista da tesouraria; a credencial na diplomação (nova via para o
  cartão impresso); a minimização que elimina diploma, CHM e processos; o tempo de Presbítero pelo histórico; a readmissão; Meus Dados. Desde a trava, o `rodar.sh`
  para quando uma migração ou uma base não fica pronta de verdade.

- **v8.5** (Trilha de discipulado, migração 161), mesma base `cenario-escada` (a `preparar-escada` aplica a 161 duas vezes). `e2e-62` (o catálogo de etapas e de
  tipos de marco só no nível geral, com pré-requisito em círculo recusado; o marco único, o só do nível geral, a data no futuro; as quatro fontes da etapa — marco,
  batismo nas águas, trilha de formação e escala realizada —, inclusive o curso pela trilha E pelo marco antigo; o batismo de urgência fora de ordem; a caminhada no
  perfil e a minha; o funil e os parados só do território; a rotina que abre o "próximo passo" na fila do cuidado — só passo recente, no máximo 20 por congregação,
  nunca de novo para a mesma etapa — e o fecha sozinho; a minimização que apaga os marcos; Meus Dados; lixo — com `E2E_CONTRATO=1` grava as respostas reais para
  `tools/front-discipulado`) e `e2e-63` (corridas em processos separados: quatro conversões da mesma pessoa, quatro rotinas, quatro etapas e quatro tipos iguais).
  Desde a v8.5 a `preparar-pastoral` aplica também da 156 à 161: a rotina diária do cuidado roda a da trilha de discipulado e o Meus Dados lê as colunas da
  fase 8 — a base do cuidado tem o esquema inteiro, como no deploy (o setup `e2e-23` confere os 11 prazos do cuidado, com o do discipulado).

- **v8.6** (Educação continuada, migração 162), mesma base `cenario-escada` (a `preparar-escada` aplica a 162 duas vezes; a `preparar-pastoral` também).
  `e2e-64` (a reciclagem anual: a edição, o aprovado só com a frequência mínima, ninguém lança o próprio resultado, a credencial não renovada para quem não foi
  aprovado no ano anterior — a licença, a Comissão de Unção, o QR e a escada dizem o mesmo —, a reposição, quem virou obreiro depois da edição; o exame bienal: sob
  observação, suspenso pela ausência, a ausência justificada só com o motivo, a repescagem depois do bienal, um bienal por ano; o painel, o perfil sem o texto da
  justificativa e a minha com ele; os avisos só de outubro em diante; a retenção de 2 anos e a exclusão LGPD da justificativa; Meus Dados; lixo — com
  `E2E_CONTRATO=1` grava as respostas reais para `tools/front-educacao`) e `e2e-65` (corridas em processos separados: quatro edições do mesmo ano, quatro bienais
  do mesmo ano, quatro lançamentos da mesma pessoa e quatro retenções).
- **v8.7** (o Seminário como sistema acadêmico, migração 163), mesma base `cenario-escada` (a `preparar-escada` aplica a 163 duas vezes; a `preparar-pastoral`
  também). `e2e-66` (o currículo e o ciclo de pré-requisitos; a matrícula no curso só com a matrícula ativa na AFM; a turma com o docente em exercício; a
  inscrição — fora do curso, o docente, o pré-requisito, outra turma aberta; a nota e a frequência pelo docente, só a turma encerrada vale, reabrir com o motivo; o
  aproveitamento com o parecer do Corpo Docente; a conclusão com o diploma, a trava de quem já concluiu e a anulação; a escada lendo o nível do histórico; o
  requisito de formação que exige uma disciplina; a declaração, o histórico e o diploma em PDF e na verificação pública; o perfil, a minha, a ficha e Meus Dados;
  lixo — com `E2E_CONTRATO=1` grava as respostas reais para `tools/front-seminario`) e `e2e-67` (corridas em processos separados: quatro matrículas no mesmo
  curso, quatro inscrições em turmas da mesma disciplina, pré-requisitos cruzados, quatro aproveitamentos, quatro conclusões e quatro históricos no mesmo dia).
- **Trava 8-B** (migração 164), mesma base `cenario-escada` (a `preparar-escada` e a `preparar-pastoral` aplicam a 164). `e2e-68` (só quem celebra oficia o
  batismo; a CLI por Ordenação com a credencial em dia; a vacância e a minimização na Academia e no Seminário; o docente em exercício e o Reitor homologado; a
  rematrícula com a reciclagem registrada; a Prova de Reintegração e o marco de si mesmo; a urgência do batismo; a taxa da consagração; o Seminário só em
  novembro; o nível lançado à mão desfeito pelo cancelamento do curso).
- **v9.1** (Entidades vinculadas, migração 165), base `cenario-entidades` (`bash rodar.sh preparar-entidades`: a `cenario-escada` com a 165 aplicada duas vezes).
  `e2e-69` (a migração; a porta; tipos e a formação do gestor; CNPJ de matriz e o alfanumérico; a CLI e a Assembleia; indicação, homologação e nepotismo; prestação de
  contas por período, atraso, apreciação e Conselho Fiscal; apuração, os 5 dias, a decretação só do Presidente, a caducidade dos 15 dias e a correção dela pela reunião
  feita a tempo; urgência, não ratificação e nova apuração; os CHECK e o índice; extinção e a Assembleia; Meus Dados; lixo em cada campo; `E2E_CONTRATO=1` grava
  `tools/front-entidades/contrato-real.json`) e `e2e-70` (corridas; `E2E_RCSI=1` liga o READ_COMMITTED_SNAPSHOT do Azure SQL).
- **v9.2** (Expansão, migração 166), base `cenario-expansao` (`bash rodar.sh preparar-expansao`: a `cenario-entidades` com a 166 aplicada duas vezes).
  `e2e-71` (a migração e o papel novo; a CME calculada; a abertura de Extensão com o Encarregado; o que cada um vê; a troca do Encarregado; a emancipação com o
  parecer da CME e a decisão da CLI movendo os membros, encerrando o acesso e derrubando as sessões; a nova congregação com a urgência e o parecer vencido;
  desistência e recusa; o que muda entre o pedido e a decisão; os CHECK e os índices; Meus Dados, Comissões e Projetos; lixo em cada campo; `E2E_CONTRATO=1` grava
  `tools/front-expansao/contrato-real.json`) e `e2e-72` (corridas; `E2E_RCSI=1` liga o READ_COMMITTED_SNAPSHOT do Azure SQL).
  Desde a #257 a congregação nova nasce com o centro de custo, e os roteiros que abrem congregação pedem uma base com a migração 200. As bases que o
  `rodar.sh preparar` refaz a têm (ele roda o executor inteiro). Uma `.bak` guardada de antes dela para em "Invalid object name 'FinCentrosCusto'":
  refaça as bases, ou rode o roteiro sozinho com `BASE=cenario-prod`. Na `tudo.sh` nada muda, porque ela refaz todas antes de começar.
- **v9.3** (Distrito, migração 167), base `cenario-distritos` (`bash rodar.sh preparar-distritos`: a `cenario-expansao` com a 167 aplicada duas vezes).
  `e2e-73` (o período legado da migração; o cadastro que não liga nem desliga; o decreto da CLI com o gatilho; o Pastor Distrital só pelo Presidente em Liderança;
  as cadeiras da CLI; o repasse do território fora do Rateio Geral e da situação do Tesouro; o Dízimo Institucional calculado e creditado no Tesouro Geral; o
  balanço anual com o NIF, a devolução e a versão 2; os avisos; quem vê o quê; a intervenção destituindo o CDE, cancelando a delegação e derrubando as sessões; o
  encerramento; a desativação; os CHECK e os índices; lixo em cada campo; Meus Dados; `E2E_CONTRATO=1` grava `tools/front-distritos/contrato-real.json`) e
  `e2e-74` (corridas; `E2E_RCSI=1` liga o READ_COMMITTED_SNAPSHOT do Azure SQL; desde a Trava 9-A, também o decreto junto com o fechamento do Rateio Geral).
- **Trava 9-A** (migração 168), base `cenario-trava9a` (`bash rodar.sh preparar-trava9a`: a `cenario-distritos` com a 168 aplicada duas vezes). `e2e-75` (a
  retenção sem prazo final; a vacância que tira o Encarregado e o dirigente de entidade; a direção de entidade em comunhão e sem licença; a exoneração só pelo
  Presidente; o Pastor Distrital que não troca cargo nem vale no legado; os papéis de nome protegido; a Área em uso; o território parado na intervenção; a troca
  do Interventor; o CDE calculado na reunião; a Extensão desativada no cadastro; a emancipação no território da Mãe; Meus Dados; a desativação com o Dízimo já
  registrado; a referência do aviso por motivo; a CME sem acesso).
- **v9.4** (Missões, migração 169), base `cenario-missoes` (`bash rodar.sh preparar-missoes`: a `cenario-trava9a` com a 169 aplicada duas vezes). `e2e-76` (as
  categorias, a permissão e a retenção da migração; quem entra; os campos com a abrangência calculada; o envio por cada caminho — Local sem sustento direto, Local
  com sustento pelo Presidente, Estadual pela CME e CLI, Transcultural e convênio externo sempre pelo Presidente, a urgência sem parecer; as recusas do pedido; a
  desistência; o sustento do mês gerado no Contas a Pagar, suspenso pelo relatório vencido e impedido pelos dados bancários; o relatório e a correção; o reajuste e
  o encerramento; o painel com o pago sem relatório; o mural; a vacância; os avisos da rotina; os CHECK e os índices; lixo em cada campo; Meus Dados;
  `E2E_CONTRATO=1` grava `tools/front-missoes/contrato-real.json`) e `e2e-77` (corridas: a geração sozinha, com o reajuste e com o encerramento, o parecer, a
  decisão com a desistência, o Presidente, o pedido, o relatório e o campo homônimo; `E2E_RCSI=1` liga o READ_COMMITTED_SNAPSHOT do Azure SQL).
- **v9.5** (Mapa territorial, migração 170), base `cenario-territorio` (`bash rodar.sh preparar-territorio`: a `cenario-missoes` com a 170 aplicada duas vezes).
  `e2e-78` (a régua inicial semeada uma vez só, mesmo apagada; quem entra; o endereço em linhas pela Pessoas e pelo Meus Dados, a linha única montada e a tela
  antiga; a fila dos bairros escritos ligada ao cadastrar; renomear, desativar e juntar bairros; o ponto das Extensões; o mapa de cobertura, o descoberto pelo
  raio e o escopo do Dirigente; a densidade; os critérios; a simulação com cada indicador medido de verdade; a emancipação levando o ponto; a LGPD; os CHECK;
  lixo em cada campo; `E2E_CONTRATO=1` grava `tools/front-territorio/contrato-real.json`) e `e2e-79` (corridas: o bairro homônimo, a edição com a mesma versão,
  as junções cruzadas, a desativação junto com a gravação de um morador, o raio, o critério editado e apagado, o ponto da Extensão; `E2E_RCSI=1`).
- **FASE 10, Membros** (migrações 177 a 184; um `preparar-NNN` por migração, cada um a partir da base anterior). O "Quero me cadastrar" do site (migração 184,
  a chave do envio), base `cenario-184` (`bash rodar.sh preparar-184`: a `cenario-183` com a 184 aplicada duas vezes): `e2e-95` parte 5 (o tempo da
  resposta medido com e sem ficha, com e sem o tempo fixo; rajadas em vários processos contra os limites; o mesmo envio repetido, em sequência e em
  quatro processos; a trava do CPF ocupada e o reenvio que avalia; o texto e a versão do consentimento), a parte 6 (22/11/2026: o banco lento, simulado
  por outro processo que segura a tabela inteira; a resposta nunca passa do tempo fixo, o que não cabe é desfeito) e `e2e-90` (o pré-cadastro e a fila).
  Desde a #146 (10/12/2026) cada pessoa desses dois roteiros tem o seu celular e o seu e-mail (desde a #124 o repetido vai para a correção), e o `e2e-90`
  confere de propósito o envio do site com o celular e o e-mail de outra ficha: a mesma resposta, a correção e nenhuma ficha nova.
  A ponte aceita o limite por pedido do driver (`requestTimeout`): o comando é cancelado no banco e o erro sai com o código `ETIMEOUT`, como no tedious.
- **FASE 10, a importação dos membros do sistema pago** (migração 185), base `cenario-185` (`bash rodar.sh preparar-185`: a `cenario-184` com a 185 aplicada
  duas vezes): `e2e-96` (só a Secretaria Geral; a prévia e a que substitui a anterior; a lista e o CSV sem dado pessoal; a confirmação com o 428; a
  matrícula e o CPF usados depois da prévia; um lote de 4 e o resto disputado por dois processos; as pendências ARROLAMENTO, NUMERO e REPETIDA; os dados
  pessoais das linhas apagados no fim; a cadeia da trilha; "uma vez só"). Desde a #205 (18/12/2026), o `e2e-96` e o `e2e-102` seguem a regra da #124: o
  nome completo repetido (de outra linha ou de uma ficha) fica de fora, em vez de entrar como possível repetida.
- **FASE 10, a trava das matrículas** (23/11/2026, sem migração), base `cenario-185`: sem uma importação do sistema pago CONCLUÍDA, nenhum caminho cria ficha
  nova. `e2e-97` (travada: o "Cadastrar" com a matrícula gerada e a digitada, o importador antigo, o lançar e o aceite da fila e o site recusados com a
  mesma mensagem, nada gravado, editar continua livre, o 401/403 de sempre antes da trava; a importação de zero pessoas não se confirma; a parada no meio
  continua travada; a concluída solta sozinha e a matrícula nova é a menor vaga, #342). Os roteiros que cadastram gente (`e2e-85`, `e2e-90`, `e2e-93` e
  `e2e-95`) semeiam uma importação concluída no começo (`lib.js` `importacaoConcluida()`) e rodam sobre a `cenario-185`. O `e2e-51` (escada) também
  roda sobre a `cenario-185`: a ficha nova recusada pela trava (409) e, depois da importação semeada, a regra do cargo (403).
- **FASE 10, completar o arrolamento** (rodada 28, sem migração), base `cenario-185`: `e2e-98` (o 4º grupo do painel e o andamento de cada nível; a
  congregação, a área e a Geral completam, cada uma só no seu escopo, e fora dele a mesma resposta de "não encontrada"; ninguém completa a própria ficha; a
  ficha sem congregação só com a Geral, escolhendo a congregação; em comunhão, congregado e sem comunhão; a função eclesiástica não se grava em nenhum
  nível (regra dele de 24/11: só a Câmara de liderança e a academia), e a que a ficha já tem aparece para ler; a pendência resolvida e a trilha; lixo e campos trocados; a mesma ficha disputada por 4 processos (uma completa, as outras 409); o cadastro e o
  importador antigos não põem nem tiram ninguém do arrolamento).
- **FASE 10, a saída do IMPORTANDO** (revisão de 23/11/2026, sem migração), base `cenario-185`: `e2e-99` (o banco recusa de verdade, com regras CHECK
  de mentira: a linha recusada sozinha fica de fora como problema e as outras entram na ordem; a última da fila recusada fica de fora e a importação conclui;
  5 seguidas é o banco, não a linha: 409, ninguém de fora, nada gravado, em andamento e as matrículas travadas; a saída pela tela (A6, 24/11): a Secretaria
  Geral confirma "deixar essas linhas de fora e continuar", só as 5 ficam de fora (a local não pode) e a importação continua até concluir; a lista,
  o CSV e o resultado mostram as de fora; a trilha com o número do erro e sem a mensagem do banco; a cadeia de hashes).
- **FASE 10, a guarda dos dados da importação** (respostas dele de 23/11/2026 e decisões de 24/11; migração 186), base `cenario-186`
  (`bash rodar.sh preparar-186`: a `cenario-185` com a 186 aplicada duas vezes): `e2e-100` (as duas políticas aparecem na tela de Políticas, com 7 e 90 dias
  e a base legal; a prévia não confirmada, com o CPF, o celular, a mãe e o pai, fica com 6 dias e sai pela rotina com 8: DESCARTADA, sem as linhas, a trilha
  sem usuário; o "Descartar" apaga na hora, a liderança local não pode, de novo é 409 e o lixo é 400; o prazo que o Encarregado ajusta vale para o estado e
  para a rotina, e quem não é Encarregado não ajusta; no fim, a importada fica só com a linha, a matrícula, o nome e a situação e a de fora só com o nome e o
  motivo, conferido coluna por coluna; a importação que terminou antes desta versão é limpa pela rotina; a lista dos de fora fica com 89 dias e sai com 91,
  só as linhas de fora: as importadas, o retrato e o número do resultado ficam e o resumo guarda o dia; rodar de novo não faz nada; a NotificacoesAgendador
  de verdade roda a guarda; a trilha sem dado das linhas e a cadeia de hashes).
- **FASE 10, a revisão de 24/11/2026 (Membros)**, base `cenario-186`: `e2e-101` (A1: o "apto e em comunhão" e o universo geral, que são os das enquetes e
  do tema: em arrolamento, congregado e sem comunhão não votam, só em comunhão; desde 25/11, o arrolamento e o congregado também ficam fora da presença e
  do quórum dos órgãos e da lista montada nome por nome; A2: o batismo admite o convertido com a data do batismo, quem veio de outra igreja fica com a data
  da chegada e quem já era membro fica com a data dele; a data de antes do congregado vira a conversão (o marco CONVERSAO), nunca por cima de uma que
  já existe; a pendência fecha como COMPLETADA, com a trilha e a data de antes; as rotas de cadeira e de comissão recusam o congregado e o arrolamento;
  de novo, nada muda; desde a volta 8: a data de antes depois do batismo ou no futuro não vira conversão; o pedido de cadeira é VÁLIDO para um membro
  (o mesmo pedido cria a cadeira do membro em comunhão); o ator errado (local, área, PIN) recebe o 403 igual para quem existe e quem não existe, e sem
  sessão, 401; a composição da CLI não mostra o congregado nem o arrolamento com cadeira antiga, e o sem comunhão continua; desde a volta 9: o painel
  de Membros da Geral traz as cadeiras e as vagas de comissão antigas de quem não é membro (as contas e até 3 nomes; a local e a área não recebem), a Geral
  encerra com o motivo (na cadeira e na trilha) e ela sai do aviso; a conversão lançada e corrigida à mão vem antes do batismo e nunca no futuro; a
  Minha carteirinha e a página pública do QR de quem está em arrolamento dizem "ficha em atualização", só com o nome, e o botão da ficha não imprime).
  `e2e-103` (volta 10, o portão v9; desde 09/12/2026 na base `cenario-500-190`): quem está em arrolamento entra pela porta única do login novo (o
  PIN antigo só abre "crie a sua senha", e a senha nova abre a sessão de membro), e tira a Carta de Recomendação na hora
  (#241, 22/12/2026), com "cadastro em atualização" e sem a data; uma por dia: de novo no mesmo dia é a mesma carta e o mesmo
  protocolo, e o papel diz a situação do momento em que é baixado; em comunhão, sem comunhão, congregado e não batizado também; a disciplina em curso, lida do processo,
  sai como "Observação", sem o motivo; quem não é mais do rol recebe a frase neutra; o papel é da própria pessoa e de quem tem "disciplina" no escopo, e
  a secretaria vê na lista só que a carta foi tirada e o dia (a lista tem limite); ninguém tira a carta de outra pessoa; o roteiro aplica a 229; a Mudança da
  ficha a completar continua 422, sem gastar protocolo; "Encerrar" a cadeira e a vaga de comissão sem motivo, com só espaços, nulo, número ou com mais de 200 letras é 400 e nada muda, nem a
  trilha; a local recebe 403; com o motivo, a Geral encerra e o motivo vai sem os espaços das pontas para a cadeira, a vaga e a trilha; a Minha vida de
  quem está em arrolamento não traz o "membro desde" nem a entrada no rol com a data do sistema pago).
- **FASE 10, a importação parada e a do resto** (G2, decisão dele de 24/11/2026; migração 187), base `cenario-187` (`bash rodar.sh preparar-187`: a
  `cenario-186` com a 187 aplicada duas vezes). Os roteiros da importação (`e2e-96`, `e2e-97`, `e2e-99`, `e2e-100` e `e2e-102`) rodam nela, porque a
  importação lê e grava o último lote (o `e2e-102` também confere o índice da chave `RestoDe`). Rode um roteiro por vez, cada um com a base restaurada (`bash rodar.sh roteiro` restaura uma vez só, antes do
  primeiro): em sequência na mesma base, o `e2e-96` e o `e2e-100` caem depois do `e2e-102`. `e2e-102`: o prazo de 7 dias conta do ÚLTIMO LOTE (sem lote, da confirmação) e o estado diz quantos dias faltam; a
  parada sem ninguém importado, com 8 dias, é DESCARTADA pela rotina (as linhas saem inteiras, a data da confirmação fica, as matrículas continuam travadas,
  o lote dela recusa, a tela diz qual foi) e uma importação nova pode começar; descartar à mão pede o 428, a local não pode (403 igual para a que existe e a
  que não existe), o número errado é 409 e o lixo 400; a parada com gente não se descarta; confirmada há 20 dias e com o lote agora, nada muda; com 8 dias do
  lote, as que faltavam ficam de fora só com o nome e o motivo e ela conclui; a lista e o CSV com o motivo novo. Depois, a importação SÓ DAS LINHAS QUE
  FALTARAM (o resto, uma vez): o estado diz quais faltaram; a prévia comum continua recusada; a planilha só com algumas entra pelo nome e avisa quem não
  foi achado; o arquivo de antes sem a última linha substitui essa prévia e acha três das quatro (a que não veio, avisada); nenhum resumo guarda o nome
  de quem não veio; a matrícula tomada depois vira número novo (e a mesma pessoa, possível repetida); o lixo, a local, o 428 e o arquivo sem nenhuma delas;
  importado, a tela volta ao resultado com o que o resto fez (e quantas não vieram), a lista e o CSV de antes dizem de cada linha que faltou se veio no
  resto ou não, um segundo resto é recusado (e o índice único do banco o impede) e o painel do arrolamento guarda o dia de antes; a trilha sem dado
  pessoal e a cadeia.
- **FASE 10, o ensaio da importação no tamanho real** (missão C, 26/11/2026; migração 188), base `cenario-188` (`bash rodar.sh preparar-188`: a
  `cenario-187` com a 188, o índice do nascimento das fichas, aplicada duas vezes). O ensaio (`../ensaio-importacao/ensaio-localdb.js`, ver o
  [README dele](../ensaio-importacao/README.md)) importa 6 mil pessoas fictícias pela rota e confere o gabarito, o tempo de cada lote, as idas ao
  banco e que nenhuma consulta lê mais de 100 mil páginas numa execução (sem a 188 e com poucas fichas no banco, a procura do mesmo nome e nascimento
  da prévia relia o arquivo inteiro para cada ficha: 1,47 milhão de páginas).
- **FASE 10, a saída com a carta nova** (missão B, 26/11/2026; migração 189), base `cenario-189` (`bash rodar.sh preparar-189`: a `cenario-188` com
  a 189, a tabela `SaidasDoRol`, aplicada duas vezes). O `e2e-104-saidas-do-rol-tabela.js` prova o banco segurando sozinho as regras da tabela: uma
  saída aberta por pessoa (quem voltou sai de novo), o pedido próprio só da própria pessoa, o filho ligado à saída de quem pediu, o protocolo e o
  código curto únicos e só com os símbolos do papel, a carta viva em JSON e a apagada sem conteúdo nem destino, a etapa do apagamento com a data, a
  impressão digital conferindo depois da ida e volta pelo banco, e nada na `CartasTransito` (o "processar" antigo nunca vê). Também (27/11) a
  situação e o tratamento da carta tirados da ficha e dos processos de verdade (as respostas dele de 26/11) e o rodapé (o Dirigente vigente e a
  secretaria, nunca quem sai). O `e2e-105-volta-sem-cargo.js` (mesma base) prova a regra da rodada 36: a saída do rol encerra o cargo, o assento,
  a função e o histórico, e quem volta não recebe nada disso de volta.
- **FASE 10, a saída do rol inteira** (issue #78, 01/01/2027; migração 521), base `cenario-prod` com a 521 (o `bash rodar.sh preparar-prod` já a
  traz; quem tem a base de antes aplica `node aplicar-migracao.js 521 2` e salva `cenario-prod-521`). O `e2e-106-saida-do-membro.js` prova a carta
  pelo próprio membro e pela secretaria; o `e2e-111-abandono-e-falecimento.js`, o abandono (o pedido, os 15 dias, a Geral, a Câmara) e o falecimento, com
  os pedidos ao mesmo tempo; o `e2e-112-saida-e-o-resto.js`, a saída com o que está em volta (a transferência que esperava, juntar fichas e desfazer, quem
  pode tirar quem); o `e2e-113-volta-e-apagamento.js`, a volta com a mesma matrícula, o apagamento em 30 dias e em 1 ano, a guarda da lei e o
  **catálogo**: toda tabela nova ligada à pessoa precisa de uma linha em `api/shared/apagamentoSaida.js` (`TABELAS`), senão o roteiro falha.
  O 111, o 112 e o 113 rodam sozinhos na base. Resultado de referência (01/01/2027): **92/92**, **62/62**, **19/19** e **91/91** (o 113 pede também a 519).
- **FASE 10, Financeiro** (migrações a partir da 200; roteiros `e2e-200` em diante). Roda numa **instância própria** do LocalDB, para não atropelar
  quem trabalha no `psc7` ao mesmo tempo: `sqllocaldb create fin` + `start fin`, copie para `bak/` a última base de Membros e use
  `E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true'` em todos os comandos
  (o `bases.ps1` restaura com os arquivos do banco novo). Base `cenario-200` (`bash rodar.sh preparar-200`: a `cenario-189` com a 300, a 301 e a
  302, como na produção, e por cima a 200 a 212 aplicadas duas vezes cada; o `roteiro` sai com 1 quando algum roteiro falha): `e2e-200` (o esquema da 200 com os CHECK e os índices únicos; a 202, com o nome da restrição em cada recusa; os centros de custo da Geral e de cada congregação que nascem uma vez só;
  a abertura negativa e o estorno único; o lote da gráfica numerado pela primeira folha, o lote que cruza, a chegada e a entrega com as recusas;
  a lista em páginas de 40 com os filtros, a procura e o quadro da direita; o escopo da Geral, da área e da congregação; lixo em cada campo; e
  corridas: o mesmo lote, a mesma entrega e lotes que se cruzam, em processos separados); `e2e-201` (as folhas do bloco e o livro: a exceção, o
  desfazer, a devolução completa e a parcial, o rastreio e as corridas da mesma folha); `e2e-202` (o que a rodada 30 pede ao servidor: a folha
  inexistente de ponta a ponta, a devolução parcial com ela no fim e no meio, o seletor de bloco e a volta parcial, o histórico da folha com
  quem marcou e quem desfez, no escopo de cada nível, a saída da r30 (as congregações ativas com a área, a liderança da escolhida, o rastreio
  do bloco que nunca saiu e a linha do livro com a primeira folha do bloco), a devolução da r30 (quem trouxe, a primeira em branco que já
  tem destino, as usadas da entrega na linha do livro e as inexistentes da entrega no rastreio) e a 203 rodada de novo sobre dados). Os roteiros seguintes (`e2e-204` a `e2e-209`, o `e2e-207b`, os meses do lançamento e do repasse, e o `e2e-212`, os centros de custo dos departamentos e das secretarias) dizem no alto o que cobrem; rode cada um numa chamada própria do `roteiro`, que restaura a base uma vez só por chamada.
  O `e2e-137-financeiro-despesas.js` (issue #137, as despesas da congregação; base `cenario-200`, com a 207 a 218 e a 219 três vezes
  aplicadas pelo roteiro) faz o caminho inteiro da despesa, do cadastro ao pagamento do caixa, com as corridas (o RCSI ligado) e a bateria de
  segurança; diz no alto o que cobre. Desde 18/12/2026, também a 507 (a permissão própria das despesas, três vezes e a volta) e a espécie que sai do
  caixa único da Geral. Os roteiros do Financeiro de antes (159, 200j, 207, 207b, 208, 209, 212, 213, 214, 217 e 303b) aplicam a 219, porque o caixa
  único e o das congregações leem as despesas pagas.
  O `e2e-155-financeiro-lote.js` (issue #155, base `cenario-200m`) faz o caminho inteiro do lote da gráfica: o cadastro, a chegada com
  números pulados e uma faixa fora do pedido (com a bateria de quem pode, lixo, injeção e a corrida de duas chegadas), a lista dos lotes,
  a entrega a uma congregação, a recusa do bloco pulado e da folha pulada no lançamento. Desde o portão de 11/12/2026 (a decisão dele,
  "travar e ter o desfazer"), cobre também o método errado nas gravações, a trava presa por outro processo (o próprio roteiro, com
  `--segurar`, prende a trava dos lotes; 409 em ~10 s), a trava do pedido (a data antes do cadastro, antes do pedido, acima do tanto
  pedido, longe dele, o bloco 0, o zero à esquerda), a chegada × o cadastro nas mesmas folhas (nos dois sentidos, com o vão entre o
  pedido e o que veio fora dele), o desfazer da chegada (a porta, a recusa depois da entrega e da folha registrada, o desfazer certo com a
  auditoria e a trilha, o marcar de novo e a corrida com a entrega) e, desde a reconferência de 11/12/2026, o pedido entregue em duas
  remessas com um bloco entregue no meio (a 2ª entra no mesmo lote, até o tanto pedido). Anda no relógio fixo (`relogio.js`, 15/03/2027). A entrega no meio do desfazer não
  depende da sorte: com `--segurar-livro`, outro processo segura a linha da chegada no livro, o desfazer para nela depois de prender os
  blocos, e a entrega que chega tem de esperar e ser recusada (o banco do roteiro não pode ter o RCSI ligado, e o roteiro confere).
  O `e2e-316-bloco-pela-metade.js` (issue #316, 30/12/2026; base `cenario-200`, com a 238 três vezes) prova o bloco pela metade na entrega de
  sempre: o lote, a chegada, a entrega inteira, no meio, no último recibo e fora de sequência, o bloco sem lote, o desfazer, a segurança e as corridas,
  o lançamento e o repasse a partir do recibo do meio, a devolução e o fechamento de janeiro. Resultado de referência: **79/79**.
  O `e2e-265-dois-cargos.js` (issue #265, 23/12/2026; base `cenario-prod`, com a 218 aplicada pelo roteiro) prova quem é o tesoureiro da
  congregação e também tem cargo na área: lança, liga o Pix e manda o repasse só pela congregação dele; e a confirmação ao mudar permissões e cadeiras.
  O `e2e-230-financeiro-janeiro.js` (issue #230, 22/12/2026; base `cenario-200`, com a 207 a 218 aplicadas pelo roteiro) prova o que os de cima
  não provam: o PRIMEIRO mês do sistema, quando o anterior é dezembro de 2026 e já está no saldo de abertura. Anda pelo relógio, na produção: 30/12
  (os blocos entregues), 31/12 às 22h30, 01/01/2027 às 00h10 e às 9h, 15/01, 31/01 às 22h30 e 03/02 (a planilha, o Pix do membro, o repasse, o
  recibo 2027-0001, o caixa, o saldo de abertura com os votos, o extrato, a área, "mês posterior", janeiro fechando e "Minhas contribuições").
  Resultado de referência: **42/42**; sem a #202, 40/42.
- **Os papéis de acesso de 09/12/2026** (issue #142, ramo `acesso-papeis-0912`; migração 303), base `cenario-189`
  (`BASE=cenario-189 bash rodar.sh roteiro e2e-303-papeis-0912.js`: o roteiro aplica a 300, a 301 e a 302 duas vezes, como a main, e depois a 303).
  O `e2e-303-papeis-0912.js` entra pelo login de verdade (`buscarLiderancas` e `concluirLogin`, a permissão vem do papel no banco) e prova: a 303
  duas vezes sem erro, nenhum papel abaixo da Geral com `disciplina` (com espaço, repetida e o nome parecido), cada permissão tirada guardada para
  voltar pelo Regimento, a 3ª aplicação respeitando o que a Geral mudou na tela; o Secretário Geral sem `financeiro` nem
  `tesouraria_departamental` (e a 096 não a devolvendo depois da 303), vendo o Financeiro (GET 200) e recebendo ao lançar, fechar e pagar o mesmo
  403 de quem não tem permissão; o Presidente agindo no Financeiro como antes; nenhum papel novo; a JAI sem a lista disciplinar; o dirigente
  cadastrando só na congregação dele.
  O `e2e-303b-fin-so-ver.js` (ramo `fin-so-ver`, a 1ª leva do Financeiro; base `cenario-200`:
  `BASE=cenario-200 bash rodar.sh roteiro e2e-303b-fin-so-ver.js`, a 303 aplicada duas vezes pelo roteiro) prova o mesmo nas rotas do Financeiro
  novo, pelo login de verdade: o Secretário Geral vê cada tela (lançamentos, blocos e o livro deles, caixa único, saldos de abertura,
  departamentos, Pix, repasses e o saldo de cada congregação) com a MESMA resposta da Tesouraria Geral (fora o relógio "agora"); recebe em cada
  gravação (20, e a ação que não existe) o mesmo 403 de quem não tem permissão, sem nada gravado nas tabelas `Fin*`; o Presidente e a Tesouraria
  Geral passam da permissão nas mesmas gravações; a marca de leitura nunca vai para o token.
- **O "só ver" do cadastro e o prazo com data** (#147 e #148, 10/12/2026, ramo `acesso-147-148`; migração 506), base `cenario-prod-membros`
  (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-506-pessoas-ver.js`, a 506 aplicada duas vezes pelo roteiro). Pelas rotas da tela e pelo
  login de verdade: a caixinha `pessoas_ver` no catálogo; o papel de Área só com ela, dado até 31/12/2027; o pastor vê a lista da área (não a de
  fora), a ficha com o CPF mascarado, o painel e as transferências, e recebe 403 ao editar, cadastrar, excluir, pedir transferência e ver o CPF
  inteiro, com o banco igual; a ficha de fora e a que não existe com a mesma resposta; a Geral marca "Pessoas" no papel e ele edita; a Geral que só
  vê não abre o CPF inteiro, o certificado, a importação nem o PDF e o QR da credencial de outra pessoa (B-1 do portão); as rotas só de POST
  respondem 405 ao HEAD e ao GET, sem senha nova (I-1 do portão); o prazo: a data passada, os dois juntos e o lixo recusados sem gravar, os meses como
  antes, o lote com a data em todos (e com a data passada, ninguém), o acesso que vence hoje ainda vale e o de ontem não. Resultado de referência
  (10/12/2026, depois do portão): **53/53**. No código de antes do ramo, 29/50; no de antes das correções do portão, 50/53: a credencial de
  outra pessoa abria e o HEAD da senha provisória dava 200. Desde a #157, os meses contam do dia de Belém.
- **O fim do acesso no dia de Belém** (#157, 11/12/2026, ramo `acesso-156-157`; sem migração), base `cenario-prod-membros`
  (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-157-vigencia-belem.js`). O roteiro anda pelo relógio (`relogio.js`) no último dia de um
  acesso até 31/12/2027: às 21h00 e às 23h59 de Belém (já 01/01 em UTC) o dirigente ainda aparece no site e na Estrutura, entra e lê as
  congregações, vê o próprio papel em "Delegações", e quem recebeu a delegação até 31/12 ainda a vê; às 23h59 a delegação até 31/12 ainda se cria;
  à 00h00 de 01/01 tudo acaba junto (o site, a Estrutura, o login, "Delegações" e a delegação recusada sem gravar); o prazo em meses dado às 21h
  conta do dia de Belém (1 mês até 31/01/2028; renovado, 2 meses até 29/02/2028); os avisos da segurança da congregação (`criseSegurancaDb.detectar`)
  alcançam quem recebeu a delegação até 31/12 às 21h e às 23h59, e não à 00h00 (o portão de 11/12/2026). Resultado de referência (11/12/2026):
  **35/35**. No código de antes, 14/25: o site, a Estrutura, "Delegações" e a delegação recebida tratavam o acesso como vencido às 21h e às 23h59,
  a delegação das 23h59 era recusada e os meses iam a 01/02 e 01/03; sem a correção da crise, 33/35 (a delegação fora do aviso às 21h e às 23h59).
- **O resto das datas no dia de Belém** (#161, 15/12/2026, ramo `datas-belem-161`; sem migração), base `cenario-prod-membros`
  (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-161-datas-belem.js`). Pelo relógio, na noite de 31/12/2027: quem faz 18 anos à 00h00 de
  01/01 ainda é menor às 21h00 e às 23h59 e fica fora do aviso da crise (`criseSegurancaDb.liderancaAtiva`), e à 00h00 já o recebe; a cadeira
  criada às 21h sem data começa em 31/12 e, com 12 meses, termina em 31/12/2028; o mandato que termina em 31/12 ainda vale às 23h59 e vence à
  00h00; a cadeira encerrada às 23h59 fecha em 31/12; o `diaBrasiliaSql` dá o dia de Belém do carimbo como texto e como data. Resultado de
  referência (15/12/2026): **20/20**. No código de antes (sem a parte 3), 11/17: o menor recebia o aviso às 21h e às 23h59 e o mandato andava um
  dia (início em 01/01, fim em 01/01/2029, vencido às 21h e às 23h59, encerrado em 01/01). Desde o portão de 15/12, a parte 4: quem lê a cadeira
  (a Comissão de Ética em `comissoes.js` e os caminhos na CLI em `afmDb.js`) conta o mandato que termina em 31/12 até as 23h59 e o tira à 00h00:
  **28/28**; sem essa correção, 24/28.
- **FASE 10, as pendências do Membros antes da produção** (#113, #114 e #118, 04/12/2026; sem migração), base `cenario-189`. O
  `e2e-107-pendencias-membros.js` prova a lista de onde se cadastra (`GET /api/pessoas?lista=congregacoes`: a secretaria local de uma congregação
  vazia recebe a dela e cadastra a primeira pessoa; área e Geral recebem as ativas do alcance, com ou sem gente; a inativa e a de outra área ficam
  fora; 401, 403 e lixo no parâmetro), o aviso das matrículas ao abrir o cadastro (`matriculasLiberadas` false antes da importação concluída e true
  depois; quem não vê a lista também não vê a situação) e a carta de mudança antiga fechada (pedir e confirmar recusados com a frase de hoje, sem carta, trilha nem
  aviso; a Recomendação continua saindo na hora; desde a #226, 22/12/2026, o Atestado Supletivo é recusado, e o já emitido segue na lista e em PDF). O `e2e-152` (seção 8) prova o mesmo fechamento; desde 09/12/2026 roda na
  `cenario-500-190`, com o login novo: a entrada pela porta única (`AuthEntrar`), o e-mail e o celular de quem tem cargo e a senha provisória dele
  só pela secretaria do nível de cima (na Geral, outra pessoa da Geral), com a confirmação recente (428), e nunca a de si mesmo;
  o mesmo celular escrito com o +55 ou o 0 não conta como troca.
- **O login novo** (issue #120, 03/12/2026; migrações 500 a 504), base `cenario-500` (`bash rodar.sh preparar-500`: a `cenario-189` com a 300, a 301 e a
  302, e da 500 à 504 aplicadas duas vezes). O `e2e-500-login.js` monta o próprio cenário e prova: o PIN antigo e a senha antiga do cargo (a boa vira a
  própria; a fraca e o PIN só abrem "crie a sua senha"), a mesma resposta para quem não tem credencial, o aparelho lembrado (o cookie, os 30 dias, o
  segredo novo a cada uso, o anterior por 1 minuto, o cookie copiado que derruba a sessão, quem sai do rol), sair, encerrar e trocar a senha esquecendo o
  aparelho (até o lembrado de dias atrás), o bloqueio e a senha provisória da secretaria (o escopo), o "esqueci" que nunca abre sessão, a Geral (só
  com a senha, desde a #320), o cargo dado sem senha, a trava do último administrador com a senha própria, lixo e injeção, e corridas de verdade.
  A seção 12 traz os ajustes do portão (03/12): o PIN não abre cargo, o 1º cargo derruba as sessões, o aparelho lembrado de antes abre já com o cargo,
  a chave só se cadastra com a confirmação recente, a provisória do nível de cima (e o aviso ao Presidente), a Geral que não se delega, a junção de
  fichas e a origem do aplicativo no renovar e no sair. O renovar e o sair do roteiro vão com a origem do aplicativo.
  A seção 13 traz a reconferência (03/12): o e-mail e o celular de quem tem cargo só pela própria pessoa ou pelo nível de cima (com o aviso na Geral, que
  vai ao 1º vice quando o alvo é o Presidente), a junção de quem tem cargo pelo nível de cima (as sessões da ficha que fica caem quando o cargo vem da
  que sai, a senha dela fica; a senha e o PIN da que sai nunca passam), três abas no mesmo minuto sem "cookie copiado" e a 504 cancelando as delegações da Geral.
  A seção 15 traz o Conselho Fiscal fora da Geral, que desde a #320 também entra só com a senha.
  A decisão final do Presidente de 08/12 (a senha nunca cai por causa de cargo) está nas seções 9 e 13: o 1º cargo, o que sobe para a Geral, o cargo
  tirado e a junção que traz o cargo deixam a MESMA senha (as sessões caem quando o cargo muda, para o crachá novo).
  Resultado de referência (29/12/2026): **111/111**; cada correção da seção 13 desligada derruba a verificação dela.
  A ponte do LocalDB passou a levar `VarBinary` (o hash do segredo do aparelho): o parâmetro vai em base64 e a coluna volta como `Buffer`.
- **As regras de acesso de 24/11 no login novo** (#205, 18/12/2026), mesma base `cenario-500`: o `e2e-150-acesso.js` e o `e2e-151-acesso.js` entram
  pela porta única (`AuthEntrar`) com a senha própria de cada pessoa. O `e2e-150` prova a entrada só de quem está ATIVO, a Geral, a
  senha provisória pela regra de PESSOA, o fim do acesso pelo dia de Brasília, o freio por conexão e o lixo nos campos. Resultado de referência: **54/54**.
  O `e2e-151` prova as delegações que caem com o cargo e a gestão do PSC só no escopo dela. A homologação recebida vem de um cargo de área, porque a Geral
  não se delega. Resultado de referência: **68/68**. Quem perdeu o cargo e continua ATIVO entra só como membro (a #207).
- **Juntar fichas antes da importação** (issues #107 e #108, 04/12/2026), mesma base `cenario-500`. O `e2e-107-juntar-guarda.js` monta o próprio
  cenário e prova: o e-mail e o celular que passam da ficha que sai para a que fica (e voltam ao desfazer) com o índice único deles (o equivalente ao da
  migração 190, criado pelo roteiro se a base ainda não o tiver); o CPF fora dos retratos da ficha que fica (só o de antes, quando a junção o troca, para
  desfazer); desfazer limpando o que a junção guardou; a limpeza dos 30 dias rodando ao juntar e levando o retrato de depois; a exclusão LGPD alcançando as
  junções em cadeia e não tocando a junção de outra pessoa. Resultado de referência (04/12/2026): **14/14**; no código de antes, 6/14.
  Desde a #141 (17/12/2026) prova também o rastro de "Fichas repetidas" no histórico de CADA ficha envolvida (marcar, "não são a mesma" e desfazer,
  com quem fez), na base `cenario-prod-membros` (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-107-juntar-guarda.js`): **69/69**; no código
  de antes, 64/69 (as 5 do rastro). E a decisão A do responsável (#141, 17/12/2026): fora da Geral, a dupla com registro reservado se compara e se junta
  com a mesma resposta de uma dupla sem ele (também com o registro na ficha que sai), o registro vai junto para a ficha que fica, a lista de junções da
  secretaria não o conta, a Secretaria Geral recebe o aviso no sino (a migração 192, aplicada pelo roteiro) e desfaz: **79/79**; no código de antes,
  68/79 (as 11 da decisão). As correções do portão (17/12/2026): o aviso só para a Secretaria Geral de verdade (escopo de todas), a mesma
  resposta fora da Geral também nas outras tabelas reservadas e na data de admissão, o aviso que falha na trilha da junção, e a decisão do responsável
  de desfazer com a ficha alterada depois (o que mudou fica, e a Geral vê o quê); e a reconferência: a data de admissão que só uma das fichas tem
  vai sozinha (datas diferentes, só a Geral; a própria ficha não manda a dupla à Geral) e o CPF, o e-mail ou o celular recebido depois volta
  para a ficha que sai ao desfazer (a que ficou sem o CPF de antes, que não se guarda, fica sem e o sistema diz): **129/129**; no código de antes,
  93/105, 103/110, 112/120 e 122/129. Desde a #201 (22/12/2026), o CPF que a ficha que ficou não tinha antes "fica sem, como era", e não "volta ao de
  antes": **130/130**; no código de antes, 127/130. O `e2e-93-juntar-fichas.js` (mesma base): **117/117** (116/117 antes do desfazer novo).
- **O pastor de área vê só os totais do Financeiro** (issue #330, 31/12/2026; migração 517), base `cenario-509`: o `e2e-330-pastor-area-totais.js` roda a
  517 duas vezes, tira e devolve o perfil pela tela, compara as somas com a planilha e com as despesas pagas e varre, com a sessão que o cargo dá, as 228
  rotas de leitura da API (14.000 pedidos: nenhum valor, recibo, despesa ou pessoa de outra área) e as gravações do Financeiro (562 pedidos, todos
  recusados); a contraprova, com a Geral, acha o detalhe em mais de 30 lugares. No fim, fecha duas congregações pela rotina: a da área continua nos
  meses em que funcionava, com o mesmo total. Demora uns 9 minutos. Resultado de referência: **59/59**.
- **O alcance das leituras do Financeiro** (issue #334, 30/12/2026; sem migração), base `cenario-509`: o `e2e-334-alcance-leituras.js` pede a
  conciliação por congregação e o relatório de origem e destino como a tesouraria da congregação, a da área, a Geral, o Secretário Geral (o papel
  lido do banco) e quem não tem o Financeiro, e registra a receita acessória e liga a saída dela, cada um nas suas. Resultado de referência: **33/33**.
- **A senha certa sempre entra; a chave de acesso é um atalho** (issue #320, 29/12/2026; migração 509), base `cenario-509` (`bash rodar.sh
  preparar-509`: a `cenario-prod` passada pelo executor deste ramo). O `e2e-500b-geral-chave.js` (até 28/12 provava o contrário, a #92) passa por **cada
  papel da Geral**, sem chave e com a chave feita noutro aparelho, pelo Conselho Fiscal (congregação, área e delegação), pelo cargo posto na Estrutura,
  pelo dirigente e pelo membro: a senha abre a sessão. Prova também a provisória, o aparelho lembrado de antes do cargo, a etapa antiga aposentada (410),
  a confirmação dos atos (continua, com a senha ou a chave; 5 erros trancam a pessoa ali e na porta) e o aviso do aparelho novo (quando sai, quando não
  sai, e a entrada que segue se ele falha ou se a migração ainda não rodou). Desde 30/12/2026, também o sino em vários aparelhos (quem tira o aviso de
  vez), as duas entradas juntas e a sessão aberta na versão de antes. Resultado de referência: **58/58**; antes da mudança de 30/12, 55/58.
- **O cargo que acabou não derruba a entrada** (issue #207, 18/12/2026; sem migração), na mesma base `cenario-500`: o
  `e2e-500c-cargo-que-acabou.js` prova que quem teve um cargo que acabou (o mandato, o da Geral, o aparelho lembrado depois do fim) entra como membro,
  com a resposta igual à de quem nunca teve cargo; que a Lideranca que acabou não derruba o cargo da Estrutura que vale; que a medida cautelar com o
  acesso suspenso (pela rota de verdade) continua barrando com "Acesso suspenso", até a Geral repor o cargo; a Geral que perde o cargo; e a senha errada igual para todos, com lixo e injeção. Resultado de referência: **32/32**; no código de antes, 25/32 (as 7 do defeito).
  Desde a #212 (22/12/2026), também o cargo reposto pela Geral depois da medida e já vencido (entra como membro), a medida nova que volta a barrar e a
  medida que não suspende o acesso: **36/36**; sem a #212, 34/36. Desde a #224 (22/12/2026, migração 230, que o `rodar.sh` aplica sobre a base), também
  a reposição pela Estrutura (a posse e o acesso sem cargo), os três atos no mesmo dia, a gravação que cai no meio, o lote que deixa de fora quem tem a
  medida e a migração sobre dados antigos, rodada duas vezes (a renovação em lote da virada não conta como reposição): **58/58**; no código de antes, 43/57.
- **O tempo da recusa não conta quem existe** (issue #213, 22/12/2026; sem migração), na mesma base `cenario-500`: o `e2e-500d-tempo-da-entrada.js`
  mede 100 recusas de cada caso (a matrícula que não existe, a senha errada, a pessoa sem senha e a bloqueada), sem e com o tempo mínimo da resposta
  (cerca de 2,5 minutos). Resultado de referência: **5/5**; sem o mínimo, medianas de 63,2 ms (não existe) e 72,4 a 77,2 ms (existe); com o mínimo de
  300 ms, 307,5 a 308,0 ms. Nos outros roteiros o `lib.js` desliga a espera (`ENTRAR_FALHA_MIN_MS=0`).
- **O total de códigos por e-mail** (28/12/2026; sem migração), base `cenario-prod` (`BASE=cenario-prod bash rodar.sh roteiro
  e2e-500e-codigo-por-email.js`): 10 por minuto e 50 por hora ao todo, 30 por conexão, os números em Catálogos → Prazos, a mesma resposta no mesmo
  tempo, o e-mail que o serviço recusa e as corridas com o READ_COMMITTED_SNAPSHOT ligado. Resultado de referência: **20/20** (cerca de 2 minutos).
- **A trava que não vem é 409, nunca 500** (#153 e #154, 10/12/2026, ramo `travas-153-154`; sem migração), base `cenario-prod-membros`
  (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-153-154-trava-nao-vem.js`). Outro processo, com uma conexão própria, segura a trava e o roteiro
  chama a rota de verdade. O Rateio Geral com a trava dele presa responde 409 antes dos 15 s do corte do driver (a espera é de 12 s), sem gravar. Na
  fila, o lançar com a trava do CPF presa fica PENDENTE, e o aceitar com ela ainda presa responde 409 "tente de novo", sem gravar. Solta a trava, o
  aceitar entra (ACEITO, com a ficha). Resultado de referência (10/12/2026): **7/7**. No código de antes, 5/7: a recusa do Rateio só veio aos 15 s e o
  aceitar deu erro. Desde a #156 (11/12/2026), também o completar com a trava presa: 409 "os dados foram guardados", os campos gravados, nenhuma
  ficha; a versão velha recusada sem esperar a trava; solta a trava, a versão nova da fila entra no rol (**17/17**; sem a #156, 16/17: o erro sobe).
- **A base com o esquema da main de hoje** (#172, 17/12/2026): `bash rodar.sh preparar-prod` restaura a `cenario-prod-membros`, roda o executor do
  deploy inteiro (todas as migrações, idempotentes, em ~15 s sobre ela) e salva `cenario-prod`. Serve ao roteiro cujo código lê uma coluna que a base
  de 16/12 ainda não tem (o processar das cartas minimiza também o ponto do mapa da Estrutura, migração 411). O `e2e-153-acesso-revisao.js` roda nela
  (`BASE=cenario-prod bash rodar.sh roteiro e2e-153-acesso-revisao.js`): cada ficha com o seu celular (o índice único da 190), o celular "no limite" é
  um válido escrito com 20 letras, e a seção 4 é a senha provisória do login novo (antes, o PIN). Resultado de referência (17/12/2026): **48/48**,
  também com `TZ=America/Sao_Paulo` e sobre a `cenario-500-190` passada pelo mesmo executor; na main de antes, 16/18 (quebrava no celular repetido,
  antes do processar).
- **As decisões de 09/12/2026 para o Membros ir à produção** (ramo `membros-ajustes-0912`; sem migração), base `cenario-500-190`; cada roteiro monta
  o próprio cenário. O `e2e-109-meus-vinculos.js` (M-1 da #90, "só a secretaria liga"; desde a #144, ele aplica a migração
  191, e roda numa base sem ela ou já com ela): a secretaria liga como sempre; a lista do membro só traz o
  parente que a secretaria ligou (o que ele ligou sozinho antes e o que outro membro ligou a ele não mostram o nome); ligar e desligar pelo membro
  dão 403 com a mesma resposta, sem nada mudar; a matrícula de outra pessoa continua com o 403 do titular e sem sessão é 401; a secretaria vê e
  desliga todos. O `e2e-110-papel-secretaria.js` (a secretária da congregação até a Estrutura): dois papéis de nomes quaisquer, criados pela rota
  da tela Catálogos › Papéis só com `pessoas` no nível da congregação e dados pela rota da Liderança presos a uma congregação, pelo login de
  verdade: a secretária lista, edita e cadastra só na congregação dela, não mexe na outra (403, nada muda), não abre o Financeiro, e os dois
  papéis dão o mesmo resultado (o nome não decide).
- **Vários cadastros novos no mesmo instante** (issue #143, 10/12/2026; sem migração), base `cenario-500-190` ou `cenario-prod-membros`. O
  `e2e-143-matricula-corrida.js` solta 8 pedidos de uma vez, cada um num processo (uma conexão própria), pela rota de verdade: o Cadastrar com a
  matrícula gerada (4 rodadas), o lançar da secretaria com o aceite da fila (2 rodadas), os dois juntos e 3 matrículas livres (as do juntar fichas)
  com 6 cadastros; tudo com o banco como o LocalDB vem e com o `READ_COMMITTED_SNAPSHOT` do Azure SQL. Espera nenhum erro, uma ficha por pedido
  (o lançamento ACEITO com a dele), nenhuma matrícula repetida e as livres usadas primeiro, uma vez cada. Resultado de referência (10/12/2026):
  **54/54**; no código de antes (o número calculado sem trava), 36/54: 9 cadastros com "Violation of PRIMARY KEY" e 28 lançamentos parados na
  fila sem pendência (o aceite caía e a rota o deixava PENDENTE).
- **A matrícula digitada nunca grava por cima** (issue #149 e o I-1 do portão da #143, 10/12/2026; sem migração), mesma base. O
  `e2e-149-matricula-digitada.js`: (1) a trava da matrícula nova presa 20 s por outra conexão, com o limite de 15 s do driver de verdade nos
  pedidos: o Cadastrar responde 409 "Tente de novo" antes dos 15 s, e também com o pedido da trava cortado (ETIMEOUT); a fila fica PENDENTE;
  (2 e 3) 4 matrículas digitadas de pessoa nova (`novaPessoa`, a tela antiga) iguais às próximas contra 4 geradas e contra 4 lançamentos da fila,
  2 rodadas cada, com e sem o `READ_COMMITTED_SNAPSHOT`: nenhum 500, a digitada grava com o número dela ou volta 409, ninguém grava por cima;
  (4) a digitada de pessoa nova com a matrícula que já existe volta 409, e a tela de editar continua gravando. Limite do equipamento: a ponte
  recicla a conexão depois de qualquer erro de SQL, então a fila que leva a chave repetida não volta ao `SAVE TRANSACTION` (como no driver de
  verdade): fica na fila, sem ficha, e é contada à parte. Isso acontece com e sem o `READ_COMMITTED_SNAPSHOT`: sem ele, a janela é menor, mas
  existe (o portão viu duas vezes na parte 3, rodada 2). O ponto salvo do driver de verdade foi provado à parte pelo portão (`XACT_STATE() = 1`
  depois da chave repetida, com XACT_ABORT desligado). Resultado de referência (10/12/2026, depois da reconferência): **34/34**, com 1 lançamento contado
  à parte (modo comum, parte 3, rodada 2); no código de antes, 19/34 (os dois
  ETIMEOUT em erro, "Violation of PRIMARY KEY" em 500 e 4 digitadas "Pessoa atualizada" por cima da ficha que outro cadastro acabava de criar).
- **A permissão do banco que o juntar fichas pede** (issue #110, 10/12/2026; sem migração), base `cenario-prod-membros` (ou a `cenario-190`). O
  `e2e-110-permissao-juntar.js` cria três usuários sem login (sem o ALTER, com o ALTER no esquema e com o ALTER negado numa tabela) e, para cada um:
  a leitura só de leitura (`api/shared/permissaoJuntar.js`, a mesma da tarefa manual do GitHub) dá o veredito certo, só com números; o par de
  `tools/ensaio-importacao/par-juntar.js` (um consentimento na ficha que sai e as duas no mesmo ministério) junta e desfaz, mandando o `DISABLE
  TRIGGER` e o `SET IDENTITY_INSERT`, ou falha com a mensagem clara sem estragar nada. Roda sem o pool de conexões (põe `Pooling=false` na
  `E2E_CS`): a ponte recicla a conexão depois de um erro, e o pool mataria a sessão ainda personificada (erro 596). Resultado de referência
  (10/12/2026): **29/29**; com o desfazer de antes (sem traduzir o erro 1088), a parte 5 cai.
- **O vínculo que a secretária liga na própria família** (#144, o P-4 do portão de 10/12; 15/12/2026, ramo `membros-vinculos-144`; migração 191),
  base `cenario-prod-membros` (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-144-vinculo-da-secretaria.js`). O roteiro grava os vínculos
  de antes (o do autoatendimento antigo, o da secretaria e o sem registro de quem ligou), aplica a 191 duas vezes e confere a coluna e a marca
  (só o do autoatendimento). A secretária liga a própria ficha à irmã pela rota da secretaria e as duas veem o vínculo no "Meus vínculos"; o
  controle: o vínculo que outra secretária liga aparece nas duas pontas; o antigo do autoatendimento continua fora das duas; a 191 pela 3ª vez
  não esconde de novo; a secretaria vê todos e, desligado e ligado de novo por ela, o antigo aparece. Resultado de referência (15/12/2026):
  **24/24**; com a lista de antes ("quem ligou não é nenhuma das pontas"), 20/24; sem o filtro da marca, 20/24. Desde a #144, o `e2e-109`
  aplica a 191 depois dos vínculos antigos (**17/17** no dia; sem o filtro da marca, 15/17). Desde o portão de 15/12, os dois rodam também numa
  base que **já tem** a 191 (a da produção depois do deploy, como a `cenario-pm-191`): os vínculos antigos entram com a marca que a 191 lhes daria
  (`e2e-144` **24/24** e `e2e-109` **17/17** nas duas bases). O `e2e-144b-desfazer-juncao-antiga.js` (o B-1 do portão), base `cenario-prod-membros`
  **sem** a 191: duas fichas da mesma pessoa, cada uma ligada ao mesmo parente (uma pela secretaria, outra pela própria pessoa no autoatendimento
  antigo) e uma à outra, juntadas antes da 191; a 191 duas vezes; o desfazer funciona, os vínculos voltam como eram, a linha que a própria pessoa
  ligou volta escondida e a da secretaria à vista, e o "Meus vínculos" da ficha que voltou mostra só a da secretaria; o controle: a junção feita e
  desfeita depois da 191 devolve a marca que tinha. Resultado de referência (15/12/2026): **18/18**; sem a correção, 12/18 (o erro do NULL).
- **O cargo posto na Estrutura vale nas listas da congregação** (issue #238, 22/12/2026; sem migração), base `cenario-prod` (com a 218, que o
  roteiro aplica): o `e2e-238-cargos-nas-listas.js` põe os cargos **só pela Estrutura**, pelas rotas, e confere cada leitor de
  `shared/quemTemOCargo.js`: a lista, a entrega, a devolução e o papel na folha do bloco; o pré-cadastro lançado pela liderança; o aviso de
  transferência; as assinaturas do mural; o dirigente na lista, no catálogo e no site (os mesmos campos de antes, só o nome). Os negativos:
  quem está nos dois cadastros (uma vez), o termo por aceitar, o mandato que não começou, venceu ou foi trocado, a medida cautelar, a licença,
  menos de 90 dias, fora do rol ativo e a outra congregação. E o papel antigo que só começa com
  "Secretári" (o dos jovens, o das reuniões), que não some, e a linha dada de novo depois da saída, que conta. Resultado de referência:
  **72/72**; na versão anterior à função, 25 de 69 (parte delas em cadeia: o bloco que não saiu).

- **A diretoria da Geral e o Conselho Fiscal pela Estrutura** (#242, 22/12/2026; migração 226). O `e2e-226-diretoria-geral.js` roda na `cenario-prod`
  passada pelo executor deste ramo (`cenario-242`): anda com o relógio de 30/12/2026 a 01/01/2028 e entra pela porta de verdade, com a
  senha. Prova o 403 pela rota nos 16 cargos, os dias 30 e 31/12 (o termo aceito antes e o cargo nos dois anos), o quadro do dia 1º com todos os
  cargos postos só pela Estrutura (os 2 votos do saldo de abertura, o voto do fechamento, os repasses, os termos de posse assinados), o acúmulo e o
  parente, três corridas de duas posses, o fim do cargo, os avisos do sino e a trava do último administrador; e, em 30 e 31/12, quem começa em 01/01 nas telas (#255) e os termos do ano que vem nas listas (#256).
  Resultado de referência (22/12/2026): **104/104**. O `e2e-226b-diretoria-confirmar.js` (23/12/2026, mesma base) prova o papel de cada cargo da Geral quando o nome
  já é de um papel de outro nível, a confirmação do cargo que já estava no banco (quem confirma, quem não, e o que muda), a cadeira só de quem está ativo e tem 90
  dias de membro, a posse e a cadeira em Órgãos no mesmo instante e os cargos vagos com o próximo escolhido. E quem assina os termos de posse e abre os de todos (o Presidente e o Secretário Geral confirmados), nas quatro rotas. E o que não se
  confirma (as permissões em concessões separadas, o cargo vencido, o encerrado e o de congregação), três corridas de duas confirmações, e o papel antigo que falta: a 226 não o
  cria vazio. Referência: **47/47**. Desde então, os roteiros 402 e 412-guardados confirmam os cargos da Geral que gravam direto no banco.

- **Tirar do cargo** (#271, 23/12/2026; sem migração). O `e2e-271-tirar-do-cargo.js` (base `cenario-242`, com o relógio em 30/12/2026) prova: quem foi posto por engano na Geral
  sai, com o acesso, a cadeira e a sessão, e o certo entra no mesmo dia; o cargo de 01/01; o que espera a confirmação de quem não pode ser confirmado; a congregação e a área (quem
  põe, tira; o termo aceito fica); quem não tira, o lixo e o mesmo 404 para o que existe e o que não existe; e, em processos separados, dois tirando a mesma pessoa e os dois
  últimos que administram os acessos tirando um ao outro. Referência: **34/34**.

`bash tudo.sh` roda a bateria inteira, cada grupo sobre a sua base.

**Banco compartilhado:** quando dois trabalhos rodam ao mesmo tempo na mesma máquina, o LocalDB (e o banco `ieadespa_local`) é UM só. Pegue a trava antes de restaurar, migrar ou
rodar roteiro (`until mkdir C:/tmp/localdb-trava 2>/dev/null; do sleep 20; done && ...`) e solte no fim (`rmdir C:/tmp/localdb-trava`). Encadeie com `&&`, nunca com `;`: se a
trava não foi pega, nada pode rodar (v7.15: um `;` deixou uma restauração passar por cima do banco de outro trabalho).

- **O último lote da importação** (issue #79, 28/12/2026; sem migração), base `cenario-prod` (`BASE=cenario-prod bash rodar.sh roteiro
  e2e-079b-ultimo-lote.js`). Com 1.000 pessoas inventadas, mede o que o comando que conclui a importação grava no registro (log) do banco e prova
  a queda nesse último passo, pelo tempo esgotado e com o processo morto no meio: tudo se desfaz, a importação continua "em andamento", e o
  "Continuar" termina sem ninguém entrar duas vezes. Resultado de referência: **22/22**. No código de antes, 20/22: o comando final regravava
  todas as linhas (411.748 bytes de registro, para um teto de 34.000).

- **O ensaio do lançamento** (issue #79, 22/12/2026; sem migração), base `cenario-prod` (`BASE=cenario-prod bash rodar.sh roteiro
  e2e-079-lancamento.js`, cerca de 2 minutos). A sequência inteira do [POP do lançamento](../../docs/processos/POP-lancamento-2027.md), num banco só e com o
  relógio de cada dia, de 28/12/2026 a 05/01/2027: a importação da massa realista de 300 pessoas, as fichas, os cargos, a primeira senha, o termo, os
  saldos de abertura, a meia-noite, a primeira tarefa de cada perfil e o primeiro repasse. O passo que não dá certo e já tem issue sai na lista "AS
  TRAVAS CONHECIDAS" do fim, sem derrubar o roteiro, que segue pelo contorno; consertado, vira "resolvida". Na prova final, `E2E79_FINAL=1` faz de cada
  trava uma falha. Resultado de referência, na main de 22/12/2026: **81/81**, com 7 linhas de
  trava (#238, #242, #251, #255, #256 e #257). A #251 se confere no código da tela: numa cópia sem a pasta `front/src`, o roteiro segue e avisa que
  ela não foi conferida; com `E2E79_FINAL=1`, a falta da pasta é falha.

## Armadilhas já pagas

- O executor de migrações **não termina sozinho** se a ponte ficar viva: o `pool.close()` do shim a encerra.
- Depois de **qualquer** erro de SQL a ponte recicla a conexão (senão "já existe um DataReader aberto").
- Script de shell perde barras invertidas: regex e `(localdb)\psc7` só por arquivo ou pelas ferramentas de edição.
- Rodar roteiros sempre sobre banco restaurado: dados da rodada anterior atrapalham as contagens.
- Quem emite mais de 3 atos por dia esbarra no teto (é a regra funcionando): use outra pessoa nos roteiros.
- Mudou uma regra no servidor? Os roteiros quebram por **expectativa defasada**, não por defeito: leia cada ✗ antes de "consertar" o servidor
  (na v7.6 o teste estava errado duas vezes: uma cadeia `x-forwarded-for` cujo penúltimo valor era público e um número aceito como texto).
- O aceite digital exige o hash do texto que a tela mostrou: o `POST` do `lib.js` o busca em Meu Painel (`termoHashDo`) sozinho; passe `termoHash` no
  corpo só para testar hash velho ou forjado. Nas corridas (`e2e-6`), calcule o hash no processo principal e leve-o no corpo de cada chamada.
- "Líder" = liderança territorial **com a permissão `pessoas`**: o token dos roteiros só com as permissões dos setores não é líder.
- Roteiro que escolhe o mês pelo relógio de verdade quebra quando o mês vira (issue #152: em janeiro de 2027 o "mês anterior" é dezembro de 2026, que
  a virada do Financeiro recusa). Os roteiros do Financeiro carregam o `relogio.js` antes do `lib.js` e andam num dia fixo (`RELOGIO.fixar`; um
  trecho noutro dia, `RELOGIO.em`); o `worker.js` herda o mesmo dia. O banco anda junto: o servidor compara o "hoje" do Node com o que o banco
  carimba, e o `shim-mssql.js` leva ao mesmo dia o texto das consultas e os DEFAULTs com `sysutcdatetime()` (a `dbo.E2E_Agora()`, só no banco
  restaurado do roteiro). Para provar que um roteiro não depende do dia de hoje:
  `E2E_RELOGIO=2027-01-15T15:00:00Z NODE_OPTIONS="--require <caminho>/relogio.js" bash rodar.sh roteiro ...`.
  O DEFAULT de uma tabela criada depois do `RELOGIO.fixar` (a migração que o roteiro aplica) também vai à `dbo.E2E_Agora()`: com o desvio
  escrito nele, a mudança seguinte do relógio o somava de novo (issue #181: +63 dias; a prova é o `e2e-181-relogio-no-banco.js`).
- Data "deste ano" escrita no roteiro quebra em janeiro (issue #230): no `e2e-68` e no `e2e-400`, 10/01, 15/01, 20/01 e 01/02 ficavam no futuro: o
  servidor recusa turma e matrícula futuras, e o mandato gravado direto no banco ainda não tinha começado. (Na posse pela tela é o contrário:
  `validarPosse` recusa a data antes de hoje e aceita até o ano que vem.) Conte a partir de hoje (`E.diasAtras`) ou use 01/01. E o prazo escrito
  vence: no `e2e-25`, "2026-12-01" passou a ser recusado pela data, e a prova da marcação e do lixo passava sem provar. Ainda têm posse fixa em
  02/01 ou 05/01, e só falham com o relógio nos primeiros dias de janeiro: `e2e-401-estrutura-painel`, `e2e-401-estrutura-posse`,
  `e2e-402-estrutura-termo` e `e2e-412-estrutura-igrejas`. No Seminário, o `e2e-66` para no meio e o `e2e-67` dá 11/12 em 15/01, pelas mesmas
  10/01, 15/01 e 01/02 (o `e2e-64` também tem datas "deste ano" e não foi rodado). O `e2e-410-estrutura-agenda` dava 101/102 no fim do mês, de 4
  ou de 5 domingos: a agenda valia desde 14 dias atrás e faltavam domingos no mês. Agora vale desde 35 dias atrás.
- Base velha dá falha que parece defeito: o código de hoje lê a 414 e a 433, então o `e2e-402`, os `e2e-410`, os `e2e-412`, o `e2e-413`, o
  `e2e-432` e o `e2e-434` rodam na `cenario-prod`, e não nas `cenario-402` a `cenario-433` (issue #230).
- Roteiro que para no meio tem de sair com erro: o `fim()` dá o código pela contagem das falhas, então o `catch` conta a parada
  (`ok(false, "o roteiro parou no meio", e.message)`) antes do `fim()`. Sem isso o `e2e-216` parava na 7ª verificação e dizia "6/6 ok" com o
  código 0 (issue #181). E o roteiro aplica as migrações que o código de hoje lê e a base não tem, como o deploy (o `e2e-216` aplica a 213 a 215).
- Quem indicou ou aprovou a pessoa não registra a ficha dela em setor com poder: registre com outra pessoa da Diretoria (`GERAL(1002, TUDO)`).
- **Os meses do batismo (#247, migração 227)**, sobre a `cenario-prod`: `e2e-227-batismo-meses` (a 227 duas vezes, com a volta; maio e outubro até a Geral
  mudar; só a Geral grava, com a permissão das consagrações; o lixo recusado; a turma no mês novo e no mês que saiu; o batismo já marcado fica como está;
  a Auditoria): **36/36**. O `e2e-47` e o `e2e-68` (base `cenario-escada`) criam turma e aplicam a 227 antes.
- **Os avisos dos pedidos de mudança (#235, migração 228)**, sobre a `cenario-225`: `e2e-228-avisos-dos-pedidos` (o pedido do culto e o do endereço no sino
  de quem responde na Geral, e só deles; o aviso que some ao responder, ao mudar direto e na corrida; a resposta do culto a quem pediu; o aviso que falha
  sem desfazer nada): **24/24**. A congregação que fecha com pedido esperando está no `e2e-412-estrutura-mudancas`. O `e2e-410`, o `e2e-412` e o `e2e-413`
  aplicam a 228.
- **Completar a ficha na hora de pôr no cargo (#325, sem migração)**, sobre a base com a importação do ensaio (`e1900-importada`, 5.987 pessoas):
  `e2e-325-completar-no-cargo` (a busca por parte do nome, sem acento, com quem falta completar, e o tempo dela; a ficha para completar; completar e pôr no
  cargo; a posse recusada depois, com a ficha guardada; quem põe e não completa; o alcance de cada nível; os cargos da Geral para o ano que vem): **37/37**.
- **A ordem da pesquisa ao pôr no cargo (#335, 31/12/2026; sem migração)**, em qualquer base em dia: `e2e-335-ordem-da-pesquisa` (primeiro o nome que
  começa com o texto, depois a palavra que começa, depois o resto, com mais gente do que cabe na lista; o que se acha e o alcance não mudaram; o acesso
  sem cargo e o pastor de área): **9/9**.
- **A ordem das congregações pelo número (#332, 30/12/2026; sem migração)**: `e2e-332-ordem-congregacoes`, em qualquer base com o esquema de hoje (a
  `cenario-prod` passada pelo executor do deploy). As listas principais em 1, 2, 3, 5, 10, 11, 20 e a sem número no fim, com o `Numero` preenchido ou
  não (a "3ª Igreja" não tem número); a Área 2 antes da Área 10; o número do nome igual no SQL Server e no JavaScript; e cada consulta com a regra roda
  no SQL Server (o roteiro lista as que não rodaram): **25/25**, 62 de 62 consultas.
- **O dinheiro que fica com a congregação (#354, 01/01/2027; sem migração)**, sobre a `cenario-200`: `e2e-354-fica-com-a-congregacao` (os números do
  desenho aprovado, iguais em cinco telas: janeiro, fevereiro e março; o repasse do mês anterior com o mês novo já começado; a recusa sem o acumulado; a
  área; o saldo anterior e o estorno; a nota antes de pagar e de repor, e a fixa como era; trazer do que tinha ficado; três corridas em processos
  separados): **50/50**; no código de antes, 20/50. O `e2e-137`, o `e2e-217b` e o `e2e-218b` passaram a mandar a nota da
  despesa comum; o `e2e-207` e o `e2e-209`, a contar só a espécie sem recibo.
- **O saldo anterior como entrada em todo centro (#339, migração 239)**, sobre a `cenario-200`: `e2e-339-saldo-anterior` (a 239 duas vezes e a volta; a entrada
  nos 3 centros do tesouro, no departamento e na congregação; a folha, o repasse, o 60/40 e o relatório do mês sem mudar; as recusas, quem não pode, o
  estorno, o comprovante e o mês fechado; o contador, separado; a outra entrada escrita "Saldo anterior", o aviso do saldo antigo, o estorno que deixa
  negativo e quem só vê): **76/76**.
- **As colunas da 512 (#333):** congregação não se exclui (decisão de 30/12/2026), e o roteiro da exclusão saiu; as colunas ficaram no banco, sem uso.
  O `rodar.sh` as põe em qualquer base (`colunas-512.js`), porque as listas leem `Congregacoes.ExcluidaEm`. E as duas da 513, onde há
  a tabela da importação.
- **A importação com a situação e o endereço (#340, migração 513)**, sobre a `cenario-509`: `e2e-340-importar-situacao` (a 513 duas vezes e a volta; os quatro
  números da prévia; quem entra completo e quem não; o CPF e a matrícula tomados depois da prévia; a pendência, a trilha e o andamento; o voto e o "pôr no
  cargo"; o bairro do catálogo e o escrito; quem vê o endereço; os dados pessoais apagados no fim): **56/56**.
- **Excluir a ficha que não devia ter entrado e a menor matrícula vaga (#341 e #342, migração 514)**, sobre a `cenario-509`:
  `e2e-341-excluir-ficha` (a 514 duas vezes; quem pode; a data; o que segura a ficha, com uma linha de mentira em cada coluna do banco que
  aponta para a pessoa; o que sai junto; a trilha, que não muda, e a Auditoria, que mostra a linha antiga como ficha
  excluída, sem os dados; a matrícula que não existe, dita na resposta; a matrícula reaproveitada, que não herda nada; quem fica ao juntar; a menor
  vaga antes, durante e depois da importação; as corridas; quem veio completo na planilha, com o endereço, sem o nome em nenhuma coluna de texto do
  banco depois de sair; a importação que parou no meio, sem dar a outra pessoa os números de quem falta; o lote de 50): **89/89**, e **90/90** com
  `E2E_RCSI=1`. No código sem os dois acertos da importação, 76/81; sem a separação da
  ficha excluída na Auditoria e sem a matrícula que não existe na resposta, 82/89. O `rodar.sh` aplica a 514 em
  qualquer base, porque a conferência das sessões lê `SessoesRevogadas`. O `lib.js` ganhou `vagas(k)`, os k menores números vagos, que os
  roteiros `e2e-85`, `e2e-90`, `e2e-97`, `e2e-143` e `e2e-149` esperam desde a #342.
- **O cadastro pelo site antes de abrir (#338, migração 515)**, sobre a `cenario-509`: `e2e-338-cadastro-site-reforco` (a 515 duas vezes e a volta; o envio,
  da rota do site até o banco; os limites do dia, no total e por internet, também com 8 processos ao mesmo tempo, e o falso descartado que abre lugar; o aviso no sino, uma vez por dia e só para a Secretaria Geral;
  descartar vários: quem pode, os de outra congregação, o que mudou no meio, 200 de uma vez, a trilha e a corrida com o aceite; e a congregação que fecha no mesmo instante do envio, #336): **37/37**. O `rodar.sh` põe
  a coluna da 515 em qualquer base (`colunas-515.js`), porque a fila lê `PreCadastros.ConferirAtencao`.
- **A revisão dos acessos avulsos (#352, migração 520)**, sobre a `cenario-509`: `e2e-352-revisao-de-acesso` (a 518 e a 520 a cada deploy, sem andar nem
  encurtar prazo; o prazo vencido que não tira o acesso na lista, na entrada, nos avisos nem na delegação; a data de fim de verdade, que continua
  valendo; o aviso no sino, um por mês; a volta): **30/30**. No código de antes, 6 falham e o roteiro para no aviso, que não existe.
- **A Fila de cadastros e a congregação que fecha (#370, sem migração)**, com o RCSI ligado, sobre a `cenario-0101`: `e2e-370-fila-congregacao-fechada`
  (quem espera na Fila passa para a que recebe, na hora e pela rotina; o cadastro que ficou numa fechada não entra, e a Geral escolhe outra; a importação com
  a prévia antiga; o acesso de cargo; só cai a sessão de quem alcança a que fechou hoje; entrar enquanto ela fecha; e fechar, aceitar, completar, descartar
  vários, cadastrar pelo site, dar acesso e entrar no mesmo instante, em processos separados, sem trava cruzada). `SO=1,2` escolhe as partes e `VOLTAS`, as
  voltas da corrida. As partes 8 a 11 (a entrada com o fechamento demorado, a volta ao rol, o cadastro direto, e fechar, reabrir, abrir nova e mudar de
  área juntos) são dos acertos do portão. Com `VOLTAS=8`, as partes 1 a 7: **73/73**; no código de antes, com `VOLTAS=3`, 21/56, com a trava cruzada (o erro 1205) em 2 das 3 voltas.
- **Reabrir a congregação fechada (#277, sem migração)**, sobre a base com todas as migrações: `e2e-277-reabrir-congregacao` (quem pode e o lixo; volta com o
  mesmo nome e número, em outra área e outro endereço, sem ninguém de antes; o ponto de culto de onde vem; a inativa de antes da tela de fechar; o
  número que outra usa; duas vezes ao mesmo tempo, junto com uma congregação nova; duas congregações e uma nova no mesmo instante, seis vezes, sem nenhum
  500; nunca duas áreas no mesmo dia; nos Totais da área, o dinheiro de antes com a área daquele mês): **308/308**.
- **O acesso por e-mail (#356, migração 519)**, sobre a `cenario-509`: `e2e-356-acesso-por-email` (quem pode enviar, pessoa por pessoa; o que vai no e-mail e o
  que fica no banco; abrir não gasta, criar a senha gasta uma vez; quem fica de fora e por quê; o envio novo cancela o anterior só quando sai; o botão vencido e o e-mail
  trocado; quem tem cargo; a fila, com o limite do minuto, o da hora e o dos comunicados; o que não saiu, com o aviso no sino a quem pediu; o pedido que
  cai no meio, retomado pela rotina sem mandar em dobro; a lista de Pessoas; lixo em cada campo; as corridas com vários processos; e muita gente criando a
  senha junto: 10 pessoas em 1 segundo, três vezes, 40 no mesmo instante, e 10 com a secretaria enviando a outras): **97/97**, e **97/97** com
  `E2E_RCSI=1`. `E2E_VEZES=3` repete a parte de muita gente. Nenhum e-mail sai dele: o serviço é de mentira.
  No código de antes do índice por pessoa, 2 de cada 10 caem (o erro 1205). Com defeitos plantados (nos 75 casos da primeira versão) ele cai: gastar o botão sem conferir de novo, 73/75; o teto sem contar os outros e-mails, 74/75; o botão que vale com o e-mail da
  ficha trocado, 74/75; sem o aviso no sino, 71/75;
  o que o serviço recusa por excesso dado como perdido, 69/75; sem o limite da hora, 72/75.
  O `rodar.sh` aplica a 519 em qualquer base, porque criar a senha cancela o acesso por e-mail.
