# FASE 10 em uma página (resumo para começar o dia)

Estado em **03/12/2026**. O plano completo, refeito nesta data com o que de fato aconteceu, está em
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
| 05/12 | O ensaio da importação no tamanho real (#79) |
| 13/12 | O teste de restauração do banco (#89) |
| 16 a 18/12 | O Membros completo na produção e a importação de todo o povo; o login com senha própria antes (#120) |
| 20/12 | O congelamento: só correção |
| 28/12 | O Financeiro, 1ª leva, na produção, com o OK dele |
| 01/01 | O lançamento |
| 31/01 | A Estrutura e Configurações na produção |

## Onde cada módulo está

- **Membros:** na produção desde 01/12 (a casca nova, o cadastro, as fichas, juntar fichas, a transferência, as
  carteirinhas, a Minha vida, o importador). Falta: a saída do rol com a carta (#78, a fatia 2 **pausada**), a #118
  (antes de os membros entrarem), os ajustes de juntar fichas (#107 a #111), a importação real.
- **Financeiro:** partes 1 a 4 na homologação; a 5 (o repasse) fechada no código; a 6 (o caixa) em construção; a 7 (os
  saldos) e os centros de custo (#86) por começar. Nada do Financeiro novo na produção ainda.
- **Estrutura:** a construção começou em 02/12 (antes do previsto): a ficha da congregação e da área e a posse nos
  cargos feitas no ramo; o painel em construção. A rodada 36 ainda espera a resposta dele.
- **Login:** as partes 1 a 3 na produção. **Novo (03/12, #120):** uma senha própria que o navegador guarda, para todos,
  **sem código por e-mail**.

## Como a fase trabalha hoje

- **O desenho terminou** na rodada 36 (27/11). Uma 37 só para rever tela reprovada. Versão única, só no claro, com os
  níveis (local, área, Geral e o membro) e o notebook e o celular.
- **Construir exatamente o aprovado,** com o par "aprovado × construído" de toda tela; as telas novas em Svelte 5 +
  TypeScript; o servidor e o banco (SQL Server) ficam.
- **2 agentes ao mesmo tempo;** desde 02/12, os dois são construtores (o Financeiro e a Estrutura). O revisor entra no
  portão de cada ramo, antes da homologação e antes da produção.
- **Nada vai à produção sem ele ver e aprovar,** e o código vai só por pull request, com a cópia do banco antes de
  migração e o plano de volta.
- **A realidade da Igreja vale mais que o Regimento.**
- **Nada fora do backlog:** pedido novo vira issue; mudança de escopo, uma linha em `docs/gestao/MUDANCAS.md`.

## O que ficou para trás (vai para depois do lançamento)

A família como unidade e as listas inteligentes no Membros; o Meu Perfil; as correções de velocidade 4 e 6 e o teste de
carga; o modo assembleia de 1.000; a varredura das telas antigas e os 6 lotes de segurança (janeiro, com o revisor de
fora); os indicadores e o painel do Presidente; o site como conteúdo; o DNS; o Pix pela Cora. O destino de cada um
está no plano, seção 4.
