// Formulário "Entrar com código": Concluído do teclado da TV leva ao próximo campo.
const assert = require('node:assert/strict');
function node() {
  const n = {
    style: {}, children: [], className: '', value: '', type: 'text', parentNode: null, _focus: 0,
    appendChild(c) { c.parentNode = n; n.children.push(c); return c; },
    removeChild(c) { n.children = n.children.filter((x) => x !== c); c.parentNode = null; },
    addEventListener() {}, focus() { n._focus++; }, blur() {},
    querySelector(sel) { n._q = n._q || {}; if (!n._q[sel]) { n._q[sel] = node(); n._q[sel].parentNode = n; } return n._q[sel]; },
    set innerHTML(v) { n._q = {}; }, get innerHTML() { return ''; }
  };
  return n;
}
global.window = global;
global.document = { createElement: node };
global.setTimeout = (fn) => fn();
global.EP = {};
require('../public/src/views/keyboardDialog.js');
const DONE = { keyCode: 65376 }, CANCEL = { keyCode: 65385 }, ENTER = { keyCode: 13 };
const stage = node();
let got = null, closed = 0;
const form = new EP.FormDialog(stage, {
  fields: [{ label: 'Código' }, { label: 'Usuário' }, { label: 'Senha', secure: true }],
  buttons: ['Conectar', 'Cancelar'], steps: ['a', 'b', 'c'],
  onButton: (i, values) => { got = [i, values]; if (i === 1) closed++; }
});
assert.equal(form.focusIndex, 0);
form.inputs[0].value = 'meucodigo';
assert.equal(form.handleKey('OK', DONE), true);
assert.equal(form.focusIndex, 1, 'Concluído: vai para Usuário');
assert.ok(!form.virtualKeyboard, 'não abre o teclado do app por cima');
form.inputs[1].value = 'u';
form.handleKey('OK', DONE);
assert.equal(form.focusIndex, 2, 'Concluído: vai para Senha');
assert.equal(form.handleKey('back', CANCEL), true);
assert.ok(!form.closed && closed === 0, 'Cancelar do teclado da TV não fecha o formulário');
form.inputs[2].value = 'p';
form.handleKey('OK', DONE);
assert.equal(form.focusIndex, 3, 'depois da Senha: botão Conectar');
form.handleKey('OK', ENTER);
assert.deepEqual(got, [0, ['meucodigo', 'u', 'p']]);
// OK do controle num campo ainda abre o teclado do app; Concluir vai ao próximo campo.
form.focus(0);
form.handleKey('OK', ENTER);
assert.ok(form.virtualKeyboard);
form.virtualKeyboard.close(true);
assert.equal(form.focusIndex, 1);
// Voltar do controle fecha (Cancelar).
form.handleKey('back', { keyCode: 10009 });
assert.ok(form.closed);

// Diálogo de um campo: Concluído vai para os botões.
const kb = new EP.KeyboardDialog(stage, { buttons: ['OK', 'Cancelar'], onButton: () => {} });
kb.handleKey('OK', DONE);
assert.equal(kb.focusIndex, 0);
console.log('form-keys ok');
