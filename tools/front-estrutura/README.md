# front-estrutura — a prova das telas da Estrutura nova (Svelte) no celular

O `prova-celular.js` abre a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela (sempre com
`--disable-gpu`), com a CSP final, no celular de 360, 390 e 412 px e no notebook (1280 px). As rotas da Estrutura respondem
com dados de mentira nos formatos reais (`dados-celular.js`, a partir de `front/src/estrutura/tipos.ts`, `agenda.ts`,
`igrejas.ts` e `mapa.ts`) e cada pedido fica gravado; o resto da casca usa a API simulada do equipamento da CSP
(`tools/csp-e2e`). Não usa o LocalDB.

## O que prova (issue #163, a regra dele de 11/12/2026: toda função do notebook chega ao celular)

- **Ficha da congregação:** a parte "Histórico" (a mesma do notebook); o "Vendo:" da área e da Geral (escolher outra
  congregação pede a ficha dela ao servidor); o "Ver no site" (a congregação e a área sempre; a Geral, na aba do endereço,
  como no notebook).
- **Endereço e site:** "Quem mudou o endereço" para a Geral (e a congregação continua sem ele); o CEP e o telefone
  inteiros nos campos (a 360 px, cada um na sua linha; a 390 e a 412, lado a lado, como o desenho).
- **As partes da ficha:** as 5 pílulas inteiras, sem cortar nem sobrepor (a 5ª desce para a 2ª linha).
- **Painel:** todos os números do notebook (4 do local, 4 da área, 5 da Geral), inteiros nas caixas; o "o que fazer" do
  cargo vago chega ao "O 2º passa a 1º" do mesmo mandato do "Passar a 1ª ›" do notebook.
- **Agenda padrão:** todas as mudanças do rascunho (o "e mais N" abre as outras) e quem só vê depois de "Mandar".
- **Notebook:** o que já existia continua; o título "As pessoas" da ficha fica numa linha, inteiro.
- Em cada página: nenhum erro de script e nenhuma rolagem para o lado.

## Como rodar

Pelo PowerShell (pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:

```powershell
$env:PUPPETEER_CORE = "<a pasta do puppeteer-core>"   # sem ela, tools/csp-e2e/node_modules
node tools/front-estrutura/prova-celular.js            # LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos (390 e 1280 px)
                                                       # SO=ficha,endereco,painel,agenda,notebook roda só essas
                                                       # APP=<outra pasta app> prova outra versão (git archive <commit> app)
```

Resultado de referência (15/12/2026): **269/269**. No build de antes (ramo `v10-estrutura-svelte` em 2ab8ee0b, pelo
`APP=`), **178/269**: caem os 91 casos dos caminhos que faltavam no celular, o telefone cortado ao lado do CEP e o título
"As pessoas" do notebook.
