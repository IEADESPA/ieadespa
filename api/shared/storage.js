// shared/storage.js
// Wrapper fino do Azure Blob Storage — client único reaproveitado por
// container (mesmo espírito de shared/db.js), sem estado espalhado pelas
// Functions. Guardar como base64 na própria linha do SQL degradaria com o
// crescimento do cadastro; Blob Storage escala sem exigir migração de dado
// depois. Começou só pra Foto do membro (v1.7); v2.9 generaliza pra
// qualquer container (ex: Documentos institucionais), sem mudar o
// comportamento das funções de foto existentes.
// Exige AZURE_STORAGE_CONNECTION_STRING nas Application Settings (Storage Account
// próprio, criado fora do código — mesmo padrão de AZURE_SQL_CONNECTION_STRING).
const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions } = require("@azure/storage-blob");

const CONTAINER_FOTOS = "fotos-membros";
const CONTAINER_DOCUMENTOS = "documentos-institucionais";
const VALIDADE_SAS_MS = 60 * 60 * 1000; // 1 hora
const clientesPorContainer = new Map();

function getContainerClient(nomeContainer) {
  if (!clientesPorContainer.has(nomeContainer)) {
    const client = BlobServiceClient.fromConnectionString(process.env.AZURE_STORAGE_CONNECTION_STRING);
    clientesPorContainer.set(nomeContainer, client.getContainerClient(nomeContainer));
  }
  return clientesPorContainer.get(nomeContainer);
}

async function salvarFoto(membroId, bufferImagem, mimeType) {
  const container = getContainerClient(CONTAINER_FOTOS);
  // De propósito SEM { access: 'blob' } — o container fica privado (padrão do
  // Azure). É dado sensível (LGPD): nomes de blob são previsíveis
  // ("membro-123"), então deixar público de verdade permitiria ver a foto de
  // qualquer um só adivinhando a URL, sem passar pelas travas de consentimento
  // que o resto do sistema já aplica. Quem serve a foto pra tela é
  // urlComSas(), com link assinado e temporário.
  await container.createIfNotExists();
  const blob = container.getBlockBlobClient(`membro-${membroId}`);
  await blob.uploadData(bufferImagem, { blobHTTPHeaders: { blobContentType: mimeType } });
  return blob.url;
}

// Gera uma URL assinada (SAS) de leitura, válida por 1 hora — o FotoUrl salvo
// no banco é só a URL "crua" do blob (sem SAS, porque expiraria); esta função
// é chamada toda vez que uma tela pede a foto, nunca guardada em disco.
function gerarUrlComSas(nomeContainer, urlOuNomeBlob) {
  if (!urlOuNomeBlob) return null;
  let nomeBlob;
  try {
    nomeBlob = new URL(urlOuNomeBlob).pathname.split("/").pop();
  } catch (e) {
    nomeBlob = urlOuNomeBlob; // já veio só o nome do blob
  }
  if (!nomeBlob) return null;

  const container = getContainerClient(nomeContainer);
  if (!container.credential || !container.credential.accountName) {
    // Sem chave de conta (ex: connection string não tem AccountKey) não dá pra
    // assinar SAS — melhor não mostrar nada do que quebrar a tela toda.
    console.error("Não foi possível gerar URL assinada: credencial de conta indisponível.");
    return null;
  }
  const blob = container.getBlockBlobClient(nomeBlob);
  const sas = generateBlobSASQueryParameters({
    containerName: nomeContainer,
    blobName: nomeBlob,
    permissions: BlobSASPermissions.parse("r"),
    expiresOn: new Date(Date.now() + VALIDADE_SAS_MS)
  }, container.credential).toString();
  return `${blob.url}?${sas}`;
}

function urlComSas(fotoUrlOuNomeBlob) {
  return gerarUrlComSas(CONTAINER_FOTOS, fotoUrlOuNomeBlob);
}

// Best-effort: a exclusão LGPD (ExecutarExclusaoLGPD) não pode falhar por causa de um
// problema no Storage — o dado principal (FotoUrl) já foi zerado no SQL de qualquer forma.
async function excluirFoto(membroId) {
  try {
    await getContainerClient(CONTAINER_FOTOS).getBlockBlobClient(`membro-${membroId}`).deleteIfExists();
    return true;
  } catch (e) {
    console.error("Falha ao excluir foto do Blob Storage (ignorado):", e.message);
    return false;   // como em excluirDocumento: o apagamento de quem saiu registra a pendência (shared/apagamentoSaida.js)
  }
}

