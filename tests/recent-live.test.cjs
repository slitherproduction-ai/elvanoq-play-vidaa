// Últimos assistidos na TV ao Vivo: no máximo 4, o mais antigo sai, remoção e categoria fixa.
const assert = require('node:assert/strict');
global.window = global;
const store = {};
global.EP = {
  lower: (s) => String(s || '').toLowerCase(),
  text: (v) => (v == null ? '' : String(v)),
  displayTitle: (t) => String(t || ''),
  find: (a, f) => { for (const x of a) if (f(x)) return x; return null; },
  findIndex: (a, f) => a.findIndex(f),
  Registry: { readJson: (k, d) => (k in store ? JSON.parse(store[k]) : d), writeJson: (k, v) => { store[k] = JSON.stringify(v); } }
};
require('../public/src/core/localState.js');
require('../public/src/core/channelGroups.js');
require('../public/src/views/liveTVView.js');
const LS = EP.LocalState;

// Lista local: 4 no máximo, o mais antigo sai, sem URL de stream.
for (let i = 1; i <= 5; i++) LS.touchRecentLive({ id: 'live:' + i, title: 'Canal ' + i, type: 'live', stream_id: i, stream_url: 'http://srv/live/u/p/' + i + '.ts' });
let saved = LS.load().recent_live;
assert.deepEqual(saved.map((x) => x.id), ['live:2', 'live:3', 'live:4', 'live:5']);
assert.ok(!JSON.stringify(store).includes('/live/u/p/'), 'nunca guarda a URL');
LS.touchRecentLive({ id: 'live:3', title: 'Canal 3' }); // assistido de novo: vai para o fim (mais recente)
assert.deepEqual(LS.load().recent_live.map((x) => x.id), ['live:2', 'live:4', 'live:5', 'live:3']);
LS.removeRecentLive(['live:4']);
assert.deepEqual(LS.load().recent_live.map((x) => x.id), ['live:2', 'live:5', 'live:3']);
LS.clearHistory();
assert.deepEqual(LS.load().recent_live, []);

// Coluna de categorias: aparece só com canal salvo, depois de Favoritos.
const V = EP.LiveTVView.prototype;
function view(opts) {
  const v = Object.create(V);
  Object.assign(v, {
    lazy: false, allCategories: ['Todas', 'Favoritos', 'Esportes'], allCategoryIds: [], recentChannels: [], allChannels: [],
    categories: [], categoryIds: [], selectedCategoryIndex: 0, categoryOffset: 0,
    categoryChannels: [], visibleChannels: [], selectedIndex: 0, channelOffset: 0,
    categoryQuery: '', channelQuery: '', localState: { favorites: [] },
    renderGuide() {}, stopPreview() {}, requestCurrentCategory() {}, renderKeyHint() {}
  }, opts || {});
  v.filterCategories(false);
  return v;
}
const a = { id: 'live:1', title: 'Um', category: 'Esportes' }, b = { id: 'live:2', title: 'Dois', category: 'Esportes' };
let v = view();
v.setRecent([b, a]);
assert.deepEqual(v.categories, ['Todas', 'Favoritos', 'Últimos assistidos', 'Esportes']);
v.selectedCategoryIndex = 2; v.applyCategory();
assert.ok(v.isRecentCategory());
assert.deepEqual(v.visibleChannels.map((c) => c.id), ['live:2', 'live:1'], 'mais recente primeiro');
assert.equal(v.categoryCount(2), '2');
v.setRecent([a]);
assert.deepEqual(v.visibleChannels.map((c) => c.id), ['live:1']);
v.setRecent([]); // último removido: a categoria some e abre a primeira real
assert.deepEqual(v.categories, ['Todas', 'Favoritos', 'Esportes']);
assert.equal(v.categories[v.selectedCategoryIndex], 'Esportes');

// Lista sob demanda: Favoritos e Últimos assistidos fixos (id vazio), sem pedir ao servidor.
v = view({ lazy: true, allCategories: ['Favoritos', 'Esportes'], allCategoryIds: ['', '10'], favoriteChannels: [] });
let asked = 0; v.requestCurrentCategory = V.requestCurrentCategory; v.events = { emit: () => asked++ };
v.setRecent([a]);
assert.deepEqual(v.categories, ['Favoritos', 'Últimos assistidos', 'Esportes']);
assert.deepEqual(v.categoryIds, ['', '', '10']);
v.selectedCategoryIndex = 1; v.applyCategory();
assert.equal(asked, 0); assert.deepEqual(v.visibleChannels.map((c) => c.id), ['live:1']);
assert.ok(v.isFixedSelected());
console.log('recent-live ok');
