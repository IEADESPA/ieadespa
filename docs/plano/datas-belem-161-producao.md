# As datas no dia de Belém, 15/12: a ida à produção (o corpo do pull request)

Preparado em 15/12/2026. Este texto é o corpo do pull request que leva o ramo `datas-belem-161` à `main`. Ele fecha a #161, "Datas:
o resto das contas em UTC e as cópias do dia de Belém", que ficou de fora da #157 (11/12).

As Functions e o banco rodam no horário de Londres (UTC). Das 21h à meia-noite de Belém, o servidor já está no dia seguinte. A #157
pôs o fim do acesso no dia de Belém. Aqui vai o resto que a issue apontou: o menor da crise, o mandato das cadeiras, o prazo da
recertificação e as cópias da conta de Belém espalhadas pela `api`.

**Sem migração:** nenhum arquivo novo em `sql/migrations/`, e o banco não muda. Não precisa da cópia do banco antes.

**A casca e as telas não mudam:** nada em `app/` nem em `front/`. Só a `api` e os testes.

**A ordem dos PRs.** O ramo saiu da `main` de 15/12 (`4a06962c`). Conferido com `git merge-tree` em 15/12:

- com a `main`: entra sem conflito;
- com a 2ª leva do Financeiro (`producao-financeiro-2a`), o lote (`fin-lote-155`) e o celular do Membros (`celular-membros-163`):
  entra sem conflito, em qualquer ordem. A guarda nova (abaixo) também passa no resultado de cada uma dessas mesclas.

## O que vai à produção

Fecha #161.

| Commit | O que traz |
| --- | --- |
| `7bd12075` | `api/shared/dataBrasilia.js` com o dia e a hora de Belém de um instante, o instante da hora que a tela manda e o dia de uma coluna no SQL; o menor da crise, o mandato, o prazo da recertificação e as 18 cópias passam a perguntar a ele |
| `55c2dce7` | o roteiro `e2e-161` contra o SQL Server de verdade, com o relógio às 21h, 23h59 e 00h00 |
| `7a1ac530` | as correções do portão de 15/12: a guarda sem diferenciar maiúscula de minúscula, as 6 cópias que ela não via (`DATEADD(hour, -3, …)`) e o fim do mandato no dia de Belém também nas comissões e na AFM |

O que muda para quem usa:

- **Crise: o aviso a quem fez 18 anos.** O aviso da crise não vai ao menor de idade. Quem faz 18 anos à meia-noite passava a
  recebê-lo às 21h da véspera. Agora, só a partir da meia-noite de Belém.
- **As cadeiras dos órgãos (Assembleia, CLI, Diretoria, Conselho Fiscal).** O mandato que termina num dia aparecia como "mandato
  vencido" desde as 21h desse dia. A cadeira criada à noite, sem data, começava no dia seguinte, e o mandato terminava um dia
  depois. A cadeira encerrada à noite ficava encerrada no dia seguinte. Agora, tudo no dia de Belém.
- **A recertificação de acesso.** O prazo criado entre 21h e meia-noite caía um dia depois do certo. Agora conta do dia de Belém.
- **Quem lê a cadeira (as comissões e a AFM).** A composição das comissões e os caminhos de quem compõe a CLI liam o fim do
  mandato no dia UTC: às 21h do último dia, a pessoa já saía delas, enquanto a tela das cadeiras ainda a mostrava. Agora, as três
  no dia de Belém.
- **As cópias da conta.** Vinte e quatro lugares faziam a conta de Belém por conta própria (o "menos 3 horas"), cada um do seu
  jeito: 18 na primeira passada e 6 que o portão de 15/12 achou, escritas em minúsculas. Faziam certo; agora todos perguntam ao
  `dataBrasilia.js`, e o resultado não muda. São a linha do tempo da ficha, as saídas do rol, o abandono, as credenciais (também
  o "maior de 18" da emissão em lote), o check-in infantil, o discipulado, o juntar fichas, a mediação, a enquete que fecha
  sozinha, o seminário, o pedido de oração no boletim, o pagamento de voluntário, a crise, o "onde serve", as Cartas de Mudança
  e o ano sob tutela do PSC.