// v8.4 — a foto do cadastro em bytes, para o PDF da credencial. Best-effort: sem foto (ou sem o Storage), o cartão sai com o espaço da foto em branco.
async function lerFoto(membroId) {
  try {
    // prazo curto: o PDF não espera as novas tentativas do Storage fora do ar
    return await getContainerClient(CONTAINER_FOTOS).getBlockBlobClient(`membro-${Number(membroId)}`).downloadToBuffer(undefined, undefined, { abortSignal: AbortSignal.timeout(5000) });
  } catch (e) {
    return null;
  }
}

// Documentos institucionais (v2.9) — catálogo de REFERÊNCIA a arquivos que já
// existem (ata já assinada fora do sistema, termo escaneado etc.), nunca
// editados aqui. Nome de blob único (timestamp + aleatório) porque, ao
// contrário da foto, não há 1 arquivo por matrícula — pode haver vários
// documentos por órgão/sessão.
async function salvarDocumento(bufferArquivo, mimeType) {
  const container = getContainerClient(CONTAINER_DOCUMENTOS);
  await container.createIfNotExists();
  const nomeBlob = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const blob = container.getBlockBlobClient(nomeBlob);
  await blob.uploadData(bufferArquivo, { blobHTTPHeaders: { blobContentType: mimeType } });
  return blob.url;
}

// FASE 10, passo 8 — a arte de fundo da carteirinha: no mesmo container dos documentos, mas com o nome começando por "cart-" (o salvar do modelo só aceita
// esses nomes: nunca aponta para um anexo de outro módulo). Guardada como veio, sem reabrir nem recomprimir. Devolve o NOME do blob.
async function salvarArteCarteirinha(bufferArquivo, mimeType) {
  const container = getContainerClient(CONTAINER_DOCUMENTOS);
  await container.createIfNotExists();
  const nomeBlob = `cart-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await container.getBlockBlobClient(nomeBlob).uploadData(bufferArquivo, { blobHTTPHeaders: { blobContentType: mimeType } });
  return nomeBlob;
}

// FASE 10, as sobras — o anexo da sugestão do membro (a foto do documento): no container privado dos documentos, com o nome começando por "sug-". Devolve o NOME.
async function salvarAnexoSugestao(bufferArquivo, mimeType) {
  const container = getContainerClient(CONTAINER_DOCUMENTOS);
  await container.createIfNotExists();
  const nomeBlob = `sug-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await container.getBlockBlobClient(nomeBlob).uploadData(bufferArquivo, { blobHTTPHeaders: { blobContentType: mimeType } });
  return nomeBlob;
}

