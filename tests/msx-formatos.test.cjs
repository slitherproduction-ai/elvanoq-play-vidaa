/* 1.2.14 — telemetria 27/11–03/12: MSX no Android não toca .ts; TV sem H.265 abre outra fonte. */
const assert = require('assert');
global.window = { EP: {} };
global.EP = window.EP;
const store = {};
window.EP.Registry = { read: (k) => store[k], write: (k, v) => { store[k] = v; }, readJson: (k, d) => d, writeJson: () => {} };
require('../public/src/core/ns.js');
const F = require('../public/src/core/streamFormat.js');
require('../public/src/core/channelGroups.js');
require('../public/src/core/listPrefs.js');
const EP = window.EP;

// .ts só fora do Android (TVs Tizen/webOS mantêm)
assert.strictEqual(F.tsPlayable('Mozilla/5.0 (Linux; Android 11) Chrome/119.0 Safari/537.36'), false);
assert.strictEqual(F.tsPlayable('Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) Chrome/76'), true);
assert.strictEqual(F.tsPlayable('Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/120'), true);
assert.strictEqual(F.tsPlayable('Mozilla/5.0 (Linux; Tizen 5.0; Android compat) Chrome/69'), true);

const LF = EP.LiveFormat;
const ts = 'http://s.example:8080/live/u/p/101.ts', hls = 'http://s.example:8080/live/u/p/101.m3u8';
F.tsPlayable = () => false;
assert.strictEqual(LF.apply(ts), hls, 'Android: sempre HLS');
assert.strictEqual(LF.alternative(hls), '', 'Android: sem troca automática para .ts');
LF.remember('ts'); assert.strictEqual(LF.remembered(), '', 'Android: .ts nunca fica lembrado');
F.tsPlayable = () => true;
assert.strictEqual(LF.apply(ts), ts, 'TV: sem formato lembrado, mantém');
assert.strictEqual(LF.alternative(hls), ts, 'TV: troca HLS -> TS como antes');

// H265 para o fim só quando a TV não decodifica
const G = EP.ChannelGroups;
const ch = (id, title) => ({ id, title, category: 'Abertos' });
const list = [ch('1', 'GLOBO SP [FHD][H265]'), ch('2', 'GLOBO SP [FHD]'), ch('3', 'GLOBO SP [SD]')];
F.hevcPlayable = () => true;
assert.deepStrictEqual(G.group(list)[0].sources.map((s) => s.id), ['1', '2', '3']);
F.hevcPlayable = () => false;
const row = G.group(list)[0];
assert.deepStrictEqual(row.sources.map((s) => s.id), ['2', '3', '1']);
assert.strictEqual(row.id, '2', 'a linha abre na 1ª fonte decodificável');
assert.deepStrictEqual(G.group([ch('1', 'X H265'), ch('2', 'X HEVC')])[0].sources.map((s) => s.id), ['1', '2'], 'só H265: ordem original');
console.log('msx-formatos ok');
