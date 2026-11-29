// Player ao vivo: OK em Fonte abre a lista de qualidade; ↑/↓ escolhe, OK troca,
// Voltar fecha; depois da troca o foco continua no botão Fonte.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
global.window = global;
function node() {
  return { className: '', style: {}, children: [], textContent: '', listeners: {},
    set innerHTML(v) { this.children = []; }, appendChild(c) { this.children.push(c); return c; },
    addEventListener(t, fn) { this.listeners[t] = fn; } };
}
global.document = { visibilityState: 'visible', createElement: node };
const shown = new Map();
global.EP = {
  Stage: { show(n, v) { shown.set(n, v); } },
  ChannelGroups: { sourceLabels: (s) => s.map((x) => x.title) }
};
const base = fs.existsSync(path.join(__dirname, '../public/src')) ? '../public/src' : '../src';
require(base + '/views/playerView.js');
const P = EP.PlayerView.prototype;

function fake() {
  const v = Object.create(P);
  Object.assign(v, {
    content: { id: 'a', sources: [{ id: 'a', title: 'FHD' }, { id: 'b', title: 'HD' }, { id: 'c', title: 'SD' }] },
    sourcePanel: node(), sourcePanelBox: node(), controls: node(), sourcePanelOpen: false, sourceFocus: 0,
    osdTimer: { stop() {}, start() {} }, emitted: [], osdShows: 0, selectedControl: 5,
    events: { emit(name, data) { v.emitted.push([name, data]); } },
    hasSources() { return true; }, showOsd() { this.osdShows++; }, refreshControlsHint() { this.controls.textContent = 'padrão'; }
  });
  return v;
}
const rows = (v) => v.sourcePanelBox.children.filter((c) => /sp-row/.test(c.className));

let v = fake();
P.runSelectedControl.call(v);
assert.equal(v.sourcePanelOpen, true, 'OK em Fonte abre a lista');
assert.equal(shown.get(v.sourcePanel), true);
assert.equal(rows(v).length, 3);
assert.match(rows(v)[0].className, /focused/, 'foco começa na qualidade atual');
assert.equal(rows(v)[0].children[1].textContent, 'Atual');
assert.equal(v.emitted.length, 0, 'abrir a lista não troca a fonte');

P.handleKey.call(v, 'down');
assert.match(rows(v)[1].className, /focused/);
P.handleKey.call(v, 'down'); P.handleKey.call(v, 'down');
assert.match(rows(v)[2].className, /focused/, 'para no último item');
P.handleKey.call(v, 'up');
P.handleKey.call(v, 'OK');
assert.equal(v.sourcePanelOpen, false, 'OK fecha a lista');
assert.deepEqual(v.emitted[0], ['sourceRequested', { item: v.content.sources[1], tried: {} }]);
assert.equal(v.keepSourceFocus, true, 'foco fica em Fonte depois da troca');

// Voltar fecha sem trocar e sem sair do player.
v = fake(); P.openSourcePanel.call(v); P.handleKey.call(v, 'down'); P.handleKey.call(v, 'back');
assert.equal(v.sourcePanelOpen, false); assert.equal(v.emitted.length, 0);
assert.equal(v.controls.textContent, 'padrão');

// OK na qualidade atual só fecha.
v = fake(); P.openSourcePanel.call(v); P.handleKey.call(v, 'OK');
assert.equal(v.emitted.length, 0); assert.equal(v.sourcePanelOpen, false);

// Clique (Magic Remote) numa opção troca direto.
v = fake(); P.openSourcePanel.call(v); rows(v)[2].listeners.click();
assert.equal(v.emitted[0][1].item.id, 'c');

// Muitas fontes: no máximo 7 linhas, janela acompanha o foco.
v = fake(); v.content.sources = Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, title: 'Fonte ' + (i + 1) })); v.content.id = 's0';
P.openSourcePanel.call(v); for (let i = 0; i < 10; i++) P.handleKey.call(v, 'down');
assert.equal(rows(v).length, 7);
assert.ok(rows(v).some((r) => /focused/.test(r.className) && r.children[0].textContent === 'Fonte 11'));
console.log('source-panel ok');
