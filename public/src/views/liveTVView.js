/* TV ao Vivo — LiveTVView do ELVANOQ Play Roku (mesma geometria):
 * categorias (450x830) e canais (690x830, com logotipo e coração de
 * favorito), 13 linhas cada sob os campos de busca, prévia 612x344 com áudio
 * e guia de programação. Lista Xtream: "Favoritos" + categorias; os canais
 * chegam por categoria.
 *
 * Busca (paridade Android live.tsx / Roku 1.1.1): "Pesquisar categoria" e
 * "Pesquisar canais" no topo de cada coluna. ▲ na primeira linha chega ao
 * campo; OK abre o teclado. O filtro é um laço único sobre a lista em memória.
 */
(function (EP) {
  'use strict';
  /* Programa atual em destaque (redesign autoral): "Agora" em vermelho antes do título. */
  function setNowLabel(node, text) {
    node.textContent = '';
    var tag = document.createElement('span');
    tag.style.cssText = 'color:#ff5a5f;font-weight:600;margin-right:12px';
    tag.textContent = 'Agora';
    node.appendChild(tag);
    node.appendChild(document.createTextNode(text));
  }
  var S = EP.Stage, LS = EP.LocalState, P = EP.Parental, G = EP.EpgRules;
  // Medidas do canvas AoVivoTV (1324×745 × 1,45): categorias 64–383, canais 435–1015, prévia 1073–1856.
  // Colunas mais largas e letra 18 (pedido de 29/11): nomes inteiros, mais linhas
  // por tela e logo menor. Prévia 16:9 de 626×352 à direita.
  var ROWS = 15, ROW_Y = 177, STRIDE = 52, CH_STRIDE = 56, SEARCH_Y = 104, SEARCH_H = 58;
  var CAT_X = 64, CAT_W = 360, CH_X = 476, CH_W = 700, PV_X = 1230, PV_W = 626, PV_H = 352, GUIDE_Y = 580;
  var PV_DY = 440 - PV_H;
  var PREVIEW_RELEASE_MS = 1200;
  var RECENT = 'Últimos assistidos';
  var FIXED = { 'Todas': true, 'Favoritos': true };
  FIXED[RECENT] = true;

  function lower(value) { return EP.lower(EP.text(value)); }

  /* Campo de busca desenhado no palco (o teclado real é o EP.KeyboardDialog). */
  var PREVIEW_CSS = 'left:1230px;top:104px;width:626px;height:352px;border-radius:17px';

  function searchField(root, x, w, placeholder, onClick) {
    var box = S.el(root, { x: x, y: SEARCH_Y, w: w, h: SEARCH_H, css: 'border-radius:14px;background:#10151F;border:1.5px solid rgba(238,242,248,0.10);box-sizing:border-box' });
    var icon = S.el(root, { x: x + 17, y: SEARCH_Y + 17, w: 24, h: 24, css: 'color:#8C97A8' });
    icon.appendChild(EP.icon('search', 24));
    var text = S.label(root, { x: x + 53, y: SEARCH_Y + 14, w: w - 70, h: 30, text: placeholder, size: 24, color: '0x8C97A8FF' });
    box.addEventListener('click', onClick); text.addEventListener('click', onClick); icon.addEventListener('click', onClick);
    return { box: box, icon: icon, text: text, placeholder: placeholder };
  }

  /* "ELVANOQ Cinema" → "CIN": três letras da última palavra (ou das primeiras). */
  /* Uma linha fica no meio da linha da lista; duas linhas sobem meia linha. */
  function fitTwoLines(el, top) {
    el.style.top = top + 'px';
    if (!el.textContent) return;
    el.style.height = 'auto';
    var two = el.offsetHeight > 26;
    el.style.height = '44px';
    if (two) el.style.top = (top - 11) + 'px';
  }

  function initialsOf(name) {
    var words = String(name || '').replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return !!w; });
    var w = words.length > 1 ? words[words.length - 1] : (words[0] || '');
    return w.slice(0, 3).toUpperCase();
  }

  function clockOf(sec) {
    if (!sec) return '';
    var d = new Date(sec * 1000);
    return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
  }

  function LiveTVView(parent, epg) {
    var root = this.root = S.group(parent, { className: 'layer' });
    var self = this;
    this.events = new EP.Emitter();
    this.epg = epg;
    S.el(root, { x: 0, y: 0, w: 1920, h: 1080, className: 'catalog-backdrop' });
    // Sem título (canvas): só o relógio no alto, à direita.
    this.subtitle = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.clock = S.label(root, { x: 1556, y: 40, w: 300, h: 32, size: 24, weight: 600, align: 'right' });
    this.clockTimer = setInterval(function () { self.updateClock(); }, 15000);
    this.updateClock();
    S.el(root, { x: CAT_X + CAT_W + 26, y: SEARCH_Y, w: 1, h: 925, css: 'background:rgba(238,242,248,0.10)' });
    S.el(root, { x: CH_X + CH_W + 26, y: SEARCH_Y, w: 1, h: 925, css: 'background:rgba(238,242,248,0.10)' });

    this.categoryFocus = S.el(root, { x: CAT_X, y: ROW_Y, w: CAT_W, h: 50, visible: false, css: 'border-radius:13px;background:rgba(238,242,248,0.10);box-shadow:inset 0 0 0 2px rgba(238,242,248,0.55)' });
    this.categoryMarker = S.el(root, { x: CAT_X, y: ROW_Y + 13, w: 4, h: 24, visible: false, css: 'border-radius:2px;background:#EEF2F8' });
    this.channelsTitle = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.channelsCount = S.label(root, { x: CH_X + CH_W - 180, y: SEARCH_Y + 14, w: 165, h: 30, text: '', size: 20, align: 'right', color: '0x8C97A8FF' });
    this.categorySearch = searchField(root, CAT_X, CAT_W, 'Pesquisar categoria', function () { self.focusSearch('categories'); self.events.emit('searchRequested', { column: 'categories' }); });
    this.channelSearch = searchField(root, CH_X, CH_W, 'Buscar canal ou número', function () { self.focusSearch('channels'); self.events.emit('searchRequested', { column: 'channels' }); });
    root.appendChild(this.channelsCount);
    this.channelFocus = S.el(root, { x: CH_X, y: ROW_Y, w: CH_W, h: 54, css: 'border-radius:13px;background:rgba(238,242,248,0.10)' });
    this.catLabels = []; this.chLabels = []; this.logos = []; this.hearts = []; this.sourceLabels = []; this.numbers = []; this.catCounts = []; this.initials = [];
    for (var i = 0; i < ROWS; i++) {
      var y = ROW_Y + i * STRIDE, cy = ROW_Y + i * CH_STRIDE;
      // Nomes longos quebram em até 2 linhas (antes cortavam com "…").
      var cat = S.label(root, { x: CAT_X + 20, y: y + 14, w: CAT_W - 84, h: 44, size: 18, lineHeight: 22, lines: 2, color: '0xB8C1CEFF' });
      var count = S.label(root, { x: CAT_X + CAT_W - 62, y: y + 14, w: 52, h: 22, size: 16, weight: 500, align: 'right', color: '0x6B7585FF' });
      var initials = S.el(root, { x: CH_X + 12, y: cy + 7, w: 40, h: 40, visible: false, css: 'border-radius:10px;background:#E9EDF3;color:#0B1220;font-size:11px;font-weight:800;line-height:40px;text-align:center;letter-spacing:-0.02em' });
      var logo = S.poster(root, { x: CH_X + 12, y: cy + 7, w: 40, h: 40, mode: 'fit' });
      logo.style.borderRadius = '10px'; logo.style.backgroundColor = '#E9EDF3';
      var num = S.label(root, { x: CH_X + 64, y: cy + 16, w: 44, h: 22, size: 16, color: '0x8C97A8FF' });
      var heart = S.el(root, { x: CH_X + CH_W - 36, y: cy + 17, w: 20, h: 20, visible: false, css: 'color:#ff5a5f' });
      heart.appendChild(EP.icon('heart', 20));
      var ch = S.label(root, { x: CH_X + 112, y: cy + 16, w: CH_W - 160, h: 44, size: 18, lineHeight: 22, lines: 2, weight: 600 });
      // "N fontes": qualidades do mesmo canal numa linha (EP.ChannelGroups).
      var sources = S.label(root, { x: CH_X + CH_W - 140, y: cy + 16, w: 92, h: 22, size: 16, align: 'right', color: '0x8C97A8FF', visible: false });
      (function (row) {
        cat.addEventListener('click', function () { self.focusColumn = 'categories'; self.moveCategory(self.categoryOffset + row - self.selectedCategoryIndex); self.updateFocus(); });
        ch.addEventListener('click', function () {
          var index = self.channelOffset + row;
          if (index >= self.visibleChannels.length) return;
          var again = self.focusColumn === 'channels' && index === self.selectedIndex;
          self.focusColumn = 'channels'; self.selectedIndex = index; self.updateSelection();
          if (again) self.openSelected(); else self.playSelected();
        });
      }(i));
      this.catLabels.push(cat); this.chLabels.push(ch); this.logos.push(logo); this.hearts.push(heart); this.sourceLabels.push(sources); this.numbers.push(num); this.catCounts.push(count); this.initials.push(initials);
    }
    this.emptyState = S.label(root, { x: CH_X + 20, y: 420, w: CH_W - 40, h: 60, size: 20, lineHeight: 30, wrap: true, align: 'center', color: '0x8C97A8FF', visible: false });

    S.el(root, { x: PV_X, y: SEARCH_Y, w: PV_W, h: PV_H, css: 'border-radius:17px;background:#000;overflow:hidden' });
    this.preview = document.createElement('video');
    this.preview.className = 'sg-video';
    this.preview.setAttribute('playsinline', '');
    this.preview.style.cssText = PREVIEW_CSS;
    root.appendChild(this.preview);
    this.previewIcon = S.el(root, { x: PV_X + PV_W / 2 - 40, y: SEARCH_Y + PV_H / 2 - 40, w: 80, h: 80, css: 'color:rgba(238,242,248,0.35)' });
    this.previewIcon.appendChild(EP.icon('live', 80));
    this.liveBadge = S.el(root, { x: PV_X + 17, y: SEARCH_Y + 17, w: 112, h: 32, visible: false, css: 'border-radius:10px;background:rgba(8,11,17,0.7);color:#EEF2F8;font-size:19px;font-weight:700;line-height:32px;text-align:center' });
    this.liveBadge.innerHTML = '<span style="display:inline-block;width:9px;height:9px;border-radius:5px;background:#ff5a5f;margin-right:9px;vertical-align:1px"></span>Ao vivo';
    this.previewTitle = S.label(root, { x: PV_X, y: 564 - PV_DY, h: 40, text: 'Selecione um canal', size: 28, weight: 700, css: 'width:auto;max-width:440px' });
    this.previewMeta = S.label(root, { x: PV_X + 300, y: 574 - PV_DY, w: 300, h: 26, size: 18, color: '0x8C97A8FF' });
    this.previewHint = S.label(root, { x: PV_X, y: 891 - PV_DY, w: PV_W, h: 28, text: '', size: 20, color: '0x7C8797FF' });
    // 1.2.17 (igual ao Roku 1.1.23): teclas como botões embaixo da prévia —
    // [OK] Tela cheia · [AZUL] ♡ Favoritar este canal. O texto acima fica só
    // para avisos (PIN etc.).
    this.keyHint = S.el(root, { x: PV_X, y: 884 - PV_DY, w: PV_W, h: 40, className: 'key-hint' });
    this.favConfirm = ''; this.favConfirmTimer = 0;

    this.epgStart = S.label(root, { x: PV_X, y: 620 - PV_DY, w: 80, h: 26, size: 20, color: '0x8C97A8FF' });
    this.epgTrack = S.el(root, { x: PV_X + 90, y: 632 - PV_DY, w: PV_W - 180, h: 3, css: 'background:rgba(238,242,248,0.12)' });
    this.epgProgress = S.el(root, { x: PV_X + 90, y: 632 - PV_DY, w: 0, h: 3, css: 'background:#eef2f8' });
    this.epgEnd = S.label(root, { x: PV_X + PV_W - 80, y: 620 - PV_DY, w: 80, h: 26, size: 20, align: 'right', color: '0x8C97A8FF' });
    this.epgNow = S.label(root, { x: PV_X, y: GUIDE_Y + 12, w: PV_W, h: 64, text: 'Carregando guia…', size: 22, lineHeight: 32, lines: 2, color: '0xB8C1CEFF' });
    this.epgNext = S.label(root, { x: PV_X, y: GUIDE_Y + 80, w: PV_W, h: 1, visible: false });
    this.guideRows = [];
    for (var g = 0; g < 4; g++) {
      var gy = GUIDE_Y + (g ? 51 + (g - 1) * 50 : 0);
      var rowBox = S.el(root, { x: PV_X - 14, y: gy, w: PV_W + 14, h: g ? 50 : 51, visible: false, css: g ? 'border-top:1px solid rgba(238,242,248,0.07)' : 'border-radius:13px;background:rgba(238,242,248,0.08);box-shadow:inset 4px 0 0 #EEF2F8' });
      var t1 = S.label(rowBox, { x: 14, y: 0, w: 81, h: g ? 50 : 51, size: 22, valign: 'center', weight: g ? 400 : 600, color: g ? '0x8C97A8FF' : '0xEEF2F8FF' });
      var t2 = S.label(rowBox, { x: 109, y: 0, w: PV_W - 230, h: g ? 50 : 51, size: 22, valign: 'center', weight: g ? 400 : 600, color: g ? '0xB8C1CEFF' : '0xEEF2F8FF' });
      if (!g) S.label(rowBox, { x: PV_W - 110, y: 0, w: 110, h: 51, size: 18, weight: 700, valign: 'center', align: 'right', color: '0xFF5A5FFF', text: 'AGORA' });
      this.guideRows.push({ box: rowBox, time: t1, title: t2 });
    }

    this.allChannels = []; this.categoryChannels = []; this.visibleChannels = [];
    this.allCategories = ['Todas']; this.allCategoryIds = []; this.categories = ['Todas']; this.categoryIds = [];
    this.categoryQuery = ''; this.channelQuery = ''; this.searchFocus = '';
    this.selectedIndex = 0; this.channelOffset = 0; this.selectedCategoryIndex = 0; this.categoryOffset = 0;
    this.focusColumn = 'channels'; this.hasFocus = false; this.previewing = false;
    this.lazy = false; this.isLoading = false; this.loadError = ''; this.favoriteChannels = []; this.loadingCategoryId = '';
    this.localState = LS.load();
    this.requestTimer = new EP.Timer(0.35, false, function () { self.requestCurrentCategory(); });
    // Listas M3U: a lista da categoria é montada 0,3 s depois do último ▲/▼.
    this.categoryPending = false;
    this.categoryTimer = new EP.Timer(0.3, false, function () { self.flushCategory(); });
    this.bindPreview(this.preview);
  }

  /* Eventos só do <video> que é a prévia agora (ele troca com o do player). */
  LiveTVView.prototype.bindPreview = function (el) {
    var self = this;
    if (el.epPreviewBound) return;
    el.epPreviewBound = true;
    el.addEventListener('playing', function () { if (el === self.preview && self.previewing) { S.show(self.previewIcon, false); S.show(self.liveBadge, true); EP.LiveFormat.remember(EP.LiveFormat.formatOf(self.previewUrl)); } });
    el.addEventListener('error', function () { if (el === self.preview && self.previewing) { self.showHintMessage('Não foi possível iniciar a prévia deste canal.'); } });
  };

  /* Tela cheia a partir da prévia (1.1.7): entrega o <video> da prévia, já
   * conectado ao canal, para o player — sem nova conexão e sem esperar. */
  LiveTVView.prototype.releasePreview = function () {
    if (!this.previewing || !this.preview.getAttribute('src')) return null;
    var out = { video: this.preview, url: this.previewUrl };
    this.previewing = false; this.previewId = '';
    S.show(this.previewIcon, true); S.show(this.liveBadge, false);
    return out;
  };

  /* Recebe o <video> parado do player como nova prévia. */
  LiveTVView.prototype.setPreviewElement = function (el) {
    if (!el) return;
    el.className = 'sg-video';
    el.setAttribute('playsinline', '');
    el.style.cssText = PREVIEW_CSS;
    this.root.insertBefore(el, this.previewIcon);
    this.preview = el;
    this.bindPreview(el);
    this.updateSelection();
  };

  LiveTVView.prototype.show = function (visible) { S.show(this.root, visible); };
  LiveTVView.prototype.setContentFocus = function (focused) { this.hasFocus = focused; this.updateFocus(); };
  LiveTVView.prototype.setEpg = function () { this.updateSelection(); };

  LiveTVView.prototype.setCatalog = function (payload) {
    if (!payload) return;
    this.categoryPending = false; this.categoryTimer.stop();
    this.localState = LS.load();
    if (payload.lazy) { this.setLazyCatalog(payload); return; }
    this.lazy = false;
    this.allChannels = [];
    for (var i = 0; i < payload.items.length; i++) if (!payload.items[i].type || payload.items[i].type === 'live') this.allChannels.push(payload.items[i]);
    this.recentChannels = payload.recent || [];
    this.allCategories = this.fixedNames().concat((payload.categories || []).filter(function (c) { return !!c; }));
    this.allCategoryIds = [];
    this.selectedCategoryIndex = 0; this.categoryOffset = 0;
    this.filterCategories(false);
    this.applyCategory();
  };

  LiveTVView.prototype.setLazyCatalog = function (payload) {
    this.favoriteChannels = payload.favorites || [];
    this.recentChannels = payload.recent || [];
    var categories = payload.liveCategories || [];
    var signature = categories.length + (categories.length ? ':' + categories[0].id + ':' + categories[categories.length - 1].id : '') + (this.recentChannels.length ? ':r' : '');
    if (this.lazy && this.lazySignature === signature) {
      if (this.isFixedSelected()) this.applyCategory(); else this.renderGuide();
      return;
    }
    this.lazy = true; this.lazySignature = signature;
    this.allCategories = this.fixedNames(); this.allCategoryIds = [];
    for (var f = 0; f < this.allCategories.length; f++) this.allCategoryIds.push('');
    for (var i = 0; i < categories.length; i++) { this.allCategories.push(categories[i].name); this.allCategoryIds.push(categories[i].id); }
    this.selectedCategoryIndex = 0; this.categoryOffset = 0; this.loadingCategoryId = '';
    this.filterCategories(false);
    this.selectedCategoryIndex = this.favoriteCount() === 0 && this.categories.length > 1 ? 1 : 0;
    this.applyCategory();
    this.requestCurrentCategory();
  };

  LiveTVView.prototype.requestCurrentCategory = function () {
    if (!this.lazy || this.isFixedSelected()) return;
    var id = this.categoryIds[this.selectedCategoryIndex];
    if (this.loadingCategoryId === id) return;
    this.loadingCategoryId = id;
    this.events.emit('categoryRequested', { kind: 'live', id: id, name: this.categories[this.selectedCategoryIndex] });
  };

  LiveTVView.prototype.setCategoryItems = function (payload) {
    if (!this.lazy || !payload || this.isFixedSelected() || payload.id !== this.categoryIds[this.selectedCategoryIndex]) return;
    this.categoryChannels = payload.items || [];
    this.loadError = payload.error || '';
    this.selectedIndex = 0; this.channelOffset = 0; this.isLoading = false;
    this.filterChannels(false);
    this.renderGuide();
  };

  /* Conta canais, não qualidades: FHD/HD/SD do mesmo canal valem 1. */
  LiveTVView.prototype.favoriteCount = function () {
    var source = this.lazy ? this.favoriteChannels : this.allChannels, n = 0, seen = {};
    var groups = EP.ChannelGroups && EP.ChannelGroups.enabled();
    // A contagem aparece na coluna de categorias e era refeita a cada página
    // da lista (todos os canais x todos os favoritos). Agora só quando a lista
    // de canais, os favoritos ou o "Juntar qualidades" mudam.
    var cache = this.favoriteCountCache;
    if (cache && cache.source === source && cache.favorites === this.localState.favorites && cache.groups === groups) return cache.n;
    for (var i = 0; i < source.length; i++) {
      if (!this.isFavorite(source[i].id)) continue;
      var id = groups ? favoriteGroupId(source[i]) : '';
      if (id) { if (seen[id]) continue; seen[id] = true; }
      n++;
    }
    this.favoriteCountCache = { source: source, favorites: this.localState.favorites, groups: groups, n: n };
    return n;
  };

  /* Mesmo agrupamento do EP.ChannelGroups.group: categoria + nome sem a qualidade. */
  function favoriteGroupId(ch) {
    var base = EP.ChannelGroups.key(ch.title);
    return base ? String(ch.category || '') + '\u0001' + base : '';
  }

  /* Favoritos salvos antes desta versão guardavam só a primeira qualidade.
   * Com "Juntar qualidades" ligado, as outras fontes do mesmo canal entram junto. */
  LiveTVView.prototype.favoriteGroupIds = function () {
    var ids = {};
    if (!EP.ChannelGroups || !EP.ChannelGroups.enabled()) return ids;
    var cache = this.favoriteGroupCache;
    if (cache && cache.source === this.allChannels && cache.favorites === this.localState.favorites) return cache.ids;
    for (var i = 0; i < this.allChannels.length; i++) {
      if (!this.isFavorite(this.allChannels[i].id)) continue;
      var id = favoriteGroupId(this.allChannels[i]);
      if (id) ids[id] = true;
    }
    this.favoriteGroupCache = { source: this.allChannels, favorites: this.localState.favorites, ids: ids };
    return ids;
  };

  LiveTVView.prototype.applyCategory = function () {
    var i, list = this.categoryChannels = [];
    this.visibleChannels = [];
    this.selectedIndex = 0; this.channelOffset = 0; this.loadError = '';
    if (this.lazy) {
      if (this.categories[this.selectedCategoryIndex] === RECENT && this.categoryIds[this.selectedCategoryIndex] === '') {
        this.isLoading = false;
        for (i = 0; i < this.recentChannels.length; i++) list.push(this.recentChannels[i]);
        this.filterChannels(false);
      } else if (this.categories[this.selectedCategoryIndex] === 'Favoritos' && this.categoryIds[this.selectedCategoryIndex] === '') {
        this.isLoading = false;
        for (i = 0; i < this.favoriteChannels.length; i++) if (this.isFavorite(this.favoriteChannels[i].id)) list.push(this.favoriteChannels[i]);
        this.filterChannels(false);
      } else {
        this.isLoading = true;
        this.loadingCategoryId = '';
        this.requestTimer.start();
      }
      this.renderGuide();
      return;
    }
    var selected = this.categories[this.selectedCategoryIndex];
    if (selected === RECENT) {
      for (i = 0; i < this.recentChannels.length; i++) list.push(this.recentChannels[i]);
      this.filterChannels(false);
      this.renderGuide();
      return;
    }
    var favoriteGroups = selected === 'Favoritos' ? this.favoriteGroupIds() : {};
    for (i = 0; i < this.allChannels.length; i++) {
      var ch = this.allChannels[i];
      if (selected === 'Todas' || ch.category === selected) list.push(ch);
      else if (selected === 'Favoritos' && (this.isFavorite(ch.id) || favoriteGroups[favoriteGroupId(ch)])) list.push(ch);
    }
    this.filterChannels(false);
    this.renderGuide();
  };

  LiveTVView.prototype.renderGuide = function () {
    var i;
    var noCategory = !!this.categoryQuery && this.categories.length === this.fixedCount();
    for (i = 0; i < ROWS; i++) {
      var ci = this.categoryOffset + i;
      if (noCategory && ci === this.categories.length) {
        this.catLabels[i].textContent = 'Nenhuma categoria encontrada';
        this.catLabels[i].style.color = '#5b6678'; this.catLabels[i].style.fontWeight = '400';
        continue;
      }
      this.catLabels[i].textContent = ci < this.categories.length ? this.categories[ci] : '';
      fitTwoLines(this.catLabels[i], ROW_Y + i * STRIDE + 14);
      this.catCounts[i].textContent = ci < this.categories.length ? this.categoryCount(ci) : '';
      this.catLabels[i].style.color = ci === this.selectedCategoryIndex ? '#eef2f8' : '#b8c1ce';
      this.catLabels[i].style.fontWeight = ci === this.selectedCategoryIndex ? '600' : '400';
    }
    var total = this.categoryChannels.length, shown = this.visibleChannels.length;
    if (this.lazy && this.isLoading) this.channelsCount.textContent = '';
    else if (this.channelQuery) this.channelsCount.textContent = EP.formatNumber(shown) + ' de ' + EP.formatNumber(total);
    else this.channelsCount.textContent = ''; // redesign autoral: sem "N canais"
    this.renderSearchFields();
    if (!this.visibleChannels.length) {
      var text = 'Nenhum canal nesta categoria.';
      if (this.lazy && this.isLoading) text = 'Carregando canais…';
      else if (this.lazy && this.loadError) text = this.loadError;
      else if (this.channelQuery && total) text = 'Nenhum canal encontrado para "' + this.channelQuery + '" nesta categoria.';
      else if (this.categories[this.selectedCategoryIndex] === RECENT) text = 'Nenhum canal assistido ainda.';
      else if (this.categories[this.selectedCategoryIndex] === 'Favoritos') text = 'Nenhum favorito ainda. Em um canal, aperte → duas vezes e escolha Adicionar aos favoritos.';
      this.emptyState.textContent = text;
      S.show(this.emptyState, true);
      for (i = 0; i < ROWS; i++) { this.chLabels[i].textContent = ''; S.show(this.logos[i], false); S.show(this.hearts[i], false); S.show(this.sourceLabels[i], false); }
      if (!this.previewing) { this.previewTitle.textContent = ''; this.epgNow.textContent = ''; this.epgNext.textContent = ''; this.epgProgress.style.width = '0'; }
      this.updateFocus();
      return;
    }
    S.show(this.emptyState, false);
    for (i = 0; i < ROWS; i++) {
      var ch = this.visibleChannels[this.channelOffset + i];
      this.chLabels[i].textContent = ch ? EP.displayTitle(ch.group_title || ch.title) : '';
      var many = !!(ch && ch.sources);
      var fav = !!ch && this.isRowFavorite(ch);
      this.chLabels[i].style.width = (CH_W - 112 - (many ? 150 : 44)) + 'px';
      fitTwoLines(this.chLabels[i], ROW_Y + i * CH_STRIDE + 16);
      this.numbers[i].textContent = ch ? String(ch.num || (this.channelOffset + i + 1)) : '';
      this.sourceLabels[i].textContent = many ? ch.sources.length + ' fontes' : '';
      this.sourceLabels[i].style.left = (CH_X + CH_W - 140) + 'px';
      S.show(this.sourceLabels[i], many);
      // Canvas: coração cheio nos favoritos e só o contorno nos demais.
      S.show(this.hearts[i], !!ch);
      this.hearts[i].className = (this.hearts[i].className || '').replace(/\s*heart-outline/g, '') + (fav ? '' : ' heart-outline');
      this.hearts[i].style.color = fav ? '#ff5a5f' : '#8c97a8';
      if (ch && ch.logo) { S.setPoster(this.logos[i], ch.logo); S.show(this.logos[i], true); } else S.show(this.logos[i], false);
      // Sem logo: tile claro com as iniciais (canvas).
      this.initials[i].textContent = ch && !ch.logo ? initialsOf(EP.displayTitle(ch.group_title || ch.title)) : '';
      S.show(this.initials[i], !!ch && !ch.logo);
    }
    this.updateSelection();
  };

  LiveTVView.prototype.moveChannel = function (delta) {
    if (this.focusColumn === 'categories') { this.moveCategory(delta); return; }
    if (!this.visibleChannels.length) return;
    var next = Math.max(0, Math.min(this.visibleChannels.length - 1, this.selectedIndex + delta));
    this.selectedIndex = next;
    if (next < this.channelOffset) { this.channelOffset = next; this.renderGuide(); }
    else if (next >= this.channelOffset + ROWS) { this.channelOffset = next - (ROWS - 1); this.renderGuide(); }
    else this.updateSelection();
  };

  LiveTVView.prototype.moveCategory = function (delta) {
    var next = Math.max(0, Math.min(this.categories.length - 1, this.selectedCategoryIndex + delta));
    if (next === this.selectedCategoryIndex) return;
    this.selectedCategoryIndex = next;
    if (next < this.categoryOffset) this.categoryOffset = next;
    else if (next >= this.categoryOffset + ROWS) this.categoryOffset = next - (ROWS - 1);
    this.stopPreview();
    if (this.lazy) { this.applyCategory(); return; }
    // M3U: montar e agrupar milhares de canais a cada toque travava a TV com
    // ▲/▼ segurado. A coluna de categorias anda na hora; a lista vem depois.
    this.categoryPending = true;
    this.renderGuide();
    this.categoryTimer.start();
  };

  /* Categoria escolhida e ainda não aplicada: aplica agora. */
  LiveTVView.prototype.flushCategory = function () {
    this.categoryTimer.stop();
    if (!this.categoryPending) return;
    this.categoryPending = false;
    this.applyCategory();
  };

  LiveTVView.prototype.handleKey = function (key) {
    var stepping = this.focusColumn === 'categories' && (key === 'up' || key === 'down' || key === 'channelUp' || key === 'channelDown') && !(key === 'up' && this.atFirstRow());
    if (this.categoryPending && !stepping) this.flushCategory();
    if (this.searchFocus) return this.handleSearchKey(key);
    if (key === 'up' && this.atFirstRow()) { this.focusSearch(this.focusColumn); return true; }
    if (key === 'down' || key === 'channelDown') { this.moveChannel(key === 'down' ? 1 : ROWS); return true; }
    if (key === 'up' || key === 'channelUp') { this.moveChannel(key === 'up' ? -1 : -ROWS); return true; }
    if (key === 'left') { this.focusColumn = 'categories'; this.updateFocus(); return true; }
    // Sem depender da tecla AZUL (controles do MSX/Whale nem sempre a enviam):
    // → no canal que já está na prévia abre as opções (favoritar, rever programas).
    if (key === 'right') {
      if (this.focusColumn === 'categories') { this.focusColumn = 'channels'; this.updateFocus(); return true; }
      var row = this.visibleChannels[this.selectedIndex];
      if (row && this.previewing && this.isRowPreviewing(row)) this.events.emit('optionsRequested', { item: row });
      else this.playSelected();
      return true;
    }
    if (key === 'OK') { if (this.focusColumn === 'categories') { this.focusColumn = 'channels'; this.updateFocus(); } else this.openSelected(); return true; }
    if (key === 'options') {
      var current = this.visibleChannels[this.selectedIndex];
      // Canal com arquivo: AZUL abre as opções (favorito + rever programas).
      if (current && (current.archive_days > 0 || this.isRecentCategory())) this.events.emit('optionsRequested', { item: current });
      else this.toggleFavorite();
      return true;
    }
    return true;
  };

  /* ---------- busca ---------- */
  LiveTVView.prototype.atFirstRow = function () {
    if (this.focusColumn === 'categories') return this.selectedCategoryIndex === 0;
    return this.selectedIndex === 0 || !this.visibleChannels.length;
  };

  LiveTVView.prototype.focusSearch = function (column) {
    this.searchFocus = column;
    this.focusColumn = column;
    this.updateFocus();
  };

  /* No campo: ▼ volta à lista, ◀/▶ trocam de campo, OK abre o teclado.
   * ▲ fica no campo (o app não tem menu de seções; Voltar leva à Início).
   * A tecla de opções/favorito não faz nada aqui. */
  LiveTVView.prototype.handleSearchKey = function (key) {
    if (key === 'down') { this.searchFocus = ''; this.updateFocus(); return true; }
    if (key === 'left' || key === 'right') { this.focusSearch(this.searchFocus === 'categories' ? 'channels' : 'categories'); return true; }
    if (key === 'OK') { this.events.emit('searchRequested', { column: this.searchFocus }); return true; }
    return true;
  };

  /* Usado pelo AppShell ao abrir o teclado e ao confirmar. */
  LiveTVView.prototype.searchState = function (column) {
    return column === 'categories'
      ? { title: 'Pesquisar categoria', message: 'Parte do nome da categoria', text: this.categoryQuery }
      : { title: 'Pesquisar canais', message: 'Nome do canal ou do programa', text: this.channelQuery };
  };

  LiveTVView.prototype.setSearch = function (column, value) {
    var query = EP.text(value).replace(/^\s+|\s+$/g, '');
    if (column === 'categories') {
      if (query === this.categoryQuery) return;
      this.categoryQuery = query;
      this.filterCategories(true);
    } else {
      if (query === this.channelQuery) return;
      this.channelQuery = query;
      this.filterChannels(true);
      this.renderGuide();
    }
  };

  /* Categorias fixas no topo. "Últimos assistidos" só aparece com canal salvo. */
  LiveTVView.prototype.fixedNames = function () {
    var names = this.lazy ? ['Favoritos'] : ['Todas', 'Favoritos'];
    if (this.recentChannels && this.recentChannels.length) names.push(RECENT);
    return names;
  };

  LiveTVView.prototype.isFixedSelected = function () {
    var i = this.selectedCategoryIndex;
    return this.lazy ? this.categoryIds[i] === '' : i < this.fixedCount();
  };

  LiveTVView.prototype.isRecentCategory = function () {
    return this.categories[this.selectedCategoryIndex] === RECENT && (!this.lazy || this.categoryIds[this.selectedCategoryIndex] === '');
  };

  /* Lista nova dos últimos assistidos (volta do player, remoção nas opções).
   * Se a categoria aparece ou some, refaz a coluna mantendo a categoria aberta. */
  LiveTVView.prototype.setRecent = function (items) {
    items = items || [];
    var had = !!(this.recentChannels && this.recentChannels.length);
    var fixed = this.allCategories ? this.fixedCount() : 0;
    this.recentChannels = items;
    if (!this.allCategories) return;
    if (had !== (items.length > 0)) {
      var names = this.fixedNames();
      var ids = [];
      for (var i = 0; i < names.length; i++) ids.push('');
      this.allCategories = names.concat(this.allCategories.slice(fixed));
      if (this.lazy) {
        this.allCategoryIds = ids.concat(this.allCategoryIds.slice(fixed));
        this.lazySignature = String(this.lazySignature || '').replace(/:r$/, '') + (items.length ? ':r' : '');
      }
      this.filterCategories(true);
      if (this.isRecentCategory()) this.applyCategory();
      return;
    }
    if (this.isRecentCategory()) this.applyCategory(); else this.renderGuide();
  };

  LiveTVView.prototype.fixedCount = function () {
    var n = 0;
    for (var i = 0; i < this.allCategories.length && FIXED[this.allCategories[i]] && !(this.lazy && this.allCategoryIds[i]); i++) n++;
    return n;
  };

  /* Monta a coluna filtrada a partir de allCategories (já sem as ocultas).
   * Todas/Favoritos sempre no topo. Com applyNow, mantém a categoria aberta
   * se ela continua na lista; senão abre a primeira encontrada. */
  LiveTVView.prototype.filterCategories = function (applyNow) {
    var q = lower(this.categoryQuery), fixed = this.fixedCount(), lazy = this.lazy;
    var openName = this.categories[this.selectedCategoryIndex], openId = this.categoryIds[this.selectedCategoryIndex];
    var row = this.selectedCategoryIndex - this.categoryOffset;
    var names = [], ids = [], found = -1;
    for (var i = 0; i < this.allCategories.length; i++) {
      var name = this.allCategories[i], id = lazy ? this.allCategoryIds[i] : undefined;
      if (i >= fixed && q && lower(name).indexOf(q) < 0) continue;
      if (lazy ? id === openId && name === openName : name === openName) found = names.length;
      names.push(name); if (lazy) ids.push(id);
    }
    this.categories = names; this.categoryIds = lazy ? ids : [];
    if (!applyNow) { this.renderGuide(); return; }
    if (found >= 0) {
      this.selectedCategoryIndex = found;
      this.categoryOffset = Math.max(0, Math.min(found - Math.max(0, row), Math.max(0, names.length - ROWS)));
      if (found < this.categoryOffset || found >= this.categoryOffset + ROWS) this.categoryOffset = Math.max(0, found - (ROWS - 1));
      this.renderGuide();
      return;
    }
    this.selectedCategoryIndex = names.length > fixed ? fixed : 0;
    this.categoryOffset = 0;
    this.stopPreview();
    this.applyCategory();
    if (this.lazy) this.requestCurrentCategory();
  };

  /* Um laço sobre categoryChannels: nome do canal ou programa atual do EPG.
   * Mantém o canal selecionado se ele continua visível. */
  LiveTVView.prototype.filterChannels = function (keepSelection) {
    var q = lower(this.channelQuery), source = this.categoryChannels;
    var current = keepSelection ? this.visibleChannels[this.selectedIndex] : null;
    if (!q) this.visibleChannels = EP.ChannelGroups.group(source.slice());
    else {
      var out = [];
      for (var i = 0; i < source.length; i++) {
        var ch = source[i];
        if (lower(EP.displayTitle(ch.title)).indexOf(q) >= 0) { out.push(ch); continue; }
        var now = this.epg && this.epg.guideFor(ch).now;
        if (now && lower(now.title).indexOf(q) >= 0) out.push(ch);
      }
      this.visibleChannels = EP.ChannelGroups.group(out);
    }
    var index = 0;
    if (current) for (var j = 0; j < this.visibleChannels.length; j++) if (EP.ChannelGroups.matches(this.visibleChannels[j], current.id)) { index = j; break; }
    this.selectedIndex = index;
    this.channelOffset = index >= ROWS ? index - (ROWS - 1) : 0;
  };

  LiveTVView.prototype.renderSearchFields = function () {
    var fields = [['categories', this.categorySearch, this.categoryQuery], ['channels', this.channelSearch, this.channelQuery]];
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i][1], value = fields[i][2], focused = this.hasFocus && this.searchFocus === fields[i][0];
      f.text.textContent = value || f.placeholder;
      f.text.style.color = value ? '#EEF2F8' : '#7C8797';
      f.icon.style.color = focused || value ? '#EEF2F8' : '#7C8797';
      f.box.style.background = focused ? 'rgba(238,242,248,0.10)' : '#080B11';
      f.box.style.borderColor = focused ? 'rgba(238,242,248,0.55)' : 'rgba(238,242,248,0.10)';
    }
  };

  LiveTVView.prototype.updateFocus = function () {
    var inSearch = !!this.searchFocus;
    this.renderSearchFields();
    S.show(this.categoryFocus, !inSearch && this.focusColumn === 'categories' && this.hasFocus);
    S.show(this.channelFocus, !inSearch && this.focusColumn === 'channels' && this.visibleChannels.length > 0);
    this.channelFocus.style.boxShadow = this.hasFocus ? 'inset 0 0 0 2px rgba(238,242,248,0.55)' : 'none';
    var catRow = this.selectedCategoryIndex - this.categoryOffset;
    S.move(this.categoryFocus, CAT_X, ROW_Y + Math.max(0, Math.min(ROWS - 1, catRow)) * STRIDE);
    S.show(this.categoryMarker, !inSearch && catRow >= 0 && catRow < ROWS);
    S.move(this.categoryMarker, CAT_X, ROW_Y + Math.max(0, Math.min(ROWS - 1, catRow)) * STRIDE + 13);
    S.move(this.channelFocus, CH_X, ROW_Y + Math.max(0, Math.min(ROWS - 1, this.selectedIndex - this.channelOffset)) * CH_STRIDE);
    for (var i = 0; i < ROWS; i++) {
      var catSelected = !inSearch && this.categoryOffset + i === this.selectedCategoryIndex && this.focusColumn === 'categories' && this.hasFocus;
      if (catSelected) this.catLabels[i].style.color = '#ffffff';
    }
  };

  LiveTVView.prototype.updateSelection = function () {
    this.updateFocus();
    if (!this.visibleChannels.length) return;
    var self = this, selected = this.visibleChannels[this.selectedIndex];
    this.previewTitle.textContent = EP.displayTitle(selected.group_title || selected.title);
    var number = selected.num || (this.selectedIndex + 1), src = selected.sources && selected.sources.length > 1 ? selected.sources : null;
    this.previewMeta.textContent = String(number) + (src ? ' · ' + src.length + ' fontes' : '');
    this.previewMeta.style.left = (PV_X + Math.min(440, this.previewTitle.offsetWidth || 400) + 14) + 'px';
    if (!this.previewing) this.renderKeyHint();
    var guide = this.epg.guideFor(selected);
    if (guide.now) {
      this.epgNow.textContent = '';
      this.epgProgress.style.width = Math.round((PV_W - 180) * G.progress(guide.now)) + 'px';
      this.epgStart.textContent = clockOf(guide.now.startSec);
      this.epgEnd.textContent = clockOf(guide.now.stopSec);
      this.epgNext.textContent = guide.next ? G.programmeLabel(guide.next) : '';
      this.renderGuideList(this.epg.programmes(selected));
    } else {
      this.epgNow.textContent = this.epg.source && this.epg.source.kind === 'xtream' ? 'Carregando guia…' : 'Programação indisponível para este canal.';
      this.epgProgress.style.width = '0';
      this.epgStart.textContent = ''; this.epgEnd.textContent = '';
      this.epgNext.textContent = '';
      this.renderGuideList([]);
      clearTimeout(this.epgTimer);
      this.epgTimer = setTimeout(function () {
        self.epg.request(selected, function (item) {
          var current = self.visibleChannels[self.selectedIndex];
          if (!current || current.id !== item.id) return;
          if (!self.epg.guideFor(item).now) self.epgNow.textContent = 'Programação indisponível para este canal.';
          else self.updateSelection();
        });
      }, 700);
    }
  };

  /* Guia do canal (canvas): a linha de agora em destaque com "AGORA", depois as próximas. */
  LiveTVView.prototype.renderGuideList = function (list) {
    for (var i = 0; i < this.guideRows.length; i++) {
      var p = list && list[i], row = this.guideRows[i];
      S.show(row.box, !!p);
      if (!p) continue;
      row.time.textContent = clockOf(p.startSec);
      row.title.textContent = p.title || '';
    }
  };

  /* Total da categoria: Todas, Favoritos e cada categoria (vazio na lista sob demanda). */
  LiveTVView.prototype.categoryCount = function (ci) {
    var name = this.categories[ci];
    if (name === 'Todas') return this.lazy ? '' : EP.formatNumber(this.allChannels.length);
    if (name === 'Favoritos') return String(this.favoriteCount());
    if (name === RECENT && FIXED[name] && ci < this.fixedCount()) return String(this.recentChannels.length);
    if (this.lazy) return '';
    if (!this.countCache || this.countCache.source !== this.allChannels) {
      var map = {};
      for (var i = 0; i < this.allChannels.length; i++) { var c = this.allChannels[i].category || ''; map[c] = (map[c] || 0) + 1; }
      this.countCache = { source: this.allChannels, map: map };
    }
    var n = this.countCache.map[name];
    return n ? EP.formatNumber(n) : '';
  };

  LiveTVView.prototype.updateClock = function () { this.clock.textContent = EP.clockText ? EP.clockText().time : ''; };

  LiveTVView.prototype.playSelected = function () {
    if (!this.visibleChannels.length) return;
    var selected = this.visibleChannels[this.selectedIndex];
    if (P.isBlockedItem(selected.category, selected.id)) { this.showHintMessage('Conteúdo protegido. Valide o PIN em Ajustes para continuar.'); return; }
    this.previewing = true;
    this.previewId = selected.id;
    this.previewUrl = EP.LiveFormat.apply(selected.stream_url);
    this.preview.src = this.previewUrl;
    var attempt = this.preview.play();
    if (attempt && attempt.catch) attempt.catch(function () {});
    this.renderKeyHint();
  };

  /* Botões de tecla embaixo da prévia. Sem prévia: [→] Prévia; com prévia, a
   * → de novo também abre as opções (controles do MSX nem sempre mandam AZUL). */
  LiveTVView.prototype.renderKeyHint = function () {
    var el = this.keyHint;
    if (!el) return;
    var row = this.visibleChannels[this.selectedIndex];
    if (!row) { el.innerHTML = ''; return; }
    this.previewHint.textContent = '';
    S.show(el, true);
    var fav = this.isRowFavorite(row), archive = row.archive_days > 0;
    var previewing = this.previewing && this.isRowPreviewing(row);
    function chip(key, text, cls) {
      var item = document.createElement('span'); item.className = 'kh-item';
      var k = document.createElement('span'); k.className = 'key-chip' + (cls ? ' ' + cls : ''); k.textContent = key;
      item.appendChild(k);
      return { item: item, text: function (t) { var s = document.createElement('span'); s.textContent = EP.tr(t); item.appendChild(s); return item; } };
    }
    el.innerHTML = '';
    if (!previewing) el.appendChild(chip('→', '').text('Prévia'));
    el.appendChild(chip('OK', '').text('Tela cheia'));
    var f = chip(EP.OPTIONS_LABEL, 'blue');
    var heart = EP.icon('heart', 20); heart.className += ' kh-heart' + (fav ? ' fav-on' : '');
    f.item.appendChild(heart);
    var label = this.favConfirm || (this.isRecentCategory() ? 'Opções' : archive ? (fav ? 'Favorito · rever' : 'Favoritar e rever') : fav ? 'Tirar dos favoritos' : 'Favoritar este canal');
    el.appendChild(f.text(label));
    if (previewing && !this.favConfirm) { var alt = document.createElement('span'); alt.className = 'kh-alt'; alt.textContent = EP.tr('ou → de novo'); el.appendChild(alt); }
  };

  /* Aviso no lugar dos botões (PIN, prévia que não abriu). */
  LiveTVView.prototype.showHintMessage = function (text) {
    if (this.keyHint) S.show(this.keyHint, false);
    this.previewHint.textContent = text;
  };

  /* Confirma por 2 s ("Adicionado aos favoritos" / "Removido dos favoritos"). */
  LiveTVView.prototype.confirmFavorite = function (added) {
    var self = this;
    this.favConfirm = added ? 'Adicionado aos favoritos' : 'Removido dos favoritos';
    clearTimeout(this.favConfirmTimer);
    this.favConfirmTimer = setTimeout(function () { self.favConfirm = ''; self.renderKeyHint(); }, 2000);
    this.renderKeyHint();
  };

  LiveTVView.prototype.openSelected = function () {
    if (!this.visibleChannels.length) return;
    var selected = this.visibleChannels[this.selectedIndex];
    if (P.isBlockedItem(selected.category, selected.id)) { this.showHintMessage('Conteúdo protegido. Valide o PIN em Ajustes para continuar.'); return; }
    var request = { item: selected, channels: this.visibleChannels, index: this.selectedIndex }, self = this;
    // A prévia já está neste canal: o player assume o mesmo vídeo.
    if (this.previewing && this.previewId === selected.id && this.preview.getAttribute('src')) {
      request.adopt = true;
      this.events.emit('playRequested', request);
      return;
    }
    var hadPreview = !!this.preview.getAttribute('src');
    this.stopPreview();
    // Com a prévia tocando, o servidor ainda conta aquela conexão por um
    // instante; em listas com 1 conexão o tela cheia ficava em "Carregando".
    // Espera a TV soltar a prévia antes de abrir o mesmo canal.
    // Com 2 ou mais conexões livres na lista, a prévia e a tela cheia cabem
    // juntas: abre na hora, sem esperar a TV soltar a prévia.
    var roomy = EP.CatalogService && EP.CatalogService.freeConnections >= 2;
    if (!hadPreview || roomy) { this.events.emit('playRequested', request); return; }
    if (this.openPending) return;
    this.openPending = true;
    setTimeout(function () { self.openPending = false; self.events.emit('playRequested', request); }, PREVIEW_RELEASE_MS);
  };

  /* Volta do player (Android 2.17.29 / Roku 1.1.1): seleciona o canal que
   * estava tocando (inclusive depois de canal +/-) e retoma a prévia nele. */
  LiveTVView.prototype.returnToChannel = function (id) {
    if (!id) return false;
    if (LS && LS.load) this.localState = LS.load(); // o player pode ter favoritado
    for (var i = 0; i < this.visibleChannels.length; i++) {
      if (!EP.ChannelGroups.matches(this.visibleChannels[i], id)) continue;
      this.selectedIndex = i;
      if (i < this.channelOffset || i >= this.channelOffset + ROWS) this.channelOffset = Math.max(0, i - Math.floor(ROWS / 2));
      this.searchFocus = '';
      this.focusColumn = 'channels';
      this.renderGuide();
      this.playSelected();
      return true;
    }
    return false;
  };

  LiveTVView.prototype.toggleFavorite = function () {
    if (!this.visibleChannels.length) return;
    var selected = this.visibleChannels[this.selectedIndex];
    // Linha agrupada: favorita se alguma fonte for; desmarcar tira todas.
    if (selected.sources && this.isRowFavorite(selected)) {
      for (var s = 0; s < selected.sources.length; s++) if (this.isFavorite(selected.sources[s].id)) LS.toggle('favorites', selected.sources[s]);
      this.localState = LS.load();
      this.renderGuide();
      this.confirmFavorite(false);
      return;
    }
    // Salva todas as qualidades: nos Favoritos o canal continua agrupado e o
    // player mostra a troca de qualidade (antes só a primeira, FHD, era salva).
    if (selected.sources) {
      for (var a = 0; a < selected.sources.length; a++) {
        var source = selected.sources[a];
        if (!this.isFavorite(source.id)) LS.toggle('favorites', source);
        if (this.lazy && !EP.find(this.favoriteChannels, function (c) { return c.id === source.id; })) this.favoriteChannels.push(source);
      }
      this.localState = LS.load();
      this.renderGuide();
      this.confirmFavorite(true);
      return;
    }
    var added = LS.toggle('favorites', selected);
    this.localState = LS.load();
    if (this.lazy && added && !EP.find(this.favoriteChannels, function (c) { return c.id === selected.id; })) this.favoriteChannels.push(selected);
    this.renderGuide();
    this.confirmFavorite(added);
  };

  LiveTVView.prototype.isRowPreviewing = function (row) {
    if (row.id === this.previewId) return true;
    for (var i = 0; row.sources && i < row.sources.length; i++) if (row.sources[i].id === this.previewId) return true;
    return false;
  };

  /* Índice dos favoritos, refeito só quando a lista salva muda (LS.load()
   * devolve outra lista). Antes cada consulta percorria até 300 favoritos. */
  LiveTVView.prototype.isFavorite = function (id) {
    var favorites = this.localState.favorites || [];
    if (this.favoriteIndexSource !== favorites) {
      var index = {};
      for (var i = 0; i < favorites.length; i++) if (favorites[i]) index['#' + favorites[i].id] = true;
      this.favoriteIndex = index;
      this.favoriteIndexSource = favorites;
    }
    return this.favoriteIndex['#' + id] === true;
  };

  LiveTVView.prototype.isRowFavorite = function (row) {
    if (!row.sources) return this.isFavorite(row.id);
    for (var i = 0; i < row.sources.length; i++) if (this.isFavorite(row.sources[i].id)) return true;
    return false;
  };

  /* Descarrega o decodificador: na LG só há um pipeline de vídeo confiável. */
  LiveTVView.prototype.stopPreview = function () {
    var was = this.previewing;
    this.previewing = false; this.previewId = '';
    try { this.preview.pause(); } catch (_) {}
    if (this.preview.getAttribute('src')) { this.preview.removeAttribute('src'); try { this.preview.load(); } catch (_) {} }
    S.show(this.previewIcon, true); S.show(this.liveBadge, false);
    if (was) this.updateSelection();
  };

  EP.LiveTVView = LiveTVView;
}(window.EP));
