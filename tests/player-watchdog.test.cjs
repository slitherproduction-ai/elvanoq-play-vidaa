// 1.1.1 (paridade Android 2.17.25): retomada automática do player.
// Simula relógio e <video> para checar quando o watchdog reinicia o stream.
const assert = require('node:assert/strict');
global.window = global;
global.document = { visibilityState: 'visible' };
global.EP = {};
require('../public/src/views/playerView.js');
const P = EP.PlayerView.prototype;

let clock = 0;
Date.now = () => clock;
global.setInterval = () => 0;
global.clearInterval = () => {};
// 1.2.8: a reconexão depois de travar é agendada (espera o servidor liberar a conexão).
const pending = new Map(); let nextTimer = 1;
global.setTimeout = (fn, ms) => { const id = nextTimer++; pending.set(id, { fn, at: clock + ms }); return id; };
global.clearTimeout = (id) => { pending.delete(id); };
function fireDue() { for (const [id, t] of [...pending]) if (t.at <= clock) { pending.delete(id); t.fn(); } }

function fake(live) {
  return {
    video: { currentTime: 0, ended: false }, content: { liveQueue: live ? [1] : [] },
    failed: false, awaitingNextEpisode: false, userPaused: false, hint: { textContent: '' }, loads: 0, fatal: '',
    osdTimer: { stop() {} }, showOsd() {}, defaultHint() { return 'ok'; }, isLive() { return live; }, stopWatchdog() {},
    load() { this.loads++; this.video.currentTime = 0; }, showFatal(m) { this.fatal = m; }
  };
}
// Avança `sec` segundos em passos de 4 s (WATCH_MS); com `playing`, o vídeo anda junto.
function run(f, sec, playing) {
  for (let s = 0; s < sec; s += 4) { clock += 4000; fireDue(); if (playing) f.video.currentTime += 4; P.watchTick.call(f); }
}

// Servidor lento: 60 s sem começar não reinicia em ciclo.
let f = fake(true); P.startWatchdog.call(f); run(f, 60, false);
assert.equal(f.loads, 0, 'abertura lenta não reinicia');

// Ao vivo tocando, trava 24 s (> 20 s): reconecta uma vez.
f = fake(true); P.startWatchdog.call(f); run(f, 40, true); run(f, 16, false);
assert.equal(f.loads, 0, 'ao vivo: 16 s parado ainda não reconecta');
run(f, 8, false);
assert.equal(f.loads, 1, 'ao vivo: reconecta depois de 20 s');
// Depois da reconexão o ao vivo recomeça perto de 0: não pode virar "não voltou".
run(f, 120, true);
assert.equal(f.loads, 1); assert.equal(f.fatal, '', 'canal que voltou a tocar não cai na tela de erro');
// Travado de vez: 3 tentativas e tela de erro.
run(f, 200, false);
assert.equal(f.loads, 4); assert.ok(f.fatal);

// Filme: limite de 30 s.
f = fake(false); P.startWatchdog.call(f); run(f, 40, true); run(f, 24, false);
assert.equal(f.loads, 0, 'filme: 24 s parado não reinicia');
run(f, 12, false);
assert.equal(f.loads, 1, 'filme: reinicia depois de 30 s');

// Pausa do usuário não conta.
f = fake(false); P.startWatchdog.call(f); run(f, 20, true); f.userPaused = true; run(f, 120, false);
assert.equal(f.loads, 0, 'pausa não reconecta');

console.log('player-watchdog.test.cjs: ok');
// Confirmed starvation: earlier recovery; buffered/unknown streams keep defaults.
EP.Telemetry={bufferMs:v=>v.ahead,fromPlayer(){}};
f=fake(true);f.video.paused=false;f.video.readyState=2;f.video.ahead=0;P.startWatchdog.call(f);run(f,20,true);run(f,4,false);assert.equal(f.stallRetries||0,0);run(f,4,false);assert.equal(f.stallRetries,1,'empty live buffer retries at 8s');run(f,4,false);assert.equal(f.loads,1,'reopens 2 s later');
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=0;P.startWatchdog.call(f);run(f,20,true);run(f,12,false);assert.equal(f.stallRetries||0,0);run(f,4,false);assert.equal(f.stallRetries,1,'empty VOD buffer retries at 16s (limite 15s)');run(f,4,false);assert.equal(f.loads,1,'reopens 3 s later');
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=5000;P.startWatchdog.call(f);run(f,20,true);run(f,12,false);assert.equal(f.loads,0,'buffered video: micro-salto aos 8 s, sem reconectar');run(f,8,false);assert.equal(f.stallRetries,1,'micro-salto sem efeito: reconecta 6 s depois');
f=fake(false);f.video.ahead=0;f.video.readyState=2;P.startWatchdog.call(f);run(f,20,true);f.video.seeking=true;run(f,120,false);assert.equal(f.loads,0,'seeking never reconnects');f.video.seeking=false;f.seekGraceUntil=clock+8000;run(f,8,false);assert.equal(f.loads,0,'seek grace is protected');
f=fake(true);f.video.ahead=0;f.video.readyState=2;P.startWatchdog.call(f);run(f,20,true);document.visibilityState='hidden';run(f,120,false);assert.equal(f.loads,0,'background never reconnects');document.visibilityState='visible';
console.log('Starvation, buffered stream, seek, grace and background regression tests OK');

