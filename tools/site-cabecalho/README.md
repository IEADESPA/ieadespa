# site-cabecalho — o cabeçalho do site em cada largura

Mede o cabeçalho do site público (`site/src/components/SiteHeader.astro`) de 1.280 a 1.920 px e no celular (390 px),
no tema claro e no escuro, e tira uma foto de cada largura. Nasceu na issue #101 (09/12/2026): com o botão "Quero me
cadastrar" ligado, o logotipo sumia e "Nossa História" quebrava em duas linhas em todas as larguras de computador.

## Como rodar

```sh
cd tools/csp-e2e && PUPPETEER_SKIP_DOWNLOAD=true npm install --no-audit --no-fund   # o puppeteer-core vem daqui
cd ../../site && npx astro dev --port 4381                                          # o site no ar (outro terminal)
cd .. && node tools/site-cabecalho/medir.js http://127.0.0.1:4381/contato/ C:/tmp/fotos-cabecalho --com-botao
```

- `--com-botao`: exige o "Quero me cadastrar" à vista nas larguras de computador. Para medir com o botão, ligue
  `cadastroPeloSite: true` em `site/src/config/site.ts` **só na sua cópia** (a chave liga no dia da importação, issue
  #100).
- `LARGURAS=1280,1366` mede só essas larguras; `NAVEGADOR=<caminho>` troca o Edge; `PORTA=<n>` troca a porta de
  depuração (9334).
- O navegador abre sem cabeça e sempre com `--disable-gpu`.

## O que ele confere

Em cada largura de computador: o logotipo inteiro (40 px), cada item do menu numa linha só, nada encavalado, tudo
dentro do cabeçalho e sem rolagem lateral. No celular: sem rolagem lateral, com a foto do menu aberto. Código de
saída 0 = tudo certo; 1 = alguma largura com defeito (a linha `RUIM` diz qual e por quê).

## Resultado de referência (09/12/2026, com o botão ligado)

- Antes da correção: `RUIM` em todas as 12 medidas de computador (logo 0 px, "Nossa História" quebrada).
- Depois: `CABEÇALHO OK em todas as larguras`; a 1.280 px sobram cerca de 20 px de folga entre o logotipo e o menu.
- Abaixo de 1.280 px (tablet) nada mudou: o menu já passa da largura do tablet hoje, com ou sem o botão (fora da #101).
