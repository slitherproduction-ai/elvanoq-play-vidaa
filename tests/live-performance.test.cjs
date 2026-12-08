// 1.2.17 (VIDAA): TV ao Vivo mais leve (favoritos com índice, contagens guardadas,
// categoria M3U aplicada quando os toques param). Sem DOM.
const assert = require('node:assert/strict');
global.window = global;
global.EP = {
  lower: (s) => String(s || '').toLowerCase(),
  text: (v) => (v == null ? '' : String(v)),
  displayTitle: (t) => String(t || ''),
  Timer: function (s, r, fn) { this.fn = fn; this.on = false; }
};
EP.Timer.prototype.start = function () { this.on = true; };
EP.Timer.prototype.stop = function () { this.on = false; };
require('../public/src/core/channelGroups.js');
require('../public/src/views/liveTVView.js');
const V = EP.LiveTVView.prototype;

const channels = [];
for (let i = 0; i < 2000; i++) channels.push({ id: 'c' + i, title: 'Canal ' + i + (i % 2 ? ' HD' : ' FHD'), category: 'Cat ' + (i % 10) });
const favs = [{ id: 'c1' }, { id: 'c3' }, { id: 'c10' }];

const v = Object.create(V);
Object.assign(v, { lazy: false, allChannels: channels, favoriteChannels: [], localState: { favorites: favs } });

// Índice: mesmo resultado da busca linear, e refeito quando a lista salva muda.
assert.equal(v.isFavorite('c3'), true);
assert.equal(v.isFavorite('c4'), false);
assert.equal(v.isFavorite('__proto__'), false);
v.localState = { favorites: favs.concat([{ id: 'c4' }]) };
assert.equal(v.isFavorite('c4'), true);

// Contagem guardada enquanto nada muda; recalculada quando os favoritos mudam.
v.localState = { favorites: favs };
let calls = 0;
const original = v.isFavorite;
v.isFavorite = function (id) { calls++; return original.call(this, id); };
const n1 = v.favoriteCount();
const first = calls;
assert.equal(v.favoriteCount(), n1);
assert.equal(calls, first, 'segunda contagem não percorre a lista de novo');
v.localState = { favorites: favs.slice(0, 1) };
assert.notEqual(v.favoriteCount(), n1);

// ChannelGroups.key guardado por nome: mesmo resultado.
assert.equal(EP.ChannelGroups.key('ESPN FHD'), EP.ChannelGroups.key('ESPN FHD'));
assert.equal(EP.ChannelGroups.key('ESPN FHD'), 'espn');
assert.equal(EP.ChannelGroups.label('ESPN FHD'), 'FHD');

// M3U: ▲/▼ na coluna de categorias só agenda; outra tecla aplica na hora.
const w = Object.create(V);
let applied = 0;
Object.assign(w, {
  lazy: false, categories: ['Todas', 'Favoritos', 'A', 'B'], selectedCategoryIndex: 0, categoryOffset: 0,
  focusColumn: 'categories', visibleChannels: [], searchFocus: '',
  categoryPending: false, categoryTimer: new EP.Timer(0.3, false, function () {}),
  stopPreview() {}, renderGuide() {}, updateFocus() {}, applyCategory() { applied++; }
});
w.handleKey('down'); w.handleKey('down');
assert.equal(applied, 0); assert.equal(w.categoryPending, true); assert.equal(w.categoryTimer.on, true);
assert.equal(w.selectedCategoryIndex, 2);
w.handleKey('right');
assert.equal(applied, 1); assert.equal(w.categoryPending, false);
// Lista sob demanda (Xtream) continua aplicando na hora (ela já espera 0,35 s para pedir).
w.lazy = true; w.focusColumn = 'categories'; w.handleKey('down');
assert.equal(applied, 2);
console.log('live-performance ok');
