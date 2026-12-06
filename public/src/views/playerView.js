/* Porta de components/PlayerView.xml + PlayerView.brs com o <video> nativo
 * do webOS: OSD superior/inferior, linha do tempo, controles ↶10s / Pausar /
 * 10s↷ / Áudio / Legendas, zapping ↑/↓ no ao vivo, guia now/next,
 * reconexão automática (3x), pular abertura, próximo episódio em 6s e
 * gravação de progresso a cada 30s.
 * 1.1.0 (Android 2.17.21) e 1.1.1 (Android 2.17.25): retomada automática quando o vídeo trava
 * (12 s ao vivo / 20 s filme, até 3 tentativas), formato do ao vivo lembrado
 * por lista e rever programas com três formatos de catch-up.
 */
(function (EP) {
  'use strict';
  var S = EP.Stage, LS = EP.LocalState, P = EP.Parental, F = EP.StreamFormat, G = EP.EpgRules, LF = EP.LiveFormat;
  var WATCH_MS = 4000, STALL_LIVE_MS = 20000, STALL_VOD_MS = 30000, STALL_RETRIES = 3;
  // Abertura sem resposta: a TV fica em "Carregando" sem disparar erro quando o
  // servidor segura a conexão (limite de conexões, canal fora do ar). Passado
  // este tempo sem começar, conta como falha e segue o fluxo de reconexão.
  var OPEN_LIVE_MS = 12000, OPEN_VOD_MS = 30000;
  // Sem formato do ao vivo lembrado (1ª vez nesta lista), a 1ª tentativa
  // desiste antes: o outro formato (TS <-> HLS) é tentado em 6 s, não em 12 s.
  var OPEN_LIVE_FIRST_MS = 6000;
  var STALL_TEXT = 'O sinal parou de chegar. Reconectando…';
  // 1.2.8 (telemetria 25–27/11): a TV às vezes para com vídeo já baixado
  // (15–35 s no buffer). Antes de reconectar, um micro-salto de 0,1 s destrava
  // o decodificador sem abrir outra conexão com o servidor.
  var NUDGE_MS = 8000, NUDGE_BUFFER_MS = 3000;
  // 1.2.15 (telemetria 27/11–03/12, voltar levava ~28 s no ao vivo e ~56 s no
  // filme): micro-salto que não destravou em 6 s reconecta logo; buffer vazio
  // com a rede parada (a TV às vezes informa readyState 4 assim) conta como
  // sem sinal: 8 s no ao vivo, 15 s no filme (antes 12/20 s e só com readyState < 3).
  var NUDGE_GIVEUP_MS = 6000, STARVED_LIVE_MS = 8000, STARVED_VOD_MS = 15000;
  // Reconexão depois de travar: solta o vídeo e espera antes de abrir de novo,
  // para o servidor da lista liberar a conexão anterior (muitos aceitam só uma).
  var RELOAD_WAIT_LIVE = [2000, 4000, 8000], RELOAD_WAIT_VOD = [3000, 6000, 10000];
  // Diagnóstico anônimo (EP.Telemetry): carregamento no meio do vídeo a partir deste tempo.
  var BUFFERING_REPORT_MS = 2000;
  function tel(view, event, extra) { if (EP.Telemetry) EP.Telemetry.fromPlayer(view, event, extra); }

  function PlayerView(parent) {
    var root = this.root = S.group(parent, { className: 'layer', visible: false });
    var self = this;
    this.events = new EP.Emitter();
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x000000FF' });
    var video = this.video = document.createElement('video');
    video.className = 'sg-video';
    video.setAttribute('playsinline', '');
    video.style.left = '0px'; video.style.top = '0px'; video.style.width = '1920px'; video.style.height = '1080px';
    root.appendChild(video);
    // Abertura: até o primeiro quadro, a capa (já em cache da tela anterior)
    // com véu, título e uma linha fina animada só com transform.
    var cover = this.openingCover = S.group(root, { className: 'layer', visible: false });
    this.openingArt = S.el(cover, { x: 0, y: 0, w: 1920, h: 1080, css: 'background:#080b11 center/cover no-repeat' });
    S.rect(cover, { x: 0, y: 0, w: 1920, h: 1080, color: '0x040912A0' });
    S.label(cover, { x: 96, y: 900, w: 1200, h: 28, text: 'Abrindo', size: 20, weight: 500, color: '0x8C97A8FF' });
    this.openingTitle = S.label(cover, { x: 96, y: 934, w: 1600, h: 60, size: 44, weight: 700, css: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' });
    S.el(cover, { x: 0, y: 1074, w: 1920, h: 6, css: 'background:rgba(238,242,248,0.12);overflow:hidden', html: '<div class="opening-bar"></div>' });

    // OSD com a geometria do PlayerView.xml do Roku 0.1.88.
    var osd = this.osd = S.group(root, { className: 'layer' });
    // Canvas PlayerAoVivoTV/PlayerFilmeTV: degradê escuro forte em cima e embaixo.
    S.el(osd, { x: 0, y: 0, w: 1920, h: 1080, css: 'background:linear-gradient(rgba(5,8,13,0.88) 0%,rgba(5,8,13,0.45) 14%,rgba(5,8,13,0) 28%,rgba(5,8,13,0) 34%,rgba(5,8,13,0.62) 56%,rgba(5,8,13,0.9) 76%,rgba(5,8,13,0.97) 100%)' });
    this.backLabel = S.el(osd, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.logo = S.el(osd, { x: 64, y: 664, w: 108, h: 72, visible: false, css: 'border-radius:12px;background:#141a26 center/contain no-repeat' });
    this.hint = S.label(osd, { x: 81, y: 43, w: 1400, h: 30, text: 'Voltar', size: 22, color: '0xAEB7C4FF' });
    // Relógio e, em filmes e episódios, "termina às" (redesign de TV).
    this.contentBadge = S.label(osd, { x: 1339, y: 43, w: 500, h: 30, text: '', size: 22, weight: 600, align: 'right', color: '0xEEF2F8FF' });
    this.nowPlaying = S.label(osd, { x: 81, y: 749, w: 1200, h: 28, text: 'Reproduzindo', size: 22, color: '0xB8C1CEFF' });
    this.title = S.label(osd, { x: 81, y: 786, w: 1600, h: 56, size: 46, weight: 700, css: 'letter-spacing:-0.02em' });
    this.liveGuideLabel = S.label(osd, { x: 81, y: 834, w: 900, h: 32, size: 25, weight: 600, visible: false });
    this.liveNextLabel = S.label(osd, { x: 939, y: 838, w: 900, h: 28, size: 20, align: 'right', color: '0x8C97A8FF', visible: false });
    this.timeline = S.el(osd, { x: 81, y: 874, w: 1758, h: 6, className: 'timeline', html: '<div class="fill" style="width:0"></div>' });
    this.timelineProgress = this.timeline.firstChild;
    this.timelineKnob = S.el(osd, { x: 70, y: 866, w: 23, h: 23, className: 'timeline-knob', visible: false });
    // Magic Remote: clicar na barra salta para aquele ponto.
    this.timeline.addEventListener('click', function (event) {
      if (!self.hasTimeline()) return;
      var box = self.timeline.getBoundingClientRect();
      if (!box.width) return;
      self.seekTarget = Math.max(0, Math.min(self.video.duration - 1, self.video.duration * (event.clientX - box.left) / box.width));
      self.setTimelineFocus(true);
      self.commitTimelineSeek();
      self.showOsd();
    });
    this.timeLabel = S.label(osd, { x: 81, y: 895, w: 600, h: 26, size: 20, weight: 600 });
    this.timeCenter = S.label(osd, { x: 660, y: 895, w: 600, h: 26, size: 20, align: 'center', color: '0x8C97A8FF' });
    this.timeRight = S.label(osd, { x: 1239, y: 895, w: 600, h: 26, size: 20, align: 'right', color: '0x8C97A8FF' });
    this.trackStatus = S.label(osd, { x: 0, y: 0, w: 1, h: 1, visible: false });
    this.trackPanelTitle = document.createElement('span');
    this.trackPanelValue = document.createElement('span');
    var defs = ['-10s', 'Pausar', '+10s', 'Áudio', 'Legendas', 'Fonte'];
    this.controlLabels = [];
    // 6º controle (só ao vivo com mais de uma fonte): troca de qualidade/fonte.
    for (var i = 0; i < 6; i++) {
      var control = S.el(osd, { x: 64 + i * 176, y: 958, w: 160, h: 56, className: 'osd-control' });
      S.setButton(control, '', defs[i]);
      (function (index) { control.addEventListener('click', function () { self.selectedControl = index; self.updateControlFocus(); self.runSelectedControl(); }); }(i));
      this.controlLabels.push(control);
    }
    S.show(this.controlLabels[5], false);
    // Ao vivo (redesign autoral): sem pausar nem avançar; ▲/▼ trocam de canal.
    this.zapHint = S.el(osd, { x: 64, y: 958, w: 260, h: 56, className: 'zap-hint', visible: false });
    var zapKeys = document.createElement('div'); zapKeys.className = 'zap-keys'; zapKeys.textContent = '▲\n▼';
    var zapText = document.createElement('span'); zapText.textContent = 'Trocar de canal';
    this.zapHint.appendChild(zapKeys); this.zapHint.appendChild(zapText);
    // 1.2.17 (igual ao Roku): ao lado, o botão da tecla de favoritar.
    this.favHint = S.el(osd, { x: 364, y: 958, w: 420, h: 56, className: 'zap-hint fav-hint', visible: false });
    // Lista de qualidade/fonte: OK em Fonte abre as opções logo acima do botão.
    this.sourcePanel = S.group(osd, { visible: false });
    this.sourcePanelBox = S.el(this.sourcePanel, { x: 944, y: 640, w: 400, className: 'source-panel' });
    this.sourcePanelArrow = S.el(this.sourcePanel, { x: 1010, y: 930, w: 28, h: 14, className: 'source-panel-arrow' });
    this.sourcePanelOpen = false; this.sourceFocus = 0;
    this.controls = S.label(osd, { x: 1256, y: 972, w: 600, h: 30, text: '←/→ selecionar   •   OK confirmar', size: 20, align: 'right', color: '0x8C97A8FF' });
    this.backLabel.addEventListener('click', function () { self.handleKey('back'); });
    this.nextPanel = S.group(root, { className: 'layer', visible: false });
    S.el(this.nextPanel, { x: 660, y: 420, w: 600, h: 176, css: 'border-radius:24px;background:rgba(16,21,31,0.95);border:2px solid rgba(127,178,255,0.35);box-shadow:0 30px 70px rgba(0,0,0,0.5)' });
    S.label(this.nextPanel, { x: 696, y: 448, w: 540, h: 30, text: 'Próximo episódio', size: 20, weight: 500, color: '0x8C97A8FF' });
    this.nextEpisodeHint = S.label(this.nextPanel, { x: 696, y: 492, w: 540, h: 80, size: 22, lineHeight: 30, color: '0xEEF2F8FF' });
    this.nextEpisodeHint.className += ' pre';

    this.content = null; this.selectedControl = 1; this.lastPersistedSecond = -30; this.liveRetries = 0;
    this.awaitingNextEpisode = false; this.subtitlesDisabled = false;
    this.osdTimer = new EP.Timer(5, false, function () { if (self.isPlaying() && !self.sourcePanelOpen) self.hideOsd(); });
    // Barra de tempo com foco (Android 2.17.48 / Roku 1.1.6): os toques se
    // acumulam num destino e o salto é aplicado 0,6 s depois do último.
    this.seekFocus = false; this.seekTarget = -1; this.seekPresses = 0; this.lastSeekPress = 0;
    this.seekTimer = new EP.Timer(0.6, false, function () { self.commitTimelineSeek(); });
    this.nextEpisodeTimer = new EP.Timer(6, false, function () { self.requestNextEpisode(); });
    this.retryTimer = new EP.Timer(2, false, function () { self.onRetryTimer(); });
    this.bindVideo(video);
    video.epPlayerBound = true;
    this.updateControlFocus();
  }

  PlayerView.prototype.isVisible = function () { return S.isVisible(this.root); };
  PlayerView.prototype.isPlaying = function () { return !this.video.paused && !this.video.ended && this.video.readyState > 2; };
  PlayerView.prototype.isLive = function () { return !!(this.content && this.content.liveQueue && this.content.liveQueue.length); };
  PlayerView.prototype.isCatchup = function () { return !!(this.content && this.content.catchupUrls && this.content.catchupUrls.length); };
  PlayerView.prototype.hasTimeline = function () { var d = this.video.duration; return !this.isLive() && isFinite(d) && d > 0; };

  /* Os eventos valem só para o <video> em uso: ao abrir a partir da prévia o
   * player assume o <video> da TV ao Vivo (swapVideo) e devolve o dele. */
  PlayerView.prototype.bindVideo = function (v) {
    var self = this;
    function on(name, fn) { v.addEventListener(name, function (e) { if (v === self.video) fn(e); }); }
    on('playing', function () { self.onPlaying(); });
    on('pause', function () { self.waitingAt = 0; if (!v.ended && !self.failed) { self.setPlayControl('Retomar'); self.showOsd(); } });
    on('waiting', function () {
      if (self.loadToken && self.loadToken.started && !self.userPaused && !v.seeking && Date.now() >= (self.seekGraceUntil || 0) && !self.waitingAt) self.waitingAt = Date.now();
      if (self.hint.textContent !== STALL_TEXT) self.hint.textContent = 'Carregando stream…';
      self.showOsd();
    });
    on('seeking', function () { if (self.nudgeSeek) return; self.seekGraceUntil = Date.now() + 8000; self.waitingAt = 0; });
    on('seeked', function () { if (self.nudgeSeek) { self.nudgeSeek = false; return; } self.seekGraceUntil = Date.now() + 8000; self.lastTime = v.currentTime; self.lastProgressAt = Date.now(); });
    on('timeupdate', function () { self.onPositionChanged(); });
    on('loadedmetadata', function () {
      if (!self.metaAt) self.metaAt = Date.now();
      self.refreshTrackStatus();
      // Retomada depois de travar: volta à última posição do filme/episódio.
      if (self.pendingSeek > 0) { try { v.currentTime = self.pendingSeek; } catch (_) {} self.pendingSeek = 0; }
    });
    on('ended', function () { self.onFinished(); });
    on('error', function () { self.hideOpeningCover(); self.onLoadError(self.loadToken, 'error'); });
  };

  PlayerView.prototype.showOpeningCover = function (content) {
    var art = !this.isLive() && !this.isCatchup() && content && content.cover;
    if (!art) { this.hideOpeningCover(); return; }
    this.openingArt.style.backgroundImage = 'url("' + EP.sizedImage(art, 'backdrop').replace(/"/g, '%22') + '")';
    this.openingTitle.textContent = content.title || '';
    S.show(this.openingCover, true);
    S.show(this.osd, false);
  };

  PlayerView.prototype.hideOpeningCover = function () {
    if (!this.openingCover || !S.isVisible(this.openingCover)) return;
    S.show(this.openingCover, false);
    this.openingArt.style.backgroundImage = 'none';
  };

  function twoDigits(n) { return (n < 10 ? '0' : '') + n; }
  function clockOf(date) { return twoDigits(date.getHours()) + ':' + twoDigits(date.getMinutes()); }

  PlayerView.prototype.updateClockBadge = function () {
    if (!this.contentBadge) return;
    var now = new Date(), text = clockOf(now), v = this.video;
    // Canvas: só o relógio no alto; "Termina às" vai para a linha do tempo.
    void v;
    this.contentBadge.textContent = text;
  };

  PlayerView.prototype.onPlaying = function () {
    var v = this.video;
    if (this.dnsPending && EP.Dns) { EP.Dns.markWorked(this.dnsPending.original, this.dnsPending.source); this.dnsPending = null; }
    this.hideOpeningCover();
    if (this.loadToken) this.loadToken.started = true;
    this.clearOpenTimeout();
    this.recordOpen(true);
    var now = Date.now();
    if (this.waitingAt) {
      if (now - this.waitingAt >= BUFFERING_REPORT_MS) tel(this, 'buffering', { duration_ms: now - this.waitingAt });
      this.waitingAt = 0;
    }
    // Recovery is confirmed by advancing video, not only a 'playing' signal.
    this.userPaused = false;
    if (this.isLive()) LF.remember(LF.formatOf(this.currentUrl)); // "Automático": lembra o que abriu
    if (this.hint.textContent === STALL_TEXT) this.hint.textContent = this.defaultHint();
    this.setPlayControl('Pausar');
    if (this.shouldRestorePosition && this.content.resumePosition > 0) {
      // O ponto salvo já foi aplicado no loadedmetadata (Roku 1.1.1: PlayStart).
      // Só se a TV ignorou aquele salto é que ele é feito aqui.
      if (v.currentTime < this.content.resumePosition - 5) { try { v.currentTime = this.content.resumePosition; } catch (_) {} }
      this.shouldRestorePosition = false;
      this.hint.textContent = 'Retomando de onde você parou.';
    } else if (/Carregando|Reconectando|Tentando/.test(this.hint.textContent)) this.hint.textContent = this.defaultHint();
    this.refreshTrackStatus();
    this.showOsd();
  };

  /* Tempo do clique até a imagem (Ajustes > Diagnóstico > Desempenho). */
  PlayerView.prototype.openKind = function () {
    var c = this.content || {};
    if (this.isLive() || this.isCatchup()) return 'live';
    return c.nextEpisode || /:episode:/.test(String(c.id || '')) ? 'series' : 'movies';
  };
  PlayerView.prototype.recordOpen = function (ok) {
    var mark = this.openMark;
    if (!mark) return;
    this.openMark = null;
    if (EP.Perf && EP.Perf.recordOpen) EP.Perf.recordOpen(mark.kind, ok ? new Date().getTime() - mark.at : -1, mark.adopted);
  };

  /* Troca o <video> do player pelo da prévia (que já está conectado ao canal)
   * e devolve o antigo, parado, para a TV ao Vivo usar como nova prévia. */
  PlayerView.prototype.swapVideo = function (el) {
    var old = this.video;
    if (!el || el === old) return null;
    if (!el.epPlayerBound) { this.bindVideo(el); el.epPlayerBound = true; }
    el.className = 'sg-video';
    el.style.cssText = 'left:0px;top:0px;width:1920px;height:1080px';
    old.parentNode.replaceChild(el, old);
    this.video = el;
    if (el.paused) { try { var a = el.play(); if (a && a.catch) a.catch(function () {}); } catch (_) {} }
    return old;
  };

  PlayerView.prototype.defaultHint = function () {
    return this.isLive() && !this.isCatchup() ? 'Voltar · Lista de canais' : 'Voltar';
  };

  /* content: { streamUrl, id, title, category, resumePosition, persistEnabled,
   *            skipIntroEnd, nextEpisode, liveQueue, liveIndex, liveGuide } */
  PlayerView.prototype.play = function (content) {
    if (EP.Telemetry) EP.Telemetry.endSession();
    this.content = content;
    if (EP.Telemetry) EP.Telemetry.startSession(this);
    this.seekGraceUntil = 0;
    this.waitingAt = 0; this.failSince = 0; this.stallSince = 0; this.metaAt = 0;
    S.show(this.root, true);
    this.cancelNextEpisode(false);
    this.title.textContent = content.title || '';
    var hasLogo = !!(content.logo && content.liveQueue && content.liveQueue.length);
    S.show(this.logo, hasLogo);
    if (hasLogo) S.setPoster(this.logo, content.logo);
    this.renderNowPlaying(content.liveQueue && content.liveQueue.length ? 'Ao vivo' : (content.nextEpisode ? 'Episódio' : 'Filme'));
    this.skipIntroAvailable = content.skipIntroEnd > 0;
    this.subtitlesDisabled = false;
    this.lastPersistedSecond = -30;
    this.shouldRestorePosition = content.resumePosition > 0;
    this.liveRetries = 0;
    this.seekTimer.stop(); this.seekTarget = -1; this.setTimelineFocus(false);
    this.rawCredentialTried = false;
    this.dnsTried = false; this.dnsPending = null;
    this.catchupIndex = 0;
    // Filme/episódio retomado começa direto no ponto salvo (antes de bufferizar
    // o início): o salto é feito no loadedmetadata, como o PlayStart do Roku.
    this.pendingSeek = !this.isLive() && content.resumePosition > 0 ? content.resumePosition : 0;
    this.userPaused = false;
    this.lastGoodPosition = content.resumePosition || 0;
    this.retryTimer.stop();
    this.closeSourcePanel();
    this.selectedControl = this.keepSourceFocus && this.hasSources() ? 5 : 1; this.keepSourceFocus = false;
    this.renderSourceControl(); this.renderFavoriteControl(); this.updateControlFocus();
    if (P.isBlockedItem(content.category, content.id)) {
      this.stopVideo();
      this.hint.textContent = 'Conteúdo protegido. Valide o PIN em Ajustes para assistir.';
      this.showOsd();
      return;
    }
    var url = content.streamUrl;
    if (this.isCatchup()) { url = content.catchupUrls[0]; this.renderNowPlaying('Revendo'); }
    else if (this.isLive()) url = LF.apply(url);
    var adopted = !!content.adoptedUrl && content.adoptedUrl === url;
    this.openMark = { kind: this.openKind(), at: content.requestedAt || new Date().getTime(), adopted: adopted };
    if (adopted) this.continueAdopted(url); else this.load(url);
    this.startWatchdog();
    this.hint.textContent = this.defaultHint();
    if (this.isLive()) this.renderLiveGuide(); else { S.show(this.liveGuideLabel, false); S.show(this.liveNextLabel, false); }
    this.updateTimeline();
    this.showOsd();
    this.showOpeningCover(content);
  };

  PlayerView.prototype.load = function (url) {
    var v = this.video;
    // DNS seguro: servidor que já precisou do IP abre direto pelo IP (EP.Dns).
    if (EP.Dns) url = EP.Dns.cachedUrl(url);
    this.currentUrl = url;
    this.loadAt = Date.now(); this.waitingAt = 0;
    // Libera o decoder da TV antes de trocar a fonte: pause, sem src, load().
    try { v.pause(); } catch (_) {}
    v.removeAttribute('src');
    while (v.firstChild) v.removeChild(v.firstChild);
    try { v.load(); } catch (_) {}
    var source = document.createElement('source'), self = this, token = this.loadToken = {};
    source.src = url;
    // Com <source>, a falha chega no próprio <source> (o <video> não dispara 'error').
    source.addEventListener('error', function () { self.onLoadError(token, 'error'); });
    var mime = F.mimeForUrl(url);
    if (mime && mime !== 'video/mp2t' && mime !== 'video/x-matroska') source.type = mime;
    v.appendChild(source);
    try { v.load(); } catch (_) {}
    var attempt = v.play();
    if (attempt && attempt.catch) attempt.catch(function () {});
    this.armOpenTimeout(token);
  };

  /* Vídeo vindo da prévia: mesma conexão, sem recarregar. */
  PlayerView.prototype.continueAdopted = function (url) {
    var v = this.video, token = this.loadToken = {};
    this.currentUrl = url;
    if (!v.paused && v.readyState > 2) { this.onPlaying(); return; }
    this.armOpenTimeout(token);
  };

  PlayerView.prototype.clearOpenTimeout = function () {
    if (this.openTimer) clearTimeout(this.openTimer);
    this.openTimer = null;
  };

  PlayerView.prototype.armOpenTimeout = function (token) {
    var self = this;
    this.clearOpenTimeout();
    this.openTimer = setTimeout(function () {
      self.openTimer = null;
      if (!self.content || token !== self.loadToken || token.failed || token.started) return;
      var v = self.video;
      if (v.currentTime > 0.5 && !v.paused) { token.started = true; return; }
      // Pausado pelo usuário ou app em segundo plano: espera de novo.
      var hidden = typeof document.visibilityState === 'string' && document.visibilityState !== 'visible';
      if (self.userPaused || hidden) { self.armOpenTimeout(token); return; }
      self.onLoadError(token, 'timeout');
    }, this.openTimeoutMs());
  };

  PlayerView.prototype.openTimeoutMs = function () {
    if (!this.isLive()) return OPEN_VOD_MS;
    return !this.isCatchup() && this.liveRetries === 0 && !LF.preferred() ? OPEN_LIVE_FIRST_MS : OPEN_LIVE_MS;
  };

  /* Linha acima do título: "● Ao vivo  101 · Filmes" ou "Filme · Categoria". */
  PlayerView.prototype.renderNowPlaying = function (kind) {
    var c = this.content || {}, node = this.nowPlaying;
    node.textContent = '';
    if (kind === 'Ao vivo') {
      var live = document.createElement('span');
      live.style.cssText = 'color:#EEF2F8;font-weight:600;margin-right:14px';
      live.innerHTML = '<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:#FF5A5F;margin-right:9px;vertical-align:2px"></span>';
      live.appendChild(document.createTextNode('Ao vivo'));
      node.appendChild(live);
      var number = c.liveQueue && c.liveIndex >= 0 ? (c.liveIndex + 1) : '';
      node.appendChild(document.createTextNode([number, c.category].filter(function (x) { return !!x; }).join(' · ')));
      return;
    }
    node.textContent = [kind, c.category].filter(function (x) { return !!x; }).join(' · ');
  };

  /* Ao vivo: programa atual (à esquerda) e "A seguir · 19:30 Título" (à direita). */
  PlayerView.prototype.renderLiveGuide = function () {
    var guide = this.content && this.content.liveGuide;
    if (!this.isLive() || !guide || !guide.now) { S.show(this.liveGuideLabel, false); S.show(this.liveNextLabel, false); return; }
    this.liveGuideLabel.textContent = guide.now.title || '';
    this.liveNextLabel.textContent = guide.next ? 'A seguir · ' + G.programmeLabel(guide.next, ' ') : '';
    S.show(this.liveGuideLabel, true);
    S.show(this.liveNextLabel, !!guide.next);
  };

  PlayerView.prototype.setLiveGuide = function (guide) {
    if (!this.content) return;
    this.content.liveGuide = guide;
    if (S.isVisible(this.osd)) this.renderLiveGuide();
  };

  /* Uma falha por carregamento, venha do <video> ou do <source>. */
  PlayerView.prototype.onLoadError = function (token, reason) {
    this.hideOpeningCover();
    if (!token || token !== this.loadToken || token.failed) return;
    token.failed = true;
    var now = Date.now();
    if (!this.failSince) this.failSince = this.loadAt || now;
    tel(this, 'open_fail', { duration_ms: now - (this.loadAt || now), attempt: this.liveRetries, detail: (reason || 'error') + (this.hasStarted ? ' depois de tocar' : '') });
    this.onError();
  };

  PlayerView.prototype.onError = function () {
    if (!this.content) return;
    var self = this;
    if (this.isCatchup()) {
      // Próximo formato de catch-up; sem cair para o ao vivo.
      if (this.catchupIndex < this.content.catchupUrls.length - 1) {
        this.catchupIndex++;
        this.hint.textContent = 'Tentando outro formato para rever…';
        this.load(this.content.catchupUrls[this.catchupIndex]);
        return;
      }
      this.showFatal('Este programa não está disponível para rever.');
      return;
    }
    // Canal que nunca abriu, já tentado nos dois formatos: próxima fonte do mesmo canal.
    if (this.hasSources() && !this.hasStarted && this.liveRetries >= 1) {
      var tried = this.content.triedSources || {};
      tried[this.content.id] = true;
      var next = EP.ChannelGroups.nextUntried(this.content.sources, this.content.id, tried);
      if (next) {
        this.hint.textContent = 'Esta fonte não abriu. Tentando outra fonte…';
        this.showOsd();
        tel(this, 'source_switch', { attempt: this.liveRetries, detail: String(next.title || next.name || '') });
        this.events.emit('sourceRequested', { item: next, tried: tried });
        return;
      }
    }
    if (this.isLive() && this.liveRetries < 3) {
      this.liveRetries++;
      this.hint.textContent = 'Reconectando ao canal… (' + this.liveRetries + '/3)';
      this.showOsd();
      this.retryTimer.start();
      return;
    }
    // Última tentativa: usuário e senha sem codificação na URL (painéis que não
    // aceitam %40, %2B etc.). Só uma vez por conteúdo.
    // DNS seguro: o DNS da operadora pode não estar encontrando o servidor.
    // Uma vez por conteúdo, pergunta o IP (Google, Cloudflare ou Portal) e
    // abre o mesmo endereço pelo IP. A conexão continua saindo da TV.
    if (!this.dnsTried && EP.Dns && EP.Dns.eligible(this.currentUrl) && !EP.Dns.shouldUseIp(this.currentUrl)) {
      this.dnsTried = true;
      var original = this.currentUrl, content = this.content;
      this.hint.textContent = 'Tentando pelo DNS seguro…';
      this.showOsd();
      EP.Dns.rewrite(original).then(function (r) {
        if (self.content !== content) return;
        if (!r) { self.onError(); return; }
        self.dnsPending = { original: original, source: r.source };
        self.load(r.url);
      });
      return;
    }
    var raw = !this.rawCredentialTried && F.rawCredentialVariant(this.currentUrl);
    if (raw) {
      this.rawCredentialTried = true;
      this.hint.textContent = 'Tentando outro endereço do servidor…';
      this.load(raw);
      return;
    }
    this.showFatal('Não foi possível reproduzir este conteúdo. Tente novamente.');
  };

  /* Tela de erro: a OSD fica visível com o controle "Tentar" em foco. */
  PlayerView.prototype.showFatal = function (message) {
    var self = this;
    this.stopWatchdog();
    this.failed = true;
    this.recordOpen(false);
    tel(this, 'fatal', { attempt: Math.max(this.liveRetries || 0, this.stallRetries || 0), detail: message });
    this.hint.textContent = message;
    // Filme/episódio: OK continua do último ponto que tocou (lastGoodPosition).
    S.setButton(this.controlLabels[1], '', !this.isLive() && !this.isCatchup() && this.lastGoodPosition > 5 ? 'Continuar' : 'Tentar');
    this.selectedControl = 1; this.updateControlFocus();
    this.showOsd();
    setTimeout(function () { self.osdTimer.stop(); }, 0);
  };

  /* ---------- retomada automática quando o vídeo trava ----------
   * Um único setInterval de 4 s enquanto o player está aberto. Conta como
   * travado quando currentTime não avança por 20 s (ao vivo) ou 30 s (filme),
   * sem pausa do usuário e com a tela visível. Só é armado depois que o vídeo
   * começou a avançar: servidor lento na abertura não é reiniciado em ciclo
   * (a falha de abertura continua tratada pelos eventos de erro). */
  PlayerView.prototype.startWatchdog = function () {
    var self = this;
    this.stopWatchdog();
    this.failed = false;
    this.stallRetries = 0;
    this.nudgeAt = 0; this.nudgeSeek = false;
    this.hasStarted = false;
    this.lastTime = -1;
    this.lastProgressAt = Date.now();
    this.watchdog = setInterval(function () { self.watchTick(); }, WATCH_MS);
  };

  PlayerView.prototype.stopWatchdog = function () {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = null;
  };

  /* Solta a conexão travada agora e abre de novo depois de `wait` ms. */
  function reloadAfter(view, wait) {
    var v = view.video, url = view.currentUrl, content = view.content;
    if (view.stopVideo) view.stopVideo();
    if (view.reloadTimer) clearTimeout(view.reloadTimer);
    view.reloadTimer = setTimeout(function () {
      view.reloadTimer = null;
      if (view.content !== content || view.failed || v !== view.video) return;
      view.load(url);
    }, wait);
  }

  PlayerView.prototype.watchTick = function () {
    var v = this.video, now = Date.now();
    if (!this.content || this.failed || this.awaitingNextEpisode) { this.lastProgressAt = now; return; }
    // Esperando a reconexão agendada: não conta como travado de novo.
    if (this.reloadTimer) { this.lastProgressAt = now; this.lastTime = -1; return; }
    var hidden = typeof document.visibilityState === 'string' && document.visibilityState !== 'visible';
    var seeking = v.seeking && !this.nudgeSeek; // o micro-salto do destravar não é busca do usuário
    if (this.userPaused || v.ended || hidden || seeking || now < (this.seekGraceUntil || 0)) { this.lastProgressAt = now; this.lastTime = v.currentTime; return; }
    // 1ª leitura depois de abrir/reconectar: só marca a posição. Após uma
    // reconexão o ao vivo recomeça perto de 0, então não comparamos com a
    // posição de antes (isso dava "O sinal não voltou" com o canal tocando).
    if (this.lastTime < 0) { this.lastTime = v.currentTime; this.lastProgressAt = now; return; }
    if (v.currentTime > this.lastTime + 0.25) {
      if (this.stallRetries && this.hint.textContent === STALL_TEXT) this.hint.textContent = this.defaultHint();
      if (this.stallRetries || this.failSince || this.nudgeAt) tel(this, 'recovered', { duration_ms: now - (this.stallSince || this.failSince || now), attempt: Math.max(this.stallRetries || 0, this.liveRetries || 0), detail: this.stallRetries ? 'stall' : this.nudgeAt ? 'nudge' : 'open' });
      this.failSince = 0; this.liveRetries = 0;
      this.nudgeAt = 0; this.nudgeSeek = false;
      this.stallSince = 0;
      this.hasStarted = true;
      this.lastTime = v.currentTime;
      this.lastProgressAt = now;
      this.stallRetries = 0; // voltou a avançar
      if (!this.isLive() && v.currentTime > 1) this.lastGoodPosition = v.currentTime;
      return;
    }
    if (!this.hasStarted) { this.lastProgressAt = now; return; }
    var threshold = this.isLive() ? STALL_LIVE_MS : STALL_VOD_MS;
    // Earlier retry only when native video confirms starvation. Unknown buffers
    // and decoded data retain the conservative timeout.
    var ahead = EP.Telemetry && EP.Telemetry.bufferMs ? EP.Telemetry.bufferMs(v) : null;
    // Parado com vídeo já baixado: destrava no lugar, uma vez por travamento.
    if (!this.nudgeAt && !v.paused && v.readyState >= 2 && ahead !== null && ahead >= NUDGE_BUFFER_MS && now - this.lastProgressAt >= NUDGE_MS) {
      this.nudgeAt = now;
      if (!this.stallSince) this.stallSince = this.lastProgressAt;
      this.nudgeSeek = true;
      try { v.currentTime = v.currentTime + 0.1; } catch (_) { this.nudgeSeek = false; }
      try { var resumed = v.play && v.play(); if (resumed && resumed.catch) resumed.catch(function () {}); } catch (_) {}
      return;
    }
    var starved = !v.paused && ahead !== null && ahead <= 500 && (v.readyState < 3 || v.networkState === 1 || v.networkState === 3);
    if (starved) threshold = this.isLive() ? STARVED_LIVE_MS : STARVED_VOD_MS;
    var nudgeFailed = this.nudgeAt && now - this.nudgeAt >= NUDGE_GIVEUP_MS;
    if (!nudgeFailed && now - this.lastProgressAt < threshold) return;
    if (this.stallRetries >= STALL_RETRIES) { this.showFatal('O sinal não voltou. Confira a internet e tente de novo.'); return; }
    this.stallRetries++;
    if (!this.stallSince) this.stallSince = this.lastProgressAt;
    tel(this, 'stall', { duration_ms: now - this.lastProgressAt, attempt: this.stallRetries });
    this.lastProgressAt = now;
    this.hint.textContent = STALL_TEXT;
    this.showOsd();
    this.osdTimer.stop();
    this.pendingSeek = this.isLive() ? 0 : Math.max(this.lastGoodPosition || 0, this.lastTime || 0);
    this.lastTime = -1;
    this.nudgeSeek = false; this.nudgeAt = 0;
    var waits = this.isLive() ? RELOAD_WAIT_LIVE : RELOAD_WAIT_VOD;
    reloadAfter(this, waits[Math.min(this.stallRetries, waits.length) - 1]);
  };

  PlayerView.prototype.onRetryTimer = function () {
    if (!this.isLive() || !this.content) return;
    // No "Automático", a 1ª reconexão troca HLS <-> TS do mesmo canal Xtream;
    // o formato que abrir fica lembrado para a lista. A escolha manual vence.
    var alternative = this.liveRetries === 1 && LF.mode() === 'auto' ? (LF.alternative(this.currentUrl) || F.hlsAlternative(this.currentUrl)) : '';
    if (alternative && EP.Telemetry) tel(this, 'format_switch', { attempt: this.liveRetries, detail: 'para ' + EP.Telemetry.formatOf(alternative) });
    this.load(alternative || this.currentUrl);
  };

  PlayerView.prototype.onFinished = function () {
    if (this.isLive() && this.liveRetries < 3) { this.onError(); return; }
    this.persistProgress(true);
    var next = this.content && this.content.nextEpisode;
    if (next && next.url) {
      this.osdTimer.stop();
      this.awaitingNextEpisode = true;
      S.show(this.nextPanel, true);
      this.nextEpisodeHint.textContent = 'A seguir: ' + next.title + '\nOK iniciar agora  •  ' + EP.OPTIONS_LABEL + ' cancelar';
      this.hint.textContent = 'Próximo episódio em 6 segundos.';
      this.showOsd();
      this.nextEpisodeTimer.start();
      return;
    }
    this.hint.textContent = 'Reprodução concluída.';
    this.showOsd();
  };

  PlayerView.prototype.onPositionChanged = function () {
    if (EP.Telemetry && this.content) EP.Telemetry.progress(this);
    // 'timeupdate' chega ~4x/s: com os controles ocultos não redesenha a barra
    // (showOsd atualiza ao reaparecer).
    if (this.osdVisible) this.updateTimeline();
    this.updateSkipIntroHint();
    var pos = this.video.currentTime;
    if (pos - this.lastPersistedSecond >= 30) this.persistProgress(false);
  };

  PlayerView.prototype.updateSkipIntroHint = function () {
    if (!this.skipIntroAvailable || !this.content) return;
    if (this.video.currentTime >= this.content.skipIntroEnd) { this.skipIntroAvailable = false; return; }
    var text = EP.OPTIONS_LABEL + ': pular abertura  •  OK: controles  •  Voltar: sair';
    if (this.hint.textContent !== text) this.hint.textContent = text;
  };

  PlayerView.prototype.handleKey = function (key) {
    if (this.awaitingNextEpisode) {
      if (key === 'OK') this.requestNextEpisode();
      else if (key === 'options' || key === 'back') this.cancelNextEpisode(true);
      return true;
    }
    if (this.sourcePanelOpen) {
      if (key === 'up' || key === 'channelUp') { this.moveSourceFocus(-1); return true; }
      if (key === 'down' || key === 'channelDown') { this.moveSourceFocus(1); return true; }
      if (key === 'OK') { this.pickSource(); return true; }
      if (key === 'back' || key === 'left' || key === 'right' || key === 'options') { this.closeSourcePanel(); this.showOsd(); return true; }
      this.closeSourcePanel();
    }
    if (key === 'play' || key === 'pause') { this.togglePlayPause(key); return true; }
    if (key === 'stop') { this.close(); return true; }
    if (key === 'rev' || key === 'fwd') {
      var dir = key === 'fwd' ? 1 : -1;
      if (this.hasTimeline() && !this.failed) this.stepTimeline(dir); else { this.seekBy(dir * 10); this.showOsd(); }
      return true;
    }
    // Android 2.17.30 / Roku 1.1.1: com os controles na tela, Voltar primeiro
    // fecha os controles; com a tela limpa, Voltar sai do player. Na tela de
    // erro ou sem vídeo carregado, Voltar sai direto.
    if (key === 'back') {
      if (S.isVisible(this.osd) && !this.failed && this.hasSource()) { this.hideOsd(); return true; }
      this.close();
      return true;
    }
    // Barra de tempo (Android 2.17.48): em filmes e episódios, com a tela limpa
    // ou com o foco na barra, ◀/▶ voltam e avançam direto, com aceleração.
    var osdOn = S.isVisible(this.osd), timeline = this.hasTimeline() && !this.failed;
    if ((key === 'left' || key === 'right') && timeline && (this.seekFocus || !osdOn)) { this.stepTimeline(key === 'right' ? 1 : -1); return true; }
    if (key === 'up' && timeline && osdOn && !this.seekFocus) { this.setTimelineFocus(true); this.showOsd(); return true; }
    if (key === 'down' && this.seekFocus) { this.commitTimelineSeek(); this.setTimelineFocus(false); this.showOsd(); return true; }
    if (key === 'OK' && this.seekFocus && osdOn) {
      if (this.seekTarget >= 0) this.commitTimelineSeek(); else this.togglePlayPause('play');
      this.showOsd();
      return true;
    }
    if (key === 'left' || key === 'right') {
      // Navega na ordem em que os botões aparecem (canvas: play, −10, +10, …).
      var order = this.controlOrder(), pos = order.indexOf(this.selectedControl);
      if (pos === -1) pos = 0;
      pos = Math.max(0, Math.min(order.length - 1, pos + (key === 'right' ? 1 : -1)));
      this.selectedControl = order[pos];
      this.updateControlFocus(); this.showOsd(); return true;
    }
    if ((key === 'up' || key === 'channelUp') && this.isLive()) { this.switchLiveChannel(-1); return true; }
    if ((key === 'down' || key === 'channelDown') && this.isLive()) { this.switchLiveChannel(1); return true; }
    if (key === 'options' && this.skipIntroAvailable && this.video.currentTime < this.content.skipIntroEnd) {
      try { this.video.currentTime = this.content.skipIntroEnd; } catch (_) {}
      this.skipIntroAvailable = false;
      this.hint.textContent = 'Abertura pulada.';
      this.showOsd();
      return true;
    }
    if (key === 'options' && this.isLive()) {
      this.toggleLiveFavorite();
      this.showOsd();
      return true;
    }
    if (key === 'OK') { if (S.isVisible(this.osd)) this.runSelectedControl(); else this.showOsd(); return true; }
    this.showOsd();
    this.refreshTrackStatus();
    return true;
  };

  PlayerView.prototype.hasSource = function () { return !!this.video.querySelector('source'); };

  PlayerView.prototype.close = function () {
    if (EP.Telemetry) EP.Telemetry.endSession();
    this.persistProgress(false);
    this.stopPlayback();
    S.show(this.root, false);
    this.events.emit('closeRequested');
  };

  PlayerView.prototype.requestNextEpisode = function () {
    if (!this.awaitingNextEpisode) return;
    this.nextEpisodeTimer.stop();
    this.awaitingNextEpisode = false;
    S.show(this.nextPanel, false);
    if (this.content && this.content.nextEpisode) this.events.emit('nextEpisodeRequested', this.content.nextEpisode);
  };

  PlayerView.prototype.cancelNextEpisode = function (showMessage) {
    this.nextEpisodeTimer.stop();
    this.awaitingNextEpisode = false;
    S.show(this.nextPanel, false);
    if (showMessage) {
      if (this.content) this.content.nextEpisode = null;
      this.hint.textContent = 'Próximo episódio cancelado.';
      this.showOsd();
    }
  };

  PlayerView.prototype.switchLiveChannel = function (delta) {
    var c = this.content;
    var next = Math.max(0, Math.min(c.liveQueue.length - 1, c.liveIndex + delta));
    if (next === c.liveIndex) { this.hint.textContent = 'Não há outro canal nesta direção.'; this.showOsd(); return; }
    this.events.emit('channelRequested', { item: c.liveQueue[next], index: next });
  };

  PlayerView.prototype.showOsd = function () {
    this.layoutControls();
    // Com a capa da abertura na tela, os controles esperam o primeiro quadro.
    if (this.openingCover && S.isVisible(this.openingCover)) return;
    this.osdVisible = true;
    this.updateClockBadge();
    S.show(this.osd, true);
    if (this.seekFocus && !this.hasTimeline()) this.setTimelineFocus(false);
    this.refreshControlsHint();
    if (this.content) this.updateTimeline();
    if (this.isLive()) this.renderLiveGuide();
    if (this.awaitingNextEpisode) S.show(this.nextPanel, true);
    if (this.isPlaying()) this.osdTimer.start(); else this.osdTimer.stop();
  };

  PlayerView.prototype.hideOsd = function () {
    this.closeSourcePanel();
    this.osdTimer.stop();
    this.commitTimelineSeek();
    this.setTimelineFocus(false);
    this.osdVisible = false;
    S.show(this.osd, false);
    S.show(this.nextPanel, false);
  };

  /* Passo de 10 s; apertando seguido (até 0,7 s entre toques) vira ×3 a
   * partir do 4º toque e ×6 a partir do 7º. */
  PlayerView.timelineStepSeconds = function (presses) { return 10 * (presses >= 7 ? 6 : presses >= 4 ? 3 : 1); };

  PlayerView.prototype.stepTimeline = function (direction) {
    var now = Date.now(), v = this.video;
    // Trocar de direção recomeça no passo menor (para corrigir o ponto com precisão).
    this.seekPresses = this.seekPresses > 0 && now - this.lastSeekPress <= 700 && direction === this.seekDirection ? this.seekPresses + 1 : 1;
    this.lastSeekPress = now;
    this.seekDirection = direction;
    if (this.seekTarget < 0) this.seekTarget = v.currentTime || 0;
    var target = this.seekTarget + direction * PlayerView.timelineStepSeconds(this.seekPresses);
    this.seekTarget = Math.max(0, Math.min(v.duration - 1, target));
    this.setTimelineFocus(true);
    this.showOsd();
    this.seekTimer.start();
  };

  PlayerView.prototype.commitTimelineSeek = function () {
    this.seekTimer.stop();
    if (this.seekTarget < 0) return;
    var target = this.seekTarget;
    this.seekTarget = -1;
    this.seekGraceUntil = Date.now() + 8000; this.waitingAt = 0;
    try { this.video.currentTime = target; } catch (_) {}
    if (S.isVisible(this.osd) && this.content) this.updateTimeline();
  };

  PlayerView.prototype.setTimelineFocus = function (focused) {
    this.seekFocus = !!focused;
    if (this.timeline.classList) this.timeline.classList.toggle('focused', this.seekFocus);
    S.show(this.timelineKnob, this.seekFocus || this.hasTimeline()); // canvas: bolinha sempre visível em filmes
    for (var i = 0; i < this.controlLabels.length; i++) S.focus(this.controlLabels[i], !this.seekFocus && i === this.selectedControl);
    this.refreshControlsHint();
  };

  PlayerView.prototype.refreshControlsHint = function () {
    this.controls.textContent = this.seekFocus ? '←/→ voltar e avançar   •   ▼ botões'
      : this.hasTimeline() ? '←/→ selecionar   •   ▲ barra de tempo   •   OK confirmar'
      : '←/→ selecionar   •   OK confirmar';
  };

  PlayerView.prototype.hasSources = function () {
    var c = this.content;
    return !!(c && this.isLive() && !this.isCatchup() && c.sources && c.sources.length > 1);
  };

  PlayerView.prototype.lastControl = function () { return this.hasSources() ? 5 : 4; };
  /* Ao vivo sem erro: só Áudio, Legendas e Fonte (sem −10s, Pausar e +10s).
   * Na tela de erro o "Tentar" volta a aparecer. Rever programa mantém tudo. */
  PlayerView.prototype.liveNoSeek = function () { return this.isLive() && !this.isCatchup() && !this.failed; };
  PlayerView.prototype.firstControl = function () { return this.liveNoSeek() ? 3 : 0; };
  /* Botões do canvas: filme = play, −10, +10 (redondos) à esquerda e Áudio,
   * Legendas à direita; ao vivo = dica ▲▼ à esquerda e Áudio, Legendas, Fonte
   * à direita. Na tela de erro os três da esquerda viram pílulas ("Tentar"). */
  var ROUND = 75, PILL_H = 64, RIGHT_EDGE = 1839;
  /* Voltar/avançar 10 s: seta circular (desenho simples, sem fonte de ícones). */
  function SKIP_SVG(forward) {
    var t = forward ? 'scale(-1,1) translate(-24,0)' : '';
    return '<span class="icon" style="width:30px;height:30px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g transform="' + t + '"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4.5h4.5"/></g></svg></span>';
  }
  // Canvas: "Áudio e legendas", "1x" (filmes) ou coração (ao vivo) e Fonte.
  var PILL_W = { 3: 268, 4: 120, 5: 210 };
  var SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  function pillWidth(view, k) { return k === 4 && view.liveNoSeek() ? 64 : PILL_W[k]; }

  PlayerView.prototype.controlOrder = function () {
    // Canvas: ao vivo "Áudio e legendas", Fonte e coração; filmes com "1x".
    if (this.liveNoSeek()) return this.hasSources() ? [3, 5, 4] : [3, 4];
    var order = [1, 0, 2, 3, 4];
    if (this.hasSources()) order.push(5);
    return order;
  };

  PlayerView.prototype.setPlayControl = function (state) {
    this.playState = state;
    var c = this.controlLabels[1];
    if (state === 'Tentar' || this.failed) S.setButton(c, '', 'Tentar');
    else S.setButton(c, state === 'Retomar' ? 'play' : 'pause', '');
    c.setAttribute('aria-label', state);
  };

  PlayerView.prototype.layoutControls = function () {
    if (!this.zapHint) return;
    var live = this.liveNoSeek(), first = this.firstControl(), failed = !!this.failed;
    var rowY = live ? 958 : 947, i;
    S.show(this.zapHint, live);
    S.move(this.zapHint, 81, 958);
    // Esquerda: −10 / play / +10.
    var leftX = 81;
    var leftOrder = [1, 0, 2];
    for (i = 0; i < 3; i++) {
      var idx = leftOrder[i], c = this.controlLabels[idx];
      S.show(c, idx >= first);
      if (idx < first) continue;
      var round = !failed;
      S.toggle(c, 'round-ctl', round);
      c.style.width = (round ? ROUND : 150) + 'px';
      c.style.height = (round ? ROUND : PILL_H) + 'px';
      S.move(c, leftX, round ? rowY : rowY + 6);
      leftX += (round ? ROUND : 150) + 12;
    }
    if (!failed) {
      this.controlLabels[0].innerHTML = SKIP_SVG(false); this.controlLabels[2].innerHTML = SKIP_SVG(true);
      if (!this.controlLabels[1].querySelector || !this.controlLabels[1].querySelector('.icon')) this.setPlayControl(this.playState && this.playState !== 'Tentar' ? this.playState : 'Pausar');
    } else { S.setButton(this.controlLabels[0], '', '−10s'); S.setButton(this.controlLabels[2], '', '+10s'); }
    S.setButton(this.controlLabels[3], 'subtitles', 'Áudio e legendas');
    if (live) S.setButton(this.controlLabels[4], 'heart', '');
    else S.setButton(this.controlLabels[4], 'speed', this.speedLabel());
    S.toggle(this.controlLabels[4], 'fav-on', live && !!this.content && this.isLiveFavorite());
    this.renderFavHint();
    // A dica de teclas antiga não existe no canvas.
    if (this.controls) this.controls.style.visibility = 'hidden';
    // Direita: Áudio, Legendas e (ao vivo com fontes) Fonte, alinhados à margem.
    var right = live ? [3].concat(this.hasSources() ? [5] : []).concat([4]) : [3, 4].concat(this.hasSources() ? [5] : []), x = RIGHT_EDGE, pillY = live ? rowY : rowY + 6;
    for (i = right.length - 1; i >= 0; i--) {
      var k = right[i], el = this.controlLabels[k];
      x -= pillWidth(this, k);
      el.style.width = pillWidth(this, k) + 'px'; el.style.height = PILL_H + 'px';
      S.move(el, x, pillY);
      if (k === 5) {
        // A lista de qualidade abre logo acima do botão Fonte.
        if (this.sourcePanelBox) this.sourcePanelBox.style.left = (x + PILL_W[5] - 400) + 'px';
        if (this.sourcePanelArrow) S.move(this.sourcePanelArrow, x + PILL_W[5] / 2 - 14, pillY - 28);
      }
      x -= 12;
    }
    // Textos acima dos botões (posições do canvas).
    if (live) {
      S.move(this.nowPlaying, 81, 721); S.move(this.title, 81, 761);
      S.move(this.timeline, 81, 882); S.move(this.timeLabel, 81, 900); S.move(this.timeCenter, 660, 900); S.move(this.timeRight, 1239, 900);
    } else {
      S.move(this.nowPlaying, 81, 749); S.move(this.title, 81, 786);
      S.move(this.timeline, 81, 874); S.move(this.timeLabel, 81, 895); S.move(this.timeCenter, 660, 895); S.move(this.timeRight, 1239, 895);
    }
    this.timeLabel.style.color = live ? '#8C97A8' : '#EEF2F8';
    this.timeLabel.style.fontWeight = live ? '400' : '600';
    if (this.selectedControl < first) this.selectedControl = first;
    if (this.controlOrder().indexOf(this.selectedControl) === -1) this.selectedControl = this.controlOrder()[0];
  };

  /* Botão Fonte: "FHD 1/3" (qualidade da fonte atual e posição). */
  PlayerView.prototype.renderSourceControl = function () {
    var many = this.hasSources();
    S.show(this.controlLabels[5], many);
    if (!many) { if (this.selectedControl > 4) this.selectedControl = 4; return; }
    var sources = this.content.sources, labels = EP.ChannelGroups.sourceLabels(sources), index = 0;
    for (var i = 0; i < sources.length; i++) if (sources[i].id === this.content.id) { index = i; break; }
    S.setButton(this.controlLabels[5], 'live', labels[index] + ' · ' + (index + 1) + '/' + sources.length);
  };

  PlayerView.prototype.sourceIndex = function () {
    var sources = this.content.sources;
    for (var i = 0; i < sources.length; i++) if (sources[i].id === this.content.id) return i;
    return 0;
  };

  /* Painel de opções acima do botão: 'source' (qualidade), 'tracks' (áudio e
   * legendas) ou 'speed' (velocidade). Mesmo visual da lista de qualidade. */
  PlayerView.prototype.speedLabel = function () {
    var r = (this.video && this.video.playbackRate) || 1;
    return String(r).replace('.', ',') + 'x';
  };

  PlayerView.prototype.optionRows = function (mode) {
    var v = this.video, rows = [], i;
    if (mode === 'speed') {
      var rate = v.playbackRate || 1;
      for (i = 0; i < SPEEDS.length; i++) rows.push({ label: String(SPEEDS[i]).replace('.', ',') + 'x', current: Math.abs(SPEEDS[i] - rate) < 0.01, value: SPEEDS[i] });
      return rows;
    }
    var a = audioTracks(v);
    if (a && a.length > 1) for (i = 0; i < a.length; i++) rows.push({ label: 'Áudio · ' + trackName(a[i], i), current: !!a[i].enabled, kind: 'audio', index: i });
    var t = textTracks(v), showing = -1;
    for (i = 0; i < t.length; i++) if (t[i].mode === 'showing') showing = i;
    if (t.length) {
      rows.push({ label: 'Legendas · Desativadas', current: showing < 0, kind: 'text', index: -1 });
      for (i = 0; i < t.length; i++) rows.push({ label: 'Legendas · ' + trackName(t[i], i), current: i === showing, kind: 'text', index: i });
    }
    return rows;
  };

  PlayerView.prototype.openOptionPanel = function (mode) {
    var rows = this.optionRows(mode);
    if (!rows.length) { this.hint.textContent = 'Não há outras faixas de áudio nem legendas neste stream.'; this.showOsd(); return; }
    this.panelMode = mode;
    this.optionList = rows;
    this.sourcePanelOpen = true;
    this.sourceFocus = 0;
    for (var i = 0; i < rows.length; i++) if (rows[i].current) this.sourceFocus = i;
    this.placeOptionPanel(mode === 'speed' ? 4 : 3);
    this.renderSourcePanel();
    S.show(this.sourcePanel, true);
    this.showOsd();
    this.osdTimer.stop();
  };

  /* Põe o painel acima do botão que o abriu (a Fonte usa a posição do layout). */
  PlayerView.prototype.placeOptionPanel = function (k) {
    var el = this.controlLabels[k];
    if (!el || !this.sourcePanelBox) return;
    var left = parseInt(el.style.left, 10) || 0, w = pillWidth(this, k), top = parseInt(el.style.top, 10) || 958;
    this.sourcePanelBox.style.left = Math.min(1839 - 400, Math.max(81, left + w - 400)) + 'px';
    if (this.sourcePanelArrow) S.move(this.sourcePanelArrow, left + w / 2 - 14, top - 28);
  };

  PlayerView.prototype.openSourcePanel = function () {
    if (!this.hasSources()) return;
    this.panelMode = 'source';
    this.layoutControls();
    this.sourcePanelOpen = true;
    this.sourceFocus = this.sourceIndex();
    this.renderSourcePanel();
    S.show(this.sourcePanel, true);
    this.showOsd();
    this.osdTimer.stop();
    this.controls.textContent = '↑/↓ escolher   •   OK trocar   •   Voltar fechar';
  };

  PlayerView.prototype.closeSourcePanel = function () {
    if (!this.sourcePanelOpen) return;
    this.sourcePanelOpen = false;
    this.panelMode = 'source';
    S.show(this.sourcePanel, false);
    this.refreshControlsHint();
  };

  PlayerView.prototype.moveSourceFocus = function (delta) {
    var n = this.panelMode && this.panelMode !== 'source' ? this.optionList.length : this.content.sources.length;
    this.sourceFocus = Math.max(0, Math.min(n - 1, this.sourceFocus + delta));
    this.renderSourcePanel();
  };

  /* Até 7 linhas visíveis; a janela acompanha o foco em listas maiores. */
  PlayerView.prototype.renderSourcePanel = function () {
    var self = this, options = this.panelMode && this.panelMode !== 'source' ? this.optionList : null;
    var sources = options || this.content.sources, labels = options ? options.map(function (o) { return o.label; }) : EP.ChannelGroups.sourceLabels(sources);
    var current = options ? -1 : this.sourceIndex(), max = 7, count = Math.min(max, sources.length);
    if (options) for (var c = 0; c < options.length; c++) if (options[c].current) current = c;
    var start = Math.max(0, Math.min(this.sourceFocus - 3, sources.length - count));
    var box = this.sourcePanelBox;
    box.innerHTML = '';
    var title = document.createElement('div');
    title.className = 'sp-title'; title.textContent = this.panelMode === 'tracks' ? 'Áudio e legendas' : this.panelMode === 'speed' ? 'Velocidade' : 'Qualidade';
    box.appendChild(title);
    for (var i = start; i < start + count; i++) {
      var row = document.createElement('div');
      row.className = 'sp-row' + (i === this.sourceFocus ? ' focused' : '');
      var name = document.createElement('span');
      name.className = 'sp-name'; name.textContent = labels[i];
      row.appendChild(name);
      if (i === current) { var tag = document.createElement('span'); tag.className = 'sp-tag'; tag.textContent = 'Atual'; row.appendChild(tag); }
      (function (index) { row.addEventListener('click', function () { self.sourceFocus = index; self.pickSource(); }); }(i));
      box.appendChild(row);
    }
    // 24 + 16 de margem interna, 31 do título, 72 por linha, 4 de borda.
    var h = 75 + count * 72;
    box.style.height = h + 'px';
    box.style.top = (930 - h) + 'px';
  };

  PlayerView.prototype.pickSource = function () {
    if (this.panelMode && this.panelMode !== 'source') { this.pickOption(); return; }
    var index = this.sourceFocus, sources = this.content.sources;
    this.closeSourcePanel();
    if (index === this.sourceIndex()) { this.showOsd(); return; }
    // Troca pedida pelo usuário: o foco fica no botão Fonte ao abrir a nova fonte.
    this.keepSourceFocus = true;
    this.events.emit('sourceRequested', { item: sources[index], tried: {} });
  };

  PlayerView.prototype.pickOption = function () {
    var row = this.optionList[this.sourceFocus], v = this.video, i;
    this.closeSourcePanel();
    if (row) {
      if (this.panelMode === 'speed') {
        try { v.playbackRate = row.value; } catch (_) {}
        this.hint.textContent = 'Velocidade ' + row.label + '.';
      } else if (row.kind === 'audio') {
        var a = audioTracks(v);
        if (a) for (i = 0; i < a.length; i++) a[i].enabled = i === row.index;
        this.hint.textContent = 'Faixa de áudio atualizada.';
      } else {
        var t = textTracks(v);
        for (i = 0; i < t.length; i++) t[i].mode = i === row.index ? 'showing' : 'disabled';
        this.subtitlesDisabled = row.index < 0;
        this.hint.textContent = this.subtitlesDisabled ? 'Legendas desativadas.' : 'Legenda atualizada.';
      }
    }
    this.panelMode = 'source';
    this.refreshTrackStatus();
    this.layoutControls();
    this.showOsd();
  };

  PlayerView.prototype.updateControlFocus = function () {
    this.layoutControls();
    for (var i = 0; i < this.controlLabels.length; i++) S.focus(this.controlLabels[i], !this.seekFocus && i === this.selectedControl);
    this.refreshTrackStatus();
  };

  /* Ao vivo, o 3º botão (+10s, sem uso no ao vivo) vira Favoritar/Favorito. */
  PlayerView.prototype.isLiveFavoriteControl = function () { return this.isLive() && !this.isCatchup(); };
  /* Canal agrupado: favorito se alguma qualidade for (igual à lista). */
  PlayerView.prototype.isLiveFavorite = function () {
    var c = this.content || {}, sources = c.sources && c.sources.length ? c.sources : null;
    if (!sources) return LS.isFavorite(c.id);
    for (var i = 0; i < sources.length; i++) if (LS.isFavorite(sources[i].id)) return true;
    return LS.isFavorite(c.id);
  };
  /* Favoritar no player vale para todas as qualidades do canal (como na lista):
   * marcar salva todas; desmarcar tira todas. */
  PlayerView.prototype.emitLiveFavorite = function () {
    var c = this.content, sources = c.sources && c.sources.length ? c.sources : [c], fav = this.isLiveFavorite(), i;
    for (i = 0; i < sources.length; i++) {
      if (LS.isFavorite(sources[i].id) !== fav) continue;
      this.events.emit('favoriteRequested', { id: sources[i].id, title: sources[i].title || c.title, category: sources[i].category || c.category });
    }
    return !fav;
  };
  PlayerView.prototype.renderFavHint = function () {
    var el = this.favHint;
    if (!el) return;
    var live = this.liveNoSeek() && this.isLiveFavoriteControl();
    S.show(el, live);
    if (!live) return;
    var fav = this.isLiveFavorite();
    el.innerHTML = '';
    var k = document.createElement('span'); k.className = 'key-chip blue'; k.textContent = EP.OPTIONS_LABEL;
    var heart = EP.icon('heart', 22); heart.className += ' kh-heart' + (fav ? ' fav-on' : '');
    var t = document.createElement('span'); t.textContent = EP.tr(fav ? 'Tirar dos favoritos' : 'Favoritar');
    el.appendChild(k); el.appendChild(heart); el.appendChild(t);
  };
  PlayerView.prototype.renderFavoriteControl = function () {
    var control = this.controlLabels[2];
    this.renderFavHint();
    if (!this.isLiveFavoriteControl()) { S.toggle(control, 'fav-on', false); S.setButton(control, '', '+10s'); return; }
    // 1.2.9: coração (cheio = favorito), igual ao Android.
    var fav = this.isLiveFavorite();
    S.setButton(control, 'heart', fav ? 'Favorito' : 'Favoritar');
    S.toggle(control, 'fav-on', fav);
  };
  PlayerView.prototype.toggleLiveFavorite = function () {
    this.emitLiveFavorite();
    this.hint.textContent = this.isLiveFavorite() ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.';
    this.renderFavoriteControl();
  };

  PlayerView.prototype.runSelectedControl = function () {
    var c = this.selectedControl;
    if (c === 2 && this.isLiveFavoriteControl()) { this.toggleLiveFavorite(); this.showOsd(); return; }
    if (c === 0) this.seekBy(-10);
    else if (c === 1) this.togglePlayPause('play');
    else if (c === 2) this.seekBy(10);
    else if (c === 3) { this.openOptionPanel('tracks'); return; }
    else if (c === 4) {
      if (this.liveNoSeek()) { this.toggleFavoriteFromPill(); }
      else { this.openOptionPanel('speed'); return; }
    }
    else if (c === 5) { this.openSourcePanel(); return; }
    this.showOsd();
  };

  /* Ao vivo: o coração da faixa de botões favorita o canal (igual à tecla de opções). */
  PlayerView.prototype.toggleFavoriteFromPill = function () {
    this.emitLiveFavorite();
    this.hint.textContent = this.isLiveFavorite() ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.';
    this.layoutControls();
  };

  PlayerView.prototype.togglePlayPause = function (key) {
    var v = this.video;
    if (this.failed || v.error || /Não foi possível|não está disponível|não voltou/.test(this.hint.textContent)) {
      this.hint.textContent = 'Tentando reconectar ao stream…';
      this.liveRetries = 0;
      this.catchupIndex = 0;
      this.pendingSeek = this.isLive() ? 0 : (this.lastGoodPosition || 0);
      this.load(this.isCatchup() ? this.content.catchupUrls[0] : this.currentUrl);
      this.startWatchdog();
    } else if (key === 'pause' || (!v.paused && key !== 'play')) { this.userPaused = true; v.pause(); }
    else if (v.paused) { this.userPaused = false; var attempt = v.play(); if (attempt && attempt.catch) attempt.catch(function () {}); }
    else { this.userPaused = true; v.pause(); }
    this.showOsd();
  };

  PlayerView.prototype.seekBy = function (delta) {
    if (!this.hasTimeline()) { this.hint.textContent = 'Avanço não disponível neste stream ao vivo.'; return; }
    var v = this.video;
    this.seekGraceUntil = Date.now() + 8000; this.waitingAt = 0;
    try { v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta)); } catch (_) {}
  };

  function audioTracks(v) { var t = v.audioTracks; return t && t.length !== undefined ? t : null; }
  function textTracks(v) {
    var list = [], t = v.textTracks;
    if (!t) return list;
    for (var i = 0; i < t.length; i++) if (t[i].kind === 'subtitles' || t[i].kind === 'captions') list.push(t[i]);
    return list;
  }
  function trackName(track, index) { return EP.text(track.label) || EP.text(track.language) || ('Faixa ' + (index + 1)); }

  PlayerView.prototype.cycleAudioTrack = function () {
    var tracks = audioTracks(this.video);
    if (!tracks || tracks.length < 2) { this.hint.textContent = 'Não há outra faixa de áudio neste stream.'; return; }
    var current = 0;
    for (var i = 0; i < tracks.length; i++) if (tracks[i].enabled) current = i;
    var next = (current + 1) % tracks.length;
    for (i = 0; i < tracks.length; i++) tracks[i].enabled = i === next;
    this.hint.textContent = 'Faixa de áudio atualizada.';
    this.refreshTrackStatus();
  };

  PlayerView.prototype.cycleSubtitleTrack = function () {
    var tracks = textTracks(this.video);
    if (!tracks.length) { this.hint.textContent = 'Não há legendas neste stream.'; return; }
    var current = -1;
    for (var i = 0; i < tracks.length; i++) if (tracks[i].mode === 'showing') current = i;
    var next = current + 1;
    for (i = 0; i < tracks.length; i++) tracks[i].mode = i === next ? 'showing' : 'disabled';
    this.subtitlesDisabled = next >= tracks.length;
    this.hint.textContent = this.subtitlesDisabled ? 'Legendas desativadas.' : 'Legenda atualizada.';
    this.refreshTrackStatus();
  };

  PlayerView.prototype.refreshTrackStatus = function () {
    var audio = 'Áudio: automático', subtitles = 'Legendas: automático';
    var a = audioTracks(this.video);
    if (a) for (var i = 0; i < a.length; i++) if (a[i].enabled && a.length > 1) audio = 'Áudio: ' + trackName(a[i], i);
    var t = textTracks(this.video);
    if (this.subtitlesDisabled) subtitles = 'Legendas: desativadas';
    else for (i = 0; i < t.length; i++) if (t[i].mode === 'showing') subtitles = 'Legendas: ' + trackName(t[i], i);
    this.trackStatus.textContent = audio + '  •  ' + subtitles;
    if (this.selectedControl === 3) { this.trackPanelTitle.textContent = 'Áudio'; this.trackPanelValue.textContent = audio; }
    else if (this.selectedControl === 4) { this.trackPanelTitle.textContent = 'Legendas'; this.trackPanelValue.textContent = subtitles; }
    else { this.trackPanelTitle.textContent = 'Áudio e legendas'; this.trackPanelValue.textContent = audio + '  •  ' + subtitles; }
  };

  PlayerView.prototype.updateTimeline = function () {
    if (!this.hasTimeline()) {
      var now = this.isLive() && this.content.liveGuide && this.content.liveGuide.now;
      this.timelineProgress.style.width = now ? Math.round(100 * G.progress(now)) + '%' : '0';
      // Canvas: início · "N min restantes" · fim do programa.
      this.timeLabel.textContent = now && now.startSec ? clockOf(new Date(now.startSec * 1000)) : '';
      if (this.timeRight) this.timeRight.textContent = now && now.stopSec ? clockOf(new Date(now.stopSec * 1000)) : '';
      var left = now && now.stopSec ? Math.max(0, Math.round((now.stopSec * 1000 - Date.now()) / 60000)) : 0;
      if (this.timeCenter) this.timeCenter.textContent = now ? left + ' min restantes' : 'Transmissão ao vivo';
      return;
    }
    // Salto ainda não aplicado: a barra mostra o ponto de destino.
    var v = this.video, position = this.seekTarget >= 0 ? this.seekTarget : v.currentTime;
    var pct = Math.max(0, Math.min(1, position / v.duration));
    this.timelineProgress.style.width = (pct * 100).toFixed(2) + '%';
    this.timelineKnob.style.left = Math.round(81 - 11 + 1758 * pct) + 'px';
    S.show(this.timelineKnob, true);
    // Canvas: posição à esquerda; "Termina às 19:18 · −6:19" à direita.
    this.timeLabel.textContent = EP.formatTime(position);
    if (this.timeCenter) this.timeCenter.textContent = '';
    var rate = v.playbackRate || 1, remaining = Math.max(0, v.duration - position) / rate;
    if (this.timeRight) this.timeRight.textContent = 'Termina às ' + clockOf(new Date(Date.now() + remaining * 1000)) + ' · −' + EP.formatTime(Math.max(0, v.duration - position));
    if (this.osdVisible) this.updateClockBadge();
  };

  PlayerView.prototype.persistProgress = function (completed) {
    var c = this.content, v = this.video;
    if (!c || !c.persistEnabled || !c.id || !(v.currentTime > 0)) return;
    var duration = isFinite(v.duration) ? Math.floor(v.duration) : 0;
    if (duration > 0 && v.currentTime / duration >= 0.95) completed = true;
    var item = { id: c.id, title: c.title, category: c.category, progress_seconds: Math.floor(v.currentTime), duration_seconds: duration, completed: completed, updated_at: new Date().toISOString() };
    if (c.saved) for (var key in c.saved) if (c.saved[key]) item[key] = c.saved[key];
    var state = LS.load();
    if (!this.isLive()) state.continue_watching = completed ? LS.remove(state.continue_watching, item.id) : LS.upsert(LS.remove(state.continue_watching, item.id), item);
    state.history = LS.upsert(LS.remove(state.history, item.id), item);
    LS.save(state);
    this.lastPersistedSecond = Math.floor(v.currentTime);
  };

  PlayerView.prototype.stopVideo = function () {
    var v = this.video;
    try { v.pause(); } catch (_) {}
    v.removeAttribute('src');
    while (v.firstChild) v.removeChild(v.firstChild);
    try { v.load(); } catch (_) {}
  };

  PlayerView.prototype.stopPlayback = function () {
    this.clearOpenTimeout();
    this.openMark = null;
    this.stopWatchdog();
    this.retryTimer.stop();
    this.osdTimer.stop();
    this.nextEpisodeTimer.stop();
    this.awaitingNextEpisode = false;
    this.hideOpeningCover();
    this.stopVideo();
  };

  EP.PlayerView = PlayerView;
}(window.EP));