// 1.2.8: parado com vídeo já baixado -> micro-salto aos 8 s, sem reconectar.
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=15000;f.video.play=()=>{};P.startWatchdog.call(f);run(f,20,true);
const before=f.video.currentTime;run(f,4,false);assert.equal(f.nudgeAt,0,'4 s ainda não mexe');run(f,4,false);
assert.ok(f.nudgeAt>0,'destrava aos 8 s');assert.ok(Math.abs(f.video.currentTime-before-0.1)<1e-9,'micro-salto de 0,1 s');assert.equal(f.loads,0,'sem nova conexão');
run(f,8,true);assert.equal(f.nudgeAt,0,'voltou a andar: zera');assert.equal(f.loads,0);
// Micro-salto não resolveu: reconecta no tempo normal (30 s do último avanço), uma só vez por travamento.
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=15000;f.video.play=()=>{};P.startWatchdog.call(f);run(f,20,true);
run(f,8,false);assert.ok(f.nudgeAt>0);const firstNudge=f.nudgeAt;run(f,4,false);assert.equal(f.nudgeAt,firstNudge,'um micro-salto por travamento');assert.equal(f.stallRetries||0,0);
run(f,4,false);assert.equal(f.stallRetries,1,'1.2.15: reconecta 6 s depois do micro-salto (16 s, antes 32 s)');assert.equal(f.loads,0,'espera antes de abrir');run(f,4,false);assert.equal(f.loads,1,'abre 3 s depois');
// Busca do usuário continua protegida; o micro-salto do destravar não.
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=15000;f.video.play=()=>{};P.startWatchdog.call(f);run(f,20,true);run(f,8,false);
f.video.seeking=true;run(f,24,false);assert.ok(f.stallRetries>=1,'seek do micro-salto preso não impede a reconexão');f.video.seeking=false;
// Sem buffer conhecido (TV que não informa) ou pausado: nada de micro-salto.
f=fake(false);f.video.paused=false;f.video.readyState=2;f.video.ahead=null;P.startWatchdog.call(f);run(f,20,true);run(f,24,false);assert.equal(f.nudgeAt,0);
f=fake(false);f.video.paused=true;f.video.readyState=2;f.video.ahead=15000;P.startWatchdog.call(f);run(f,20,true);run(f,24,false);assert.equal(f.nudgeAt,0);
// Espera crescente entre tentativas (filme: 3, 6, 10 s) e tela de erro na 4ª.
f=fake(false);P.startWatchdog.call(f);run(f,20,true);const loadsAt=[];const realLoad=f.load;f.load=function(){loadsAt.push(clock);realLoad.call(this);};
const stallsAt=[];for(let i=0;i<60&&!f.fatal;i++){const r=f.stallRetries;run(f,4,false);if(f.stallRetries>r)stallsAt.push(clock);}
assert.equal(loadsAt.length,3);assert.ok(f.fatal);
assert.deepEqual(loadsAt.map((t,i)=>Math.ceil((t-stallsAt[i])/4000)*4000),[4000,8000,12000],'3 s, 6 s e 10 s (no passo de 4 s do relógio)');
console.log('1.2.8: destravar sem reconectar e espera entre tentativas OK');

// 1.2.15: buffer vazio com a rede parada e readyState 4 (Samsung) conta como sem sinal.
f=fake(true);f.video.paused=false;f.video.readyState=4;f.video.networkState=1;f.video.ahead=0;P.startWatchdog.call(f);run(f,20,true);run(f,4,false);assert.equal(f.stallRetries||0,0);run(f,4,false);assert.equal(f.stallRetries,1,'rede parada: 8 s');
f=fake(true);f.video.paused=false;f.video.readyState=4;f.video.networkState=2;f.video.ahead=0;P.startWatchdog.call(f);run(f,20,true);run(f,16,false);assert.equal(f.stallRetries||0,0,'baixando (networkState 2) com readyState 4: espera os 20 s');
console.log('1.2.15: recuperação mais rápida OK');
