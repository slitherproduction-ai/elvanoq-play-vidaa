/* Equivalente ao MetadataService.brs. O Portal ainda não expõe uma ação
 * "webos-metadata" (o TMDB existe só para Roku), então os detalhes vêm da
 * própria fonte Xtream: get_vod_info para filmes e get_series_info para
 * séries (temporadas e episódios reproduzíveis). Listas M3U não trazem
 * metadados — a tela mostra o mesmo texto padrão do Roku.
 *
 * Formato retornado (o mesmo que o DetailView do Roku espera):
 *   { found, item: { title, overview, release_date, vote_average, genres[],
 *     poster, seasons: [{ number, name, episode_count, episodes[] }], trailer_url } }
 */
(function (EP) {
  'use strict';
  function firstText() {
    for (var i = 0; i < arguments.length; i++) { var v = EP.text(arguments[i]); if (v) return v; }
    return '';
  }
  function genres(value) {
    var raw = firstText(value);
    if (!raw) return [];
    var parts = raw.split(/\s*[,\/|]\s*/), out = [];
    for (var i = 0; i < parts.length && out.length < 4; i++) if (parts[i]) out.push(parts[i]);
    return out;
  }
  function firstBackdrop(value) {
    var list = value && value.length !== undefined && typeof value !== 'string' ? value : [value];
    for (var i = 0; i < list.length; i++) { var v = EP.text(list[i]); if (/^https?:\/\//.test(v)) return v; }
    return '';
  }
  function httpsTrailer(info) {
    var candidate = firstText(info.trailer_url, info.trailer);
    return /^https:\/\//.test(candidate) && !/youtube\.com|youtu\.be/.test(candidate) ? candidate : '';
  }

  /* Série sem imagem de fundo: a imagem de um episódio (movie_image costuma ser
   * um quadro 16:9) deixa o destaque horizontal em vez da capa vertical. */
  function episodeStill(episodes) {
    if (!episodes || typeof episodes !== 'object') return '';
    for (var season in episodes) {
      if (!Object.prototype.hasOwnProperty.call(episodes, season) || !episodes[season] || !episodes[season].length) continue;
      for (var i = 0; i < episodes[season].length; i++) {
        var ep = episodes[season][i], still = ep && ep.info ? firstBackdrop(ep.info.movie_image) : '';
        if (still) return still;
      }
    }
    return '';
  }

  EP.MetadataService = {
    load: function (item, xtream) {
      if (!item || !xtream) return Promise.resolve({ found: false });
      var rules = EP.PlaylistRules, url;
      if (item.type === 'movies' && item.stream_id != null) url = rules.buildXtreamApiUrl(xtream.host, xtream.username, xtream.password, 'get_vod_info', { vod_id: item.stream_id });
      else if (item.type === 'series' && item.series_id != null) url = rules.buildXtreamApiUrl(xtream.host, xtream.username, xtream.password, 'get_series_info', { series_id: item.series_id });
      else return Promise.resolve({ found: false });
      return EP.Http.get(url, 20000, { preserveHost: true, revalidateMetadata: true }).then(function (response) {
        var body = EP.Http.json(response);
        if (response.status < 200 || response.status >= 300) return { found: false, error: 'Não foi possível carregar os episódios (HTTP ' + response.status + '). Tente novamente.' };
        if (!body || typeof body !== 'object' || (item.type === 'series' && (!body.episodes || typeof body.episodes !== 'object'))) return { found: false, error: 'O servidor não retornou os dados dos episódios. Tente novamente.' };
        var info = body.info || {}, movie = body.movie_data || {};
        var details = {
          title: firstText(info.name, info.title, item.title),
          overview: firstText(info.plot, info.description, item.plot),
          release_date: firstText(info.releasedate, info.releaseDate, info.release_date, item.year),
          vote_average: firstText(info.rating, info.rating_5based && String(info.rating_5based * 2), item.rating),
          genres: genres(info.genre),
          poster: firstText(info.cover_big, info.movie_image, info.cover, item.logo),
          backdrop: firstBackdrop(info.backdrop_path) || (item.type === 'series' ? episodeStill(body.episodes) : ''),
          duration: firstText(info.duration, movie.duration, item.duration),
          duration_secs: Number(info.duration_secs) > 0 ? Number(info.duration_secs) : (Number(movie.duration_secs) || Number(item.duration_secs) || 0),
          director: firstText(info.director),
          cast: firstText(info.cast, info.actors),
          trailer_url: httpsTrailer(info),
          // Para as notas de críticos e público (só identificam o título).
          tmdb_id: firstText(info.tmdb_id, info.tmdb, movie.tmdb_id),
          imdb_id: firstText(info.imdb_id, movie.imdb_id),
          original_title: firstText(info.o_name, info.original_name, info.original_title),
          seasons: []
        };
        if (item.type === 'series') details.seasons = rules.xtreamSeasons(xtream.host, xtream.username, xtream.password, body);
        return { found: true, item: details };
      }, function () { return { found: false, error: 'Não foi possível consultar o servidor. Verifique a conexão ou a permissão de acesso (CORS) e tente novamente.' }; });
    }
  };
}(window.EP));
