const API_BASE = "/api";

// ---- mensagens em tela (substituem alert/confirm/prompt do navegador) ----
function mostrarToast(mensagem, tipo) {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = "toast" + (tipo === "sucesso" ? " toast-sucesso" : tipo === "erro" ? " toast-erro" : "");
  // FASE 10 (26/11/2026): nas telas novas (Membros e Finanças), o aviso vem embaixo, no meio, com o ícone (casca.js, svAvisoEmbaixo)
  const embaixo = typeof svAvisoEmbaixo === "function" && svAvisoEmbaixo();
  container.classList.toggle("toast-embaixo", embaixo);
  if (embaixo) {
    const texto = document.createElement("span");
    texto.textContent = mensagem;
    toast.insertAdjacentHTML("afterbegin", svIconeDoAviso(tipo));   // desenho fixo, de lista fechada (nada vem da mensagem)
    toast.appendChild(texto);
  } else {
    toast.textContent = mensagem;
  }
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("toast-saindo");
    setTimeout(() => toast.remove(), 200);
  }, 4200);
}
// vB.10 — acessibilidade: os cards de módulo (.card-modulo) são <div
// onclick=...>, que por padrão não são operáveis por teclado (sem
// tabindex/role, Tab nunca para neles, Enter/Espaço não fazem nada). Em vez
// de reescrever os 3 lugares que os geram como <button> (quebraria o CSS
// de grade já pronto), cada um ganha tabindex/role="button" e chama isso no
// keydown — mesmo efeito de clicar, acessível pelo teclado.
// CSP forte: o keydown chega pelo despachante (eventos.js), que escuta no document — evento.currentTarget seria o document, não o cartão. Por isso o
// cartão vem como 2º argumento (data-args-keydown com ARG.evento, ARG.elemento); o currentTarget fica só de reserva para quem chamar do jeito antigo.
function ativarComTeclado(evento, elemento) {
  if (evento.key === "Enter" || evento.key === " ") {
    evento.preventDefault();
    (elemento || evento.currentTarget).click();
  }
}

// ---- AJUDA CONTEXTUAL (vB.10 — primeiro uso) ----
// Cobertura parcial de propósito: as abas/sub-abas mais comuns primeiro,
// cresce 1 entrada por vez — sem chave própria, cai no texto genérico
// (nunca aparece vazio).
let chaveAjudaAtual = "meupainel";
const AJUDA_POR_ABA = {
  "meupainel:perfil": "Sua página inicial: o painel do dia (pendências que precisam de você) e os módulos que você tem permissão de acessar.",
  "meupainel:dados": "Seus dados cadastrais. Pedidos de correção passam pela Secretaria — não é edição direta.",
  "meupainel:credencial": "Sua Identidade Eclesiástica digital com o QR: quem lê vê a sua situação de agora. Baixe o PDF ou peça a impressão à Secretaria Geral (gratuita).",
  "meupainel:cartas": "Tire a sua Carta de Recomendação quando precisar: ela sai na hora, sem ninguém liberar, com a sua situação de hoje, e vale por 30 dias. A carta de mudança e o Atestado de Trânsito Supletivo não saem pelo aplicativo.",
  "meupainel:tarefas": "Fluxos de aprovação que estão parados esperando por você, de qualquer módulo do sistema.",
  "meupainel:minhaformacao": "Suas trilhas de formação, o progresso e a validade de cada certificado — com o QR/código pra quem quiser conferir a autenticidade, sem login.",
  "meupainel:seguranca": "Veja onde sua conta está logada e, se tiver algum papel de Liderança, delegue temporariamente pra outra pessoa sem precisar emprestar sua senha.",
  financeiro: "Tesouraria, patrimônio, orçamento e prestação de contas. Use o menu de módulos pra escolher a área específica (lançamentos, saídas, seguros, etc.).",
  pessoas: "Cadastro de membros — a lista respeita seu escopo (só aparece quem está sob sua responsabilidade territorial).",
  reunioes: "Abrir/encerrar sessão de qualquer órgão (Assembleia, CLI, Diretoria...), registrar presença e ver o histórico de reuniões.",
  cartas: "Gestão administrativa das Cartas de Trânsito solicitadas pelos membros — emitir, cancelar, baixar PDF.",
  orgaos: "Cadastro dos órgãos gerais (quórum e faltas) e as cadeiras de quem participa deles.",
  estrutura: "As congregações e as áreas: a ficha, os cultos, a diretoria, os termos de posse e os acessos dos cargos.",
  catalogos: "Catálogos usados em vários módulos (cargos, prazos, status) — mudar aqui afeta o sistema inteiro.",
  permissoes: "Quem tem acesso à Secretaria, com qual papel e qual escopo territorial.",
  consagracoes: "Esteira de consagração ministerial — do protocolo até a aprovação final.",
  enquetes: "Votações internas — secretas ou públicas, vinculantes ou não.",
  arquivos: "Documentos institucionais (atas, termos, memorandos) e políticas de retenção de dados.",
  disciplina: "Processos disciplinares — conteúdo sigiloso, visível só a quem tem esta permissão.",
  abandono: "Radar e procedimento de abandono eclesiástico/digital.",
  auditoria: "Trilha de auditoria, indicadores de compliance e recertificação periódica de acesso.",
  trilhas: "Trilhas de formação por papel, matrículas, conclusão de módulos, certificados verificáveis e os requisitos de formação exigidos em consagração, nomeação, escala, batismo e EBD.",
  psc: "Avaliação anual obrigatória de cada congregação pelos 5 Sinais Vitais (Escada Bloqueada): preencher, enviar, validar e homologar, mais a reclassificação compulsória para Extensão da Tenda (Regimento Art. 127-129).",
  calendario: "Calendário Oficial do Campo: veja a agenda do mês, proponha datas (o nível do evento decide quem prevalece no choque), acompanhe a pauta e, conforme a sua permissão, consolide, homologue o ano ou ajuste a agenda litúrgica (Regimento Art. 79, 81, 147, 154 e 154-A).",
  "meupainel:agenda": "A agenda oficial dos próximos 60 dias: eventos do Calendário Oficial já homologados e a grade litúrgica fixa. Escolha a sua congregação para ver só o que alcança ela.",
  afm: "Academia (AFM): todo oficial é matriculado sozinho (Regimento Art. 66 §2º). Em Matrículas, veja quem está inativo (3 Sessões Magnas seguidas sem justificativa, ou reprovação), quem está abaixo do nível do cargo (Art. 72) e quem está com 2 Magnas seguidas; registre o nível, a reprovação e a nova matrícula depois da reciclagem. Em Reitor e docentes, registre a nomeação do Reitor, a homologação da CLI e a recondução (mandato até 31/12). As faltas da CLI ficam em Órgãos Centrais → CLI → Faltas e cadeiras.",
  crise: "Crise e segurança: em crise (escândalo na mídia, acidente grave), só o porta-voz único fala pela Igreja (Regimento Art. 161-B). Qualquer líder registra aqui, em Imprensa, o pedido de jornalista que chegou a ele — sem comentar o assunto — e o porta-voz recebe na hora. O nível geral abre e encerra o regime e troca o porta-voz (toda a liderança é avisada); o porta-voz registra o que disse. Em Segurança, o Dirigente e o Pastor de Área cuidam do plano de emergência, dos simulados, da vistoria do templo e da equipe de segurança.",
  comunicacao: "Comunicados: escolha um modelo aprovado, monte o grupo (território, cargo, departamento, EBD, formação, voluntariado, direito a voto) e veja quantas pessoas recebem antes de enviar. O e-mail e o celular só chegam a quem autorizou aquela categoria; a convocação oficial chega a todos. Em Envios, o relatório mostra quem recebeu e quem leu; na convocação, quem não foi alcançado. Só o nível geral escreve e aprova modelos.",
  canais: "Relação de Canais Oficiais da IEADESPA (Estatuto Art. 12): só conta, número ou grupo em nome da Igreja. Registre canais, designe administradores, acompanhe a Regra das 24 Horas, as trocas de senha na sucessão de liderança e a transmissão dos cultos (Área Cega).",
  identidade: "Identidade Visual do ano (Regimento Art. 159): abra o ciclo do ano; de 16 a 21/11 faça a triagem (finalista, com a redação ajustada se preciso, ou descarte pelo critério); a votação abre sozinha em Meu Painel no dia 22 e fecha no fim do dia 30; em dezembro registre até 3 cores, veja as artes e registre a escolha final do culto. Em Temas já usados, cadastre os temas desde 2006.",
  "meupainel:identidade": "A escolha do tema e da camiseta do ano: mande até 3 sugestões de 01 a 15/11 (pode retirar até o dia 15), vote de 22 a 30/11 e, em dezembro, mande a sua arte nas cores da Diretoria. O resultado aparece aqui.",
  "meupainel:votacoes": "As enquetes e votações abertas para você. Cada pessoa responde uma vez, e a resposta não se muda depois.",
  "meupainel:canais": "Se você administra um canal oficial, aceite aqui o Termo de Dever de Moderação e trate as ocorrências em até 24 horas. Qualquer pessoa pode avisar um conteúdo irregular num canal oficial e acompanhar o aviso.",
  eventos: "Dossiê de governança do evento do Calendário: organizadores, convidados externos (parecer do Conselho de Ética e Nada Consta da Presidência — Art. 111 e 111-A) e Caixa Flutuante (superávit recolhido à Sede ou convertido em benfeitoria — Art. 53-E §2º). Inscrição, check-in e certificado ficam no site.",
  "meupainel:eventos": "Se você organiza um evento (propôs no Calendário ou foi designado), registre aqui os convidados externos e o Caixa Flutuante do evento. Inscrição, lista de espera, check-in e certificado ficam no site — use os links do cartão.",
  setores: "Os 20 Setores Técnicos do Regimento (Art. 48 a 52): quem serve em cada um (candidatura, aprovação e Termo de Adesão) e os atos cautelares — a interdição de templo em risco, que vale na hora e a Diretoria ratifica ou revoga, e o pedido de remoção de postagem nas redes oficiais. Voluntariado profissional: ninguém recebe salário nem honorário.",
  "meupainel:setores": "Sua situação nos Setores Técnicos: candidate-se a um setor da sua profissão, leia e aceite o Termo de Adesão quando for aprovado(a) e saia quando quiser, sem penalidade. Quem serve em Engenharia ou Segurança pode interditar um templo em risco; quem serve em Comunicação pode pedir a remoção de uma postagem. O líder da congregação vê aqui os atos dela.",
  menores: "Ministério com menores (Lei 14.811/2024): quem serve com crianças e adolescentes precisa estar habilitado hoje. O painel mostra, por congregação, quem está apto, quem tem algo vencendo e quem está bloqueado e por quê; as ferramentas registram o aceite da política e a autorização do responsável em ficha de papel, confirmam a ficha cadastral e definem a faixa etária da equipe. A Diretoria também decide sobre as comunicações dos voluntários que respondem a processo criminal (Regimento Art. 133 §5º, V). Em Funções com menores, o nível geral marca os departamentos e cargos com crianças, e a Diretoria e a Proteção veem quem os ocupa sem estar apto.",
  "meupainel:menores": "Se você serve (ou quer servir) com crianças e adolescentes: veja se está apto e o que falta, aceite a política de comunicação, confirme a sua ficha a cada 6 meses e, se responde a inquérito ou processo criminal, comunique a Diretoria (é um dever e não é punição). Se você é pai, mãe ou tutor de um menor, autorize ou revogue aqui o uso da imagem e da saúde dele(a) no crachá.",
  "meupainel:protecao": "Proteção de crianças e adolescentes: se você (ou alguém) precisa de ajuda, escreva do seu jeito, sem precisar dizer o nome: uma pessoa preparada vai ler. Se você serve com crianças ou é líder, registre aqui um incidente (quase-acidente, quebra de política ou suspeita de violência). Em caso de suspeita, a lei manda comunicar ao Conselho Tutelar imediatamente (o prazo máximo da Igreja é de 24 horas): o sistema avisa a liderança na hora. Perigo agora: ligue 190. Disque 100, de graça, a qualquer hora.",
  protecao: "Proteção de Crianças (ECA arts. 13 e 70-B; Lei 13.431/2017): a fila de incidentes mostra, em tempo real, quanto falta para comunicar ao Conselho Tutelar cada suspeita de violência (a lei manda comunicar imediatamente; o prazo máximo da Igreja é de 24 horas). Abra o incidente para ler o relato (cada leitura fica registrada com o seu nome), registrar a comunicação ao órgão e anexar o comprovante. A Diretoria e o Comitê também decidem o afastamento cautelar, encerram o caso e acompanham padrões, o Comitê e o relatório anual. A Igreja acolhe e encaminha: quem apura são as autoridades.",
  "meupainel:checkininfantil": "Check-in infantil: as salas de hoje em que você serve com crianças (abra a sala, toque em “Entrar na sala”, receba as crianças e imprima a etiqueta com o código de retirada) e, se você é pai, mãe ou responsável cadastrado, o histórico dos seus filhos, a lista de quem pode retirá-los e a alergia ou condição de saúde que vai na etiqueta. Quem retira a criança digita o código da etiqueta: sem código ninguém leva, nem quem a equipe conhece. O responsável nunca faz o check-in por aqui.",
  checkininfantil: "Check-in infantil (ECA arts. 70, 70-A e 70-B; Lei 14.811/2024): as salas de hoje com crianças, as aprovações de retirada por quem não está na lista (confirme com o responsável pelo telefone antes de decidir; o ato pede confirmação reforçada), as crianças travadas por erros do código e as fichas assinadas dos responsáveis. Na sala você vê a lotação, os voluntários, o relatório do dia e pode tirar quem esqueceu de sair.",
  "meupainel:cuidado": "Cuidado: peça oração ou uma visita da liderança da sua congregação. Diga se o pedido pode ir ao boletim de oração (sempre sem o seu nome) ou se é só para a liderança, e se quer que alguém fale com você. Se a liderança nomeou você para acompanhar alguém, os seus acompanhamentos aparecem aqui: registre cada contato (visita sempre com mais alguém) e conclua quando terminar. Precisa de ajuda agora? CVV 188 (de graça, 24 horas), Polícia 190, Mulher 180, Disque 100.",
  cuidadopastoral: "Cuidado pastoral: a fila mostra quem precisa de alguém da igreja, com o responsável e o prazo (visitante: 48 horas, Regimento Art. 128 §5º). Prazo vencido sobe um degrau (Congregação → Área → Região → nível geral) para chamar ajuda. Abra o acompanhamento para registrar contato, trocar o responsável, adiar, concluir ou cancelar, e para ler ou escrever notas pastorais (cada abertura fica registrada; \"somente pastor\" pede a confirmação reforçada). Em Pedidos de oração, modere antes de ir ao boletim (sem nome) e atenda primeiro os que têm sinal de risco.",
  entidades: "Entidades vinculadas (Estatuto Art. 64 a 68): hospitais, escolas, ONGs e associações com CNPJ próprio. A CLI aprova o vínculo e a Assembleia ratifica; o Pastor Presidente indica a direção e a CLI homologa (o gestor técnico com a formação exigida por lei, Regimento Art. 153). A intervenção exige apuração, notificação do gestor com 5 dias e a ratificação da CLI em 15 dias, senão perde a eficácia (Art. 47-A). A prestação de contas à CLI é por período; a atrasada aparece no Painel.",
  expansao: "Expansão (Estatuto Art. 5º §5º; Regimento Art. 23 e 109-A): o Dirigente pede a abertura de uma Extensão da Tenda com o Encarregado (membro da Congregação-Mãe, em comunhão) ou a emancipação dela em congregação; o nível geral pede também uma congregação nova. Na emancipação e na congregação nova, a CME (o Secretário de Missões e os Pastores de Área) dá o parecer em 15 dias; a abertura de Extensão vai direto à CLI, que decide tudo: aprovado, o sistema cria a unidade na hora (na emancipação, os membros da Extensão passam para a congregação nova). Na pílula Distritos (Regimento Art. 126-K a 126-P): o decreto da CLI que ativa ou desativa o Distrito, o Dízimo Institucional calculado mês a mês, o balanço anual ao NIF e a intervenção do Pastor Presidente. Na pílula Missões (Regimento Art. 23, 44 e 134 §6º, I): os campos, o envio de missionários (a SEMIADESPA pede; fora do município, a CME e a CLI; todo sustento, a CLI — Estatuto Art. 58 §4º; outro Estado, outro país e todo sustento, o Pastor Presidente), o sustento do mês pelo Contas a Pagar, o relatório de campo que suspende o sustento quando vence e o mural para imprimir. Na pílula Território: o mapa de onde moram os membros (pelo bairro), os bairros longe de uma congregação, a simulação de quais Extensões já atendem os critérios de emancipação e, no nível geral, o cadastro dos bairros, o raio e os critérios.",
  vistoria: "Termo de Vistoria de antecedentes (Art. 133 §5º), só da Diretoria Executiva e do Conselho de Ética: veja quem falta, lavre o Termo e solicite certidões. A certidão nunca sobe ao sistema: o navegador calcula o código (hash) do arquivo e só ele é enviado.",
  protecaodedados: "Solicitações de titular (LGPD), políticas de retenção e o Registro de Operações de Tratamento (ROPA/RIPD)."
};
function alternarAjudaContextual() {
  const painel = document.getElementById("painelAjuda");
  const abrindo = painel.style.display === "none";
  painel.style.display = abrindo ? "block" : "none";
  if (!abrindo) return;
  const texto = AJUDA_POR_ABA[chaveAjudaAtual] || "Ainda não tem uma dica específica pra esta tela — a documentação completa está no README do projeto.";
  document.getElementById("conteudoAjudaContextual").textContent = texto;
}
document.addEventListener("click", (ev) => {
  const caixa = document.querySelector(".caixa-ajuda");
  const painel = document.getElementById("painelAjuda");
  if (!painel || painel.style.display === "none" || !caixa) return;
  if (!caixa.contains(ev.target)) painel.style.display = "none";
});

// Atalho: manda o toast certo a partir de uma resposta { sucesso, mensagem } da API.
function avisarResultado(data) {
  mostrarToast(data.mensagem, data.sucesso ? "sucesso" : "erro");
}

// vB.10 — rede de segurança global: qualquer erro que escapou de todo
// tratamento local (ex: `res.json()` falhando porque o servidor devolveu
// um erro bruto/não-JSON, ou qualquer exceção não prevista dentro de um
// botão data-on-click="funcaoAsync" — antes onclick="funcaoAsync()"; o despachante eventos.js não captura a promessa)
// cai aqui, em vez de travar o botão em
// silêncio sem explicação nenhuma pra quem está usando. Mensagem sempre em
// linguagem de secretaria; o detalhe técnico só vai pro console, nunca pra
// tela.
function avisarErroInesperado(motivo) {
  console.error("[erro não tratado]", motivo);
  mostrarToast("Algo deu errado nesta ação. Tente de novo — se continuar, avise a equipe técnica.", "erro");
}
// Só `unhandledrejection` (promises rejeitadas sem `.catch` local) — é
// exatamente o padrão de `data-on-click="funcaoAsync"` que domina este arquivo
// (nenhum tratamento de erro no HTML em si). `window.onerror` genérico
// fica de fora de propósito: pegaria erro de terceiro (CDN, extensão do
// navegador) e mostraria um toast confuso por algo fora do nosso controle.
window.addEventListener("unhandledrejection", (evento) => {
  if (evento.reason && evento.reason.message === "Sessão expirada") return; // já tratado em fetchProtegido
  if (evento.reason && evento.reason.jaAvisado) { evento.preventDefault(); return; } // falha de rede: fetchProtegido já mostrou o aviso
  // v7.6 — consequência de uma recusa que a pessoa ACABOU de ver (403/409/5xx avisado por fetchProtegido): uma tela antiga que ainda lia a resposta como se
  // tivesse dado certo tropeça no corpo de erro. Não é erro novo nem merece um segundo aviso; a recusa já foi explicada.
  if (evento.reason instanceof TypeError && ultimaRecusa && Date.now() - ultimaRecusa.quando < 5000) {
    evento.preventDefault();
    if (!ultimaRecusa.avisada) { ultimaRecusa.avisada = true; mostrarToast(ultimaRecusa.mensagem, "erro"); }
    return;
  }
  avisarErroInesperado(evento.reason);
});
// Última resposta recusada (4xx/5xx) que passou por fetchProtegido: { quando, mensagem, avisada }.
let ultimaRecusa = null;

