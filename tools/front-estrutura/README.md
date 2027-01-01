# front-estrutura — a prova das telas da Estrutura nova (Svelte) no celular

As provas abrem a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela (sempre com `--disable-gpu`), com a CSP
final, no celular de 360, 390 e 412 px e no notebook (1280 px). As rotas da Estrutura respondem com dados de mentira nos formatos
reais (a partir de `front/src/estrutura/tipos.ts`, `agenda.ts`, `igrejas.ts`, `guardados.ts` e `mapa.ts`) e cada pedido fica gravado;
o resto da casca usa a API simulada do equipamento da CSP (`tools/csp-e2e`). Não usa o LocalDB.

- `equipamento.js`: o que as duas provas usam (abrir a página num nível e numa largura, o menu da gaveta, achar e clicar pelo texto,
  as fotos, o medidor de corte e o laço das larguras).
- `prova-celular.js` e `dados-celular.js`: a 1ª passada (PR #177).
- `prova-telas.js` e `dados-telas.js`: a 2ª passada (os dados de mentira das telas que a 1ª não abria; o resto vem de
  `dados-celular.js`).
- `prova-tabelas-celular.js`: as tabelas das telas antigas no celular (#305). Lê do código todas as `.tabela-frequencia`, desenha cada
  uma e confere que ela rola de lado, que a última coluna aparece e que a página não rola; nas cadeiras dos Órgãos e nas 6 tabelas
  do Território (as telas de verdade), com o toque do dedo. A 1280 px, `SALVAR=<arquivo>` grava as medidas de uma versão e `COMPARAR=<arquivo>` confere as da outra.
- `prova-alcance-telas.js` e `alcance.js`: o alcance das tabelas em **todas** as telas (#305), no CI a cada mudança (trabalho `tabelas` de
  `.github/workflows/sistema-testes-tela.yml`). A 360 px, como Geral e com a API simulada, abre cada tela da casca e cada item dos menus novos e
  aperta cada botão uma vez; depois de cada passo, mede todas as tabelas. Reprova a coluna ou o botão que o dedo não alcança e a tela que anda para
  o lado. Não há lista de telas: tela ou tabela nova entra sozinha. `TELAS=reunioes,orgaos` roda só essas; `APP=<outra pasta app>`, outra versão.
  Não vê o que só aparece com dados reais nem as telas novas além do primeiro passo: essas são das provas de cada módulo.

## O que prova (issue #163, a regra dele de 11/12/2026: toda função do notebook chega ao celular)

**A 1ª passada (`prova-celular.js`):**

- **O cartão no Início** (`SO=menu`, #264): o pastor de área, com o acesso do cargo, vê o cartão "Estrutura" e ele abre o painel; quem
  só cadastra pessoas não vê o cartão.
- **Ficha da congregação:** a parte "Histórico" (a mesma do notebook); o "Vendo:" da área e da Geral (escolher outra
  congregação pede a ficha dela ao servidor); o "Ver no site" (a congregação e a área sempre; a Geral, na aba do endereço,
  como no notebook).
- **Endereço e site:** "Quem mudou o endereço" para a Geral (e a congregação continua sem ele); o CEP e o telefone
  inteiros nos campos (a 360 px, cada um na sua linha; a 390 e a 412, lado a lado, como o desenho).
- **As partes da ficha:** as 5 pílulas inteiras, sem cortar nem sobrepor (a 5ª desce para a 2ª linha).
- **Painel:** todos os números do notebook (4 do local, 4 da área, 5 da Geral), inteiros nas caixas; o "o que fazer" do
  cargo vago chega ao "O 2º passa a 1º" do mesmo mandato do "Passar a 1ª ›" do notebook.
- **Agenda padrão:** todas as mudanças do rascunho (o "e mais N" abre as outras) e quem só vê depois de "Mandar".
- **Mapa** de quem só tem a Estrutura: sem os membros, com a contagem.
- **Notebook:** o que já existia continua; o título "As pessoas" da ficha fica numa linha, inteiro.

**A 2ª passada (`prova-telas.js`, grupos do `SO=`):**

- `reabrir`: o "Reabrir" do cartão Fechadas e o formulário (#277): o que vem preenchido, o ponto de culto, a data e o pedido que sai.
- `cultos`: o "Vendo:" dos cultos da área e da Geral; "Ver todas as N" da área; "Como aparece no site" e o motivo do pedido
  recusado; o site nos domingos da congregação.
- `termos`: os 4 números e as pílulas dos termos; os números, as pílulas da situação, "Ver todos" e "Marcar todos" do assinar
  (o Presidente); os números e a situação dos guardados da Geral; o 3º número e a "Diretoria da área" dos guardados da área; o
  "Ver como fica no PDF" do modelo novo.
- `acessos`: os números, "Lembrar", "Escolher", o "+1 na área" e "Diretoria e cargos" dos acessos; os dois níveis da área; "Quem
  tem este cargo" e as funções inteiras dos perfis; as despesas no perfil (#137: ligar, "Cadastra e acompanha" ou "Só vê", salvar; nunca no
  cargo da Geral; também a 1280 px, no grupo `notebook`); a lista de hoje e o "Tirar" do acesso sem cargo.
- `outras`: o "Sem área"; o 4º número e a causa dos cargos vagos; a legenda, os atalhos, a camada "Pontos de culto" e os 5
  bairros do mapa; os cultos acrescentados nos pedidos da agenda.
- `endereco` (#222): a congregação e a área pedem a mudança do endereço (o porquê, a prévia com o de hoje, a última recusa, nunca a gravação
  direta); a Geral abre o pedido pela ficha, vê o de hoje e o sugerido, aceita ou recusa com o motivo; se a ficha
  mudou depois do pedido, o primeiro "Aceitar" não vale. No notebook, também o atalho "Pedir mudança ›" do resumo da ficha.
- `geralPoe` (#216, também a 1280 px): a Geral põe qualquer cargo: dos cargos vagos ao "Preencher o cargo" e ao "O 2º passa a 1º", e o
  "Preencher" da ficha da área; a área, no caso negativo, sem o "Pôr ›" do que não é dela.
- `fimDoAno` (#251, também a 1280 px): o "Começa em" e o aviso de quando o cargo acaba, com o "hoje" do servidor em 19/12, 20/12, 31/12 e 01/01, na
  congregação, na área e na Geral.
- `anoSeguinte` (#255 e #256, também a 1280 px): o cargo posto para 01/01 com quem começa e quando, nas fichas, nos acessos, nos cargos vagos e no
  painel, e o "Começa em" de hoje (na Geral, #325, o dia de quem já foi posto, com o botão desligado, e o "Pôr o nome de 2027"); e os termos dos dois anos nas três listas, com o ano em cada linha (com um ano só, a tela de sempre).
- `cargosDaGeral` (#242, também a 1280 px): os 16 cargos da Geral vagos, o "Preencher o cargo" com "Começa em 01/01", o pedido que sai, a recusa de quem não
  tem as Permissões da Geral e os perfis só para ler, com o papel de onde vem o acesso.
- `completar` (#325, também a 1366 px): a busca de pôr no cargo com quem falta completar a ficha, os campos no mesmo quadro, o botão que completa e põe no
  cargo, a posse recusada com a ficha já completa, a quem pedir e os 90 dias.
- `confirmar` (#242, também a 1280 px): o cargo da Geral que já existia, no painel: o "Confirmar" em dois toques (o 1º só pergunta), o pedido que sai uma vez
  só, quem não dá os acessos (só o aviso, sem o botão) e o "espera a confirmação" em Perfis de acesso.
- `tirar` (#271, também a 1280 px): o "Tirar ›" da diretoria (quem está e quem vai começar), de "Quem tem este cargo" e do aviso do painel; o motivo, a
  pergunta, o pedido que sai uma vez só, a recusa do servidor com o motivo guardado na tela, e quem não pode não vê o botão.
- `resto`: os meus termos de posse (a tela da Minha vida, montada pelo mesmo `montarMeuAcesso` da casca); "A área" da ficha da
  área; "O que vai acontecer" da área nova; o painel dos três níveis sem corte; a prévia dos próximos meses dos domingos.
- `inventario` (o que o portão do PR #190 achou a mais): a virada do ano (o 4º número e "O que vai acontecer"); o painel de
  dezembro (quem vence em 31/12; todas as áreas da Geral); quem pôs no cargo nos termos; as pessoas e o "até" da ficha; as fichas
  escritas à mão do mapa; "O que vai acontecer" e a data da agenda mandada; "Ver no mapa" da ficha da área; o "Hoje" e o "Pelo cargo
  de" de quem já tem cargo; os pontos da congregação no ponto novo; "O que muda para" de quem chegou; "O que acontece agora" do
  modelo salvo.
- `antigas` (#196, também a 1280 px): Órgãos e Catálogos da Geral, só com o que não tem tela nova (os órgãos, as cadeiras, os 7 catálogos e o nome da
  congregação e da área, com o que o pedido leva); o menu novo continua montado, sem item marcado, e leva de volta; sair do módulo desmonta tudo.
- `longos`: as mesmas telas com nomes do tamanho real (`responderLongos` em `dados-telas.js`), só a 360 px: nada cortado.
- `negativos`: quem não pode não vê (sem `podePreencher`, sem "Escolher"; sem ver o cadastro, sem os atalhos e a legenda do
  membro; o menu de cada nível; o termo que espera a pessoa; a área sem as pílulas da causa), só a 360 px. Cada caso tem o positivo
  noutra cena.
- `notebook`: os cultos de antes e as peças que viraram trechos comuns ao celular e ao notebook (as pílulas, os números, os
  acessos sem cargo de hoje, os dois níveis e o "Sem área") continuam no lugar e funcionando.

Em cada página: nenhum erro de script, nenhuma rolagem para o lado e, no celular da 2ª passada, nada cortado (o medidor de
corte: o que sai da borda e as reticências), também no meio das cenas que trocam de tela.

## Como rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:

```powershell
$env:PUPPETEER_CORE = "<a pasta do puppeteer-core>"   # sem ela, tools/csp-e2e/node_modules
node tools/front-estrutura/prova-celular.js            # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos (360, 412 e 1280 px)
node tools/front-estrutura/prova-telas.js              # SO=termos,notebook roda só esses grupos
                                                       # APP=<outra pasta app> prova outra versão (git archive <commit> app)
```

Resultado de referência (17/12/2026, ramo `celular-estrutura-163`): `prova-celular` **293/293**; `prova-telas` **1004/1004** (com os grupos `inventario`, `longos` e `negativos`).
No build da `main` de antes (pelo `APP=`), `prova-telas` **650/986** (336 falhas); a `prova-celular` passa igual (a 1ª passada já estava lá).

Em 22/12/2026 (#204 e #196, ramo `estrutura-restos-196`): `prova-celular` **320/320** e `prova-telas` **1134/1134**; o grupo `antigas` no build da `main` de antes, 26/63.
