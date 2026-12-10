# FASE 10 em uma página (resumo para começar o dia)

Estado em **10/12/2026**. O plano completo, refeito nesta data com o que de fato aconteceu, está em
[`fase-10-experiencia-design-performance.md`](fase-10-experiencia-design-performance.md); as decisões rodada a rodada,
no registro [`fase-10-registro-ate-02-12-2026.md`](fase-10-registro-ate-02-12-2026.md). As tarefas estão no backlog
([`../gestao/BACKLOG.md`](../gestao/BACKLOG.md)) e as datas, no [`../PROJETO.md`](../PROJETO.md) e no
[plano até 01/01](plano-ate-01-01-2027.md). Este resumo é atualizado a cada marco.

## O objetivo

**01/01/2027: a Igreja trabalhando no sistema próprio**, com o Membros (todo o povo importado do sistema pago) e a
entrada do dinheiro no Financeiro. A Estrutura e Configurações no fim de janeiro; a 2ª leva do Financeiro antes do 1º
fechamento (começo de fevereiro). Até lá, **só esses 3 módulos**; o resto fica quieto.

## Os marcos

| Data | Marco |
| --- | --- |
| 10/12 | ✔ O Membros na produção (PR #145) e o Financeiro, 1ª leva, na produção (PR #150) |
| 11 a 13/12 | O pacote do Membros (#143, #149, #110, #147, #148, #153, #154, #158) e o lote da gráfica (#155) na produção |
| até 20/12 | **O Financeiro, 2ª leva, na produção** (decisão de 10/12: era 30/01): o rateio por repasse, o tesouro da Geral, o mural e o QR, os relatórios, o contador, Minhas contribuições e o fechamento pelo Conselho Fiscal |
| 20/12 | O congelamento do que vai no dia 1º: só correção |
| 28/12 | O ensaio da importação no tamanho real (#79) |
| 30/12 | A importação real de todo o povo; o "Quero me cadastrar" do site (#100) |
| 01/01 | O lançamento |
| dezembro, depois da 2ª leva | **Adiantar o que era de janeiro** (decisão de 10/12): melhorar a Estrutura (#87, as rodadas 34 a 36) e o Financeiro (as despesas da congregação #137, depois de desenhar o cadastro; o reabrir do mês #159) |
| 31/01 | A Estrutura e Configurações na produção (ou antes, se o adiantamento couber) |

## Onde cada módulo está

- **Membros:** na produção, com o login novo (senha própria), os dados que não repetem, o juntar fichas e a fila de
  cadastros. O que era deste mês está pronto; o último pacote (a matrícula sem erro, o "só ver" escolhível por papel, o
  prazo com data) passa pelo revisor e vai à produção. Falta só o ensaio (#79) e a importação real (30/12). Fica para
  janeiro (Membros, 2ª leva): a saída do rol com a carta (#78), as carteirinhas (#117, #119) e os vínculos (#144).
- **Financeiro:** a 1ª leva na produção (lançar, Pix do membro, repasse e recibo, caixa único, saldos e saldos de
  abertura, departamentos, o "só ver" da Secretaria Geral) e o manual (`docs/manual/financeiro/`). O lançamento só aceita
  dia a partir de 01/01/2027. A 2ª leva está construída e corrigida, e passa pelo revisor. As telas do menu sem
  desenho (a tela inicial com os resumos, Dizimistas, Conciliação, Planejamento, Patrimônio, Regras) ficam para depois
  do lançamento.
- **Estrutura:** parada na F6 desde 08/12, para o Membros e o Financeiro fecharem; volta em dezembro, depois da 2ª leva.
- **Acesso:** cada papel se personaliza pela tela (Catálogos › Papéis), com o "ver × editar" por módulo; cada pessoa tem
  um papel só.

## Como a fase trabalha hoje

- **O desenho terminou** na rodada 36 (27/11). Uma 37 só para rever tela reprovada. Versão única, só no claro, com os
  níveis (local, área, Geral e o membro) e o notebook e o celular.
- **Construir exatamente o aprovado,** com o par "aprovado × construído" de toda tela; as telas novas em Svelte 5 +
  TypeScript; o servidor e o banco (SQL Server) ficam.
- **3 agentes ao mesmo tempo** (desde 09/12): construtores e o revisor, que entra no portão de cada ramo antes da
  produção.
- **Nada vai à produção sem ele ver e aprovar,** e o código vai só por pull request, com a cópia do banco antes de
  migração e o plano de volta.
- **A realidade da Igreja vale mais que o Regimento.**
- **Nada fora do backlog:** pedido novo vira issue; mudança de escopo, uma linha em `docs/gestao/MUDANCAS.md`.

## O que ficou para trás (vai para depois do lançamento)

A família como unidade e as listas inteligentes no Membros; o Meu Perfil; as correções de velocidade 4 e 6 e o teste de
carga; o modo assembleia de 1.000; a varredura das telas antigas e os 6 lotes de segurança (janeiro, com o revisor de
fora); os indicadores e o painel do Presidente; o site como conteúdo; o DNS; o Pix pela Cora. O destino de cada um
está no plano, seção 4.
