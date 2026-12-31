# O ensaio da importação no tamanho real

Ferramentas do ensaio da importação do sistema pago (o "vai ou não vai" do Membros, marcado para 05/12/2026). O roteiro
do dia está em [`docs/plano/ensaio-importacao-05-12.md`](../../docs/plano/ensaio-importacao-05-12.md). Só dados de mentira.

| Arquivo | Para quê |
| --- | --- |
| `gerar-massa.js` | A massa fictícia no formato da planilha do sistema pago, do tamanho da igreja (6 mil pessoas por padrão), com os casos difíceis em quantidade conhecida e o gabarito do que a prévia tem de dizer |
| `ensaio-localdb.js` | O ensaio inteiro no LocalDB, pela rota de verdade: a prévia, a confirmação e os lotes; mede o tempo, as idas ao banco, a memória e as consultas mais pesadas; no fim, junta e desfaz um par marcado pela importação |
| `par-juntar.js` | O par que faz o juntar e o desfazer mandarem os dois comandos que pedem a permissão de ALTER do banco (#110); usado pelo ensaio e pelo `e2e-110-permissao-juntar.js` |
| `conferir-planilha.js` | Confere a planilha de verdade no próprio computador, sem banco e sem rede: só números e códigos, nenhum dado da pessoa |
| `ler-har.js` | Lê o HAR que o navegador grava durante o ensaio na homologação e dá o tempo de cada lote |
| `roteiro-navegador.js` | O dia do ensaio num navegador sem cabeça, pela tela de verdade, com a conta 900013 e a confirmação reforçada por um autenticador virtual (a chave é removida no fim); só lê, faz a prévia e a descarta, ou importa (`--confirmar`); grava um HAR sem corpo nem cabeçalho |
| `testar-ferramentas.js` | Confere as ferramentas sem banco e sem rede: o gabarito da massa contra as regras da prévia, a leitura em Windows-1252, as recusas do roteiro do navegador e o HAR dele |

## Uso

```bash
# a massa (os nomes das congregações do banco onde ela vai entrar, um por linha)
node tools/ensaio-importacao/gerar-massa.js --linhas 6000 --congregacoes congs.txt --saida massa.csv --plantio plantio.json

# o ensaio no LocalDB (base cenario-190 ou mais nova: a 190 são as chaves do nome, do e-mail e do celular, #124), sempre com a trava do banco de teste
until mkdir /c/tmp/localdb-trava 2>/dev/null; do sleep 20; done && \
  (cd tools/e2e-localdb && BASE=cenario-190 LINHAS=80 bash rodar.sh roteiro ../ensaio-importacao/ensaio-localdb.js) ; rmdir /c/tmp/localdb-trava

# as ferramentas conferidas sem banco e sem rede
node tools/ensaio-importacao/testar-ferramentas.js

# o navegador sem cabeça na homologação (SEED_SENHA = a senha das contas fictícias; sem ela, o padrão do semeador)
node tools/ensaio-importacao/roteiro-navegador.js                       # só lê: a conta, o estado e a tela
node tools/ensaio-importacao/roteiro-navegador.js --previa massa-homolog.csv --plantio plantio-homolog.json \n  --har ensaio-navegador.har [--confirmar]                                 # a prévia (e, com --confirmar, a importação)

# o ensaio de 300 pessoas inventadas mas realistas (#79, decisão de 08/12/2026): famílias dividindo o celular, a mesma pessoa
# com duas matrículas, homônimos, o nome sem acento, campos faltando e pessoas já cadastradas; confere cada caso no banco depois
(cd tools/e2e-localdb && ENSAIO_LINHAS=300 ENSAIO_REALISTA=1 BASE=cenario-prod-membros bash rodar.sh roteiro ../ensaio-importacao/ensaio-localdb.js)
node tools/ensaio-importacao/gerar-massa.js --linhas 300 --realista 1 --congregacoes congs.txt --saida massa-300.csv

# a mesma massa com a situação, a data e a forma de entrada e o endereço (#340, base com as migrações da cenario-509)
(cd tools/e2e-localdb && ENSAIO_LINHAS=1000 ENSAIO_SITUACAO=1 BASE=cenario-509 bash rodar.sh roteiro ../ensaio-importacao/ensaio-localdb.js)

# a planilha de verdade, só no computador de quem a tem (nada sai dele)
node tools/ensaio-importacao/conferir-planilha.js planilha.csv congs.txt
```

O ensaio no LocalDB confere que nenhuma consulta lê mais de 100 mil páginas numa execução. Por padrão o banco tem poucas fichas antes da importação,
como a produção antes da importação grande (sem os índices da migração 190, é o caso em que a procura do mesmo nome, e-mail e celular releria o arquivo
inteiro para cada ficha). `ENSAIO_FICHAS_EXTRA=5000` põe 5 mil fichas fictícias antes, como a massa grande da homologação. `ENSAIO_ORCAMENTO_MS` simula a nuvem longe:
os lotes rodam com esse orçamento de tempo em vez dos 10 s de sempre.

O relatório do ensaio no LocalDB vai para `C:/tmp/ieadespa-membros/ensaio/` (fora do repositório; `ENSAIO_SAIDA` muda a pasta).
O HAR e a planilha de verdade nunca entram no repositório.
