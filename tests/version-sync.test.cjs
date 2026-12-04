/* A versão mostrada no MSX (start.json do Worker) e o ?v= do link de abertura
 * precisam acompanhar EP.VERSION; senão a TV mostra a versão antiga e pode
 * abrir o app do cache. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/src/core/ns.js'), 'utf8').match(/EP\.VERSION = '([0-9.]+)'/)[1];
const toml = fs.readFileSync(path.join(root, 'worker/wrangler.toml'), 'utf8').match(/APP_VERSION = "([0-9.]+)"/)[1];
assert.strictEqual(toml, app, 'worker/wrangler.toml APP_VERSION = EP.VERSION');
const worker = fs.readFileSync(path.join(root, 'worker/src/index.js'), 'utf8');
for (const m of worker.matchAll(/APP_VERSION \|\| '([0-9.]+)'/g)) assert.strictEqual(m[1], app, 'fallback do Worker = EP.VERSION');
console.log('version-sync ok', app);
