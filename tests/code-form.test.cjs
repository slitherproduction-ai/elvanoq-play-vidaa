// Redesign autoral: "Entrar com código" num formulário (código, usuário e senha)
// com as etapas da conexão. Mesma validação e o mesmo fim do fluxo antigo.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const tick = () => new Promise((r) => setImmediate(r));
const resolves = [];
const EP = { Config: { storagePrefix: 't', platform: 'webos', portalUrl: 'https://p.test', codePrefix: 'LG-', identitySeed: 't' }, text: (v) => String(v || '').trim() };
const ctx = { window: { EP }, Date, setTimeout, clearTimeout, JSON };
vm.createContext(ctx);
const src = (p) => fs.readFileSync(__dirname + '/../' + (fs.existsSync(__dirname + '/../public/src') ? 'public/src/' : 'src/') + p, 'utf8');
vm.runInContext(src('core/storage.js'), ctx);
vm.runInContext(src('services/portalService.js'), ctx);
vm.runInContext(src('views/mainScene.js'), ctx);
EP.Portal.serverCodeResolve = (code) => new Promise((res) => resolves.push({ code, res }));

function setup() {
  const scene = Object.create(EP.MainScene.prototype);
  const form = { steps: [], focused: -1, closed: false, setProgress(s, t, e) { this.steps.push([s, t, !!e]); }, focus(i) { this.focused = i; }, close() { this.closed = true; } };
  Object.assign(scene, { status: {}, shell: { stopPlayback() {}, show() {} }, setActivationVisible() {}, openKeyboard(o) { this.opts = o; return form; }, finishCodeLogin(...a) { this.finished = a; }, cancelServerCodeLogin() { this.cancelled = true; } });
  scene.openServerCodeKeyboard();
  return { scene, form };
}

(async () => {
  let { scene, form } = setup();
  assert.equal(scene.opts.fields.length, 3, 'código, usuário e senha');
  assert.equal(scene.opts.fields[2].secure, true, 'senha mascarada');

  scene.opts.onButton(0, ['x', 'joao', '1'], form);
  assert.equal(form.focused, 0); assert.equal(form.steps.pop()[2], true, 'código inválido avisa no formulário');
  scene.opts.onButton(0, ['revenda1', '', '1'], form);
  assert.equal(form.focused, 1, 'sem usuário: foco no usuário');
  assert.equal(resolves.length, 0, 'nada vai ao Portal antes dos três campos');

  scene.opts.onButton(0, [' Revenda1 ', ' joao ', 'segredo'], form);
  assert.equal(resolves[0].code, 'revenda1');
  resolves[0].res({ ok: false, message: 'Código não encontrado.' }); await tick();
  assert.deepEqual(form.steps.pop(), [1, 'Código não encontrado.', true]);
  assert.equal(form.closed, false, 'erro mantém o formulário aberto');

  scene.opts.onButton(0, ['revenda1', 'joao', 'segredo'], form);
  resolves[1].res({ ok: true, host: 'http://srv.exemplo:8080' }); await tick();
  assert.equal(form.closed, true);
  assert.deepEqual(scene.finished, ['revenda1', 'http://srv.exemplo:8080', 'joao', 'segredo']);

  ({ scene, form } = setup());
  scene.opts.onButton(1, ['', '', ''], form);
  assert.equal(scene.cancelled, true, 'Cancelar volta como antes');
  console.log('code-form ok');
})().catch((e) => { console.error(e); process.exit(1); });
