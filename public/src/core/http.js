/* XMLHttpRequest com timeout, retornando Promise (sem fetch/AbortController,
 * indisponíveis em Tizen antigos). Nunca registra URLs ou respostas.
 *
 * VIDAA: a página é hospedada, então o navegador aplica CORS. GETs de outros domínios são feitos diretamente pelo aparelho, sem relay.
 */
(function (EP) {
  'use strict';

  function request(method, url, options) {
    options = options || {};
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      var done = false;
      try { xhr.open(method, url, true); } catch (e) { reject(new Error('network')); return; }
      xhr.timeout = options.timeout || 15000;
      var headers = options.headers || {};
      for (var name in headers) if (Object.prototype.hasOwnProperty.call(headers, name)) xhr.setRequestHeader(name, headers[name]);
      xhr.onload = function () {
        if (done) return; done = true;
        // Hora do servidor para o guia (relógio da TV errado): EP.Clock.
        try { if (EP.Clock) EP.Clock.noteDate(xhr.getResponseHeader('Date')); } catch (_) {}
        resolve({ status: xhr.status, text: xhr.responseText || '', header: function (h) { try { return xhr.getResponseHeader(h); } catch (_) { return null; } } });
      };
      xhr.onerror = function () { if (done) return; done = true; reject(new Error('network')); };
      xhr.ontimeout = function () { if (done) return; done = true; reject(new Error('timeout')); };
      xhr.send(options.body === undefined ? null : options.body);
    });
  }

  function hostOf(url) { var m = /^https?:\/\/([^\/?#]+)/i.exec(String(url || '')); return m ? m[1].toLowerCase() : ''; }

  function isCrossOrigin(url) {
    var host = hostOf(url);
    return !!host && host !== String(window.location.host || '').toLowerCase();
  }

  /* DNS seguro (EP.Dns, src/core/dns.js): com o host marcado vai pelo IP; numa
   * falha de rede pelo caminho normal, repete pelo IP antes de desistir (ou de
   * usar o relay). Só troca o endereço consultado: a conexão sai da TV. */
  function dnsGet(url, timeout) {
    var D = EP.Dns;
    if (!D || !D.eligible(url)) return request('GET', url, { timeout: timeout });
    if (D.shouldUseIp(url)) {
      return D.rewrite(url).then(function (r) {
        if (!r) return request('GET', url, { timeout: timeout });
        return request('GET', r.url, { timeout: timeout }).then(null, function () { return request('GET', url, { timeout: timeout }); });
      });
    }
    return request('GET', url, { timeout: timeout }).then(null, function (error) {
      if (error && error.message === 'timeout') throw error;
      return D.rewrite(url).then(function (r) {
        if (!r) throw error;
        return request('GET', r.url, { timeout: timeout }).then(function (resp) { D.markWorked(url, r.source); return resp; }, function () { throw error; });
      });
    });
  }

  /* Consultas da lista saem do aparelho. Nunca usar o relay da Cloudflare,
   * inclusive em falhas de CORS, rede, timeout ou recusa HTTP. */
  function get(url, timeout, options) {
    // Metadados mantêm o domínio: IP bruto pode perder o roteamento do servidor.
    if (options && options.preserveHost) {
      var direct = request('GET', url, { timeout: timeout });
      // Alguns painéis armazenam Access-Control-Allow-Origin de outro app no
      // cache GET. POST simples evita esse cache e mantém a consulta get_*,
      // o domínio e a conexão da TV. Sem headers extras nem preflight.
      if (options.revalidateMetadata && /[?&]action=get_(series|vod)_info(?:&|$)/.test(url)) {
        direct = direct.then(function (response) {
          return response.status === 0 ? request('POST', url, { timeout: timeout }) : response;
        }, function (error) {
          if (!error || error.message !== 'network') throw error;
          return request('POST', url, { timeout: timeout });
        });
      }
      return direct.then(function (response) { response.transport = 'direct'; return response; });
    }
    return dnsGet(url, timeout).then(function (response) {
      response.transport = 'direct';
      return response;
    });
  }

  EP.Http = {
    get: get,
    postJson: function (url, payload, headers, timeout) {
      return request('POST', url, { timeout: timeout, headers: EP.extend({ 'Content-Type': 'application/json', Accept: 'application/json' }, headers), body: JSON.stringify(payload) });
    },
    json: function (response) { try { return JSON.parse(response.text); } catch (_) { return null; } },
    query: function (params) {
      var parts = [];
      for (var key in params) if (Object.prototype.hasOwnProperty.call(params, key) && params[key] !== undefined && params[key] !== null) parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
      return parts.join('&');
    }
  };
}(window.EP));
