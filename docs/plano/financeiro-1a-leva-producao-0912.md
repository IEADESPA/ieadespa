# Financeiro, 1ª leva: o ramo de produção de 09/12/2026 (o corpo do pull request)

Ramo `producao-financeiro-0912`, feito a partir da `main` (`aeb6b775`) em 09/12/2026. A ordem do responsável de 09/12
(`docs/gestao/MUDANCAS.md`): o Financeiro é a prioridade máxima e a 1ª leva vai à produção logo, sem a conferência dele
na homologação, depois do portão do revisor. A 2ª metade fica para janeiro.

Este texto junta o [`financeiro-1a-leva-producao.md`](financeiro-1a-leva-producao.md) (preparado na #86, condições N1
e N2) e o atualiza para o ramo final: os ramos que entraram, a migração 303 e a 096 alterada, a 2ª mescla com o
Membros, o plano de volta com os papéis e as provas rodadas no ramo final. Onde os dois diferirem, vale este.

## O que entra (cada ramo mesclado com `--no-ff`; o `homolog` não entra)

| Ramo | Commit | Issue | O que traz |
| --- | --- | --- | --- |
| `v10-financeiro-svelte` | `00794820` | #81 a #86 | O módulo Finanças novo (1ª leva): blocos de recibo, lançar dízimos e ofertas, o dízimo por Pix, o repasse e o recibo, o caixa único, os saldos e os saldos de abertura, os departamentos e secretarias; migrações 200 a 212 |
| `fin-seguranca-91` | `29e718ed` | #91 | A prova de que a pessoa da saída e da entrada do bloco é só da liderança ativa da congregação (só testes: o código já fazia) |
| `escopo-fin-s7` | `3e9fb938` | #90 | Ao lançar e ao corrigir, só se escolhe o dizimista que a procura traz (ativo, sem exclusão pela LGPD) |
| `fin-so-ver` | `4177653d` | #142 | O Secretário Geral só vê o Financeiro (todas as telas, sem lançar, pagar e fechar); o Presidente continua agindo; a disciplina só na Geral (com o `acesso-papeis-0912`, `0b69d9af`); migração 303 e a 096 com a guarda |
| `fin-1a-pendencias` | (ainda não) | #92, #86 (N1 e N2), #81 (pares) | Entra quando estiver verde no GitHub; este texto é atualizado na mesma hora |

**Não entram:** a 2ª metade (`v10-financeiro-2a-metade`), nada da Estrutura e nada da fatia 1 da #78.

Fora das tabelas `Fin*`, o ramo muda: `api/GestaoCatalogos` (excluir o que outra tabela usa dá a recusa "em uso", não erro 500),
`api/shared/storage.js` e `certificadoQr.js` (a foto da nota e o QR do recibo), `api/shared/ambiente.js` (o banco diz se é
homologação), `api/shared/auth.js` (a permissão de só ver, `financeiro_ver`, vale apenas nos pedidos de leitura), a rota
`MeuDizimoDigital`, o menu (`app/script.js`, `app/modulos/casca.js`, `app/index.html`, `app/style.css`), as peças comuns de
`front/src/comum/` e a saída `app/svelte/` (reconstruída; o carimbo confere).

## Antes de mesclar (as condições)

