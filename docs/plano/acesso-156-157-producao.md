# Acesso e fila, 11/12: a ida à produção (o corpo do pull request)

Preparado em 11/12/2026. Este texto é o corpo do pull request que leva o ramo `acesso-156-157` à `main`. Ele traz duas
correções de defeitos que os portões de 10/12 acharam: o "completar" da fila de cadastros que dava 500 quando a trava do banco
não vinha (#156) e o fim do acesso que, em várias consultas, vencia às 21h do último dia (#157). Traz também as correções do
portão de 11/12 neste ramo (I-1, M-2, M-3 e M-4).

**Sem migração:** nenhum arquivo novo em `sql/migrations/`, e o banco não muda. Não precisa da cópia do banco antes.

**A casca não muda** (continua a v116 da `main`). A única tela mexida é a fila de cadastros do Membros (`app/svelte/`), que o
service worker busca pela rede primeiro.

**A ordem dos PRs.** O ramo saiu de `producao-membros-1012` (`9606ff30`), que já está na `main` pelo PR #160. Conferido com
`git merge-tree` em 11/12:

- com a `main` de hoje: **entra sem conflito**;
- com a 2ª leva do Financeiro (`producao-financeiro-2a`) e com o lote (`fin-lote-155`): este ramo só soma conflito na saída
  `app/svelte/` (o `carimbo.json` e o `membros.js`). Não se resolve à mão: `npm run build` e `npm run conferir` no `front/`, e a
  saída nova vai no commit da mescla. Os conflitos do `frontCsp.test.js` e do `service-worker.js` já existem entre esses ramos e a
  `main`, com ou sem este.

## O que vai à produção

Fecha #156 e #157.

| Commit | Issue | O que traz |
| --- | --- | --- |
| `11ddf899` | #156 | sem a trava, o "completar" da fila responde 409 "os dados foram guardados; tente de novo", nunca 500 |
| `3944ae01` | #156 | depois do 409, o cartão aberto pega a versão nova da lista e o "tente de novo" funciona (tela da fila) |
| `804ccd46` | #157 | uma função só para o "hoje" de Belém nas consultas (`api/shared/dataBrasilia.js`) e as 28 consultas do fim do acesso |
| `65cbcdfd` | #157 | o roteiro `e2e-157` contra o SQL Server de verdade, com o relógio às 21h, 23h59 e 00h00 |
| `9e887e4f` | #157 | portão I-1, M-2 e M-3: a delegação na crise e a recertificação no dia de Belém; a guarda do teste lê a comparação inteira |
| `45666566` | #156, #157 | os e2e do portão: os avisos de segurança no último dia da delegação e o completar com a trava presa |
| `242fae5d` | #156 | portão M-4: o recado "já foi resolvido" fica à vista fora do cartão; a prova no Edge (`tools/front-membros/`) |

O que muda para quem usa:

- **Fila de cadastros, a trava presa (#156).** Quando outra secretaria está gravando no mesmo instante, o "Completar e aceitar"
  guarda os campos digitados e responde "Os dados foram guardados; tente aceitar de novo em instantes." O cartão continua
  aberto, e a segunda tentativa vai com a versão nova. Antes, a resposta era um erro 500 e a segunda tentativa esbarrava na versão
  velha.
- **Fila de cadastros, o cadastro que outra pessoa já resolveu (portão M-4).** Se outra pessoa aceitou ou descartou o cadastro
  no meio, o cartão sai da fila e o aviso "Débora (Fictício): Este pré-cadastro já foi resolvido..." fica na tela, com o nome,
  até abrir outro cartão. Antes, o aviso sumia junto com o cartão.
- **O fim do acesso (#157).** O acesso que vale "até 31/12" vale até a meia-noite de 31/12 no horário de Belém em **todo** o
  sistema. Antes, o login já contava assim (#148), mas 28 consultas contavam pelo dia de Londres: das 21h à meia-noite do último
  dia, a pessoa sumia como dirigente no site e na Estrutura, perdia os avisos, a lista "meus papéis" e a delegação recebida, e a
  delegação criada às 23h59 até aquele dia era recusada. O prazo em meses da liderança também conta do dia de Belém.
- **A delegação nos avisos de segurança e a recertificação (portão I-1 e M-2).** A delegação que vale até um dia continua
  valendo nos avisos de segurança da crise até a meia-noite de Belém; a recertificação de acesso só passa a "vencida" no dia
  seguinte ao prazo, no horário de Belém (antes, às 21h do próprio dia).

**Não entram** (vão para a #161, "Datas: o resto das contas em UTC"): a migração 122 (já aplicada; o M-1 do portão), o
`MENOR_SQL` da crise, o mandato da GestaoAssentos e as cópias locais do cálculo de Belém em outros arquivos. Também o
`api/shared/compliance.js:115`, que cria o prazo da recertificação pelo dia UTC (visto agora; o prazo é gravado, não comparado).

## Antes de mesclar (as condições)

1. **O portão antes da produção.** Em 11/12 ele aprovou o ramo para a homologação, com as correções I-1, M-2, M-3 e M-4 e o caso
   da trava presa no `e2e-153-154`, todas feitas (`9e887e4f`, `45666566` e `242fae5d`). Falta a passada que confere essas
   correções.
2. **O OK dele.**
3. Ninguém no meio de um deploy (`gh run list`). **Sem cópia do banco:** não há migração. Por cuidado, anotar no PR a hora de
   antes (`date -u +%Y-%m-%dT%H:%M:%SZ`), que serve à restauração a um ponto no tempo.

## Depois de publicar

1. `bash tools/conferir-deploy.sh`: vale só "DEPLOY OK" na última linha.
2. Quem estiver com a fila de cadastros aberta vê o aviso novo depois de recarregar a página (F5). Sem recarregar, nada quebra: a
   tela velha conversa com o servidor novo do mesmo jeito.

## O plano de volta

**A volta do código** (o único caminho, porque o banco não muda): `git revert -m 1 <commit do merge>` na `main`, por pull
request, e o deploy (~10 minutos). Enquanto o código de antes roda:

1. o "completar" da fila volta a dar 500 quando a trava não vem (os campos digitados continuam guardados; é só tentar de novo
   recarregando a tela);
2. o acesso volta a vencer às 21h do último dia nas 28 consultas, como antes (o login continua contando pelo dia de Belém);
3. a casca não muda, e não há versão a subir. Se outro PR tiver mesclado depois e reconstruído o `app/svelte/`, o revert pede
   `npm run build` e `npm run conferir` no `front/`.

**A volta do banco:** não há o que voltar.

## Os testes rodados (11/12/2026, no código final `242fae5d`)

Os e2e rodaram no LocalDB `psc8`, no banco próprio `ieadespa_acesso157`, com a trava da `psc8` (pega e solta em cada rodada),
na base `cenario-prod-membros` (a mesma dos ramos do Membros e do portão).

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 254 suítes, **8.540/8.540** |
| `vigenciaBelem.test.js` (a função única e a guarda) | **22/22**. No código de antes da #157, 7 de 8 falhavam; a guarda nova, antes das correções do portão, acusou `criseSegurancaDb.js:73` e `GestaoCompliance/index.js:62`; a mutação do portão (a comparação do `escopo.js` partida em duas linhas) é acusada |
| `preCadastroSiteEnvio.test.js` (#156) | **26/26**, com o teste que falhava antes |
| `front`: `npm run check` e `npm run conferir` | 211 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| A prova da fila no Edge sem tela, com a CSP, no notebook e no celular (`tools/front-membros/prova-fila.js`) | **32/32**. No build de antes do M-4, 28/32 (caem os 4 casos do recado) |
| e2e-157 (o último dia do acesso às 21h, 23h59 e 00h00) | **35/35**. No código de antes da #157, 14/25 nos trechos 1 a 4; sem a correção I-1, 33/35 |
| e2e-153-154 (a fila e o Financeiro com a trava presa) | **17/17**. Sem a #156, 16/17 ("trava do pré-cadastro não obtida a tempo" sobe como erro) |
| e2e-506 (o "só ver" do cadastro) | **53/53** |
| e2e-500 (o acesso e a Estrutura) | **116/116** |

## O tempo real

Das notas do construtor (o diário do ramo), dos campos "Tempo real" das issues e dos horários dos commits. A divisão do trabalho
do portão entre as duas issues é pelos commits **(estimado)**.

| Issue | Estimativa | Tempo real | De onde |
| --- | --- | --- | --- |
| #156 o completar da fila sem a trava | 1 h | ~0,8 h: 0,5 h da construção (10/12) e ~0,3 h do portão (o e2e da trava presa e o M-4, com a prova no Edge) **(estimado)** | a issue e o diário |
| #157 o fim do acesso no dia de Belém | 2 h | ~1,3 h: 1,0 h da construção (10 e 11/12) e ~0,3 h do portão (I-1, M-2, M-3, o trecho 5 do e2e-157 e este texto) **(estimado)** | a issue e o diário |

## As linhas do CHANGELOG (para o dia da produção)

No dia do merge, numa seção com a data e "Correções do Membros e do acesso (PR #N).":

- **Membros, fila de cadastros (#156):** quando outra secretaria grava no mesmo instante, o "Completar e aceitar" guarda o que
  foi digitado e pede para tentar de novo, em vez de dar erro; e, se outra pessoa já resolveu o cadastro, o aviso fica na tela
  com o nome da pessoa.
- **Acesso (#157):** o acesso que vence num dia vale até a meia-noite desse dia, no horário de Belém, em todo o sistema (antes,
  em algumas telas e avisos, acabava às 21h).
