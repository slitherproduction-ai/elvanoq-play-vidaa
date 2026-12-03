/* Porta de source/StreamFormat.brs + MIME para o <video> do webOS. */
(function (root) {
  'use strict';
  function streamFormatForUrl(streamUrl) {
    var url = String(streamUrl || '').toLowerCase();
    if (url.indexOf('output=m3u8') !== -1) return 'hls';
    var path = url.split('?')[0];
    if (/\.m3u8$/.test(path)) return 'hls';
    if (/\.mpd$/.test(path)) return 'dash';
    if (/\.mkv$/.test(path)) return 'mkv';
    if (/\.mp4$/.test(path)) return 'mp4';
    if (/\.ts$/.test(path) || url.indexOf('output=ts') !== -1) return 'ts';
    if (path.indexOf('.m3u8') !== -1) return 'hls';
    return '';
  }
  var MIME = { hls: 'application/vnd.apple.mpegurl', dash: 'application/dash+xml', mkv: 'video/x-matroska', mp4: 'video/mp4', ts: 'video/mp2t' };
  function mimeForUrl(streamUrl) { return MIME[streamFormatForUrl(streamUrl)] || ''; }

  /* Canais Xtream em .ts podem falhar em alguns modelos LG; a 2ª tentativa usa HLS. */
  function hlsAlternative(streamUrl) {
    var url = String(streamUrl || '');
    if (/\/live\/[^?#]+\.ts(\?|#|$)/i.test(url)) return url.replace(/\.ts(\?|#|$)/i, '.m3u8$1');
    return '';
  }

  /* Xtream: usuário e senha vão no caminho. A LG/MSX codifica (@ vira %40);
   * alguns painéis só aceitam o texto puro (padrão do Android). Devolve a URL
   * com as credenciais decodificadas, ou '' quando não há o que trocar. */
  function rawCredentialVariant(streamUrl) {
    var url = String(streamUrl || '');
    var m = /^(.*\/(?:live|movie|series|timeshift)\/)([^\/?#]+)\/([^\/?#]+)(\/.*)$/i.exec(url);
    if (!m || (m[2].indexOf('%') === -1 && m[3].indexOf('%') === -1)) return '';
    try {
      var raw = m[1] + decodeURIComponent(m[2]) + '/' + decodeURIComponent(m[3]) + m[4];
      return raw !== url && !/[\/?#]/.test(decodeURIComponent(m[2]) + decodeURIComponent(m[3])) ? raw : '';
    } catch (_) { return ''; }
  }

  /* Telemetria 27/11–03/12: o MSX no Android (Chrome do sistema) não toca
   * MPEG-TS no <video> (5 de 22 aberturas em .ts). TV Samsung (Tizen) e LG
   * (webOS) têm o player do sistema e seguem como antes. */
  function tsPlayable(ua) {
    if (ua === undefined) ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    ua = String(ua);
    return !/Android/i.test(ua) || /Tizen|Web0S|webOS/i.test(ua);
  }

  /* A TV decodifica H.265? Só "não" quando o navegador responde vazio às
   * duas formas do codec; na dúvida, sim (nada muda). */
  var hevc;
  function hevcPlayable() {
    if (hevc !== undefined) return hevc;
    try {
      var v = document.createElement('video');
      hevc = !!(v.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') || v.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"'));
    } catch (_) { hevc = true; }
    return hevc;
  }

  var api = { tsPlayable: tsPlayable, hevcPlayable: hevcPlayable, streamFormatForUrl: streamFormatForUrl, mimeForUrl: mimeForUrl, hlsAlternative: hlsAlternative, rawCredentialVariant: rawCredentialVariant };
  root.EP = root.EP || {};
  root.EP.StreamFormat = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof window !== 'undefined' ? window : globalThis));