function fecharModal() {
  document.getElementById("modalOverlay").classList.add("escondido");
  document.getElementById("modalCaixa").innerHTML = "";
}

// Promise<boolean> — true se confirmou.
function confirmarAcao(mensagem, tituloBotao) {
  return new Promise(resolve => {
    const caixa = document.getElementById("modalCaixa");
    caixa.innerHTML = `
      <p>${escaparHtmlEbd(mensagem)}</p>
      <div class="modal-acoes">
        <button class="btn-confirmar btn-secundario" id="modalCancelar">Cancelar</button>
        <button class="btn-confirmar btn-perigo" id="modalConfirmar">${escaparHtmlEbd(tituloBotao || "Confirmar")}</button>
      </div>`;
    document.getElementById("modalOverlay").classList.remove("escondido");
    document.getElementById("modalConfirmar").onclick = () => { fecharModal(); resolve(true); };
    document.getElementById("modalCancelar").onclick = () => { fecharModal(); resolve(false); };
  });
}

// Promise<string|null> — texto digitado, ou null se cancelou.
// `opcoes` (opcional, volta 10 do Membros): { botao: o rótulo do botão de confirmar (padrão "Enviar"), maximo: o limite de letras do campo }.
function pedirTexto(titulo, placeholder, valorInicial, opcoes) {
  const rotuloBotao = (opcoes && typeof opcoes.botao === "string" && opcoes.botao) || "Enviar";
  const maximo = opcoes && Number.isInteger(opcoes.maximo) && opcoes.maximo > 0 ? opcoes.maximo : 0;
  return new Promise(resolve => {
    const caixa = document.getElementById("modalCaixa");
    caixa.innerHTML = `
      <h3>${escaparHtmlEbd(titulo)}</h3>
      <textarea id="modalTexto" rows="3" placeholder="${escaparHtmlEbd(placeholder || "")}"></textarea>
      <div class="modal-acoes">
        <button class="btn-confirmar btn-secundario" id="modalCancelar">Cancelar</button>
        <button class="btn-confirmar" id="modalConfirmar">${escaparHtmlEbd(rotuloBotao)}</button>
      </div>`;
    document.getElementById("modalOverlay").classList.remove("escondido");
    const campo = document.getElementById("modalTexto");
    if (maximo) campo.maxLength = maximo;   // pela propriedade, sem montar atributo no HTML
    campo.value = valorInicial || "";
    campo.focus();
    document.getElementById("modalConfirmar").onclick = () => { const v = campo.value.trim(); fecharModal(); resolve(v || null); };
    document.getElementById("modalCancelar").onclick = () => { fecharModal(); resolve(null); };
  });
}

// ---- PWA: instalação + notificação push (vB.5) ----
let eventoInstalarPwa = null;
window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  eventoInstalarPwa = ev;
  const cx = document.getElementById("cxInstalarApp");
  if (cx) cx.style.display = "block";
});

async function instalarAppAcao() {
  if (!eventoInstalarPwa) return;
  await eventoInstalarPwa.prompt();
  eventoInstalarPwa = null;
  document.getElementById("cxInstalarApp").style.display = "none";
}

function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("service-worker.js").catch((e) => console.error("Falha ao registrar service worker:", e));
}

// vB.10 — modo de leitura fácil (mesmo mecanismo do site institucional,
// html[data-readable="true"]) — fonte maior, mais espaçamento, foco mais
// grosso, tudo escalando junto porque o CSS já usa `rem`. Preferência só no
// navegador (localStorage), nunca enviada ao servidor.
function aplicarModoLeitura(ativo) {
  document.documentElement.dataset.readable = ativo ? "true" : "false";
  const btn = document.getElementById("btnModoLeitura");
  if (btn) btn.setAttribute("aria-pressed", ativo ? "true" : "false");
}
function alternarModoLeitura() {
  const ativoAgora = document.documentElement.dataset.readable === "true";
  const novo = !ativoAgora;
  aplicarModoLeitura(novo);
  try { localStorage.setItem("modoLeituraFacil", novo ? "1" : "0"); } catch (e) { /* ok não persistir */ }
}
document.addEventListener("DOMContentLoaded", () => {
  let salvo = null;
  try { salvo = localStorage.getItem("modoLeituraFacil"); } catch (e) { /* segue sem preferência salva */ }
  if (salvo === "1") aplicarModoLeitura(true);
});

function base64UrlParaUint8Array(base64Url) {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const bruto = window.atob(base64);
  return Uint8Array.from([...bruto].map((c) => c.charCodeAt(0)));
}

function arrayBufferParaBase64Url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Só mostra o botão quando o navegador realmente suporta Push — sem isso
// ficaria um botão morto pra quem clicasse (ex: Safari iOS mais antigo).
async function configurarBotaoPush() {
  const cx = document.getElementById("cxAtivarPush");
  if (!cx || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  cx.style.display = "block";
  const registration = await navigator.serviceWorker.ready;
  const inscricaoAtual = await registration.pushManager.getSubscription();
  document.getElementById("btnAtivarPush").textContent = inscricaoAtual ? "🔕 Desativar notificação neste dispositivo" : "🔔 Ativar notificação neste dispositivo";
}

async function alternarPushAcao() {
  const registration = await navigator.serviceWorker.ready;
  const inscricaoAtual = await registration.pushManager.getSubscription();
  if (inscricaoAtual) {
    await fetchProtegido(`${API_BASE}/push-inscricoes`, {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: inscricaoAtual.endpoint })
    });
    await inscricaoAtual.unsubscribe();
    mostrarToast("Notificação desativada neste dispositivo.", "sucesso");
  } else {
    const res = await fetch(`${API_BASE}/push-inscricoes`);
    const { vapidPublicKey } = await res.json();
    if (!vapidPublicKey) { mostrarToast("Notificação push não configurada no servidor.", "erro"); return; }
    const inscricao = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlParaUint8Array(vapidPublicKey) });
    await fetchProtegido(`${API_BASE}/push-inscricoes`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: inscricao.endpoint, keys: { p256dh: arrayBufferParaBase64Url(inscricao.getKey("p256dh")), auth: arrayBufferParaBase64Url(inscricao.getKey("auth")) } })
    });
    mostrarToast("Notificação ativada neste dispositivo.", "sucesso");
  }
  await configurarBotaoPush();
}

document.addEventListener("DOMContentLoaded", registrarServiceWorker);

// ---- "ESQUECI A SENHA" e o PRIMEIRO ACESSO (login novo, issue #120, 03/12/2026): o código de 6 números no e-mail da matrícula (o único uso do e-mail no
// entrar) abre "Crie a sua senha". Nunca abre sessão sozinho. ----
function alternarLoginPorCodigo() {
  const cx = document.getElementById("cxLoginCodigo");
  cx.style.display = cx.style.display === "none" ? "block" : "none";
}

async function solicitarCodigoAcessoAcao() {
  const matricula = document.getElementById("matriculaPainel").value.trim();
  const msg = document.getElementById("resultadoLogin");
  if (!/^\d{1,9}$/.test(matricula)) { msg.textContent = "Digite a sua matrícula (só os números) no campo acima."; return; }
  const data = await postJsonSemSessao(`${API_BASE}/membro/solicitar-codigo`, { matricula });
  msg.textContent = data.mensagem || "";
  document.getElementById("cxCampoCodigoAcesso").style.display = "block";
}

async function confirmarCodigoAcessoAcao() {
  const matricula = document.getElementById("matriculaPainel").value.trim();
  const codigo = document.getElementById("codigoAcessoInput").value.trim();
  const msg = document.getElementById("resultadoLogin");
  if (!/^\d{6}$/.test(codigo)) { msg.textContent = "Digite os 6 números do código."; return; }
  const data = await postJsonSemSessao(`${API_BASE}/membro/confirmar-codigo`, { matricula, codigo });
  if (!data.sucesso) { msg.textContent = data.mensagem || "Código não confirmado."; return; }
  document.getElementById("codigoAcessoInput").value = "";
  document.getElementById("cxLoginCodigo").style.display = "none";
  msg.textContent = "";
  mostrarCriarSenha(data, matricula);
}

// ---- ANEXOS GENÉRICOS (vB.4) — qualquer tela chama abrirModalAnexos(tabela,
// registroId, titulo) e ganha upload/lista/exclusão, sem reescrever nada.
// Controle de acesso é resolvido no backend (shared/anexos.js) — aqui só
// mostra o que a API devolver.
let anexosModalContexto = null;
function abrirModalAnexos(tabela, registroId, titulo) {
  anexosModalContexto = { tabela, registroId, titulo };
  const caixa = document.getElementById("modalCaixa");
  caixa.innerHTML = `
    <h3>📎 Anexos — ${escaparHtmlEbd(titulo)}</h3>
    ${tabela === "IncidentesProtecao" ? "<p class='cnl-aviso-senha' role='note'>Não coloque o nome da criança no nome do arquivo.</p>" : ""}
    <div class="barra-lista">
      <input type="file" id="anexoArquivo" accept="application/pdf,image/jpeg,image/png" />
      <button class="btn-confirmar" style="width:auto;margin:0;" data-on-click="enviarAnexoModal">Enviar</button>
    </div>
    <p id="resultadoAnexoModal" class="subtitle"></p>
    <div id="listaAnexosModal"></div>
    <div class="modal-acoes"><button class="btn-confirmar btn-secundario" data-on-click="fecharModal">Fechar</button></div>
  `;
  document.getElementById("modalOverlay").classList.remove("escondido");
  carregarAnexosModal();
}

async function carregarAnexosModal() {
  const { tabela, registroId } = anexosModalContexto;
  const container = document.getElementById("listaAnexosModal");
  if (!container) return; // modal já foi fechado antes da resposta chegar
  const res = await fetchProtegido(`${API_BASE}/anexos?tabela=${tabela}&registroId=${registroId}`);
  const lista = await jsonDaTela(res, container, "lista");
  if (lista === null) return;
  if (!Array.isArray(lista) || lista.length === 0) {
    container.innerHTML = "<p class='subtitle'>Nenhum anexo ainda.</p>";
    return;
  }
  container.innerHTML = lista.map(a => `
    <div class="item-notificacao">
      <a href="${urlSegura(a.urlAssinada)}" target="_blank" rel="noopener">${escaparHtmlEbd(a.nomeArquivo)}</a>
      <div class="rodape-notificacao">
        <span>${new Date(a.criadoEm).toLocaleDateString("pt-BR")}</span>
        ${tabela === "IncidentesProtecao" ? "<span class='psc-legenda'>prova: não pode ser excluída</span>" : `<button class="btn-link btn-link-perigo" data-on-click="excluirAnexoModal" data-args-click="${argsAttr(a.anexoId)}">Excluir</button>`}
      </div>
    </div>
  `).join("");
}

function lerArquivoComoBase64(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(",")[1] || "");
    leitor.onerror = reject;
    leitor.readAsDataURL(arquivo);
  });
}

async function enviarAnexoModal() {
  const { tabela, registroId } = anexosModalContexto;
  const input = document.getElementById("anexoArquivo");
  const arquivo = input.files[0];
  const msg = document.getElementById("resultadoAnexoModal");
  if (!arquivo) { msg.textContent = "Escolha um arquivo primeiro."; return; }
  const documentoBase64 = await lerArquivoComoBase64(arquivo);
  const res = await fetchProtegido(`${API_BASE}/anexos`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tabela, registroId, nomeArquivo: arquivo.name, mimeType: arquivo.type, documentoBase64 })
  });
  const data = await res.json();
  avisarResultado(data);
  msg.textContent = "";
  if (data.sucesso) { input.value = ""; carregarAnexosModal(); }
}

async function excluirAnexoModal(anexoId) {
  // confirmarAcao usa o MESMO modalCaixa — chamar com o modal de anexos já
  // aberto substitui o conteúdo dele; por isso reabre o modal de anexos do
  // zero depois (não dá pra só atualizar a lista, ela não existe mais no DOM).
  const { tabela, registroId, titulo } = anexosModalContexto;
  const confirmou = await confirmarAcao("Excluir este anexo?", "Excluir");
  if (!confirmou) return;
  const res = await fetchProtegido(`${API_BASE}/anexos/${anexoId}`, { method: "DELETE" });
  const data = await res.json();
  avisarResultado(data);
  abrirModalAnexos(tabela, registroId, titulo);
}

// ---- estado do Painel único (guardado só no navegador) ----
// authToken só existe pra quem tem acesso administrativo (Lideranca); a matrícula
// fica salva sempre, pra popular a aba "Meu Painel" e sobreviver a um F5.
let authToken = sessionStorage.getItem("authToken") || null;
let authNome = sessionStorage.getItem("authNome") || null;
let authPermissoes = JSON.parse(sessionStorage.getItem("authPermissoes") || "[]");
let authMatricula = sessionStorage.getItem("authMatricula") || null;
let authNivel = sessionStorage.getItem("authNivel") || null;
// FASE 10, saída do rol (02/12/2026, decisão D3): a sessão de quem saiu do rol com a carta de mudança só abre as cartas ("CARTAS"); a casca mostra só "Minhas
// cartas" (modulos/casca.js, abrirCascaDasCartas). O servidor nega o resto de qualquer jeito (shared/entrada.js): aqui é só o que aparece.
let authRestrita = sessionStorage.getItem("authRestrita") || null;
// "Geral" = papel de nível Global E escopo de todas as congregações (o servidor confere de novo em cada rota; aqui só decide o que aparece na tela).
let authGeral = sessionStorage.getItem("authGeral") === "1";
// v8.2 — em QUAIS permissões a sessão é do nível geral (o login diz). Sem a lista (sessão de antes da v8.2, servidor antigo), vale o authGeral de sempre.
let authPermissoesGerais = (() => { try { const l = JSON.parse(sessionStorage.getItem("authPermissoesGerais") || "null"); return Array.isArray(l) ? l : null; } catch (_) { return null; } })();
function geralPara(permissao) { return Array.isArray(authPermissoesGerais) ? authPermissoesGerais.includes(permissao) : authGeral; }
// Elementos com a classe "so-geral" (index.html) só aparecem para o nível geral: a regra de visibilidade fica no CSS, ligada por esta classe no <body>.
function marcarSessaoGeralNaPagina() { if (typeof document !== "undefined" && document.body) document.body.classList.toggle("sessao-geral", authGeral); }
document.addEventListener("DOMContentLoaded", marcarSessaoGeralNaPagina);
// Trava 6-A: turmas em que a pessoa logada é professor ativo (modo
// professor da aba EBD) — recarregada a cada abrirPainelConteudo.
let ebdTurmasProfessor = [];

