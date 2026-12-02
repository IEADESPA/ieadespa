// O aviso à Geral quando sai do rol a última pessoa que administra os acessos (permissão "permissoes"). Regra do responsável ("A movimentação", 23/11/2026):
// o membro sai sozinho, seja qual for o cargo; não se prende membro. Com a carta nova (FASE 10, missão B, fatia 1) a saída vale na hora: o aviso sai depois
// do commit, com os cargos já vagos, e diz isso. No lugar do aviso da confirmação antiga (a porta antiga não faz mais a carta de mudança).
jest.mock("../notificacoes", () => ({
  resolverDestinatariosPorPermissao: jest.fn(async () => [{ membroId: 900, email: "secretaria@exemplo.org" }, { membroId: 901, email: null }, { membroId: 10, email: "proprio@exemplo.org" }]),
  criarNotificacao: jest.fn(async (_p, d) => ({ criada: true, notificacaoId: 7000 + d.destinatarioMembroId }))
}));
jest.mock("../notificacaoMotor", () => ({ enviarCanaisNotificacao: jest.fn(async () => ({ emailEnviado: true, pushEnviados: 0 })) }));
const notificacoes = require("../notificacoes");
const motor = require("../notificacaoMotor");
const { avisarGeralSaidaDoUltimoPelaCarta } = require("../travaPermissoes");

beforeEach(() => jest.clearAllMocks());
const aviso = () => avisarGeralSaidaDoUltimoPelaCarta({}, { saidaId: 55, protocolo: "CARTA-2026-0318", membroId: 10 });

test("a Geral (quem tem \"pessoas\" no nível geral) é avisada, menos a própria pessoa, no sininho e nos canais", async () => {
  expect(await aviso()).toEqual({ avisados: 2 });
  expect(notificacoes.resolverDestinatariosPorPermissao).toHaveBeenCalledWith(expect.anything(), { permissao: "pessoas", nivel: "GLOBAL" });
  const avisados = notificacoes.criarNotificacao.mock.calls.map((c) => c[1]);
  expect(avisados.map((a) => a.destinatarioMembroId)).toEqual([900, 901]);
  expect(avisados[0]).toMatchObject({ regraChave: "ACESSO_ULTIMO_ADMIN_SAINDO", referenciaTabela: "SaidasDoRol", referenciaId: 55, categoria: "ADMINISTRACAO" });
  expect(motor.enviarCanaisNotificacao).toHaveBeenCalledTimes(2);
  expect(motor.enviarCanaisNotificacao.mock.calls[0][1]).toMatchObject({ destinatarioMembroId: 900, aguardarEntrega: false });
});
test("o texto diz que os cargos já ficaram vagos, com o protocolo e sem o nome", async () => {
  await aviso();
  const { titulo, mensagem } = notificacoes.criarNotificacao.mock.calls[0][1];
  expect(mensagem).toMatch(/CARTA-2026-0318/);
  expect(mensagem).toMatch(/já ficaram vagos/);
  expect(mensagem).toMatch(/permissoes/);
  expect(`${titulo} ${mensagem}`).not.toMatch(/processad/);   // o texto da carta antiga ("quando a carta for processada") não vale mais
});
test("nunca falha para quem chama: sem destinatários lidos, ou com um envio que falha", async () => {
  notificacoes.resolverDestinatariosPorPermissao.mockRejectedValueOnce(new Error("banco fora"));
  expect(await aviso()).toEqual({ avisados: 0, falhas: 1 });
  motor.enviarCanaisNotificacao.mockRejectedValueOnce(new Error("e-mail fora"));
  expect(await aviso()).toEqual({ avisados: 1, falhas: 1 });
});
