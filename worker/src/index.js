/* ELVANOQ Play — Worker da versão VIDAA (direto ou pelo Media Station X).
 *
 * Um único domínio (fora do .app, servido em HTTP) entrega:
 *   GET  /msx/start.json   start parameter do MSX (o usuário digita só o domínio)
 *   GET  /msx/launch.json  página do MSX com o bloco "ELVANOQ Play"
 *   GET  /                 o app (pasta public/, via Workers Assets)
 *   POST /api/portal       relay para o portal-control (ações das TVs web)
 *   GET  /api/fetch?u=     relay de listas: Xtream API, M3U e EPG (CORS)
 *
 * O vídeo NÃO passa por aqui: a TV toca direto do servidor da lista.
 */

const PORTAL_URL = 'https://xrrgjssvdqvtrqhxpask.supabase.co/functions/v1/portal-control';
const PORTAL_ACTIONS = new Set(['webos-device-register', 'webos-license-status', 'webos-playlist-sync', 'server-code-resolve']);
const FETCH_TIMEOUT_MS = 60000;
const FETCH_MAX_BYTES = 80 * 1024 * 1024; // listas M3U e XMLTV grandes
const DEVICE_CACHE_SECONDS = 600;
const USER_AGENT = 'ELVANOQPlay-VIDAA/1.2';

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }
});

/* O app precisa rodar em HTTP: os streams IPTV quase sempre são http:// e,
 * numa página HTTPS, as TVs mais novas bloqueiam o vídeo (conteúdo misto). */
function appOrigin(url, env) {
  const host = env.PUBLIC_HOST || url.host;
  return (env.APP_SCHEME || 'http') + '://' + host;
}

/* A versão no endereço faz a TV baixar o ícone de novo quando ele muda
 * (a imagem fica 1 h em cache com o mesmo endereço). */
function iconUrl(origin, env) {
  return origin + '/images/elvanoq-app-icon-512.png?v=' + encodeURIComponent(env.APP_VERSION || '1.2.14');
}

function startJson(url, env) {
  const origin = appOrigin(url, env);
  return {
    name: 'ELVANOQ Play',
    version: env.APP_VERSION || '1.2.14',
    parameter: 'content:' + origin + '/msx/launch.json',
    welcome: 'none',
    launcher: { image: iconUrl(origin, env), color: 'msx-black-soft' }
  };
}

function launchJson(url, env) {
  const origin = appOrigin(url, env);
  const action = 'link:' + origin + '/?v=' + encodeURIComponent(env.APP_VERSION || '1.2.14');
  const page = {
    type: 'pages',
    headline: 'ELVANOQ Play',
    background: origin + '/images/elvanoq-login-tv-backdrop.jpg',
    template: { type: 'separate', layout: '0,0,12,6', color: 'msx-glass' },
    items: [{
      layout: '3,1,6,4',
      image: iconUrl(origin, env),
      imageFiller: 'height',
      title: 'Abrir ELVANOQ Play',
      titleFooter: 'Pressione OK',
      action
    }]
  };
  // AUTO_OPEN=true abre o app direto ao iniciar o MSX (sem o bloco intermediário).
  if (env.AUTO_OPEN === 'true') page.action = action;
  return page;
}

/* ---------- relay do Portal ---------- */
async function portal(request, env) {
  const raw = await request.text();
  if (raw.length > 16384) return json({ error: 'Dados muito extensos.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Solicitação inválida.' }, 400); }
  if (!body || typeof body !== 'object' || !PORTAL_ACTIONS.has(body.action)) return json({ error: 'Ação não permitida.' }, 403);
  const key = env.PORTAL_KEY;
  const upstream = await fetch(PORTAL_URL, {
    method: 'POST',
    // Sem cabeçalho Origin: o Portal trata como cliente nativo (igual LG/Roku).
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', apikey: key, Authorization: 'Bearer ' + key, 'User-Agent': USER_AGENT },
    body: JSON.stringify(body)
  }).catch(() => null);
  if (!upstream) return json({ error: 'Portal indisponível.' }, 502);
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  const retry = upstream.headers.get('Retry-After');
  if (retry) headers['Retry-After'] = retry;
  return new Response(await upstream.text(), { status: upstream.status, headers });
}

/* ---------- relay de listas ---------- */
function blockedHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^(0|10|127)\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  return false;
}

/* Só a TV registrada no Portal usa o relay. A resposta do Portal fica em
 * cache por 10 min para não gastar a cota de 60 consultas/15 min. */
