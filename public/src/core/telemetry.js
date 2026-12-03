/* Diagnóstico anônimo de reprodução (travamentos, falhas de abertura, trocas
 * de formato). Vai para o Portal (Diagnóstico > Reprodução) e é apagado do
 * servidor depois de 7 dias. Nunca envia usuário, senha nem caminho da lista:
 * só o host do servidor, o canal, o formato e o que aconteceu com o vídeo.
 * Envio em lote, no máximo 1 por minuto, e falha em silêncio.
 */
(function (EP) {
  'use strict';
  var ENDPOINT = 'https://xrrgjssvdqvtrqhxpask.supabase.co/functions/v1/tv-telemetry';
  var PLATFORM = 'vidaa';
  var MAX_QUEUE = 25, FLUSH_AT = 10, SEND_EVERY_MS = 60000, SESSION_CAP = 30, BUFFERING_CAP = 10;

  function hostOf(url) {
    var m = /^[a-z]+:\/\/(?:[^\/?#@]*@)?([^\/?#]+)/i.exec(String(url || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function formatOf(url) {
    var path = String(url || '').split(/[?#]/)[0].toLowerCase();
    var m = /\.([a-z0-9]{2,4})$/.exec(path);
    if (!m) return /\/live\/|\/timeshift\//.test(path) ? 'ts' : '';
    if (m[1] === 'm3u8') return 'hls';
    return m[1] === 'ts' || m[1] === 'mp4' || m[1] === 'mkv' ? m[1] : 'other';
  }

  var serial = 0;
  function id() { return Date.now().toString(16) + '-' + (++serial).toString(16) + '-' + Math.random().toString(16).slice(2, 12); }
  function bufferMs(v) {
    try {
      if (!v || !v.buffered) return null;
      for (var i = 0; i < v.buffered.length; i++) {
        if (v.buffered.start(i) <= v.currentTime && v.buffered.end(i) >= v.currentTime) return Math.round((v.buffered.end(i) - v.currentTime) * 1000);
      }
      return 0;
    } catch (_) { return null; }
  }
  /* Sistema da TV pelo navegador (dentro do MSX o webapis não existe):
   * "Tizen 6.0 Chrome 76", "webOS Chrome 87"... ajuda a ver se o problema
   * se concentra num ano de TV. Sem modelo nem identificador do aparelho. */
  function systemOf(ua) {
    ua = String(ua || '');
    var os = /Tizen[ \/]?(\d+(?:\.\d+)?)/i.exec(ua), parts = [];
    if (os) parts.push('Tizen ' + os[1]);
    else if (/Web0S|webOS/i.test(ua)) parts.push('webOS');
    else if (/Android/i.test(ua)) parts.push('Android');
    var chrome = /Chrome\/(\d+)/.exec(ua);
    if (chrome) parts.push('Chrome ' + chrome[1]);
    return parts.join(' ');
  }
  function model() {
    try {
      if (window.webapis && window.webapis.productinfo) return String(window.webapis.productinfo.getModelCode()).replace(/[^a-z0-9 _.-]/ig, '').slice(0, 60);
    } catch (_) {}
    try { return systemOf(window.navigator && window.navigator.userAgent).replace(/[^a-z0-9 _.-]/ig, '').slice(0, 60); } catch (_) { return ''; }
  }

  var T = EP.Telemetry = {
    queue: [], timer: null, lastSentAt: 0, session: { count: 0, buffering: 0 },
    platform: PLATFORM, endpoint: ENDPOINT, hostOf: hostOf, formatOf: formatOf,

    /* Novo conteúdo aberto no player: zera os limites por sessão. */
    startSession: function (view) {
      T.endSession();
      T.session = { id: id(), openedAt: Date.now(), count: 0, buffering: 0, incident: '', watched: 0, emitted: 0, view: view || null, lastAt: 0, lastPos: null, started: false };
      if (view) T.fromPlayer(view, 'session_start');
    },
    endSession: function () {
      var s = T.session;
      if (s.view && !s.ended) { s.ended = true; T.fromPlayer(s.view, 'session_end', { duration_ms: s.watched - s.emitted }); s.emitted = s.watched; }
    },
    progress: function (view) {
      var s = T.session, v = view.video, now = Date.now(), pos = Number(v.currentTime), elapsed = now - s.lastAt;
      var active = !view.userPaused && !v.paused && !v.seeking && !v.ended && !view.failed && document.visibilityState !== 'hidden' && now >= (view.seekGraceUntil || 0);
      var advanced = s.lastPos !== null && pos > s.lastPos && pos - s.lastPos <= 6 * Math.max(1, Number(v.playbackRate) || 1);
      if (active && advanced && elapsed > 0 && elapsed <= 5000) {
        s.watched += elapsed;
        if (!s.started) {
          s.started = true;
          // 1.2.15: tempo até tocar, se retomou do ponto salvo e quando chegaram os
          // metadados (filmes abriam em 6–9 s: separa servidor lento de retomada).
          var c = view.content || {}, meta = view.metaAt && s.openedAt ? view.metaAt - s.openedAt : -1;
          T.fromPlayer(view, 'session_playing', { duration_ms: s.openedAt ? now - s.openedAt : 0, detail: (c.resumePosition > 0 ? 'retomado' : 'inicio') + (meta >= 0 ? '; metadados ' + meta + ' ms' : '') });
        }
        if (s.watched - s.emitted >= 60000) { T.fromPlayer(view, 'watch_time', { duration_ms: s.watched - s.emitted }); s.emitted = s.watched; }
      }
      s.lastAt = now; s.lastPos = pos;
    },
    bufferMs: bufferMs, systemOf: systemOf,

    /* Evento a partir do estado do player (PlayerView). */
    fromPlayer: function (view, event, extra) {
      try {
        var c = (view && view.content) || {};
        var type = view.isCatchup && view.isCatchup() ? 'catchup' : view.isLive && view.isLive() ? 'live'
          : c.nextEpisode || /:episode:/.test(String(c.id || '')) ? 'episode' : 'movie';
        var e = extra || {}, v = view.video || {}, s = T.session;
        if ((event === 'stall' || event === 'open_fail' || event === 'fatal') && !s.incident) s.incident = id();
        T.track(event, {
          server_host: hostOf(event === 'session_start' ? c.streamUrl : view.currentUrl), channel_id: String(c.id || ''), channel_name: String(c.title || ''),
          content_type: type, stream_format: formatOf(view.currentUrl),
          duration_ms: e.duration_ms || 0, attempt: e.attempt || 0, detail: e.detail || '',
          session_id: s.id || '', incident_id: /^(stall|open_fail|recovered|fatal|format_switch|source_switch)$/.test(event) ? s.incident || '' : '',
          phase: e.phase || (view.hasStarted ? 'playback' : 'opening'), media_error: v.error ? Number(v.error.code) || 0 : null,
          buffer_ms: bufferMs(v), ready_state: typeof v.readyState === 'number' ? v.readyState : null,
          network_state: typeof v.networkState === 'number' ? v.networkState : null, engine: 'html5-native', device_model: model()
        });
        if (event === 'recovered' || event === 'fatal') s.incident = '';
      } catch (_) {}
    },

    track: function (event, data) {
      var s = T.session;
      var metric = /^(session_start|session_playing|session_end|watch_time)$/.test(event);
      if (!metric && s.count >= SESSION_CAP) return;
      if (event === 'buffering') { if (s.buffering >= BUFFERING_CAP) return; s.buffering++; }
      if (!metric) s.count++;
      if (T.queue.length >= MAX_QUEUE) return;
      var row = EP.extend({ event: event, event_id: id(), occurred_at: new Date(Date.now()).toISOString() }, data || {});
      row.duration_ms = Math.max(0, Math.round(Number(row.duration_ms) || 0));
      T.queue.push(row);
      T.schedule();
    },

    schedule: function () {
      if (T.timer || !T.queue.length) return;
      var wait = Math.max(0, T.lastSentAt + SEND_EVERY_MS - Date.now());
      if (T.queue.length < FLUSH_AT) wait = Math.max(wait, 15000);
      T.timer = setTimeout(function () { T.timer = null; T.flush(); }, wait);
    },

    flush: function () {
      if (!T.queue.length || !EP.Http) return;
      var events = T.queue.splice(0, MAX_QUEUE), code = '';
      try { code = EP.Portal && EP.Portal.deviceCode ? EP.Portal.deviceCode() : ''; } catch (_) {}
      T.lastSentAt = Date.now();
      try {
        var p = EP.Http.postJson(ENDPOINT, { action: 'report', platform: PLATFORM, app_version: EP.VERSION || '', device_code: code, events: events }, {}, 15000);
        if (p && p.then) p.then(function () {}, function () {});
      } catch (_) {}
      T.schedule();
    }
  };
}(window.EP));