**Não entram:**

- **O Financeiro** (`api/shared/fin*.js`: `finAbertura`, `finCaixa`, `finLancamentosDb`, `finSaldosDb`, `finBlocos`, `finBlocosDb`,
  `finMuralDb` e `finRateioDb`). As cópias de lá fazem a conta certa. Ficam para depois da 2ª leva, que está na conferência em outros ramos. A guarda deixa esses
  arquivos de fora, com o motivo escrito.
- **O "hoje" em UTC de outros módulos.** Cerca de 33 arquivos ainda cortam o dia em UTC dentro do SQL
  (`CAST(SYSUTCDATETIME() AS DATE)`), e cerca de 20 no JavaScript (`new Date().toISOString().slice(0, 10)`). Estão em módulos
  quietos até o lançamento: disciplina, reuniões, projetos, EBD, patrimônio e outros. A #161 não os listava; ficam para a #167
  (as das comissões e da AFM que leem a cadeira entraram aqui, pelo portão de 15/12).
- **A migração 122** (só conferida). Ela roda em todo deploy, porque o executor roda todas as migrações. Só age se não houver
  **nenhum** administrador Global vigente. Pela conta em UTC, das 21h à meia-noite do último dia de acesso do único
  administrador Global, ela o veria como vencido. Nesse caso, devolveria o escopo Global aos cargos de Presidente e Secretário
  Geral, que já são o alcance natural deles. Nenhum dado depende disso. Uma migração antiga nunca se edita, e a chance é
  remota. Fica como está.

## A guarda

O teste `api/shared/__tests__/dataBrasilia.test.js` lê todos os arquivos da `api`. Ele falha se algum, fora o `dataBrasilia.js` e
o Financeiro, voltar a fazer a conta de Belém por conta própria (o "menos 3 horas" ou o "-03:00"), com maiúscula ou minúscula
(o SQL aceita as duas; desde o portão de 15/12). Também falha se o menor da crise, o mandato ou quem lê a cadeira (as comissões e
a AFM) voltarem a cortar o dia em UTC. É o mesmo molde do `vigenciaBelem.test.js` da #157.

## Antes de mesclar (as condições)

1. **O portão antes da produção** (o revisor, uma passada neste ramo).
2. **O OK dele.**
3. Ninguém no meio de um deploy (`gh run list`). **Sem cópia do banco:** não há migração. Por cuidado, anotar no PR a hora de
   antes (`date -u +%Y-%m-%dT%H:%M:%SZ`), que serve à restauração a um ponto no tempo.

## Depois de publicar

1. `bash tools/conferir-deploy.sh`: vale só "DEPLOY OK" na última linha.
2. Nada muda na tela, e não há o que recarregar.

## O plano de volta

**A volta do código** (o único caminho, porque o banco não muda): `git revert -m 1 <commit do merge>` na `main`, por pull
request, e o deploy (~10 minutos). Enquanto o código de antes roda:

1. quem faz 18 anos volta a receber o aviso da crise às 21h da véspera;
2. o mandato volta a vencer às 21h, e a cadeira criada ou encerrada à noite volta a cair no dia seguinte;
3. o prazo da recertificação criado à noite volta a cair um dia depois;
4. as comissões e a AFM voltam a tirar a pessoa às 21h do último dia do mandato;
5. as 24 cópias voltam, com o mesmo resultado de hoje.

As datas gravadas enquanto este código esteve no ar (o início e o fim de uma cadeira, o prazo de uma recertificação) já estão no
dia certo de Belém. A volta não as desfaz e não precisa desfazer.

**A volta do banco:** não há o que voltar.

## Os testes rodados (15/12/2026, no código final `55c2dce7`)

