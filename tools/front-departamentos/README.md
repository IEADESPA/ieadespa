# Provas de tela dos Departamentos (#194)

Abrem a casca de `app/` e o build de verdade de `app/svelte` no Edge sem tela, com a CSP final, e conferem as telas dos relatórios
dos departamentos e das secretarias. Tudo com dados de mentira; nenhuma prova chega perto de um banco.

| Arquivo | O que é |
| --- | --- |
| `servidor-de-mentira.js` | As rotas `departamentos/*` com pessoas, congregações e números inventados, no formato do contrato. |
| `equipamento.js` | Abre a página como cada pessoa, na largura e **no dia pedido** (os relatórios só começam em 2027). |
| `prova-relatorio.js` | O relatório do mês do líder local: preencher, a EBD, a conta do dinheiro, as fotos e enviar. |
| `prova-chancelas.js` | A fila e as conferências da área, da Geral do departamento e da Secretaria Geral, até travar. |

Rode pelo PowerShell (o Edge sem tela só abre por ele), da raiz do repositório e depois do `npm run build`:

```powershell
$env:LARGURAS = "1280,390"   # sem isto: 1280, 360, 390 e 412
$env:FOTOS = "C:/tmp/fotos"  # opcional: guarda as fotos
node tools/front-departamentos/prova-relatorio.js
```

`SO=<nome>` roda só um trecho e `LISTA=1` mostra também o que passou. O navegador vai sempre com `--disable-gpu`.
