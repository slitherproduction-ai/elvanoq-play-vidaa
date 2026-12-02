// Contrato de login VIDAA: não permitir regressões silenciosas no formulário,
// teclado remoto, chamada autorizada ao Portal nem versão dos assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('public/index.html');
const keyboard = read('public/src/views/keyboardDialog.js');
const portal = read('public/src/services/portalService.js');
const sceneSource = read('public/src/views/mainScene.js');
const worker = read('worker/src/index.js');
const platform = read('public/src/core/platform.js');
assert.match(platform, /platform:\s*'vidaa'/, 'plataforma VIDAA deve ser preservada');
assert.match(platform, /codePrefix:\s*'VD'/, 'código da TV deve manter prefixo VD');

for (const name of ['portalService', 'keyboardDialog', 'mainScene']) {
  const found = [...html.matchAll(new RegExp('src="src/(?:services|views)/' + name + '\\.js\\?v=([^"]+)"', 'g'))];
  assert.equal(found.length, 1, name + ' deve carregar exatamente uma vez com versão explícita.');
  assert.equal(found[0][1], name === 'mainScene' ? 'ep-20261202' : 'code-login-sync-20261129', 'alterar versão do login exige atualizar o contrato de regressão: ' + name);
}
assert.match(keyboard, /function TvKeyboard\(/, 'teclado próprio deve existir');
assert.match(keyboard, /FormDialog\.prototype\.openTvKeyboard\s*=\s*function/, 'formulário deve abrir teclado TV');
assert.match(keyboard, /if\s*\(key === 'OK'\)\s*\{\s*this\.openTvKeyboard\(\);\s*return true;\s*\}/, 'OK em campo não pode apenas avançar foco');
assert.match(keyboard, /this\.virtualKeyboard\.handleKey\(key, event\)/, 'setas e OK devem chegar ao teclado');
assert.match(sceneSource, /Portal\.serverCodeResolve\(code\)/, 'validar código com o Portal');
assert.match(sceneSource, /self\.finishCodeLogin\(code, r\.host, username, password\)/, 'usar host autorizado pelo Portal');
assert.match(portal, /Portal\.register\(\)/, 'registrar identidade antes da resolução');
assert.match(portal, /Portal\.request\('server-code-resolve',\s*EP\.extend\(\{ code: code \}, Portal\.identityPayload\(\)\)\)/, 'resolver código com identidade do aparelho');
assert.match(worker, /'server-code-resolve'/, 'relay deve manter ação de acesso');
assert.match(worker, /path\.endsWith\('\.html'\)\s*\?\s*'no-cache'/, 'HTML deve revalidar cache');

const responses = [];
const used = [];
const EP = {
  Stage: {}, Registry: { remove: () => {} },
  text: (s) => typeof s === 'string' ? s.trim() : '',
  Portal: {
    serverCodeResolve(code) { used.push(code); return Promise.resolve(responses.shift()); },
    useManualPlaylist(x) { return { ...x, sourceType: 'xtream' }; },
    pendingCodeLogin: null
  }
};
vm.runInNewContext(sceneSource, {window: {EP}, setTimeout, clearTimeout, Date});
const scene = Object.create(EP.MainScene.prototype);
const shell = { authenticated: true, catalogToken: null, stopPlayback() {}, show() {}, applyPlaylist(x) { this.applied = x; } };
Object.assign(scene, { shell, status: {}, setActivationVisible() {}, endWelcome() {},
  openKeyboard(opts) {
    this.form = { opts, closed: false, focusIndex: 0,
      focus(i) { this.focusIndex = i; },
      setProgress(step, text, error) { this.progress = {step, text, error}; },
      close() { this.closed = true; }
    };
    return this.form;
  }
});
const flush = () => new Promise((done) => setImmediate(done));
(async () => {
  scene.openServerCodeKeyboard();
  assert.equal(Array.from(scene.form.opts.fields, (x) => x.label).join('|'), 'Código do servidor|Usuário|Senha');
  scene.form.opts.onButton(0, ['x', 'usuario', 'senha'], scene.form);
  assert.equal(used.length, 0, 'código inválido não deve consultar Portal');
  assert.equal(scene.form.progress.error, true);

  responses.push({ok:false,status:403,message:'Código sem acesso'});
  scene.form.opts.onButton(0, ['TESTE01','usuario','senha'], scene.form);
  await flush();
  assert.equal(used[0], 'teste01');
  assert.equal(scene.form.closed, false, 'negação não fecha formulário');
  assert.equal(shell.applied, undefined, 'negação não abre conteúdo');

  responses.push({ok:true,status:200,host:'http://exemplo.test:8080'});
  scene.form.opts.onButton(0, ['TESTE01','usuario','senha'], scene.form);
  await flush();
  assert.equal(scene.form.closed, true);
  assert.equal(shell.applied.playlist.credentials.host, 'http://exemplo.test:8080');
  assert.equal(shell.applied.playlist.credentials.username, 'usuario');
  assert.equal(shell.applied.playlist.credentials.password, 'senha');
  assert.equal(EP.Portal.pendingCodeLogin.code, 'teste01');
  console.log('Contrato VIDAA: cache, teclado, identidade, autorização e login aprovados');
})().catch((error) => {console.error(error); process.exitCode=1;});
