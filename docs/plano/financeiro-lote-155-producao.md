# Financeiro, o lote da gráfica (#155): a ida à produção (o corpo do pull request)

Preparado em 11/12/2026 e atualizado em 15/12/2026 (a reconferência). Este texto é o corpo do pull request que leva o ramo `fin-lote-155` à `main`. Ele traz o lote da
gráfica (o cadastro da rodada 27 e a chegada com os números pulados da rodada 28, as duas aprovadas sem mudança), o
"Imprimir" do recibo do repasse e as correções do portão de 11/12/2026 e da reconferência. **Não tem migração**: as tabelas do lote
(`FinLotesGrafica`, `FinBlocos`, `FinLivroBlocos`) já estão na produção desde a 200.

Fecha #155.

## A ordem dos PRs e a casca do aplicativo

- O ramo saiu da `main` em `11a1cc89` e já tem a `main` de 11/12 mesclada (`46c942e6`, depois do PR #162), no commit
  `8eb1ac3b`. Os dois conflitos foram resolvidos no ramo: o `CHANGELOG.md` (ficam as duas seções, a do lote em cima) e o
  `app/svelte/carimbo.json` (refeito pelo `npm run build` e conferido pelo `npm run conferir`). Se a `main` andar de novo
  antes do merge, mesclar outra vez do mesmo jeito e rodar o jest e o `e2e-155` de novo.
- Com a 2ª leva do Financeiro (`producao-financeiro-2a`), quem for depois resolve a saída `app/svelte/` do mesmo jeito (o build),
  e os textos de `docs/manual/financeiro/README.md`, `docs/manual/financeiro/repasse-e-recibo.md` e
  `tools/front-financeiro/navegador.js` ficam com as entradas dos dois lados.
- **A casca não muda:** a `app/svelte/` não está no cache da casca (`app/service-worker.js`), então a versão reservada para o
  lote (v118) não foi usada. Depois de publicar, basta recarregar a tela.

## O que vai à produção

| Commit | O que traz |
| --- | --- |
| `4289b83f` | o servidor: a chegada do lote por faixas, com os números pulados, e a lista dos lotes |
| `3a35ce77` | as telas: cadastrar o lote (r27), a chegada por faixas e "os blocos que vieram" (r28) |
| `02aff90b` | o "Imprimir" do recibo do repasse numa folha A4 e a prova de tela do lote |
| `207933f1` | a lista dos lotes no SQL Server de verdade (o erro 8124) e o roteiro `e2e-155` |
| `31b15509` | o manual do lote e do "Imprimir" |
| `2fb3ca32` | portão, I1 e m4: a chegada começa vazia (digitar o que veio); sem o link "Os blocos ›" e sem o botão do lote no celular |
| `95bdb988` | portão, I2 e m5: a trava da chegada no servidor |
| `b366022a` | portão, I2: desfazer a chegada (servidor e rota) |
| `d6acf2ac` | portão: a trava e o desfazer na tela, o quadro do lote (m1) e o cadastro pela faixa de verdade (m2) |
| `8c3a8620` | portão, m7: o roteiro `e2e-155` completo e a correção da corrida do desfazer com a entrega (abaixo) |
| `6912ad96` | portão, m3 e m6: o manual, este documento e o CHANGELOG |
| `67d7e66e` | reconferência, I3 e m8: a 2ª remessa da gráfica entra no mesmo lote, até o tanto pedido; a trilha mostra a chegada desfeita |
| `8eb1ac3b` | a mescla da `main` de 11/12 (o CHANGELOG e o carimbo) |
| `b3215c06` | reconferência, m9: o `e2e-155` no relógio fixo da `main`; a prova no Edge da 2ª remessa e da trilha do desfazer |
| `e9d3a703` e o seguinte | reconferência: o manual e este documento (os limites conhecidos e os testes de 15/12) |

O que muda para quem usa:

- **Cadastrar o lote (r27).** A Tesouraria Geral, no botão **Cadastrar lote da gráfica** da aba Blocos (só no computador),
  digita o ano, quantos blocos e a primeira folha; o sistema numera os blocos (a folha 80.001 é o bloco 1.600).
- **Marcar a chegada (r28).** A Geral digita as faixas que vieram de verdade; nada vem preenchido e o botão só liga depois
  de digitar. Os números que a gráfica pulou não viram bloco, e a folha deles é recusada no lançamento. Se a gráfica mandar
  o resto depois (o pedido em duas remessas, ou os números que ela pulou), a chegada é marcada de novo no mesmo lote e os
  blocos são criados, até o tanto pedido (a nota (2) da r28), mesmo com blocos da 1ª remessa já entregues.
- **A trava (decisão dele de 11/12/2026, "travar e ter o desfazer").** O servidor recusa, e a tela avisa antes de salvar com o
  mesmo texto: a faixa antes do pedido; mais blocos do que o pedido; a faixa fora do pedido longe dele; a data antes do
  cadastro do lote; as folhas 1 a 50 (o bloco 0) e o número com zero na frente.
- **Desfazer a chegada.** Em "Os lotes", o lote volta a "esperando a gráfica", como no cadastro, enquanto nenhum bloco dele saiu
  da Tesouraria Geral nem tem folha registrada; senão, a recusa diz qual bloco impede. Mesma permissão de quem marca a chegada;
  fica na auditoria (`FIN_LOTE_CHEGADA_DESFEITA`, com as faixas, os blocos e o dia de cada chegada desfeita), e a trilha do
  lote mostra a chegada desfeita (quem desfez, quando e as faixas que saíram), lida dessa auditoria.
- **O quadro do lote na lista dos blocos (m1).** Conta o pedido, o que chegou, o que ainda espera e os pulados (antes dizia
  "chegaram as 10.000 folhas" com 5.000 puladas).
- **O cadastro de um lote novo (m2).** Confere a faixa de verdade de cada lote (o pedido e o que veio fora dele), como a tela.
- **O recibo do repasse.** O recibo aceito sai impresso numa folha A4, com o código; a prévia não imprime.

## Fora do desenho (por decisão dele de 11/12/2026)

- **O "Desfazer a chegada" não tem desenho.** Ele fica em "Os lotes" (cadastrar o lote), em cada lote que pode ser desfeito: um
  link discreto e, ao tocar, o cartão que pergunta antes, com "Cancelar" e o botão vermelho "Desfazer a chegada". É o padrão das
  telas do Financeiro que já existem (o "Excluir com o motivo" de `lancamentos/Digitais.svelte`), sem estilo novo. Foi posto
  ali porque é o único lugar que a Geral sempre alcança: sem o link "Os blocos ›" (m4), a tela "os blocos que vieram" só aparece
  logo depois de confirmar.
- **Os avisos da trava** aparecem no lugar onde a tela já mostrava as recusas antes de salvar ("O que o sistema vê"), com o texto
  do servidor.

## Como a trava foi lida (para ele confirmar)

A ordem dizia "recusar a chegada fora da faixa do pedido". Recusar tudo fora do pedido quebraria o caso real que ele aprovou na
r28 (o pedido 60.001 a 70.000; a gráfica fez 60.001 a 65.000 e, fora do pedido, 70.001 a 75.000, em azul). Por isso a trava ficou
assim: nada antes do pedido; fora dele, só o que continua logo depois, até a última folha do pedido mais as folhas que a gráfica
pulou (no caso real, até a 75.000); e o lote nunca recebe mais blocos do que pediu. A nota (2) da r28 continua valendo: os
números que a gráfica mandar depois (o pedido em duas remessas, ou os que ela tinha pulado) entram no mesmo lote, numa chegada
marcada de novo, até o tanto pedido. (Até a reconferência de 11/12, eles eram recusados, e o caminho "desfazer e marcar de
novo" fechava no primeiro bloco entregue; o I3 da reconferência devolveu a nota (2).)

### Limites conhecidos

- No caso real da r28, os 100 blocos de fora do pedido já ocuparam o lugar dos 100 pulados: se a gráfica mandasse também os
  pulados, o lote passaria do pedido (300 blocos), e o sistema recusa ("O pedido do lote foi de 200 blocos; com estas faixas,
  chegariam 300").
- A chegada antiga, "até a folha" (a r27, que a tela não usa mais), continua aceitando a data antes do cadastro do lote: os
  roteiros de teste do Financeiro e o semear da homologação marcam a chegada no passado por ela. Só a Tesouraria Geral a
  alcança, por uma chamada direta ao servidor.

## Antes de mesclar (as condições)

1. **O portão antes da produção** (o revisor, uma passada no ramo final).
2. **O OK dele.**
3. Ninguém no meio de um deploy (`gh run list`).
4. **A cópia do banco não é necessária:** o ramo não tem migração e não muda nenhuma tabela.

## Depois de publicar

1. `bash tools/conferir-deploy.sh`: vale só "DEPLOY OK" na última linha.
2. Quem estiver com o sistema aberto recarrega a tela (F5; no aplicativo instalado, fechar e abrir de novo).

## O plano de volta

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai o lote da gráfica inteiro (as
telas, a chegada por faixas, a trava e o desfazer), o "Imprimir" do recibo e o quadro novo. **O banco fica como está**, sem nada a
desfazer: não há migração. O que foi gravado enquanto o lote esteve no ar continua nas tabelas que já existiam:

- os lotes cadastrados e os blocos que chegaram continuam valendo (o código de antes lista e entrega esses blocos normalmente);
- os números pulados continuam sem bloco (a folha deles continua recusada no lançamento, como antes);
- as linhas do livro e da auditoria ficam (a auditoria do desfazer é só registro).

Se só a tela do desfazer der defeito, a volta é a mesma (o revert do merge); não há interruptor separado.

## Os testes (15/12/2026, no ramo com a `main` de 11/12 mesclada)

- `api`: o jest inteiro, 255 suítes e 8.618 testes, todos passando. Os testes novos da reconferência foram vistos falhando antes
  da correção (a 2ª remessa que entra; o caso real da r28 que passaria do pedido; a chegada desfeita na trilha).
- `front`: `npm run check` (218 arquivos, 0 erros, 0 avisos), `npm run build` e `npm run conferir` (a saída confere com o código).
- A prova no Edge (`tools/front-financeiro/navegador.js`, `SO=lotes`, com `--disable-gpu`): 106/106; com a tela de antes da
  reconferência (`6912ad96`), 101/106 (os casos da 2ª remessa caem). As fotos do construído ficam fora do repositório.
- O LocalDB (`tools/e2e-localdb`, base `cenario-200m`, instância própria): o `e2e-155` passa 95/95, também com
  `E2E_RELOGIO=2027-03-15T15:00:00Z` no ambiente (o roteiro já fixa esse relógio sozinho), e o `e2e-200` 161/161. O `e2e-155`
  contra a `api` sem a correção da reconferência cai em 9 das 95 (a 2ª remessa e a trilha do desfazer): os casos novos mordem.
- No portão de 11/12: o jest inteiro tinha 251 suítes e 8.462 testes; o Edge, 96/96 (83/96 na versão anterior); o `e2e-155`,
  86/86 (dezenas de falhas contra `31b15509`).

## O defeito que o roteiro achou (e foi corrigido)

O `e2e-155` novo achou, numa das corridas, um erro 500 quando o desfazer e a entrega do mesmo lote chegavam juntos. A consulta
que prende os blocos do lote antes de conferir se algum já saiu usava só as colunas de um índice (`IX_FinBlocos_Lote`); a
trava ficava nele, e a entrega, que trava a linha do bloco, passava no meio. **Os dados ficavam certos** (a regra do banco
`CK_FinBlocos_Chegou` barrou e a transação voltou), mas a resposta era um erro em vez da recusa clara. A correção (`8c3a8620`)
lê também a situação do bloco, que só está na linha, buscando só as linhas do lote: o desfazer prende a mesma chave que a
entrega. O roteiro ganhou um caso que não depende da sorte (outro processo faz o desfazer parar no meio, e a entrega que chega
tem de esperar e ser recusada): 86/86 com a correção e 83/86 sem ela, com o mesmo erro 500.
