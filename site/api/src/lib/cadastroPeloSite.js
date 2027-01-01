/**
 * "Quero me cadastrar" (#100): o cadastro pelo site está aberto na produção? Quem decide é o servidor, além da página.
 *
 * Mora no código, e não numa configuração do Azure: assim nasce fechado sem ninguém mexer na nuvem, e abrir ou fechar é um pull request para a
 * main, com registro e publicado em cerca de 3 minutos. Só o valor `true` abre; qualquer outro é fechado.
 *
 * Anda junto com `cadastroPeloSite`, em site/src/config/site.ts (o botão e o formulário): mude as duas no mesmo pull request.
 * Para fechar em minutos: as duas em `false`. O teste (api/shared/__tests__/siteQueroMeCadastrar.test.js) aceita as duas abertas ou as duas fechadas.
 * Só vale para a produção: a prévia do site fala com a homologação e aceita envio sempre, para os testes.
 */
module.exports = { ABERTO_NA_PRODUCAO: true };
