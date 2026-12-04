#!/bin/bash
# tudo.sh — a bateria inteira (v7.6, v7.7, v7.8, v7.10, v7.11, v7.11.1, v7.12, v7.14 e v7.15), cada grupo de roteiros sobre a sua base restaurada. Recria sozinha as bases de partida (rodar.sh preparar) antes de tudo.
AQUI="$(cd "$(dirname "$0")" && pwd)"
cd "$AQUI"
export LINHAS=${LINHAS:-40}
# Sempre recria as bases de partida com TODAS as migrações (uns 2 minutos): em 10/11/2026 a bateria da v9.5 rodou sobre as bases de 05/11 (sem a 169 e a 170)
# e acusou falhas que não eram do código (tabela Bairros faltando).
bash rodar.sh preparar || { echo "O PREPARO DAS BASES FALHOU — a bateria parou aqui."; exit 1; }
bash rodar.sh roteiro e2e-3-atos.js e2e-5-seguranca.js
bash rodar.sh roteiro e2e-2-vinculos.js
bash rodar.sh roteiro e2e-4-vistoria.js
bash rodar.sh roteiro e2e-6-corridas.js
BASE=cenario-menores bash rodar.sh roteiro e2e-8-menores.js
BASE=cenario-menores bash rodar.sh roteiro e2e-9-menores-seguranca.js
BASE=cenario-menores bash rodar.sh roteiro e2e-10-menores-corridas.js
BASE=cenario-menores bash rodar.sh roteiro e2e-11-consentimento-canais.js
BASE=cenario-menores bash rodar.sh roteiro e2e-12-revisao-lote2.js
BASE=cenario-protecao bash rodar.sh roteiro e2e-14-protecao.js
BASE=cenario-protecao bash rodar.sh roteiro e2e-15-protecao-seguranca.js
BASE=cenario-protecao bash rodar.sh roteiro e2e-16-protecao-corridas.js
BASE=cenario-protecao bash rodar.sh roteiro e2e-17-protecao-revisao.js
bash rodar.sh preparar-checkin
BASE=cenario-checkin bash rodar.sh roteiro e2e-19-checkin-fluxos.js
BASE=cenario-checkin bash rodar.sh roteiro e2e-20-checkin-seguranca.js
BASE=cenario-checkin bash rodar.sh roteiro e2e-21-checkin-corridas.js
BASE=cenario-checkin bash rodar.sh roteiro e2e-22-checkin-revisao.js
BASE=cenario-checkin bash rodar.sh roteiro e2e-38-trava7c-saude-revogacao.js
bash rodar.sh preparar-pastoral
BASE=cenario-pastoral bash rodar.sh roteiro e2e-24-cuidado-fluxos.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-25-cuidado-seguranca.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-26-cuidado-corridas.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-27-cuidado-revisao.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-28-mural-site.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-29-comunicacao.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-30-comunicacao-corridas.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-31-identidade.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-32-identidade-corridas.js
BASE=cenario-pastoral bash rodar.sh roteiro e2e-39-identidade-rcsi.js
bash rodar.sh preparar-crise
BASE=cenario-crise bash rodar.sh roteiro e2e-33-crise.js
BASE=cenario-crise bash rodar.sh roteiro e2e-34-crise-corridas.js
BASE=cenario-crise bash rodar.sh roteiro e2e-35-trava7c-politicas.js
bash rodar.sh preparar-trava7c
BASE=cenario-trava7c bash rodar.sh roteiro e2e-36-trava7c-retencao.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-37-trava7c-madrugada.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-40-trava7c-cuidado.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-41-trava7c-crise-comunicacao.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-42-trava7c-corridas.js
# Trava 7-C, as decisões de 23/10/2026 (migração 155): o dinheiro do voluntário só avisa; funções com menores em departamentos e liderança
BASE=cenario-trava7c bash rodar.sh roteiro e2e-43-trava7c-voluntario-pagamento.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-44-trava7c-funcoes-menores.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-45-trava7c-decisoes-seguranca.js
BASE=cenario-trava7c bash rodar.sh roteiro e2e-46-trava7c-decisoes-corridas.js
# v8.1 a v8.4 (migrações 156 a 159): a "cenario-afm" é só o degrau; todo roteiro roda sobre a "cenario-escada", o esquema completo como no deploy
# (desde a v8.3 o código da AFM lê as colunas do CHM da 158 — Trava 8-A)
bash rodar.sh preparar-afm
bash rodar.sh preparar-escada
BASE=cenario-escada bash rodar.sh roteiro e2e-47-afm-fluxos.js
BASE=cenario-escada bash rodar.sh roteiro e2e-48-afm-seguranca.js
BASE=cenario-escada bash rodar.sh roteiro e2e-49-afm-corridas.js
BASE=cenario-escada bash rodar.sh roteiro e2e-50-afm-revisao.js
# v8.2 (Escada ministerial, migração 157): cada roteiro sobre a base sozinho
# (o e2e-51 roda no fim, sobre a cenario-185: desde a trava das matrículas ele cadastra gente depois da importação semeada)
BASE=cenario-escada bash rodar.sh roteiro e2e-52-escada-seguranca.js
BASE=cenario-escada bash rodar.sh roteiro e2e-53-escada-corridas.js
BASE=cenario-escada bash rodar.sh roteiro e2e-54-escada-revisao.js
# v8.3 (Consagração e documentação, migração 158 — a "preparar-escada" já a aplica): cada roteiro sobre a base sozinho
BASE=cenario-escada bash rodar.sh roteiro e2e-55-consagracao-fluxos.js
BASE=cenario-escada bash rodar.sh roteiro e2e-56-consagracao-seguranca.js
BASE=cenario-escada bash rodar.sh roteiro e2e-57-consagracao-corridas.js
BASE=cenario-escada bash rodar.sh roteiro e2e-58-consagracao-revisao.js
# v8.4 (Credencial digital, migração 159 — a "preparar-escada" já a aplica). O e2e-59 roda no fim, sobre a cenario-185: a rota dele lê a
# FichasPendencias (migração 179), que a cenario-escada não tem
BASE=cenario-escada bash rodar.sh roteiro e2e-60-credencial-corridas.js
# Trava 8-A (migração 160 — a "preparar-escada" já a aplica)
BASE=cenario-escada bash rodar.sh roteiro e2e-61-trava8a.js
# v8.5 (Trilha de discipulado, migração 161 — a "preparar-escada" já a aplica)
BASE=cenario-escada bash rodar.sh roteiro e2e-62-discipulado.js
BASE=cenario-escada bash rodar.sh roteiro e2e-63-discipulado-corridas.js
# v8.6 (Educação continuada, migração 162 — a "preparar-escada" já a aplica)
BASE=cenario-escada bash rodar.sh roteiro e2e-64-educacao-continuada.js
BASE=cenario-escada bash rodar.sh roteiro e2e-65-educacao-corridas.js
# v8.7 (Seminário, migração 163 — a "preparar-escada" já a aplica)
BASE=cenario-escada bash rodar.sh roteiro e2e-66-seminario.js
BASE=cenario-escada bash rodar.sh roteiro e2e-67-seminario-corridas.js
# Trava 8-B (migração 164 — a "preparar-escada" já a aplica): as costuras da fase 8
BASE=cenario-escada bash rodar.sh roteiro e2e-68-trava8b.js
# v9.1 (Entidades vinculadas, migração 165): a base própria
bash rodar.sh preparar-entidades
BASE=cenario-entidades bash rodar.sh roteiro e2e-69-entidades.js
BASE=cenario-entidades bash rodar.sh roteiro e2e-70-entidades-corridas.js
E2E_RCSI=1 BASE=cenario-entidades bash rodar.sh roteiro e2e-70-entidades-corridas.js
# v9.2 (Expansão, migração 166): a base própria
bash rodar.sh preparar-expansao
BASE=cenario-expansao bash rodar.sh roteiro e2e-71-expansao.js
BASE=cenario-expansao bash rodar.sh roteiro e2e-72-expansao-corridas.js
E2E_RCSI=1 BASE=cenario-expansao bash rodar.sh roteiro e2e-72-expansao-corridas.js
# v9.3 (Distrito, migração 167): a base própria
bash rodar.sh preparar-distritos
BASE=cenario-distritos bash rodar.sh roteiro e2e-73-distritos.js
BASE=cenario-distritos bash rodar.sh roteiro e2e-74-distritos-corridas.js
E2E_RCSI=1 BASE=cenario-distritos bash rodar.sh roteiro e2e-74-distritos-corridas.js
# Trava 9-A (migração 168): a base própria
bash rodar.sh preparar-trava9a
BASE=cenario-trava9a bash rodar.sh roteiro e2e-75-trava9a.js
# v9.4 (Missões, migração 169): a base própria
bash rodar.sh preparar-missoes
BASE=cenario-missoes bash rodar.sh roteiro e2e-76-missoes.js
BASE=cenario-missoes bash rodar.sh roteiro e2e-77-missoes-corridas.js
E2E_RCSI=1 BASE=cenario-missoes bash rodar.sh roteiro e2e-77-missoes-corridas.js
# v9.5 (Mapa territorial, migração 170): a base própria
bash rodar.sh preparar-territorio
BASE=cenario-territorio bash rodar.sh roteiro e2e-78-territorio.js
BASE=cenario-territorio bash rodar.sh roteiro e2e-79-territorio-corridas.js
E2E_RCSI=1 BASE=cenario-territorio bash rodar.sh roteiro e2e-79-territorio-corridas.js
# Trava 9-B (migração 171): a base própria — os achados das revisões da v9.4 e da v9.5
bash rodar.sh preparar-trava9b
BASE=cenario-trava9b bash rodar.sh roteiro e2e-80-trava9b.js
# FASE 10 (migração 172): o tipo do lançamento com 30 letras — a Oferta de Culto do Departamento volta a ser lançada
bash rodar.sh preparar-172
BASE=cenario-172 bash rodar.sh roteiro e2e-81-oferta-departamento.js
# FASE 10: o número do recibo de doação numa transação travada (o maior do ano + 1), com corrida de 6 processos
BASE=cenario-172 bash rodar.sh roteiro e2e-82-doacoes-recibo.js
# FASE 10 (migração 173): a votação vinculante com o tipo — proposta (aprova, rejeita, em branco não conta) ou escolha (a mais votada, empate para a mesa)
bash rodar.sh preparar-173
BASE=cenario-173 bash rodar.sh roteiro e2e-83-votacao.js
# FASE 10 (v10.1b, migração 174): a ficha por dentro — o GestaoPessoas lê as colunas da 174, por isso a lista de pessoas (e2e-84) também roda sobre a cenario-174
bash rodar.sh preparar-174
# (v10.1c) a lista de pessoas filtrada no banco pelo escopo e em páginas, contra o gabarito tirado do banco
BASE=cenario-174 bash rodar.sh roteiro e2e-84-pessoas-escopo.js
# (v10.1b passo 2) a linha do tempo única da pessoa: todas as fontes, a ordem, quem vê o quê (escala, disciplina, a própria pessoa) e a paginação
BASE=cenario-174 bash rodar.sh roteiro e2e-86-linha-do-tempo.js
# (v10.1b passo 3, migração 176) a transferência de congregação como fluxo: na hora pela Geral e na mesma área, entre áreas o destino aceita ou recusa, a própria
# pessoa pede, o cadastro não troca mais a congregação, as corridas, o escopo e a linha do tempo
bash rodar.sh preparar-176
BASE=cenario-176 bash rodar.sh roteiro e2e-89-transferencia.js
# (v10.1b passo 4, migração 177) a base da fila de cadastros. O e2e-90 (o pré-cadastro) e o e2e-85 (a ficha e a matrícula gerada) cadastram gente: desde a
# trava das matrículas (23/11/2026) rodam no fim, sobre a cenario-185, com uma importação do sistema pago CONCLUÍDA semeada
bash rodar.sh preparar-177
# (v10.1b passo 5, migração 178) a edição da ficha campo a campo (a trilha, o CPF mascarado, as travas por papel), o membro muda o contato e o vazio e sugere o
# resto, a caixa de sugestões por nível (a local aplica, a área acompanha, a Geral aplica tudo), recusar com motivo, o histórico da ficha e as corridas
bash rodar.sh preparar-178
BASE=cenario-178 bash rodar.sh roteiro e2e-91-edicao-campo-a-campo.js
E2E_RCSI=1 BASE=cenario-178 bash rodar.sh roteiro e2e-91-edicao-campo-a-campo.js
# (v10.1b passo 7a) o painel executivo do módulo Membros (?resumo=1: GROUPING SETS, idade e batismo no Espírito Santo no banco, escopo, a escolha da congregação)
# e os filtros novos da lista em páginas (?falta=, ?rol=), contra o gabarito do banco
BASE=cenario-178 bash rodar.sh roteiro e2e-92-painel-membros.js
# 17/11/2026: o histórico antigo não mostra o motivo de uma saída disciplinar (exclusão, abandono) a quem não tem "disciplina"
BASE=cenario-173 bash rodar.sh roteiro e2e-87-historico-motivo-saida.js
# FASE 10 (migração 175, raio-x de velocidade): os índices das tabelas grandes e os lançamentos e saídas filtrados no banco pelo escopo, contra o gabarito do banco
bash rodar.sh preparar-175
BASE=cenario-175 bash rodar.sh roteiro e2e-88-tesouraria-escopo.js
# FASE 10, Membros (migrações 179 a 185, cada base a partir da anterior). A TRAVA DAS MATRÍCULAS (23/11/2026): sem uma importação do sistema pago CONCLUÍDA,
# nenhum caminho cria ficha nova; os roteiros que cadastram gente (85, 90, 93, 95 e o 51 da escada) semeiam uma no começo (lib.js importacaoConcluida) e o e2e-97 prova a
# trava ligada, a importação parada no meio (continua travada), a de zero pessoas (não se confirma) e a concluída (solta sozinha)
for n in 179 180 181 182 183 184 185; do bash rodar.sh preparar-$n; done
BASE=cenario-185 bash rodar.sh roteiro e2e-90-pre-cadastro.js
BASE=cenario-185 bash rodar.sh roteiro e2e-85-ficha-cpf-matricula.js
BASE=cenario-185 bash rodar.sh roteiro e2e-93-juntar-fichas.js
BASE=cenario-185 bash rodar.sh roteiro e2e-95-sobras-membros.js
BASE=cenario-185 bash rodar.sh roteiro e2e-51-escada-fluxos.js
BASE=cenario-185 bash rodar.sh roteiro e2e-59-credencial.js
# FASE 10, Membros, rodada 28: completar o arrolamento de quem veio do sistema pago (sem migração; a situação ARROLAMENTO e a pendência são da 185)
BASE=cenario-185 bash rodar.sh roteiro e2e-98-arrolamento.js
# a guarda dos dados da importacao (migracao 186) e a revisao de 24/11/2026: quem esta em arrolamento nao vota nas enquetes nem no tema (A1); o batismo (A2)
bash rodar.sh preparar-186
BASE=cenario-186 bash rodar.sh roteiro e2e-101-voto-e-batismo-do-arrolamento.js
# a volta 10 do arrolamento (a carta de quem está em arrolamento e o motivo do Encerrar)
BASE=cenario-186 bash rodar.sh roteiro e2e-103-volta10-carta-e-encerrar.js
# os roteiros da importacao (G2, decisao dele de 24/11/2026; migracao 187, o ultimo lote e a importacao do resto) rodam na cenario-187: a importacao (96), a trava
# das matriculas (97), a linha que o banco recusa (99), a guarda dos dados (100) e a parada com o prazo do ultimo lote (102)
bash rodar.sh preparar-187
BASE=cenario-187 bash rodar.sh roteiro e2e-96-importacao-membros.js
BASE=cenario-187 bash rodar.sh roteiro e2e-97-trava-matriculas.js
BASE=cenario-187 bash rodar.sh roteiro e2e-99-importacao-recusada.js
BASE=cenario-187 bash rodar.sh roteiro e2e-100-importacao-guarda.js
BASE=cenario-187 bash rodar.sh roteiro e2e-102-importacao-parada.js
# a missão B do Membros, a saída do rol com a carta (migrações 188 e 189): a tabela das saídas e a fotografia da carta (104) e a volta sem os cargos (105)
bash rodar.sh preparar-188
bash rodar.sh preparar-189
BASE=cenario-189 bash rodar.sh roteiro e2e-104-saidas-do-rol-tabela.js
BASE=cenario-189 bash rodar.sh roteiro e2e-105-volta-sem-cargo.js
bash rodar.sh preparar-500
BASE=cenario-500 bash rodar.sh roteiro e2e-106-saida-do-membro.js
echo TUDO-PRONTO