function salvarSessao(token, nome, permissoes, matricula, nivel, escopo, geral, permissoesGerais, restrita) {
  authToken = token;
  authRestrita = restrita === "CARTAS" ? "CARTAS" : null;
  if (authRestrita) sessionStorage.setItem("authRestrita", authRestrita); else sessionStorage.removeItem("authRestrita");
  authNome = nome;
  authPermissoes = permissoes || [];
  authMatricula = matricula != null ? String(matricula) : authMatricula;
  authNivel = nivel || null;
  // v7.6 — o login manda "geral" já calculado com a regra das rotas (nível Global e escopo TODAS numa MESMA concessão); nivel/escopo de topo juntam o cargo
  // próprio com delegações e enganavam a tela. Resposta sem o campo (servidor antigo durante a publicação): a regra antiga.
  authGeral = typeof geral === "boolean" ? geral : (authNivel === "GLOBAL" && escopo === "TODAS");
  sessionStorage.setItem("authGeral", authGeral ? "1" : "0");
  authPermissoesGerais = Array.isArray(permissoesGerais) ? permissoesGerais : null;
  if (authPermissoesGerais) sessionStorage.setItem("authPermissoesGerais", JSON.stringify(authPermissoesGerais)); else sessionStorage.removeItem("authPermissoesGerais");
  marcarSessaoGeralNaPagina();
  sessionStorage.setItem("authToken", token);
  sessionStorage.setItem("authNome", nome || "");
  sessionStorage.setItem("authPermissoes", JSON.stringify(authPermissoes));
  if (authMatricula != null) sessionStorage.setItem("authMatricula", authMatricula);
  if (authNivel) sessionStorage.setItem("authNivel", authNivel);
}
// A sessão é de quem tem cargo (tem nível de papel e/ou permissões)? A de quem não tem cargo é de membro (desde o login novo, todos entram com a senha): as telas e as
// rotas da liderança (tarefas de fluxo, delegações) não valem para ela.
function sessaoDeLiderancaNaTela() {
  return !!(authToken && (authNivel || (authPermissoes && authPermissoes.length)));
}
function limparSessao() {
  // v7.8: o relato e a fila de incidentes (dado de criança) saem da página junto com a sessão. O módulo é outro arquivo (modulos/protecao.js): se ele faltar ou estiver velho no cache do service worker,
  // a saída da sessão NÃO pode parar aqui (sem isto o authToken ficava preenchido).
  if (typeof prtLimparTela === "function") prtLimparTela();
  // FASE 10 (19/11/2026): as telas Svelte de Membros (a ficha aberta, a lista, o rascunho do cadastro com CPF) saem da página junto com a sessão
  if (typeof svLimparTela === "function") svLimparTela();
  if (typeof svEstruturaLimpar === "function") svEstruturaLimpar();   // FASE 10 (02/12/2026): a Estrutura nova (casca.js)
  // v7.10: a sala do check-in infantil, a busca, os formulários e o CÓDIGO de retirada (que só existe em memória e no painel de impressão) saem da página junto com a sessão — mesma guarda (módulo ausente ou velho no cache)
  if (typeof chkLimparTela === "function") chkLimparTela();
  // v7.11: a fila, o acompanhamento aberto, a NOTA PASTORAL aberta e os pedidos de oração saem da página junto com a sessão — mesma guarda (módulo ausente ou velho no cache)
  if (typeof cpaLimparTela === "function") cpaLimparTela();
  // v7.12: as escolhas de comunicação, os comunicados e o relatório de envio (com nomes e telefones) saem da página junto com a sessão — mesma guarda
  if (typeof comLimparTela === "function") comLimparTela();
  // v7.14: as sugestões, o voto, as artes (e, na aba da Diretoria, as sugestões e os autores das artes) saem da página junto com a sessão — mesma guarda
  if (typeof idvLimparTela === "function") idvLimparTela();
  if (typeof enqLimparMeu === "function") enqLimparMeu();
  // v8.1: as matrículas da AFM (com reprovação), o quadro de faltas da CLI e a situação da pessoa no Meu Painel saem da página junto com a sessão — mesma guarda
  if (typeof afmLimparTela === "function") afmLimparTela();
  // v8.2: a lista de requisitos (com o motivo de quem está sob disciplina, para o nível geral) e o formulário de consagração saem da página junto com a sessão — mesma guarda
  if (typeof consLimparTela === "function") consLimparTela();
  if (typeof credLimparTela === "function") credLimparTela();   // v8.4: a credencial (com o QR) e a lista da Secretaria saem da página
  if (typeof discLimparTela === "function") discLimparTela();   // v8.5: o funil, os nomes de quem parou, as caminhadas e os tipos do marco saem da página
  if (typeof edcLimparTela === "function") edcLimparTela();   // v8.6: a educação continuada (o painel da AFM, a minha, a do perfil)
  if (typeof semLimparTela === "function") semLimparTela();   // v8.7: o Seminário (as turmas, a ficha do aluno, o meu histórico, o do perfil)
  if (typeof entLimparTela === "function") entLimparTela();   // v9.1: as entidades vinculadas (a ficha aberta, a intervenção, o que foi digitado)
  if (typeof expLimparTela === "function") expLimparTela();   // v9.2: a expansão (o pedido aberto, o Encarregado, o que foi digitado)
  // v7.15: a faixa da crise, os pedidos da imprensa e a equipe de segurança saem da página junto com a sessão — mesma guarda
  if (typeof crsLimparTela === "function") crsLimparTela();
  ["painelDetalheServicoEscala", "painelEquipesFlag"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
  authToken = null;
  authNome = null;
  authPermissoes = [];
  ebdTurmasProfessor = [];
  authMatricula = null;
  authNivel = null;
  authGeral = false;
  sessionStorage.removeItem("authGeral");
  authPermissoesGerais = null;
  sessionStorage.removeItem("authPermissoesGerais");
  marcarSessaoGeralNaPagina();
  sessionStorage.removeItem("authToken");
  sessionStorage.removeItem("authNome");
  sessionStorage.removeItem("authPermissoes");
  sessionStorage.removeItem("authMatricula");
  sessionStorage.removeItem("authNivel");
  authRestrita = null;
  sessionStorage.removeItem("authRestrita");
}

// fetch com o header de autenticação da Secretaria; se a sessão expirou (401)
// ou falta permissão (403), avisa e (no caso de 401) volta pro login.
async function fetchProtegido(url, opts = {}) {
  const headers = Object.assign({}, opts.headers, {
    "x-auth-token": authToken,
    Authorization: "Bearer " + authToken
  });
  // vD.4 — confirmação reforçada: 428 = "confirme de novo quem você é"; depois de confirmar, a mesma chamada é repetida UMA vez
  if (!opts.semFator) {
    const primeira = await fetchProtegido(url, Object.assign({}, opts, { semFator: true }));
    if (primeira.status !== 428) return primeira;
    const corpo428 = await primeira.clone().json().catch(() => null);
    const ok = await confirmarFatorAgora(corpo428 && corpo428.confirmarCom);
    if (!ok) return primeira;
    return fetchProtegido(url, Object.assign({}, opts, { semFator: true }));
  }
  // vB.10 — mensagem de secretaria pra quem está sem internet/servidor fora
  // do ar, em vez do erro técnico do navegador ("Failed to fetch") ficar
  // silencioso (sem isso, o clique só "não fazia nada").
  let res;
  try {
    res = await fetch(url, Object.assign({}, opts, { headers }));
  } catch (falhaDeRede) {
    // FASE 10: o pedido CANCELADO de propósito (a busca que mudou antes da resposta) não é falta de internet: volta calado para quem cancelou
    if (falhaDeRede && falhaDeRede.name === "AbortError") throw falhaDeRede;
    mostrarToast("Não foi possível conectar ao servidor. Verifique sua internet e tente de novo.", "erro");
    if (falhaDeRede && typeof falhaDeRede === "object") falhaDeRede.jaAvisado = true;
    throw falhaDeRede;
  }
  if (res.status === 401) {
    // Login novo: a sessão de 12 h venceu num aparelho lembrado? Renova pelo cookie do aparelho e repete a chamada UMA vez. Se a renovação trouxe OUTRA
    // pessoa (outra entrada lembrada depois, neste aparelho), nada se repete: a tela recomeça com a sessão nova.
    if (!opts.jaRenovou && aparelhoLembradoNaPagina()) {
      const antes = authMatricula;
      const nova = await renovarEntrada();
      if (nova && String(nova.matricula) === String(antes)) return fetchProtegido(url, Object.assign({}, opts, { jaRenovou: true }));
      if (nova) { mostrarTelaPainelInicial(); throw new Error("Sessão renovada para outra pessoa"); }
    }
    // v7.6 — a sessão pode ter sido ENCERRADA (saiu em outro aparelho, senha trocada, cargo alterado...): o servidor diz "Sua sessão foi encerrada. Entre
    // novamente." e a tela trata igual à sessão vencida.
    const dados401 = await res.clone().json().catch(() => null);
    limparSessao();
    mostrarToast((dados401 && typeof dados401.mensagem === "string" && /encerrada/i.test(dados401.mensagem)) ? dados401.mensagem : "Sua sessão expirou. Faça login novamente.", "erro");
    mostrarTelaPainelInicial();
    throw new Error("Sessão expirada");
  }
  if (res.status === 403) {
    const data = await res.clone().json().catch(() => null);
    if (data && data.termosPendentes && data.termosPendentes.length > 0) {
      mostrarToast("Assine os termos pendentes para continuar.", "erro");
      mostrarModalTermos(data.termosPendentes);
    } else {
      // o servidor diz o motivo (ex.: "Esta função é da administração geral da igreja.", "Fora do seu escopo de atuação."): mostra a mensagem dele
      mostrarToast((data && typeof data.mensagem === "string" && data.mensagem) || "Você não tem permissão para essa ação.", "erro");
    }
  }
  if (!res.ok) {
    // v7.6 — resposta recusada: o corpo de erro nem sempre é JSON (o Azure devolve página/vazio num 500). json() passa a nunca lançar: vira { sucesso:false,
    // mensagem } — as telas que já olham "sucesso"/Array.isArray seguem certas, e jsonDaTela() escreve o motivo no lugar do painel.
    const corpo = await res.clone().json().catch(() => null);
    const mensagem = (corpo && typeof corpo.mensagem === "string" && corpo.mensagem) || mensagemPadraoDaRecusa(res.status);
    const jsonOriginal = res.json.bind(res);
    try { res.json = async () => { try { return await jsonOriginal(); } catch (_) { return { sucesso: false, mensagem }; } }; } catch (_) { /* objeto sem extensão: fica o json() original */ }
    if (res.status >= 500) mostrarToast(mensagem, "erro");
    ultimaRecusa = { quando: Date.now(), mensagem, avisada: res.status === 403 || res.status >= 500 };
  }
  return res;
}
function mensagemPadraoDaRecusa(status) {
  if (status === 403) return "Você não tem permissão para ver ou fazer isto.";
  if (status === 404) return "Não encontrado.";
  if (status >= 500) return "O servidor teve um problema ao atender agora (erro " + status + "). Tente de novo em instantes; se continuar, avise a equipe técnica.";
  return "Não foi possível concluir (erro " + status + ").";
}
// Carga de tela (GET): devolve o JSON só se veio certo e na forma esperada ("lista" = array; "objeto" = objeto sem sucesso:false). Senão escreve o motivo —
// escapado — NO LUGAR do painel e devolve null: nunca "Nenhum item" mentiroso para quem não tem permissão, nem NaN/tela em branco. 401 nem chega aqui
// (fetchProtegido já voltou para o login).
// Lista para preencher <select>/cache: resposta recusada (403/5xx) ou fora do formato vira lista vazia — o aviso da recusa já saiu em fetchProtegido.
async function listaDaApi(pedido) {
  const res = await pedido;
  const d = await res.json().catch(() => null);
  return res.ok && Array.isArray(d) ? d : [];
}
async function jsonDaTela(res, container, forma) {
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  const formaCerta = forma === "lista" ? Array.isArray(data) : (!!data && typeof data === "object" && data.sucesso !== false);
  if (res.ok && formaCerta) return data;
  let motivo;
  if (data && typeof data.mensagem === "string" && data.mensagem) motivo = data.mensagem;
  else if (!res.ok) motivo = mensagemPadraoDaRecusa(res.status);
  else motivo = "A resposta do servidor veio num formato inesperado. Tente de novo.";
  const aviso = `<p class="subtitle aviso-recusa" role="status">${res.status === 403 ? "🔒 " : "⚠️ "}${escaparHtmlEbd(motivo)}</p>`;
  (Array.isArray(container) ? container : [container]).forEach(c => { if (c) c.innerHTML = aviso; });
  return null;
}

// ---- navegação entre telas ----
function esconderTodasAsTelas() {
  document.getElementById("telaCheckin").style.display = "none";
  document.getElementById("telaPainel").style.display = "none";
  document.getElementById("telaChamadaOffline").style.display = "none";
  document.getElementById("prtTelaAjuda").style.display = "none";
}

function voltarParaCheckin() {
  // v7.11: a fila, o acompanhamento e a nota pastoral aberta não ficam escondidos atrás da Portaria (módulo ausente ou velho no cache: a navegação segue)
  if (typeof cpaAbaMudou === "function") cpaAbaMudou("portaria");
  if (typeof comAbaMudou === "function") comAbaMudou("portaria");
  if (typeof idvAbaMudou === "function") idvAbaMudou("portaria");
  esconderTodasAsTelas();
  document.getElementById("telaCheckin").style.display = "flex";
}

// Ponto único de entrada no Painel — vindo do "📋 Acessar meu Painel" da Portaria.
// Se já tiver sessão administrativa aberta (F5 não derruba), pula direto pro
// conteúdo; senão mostra o portão de matrícula + senha.
function mostrarTelaPainelInicial() {
  esconderTodasAsTelas();
  document.getElementById("telaPainel").style.display = "flex";
  // FASE 10 — a casca da entrada (a marca e o fundo) só enquanto não há sessão; com sessão, abrirPainelConteudo tira
  document.getElementById("telaPainel").classList.toggle("tela-entrada", !(authToken && authMatricula));
  document.getElementById("resultadoLogin").textContent = "";
  document.getElementById("cxCriarSenha").style.display = "none";
  if (authToken && authMatricula) {
    abrirPainelConteudo(authMatricula);
  } else {
    document.getElementById("cxLoginPainel").style.display = "block";
    document.getElementById("cxPainelConteudo").style.display = "none";
  }
}

// ---- Painel único: um só acesso; o que aparece depende das permissões ----
// TODA entrada tem sessão (token). Desde o login novo (03/12/2026), todos entram com a matrícula e a SUA senha; o que aparece depende das permissões.

// POST JSON sem sessão (login). Nunca lança: falha de rede ou resposta que não é JSON vira { sucesso:false, mensagem }.
async function postJsonSemSessao(url, corpo) {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const data = await res.json().catch(() => null);
    if (data && typeof data === "object") return data;
    return { sucesso: false, mensagem: "Não foi possível ler a resposta do servidor. Tente de novo." };
  } catch (_) {
    return { sucesso: false, mensagem: "Não foi possível conectar ao servidor. Verifique sua internet e tente de novo." };
  }
}

// ---- A ENTRADA (login novo, issue #120, 03/12/2026): a matrícula e a senha da pessoa, numa porta só (auth/entrar), para o membro e para a liderança ----
// A resposta diz o passo seguinte: a sessão; "crie a sua senha" (o PIN antigo, a senha provisória da secretaria, a senha antiga fraca); ou, na Geral, a chave
// do aparelho (ou o cadastro da primeira). "Lembrar este aparelho": o servidor põe um cookie só dele (HttpOnly), e a entrada se renova sozinha (renovarEntrada).
const CHAVE_LEMBRADO = "ieadespaAparelhoLembrado";   // só um "sim" para saber se vale tentar renovar: o segredo do aparelho mora no cookie, que a página não lê
let entradaPendente = null;   // { matricula, senha, lembrar } — até a entrada terminar (no fim, o navegador guarda a senha certa: a nova, se foi criada)
let criarSenhaPendente = null;   // { bilhete, matricula }
let segundoFatorPendente = null;   // { bilhete, opcoes, cadastrar }
let entrandoAgora = false;   // o pedido de entrar em curso

async function acessarPainel() {
  const matricula = document.getElementById("matriculaPainel").value.trim();
  const senha = document.getElementById("senhaPainel").value;
  const lembrar = document.getElementById("lembrarAparelho").checked;
  const msg = document.getElementById("resultadoLogin");
  if (!/^\d{1,9}$/.test(matricula)) { msg.textContent = "Digite a sua matrícula (só os números)."; return; }
  if (!senha) { msg.textContent = "Digite a sua senha. Esqueceu, ou é o primeiro acesso? Use os links logo abaixo."; return; }
  if (entrandoAgora) return;   // o clique duplo em "Entrar" não gasta duas tentativas
  entrandoAgora = true;
  msg.textContent = "Entrando…";
  await repetirSairPendente();   // o "Sair" de antes que não chegou ao servidor vai primeiro (com o cookie antigo), para não encerrar a entrada nova
  const data = await postJsonSemSessao(`${API_BASE}/auth/entrar`, { matricula: Number(matricula), senha, lembrar });
  entrandoAgora = false;
  if (!data.sucesso) { msg.textContent = data.mensagem || "Não foi possível entrar."; return; }
  msg.textContent = "";
  entradaPendente = { matricula, senha, lembrar };
  await seguirEntrada(data);
}

// ---- O APARELHO LEMBRADO: ao abrir a página sem sessão na aba, e quando a sessão de 12 h vence (o 401 do fetchProtegido), a entrada se renova sozinha
// pelo cookie do aparelho (auth/renovar). Sem o cookie, vencido (30 dias sem uso) ou encerrado (Sair, "Minhas sessões", senha trocada): a tela de entrar. ----
let renovandoEntrada = null;   // a renovação em curso: uma só, mesmo com várias chamadas recusadas ao mesmo tempo
function aparelhoLembradoNaPagina() { try { return localStorage.getItem(CHAVE_LEMBRADO) === "1"; } catch (_) { return false; } }

