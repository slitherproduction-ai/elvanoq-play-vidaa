/* Ajustes 1.1.0 no padrão premium (Android 2.17.21): central com grupos
 * Lista / Conteúdo / Sistema e as páginas Controle parental, Categorias
 * visíveis, Diagnóstico e Sobre. Voltar numa página volta à central; na
 * central volta à Início. VERDE sincroniza e AMARELO abre o código do
 * servidor de qualquer página.
 * provider: { diagnostics() -> {...}, test(cb), counts() -> {protected, hidden} }
 */
(function (EP) {
  'use strict';
  var S = EP.Stage;

  /* Fundo comum das páginas premium: brilho azul no topo + título. */
  function premiumPage(parent, title, subtitle) {
    var root = S.group(parent, { className: 'layer' });
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    S.el(root, { x: 0, y: 0, w: 1920, h: 420, className: 'premium-glow' });
    S.label(root, { x: 64, y: 60, w: 1100, h: 56, text: title, size: 44, weight: 700, css: 'letter-spacing:-0.02em' });
    var sub = S.label(root, { x: 64, y: 118, w: 1100, h: 30, text: subtitle || '', size: 21, color: '0x8C97A8FF' });
    return { root: root, subtitle: sub };
  }
  function groupLabel(parent, x, y, text) {
    return S.label(parent, { x: x, y: y, w: 600, h: 24, text: text, size: 20, weight: 500, color: '0x8C97A8FF' });
  }
  EP.premiumPage = premiumPage;
  EP.premiumGroupLabel = groupLabel;

  /* Ajustes — redesign autoral (canvas AjustesAutoralTV / ReproducaoTV × 1,45):
   * menu à esquerda (Listas, Reprodução, Controle parental, Categorias
   * visíveis, Idioma, Diagnóstico, Sobre o aplicativo) e o conteúdo à direita.
   * ▲▼ menu · ▶ conteúdo · OK escolher · Voltar volta ao menu (e depois à Início). */
  var RAIL = [
    { id: 'lists', title: 'Listas', icon: 'grid' },
    { id: 'playback', title: 'Reprodução', icon: 'play' },
    { id: 'connection', title: 'Smart Connection', icon: 'swap' },
    { id: 'parental', title: 'Controle parental', icon: 'lock' },
    { id: 'categories', title: 'Categorias visíveis', icon: 'grid' },
    { id: 'language', title: 'Idioma', icon: 'language' },
    { id: 'diagnostics', title: 'Diagnóstico', icon: 'info' },
    { id: 'about', title: 'Sobre o aplicativo', icon: 'sparkles' }
  ];
  // Compatibilidade: ids antigos que outras partes ainda usam.
  var ROWS = RAIL;
  var CX = 490, RIGHT = 1856;

  function el(parent, opts) { return S.el(parent, opts); }

  function SettingsView(parent, provider) {
    var self = this;
    this.events = new EP.Emitter();
    this.provider = provider || {};
    this.root = S.group(parent, { className: 'layer' });
    var hub = this.hub = S.group(this.root, { className: 'layer' });
    S.rect(hub, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    el(hub, { x: 420, y: 0, w: 1, h: 1080, css: 'background:rgba(238,242,248,0.10)' });
    S.label(hub, { x: 64, y: 56, w: 340, h: 46, text: 'Ajustes', size: 38, weight: 700, css: 'letter-spacing:-0.02em' });
    this.railItems = [];
    for (var i = 0; i < RAIL.length; i++) {
      var item = el(hub, { x: 64, y: 140 + i * 66, w: 320, h: 60, className: 'set-rail' });
      item.innerHTML = '<span class="icon-slot">' + EP.iconSvg(RAIL[i].icon) + '</span><span class="rail-text"></span>';
      item.querySelector('.rail-text').textContent = RAIL[i].title;
      (function (index) { item.addEventListener('click', function () { self.selected = index; self.zone = 'rail'; self.render(); self.activate(); }); }(i));
      this.railItems.push(item);
    }
    S.label(hub, { x: 64, y: 1010, w: 340, h: 26, size: 20, color: '0x8C97A8FF', text: 'ELVANOQ Play ' + EP.VERSION });
    this.deviceInfo = S.label(hub, { x: 0, y: 0, w: 1, h: 1, visible: false });

    // ----- Listas -----
    var lists = this.listsPanel = S.group(hub, { className: 'layer' });
    S.label(lists, { x: CX, y: 64, w: 600, h: 26, text: 'Lista em uso', size: 20, color: '0x8C97A8FF' });
    this.avatar = el(lists, { x: CX, y: 104, w: 64, h: 64, css: 'border-radius:14px;background:#1A1F29;color:#EEF2F8;font-size:30px;font-weight:700;line-height:64px;text-align:center' });
    this.listName = S.label(lists, { x: CX + 88, y: 106, w: 560, h: 36, size: 28, weight: 600 });
    this.listOrigin = S.label(lists, { x: CX + 88, y: 142, w: 560, h: 28, size: 21, color: '0x8C97A8FF' });
    this.listStatus = el(lists, { x: CX, y: 196, w: 640, h: 30, css: 'font-size:21px;color:#B8C1CE;white-space:nowrap' });
    this.listButtons = [];
    var bl = ['Atualizar lista', 'Entrar com código', 'Sair da conta'];
    for (i = 0; i < 3; i++) {
      var b = S.button(lists, { x: CX, y: 244, h: 60, variant: (i === 0 ? 'primary ' : '') + 'hero-btn set-btn' + (i === 2 ? ' danger-text' : ''), label: bl[i] });
      (function (index) { b.addEventListener('click', function () { self.zone = 'content'; self.contentIndex = index; self.render(); self.activateContent(); }); }(i));
      this.listButtons.push(b);
    }
    el(lists, { x: 1198, y: 58, w: 658, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    S.label(lists, { x: 1198, y: 88, w: 640, h: 26, text: 'Suas listas', size: 20, color: '0x8C97A8FF' });
    this.yourList = S.label(lists, { x: 1198, y: 136, w: 560, h: 30, size: 22, weight: 600 });
    this.yourListSub = S.label(lists, { x: 1198, y: 168, w: 560, h: 26, size: 20, color: '0x8C97A8FF' });
    this.yourCheck = el(lists, { x: 1814, y: 152, w: 26, h: 26, css: 'color:#7FB2FF' });
    this.yourCheck.appendChild(EP.icon('checkThin', 26));
    el(lists, { x: 1198, y: 208, w: 658, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    S.label(lists, { x: 1198, y: 236, w: 640, h: 30, text: '+  Entrar com código do servidor', size: 22, weight: 500, color: '0x7FB2FFFF' });
    S.label(lists, { x: CX, y: 410, w: 900, h: 26, text: '▲▼ menu · ▶ conteúdo · OK escolher', size: 20, color: '0x8C97A8FF' });

    // ----- Reprodução -----
    var play = this.playPanel = S.group(hub, { className: 'layer', visible: false });
    S.label(play, { x: CX, y: 58, w: 1000, h: 46, text: 'Reprodução', size: 34, weight: 700 });
    S.label(play, { x: CX, y: 106, w: 1000, h: 26, text: 'Como o player se comporta em canais, filmes e séries', size: 20, color: '0x8C97A8FF' });
    S.label(play, { x: CX, y: 160, w: 600, h: 26, text: 'Reprodução', size: 20, color: '0x8C97A8FF' });
    this.playRows = [];
    var defs = [
      { id: 'format', title: 'Formato ao vivo', sub: 'OK alterna entre Automático, HLS e TS', y: 190 },
      { id: 'join', title: 'Juntar qualidades', sub: 'FHD, HD e SD do mesmo canal numa linha, com o botão Fonte', y: 270 }
    ];
    defs = defs.filter(function (d) { return !!d; });
    for (i = 0; i < defs.length; i++) {
      var d = defs[i];
      var row = el(play, { x: CX - 20, y: d.y, w: RIGHT - CX + 40, h: 74, className: 'set-row' });
      S.label(row, { x: 20, y: 10, w: 1100, h: 30, size: 22, weight: 600, text: d.title });
      S.label(row, { x: 20, y: 40, w: 1100, h: 26, size: 19, color: '0x8C97A8FF', text: d.sub });
      var value = S.label(row, { x: RIGHT - CX - 240, y: 0, w: 240, h: 74, size: 22, weight: 500, align: 'right', valign: 'center' });
      var toggle = el(row, { x: RIGHT - CX - 22, y: 22, w: 46, h: 28, visible: false, className: 'set-switch' });
      el(play, { x: CX, y: d.y + 76, w: RIGHT - CX, h: 1, css: 'background:rgba(238,242,248,0.07)' });
      (function (index) { row.addEventListener('click', function () { self.zone = 'content'; self.contentIndex = index; self.render(); self.activateContent(); }); }(i));
      this.playRows.push({ id: d.id, row: row, value: value, toggle: toggle });
    }
    // ----- Smart Connection (Android 2.17.87): DNS, diagnóstico e restaurar -----
    var con = this.conPanel = S.group(hub, { className: 'layer', visible: false });
    S.label(con, { x: CX, y: 58, w: 1000, h: 46, text: 'Smart Connection', size: 34, weight: 700 });
    S.label(con, { x: CX, y: 106, w: 1000, h: 26, text: 'Gerencie a resolução de rede sem alterar o DNS do aparelho.', size: 20, color: '0x8C97A8FF' });
    S.label(con, { x: CX, y: 160, w: 600, h: 26, text: 'Servidor DNS', size: 20, color: '0x8C97A8FF' });
    S.label(con, { x: CX, y: 520, w: 600, h: 26, text: 'Diagnóstico', size: 20, color: '0x8C97A8FF' });
    this.conRows = [];
    var cdefs = [
      { id: 'auto', title: 'Automático', sub: 'Prioriza o DNS do dispositivo', y: 190 },
      { id: 'google', title: 'Google', sub: 'Resolvedor alternativo do Google', y: 270 },
      { id: 'cloudflare', title: 'Cloudflare', sub: 'Resolvedor alternativo, sem proxy de conteúdo', y: 350 },
      { id: 'off', title: 'Desligado', sub: 'Usa apenas o DNS do dispositivo', y: 430 },
      { id: 'diagnostics', title: 'Diagnóstico', sub: 'Conexão, catálogo e cache', y: 550 },
      { id: 'reset', title: 'Restaurar configurações padrão', sub: 'Limpa o cache DNS e retorna ao modo automático', y: 630 }
    ];
    for (i = 0; i < cdefs.length; i++) {
      var cd = cdefs[i];
      var crow = el(con, { x: CX - 20, y: cd.y, w: RIGHT - CX + 40, h: 74, className: 'set-row' });
      S.label(crow, { x: 20, y: 10, w: 1100, h: 30, size: 22, weight: 600, text: cd.title });
      S.label(crow, { x: 20, y: 40, w: 1100, h: 26, size: 19, color: '0x8C97A8FF', text: cd.sub });
      var mark = el(crow, { x: RIGHT - CX - 12, y: 23, w: 28, h: 28, css: 'color:#7FB2FF', visible: false });
      mark.appendChild(EP.icon('checkThin', 28));
      if (i !== 3 && i !== 5) el(con, { x: CX, y: cd.y + 76, w: RIGHT - CX, h: 1, css: 'background:rgba(238,242,248,0.07)' });
      (function (index) { crow.addEventListener('click', function () { self.zone = 'content'; self.contentIndex = index; self.render(); self.activateContent(); }); }(i));
      this.conRows.push({ id: cd.id, row: crow, mark: mark });
    }

    // ----- Demais itens: descrição + OK abrir -----
    var other = this.otherPanel = S.group(hub, { className: 'layer', visible: false });
    this.otherTitle = S.label(other, { x: CX, y: 58, w: 1300, h: 46, size: 34, weight: 700 });
    this.otherText = S.label(other, { x: CX, y: 118, w: 1100, h: 100, size: 22, lineHeight: 32, lines: 3, color: '0xB8C1CEFF' });
    this.otherValue = S.label(other, { x: CX, y: 230, w: 1100, h: 30, size: 22, weight: 500 });
    S.label(other, { x: CX, y: 290, w: 900, h: 26, text: 'OK abrir · ◀ menu', size: 20, color: '0x8C97A8FF' });

    this.status = S.label(hub, { x: CX, y: 1010, w: 1360, h: 28, size: 20, color: '0x8C97A8FF' });

    this.parental = new EP.ParentalView(this.root);
    this.categories = new EP.CategoriesView(this.root);
    this.diagnostics = new DiagnosticsPage(this.root, this.provider, function () { self.showPage('performance'); });
    this.performance = new PerformancePage(this.root);
    this.about = new AboutPage(this.root);
    this.parental.events.on('action', function (a) { self.events.emit('action', a); });
    this.categories.events.on('changed', function () { self.events.emit('visibilityChanged'); self.render(); });
    this.pages = { parental: this.parental, categories: this.categories, diagnostics: this.diagnostics, performance: this.performance, about: this.about };
    this.page = '';
    this.selected = 0; this.zone = 'rail'; this.contentIndex = 0; this.hasFocus = false;
    this.showPage('');
  }

  var DETAILS = {
    parental: ['Controle parental', 'Crie um PIN e escolha as categorias e títulos protegidos. Categorias adultas são protegidas automaticamente.'],
    categories: ['Categorias visíveis', 'Oculte categorias que você não usa. Elas somem de Ao vivo, Filmes e Séries; nada é apagado da lista.'],
    language: ['Idioma', 'Muda os textos do app. O áudio e as legendas dos vídeos continuam os da lista.'],
    diagnostics: ['Diagnóstico', 'Versão, lista, reprodução e conexão. Teste a conexão com o Portal e com o servidor.'],
    about: ['Sobre o aplicativo', 'Versão, novidades e privacidade.']
  };

  SettingsView.prototype.show = function (visible) { S.show(this.root, visible); if (visible) { this.showPage(''); this.render(); } };
  SettingsView.prototype.isVisible = function () { return S.isVisible(this.root); };
  SettingsView.prototype.setContentFocus = function (focused) {
    this.hasFocus = focused;
    var page = this.pages[this.page];
    if (page && page.setContentFocus) page.setContentFocus(focused);
    this.render();
  };
  SettingsView.prototype.setInfo = function (info) {
    this.info = info || {};
    this.parental.setInfo(info);
    this.render();
  };
  SettingsView.prototype.setStatus = function (text) { this.status.textContent = text || ''; this.parental.setStatus(text); };
  SettingsView.prototype.setCatalog = function (payload) {
    this.payload = payload || {};
    this.parental.setCatalog(payload);
    this.categories.setLists((payload && payload.categoryLists) || {});
    this.render();
  };

  SettingsView.prototype.showPage = function (name) {
    this.page = name;
    S.show(this.hub, !name);
    for (var key in this.pages) if (this.pages.hasOwnProperty(key)) {
      this.pages[key].show(key === name);
      if (key === name && this.pages[key].setContentFocus) this.pages[key].setContentFocus(this.hasFocus);
    }
  };

  SettingsView.prototype.value = function (id) {
    var counts = this.provider.counts ? this.provider.counts() : {};
    if (id === 'parental') return !EP.Parental.hasPin() ? 'Sem PIN' : (counts.protectedCount || 0) + ' protegidas';
    if (id === 'categories') { var n = EP.CategoryVisibility.hiddenCount(); return n ? n + (n === 1 ? ' oculta' : ' ocultas') : 'Todas visíveis'; }
    if (id === 'format') return EP.LiveFormat.LABELS[EP.LiveFormat.mode()];
    if (id === 'join') return EP.ChannelGroups.enabled() ? 'Ligado' : 'Desligado';
    if (id === 'about') return 'Versão ' + EP.VERSION;
    if (id === 'language') { var lp = EP.I18n.preference(); return lp === 'en' ? 'English' : lp === 'pt' ? 'Português (Brasil)' : 'Automático'; }
    return '';
  };

  SettingsView.prototype.contentCount = function () {
    var id = RAIL[this.selected].id;
    return id === 'lists' ? this.listButtons.length : id === 'playback' ? this.playRows.length : id === 'connection' ? this.conRows.length : 0;
  };

  SettingsView.prototype.render = function () {
    if (this.page) return;
    var f = this.hasFocus, id = RAIL[this.selected].id, i;
    for (i = 0; i < this.railItems.length; i++) {
      S.toggle(this.railItems[i], 'current', i === this.selected);
      S.toggle(this.railItems[i], 'focused', f && this.zone === 'rail' && i === this.selected);
    }
    S.show(this.listsPanel, id === 'lists');
    S.show(this.playPanel, id === 'playback');
    S.show(this.conPanel, id === 'connection');
    S.show(this.otherPanel, id !== 'lists' && id !== 'playback' && id !== 'connection');
    var info = this.info || {}, name = info.name || 'Minha lista';
    // Listas
    this.avatar.textContent = name.charAt(0).toUpperCase();
    this.listName.textContent = name;
    this.listOrigin.textContent = info.listLabel === 'Código do servidor' ? 'Acesso por código do servidor · Xtream' : 'Recebida do Portal';
    var ok = info.licenseTone !== 'warning';
    this.listStatus.innerHTML = '<span style="display:inline-block;width:10px;height:10px;border-radius:5px;margin-right:10px;vertical-align:2px;background:' + (ok ? '#5EE0A8' : '#E8B44C') + '"></span>';
    var lic = document.createElement('span'); lic.style.cssText = 'color:#EEF2F8;font-weight:500;margin-right:22px'; lic.textContent = info.licenseLabel || '';
    this.listStatus.appendChild(lic);
    if (info.code) this.listStatus.appendChild(document.createTextNode('Código desta TV ' + info.code));
    this.yourList.textContent = name;
    this.yourListSub.textContent = 'Em uso · ' + (info.listLabel === 'Código do servidor' ? 'Código do servidor' : 'Recebida do Portal');
    var x = 490;
    for (i = 0; i < this.listButtons.length; i++) {
      var b = this.listButtons[i];
      b.style.left = x + 'px';
      x += (b.offsetWidth || ((b.textContent || '').length * 13 + 58)) + 14;
      S.focus(b, f && this.zone === 'content' && id === 'lists' && i === this.contentIndex);
    }
    // Reprodução
    for (i = 0; i < this.playRows.length; i++) {
      var r = this.playRows[i];
      var isToggle = r.id === 'join';
      r.value.textContent = isToggle ? '' : this.value(r.id);
      S.show(r.toggle, isToggle);
      if (isToggle) S.toggle(r.toggle, 'on', EP.ChannelGroups.enabled());
      S.toggle(r.row, 'focused', f && this.zone === 'content' && id === 'playback' && i === this.contentIndex);
    }
    // Smart Connection
    var mode = EP.Dns ? EP.Dns.mode() : 'auto';
    for (i = 0; i < this.conRows.length; i++) {
      var cr = this.conRows[i];
      S.show(cr.mark, i < 4 && cr.id === mode);
      S.toggle(cr.row, 'focused', f && this.zone === 'content' && id === 'connection' && i === this.contentIndex);
    }
    // Demais
    var det = DETAILS[id];
    if (det) { this.otherTitle.textContent = det[0]; this.otherText.textContent = det[1]; this.otherValue.textContent = this.value(id); }
  };

  /* OK no menu: Listas/Reprodução entram no conteúdo; o resto abre a página. */
  SettingsView.prototype.activate = function () {
    var id = RAIL[this.selected].id;
    if (id === 'lists' || id === 'playback' || id === 'connection') { this.zone = 'content'; this.contentIndex = 0; this.render(); return; }
    if (id === 'language') { this.events.emit('action', 'language'); return; }
    this.showPage(id);
  };

  SettingsView.prototype.activateContent = function () {
    var id = RAIL[this.selected].id;
    if (id === 'lists') {
      var action = ['sync', 'code', 'account'][this.contentIndex];
      if (action === 'sync') this.setStatus('Buscando a lista salva no Portal…');
      this.events.emit('action', action);
      return;
    }
    if (id === 'connection') {
      var con = this.conRows[this.contentIndex].id;
      if (con === 'diagnostics') { this.returnRail = 'connection'; this.showPage('diagnostics'); return; }
      if (EP.Dns) {
        if (con === 'reset') { EP.Dns.clear(); EP.Dns.setMode('auto'); this.status.textContent = 'Smart Connection restaurado: Automático.'; }
        else { EP.Dns.setMode(con); this.status.textContent = 'Servidor DNS: ' + EP.Dns.LABELS[con] + '.'; }
      }
      this.render();
      return;
    }
    var row = this.playRows[this.contentIndex].id;
    if (row === 'join') {
      var on = !EP.ChannelGroups.enabled();
      EP.ChannelGroups.setEnabled(on);
      this.status.textContent = on ? 'Qualidades do mesmo canal numa linha.' : 'Cada canal da lista numa linha.';
      this.events.emit('visibilityChanged');
    } else if (row === 'format') {
      var modes = EP.LiveFormat.MODES, next = modes[(modes.indexOf(EP.LiveFormat.mode()) + 1) % modes.length];
      EP.LiveFormat.setMode(next);
      this.status.textContent = 'Formato do ao vivo: ' + EP.LiveFormat.LABELS[next] + '.';
    }
    this.render();
  };

  SettingsView.prototype.handleBack = function () {
    if (!this.page) {
      if (this.zone === 'content') { this.zone = 'rail'; this.render(); return true; }
      return false;
    }
    var page = this.pages[this.page];
    if (page.handleBack && page.handleBack()) return true;
    var from = this.page;
    if (from === 'performance') { this.showPage('diagnostics'); return true; }
    this.showPage('');
    var back = this.returnRail || from;
    this.returnRail = '';
    for (var i = 0; i < RAIL.length; i++) if (RAIL[i].id === back) this.selected = i;
    this.zone = back === 'connection' ? 'content' : 'rail';
    this.render();
    return true;
  };

  SettingsView.prototype.handleKey = function (key) {
    if (key === 'green') { this.setStatus('Buscando a lista salva no Portal…'); this.events.emit('action', 'sync'); return true; }
    if (key === 'yellow') { this.events.emit('action', 'code'); return true; }
    if (this.page) return this.pages[this.page].handleKey(key);
    var id = RAIL[this.selected].id;
    if (this.zone === 'rail') {
      if (key === 'down' && this.selected < RAIL.length - 1) { this.selected++; this.contentIndex = 0; this.render(); return true; }
      if (key === 'up' && this.selected > 0) { this.selected--; this.contentIndex = 0; this.render(); return true; }
      if (key === 'right' && this.contentCount()) { this.zone = 'content'; this.contentIndex = 0; this.render(); return true; }
      if (key === 'OK') { this.activate(); return true; }
      return true;
    }
    var n = this.contentCount(), horizontal = id === 'lists';
    if (key === (horizontal ? 'right' : 'down') && this.contentIndex < n - 1) { this.contentIndex++; this.render(); return true; }
    if (key === (horizontal ? 'left' : 'up') && this.contentIndex > 0) { this.contentIndex--; this.render(); return true; }
    if (key === 'left') { this.zone = 'rail'; this.render(); return true; }
    if (key === 'OK') { this.activateContent(); return true; }
    return true;
  };

  /* ---------- Diagnóstico ---------- */
  function DiagnosticsPage(parent, provider, openPerformance) {
    var page = premiumPage(parent, 'Diagnóstico', 'Estado do aplicativo nesta TV   •   ◀/▶ escolher   •   OK confirmar');
    this.root = page.root; this.provider = provider; this.openPerformance = openPerformance; this.selected = 0;
    this.groups = [
      { title: 'Aplicativo', x: 64, y: 176, keys: ['app', 'engine', 'screen', 'device'] },
      { title: 'Lista', x: 64, y: 560, keys: ['list', 'source', 'categories', 'cache'] },
      { title: 'Reprodução', x: 984, y: 176, keys: ['license', 'format', 'remembered', 'parental'] },
      { title: 'Conexão', x: 984, y: 560, keys: ['portal', 'server', 'tested'] }
    ];
    this.values = {};
    for (var g = 0; g < this.groups.length; g++) {
      var grp = this.groups[g];
      groupLabel(this.root, grp.x + 8, grp.y, grp.title);
      S.el(this.root, { x: grp.x, y: grp.y + 34, w: 872, h: grp.keys.length * 72 + 24, className: 'premium-card' });
      for (var k = 0; k < grp.keys.length; k++) {
        var y = grp.y + 46 + k * 72;
        var name = S.label(this.root, { x: grp.x + 32, y: y + 18, w: 360, h: 34, size: 22, color: '0x8C97A8FF' });
        var value = S.label(this.root, { x: grp.x + 392, y: y + 18, w: 448, h: 34, size: 22, weight: 600, align: 'right' });
        this.values[grp.keys[k]] = { name: name, value: value };
        if (k > 0) S.el(this.root, { x: grp.x + 32, y: y, w: 808, h: 1, css: 'background:rgba(238,242,248,0.08)' });
      }
    }
    this.buttons = [
      S.el(this.root, { x: 64, y: 980, w: 300, h: 60, text: 'Testar conexão', className: 'premium-button focused' }),
      S.el(this.root, { x: 388, y: 980, w: 300, h: 60, text: 'Desempenho', className: 'premium-button' })
    ];
  }
  DiagnosticsPage.prototype.renderButtons = function () {
    for (var i = 0; i < this.buttons.length; i++) S.toggle(this.buttons[i], 'focused', i === this.selected);
  };
  DiagnosticsPage.prototype.show = function (visible) { S.show(this.root, visible); if (visible) { this.refresh(); this.renderButtons(); } };
  DiagnosticsPage.prototype.refresh = function () {
    var d = this.provider.diagnostics ? this.provider.diagnostics() : {};
    var labels = { app: 'Versão', engine: 'Navegador da TV', screen: 'Tela', device: 'Código da TV', list: 'Lista', source: 'Origem', categories: 'Categorias', cache: 'Em memória', license: 'Licença', format: 'Formato do ao vivo', remembered: 'Último formato que abriu', parental: 'Controle parental', portal: 'Portal ELVANOQ', server: 'Servidor da lista', tested: 'Último teste' };
    for (var key in this.values) if (this.values.hasOwnProperty(key)) {
      this.values[key].name.textContent = labels[key];
      this.values[key].value.textContent = d[key] === undefined || d[key] === '' ? '—' : String(d[key]);
    }
  };
  DiagnosticsPage.prototype.handleKey = function (key) {
    var self = this;
    if (key === 'left' || key === 'right') { this.selected = key === 'left' ? 0 : 1; this.renderButtons(); return true; }
    if (key === 'OK' && this.selected === 1) { if (this.openPerformance) this.openPerformance(); return true; }
    if (key === 'OK' && this.provider.test && !this.testing) {
      this.testing = true;
      this.values.portal.value.textContent = 'Testando…';
      this.values.server.value.textContent = 'Testando…';
      this.provider.test(function () { self.testing = false; self.refresh(); });
    }
    return true;
  };

  /* ---------- Desempenho (Android 2.17.36) ---------- */
  function PerformancePage(parent) {
    var page = premiumPage(parent, 'Desempenho', 'Medições desta TV desde que o app abriu   •   OK limpa o histórico   •   Voltar');
    this.root = page.root;
    this.groups = [
      { title: 'Tela e memória', x: 64, y: 176, keys: ['startup', 'uptime', 'memory', 'pauses', 'maxPause'] },
      { title: 'Catálogo e encerramentos', x: 984, y: 176, keys: ['catalog', 'category', 'lastSync', 'exits', 'lastExit'] },
      { title: 'Abertura de vídeos (clique até a imagem)', x: 64, y: 628, keys: ['openLive', 'openMovies', 'openSeries', 'openReused'] }
    ];
    this.labels = { startup: 'Abertura do app', uptime: 'Aberto há', memory: 'Memória do app', pauses: 'Pausas da tela', maxPause: 'Maior pausa', catalog: 'Carga do catálogo', category: 'Última categoria', lastSync: 'Última medição', exits: 'Encerramentos inesperados', lastExit: 'Último encerramento', openLive: 'Canais', openMovies: 'Filmes', openSeries: 'Episódios', openReused: 'Direto da prévia' };
    this.values = {};
    for (var g = 0; g < this.groups.length; g++) {
      var grp = this.groups[g];
      groupLabel(this.root, grp.x + 8, grp.y, grp.title);
      S.el(this.root, { x: grp.x, y: grp.y + 34, w: 872, h: grp.keys.length * 72 + 24, className: 'premium-card' });
      for (var k = 0; k < grp.keys.length; k++) {
        var y = grp.y + 46 + k * 72;
        var name = S.label(this.root, { x: grp.x + 32, y: y + 18, w: 300, h: 34, size: 22, color: '0x8C97A8FF', text: this.labels[grp.keys[k]] });
        var value = S.label(this.root, { x: grp.x + 332, y: y + 18, w: 508, h: 34, size: 20, weight: 600, align: 'right' });
        this.values[grp.keys[k]] = value;
        if (k > 0) S.el(this.root, { x: grp.x + 32, y: y, w: 808, h: 1, css: 'background:rgba(238,242,248,0.08)' });
      }
    }
    S.label(this.root, { x: 984, y: 674, w: 872, h: 280, size: 20, lineHeight: 30, wrap: true, color: '0x8C97A8FF', text: 'Pausas da tela são momentos em que o app parou de responder ao controle por mais de 0,4 s. Um encerramento inesperado é quando o app fechou com a tela aberta, sem sair pelo Voltar — normalmente falta de memória da TV. Abertura de vídeos conta do clique até a primeira imagem, com as novas tentativas; "Direto da prévia" é quando o canal da prévia foi para a tela cheia sem nova conexão. Nenhum endereço, usuário ou senha aparece aqui.' });
    this.button = S.el(this.root, { x: 64, y: 980, w: 300, h: 60, text: 'Limpar histórico', className: 'premium-button focused' });
  }
  PerformancePage.prototype.show = function (visible) { S.show(this.root, visible); if (visible) this.refresh(); };
  PerformancePage.prototype.refresh = function () {
    var d = EP.Perf.summary();
    for (var key in this.values) if (this.values.hasOwnProperty(key)) this.values[key].textContent = d[key] || '—';
  };
  PerformancePage.prototype.handleKey = function (key) {
    if (key === 'OK') { EP.Perf.clear(); this.refresh(); }
    return true;
  };

  /* ---------- Sobre ---------- */
  var NEWS = [
    'Detalhes abertos pelo destaque da Início aparecem na hora: aproveitam o que o destaque já carregou, inclusive os episódios da série.',
    'Notas de críticos e público nos Detalhes de filmes e séries, e "Mais" para ler a sinopse inteira.',
    'TV ao Vivo mais leve: rolar a lista e trocar de categoria não engasgam mais em listas grandes.',
    'Player ao vivo: OK em Fonte abre a lista de qualidades, e o foco continua no botão depois da troca.',
    'Abra também pelo Media Station X: digite vidaa.elvanoqplay.app no MSX da sua TV VIDAA, igual à LG e à Samsung.',
    'DNS seguro: se a sua internet não encontrar o servidor da lista, a TV descobre o endereço pelo Google, pela Cloudflare ou pelo Portal e conecta mesmo assim.',
    'Quem entra pelo código do servidor não precisa digitar de novo: o Bem-vindo de volta entra sozinho na lista.',
    'Nova tela Bem-vindo de volta, com animação enquanto a lista carrega e entrada automática no Início.',
    'Favoritar com coração nos Detalhes e no player ao vivo, igual ao app Android.',
    'Filmes que travam com o vídeo já carregado destravam sozinhos em segundos, sem reconectar; e a reconexão espera o servidor liberar.',
    'Favorite canais sem a tecla AZUL: → duas vezes na TV ao Vivo ou ☆ nos controles do player.',
    'Canais ao vivo sem engasgos: vídeo em tela cheia de volta ao modo nativo da TV.',
    'Novidades para você mostra os lançamentos da sua lista (categoria de lançamentos do servidor).',
    'Canais abrem na hora a partir da prévia, sem nova conexão; e o Desempenho mostra quanto cada vídeo demorou para abrir.',
    'Avance e volte filmes com ◀/▶ na barra de tempo, mais rápido ao apertar seguido.',
    'Lista atualizada sozinha com o app aberto: filmes e séries novos aparecem sem precisar fechar o app.',
    'Diagnóstico com Desempenho: memória, pausas da tela, tempos do catálogo e encerramentos.',
    'Tela inicial com duas fileiras: Novidades para você e Continuar assistindo.',
    'Voltar no player fecha os controles primeiro; com a tela limpa, sai do vídeo.',
    'Ao sair do ao vivo, a lista volta no canal que estava tocando.',
    'Pesquise categorias e canais na TV ao Vivo: suba até o campo no topo de cada coluna.',
    'Reconexão mais estável: o vídeo só é reiniciado depois que começou a tocar.'
  ];
  /* Sobre — canvas SobreAutoralTV (× 1,45): à esquerda a marca, "Versão X" e o
   * estado; à direita O que mudou, mais novidades da versão e a ficha. */
  function AboutPage(parent) {
    var root = this.root = S.group(parent, { className: 'layer' });
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    S.el(root, { x: 0, y: 0, w: 724, h: 760, css: 'background:url(images/elvanoq-login-tv-backdrop.jpg) center 30%/cover no-repeat;opacity:0.45' });
    S.el(root, { x: 0, y: 0, w: 724, h: 1080, css: 'background:linear-gradient(rgba(8,11,17,0.35),rgba(8,11,17,0.6) 40%,#080B11 72%)' });
    S.el(root, { x: 724, y: 0, w: 1, h: 1080, css: 'background:rgba(238,242,248,0.10)' });
    S.label(root, { x: 70, y: 43, w: 400, h: 28, text: 'Voltar · Ajustes', size: 20, color: '0x8C97A8FF' });
    S.poster(root, { x: 500, y: 40, w: 160, h: 30, uri: 'images/elvanoq-wordmark-white.png?v=ep-20261202', mode: 'fit' }).style.backgroundPosition = 'right center';
    var ring = S.el(root, { x: 70, y: 760, w: 72, h: 72, css: 'border-radius:36px;border:2px solid rgba(238,242,248,0.85);box-sizing:border-box;background:url(images/elvanoq-mark.png?v=ep-20261202) center/38px no-repeat' });
    void ring;
    S.label(root, { x: 162, y: 768, w: 520, h: 30, text: 'ELVANOQ Play', size: 22, weight: 600 });
    S.label(root, { x: 162, y: 798, w: 520, h: 26, text: 'para TVs VIDAA', size: 20, color: '0x8C97A8FF' });
    this.version = S.label(root, { x: 70, y: 852, w: 640, h: 66, size: 56, weight: 700, css: 'letter-spacing:-0.02em' });
    this.state = S.label(root, { x: 70, y: 930, w: 640, h: 28, size: 21, color: '0xB8C1CEFF', text: 'Esta TV recebe as atualizações automaticamente.' });
    S.label(root, { x: 70, y: 986, w: 640, h: 28, size: 20, color: '0x8C97A8FF', text: 'elvanoqplay.app' });

    var X = 784, W = 1072;
    S.el(root, { x: X, y: 54, w: W, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    S.label(root, { x: X, y: 92, w: W, h: 26, text: 'O que mudou', size: 20, color: '0x8C97A8FF' });
    S.label(root, { x: X, y: 132, w: W, h: 76, size: 30, weight: 600, lineHeight: 38, lines: 2, text: NEWS[0] || '' });
    S.el(root, { x: X, y: 230, w: W, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    S.label(root, { x: X, y: 264, w: W, h: 26, text: 'Também nesta versão', size: 20, color: '0x8C97A8FF' });
    for (var i = 1; i < NEWS.length && i < 6; i++) {
      var y = 306 + (i - 1) * 70;
      if (i > 1) S.el(root, { x: X, y: y - 8, w: W, h: 1, css: 'background:rgba(238,242,248,0.07)' });
      S.label(root, { x: X, y: y, w: W, h: 60, size: 21, lineHeight: 30, lines: 2, color: '0xB8C1CEFF', text: NEWS[i] });
    }
    S.el(root, { x: X, y: 666, w: W, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    S.label(root, { x: X, y: 700, w: W, h: 26, text: 'Ficha do aplicativo', size: 20, color: '0x8C97A8FF' });
    var facts = [['Versão', EP.VERSION], ['Aparelho', 'TVs VIDAA'], ['Distribuição', 'Media Station X'], ['Suporte', 'elvanoqplay.app']];
    for (i = 0; i < facts.length; i++) {
      S.label(root, { x: X + i * 272, y: 748, w: 260, h: 26, size: 19, color: '0x8C97A8FF', text: facts[i][0] });
      S.label(root, { x: X + i * 272, y: 776, w: 260, h: 32, size: 24, weight: 600, text: facts[i][1], color: i === 3 ? '0x7FB2FFFF' : '0xEEF2F8FF' });
    }
    S.label(root, { x: X, y: 860, w: W, h: 160, size: 19, lineHeight: 28, lines: 5, color: '0x8C97A8FF', text: 'Player de vídeo para listas autorizadas pelo usuário. O ELVANOQ Play não vende nem fornece canais, filmes ou séries. A identificação da TV sai do aparelho só como um resumo criptográfico; usuário e senha da lista ficam só nesta TV.' });
  }
  AboutPage.prototype.show = function (visible) { S.show(this.root, visible); if (visible) this.version.textContent = 'Versão ' + EP.VERSION; };
  AboutPage.prototype.handleKey = function () { return true; };

  EP.SettingsView = SettingsView;
}(window.EP));

