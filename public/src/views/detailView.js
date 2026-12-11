/* Detalhes — redesign autoral, nas medidas do canvas (DetalheFilmeTV /
 * DetalheSerieTV × 1,45): arte em tela cheia com degradê, "Voltar" e relógio
 * no alto, título, "ano · categoria · duração · ★ nota", sinopse e ações
 * (Continuar/Assistir, Minha Lista, Mais tarde, Trailer).
 *   • filmes: coluna à direita com Termina às, Direção e Elenco e
 *     "Recomendados para você" com capas verticais;
 *   • séries: abas de temporada sublinhadas e episódios em cartões largos
 *     (iguais ao Continuar assistindo), com barra, ✓ assistido e restante.
 * Navegação: ações → temporada → episódios (↑/↓). Sinopse cortada: ↑ nas
 * ações foca "Mais" e OK abre o painel com a sinopse inteira (↑/↓ rola).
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
    // "Mais": só aparece quando a sinopse não cabe nas 2 linhas.
    this.more = S.button(root, { x: 953, y: 446, variant: 'hero-btn more-btn', label: 'Mais', visible: false });
    this.more.addEventListener('click', function () { self.openSynopsis(); });

    // Notas de críticos e público (filmes e séries; só aparece quando o Portal acha).
    this.ratings = S.el(root, { x: 81, y: 506, w: 980, h: 66, visible: false, css: 'display:flex;gap:14px;align-items:stretch' });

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

    // Painel da sinopse inteira (por cima dos Detalhes).
    var syn = this.synopsis = S.el(root, { x: 0, y: 0, w: 1920, h: 1080, visible: false, css: 'background:rgba(4,6,10,0.84)' });
    syn.addEventListener('click', function (e) { if (e.target === syn) self.closeSynopsis(); });
    var panel = S.el(syn, { x: 360, y: 140, w: 1200, h: 800, css: 'background:#0E1524;border:1.5px solid #22304A;border-radius:24px;box-sizing:border-box' });
    S.label(panel, { x: 64, y: 52, w: 1072, h: 26, text: 'Sinopse', size: 20, weight: 600, color: '0x8C97A8FF' });
    this.synTitle = S.label(panel, { x: 64, y: 86, w: 1072, h: 54, size: 40, weight: 700, css: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' });
    this.synMeta = S.label(panel, { x: 64, y: 146, w: 1072, h: 28, size: 22, color: '0xB8C1CEFF' });
    S.el(panel, { x: 64, y: 196, w: 1072, h: 1, css: 'background:rgba(238,242,248,0.10)' });
    this.synView = S.el(panel, { x: 64, y: 220, w: 1072, h: 480, css: 'overflow:hidden' });
    this.synText = S.el(this.synView, { x: 0, y: 0, w: 1072, css: 'position:absolute;font-size:26px;line-height:40px;color:#D4DBE6;white-space:pre-line' });
    this.synFadeTop = S.el(panel, { x: 64, y: 220, w: 1072, h: 48, visible: false, css: 'background:linear-gradient(#0E1524,rgba(14,21,36,0));pointer-events:none' });
    this.synFade = S.el(panel, { x: 64, y: 640, w: 1072, h: 60, visible: false, css: 'background:linear-gradient(rgba(14,21,36,0),#0E1524);pointer-events:none' });
    this.synHint = S.label(panel, { x: 64, y: 724, w: 1072, h: 28, size: 20, color: '0x8C97A8FF' });
    this.synScroll = 0;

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

  /* Layout por tipo: série sobe o texto (como no canvas) e mostra temporadas.
   * Série com notas: o texto sobe mais 64 px e a linha de notas (56 px) fica
   * entre a sinopse e os botões, sem mexer em botões, abas e episódios. */
  DetailView.prototype.layoutKind = function () {
    var series = this.isSeries(), lift = series && this.hasRatings ? 64 : 0;
    S.move(this.title, 81, series ? 190 - lift : 300);
    S.move(this.meta, 81, series ? 254 - lift : 380);
    S.move(this.overview, 81, series ? 288 - lift : 422);
    S.move(this.more, 953, (series ? 288 - lift : 422) + 24);
    S.move(this.ratings, 81, series ? 300 : 506);
    this.ratings.style.height = (series ? 56 : 66) + 'px';
    this.title.style.fontSize = (series ? 52 : 55) + 'px';
    this.overview.style.fontSize = (series ? 23 : 22) + 'px';
    S.show(this.info, !series);
    this.layoutButtons();
    this.refreshMore();
  };

  /* A sinopse foi cortada? (só dá para medir com os Detalhes na tela) */
  DetailView.prototype.overviewCut = function () {
    var o = this.overview;
    return !!(this.item && S.isVisible(this.root) && o.clientHeight > 0 && o.scrollHeight > o.clientHeight + 2);
  };
  DetailView.prototype.refreshMore = function () {
    var self = this;
    clearTimeout(this.moreTimer);
    this.moreTimer = setTimeout(function () {
      var cut = self.overviewCut();
      S.show(self.more, cut);
      if (!cut && self.zone === 'overview') { self.zone = 'actions'; self.updateFocus(); }
    }, 0);
  };

  DetailView.prototype.openSynopsis = function () {
    if (!this.item) return;
    var d = this.fullInfo || {};
    this.synTitle.textContent = this.title.textContent;
    this.synMeta.textContent = this.meta.textContent;
    this.synText.innerHTML = '';
    var p = document.createElement('div'); p.textContent = this.overview.textContent; this.synText.appendChild(p);
    var rows = [['Direção', d.director], ['Elenco', d.cast]];
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i][1]) continue;
      var row = document.createElement('div'), k = document.createElement('div'), v = document.createElement('div');
      row.style.cssText = 'margin-top:28px';
      k.style.cssText = 'font-size:20px;line-height:28px;color:#8C97A8;font-weight:600';
      v.style.cssText = 'font-size:22px;line-height:32px;color:#B8C1CE';
      k.textContent = rows[i][0]; v.textContent = rows[i][1];
      row.appendChild(k); row.appendChild(v); this.synText.appendChild(row);
    }
    this.zoneBeforeSynopsis = this.zone === 'overview' ? 'overview' : this.zone;
    this.zone = 'synopsis';
    S.show(this.synopsis, true);
    this.scrollSynopsis(-1e9);
    this.updateFocus();
  };
  DetailView.prototype.closeSynopsis = function () {
    S.show(this.synopsis, false);
    this.zone = this.zoneBeforeSynopsis || 'actions';
    if (this.zone === 'overview' && !S.isVisible(this.more)) this.zone = 'actions';
    this.updateFocus();
  };
  /* Rola 3 linhas por toque; o aviso de baixo diz se ainda tem texto. */
  DetailView.prototype.scrollSynopsis = function (delta) {
    var max = Math.max(0, this.synText.offsetHeight - this.synView.clientHeight);
    this.synScroll = Math.max(0, Math.min(max, this.synScroll + delta));
    this.synText.style.top = (-this.synScroll) + 'px';
    S.show(this.synFade, this.synScroll < max);
    S.show(this.synFadeTop, this.synScroll > 0);
    this.synHint.textContent = max > 0 ? '▲▼ rolar • Voltar fechar' : 'Voltar fechar';
  };

  DetailView.prototype.isVisible = function () { return S.isVisible(this.root); };
  DetailView.prototype.show = function (visible) { S.show(this.root, visible); if (visible) this.refreshMore(); };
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
    this.setRatings(null);
    this.fullInfo = null; S.show(this.synopsis, false);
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
    var d = this.fullInfo = metadata.item, parts = [];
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

  // Ícones próprios (não são marcas de terceiros): medalha, pessoas e estrela.
  var ICON_CRITICS = '<path d="M12 3a6 6 0 1 0 0 12a6 6 0 1 0 0-12z"/><path d="M9.5 9.2l1.7 1.7 3.4-3.4"/><path d="M8.5 14.2L7 21l5-2.6 5 2.6-1.5-6.8"/>';
  var ICON_AUDIENCE = '<path d="M9 4.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4z"/><path d="M16.5 6.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M15 14.2c3.2-.4 6 1.4 6 4.8"/>';
  var ICON_ACCLAIMED = '<path d="M12 3.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.9l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z"/><path d="M3 21c2.6-1 5.6-1.4 9-1.4s6.4.4 9 1.4"/>';
  function ratingIcon(paths, color, size) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', color); svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = paths;
    return svg;
  }
  function ratingChip(iconPaths, good, value, label) {
    var chip = document.createElement('div'), col = document.createElement('div'), big = document.createElement('div'), small = document.createElement('div');
    chip.style.cssText = 'display:flex;align-items:center;gap:12px;padding:0 22px 0 16px;border-radius:14px;background:#0E1524;border:1.5px solid #22304A';
    chip.appendChild(ratingIcon(iconPaths, good ? '#3DDC97' : '#FF7A6B', 36));
    col.style.cssText = 'display:flex;flex-direction:column;justify-content:center';
    big.style.cssText = 'font-size:28px;font-weight:700;line-height:32px;color:#EEF2F8';
    small.style.cssText = 'font-size:17px;line-height:20px;color:#8C97A8';
    big.textContent = value; small.textContent = label;
    col.appendChild(big); col.appendChild(small); chip.appendChild(col);
    return chip;
  }
  // r = {found, critics: 0-100|null, audience: 0-10|null, acclaimed}
  DetailView.prototype.setRatings = function (r) {
    var box = this.ratings;
    while (box.firstChild) box.removeChild(box.firstChild);
    var show = !!(r && r.found && (r.critics != null || r.audience != null));
    if (show) {
      if (r.critics != null) box.appendChild(ratingChip(ICON_CRITICS, r.critics >= 60, r.critics + '%', 'Críticos'));
      if (r.audience != null) box.appendChild(ratingChip(ICON_AUDIENCE, r.audience >= 6, String(r.audience.toFixed ? r.audience.toFixed(1) : r.audience).replace('.', ','), 'Público'));
      if (r.acclaimed) {
        var badge = document.createElement('div'), t = document.createElement('span');
        badge.style.cssText = 'display:flex;align-items:center;gap:10px;padding:0 20px;border-radius:14px;background:#10301F;color:#7DF0B8;font-size:19px;font-weight:600';
        badge.appendChild(ratingIcon(ICON_ACCLAIMED, '#7DF0B8', 26));
        t.textContent = 'Aclamado pela crítica'; badge.appendChild(t);
        box.appendChild(badge);
      }
    }
    S.show(box, show);
    if (this.hasRatings !== show) { this.hasRatings = show; if (this.isSeries()) this.layoutKind(); }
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
    S.focus(this.more, this.zone === 'overview');
    for (var t = 0; this.tabs && t < this.tabs.length; t++) this.tabs[t].style.background = this.zone === 'seasons' && t === this.seasonIndex ? 'rgba(238,242,248,0.10)' : 'transparent';
    for (i = 0; i < (this.cards || []).length; i++) S.focus(this.cards[i], this.zone === 'episodes' && i === this.cardIndex);
    var stride = this.seasons ? CARD_W + CARD_GAP : REC_W + REC_GAP, visible = this.seasons ? CARDS : 10;
    var offset = this.zone === 'episodes' ? Math.max(0, this.cardIndex - visible + 1) : 0;
    this.strip.style.transform = 'translateX(-' + (offset * stride) + 'px)';
    if (this.seasons) this.updateHints();
  };

  DetailView.prototype.maxAction = function () { return this.trailerUrl ? 3 : 2; };

  DetailView.prototype.handleKey = function (key) {
    if (this.zone === 'synopsis') {
      if (key === 'back' || key === 'OK') { this.closeSynopsis(); return true; }
      if (key === 'down') this.scrollSynopsis(120);
      if (key === 'up') this.scrollSynopsis(-120);
      return true;
    }
    if (this.zone === 'overview') {
      if (key === 'OK') { this.openSynopsis(); return true; }
      if (key === 'down' || key === 'back') { this.zone = 'actions'; this.updateFocus(); return true; }
      return true;
    }
    if (key === 'back') {
      if (this.zone !== 'actions') { this.zone = 'actions'; this.updateFocus(); return true; }
      this.events.emit('closeRequested'); return true;
    }
    var hasCards = this.cards && this.cards.length > 0;
    if (this.zone === 'actions') {
      if (key === 'right' && this.action < this.maxAction()) { this.action++; this.updateFocus(); return true; }
      if (key === 'left' && this.action > 0) { this.action--; this.updateFocus(); return true; }
      if (key === 'down') { if (this.seasons) this.zone = 'seasons'; else if (hasCards) this.zone = 'episodes'; this.updateFocus(); return true; }
      if (key === 'up' && S.isVisible(this.more)) { this.zone = 'overview'; this.updateFocus(); return true; }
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
