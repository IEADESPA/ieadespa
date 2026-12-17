# site-cabecalho — o cabeçalho do site em cada largura

Mede o cabeçalho do site público (`site/src/components/SiteHeader.astro`) de 768 a 1.920 px e no celular (390 px), no
tema claro e no escuro, no modo normal e no de leitura fácil (o botão "A+", que aumenta tudo em 25%), e tira uma foto
de cada largura. Nasceu nas issues #101 e #140 (09/12/2026): com o botão "Quero
me cadastrar" ligado, o logotipo sumia e "Nossa História" quebrava em duas linhas em todas as larguras de computador; e
de 768 a 1.279 px o menu do topo passava da largura da tela, com ou sem o botão.

## Como rodar

```sh
cd tools/csp-e2e && PUPPETEER_SKIP_DOWNLOAD=true npm install --no-audit --no-fund   # o puppeteer-core vem daqui
cd ../../site && npx astro dev --port 4381                                          # o site no ar (outro terminal)
cd .. && node tools/site-cabecalho/medir.js http://127.0.0.1:4381/contato/ C:/tmp/fotos-cabecalho --com-botao
```

- `--com-botao`: exige o "Quero me cadastrar" à vista nas larguras de computador. Para medir com o botão, ligue
  `cadastroPeloSite: true` em `site/src/config/site.ts` **só na sua cópia** (a chave liga no dia da importação, issue
  #100).
- `MODOS=normal` (ou `MODOS=leitura`) mede só um modo; sem ele, os dois.
- `LARGURAS=1280,1366` mede só essas larguras; `NAVEGADOR=<caminho>` troca o Edge; `PORTA=<n>` troca a porta de
  depuração (9334).
- O navegador abre sem cabeça e sempre com `--disable-gpu`.

## O que ele confere

Em cada largura de 768 a 1.920 px, nos dois modos: o logotipo inteiro (2,5rem: 40 px no normal, 50 px na leitura
fácil), tudo dentro do cabeçalho e sem rolagem lateral (contra a área à vista sem a barra de rolagem); onde há o menu
do topo, cada item numa linha só e nada encavalado (nem o logotipo no menu); onde não há, o menu do celular abre (com
a foto dele aberto). No celular: sem rolagem lateral, com a foto do menu aberto. Código de
saída 0 = tudo certo; 1 = alguma largura com defeito (a linha `RUIM` diz qual e por quê).

## Resultado de referência (09/12/2026, com o botão ligado)

- Antes da #101: `RUIM` em todas as 12 medidas de 1.280 a 1.920 px (logo 0 px, "Nossa História" quebrada).
- Antes da #140: `RUIM` de 768 a 1.180 px (329 px de rolagem lateral a 768, 73 a 1.024; logo de 0 a 28 px).
- Depois das duas: `CABEÇALHO OK em todas as larguras`, com o botão ligado e desligado; a 1.280 px sobram cerca de
  20 px de folga entre o logotipo e o menu.
- Portão de 16/12/2026: só o modo normal era medido, e com a leitura fácil o cabeçalho passava da tela de 1.280 a
  1.440 px (a 1.366 px, 130 px de rolagem lateral sem o botão e 155 com ele; o "A+" e a chave do tema fora da tela).
  Com a leitura fácil, o `medir.js` acusava `RUIM` em 8 medidas (1.280, 1.366, 1.440 e 1.536 px, nos dois temas),
  com e sem o botão.
- Depois da correção (com a leitura fácil, o menu do topo só aparece de 1.600 px; a variante `topo:` do
  `site/src/styles/global.css`): `CABEÇALHO OK em todas as larguras` nos dois modos, com e sem o botão; o modo
  normal mede igual ao de antes. De 360 a 412 px, com a leitura fácil, o logotipo ainda encolhe (0 a 47 px), sem
  passar da tela: já era assim antes da #101 e pede um desenho próprio do celular.
