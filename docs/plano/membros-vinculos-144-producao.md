# Membros, o vínculo da secretária na própria família (#144): a ida à produção (o corpo do pull request)

Preparado em 15/12/2026. Este texto é o corpo do pull request que leva o ramo `membros-vinculos-144` à `main`. Ele corrige o
achado P-4 do portão do Membros de 10/12/2026: quando a secretária liga a **própria** ficha a um parente, o vínculo é gravado,
mas não aparece no "Meus vínculos" de nenhuma das duas pessoas.

**Com uma migração, a 191** (abaixo): a cópia do banco antes do merge é obrigatória.

**A casca não muda** e nenhuma tela muda de código: a tela antiga "Meus vínculos" e a nova (Minha vida, "Parentes ligados à
minha ficha") leem a mesma rota, que passa a trazer o vínculo.

**A ordem dos PRs.** O ramo saiu da `origin/main` de 15/12 (`6ffb5076`). Conferido com `git merge-tree` em 15/12: entra sem
conflito na `main`, na 2ª leva do Financeiro (`producao-financeiro-2a`) e no lote da gráfica (`fin-lote-155`). A 191 é da faixa do
Membros (a 190 é a última da `main`); nenhum outro ramo aberto usa esse número.

## O que vai à produção

Fecha #144.

| Commit | O que traz |
| --- | --- |
| `f337e0c0` | a migração 191, a lista do "Meus vínculos" pela marca, os testes (jest e o roteiro `e2e-144`) e o `e2e-109` ajustado |
| `911fbf5a` | as correções do portão de 15/12: o desfazer da junção de fichas feita antes da 191 (a marca preenchida pelo que a linha diz), o roteiro `e2e-144b` e o `e2e-109` e o `e2e-144` também numa base que já tem a 191 |

**A causa.** Desde 09/12 (o M-1 da #90, decisão do Presidente: "só a secretaria liga"), o "Meus vínculos" mostra só o vínculo que a
secretaria ligou. Isso se media por "quem ligou não é nenhuma das duas pontas" (`api/shared/vinculosFamiliares.js:15`), para
esconder o que o membro ligava sozinho no autoatendimento antigo. Mas a secretária que liga a própria família também é uma das
pontas: o vínculo ficava escondido das duas.

**A correção.** A migração 191 cria em `VinculosFamiliares` a marca `PeloAutoatendimento` (sim ou não; todo vínculo novo nasce
"não") e, uma vez só, no deploy em que ela nasce, marca os vínculos de antes com a regra antiga. O "Meus vínculos" deixa de fora só o
que tem a marca. A lista da secretaria (`GestaoVinculosFamiliares`) não muda: continua vendo todos.

O que muda para quem usa:

- **A secretária que liga a própria família** (por exemplo, a secretária da congregação liga a ficha dela à da irmã): as duas passam
  a ver o vínculo no "Meus vínculos". Antes, ele só aparecia na tela da secretaria.
- **Os vínculos de antes desta correção** ficam como estavam. Não há como separar, no que já está gravado, o que o membro ligou
  sozinho no autoatendimento antigo do que a secretária ligou na própria família antes de hoje. Se uma secretária já tinha ligado a
  própria família, ela desliga e liga de novo o vínculo pela tela da secretaria, e ele passa a aparecer (o roteiro prova).
- **O que o membro ligou sozinho no autoatendimento antigo** continua fora do "Meus vínculos" (o M-1 continua valendo).

**Não entra:** o "Meus dados" da LGPD (`MeusDadosLGPD`) já mostra à pessoa todos os vínculos da ficha dela, como antes; não muda.

## A migração 191

| Migração | O que faz | Toca outra tabela? |
| --- | --- | --- |
| 191 `vinculos_do_autoatendimento` | em `VinculosFamiliares`, a coluna `PeloAutoatendimento` (BIT, NOT NULL, padrão 0, a restrição `DF_VinculosFamiliares_PeloAutoatendimento`) e, só no deploy em que ela nasce, `PeloAutoatendimento = 1` onde quem ligou é uma das pontas | não |

- **Idempotente:** tudo dentro de "a coluna ainda não existe". Nos deploys seguintes, nada roda, e o preenchimento não esconde de
  novo o vínculo que a secretária ligou na própria família (o roteiro aplica a 191 três vezes).
- **Numa transação** (`SET XACT_ABORT ON`): um deploy que caia no meio não deixa a coluna sem o preenchimento, o que mostraria ao
  membro os vínculos do autoatendimento antigo.
- **Sem índice:** a lista filtra pela pessoa (os índices de sempre) e a marca só se confere nas poucas linhas dela.
- Não apaga nada e não grava em catálogo. O código de antes não lê a coluna, e o `INSERT` dele funciona com ela (o padrão 0).
- **O juntar fichas** (o B-1 do portão de 15/12): a junção guarda no arquivo a linha inteira do vínculo, para o desfazer devolvê-la.
  A linha guardada antes da 191 não tem a marca, e a coluna não aceita vazio: o desfazer dava erro. Agora a linha devolvida sem a
  marca a recebe pela regra da 191, pelo que ela mesma diz: se quem ligou é uma das pontas, é do autoatendimento antigo (escondida);
  se não, fica à vista. A linha guardada depois da 191 volta com a marca que tinha. Na produção, quantas junções estão nesse caso:
  `SELECT COUNT(*) FROM JuncoesFichasArquivo WHERE Tabela = N'VinculosFamiliares'`.
- **A janela do deploy** (as migrações rodam antes da publicação do código): o código de antes continua escondendo pela regra
  antiga, como hoje, até o código novo subir. Nesses minutos, desfazer uma junção feita antes da 191 que guardou linha de vínculo
  dá erro (a transação desfaz tudo, nada fica pela metade); basta esperar o código novo e desfazer de novo.

## Antes de mesclar (as condições)

1. **O portão antes da produção** aprova o ramo (o relatório na bancada privada).
2. **O OK dele.**
3. Ninguém no meio de um deploy (`gh run list`), e **a cópia do banco tirada** (abaixo).

## A cópia do banco antes (passo a passo, na hora do merge)

O merge do PR dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-144
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-144 --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-144 --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`).

## Depois de publicar

1. `bash tools/conferir-deploy.sh`: vale só "DEPLOY OK" na última linha.
2. Nada a recarregar: a tela é a mesma e lê a mesma rota.

## O plano de volta

### A. A volta do código (o caminho normal)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). O "Meus vínculos" volta a esconder pela
regra antiga (o vínculo da secretária na própria família some de novo do "Meus vínculos"; a secretaria continua vendo). **O banco
fica como está:** a coluna da 191 não atrapalha o código de antes (ele não a lê, e o `INSERT` dele usa o padrão 0). Numa nova ida,
a 191 não roda de novo (a coluna já existe) e os vínculos feitos no meio continuam sem a marca, como devem. **Uma exceção:** com o
código de antes, desfazer uma junção de fichas feita antes da 191 que guardou linha de vínculo volta a dar erro (nada fica pela
metade). Se for preciso desfazer uma dessas enquanto o código de antes estiver no ar, só com a volta B.

### B. A volta do banco (só se a 191 deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte cria a coluna de novo e o código novo a procura.
2. O script de volta está no cabeçalho da própria migração (`VOLTA-191`), para rodar uma vez: tira a restrição do padrão e a coluna.
   Não perde vínculo nenhum (só a marca). Numa nova ida depois dela, a 191 roda de novo e marca outra vez pela regra antiga: o vínculo
   que a secretária ligou na própria família depois do deploy volta a ficar escondido do "Meus vínculos" (o roteiro do revisor
   mediu); a secretária desliga e liga de novo, como os de antes.
3. **O banco inteiro de volta** (o último recurso): a cópia `app-db-prod-antes-144` no lugar do banco da produção (`az sql db
   rename` do banco de agora para outro nome e da cópia para `app-db-prod`). Perde-se **tudo** o que entrou depois da cópia, em
   todos os módulos.

## Os testes rodados (15/12/2026, no código `f337e0c0`)

Os e2e rodaram no LocalDB `psc8`, no banco próprio `ieadespa_v144`, com a trava da `psc8` (pega e solta em cada roteiro), a base
restaurada antes de cada um. Só dados de mentira.

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 255 suítes, **8.545/8.545** |
| `escopoFichas.test.js` (a lista da secretaria não muda) | verde, sem mexer nele |
| `migracao191.test.js` e o teste da lista em `rotasAutoatendimento.test.js`, antes da correção | **5 falhas** (a migração que não existia e a lista que filtrava por quem ligou) |
| `e2e-144-vinculo-da-secretaria.js`, base `cenario-prod-membros` | **24/24**: a 191 duas vezes e a terceira; a marca só no autoatendimento antigo; a secretária e a irmã veem o vínculo; o controle (o vínculo que outra secretária liga aparece nas duas pontas); o antigo do autoatendimento fora das duas; a secretaria vê todos e o antigo, desligado e ligado de novo por ela, aparece |
| O mesmo `e2e-144` com a lista de antes (a 191 aplicada) | **20/24**: a secretária e a irmã com `200 []`, como no portão |
| `e2e-109-meus-vinculos.js` (o M-1: só a secretaria liga), base `cenario-prod-membros` | **17/17** (agora ele grava os vínculos antigos, aplica a 191 e confere que continuam escondidos) |
| Sem o filtro da marca (a mutação) | `e2e-144` **20/24**, `e2e-109` **15/17**, jest 2 falhas: os testes guardam também o M-1 |
| O juntar fichas sobre a 191 (base `cenario-prod-membros` com a 191 duas vezes): as linhas de vínculo arquivadas e devolvidas | `e2e-93` **117/117**, `e2e-107-juntar` **63/63** |

**Depois das correções do portão (15/12/2026, à tarde)**, no LocalDB `psc8`, banco próprio `ieadespa_v144`, com a trava da `psc8`:

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 255 suítes, **8.545/8.545** |
| `e2e-144b-desfazer-juncao-antiga.js` (o B-1), base `cenario-prod-membros` **sem** a 191: a junção feita antes da 191, desfeita depois | **18/18**: o desfazer funciona, os vínculos voltam como eram, a linha que a própria pessoa ligou volta escondida e a da secretaria à vista; o controle (junção feita e desfeita depois da 191) devolve a marca que tinha. **Sem a correção: 12/18**, com o erro do NULL, como no portão |
| `e2e-144` e `e2e-109` (o M-3), na base sem a 191 e na `cenario-pm-191` (que já a tem) | **24/24** e **17/17** nas duas |
| `e2e-93` e `e2e-107-juntar` com a correção, na `cenario-pm-191` | **117/117** e **63/63** |

## O tempo real e os critérios de aceite

| Issue | Estimativa | Tempo real |
| --- | --- | --- |
| #144 | 1 h | 0,5 h (15/12, das 11h40 às 12h15, sem a pausa para o doc do PR da 2ª leva do Financeiro) e ~0,2 h nas correções do portão (das 16h20 às 16h30): ~0,7 h |

| Critério | | Prova |
| --- | --- | --- |
| A secretária que liga a própria ficha a um parente vê o vínculo no "Meus vínculos", e o parente também | ✔ | `e2e-144`, seções 2 e 5 |
| Teste visto falhando antes (jest e e2e no LocalDB), com controle: o vínculo feito por outra secretária continua aparecendo | ✔ | jest 5 falhas; `e2e-144` 20/24 com a lista de antes; o controle na seção 3 |
| O SQL da lista da secretaria não muda (o `escopoFichas.test.js` continua verde) | ✔ | o `escopoFichas.test.js` sem mexer, verde; o `migracao191.test.js` confere a lista da secretaria sem a marca |
| O portão aprova | falta | a condição 1 |

**Mudança de escopo:** a issue apontava só a linha 15 do `vinculosFamiliares.js`; a correção pede uma migração (a 191), porque o
que está gravado hoje não diz se o vínculo veio do autoatendimento antigo ou da secretária. Os vínculos de antes ficam como estavam
(acima). A linha do `docs/gestao/MUDANCAS.md` vai pela conversa principal (documentos vão direto na `main`). O B-1 do portão de 15/12 (o desfazer
da junção de fichas feita antes da 191) também é efeito da migração e entra na mesma linha.

## A linha do CHANGELOG (para o dia da produção)

- **Membros, Meus vínculos (#144):** quando a secretária liga a própria ficha a um parente, o vínculo passa a aparecer no "Meus
  vínculos" das duas pessoas (antes, só a secretaria o via).
