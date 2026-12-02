/* Detalhes — redesign autoral, nas medidas do canvas (DetalheFilmeTV /
 * DetalheSerieTV × 1,45): arte em tela cheia com degradê, "Voltar" e relógio
 * no alto, título, "ano · categoria · duração · ★ nota", sinopse e ações
 * (Continuar/Assistir, Minha Lista, Mais tarde, Trailer).
 *   • filmes: coluna à direita com Termina às, Direção e Elenco e
 *     "Recomendados para você" com capas verticais;
 *   • séries: abas de temporada sublinhadas e episódios em cartões largos
 *     (iguais ao Continuar assistindo), com barra, ✓ assistido e restante.
 * Navegação: ações → temporada → episódios (↑/↓).
 */
(function (EP) {
  'use strict';
  var S = EP.Stage, LS = EP.LocalState, P = EP.Parental;
  var CARD_W = 362, CARD_H = 203, CARD_GAP = 24, CARDS = 4, REC_W = 151, REC_H = 226, REC_GAP = 17;

  function DetailView(parent) {
    var root = this.root = S.group(parent, { className: 'layer', visible: false });
    var self = this;
    this.events = new EP.Emitter();
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    this.backdrop = S.el(root, { x: 0, y: 0, w: 1920, h: 777, className: 'fade', css: 'background-size:cover;background-position:70% 40%;opacity:0' });
    S.el(root, { x: 0, y: 0, w: 1920, h: 787, css: 'background:linear-gradient(90deg,rgba(8,11,17,0.92) 0%,rgba(8,11,17,0.6) 42%,rgba(8,11,17,0.05) 78%),linear-gradient(rgba(8,11,17,0) 55%,#080B11)' });
    // Capa não aparece mais (canvas): mantida invisível para quem ainda a usa.
    this.poster = S.el(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.posterFallback = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });

    S.label(root, { x: 81, y: 43, w: 400, h: 28, text: 'Voltar', size: 22, color: '0x8C97A8FF' });
    this.clock = S.label(root, { x: 1539, y: 43, w: 300, h: 28, size: 22, weight: 600, align: 'right' });
    this.eyebrow = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.title = S.label(root, { x: 81, y: 300, w: 1300, h: 66, size: 55, weight: 700, css: 'letter-spacing:-0.02em' });
    this.meta = S.label(root, { x: 81, y: 380, w: 1300, h: 28, size: 22, color: '0xB8C1CEFF' });
    this.genres = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.overview = S.label(root, { x: 81, y: 422, w: 860, h: 64, size: 22, lineHeight: 32, lines: 2, color: '0xB8C1CEFF' });

    this.buttons = [];
    var labels = ['Assistir', 'Minha Lista', 'Mais tarde', 'Trailer'];
    for (var i = 0; i < 4; i++) {
      var b = S.button(root, { x: 81, y: 600, h: 70, variant: (i === 0 ? 'primary ' : '') + 'hero-btn', label: labels[i], visible: i < 3 });
      (function (index) { b.addEventListener('click', function () { self.zone = 'actions'; self.action = index; self.updateFocus(); self.runAction(); }); }(i));
      this.buttons.push(b);
    }
    this.status = S.label(root, { x: 81, y: 690, w: 1150, h: 28, size: 20, color: '0x8C97A8FF' });

    // Filmes: coluna de informações à direita (Termina às, Direção, Elenco).
    this.info = S.group(root, { x: 1080, y: 428 });
    this.infoRows = [];
    for (var r = 0; r < 3; r++) {
      var y = r * 90;
      S.el(this.info, { x: 0, y: y, w: 360, h: 1, css: 'background:rgba(238,242,248,0.10)' });
      var k = S.label(this.info, { x: 0, y: y + 22, w: 360, h: 26, size: 20, color: '0x8C97A8FF', text: ['Termina às', 'Direção', 'Elenco'][r] });
      var v = S.label(this.info, { x: 0, y: y + 50, w: 360, h: 32, size: r ? 20 : 26, weight: r ? 400 : 600, color: r ? '0xB8C1CEFF' : '0xEEF2F8FF' });
      this.infoRows.push({ key: k, value: v, line: y });
    }

    // Filmes: "Recomendados para você".
    this.similarTitle = S.label(root, { x: 81, y: 744, w: 900, h: 30, text: 'Recomendados para você', size: 22, weight: 600 });
    this.similarHint = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    // Séries: abas de temporada + cartões.
    this.seasonPanel = S.el(root, { x: 81, y: 534, w: 1758, h: 1, visible: false, css: 'background:rgba(238,242,248,0.10)' });
    this.seasonTabs = S.group(root, { x: 81, y: 494, visible: false });
    this.seasonLabel = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.seasonHint = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });
    var lower = S.el(root, { x: 61, y: 0, w: 1859, h: 1080, css: 'overflow:hidden;pointer-events:none' });
    this.strip = S.el(lower, { x: 20, y: 564, w: 12000, h: 320, className: 'scroller', css: 'pointer-events:auto' });
    this.episodeHint = S.label(root, { x: 0, y: 0, w: 1, h: 1, visible: false });

    this.item = null; this.seasons = null; this.episodes = null; this.similar = [];
    this.zone = 'actions'; this.action = 0; this.seasonIndex = 0; this.cardIndex = 0; this.trailerUrl = '';
    this.updateClock();
    setInterval(function () { self.updateClock(); }, 15000);
  }

  /* "Continuar T1 E2": episódio em andamento mais recente (sem mudar o que o botão faz). */
  DetailView.prototype.labelSeriesResume = function () {
    var saved = LS.load().continue_watching, best = null;
    for (var s = 0; s < this.seasons.length; s++) {
      var eps = this.seasons[s].episodes || [];
      for (var e = 0; e < eps.length; e++) {
        var id = this.episodeId(eps[e]);
        var hit = EP.find(saved, function (x) { return x.id === id && !x.completed; });
        if (hit && (!best || String(hit.updated_at || '') > String(best.hit.updated_at || ''))) best = { hit: hit, s: s, e: e, season: this.seasons[s].number || s + 1, ep: eps[e].number };
      }
    }
    if (!best) return;
    this.seasonIndex = best.s; this.cardIndex = best.e;
    S.setButton(this.buttons[0], 'play', 'Continuar T' + best.season + ' E' + best.ep);
    this.layoutButtons();
  };

  /* Filme retomado: "Continuar · restam N min" com a barra dentro do botão. */
  DetailView.prototype.labelMovieResume = function () {
    var item = this.item, saved = EP.find(LS.load().continue_watching, function (x) { return x.id === item.id; });
    if (!saved || !saved.duration_seconds || !(saved.progress_seconds > 0)) return;
    var b = this.buttons[0], left = Math.max(1, Math.round((saved.duration_seconds - saved.progress_seconds) / 60));
    S.setButton(b, 'play', 'Continuar');
    var extra = document.createElement('span'); extra.style.cssText = 'font-weight:500;color:#4A5466'; extra.textContent = '· restam ' + left + ' min';
    b.appendChild(extra);
    var bar = document.createElement('span'); bar.style.cssText = 'position:absolute;left:0;bottom:0;height:4px;background:#080B11;width:' + Math.round(100 * Math.min(1, saved.progress_seconds / saved.duration_seconds)) + '%';
    b.appendChild(bar);
    this.layoutButtons();
  };

  DetailView.prototype.updateClock = function () { this.clock.textContent = EP.clockText ? EP.clockText().time : ''; };

  /* Botões lado a lado com 14 px entre eles (largura segue o texto). */
  DetailView.prototype.layoutButtons = function () {
    var x = 81, y = this.isSeries() ? 380 : 600;
    for (var i = 0; i < this.buttons.length; i++) {
      var b = this.buttons[i];
      if (!S.isVisible(b)) continue;
      b.style.left = x + 'px'; b.style.top = y + 'px';
      x += (b.offsetWidth || ((b.textContent || '').length * 13 + 60)) + 14;
    }
    this.status.style.top = (y + 84) + 'px';
  };

  /* Layout por tipo: série sobe o texto (como no canvas) e mostra temporadas. */
  DetailView.prototype.layoutKind = function () {
    var series = this.isSeries();
    S.move(this.title, 81, series ? 190 : 300);
    S.move(this.meta, 81, series ? 254 : 380);
    S.move(this.overview, 81, series ? 288 : 422);
    this.title.style.fontSize = (series ? 52 : 55) + 'px';
    this.overview.style.fontSize = (series ? 23 : 22) + 'px';
    S.show(this.info, !series);
    this.layoutButtons();
  };

  DetailView.prototype.isVisible = function () { return S.isVisible(this.root); };
  DetailView.prototype.show = function (visible) { S.show(this.root, visible); };
  DetailView.prototype.isSeries = function () { return this.item && this.item.type === 'series'; };

  DetailView.prototype.setItem = function (item, similar) {
    this.item = item;
    this.metadataLoading = item.type === 'series'; this.metadataFailed = false;
    this.seasons = null; this.episodes = null; this.trailerUrl = '';
    this.zone = 'actions'; this.action = 0; this.seasonIndex = 0; this.cardIndex = 0;
    this.similar = item.type === 'series' ? [] : (similar || []).slice(0, 12);
    this.eyebrow.textContent = this.isSeries() ? 'Série' : 'Filme';
    this.title.textContent = EP.displayTitle(item.title);
    this.meta.textContent = [item.year, item.category].filter(function (x) { return !!x; }).join(' · ');
    this.infoRows[0].value.textContent = '—'; this.infoRows[1].value.textContent = '—'; this.infoRows[2].value.textContent = '—';
    this.genres.textContent = '';
    this.overview.textContent = item.plot || 'Informações complementares, elenco, trailer e recomendações serão exibidos quando os metadados estiverem disponíveis.';
    this.setArt(item.backdrop || '', item.logo || '');
    S.setButton(this.buttons[0], 'play', item.type === 'series' ? 'Ver episódios' : (LS.resumePositionFor(item) > 0 ? 'Continuar' : 'Assistir'));
    S.show(this.buttons[3], false);
    this.layoutKind();
    this.status.textContent = item.type === 'series' ? 'Carregando temporadas…' : '';
    this.updateCollectionButtons();
    this.renderLower();
    this.updateFocus();
  };

  DetailView.prototype.setArt = function (backdrop, poster) {
    var self = this, token = this.artToken = (this.artToken || 0) + 1;
    var title = EP.displayTitle(this.item.title);
    var covers = EP.imageCandidates([poster ? EP.sizedImage(poster, 'detail') : '', backdrop ? EP.sizedImage(backdrop, 'detail') : '']);
    var wide = EP.imageCandidates([backdrop ? EP.sizedImage(backdrop, 'backdrop') : '']);
    EP.firstLoadable(covers, function (url) {
      if (token !== self.artToken) return;
      S.setPoster(self.poster, url, 'detail');
      self.posterFallback.textContent = url ? '' : title;
    });
    EP.firstLoadable(wide, function (url) {
      if (token !== self.artToken) return;
      if (url) { self.paintBackdrop(url, false); return; }
      // Sem imagem larga: a capa desfocada vira fundo, como antes.
      EP.firstLoadable(covers, function (coverUrl) {
        if (token !== self.artToken) return;
        self.paintBackdrop(coverUrl, true);
      });
    });
  };

  DetailView.prototype.paintBackdrop = function (url, blurred) {
    this.backdrop.style.backgroundImage = url ? 'url("' + url.replace(/"/g, '%22') + '")' : 'none';
    this.backdrop.style.opacity = url ? '1' : '0';
    this.backdrop.style.filter = blurred ? 'blur(18px)' : 'none';
  };

  DetailView.prototype.setMetadata = function (metadata) {
    if (!this.item) return;
    this.metadataLoading = false;
    this.metadataFailed = false;
    if (!metadata || metadata.found !== true || !metadata.item) {
      if (this.isSeries()) {
        this.metadataFailed = true;
        this.status.textContent = (metadata && metadata.error) || 'Não foi possível consultar os episódios. Tente novamente.';
        S.setButton(this.buttons[0], 'refresh', 'Tentar novamente');
        this.layoutButtons();
      }
      return;
    }
    var d = metadata.item, parts = [];
    if (d.overview) this.overview.textContent = d.overview;
    // Canvas: "2010 · Fantasia · 15 min · ★ 7,4".
    if (d.release_date) parts.push(String(d.release_date).slice(0, 4));
    parts.push((d.genres && d.genres[0]) || this.item.category);
    var seconds = Number(d.duration_secs);
    var minutes = isFinite(seconds) && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : durationMinutes(d.duration);
    if (minutes) parts.push(minutes + ' min');
    if (this.isSeries() && d.seasons && d.seasons.length) parts.push(d.seasons.length + (d.seasons.length === 1 ? ' temporada' : ' temporadas'));
    var rating = parseFloat(d.vote_average);
    this.meta.textContent = parts.join(' · ') + (rating > 0 ? ' · ★ ' + String(Math.round(rating * 10) / 10).replace('.', ',') : '');
    // Coluna de informações (filmes).
    if (minutes) { var end = new Date(Date.now() + minutes * 60000); this.infoRows[0].value.textContent = (end.getHours() < 10 ? '0' : '') + end.getHours() + ':' + (end.getMinutes() < 10 ? '0' : '') + end.getMinutes(); }
    if (d.director) this.infoRows[1].value.textContent = d.director;
    if (d.cast) this.infoRows[2].value.textContent = String(d.cast).split(',').slice(0, 3).join(',');
    if (d.genres && d.genres.length) this.genres.textContent = d.genres.slice(0, 4).join('  •  ');
    if (d.backdrop || d.poster) this.setArt(d.backdrop || this.item.backdrop || '', d.poster || this.item.logo || '');
    this.trailerUrl = d.trailer_url || '';
    S.show(this.buttons[3], !!this.trailerUrl);
    this.layoutButtons();
    if (this.trailerUrl && !this.isSeries()) this.status.textContent = 'Trailer oficial disponível.';
    if (d.seasons && d.seasons.length) {
      this.seasons = d.seasons;
      this.seasonIndex = 0;
      this.status.textContent = '';
      S.setButton(this.buttons[0], 'play', 'Assistir');
      this.labelSeriesResume();
    } else if (this.isSeries()) {
      this.status.textContent = 'Esta série não tem episódios na sua lista.';
      S.setButton(this.buttons[0], 'play', 'Ver episódios');
    }
    if (!this.isSeries()) this.labelMovieResume();
    this.layoutKind();
    this.renderLower();
    this.updateFocus();
  };

  DetailView.prototype.renderLower = function () {
    var self = this, seasonMode = !!this.seasons;
    this.strip.innerHTML = '';
    this.cards = [];
    S.show(this.seasonPanel, seasonMode); S.show(this.seasonTabs, seasonMode);
    var similarMode = !seasonMode && this.similar.length > 0;
    S.show(this.similarTitle, similarMode); S.show(this.similarHint, similarMode);
    if (seasonMode) {
      var season = this.seasons[this.seasonIndex];
      this.episodes = season.episodes || [];
      this.renderSeasonTabs();
      S.move(this.strip, 20, 564);
      for (var e = 0; e < this.episodes.length; e++) this.cards.push(this.episodeCard(this.episodes[e], e));
    } else if (similarMode) {
      this.episodes = null;
      S.move(this.strip, 20, 790);
      for (var r = 0; r < this.similar.length; r++) this.cards.push(this.recommendationCard(this.similar[r], r));
    } else this.episodes = null;
    this.cardIndex = Math.min(this.cardIndex, Math.max(0, this.cards.length - 1));
    void self;
  };

  /* Abas "Temporada N" sublinhadas (canvas). */
  DetailView.prototype.renderSeasonTabs = function () {
    this.seasonTabs.innerHTML = '';
    this.tabs = [];
    var x = 0;
    for (var i = 0; i < this.seasons.length; i++) {
      var on = i === this.seasonIndex;
      var name = this.seasons[i].name || ('Temporada ' + (this.seasons[i].number || i + 1));
      var tab = S.label(this.seasonTabs, { x: x, y: 0, h: 40, text: name, size: 23, weight: on ? 600 : 500, color: on ? '0xEEF2F8FF' : '0x8C97A8FF', css: 'width:auto;padding:0 0 12px;border-bottom:3px solid ' + (on ? '#EEF2F8' : 'transparent') });
      this.tabs.push(tab);
      x += (tab.offsetWidth || name.length * 13) + 26;
    }
  };

  DetailView.prototype.updateHints = function () {};

  DetailView.prototype.episodeCard = function (ep, index) {
    var self = this;
    var box = S.el(this.strip, { x: index * (CARD_W + CARD_GAP), y: 0, w: CARD_W, h: CARD_H + 100 });
    var img = S.el(box, { x: 0, y: 0, w: CARD_W, h: CARD_H, className: 'poster has-art ep-card', css: 'border-radius:14px;background-image:linear-gradient(135deg,#1a2b4a,#10151f 70%)' });
    var art = ep.image || this.item.backdrop || this.item.logo;
    if (art) { S.setPoster(img, art, 'still'); img.style.backgroundSize = 'cover'; }
    var saved = EP.find(LS.load().continue_watching, function (x) { return x.id === self.episodeId(ep); });
    var pct = saved && saved.duration_seconds ? Math.min(1, saved.progress_seconds / saved.duration_seconds) : 0;
    var done = !!(saved && (saved.completed || pct >= 0.95));
    if (pct > 0 || done) {
      var bar = S.el(box, { x: 0, y: CARD_H + 12, w: CARD_W, h: 4, css: 'border-radius:2px;background:rgba(238,242,248,0.12)' });
      S.el(bar, { x: 0, y: 0, w: Math.round(CARD_W * (done ? 1 : pct)), h: 4, css: 'border-radius:2px;background:#EEF2F8' });
    }
    S.label(box, { x: 0, y: CARD_H + 28, w: CARD_W, h: 28, text: ep.number + '. ' + (ep.name || 'Episódio ' + ep.number), size: 22, weight: 600 });
    var mins = ep.duration_secs ? Math.round(ep.duration_secs / 60) : 0;
    var sub = S.label(box, { x: 0, y: CARD_H + 58, w: CARD_W, h: 26, size: 20, color: '0x8C97A8FF' });
    if (done) {
      sub.innerHTML = '<span style="color:#5EE0A8">✓</span> ';
      sub.appendChild(document.createTextNode((mins ? mins + ' min · ' : '') + 'Assistido'));
    } else if (pct > 0 && saved.duration_seconds) {
      sub.textContent = (mins ? mins + ' min · ' : '') + 'Restam ' + Math.max(1, Math.round((saved.duration_seconds - saved.progress_seconds) / 60)) + ' min';
    } else sub.textContent = mins ? mins + ' min' : '';
    img.addEventListener('click', function () { self.zone = 'episodes'; self.cardIndex = index; self.updateFocus(); self.playEpisode(); });
    return img;
  };

  DetailView.prototype.recommendationCard = function (item, index) {
    var self = this;
    var box = S.el(this.strip, { x: index * (REC_W + REC_GAP), y: 0, w: REC_W, h: REC_H + 46 });
    var p = S.el(box, { x: 0, y: 0, w: REC_W, h: REC_H, className: 'poster' + (item.logo ? ' has-art' : '') });
    if (item.logo) { S.setPoster(p, item.logo); p.style.backgroundSize = 'cover'; }
    var fb = document.createElement('div'); fb.className = 'tile-fallback'; fb.textContent = EP.displayTitle(item.title); p.appendChild(fb);
    S.label(box, { x: 0, y: REC_H + 9, w: REC_W, h: 26, text: EP.displayTitle(item.title), size: 20, color: '0xB8C1CEFF' });
    p.addEventListener('click', function () { self.events.emit('selectedItem', item); });
    return p;
  };

  DetailView.prototype.episodeId = function (ep) { return this.item.id + ':episode:' + ep.id; };

  DetailView.prototype.episodeQueue = function (startIndex) {
    var queue = [], season = this.seasons[this.seasonIndex];
    for (var i = startIndex; i < this.episodes.length; i++) {
      var ep = this.episodes[i];
      if (!/^https?:\/\//.test(ep.stream_url || '')) break;
      queue.push({ url: ep.stream_url, title: EP.displayTitle(this.item.title) + ' • T' + season.number + ' E' + ep.number + (ep.name ? ' — ' + ep.name : ''), id: this.episodeId(ep), parentId: this.item.id, category: this.item.category, introEnd: 0 });
    }
    return queue;
  };

  DetailView.prototype.playEpisode = function () {
    if (P.isBlockedItem(this.item.category, this.item.id)) { this.status.textContent = 'Conteúdo protegido. Valide o PIN em Ajustes para assistir.'; return; }
    if (!this.episodes || !this.episodes.length) { this.status.textContent = 'Carregando episódios…'; return; }
    var queue = this.episodeQueue(this.cardIndex);
    if (!queue.length) { this.status.textContent = 'Este episódio ainda não possui reprodução autorizada na sua lista.'; return; }
    var request = queue[0];
    request.queue = queue;
    this.events.emit('episodeRequested', request);
  };

  DetailView.prototype.updateCollectionButtons = function () {
    if (!this.item) return;
    var state = LS.load();
    S.setButton(this.buttons[1], LS.contains(state.favorites, this.item.id) ? 'check' : '', LS.contains(state.favorites, this.item.id) ? 'Na Minha Lista' : 'Minha Lista');
    S.setButton(this.buttons[2], LS.contains(state.watch_later, this.item.id) ? 'check' : '', 'Mais tarde');
    this.layoutButtons();
  };

  DetailView.prototype.updateFocus = function () {
    for (var i = 0; i < this.buttons.length; i++) S.focus(this.buttons[i], this.zone === 'actions' && i === this.action);
    for (var t = 0; this.tabs && t < this.tabs.length; t++) this.tabs[t].style.background = this.zone === 'seasons' && t === this.seasonIndex ? 'rgba(238,242,248,0.10)' : 'transparent';
    for (i = 0; i < (this.cards || []).length; i++) S.focus(this.cards[i], this.zone === 'episodes' && i === this.cardIndex);
    var stride = this.seasons ? CARD_W + CARD_GAP : REC_W + REC_GAP, visible = this.seasons ? CARDS : 10;
    var offset = this.zone === 'episodes' ? Math.max(0, this.cardIndex - visible + 1) : 0;
    this.strip.style.transform = 'translateX(-' + (offset * stride) + 'px)';
    if (this.seasons) this.updateHints();
  };

  DetailView.prototype.maxAction = function () { return this.trailerUrl ? 3 : 2; };

  DetailView.prototype.handleKey = function (key) {
    if (key === 'back') {
      if (this.zone !== 'actions') { this.zone = 'actions'; this.updateFocus(); return true; }
      this.events.emit('closeRequested'); return true;
    }
    var hasCards = this.cards && this.cards.length > 0;
    if (this.zone === 'actions') {
      if (key === 'right' && this.action < this.maxAction()) { this.action++; this.updateFocus(); return true; }
      if (key === 'left' && this.action > 0) { this.action--; this.updateFocus(); return true; }
      if (key === 'down') { if (this.seasons) this.zone = 'seasons'; else if (hasCards) this.zone = 'episodes'; this.updateFocus(); return true; }
      if (key === 'OK') { this.runAction(); return true; }
      return true;
    }
    if (this.zone === 'seasons') {
      if (key === 'right' && this.seasonIndex < this.seasons.length - 1) { this.seasonIndex++; this.cardIndex = 0; this.renderLower(); this.updateFocus(); return true; }
      if (key === 'left' && this.seasonIndex > 0) { this.seasonIndex--; this.cardIndex = 0; this.renderLower(); this.updateFocus(); return true; }
      if (key === 'up') { this.zone = 'actions'; this.updateFocus(); return true; }
      if ((key === 'down' || key === 'OK') && hasCards) { this.zone = 'episodes'; this.updateFocus(); return true; }
      return true;
    }
    if (key === 'right' && this.cardIndex < this.cards.length - 1) { this.cardIndex++; this.updateFocus(); return true; }
    if (key === 'left' && this.cardIndex > 0) { this.cardIndex--; this.updateFocus(); return true; }
    if (key === 'up') { this.zone = this.seasons ? 'seasons' : 'actions'; this.updateFocus(); return true; }
    if (key === 'OK') {
      if (!this.seasons) { this.events.emit('selectedItem', this.similar[this.cardIndex]); return true; }
      this.playEpisode();
    }
    return true;
  };

  DetailView.prototype.runAction = function () {
    var item = this.item;
    if (!item) return;
    if (this.action === 0) {
      if (P.isBlockedItem(item.category, item.id)) { this.status.textContent = 'Conteúdo protegido. Valide o PIN em Ajustes para assistir.'; return; }
      if (this.isSeries()) {
        if (this.metadataLoading) return;
        if (this.metadataFailed) {
          this.metadataLoading = true;
          this.status.textContent = 'Carregando temporadas…';
          this.events.emit('metadataRequested');
          return;
        }
        this.playEpisode(); return;
      }
      this.events.emit('playRequested', item);
    } else if (this.action === 1) {
      this.status.textContent = LS.toggle('favorites', item) ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.';
      this.updateCollectionButtons();
    } else if (this.action === 2) {
      this.status.textContent = LS.toggle('watch_later', item) ? 'Adicionado para assistir mais tarde.' : 'Removido de assistir mais tarde.';
      this.updateCollectionButtons();
    } else if (this.trailerUrl) {
      this.events.emit('trailerRequested', { url: this.trailerUrl, title: EP.displayTitle(item.title) + ' • Trailer', id: item.id, category: item.category });
    }
  };

  function durationMinutes(text) {
    var value = String(text || '').trim().toLowerCase(), m;
    if (/^\d+(?:\.\d+)?$/.test(value)) return Math.round(Number(value));
    m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(value);
    if (m) return Number(m[2]) < 60 && (m[3] === undefined || Number(m[3]) < 60) ? Math.round(Number(m[1]) * 60 + Number(m[2]) + Number(m[3] || 0) / 60) : 0;
    m = /^(?:(\d+)\s*h\s*)?(?:(\d+)\s*(?:min|m))?$/.exec(value);
    return m && (m[1] || m[2]) ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : 0;
  }

  EP.DetailView = DetailView;
}(window.EP));
