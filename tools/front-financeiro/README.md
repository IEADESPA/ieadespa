# front-financeiro — a prova das telas do Financeiro novo (Svelte)

O `navegador.js` abre a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela, com a CSP final, como a
Tesouraria Geral, a área e a congregação, no notebook (1280 px) e no celular (390 px). As rotas
`/api/financeiro/blocos/*` respondem com dados de mentira nos formatos reais (`api/shared/finBlocosDb.js`) e cada pedido
fica gravado: o roteiro confere o que a tela mostra **e** o que ela manda ao servidor. O resto da casca usa a API simulada
do equipamento da CSP (`tools/csp-e2e`: `servidor.js`, `instrumento.js`, `modelo-respostas.json`).

Em cada página: nenhum erro de script, nenhuma violação de CSP, nenhuma rolagem para o lado e nenhum texto do servidor
virando código (há texto de ataque nos nomes e nas observações).

## O que prova (incremento 2, 23/11/2026)

- **Folhas do bloco** (r17-blocos-folhas, opção 1): as 50 folhas com o destino de cada uma; clicar numa folha livre leva
  o número ao formulário ("70.090 · 40ª"); sem "o que aconteceu" ou sem a observação nada é mandado; o registro manda
  `{folha, oQueAconteceu, observacao}` e lê de novo o mesmo bloco; a recusa do servidor aparece e a escolha continua; o
  seletor do bloco (Geral e área; a congregação não tem); o bloco devolvido não aceita exceção; a extraviada se distingue;
  no celular as 30 primeiras com destino viram uma linha.
- **Livro de entrada e saída** (r17-blocos-livro, opção 1): as linhas do livro como o desenho escreve, as páginas de 5
  (3 no celular); "Registrar entrada" com o rastreio que vem sozinho pela folha digitada (só os algarismos), quem recebe é
  quem está entrando, quem devolveu (do cadastro, quem levou sem cadastro ou outra pessoa escrita); a devolução vai pela
  **primeira** folha do bloco, não pela digitada; o bloco ainda na Geral e o já devolvido não se registram; "Registrar
  saída" ainda sem formulário aprovado; a área e a congregação veem o aviso e os blocos agora, sem formulário.

## Os departamentos e as secretarias (issue #86, 03/12/2026)

- **`SO=departamentos`** (`prova-departamentos.js`, dados em `dados-departamentos.js`): o painel do mês dos 8 centros
  gerais (r21-tesouro, opção 1), o livro de cada centro (o extrato do r27), o cartão de lançar a entrada e a saída (o do
  r21-caixa, passo 3, com a foto obrigatória na saída) e o cartão do motivo para estornar. A Tesouraria Geral lança; o
  Conselho Fiscal só vê; a área e a congregação não têm o item no menu e, abrindo de fora, veem a recusa do servidor.
