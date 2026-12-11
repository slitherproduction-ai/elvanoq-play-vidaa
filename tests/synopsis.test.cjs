// Sinopse cortada: "Mais" só quando não cabe, painel com a sinopse inteira.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', 'public');
const detail = fs.readFileSync(root + '/src/views/detailView.js', 'utf8');
const css = fs.readFileSync(root + '/css/app.css', 'utf8');
const en = fs.readFileSync(root + '/src/core/i18n-en.js', 'utf8');

// "Mais" nasce escondido e só aparece quando a sinopse foi cortada.
assert.ok(detail.includes("label: 'Mais', visible: false"));
assert.ok(detail.includes('o.scrollHeight > o.clientHeight + 2'));
assert.ok(detail.includes('S.show(self.more, cut)'));
// ↑ nas ações vai ao "Mais" (só se visível); OK abre; ↓/Voltar volta às ações.
assert.ok(detail.includes("if (key === 'up' && S.isVisible(this.more)) { this.zone = 'overview'"));
assert.ok(detail.includes("if (key === 'OK') { this.openSynopsis(); return true; }"));
// Painel: ↑/↓ rolam, Voltar/OK fecham e devolvem o foco.
assert.ok(detail.includes("if (key === 'back' || key === 'OK') { this.closeSynopsis(); return true; }"));
assert.ok(detail.includes("this.scrollSynopsis(120)") && detail.includes("this.scrollSynopsis(-120)"));
// Texto do servidor entra como texto, nunca como HTML.
assert.ok(detail.includes('p.textContent = this.overview.textContent') && (detail.match(/synText\.innerHTML = [^;]+;/g) || []).every((m) => m.endsWith("= '';")));
// Novo item fecha o painel; foco visível no "Mais".
assert.ok(detail.includes('this.fullInfo = null; S.show(this.synopsis, false);'));
assert.ok(css.includes('.btn.hero-btn.more-btn.focused'));
for (const k of ['Mais', '▲▼ rolar • Voltar fechar', 'Voltar fechar']) assert.ok(en.includes("'" + k + "':"), k);
console.log('synopsis: more only when cut, keys, panel scroll/close, text-only, i18n passed');
