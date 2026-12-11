/* Notas de críticos e público nos Detalhes de filmes e séries (teste na Samsung MSX).
 * Quem consulta a fonte das notas é o Portal (função title-ratings), uma vez por
 * título, e guarda a resposta por semanas. A TV manda só o que identifica o título:
 * ID do TMDB/IMDb quando a lista informa, ou título e ano. Nunca vai usuário,
 * senha, servidor nem nada da lista. Falhou ou não achou: a linha não aparece.
 * Séries quase sempre têm só a nota do público.
 */
(function (EP) {
  'use strict';
  var ENDPOINT = 'https://xrrgjssvdqvtrqhxpask.supabase.co/functions/v1/title-ratings';
  var cache = {};

  function text(v) { return v == null ? '' : String(v).replace(/^\s+|\s+$/g, ''); }

  function request(details, item) {
    var d = details || {}, it = item || {};
    var tmdb = text(d.tmdb_id), imdb = text(d.imdb_id).toLowerCase();
    var year = text(d.release_date || it.year).slice(0, 4);
    var body = {};
    if (it.type === 'series') body.media_type = 'tv';
    if (/^tt\d{7,9}$/.test(imdb)) body.imdb_id = imdb;
    if (/^\d{1,9}$/.test(tmdb) && tmdb !== '0') body.tmdb_id = Number(tmdb);
    if (text(d.original_title)) body.original_title = text(d.original_title).slice(0, 160);
    body.title = text(d.title || it.title).slice(0, 160);
    if (/^(19|20)\d{2}$/.test(year)) body.year = year;
    return body;
  }

  function keyOf(body) {
    var kind = body.media_type === 'tv' ? 'tv' : '';
    return body.imdb_id ? 'i:' + body.imdb_id : body.tmdb_id ? kind + 't:' + body.tmdb_id : kind + 'n:' + (body.original_title || body.title).toLowerCase() + '|' + (body.year || '');
  }

  function clean(r) {
    if (!r || r.found !== true) return { found: false };
    var critics = Number(r.critics), audience = Number(r.audience);
    var out = {
      found: false,
      critics: r.critics != null && isFinite(critics) && critics >= 0 && critics <= 100 ? Math.round(critics) : null,
      audience: r.audience != null && isFinite(audience) && audience > 0 && audience <= 10 ? Math.round(audience * 10) / 10 : null,
      acclaimed: r.acclaimed === true
    };
    out.found = out.critics !== null || out.audience !== null;
    return out;
  }

  EP.RatingsService = {
    request: request,
    clean: clean,
    load: function (details, item) {
      if (!item || (item.type !== 'movies' && item.type !== 'series')) return Promise.resolve({ found: false });
      var body = request(details, item);
      if (!body.imdb_id && !body.tmdb_id && !body.title) return Promise.resolve({ found: false });
      var key = keyOf(body);
      if (cache[key]) return cache[key];
      var p = EP.Http.postJson(ENDPOINT, body, {}, 12000).then(function (response) {
        if (response.status < 200 || response.status >= 300) { delete cache[key]; return { found: false }; }
        return clean(EP.Http.json(response));
      }, function () { delete cache[key]; return { found: false }; });
      cache[key] = p;
      return p;
    }
  };
}(window.EP));