- **`SO=saldos`** (`prova-saldos.js`, dados em `dados-saldos.js`): também o dinheiro deles na conta geral (o r26 da
  Tesouraria Geral, `departamentos:` em reais nos dados): o 1º número soma o livro deles, à parte ("é dos departamentos e
  secretarias: a Geral não pode gastar"); negativo, "os departamentos e secretarias devem R$ x à conta geral".

## O dinheiro que fica com a congregação (issue #354, 31/12/2026)

- **`SO=fica`** (`prova-fica.js` e `dados-fica.js`): a espécie a entregar, quanto ficou com a congregação em cada repasse e a nota
  antes de pagar a despesa comum, no notebook e a 360 px.

## O saldo anterior como entrada comum (issue #339, 31/12/2026)

- **`SO=anterior`** (`prova-saldo-anterior.js`, com os dados dos departamentos, do tesouro, dos saldos no caso "r339" e do
  contador): a mesma entrada no departamento, no tesouro e no caixa da congregação, no notebook e no celular; o aviso do
  segundo, o estorno com o motivo e quem só vê. Com `FOTOS=<pasta>`, as fotos.

## O Painel de Finanças (issue #323, 30/12/2026)

- **`SO=painel`** (`prova-painel.js`, dados em `dados-painel.js`): a primeira tela do módulo em cada nível, a 1366, 800 e
  390 px, no meio do mês e no primeiro dia (tudo zerado); os atalhos, o caminho de volta, a tarefa que abre a congregação
  certa, uma leitura que falha sem derrubar as outras e quem só tem as despesas, que não tem o Painel. Com
  `FOTOS=<pasta>`, as fotos.
- As outras provas não começam nele: o `abrir()` leva à tela em que o módulo abria antes (os blocos ou, no Conselho
  Fiscal, o resumo da tesouraria) e tira da lista os pedidos do Painel. Para ficar no Painel, `opcoes.painel`.

## Os totais da área (issue #330, 31/12/2026)

- **`SO=totais`** (`prova-totais-area.js`, dados em `dados-totais-area.js`, o perfil `areaTotais`): o pastor de área abre
  Finanças direto nos totais, no notebook e no celular (360, 390 e 412 px): a ordem, o Entrou, o Saiu, o total, a troca do
  mês, a falha e a lista vazia; o menu só com esse item, nenhum botão de gravar e nenhuma outra leitura do Financeiro (a API
  de mentira responde 403 ao resto, como o servidor). Os outros perfis não têm o item. Resultado de referência: **118/118**.

## Quem só vê o Financeiro (issue #142, 09/12/2026)

- **`SO=sover`** (`prova-so-ver.js`, o perfil `soVer`: a Geral com `financeiro_ver` e sem `financeiro`, o Secretário Geral):
  cada tela em que a Tesouraria Geral grava, aberta pela Geral (o botão de gravar aparece) e por quem só vê (nenhum botão
  de lançar, fechar ou pagar, nenhum pedido que grava, nenhum erro de script). A API simulada é a da Geral, como no
  servidor de verdade, que só recusa a gravação.

## O bloco entregue pela metade (issue #316, 30/12/2026)

- **`SO=pelametade`** (`prova-pela-metade.js`, dados em `dados-pela-metade.js`): no "Registrar saída", o primeiro recibo em
  branco no meio do bloco. O aviso na hora, o bloco sem lote, o que vai ao servidor, a linha do livro e o "Desfazer" com o
  motivo, no notebook e no celular (360, 390 e 412 px); e o bloco na lista e nas folhas.

## Quem é da área e também é o tesoureiro da congregação (issue #265, 23/12/2026)

- **`SO=doiscargos`** (`prova-dois-cargos.js`, o perfil `area` com `tesoureiroDe: 2`, Vila Nova): lança, liga o Pix e manda o
  repasse por Vila Nova; em Cidade Jardim, da mesma área, só acompanha. No notebook e no celular.

## Rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre no notebook do responsável). O `puppeteer-core` vem de
`tools/csp-e2e/node_modules` (`npm ci` lá) ou da pasta indicada em `PUPPETEER_CORE`:

```powershell
cd front; npm run build; cd ..
$env:PUPPETEER_CORE = "<pasta>\tools\csp-e2e\node_modules\puppeteer-core"   # se o worktree não tiver o npm ci do csp-e2e
node tools/front-financeiro/navegador.js            # tudo; SO=folhas, SO=departamentos etc. roda uma parte; LISTA=1 mostra cada caso
```

O navegador abre sempre com `--disable-gpu` e um perfil próprio em pasta temporária. Resultado de referência (23/11/2026):
o build de antes do incremento 2 dá 49/134 (as duas abas eram "em construção"); o de agora, todos os casos.

## A ordem das congregações (issue #332, 30/12/2026)

- **`SO=ordem`** (`prova-ordem.js`): a lista chega embaralhada e o "Trocar" mostra 1, 2, 3 ... 11 e a sem número no fim, com a marca de atenção no
  lugar de cada uma, o "e mais" dizendo quantas das escondidas precisam de atenção e a Área 2 antes da Área 10, na Geral e na área, no notebook e no
  celular. Referência: **34/34**; no build de antes, 26/34.

## O fundo escurecido da busca do alto e dos avisos (issue #379, 01/01/2027)

- **`SO=fundo`** (`prova-fundo.js`): todo clique é de verdade (o mouse a 1280, o toque a 768 e a 360), porque o clique por código não vê outra
  camada por cima do botão. O resultado da busca, o Enter, o X, o aviso, a tarefa e o filtro do sino; tocar fora fecha; e os outros painéis: o menu do
  celular, a ajuda, a janela e o trocar de congregação. Referência: **72/72**; na versão de antes, 51/72.