// Promise<objeto da entrada | null>. Só a recusa do servidor (401) apaga a marca; sem internet, a marca fica para a próxima vez.
function renovarEntrada() {
  if (!aparelhoLembradoNaPagina()) return Promise.resolve(null);
  if (!renovandoEntrada) {
    renovandoEntrada = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/renovar`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
        const data = await res.json().catch(() => null);
        if (res.status === 401) { try { localStorage.removeItem(CHAVE_LEMBRADO); } catch (_) { /* sem armazenamento */ } }
        if (!res.ok || !data || !data.sucesso || !data.token) return null;
        salvarSessao(data.token, data.nome, data.permissoes, data.matricula, data.nivel, data.escopo, data.geral, data.permissoesGerais, data.restrita);
        return data;
      } catch (_) { return null; }
    })().finally(() => { renovandoEntrada = null; });
  }
  return renovandoEntrada;
}

// Ao abrir: a tela de entrar fica escondida enquanto a renovação responde (sem piscar o formulário para quem já está lembrado).
async function entrarPeloAparelhoLembrado() {
  if (authToken || !aparelhoLembradoNaPagina()) return;
  const tela = document.getElementById("telaPainel");
  tela.classList.add("renovando-entrada");
  const data = await renovarEntrada();
  tela.classList.remove("renovando-entrada");
  if (!data) return;
  if (data.termosPendentes && data.termosPendentes.length > 0) { await mostrarModalTermos(data.termosPendentes); return; }
  mostrarTelaPainelInicial();
}
document.addEventListener("DOMContentLoaded", entrarPeloAparelhoLembrado);

// O passo seguinte de qualquer resposta de entrada (auth/entrar, auth/criar-senha): a sessão, "crie a sua senha" ou a chave da Geral.
async function seguirEntrada(data) {
  if (data.criarSenha) { mostrarCriarSenha(data, entradaPendente && entradaPendente.matricula); return; }
  if (data.segundoFator) { mostrarSegundoFator(data); return; }
  await concluirEntrada(data);
}

async function concluirEntrada(data) {
  const p = entradaPendente || {};
  entradaPendente = null;
  criarSenhaPendente = null;
  segundoFatorPendente = null;
  const matricula = data.matricula != null ? String(data.matricula) : p.matricula;
  salvarSessao(data.token, data.nome, data.permissoes, matricula, data.nivel, data.escopo, data.geral, data.permissoesGerais, data.restrita);
  // (a sessão restrita às cartas, de quem saiu do rol, não lembra o aparelho: o servidor não manda o cookie)
  try { if (p.lembrar && !data.restrita) localStorage.setItem(CHAVE_LEMBRADO, "1"); else localStorage.removeItem(CHAVE_LEMBRADO); } catch (_) { /* sem armazenamento: só não renova sozinho */ }
  guardarSenhaNoNavegador(matricula, p.senha, data.nome);
  ["senhaPainel", "novaSenhaInput", "novaSenhaRepetir"].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("cxSegundoFator").style.display = "none";
  document.getElementById("cxCriarSenha").style.display = "none";
  document.getElementById("resultadoLogin").textContent = "";
  if (data.termosPendentes && data.termosPendentes.length > 0) { await mostrarModalTermos(data.termosPendentes); return; }
  await abrirPainelConteudo(matricula);
}

// Pede ao navegador que guarde a matrícula e a senha (Chrome, Edge e Android pela API de credenciais; o Safari e os outros oferecem pelo próprio formulário).
function guardarSenhaNoNavegador(matricula, senha, nome) {
  try {
    if (!matricula || !senha || typeof window.PasswordCredential !== "function" || !navigator.credentials || typeof navigator.credentials.store !== "function") return;
    navigator.credentials.store(new window.PasswordCredential({ id: String(matricula), password: senha, name: nome || String(matricula) })).catch(() => { /* a pessoa recusou */ });
  } catch (_) { /* navegador sem a API */ }
}

// ---- a GERAL, depois da senha: a chave do aparelho (vD.4), sem código por e-mail ----
// "chave": a pessoa já tem; a tela pede a digital ou o rosto na hora (o botão fica para repetir). "cadastrar": ainda não tem; cadastra a deste aparelho, uma vez.
const temChaveDeAcessoNoNavegador = () => !!(window.SimpleWebAuthnBrowser && SimpleWebAuthnBrowser.browserSupportsWebAuthn());
const MENSAGEM_SEM_CHAVE_NO_NAVEGADOR = "Este navegador não oferece a chave do aparelho. Entre pelo celular ou por um navegador atualizado (Chrome, Edge ou Safari).";

function mostrarSegundoFator(data) {
  const cadastrar = data.segundoFator === "cadastrar";
  segundoFatorPendente = { bilhete: data.bilhete, opcoes: data.opcoes || null, cadastrar };
  document.getElementById("cxLoginPainel").style.display = "block";
  document.getElementById("cxSegundoFator").style.display = "block";
  document.getElementById("btnUsarChaveAcesso").style.display = cadastrar ? "none" : "";
  document.getElementById("btnCadastrarPrimeiraChave").style.display = cadastrar ? "" : "none";
  document.getElementById("segundoFatorTexto").textContent = cadastrar
    ? "Senha certa. Na Geral, a entrada também pede a digital, o rosto ou o bloqueio de tela deste aparelho. Cadastre agora (uma vez só) e entre."
    : "Senha certa. Agora confirme com a digital, o rosto ou o bloqueio de tela deste aparelho.";
  const msg = document.getElementById("resultadoLogin");
  msg.textContent = "";
  if (!temChaveDeAcessoNoNavegador()) { msg.textContent = MENSAGEM_SEM_CHAVE_NO_NAVEGADOR; return; }
  if (!cadastrar) usarChaveAcessoAcao();
}

async function usarChaveAcessoAcao() {
  const p = segundoFatorPendente;
  if (!p) return;
  const msg = document.getElementById("resultadoLogin");
  if (!temChaveDeAcessoNoNavegador()) { msg.textContent = MENSAGEM_SEM_CHAVE_NO_NAVEGADOR; return; }
  try {
    let opcoes = p.opcoes;
    if (!opcoes) {
      const o = await postJsonSemSessao(`${API_BASE}/auth/segundo-fator/chave/opcoes`, { bilhete: p.bilhete });
      if (!o.sucesso) { msg.textContent = o.mensagem; return; }
      opcoes = o.opcoes;
    }
    p.opcoes = null;   // cada desafio vale uma vez
    const resposta = await SimpleWebAuthnBrowser.startAuthentication({ optionsJSON: opcoes });
    const data = await postJsonSemSessao(`${API_BASE}/auth/segundo-fator/chave`, { bilhete: p.bilhete, resposta });
    if (!data.sucesso) { msg.textContent = data.mensagem; return; }
    await concluirEntrada(data);
  } catch (e) {
    msg.textContent = /NotAllowed|Abort/i.test(String(e && e.name))
      ? "A confirmação foi cancelada no aparelho. Toque em \"Confirmar\" para tentar de novo."
      : "Não foi possível usar a chave deste aparelho. Se trocou de aparelho, peça à Secretaria Geral para tirar a chave antiga.";
  }
}

async function cadastrarPrimeiraChaveAcao() {
  const p = segundoFatorPendente;
  if (!p || !p.cadastrar) return;
  const msg = document.getElementById("resultadoLogin");
  if (!temChaveDeAcessoNoNavegador()) { msg.textContent = MENSAGEM_SEM_CHAVE_NO_NAVEGADOR; return; }
  try {
    let opcoes = p.opcoes;
    if (!opcoes) {
      const o = await postJsonSemSessao(`${API_BASE}/auth/segundo-fator/cadastro/opcoes`, { bilhete: p.bilhete });
      if (!o.sucesso) { msg.textContent = o.mensagem; return; }
      opcoes = o.opcoes;
    }
    p.opcoes = null;   // cada desafio vale uma vez
    const resposta = await SimpleWebAuthnBrowser.startRegistration({ optionsJSON: opcoes });
    const data = await postJsonSemSessao(`${API_BASE}/auth/segundo-fator/cadastro`, { bilhete: p.bilhete, resposta, apelido: nomeDoAparelho() });
    if (!data.sucesso) { msg.textContent = data.mensagem; return; }
    mostrarToast("A chave deste aparelho foi cadastrada.", "sucesso");
    await concluirEntrada(data);
  } catch (e) {
    const nome = String(e && e.name);
    msg.textContent = /InvalidState/i.test(nome)
      ? "Este aparelho já tem uma chave para a sua matrícula. Cancele e entre de novo com a senha."
      : /NotAllowed|Abort/i.test(nome)
        ? "O cadastro foi cancelado no aparelho. Toque em \"Cadastrar\" para tentar de novo."
        : "O aparelho não conseguiu cadastrar a chave. Tente de novo ou use outro aparelho.";
  }
}

// O nome que aparece em "Chaves de acesso" (para saber de qual aparelho é cada chave).
function nomeDoAparelho() {
  const ua = String(navigator.userAgent || "");
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "Celular Android" : "Tablet Android";
  if (/Mac OS X/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Computador Windows";
  return "Este aparelho";
}

function cancelarSegundoFatorAcao() {
  segundoFatorPendente = null;
  entradaPendente = null;
  document.getElementById("cxSegundoFator").style.display = "none";
  document.getElementById("resultadoLogin").textContent = "";
  document.getElementById("senhaPainel").value = "";
}

// ---- "CRIE A SUA SENHA": uma vez, com o bilhete de 5 minutos que a credencial certa abriu (auth/entrar ou o código do "esqueci") ----
// A tela é a da r37-senha "provisoria" (aprovada em 08/12/2026): a matrícula fixa com o nome, o olho na nova senha, as duas conferências enquanto a pessoa
// digita, "Lembrar este aparelho" (começa como estava na entrada) e, para a provisória, o rodapé com a validade (senhaPessoa.VALIDADE_PROVISORIA_DIAS = 7).
const TEXTO_CRIAR_SENHA = {
  PIN: "O PIN de 4 números acabou: agora cada pessoa entra com a sua senha. Crie a sua (uma vez só) e entre.",
  PROVISORIA: "Você entrou com a senha provisória da secretaria. Crie agora a sua senha, que só você sabe: ela vale para tudo no sistema.",
  FRACA: "A sua senha antiga é fácil de adivinhar. Crie uma nova: ela vale para tudo no sistema.",
  ESQUECI: "Código confirmado. Crie a sua nova senha."
};
// as boas-vindas sobre a foto (notebook): a de sempre e a de quem está criando a senha
const FRASES_DA_ENTRADA = {
  entrar: ["Que bom ter você de volta.", "Entre para cuidar da sua congregação, do seu departamento ou dos seus dados."],
  criar: ["Seja bem-vindo ao sistema.", "Crie a sua senha uma vez e entre para cuidar do seu trabalho ou dos seus dados."]
};
function frasesDaEntrada(qual) {
  const [titulo, texto] = FRASES_DA_ENTRADA[qual] || FRASES_DA_ENTRADA.entrar;
  document.getElementById("boasvindasTitulo").textContent = titulo;
  document.getElementById("boasvindasTexto").textContent = texto;
}
// a senha só aparece enquanto a pessoa quer: o olho alterna (os dois campos juntos, para ela conferir a repetição também)
function verNovaSenha(mostrar) {
  ["novaSenhaInput", "novaSenhaRepetir"].forEach((id) => { document.getElementById(id).type = mostrar ? "text" : "password"; });
  const botao = document.getElementById("btnVerNovaSenha");
  botao.setAttribute("aria-pressed", mostrar ? "true" : "false");
  botao.setAttribute("aria-label", mostrar ? "Esconder a senha" : "Mostrar a senha");
  const icone = botao.querySelector("[data-icone]");
  icone.dataset.icone = mostrar ? "olhoRiscado" : "olho";
  if (typeof pintarIcones === "function") pintarIcones(botao);
}
function alternarVerNovaSenhaAcao() {
  verNovaSenha(document.getElementById("novaSenhaInput").type === "password");
}
// as duas conferências da tela, ao vivo: verde quando a regra já vale (a mesma regra que o "Salvar" confere e que o servidor confere de novo)
function conferirNovaSenhaAcao() {
  const senha = document.getElementById("novaSenhaInput").value;
  const repetir = document.getElementById("novaSenhaRepetir").value;
  document.getElementById("regraOitoCaracteres").classList.toggle("ok", [...senha].length >= 8);
  document.getElementById("regraDuasIguais").classList.toggle("ok", senha.length > 0 && senha === repetir);
}
function mostrarCriarSenha(data, matricula) {
  const lembrar = entradaPendente ? !!entradaPendente.lembrar : document.getElementById("lembrarAparelho").checked;
  criarSenhaPendente = { bilhete: data.bilhete, matricula: String(matricula || "") };
  entradaPendente = { matricula: criarSenhaPendente.matricula, senha: null, lembrar };   // a senha antiga (o PIN, a provisória) nunca vai para o navegador
  document.getElementById("cxLoginPainel").style.display = "none";
  document.getElementById("cxPainelConteudo").style.display = "none";
  document.getElementById("cxCriarSenha").style.display = "block";
  document.getElementById("criarSenhaTexto").textContent = TEXTO_CRIAR_SENHA[data.criarSenha] || TEXTO_CRIAR_SENHA.ESQUECI;
  document.getElementById("criarSenhaMatricula").value = criarSenhaPendente.matricula;
  const nome = typeof data.nome === "string" ? data.nome.trim() : "";
  document.getElementById("criarSenhaQuem").textContent = nome ? `${criarSenhaPendente.matricula} · ${nome}` : criarSenhaPendente.matricula;
  document.getElementById("criarSenhaRodape").hidden = data.criarSenha !== "PROVISORIA";
  document.getElementById("criarLembrar").checked = lembrar;
  document.getElementById("resultadoCriarSenha").textContent = "";
  ["senhaPainel", "novaSenhaInput", "novaSenhaRepetir"].forEach((id) => { document.getElementById(id).value = ""; });
  verNovaSenha(false);
  conferirNovaSenhaAcao();
  frasesDaEntrada("criar");
  document.getElementById("novaSenhaInput").focus();
}

async function criarSenhaAcao() {
  const p = criarSenhaPendente;
  const msg = document.getElementById("resultadoCriarSenha");
  if (!p) { msg.textContent = "A confirmação venceu. Entre de novo com a matrícula e a senha."; return; }
  const senha = document.getElementById("novaSenhaInput").value;
  const repetir = document.getElementById("novaSenhaRepetir").value;
  if ([...senha].length < 8) { msg.textContent = "A senha precisa ter pelo menos 8 caracteres."; return; }
  if (senha !== repetir) { msg.textContent = "As duas senhas não são iguais. Digite de novo."; return; }
  if (p.enviando) return;   // o clique duplo em "Salvar" não manda dois pedidos
  p.enviando = true;
  msg.textContent = "Salvando…";
  const lembrar = document.getElementById("criarLembrar").checked;
  const data = await postJsonSemSessao(`${API_BASE}/auth/criar-senha`, { bilhete: p.bilhete, senha, lembrar });
  p.enviando = false;
  if (!data.sucesso) { msg.textContent = data.mensagem || "Não foi possível salvar a senha."; return; }
  msg.textContent = "";
  criarSenhaPendente = null;
  entradaPendente = { matricula: p.matricula, senha, lembrar };
  verNovaSenha(false);
  document.getElementById("cxCriarSenha").style.display = "none";
  frasesDaEntrada("entrar");
  await seguirEntrada(data);
}

function cancelarCriarSenhaAcao() {
  criarSenhaPendente = null;
  entradaPendente = null;
  ["novaSenhaInput", "novaSenhaRepetir"].forEach((id) => { document.getElementById(id).value = ""; });
  verNovaSenha(false);
  document.getElementById("cxCriarSenha").style.display = "none";
  document.getElementById("cxLoginPainel").style.display = "block";
  document.getElementById("resultadoLogin").textContent = "";
  frasesDaEntrada("entrar");
}

// Confirmação reforçada (os atos de dinheiro grande, cargo, delegação, exclusão LGPD): a rota responde 428 quando a última confirmação passou de 10 minutos e
// diz como confirmar (`confirmarCom`): na Geral, a chave do aparelho; nos outros cargos, a senha de novo (login novo, 03/12/2026: sem código por e-mail).
// Confirmada, a sessão é reassinada com o carimbo novo e a chamada se repete uma vez (fetchProtegido).
async function confirmarFatorAgora(com) {
  const cabecalhos = { "Content-Type": "application/json" };
  const chamar = (caminho, corpo) => fetchProtegido(`${API_BASE}/chaves-acesso/${caminho}`, { method: "POST", headers: cabecalhos, body: JSON.stringify(corpo || {}), semFator: true }).then((r) => r.json());
  let data = null;
  if (com === "CHAVE") {
    if (!temChaveDeAcessoNoNavegador()) { mostrarToast("Este ato pede a chave do aparelho, e este navegador não a oferece. Use o celular ou o computador em que ela está cadastrada.", "erro"); return false; }
    const o = await chamar("confirmar/opcoes");
    if (!o.sucesso) { mostrarToast(o.mensagem || "Não foi possível pedir a confirmação.", "erro"); return false; }
    try {
      const resposta = await SimpleWebAuthnBrowser.startAuthentication({ optionsJSON: o.opcoes });
      data = await chamar("confirmar", { resposta });
    } catch (_) { mostrarToast("A confirmação foi cancelada no aparelho.", "erro"); return false; }
  } else {
    const senha = await pedirSenhaDeNovo();
    if (!senha) return false;
    data = await chamar("confirmar/senha", { senha });
  }
  if (!data || !data.sucesso) { mostrarToast((data && data.mensagem) || "Não foi possível confirmar.", "erro"); return false; }
  authToken = data.token;
  sessionStorage.setItem("authToken", data.token);
  return true;
}

// Promise<string|null> — a senha digitada num campo de senha de verdade (o gerenciador do navegador preenche), ou null se cancelou.
function pedirSenhaDeNovo() {
  return new Promise((resolve) => {
    const caixa = document.getElementById("modalCaixa");
    caixa.innerHTML = `
      <h3>Confirme que é você</h3>
      <p>Este ato pede a sua senha de novo.</p>
      <form id="formConfirmarSenha" method="post" action="#">
        <input type="text" name="username" class="campo-so-gerenciador" autocomplete="username" readonly tabindex="-1" aria-hidden="true" value="${escaparHtmlEbd(authMatricula || "")}" />
        <div class="input-group"><label for="modalSenha">Senha</label><input type="password" id="modalSenha" maxlength="200" autocomplete="current-password" /></div>
        <div class="modal-acoes">
          <button type="button" class="btn-confirmar btn-secundario" id="modalCancelar">Cancelar</button>
          <button type="submit" class="btn-confirmar" id="modalConfirmar">Confirmar</button>
        </div>
      </form>`;
    document.getElementById("modalOverlay").classList.remove("escondido");
    const campo = document.getElementById("modalSenha");
    campo.focus();
    document.getElementById("formConfirmarSenha").onsubmit = (ev) => { ev.preventDefault(); const v = campo.value; fecharModal(); resolve(v || null); };
    document.getElementById("modalCancelar").onclick = () => { fecharModal(); resolve(null); };
  });
}

// Meu Painel → Segurança: as chaves de acesso da própria pessoa
async function carregarChavesAcesso() {
  const c = document.getElementById("resultadoChavesAcesso");
  if (!c) return;
  if (!authToken) { c.innerHTML = "<p class='subtitle'>Entre no sistema para ver as suas chaves.</p>"; return; }
  const res = await fetchProtegido(`${API_BASE}/chaves-acesso`, { semFator: true });
  if (res.status === 403) { c.innerHTML = "<p class='subtitle'>As chaves de acesso são da liderança. Para entrar, a sua senha basta.</p>"; return; }
  const data = await jsonDaTela(res, c, "lista");
  if (data === null) return;
  if (data.sucesso === false) { c.innerHTML = `<p class='subtitle'>${escaparHtmlEbd(data.mensagem || "")}</p>`; return; }
  const chaves = Array.isArray(data.chaves) ? data.chaves : [];
  const linhas = chaves.map((k) => `<tr>
      <td>${escaparHtmlEbd(k.apelido || "(sem nome)")}</td>
      <td>${k.criadoEm ? new Date(k.criadoEm).toLocaleDateString("pt-BR") : "—"}</td>
      <td>${k.ultimoUsoEm ? new Date(k.ultimoUsoEm).toLocaleString("pt-BR") : "nunca"}</td>
      <td class="acoes-inline"><button class="btn-link btn-link-perigo" data-on-click="removerChaveAcessoAcao" data-args-click="${argsAttr(Number(k.chaveId))}">Remover</button></td>
    </tr>`).join("");
  const tabela = linhas
    ? `<table class="tabela-frequencia"><thead><tr><th>Aparelho</th><th>Cadastrada em</th><th>Último uso</th><th></th></tr></thead><tbody>${linhas}</tbody></table>`
    : `<p class='subtitle'>Nenhuma chave cadastrada ainda. ${data.confirmarCom === "CHAVE" ? "Na Geral, a próxima entrada pede o cadastro da chave deste aparelho." : "Nos outros cargos, a confirmação é a sua senha; a chave é opcional."}</p>`;
  const botao = temChaveDeAcessoNoNavegador()
    ? `<button class="btn-confirmar" type="button" data-on-click="cadastrarChaveAcessoAcao">🔑 Cadastrar este aparelho</button>`
    : "<span class='subtitle'>Este navegador não oferece chave de acesso; tente no celular ou num navegador atual.</span>";
  c.innerHTML = `${tabela}<p style="margin-top:8px;">${botao}</p>`;
}

async function cadastrarChaveAcessoAcao() {
  const apelido = await pedirTexto("Dê um nome a este aparelho (ex.: Celular da Maria):", "Nome do aparelho", "");
  if (apelido === null || apelido === undefined) return;
  const cabecalhos = { "Content-Type": "application/json" };
  const o = await (await fetchProtegido(`${API_BASE}/chaves-acesso/registrar/opcoes`, { method: "POST", headers: cabecalhos, body: "{}" })).json();
  if (!o.sucesso) { mostrarToast(o.mensagem || "Não foi possível iniciar o cadastro.", "erro"); return; }
  let resposta;
  try { resposta = await SimpleWebAuthnBrowser.startRegistration({ optionsJSON: o.opcoes }); }
  catch (e) {
    mostrarToast(/InvalidState/i.test(String(e && e.name)) ? "Este aparelho já tem uma chave cadastrada para a sua matrícula." : "O cadastro foi cancelado ou o aparelho não respondeu.", "erro");
    return;
  }
  const r = await (await fetchProtegido(`${API_BASE}/chaves-acesso/registrar`, { method: "POST", headers: cabecalhos, body: JSON.stringify({ resposta, apelido: String(apelido).trim() }) })).json();
  mostrarToast(r.mensagem || (r.sucesso ? "Chave cadastrada." : "Não foi possível cadastrar."), r.sucesso ? "sucesso" : "erro");
  if (r.sucesso) carregarChavesAcesso();
}

async function removerChaveAcessoAcao(chaveId) {
  if (!(await confirmarAcao("Remover esta chave de acesso? Este aparelho deixa de confirmar a sua entrada.", "Remover"))) return;
  const r = await (await fetchProtegido(`${API_BASE}/chaves-acesso/remover`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chaveId: Number(chaveId) }) })).json();
  mostrarToast(r.mensagem || "", r.sucesso ? "sucesso" : "erro");
  if (r.sucesso) carregarChavesAcesso();
}

// Secretaria (permissão "pessoas"), na ficha da pessoa: gera a SENHA PROVISÓRIA (login novo) para quem não tem e-mail, esqueceu ou ficou bloqueado. Aparece
// uma vez só; vale 7 dias e só serve para a pessoa criar a dela.
async function gerarSenhaProvisoriaAcao(membroId) {
  const nome = ((window._pessoasCache || []).find(x => x.membroId === membroId) || {}).nome || `matrícula ${membroId}`;
  if (!(await confirmarAcao(`Gerar uma senha provisória para ${nome}? A senha de agora deixa de valer e as sessões abertas dela se encerram.`, "Gerar senha"))) return;
  const cx = document.getElementById("resultadoSenhaProvisoria");
  let data;
  try {
    const res = await fetchProtegido(`${API_BASE}/gestao/pin-membro`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ membroId }) });
    data = await res.json();
  } catch (_) { return; }
  if (!data.sucesso) { cx.textContent = data.mensagem || "Não foi possível gerar a senha provisória."; return; }
  cx.innerHTML = `<p class="vol-selo-ok">Senha provisória de ${escaparHtmlEbd(data.nome)}: <strong style="font-size:1.4rem;letter-spacing:0.12em;">${escaparHtmlEbd(data.senhaProvisoria)}</strong></p>
    <p class="subtitle">Entregue pessoalmente. Vale por ${Number(data.validadeDias)} dias; ao entrar com ela, a pessoa cria a própria senha. Esta tela não mostra a senha de novo.${data.avisadoPorEmail ? " A pessoa também foi avisada por e-mail." : ""}</p>${!data.avisadoPorEmail && data.avisoEmailNaoSaiu ? `
    <p class="vol-aviso">Atenção: o aviso por e-mail não saiu; avise a pessoa por outro meio.</p>` : ""}`;   // o aviso que não saiu, em destaque (o estilo de aviso da tela)
}

// ---- Termos de Compromisso/Confidencialidade (v2.7) — bloqueio real, ver
// api/shared/auth.js exigirLogin. Reaproveita o modal genérico (#modalOverlay/
// #modalCaixa) sem botão de cancelar — só sai assinando.
let filaTermosPendentes = [];
let catalogoTermosCache = null;

async function mostrarModalTermos(tipos) {
  filaTermosPendentes = tipos.slice();
  await renderizarProximoTermo();
}

async function renderizarProximoTermo() {
  if (filaTermosPendentes.length === 0) {
    fecharModal();
    await abrirPainelConteudo(authMatricula);
    return;
  }
  if (!catalogoTermosCache) {
    const res = await fetchProtegido(`${API_BASE}/termos`);
    const data = await res.json();
    catalogoTermosCache = data.termos || {};
  }
  const tipo = filaTermosPendentes[0];
  const termo = catalogoTermosCache[tipo];
  const caixa = document.getElementById("modalCaixa");
  caixa.innerHTML = `
    <h3>${termo ? escaparHtmlEbd(termo.titulo) : escaparHtmlEbd(tipo)}</h3>
    <div style="max-height:300px; overflow-y:auto; border:1px solid var(--cor-borda, #ccc); padding:10px; margin-bottom:12px; text-align:justify;">
      ${termo ? escaparHtmlEbd(termo.texto) : ""}
    </div>
    <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">
      <input type="checkbox" id="checkTermoLido" /> Li e concordo com os termos acima.
    </label>
    <div class="modal-acoes">
      <button class="btn-confirmar" id="modalConfirmar" disabled>✅ Assinar e continuar</button>
    </div>
  `;
  document.getElementById("modalOverlay").classList.remove("escondido");
  const checkbox = document.getElementById("checkTermoLido");
  const botao = document.getElementById("modalConfirmar");
  checkbox.onchange = () => { botao.disabled = !checkbox.checked; };
  botao.onclick = () => assinarTermoAtual(tipo);
}

async function assinarTermoAtual(tipo) {
  const res = await fetchProtegido(`${API_BASE}/termos/${tipo}`, { method: "POST" });
  const data = await res.json();
  if (!data.sucesso) {
    mostrarToast(data.mensagem || "Erro ao assinar o termo.", "erro");
    return;
  }
  authToken = data.token;
  sessionStorage.setItem("authToken", authToken);
  filaTermosPendentes.shift();
  await renderizarProximoTermo();
}

async function abrirPainelConteudo(matricula) {
  document.getElementById("cxLoginPainel").style.display = "none";
  document.getElementById("cxCriarSenha").style.display = "none";
  document.getElementById("cxPainelConteudo").style.display = "flex";
  document.getElementById("telaPainel").classList.remove("tela-entrada");
  document.getElementById("nomeLogado").textContent = authNome || "";
  if (typeof atualizarCartaoUsuarioCasca === "function") atualizarCartaoUsuarioCasca();   // FASE 10: o cartão da pessoa no pé do menu
  // quem saiu do rol com a carta: só "Minhas cartas" (nada do painel, dos avisos nem da busca, que o servidor recusa para esta sessão)
  if (authRestrita === "CARTAS" && typeof abrirCascaDasCartas === "function") { abrirCascaDasCartas(); return; }
  // FASE 10 — o Início: "Graça e paz, <primeiro nome>" (textContent: o nome nunca vira HTML)
  const saudacao = document.getElementById("inicioSaudacao");
  if (saudacao) saudacao.textContent = authNome ? `Graça e paz, ${String(authNome).trim().split(/\s+/)[0]}` : "Graça e paz!";
  // "Trocar a minha senha" é de todos (login novo): a matrícula vai no campo escondido, para o navegador guardar a senha nova junto dela
  document.getElementById("trocarSenhaMatricula").value = authMatricula || "";
  await carregarTurmasProfessorEbd();
  aplicarPermissoesNoMenu();
  await carregarPainelPessoal(matricula);
  // vB.2 — sino de notificações: só existe pra quem entrou com senha (tem
  // Lideranca/matrícula de destinatário válido); quem entrou só com
  // matrícula pro check-in não tem authToken, então nem tenta.
  document.getElementById("btnSino").style.display = authToken ? "inline-block" : "none";
  if (authToken) await atualizarBadgeNotificacoes();
  // vB.4 — busca global: mesma restrição do sino (sem Lideranca, ninguém
  // tem permissão nenhuma pra nenhuma fonte de busca).
  document.getElementById("campoBuscaGlobal").parentElement.style.display = authToken ? "block" : "none";
  // vB.5 — push é por matrícula autenticada (qualquer entrada com a senha dá
  // authToken); check-in só com
  // matrícula (sem token) nunca vê o botão.
  if (authToken) await configurarBotaoPush();
  // vB.7 — "Meu Perfil" é a sub-aba visível por padrão ao entrar (nunca
  // passa por mostrarSubAbaMeupainel('perfil') no login), por isso carrega
  // direto aqui também, não só na troca de sub-aba.
  if (authToken) await carregarPainelInicial();
  // v7.15 — a faixa "Crise ativa — porta-voz único" no alto de toda tela da liderança (sem esperar: não atrasa a entrada)
  if (typeof crsAtualizarFaixa === "function") crsAtualizarFaixa();
  // v6.10 — chamada da EBD feita sem internet: envia assim que há sessão.
  agendarSincronizacaoOfflineEbd();
}

// ---- BUSCA GLOBAL (vB.4) — FASE 10: num PAINEL DO LADO (rodada 6): o campo no alto do painel (Ctrl K abre); dentro de um módulo, ela fica presa a ele
// ("Só neste módulo"), com "Procurar em todo o sistema" ----
let timeoutBuscaGlobal = null, buscaSoModulo = true, ultimoTermoBusca = "", ultimosResultadosBusca = [];
function abrirPainelBusca() {
  const painel = document.getElementById("painelBuscaGlobal");
  const campoTopo = document.getElementById("campoBuscaGlobal");
  const campo = document.getElementById("campoBuscaLado");
  if (!painel || !campo) return;
  fecharPaineisLado();
  painel.style.display = "flex";
  document.getElementById("fundoPainelLado").classList.add("visivel");
  if (campoTopo && campoTopo.value && !campo.value) campo.value = campoTopo.value;
  if (campoTopo) campoTopo.value = "";
  buscaSoModulo = true;
  campo.focus();
  campo.select();   // reabrir com a busca anterior selecionada: o que se digitar substitui
  desenharFiltroBuscaModulo();
  if (campo.value.trim().length >= 2) executarBuscaGlobal(campo.value.trim());
  else document.getElementById("resultadosBuscaGlobal").innerHTML = "<div class=\"painel-notificacoes-vazio\">Digite pelo menos 2 letras.</div>";
}
function onDigitarBuscaGlobal() { abrirPainelBusca(); }
function onDigitarBuscaLado() {
  clearTimeout(timeoutBuscaGlobal);
  const termo = document.getElementById("campoBuscaLado").value.trim();
  if (termo.length < 2) { document.getElementById("resultadosBuscaGlobal").innerHTML = "<div class=\"painel-notificacoes-vazio\">Digite pelo menos 2 letras.</div>"; return; }
  timeoutBuscaGlobal = setTimeout(() => executarBuscaGlobal(termo), 300);
}
function moduloDaBusca() { return (typeof moduloAtual !== "undefined" && moduloAtual && MODULOS[moduloAtual]) ? MODULOS[moduloAtual] : null; }
function desenharFiltroBuscaModulo(totalFora) {
  const caixa = document.getElementById("filtroBuscaModulo");
  if (!caixa) return;
  const mod = moduloDaBusca();
  if (!mod) { caixa.innerHTML = ""; return; }
  caixa.innerHTML = `<button type="button" class="chip-filtro ${buscaSoModulo ? "ativo" : ""}" data-on-click="alternarBuscaSoModulo">Só neste módulo: ${escaparHtmlEbd(mod.titulo)}${buscaSoModulo ? " ✕" : ""}</button>`
    + (buscaSoModulo && totalFora ? ` <button type="button" class="btn-link" data-on-click="alternarBuscaSoModulo">Procurar em todo o sistema (${Number(totalFora)})</button>` : "");
}
function alternarBuscaSoModulo() {
  buscaSoModulo = !buscaSoModulo;
  desenharResultadosBusca();
}
async function executarBuscaGlobal(termo) {
  const caixa = document.getElementById("resultadosBuscaGlobal");
  ultimoTermoBusca = termo;
  caixa.innerHTML = "<div class=\"painel-notificacoes-vazio\">Buscando...</div>";
  try {
    const res = await fetchProtegido(`${API_BASE}/busca-global?q=${encodeURIComponent(termo)}`);
    const lista = await res.json();
    if (termo !== ultimoTermoBusca) return;   // chegou a resposta de uma busca antiga: a tela já mostra a nova
    ultimosResultadosBusca = Array.isArray(lista) ? lista : [];
    desenharResultadosBusca();
  } catch (e) {
    caixa.innerHTML = "<div class=\"painel-notificacoes-vazio\">Não foi possível buscar.</div>";
  }
}
function desenharResultadosBusca() {
  const caixa = document.getElementById("resultadosBuscaGlobal");
  const mod = moduloDaBusca();
  const todos = ultimosResultadosBusca;
  const lista = mod && buscaSoModulo ? todos.filter((r) => mod.abas.includes(r.aba) || (r.aba === "pessoas" && mod.abas.includes("membros"))) : todos;
  desenharFiltroBuscaModulo(todos.length - lista.length);
  if (lista.length === 0) {
    caixa.innerHTML = `<div class="painel-notificacoes-vazio">${todos.length && mod && buscaSoModulo ? "Nada neste módulo." : "Nada encontrado."}</div>`;
    return;
  }
  caixa.innerHTML = `<p class="painel-lado-rotulo">${lista.length} resultado(s)</p>` + lista.map((r) => `
      <div class="item-notificacao" data-on-click="irParaResultadoBusca" data-args-click="${argsAttr(String(r.aba || ""), r.membroId ? Number(r.membroId) : null)}" tabindex="0" role="button" data-on-keydown="ativarComTeclado" data-args-keydown="${argsAttr(ARG.evento, ARG.elemento)}">
        <span class="titulo-notificacao">${escaparHtmlEbd(r.titulo)}</span>
        <span>${escaparHtmlEbd(r.tipo)} — ${escaparHtmlEbd(r.subtitulo || "")}</span>
      </div>
    `).join("");
}

function irParaResultadoBusca(aba, membroId) {
  fecharPaineisLado();
  document.getElementById("campoBuscaGlobal").value = "";
  document.getElementById("campoBuscaLado").value = "";
  // FASE 10 (19/11/2026) — a pessoa achada abre direto na ficha 360 das telas novas de Membros (app/svelte, por modulos/casca.js)
  if (aba === "pessoas" && typeof abrirMembrosCasca === "function") { abrirMembrosCasca(membroId ? { tela: "ficha", id: Number(membroId), secao: "resumo" } : { tela: "pessoas" }); return; }
  if (aba) mostrarAbaSecretaria(aba);
}

// FASE 10 — fecha os painéis do lado (avisos e busca): pelo ✕, pelo fundo escurecido ou pelo Esc
function fecharPaineisLado() {
  ["painelBuscaGlobal", "painelNotificacoes"].forEach((id) => { const p = document.getElementById(id); if (p) p.style.display = "none"; });
  const fundo = document.getElementById("fundoPainelLado");
  if (fundo) fundo.classList.remove("visivel");
}

// ---- SINO DE NOTIFICAÇÕES (vB.2 — Motor de notificações) ----
async function atualizarBadgeNotificacoes() {
  try {
    const res = await fetchProtegido(`${API_BASE}/notificacoes/contagem`);
    const data = await res.json();
    const badge = document.getElementById("badgeSino");
    if (data.naoLidas > 0) {
      badge.textContent = data.naoLidas > 99 ? "99+" : data.naoLidas;
      badge.style.display = "inline-block";
    } else {
      badge.style.display = "none";
    }
  } catch (e) { /* sessão expirada já é tratada em fetchProtegido */ }
}

// FASE 10 — os AVISOS num PAINEL DO LADO (rodadas 4 a 6): "Só o que eu preciso resolver" ligado (os fluxos que estão com a pessoa + os avisos
// não lidos); desligado, todos os avisos abertos. O quadro de filtros (por assunto) começa recolhido.
let avisosSoResolver = true, avisosCategoria = null, avisosFiltrosAbertos = false, avisosDados = { lista: [], tarefas: [] };
async function alternarPainelNotificacoes() {
  const painel = document.getElementById("painelNotificacoes");
  const abrindo = painel.style.display === "none";
  fecharPaineisLado();
  if (!abrindo) return;
  painel.style.display = "flex";
  document.getElementById("fundoPainelLado").classList.add("visivel");
  await carregarPainelNotificacoes();
}

async function carregarPainelNotificacoes() {
  const container = document.getElementById("listaNotificacoes");
  container.innerHTML = "<div class=\"painel-notificacoes-vazio\">Carregando...</div>";
  try {
    const res = await fetchProtegido(`${API_BASE}/notificacoes?status=abertas`);
    const lista = await res.json();
    let tarefas = [];
    if (sessaoDeLiderancaNaTela()) {
      try { const rf = await fetchProtegido(`${API_BASE}/fluxos?filtro=comigo`); const t = await rf.json(); tarefas = Array.isArray(t) ? t : []; } catch (e) { tarefas = []; }
    }
    avisosDados = { lista: Array.isArray(lista) ? lista : [], tarefas };
    desenharAvisos();
  } catch (e) {
    container.innerHTML = "<div class=\"painel-notificacoes-vazio\">Não foi possível carregar.</div>";
  }
}

const ROTULO_CATEGORIA_AVISO = (c) => String(c || "Outros").replace(/_/g, " ").toLowerCase().replace(/^./, (x) => x.toUpperCase());
function desenharAvisos() {
  const container = document.getElementById("listaNotificacoes");
  const { lista, tarefas } = avisosDados;
  const naoLidas = lista.filter((n) => !n.lida);
  const contagem = document.getElementById("avisosContagemResolver");
  if (contagem) contagem.textContent = `(${naoLidas.length + tarefas.length})`;
  const btn = document.getElementById("btnAvisosSoResolver");
  if (btn) { btn.classList.toggle("ativa", avisosSoResolver); btn.setAttribute("aria-pressed", avisosSoResolver ? "true" : "false"); }
  // o quadro de filtros: os assuntos que existem nos avisos de agora
  const categorias = [...new Set(lista.map((n) => n.categoria).filter(Boolean))];
  const filtros = document.getElementById("avisosFiltros");
  if (filtros) {
    filtros.style.display = avisosFiltrosAbertos ? "flex" : "none";
    filtros.innerHTML = categorias.length
      ? [`<button type="button" class="chip-filtro ${avisosCategoria ? "" : "ativo"}" data-on-click="filtrarAvisosCategoria" data-args-click="${argsAttr("")}">Todos</button>`]
        .concat(categorias.map((c) => `<button type="button" class="chip-filtro ${avisosCategoria === c ? "ativo" : ""}" data-on-click="filtrarAvisosCategoria" data-args-click="${argsAttr(String(c))}">${escaparHtmlEbd(ROTULO_CATEGORIA_AVISO(c))}</button>`)).join("")
      : "<span class=\"subtitle\">Sem assuntos para filtrar.</span>";
  }
  const btnF = document.getElementById("btnFiltrosAvisos");
  if (btnF) btnF.setAttribute("aria-expanded", avisosFiltrosAbertos ? "true" : "false");
  const itens = lista.filter((n) => (!avisosSoResolver || !n.lida) && (!avisosCategoria || n.categoria === avisosCategoria));
  let html = "";
  if (tarefas.length && !avisosCategoria) {
    html += `<p class="painel-lado-rotulo">Precisa de você (${tarefas.length})</p>` + tarefas.slice(0, 5).map((f) => `
      <div class="item-notificacao item-resolver" data-on-click="abrirMinhasTarefasDosAvisos" tabindex="0" role="button" data-on-keydown="ativarComTeclado" data-args-keydown="${argsAttr(ARG.evento, ARG.elemento)}">
        <span class="titulo-notificacao">${escaparHtmlEbd(f.tipoFluxoNome)}${f.atrasado ? " · atrasado" : ""}</span>
        <span>${escaparHtmlEbd(f.etapaNome)} — prazo ${escaparHtmlEbd(new Date(f.prazoEtapaEm).toLocaleDateString("pt-BR"))}</span>
      </div>`).join("") + (tarefas.length > 5 ? `<button type="button" class="btn-link" data-on-click="abrirMinhasTarefasDosAvisos">Ver as ${tarefas.length} tarefas</button>` : "");
  }
  if (itens.length) {
    html += `<p class="painel-lado-rotulo">${avisosSoResolver ? "Não lidos" : "Avisos"} (${itens.length})</p>` + itens.map((n) => `
      <div class="item-notificacao ${n.lida ? "lida" : ""}" data-on-click="abrirNotificacao" data-args-click="${argsAttr(Number(n.notificacaoId))}">
        <span class="titulo-notificacao">${escaparHtmlEbd(n.titulo)}</span>
        <span>${escaparHtmlEbd(n.mensagem)}</span>
        <div class="rodape-notificacao">
          <span>${escaparHtmlEbd(ROTULO_CATEGORIA_AVISO(n.categoria))} · ${new Date(n.criadaEm).toLocaleString("pt-BR")}</span>
          <button class="btn-link" data-on-click="arquivarNotificacao" data-args-click="${argsAttr(Number(n.notificacaoId))}" data-stop="click">Arquivar</button>
        </div>
      </div>
    `).join("");
  }
  container.innerHTML = html || `<div class="painel-notificacoes-vazio">${avisosSoResolver ? "Nada para você resolver agora." : "Nenhum aviso por aqui."}</div>`;
}
function alternarAvisosSoResolver() { avisosSoResolver = !avisosSoResolver; desenharAvisos(); }
function alternarFiltrosAvisos() { avisosFiltrosAbertos = !avisosFiltrosAbertos; desenharAvisos(); }
function filtrarAvisosCategoria(categoria) { avisosCategoria = categoria || null; desenharAvisos(); }
function abrirMinhasTarefasDosAvisos() {
  fecharPaineisLado();
  if (typeof moduloAtual !== "undefined" && moduloAtual) sairDoModulo();
  mostrarSubAbaMeupainel("tarefas");
}

// ---- MINHAS TAREFAS (vB.3 — Motor de workflow genérico) ----
// Só existe pra quem logou com senha (tem Lideranca de verdade — sem isso
// ninguém pode ser "responsável" por etapa nenhuma). Quem entrou só com
// matrícula pro check-in nunca teve authToken, então nem tenta chamar a API.
let filtroMinhasTarefasAtual = "comigo";
function filtrarMinhasTarefas(filtro) {
  filtroMinhasTarefasAtual = filtro;
  document.getElementById("btnFiltroTarefasComigo").classList.toggle("ativo", filtro === "comigo");
  document.getElementById("btnFiltroTarefasAtrasadas").classList.toggle("ativo", filtro === "atrasados");
  carregarMinhasTarefas(filtro);
}

async function carregarMinhasTarefas(filtro) {
  const container = document.getElementById("resultadoMinhasTarefas");
  if (!sessaoDeLiderancaNaTela()) {
    container.innerHTML = "<p class=\"subtitle\">Disponível só para quem entra com a senha de acesso administrativo (papel de Liderança).</p>";
    return;
  }
  container.innerHTML = "<p class=\"subtitle\">Carregando...</p>";
  const res = await fetchProtegido(`${API_BASE}/fluxos?filtro=${filtro}`);
  const lista = await jsonDaTela(res, container, "lista");
  if (lista === null) return;
  if (!Array.isArray(lista) || lista.length === 0) {
    container.innerHTML = `<p class="subtitle">Nenhum fluxo ${filtro === "atrasados" ? "atrasado" : "com você"} no momento.</p>`;
    return;
  }
  let html = `<table class="tabela-frequencia"><thead><tr>
    <th>Fluxo</th><th>Etapa</th><th>Prazo</th><th></th>
  </tr></thead><tbody>`;
  lista.forEach(f => {
    const prazo = new Date(f.prazoEtapaEm).toLocaleDateString("pt-BR");
    html += `<tr>
      <td>${escaparHtmlEbd(f.tipoFluxoNome)}${f.escalonadoNivel ? ` <small style="color:var(--cor-texto-suave);">(escalonado)</small>` : ""}</td>
      <td>${escaparHtmlEbd(f.etapaNome)}</td>
      <td>${f.atrasado ? `<span class="badge-status badge-desligado">${prazo}</span>` : prazo}</td>
      <td class="acoes-inline">
        <button class="btn-link" data-on-click="acaoMinhaTarefa" data-args-click="${argsAttr(f.instanciaId, "APROVAR")}">Aprovar</button>
        <button class="btn-link" data-on-click="acaoMinhaTarefa" data-args-click="${argsAttr(f.instanciaId, "DEVOLVER")}">Devolver</button>
        <button class="btn-link btn-link-perigo" data-on-click="acaoMinhaTarefa" data-args-click="${argsAttr(f.instanciaId, "REJEITAR")}">Rejeitar</button>
      </td>
    </tr>`;
  });
  html += "</tbody></table>";
  container.innerHTML = html;
}

// ---- SEGURANÇA: MINHAS SESSÕES + DELEGAÇÃO (vB.9) ----
async function carregarMinhasSessoes() {
  const container = document.getElementById("resultadoMinhasSessoes");
  if (!authToken) { container.innerHTML = "<p class='subtitle'>Entre no sistema para ver as suas sessões.</p>"; return; }
  const res = await fetchProtegido(`${API_BASE}/minhas-sessoes`);
  const sessoes = await jsonDaTela(res, container, "lista");
  if (sessoes === null) return;
  if (!Array.isArray(sessoes) || sessoes.length === 0) {
    container.innerHTML = "<p class='subtitle'>Nenhuma sessão registrada ainda.</p>";
    return;
  }
  container.innerHTML = `<table class="tabela-frequencia"><thead><tr>
    <th>Dispositivo</th><th>Entrou em</th><th>Lembrado até</th><th>Status</th><th></th>
  </tr></thead><tbody>` + sessoes.map(s => `
    <tr>
      <td style="max-width:320px; overflow-wrap:anywhere;">${escaparHtmlEbd(s.dispositivoInfo) || "—"}${s.atual ? " <strong>(este aparelho)</strong>" : ""}</td>
      <td>${new Date(s.criadoEm).toLocaleString("pt-BR")}</td>
      <td>${s.lembrarAte ? escaparHtmlEbd(new Date(s.lembrarAte + "Z").toLocaleDateString("pt-BR")) : "—"}</td>
      <td>${s.encerrada ? "<span class='badge-status badge-desligado'>Encerrada</span>" : "<span class='badge-status badge-ativo'>Ativa</span>"}</td>
      <td class="acoes-inline">${!s.encerrada ? `<button class="btn-link btn-link-perigo" data-on-click="encerrarSessaoAcao" data-args-click="${argsAttr(String(s.sessaoId))}">Encerrar</button>` : ""}</td>
    </tr>
  `).join("") + "</tbody></table>";
}

async function encerrarSessaoAcao(sessaoId) {
  if (!(await confirmarAcao("Encerrar esta sessão? Se estiver aberta em outro aparelho, ele sai em poucos segundos.", "Encerrar"))) return;
  const res = await fetchProtegido(`${API_BASE}/minhas-sessoes/${sessaoId}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "ENCERRAR" })
  });
  const data = await res.json();
  avisarResultado(data);
  if (data.sucesso) carregarMinhasSessoes();
}

