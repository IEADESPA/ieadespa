// Limite de tentativas do SITE (outro aplicativo, site/api): os limites contam pela conexão. O IP de quem chama é o penúltimo do x-forwarded-for, porque o Azure acrescenta à direita e a esquerda pode ser inventada.
// Medido em produção em 03/10/2026: com um primeiro valor inventado diferente a cada chamada, 25 chamadas seguidas passaram pelo limite de 20 em 5 minutos.
const { permitir, ipDoPedido } = require("../../../site/api/src/lib/rateLimit");
const { chaveDeRede } = require("../limiteTaxa");

const req = (xff) => ({ headers: xff === undefined ? {} : { "x-forwarded-for": xff } });

describe("ipDoPedido: o penúltimo da lista é o cliente", () => {
  test("chamada normal do Azure: <cliente>:<porta>, <proxy>:<porta> -> o cliente", () => {
    expect(ipDoPedido(req("177.55.1.2:51234, 40.70.146.136:2"))).toBe("177.55.1.2");
  });
  test("quem inventa a primeira entrada não escolhe o próprio balde: vale o IP real que o Azure acrescentou", () => {
    expect(ipDoPedido(req("10.9.9.9, 177.55.1.2:51234, 40.70.146.136:2"))).toBe("177.55.1.2");
    expect(ipDoPedido(req("a, b, c, d, 177.55.1.2:51234, 40.70.146.136:2"))).toBe("177.55.1.2");
  });
  test("uma só entrada: é o próprio par da conexão", () => {
    expect(ipDoPedido(req("177.55.1.2"))).toBe("177.55.1.2");
  });
  test("sem o cabeçalho: um balde só, 'desconhecido' (nunca o x-azure-clientip, que o cliente escreve)", () => {
    expect(ipDoPedido(req())).toBe("desconhecido");
    expect(ipDoPedido({ headers: { "x-azure-clientip": "1.1.1.1" } })).toBe("desconhecido");
    expect(ipDoPedido(req(""))).toBe("desconhecido");
    expect(ipDoPedido({})).toBe("desconhecido");
  });
  test("o nome do cabeçalho vale em qualquer capitalização e como lista", () => {
    expect(ipDoPedido({ headers: { "X-Forwarded-For": "1.2.3.4:1, 9.9.9.9:2" } })).toBe("1.2.3.4");
    expect(ipDoPedido({ headers: { "x-forwarded-for": ["1.2.3.4:1", "9.9.9.9:2"] } })).toBe("1.2.3.4");
  });
  test("valor que não é endereço cai no balde 'desconhecido' (a chave não cresce sem limite)", () => {
    for (const v of ["x".repeat(500), "999.1.1.1:5", "1.2.3.4:abc", "1.2.3", "[1.2.3.4]:5", "[2804:14d::1", "2804:::1", "2804::1%eth0", "[]:1"]) expect(ipDoPedido(req(`${v}, 9.9.9.9:2`))).toBe("desconhecido");
  });
});

describe("a conexão: o endereço, sem a porta", () => {
  const de = (v) => ipDoPedido(req(`${v}, 40.70.146.136:2`));
  test("IPv4 com portas diferentes é a mesma conexão; dentro de IPv6 conta como o próprio IPv4", () => {
    for (const v of ["177.55.1.2", "177.55.1.2:1", "177.55.1.2:65535", "::ffff:177.55.1.2", "[::ffff:177.55.1.2]:443", "::FFFF:b137:102"]) expect(de(v)).toBe("177.55.1.2");
    expect(de("177.55.1.3:1")).not.toBe(de("177.55.1.2:1"));
  });
  test("IPv6: valem os quatro primeiros grupos, com ou sem colchetes, porta, zeros e maiúsculas", () => {
    for (const v of ["2804:14d:1:2::1", "[2804:14d:1:2::1]", "[2804:14D:1:2:aaaa:bbbb:cccc:dddd]:51234", "2804:014d:0001:0002:0:0:0:9"]) expect(de(v)).toBe("2804:14d:1:2::");
    expect(de("[2804:14d:1:3::1]:1")).toBe("2804:14d:1:3::");
    expect(de("[2804::1]:1")).toBe("2804:0:0:0::");
  });
  test("a mesma leitura do sistema: dois endereços dividem o limite aqui se, e só se, dividem lá", () => {
    const valores = ["177.55.1.2:1", "177.55.1.2:2", "177.55.1.3", "::ffff:177.55.1.2", "[::ffff:177.55.1.2]:9", "::ffff:b137:102", "[2804:14d:1:2::1]:1", "2804:14d:1:2:ffff::9", "2804:14d:1:3::1", "2804::1", "[2804::2]:7", "::1", "999.1.1.1", "lixo", "[2804::1", ""];
    const pedido = (v) => req(`${v || "x"}, 40.70.146.136:2`);
    for (const a of valores) for (const b of valores) expect([a, b, ipDoPedido(pedido(a)) === ipDoPedido(pedido(b))]).toEqual([a, b, chaveDeRede(pedido(a)) === chaveDeRede(pedido(b))]);
  });
  test("a mesma conexão com portas diferentes soma no mesmo limite", () => {
    const passou = Array.from({ length: 25 }, (_, i) => permitir(`portas:${ipDoPedido(req(`177.77.9.9:${50000 + i}, 40.70.146.136:${i}`))}`));
    expect(passou.filter(Boolean)).toHaveLength(20);
    const v6 = Array.from({ length: 25 }, (_, i) => permitir(`portas:${ipDoPedido(req(`[2804:14d:1:2::${i + 1}]:${50000 + i}, 40.70.146.136:2`))}`));
    expect(v6.filter(Boolean)).toHaveLength(20);
  });
});

describe("o limite não se desvia com IP inventado", () => {
  test("20 chamadas passam e a 21ª é barrada, mesmo variando o primeiro valor do x-forwarded-for", () => {
    let barradas = 0, passaram = 0;
    for (let i = 0; i < 25; i++) {
      const ip = ipDoPedido(req(`10.${i}.${i}.${i}, 177.77.8.8:1, 40.70.146.136:2`));
      if (permitir(`desvio:${ip}`)) passaram++; else barradas++;
    }
    expect(passaram).toBe(20);
    expect(barradas).toBe(5);
  });
});
