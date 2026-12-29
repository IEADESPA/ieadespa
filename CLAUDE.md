# IEADESPA — regras obrigatórias (leia antes de qualquer tarefa)

Repositório **público**. Contexto completo no [`README.md`](README.md); segredos em
[`SECRETS.md`](SECRETS.md). **Mapa do sistema** (leia antes de abrir arquivos): o `CLAUDE.md` curto de cada pasta
(`api/`, `app/`, `front/`, `site/`, `tools/`) e o estado da fase em [`docs/plano/RESUMO-fase-10.md`](docs/plano/RESUMO-fase-10.md).

## 0. Gestão de projetos — OBRIGATÓRIO desde 01/12/2026

Valem as **Regras de Gestão de Projetos** da bancada (`C:\MCP\bancada\gestao\`: o texto inteiro e "como a IEADESPA
aplica"; habilidade `gestao-projetos`). Leia o [`docs/PROJETO.md`](docs/PROJETO.md) antes de codar. Nada fora do
backlog: toda tarefa é uma issue com estimativa, prioridade e marco, e o arquivo local
[`docs/gestao/BACKLOG.md`](docs/gestao/BACKLOG.md) é gerado da nuvem (`node C:/MCP/bancada/gestao/sincronizar-backlog.mjs`).
Mudança de escopo vai em `docs/gestao/MUDANCAS.md`; "pronto" é a Definição de Pronto, com o tempo real e o
`CHANGELOG.md`. Até o diagnóstico ser aprovado, só correções de defeitos já achados; função nova espera.

## 1. Toda alteração vai para a nuvem — OBRIGATÓRIO

O responsável **não vê nada localmente, só o que está no GitHub**. Terminou uma mudança
(código, docs, configuração)? **Commit e push na mesma hora**, sem esperar pedido:

- **Documentos** (plano, `docs/`, `CHANGELOG.md`): direto na `main` (`git push origin main`).
- **Código** (desde 01/12/2026): no ramo da tarefa, com push a cada commit; à **produção só por pull request**, depois
  do portão e do OK dele, com a cópia do banco antes de migração e o plano de volta escrito no PR.
- Commit estreito: só os arquivos da tarefa, `git add` explícito (nunca `git add -A`).
- Depois do push, conferir o deploy com `bash tools/conferir-deploy.sh` e informar o resultado. Vale a última linha,
  "DEPLOY OK" ou "DEPLOY FALHOU", nunca só o fim do comando. A recusa do firewall do banco é repetida sozinha até a 3ª
  tentativa; se ainda falhar, avisar o responsável.
- Se o push for bloqueado, **parar e avisar** — nunca deixar a alteração só na máquina.

## 2. Senha e segredo nunca em texto puro

Nem em código, nem em `.claude/settings*.json`, nem dentro de comando aprovado/executado.
Segredo só no fluxo criptografado SOPS + Age (ver `SECRETS.md`). Ao mostrar o conteúdo de
arquivo de segredo (`local.settings.json`, `.env*`), **mascare todos os valores**, não só um.

## 3. Referências

`chamada-ebd/` e `relatorios-departamentos/` (raiz) guardam protótipos antigos só para
consulta de ideias (ver `REFERENCIAS.md`): não copiar código (Next.js é banido aqui) e não
adicionar `.env`, `*.db`, `node_modules` nem `.rar` lá. A cópia pesada aninhada
(`chamada-ebd/chamada-ebd/`) é só local e ignorada — nunca versionar.

## 4. Uma pessoa por vez: a linha "Em uso por" do `HANDOFF.md`

Desde 25/11/2026 o estado do trabalho mora na **bancada privada**, em `C:\MCP\bancada\projetos\ieadespa\`: o
`HANDOFF.md` (com a linha "Em uso por"), a memória do projeto (`memoria.jsonl`, o servidor `memoria-projeto`) e a
memória do Claude (`memoria-claude/`). O `HANDOFF.md` da raiz é só o aviso curto que aponta para lá; nunca volte a pôr
estado, memória nem relatório neste repositório público.

- **Antes de começar:** o aviso de início puxa a bancada e mostra a linha "Em uso por". Em uso por outra pessoa? Não
  comece. Livre? Ponha o seu nome e a data/hora no `HANDOFF.md` da bancada e registre.
- **Ao parar:** a passagem completa (memória e `HANDOFF.md` da bancada), a linha volta a "Livre" e registre.
- **Registrar** é commit e push só da pasta do projeto, na bancada (os comandos estão nas regras globais:
  `git -C C:/MCP/bancada add -- projetos/ieadespa`, commit, `pull --rebase --autostash`, push).
- **A bancada** (instalador, aviso de início, servidor de memória, habilidades, regras globais e a lista `bancada.json`)
  mora no repositório privado `IEADESPA/bancada`, baixado em `C:\MCP\bancada`; aqui fica só a **porta**
  (`.claude/continuidade/`: `INSTALAR.cmd`, `porta.sh`, `LEIA-ME.md`). Melhoria da bancada, só lá, com push.
- **Computador novo** (a porta avisa no começo da conversa): ofereça rodar `.claude\continuidade\INSTALAR.cmd` (dois
  cliques), que baixa a bancada e chama o instalador. Só com a licença da pessoa: primeiro `-SoTestar`, mostre o que
  mudaria e, com o sim, `-Sim`.

## 5. Economia de créditos (vale para qualquer pessoa ou agente)

O modelo fica no melhor, e o esforço vai por agente, por decisão do responsável (24/11/2026). **Desde 01/12/2026,
2 agentes ao mesmo tempo** (a cota da semana acabou em pouco mais de um dia com 4): um construtor e um revisor.

- construtor no "alto" (desde 22/12/2026, em teste com o Opus 5.6; era "x alto"): constrói o aprovado e, como corretor, corrige o que os revisores acham;
- revisor (Fable) no portão: uma passada por ramo antes da homologação e outra antes da produção. O revisor
  permanente e o revisor de fora entram no lugar dele quando o responsável mandar, um de cada vez;
- o desenhista parou: a r36 foi a última rodada de telas novas (uma r37 só para revisar tela reprovada);
- a conversa principal no "médio" (desde 22/12/2026, com o Opus 5.6; era "alto").

Não se baixa a qualidade de quem constrói, revisa ou caça defeitos. Economiza-se no jeito de trabalhar (medido com
`tools/medir-creditos/`, 20/11/2026):

- Tarefa longa vai para um agente **novo**, com um resumo escrito; nunca um "fork", que herda a conversa inteira
  (~22% do gasto medido).
- Missões curtas, de uns 30 minutos, com commit a cada uma.
- O relatório do agente tem no máximo 25 a 30 linhas; o detalhe vai num arquivo.
- A página de propostas fica leve (menos de ~400 KB); as rodadas antigas ficam na página de arquivo.
- Poucas fotos de tela, só as necessárias para conferir.
- Antes de abrir arquivo grande, consulte o mapa do sistema (o `CLAUDE.md` de cada pasta e `docs/plano/RESUMO-fase-10.md`).
- O saldo se vê com `/usage`. A compactação da conversa começa mais cedo (`autoCompactWindow` 400000, oferecida pelo
  instalador).