async function carregarDelegacoes() {
  if (!sessaoDeLiderancaNaTela()) return; // sem entrar como liderança, não tem o que delegar/receber
  const res = await fetchProtegido(`${API_BASE}/delegacoes`);
  const data = await jsonDaTela(res, ["resultadoDelegacoesConcedidas", "resultadoDelegacoesRecebidas"].map(id => document.getElementById(id)), "objeto");
  if (data === null) return;

  document.getElementById("delegacaoPapel").innerHTML = data.meusPapeis.map(p =>
    `<option value="${p.liderancaId}">${escaparHtmlEbd(p.papelNome)} (${escaparHtmlEbd(p.papelNivel)})</option>`
  ).join("") || "<option value=''>Nenhum papel seu disponível</option>";

  document.getElementById("resultadoDelegacoesConcedidas").innerHTML = data.concedidas.length === 0
    ? "<p class='subtitle'>Nenhuma.</p>"
    : `<table class="tabela-frequencia"><thead><tr><th>Papel</th><th>Pra quem</th><th>Até</th><th>Status</th><th></th></tr></thead><tbody>` +
      data.concedidas.map(d => `
        <tr>
          <td>${escaparHtmlEbd(d.papelNome)}</td><td>${escaparHtmlEbd(d.delegadoNome)}</td><td>${new Date(d.dataFim).toLocaleDateString("pt-BR")}</td>
          <td>${escaparHtmlEbd(d.status)}</td>
          <td class="acoes-inline">${d.status === "ATIVA" ? `<button class="btn-link btn-link-perigo" data-on-click="cancelarDelegacaoAcao" data-args-click="${argsAttr(d.delegacaoId)}">Cancelar</button>` : ""}</td>
        </tr>
      `).join("") + "</tbody></table>";

  document.getElementById("resultadoDelegacoesRecebidas").innerHTML = data.recebidas.length === 0
    ? "<p class='subtitle'>Nenhuma.</p>"
    : `<table class="tabela-frequencia"><thead><tr><th>Papel</th><th>De quem</th><th>Até</th><th>Motivo</th></tr></thead><tbody>` +
      data.recebidas.map(d => `<tr><td>${escaparHtmlEbd(d.papelNome)}</td><td>${escaparHtmlEbd(d.deleganteNome)}</td><td>${new Date(d.dataFim).toLocaleDateString("pt-BR")}</td><td>${escaparHtmlEbd(d.motivo) || "-"}</td></tr>`).join("") +
      "</tbody></table>";
}