Os e2e rodaram no LocalDB `psc8`, no banco próprio `ieadespa_d161`, com a trava da `psc8` (pega às 11h37 e solta às 11h41), na
base `cenario-prod-membros` (a mesma da #157).

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 255 suítes, **8.550/8.550** |
| `dataBrasilia.test.js` (as funções com o relógio às 21h e às 23h59, e a guarda) | **8/8**. Antes: as funções não existiam; a guarda achou as 18 cópias e o dia UTC na crise e nos assentos |
| o mandato com o relógio (`escopoGovernanca.test.js`) | passa. Antes: o mandato que termina hoje aparecia vencido às 21h |
| o prazo da recertificação com o relógio (`compliance.test.js`) | passa. Antes: 03/01/2027 em vez de 02/01/2027 |
| e2e-161 (o menor da crise, o mandato e o `diaBrasiliaSql`, às 21h, 23h59 e 00h00) | **20/20**. No código de antes, 11/17: o menor recebia o aviso às 21h e às 23h59, e o mandato andava um dia |
| e2e-157 (o fim do acesso no dia de Belém, com a crise) | **35/35** |
| e2e-506 (o "só ver" do cadastro e a linha do tempo da ficha) | **53/53** |
| e2e-153-154 (a trava que não vem) | **17/17** |

**Depois das correções do portão (15/12/2026, à tarde)**, no LocalDB `psc8`, banco próprio `ieadespa_v161`, com a trava da `psc8`, na mesma
base:

| O que | Resultado |
| --- | --- |
| jest inteiro da `api` | 255 suítes, **8.552/8.552** |
| `dataBrasilia.test.js` | **10/10**. Com a guarda nova e o código de antes: ela achou as 6 cópias em minúsculas, e o caso novo achou o dia UTC nas comissões e na AFM |
| `pscCobranca.test.js` (o texto do ano sob tutela) | **11/11**, sem diferenciar a caixa |
| e2e-161, com a parte 4 nova (a Comissão de Ética e os caminhos na CLI às 21h, 23h59 e 00h00) | **28/28**. Sem a correção das comissões e da AFM: 24/28 (às 21h e às 23h59 a pessoa já saía) |
| e2e-93 (o juntar fichas, que usa o dia de Belém da junção, do desfazer e da marca) | **117/117** |
| e2e-153 (o processar das Cartas de Mudança) | 16/18, **igual sem a troca**: o roteiro para antes do processar, no telefone repetido da base (é de antes do #108, não deste ramo). A troca das cartas é a mesma expressão, só com `HOUR` em maiúsculas, provada no SQL Server pela parte 3 do e2e-161 |

A `main` de hoje (com a 2ª leva) não tem outra cópia em minúsculas fora do Financeiro: a guarda nova passa na mescla.

## O tempo real

A estimativa era de 1,5 h. O tempo real foi de ~0,4 h (das 11h13 às 11h46 de 15/12, sem os ~10 minutos da mescla e da correção do
Financeiro, que entraram no meio), pelos horários do diário e dos commits.
As correções do portão (15/12, à tarde): ~0,3 h (das 16h00 às 16h20), com os e2e na `psc8`. Total: ~0,7 h.

## As linhas do CHANGELOG (para o dia da produção)

No dia do merge, numa seção com a data e "As datas no dia de Belém (PR #N).":

- **Crise:** quem faz 18 anos passa a receber o aviso da crise à meia-noite do aniversário, no horário de Belém (antes, às 21h da
  véspera).
- **Órgãos, as cadeiras:** o mandato vale até a meia-noite do último dia, no horário de Belém, e a cadeira criada ou encerrada à
  noite fica com a data do próprio dia (antes, às 21h o mandato já aparecia vencido e as datas da noite caíam no dia seguinte). As
  comissões e a CLI contam a pessoa até o fim do último dia do mandato, como a tela das cadeiras.
- **Recertificação de acesso:** o prazo criado à noite conta do dia de Belém (antes, caía um dia depois).
