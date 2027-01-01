// A chave `cadastroPeloSite` (src/config/site.ts) contra o site MONTADO (01/12/2026): o "Quero me cadastrar" fica desligado até a importação do
// cadastro, porque até lá o sistema recusa todo envio (a trava das matrículas). Lê a chave e confere o `dist/` no estado que ela pede:
// - desligada: nenhuma página tem o botão (nem o do computador nem o do celular) e a página do cadastro mostra só o aviso, sem formulário;
// - ligada: o botão do computador e o do celular aparecem como foram aprovados (as mesmas classes), a página tem o formulário, sem o aviso, e a política
//   de privacidade (que o texto da autorização manda ler) fala deste cadastro.
// Como rodar (de dentro de site/), depois de montar:  npm run build && node scripts/testes/cadastro-pelo-site.cjs
// Para provar o estado ligado: troque a chave para true, monte, rode e volte a chave para false.
const fs = require("fs");
const path = require("path");

let falhas = 0;
const ok = (cond, d) => {
  if (!cond) { falhas++; console.log("  FALHA", d); } else console.log("  ok   ", d);
};

const raiz = path.join(__dirname, "../..");
const config = fs.readFileSync(path.join(raiz, "src/config/site.ts"), "utf8");
const achou = /\bcadastroPeloSite:\s*(true|false)\b/.exec(config);
if (!achou) {
  console.log("  FALHA a chave cadastroPeloSite: true|false não está em src/config/site.ts");
  process.exit(1);
}
const ligada = achou[1] === "true";

const dist = path.join(raiz, "dist");
if (!fs.existsSync(path.join(dist, "index.html"))) {
  console.log("  FALHA não há dist/index.html: monte o site antes (npm run build)");
  process.exit(1);
}
const paginas = [];
(function andar(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) andar(p);
    else if (e.name.endsWith(".html")) paginas.push(p);
  }
})(dist);
const ler = (rel) => fs.readFileSync(path.join(dist, rel), "utf8");

const LINK = 'href="/quero-me-cadastrar/"';
const BOTAO_COMPUTADOR = `${LINK} class="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#ffb800] px-3 text-sm font-extrabold text-[#0a2342] topo:inline-flex"`;
const BOTAO_CELULAR = `${LINK} class="mb-2 flex h-12 items-center justify-center rounded-xl bg-[#ffb800] text-lg font-extrabold text-[#0a2342]"`;
const AVISO = "O cadastro pelo site abre em breve.";
// o formulário do cadastro (o cabeçalho de toda página tem outro <form>, o da busca; e o script da página cita [data-qc-form] mesmo sem formulário)
const FORMULARIO = /<form[^>]*class="qc-form"[^>]*data-qc-form/;
const cadastro = ler("quero-me-cadastrar/index.html");
const inicio = ler("index.html");

console.log(`== a chave está ${ligada ? "LIGADA" : "DESLIGADA"} (${paginas.length} páginas montadas) ==`);
// a política, com a chave nos dois estados: por onde os dados passam (as funções do site e do sistema rodam em East US 2; os bancos, em Brazil South)
const politica = ler("privacidade/index.html").replace(/\s+/g, " ");
ok(politica.includes("ficam guardados no Brasil") && politica.includes("que ficam nos Estados Unidos") && !/sem transferência internacional/i.test(politica), "a política diz que os dados ficam no Brasil e passam pelos Estados Unidos");
if (!ligada) {
  ok(politica.includes("(“Quero me cadastrar”, que hoje está fechado)"), "a política, com o cadastro fechado: diz que está fechado");
  const comLink = paginas.filter((p) => fs.readFileSync(p, "utf8").includes(LINK)).map((p) => path.relative(dist, p));
  ok(comLink.length === 0, `nenhuma página tem o botão "Quero me cadastrar"${comLink.length ? ` (tem em ${comLink.length}: ${comLink.slice(0, 5).join(", ")})` : ""}`);
  ok(cadastro.includes(AVISO), "a página do cadastro mostra o aviso");
  ok(!FORMULARIO.test(cadastro) && !cadastro.includes('name="cpf"'), "a página do cadastro não tem o formulário");
  ok(!/class="qc-convite"|class="qc-passos"/.test(cadastro), "a página do cadastro não monta o convite nem os 3 passos (que falam de enviar)");
} else {
  for (const [nome, html] of [["início", inicio], ["cadastro", cadastro]]) {
    ok(html.includes(BOTAO_COMPUTADOR), `${nome}: o botão do computador, como aprovado`);
    ok(html.includes(BOTAO_CELULAR), `${nome}: o botão do celular, como aprovado`);
  }
  ok(FORMULARIO.test(cadastro) && cadastro.includes('name="cpf"'), "a página do cadastro tem o formulário");
  ok(!cadastro.includes(AVISO), "a página do cadastro não mostra o aviso");
  // o texto da autorização manda ler a política: ela tem de falar deste cadastro (#100, 28/12/2026)
  ok(politica.includes("Cadastro de membros (“Quero me cadastrar”)"), "a política de privacidade fala do cadastro de membros");
  for (const [frase, d] of [["O nome completo, a data de nascimento, o CPF, o e-mail e o celular também servem para não cadastrar a mesma pessoa duas vezes", "o que confere repetição"],
    ["Depois de aceito, a ficha é vista também pela liderança da sua congregação", "quem vê a ficha"], ["nos eventos, a igreja não coleta dado de criança diretamente", "criança, nos eventos"],
    ["com 90 dias, o que a secretaria não aceitar ou que ficar sem resposta; com 30 dias, o de quem tem menos de 18 anos sem a autorização do responsável", "os prazos do envio não aceito (#291)"],
    ["todo envio fica guardado, sem virar ficha, até a secretaria da congregação aceitar", "a ficha só depois do aceite"], ["O envio de quem tem menos de 18 anos, ela só aceita depois de confirmar a autorização do responsável", "menor, no cadastro"]]) ok(politica.includes(frase), `a política, como o sistema faz: ${d}`);
  ok(!/localStorage/.test(/<script>\s*\(\(\) => \{\s*const form = document[\s\S]*?<\/script>/.exec(cadastro)?.[0] ?? "localStorage"), "a página do cadastro não guarda nada no navegador (como a política diz)");
  ok(cadastro.includes("a matrícula vem pela secretaria da sua congregação"), "a página diz por onde vem a matrícula");
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo ok");
process.exitCode = falhas ? 1 : 0;