async function criarDelegacaoAcao() {
  const liderancaId = document.getElementById("delegacaoPapel").value;
  const delegadoMembroId = document.getElementById("delegacaoMatricula").value;
  const dataInicio = document.getElementById("delegacaoDataInicio").value;
  const dataFim = document.getElementById("delegacaoDataFim").value;
  const motivo = document.getElementById("delegacaoMotivo").value.trim();
  const msg = document.getElementById("resultadoDelegacao");
  if (!liderancaId || !delegadoMembroId || !dataInicio || !dataFim) { msg.textContent = "Preencha papel, matrícula e as duas datas."; return; }

  const res = await fetchProtegido(`${API_BASE}/delegacoes`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ liderancaId, delegadoMembroId, dataInicio, dataFim, motivo: motivo || undefined })
  });
  const data = await res.json();
  msg.textContent = data.mensagem || "";
  if (data.sucesso) {
    document.getElementById("delegacaoMatricula").value = "";
    document.getElementById("delegacaoMotivo").value = "";
    carregarDelegacoes();
  }
}

async function cancelarDelegacaoAcao(delegacaoId) {
  if (!(await confirmarAcao("Cancelar esta delegação?", "Cancelar"))) return;
  const res = await fetchProtegido(`${API_BASE}/delegacoes/${delegacaoId}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "CANCELAR" })
  });
  const data = await res.json();
  avisarResultado(data);
  if (data.sucesso) carregarDelegacoes();
}

async function acaoMinhaTarefa(instanciaId, acao) {
  const rotulo = { APROVAR: "aprovar", REJEITAR: "rejeitar", DEVOLVER: "devolver" }[acao];
  const confirmou = await confirmarAcao(`Confirma ${rotulo} este fluxo?`, capitalize(rotulo));
  if (!confirmou) return;
  let observacao = null;
  if (acao !== "APROVAR") {
    observacao = await pedirTexto(`Motivo de ${rotulo}`, "Opcional, mas ajuda quem for reabrir isso depois.");
  }
  const res = await fetchProtegido(`${API_BASE}/fluxos/${instanciaId}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao, observacao })
  });
  const data = await res.json();
  avisarResultado(data);
  if (data.sucesso) carregarMinhasTarefas(filtroMinhasTarefasAtual);
}

async function abrirNotificacao(id) {
  const aviso = avisosDados.lista.find((n) => Number(n.notificacaoId) === Number(id));
  await fetchProtegido(`${API_BASE}/notificacoes/${id}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "LER" })
  });
  // o aviso do abandono pede resposta (#78): o painel fecha e abre a tela dele, na Minha vida
  if (aviso && aviso.regraChave === "ABANDONO_AVISO") { fecharPaineisLado(); abrirAvisoDoAbandonoCasca(); }
  await carregarPainelNotificacoes();
  await atualizarBadgeNotificacoes();
}

async function arquivarNotificacao(id) {
  await fetchProtegido(`${API_BASE}/notificacoes/${id}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "ARQUIVAR" })
  });
  await carregarPainelNotificacoes();
  await atualizarBadgeNotificacoes();
}

async function marcarTodasNotificacoesLidas() {
  const res = await fetchProtegido(`${API_BASE}/notificacoes/marcar-todas-lidas`, { method: "PUT" });
  const data = await res.json();
  avisarResultado(data);
  await carregarPainelNotificacoes();
  await atualizarBadgeNotificacoes();
}

// FASE 10: os avisos e a busca são painéis do lado — fecham pelo ✕, pelo fundo escurecido (fecharPaineisLado) ou pelo Esc (modulos/casca.js).

// "Trocar a minha senha" (login novo): de qualquer pessoa que entrou. Pede a senha ATUAL: o token sozinho não basta para trocar a senha (um token roubado ou
// deixado aberto numa tela não vira posse permanente da conta). Trocada, as outras sessões e os outros aparelhos lembrados se encerram.
async function trocarMinhaSenha() {
  const senhaAtual = document.getElementById("senhaAtualPessoal").value;
  const novaSenha = document.getElementById("novaSenhaPessoal").value;
  const repetir = document.getElementById("novaSenhaRepetirPessoal").value;
  const msg = document.getElementById("resultadoTrocaSenha");
  if (!senhaAtual) { msg.textContent = "Digite a senha atual."; return; }
  if ([...novaSenha].length < 8) { msg.textContent = "A nova senha precisa ter pelo menos 8 caracteres."; return; }
  if (novaSenha !== repetir) { msg.textContent = "As duas senhas novas não são iguais."; return; }
  const res = await fetchProtegido(`${API_BASE}/auth/senha`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ senhaAtual, novaSenha })
  });
  const data = await res.json();
  avisarResultado(data);
  msg.textContent = data.mensagem || "";
  if (data.sucesso) {
    guardarSenhaNoNavegador(authMatricula, novaSenha, authNome);
    ["senhaAtualPessoal", "novaSenhaPessoal", "novaSenhaRepetirPessoal"].forEach((id) => { document.getElementById(id).value = ""; });
  }
}

// "Sair" que não chegou ao servidor (sem internet): o cookie do aparelho continua valendo lá. A marca fica, e o sair se repete sozinho ao abrir a página e
// antes de entrar de novo (com o cookie antigo, que só o servidor esquece); a pessoa é avisada.
const CHAVE_SAIR_PENDENTE = "ieadespaSairPendente";
async function enviarSair(token) {
  const cabecalhos = token ? { "x-auth-token": token, Authorization: "Bearer " + token } : {};
  try { return (await fetch(`${API_BASE}/auth/logout`, { method: "POST", headers: cabecalhos, credentials: "same-origin" })).ok; } catch (_) { return false; }
}
async function repetirSairPendente() {
  let pendente = false;
  try { pendente = localStorage.getItem(CHAVE_SAIR_PENDENTE) === "1"; } catch (_) { /* sem armazenamento */ }
  if (pendente && (await enviarSair(null))) { try { localStorage.removeItem(CHAVE_SAIR_PENDENTE); } catch (_) { /* sem armazenamento */ } }
}
document.addEventListener("DOMContentLoaded", repetirSairPendente);

function sairDoPainel() {
  // o servidor encerra a sessão e esquece o aparelho lembrado (o cookie vai junto e volta apagado); sem sessão na aba, só o cookie é apagado
  try { localStorage.removeItem(CHAVE_LEMBRADO); localStorage.setItem(CHAVE_SAIR_PENDENTE, "1"); } catch (_) { /* sem armazenamento */ }
  enviarSair(authToken).then((chegou) => {
    if (chegou) { try { localStorage.removeItem(CHAVE_SAIR_PENDENTE); } catch (_) { /* sem armazenamento */ } return; }
    mostrarToast("Você saiu desta tela, mas sem internet o servidor não recebeu o aviso: este aparelho ainda está lembrado. Quando a internet voltar, abra o sistema de novo, que ele termina de sair.", "erro");
  });
  limparSessao();
  document.getElementById("matriculaPainel").value = "";
  document.getElementById("senhaPainel").value = "";
  // FASE 10 — ao sair, volta para a ENTRADA (a primeira tela), não para a Portaria
  mostrarTelaPainelInicial();
}

// "meupainel" é sempre visível pra qualquer matrícula — as demais abas dependem
// de authPermissoes (fica vazio pra quem entrou só com matrícula, sem senha).
const NOMES_ABAS = ["meupainel", "financeiro", "reunioes", "pessoas", "cartas", "orgaos", "estrutura", "catalogos", "permissoes", "consagracoes", "enquetes", "arquivos", "disciplina", "abandono", "auditoria", "protecaodedados", "ouvidoria", "documentos", "mediacao", "relatoriosdepto", "escalas", "habilitacao", "menores", "protecao", "checkininfantil", "cuidadopastoral", "assistenciasocial", "ebd", "membros", "financas", "conquistas", "trilhas", "psc", "calendario", "canais", "comunicacao", "eventos", "setores", "vistoria", "identidade", "crise", "afm", "entidades", "expansao"];

// Quais chaves de permissão liberam cada aba (qualquer uma delas basta). Abas fora
// deste mapa usam a própria chave — ex: "disciplina" exige só "disciplina". Espelha
// exatamente o que cada Function já checa no backend (ex: AbrirReuniao aceita
// reunioes/assembleia/cli — a aba única de Reuniões reflete isso).
const ABA_PERMISSOES_ALT = {
  reunioes: ["reunioes", "assembleia", "cli"],
  membros: ["pessoas", "pessoas_ver"],   // FASE 10 (19/11/2026): as telas novas de Membros (Svelte); #147 (10/12/2026): quem só vê o cadastro também abre
  financas: ["financeiro", "conselho_fiscal", "financeiro_ver"],   // FASE 10 (22/11/2026): o Financeiro novo (Svelte); a tesouraria de departamento fica na aba antiga "financeiro" (Saídas). Parte 7 (03/12/2026): o Conselho Fiscal entra para conferir os saldos de abertura. #142 (09/12/2026): quem só vê ("financeiro_ver", o Secretário Geral) abre para ver; as telas escondem lançar, fechar e pagar
  // #264 (23/12/2026): a Estrutura nova pede a permissão que o servidor confere ("estrutura"), a mesma que o cargo dá (o pastor de área só VÊ o cadastro: "pessoas_ver")
  estrutura: ["estrutura"],
  congregacoes: ["pessoas"], orgaos: ["pessoas"], catalogos: ["pessoas"], cartas: ["pessoas"],
  abandono: ["disciplina"],
  consagracoes: ["consagracoes", "cei", "financeiro"],   // v8.3: o CEI chega à aba para dar o parecer (Regimento Art. 74, III); Trava 8-A: a tesouraria, para a taxa
  enquetes: ["reunioes", "assembleia"],
  arquivos: ["reunioes", "assembleia", "cli"],
  relatoriosdepto: ["relatorios_departamentais"],
  // v5.6 — quem administra escalas (Presidente/Secretário Geral) OU um
  // líder de equipe (a permissão "escalas" larga cobre os dois; o backend
  // ainda restringe ação por ação a "líder daquela equipe específica" pra
  // aprovar troca/ver pendência, exatamente como o resto do sistema faz
  // com "nível mais alto cobre o de baixo").
  escalas: ["escalas"],
  // v5.7 — esteira de habilitação, marcação "contato com menores" e
  // desligamento de voluntário: permissão própria (não reaproveita
  // "escalas" porque triagem/habilitação é decisão de outra alçada —
  // quem administra a grade nem sempre é quem toca o processo de
  // referência/entrevista/desligamento).
  habilitacao: ["habilitacao_voluntarios"],
  // v7.7 — Ministério com Menores (Lei 14.811/2024): a MESMA permissão da Habilitação, no escopo da congregação (painel e ferramentas), mais a da Vistoria, para a Diretoria e o
  // Conselho de Ética chegarem às comunicações dos voluntários (o campo inteiro é só do nível geral; o servidor confere cada ação e a tela mostra só as seções que ele libera).
  // A situação de quem serve com menores fica em Meu Painel → Ministério com menores, aberta a qualquer login.
  // Trava 7-C (23/10/2026): a Proteção de crianças do NÍVEL GERAL também entra, só para a seção "Funções com menores" — ver temPermissaoDaAba (o Dirigente com
  // protecao_menores na congregação não vê esta aba, e a Proteção geral continua entrando no módulo pela aba Proteção de Crianças: ver entrarModulo).
  menores: ["habilitacao_voluntarios", "vistoria_antecedentes"],
  // v7.8 — Proteção de Crianças (ECA arts. 13 e 70-B; Lei 13.431/2017): permissão própria "protecao_menores" (a chave não é o nome da aba). O Dirigente vê a sua congregação; a
  // Diretoria e o Comitê veem tudo, e só o nível geral decide o afastamento, encerra e vê padrões, Comitê e relatório anual (o servidor confere cada ação e a tela mostra só as
  // seções que ele libera). O pedido de ajuda, o registro de incidente e "Meus registros" ficam em Meu Painel → Proteção de crianças, abertos a qualquer login.
  protecao: ["protecao_menores"],
  // v7.10 — Check-in infantil: a MESMA permissão da Habilitação ("habilitacao_voluntarios"), no escopo da congregação, só em sessão de liderança (o servidor confere cada ato). A tela da sala dos
  // voluntários da equipe fica em Meu Painel → Check-in infantil, aberta a qualquer login (inclusive PIN): o que protege a criança é o código e a conferência do servidor.
  checkininfantil: ["habilitacao_voluntarios"],
  // v7.11 — Cuidado pastoral: permissão própria "cuidado_pastoral" (Presidente, Secretário Geral, Dirigente, Pastor de Área e Superintendente Regional), só em sessão de liderança; cada um vê
  // o próprio território (o servidor confere cada ato). O responsável nomeado e o pedido de oração/visita ficam em Meu Painel → Cuidado, abertos a qualquer login (inclusive PIN).
  cuidadopastoral: ["cuidado_pastoral"],
  // v7.12 — Comunicados: permissão própria "comunicacao" (Presidente, Secretário Geral, Dirigente e Pastor de Área), só em sessão de liderança; cada um envia ao próprio território, e só o
  // nível geral escreve e aprova modelos e envia a convocação oficial (o servidor confere cada ato). As escolhas de cada membro ficam em Meu Painel → Comunicações (qualquer login).
  comunicacao: ["comunicacao"],
  // v7.14 — Identidade Visual: permissão própria "identidade_visual" (Presidente e Secretário Geral), só no nível Geral (Art. 126-Q, II: só o Geral define a identidade) e em
  // sessão de liderança (o servidor confere cada ato). Sugerir, votar e mandar a arte ficam em Meu Painel → Identidade Visual (qualquer login).
  identidade: ["identidade_visual"],
  // v7.15 — Crise e segurança: a aba abre para TODA sessão de liderança (o pedido da imprensa que chegou a qualquer líder; ver temPermissaoDaAba); as pílulas Crise
  // (crise_gestao, nível geral) e Segurança (seguranca_congregacao, no território) aparecem conforme o servidor libera.
  crise: ["crise_gestao", "seguranca_congregacao"],
  // v5.9 — permissão própria, nunca concedida por padrão (dado mais
  // sensível do sistema: situação socioeconômica de família assistida).
  assistenciasocial: ["assistencia_social"],
  // v6.1 — abre a FASE 6 (EBD): permissão própria "ebd_gestao", nunca
  // concedida por padrão — diferente do Departamento cadastral "EBD" que
  // já existe pros Relatórios Departamentais (v5.2/v5.5/v5.8).
  ebd: ["ebd_gestao"],
  // v6.4 — motor de conquistas genérico (não é EBD-only, ver
  // shared/conquistas.js): administrar catálogo/regras exige
  // "conquistas_gestao", nunca concedida por padrão. A aba em si só
  // aparece pra quem tem essa permissão (é o painel ADMIN); o painel
  // pessoal/ranking de conquistas fica dentro de "Meu Painel", visível a
  // qualquer matrícula (mesmo espírito de "admin gerencia, todo mundo vê
  // o seu" da Habilitação de Voluntários/v5.7).
  conquistas: ["conquistas_gestao"],
  // v6.9 — trilhas de formação e certificado verificável: permissão própria
  // "trilhas_gestao", nunca concedida por padrão. A formação pessoal fica em
  // Meu Painel → Minha Formação, aberta a qualquer matrícula. Mexer no
  // catálogo e nos requisitos ainda exige escopo global (o backend confere).
  trilhas: ["trilhas_gestao"],
  // v7.1 — PSC (Saúde Congregacional): duas permissões próprias, nunca
  // concedidas por padrão. "psc_gestao" abre/preenche/envia/valida dentro do
  // escopo; "psc_homologacao" (CLI, escopo global) homologa, decide a
  // reclassificação e mexe no catálogo/parâmetros. Qualquer uma libera a aba;
  // o backend confere cada ação.
  psc: ["psc_gestao", "psc_homologacao"],
  // v7.2 — Calendário Oficial: três permissões próprias, nunca concedidas por
  // padrão. "calendario_proposta" propõe datas no escopo; "calendario_secretaria"
  // (Secretaria Geral) gera o ciclo, consolida, defere/indefere e registra a
  // presença na Ceia Geral; "calendario_homologacao" (CLI, escopo global)
  // homologa o ano, absorve e mexe na agenda litúrgica e nos tipos. Qualquer
  // uma libera a aba de GESTÃO; a agenda em si é aberta a qualquer login (Meu
  // Painel → Agenda). O backend confere cada ação.
  calendario: ["calendario_proposta", "calendario_secretaria", "calendario_homologacao"],
  // v7.3 — Canais e Comunicação: permissão própria "canais_gestao", nunca concedida
  // por padrão (Secretaria Geral/Comunicação). Respeita o escopo no servidor. O Termo
  // de Dever de Moderação e o aviso de conteúdo irregular ficam em Meu Painel → Canais,
  // abertos a qualquer login.
  canais: ["canais_gestao"],
  // v7.4 — Eventos e Congressos: três permissões próprias, nunca concedidas por padrão.
  // "eventos_gestao" (Secretaria Geral: painel, organizadores, convidados), "eventos_etica"
  // (Conselho de Ética: parecer sobre convidado de reputação desconhecida) e
  // "eventos_presidencia" (Presidência: Nada Consta dos eventos gerais); os dois últimos exigem
  // escopo global. Qualquer uma libera a aba; a conferência do caixa é da Tesouraria Geral
  // ("financeiro" global), que por isso também entra na lista — nesse caso só a pílula "Caixas
  // para conferir" aparece. Quem só organiza um evento age em Meu Painel → Eventos. O backend
  // confere cada ação.
  eventos: ["eventos_gestao", "eventos_etica", "eventos_presidencia", "financeiro"],
  // v7.6 — Setores Técnicos (Regimento Art. 48 a 52) e Vistoria de Antecedentes (Art. 133 §5º): três permissões próprias, nunca
  // concedidas por padrão (vêm só para a Diretoria Executiva; o Conselho de Ética recebe "vistoria_antecedentes" em Permissões).
  // "setores_tecnicos" administra catálogo, vínculos e Termo; "setores_ratificacao" (Diretoria) ratifica ou revoga os atos
  // cautelares; qualquer uma libera a aba "Setores Técnicos". O servidor só atende o nível GERAL nas três (ver ABAS_SO_DO_GERAL).
  // A candidatura, o aceite do Termo e os atos de quem serve ficam em Meu Painel → Setores Técnicos, abertos a qualquer login.
  setores: ["setores_tecnicos", "setores_ratificacao"],
  vistoria: ["vistoria_antecedentes"],
  // v9.1 — Entidades vinculadas (Estatuto Art. 64 a 68): permissão própria, só do nível geral (vem para o Presidente e o Secretário Geral; o Conselho Fiscal recebe em
  // Permissões). Decretar e encerrar a intervenção: o servidor confere, além dela, se é o Pastor Presidente em exercício.
  entidades: ["entidades_vinculadas"],
  // v9.3 — a aba Expansão abre também com "distritos" (o Tesoureiro de Distrito, o NIF): só a pílula dos Distritos aparece para quem não tem "expansao"
  expansao: ["expansao", "distritos", "missoes"],
  // v5.4 (correção) — quem só tem "tesouraria_departamental" (líder local/
  // geral de departamento) também acessa Financeiro → Saídas, pra gastar o
  // saldo do próprio departamento (Centro de Custo DEPTO_<SIGLA>) pelo
  // mesmo motor auditado de sempre — o backend restringe à categoria certa.
  // #142 (09/12/2026) — "financeiro_ver" (o Secretário Geral): a aba abre para VER; o servidor só atende a leitura (GET).
  financeiro: ["financeiro", "tesouraria_departamental", "financeiro_ver"]
};
function permissoesDaAba(nome) {
  return ABA_PERMISSOES_ALT[nome] || [nome];
}
// Trava 6-A: único ponto que decide se a aba aparece. A aba EBD também abre
// pro professor ativo de alguma turma sem "ebd_gestao" (modo professor) — o
// backend já o deixava lançar chamada/resposta/pedido da própria turma desde
// a v6.2, mas ele nunca via a tela (ebdTurmasProfessor: junto do estado de sessão).
// Abas cujo servidor agora só atende o nível GERAL (catálogos e permissões: quem cadastra congregações, cargos e papéis): para os demais nem aparecem.
// #264: e a aba antiga Órgãos, que o menu da Estrutura já mostrava só à Geral (so-geral).
const ABAS_SO_DO_GERAL = new Set(["orgaos", "catalogos", "permissoes", "auditoria", "protecaodedados", "setores", "vistoria", "identidade", "entidades"]);
function temPermissaoDaAba(nome) {
  if (ABAS_SO_DO_GERAL.has(nome) && !authGeral) return false;
  if (permissoesDaAba(nome).some(chave => authPermissoes.includes(chave))) return true;
  if (nome === "crise") return sessaoDeLiderancaNaTela();   // v7.15: todo líder registra o pedido da imprensa que chegou a ele
  // Trava 7-C: a aba "Ministério com Menores" abre também à Proteção de crianças do NÍVEL GERAL, só para a seção "Funções com menores" (o servidor confere de novo)
  if (nome === "menores" && authGeral && authPermissoes.includes("protecao_menores")) return true;
  // v9.4: a aba Expansão abre também à Tesouraria Geral, só para a pílula de Missões (a geração do sustento do mês; o servidor confere de novo)
  if (nome === "expansao" && authGeral && authPermissoes.includes("financeiro")) return true;
  return nome === "ebd" && ebdTurmasProfessor.length > 0;
}
async function carregarTurmasProfessorEbd() {
  ebdTurmasProfessor = [];
  if (!authToken || authPermissoes.includes("ebd_gestao")) return;
  try {
    const data = await (await fetchProtegido(`${API_BASE}/ebd-turmas/minhas-turmas`)).json();
    if (data.sucesso !== false) ebdTurmasProfessor = data.turmas || [];
  } catch { /* sem a lista, só não mostra o modo professor — não trava o login */ }
}

