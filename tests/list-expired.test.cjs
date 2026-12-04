// Lista vencida em painéis que não devolvem o JSON do Xtream: o app mostra
// "A lista venceu (ou foi bloqueada)" e não "A resposta não é uma lista".
const assert = require('node:assert/strict');
global.window = global;
global.EP = { Registry: { readJson: (k, d) => d, writeJson() {}, remove() {} }, lower: (s) => String(s || '').toLowerCase(), extend: Object.assign };
require('../public/src/services/playlistRules.js');
require('../public/src/core/listProblem.js');
require('../public/src/services/catalogService.js');

let routes;
EP.Http = {
  json: (r) => { try { return JSON.parse(r.text); } catch (_) { return null; } },
  get: (url) => {
    const fake = /username=elvanoq-verifica/.test(url);
    const r = fake ? routes.probe : routes.account;
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(Object.assign({ status: 200 }, r));
  }
};
const xtream = { sourceType: 'xtream', credentials: { host: 'http://srv.example:8080', username: 'u', password: 'p' } };
const kind = (msg) => EP.ListProblem.fromMessage(msg).kind;
async function message(r, playlist) {
  routes = r;
  try { await EP.CatalogService.load(playlist || xtream); return 'carregou'; } catch (e) { return e.message; }
}
const XTREAM_PROBE = { text: '{"user_info":{"auth":0}}' };

(async () => {
  // 1. Corpo vazio, servidor Xtream (usuário falso recebe o JSON padrão): conta não liberada.
  let m = await message({ account: { text: '' }, probe: XTREAM_PROBE });
  assert.equal(kind(m), 'inactive', m);
  assert.equal(EP.ListProblem.fromMessage(m).title, 'A lista venceu ou foi bloqueada');
  // 2. "null" para os dois (painel que responde igual para qualquer conta recusada).
  m = await message({ account: { text: 'null' }, probe: { text: 'null' } });
  assert.equal(kind(m), 'inactive', m);
  // 3. Texto do painel dizendo que expirou.
  m = await message({ account: { text: 'Your account has expired' }, probe: { text: '' } });
  assert.equal(kind(m), 'expired', m);
  // 4. Avisos do PHP antes do JSON com status Expired.
  m = await message({ account: { text: '<br /><b>Warning</b>: x in y on line 3<br />\n{"user_info":{"auth":1,"status":"Expired","exp_date":"1764547200"}}' }, probe: XTREAM_PROBE });
  assert.equal(kind(m), 'expired', m);
  assert.match(m, /venceu em \d\d\/\d\d\/\d{4}/);
  // 5. Endereço errado (página web) continua "não é uma lista".
  m = await message({ account: { text: '<html><body>Bem-vindo ao meu site, domínio expired</body></html>' }, probe: { text: '<html><body>Bem-vindo</body></html>' } });
  assert.equal(kind(m), 'invalid', m);
  // 6. Sem conseguir testar o servidor: mantém "não é uma lista".
  m = await message({ account: { text: 'oops' }, probe: new Error('network') });
  assert.equal(kind(m), 'invalid', m);
  // 7. JSON "[]" sem user_info num servidor Xtream: conta não liberada.
  m = await message({ account: { text: '[]' }, probe: XTREAM_PROBE });
  assert.equal(kind(m), 'inactive', m);
  // 8. Status Expired normal continua igual.
  m = await message({ account: { text: '{"user_info":{"auth":1,"status":"Expired"}}' }, probe: XTREAM_PROBE });
  assert.equal(kind(m), 'expired', m);
  // 9. M3U get.php vazio: conta não liberada; M3U de outro site vazio: "retornou vazia".
  const getPhp = { sourceType: 'm3u', credentials: { url: 'http://srv.example:8080/get.php?username=u&password=p&type=m3u_plus' } };
  m = await message({ account: { text: '' }, probe: { text: '' } }, getPhp);
  assert.equal(kind(m), 'inactive', m);
  m = await message({ account: { text: '' }, probe: { text: '' } }, { sourceType: 'm3u', credentials: { url: 'http://site.example/lista.m3u' } });
  assert.equal(m, 'A lista retornou vazia.');
  console.log('list-expired ok');
})().catch((e) => { console.error(e); process.exit(1); });
