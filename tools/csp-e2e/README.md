# csp-e2e — verificação diferencial em navegador de verdade

Prova que a versão NOVA do front (eventos por delegação em `eventos.js` + CSP estrita) se comporta igual à ORIGINAL.
Usa o Edge já instalado (headless, via puppeteer-core), sem internet e sem banco: a API é simulada.

## Como rodar

```sh
cd <scratchpad>/csp-e2e
# a original (HEAD) já está extraída em original/app; para refazer, sem mexer no repositório:
#   git -C "c:/sistemas vs code/ieadespa" archive HEAD app | tar -x -C original

# comparar ORIGINAL × NOVA (a nova roda com a CSP estrita); reaproveita o plano e a 1ª rodada da original:
node rodar.js --original original/app --nova "c:/sistemas vs code/ieadespa/app"
# o mesmo, só uma ação por manipulador distinto (cerca de 1/3 do tempo):
node rodar.js --original original/app --nova "c:/sistemas vs code/ieadespa/app" --rapido
# rodada dupla da original contra ela mesma (prova de estabilidade):
node rodar.js --original original/app --estabilidade
```

Modo remoto (front publicado, com os cabeçalhos reais; só `/api/*` é simulado, interceptado dentro do navegador — nada chega à API de verdade):

```sh
node rodar.js --original original/app --remoto https://white-grass-048208e0f-21.eastus2.6.azurestaticapps.net --rapido --workers 6
node so-sondagem.js https://app.ieadespa.org.br   # só cabeçalhos, service worker e CSP ao carregar
```

Opções: `--workers 12` `--navegadores 3` `--perfis anonimo,geral,membro` `--redescobrir` (refaz o plano) `--celular` (janela 360×740, vD.6: a rolagem lateral de cada tela entra na comparação; plano próprio)
`--so geral:12,geral:40 [--v]` (repete só essas ações e mostra o detalhe) `--sem-especiais` `--saida <pasta>` `--porta 47811`
`--nova-sem-csp` (só para o autoteste com a cópia estragada: `node criar-mutante.js` e `--nova mutante/app --nova-sem-csp`).
Só as peças especiais: `node so-especiais.js --original original/app --nova <pasta>`.
Cobertura dos atributos `on*` da original: `node cobertura.js planos/<plano>.json -v`.

Saída: `resultados/relatorio.txt` (resumo + cada divergência com a identidade do controle e o caminho até ele),
`resultados/nova-transcritos.json` e `resultados/base-transcritos.json` (tudo o que cada ação mostrou nas duas versões, sem os cortes "(+12 só na B)"
do relatório: é com eles que se explica uma diferença até o fim). Código de saída 0 = tudo igual, zero violação de CSP e peças especiais conferidas.

## A linha de base do CI (`base/commit.txt`) e como trocá-la

O fluxo "Sistema - testes de tela (vD.1)" (`.github/workflows/sistema-testes-tela.yml`) extrai o `app/` do commit
escrito em `base/commit.txt` (a ORIGINAL) e compara com o `app/` do commit que está sendo testado (a NOVA). Por isso a
base de cada ramo tem de ser a versão de tela **aprovada** daquele ramo:

- **Na `main`, a base é a versão que está na produção:** o último commit da `main` que mexeu em `app/`. Desde 01/01/2027
  é `2770bf21` (a mesclagem do PR #365), com as diferenças desde a `17563c4b` explicadas uma a uma no PR da #305. Assim o teste
  fica verde na `main` e só falha quando uma tela muda de verdade. Antes foram `a555037b` (16/12, PR #171), `0707967`
  (um estado antigo do ramo do Membros: o teste falhava em todo commit desde 25/11, issue #115) e `0e6a8ec` (a mesclagem do
  PR #112, de 01/12, preparada em 09/12 num ramo que não chegou à `main` antes de as telas mudarem de novo).
- **No `homolog`, a base é a do próprio `homolog`** (commit direto nele, nunca levado à `main`).

**Quando trocar:** toda vez que uma mudança de tela **intencional** for para a `main` (ou para o `homolog`). Uma
divergência que ninguém pediu é defeito: corrija a tela, não a base.

**Como trocar (no ramo da mudança, no mesmo pull request que leva a tela):**

1. Rode o teste no ramo e espere o fim (a 1ª rodada de uma base nova refaz a descoberta: cerca de 1h30 no trabalho
   `telas`):

   ```sh
   gh workflow run "Sistema - testes de tela (vD.1)" --ref <ramo>
   gh run list --workflow "Sistema - testes de tela (vD.1)" --branch <ramo> -L 1
   ```

2. Leia as divergências no relatório (artefato `testes-de-tela-<n>`, arquivo `relatorio.txt`). Só troque a base se
   **todas** forem as esperadas da mudança, com **0 violação de CSP** e **nenhum erro de script "só na B"**.
3. Aponte a base para o último commit do ramo que mexeu em `app/` e confira que o `app/` dele é o mesmo do ramo:

   ```sh
   git log -1 --format=%H -- app > tools/csp-e2e/base/commit.txt
   test "$(git rev-parse "$(cat tools/csp-e2e/base/commit.txt):app")" = "$(git rev-parse HEAD:app)" && echo "base certa"
   ```

4. Commit estreito (`git add tools/csp-e2e/base/commit.txt`), com a mensagem no padrão
   `test(tela): base do teste de tela em <commit> — as divergências da execução <n> são as esperadas: <quais>; 0
   violação de CSP e nenhum erro de script na versão nova`.
5. Rode o teste de novo no ramo: tem de dar **0 ações com divergência** e código de saída 0. Depois da mesclagem, a
   execução da `main` tem de ficar verde.

Se outra mudança de tela entrar na `main` antes da sua, o `app/` da mesclagem deixa de ser o do seu ramo: traga a
`main` para o ramo e refaça os passos 1 a 5.

## Peças

- `servidor.js` — serve a pasta (com a CSP final, se pedido); `/api/*` simulada, registrada por ação (método, rota, corpo normalizado).
  Login: `5` + `senha-simulada-geral` = líder GERAL com todas as permissões; `20` + PIN `1234` = membro. Qualquer outro par é recusado.
- `modelo.js` — lê o script.js ORIGINAL: campos que o front lê (listas, objetos, números) e os textos comparados por tela/rota.
  As leituras do Painel de Finanças usam os dados da prova dele (`tools/front-financeiro/dados-painel.js`).
  As rotas sem resposta própria recebem um registro "universal" com 5 linhas montado com esse modelo (idêntico nas duas versões).
- `instrumento.js` — injetado antes da página: relógio parado em 04/10/2026, sorteio fixo, sem service worker; substitui `window.open`,
  diálogos, downloads, área de transferência, notificação; registra CSP, erros, avisos, mutações; espera a tela acalmar; localiza e aciona controles.
- `cobertor.js` — cada ação abre aba limpa, entra, refaz o caminho até o controle e grava o passo final. A espera também conta, pela rede do
  navegador, a carga de script e de estilo que a página pede sozinha (o `import()` dos módulos Svelte, que o instrumento não vê): espera a que
  está em andamento e, se alguma chegou, espera a tela acalmar de novo (issue #183: antes, o retrato podia sair em "Abrindo Finanças…").
  Por isso a `VERSAO_PLANO` (`rodar.js`) e a chave do cache (`.github/workflows/sistema-testes-tela.yml`) passaram a `v4`: a 1ª rodada
  guardada da base, feita com a espera antiga, podia ter parado nesse "Abrindo …". As duas andam juntas. A `v5` (01/01/2027) é a da resposta
  própria do pedido de revistas da EBD: com o registro "universal", o botão "Calcular pela matrícula" montava um JSON de centenas de MB e a
  página travava até o "Runtime.callFunctionOn timed out", nas duas versões. Mudou uma resposta que a base usa? Suba a versão de novo.
- `atraso-modulo.js` — a prova da #183, só no teste: atrasa a entrega de `svelte/*.js` no servidor local (uma versão ou as duas). Com a espera
  de antes, `--so geral:16,geral:17,geral:18,geral:19` diverge nas 4 ações; com a de agora, as 4 ficam iguais:

  ```sh
  ATRASO_MODULO_MS=400 ATRASO_MODULO_PASTA=../../app node -r ./atraso-modulo.js rodar.js --original base/app-base/app --nova ../../app --perfis geral --so geral:16,geral:17,geral:18,geral:19
  ```

- `rodar.js` — descobre o PLANO na original (em largura: todo controle visível com `on*`/`data-on-*`/`data-stop`/`data-prevent` vira ação;
  até 5 por manipulador), roda o plano nas versões e compara (`comparar.js`). `especiais.js` — planilha .xlsx real, rol, carta, certificado, verificar.html.

Identidade de um controle: tag + rótulo (id, ou aria-label/title, ou texto) + ordem entre iguais; o caminho é a sequência dessas identidades.
Tolerâncias: chamadas de API, avisos e diálogos comparados como conjunto (ordem de pedidos paralelos não conta); porta trocada por ORIGEM;
exceção síncrona no manipulador vale igual vinda do atributo (erro da janela) ou do despachante (console.error "[eventos] erro na ação").
