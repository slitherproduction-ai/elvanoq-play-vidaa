// Destaque e Detalhes usam o mesmo pedido ao servidor (Android 2.17.99).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
global.EP = { text: (v) => (v == null ? '' : String(v).trim()), lower: (s) => String(s || '').toLowerCase() };
require('../public/src/services/playlistRules.js');
require('../public/src/services/metadataService.js');
let calls = 0, fail = false;
EP.Http = {
  get: () => { calls++; return fail ? Promise.reject(new Error('rede')) : Promise.resolve({ status: 200, text: JSON.stringify({ info: { name: 'T', plot: 'Uma sinopse longa o bastante para aparecer nos Detalhes.' }, episodes: { 1: [] }, movie_data: {} }) }); },
  json: (r) => JSON.parse(r.text),
};
const xt = { host: 'http://srv.example:8080', username: 'u', password: 'p' };
const movie = (id) => ({ type: 'movies', stream_id: id, title: 'F' });
const series = (id) => ({ type: 'series', series_id: id, title: 'S' });
(async () => {
  const M = EP.MetadataService;
  // Destaque e Detalhes do mesmo filme: um pedido só, inclusive em andamento.
  const hero = M.load(movie(1), xt), details = M.load(movie(1), xt);
  assert.equal(hero, details);
  assert.equal((await details).item.overview.slice(0, 4), 'Uma ');
  assert.equal(calls, 1);
  // Séries: só as 2 últimas ficam guardadas.
  await M.load(series(1), xt); await M.load(series(2), xt); await M.load(series(3), xt);
  calls = 0;
  await M.load(series(3), xt); await M.load(series(2), xt);
  assert.equal(calls, 0, 'as 2 últimas séries vêm guardadas');
  await M.load(series(1), xt);
  assert.equal(calls, 1, 'a mais antiga foi descartada');
  // Falha não fica guardada; outra lista não se mistura.
  M.clear(); calls = 0; fail = true;
  assert.equal((await M.load(movie(9), xt)).found, false);
  fail = false;
  assert.equal((await M.load(movie(9), xt)).found, true);
  await M.load(movie(9), { host: 'http://outro.example', username: 'u', password: 'p' });
  assert.equal(calls, 3);
  // O destaque não prende os episódios da série no item da lista.
  const home = fs.readFileSync(path.join(__dirname, '../public/src/views/homeView.js'), 'utf8');
  assert.ok(home.includes('item._meta = { release_date: meta.item.release_date'));
  assert.ok(!/item\._meta = meta\.item;/.test(home));
  const shell = fs.readFileSync(path.join(__dirname, '../public/src/views/appShell.js'), 'utf8');
  assert.ok(shell.includes('EP.MetadataService.clear()'), 'nova lista limpa os detalhes guardados');
  console.log('metadata-shared: hero and details share one request, 2 series kept, failures not kept, lists separated');
})().catch((e) => { console.error(e); process.exit(1); });
