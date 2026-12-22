# Estrutura no celular: toda função do notebook chega ao telefone (#163, 17/12/2026)

Ramo `celular-estrutura-163` → `main`. Issue #163. Marco: Lançamento (01/01/2027).

O ramo nasceu da `main` (2ad692d3, já com a Estrutura nova na produção pelo PR #177) e mexe só nas telas da Estrutura
(`front/src/estrutura/`), na saída versionada (`app/svelte/`) e nas provas (`tools/front-estrutura/`). Não mexe na API, no banco, na
casca (`app/modulos/`, `app/style.css`), no service worker nem nas peças comuns (`front/src/comum/`), e não toca no Financeiro nem no
Membros. Até a abertura do PR, a `main` não recebeu mudança de tela (só documentos e o e2e do LocalDB), e o ramo não precisou dela.

## Por quê

A regra dele de 11/12/2026 (`docs/gestao/MUDANCAS.md`): **o notebook é o padrão; toda função que existe no notebook vai para o
celular**, adaptada, mesmo sem desenho. O Membros e o Financeiro já estão na produção; a #163 fecha com a Estrutura.

A 1ª passada (no ramo da Estrutura, PR #177) trouxe a ficha da congregação, o endereço e o site, o painel e a agenda padrão. Esta 2ª
passada leu as 40 telas da Estrutura (`front/src/estrutura/telas/`), ramo por ramo (o que o `{#if celular}` mostra e o que só o
notebook mostra), nos níveis local, área e Geral, e provou cada caminho a 360, 390 e 412 px. O menu do celular é o mesmo do notebook (a gaveta ☰), então toda tela tem
porta; o que faltava estava dentro das telas.

## O inventário

**A. Funções que faltavam no celular (todas entraram):**

| Tela | Nível | O que faltava | Como ficou no celular |
| --- | --- | --- | --- |
| Cultos e pontos | área e Geral | o seletor "Congregação" | o "Vendo:" (o mesmo da ficha), no alto |
| Cultos da área | área | só as congregações com algo | "Ver todas as N ›" |
| Termos de posse | todos | as pílulas por grupo | as pílulas, embaixo dos números |
| Termos para assinar | Presidente e Sec. Geral | as pílulas da situação, ver todos, marcar todos | as pílulas, "Ver todos (N) ›", "Marcar todos" / "Desmarcar todos"; tocar num termo de qualquer situação abre o termo |
| Termos guardados | Geral | as pílulas da situação | as pílulas, embaixo das do ano |
| Modelo novo do termo | Geral | "Ver como fica no PDF" | o botão, embaixo de "Salvar o modelo" |
| Perfis de acesso | Geral | "Quem tem este cargo"; as funções inteiras do módulo | o botão e a lista; o "e mais N ›" se toca |
| Acesso sem cargo | Geral | os acessos sem cargo de hoje, com o "Tirar" | o cartão embaixo do botão, com a confirmação na linha |
| Acessos dos cargos | congregação | "Lembrar", "Escolher" e "Diretoria e cargos" | na linha de cada cargo (44 px) e o botão no fim |
| Áreas e números | Geral | as congregações sem área | o cartão "Sem área" |
| Cargos vagos | Geral | as pílulas da causa | as pílulas, embaixo dos números |
| Mapa | congregação | "Conferir os do meio do bairro" e "Escolher o bairro" | os dois atalhos no cartão dos membros |
| Mapa | Geral | a camada "Pontos de culto" | a camada (a fila das camadas rola de lado) |
| O meu acesso (Minha vida) | quem tem cargo | "Ver os meus termos de posse" | o botão e a lista, com "Abrir" e "Ler e aceitar" (44 px) |
| Ficha da área | área | "Ver no mapa" (o menu também abre o mapa) | o botão, embaixo de "A área" (44 px) |

**B. Números e listas que só o notebook mostrava (todos entraram):** o 4º número dos termos, dos acessos da área e dos cargos vagos
(numa faixa embaixo dos três do desenho); a 2ª linha de números dos termos para assinar e dos acessos da congregação; os números dos
termos guardados da Geral e o 3º da área, com a linha "Diretoria da área" e a observação de cada congregação; o ano em cada termo
guardado da Geral; o "+1 na área" de quem tem outro cargo; o cartão "Com cargo aqui e noutro nível"; "Como aparece no site" e o motivo
do pedido recusado nos cultos; "Como aparece no site" nos domingos da congregação; a legenda do mapa e os 5 bairros mais perto da área;
os cultos acrescentados na semana (pedidos da agenda); "A área" na ficha da área; "O que vai acontecer" da área nova; a prévia "Como
fica nos próximos meses" dos domingos do mês; o que o cargo não vê (perfis).

**C. O que o portão do PR #190 achou a mais (todos entraram):** na virada do ano, o 4º número (os dias até a virada) e "O que vai
acontecer"; no painel, em dezembro, quem vence em 31/12 (nome e cargo) e a nota, e na Geral todas as áreas ("Ver todas as N ›", também
as em dia), com o sem dirigente e a diretoria do ano que vem de cada uma; no "Pôr no cargo" de quem já tem cargo, o "Hoje" e o "Pelo
cargo de" de cada módulo e "O que vai acontecer"; na ficha, os em comunhão e as crianças, e o "até" do mandato de cada cargo; na
agenda padrão, "O que vai acontecer" e quando a agenda que vale foi mandada; nos termos, quem pôs no cargo; no mapa da Geral, as fichas
escritas à mão; no ponto de culto novo, os pontos que a congregação já tem; em quem chegou numa junção, "O que muda para"; no modelo do
termo salvo, "O que acontece agora", com os termos já aceitos.

**Nada cortado:** a 360, 390 e 412 px, o nome e a linha de baixo quebram em vez de cortar com reticências, também com nomes do
tamanho real ("Débora das Chagas Albuquerque Cavalcante", "Residencial Jardim das Palmeiras"): a parte comum `Linha` (o título e a
linha de baixo) e os números `Numeros` no celular; os acessos; o painel dos três níveis; o cargo fixo do "Preencher o cargo"; o nome do
domingo nos domingos do mês; os termos, os termos para assinar, os guardados, os perfis, o acesso sem cargo, os cargos vagos e o cartão
da diretoria (o portão achou 11 cortes com nomes compridos); o cartão "Sem área", que no celular passou a uma coluna; e a lista dos
modelos do termo.

**O tamanho do toque:** os botões e os links de tocar novos têm 44 px. As pílulas (os filtros dos termos, do assinar, dos guardados e
dos vagos) têm 34 px de altura, como as do Financeiro e as do desenho aprovado, e são largas (de 64 a 141 px); passam do mínimo de
24 px da WCAG 2.2 (2.5.8, nível AA).

## O que fica diferente do desenho aprovado do celular (por causa da regra de 11/12)

Os desenhos do celular não traziam as partes da tabela acima. Elas entram no padrão visual que o celular já tem (os cartões, as
listas, as caixas dos números, as pílulas e os botões largos), sem rodada de desenho nova. O 4º número vai numa faixa da largura
inteira embaixo dos três do desenho; os números a mais, numa 2ª linha de dois.

## O que fica só no notebook, e por quê

O critério (o mesmo do Financeiro): toda função, todo número e toda lista vão ao celular, e também o "O que vai acontecer" de cada
caso, que diz o que o botão faz com aqueles dados. Fica só no notebook o texto que explica a regra geral, igual para todos, e que o
celular já tirava para enxugar a tela pequena:

- **os subtítulos do cabeçalho** de cada tela (no celular, o nome da tela vai na barra de cima);
- **os botões "Cancelar" e "Voltar"** das telas (o celular volta pela seta ← da barra);
- **os cartões de explicação:** "Como o acesso funciona" (acessos), "Como funciona" (o meu acesso), "Como funciona" (a diretoria do
  ano: escolher cada um, o termo e o aceite), "Como cada cargo acaba" e "Como o cargo vago se resolve" (cargos vagos: o 2º sobe, o
  cargo sem 2º espera quem põe, quem saiu não volta) e as notas longas do rodapé (o celular traz a nota curta). São as regras, iguais
  em todo caso; nenhum traz número nem nome do caso;
- **"{nome} hoje" do fechar ou juntar:** no celular, os mesmos números (os membros, os pontos de culto, os cargos e o número que sai)
  já estão no "O que vai acontecer";
- **"Imprimir" do termo em PDF:** o notebook abre o PDF numa aba nova para imprimir; no celular isso vira um download igual ao
  "Baixar", que o celular já tem, e quem imprime é o leitor de PDF do telefone;
- **as colunas da tabela que se abrem ao tocar:** o número de acessos, espera e vagos de cada congregação nos acessos da área (tocar
  abre os acessos dela, com os números) e o "Aceitou em" e a coluna do Presidente nos termos para assinar (tocar abre o termo, com as
  4 assinaturas);
- **as dicas ao lado do campo** (#204, 22/12/2026): a do CEP e a da secretaria no telefone, no endereço, e "Mudam o endereço: ...", quem
  pode mudar, que é a regra geral, igual para toda congregação;
- **"só das congregações" e "só da Sede" nos cultos** (#204): no celular, a etiqueta "Congreg." ou "Sede" da linha já diz; quando o culto
  tem um pedido esperando, a etiqueta é a do pedido e o texto aparece.

## As provas

- `tools/front-estrutura/prova-telas.js` (nova) e `tools/front-estrutura/prova-celular.js` (a da 1ª passada, agora com o equipamento
  comum `equipamento.js`), no Edge sem cabeça com `--disable-gpu`, a **360, 390 e 412 px** e no notebook (1280 px), com dados de
  mentira nos formatos reais e cada pedido ao servidor gravado. Em cada página: nenhum erro de script, nenhuma rolagem para o lado e,
  no celular, o **medidor de corte** (o que sai da borda e as reticências), também no meio das cenas que trocam de tela.
- Os grupos da `prova-telas`: `cultos`, `termos`, `acessos`, `outras` e `resto` (a 2ª passada); `longos` (as mesmas telas com nomes
  do tamanho real, a 360 px; o I-4 do portão); `negativos` (quem não pode não vê: sem `podePreencher`, sem "Escolher"; quem não vê o
  cadastro, sem os atalhos e a legenda do membro; o menu sem os itens da Geral nem "Termos para assinar"; o termo que espera a pessoa,
  sem caixa nem "Marcar todos"; a área, sem as pílulas da causa; o M-3); e `inventario` (o que o portão achou a mais; o I-3).
- Os casos negativos foram provados numa cópia mutada da prova, com o servidor deixando (`podePreencher: true`, os membros à vista):
  4 falhas, como devem.
- Cada cena foi escrita antes do código e vista falhando; no fim, as duas provas contra o build da `main` (pelo `APP=`):

  | Prova | Depois | No build de antes (a `main`) |
  | --- | --- | --- |
  | `prova-telas` | 1004/1004 | 650/986 (336 falhas; o total é menor porque a cena para quando a função não existe) |
  | `prova-celular` | 293/293 | 293/293 (a 1ª passada já estava na `main`) |

- O notebook: a prova nova confere, a 1280 px, que as peças que viraram trechos comuns (as pílulas dos termos, do assinar, dos
  guardados e dos vagos, os acessos sem cargo de hoje, o cartão dos dois níveis e o "Sem área") continuam no mesmo lugar e funcionando.
- `npm run check`: 324 arquivos, 0 erros e 0 avisos. `npm run conferir`: a saída `app/svelte` corresponde ao código-fonte.
- O jest da API não roda aqui: o ramo não toca na API.
- As fotos de cada caminho novo foram olhadas (ficam no computador do construtor; só dados inventados).

## Banco, service worker e a ordem

- **Sem migração e sem mudança de dado:** não precisa da cópia do banco antes.
- **Sem service worker novo:** a casca não muda; as telas (`app/svelte/`) vêm pela rede primeiro.
- **O teste de telas (`tools/csp-e2e/`) e a base dele:** este PR muda `app/svelte/`, então a base do teste de telas foi refeita no
  ramo, no mesmo PR (os passos 1 a 5 do `tools/csp-e2e/README.md`), depois de a `main` trazer o #176 e o #188 (a v4 do teste). A
  execução nº202 (a base antiga, 737f4be1, contra este ramo) deu 0 divergência nos dois trabalhos (telas: 1095 ações iguais;
  celular: 164 iguais, com o "O meu acesso" do membro, a suspeita do portão) e 0 violação de CSP. A base passou para `eea1b98d`, o
  último commit do ramo que mexeu em `app/` ("base certa" conferido). A execução nº204 roda de novo com a base nova e tem de dar
  0 divergência; depois da mesclagem, a da `main` também.
- Se a `main` receber outra mudança nas telas antes deste PR, mescla-se a `main`, refaz-se o `npm run build` (os arquivos gerados
  `app/svelte/carimbo.json`, `estrutura.js` e `telas.css` são os que dão conflito) e rodam-se as duas provas.

## O plano de volta

1. `git revert -m 1 <o commit da mescla deste PR>` na `main` e `git push origin main`.
2. Conferir o deploy com `bash tools/conferir-deploy.sh` (vale só "DEPLOY OK" na última linha).
3. Nada a desfazer no banco. O celular volta às telas de antes no próximo carregamento.

## A linha do CHANGELOG

> **Estrutura no celular:** tudo o que se faz na Estrutura pelo computador agora também se faz pelo celular: escolher a congregação
> nos cultos, ver todas as congregações da área, os filtros e todos os números dos termos de posse, assinar marcando ou desmarcando
> todos, os termos guardados por situação, ver o modelo novo em PDF, quem tem cada cargo, tirar o acesso sem cargo, lembrar quem não
> aceitou o termo e escolher quem vai para o cargo vago, como fica o acesso de quem já tem cargo, as congregações sem área, os vagos
> por causa, a virada do ano com os dias que faltam, quem vence em 31/12, todas as áreas no painel da Geral, os atalhos e a legenda do
> mapa, os pontos de culto da congregação, os cultos acrescentados na semana e os meus termos de posse. Nada sai cortado, mesmo com
> nomes compridos.