async function deviceAllowed(deviceId, deviceKey, env, ctx) {
  if (!/^[a-f0-9]{64}$/.test(deviceId) || !/^\d{6,128}$/.test(deviceKey)) return false;
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(deviceId + ':' + deviceKey))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const cacheKey = new Request('https://cache.elvanoq/device/' + digest);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return (await hit.text()) === '1';
  const r = await fetch(PORTAL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.PORTAL_KEY, Authorization: 'Bearer ' + env.PORTAL_KEY, 'User-Agent': USER_AGENT },
    body: JSON.stringify({ action: 'webos-license-status', device_id: deviceId, device_key: deviceKey, platform: env.PLATFORM || 'vidaa' })
  }).catch(() => null);
  if (!r) return false; // Portal fora do ar: não libera o relay
  // 200 = TV conhecida (ativa, pendente ou expirada). 403 = identidade/chave inválidas.
  const ok = r.status === 200;
  ctx.waitUntil(cache.put(cacheKey, new Response(ok ? '1' : '0', { headers: { 'Cache-Control': 'max-age=' + (ok ? DEVICE_CACHE_SECONDS : 60) } })));
  return ok;
}

async function relayFetch(url, env, request, ctx) {
  const target = url.searchParams.get('u') || '';
  let t;
  try { t = new URL(target); } catch { return json({ error: 'URL inválida.' }, 400); }
  if (!['http:', 'https:'].includes(t.protocol) || t.username || t.password || blockedHost(t.hostname)) return json({ error: 'Destino não permitido.' }, 400);
  if (!(await deviceAllowed(request.headers.get('X-EP-Device') || '', request.headers.get('X-EP-Key') || '', env, ctx))) {
    return json({ error: 'TV não registrada no Portal.' }, 403);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetch(t.toString(), { headers: { 'User-Agent': USER_AGENT, Accept: '*/*' }, redirect: 'follow', signal: controller.signal });
  } catch {
    clearTimeout(timer);
    return json({ error: 'O servidor da lista não respondeu.' }, 504, { 'X-EP-Status': '0' });
  }
  clearTimeout(timer);
  const type = (upstream.headers.get('Content-Type') || '').toLowerCase();
  if (/^(video|audio|image)\//.test(type) || type.includes('mpegurl') && /\.ts(\?|$)/.test(t.pathname)) {
    return json({ error: 'O relay não transmite vídeo.' }, 415);
  }
  const length = parseInt(upstream.headers.get('Content-Length') || '0', 10);
  if (length > FETCH_MAX_BYTES) return json({ error: 'Lista grande demais.' }, 413);
  const headers = { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-EP-Status': String(upstream.status) };
  return new Response(limitBody(upstream.body, FETCH_MAX_BYTES), { status: upstream.status, headers });
}

/* O Content-Length nem sempre vem (respostas em partes): conta os bytes que
 * passam e corta a transferência no limite, para uma lista sem fim não gastar
 * a cota do Worker. */
export function limitBody(body, maxBytes) {
  if (!body) return body;
  let seen = 0;
  return body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > maxBytes) {
        controller.error(new Error('Lista grande demais.'));
        return;
      }
      controller.enqueue(chunk);
    }
  }));
}

// Keep already-uploaded assets compatible and bypass the old one-hour script cache.
export async function licenseClientAsset(response, path) {
  if (!response.ok) return response;
  if (path === '/src/services/portalService.js') {
    const source = (await response.text()).replace("return Portal.request('server-code-resolve', { code: code }).then(function (r) {", "return Portal.ensureIdentity().then(function () {\n        return Portal.register();\n      }).then(function (registered) {\n        if (!registered.ok) return registered;\n        return Portal.request('server-code-resolve', EP.extend({ code: code }, Portal.identityPayload()));\n      }).then(function (r) {");
    const headers = new Headers(response.headers); headers.delete('Content-Length'); headers.delete('ETag');
    headers.set('Cache-Control', 'no-store'); headers.set('Content-Type', 'application/javascript; charset=utf-8');
    return new Response(source, {status: response.status, headers});
  }
  if (path === '/' || path.endsWith('.html')) {
    const source = (await response.text()).replace('src="src/services/portalService.js"', 'src="src/services/portalService.js?v=code-license-1"');
    const headers = new Headers(response.headers); headers.delete('Content-Length'); headers.delete('ETag'); headers.set('Cache-Control','no-cache');
    return new Response(source, {status: response.status, headers});
  }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/health') return json({ ok: true, app: 'elvanoq-play-msx', version: env.APP_VERSION || '1.2.14' });
    if (path === '/msx/start.json') return json(startJson(url, env), 200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=300' });
    if (path === '/msx/launch.json') return json(launchJson(url, env), 200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=300' });
    if (path === '/api/portal') {
      if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
      return portal(request, env);
    }
    if (path === '/api/fetch') {
      if (request.method !== 'GET') return json({ error: 'Método não permitido.' }, 405);
      return relayFetch(url, env, request, ctx);
    }
    // Arquivos do app. Nunca redireciona para HTTPS (ver appOrigin).
    const response = await licenseClientAsset(await env.ASSETS.fetch(request), path);
    const out = new Response(response.body, response);
    out.headers.set('Cache-Control', path === '/src/services/portalService.js' ? 'no-store' : path === '/' || path.endsWith('.html') ? 'no-cache' : 'public, max-age=3600');
    return out;
  }
};