function aplicarPermissoesNoMenu() {
  mostrarBotoesDasPermissoes();
  sairDoModulo();
}
// F5 (04/12/2026): o aceite do termo de posse liga o acesso do cargo NA HORA. A resposta traz a MESMA sessão reassinada com o crachá novo (o formato da
// entrada); a página troca o crachá, o cartão e o menu SEM sair da tela (o termo assinado continua aberto). Termo do sistema pendente: o aviso dele.
function aplicarEntradaRenovada(data) {
  if (!authToken || !data || !data.sucesso || typeof data.token !== "string" || !data.token) return;
  salvarSessao(data.token, data.nome, data.permissoes, data.matricula != null ? data.matricula : authMatricula, data.nivel, data.escopo, data.geral, data.permissoesGerais);
  mostrarBotoesDasPermissoes();
  if (typeof atualizarCartaoUsuarioCasca === "function") atualizarCartaoUsuarioCasca();
  if (Array.isArray(data.termosPendentes) && data.termosPendentes.length > 0) mostrarModalTermos(data.termosPendentes);
}
function mostrarBotoesDasPermissoes() {
  NOMES_ABAS.forEach(nome => {
    if (nome === "meupainel" || nome === "documentos" || nome === "ouvidoria") return;
    // "reunioes" (v4.2.3) não tem mais botão próprio — a escolha de órgão
    // agora é a porta de entrada dos módulos Órgãos Centrais/Regionais.
    const btn = document.getElementById(`btnAba${capitalize(nome)}`);
    if (!btn) return;
    const pode = temPermissaoDaAba(nome);
    btn.style.display = pode ? "inline-block" : "none";
  });
  montarGradeModulos();
}

// ---- NAVEGAÇÃO POR MÓDULOS (v4.2) ----
// Padrão "portal de serviços" (tipo Desenvolve Cidade): Meu Painel é sempre
// o "Painel Principal"/home. Escolher um módulo troca a barra lateral
// inteira pela navegação daquele módulo (o resto some), com um botão de
// volta. Cada módulo é só um agrupamento das abas que já existiam — a
// permissão de cada aba dentro dele continua sendo checada normalmente
// (aplicarPermissoesNoMenu), então dentro de um módulo a pessoa só vê o
// que já podia ver antes. Preparado pra crescer (ex: EBD) sem reestruturar
// nada — só adiciona uma entrada aqui.
// v4.2.1 — o antigo módulo único "Secretaria/Governança" foi fatiado em
// módulos temáticos menores (pedido explícito: quanto mais fino, mais fácil
// no futuro dar acesso a alguém só naquele pedaço — ex: secretário de
// departamento, pastor de área — sem precisar da permissão ampla "Pessoas"
// nem sobrecarregar a tela de Permissões). Ainda são as MESMAS abas de
// sempre, só reagrupadas; a permissão de cada aba continua igual. Próximo
// fatiamento de verdade (fora do escopo de hoje): a própria aba "Catálogos"
// mistura Departamentos com Congregações/Áreas/Regiões — separar isso é o
// que vai permitir um card "Departamentos" e um card "Territórios" cada um
// só com o que é dele, em vez dos dois dentro de "Estrutura & Territórios".
// v4.2.3 — "escolher o órgão" virou porta de entrada de dois módulos
// próprios (pedido explícito: "separar de uma vez por todas" — órgãos
// gerais/únicos vs. órgãos regionais/territoriais, porque uma pessoa pode
// pertencer a vários pelo caminho até a Sede, cada nível com sua própria
// gente). Os dois abrem o mesmo conteúdo de sempre (#abaReunioes) — só muda
// por onde se chega e qual lista de órgãos aparece (ver
// montarSubmenuOrgaosCentrais/Regionais).
// FASE 10 (conformidade): "icone" é o nome do ícone de traço (modulos/casca.js), não mais um emoji; "resumo" é a linha do cartão quando o módulo
// não tem de onde tirar pendências (o Início não inventa número).
const MODULOS = {
  // FASE 10 (22/11/2026): o Financeiro novo ("Finanças" no desenho aprovado, rodadas 13 a 26), em Svelte: a aba "financas" (o menu e as telas vêm de
  // app/svelte/financeiro.js). Quem só tem "tesouraria_departamental" entra na aba antiga "financeiro" (as Saídas do departamento): os departamentos
  // ficam fora da 1ª entrega e continuam como hoje.
  financeiro: { titulo: "Finanças", icone: "dinheiro", resumo: "Dízimos, ofertas, saídas e fechamentos", abaEntrada: "financas", abas: ["financas", "financeiro"] },
  // FASE 10 (19/11/2026): Membros refeito do zero em Svelte, igual ao desenho aprovado (rodadas 8 a 11): uma aba só ("membros"), o menu e as telas vêm de
  // app/svelte/membros.js. As telas antigas (Cartas, Perda de Membresia, Importar e exportar, Credenciais, Discipulado) saíram do menu do módulo.
  membresia: { titulo: "Membros", icone: "pessoas", resumo: "Cadastro, fila, transferências e fichas", abaEntrada: "membros", abas: ["membros"] },
  // o Cuidado Pastoral (v7.11) não faz parte do desenho de Membros: ganhou o cartão dele (a mesma tela e a mesma permissão)
  cuidadopastoral: { titulo: "Cuidado Pastoral", icone: "coracao", resumo: "Acompanhamentos, visitas e pedidos de oração", abaEntrada: "cuidadopastoral", abas: ["cuidadopastoral"] },
  // FASE 10 (02/12/2026): a Estrutura nova (rodadas 32 a 35) entra pela aba "estrutura" em Svelte (casca.js, abrirEstruturaSvelte); Órgãos e Catálogos seguem como hoje
  territorio: { titulo: "Estrutura", icone: "mapa", resumo: "Congregações, áreas e cargos", abaEntrada: "estrutura", abas: ["estrutura", "orgaos", "catalogos"] },
  orgaosCentrais: { titulo: "Órgãos Centrais", icone: "banco", resumo: "Reuniões e atas dos órgãos gerais", abaEntrada: "reunioes", abas: ["reunioes"] },
  orgaosRegionais: { titulo: "Órgãos Regionais", icone: "bussola", resumo: "Reuniões dos órgãos das áreas", abaEntrada: "reunioes", abas: ["reunioes"] },
  eclesiastica: { titulo: "Vida Eclesiástica", icone: "igreja", resumo: "Consagrações, AFM, votações e arquivos", abaEntrada: "consagracoes", abas: ["consagracoes", "afm", "enquetes", "arquivos", "identidade"] },
  disciplina: { titulo: "Disciplina & Ética", icone: "balanca", resumo: "Processos, ouvidoria e mediação", abaEntrada: "disciplina", abas: ["disciplina", "ouvidoria", "mediacao"] },
  departamentos: { titulo: "Departamentos e Relatórios", icone: "pasta", resumo: "Relatórios dos departamentos", abaEntrada: "relatoriosdepto", abas: ["relatoriosdepto"] },
  escalas: { titulo: "Escalas de Serviço", icone: "relogio", resumo: "Equipes e escalas de serviço", abaEntrada: "escalas", abas: ["escalas"] },
  habilitacao: { titulo: "Habilitação de Voluntários", icone: "escudo", resumo: "Voluntários, menores e proteção", abaEntrada: "habilitacao", abas: ["habilitacao", "menores", "protecao", "checkininfantil"] },
  assistenciasocial: { titulo: "Assistência Social", icone: "maos", resumo: "Atendimentos e profissionais", abaEntrada: "assistenciasocial", abas: ["assistenciasocial"] },
  ebd: { titulo: "EBD (Escola Bíblica Dominical)", icone: "livro", resumo: "Turmas, chamadas e revistas", abaEntrada: "ebd", abas: ["ebd"] },
  conquistas: { titulo: "Conquistas e Gamificação", icone: "trofeu", resumo: "Conquistas e reconhecimentos", abaEntrada: "conquistas", abas: ["conquistas"] },
  trilhas: { titulo: "Formação e Certificação", icone: "formatura", resumo: "Trilhas e certificados", abaEntrada: "trilhas", abas: ["trilhas"] },
  psc: { titulo: "Saúde Congregacional (PSC)", icone: "estetoscopio", resumo: "Saúde das congregações", abaEntrada: "psc", abas: ["psc"] },
  calendario: { titulo: "Calendário Oficial", icone: "calendario", resumo: "Agenda oficial e propostas", abaEntrada: "calendario", abas: ["calendario"] },
  canais: { titulo: "Canais e Comunicação", icone: "megafone", resumo: "Canais oficiais e comunicados", abaEntrada: "canais", abas: ["canais", "comunicacao"] },
  crise: { titulo: "Crise e Segurança", icone: "alerta", resumo: "Regime de crise e imprensa", abaEntrada: "crise", abas: ["crise"] },
  eventos: { titulo: "Eventos e Congressos", icone: "tenda", resumo: "Eventos, inscrições e caixa", abaEntrada: "eventos", abas: ["eventos"] },
  setores: { titulo: "Setores Técnicos", icone: "maleta", resumo: "Setores técnicos e vistorias", abaEntrada: "setores", abas: ["setores", "vistoria"] },
  entidades: { titulo: "Entidades Vinculadas", icone: "hospital", resumo: "Entidades vinculadas", abaEntrada: "entidades", abas: ["entidades"] },
  expansao: { titulo: "Expansão", icone: "globo", resumo: "Frentes novas, missões e distritos", abaEntrada: "expansao", abas: ["expansao"] },
  conformidade: { titulo: "Conformidade & Auditoria", icone: "prancheta", resumo: "Auditoria, proteção de dados e documentos", abaEntrada: "auditoria", abas: ["auditoria", "protecaodedados", "documentos"] },
  acesso: { titulo: "Administração de Acesso", icone: "cadeado", resumo: "Quem pode o quê no sistema", abaEntrada: "permissoes", abas: ["permissoes"] }
};
let moduloAtual = null;

function podeAcessarAba(nome) {
  return nome === "documentos" || nome === "ouvidoria" || temPermissaoDaAba(nome);
}

function podeAcessarModulo(chave) {
  return MODULOS[chave].abas.some(podeAcessarAba);
}

function montarGradeModulos() {
  // FASE 10 (conformidade): os cartões aprovados (o ícone, o nome e as 2 pendências de cada módulo) — modulos/casca.js
  if (typeof desenharCartoesModulosCasca === "function") { desenharCartoesModulosCasca(); return; }
  const grade = document.getElementById("gradeModulos");
  const chaves = Object.keys(MODULOS).filter(podeAcessarModulo);
  if (chaves.length === 0) {
    grade.innerHTML = "<p class='subtitle'>Nenhum módulo disponível pro seu perfil de acesso.</p>";
    return;
  }
  grade.innerHTML = chaves.map(chave => {
    const m = MODULOS[chave];
    return `<div class="card-modulo" data-modulo="${escaparHtmlEbd(String(chave ?? ""))}" data-on-click="entrarModulo" data-args-click="${argsAttr(String(chave ?? ""))}" tabindex="0" role="button" data-on-keydown="ativarComTeclado" data-args-keydown="${argsAttr(ARG.evento, ARG.elemento)}">
      <span class="icone-modulo">${escaparHtmlEbd(m.icone)}</span><span>${escaparHtmlEbd(m.titulo)}</span>
    </div>`;
  }).join("");
}

function entrarModulo(chave) {
  moduloAtual = chave;
  if (typeof marcarModuloNaCasca === "function") marcarModuloNaCasca(chave);   // FASE 10: o menu na cor do módulo
  document.querySelectorAll(".grupo-modulo").forEach(g => g.style.display = "none");
  document.getElementById(`grupoModulo${capitalize(chave)}`).style.display = "block";
  document.getElementById("btnVoltarModulo").style.display = "flex";
  // (Trava 7-C) quem só chega à aba dos menores pela Proteção geral entra pela aba da Proteção (a do trabalho dela), não pela das funções
  const soPelaProtecao = (a) => a === "menores" && !permissoesDaAba(a).some(k => authPermissoes.includes(k));
  const primeiraAbaPermitida = MODULOS[chave].abas.find(a => podeAcessarAba(a) && !soPelaProtecao(a)) || MODULOS[chave].abas.find(podeAcessarAba) || MODULOS[chave].abaEntrada;
  mostrarAbaSecretaria(primeiraAbaPermitida);
}

function sairDoModulo() {
  moduloAtual = null;
  if (typeof marcarModuloNaCasca === "function") marcarModuloNaCasca(null);
  document.querySelectorAll(".grupo-modulo").forEach(g => g.style.display = "none");
  document.getElementById("btnVoltarModulo").style.display = "none";
  mostrarAbaSecretaria("meupainel");
}

// Sub-abas de "Meu Painel" (v1.9) — evita empilhar tudo (perfil, LGPD, cartas) numa
// página só, cada vez mais comprida conforme o autoatendimento ganha mais funções.
// v4.2.2 — "Meu Perfil" fatiado em mais submenus de autoatendimento (pedido
// explícito): Perfil agora é só o resumo/dashboard; Dados Cadastrais, Vínculos
// Familiares e Contribuições ganharam cada um seu próprio espaço, em vez de
// tudo empilhado numa página só cada vez mais comprida.
const SUB_ABAS_MEUPAINEL = ["perfil", "minhavida", "trabalho", "frequencia", "meuperfil", "dados", "credencial", "vinculos", "contribuicoes", "lgpd", "cartas", "minhasescalas", "minhahabilitacao", "menores", "protecao", "checkininfantil", "cuidado", "comunicacoes", "votacoes", "identidade", "minhasconquistas", "minhaformacao", "agenda", "canais", "eventos", "setores", "tarefas", "seguranca"];
const TITULOS_SUB_MEUPAINEL = {
  perfil: "Início", minhavida: "Minha vida na igreja", trabalho: "Meu trabalho", frequencia: "Minha frequência", meuperfil: "Meu Perfil", dados: "Meus Dados Cadastrais", credencial: "Minha carteirinha", vinculos: "Vínculos Familiares",
  contribuicoes: "Minhas Contribuições", lgpd: "Meus Dados (LGPD)", cartas: "Cartas de Trânsito",
  minhasescalas: "Minhas Escalas", minhahabilitacao: "Minha Habilitação", menores: "Ministério com menores", protecao: "Proteção de crianças", checkininfantil: "Check-in infantil", cuidado: "Cuidado (oração e visita)", comunicacoes: "Comunicações", votacoes: "Votações", identidade: "Identidade Visual", minhasconquistas: "Minhas Conquistas", minhaformacao: "Minha Formação", agenda: "Agenda", canais: "Canais", eventos: "Eventos", setores: "Setores Técnicos",
  tarefas: "Minhas Tarefas", seguranca: "Segurança (sessões e delegação)"
};
let subAbaMeupainelAtual = "perfil";