1. **O login novo (#120) na produção antes deste PR, ou junto.** A #92 pede que a Tesouraria Geral, a Secretaria Geral e o
   Conselho Fiscal entrem com a senha **e** a chave do aparelho, o que só existe no login novo (o ramo do Membros).
2. **O `fin-1a-pendencias` mesclado e provado** (a #92 e os pares da #81), com as migrações dele na tabela abaixo, se trouxer.
3. **O portão do revisor** aprovou o ramo final (o relatório na bancada privada).
4. **O OK do responsável.**
5. Ninguém no meio de um deploy (`gh run list`) e **a cópia do banco tirada** (abaixo).

## A cópia do banco antes (na hora do merge, como no PR #102)

O merge dispara o deploy, e as migrações rodam **antes** da publicação do código (no fluxo "Governanca - CI/CD", o passo
`Executar Migrações SQL` vem antes do `Build And Deploy`). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ   # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-copia-fin1a-AAAAMMDD
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-copia-fin1a-AAAAMMDD --query status   # esperar "Online"
```

- Só com "Online" se aperta o merge. No PR, marcar: "Há migração: a cópia do banco foi feita antes (o nome e a hora da
  cópia)". A cópia fica 7 dias e depois se apaga (`az sql db delete ... --yes`): enquanto existir, é um banco Basic a mais.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`; ~49 minutos no teste
  de 09/12/2026, #89).

## As migrações, na ordem

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` a cada deploy, na
ordem do número. A produção termina hoje na 189 e na 300 a 302; as novas rodam pela 1ª vez entre elas.

| Migração | O que faz | Toca fora das `Fin*`? | Roda duas vezes? |
| --- | --- | --- | --- |
| 096 (alterada) | A concessão da `tesouraria_departamental` ao Presidente e ao Secretário Geral, que roda a cada deploy, **para** quando a 303 já rodou (a marca é a funcionalidade `financeiro_ver`) | `Papeis` (só antes da 303) | sim (e2e-303: depois da 303 não devolve a permissão) |
| 200 | `FinCentrosCusto` (os 3 da Geral e um por congregação), `FinMovimentosCentro`, `FinLotesGrafica`, `FinBlocos`, `FinFolhas`, `FinLivroBlocos` | chaves para `Congregacoes`, `Areas` e `MembroReferencia` | sim |
| 201 | os índices, `FinFolhasDesfeitas` e a devolução parcial do bloco | chave para `MembroReferencia` | sim |
| 202 | a saída e a faixa conferidas no banco (chaves compostas e CHECKs) | não | sim |
| 203 | a folha inexistente (o destino em `NVARCHAR(12)`) | não | sim |
| 204 | `FinLancamentos`, `FinLancamentosCorrecoes`, `FinRelatoriosMes` | chaves para `Congregacoes` e `MembroReferencia` | sim |
| 205 | o papel na hora no histórico da folha | não | sim |
| 206 | `FinDizimosDigitais` | chaves; 1 linha em `NotificacaoRegras` | sim |
| 207 | `FinRepasses` e `FinLancamentos.RepasseId` | chaves | sim |
| 208 | `FinCaixaViradas` | chave para `MembroReferencia` | sim |
| 209 | `FinSaldosAbertura`, `FinSaldosAberturaVotos` | 1 linha em `Funcionalidades` (`conselho_fiscal`) | sim |
| 210 | `FinRepasses.FechamentoProvisorio` | não | sim |
| 211 | a regra do aviso do Pix desligado | 1 linha em `NotificacaoRegras` | sim |
| 212 | os 8 centros dos departamentos e secretarias gerais, a entrada e a saída, o grupo da abertura | chave para `Departamentos` | sim |
| 303 | os papéis de 09/12: a `disciplina` sai de todo papel abaixo da Geral; o Secretário Geral perde `financeiro` e `tesouraria_departamental` e ganha `financeiro_ver`; cada permissão tirada fica guardada em `PapeisPermissoesRetiradas` | `Papeis`, `Funcionalidades` e a tabela nova | sim: age **uma vez só** (quando `financeiro_ver` ainda não existe), numa transação; depois não repete e respeita o que a Geral mudar na tela |

**A prova de que rodam duas vezes, no ramo final** (LocalDB `psc8`, 09/12/2026): a base `cenario-189` com a 300, a 301 e a
302 aplicadas, como a produção de hoje, e por cima **o executor do deploy de verdade, duas vezes seguidas**: as 203
migrações rodaram nas duas vezes, sem erro (saída 0). Além disso, a `preparar-200` aplica cada uma da 200 à 212 duas vezes e
o e2e-303 aplica a 303 duas vezes e confere a 3ª aplicação depois de uma mudança na tela.

Se uma migração falhar no deploy, o código novo não sobe (as migrações vêm antes da publicação) e o que já rodou fica: são
tabelas novas e linhas de catálogo, inofensivas para o código de antes; o deploy seguinte completa.

## A 2ª mescla: o que este ramo e o do Membros mudam em comum

O ramo de produção do Membros também sai da `main`. O PR que for **depois** vai precisar resolver estes arquivos (conferido
com `git merge-tree` contra `v10-membros-unicos`, `v10-juntar-fichas` com o login, `seguranca-92-chave-geral` e
`v10-membros-pendencias`, em 09/12):

- **Os números das migrações não colidem:** o Financeiro traz a 096 (alterada), a 200 a 212 e a 303; o Membros, a 190 e a
  500 a 504. A 303 e a 500 a 504 não mexem nas mesmas linhas (a 504 só lê `Papeis`). A ordem entre os PRs não importa: o
  executor roda tudo, pelo número, a cada deploy.
- **A #142 (a 303) já está neste ramo** pelo `fin-so-ver`. Se o ramo do Membros também trouxer o `acesso-papeis-0912`, são
  os mesmos commits e a mescla é limpa.
- **Conflitos esperados** (os dois lados mudam o mesmo trecho):
  - `app/svelte/` (a saída do `front`, com o `carimbo.json`, o `membros.js`, o `comum.js`, o `membros.css` e os arquivos com
    hash): não se resolve à mão. Fica o fonte dos dois lados em `front/`, roda-se `npm run build` e `npm run conferir`, e a
    saída nova vai no commit da mescla.
  - `app/service-worker.js` (a versão do cache) e `api/shared/__tests__/frontCsp.test.js`: ficam as duas mudanças, com uma
    versão do cache nova e maior que as duas.
  - `tools/e2e-localdb/README.md` e `tools/e2e-localdb/rodar.sh`: ficam os dois textos e os dois preparos.
- **Mudam nos dois, mas mesclam sozinhos:** `api/shared/auth.js`, `api/scripts/semear-homologacao.js`,
  `api/shared/__tests__/escopoCatalogos.test.js`, `app/index.html`, `app/modulos/casca.js`, `app/script.js`, `app/style.css`,
  `front/src/comum/tipos.ts`, `tools/e2e-localdb/shim-mssql.js` e `tools/e2e-localdb/worker.js`. Depois da mescla, rodar de
  novo o jest inteiro e os e2e do login e do Financeiro.

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos; conferir "DEPLOY OK"). Sai o
Financeiro novo **inteiro**: as rotas `Fin*` e `MeuDizimoDigital`, as telas, a entrada nova do menu e as mudanças de fora
listadas acima. A entrada "Finanças" volta a abrir as telas antigas, com as tabelas antigas, que o Financeiro novo nunca
regravou.

O banco **fica como está**: a 200 a 212 só acrescentaram, e o código de antes não lê nenhuma tabela `Fin*`. O que foi lançado
no tempo em que o Financeiro novo esteve no ar fica guardado e volta a aparecer se o código voltar. Enquanto o código de antes
roda:

1. **Não excluir no catálogo uma congregação, uma área ou um departamento ou secretaria geral:** cada um tem o centro de custo
   dele (a 200 e a 212), e o catálogo antigo responde com erro 500 à chave estrangeira. Desativar continua funcionando.
2. **A permissão "Conselho Fiscal"** (209) e as 2 regras de aviso do Pix (206 e 211) ficam nos catálogos, sem efeito.
3. **Os papéis (303) não voltam sozinhos com o código.** O código de antes não conhece `financeiro_ver`: o Secretário Geral
   fica **sem ver o Financeiro** e sem a `tesouraria_departamental`, a 096 antiga volta e lhe devolve a
   `tesouraria_departamental` no deploy seguinte, e a `disciplina` continua fora dos papéis abaixo da Geral. Se o responsável
   quiser o Secretário Geral vendo o Financeiro de novo: a Geral devolve `financeiro` ao papel na tela Catálogos › Papéis (ou
   uma migração nova que devolve o que está em `PapeisPermissoesRetiradas`, o plano de volta escrito no cabeçalho da 303). A
   `disciplina` fica fora, como ele decidiu, até o Regimento.
4. **Juntar fichas** (o código de antes) leva para a ficha que fica as linhas `Fin*` da ficha que sai: nada se perde.
5. **O saldo de abertura em grupo:** se houver grupo esperando o Conselho Fiscal
   (`SELECT COUNT(*) FROM dbo.FinSaldosAbertura WHERE GrupoId IS NOT NULL AND Situacao = N'CONSELHO'` maior que 0), o Conselho
   confere ou devolve antes da volta.
6. **Se o PR do Membros tiver mesclado depois**, o revert pede a resolução à mão de `app/svelte/` (refazer o `npm run build`
   do `front/` e conferir com `npm run conferir`) e dos arquivos da seção anterior.

### B. A volta do banco (só se uma migração deixar o banco com defeito)

1. **Primeiro a volta do código (A),** senão o deploy seguinte roda as migrações de novo.
2. **Só a 212:** o script `VOLTA-212`, no cabeçalho da própria migração, uma vez. Só anda se nada foi lançado nos
   departamentos; se já houver, para sem mexer em nada (erro 50212). Provado no LocalDB em 04/12/2026.
3. **A 200 a 211 não têm script de volta:** são tabelas novas que o código de antes não lê; deixá-las é o caminho seguro.
4. **A 303:** a volta é devolver as permissões guardadas em `PapeisPermissoesRetiradas` (item A.3); nada se apagou.
5. **O banco inteiro de volta** (o último recurso, se as tabelas de antes tiverem sido estragadas): a cópia
   `app-db-prod-copia-fin1a-AAAAMMDD` no lugar do banco da produção (`az sql db rename` do banco de agora para outro nome e da
   cópia para `app-db-prod`). Perde-se **tudo** o que entrou depois da cópia, em todos os módulos: só nas primeiras horas.

## Os testes rodados no ramo final (09/12/2026)

| O que | Resultado |
| --- | --- |
| `node --check` nos 87 arquivos `.js` mudados (fora a saída `app/svelte/`) | 0 falhas |
| `front`: `npm run check` e `npm run conferir` | 205 arquivos, 0 erros, 0 avisos; `app/svelte` corresponde ao fonte |
| jest inteiro da `api` | (a preencher) |
| O executor do deploy duas vezes sobre a `cenario-189` com a 300 a 302 | 203 migrações nas duas vezes, sem erro |
| e2e no LocalDB, base `cenario-200` | (a preencher) |
| e2e-303 (base `cenario-189`) | (a preencher) |

A prova das telas no navegador (1.139/1.139 em 04/12) e a do "só ver" (`tools/front-financeiro`, `SO=sover`) foram rodadas
nos ramos de origem; o portão antes da produção roda a bateria inteira sobre o ramo final.

## O tempo real

| Parte | Tempo real | De onde |
| --- | --- | --- |
| #81 a #86 (a 1ª leva) | ver a tabela "O tempo real e os critérios de aceite (N2)" do `financeiro-1a-leva-producao.md` | as notas dos construtores e o `docs/gestao/TEMPO.md` |
| #90 (o escopo tabela por tabela, a parte do Financeiro) | ~0,5 h (estimativa 4 h) | o diário do construtor, 09/12, 16:15 a 16:45 |
| #91 e #142 | o registrado na issue de cada uma | os agentes de cada ramo |
| Este ramo (mesclas, provas e este texto) | (a preencher) | o diário, 09/12, desde 16:48 |

## As linhas do CHANGELOG (para o dia da produção)

- **Finanças novo no ar (1ª leva):** a entrada "Finanças" abre o módulo novo. A Tesouraria Geral cadastra os blocos de recibo
  da gráfica, entrega às congregações e recebe de volta; cada folha mostra o que aconteceu com ela (lançada, cancelada,
  arrancada, extraviada ou que não veio impressa).
- **Lançar dízimos e ofertas (#81):** a congregação lança as folhas do bloco numa planilha, com os totais do mês ao vivo; a
  área e a Geral escolhem a congregação. Ao lançar ou corrigir, só se escolhe quem aparece na procura do dizimista (membro
  ativo, sem pedido de exclusão) (#90).
- **Dízimo por Pix (#82):** o membro informa o Pix em "Meus dízimos"; a tesouraria liga o Pix a uma folha do bloco ou o
  recusa com o motivo, e o membro é avisado.
- **Repasse e recibo (#83):** a congregação manda o repasse para a Geral e a Tesouraria Geral recebe, conta a espécie na hora
  e dá o recibo com o QR; a área acompanha os repasses do mês. O fechamento do mês fica provisório até as despesas da
  congregação entrarem.
- **Caixa único (#84):** o caixa da Tesouraria Geral mostra o livro do dia, a espécie e o Pix em contas separadas, e anota,
  com a foto do comprovante, quando a espécie é levada ao banco e vira Pix.
- **Saldos (#85):** a Tesouraria Geral, a área e a congregação veem quanto cada congregação tem na Geral, como um extrato sem
  mês; os saldos de abertura de 31/12/2026 são lançados pela Tesouraria Geral com o comprovante e valem quando a maioria do
  Conselho Fiscal confirma.
- **Departamentos e secretarias (#86):** a Tesouraria Geral lança as entradas e as saídas de cada departamento e secretaria
  geral (com a nota na saída), o livro de cada um mostra o saldo, e o Conselho Fiscal confere o saldo de abertura dos 8 de
  uma vez.
- **Finanças, quem só consulta (#142):** o Secretário Geral passa a só consultar o Financeiro: vê todas as telas, sem os
  botões de lançar, pagar e fechar; o Presidente continua lançando.

## Para quem revisa

- A tabela de cada migração, como foi construída: `docs/plano/financeiro-construcao.md`, seção 2; o plano de volta da 212, no
  cabeçalho dela; o da 303, no cabeçalho dela.
- Os relatórios do portão (bancada privada): partes 3 a 7 (03/12), #86 (03/12), a reconferência da #86 (04/12) e o da #91
  (09/12).
- Ficam para depois do lançamento, já registrados pelo portão (N3 a N8 da reconferência da #86).
