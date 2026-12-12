// Destaque horizontal: série sem backdrop_path usa a imagem 16:9 de um episódio.
const assert = require('node:assert/strict');
global.window = global;
global.EP = { text: (v) => (v == null ? '' : String(v).trim()), lower: (s) => String(s || '').toLowerCase() };
require('../public/src/services/playlistRules.js');
require('../public/src/services/metadataService.js');
let body;
EP.Http = { get: () => Promise.resolve({ status: 200, text: JSON.stringify(body) }), json: (r) => JSON.parse(r.text) };
const xt = { host: 'http://srv.example:8080', username: 'u', password: 'p' };
(async () => {
  body = { info: { name: 'S', backdrop_path: [] }, episodes: { 1: [{ id: '10', episode_num: 1, title: 'E1', container_extension: 'mp4', info: { movie_image: 'https://img.example/still.jpg' } }] } };
  let r = await EP.MetadataService.load({ type: 'series', series_id: 7, title: 'S' }, xt);
  assert.equal(r.item.backdrop, 'https://img.example/still.jpg', 'sem fundo: imagem do episódio');
  body.info.backdrop_path = ['https://img.example/fundo.jpg'];
  EP.MetadataService.clear();
  r = await EP.MetadataService.load({ type: 'series', series_id: 7, title: 'S' }, xt);
  assert.equal(r.item.backdrop, 'https://img.example/fundo.jpg', 'com fundo: usa o da série');
  body = { info: { name: 'F', movie_image: 'https://img.example/capa.jpg' }, movie_data: {} };
  r = await EP.MetadataService.load({ type: 'movies', stream_id: 3, title: 'F' }, xt);
  assert.equal(r.item.backdrop, '', 'filme: capa vertical não vira imagem larga');
  console.log('hero-still ok');
})().catch((e) => { console.error(e); process.exit(1); });
