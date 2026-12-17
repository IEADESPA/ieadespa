# Estrutura (#87): a ida à produção (o corpo do pull request)

Preparado em 16/12/2026 pelo construtor, depois do portão de 15/12/2026, que **não aprovou** o ramo (3 BLOQUEIA, 7
IMPORTANTE, 3 MENOR; o relatório na bancada privada). Este texto é o corpo do pull request que leva o ramo
`v10-estrutura-svelte` à `main`. A Estrutura é o 3º módulo do lançamento (Membros, Financeiro e Estrutura).

## O que vai à produção

Fecha a #87 (as rodadas 32 a 37 da Estrutura, com o celular da #163). O módulo novo **Estrutura**, na barra da esquerda:

- **Painel da estrutura:** os números do lugar, os cargos vagos, os termos que faltam e o que precisa da pessoa.
- **Igrejas:** a ficha da congregação (o número, a data de abertura, o endereço com o bairro da lista, o telefone da secretaria, os
  dados conferidos a cada 6 meses) e a ficha da área; os cultos e os pontos de culto (a antiga "Extensão da Tenda": o dia, a hora, o
  responsável, mudar de casa e encerrar com data); o mapa (os membros por bairro e, para quem vê o cadastro, a casa de cada um).
- **Diretoria:** a diretoria e os cargos de cada lugar (pôr no cargo, "O 2º passa a 1º", o cargo vago e a causa), os acessos dos
  cargos (quem ainda não aceitou o termo, com "Lembrar"; o acesso sem cargo, só pela Geral), os termos de posse (o aceite com a senha
  da pessoa, no celular ou no balcão; o PDF com o QR; os termos guardados por ano) e, para o Presidente e o Secretário Geral, os
  termos para assinar em lote.
- **Só a Geral:** a agenda padrão (com a regra das ceias gerais), os modelos do termo (e o "+ Modelo novo"), os perfis de acesso de
  cada cargo, os bairros da cidade, as áreas e os números (a congregação nova, mudar de área e fechar com data), e a virada do ano.
- **O acesso pelo cargo:** o mandato que vale hoje, com o termo aceito e 90 dias de membro, dá os módulos do perfil do cargo.
- Fora do módulo: o site de cada congregação mostra os cultos da agenda; a página pública **Conferir termo** (`api/ConferirTermo`)
  confere o QR do PDF; a rotina das 7h da Estrutura (`api/EstruturaRotina`, chamada por `.github/workflows/rotinas-diarias.yml`).

### As correções do portão de 15/12

