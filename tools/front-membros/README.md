# front-membros — a prova das telas do Membros novo (Svelte) no navegador

O `prova-fila.js` abre a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela (sempre com
`--disable-gpu`), com a CSP final, como a Secretaria Geral de mentira, no notebook (1280 px) e no celular (390 px). A rota
`/api/pre-cadastros` responde com dados de mentira nos formatos reais (`api/shared/preCadastroDb.js`) e cada pedido fica
gravado; o resto da casca usa a API simulada do equipamento da CSP (`tools/csp-e2e`).

## O que prova (a fila de cadastros depois do 409, issues #156 e #157, 11/12/2026)

- **"Já foi resolvido"** (outra pessoa aceitou ou descartou no meio): o cartão sai da fila, o painel fecha e o recado
  fica à vista no lugar dele, fora do cartão, com o nome da pessoa, até abrir outro (o portão de 11/12/2026, M-4: antes, o
  recado sumia junto com o cartão).
- **"Os dados foram guardados"** (#156, a trava presa): o cartão continua aberto com o recado; o "Completar e aceitar" de
  novo manda a versão **nova** da lista e entra no rol (o aviso da matrícula).
- Nenhum erro de script da fila em diante.

## O `prova-celular.js` (o Membros no celular, issue #163)

Prova cada caminho que o celular ganhou para fazer o que o notebook faz (a regra de 11/12/2026), a 360, 390 e 412 px, nos perfis
Geral, área, local, só-ver e membro, com os dados inventados de `dados-celular.js`: o que a tela mostra e o que ela pede ao servidor.
Desde o portão de 15/12/2026 cada caso termina no **medidor de corte** (`cortes`): o que sai da tela, o botão cujo texto não cabe, a
palavra quebrada no meio (a caixa mais estreita que a palavra) e as reticências no nome da etapa. Também prova o mapa inteiro da
importação e o "Voltar ao passo 1", o alvo de 44 px do "Mostrar" do CPF, a pílula marcada à vista, o que cada perfil não pode tocar
e o cadeado da local de uma congregação só.

Resultado de referência (15/12/2026): **528/528**. No build de antes das correções do portão, 481/528: as 47 falhas são os achados.

**`SO=menu`** (issue #312, 29/12/2026): no notebook, a 1366 e a 1280 px, o menu da esquerda fica como a pessoa deixou pelo ☰ em todas as
telas do Membros, na Minha vida, nos outros módulos e depois de recarregar; e, com ele aberto, nada fica cortado, apertado nem rolando para
o lado. Referência: **192/192**; no build de antes, caem os casos do menu em cada tela.

**`SO=tablet`** (issue #319, 29/12/2026): com o menu aberto, em oito larguras de 641 a 1536 px (`LARGURAS=641,1280` escolhe outras), todas as
telas do Membros e a Minha vida: nada quebra no meio da palavra, corta, passa do cartão nem rola para o lado, a barra do alto cabe e nenhum
botão do notebook some. Até 900 px, prova também a seta ← no lugar do caminho e o foco que volta à lupa depois do Esc. Referência a 800 px
(`LARGURAS=800`): **174/174**; no build de antes, 168/174.

**`SO=digitado`** (issue #319, 30/12/2026): em seis formulários (a ficha, o casamento, Completar, Endereço, a fila e o modelo novo da
carteirinha), a pessoa digita, toca no ☰ e muda a largura: a tela troca de desenho, e o campo continua o mesmo, com o texto e o cursor.
Referência: **36/36**; no build de antes, 12/36. `APP=<outra pasta app>` prova outra versão.

**`SO=excluirFichas`** (issue #341, 30/12/2026): excluir a ficha que não devia ter entrado, uma (da ficha) e várias (da lista), a 1366, 1280, 900,
412, 390 e 360 px. Só a Geral vê os botões, e só até a data do servidor; a escolha guardada ao ir e voltar; o limite; quem não pode sair, com o
porquê; a senha errada; e o que a tela manda. Referência: **192/192**.

**`SO=acessoEmail`** (issue #356, 31/12/2026): o acesso por e-mail a 1366, 1100, 412, 390 e 360 px. Na ficha, enviar, enviar de novo, cadastrar o
e-mail que falta, quem já tem senha e quem não pode receber (sem o campo do e-mail, e sem gravar nada); em Pessoas, o filtro "Acesso", a escolha, quem fica de fora e por quê, e o resultado (saiu, na
fila, não saiu, tentar de novo); na entrada, o botão do e-mail aberto, a senha recusada, a criada e o botão que não vale mais. Referência: **305/305** (290 da #356 e, da #106, o
 filtro que fica ao voltar da ficha e sai depois do envio).

**`SO=voltarLista`** (issue #106, 01/01/2027): abrir uma ficha e voltar deixa a lista de Pessoas como estava (a busca, os filtros, a ordem e a
página), a 1280, 360, 390 e 412 px; quem entra de novo no módulo começa com a lista inteira. Referência: **37/37**; no build de antes, 29/37.

**`SO=listaLimpa`** (issue #106, 01/01/2027): a busca guardada vale só ao voltar da ficha. Pelos três avisos do Painel, pelo menu (ou pela pílula), por
uma ficha que não veio da lista, depois das Saídas (#78) e com outra pessoa no mesmo aparelho, a lista começa limpa; o envio do acesso cancelado
volta à página 1. A 1280, 360, 390 e 412 px. Referência: **137/137**; no código de antes, caem os avisos, o menu e o envio cancelado.

**`SO=cadastroErros`** (issue #106, 01/01/2027): no Cadastrar, o nascimento e a entrada no futuro, o CPF inválido, o celular sem o DDD e o e-mail
incompleto são avisados na etapa em que se digitam, a 1280, 360, 390 e 412 px. Referência: **36/36**; no build de antes, 16/36.

**`SO=cadeado`** (issue #106, 01/01/2027): tocar no cadeado da ficha escreve o motivo na linha, a 1280, 360, 390 e 412 px. Referência: **28/28**.

## O `prova-conferir.js` (a página pública do QR da carteirinha, issue #117)

Abre `app/conferir.html` (não precisa do build do front) com a CSP final, a 1280 e a 390 px, no claro e no escuro, em cada situação
que a conferência devolve (respostas inventadas no formato de `situacaoConferencia`). Prova a faixa do alto legível em todas (o título,
a frase e o ícone com contraste de 4,5:1 ou mais contra o fundo) e a de quem saiu do rol como no desenho aprovado (rodada 11, opção 2:
o vermelho `#B91C1C` com o texto e o ✕ brancos), igual à das outras situações menos a cor. Com `ESTILOS=<arquivo>` grava o estilo
calculado; com `COMPARAR=<arquivo>` confere que as outras situações e o aviso de erro de `completar-cadastro.html` (a mesma folha de
estilo) ficaram iguais, propriedade por propriedade.

Resultado de referência (17/12/2026): **144/144** (120 casos e 24 comparações com o estilo de antes). Na `main` de antes da correção,
92/120: as 28 falhas são a faixa de quem saiu (o texto e o ✕ no mesmo vermelho do fundo, contraste 1:1). Uma mudança de propósito
em outra situação (a margem do título) é acusada em 24 comparações.

## O `prova-cartas.js` (as Cartas de Trânsito, issue #241)

Abre a Minha vida na igreja › Cartas de trânsito como o membro de mentira, a 1280, 360, 390 e 412 px (não precisa do build do
front). Prova o caminho, o toque duplo (um pedido só), a lista (tabela no notebook; no celular uma linha por carta, com os botões à
vista e as datas em dd/mm/aaaa), o Baixar PDF, a impressão em cada situação pela regra de verdade (`api/shared/cartaSituacao.js`),
a frase de quem não é mais do rol e a lista da secretaria. Com `EDGE=<caminho>` roda em outro Chromium.

Resultado de referência (22/12/2026): **72/72**.

## As telas da saída do rol (issue #78)

O `prova-carta-qr.js` prova o pedido da carta pelo membro e a página pública do QR; o `prova-saidas.js`, as Saídas em cada nível, o
pedido por alguém, o falecimento, os cargos vagos, o que fica guardado e a volta; o `prova-abandono.js`, o abandono do pedido ao
aviso do membro. Os três abrem a 1280, 360, 390 e 412 px (`LARGURAS=1280,360` roda só essas) e precisam do build do front.

Resultado de referência (23/12/2026): **246/246**, **1039/1039** e **567/567**.

## Como rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:

```powershell
$env:PUPPETEER_CORE = "<a pasta do puppeteer-core>"   # sem ela, tools/csp-e2e/node_modules
node tools/front-membros/prova-fila.js                 # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda a foto do recado
node tools/front-membros/prova-celular.js              # SO=pessoas,ficha roda só essas; FOTOS=<pasta> guarda as fotos
node tools/front-membros/prova-cartas.js               # FOTOS=<pasta> guarda as fotos
node tools/front-membros/prova-saidas.js               # LARGURAS=1280,360; FOTOS=<pasta> (igual no prova-abandono.js e no prova-carta-qr.js)
node tools/front-membros/prova-conferir.js             # ESTILOS=<arquivo> grava; COMPARAR=<arquivo> compara; FOTOS=<pasta>
```

Resultado de referência (11/12/2026): **32/32**. No build de antes da correção do M-4, 28/32: caem os 4 casos do recado
"já foi resolvido" (2 no notebook e 2 no celular).
