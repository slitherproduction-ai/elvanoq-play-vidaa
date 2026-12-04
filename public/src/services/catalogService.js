/* Equivalente ao CatalogService.brs (Roku 0.1.88).
 * - M3U: lista completa em memória (parser do Roku).
 * - Xtream: catálogo completo SOB DEMANDA. Na abertura chegam só a conta e as
 *   listas de categorias (leves) e uma "semente" para a Home (1ª categoria de
 *   filmes e de séries). Os títulos de cada categoria são baixados quando ela
 *   é aberta; a busca percorre o catálogo inteiro sem convertê-lo todo em
 *   objetos. Canais ao vivo usam HLS (.m3u8) quando o servidor permite.
 */
(function (EP) {
  'use strict';
  var R = function () { return EP.PlaylistRules; };
  var SEED_LIMIT = 150, CATEGORY_LIMIT = 5000, SEARCH_LIMIT = 120;
  var NEWS_CATEGORY = /lan[cç]amento|novidade|recente|adicionad|estreia|new release|recently|latest/i, ADULT_CATEGORY = /xxx|adult|\+ ?18|18 ?\+/i;
  function newsCategory(categories) {
    for (var i = 0; i < categories.length; i++) {
      var name = String(categories[i].name || '');
      if (NEWS_CATEGORY.test(name) && !ADULT_CATEGORY.test(name)) return categories[i];
    }
    for (i = 0; i < categories.length; i++) if (!ADULT_CATEGORY.test(String(categories[i].name || ''))) return categories[i];
    return categories[0];
  }

  /* Novidades numa lista M3U (ou Xtream que voltou para o M3U): os filmes e
   * as séries do grupo com nome de lançamentos, como a semente Xtream. Sem
   * esse grupo, devolve [] e a Início usa a lista toda pela data de inclusão. */
  function newsItems(items) {
    var groups = { movies: {}, series: {} }, order = { movies: [], series: [] }, out = [], i;
    for (i = 0; i < items.length; i++) {
      var item = items[i], kind = item.type, name = String(item.category || '');
      if (kind !== 'movies' && kind !== 'series') continue;
      if (!groups[kind][name]) { groups[kind][name] = []; order[kind].push({ name: name }); }
      groups[kind][name].push(item);
    }
    var kinds = ['movies', 'series'];
    for (i = 0; i < kinds.length; i++) {
      var list = order[kinds[i]], named = false;
      for (var j = 0; j < list.length; j++) if (NEWS_CATEGORY.test(list[j].name) && !ADULT_CATEGORY.test(list[j].name)) { named = true; break; }
      if (named) out = out.concat(groups[kinds[i]][newsCategory(list).name]);
    }
    return out;
  }

  /* Novidades para você igual ao Android (recentTitles, app/(tabs)/index.tsx):
   * no catálogo inteiro de filmes, os 60 com a data de inclusão (added) mais
   * nova; se a lista tiver menos de 60 filmes, completa com séries na ordem do
   * servidor. A Início agrupa as versões do mesmo título e mostra 30. Lê a lista
   * completa já usada pela Busca e só converte em itens os escolhidos. */
  var RECENT_WANTED = 60;
  function addedSeconds(object) {
    var m = /"added"\s*:\s*"?(\d+)/.exec(object);
    var n = m ? Number(m[1]) : 0;
    return n > 10000000000 ? Math.floor(n / 1000) : n;
  }
  function categoryNames(categories) {
    var names = {};
    for (var i = 0; i < (categories || []).length; i++) names[String(categories[i].id)] = categories[i].name;
    return names;
  }
  // Objetos da lista bruta que têm `key` (stream_id / series_id), em ordem.
  function eachObject(raw, key, visit) {
    var re = new RegExp('"' + key + '"\\s*:', 'g'), match, last = -1;
    while ((match = re.exec(raw))) {
      var start = raw.lastIndexOf('{', match.index), end = raw.indexOf('}', match.index);
      if (start === -1 || end === -1 || start <= last) continue;
      last = start;
      if (visit(start, end + 1) === false) return;
    }
  }
  function categoryOfObject(object, names) {
    var m = /"category_id"\s*:\s*"?([^",}]*)/.exec(object);
    return m ? names[String(m[1])] || '' : '';
  }
  function toItems(kind, xt, raw, spans, names) {
    var out = [];
    for (var i = 0; i < spans.length; i++) {
      var stream;
      try { stream = JSON.parse(raw.slice(spans[i].start, spans[i].end)); } catch (_) { continue; }
      var item = R().xtreamCategoryItems(kind, xt.host, xt.username, xt.password, [stream], names[String(stream.category_id)] || '', xt.liveExtension, 1)[0];
      if (item) out.push(item);
    }
    return out;
  }
  function newestMovieSpans(raw, names, wanted) {
    var top = [], count = 0;
    eachObject(raw, 'stream_id', function (start, end) {
      var object = raw.slice(start, end);
      if (ADULT_CATEGORY.test(categoryOfObject(object, names))) return;
      count++;
      var added = addedSeconds(object);
      // Mesma regra do topItems do Android: estável, mais novo primeiro.
      if (top.length === wanted && added <= top[top.length - 1].added) return;
      var index = top.length;
      while (index > 0 && added > top[index - 1].added) index--;
      top.splice(index, 0, { added: added, start: start, end: end });
      if (top.length > wanted) top.pop();
    });
    return top;
  }
  function firstSeriesSpans(raw, names, wanted) {
    var spans = [];
    if (wanted <= 0) return spans;
    eachObject(raw, 'series_id', function (start, end) {
      if (ADULT_CATEGORY.test(categoryOfObject(raw.slice(start, end), names))) return;
      spans.push({ start: start, end: end });
      return spans.length < wanted;
    });
    return spans;
  }

  function fail(error, fallback) {
    return new Error(error && error.message === 'timeout' ? 'O servidor da lista demorou para responder.' : fallback);
  }

  /* Motivo de a lista não abrir (Android 2.17.75, listAccess.ts): vencida,
   * bloqueada ou usuário recusado, com o que fazer. */
  function accountProblem(info) {
    var status = EP.lower(info.status || '');
    if (status === 'expired') {
      var seconds = Number(info.exp_date), until = '';
      if (isFinite(seconds) && seconds > 0) {
        var d = new Date(seconds * 1000), p = function (n) { return (n < 10 ? '0' : '') + n; };
        until = EP.I18n && EP.I18n.language() === 'en' ? (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() : p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
      }
      return until ? 'A lista venceu em ' + until + '. Fale com a sua revenda para renovar.' : 'A lista venceu. Fale com a sua revenda para renovar.';
    }
    if (status === 'banned' || status === 'disabled' || status === 'blocked') return 'A lista está bloqueada no servidor. Fale com a sua revenda.';
    if (String(info.auth) !== '1') return 'A lista recusou o usuário e a senha. Confira os dados da lista ou fale com a sua revenda.';
    return '';
  }

  /* Lista vencida em painéis que não respondem o JSON do Xtream: alguns devolvem
   * corpo vazio, "null", um texto ("Account expired") ou avisos do PHP antes do
   * JSON. Antes de dizer "não é uma lista", o app lê o JSON mesmo com lixo em
   * volta, procura o motivo no texto e testa o servidor com um usuário falso:
   * se ele responder como Xtream, o endereço está certo e é a conta que não
   * foi liberada (vencida ou bloqueada). */
  var NOT_LIST = 'O servidor respondeu algo que não é uma lista. Confira o endereço do servidor.';
  var INACTIVE = 'A lista não está ativa no servidor: ela venceu ou foi bloqueada. Fale com a sua revenda para renovar.';
  function bodyText(response) { return String((response && response.text) || '').replace(/^[\s\uFEFF]+|\s+$/g, ''); }
  function lenientJson(text) {
    var value = EP.Http.json({ text: text });
    if (value !== null) return value;
    var a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a > 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch (_) {} }
    return null;
  }
  function textProblem(text) {
    if (!text || text.length > 1000 || text.charAt(0) === '<') return '';
    var t = EP.lower(text);
    if (/expir|vencid|venceu/.test(t)) return 'A lista venceu. Fale com a sua revenda para renovar.';
    if (/banned|blocked|disabled|bloquead|desativad/.test(t)) return 'A lista está bloqueada no servidor. Fale com a sua revenda.';
    return '';
  }
  function emptyish(text) { return /^(null|false|0|\[\]|\{\})?$/i.test(text); }
  function inactiveAccount(xt, ownText) {
    return EP.Http.get(R().buildXtreamApiUrl(xt.host, 'elvanoq-verifica', 'elvanoq-verifica', ''), 15000).then(function (probe) {
      var text = bodyText(probe), json = lenientJson(text);
      if (json && typeof json === 'object' && json.user_info) return true;
      return probe.status >= 200 && probe.status < 300 && emptyish(ownText) && emptyish(text);
    }, function () { return false; });
  }
  function notAList(xt, text, account) {
    var known = textProblem(text);
    if (known) return Promise.reject(new Error(known));
    return inactiveAccount(xt, text).then(function (inactive) {
      throw new Error(inactive ? INACTIVE : account && typeof account === 'object' ? 'Não foi possível conectar ao servidor da lista.' : NOT_LIST);
    });
  }

  /* Sem resposta do servidor da lista: o motivo provável (EP.ConnectionDiagnosis). */
  function explainFailure(url, error, fallback) {
    if (!EP.ConnectionDiagnosis) return Promise.reject(fail(error, fallback));
    return EP.ConnectionDiagnosis.explain(url, error).then(function (message) {
      throw new Error(message || fail(error, fallback).message);
    });
  }

  function apiUrl(xt, action, extra) { return R().buildXtreamApiUrl(xt.host, xt.username, xt.password, action, extra); }

  function getJson(url, timeout) {
    return EP.Http.get(url, timeout || 30000).then(function (response) {
      if (response.status < 200 || response.status >= 300) return null;
      return EP.Http.json(response);
    }, function () { return null; });
  }

  /* Conexões livres na lista (max_connections − active_cons do Xtream) no
   * momento em que ela foi carregada; 0 = desconhecido (M3U) ou só uma. */
  function noteFreeConnections(info) {
    var max = Number(info && info.max_connections) || 0, active = Number(info && info.active_cons) || 0;
    EP.CatalogService.freeConnections = max > 0 ? Math.max(0, max - active) : 0;
  }

  function loadM3u(playlist) {
    noteFreeConnections(null);
    return EP.Http.get(playlist.credentials.url, 60000).then(function (response) {
      if (response.status < 200 || response.status >= 300) throw new Error('O servidor da lista não aceitou a solicitação.');
      var getPhp = /\/get\.php\?/i.test(playlist.credentials.url || '');
      if (!response.text || (getPhp && emptyish(bodyText(response)))) throw new Error(getPhp ? INACTIVE : 'A lista retornou vazia.');
      var head = response.text.slice(0, 64).replace(/^[\s\uFEFF]+/, '');
      if (getPhp && head.charAt(0) !== '#') {
        var info = head.charAt(0) === '{' ? lenientJson(bodyText(response)) : null;
        var problem = info && info.user_info ? accountProblem(info.user_info) : textProblem(bodyText(response));
        if (problem) throw new Error(problem);
      }
      if (head.charAt(0) === '[' || head.charAt(0) === '{') throw new Error('O link cadastrado é uma API Xtream, não um arquivo M3U. No Portal, cadastre a lista como Xtream (servidor, usuário e senha).');
      var parsed = R().parseM3u(response.text);
      if (!parsed.items.length) throw new Error('A lista M3U não tem canais ou está num formato não reconhecido.');
      var epgUrl = playlist.epgUrl || parsed.epgUrl || '';
      return { ok: true, lazy: false, channels: parsed.items, categories: parsed.categories, epg: epgUrl ? { kind: 'xmltv', url: epgUrl } : null };
    }, function (error) { return explainFailure(playlist.credentials.url, error, 'Não foi possível carregar a lista M3U.'); });
  }

  function loadXtream(playlist) {
    var c = playlist.credentials;
    var xt = { host: String(c.host).replace(/\/+$/, ''), username: c.username, password: c.password, liveExtension: 'ts' };
    return EP.Http.get(apiUrl(xt, ''), 30000).then(function (response) {
      var status = response.status;
      if (status === 401 || status === 403) throw new Error('O servidor recusou o acesso (HTTP ' + status + '). Confira o usuário e a senha da lista ou fale com a sua revenda.');
      if (status >= 500) throw new Error('O servidor da lista está fora do ar ou sobrecarregado (HTTP ' + status + '). Tente novamente em alguns minutos.');
      var text = bodyText(response), account = lenientJson(text);
      if (!account || typeof account !== 'object' || !account.user_info) return notAList(xt, text, account);
      if (EP.Clock && account.server_info) EP.Clock.noteTimestamp(account.server_info.timestamp_now);
      var problem = accountProblem(account.user_info);
      noteFreeConnections(account.user_info);
      if (problem) throw new Error(problem);
      var formats = account.user_info.allowed_output_formats || [];
      for (var i = 0; i < formats.length; i++) if (EP.lower(formats[i]) === 'm3u8') xt.liveExtension = 'm3u8';
      return Promise.all([
        getJson(apiUrl(xt, 'get_live_categories')), getJson(apiUrl(xt, 'get_vod_categories')), getJson(apiUrl(xt, 'get_series_categories'))
      ]);
    }, function (error) { return explainFailure(xt.host, error, 'Não foi possível conectar ao servidor da lista.'); }).then(function (lists) {
      var rules = R();
      var live = rules.xtreamCategoryList(lists[0]), movies = rules.xtreamCategoryList(lists[1]), series = rules.xtreamCategoryList(lists[2]);
      if (!live.length && !movies.length && !series.length) throw new Error('O servidor não retornou categorias.');
      // Semente para o Início (Novidades): a categoria de lançamentos de filmes e de séries
      // (ex.: "Lançamentos", "Novidades", "Recentes"); sem ela, a 1ª categoria.
      var seeds = [];
      if (movies.length) seeds.push(Catalog.loadCategory(xt, 'movies', newsCategory(movies), SEED_LIMIT));
      if (series.length) seeds.push(Catalog.loadCategory(xt, 'series', newsCategory(series), SEED_LIMIT));
      return Promise.all(seeds).then(function (loaded) {
        var items = [];
        for (var i = 0; i < loaded.length; i++) items = items.concat(loaded[i].items);
        var names = [];
        for (i = 0; i < live.length; i++) names.push(live[i].name);
        var epg = playlist.epgUrl ? { kind: 'xmltv', url: playlist.epgUrl } : { kind: 'xtream', host: xt.host, username: xt.username, password: xt.password };
        return { ok: true, lazy: true, xtream: xt, liveCategories: live, movieCategories: movies, seriesCategories: series, channels: items, categories: names, epg: epg };
      });
    });
  }

  var ACTIONS = { live: 'get_live_streams', movies: 'get_vod_streams', series: 'get_series' };

  var Catalog = EP.CatalogService = {
    newsCategory: newsCategory,
    newsItems: newsItems,
    /* Resolve { ok, items } com os títulos de Novidades na ordem final. */
    recentTitles: function (xt, movieCategories, seriesCategories) {
      var movieNames = categoryNames(movieCategories), seriesNames = categoryNames(seriesCategories);
      return Catalog.rawList(xt, 'movies').then(function (raw) {
        if (raw === null) return { ok: false, items: [] };
        var movies = toItems('movies', xt, raw, newestMovieSpans(raw, movieNames, RECENT_WANTED), movieNames);
        raw = null;
        if (movies.length >= RECENT_WANTED) return { ok: true, items: movies };
        return Catalog.rawList(xt, 'series').then(function (seriesRaw) {
          if (seriesRaw === null) return { ok: true, items: movies };
          return { ok: true, items: movies.concat(toItems('series', xt, seriesRaw, firstSeriesSpans(seriesRaw, seriesNames, RECENT_WANTED - movies.length), seriesNames)) };
        });
      }, function () { return { ok: false, items: [] }; });
    },
    load: function (playlist) {
      if (!playlist || !playlist.credentials) return Promise.reject(new Error('A lista vinculada ainda não possui uma fonte compatível.'));
      if (playlist.sourceType !== 'xtream') {
        // listas salvas antes da correção podem ter um link Xtream marcado como M3U
        var asXtream = R().xtreamFromUrl(playlist.credentials.url);
        if (asXtream) playlist = EP.extend(EP.extend({}, playlist), { sourceType: 'xtream', credentials: EP.extend({ m3uUrl: playlist.credentials.url }, asXtream) });
      }
      if (playlist.sourceType !== 'xtream') return loadM3u(playlist);
      // Lista enviada como M3U e convertida para Xtream: se o servidor não liberar
      // a API Xtream, volta para o M3U original (só links get.php; player_api é JSON).
      var m3uUrl = playlist.credentials.m3uUrl;
      return loadXtream(playlist).then(null, function (error) {
        if (!m3uUrl || /\/(player_api|panel_api)\.php/i.test(m3uUrl)) throw error;
        return loadM3u(EP.extend(EP.extend({}, playlist), { sourceType: 'm3u', credentials: { url: m3uUrl } }));
      });
    },

    /* Títulos de uma categoria. Resolve sempre: { ok, items, error? }. */
    loadCategory: function (xt, kind, category, limit) {
      return EP.Http.get(apiUrl(xt, ACTIONS[kind], { category_id: category.id }), 45000).then(function (response) {
        var body = EP.Http.json(response);
        if (response.status < 200 || response.status >= 300 || !body || body.length === undefined) return { ok: false, items: [], error: 'Não foi possível carregar esta categoria. Tente novamente.' };
        var items = R().xtreamCategoryItems(kind, xt.host, xt.username, xt.password, body, category.name, xt.liveExtension, limit || CATEGORY_LIMIT);
        // Total do servidor (vai junto com a lista, inclusive no cache): a grade
        // avisa quando a categoria passa do limite carregado.
        items.serverTotal = body.length;
        return { ok: true, items: items };
      }, function () { return { ok: false, items: [], error: 'Não foi possível carregar esta categoria. Tente novamente.' }; });
    },

    /* Busca no catálogo inteiro: baixa a lista completa de cada tipo uma vez
     * por sessão (texto) e só converte em itens os títulos encontrados. */
    rawCache: {},
    search: function (xt, query, kinds, categoryNames) {
      var needle = normalize(query);
      kinds = kinds && kinds.length ? kinds : ['movies', 'series', 'live'];
      if (!needle) return Promise.resolve({ ok: true, items: [] });
      var failed = 0;
      return Promise.all(kinds.map(function (kind) {
        return Catalog.rawList(xt, kind).then(function (raw) {
          if (raw === null) { failed++; return []; }
          return scan(raw, needle, kind, xt, (categoryNames && categoryNames[kind]) || {});
        });
      })).then(function (groups) {
        var items = [];
        for (var i = 0; i < groups.length; i++) items = items.concat(groups[i]);
        return { ok: failed < kinds.length, items: items, error: failed >= kinds.length ? 'Não foi possível consultar o servidor da lista.' : '' };
      });
    },
    rawList: function (xt, kind) {
      var key = xt.host + '|' + xt.username + '|' + kind;
      scheduleRawCacheRelease();
      if (Catalog.rawCache[key]) return Catalog.rawCache[key];
      var promise = EP.Http.get(apiUrl(xt, ACTIONS[kind]), 120000).then(function (response) {
        if (response.status < 200 || response.status >= 300 || !response.text) { delete Catalog.rawCache[key]; return null; }
        return response.text;
      }, function () { delete Catalog.rawCache[key]; return null; });
      Catalog.rawCache[key] = promise;
      return promise;
    },
    clearSearchCache: function () { Catalog.rawCache = {}; }
  };

  /* O texto bruto da busca (filmes + séries + canais) pode passar de dezenas de
   * MB: sai da memória depois de 5 min sem buscar e volta a ser baixado na
   * próxima busca. */
  var RAW_CACHE_IDLE_MS = 5 * 60 * 1000, rawCacheTimer = null;
  function scheduleRawCacheRelease() {
    if (rawCacheTimer) clearTimeout(rawCacheTimer);
    rawCacheTimer = setTimeout(function () { rawCacheTimer = null; Catalog.clearSearchCache(); }, RAW_CACHE_IDLE_MS);
  }

  function normalize(value) {
    var s = EP.lower(String(value || '')).replace(/^\s+|\s+$/g, '');
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (_) {}
    return s;
  }

  /* Percorre os campos "name" do JSON cru; cada objeto Xtream é plano (só
   * listas simples dentro), então { … } em volta do achado é o item inteiro. */
  function scan(raw, needle, kind, xt, names) {
    var re = /"name"\s*:\s*"((?:[^"\\]|\\.)*)"/g, match, found = [], seen = {};
    while ((match = re.exec(raw)) && found.length < SEARCH_LIMIT) {
      var name;
      try { name = JSON.parse('"' + match[1] + '"'); } catch (_) { continue; }
      if (normalize(name).indexOf(needle) === -1) continue;
      var start = raw.lastIndexOf('{', match.index), end = raw.indexOf('}', match.index);
      if (start === -1 || end === -1) continue;
      var stream;
      try { stream = JSON.parse(raw.slice(start, end + 1)); } catch (_) { continue; }
      var category = names[String(stream.category_id)] || '';
      var item = R().xtreamCategoryItems(kind, xt.host, xt.username, xt.password, [stream], category, xt.liveExtension, 1)[0];
      if (item && !seen[item.id]) { seen[item.id] = true; found.push(item); }
    }
    return found;
  }
}(window.EP));