function mostrarSubAbaMeupainel(sub) {
  subAbaMeupainelAtual = sub;
  chaveAjudaAtual = `meupainel:${sub}`;
  if (typeof chkSubAbaMudou === "function") chkSubAbaMudou(sub);
  if (typeof idvSubAbaMudou === "function") idvSubAbaMudou(sub);   // v7.14: as sugestões, o voto e as artes da pessoa não ficam para trás
  if (typeof enqSubAbaMudou === "function") enqSubAbaMudou(sub);
  if (typeof comSubAbaMudou === "function") comSubAbaMudou(sub);   // v7.12: as escolhas e os comunicados da pessoa não ficam para trás
  if (typeof mvSubAbaMudou === "function") mvSubAbaMudou(sub);
  if (sub !== "minhavida" && typeof svSubMudou === "function") svSubMudou(sub);   // FASE 10, passo 7a: a minha ficha recolhe o menu principal (notebook) e o devolve ao sair
  if (typeof cpaSubAbaMudou === "function") cpaSubAbaMudou(sub);   // v7.11: o acompanhamento aberto (e a nota pastoral aberta) e o que a pessoa escrevia nos pedidos não ficam para trás   // v7.10: a sala do check-in infantil (e o código de retirada) não fica para trás ao trocar de sub-aba (módulo ausente ou velho no cache: a navegação segue)
  SUB_ABAS_MEUPAINEL.forEach(nome => {
    document.getElementById(`subMeupainel${capitalize(nome)}`).style.display = nome === sub ? "block" : "none";
    document.getElementById(`btnSubMeupainel${capitalize(nome)}`).classList.toggle("ativo", nome === sub);
  });
  document.getElementById("tituloModulo").textContent = TITULOS_SUB_MEUPAINEL[sub] || "Início";   // FASE 10: o título é a própria parte ("Início", "Minha carteirinha"...)
  if (sub === "cartas") carregarMinhasCartas();
  if (sub === "lgpd") { carregarConsentimentoLGPD(); carregarMinhasSolicitacoesLGPD(); carregarMinhaFoto(); }
  if (sub === "dados") { carregarMeusDadosForm(); carregarMinhasSolicitacoesEdicao(); }
  if (sub === "vinculos") carregarMeusVinculos();   // só lê desde 09/12/2026 (M-1 da #90)
  if (sub === "contribuicoes") { carregarOpcoesCategoriasEntrada(); prepararFormAutolancamento(); carregarMinhasContribuicoes(); }
  if (sub === "minhasescalas") { carregarMinhasEscalasAcao(); carregarMinhasIndisponibilidadesAcao(); volCarregarMinhasEscalasAcao(); }
  if (sub === "minhahabilitacao") carregarMinhaHabilitacaoAcao();
  if (sub === "menores") carregarMeuPainelMenoresAcao();
  if (sub === "protecao" && typeof carregarMeuPainelProtecaoAcao === "function") carregarMeuPainelProtecaoAcao();
  if (sub === "checkininfantil" && typeof chkCarregarMeuPainelAcao === "function") chkCarregarMeuPainelAcao();
  if (sub === "cuidado" && typeof cpaCarregarMeuPainelAcao === "function") cpaCarregarMeuPainelAcao();
  if (sub === "comunicacoes" && typeof comCarregarMeuPainelAcao === "function") comCarregarMeuPainelAcao();
  if (sub === "votacoes" && typeof enqCarregarMeuPainelAcao === "function") enqCarregarMeuPainelAcao();
  if (sub === "identidade" && typeof idvCarregarMeuPainelAcao === "function") idvCarregarMeuPainelAcao();
  if (sub === "minhasconquistas") carregarMinhasConquistasAcao();
  if (sub === "minhaformacao") {
    carregarMinhaFormacaoAcao();
    if (typeof discCarregarMinhaCaminhada === "function") discCarregarMinhaCaminhada();   // v8.5: a minha caminhada
    if (typeof edcCarregarMinha === "function") edcCarregarMinha();                       // v8.6: a minha educação continuada
    if (typeof semCarregarMinha === "function") semCarregarMinha();                       // v8.7: o meu histórico escolar e as turmas em que leciono
  }
  if (sub === "credencial" && typeof credCarregarMinhaAcao === "function") credCarregarMinhaAcao();   // v8.4
  if (sub === "agenda") carregarMinhaAgendaCalAcao();
  if (sub === "canais") carregarMeuPainelCanaisAcao();
  if (sub === "eventos") carregarMeuPainelEventosAcao();
  if (sub === "setores") carregarMeuPainelSetoresAcao();
  if (sub === "tarefas") { filtrarMinhasTarefas(filtroMinhasTarefasAtual); carregarMinhasMediacoesAcao(); }
  if (sub === "perfil") carregarPainelInicial();
  if (sub === "seguranca") { carregarMinhasSessoes(); carregarChavesAcesso(); carregarDelegacoes(); }
  // FASE 10 — as páginas novas do Meu Painel (modulos/casca.js; módulo ausente ou velho no cache: a navegação segue)
  if (sub === "minhavida" && typeof carregarMinhaVidaCasca === "function") carregarMinhaVidaCasca();
  // FASE 10 (19/11/2026): a minha ficha das telas novas (app/svelte, por modulos/casca.js); ao sair da Minha vida ela é desmontada
  if (sub === "minhavida" && typeof svSubMudou === "function") svSubMudou(sub);
  if (sub === "meuperfil" && typeof desenharMeuPerfilCasca === "function") desenharMeuPerfilCasca();
  if (sub === "trabalho" && typeof desenharMeuTrabalhoCasca === "function") desenharMeuTrabalhoCasca();
  if (typeof atualizarPilulasCelular === "function") atualizarPilulasCelular();   // a pílula do celular acompanha também a troca feita por código
}

// ---- PAINEL INICIAL POR PERFIL (vB.7) ----
// "Blocos reaproveitáveis, alimentados pelos cálculos que já existem" —
// backend só reúne (shared/painelBlocos.js), aqui só exibe.
// vB.10 — mostra 1 vez por navegador (localStorage pode falhar em aba
// anônima/privada — nesse caso só não mostra o banner, não quebra a tela).
function mostrarPrimeiroAcessoSeNecessario() {
  try {
    if (localStorage.getItem("primeiroAcessoVisto")) return;
    document.getElementById("cxPrimeiroAcesso").style.display = "flex";
  } catch (e) { /* localStorage indisponível — segue sem o banner */ }
}
function fecharPrimeiroAcesso() {
  document.getElementById("cxPrimeiroAcesso").style.display = "none";
  try { localStorage.setItem("primeiroAcessoVisto", "1"); } catch (e) { /* ok não persistir */ }
}

async function carregarPainelInicial() {
  // FASE 10 (conformidade): "Para você hoje" e as pendências de cada módulo, tiradas dos avisos e das tarefas que o sistema já calcula — modulos/casca.js
  if (typeof carregarInicioCasca === "function") { await carregarInicioCasca(); return; }
  const cx = document.getElementById("cxPainelInicial");
  if (!authToken) { cx.style.display = "none"; return; }
  mostrarPrimeiroAcessoSeNecessario();
  const res = await fetchProtegido(`${API_BASE}/painel-inicial`);
  const blocos = await res.json();
  const comValor = Array.isArray(blocos) ? blocos.filter((b) => b.valor > 0) : [];
  if (comValor.length === 0) { cx.style.display = "none"; return; }
  cx.style.display = "block";
  document.getElementById("gradePainelInicial").innerHTML = comValor.map((b) => `
    <div class="card-modulo" ${b.aba ? `data-on-click="irParaBlocoPainel" data-args-click="${argsAttr(String(b.aba ?? ""))}" tabindex="0" role="button" data-on-keydown="ativarComTeclado" data-args-keydown="${argsAttr(ARG.evento, ARG.elemento)}"` : ""}>
      <span class="icone-modulo">${escaparHtmlEbd(b.valor)}</span><span>${escaparHtmlEbd(b.titulo)}</span>
    </div>
  `).join("");
}

function irParaBlocoPainel(destino) {
  const [alvo, sub] = destino.split(":");
  if (alvo === "meupainel") { mostrarSubAbaMeupainel(sub); return; }
  const chaveModulo = Object.keys(MODULOS).find((k) => MODULOS[k].abas.includes(alvo));
  if (chaveModulo) entrarModulo(chaveModulo);
  mostrarAbaSecretaria(alvo);
  if (alvo === "financeiro" && sub) mostrarSubAbaFinanceiro(sub);
}

// ---- MINHAS CONTRIBUIÇÕES (v4.1.1) — transparência: se a matrícula estiver
// vinculada a um cadastro de Dizimista, mostra o histórico de lançamentos.
// v4.3: cada linha também mostra se é um autolançamento aguardando
// confirmação do Tesoureiro (sem Termo nº ainda) ou já confirmado/rejeitado.
function badgeStatusContribuicao(c) {
  if (c.status === "CANCELADO") return "<span class='badge-status badge-desligado'>Cancelado</span>";
  if (c.origem === "AUTOLANCAMENTO") {
    if (c.statusConfirmacao === "PENDENTE") return "<span class='badge-status badge-pendente'>Aguardando confirmação</span>";
    if (c.statusConfirmacao === "REJEITADO") return `<span class='badge-status badge-desligado' title="${escaparHtmlEbd(c.motivoRejeicaoConfirmacao) || ''}">Rejeitado</span>`;
  }
  return "<span class='badge-status badge-ativo'>Confirmado</span>";
}

async function carregarMinhasContribuicoes() {
  if (!authMatricula) return;
  const cx = document.getElementById("cxMinhasContribuicoes");
  const aviso = document.getElementById("semContribuicoesAviso");
  const container = document.getElementById("resultadoMinhasContribuicoes");
  const res = await fetchProtegido(`${API_BASE}/meus-lancamentos-tesouraria/${authMatricula}`);
  const contribuicoes = await jsonDaTela(res, container, "lista");
  if (contribuicoes === null) return;
  if (!Array.isArray(contribuicoes) || contribuicoes.length === 0) {
    cx.style.display = "none";
    aviso.style.display = "block";
    return;
  }
  cx.style.display = "block";
  aviso.style.display = "none";
  let html = `<table class="tabela-frequencia"><thead><tr><th>Mês</th><th>Termo</th><th>Congregação</th><th>Tipo</th><th>Valor</th><th>Forma</th><th>Status</th></tr></thead><tbody>`;
  contribuicoes.forEach(c => {
    html += `<tr>
      <td>${escaparHtmlEbd(c.mesReferencia)}</td><td>${escaparHtmlEbd(c.termoNumero) || "—"}</td><td>${escaparHtmlEbd(c.congregacaoNome)}</td>
      <td>${escaparHtmlEbd(rotuloTipoLancamento(c.tipo))}</td><td>R$ ${Number(c.valor).toFixed(2)}</td>
      <td>${escaparHtmlEbd(c.formaPagamento)}</td>
      <td>${badgeStatusContribuicao(c)}</td>
    </tr>`;
  });
  html += "</tbody></table>";
  container.innerHTML = html;
}

// ---- AUTOLANÇAMENTO DO DIZIMISTA (v4.3) — não é pagamento pelo sistema,
// é só o registro de algo já feito fora dele; o Tesoureiro Local confirma
// depois de ver o dinheiro/PIX cair, e só aí nasce o Termo nº.
function prepararFormAutolancamento() {
  const mes = document.getElementById("autolancMes");
  if (mes && !mes.value) mes.value = mesAtualFinanceiro();
  const forma = document.getElementById("autolancForma");
  const valorPix = document.getElementById("autolancValorPix");
  if (forma && !forma.dataset.montado) {
    forma.addEventListener("change", () => {
      valorPix.style.display = forma.value === "MISTO" ? "inline-block" : "none";
    });
    forma.dataset.montado = "1";
  }
}

async function registrarAutolancamentoAcao() {
  const tipo = document.getElementById("autolancTipo").value;
  const valor = document.getElementById("autolancValor").value;
  const formaPagamento = document.getElementById("autolancForma").value;
  const valorPix = document.getElementById("autolancValorPix").value;
  const mesReferencia = document.getElementById("autolancMes").value;
  const descricao = document.getElementById("autolancDescricao").value;
  const resultado = document.getElementById("resultadoAutolancamento");
  if (!valor || !mesReferencia) {
    resultado.textContent = "Informe o valor e o mês.";
    return;
  }
  const body = { tipo, valor: Number(valor), formaPagamento, mesReferencia, descricao: descricao || undefined };
  if (formaPagamento === "MISTO") body.valorPix = Number(valorPix);
  const res = await fetchProtegido(`${API_BASE}/autolancamento-tesouraria/${authMatricula}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const dados = await res.json();
  resultado.textContent = dados.mensagem;
  if (dados.sucesso) {
    document.getElementById("autolancValor").value = "";
    document.getElementById("autolancValorPix").value = "";
    document.getElementById("autolancDescricao").value = "";
    carregarMinhasContribuicoes();
  }
}

// ---- PORTARIA: registrar presença (pública, sem login) ----
// Normalmente a senha já identifica a reunião certa sozinha. O único caso em que
// sobra mais de uma candidata é duas reuniões concorrentes usando a mesma senha
// E a pessoa sendo elegível pras duas — aí o backend devolve precisaEscolher e a
// gente pergunta antes de reenviar com o sessaoId escolhido.
async function enviarPresenca(sessaoIdEscolhida) {
  const matricula = document.getElementById("matricula").value;
  const senha = document.getElementById("senha").value;
  if (!matricula || !senha) return;

  const btn = document.getElementById("btnBaterPonto");
  btn.textContent = "Aguarde...";

  try {
    const res = await fetch(`${API_BASE}/presenca`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matricula, senha, sessaoId: sessaoIdEscolhida || undefined })
    });
    const data = await res.json();
    if (data.precisaEscolher) {
      const escolha = await escolherReuniaoParaCheckin(data.sessoes, data.mensagem);
      btn.textContent = "Registrar Presença";
      if (escolha) return enviarPresenca(escolha);
      return;
    }
    avisarResultado(data);
    if (data.sucesso) {
      document.getElementById("matricula").value = "";
      document.getElementById("senha").value = "";
    }
  } catch (e) {
    mostrarToast("Erro de conexão. A API está rodando? (" + e.message + ")", "erro");
  } finally {
    btn.textContent = "Registrar Presença";
  }
}

// Promise<string|null> — sessaoId escolhido, ou null se cancelou.
function escolherReuniaoParaCheckin(sessoes, mensagem) {
  return new Promise(resolve => {
    const caixa = document.getElementById("modalCaixa");
    caixa.innerHTML = `
      <h3>Qual reunião?</h3>
      <p>${escaparHtmlEbd(mensagem)}</p>
      <div class="modal-acoes" style="flex-direction:column; align-items:stretch;">
        ${sessoes.map(s => `<button class="btn-confirmar" style="margin-bottom:6px;" data-sessao="${s.sessaoId}">${escaparHtmlEbd(s.orgaoNome)} — ${escaparHtmlEbd(s.descricao)}</button>`).join("")}
        <button class="btn-confirmar btn-secundario" id="modalCancelar">Cancelar</button>
      </div>`;
    document.getElementById("modalOverlay").classList.remove("escondido");
    caixa.querySelectorAll("[data-sessao]").forEach(botao => {
      botao.onclick = () => { const id = botao.dataset.sessao; fecharModal(); resolve(id); };
    });
    document.getElementById("modalCancelar").onclick = () => { fecharModal(); resolve(null); };
  });
}

// ---- Ajudantes de tela compartilhados (escape de HTML, argumentos de ação, URL, datas/moeda e leitura de campo): nasceram na EBD (v6.x) e servem a todo o front — ficam no núcleo ----
function numeroDoCampo(id) {
  const campo = document.getElementById(id);
  const v = campo ? String(campo.value).trim() : "";
  return v === "" ? null : Number(v);
}

// Texto digitado por gente (nome de aluno não-membro, responsável,
// observação) passa por aqui antes de ir pro innerHTML.
function escaparHtmlEbd(texto) {
  return String(texto == null ? "" : texto).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// CSP forte (app/eventos.js): os argumentos de uma ação vão em data-args-<tipo>="${argsAttr(a, b)}" — JSON de verdade (não texto JS), escapado para
// atributo. Nunca é executado: o despachante faz JSON.parse e chama só ação registrada. ARG.elemento/evento/valor/marcado = o antigo this/event/
// this.value/this.checked. Qualquer valor (inclusive de usuário) entra por aqui, nunca cru no atributo. Substitui o antigo argJs (texto JS dentro de
// onclick="f(${argJs(x)})"): onde ele era usado, a conversão passou String(x ?? "") — o mesmo texto que a função recebia antes (nulo virava "").
// Testes permanentes: api/shared/__tests__/frontEscape.test.js (escape) e frontCsp.test.js (nenhum código no HTML).
function argsAttr(...valores) {
  return escaparHtmlEbd(JSON.stringify(valores.map(codificarArgEvento)));
}

// Endereço que vai para href/src: só http(s), blob:, mailto:, tel:, imagem em data: e caminho relativo; "javascript:" e qualquer outro esquema viram "#".
// O escape de HTML sozinho não barra o esquema (um link "javascript:..." continua clicável depois de escapado). Espaço e caractere de controle no meio do
// esquema ("java\tscript:") o navegador ignora — por isso a conferência é feita sem eles.
function urlSegura(url) {
  const u = String(url == null ? "" : url).trim();
  const semControle = u.replace(/[\u0000- \u007f]/g, "");
  const esquema = /^([a-z][a-z0-9+.\-]*):/i.exec(semControle);
  if (esquema && !/^(https?|blob|mailto|tel)$/i.test(esquema[1]) && !/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(semControle)) return "#";
  return escaparHtmlEbd(u);
}

function formatarDataEbd(valor) {
  if (!valor) return "-";
  const [a, m, d] = String(valor).slice(0, 10).split("-");
  return `${escaparHtmlEbd(d)}/${escaparHtmlEbd(m)}/${escaparHtmlEbd(a)}`;
}

function formatarMoedaEbd(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// ---- CSP forte: AÇÕES QUE O HTML PODE PEDIR (data-on-click="nome" etc.) — app/eventos.js só chama o que está aqui ----
// Lista GERADA a partir de todos os data-on-* do index.html e do script.js (688 ações, ordem alfabética). O teste
// api/shared/__tests__/frontCsp.test.js confere que cada nome usado está aqui e que nada sobra. Ação nova: escreva data-on-click="minhaAcao" no HTML
// e acrescente minhaAcao abaixo (referência direta à função, nunca texto: o despachante não procura nada em window).
registrarAcoes({
  abrirPainelBusca,   // FASE 10 (conformidade): a lupa da barra do topo no celular
  usarChaveAcessoAcao, cadastrarPrimeiraChaveAcao, cancelarSegundoFatorAcao, cadastrarChaveAcessoAcao, removerChaveAcessoAcao,
  abrirModalAnexos, abrirNotificacao,
  acaoMinhaTarefa, acessarPainel,
  alternarAjudaContextual,
  alternarLoginPorCodigo, alternarModoLeitura, alternarPainelNotificacoes, alternarPushAcao,
  arquivarNotificacao, abrirMinhasTarefasDosAvisos, alternarAvisosSoResolver, alternarBuscaSoModulo, alternarFiltrosAvisos, fecharPaineisLado, filtrarAvisosCategoria, onDigitarBuscaLado,
  ativarComTeclado,
  cancelarDelegacaoAcao,
  confirmarCodigoAcessoAcao,
  criarDelegacaoAcao,
  criarSenhaAcao, cancelarCriarSenhaAcao, conferirNovaSenhaAcao, alternarVerNovaSenhaAcao,
  encerrarSessaoAcao, entrarModulo, enviarAnexoModal,
  enviarPresenca,
  excluirAnexoModal,
  fecharModal, fecharPrimeiroAcesso,
  filtrarMinhasTarefas,
  gerarSenhaProvisoriaAcao,
  instalarAppAcao, irParaBlocoPainel, irParaResultadoBusca,
  marcarTodasNotificacoesLidas,
  mostrarSubAbaMeupainel, mostrarTelaPainelInicial,
  onDigitarBuscaGlobal,
  registrarAutolancamentoAcao,
  sairDoModulo, sairDoPainel,
  solicitarCodigoAcessoAcao,
  trocarMinhaSenha,
  voltarParaCheckin
});
