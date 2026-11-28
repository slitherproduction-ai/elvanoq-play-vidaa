/* Plataforma VIDAA (Hisense, Toshiba e outras marcas com VIDAA / Home OS).
 *
 * Duas formas de abrir, com o mesmo app:
 *  - pelo Media Station X (app da loja VIDAA): o MSX carrega
 *    vidaa.elvanoqplay.app/msx/start.json e abre esta página em tela cheia
 *    com a ação link: (igual à LG MSX e à Samsung MSX);
 *  - direto pelo endereço (loja VIDAA ou navegador da TV).
 * Em ambos a página roda num navegador, então:
 *  - Portal e listas passam pelo relay do mesmo domínio (Worker), porque o
 *    Portal só aceita origens próprias e servidores Xtream não enviam CORS;
 *  - o vídeo continua indo direto ao servidor da lista (sem relay);
 *  - a identidade usa o ID do aparelho exposto pelo VIDAA (Hisense_*) quando
 *    existe; senão (ex.: dentro do MSX), uma identidade aleatória guardada no
 *    localStorage deste domínio. Código VD-XXXXXXXXXXXX, platform = vidaa.
 */
(function (EP) {
  'use strict';

  var sameOrigin = /^https?:$/.test(window.location.protocol);

  EP.Config = {
    platform: 'vidaa',
    deviceName: 'TV VIDAA',
    codePrefix: 'VD',
    // Servido pelo Worker: rotas relativas no mesmo domínio.
    portalUrl: sameOrigin ? '/api/portal' : 'https://xrrgjssvdqvtrqhxpask.supabase.co/functions/v1/portal-control',
    proxyUrl: sameOrigin ? '/api/fetch' : '',
    // 'auto': tenta direto e, se o navegador bloquear (CORS), usa o relay.
    proxyMode: 'auto'
  };

  /* Funções globais que o navegador do VIDAA expõe às web apps. O nome varia
   * entre versões do sistema; fora da TV (e às vezes dentro do MSX) nenhuma existe. */
  function call(names) {
    for (var i = 0; i < names.length; i++) {
      try {
        var fn = window[names[i]];
        if (typeof fn === 'function') {
          var value = fn();
          if (value !== undefined && value !== null && String(value).replace(/\s/g, '') !== '') return String(value);
        }
      } catch (_) {}
    }
    return '';
  }

  EP.vidaaDeviceId = function () {
    var id = call(['Hisense_GetDeviceID', 'Hisense_GetDeviceId', 'Hisense_getDeviceID']);
    return id.length >= 6 && !/^0+$/.test(id) ? id : '';
  };

  EP.vidaaModel = function () { return call(['Hisense_GetModelName', 'Hisense_GetModel']); };

  EP.isVidaa = function () {
    return !!EP.vidaaDeviceId() || /VIDAA|Hisense|HiBrowser/i.test(navigator.userAgent || '');
  };

  /* No VIDAA as teclas coloridas, de mídia e numéricas chegam direto como
   * keydown (códigos HbbTV/W3C). Mantido como no-op para as views chamarem igual. */
  EP.registerTvKeys = function () {};

  /* Voltar na tela raiz: fecha o app no VIDAA; dentro do MSX, volta ao MSX
   * (histórico da página); por último, window.close(). */
  EP.exitApp = function () {
    try { if (typeof window.Hisense_closeApp === 'function') { window.Hisense_closeApp(); return; } } catch (_) {}
    try { if (window.history.length > 1) { window.history.go(1 - window.history.length); return; } } catch (_) {}
    try { window.close(); } catch (_) {}
  };

  /* Deep link opcional pela URL: ?contentId=movie:123:mp4&mediaType=movie */
  EP.launchDeepLink = function () {
    var q = window.location.search || '';
    var id = /[?&]contentId=([^&]+)/.exec(q);
    if (!id) return null;
    var type = /[?&]mediaType=([^&]+)/.exec(q);
    try { return { contentId: decodeURIComponent(id[1]), mediaType: type ? decodeURIComponent(type[1]) : '' }; } catch (_) { return null; }
  };
}(window.EP));