// FASE 10, Financeiro, parte 6 — o comprovante de quando a espécie do caixa virou Pix (a foto do depósito ou do Pix): no container privado dos
// documentos, com o nome começando por "cxa-" (o banco só aceita esses nomes). Devolve o NOME.
async function salvarComprovanteCaixa(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("cxa", bufferArquivo, mimeType);
}
// FASE 10, Financeiro, parte 7 — o comprovante do saldo de abertura (o extrato, a planilha do fechamento de 2026): no mesmo container privado, com o
// nome começando por "abr-" (o banco só aceita esses nomes). Devolve o NOME.
async function salvarComprovanteAbertura(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("abr", bufferArquivo, mimeType);
}
// FASE 10, Financeiro, issue #86 — o comprovante da entrada ou da saída de um centro de departamento ou de secretaria (a foto da nota ou do recibo):
// no mesmo container privado, com o nome começando por "ccm-" (o banco só aceita esses nomes). Devolve o NOME.
async function salvarComprovanteCentro(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("ccm", bufferArquivo, mimeType);
}
// FASE 10, Financeiro, parte 11b (#135) — a ata da reunião do Ministério que autorizou reabrir um mês fechado (foto ou PDF): no mesmo container
// privado, com o nome começando por "ata-" (o banco só aceita esses nomes). Devolve o NOME.
async function salvarAtaMinisterio(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("ata", bufferArquivo, mimeType);
}
// FASE 10, Financeiro, a 2ª leva (#137) — a nota (ou o boleto) da despesa da congregação e o comprovante do pagamento da Geral: no mesmo container
// privado, com o nome começando por "dsn-" (a nota) e "dsc-" (o comprovante); o banco só aceita esses nomes. Devolvem o NOME.
async function salvarNotaDespesa(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("dsn", bufferArquivo, mimeType);
}
async function salvarComprovanteDespesa(bufferArquivo, mimeType) {
  return salvarComprovanteComPrefixo("dsc", bufferArquivo, mimeType);
}
async function salvarComprovanteComPrefixo(prefixo, bufferArquivo, mimeType) {
  const container = getContainerClient(CONTAINER_DOCUMENTOS);
  await container.createIfNotExists();
  const nomeBlob = `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await container.getBlockBlobClient(nomeBlob).uploadData(bufferArquivo, { blobHTTPHeaders: { blobContentType: mimeType } });
  return nomeBlob;
}

function urlDocumentoComSas(urlBlob) {
  return gerarUrlComSas(CONTAINER_DOCUMENTOS, urlBlob);
}

// Best-effort (vB.4, AnexosGenericos): excluir a linha do SQL é o que
// importa pro controle de acesso parar de valer; o blob órfão não é um
// problema que deva bloquear a exclusão do anexo.
// Devolve true quando o arquivo saiu (ou já não existia) e false quando a exclusão falhou: quem precisa registrar a pendência (a minimização da LGPD,
// shared/minimizacaoLgpd.js) olha o resultado; os outros chamadores seguem ignorando, como sempre.
async function excluirDocumento(urlBlob) {
  try {
    // o endereço inteiro do blob ou só o nome dele (a arte da carteirinha guarda só o nome)
    let nomeBlob;
    try { nomeBlob = new URL(urlBlob).pathname.split("/").pop(); } catch (e) { nomeBlob = String(urlBlob || ""); }
    if (nomeBlob) await getContainerClient(CONTAINER_DOCUMENTOS).getBlockBlobClient(nomeBlob).deleteIfExists();
    return true;
  } catch (e) {
    console.error("Falha ao excluir documento do Blob Storage (ignorado):", e.message);
    return false;
  }
}

// vD.5 (07/10/2026) — JSON pequeno guardado num container PRIVADO, lido só pelo servidor: o que o sistema quer
// responder SEM abrir o banco (hoje, a versão da agenda pública que o sincronizador do site pergunta a cada 15 min).
// Container privado como os outros; o nome do blob é escolhido por quem chama (ex.: "agenda-publica/versao.json").
const CONTAINER_CACHE_PUBLICO = "cache-publico";
async function salvarJsonPrivado(nomeBlob, objeto) {
  const container = getContainerClient(CONTAINER_CACHE_PUBLICO);
  await container.createIfNotExists();
  const texto = JSON.stringify(objeto);
  await container.getBlockBlobClient(nomeBlob).upload(texto, Buffer.byteLength(texto), { blobHTTPHeaders: { blobContentType: "application/json" } });
}
async function lerJsonPrivado(nomeBlob) {
  const blob = getContainerClient(CONTAINER_CACHE_PUBLICO).getBlockBlobClient(nomeBlob);
  if (!(await blob.exists())) return null;
  return JSON.parse((await blob.downloadToBuffer()).toString("utf8"));
}

// v7.12 — o mesmo JSON privado com a VERSÃO (ETag), para gravar só se ninguém gravou no meio (a marca da fila de comunicados não pode ter um valor novo
// sobrescrito por uma gravação velha que chegou atrasada). lerJsonPrivadoComVersao: { dados, etag } ou null (sem blob). salvarJsonPrivadoSe: com `etag`, grava só se a
// versão ainda é essa; com etag null, só se o blob ainda não existe; se alguém gravou no meio, lança um erro com `conflito: true`.
async function lerJsonPrivadoComVersao(nomeBlob) {
  const blob = getContainerClient(CONTAINER_CACHE_PUBLICO).getBlockBlobClient(nomeBlob);
  if (!(await blob.exists())) return null;
  const r = await blob.download();
  const partes = [];
  for await (const p of r.readableStreamBody) partes.push(p);
  return { dados: JSON.parse(Buffer.concat(partes).toString("utf8")), etag: r.etag };
}
async function salvarJsonPrivadoSe(nomeBlob, objeto, etag) {
  const container = getContainerClient(CONTAINER_CACHE_PUBLICO);
  await container.createIfNotExists();
  const texto = JSON.stringify(objeto);
  try {
    await container.getBlockBlobClient(nomeBlob).upload(texto, Buffer.byteLength(texto), {
      blobHTTPHeaders: { blobContentType: "application/json" }, conditions: etag ? { ifMatch: etag } : { ifNoneMatch: "*" }
    });
  } catch (e) {
    if (e && (e.statusCode === 412 || e.statusCode === 409)) { const c = new Error("o blob mudou no meio"); c.conflito = true; throw c; }
    throw e;
  }
}

module.exports = { salvarFoto, excluirFoto, lerFoto, urlComSas, salvarDocumento, salvarArteCarteirinha, salvarAnexoSugestao, salvarComprovanteCaixa, salvarComprovanteAbertura, salvarComprovanteCentro, salvarAtaMinisterio, salvarNotaDespesa, salvarComprovanteDespesa, urlDocumentoComSas, excluirDocumento, salvarJsonPrivado, lerJsonPrivado, lerJsonPrivadoComVersao, salvarJsonPrivadoSe };
