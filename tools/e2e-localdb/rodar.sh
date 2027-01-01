#!/bin/bash
# Equipamento de verificação ponta a ponta contra um SQL Server LocalDB (ver README.md desta pasta).
#   bash rodar.sh preparar            recria o banco do zero, aplica TODAS as migrações pelo executor do deploy, roda o setup do cenário (e2e-1) e salva a base "cenario";
#                                     depois roda o setup da v7.7 (e2e-7) por cima e salva a base "cenario-menores"; e o da v7.8 (e2e-13) por cima e salva "cenario-protecao"
#   bash rodar.sh roteiro e2e-3-atos.js [e2e-5-seguranca.js ...]    restaura a base "cenario" (segundos) e roda os roteiros em sequência, no MESMO banco
#   BASE=cenario-menores bash rodar.sh roteiro e2e-8-menores.js ...  o mesmo, a partir da base da v7.7 (e2e-8 a e2e-12)
#   BASE=cenario-protecao bash rodar.sh roteiro e2e-14-protecao.js ...  o mesmo, a partir da base da v7.8 (e2e-14 a e2e-17)
#   bash rodar.sh preparar-pastoral   (v7.11) as migrações 145 a 155 sobre a base da v7.8 + o setup e2e-23; depois BASE=cenario-pastoral para e2e-24 a e2e-32 e e2e-39
#   bash rodar.sh preparar-crise      (v7.15) a migração 152 (duas vezes) sobre a base cenario-pastoral; depois BASE=cenario-crise para e2e-33 e e2e-34
#   bash rodar.sh preparar-trava7c    (Trava 7-C) as migrações 153, 154 e 155 (duas vezes) sobre a cenario-crise; depois BASE=cenario-trava7c para e2e-36, 37 e 40 a 46
#                                     (o e2e-35 roda sobre a cenario-crise: ele mesmo aplica a 153)
AQUI="$(cd "$(dirname "$0")" && pwd)"
API="$AQUI/../../api"
PS="powershell.exe -NoProfile -ExecutionPolicy Bypass -File"
# A base precisa ter sido restaurada ou salva DE VERDADE: sem a linha "restaurado:"/"salvo:", o roteiro para aqui (Trava 8-A: uma restauração que falhou calada
# deixou a bateria inteira rodar sobre uma base suja e acusar falhas que não eram do código).
# A migração precisa ter sido aplicada DE VERDADE (Trava 8-A: uma 160 que falhou no meio deixou a base salva sem as linhas de retenção).
migrar() {
  local saida
  saida="$(node -r ./shim-mssql.js aplicar-migracao.js "$@" 2>&1)"
  echo "$saida" | tail -2
  if ! echo "$saida" | grep -qE "^aplicada "; then echo "A MIGRAÇÃO $1 NÃO FOI APLICADA — o preparo parou aqui."; exit 1; fi
}
base() {
  local saida
  saida="$($PS "$AQUI/bases.ps1" "$@" 2>&1)"
  echo "$saida" | tail -1
  if ! echo "$saida" | grep -qE "^(restaurado|salvo): "; then echo "A BASE NÃO FICOU PRONTA ($1 $2) — o roteiro parou aqui."; exit 1; fi
}
# O banco precisa ter sido recriado DE VERDADE (a #205, o M5 do portão do #203): sem a linha "banco recriado:", o preparo para aqui. Antes, o
# "FALHOU" do recriar-banco.ps1 passava e o executor e o setup rodavam sobre o banco que não foi recriado.
recriar() {
  local saida
  saida="$($PS "$AQUI/recriar-banco.ps1" 2>&1)"
  if ! echo "$saida" | grep -qE "^banco recriado: "; then echo "$saida"; echo "O BANCO NÃO FOI RECRIADO — o preparo parou aqui."; exit 1; fi
  echo "$saida" | tail -1
}
case "$1" in
  preparar)
    recriar
    (cd "$API" && SQL_CONNECTION_STRING=x node -r "$AQUI/shim-mssql.js" scripts/executar-migracoes.js 2>&1 | grep -E "^✅|^❌|AVISO" | tail -5)
    (cd "$AQUI" && node -r ./shim-mssql.js e2e-1-setup.js 2>&1 | tail -8)
    base salvar cenario
    (cd "$AQUI" && node -r ./shim-mssql.js e2e-7-setup.js 2>&1 | tail -${LINHAS:-12})
    base salvar cenario-menores
    (cd "$AQUI" && node -r ./shim-mssql.js e2e-13-protecao-setup.js 2>&1 | tail -${LINHAS:-12})
    base salvar cenario-protecao
    ;;
  preparar-checkin)
    # v7.10: a partir da base "cenario-protecao" (v7.8), aplica as migrações 145 a 147 (segundos), salva "protecao-145", roda o setup do check-in (e2e-18) e salva "cenario-checkin"
    cd "$AQUI"
    base restaurar cenario-protecao
    for m in 145 146 147; do migrar $m; done   # (146 e 147: Trava 7-B)
    base salvar protecao-145
    SAIDA="$(mktemp)"
    node -r ./shim-mssql.js e2e-18-checkin-setup.js > "$SAIDA" 2>&1; ESTADO=$?
    tail -${LINHAS:-12} "$SAIDA"; rm -f "$SAIDA"
    if [ "$ESTADO" -eq 0 ]; then base salvar cenario-checkin; else echo "O SETUP FALHOU: a base cenario-checkin NÃO foi salva."; exit 1; fi
    ;;
  preparar-pastoral)
    # v7.11: a partir da base "cenario-protecao" (v7.8), aplica as migrações 145 a 148 (a 148 duas vezes: prova a idempotência), salva "pastoral-148", roda o setup do cuidado
    # pastoral (e2e-23) e salva "cenario-pastoral"
    cd "$AQUI"
    base restaurar cenario-protecao
    for m in 145 146 147; do migrar $m; done
    migrar 148 2
    base salvar pastoral-148
    # v7.11.1: o mural do site (149), também duas vezes
    migrar 149 2
    # v7.12: a comunicação (150), também duas vezes
    migrar 150 2
    # v7.14: a identidade visual (151), também duas vezes
    migrar 151 2
    # v7.15: a crise (152) também entra aqui: os handlers da rotina diária e da exclusão LGPD já a usam, e os roteiros da v7.11 a v7.14 chamam esses handlers
    migrar 152
    # Trava 7-C: a 153 e a 154 também (a rotina diária e o cuidado pastoral já usam as colunas delas)
    migrar 153
    migrar 154
    # e a 155 (as decisões de 23/10/2026: a rotina diária já usa as regras e as colunas dela)
    migrar 155
    # v8.5: e da 156 à 161 — a rotina diária do cuidado roda a da trilha de discipulado (161) e o Meus Dados lê as colunas da fase 8: o esquema inteiro, como no deploy
    for m in 156 157 158 159 160 161 162 163 164; do migrar $m; done
    # FASE 10: e a 173 (a votação vinculante com o tipo) — as votações da identidade visual (e2e-31, e2e-32, e2e-39) passam pelo GestaoEnquetes, que lê as colunas dela
    migrar 173
    SAIDA="$(mktemp)"
    node -r ./shim-mssql.js e2e-23-cuidado-setup.js > "$SAIDA" 2>&1; ESTADO=$?
    tail -${LINHAS:-12} "$SAIDA"; rm -f "$SAIDA"
    if [ "$ESTADO" -eq 0 ]; then base salvar cenario-pastoral; else echo "O SETUP FALHOU: a base cenario-pastoral NÃO foi salva."; exit 1; fi
    ;;
  preparar-crise)
    # v7.15: a partir da base "cenario-pastoral" (v7.11 a v7.12), aplica a migração 152 duas vezes (prova a idempotência) e salva "cenario-crise" (e2e-33 e e2e-34).
    # Rode `bash rodar.sh preparar-pastoral` antes, se a base cenario-pastoral não existe.
    cd "$AQUI"
    base restaurar cenario-pastoral
    migrar 152 2
    base salvar cenario-crise
    ;;
  preparar-trava7c)
    # Trava 7-C: a partir da base "cenario-crise", aplica as migrações 153 e 154 duas vezes (prova a idempotência) e salva "cenario-trava7c" (e2e-36, e2e-37 e e2e-40 a e2e-42).
    # O e2e-35 roda sobre a "cenario-crise" (ele mesmo aplica a 153, para ver o antes e o depois).
    cd "$AQUI"
    base restaurar cenario-crise
    migrar 153 2
    # e a 154 (costuras), também duas vezes: uma base só para a Trava 7-C, como no deploy
    migrar 154 2
    # e a 155 (as decisões: dinheiro do voluntário e funções com menores), também duas vezes
    migrar 155 2
    base salvar cenario-trava7c
    ;;
  preparar-afm)
    # v8.1 (AFM e faltas da CLI): a partir da base "cenario-trava7c", reaplica a 153, a 154 e a 155 (idempotentes: a base fica igual ao deploy) e aplica a 156 duas vezes
    # (prova a idempotência); salva "cenario-afm" — degrau para a "cenario-escada". Desde a v8.3 o código da AFM lê colunas da 158 (CHM): os roteiros e2e-47 a e2e-50
    # rodam sobre a "cenario-escada" (BASE=cenario-escada), o esquema completo como no deploy (Trava 8-A).
    cd "$AQUI"
    base restaurar cenario-trava7c
    for m in 153 154 155; do migrar $m; done
    migrar 156 2
    base salvar cenario-afm
    ;;
  preparar-escada)
    # v8.2 (Escada ministerial): a partir da base "cenario-afm", aplica a 157 duas vezes (prova a idempotência); salva "cenario-escada" (e2e-47 a e2e-60: cada roteiro monta
    # o próprio cenário com lib-escada.js).
    cd "$AQUI"
    base restaurar cenario-afm
    migrar 157 2
    # v8.3 (Consagração e documentação): a 158 também, duas vezes — os roteiros da escada passam pela esteira nova (CEI, homologação, taxa, cerimônia); e2e-55 a e2e-58
    migrar 158 2
    # v8.4 (Credencial digital): a 159 também, duas vezes; e2e-59 e e2e-60
    migrar 159 2
    # Trava 8-A: a 160 também, duas vezes (a recusa do CEI, a CIADSETA, os motivos novos do encerramento, a limpeza única e a retenção); e2e-61
    migrar 160 2
    # v8.5 (Trilha de discipulado): a 161 também, duas vezes; e2e-62 e e2e-63
    migrar 161 2
    # v8.6 (Educação continuada): a 162 também, duas vezes; e2e-64 e e2e-65
    migrar 162 2
    # v8.7 (Seminário): a 163 também, duas vezes; e2e-66 e e2e-67
    migrar 163 2
    # Trava 8-B: a 164 também, duas vezes (a urgência do batismo, a taxa no Anexo, o requisito de disciplina só na consagração); e2e-68
    migrar 164 2
    base salvar cenario-escada
    ;;
  preparar-entidades)
    # v9.1 (Entidades vinculadas): a partir da base "cenario-escada" (o esquema inteiro da FASE 8), aplica a 165 duas vezes (prova a idempotência); salva
    # "cenario-entidades" (e2e-69 e e2e-70: cada roteiro monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-escada
    migrar 165 2
    base salvar cenario-entidades
    ;;
  preparar-expansao)
    # v9.2 (Expansão): a partir da base "cenario-entidades", aplica a 166 duas vezes (prova a idempotência); salva "cenario-expansao" (e2e-71 e e2e-72: cada roteiro
    # monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-entidades
    migrar 166 2
    base salvar cenario-expansao
    ;;
  preparar-distritos)
    # v9.3 (Distrito): a partir da base "cenario-expansao", aplica a 167 duas vezes (prova a idempotência); salva "cenario-distritos" (e2e-73 e e2e-74: cada roteiro
    # monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-expansao
    migrar 167 2
    base salvar cenario-distritos
    ;;
  preparar-trava9a)
    # Trava 9-A: a partir da base "cenario-distritos", aplica a 168 duas vezes (prova a idempotência); salva "cenario-trava9a" (e2e-75 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-distritos
    migrar 168 2
    base salvar cenario-trava9a
    ;;
  preparar-missoes)
    # v9.4 (Missões): a partir da base "cenario-trava9a", aplica a 169 duas vezes (prova a idempotência); salva "cenario-missoes" (e2e-76 e e2e-77: cada roteiro
    # monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-trava9a
    migrar 169 2
    base salvar cenario-missoes
    ;;
  preparar-territorio)
    # v9.5 (Mapa territorial): a partir da base "cenario-missoes", aplica a 170 duas vezes (prova a idempotência e que a régua inicial dos critérios nasce uma vez
    # só); salva "cenario-territorio" (e2e-78 e e2e-79: cada roteiro monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-missoes
    migrar 170 2
    base salvar cenario-territorio
    ;;
  preparar-trava9b)
    # Trava 9-B: a partir da base "cenario-territorio", aplica a 171 duas vezes (prova a idempotência); salva "cenario-trava9b" (e2e-80 monta o próprio cenário;
    # o e2e-76 e o e2e-77 também rodam sobre ela quando se quer a prova sem a bateria inteira).
    cd "$AQUI"
    base restaurar cenario-territorio
    migrar 171 2
    base salvar cenario-trava9b
    ;;
  preparar-172)
    # FASE 10 (12/11/2026): a partir da base "cenario-trava9b", aplica a 172 duas vezes (o tipo do lançamento com 30 letras; prova a idempotência);
    # salva "cenario-172" (e2e-81 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-trava9b
    migrar 172 2
    base salvar cenario-172
    ;;
  preparar-173)
    # FASE 10 (12/11/2026): a partir da base "cenario-172", aplica a 173 duas vezes (a votação vinculante com o tipo: proposta ou escolha); salva "cenario-173"
    # (o e2e-83 rodava nela; desde a 179 a votação vinculante lê as pendências de cadastro e ele roda na cenario-prod-membros: a issue #185).
    cd "$AQUI"
    base restaurar cenario-172
    migrar 173 2
    base salvar cenario-173
    ;;
  preparar-174)
    # FASE 10, v10.1b (14/11/2026): a partir da base "cenario-173", aplica a 174 duas vezes (a ficha por dentro: CPF, filiação, escolaridade, CpfLeituras e
    # MatriculasLivres; prova a idempotência); salva "cenario-174" (e2e-84 e e2e-85 montam o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-173
    migrar 174 2
    base salvar cenario-174
    ;;
  preparar-176)
    # FASE 10, v10.1b passo 3 (17/11/2026): a partir da base "cenario-174", aplica a 175 (os índices do raio-x) e a 176 duas vezes (a transferência de congregação
    # como fluxo; prova a idempotência); salva "cenario-176" (e2e-89 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-174
    migrar 175
    migrar 176 2
    base salvar cenario-176
    ;;
  preparar-177)
    # FASE 10, v10.1b passo 4 (17/11/2026): a partir da base "cenario-176", aplica a 177 duas vezes (o pré-cadastro e a fila de cadastros, os casos da Secretaria
    # Geral; prova a idempotência); salva "cenario-177" (e2e-90 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-176
    migrar 177 2
    base salvar cenario-177
    ;;
  preparar-178)
    # FASE 10, v10.1b passo 5 (18/11/2026): a partir da base "cenario-177", aplica a 178 duas vezes (a edição campo a campo e a caixa de sugestões: o motivo da
    # recusa e os índices da caixa e do histórico; prova a idempotência); salva "cenario-178" (e2e-91 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-177
    migrar 178 2
    base salvar cenario-178
    ;;
  preparar-179)
    # FASE 10, v10.1b passo 6 (18/11/2026): a partir da base "cenario-178", aplica a 179 duas vezes (juntar fichas: as pendências de cadastro, o registro das
    # junções e o arquivo; prova a idempotência); salva "cenario-179" (e2e-93 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-178
    migrar 179 2
    base salvar cenario-179
    ;;
  preparar-180)
    # FASE 10, v10.1b passo 8 (19/11/2026): a partir da base "cenario-179", aplica a 180 duas vezes (as carteirinhas: os modelos da física, o QR fixo de cada
    # pessoa, o registro das impressões e os pedidos de segunda via; prova a idempotência); salva "cenario-180" (e2e-94 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-179
    migrar 180 2
    base salvar cenario-180
    ;;
  preparar-181)
    # FASE 10, as sobras de Membros (19/11/2026): a partir da base "cenario-180", aplica a 181 duas vezes (onde a pessoa serve: MembrosMinisterios; prova a
    # idempotência); salva "cenario-181" (e2e-95 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-180
    migrar 181 2
    base salvar cenario-181
    ;;
  preparar-182)
    # FASE 10, as sobras de Membros (19/11/2026): a partir da base "cenario-181", aplica a 182 duas vezes (o anexo da sugestão: AnexoNome e AnexoTipo em
    # SolicitacoesEdicaoPessoa; prova a idempotência); salva "cenario-182" (e2e-95 monta o próprio cenário; e2e-91 também roda nela).
    cd "$AQUI"
    base restaurar cenario-181
    migrar 182 2
    base salvar cenario-182
    ;;
  preparar-183)
    # FASE 10, as sobras de Membros (19/11/2026): a partir da base "cenario-182", aplica a 183 duas vezes (a pessoa completa o pré-cadastro pelo e-mail:
    # PedidoPessoa* em PreCadastros e o índice do código; prova a idempotência); salva "cenario-183".
    cd "$AQUI"
    base restaurar cenario-182
    migrar 183 2
    base salvar cenario-183
    ;;
  preparar-184)
    # FASE 10, as pendências do "Quero me cadastrar" (21/11/2026): a partir da base "cenario-183", aplica a 184 duas vezes (a chave do envio do site:
    # EnvioId em PreCadastros, o CHECK do formato e o índice único filtrado; prova a idempotência); salva "cenario-184" (e2e-95 e e2e-90 montam o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-183
    migrar 184 2
    base salvar cenario-184
    ;;
  preparar-185)
    # FASE 10, a importação dos membros do sistema pago (22/11/2026): a partir da base "cenario-184", aplica a 185 duas vezes (ImportacoesMembros, as linhas
    # da prévia e a situação ARROLAMENTO; prova a idempotência); salva "cenario-185" (e2e-96 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-184
    migrar 185 2
    base salvar cenario-185
    ;;
  preparar-186)
    # FASE 10, a guarda dos dados da importação (24/11/2026): a partir da base "cenario-185", aplica a 186 duas vezes (as duas políticas de retenção da
    # importação, com a base legal; prova a idempotência); salva "cenario-186" (e2e-100 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-185
    migrar 186 2
    base salvar cenario-186
    ;;
  preparar-187)
    # FASE 10, a importação parada e a do resto (G2, decisão dele de 24/11/2026): a partir da base "cenario-186", aplica a 187 duas vezes (o último lote,
    # a importação do resto e a descartada depois de confirmada; prova a idempotência); salva "cenario-187". Os roteiros da importação (e2e-96, 97, 99, 100
    # e 102) rodam nela: a importação lê e grava o último lote.
    cd "$AQUI"
    base restaurar cenario-186
    migrar 187 2
    base salvar cenario-187
    ;;
  preparar-188)
    # FASE 10, o ensaio da importação no tamanho real (missão C, 26/11/2026): a partir da base "cenario-187", aplica a 188 duas vezes (o índice do
    # nascimento das fichas, que a prévia da importação e a tela Fichas repetidas usam; prova a idempotência); salva "cenario-188". O ensaio
    # (tools/ensaio-importacao/ensaio-localdb.js) e os roteiros da importação rodam nela.
    cd "$AQUI"
    base restaurar cenario-187
    migrar 188 2
    base salvar cenario-188
    ;;
  preparar-189)
    # FASE 10, a saída com a carta nova (missão B, 26/11/2026): a partir da base "cenario-188", aplica a 189 duas vezes (a tabela SaidasDoRol, as regras
    # e os índices; prova a idempotência); salva "cenario-189". O e2e-104 (a tabela) e os roteiros da saída rodam nela.
    cd "$AQUI"
    base restaurar cenario-188
    migrar 189 2
    base salvar cenario-189
    ;;
  preparar-200)
    # FASE 10, Financeiro (módulo 2), incremento 1a (21/11/2026): aplica a 200 duas vezes (a base do Financeiro novo: centros de custo, blocos de
    # recibo e o livro; prova a idempotência e que os centros de custo nascem uma vez só) e as seguintes; salva "cenario-200" (e2e-200 em diante).
    # O Financeiro roda no LocalDB próprio (E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS=...), para não atropelar quem trabalha no psc7.
    # Desde 01/12/2026 (a main trazida para o ramo): a partir da "cenario-189" com a 300, a 301 e a 302 já aplicadas, como na produção, onde elas
    # entraram antes; a 200 a 212 vêm por cima (o executor do deploy roda todas, em ordem, a cada vez: o número menor não as pula).
    cd "$AQUI"
    base restaurar cenario-189
    migrar 300
    migrar 301
    migrar 302
    migrar 200 2
    migrar 201 2   # a revisão de 23/11/2026: os índices que faltavam, FinFolhasDesfeitas e a Quantidade em blocos (e2e-200 e e2e-201)
    migrar 202 2   # a revisão de 24/11/2026 (m2): a SaidaId e a faixa conferidas no banco (e2e-200 e e2e-201)
    migrar 203 2   # a decisão dele de 24/11/2026: a folha inexistente (o destino com 11 letras e os CHECKs; e2e-202)
    migrar 204 2   # o incremento 3 (26/11/2026): os lançamentos, a correção e o relatório do mês (e2e-204)
    migrar 205 2   # o portão da parte 2 (26/11/2026, I2): o papel de quem marcou e de quem desfez, gravado na hora (e2e-202)
    migrar 206 2   # o incremento 4 (27/11/2026): o dízimo digital, o Pix ligado à folha do recibo de papel (e2e-206)
    migrar 207 2   # a parte 5 (02/12/2026): o repasse e o recibo do repasse; a folha lançada guarda o repasse (e2e-207)
    migrar 208 2   # a parte 6 (02/12/2026): o caixa único (e2e-208)
    migrar 209 2   # a parte 7 (03/12/2026): os saldos de abertura e o Conselho Fiscal; a tela do repasse lê o saldo do extrato (e2e-209)
    migrar 210 2   # o portão das partes 3 a 7 (03/12/2026, I5): o fechamento do mês provisório até a parte 8 (e2e-207)
    migrar 211 2   # a decisão dele de 03/12/2026 (I7): desligar o Pix da folha, com o aviso ao membro (e2e-206)
    migrar 212 2   # a issue #86 (03/12/2026): os centros de custo dos departamentos e das secretarias; o saldo de abertura em grupo (e2e-212)
    migrar 217 2   # a folha do mural com código próprio (10/12/2026, A8): o aceite do último repasse já grava o CodigoMural (e2e-207 em diante)
    base salvar cenario-200
    ;;
  preparar-190)
    # FASE 10, os dados que não repetem (#124, 04/12/2026): a partir da base "cenario-189", aplica as da main que vieram depois (300, 301 e 302) e a 190
    # duas vezes (as chaves calculadas do e-mail, do celular e do nome e os índices; prova a idempotência); salva "cenario-190". O e2e-108 roda nela.
    cd "$AQUI"
    base restaurar cenario-189
    for m in 300 301 302; do migrar $m; done
    migrar 190 2
    base salvar cenario-190
    ;;
  preparar-175)
    # FASE 10 (17/11/2026, raio-x de velocidade): a partir da base "cenario-173", aplica a 175 duas vezes (os índices das tabelas grandes; prova a idempotência);
    # salva "cenario-175" (e2e-88 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-173
    migrar 175 2
    base salvar cenario-175
    ;;
  preparar-prod)
    # #172 (17/12/2026): o esquema da main de hoje sobre os dados da "cenario-prod-membros" (o Membros da produção): o executor do deploy INTEIRO (todas as
    # migrações, em ordem e idempotentes, como no deploy; ~9 min) traz o que a main ganhou depois dela (o Financeiro, a Estrutura de 400 a 435...); salva
    # "cenario-prod" (o e2e-153 roda nela). Sem a linha de sucesso do executor, para aqui e não salva.
    cd "$AQUI"
    base restaurar cenario-prod-membros
    saida="$(cd "$API" && SQL_CONNECTION_STRING=x node -r "$AQUI/shim-mssql.js" scripts/executar-migracoes.js 2>&1)"
    echo "$saida" | grep -E "^✅|^❌|AVISO" | tail -5
    if ! echo "$saida" | grep -qE "^✅ .*executada\(s\) com sucesso"; then echo "O EXECUTOR DE MIGRAÇÕES FALHOU — o preparo parou aqui."; exit 1; fi
    base salvar cenario-prod
    ;;
  preparar-500)
    # O LOGIN NOVO (issue #120, 03/12/2026): a partir da base "cenario-189", aplica a 300, a 301 e a 302 (as da produção de 01/12) e a 500 a 504
    # duas vezes (a senha própria, o aparelho lembrado, a marca da chave, o aviso da provisória na Geral e o aviso do acesso da Geral com as delegações da
    # Geral canceladas; prova a idempotência); salva "cenario-500" (e2e-500 monta o próprio cenário).
    cd "$AQUI"
    base restaurar cenario-189
    migrar 300 1
    migrar 301 1
    migrar 302 1
    migrar 500 2
    migrar 501 2
    migrar 502 2
    migrar 503 2
    migrar 504 2
    base salvar cenario-500
    ;;
  preparar-509)
    # A SENHA SEMPRE BASTA (issue #320, 29/12/2026): a "cenario-prod" passada pelo executor deste ramo (todas as migrações), com a 509 mais duas vezes (o número
    # do aparelho na sessão e a regra do aviso; prova a idempotência); salva "cenario-509" (e2e-500b).
    cd "$AQUI"
    base restaurar cenario-prod
    saida="$(cd "$API" && SQL_CONNECTION_STRING=x node -r "$AQUI/shim-mssql.js" scripts/executar-migracoes.js 2>&1)"
    if ! echo "$saida" | grep -qE "^✅ .*executada\(s\) com sucesso"; then echo "$saida" | tail -5; echo "O EXECUTOR DE MIGRAÇÕES FALHOU — o preparo parou aqui."; exit 1; fi
    migrar 509 2
    base salvar cenario-509
    ;;
  preparar-400)
    # FASE 10, a Estrutura (módulo 3, 02/12/2026): a partir da base "cenario-500" (o login novo vai à produção antes da Estrutura: rode preparar-500 antes),
    # aplica a 400 duas vezes (os cargos, os mandatos e a ficha; prova a idempotência); salva "cenario-400" (e2e-400). Depois, a 401 duas vezes (o motivo
    # VENCIDO); salva "cenario-401". Desde a F4, pôr no cargo cria o termo de posse: o e2e-401 (pôr no cargo e o painel) roda na "cenario-402" (preparar-402).
    # Desde 11/12/2026 (a main de 11/12 mesclada): antes da 400, as da produção que vieram depois do login (a 190, a 200 a 212 do Financeiro, a 303 dos
    # papéis de 09/12 e a 506 do "só ver" do cadastro), uma vez cada, como no banco de produção em que a Estrutura vai entrar.
    cd "$AQUI"
    base restaurar cenario-500
    for m in 190 200 201 202 203 204 205 206 207 208 209 210 211 212 303 506; do migrar $m; done
    migrar 400 2
    base salvar cenario-400
    migrar 401 2
    base salvar cenario-401
    ;;
  preparar-402)
    # FASE 10, a Estrutura, F4 (03/12/2026): a partir da "cenario-401", a 402 duas vezes (o termo de posse: os modelos, o modelo de cada cargo, o termo de
    # cada mandato; prova a idempotência); salva "cenario-402" (e2e-402, o termo de posse; o aceite com a senha própria do login novo).
    cd "$AQUI"
    base restaurar cenario-401
    migrar 402 2
    base salvar cenario-402
    ;;
  preparar-410)
    # FASE 10, a Estrutura, F8 (04/12/2026, ramo v10-estrutura-f8): a partir da "cenario-402", a 410 duas vezes (a agenda: as versões com o rascunho, os
    # cultos, os domingos, as ceias gerais, os pedidos e os acrescentados; prova a idempotência); salva "cenario-410" (e2e-410, a agenda).
    cd "$AQUI"
    base restaurar cenario-402
    migrar 410 2
    base salvar cenario-410
    ;;
  preparar-411)
    # FASE 10, a Estrutura, F9 (04/12/2026, ramo v10-estrutura-f8): a partir da "cenario-410", a 411 duas vezes (o mapa: o ponto de cada membro e os
    # pedidos de bairro novo; prova a idempotência); salva "cenario-411" (e2e-411, o mapa e os bairros).
    cd "$AQUI"
    base restaurar cenario-410
    migrar 411 2
    base salvar cenario-411
    ;;
  preparar-412)
    # FASE 10, a Estrutura, F10 (08/12/2026, ramo v10-estrutura-f8): a partir da "cenario-411", a 412 duas vezes (as áreas e os números: o número da área,
    # a área de cada época em VinculoCongregacaoArea, o número de cada época, as mudanças marcadas, o motivo FECHAMENTO; prova a idempotência) e a 430 da F5
    # depois (a ordem da produção: os números das migrações); e as do login novo (300 a 302 e 500 a 505, idempotentes: a congregação nova se cadastra com
    # a senha de quem cadastra, e a cenario-411 não as tinha); salva "cenario-412" (e2e-412-estrutura-igrejas: as áreas, os números e a congregação nova;
    # e2e-412-estrutura-areas: a área nova e trocar o pastor, com o índice do mandato aberto que passa a contar o início).
    cd "$AQUI"
    # DEPOIS DA JUNÇÃO DOS DOIS RAMOS (09/12/2026): a cenario-402 já tem o login novo (300 a 302 e 500 a 504; a 505 saiu com a decisão final da senha) e a
    # 430 vem depois da 414, na ordem dos números (preparar-430): aqui, só a 412.
    base restaurar cenario-411
    migrar 412 2
    base salvar cenario-412
    ;;
  preparar-413)
    # FASE 10, a Estrutura, r37-endereco (08/12/2026, ramo v10-estrutura-f8): a partir da "cenario-412", a 413 duas vezes (o bairro da lista na congregação,
    # a casa de antes e o fim marcado do ponto de culto, o índice da trilha da congregação; prova a idempotência); salva "cenario-413"
    # (e2e-413-estrutura-endereco: o endereço, o link do mapa só pela Geral, mudar e encerrar o ponto de culto; e2e-412-estrutura-mudancas: mudar de
    # área, fechar e juntar; e2e-412-estrutura-guardados: os termos guardados; e2e-412-estrutura-igrejas, porque o ponto de culto lê as colunas da 413).
    # A 430 da F5 já está na cenario-412.
    cd "$AQUI"
    base restaurar cenario-412
    migrar 413 2
    base salvar cenario-413
    ;;
  preparar-414)
    # FASE 10, a Estrutura, r36-agenda com a regra das ceias gerais (08/12/2026, ramo v10-estrutura-f8): a partir da "cenario-413", a 414 duas vezes (a
    # regra, de que regra e de que mês é cada data, a movida e a trocada; o CHECK do sábado sai; prova a idempotência); salva "cenario-414"
    # (e2e-414-estrutura-ceias: a regra; e2e-410-estrutura-agenda, porque a lista das ceias lê as colunas da 414; e2e-412-estrutura-mudancas e
    # e2e-413-estrutura-endereco, porque a rotina das 7h também estende as ceias gerais).
    cd "$AQUI"
    base restaurar cenario-413
    migrar 414 2
    base salvar cenario-414
    ;;
  preparar-430)
    # FASE 10, a Estrutura, F5 (04/12/2026): a 430 duas vezes (os perfis dos cargos, com as marcas da r36; prova a idempotência); salva "cenario-430"
    # (e2e-430, o acesso pelo cargo; e2e-431, os perfis de acesso da F6). DESDE A JUNÇÃO DOS DOIS RAMOS (09/12/2026), a partir da "cenario-414" (a ordem
    # dos números, como na produção: 402, 410 a 414, 430 a 434): a cadeia inteira é preparar-500, -400, -402, -410, -411, -412, -413, -414, -430, -431,
    # -432, -433 e -434, e a "cenario-434" tem tudo (os roteiros dos dois ramos rodam nela).
    cd "$AQUI"
    base restaurar cenario-414
    migrar 430 2
    base salvar cenario-430
    ;;
  preparar-431)
    # FASE 10, a Estrutura, F6b (08/12/2026): a partir da "cenario-430", a 431 duas vezes (a regra do aviso "Lembrar" do termo de posse; prova a
    # idempotência); salva "cenario-431". Desde a F6c, os roteiros da F5 e da F6 rodam na "cenario-432" (preparar-432).
    cd "$AQUI"
    base restaurar cenario-430
    migrar 431 2
    base salvar cenario-431
    ;;
  preparar-432)
    # FASE 10, a Estrutura, F6c (08/12/2026): a partir da "cenario-431", a 432 duas vezes (o acesso sem cargo: o perfil e o motivo no mandato, os cargos
    # fora da lista, os índices refeitos e os motivos TIRADO e SUBIU; prova a idempotência); salva "cenario-432". O acesso pelo cargo lê a coluna nova:
    # e2e-430 (o acesso pelo cargo), e2e-431 (os perfis), e2e-432 (os acessos dos cargos), e2e-433 (o acesso sem cargo) e e2e-434 (vários cargos) rodam nela.
    cd "$AQUI"
    base restaurar cenario-431
    migrar 432 2
    base salvar cenario-432
    ;;
  preparar-433)
    # FASE 10, a Estrutura, F6e (09/12/2026): a partir da "cenario-432", a 433 duas vezes (o cargo vago: o mandato de onde o 2º subiu e o motivo
    # CARTA_MUDANCA; prova a idempotência); salva "cenario-433". O acesso pelo cargo lê a coluna nova: desde a F6e, os roteiros da F5 e da F6 (e2e-430 a
    # e2e-435) rodam nela.
    cd "$AQUI"
    base restaurar cenario-432
    migrar 433 2
    base salvar cenario-433
    ;;
  preparar-434)
    # FASE 10, a Estrutura, F4 com a r37 (09/12/2026): a partir da "cenario-433", a 434 duas vezes (o "+ Modelo novo" do termo: quando e quem criou o
    # modelo e o nome que não se repete; prova a idempotência); salva "cenario-434". O e2e-436 (o modelo novo) roda nela.
    cd "$AQUI"
    base restaurar cenario-433
    migrar 434 2
    base salvar cenario-434
    ;;
  preparar-435)
    # FASE 10, a Estrutura, a virada da Geral (r33-posse "virada", 09/12/2026): a partir da "cenario-434", a 435 duas vezes (a marca de quem não continua
    # no ano que vem, EstruturaMandatos.NaoContinua; prova a idempotência); salva "cenario-435". O e2e-437 (a virada) roda nela.
    cd "$AQUI"
    base restaurar cenario-434
    migrar 435 2
    base salvar cenario-435
    ;;
  roteiro)
    shift
    cd "$AQUI"
    base restaurar "${BASE:-cenario}"
    # as bases guardadas são de antes da 230 (#224): a entrada, a crise e a comunicação leem MedidasCautelares.RepostaEm em qualquer base
    migrar 230
    migrar 519   # e de antes da 519 (#356): criar a senha cancela o acesso por e-mail (AcessosPorEmail)
    migrar 514   # e de antes da 514 (#341): toda sessão confere SessoesRevogadas
    node -r ./shim-mssql.js colunas-512.js || exit 1   # e de antes da 512 (#333): as listas leem Congregacoes.ExcluidaEm
    node -r ./shim-mssql.js colunas-515.js || exit 1   # e de antes da 515 (#338): a fila de cadastros lê PreCadastros.ConferirAtencao
    # e as que têm o Financeiro são de antes da 238 (#316): a API dos blocos lê FinLivroBlocos.JaEstava
    case "${BASE:-cenario}" in cenario-200*|cenario-242|cenario-prod*) migrar 238;; esac
    # o código de saída é o do roteiro (o `tail` não engole a falha: o portão de 03/12/2026, M7); qualquer roteiro com falha → sai com 1
    falhou=0
    for s in "$@"; do echo "################ $s"; node -r ./shim-mssql.js "$s" 2>&1 | tail -${LINHAS:-60}; [ "${PIPESTATUS[0]}" -eq 0 ] || falhou=1; done
    exit $falhou
    ;;
  *) echo "uso: bash rodar.sh preparar | roteiro <script.js>..."; exit 2 ;;
esac
