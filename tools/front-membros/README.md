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

## Como rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:

```powershell
$env:PUPPETEER_CORE = "<a pasta do puppeteer-core>"   # sem ela, tools/csp-e2e/node_modules
node tools/front-membros/prova-fila.js                 # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda a foto do recado
node tools/front-membros/prova-celular.js              # SO=pessoas,ficha roda só essas; FOTOS=<pasta> guarda as fotos
```

Resultado de referência (11/12/2026): **32/32**. No build de antes da correção do M-4, 28/32: caem os 4 casos do recado
"já foi resolvido" (2 no notebook e 2 no celular).
