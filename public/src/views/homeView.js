/* Início — redesign autoral, nas medidas do canvas InicioTV (1324×745 × 1,45):
 *   1. arte em tela cheia (1920×800) com degradê; menu no topo com ícones
 *      (Início sublinhado), Ajustes com texto e relógio à direita;
 *   2. destaque: rótulo, título, metadados, sinopse, Assistir / Minha Lista;
 *   3. Continuar assistindo (cartões largos com barra e "N min restantes")
 *      logo abaixo do destaque e, depois, Novidades para você.
 * Parar sobre um pôster de Novidades leva o título ao destaque.
 */
(function (EP) {
  'use strict';
  var S = EP.Stage, LS = EP.LocalState, R = function () { return EP.PlaylistRules; };
  // key = seção do AppShell (0 = Início, que é esta tela).
  var TILES = [
    { key: 0, title: 'Início', icon: 'home', w: 140 }, { key: 1, title: 'TV ao Vivo', icon: 'tv', w: 190 },
    { key: 2, title: 'Filmes', icon: 'film', w: 148 }, { key: 3, title: 'Séries', icon: 'series', w: 144 },
    { key: 5, title: 'Minha Lista', icon: 'bookmark', w: 198 }, { key: 6, title: 'Ajustes', icon: 'settings', w: 156 }
  ];
  var NAV_X = 253, NAV_Y = 41, NAV_GAP = 9, SETTINGS_X = 1600;
  // Novidades: pôsteres verticais; Continuar assistindo: cartões largos do canvas (250×140 × 1,45).
  var POSTER_W = 196, POSTER_H = 294, POSTER_GAP = 23, RAIL_VISIBLE = 8, RAIL_LIMIT = 30;
  var CARD_W = 362, CARD_H = 203, CARD_GAP = 23, CARD_VISIBLE = 5;
  var TOP_Y = 544, HERO_FOCUS_MS = 300;
  var GLOWS = ['rgba(126, 48, 205, 0.62)', 'rgba(20, 110, 255, 0.55)', 'rgba(0, 170, 200, 0.45)'];

  function HomeView(parent) {
    var root = this.root = S.group(parent, { className: 'layer' });
    var self = this;
    this.events = new EP.Emitter();
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    var scroller = this.scroller = S.group(root, { className: 'layer scroller' });

    // Arte em tela cheia com o degradê do canvas.
    var hero = this.hero = S.group(scroller, { className: 'layer' });
    hero.style.height = '809px'; hero.style.overflow = 'hidden';
    this.glow = S.el(hero, { x: 0, y: 0, w: 1920, h: 1, visible: false });
    this.art = S.el(hero, { x: 0, y: 0, w: 1920, h: 799, className: 'fade', css: 'background-size:cover;background-position:60% 30%;opacity:0' });
    S.el(hero, { x: 0, y: 0, w: 1920, h: 809, css: 'background:linear-gradient(90deg,rgba(8,11,17,0.9) 0%,rgba(8,11,17,0.55) 40%,rgba(8,11,17,0.05) 75%),linear-gradient(rgba(8,11,17,0) 55%,#080B11)' });
    S.poster(hero, { x: 70, y: 56, w: 160, h: 25, uri: 'images/elvanoq-wordmark-white.png?v=ep-20261202', mode: 'fit' }).style.backgroundPosition = 'left center';

    var copy = this.copy = S.group(hero, { className: 'layer slide-content' });
    this.eyebrow = S.label(copy, { x: 70, y: 189, w: 900, h: 26, text: 'Destaque ELVANOQ', size: 20, color: '0xB8C1CEFF' });
    this.heroTitle = S.label(copy, { x: 70, y: 227, w: 1100, h: 60, text: 'Sua TV, do seu jeito', size: 52, lineHeight: 59, weight: 700, css: 'letter-spacing:-0.025em' });
    this.heroMeta = S.label(copy, { x: 70, y: 299, w: 1100, h: 26, size: 20, color: '0xB8C1CEFF' });
    this.heroDescription = S.label(copy, { x: 70, y: 339, w: 638, h: 64, size: 22, lineHeight: 32, lines: 2, color: '0xB8C1CEFF', text: 'Sincronizando a sua lista autorizada…' });
    this.watchButton = S.button(copy, { x: 70, y: 429, h: 67, variant: 'primary hero-btn', label: 'Assistir' });
    this.listButton = S.button(copy, { x: 290, y: 429, h: 67, variant: 'hero-btn', label: 'Minha Lista' });
    this.dots = S.group(hero, { x: 1766, y: 592, visible: false });

    // Menu do topo: ícone + texto; Início sublinhado; Ajustes à direita, antes do relógio.
    this.tiles = [];
    var navX = NAV_X;
    for (var i = 0; i < TILES.length; i++) {
      var last = i === TILES.length - 1;
      var tile = S.el(hero, { x: last ? SETTINGS_X : navX, y: NAV_Y, w: TILES[i].w, h: 55, className: 'nav-pill' + (TILES[i].key === 0 ? ' active' : '') });
      tile.appendChild(EP.icon(TILES[i].icon));
      var label = document.createElement('span'); label.className = 'nav-label'; label.textContent = TILES[i].title; tile.appendChild(label);
      navX += TILES[i].w + NAV_GAP;
      (function (index) {
        tile.addEventListener('click', function () { self.area = 'tiles'; self.tileIndex = index; self.updateFocus(); self.handleKey('OK'); });
      }(i));
      this.tiles.push(tile);
    }

    // Fileiras: rails[0] Novidades (pôsteres), rails[1] Continuar assistindo (cartões).
    // Continuar assistindo vem primeiro na tela, logo abaixo do destaque.
    this.rails = [];
    for (var row = 0; row < 2; row++) {
      var group = S.group(scroller, { x: 0, y: 0 });
      var title = S.label(group, { x: 70, y: 0, w: 900, h: 32, text: row ? 'Continuar assistindo' : 'Novidades para você', size: 25, weight: 600 });
      var hint = S.label(group, { x: 1056, y: 0, w: 0, h: 0, visible: false });
      var h = row ? CARD_H + 100 : POSTER_H;
      var viewport = S.el(group, { x: 50, y: 32, w: 1870, h: h + 40, css: 'overflow:hidden' });
      var strip = S.el(viewport, { x: 20, y: 20, w: 12000, h: h, className: 'scroller' });
      this.rails.push({ group: group, title: title, hint: hint, strip: strip, items: [], posters: [], index: 0, offset: 0 });
    }
    this.railRow = 0;
    this.emptyState = S.label(scroller, { x: 70, y: TOP_Y, w: 1500, h: 52, size: 22, color: '0x8C97A8FF', visible: false });

    // Relógio à direita do menu (rola com o destaque, como o menu).
    this.clock = S.label(hero, { x: 1770, y: NAV_Y, w: 80, h: 55, size: 22, weight: 600, align: 'right', valign: 'center', color: '0xEEF2F8FF' });
    this.clockDate = null;
    this.updateClock();
    this.clockTimer = setInterval(function () { self.updateClock(); }, 15000);

    this.area = 'tiles'; this.tileIndex = 0; this.heroAction = 0;
    this.pinned = null; this.heroFocusTimer = null;
    this.slides = []; this.slideIndex = 0; this.isActive = true; this.hasFocus = true;
    this.heroTimer = new EP.Timer(8, true, function () { self.nextSlide(1); });
    this.watchButton.addEventListener('click', function () { self.area = 'hero'; self.heroAction = 0; self.handleKey('OK'); });
    this.listButton.addEventListener('click', function () { self.area = 'hero'; self.heroAction = 1; self.handleKey('OK'); });
    this.renderGlow(0);
    this.layoutRails();
    this.updateFocus();
  }

  /* Ordem na tela: Continuar assistindo (se houver) e Novidades para você. */
  HomeView.prototype.order = function () {
    return this.rails[1].items.length ? [1, 0] : [0];
  };

  HomeView.prototype.railTop = function (row) {
    var order = this.order(), y = TOP_Y;
    for (var i = 0; i < order.length; i++) {
      if (order[i] === row) return y;
      y += 32 + (order[i] ? CARD_H + 100 : POSTER_H) + 20 + 49;
    }
    return y;
  };

  HomeView.prototype.layoutRails = function () {
    for (var row = 0; row < 2; row++) this.rails[row].group.style.top = this.railTop(row) + 'px';
  };

  HomeView.prototype.show = function (visible) { S.show(this.root, visible); };
  HomeView.prototype.setContentFocus = function (focused) { this.hasFocus = focused; this.updateFocus(); };

  HomeView.prototype.updateClock = function () {
    var c = EP.clockText();
    this.clock.textContent = c.time;
  };

  /* Novidades prontas em segundo plano: troca só a fileira, sem mexer no destaque. */
  HomeView.prototype.setRecentTitles = function (items) {
    if (!items || !items.length || !this.byId) return;
    this.recentItems = items;
    this.recentOrdered = true;
    this.buildRail(this.vodItems || [], this.byId);
  };

  HomeView.prototype.renderGlow = function (index) {
    var color = GLOWS[index % GLOWS.length];
    // Redesign autoral: sem brilho colorido atrás do destaque.
    this.glow.style.background = 'none';
    void color;
  };

  /* ---------- dados ---------- */
  HomeView.prototype.setCatalog = function (payload) {
    var items = (payload && payload.items) || [];
    this.metadataLoader = payload && payload.metadataLoader;
    this.catalogItems = items;
    this.recentItems = (payload && payload.recent && payload.recent.length) ? payload.recent : null;
    this.recentOrdered = !!(payload && payload.recentOrdered);
    if (!items.length) {
      this.heroTimer.stop();
      this.slides = [];
      this.railRow = 0;
      this.rails[0].items = []; this.rails[1].items = [];
      this.renderRail(0); this.renderRail(1);
      S.show(this.emptyState, true);
      this.emptyState.textContent = 'Sua lista será exibida aqui assim que a sincronização for concluída.';
      return;
    }
    S.show(this.emptyState, false);
    var vod = [], byId = {};
    for (var i = 0; i < items.length; i++) {
      byId[items[i].id] = items[i];
      if (items[i].type === 'movies' || items[i].type === 'series') vod.push(items[i]);
    }
    this.byId = byId;
    this.vodItems = vod;
    this.pinned = null;
    this.buildSlides(vod.length ? vod : items);
    this.buildRail(vod, byId);
    if (this.isActive && this.slides.length > 1) this.heroTimer.start();
  };

  function addedValue(item) { return item.added_at ? String(item.added_at) : ''; }

  HomeView.prototype.buildSlides = function (pool) {
    var slides = [];
    function push(label, item) {
      if (!item || slides.length >= 3) return;
      for (var i = 0; i < slides.length; i++) if (slides[i].item.id === item.id) return;
      slides.push({ label: label, item: item });
    }
    var featured = null, recent = null, top = null, recentValue = '', topValue = 0;
    for (var i = 0; i < pool.length; i++) {
      var it = pool[i], v = EP.lower(it.featured);
      if (!featured && (v === 'true' || v === '1' || v === 'yes')) featured = it;
      if (addedValue(it) > recentValue) { recent = it; recentValue = addedValue(it); }
      var r = parseFloat(it.rating) || 0;
      if (r > topValue) { top = it; topValue = r; }
    }
    // Destaque da semana: o mais bem avaliado entre os 40 mais recentes (Android: weeklyFeaturedMovie).
    if (!featured) {
      var recentList = pool.slice().sort(function (a, b) { return addedValue(b) > addedValue(a) ? 1 : addedValue(b) < addedValue(a) ? -1 : 0; }).slice(0, 40);
      var best = -1;
      for (i = 0; i < recentList.length; i++) { var rr = parseFloat(recentList[i].rating) || 0; if (rr > best && recentList[i] !== recent) { best = rr; featured = recentList[i]; } }
    }
    push('Destaque da semana', featured);
    push('Recém-adicionado', recent);
    push('Mais bem avaliado', top);
    var state = LS.load();
    var last = state.continue_watching[state.continue_watching.length - 1];
    if (last && this.byId[last.id]) push('Continue assistindo', this.byId[last.id]);
    push('Destaque ELVANOQ', pool[0]);
    this.slides = slides;
    this.slideIndex = Math.min(this.slideIndex, Math.max(0, slides.length - 1));
    this.renderDots();
    this.renderSlide(false);
  };

  HomeView.prototype.renderDots = function () {
    this.dots.innerHTML = '';
    return; // canvas: sem paginação no destaque
    // eslint-disable-next-line no-unreachable
    if (this.slides.length < 2 || this.pinned) return;
    for (var i = 0; i < this.slides.length; i++) {
      S.el(this.dots, { x: i * 24, y: 0, w: 14, h: 14, css: 'border-radius:3px;background:' + (i === this.slideIndex ? 'var(--accent)' : 'rgba(136,148,168,0.45)') });
    }
  };

  HomeView.prototype.renderSlide = function (animate) {
    var slide = this.pinned || this.slides[this.slideIndex];
    if (!slide) return;
    var self = this, item = slide.item;
    this.heroItem = item;
    this.renderGlow(this.slideIndex);
    if (animate) {
      S.toggle(this.copy, 'entering', true);
      setTimeout(function () { S.toggle(self.copy, 'entering', false); }, 40);
    }
    this.eyebrow.textContent = slide.label;
    this.heroTitle.textContent = EP.displayTitle(item.title);
    this.renderHeroMeta(item, null);
    this.heroDescription.textContent = item.plot || 'Disponível na sua lista autorizada. Assista agora ou salve na Minha Lista para depois.';
    S.setButton(this.watchButton, 'play', item.type === 'series' ? 'Ver episódios' : 'Assistir');
    this.placeListButton();
    this.updateListButton();
    this.setArt(item.backdrop || '', item.logo || '');
    this.renderDots();
    // Sinopse, gêneros e arte larga vêm do Xtream sob demanda (só para o destaque).
    if (this.metadataLoader && !item._heroLoaded) {
      item._heroLoaded = true;
      this.metadataLoader(item, function (meta) {
        if (!meta || !meta.found) return;
        if (meta.item.overview && !item.plot) item.plot = meta.item.overview;
        if (meta.item.backdrop) item.backdrop = meta.item.backdrop;
        // Só o que o destaque mostra: as temporadas da série (episódios) não
        // ficam presas ao item da lista — o pedido compartilhado guarda a
        // resposta inteira para os Detalhes, com limite.
        item._meta = { release_date: meta.item.release_date, vote_average: meta.item.vote_average, genres: meta.item.genres };
        if (self.heroItem === item) {
          self.heroDescription.textContent = item.plot || self.heroDescription.textContent;
          self.renderHeroMeta(item, meta.item);
          self.setArt(item.backdrop || '', item.logo || '');
        }
      });
    } else if (item._meta) this.renderHeroMeta(item, item._meta);
  };

  HomeView.prototype.renderHeroMeta = function (item, meta) {
    // Canvas: "2008 · Animação · Nota 7,5".
    var parts = [];
    var year = (meta && meta.release_date) ? String(meta.release_date).slice(0, 4) : item.year;
    if (year) parts.push(year);
    if (item.category) parts.push(item.category);
    var rating = parseFloat((meta && meta.vote_average) || item.rating);
    if (rating > 0) parts.push('Nota ' + (Math.round(rating * 10) / 10));
    if (meta && meta.genres && meta.genres.length) parts.push(meta.genres.slice(0, 2).join(', '));
    this.heroMeta.textContent = parts.join(' · ');
  };

  /* Arte larga: ocupa todo o destaque; pôster vertical fica à direita. */
  HomeView.prototype.setArt = function (backdrop, poster) {
    var self = this, art = this.art, token = this.artToken = (this.artToken || 0) + 1;
    var wide = EP.imageCandidates([backdrop && backdrop !== poster ? EP.sizedImage(backdrop, 'backdrop') : '']);
    var tall = EP.imageCandidates([poster ? EP.sizedImage(poster, 'heroPoster') : '']);
    function paint(url) { art.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")'; }
    EP.firstLoadable(wide, function (url) {
      if (token !== self.artToken) return;
      if (url) {
        S.move(art, 0, 0, 1920);
        paint(url);
        art.style.opacity = '1';
        return;
      }
      EP.firstLoadable(tall, function (posterUrl) {
        if (token !== self.artToken) return;
        if (!posterUrl) { art.style.opacity = '0'; return; }
        S.move(art, 1040, 0, 880);
        paint(posterUrl);
        art.style.opacity = '0.55';
      });
    });
  };

  /* Minha Lista a 14 px do Assistir (largura do botão segue o texto). */
  HomeView.prototype.placeListButton = function () {
    var w = this.watchButton.offsetWidth || (item_label_width(this.watchButton) + 92);
    this.listButton.style.left = (70 + w + 14) + 'px';
  };
  function item_label_width(btn) { var t = (btn.textContent || '').length; return Math.round(t * 12.5); }

  HomeView.prototype.nextSlide = function (delta) {
    if (!this.isActive || this.slides.length < 2 || this.pinned) return;
    if (this.hasFocus && this.area === 'hero') return; // pausa com foco nos botões
    this.slideIndex = (this.slideIndex + delta + this.slides.length) % this.slides.length;
    this.renderSlide(true);
  };

  HomeView.prototype.buildRail = function (vod, byId) {
    var state = LS.load(), items = [], seen = {}, i;
    function add(item, progress) { if (item && item.type !== 'live' && !seen[item.id] && items.length < RAIL_LIMIT) { seen[item.id] = true; items.push({ item: item, progress: progress || 0 }); } }
    var savedItems = state.continue_watching.slice().sort(function (a, b) { return (a.updated_at || 0) > (b.updated_at || 0) ? 1 : (a.updated_at || 0) < (b.updated_at || 0) ? -1 : 0; });
    for (i = savedItems.length - 1; i >= 0; i--) {
      var saved = savedItems[i];
      var item = byId[saved.id] || byId[String(saved.id).split(':episode:')[0]];
      if (item) { add(item, saved.duration_seconds ? saved.progress_seconds / saved.duration_seconds : 0); if (items.length && items[items.length - 1].item === item && !items[items.length - 1].saved) items[items.length - 1].saved = saved; }
    }
    this.rails[1].items = items;
    items = []; seen = {};
    var recentPool = vod;
    if (this.recentItems) { recentPool = []; for (i = 0; i < this.recentItems.length; i++) if (this.recentItems[i].type !== 'live') recentPool.push(this.recentItems[i]); }
    // Lista já na ordem final (regra do Android): não reordena.
    var sorted = this.recentOrdered ? recentPool : recentPool.slice().sort(function (a, b) { return addedValue(b) > addedValue(a) ? 1 : addedValue(b) < addedValue(a) ? -1 : 0; });
    var titles = {};
    for (i = 0; i < sorted.length && items.length < RAIL_LIMIT; i++) {
      var key = EP.lower(EP.displayTitle(sorted[i].title)) + '|' + (sorted[i].year || '');
      if (titles[key]) continue;
      titles[key] = true; add(sorted[i]);
    }
    this.rails[0].items = items;
    for (i = 0; i < 2; i++) {
      var rail = this.rails[i];
      rail.index = Math.min(rail.index, Math.max(0, rail.items.length - 1));
      rail.offset = Math.min(rail.offset, Math.max(0, rail.items.length - RAIL_VISIBLE));
      this.renderRail(i);
    }
    if (!this.rails[1].items.length && this.railRow === 1) this.railRow = 0;
    this.layoutRails();
    this.updateFocus();
  };

  HomeView.prototype.renderRail = function (row) {
    var self = this, rail = this.rails[row];
    S.show(rail.group, row === 0 || rail.items.length > 0);
    rail.strip.innerHTML = '';
    rail.posters = [];
    for (var i = 0; i < rail.items.length; i++) {
      var entry = rail.items[i], item = entry.item, p;
      if (row === 1) {
        // Cartão largo do canvas: arte, barra, título e "N min restantes".
        var card = S.el(rail.strip, { x: i * (CARD_W + CARD_GAP), y: 0, w: CARD_W, h: CARD_H + 100, className: 'cw-card' });
        p = S.el(card, { x: 0, y: 0, w: CARD_W, h: CARD_H, className: 'poster cw-art' + (item.logo || item.backdrop ? ' has-art' : '') });
        var art = item.backdrop || item.logo;
        if (art) S.setPoster(p, art);
        p.style.backgroundSize = 'cover'; p.style.backgroundPosition = 'center 30%';
        var fb = document.createElement('div'); fb.className = 'tile-fallback'; fb.textContent = EP.displayTitle(item.title); p.appendChild(fb);
        var bar = S.el(card, { x: 0, y: CARD_H + 12, w: CARD_W, h: 4, css: 'border-radius:2px;background:rgba(238,242,248,0.12)' });
        S.el(bar, { x: 0, y: 0, w: Math.max(4, Math.round(CARD_W * Math.min(1, entry.progress || 0))), h: 4, css: 'border-radius:2px;background:#EEF2F8' });
        S.label(card, { x: 0, y: CARD_H + 28, w: CARD_W, h: 26, size: 20, weight: 600, text: EP.displayTitle((entry.saved && entry.saved.title) || item.title) });
        var left = entry.saved && entry.saved.duration_seconds ? Math.max(1, Math.round((entry.saved.duration_seconds - (entry.saved.progress_seconds || 0)) / 60)) : 0;
        S.label(card, { x: 0, y: CARD_H + 57, w: CARD_W, h: 24, size: 19, color: '0x8C97A8FF', text: left ? left + ' min restantes' : '' });
      } else {
        p = S.el(rail.strip, { x: i * (POSTER_W + POSTER_GAP), y: 0, w: POSTER_W, h: POSTER_H, className: 'poster' + (item.logo ? ' has-art' : '') });
        if (item.logo) S.setPoster(p, item.logo);
        p.style.backgroundSize = 'cover';
        var fb2 = document.createElement('div'); fb2.className = 'tile-fallback'; fb2.textContent = EP.displayTitle(item.title); p.appendChild(fb2);
        var q = EP.qualityOf(item.title);
        if (q) { var b = document.createElement('div'); b.className = 'badge'; b.textContent = q; p.appendChild(b); }
      }
      (function (index, target) { target.addEventListener('click', function () { self.area = 'rail'; self.railRow = row; rail.index = index; self.updateFocus(); self.handleKey('OK'); }); }(i, p));
      rail.posters.push(p);
    }
    this.layoutRails();
    this.updateFocus();
  };

  HomeView.prototype.setActive = function (active) {
    this.isActive = active;
    if (!active) this.resumeToken = null;
    if (active) { this.updateClock(); if (this.catalogItems) this.buildRail(this.vodOnly(), this.byId || {}); }
    if (active && this.slides.length > 1 && !this.pinned) this.heroTimer.start(); else this.heroTimer.stop();
  };

  /* Parar sobre um pôster de Novidades leva o título ao destaque (300 ms
   * depois de parar: rolar rápido não busca metadados a cada tecla). */
  HomeView.prototype.scheduleHeroFocus = function (item) {
    var self = this;
    if (this.heroFocusTimer) clearTimeout(this.heroFocusTimer);
    this.heroFocusTimer = setTimeout(function () {
      self.heroFocusTimer = null;
      if (!item || !self.isActive || (self.heroItem && self.heroItem.id === item.id)) return;
      self.pinned = { label: item.type === 'series' ? 'Série' : 'Filme', item: item };
      self.heroTimer.stop();
      self.renderSlide(true);
    }, HERO_FOCUS_MS);
  };

  HomeView.prototype.vodOnly = function () {
    var out = [];
    for (var i = 0; i < (this.catalogItems || []).length; i++) if (this.catalogItems[i].type !== 'live') out.push(this.catalogItems[i]);
    return out;
  };

  /* ---------- foco ---------- */
  HomeView.prototype.updateFocus = function () {
    var f = this.hasFocus;
    S.focus(this.watchButton, f && this.area === 'hero' && this.heroAction === 0);
    S.focus(this.listButton, f && this.area === 'hero' && this.heroAction === 1);
    for (var i = 0; i < this.tiles.length; i++) S.focus(this.tiles[i], f && this.area === 'tiles' && i === this.tileIndex);
    for (var row = 0; row < 2; row++) {
      var rail = this.rails[row];
      var visible = row ? CARD_VISIBLE : RAIL_VISIBLE, step = row ? CARD_W + CARD_GAP : POSTER_W + POSTER_GAP;
      if (rail.index < rail.offset) rail.offset = rail.index;
      if (rail.index >= rail.offset + visible) rail.offset = rail.index - visible + 1;
      for (i = 0; i < rail.posters.length; i++) S.focus(rail.posters[i], f && this.area === 'rail' && this.railRow === row && i === rail.index);
      rail.strip.style.transform = 'translateX(-' + (rail.offset * step) + 'px)';
    }
    // A primeira fileira cabe sem rolar (como no canvas); as seguintes sobem até o lugar dela.
    var scroll = this.area === 'rail' ? this.railTop(this.railRow) - TOP_Y : 0;
    this.scroller.style.transform = scroll > 0 ? 'translateY(-' + scroll + 'px)' : 'translateY(0)';
  };

  HomeView.prototype.changeRail = function (row) {
    var from = this.rails[this.railRow], to = this.rails[row];
    to.index = Math.max(0, Math.min(to.items.length - 1, to.offset + Math.min((row ? CARD_VISIBLE : RAIL_VISIBLE) - 1, from.index - from.offset)));
    this.railRow = row;
    this.updateFocus();
  };

  HomeView.prototype.handleKey = function (key) {
    if (this.area === 'hero') {
      if (key === 'left' && this.heroAction > 0) { this.heroAction--; this.updateFocus(); return true; }
      if (key === 'right' && this.heroAction < 1) { this.heroAction++; this.updateFocus(); return true; }
      if (key === 'up') { this.area = 'tiles'; this.updateFocus(); return true; }
      if (key === 'down' && this.firstRow() >= 0) { this.area = 'rail'; this.railRow = this.firstRow(); this.updateFocus(); return true; }
      if (key === 'OK' && this.heroItem) {
        if (this.heroAction === 0) {
          if (this.heroItem.type === 'series') this.events.emit('selectedItem', this.heroItem);
          else this.events.emit('playRequested', this.heroItem);
        } else this.toggleHeroFavorite();
        return true;
      }
      return true;
    }
    if (this.area === 'tiles') {
      if (key === 'left' && this.tileIndex > 0) { this.tileIndex--; this.updateFocus(); return true; }
      if (key === 'right' && this.tileIndex < this.tiles.length - 1) { this.tileIndex++; this.updateFocus(); return true; }
      if (key === 'down' && this.heroItem) { this.area = 'hero'; this.heroAction = 0; this.updateFocus(); return true; }
      if (key === 'down' && this.firstRow() >= 0) { this.area = 'rail'; this.railRow = this.firstRow(); this.updateFocus(); return true; }
      if (key === 'OK') { if (TILES[this.tileIndex].key) this.events.emit('navigate', TILES[this.tileIndex].key); return true; }
      return true;
    }
    // Fileiras
    var rail = this.rails[this.railRow];
    if (key === 'left' && rail.index > 0) { rail.index--; this.updateFocus(); if (this.railRow === 0) this.scheduleHeroFocus(rail.items[rail.index].item); return true; }
    if (key === 'right' && rail.index < rail.items.length - 1) { rail.index++; this.updateFocus(); if (this.railRow === 0) this.scheduleHeroFocus(rail.items[rail.index].item); return true; }
    var order = this.order(), pos = order.indexOf(this.railRow);
    if (key === 'down' && pos >= 0 && pos < order.length - 1 && this.rails[order[pos + 1]].items.length) { this.changeRail(order[pos + 1]); return true; }
    if (key === 'up') {
      if (pos > 0) this.changeRail(order[pos - 1]);
      else { this.area = this.heroItem ? 'hero' : 'tiles'; this.heroAction = 0; this.updateFocus(); }
      return true;
    }
    if (key === 'OK' && rail.items[rail.index]) { this.openRailEntry(rail.items[rail.index]); return true; }
    return true;
  };

  /* Primeira fileira com itens, na ordem da tela (-1 se nenhuma). */
  HomeView.prototype.firstRow = function () {
    var order = this.order();
    for (var i = 0; i < order.length; i++) if (this.rails[order[i]].items.length) return order[i];
    return -1;
  };

  HomeView.prototype.openRailEntry = function (entry) {
    if (this.railRow !== 1) { this.events.emit('selectedItem', entry.item); return; }
    var self = this, item = entry.item, saved = entry.saved;
    if (item.type !== 'series' || !saved || String(saved.id).indexOf(':episode:') === -1 || !this.metadataLoader) {
      this.events.emit('playRequested', item); return;
    }
    var token = this.resumeToken = {};
    this.metadataLoader(item, function (meta) {
      if (self.resumeToken !== token || !self.isActive) return;
      var seasons = (meta && meta.item && meta.item.seasons) || [];
      for (var i = 0; i < seasons.length; i++) {
        var episodes = seasons[i].episodes || [];
        for (var j = 0; j < episodes.length; j++) {
          var ep = episodes[j];
          if (item.id + ':episode:' + ep.id !== saved.id || !ep.stream_url) continue;
          var resumed = {};
          for (var key in item) if (Object.prototype.hasOwnProperty.call(item, key)) resumed[key] = item[key];
          resumed.id = saved.id; resumed.title = saved.title || item.title; resumed.stream_url = ep.stream_url;
          self.events.emit('playRequested', resumed);
          return;
        }
      }
      self.events.emit('selectedItem', item);
    });
  };

  /* Voltar dentro da Home: retorna ao menu antes de sair do app. */
  HomeView.prototype.handleBack = function () {
    if (this.area !== 'tiles') { this.area = 'tiles'; this.updateFocus(); return true; }
    return false;
  };

  HomeView.prototype.focusTile = function (sectionKey) {
    for (var i = 0; i < TILES.length; i++) if (TILES[i].key === sectionKey) this.tileIndex = i;
    this.area = 'tiles';
    this.updateFocus();
  };

  HomeView.prototype.updateListButton = function () {
    if (!this.heroItem) return;
    var fav = LS.isFavorite(this.heroItem.id);
    S.setButton(this.listButton, fav ? 'check' : '', fav ? 'Na Minha Lista' : 'Minha Lista');
  };

  HomeView.prototype.toggleHeroFavorite = function () {
    if (!this.heroItem) return;
    var added = LS.toggle('favorites', this.heroItem);
    this.heroMeta.textContent = this.heroItem.category + (added ? ' · Adicionado à Minha Lista' : ' · Removido da Minha Lista');
    this.updateListButton();
  };

  EP.HomeView = HomeView;
}(window.EP));