| Achado | O que mudou | Commit |
| --- | --- | --- |
| B-1 | A `main` de 15/12 no ramo; o site lê o dirigente com `acessoVigente` (a #157 não volta) | `75abe56a` |
| B-2 | A medida cautelar que suspende o acesso fecha também os mandatos da Estrutura (o motivo "tirado") | `a37f126b` |
| B-3 e I-1 | Ninguém põe a si mesmo num cargo (a posse, a subida, o acesso sem cargo e a virada); fica a regra da r36 | `88e0fef8` |
| I-2 | Pôr no cargo, "O 2º passa a 1º" e a virada pedem a confirmação reforçada (428) | `efa0dfaa` |
| I-3 | O pastor de área, pelo cargo, só vê o cadastro (`pessoas_ver`, a decisão do #147) | `58e6a24a` |
| I-4 | O mapa mostra cada membro só a quem vê o cadastro daquele lugar (`pessoas` ou `pessoas_ver`) | `cff814f1` |
| I-5 | O termo guarda o CPF mascarado; Meus dados traz os cargos e os termos; a exclusão LGPD tira o CPF e o endereço do termo; o termo se apaga 5 anos depois do fim do mandato | `e91e9d6c`, `ba7d6563`, `80117263`, `512e859e` |
| I-6 | O inventário de dados e a matriz de acesso com as tabelas da Estrutura | na bancada privada |
| I-7 | Este texto, o manual e o tempo na issue | `f1fc33df` |
| M-1 | O perfil salvo derruba as sessões de quem está no cargo numa consulta só, e grava os módulos num INSERT só | `effa6b5d` |
| M-2 | "Órgãos" e "Catálogos" no menu do módulo só para a Geral (a casca v122) | `a4cf4985` |
| M-3 | O botão "Salvar o perfil" fica; anotado em "Para conferir" | `19db1fda` |
| Provas | O e2e-440 (o B-2, a prova R5 do revisor) e os roteiros 401 e 434 com as regras de 15/12 | `c5379327`, `8ebb9323` |
| Mescla | A `main` de 16/12 (a 191 e o celular) e a conta de Belém só no `dataBrasilia.js` | `341c29df`, `e771b24f` |

### As correções da reconferência de 16/12

O relatório: 0 bloqueia, 3 importantes e 6 menores; os 13 achados de 15/12, todos resolvidos.

| Achado | O que mudou | Commit |
| --- | --- | --- |
| R-1 | Enquanto a pessoa tiver a medida cautelar que suspende o acesso, **só a Geral** a põe num cargo (pôr e subir; o sem cargo e a virada já eram só da Geral). O dirigente e a área veem "Só a Geral pode pôr esta pessoa em cargo.", sem o motivo | `4d8498df` |
| R-2 | A Minha vida tolera a resposta sem lista e sem cargos (as provas do Membros e do Financeiro de volta ao verde) | `384012ea` |
| R-3 | A `main` de 16/12 de novo (`f07b4e11`: as decisões no `MUDANCAS.md`) | `cc470761` |
| M-1 | A migração 402 não recria o termo que a guarda de 5 anos apagou (o deploy roda todas as migrações a cada vez) | `5b961e24` |
| M-2 | O manual: o "só ver" do pastor de área é fixo no cargo; a medida cautelar e o "só a Geral" | `b7b61778` |
| M-3 | Os comentários da guarda de 5 anos e do Subir | `f6085834`, `a4f5c31d` |
| M-4 | Este texto: as 230 migrações e as provas do Membros e do Financeiro | este commit |
| M-5 | A suspensa continua a entrar como membro (os próprios dados, direito da LGPD), sem função de liderança: fica como está (o `MUDANCAS.md` de 16/12) | — |
| M-6 | O corpo da #87 (o tempo real e o estado dos critérios); o `TEMPO.md` é do coordenador | na issue |
| Suspeita | O endereço com quebra de linha (a célula de duas linhas da planilha): o termo o junta numa linha só, e a exclusão LGPD o tira inteiro, também no texto já guardado | `d841e16c` |

**A guarda de 5 anos (I-5).** O desenho aprovado (r35-guardados) promete: "Depois dos 5 anos, o termo se apaga, e fica só o registro de
que existiu". O passo 4 da rotina das 7h apaga o termo do mandato que acabou antes de 1º de janeiro de 5 anos atrás (em 01/01/2033, os
de 2027, que a tela mostra "guardados até 2032"), até 500 por dia. O mandato fica (o histórico dos cargos) e a trilha encadeada
(`AuditLog`, `TERMO_APAGADO_GUARDA`) guarda o protocolo, o mandato e o ano, nada da pessoa. É a única exceção ao "nunca expurgo
automático" de `api/shared/retencao.js` (anotada lá). O prazo continua "a conferir com o advogado"; o primeiro caso real é em 2033.

**A exclusão LGPD (I-5).** A CHECK da 402 não deixa o termo aceito sem texto. Por isso a exclusão reescreve a qualificação ("CPF nº
eliminado a pedido do titular (LGPD), residente em endereço eliminado a pedido do titular (LGPD)") e grava o resumo do texto novo; o
resumo do aceite continua na trilha (`ACEITO`). A página do QR segue dizendo que o termo vale.

## Antes de mesclar (as condições)

1. **A `main` mesclada no ramo** (feito em 16/12, `341c29df`: a ponta `e3b8f500`, com os PRs #170, #171, #173 e #174 e a migração
   **191**, `191_vinculos_do_autoatendimento.sql`, da #144). Os gerados (`app/svelte` e o carimbo) foram refeitos pelo build; a casca
   subiu para a v123; a guarda da #161 (a conta de Belém só no `dataBrasilia.js`) pegou seis cópias da Estrutura, já trocadas
   (`e771b24f`). De novo em 16/12, depois da reconferência (`cc470761`: a ponta `f07b4e11`, só o `MUDANCAS.md`), e depois da
   reconferência 2 (`e9b9bb29`: a ponta `62a2a229`, com o PR #175, a regra da base do teste de tela; nenhum arquivo de `api/`, `app/`,
   `front/` ou `sql/`; check 323 arquivos 0/0 e conferir ok). Se a `main` andar de novo antes do merge, repetir: mesclar, build,
   check, conferir, jest e a prova do celular.
2. **A base do teste de tela trocada neste PR** (o C-1 da reconferência 2; os passos 1 a 5 do `tools/csp-e2e/README.md`). O ramo muda o
   `app/` (as telas da Estrutura e a casca), então a base (`tools/csp-e2e/base/commit.txt`, hoje `a555037b`, a da produção) tem de
   apontar para a versão deste ramo antes do merge, senão o teste de tela volta a ficar vermelho na `main`.
   - Passo 1 feito em 16/12: a execução **nº 190** (`gh run view 49834212183`), disparada no ramo depois da mescla `e9b9bb29`
     (cerca de 1h30).
   - Passo 2 feito em 16/12: a 190 deu 1.095 ações com divergência no notebook e 164 no celular, **todas da mudança**:
     - +4 nós em toda tela: os pontos de montagem novos do `index.html` (`#estruturaMenuRaiz`, `#mvTermo`, `#estruturaRaiz` e o
       divisor da aba Catálogos). São 977 ações no notebook e 154 no celular só com isso.
     - O cartão "Estrutura & Territórios" virou "Estrutura" (o desenho aprovado). A ação `geral:21` não acha mais o cartão, e as 67
       ações que passavam por ele quebram no passo 1.
     - O cartão "O meu acesso no sistema" na Minha vida: +1 botão, +11 nós e as chamadas a `/api/termos-posse/meu-acesso` e `/meus`.
     - **0 violação de CSP**. **Nenhum erro de script** na versão nova: nenhuma linha "erros" nos dois relatórios.
     - As 3 falhas do equipamento são o tempo esgotado do protocolo (`geral:590`, `membro:180` e, no celular, `membro:201`), como
       nas execuções de antes.
   - Passos 3 e 4 feitos: a base foi para `a4f5c31d` (`git log -1 --format=%H -- app`, "base certa" conferido), no commit
     `6f14714a`.
   - Passo 5: a execução **nº 191** (`gh run view 49852292809`) **passou**: computador 1.095 ações iguais e celular 164 iguais,
     0 com divergência, 0 violação de CSP (as falhas do equipamento são o tempo esgotado do protocolo, como antes). **Condição
     cumprida.**
3. O portão antes da produção aprova o ramo final: **aprovado** na reconferência 2 de 16/12 (`fd71a3c1`).
4. O OK dele.
5. Ninguém no meio de um deploy (`gh run list`), e a cópia do banco tirada (abaixo).

## A cópia do banco antes (passo a passo, na hora do merge)

O merge do PR dispara o deploy, e as migrações rodam **antes** da publicação do código (`Executar Migrações SQL` e depois
`Build And Deploy`, no fluxo "Governanca - CI/CD"). A cópia se tira antes de apertar o merge:

```bash
export AZURE_CONFIG_DIR="$HOME/.azure-ieadespa"
date -u +%Y-%m-%dT%H:%M:%SZ          # anotar no PR: a hora de antes (serve também para a restauração a um ponto no tempo)
az sql db copy --resource-group ieadespa --server srv-app-sql --name app-db-prod --dest-name app-db-prod-antes-estrutura
az sql db show --resource-group ieadespa --server srv-app-sql --name app-db-prod-antes-estrutura --query status   # esperar "Online"
```

- Só depois de "Online" se aperta o merge. A cópia fica 7 dias e depois se apaga
  (`az sql db delete ... --name app-db-prod-antes-estrutura --yes`): é um banco Basic a mais na conta enquanto existir.
- Reserva: a restauração a um ponto no tempo (os últimos 7 dias), pela hora anotada (`HOMOLOGACAO.md`).
- **Antes do merge, conferir na cópia** (a suspeita do portão sobre a 412): os nomes das áreas e os números que a 412 vai tirar deles
  não podem repetir (`SELECT Nome FROM Areas WHERE Nome LIKE N'Área [0-9]%'`). Se dois nomes derem o mesmo número, o índice único
  `UX_Areas_Numero` recusa a migração e o deploy para antes do código (nada se perde; corrige-se o nome na tela e o deploy seguinte
  completa).

## As migrações, na ordem

O executor do deploy (`api/scripts/executar-migracoes.js`) roda **todas** as `sql/migrations/NNN_*.sql` em cada deploy, na ordem do
número; cada uma é idempotente. A Estrutura traz **14 migrações novas**: a 400 a 402, a 410 a 414 e a 430 a 435. Rodam pela 1ª vez
depois da 303 e antes da 500. As da `main` (até a 506, com a 191 depois da mescla da condição 1) são **idênticas às da `main`**: o ramo
não muda nenhum arquivo de `sql/` que já existe nela.

| Migração | O que cria ou muda | Toca fora das `Estrutura*`? |
| --- | --- | --- |
| 400 | `EstruturaCargos` (a lista fixa da Geral), `EstruturaMandatos` | `Congregacoes`: `Numero`, `AbertaEm`, `Telefone`, `DadosConferidosEm`, `DadosConferidosPor`; `ExtensoesTenda`: `DiaSemana`, `Hora`, `ResponsavelMembroId` (colunas novas, vazias) |
| 401 | o motivo `VENCIDO` na CHECK de `EstruturaMandatos` | não |
| 402 | `EstruturaTermoModelos` (os 7 modelos), `EstruturaCargos.TermoModelo`, `EstruturaTermos` (o termo pendente dos mandatos que já existem) | não |
| 410 | a agenda: `EstruturaAgendaVersoes`, `EstruturaAgendaCultos`, `EstruturaAgendaDomingos`, `EstruturaCeiasGerais`, `EstruturaAgendaPedidos`, `EstruturaCultosAcrescentados` | não |
| 411 | `EstruturaBairroPedidos` | `MembroReferencia`: `PontoLat`, `PontoLng`, `PontoEndereco`, `PontoEm`, `PontoPor` (vazias); `Bairros.Rural` (0) |
| 412 | `EstruturaNumeroPeriodos`, `EstruturaMudancas`, `EstruturaMembrosJuntados`; os motivos e o índice do mandato aberto | `Areas.Numero` (com o número tirado do nome "Área N" e o índice único); `Congregacoes`: `FechadaEm`, `JuntadaAId`; `ExtensoesTenda.BairroId`; **`VinculoCongregacaoArea`**: fecha o vínculo aberto que não bate com a área de hoje, abre o "desde sempre" de quem não tem, a CHECK das datas e o índice único do aberto |
| 413 | — | `Congregacoes.BairroId` (já escolhido quando o bairro escrito bate com a lista); `ExtensoesTenda`: `EnderecoAntes`, `EnderecoMudouEm`, `EncerraEm`, `EncerradoPor` |
| 414 | `EstruturaCeiaRegras`; em `EstruturaCeiasGerais`, `RegraId`, `Mes`, `MovidaEm`, `TrocadaPelaRegra` (a CHECK do sábado sai) | não |
| 430 | `EstruturaPerfis` (as marcas de partida da r36) | não |
| 431 | — | uma linha em `NotificacaoRegras` (o lembrete do termo, sem detector na rodada horária) |
| 432 | dois cargos fora da lista ("Outras funções com acesso"); `EstruturaMandatos.PerfilCargoId` e `MotivoDoAcesso` | não |
| 433 | `EstruturaMandatos.SubiuDeMandatoId`; o motivo `CARTA_MUDANCA` | não |
| 434 | `EstruturaTermoModelos.CriadoEm` e `CriadoPor`; o nome do modelo não repete | não |
| 435 | `EstruturaMandatos.NaoContinua` | não |

Nenhuma grava em `Funcionalidades` nem em `Papeis`, e nenhuma apaga coluna ou dado que já existia. Se uma migração falhar no deploy, o
código novo não sobe (as migrações vêm antes da publicação) e o que já rodou fica, inofensivo para o código de antes; o deploy
seguinte completa. **Todas rodam duas vezes sem erro**: no portão de 15/12, as 224 de então, num banco vazio, pelo executor do deploy;
na reconferência de 16/12, o revisor refez com as **230** depois da mescla da condição 1 (230 × 2, sem erro). Depois disso só a 402
mudou (o M-1: uma condição a mais no preenchimento), e o `e2e-439` a roda de novo sobre a base com todas as outras.

## O plano de volta

### A. A volta do código (o caminho normal, se a tela ou a regra der defeito)

`git revert -m 1 <commit do merge>` na `main`, por pull request, e o deploy (~10 minutos). Sai a Estrutura **inteira**: o módulo, as
rotas `api/Estrutura*` e `api/ConferirTermo`, o passo da rotina das 7h, o acesso pelo cargo, os cultos da agenda no site e as
mudanças nas rotas comuns (`MeusDadosLGPD`, `ExecutarExclusaoLGPD`, `GestaoMedidasCautelares`, a entrada). O Membros e o Financeiro
continuam no ar.

O banco **fica como está**: as 14 migrações só acrescentam, e o código de antes não lê as tabelas e as colunas novas. Enquanto o
código de antes roda:

- **Quem entrava só pelo cargo** (sem papel em Permissões) deixa de ter aquele acesso na próxima entrada (ou quando a sessão vencer): a Geral dá o papel em
  Permissões, como antes da Estrutura.
- Os vínculos de área (`VinculoCongregacaoArea`) que a 412 acertou ficam acertados (o código de antes não depende deles).
- Os mandatos e os termos de posse ficam guardados (dado pessoal). Se a volta virar definitiva, uma migração própria apaga os termos e
  os pontos das casas, com o sim dele (a guarda de 5 anos sai junto com o código).

### B. A volta do banco (só se uma migração estragar um dado de antes)

Restaurar a cópia `app-db-prod-antes-estrutura` no lugar da produção (ou a restauração a um ponto no tempo pela hora anotada), **com
a volta A junto**. Perde-se tudo o que se gravou depois do merge (os lançamentos, os cadastros e os termos daquele intervalo): é o
último recurso. As únicas migrações que mudam dado que já existia são a 412 (`Areas.Numero` e `VinculoCongregacaoArea`) e a 413
(`Congregacoes.BairroId`); as três se refazem pela tela.

## Para conferir (o que difere do aprovado, de propósito)

- **O menu do módulo (M-2):** o desenho r36 não tem "Órgãos" nem "Catálogos". A congregação e a área veem só o menu aprovado; a Geral
  continua com os dois embaixo, porque é lá que ela cadastra os órgãos, encerra as cadeiras antigas e cuida dos catálogos dos níveis.
- **O botão dos perfis (M-3):** o aprovado diz "Salvar com o meu PIN"; o construído diz **"Salvar o perfil"**. O PIN deixou de existir
  em 08/12 (o login com uma senha só); quando faz mais de 10 minutos da última confirmação, o servidor pede que a pessoa confirme de novo
  quem é (a confirmação reforçada).

**As decisões da coordenação que diferem do aprovado** (o portão de 15/12 e a reconferência de 16/12; o `docs/gestao/MUDANCAS.md`).
Foram tomadas pela regra de não perguntar caso de borda; **você pode rever cada uma** aqui no PR:

- **O mapa:** o desenho mostra cada membro no mapa da congregação. O construído mostra o ponto, o nome e a casa de cada membro só a
  quem vê o cadastro daquele lugar; quem tem só a Estrutura vê o mapa com os números por bairro, sem os membros, e a tela diz por quê
  (LGPD).
- **O pastor de área só vê** o cadastro das congregações da área, pelo cargo (a decisão do #147). Quem cadastra e corrige é a
  secretaria. Esse "só ver" é fixo no cargo.
- **A confirmação reforçada:** pôr no cargo, "O 2º passa a 1º" e mandar os termos da virada pedem que a pessoa confirme de novo quem
  é, como o perfil e o acesso sem cargo já pediam.
- **Ninguém põe a si mesmo num cargo** (pôr, subir, sem cargo e virada); fica a regra da r36 de quem põe.
- **A medida cautelar:** enquanto a pessoa tiver medida cautelar com o acesso ao sistema suspenso, **só a Geral** a põe num cargo; o
  dirigente e a área veem "Só a Geral pode pôr esta pessoa em cargo.", sem o motivo. A pessoa continua a entrar como membro, para ver
  os próprios dados. **Atenção (m-3 da reconferência 2): essa trava não tem fim.** A medida não tem "levantar" no sistema, então ela
  vale mesmo depois de o relatório concluído e mesmo depois de a Geral repor a pessoa: nos anos seguintes, o dirigente continua sem
  poder pôr nem subir essa pessoa; só a Geral.
- **O termo apagado aos 5 anos:** o desenho (r35-guardados) promete que o termo se apaga depois dos 5 anos; o sistema apaga sozinho, na
  rotina das 7h, o termo do mandato que acabou antes de 1º de janeiro de 5 anos atrás, e guarda na trilha só que ele existiu. É a única
  exceção ao "nunca apagar sozinho" do sistema; o prazo de 5 anos continua "a conferir com o advogado".

## Os testes

Rodados em 16/12, depois das correções da reconferência e da mescla da `main` (ponta `cc470761`):

- **O front:** `npm run check` 323 arquivos, 0 erros e 0 avisos; `npm run conferir` ok (carimbo `edcee9b8c7aa`, 28 arquivos).
- **O jest inteiro da `api`:** 316 suítes, **9.612 testes**, todos verdes (em 15/12: 307 e 9.532). Cada caso novo foi visto falhando
  antes da correção: o I-5 (o `estruturaTermoLgpd` e os testes da exclusão, dos meus dados e da rotina), o M-1 de 15/12 (o
  `estruturaPerfisDb` e o `sessaoRevogavel`), o M-2 de 15/12 (o `estruturaMenuAntigo`), a guarda de Belém da #161 (6 achados
  antes da troca) e, da reconferência, o R-1 (o `estruturaMedidaCautelar`, 3 de 5 caindo), o M-1 (o `estruturaMigracao402`, 2 de 3) e
  o endereço com quebra de linha (2 casos novos do `estruturaTermoLgpd`).
- **Os e2e no LocalDB `psc8`:** os 22 roteiros da Estrutura (400 a 438) **1.802/1.802**; com o `439` (32/32), o `440` (19/19), o
  `157` (35/35) e o `506` (53/53), são 26 roteiros e **1.941/1.941**. Todos na base `cenario-435`, a mesma do portão, menos o
  `400`, que roda a migração 400 na base dele (`cenario-400`, 44/44). As bases antigas citadas no cabeçalho de alguns roteiros não
  têm a migração 434 (o `CriadoEm` dos modelos do termo).
- **As provas de navegador** (Edge com `--disable-gpu`): a do celular da Estrutura (360, 390, 412 e 1280 px) **293/293**; a do
  Membros no celular **528/528** e a da fila de cadastros **32/32**; as 25 do Financeiro (`tools/front-financeiro/navegador.js`)
  **2.434/2.434**. Antes do R-2, a do Membros no celular dava 525/528.
- **As provas na versão de antes:** o `e2e-439` (o I-5) falha no 1º caso na `cff814f1`, e a seção nova (e), a 402 de novo depois da
  rotina, dá 30/32 antes do M-1; o `e2e-440` (o B-2, a prova R5 do revisor) dá 12/15 antes do `a37f126b` (ela entra de novo como 2º
  tesoureiro), e a seção nova (repor a suspensa: só a Geral) dá 16/19 antes do R-1 (o N1 do revisor: o dirigente repunha a
  tesoureira, 201).
- **Os roteiros `401` e `434`** esperavam as regras de antes das correções de 15/12 (a frase de quem põe o dirigente e o "pessoas" do
  pastor de área); foram acertados para o I-1 e o I-3.

## As linhas do CHANGELOG (para o dia do merge)

```markdown
- **Estrutura (#87), o módulo novo:** cada congregação e cada área ganha a sua ficha (o número, o endereço com o bairro da lista, o
  telefone da secretaria), os cultos e os pontos de culto, o mapa dos membros por bairro e a diretoria com os cargos. Quem põe no
  cargo é quem tem a Estrutura naquele lugar, nunca a si mesmo, e confirma com a senha. A pessoa aceita o termo de posse com a senha
  dela (no celular ou no balcão); o Presidente e o Secretário Geral assinam em lote, e o QR do PDF confere que o termo é verdadeiro.
- **O acesso pelo cargo:** com o termo aceito e 90 dias de membro, o cargo dá o acesso do perfil dele (Membros, Financeiro e
  Estrutura), que a Geral ajusta em Perfis de acesso; o pastor de área só vê o cadastro. O acesso acaba sozinho no fim do mandato.
- **Só a Geral:** a agenda padrão e a regra das ceias gerais, os modelos do termo, os bairros da cidade, as áreas e os números, a
  congregação nova, mudar de área e fechar com data, e a virada do ano dos dirigentes e dos pastores de área.
- **O site:** cada congregação mostra os cultos da agenda.
- **LGPD:** o termo de posse guarda o CPF mascarado e se apaga 5 anos depois do fim do mandato; "Meus dados" traz os cargos e os
  termos da pessoa; o mapa mostra a casa de cada membro só a quem vê o cadastro; a medida cautelar que suspende o acesso tira também
  o acesso pelo cargo, e enquanto ela existir só a Geral põe a pessoa num cargo.
```

## O manual

[`docs/manual/estrutura/README.md`](../manual/estrutura/README.md): o que cada nível faz na Estrutura, o termo de posse, o acesso pelo
cargo e o que a LGPD guarda e apaga.

## O tempo

Estimado: 80 h. Real (pelos diários dos agentes, até 16/12): ~50 h, com as correções da reconferência; o detalhe na issue #87.
