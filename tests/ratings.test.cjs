// Notas de críticos e público: o que a TV manda ao Portal e como mostra.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
(async () => {
  const root = path.resolve(__dirname, '..', 'public');
  const calls = [];
  let reply = { status: 200, text: JSON.stringify({ found: true, critics: 94, audience: 9.04, metascore: 84, acclaimed: true }) };
  const EP = { text: (v) => (v == null ? '' : String(v)), Http: {
    postJson: (url, body) => { calls.push({ url, body }); return Promise.resolve(reply); },
    json: (r) => { try { return JSON.parse(r.text); } catch { return null; } },
  } };
  const ctx = { window: { EP }, Promise }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(root + '/src/services/ratingsService.js', 'utf8'), ctx);
  const R = EP.RatingsService;

  // Só identifica o filme: nada de usuário, senha ou servidor.
  const item = { type: 'movies', title: 'O Cavaleiro das Trevas [4K]', year: '2008', url: 'http://srv/movie/user/pass/1.mp4' };
  const body = R.request({ title: 'O Cavaleiro das Trevas', tmdb_id: '155', release_date: '2008-07-18', original_title: 'The Dark Knight' }, item);
  assert.deepEqual(Object.keys(body).sort(), ['original_title', 'title', 'tmdb_id', 'year']);
  assert.equal(body.tmdb_id, 155); assert.equal(body.year, '2008');
  assert.ok(!JSON.stringify(body).includes('pass'));

  const r = await R.load({ title: 'O Cavaleiro das Trevas', tmdb_id: '155' }, item);
  assert.equal(r.found, true); assert.equal(r.critics, 94); assert.equal(r.audience, 9); assert.equal(r.acclaimed, true);
  assert.ok(calls[0].url.endsWith('/functions/v1/title-ratings'));
  await R.load({ title: 'O Cavaleiro das Trevas', tmdb_id: '155' }, item);
  assert.equal(calls.length, 1, 'mesmo filme não consulta de novo');

  // Séries consultam como 'tv' (cache separado do filme de mesmo nome).
  const tv = R.request({ title: 'Breaking Bad', tmdb_id: '1396', release_date: '2008-01-20' }, { type: 'series', title: 'Breaking Bad', url: 'http://srv/series/user/pass/1.mp4' });
  assert.equal(tv.media_type, 'tv'); assert.equal(tv.tmdb_id, 1396); assert.ok(!JSON.stringify(tv).includes('pass'));
  assert.equal(R.request({ title: 'X' }, item).media_type, undefined);
  reply = { status: 200, text: JSON.stringify({ found: true, critics: null, audience: 9.5, acclaimed: false }) };
  const s = await R.load({ title: 'Breaking Bad', tmdb_id: '1396' }, { type: 'series', title: 'Breaking Bad' });
  assert.equal(s.found, true); assert.equal(s.critics, null); assert.equal(s.audience, 9.5);
  assert.equal(calls[calls.length - 1].body.media_type, 'tv');
  // Canais e itens sem tipo não consultam; sem nota ou com erro, a linha some.
  assert.equal((await R.load({}, { type: 'live', title: 'X' })).found, false);
  reply = { status: 503, text: '{"found":false}' };
  assert.equal((await R.load({ title: 'Outro' }, { type: 'movies', title: 'Outro' })).found, false);
  assert.equal(R.clean({ found: true, critics: 140, audience: null }).found, false);
  assert.equal(R.clean({ found: true, critics: null, audience: 7.25 }).audience, 7.3);

  // Detalhes: ícones próprios, textos traduzíveis e a linha escondida por padrão.
  const detail = fs.readFileSync(root + '/src/views/detailView.js', 'utf8');
  assert.ok(detail.includes("this.ratings = S.el(root, { x: 81, y: 506") && detail.includes('visible: false'));
  assert.ok(detail.includes('S.move(this.ratings, 81, series ? 300 : 506)') && !detail.includes('!this.isSeries() && (r.critics'));
  assert.ok(detail.includes("'Críticos'") && detail.includes("'Público'") && detail.includes("'Aclamado pela crítica'"));
  const en = fs.readFileSync(root + '/src/core/i18n-en.js', 'utf8');
  for (const k of ['Críticos', 'Público', 'Aclamado pela crítica']) assert.ok(en.includes("'" + k + "':"), k);
  assert.ok(fs.readFileSync(root + '/index.html', 'utf8').includes('src/services/ratingsService.js'));
  console.log('ratings: request without credentials, cache, series as tv, failures hidden, details row passed');
})().catch((e) => { console.error(e); process.exit(1); });
