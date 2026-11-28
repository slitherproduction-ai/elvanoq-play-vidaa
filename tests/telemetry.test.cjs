// Diagnóstico anônimo de reprodução: eventos do player, limites e envio em lote.
const assert = require('node:assert/strict');
global.window = global;
global.document = { visibilityState: 'visible' };
global.EP = { VERSION: '9.9.9', extend(t) { for (let i = 1; i < arguments.length; i++) Object.assign(t, arguments[i] || {}); return t; } };
const sent = [];
EP.Http = { postJson(url, payload) { sent.push({ url, payload }); return Promise.resolve({ status: 200 }); } };
EP.Portal = { deviceCode: () => 'TV-ABC123' };
let clock = 1000000;
Date.now = () => clock;
const timers = [];
global.setTimeout = (fn, ms) => { timers.push({ fn, ms, at: clock + ms }); return timers.length; };
global.clearTimeout = () => {};
global.setInterval = () => 0; global.clearInterval = () => {};
require('../public/src/core/telemetry.js');
require('../public/src/views/playerView.js');
const T = EP.Telemetry, P = EP.PlayerView.prototype;

// Host sem usuário/senha nem caminho; formato pela extensão.
assert.equal(T.hostOf('http://user:pass@srv.exemplo.com:8080/live/u/p/1.ts'), 'srv.exemplo.com:8080');
assert.equal(T.formatOf('http://h/live/u/p/1.m3u8?token=x'), 'hls');
assert.equal(T.formatOf('http://h/live/u/p/1.ts'), 'ts');
assert.equal(T.formatOf('http://h/movie/u/p/9.mkv'), 'mkv');

function fakeLive() {
  return {
    video: { currentTime: 0, ended: false }, content: { id: '77', title: 'Canal Teste', liveQueue: [1] },
    currentUrl: 'http://user:pw@iptv.exemplo.com/live/user/pw/77.ts',
    failed: false, awaitingNextEpisode: false, userPaused: false, hint: { textContent: '' }, osdTimer: { stop() {} },
    showOsd() {}, defaultHint() { return 'ok'; }, isLive() { return true; }, isCatchup() { return false; }, stopWatchdog() {},
    load() { this.video.currentTime = 0; }, showFatal(m) { this.fatal = m; }
  };
}
// 1.2.8: a reconexão depois de travar é agendada; dispara quando o relógio chega.
function fireReload(f) { const t = f.reloadTimer && timers[f.reloadTimer - 1]; if (t && t.at <= clock) { f.reloadTimer = null; t.fn(); } }
function run(f, sec, playing) { for (let s = 0; s < sec; s += 4) { clock += 4000; fireReload(f); if (playing) f.video.currentTime += 4; P.watchTick.call(f); } }

// Travou no ao vivo e voltou: stall + recovered.
T.startSession();
let f = fakeLive(); P.startWatchdog.call(f); run(f, 40, true); run(f, 24, false); run(f, 12, true);
let events = T.queue.map((e) => e.event);
assert.deepEqual(events, ['stall', 'recovered']);
const stall = T.queue[0];
assert.equal(stall.server_host, 'iptv.exemplo.com');
assert.equal(stall.content_type, 'live'); assert.equal(stall.stream_format, 'ts');
assert.equal(stall.channel_name, 'Canal Teste'); assert.equal(stall.attempt, 1);
assert.ok(stall.duration_ms >= 20000);
assert.ok(!JSON.stringify(T.queue).includes('pw'), 'senha nunca vai no envio');

// Limite de carregamentos por sessão (no máximo 10 "buffering").
T.queue.length = 0; T.startSession();
for (let i = 0; i < 15; i++) T.fromPlayer(f, 'buffering', { duration_ms: 3000 });
assert.equal(T.queue.length, 10);

// Envio em lote: 1 POST com plataforma, versão e código da TV.
timers.length = 0; T.timer = null; T.lastSentAt = 0;
T.schedule(); timers.pop().fn();
assert.equal(sent.length, 1);
const body = sent[0].payload;
assert.equal(body.action, 'report'); assert.equal(body.platform, T.platform); assert.equal(body.app_version, '9.9.9');
assert.equal(body.device_code, 'TV-ABC123'); assert.equal(body.events.length, 10);
assert.equal(T.queue.length, 0);
console.log('telemetry ok');
// Incident IDs correlate retries; independent incidents remain separate.
T.queue=[];T.startSession();T.fromPlayer(f,'stall');T.fromPlayer(f,'open_fail');T.fromPlayer(f,'recovered');T.fromPlayer(f,'stall');
assert.equal(T.queue[0].incident_id,T.queue[1].incident_id);assert.equal(T.queue[0].incident_id,T.queue[2].incident_id);assert.notEqual(T.queue[0].incident_id,T.queue[3].incident_id);assert.equal(new Set(T.queue.map(e=>e.event_id)).size,4);assert(T.queue.every(e=>e.occurred_at));
// Watch time excludes paused playback, seeking, background and large jumps.
T.queue=[];T.startSession(f);f.video.paused=false;f.video.seeking=false;f.video.currentTime=0;T.progress(f);
for(let i=0;i<16;i++){clock+=4000;f.video.currentTime+=4;T.progress(f);}
assert.equal(T.session.watched,64000);assert.equal(T.queue.filter(e=>e.event==='session_playing').length,1);assert.equal(T.queue.filter(e=>e.event==='watch_time').length,1);
f.video.paused=true;clock+=4000;f.video.currentTime+=4;T.progress(f);assert.equal(T.session.watched,64000);
f.video.paused=false;f.video.seeking=true;clock+=4000;f.video.currentTime+=200;T.progress(f);assert.equal(T.session.watched,64000);
f.video.seeking=false;document.visibilityState='hidden';clock+=4000;f.video.currentTime+=4;T.progress(f);assert.equal(T.session.watched,64000);document.visibilityState='visible';
T.endSession();T.endSession();assert.equal(T.queue.filter(e=>e.event==='session_end').length,1);assert.equal(T.queue.filter(e=>e.event==='watch_time'||e.event==='session_end').reduce((s,e)=>s+e.duration_ms,0),64000);
console.log('Telemetry v2: incident correlation, event IDs, active watch time and idempotent session close OK');

// 1.2.8: destravado pelo micro-salto -> recovered com detail 'nudge'.
T.queue=[];T.startSession();f=fakeLive();f.video.paused=false;f.video.readyState=2;f.video.play=()=>{};P.startWatchdog.call(f);
const realBuf=T.bufferMs;T.bufferMs=()=>15000;run(f,20,true);run(f,8,false);run(f,8,true);T.bufferMs=realBuf;
assert.deepEqual(T.queue.filter(e=>e.event!=='session_start').map(e=>e.event+':'+e.detail),['recovered:nudge']);
// Sistema da TV pelo navegador quando o MSX não expõe o webapis.
assert.equal(T.systemOf('Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 76.0.3809.146/6.0 TV Safari/537.36'),'Tizen 6.0');
assert.equal(T.systemOf('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/87.0.4280.88 Safari/537.36'),'webOS Chrome 87');
assert.equal(T.systemOf(''),'');
console.log('1.2.8: recovered nudge e sistema da TV OK');
