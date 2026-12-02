/* "Bem-vindo de volta" — redesign autoral, igual ao canvas (BemvindoTV).
 * TV licenciada com lista salva abre direto nesta tela enquanto confere a
 * licença, conecta no servidor da lista e carrega o catálogo. O anel fino
 * avança com essas etapas reais (não por tempo) e um cometa gira em volta.
 * No fim: totais contando, "Continuar de onde parou" (se houver) e saída em
 * íris para a Início. Qualquer falha some com a tela e a ativação/janela de
 * problema aparecem como antes.
 * Desenhado nas medidas do canvas (1324×745) e ampliado 1,45× para o palco
 * 1920×1080. Animações só com transform/opacity (fluido em TVs fracas).
 */
(function (EP) {
  'use strict';
  var S = EP.Stage;
  var R = 100, C = 2 * Math.PI * R;
  var STAGES = ['Conferindo a licença', 'Conectando ao servidor', 'Carregando o catálogo', 'Tudo pronto'];
  var FILL = [30, 62, 92, 100];
  var TIPS = [
    'No ao vivo, aperte → duas vezes para abrir as opções do canal.',
    'Segure OK num canal ou filme para salvar na Minha Lista.',
    'Em Ajustes você esconde as categorias que não usa.'
  ];
  var TIP_MS = 3000, MAX_MS = 60000, TICK_MS = 70;

  function greeting(date) {
    var h = (date || new Date()).getHours();
    return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function WelcomeView(stage) {
    var root = this.root = S.group(stage, { visible: false });
    root.style.cssText += ';width:1920px;height:1080px;z-index:46;background:#080B11;overflow:hidden';
    var box = this.box = el('div', 'position:absolute;left:0;top:0;width:1324px;height:745px;font-family:Inter,sans-serif;color:#EEF2F8;-webkit-transform-origin:0 0;transform-origin:0 0;-webkit-transform:scale(1.4502);transform:scale(1.4502);overflow:hidden');
    root.appendChild(box);
    box.appendChild(el('div', 'position:absolute;left:0;top:0;right:0;bottom:0;background:url(images/elvanoq-login-tv-backdrop.jpg) center 30%/cover no-repeat;opacity:0.32;-webkit-filter:saturate(0.6);filter:saturate(0.6)'));
    box.appendChild(el('div', 'position:absolute;left:0;top:0;right:0;bottom:0;background:radial-gradient(ellipse at 50% 38%,rgba(8,11,17,0.55),#080B11 75%)'));
    var col = el('div', 'position:absolute;left:0;top:0;width:1324px;height:745px;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;-webkit-align-items:center;align-items:center;padding-top:120px;box-sizing:border-box');
    box.appendChild(col);

    var ring = el('div', 'position:relative;width:224px;height:224px;-webkit-flex:none;flex:none');
    ring.innerHTML =
      '<svg width="224" height="224" viewBox="0 0 224 224" style="position:absolute;left:0;top:0;-webkit-transform:rotate(-90deg);transform:rotate(-90deg)">' +
        '<circle cx="112" cy="112" r="' + R + '" fill="none" stroke="rgba(238,242,248,0.08)" stroke-width="2"></circle>' +
        '<circle class="wbp" cx="112" cy="112" r="' + R + '" fill="none" stroke="#EEF2F8" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + C.toFixed(2) + '"></circle>' +
      '</svg>' +
      '<div class="wb-comet2" style="position:absolute;left:0;top:0;width:224px;height:224px">' +
        '<div style="position:absolute;left:108px;top:8px;width:8px;height:8px;border-radius:4px;background:#EEF2F8"></div>' +
        '<div style="position:absolute;left:84px;top:10px;width:24px;height:3px;border-radius:2px;background:linear-gradient(90deg,rgba(238,242,248,0),rgba(238,242,248,0.55))"></div>' +
      '</div>' +
      '<div style="position:absolute;left:56px;top:56px;width:112px;height:112px;background:url(images/elvanoq-mark.png?v=ep-20261202) center/contain no-repeat"></div>';
    col.appendChild(ring);
    this.progress = ring.querySelector('.wbp');
    this.comet = ring.querySelector('.wb-comet2');

    this.greetingEl = col.appendChild(el('div', 'margin-top:28px;font-size:14px;line-height:18px;color:#8C97A8;max-width:900px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'));
    col.appendChild(el('div', 'margin-top:6px;font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.02em', 'Bem-vindo de volta'));
    this.stageEl = col.appendChild(el('div', 'margin-top:10px;font-size:14px;line-height:18px;color:#B8C1CE'));
    this.countsEl = col.appendChild(el('div', 'margin-top:10px;font-size:14px;line-height:18px;color:#B8C1CE;display:none'));
    this.card = col.appendChild(el('div', 'display:none;margin-top:28px;-webkit-align-items:center;align-items:center;padding:10px 16px 10px 10px;border-radius:14px;border:1px solid rgba(238,242,248,0.12);background:rgba(16,21,31,0.85);opacity:0;-webkit-transition:opacity 400ms ease,-webkit-transform 400ms ease;transition:opacity 400ms ease,transform 400ms ease;-webkit-transform:translateY(10px);transform:translateY(10px)'));
    this.cardThumb = this.card.appendChild(el('div', 'width:44px;height:62px;border-radius:7px;background:#10151F center/cover no-repeat;-webkit-flex:none;flex:none;margin-right:14px'));
    var cardText = this.card.appendChild(el('div', ''));
    cardText.appendChild(el('div', 'font-size:14px;line-height:18px;color:#8C97A8', 'Continuar de onde parou'));
    this.cardTitle = cardText.appendChild(el('div', 'margin-top:3px;font-size:15px;line-height:20px;font-weight:600;max-width:420px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'));
    var track = cardText.appendChild(el('div', 'margin-top:8px;width:150px;height:3px;border-radius:2px;background:rgba(238,242,248,0.12)'));
    this.cardFill = track.appendChild(el('div', 'width:0;height:3px;border-radius:2px;background:#EEF2F8'));

    this.tips = box.appendChild(el('div', 'position:absolute;left:0;width:1324px;bottom:64px;text-align:center'));
    this.tipBox = this.tips.appendChild(el('div', 'text-align:center;width:560px;margin:0 auto 12px;-webkit-transition:opacity 420ms ease,-webkit-transform 420ms ease;transition:opacity 420ms ease,transform 420ms ease'));
    this.tipBox.appendChild(el('div', 'font-size:14px;line-height:18px;color:#8C97A8;margin-bottom:6px', 'Dica'));
    this.tipText = this.tipBox.appendChild(el('div', 'font-size:15px;line-height:22px;color:#B8C1CE'));
    var dots = this.tips.appendChild(el('div', 'height:5px;font-size:0;line-height:0'));
    this.dots = [];
    for (var i = 0; i < TIPS.length; i++) this.dots.push(dots.appendChild(el('div', 'display:inline-block;vertical-align:top;height:5px;border-radius:3px;margin:0 3px;-webkit-transition:width 300ms ease;transition:width 300ms ease')));

    this.active = false;
    this.step = -1;
    this.shown = 0;
  }

  /* Abre a tela (uma vez por abertura do app). */
  WelcomeView.prototype.start = function (name) {
    var self = this;
    name = String(name || '').replace(/^\s+|\s+$/g, '') || 'Minha lista';
    this.greetingEl.textContent = greeting() + ' · ' + name;
    this.countsEl.style.display = 'none';
    this.card.style.display = 'none';
    this.card.style.opacity = '0';
    this.tips.style.display = '';
    this.stageEl.style.display = '';
    this.comet.style.display = '';
    this.root.style.opacity = '1';
    this.setIris(-1);
    this.active = true;
    this.step = -1;
    this.shown = 0;
    this.target = 0;
    this.setStep(0);
    this.tipIndex = this.firstTip();
    this.renderTip(true);
    clearInterval(this.tipTimer);
    this.tipTimer = setInterval(function () { self.tipIndex = (self.tipIndex + 1) % TIPS.length; self.renderTip(false); }, TIP_MS);
    clearInterval(this.ticker);
    this.ticker = setInterval(function () { self.tick(); }, TICK_MS);
    this.spin();
    clearTimeout(this.guard);
    this.guard = setTimeout(function () { if (self.active && self.onTimeout) self.onTimeout(); }, MAX_MS);
    S.show(this.root, true);
  };

  /* Cometa: gira em 2,6 s (rotação por transform; sem keyframes no CSS). */
  WelcomeView.prototype.spin = function () {
    var self = this, started = new Date().getTime();
    clearInterval(this.spinTimer);
    this.spinTimer = setInterval(function () {
      var deg = ((new Date().getTime() - started) % 2600) / 2600 * 360;
      self.comet.style.webkitTransform = 'rotate(' + deg.toFixed(1) + 'deg)';
      self.comet.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
    }, 40);
  };

  /* Começa pela dica ainda não vista nesta TV. */
  WelcomeView.prototype.firstTip = function () {
    var seen = 0;
    try { seen = Number(EP.Registry && EP.Registry.read('welcome_tip')) || 0; } catch (_) {}
    try { if (EP.Registry) EP.Registry.write('welcome_tip', String((seen + 1) % TIPS.length)); } catch (_) {}
    return seen % TIPS.length;
  };

  WelcomeView.prototype.renderTip = function (first) {
    var self = this, box = this.tipBox;
    var show = function () {
      self.tipText.textContent = TIPS[self.tipIndex];
      box.style.opacity = '1'; box.style.webkitTransform = 'none'; box.style.transform = 'none';
      for (var i = 0; i < self.dots.length; i++) {
        self.dots[i].style.width = (i === self.tipIndex ? 16 : 5) + 'px';
        self.dots[i].style.background = i === self.tipIndex ? '#EEF2F8' : 'rgba(238,242,248,0.25)';
      }
    };
    if (first) { show(); return; }
    box.style.opacity = '0'; box.style.webkitTransform = 'translateY(4px)'; box.style.transform = 'translateY(4px)';
    setTimeout(show, 420);
  };

  /* Percentual sobe suave até a etapa atual. */
  WelcomeView.prototype.tick = function () {
    if (this.shown < this.target) this.shown = Math.min(this.target, this.shown + 0.75);
    this.progress.setAttribute('stroke-dashoffset', (C * (1 - this.shown / 100)).toFixed(1));
    if (this.step < 3) this.stageEl.textContent = STAGES[this.step] + ' · ' + Math.round(this.shown) + '%';
  };

  /* 0 licença, 1 servidor, 2 catálogo, 3 pronto. Só avança. */
  WelcomeView.prototype.setStep = function (step) {
    if (!this.active || step <= this.step) return;
    this.step = step;
    this.target = FILL[step];
    if (step === 3) this.shown = 100;
    this.tick();
  };

  /* Último filme/episódio em andamento (sem URL: só título e progresso). */
  WelcomeView.prototype.resumeItem = function () {
    var list = [];
    try { list = (EP.LocalState && EP.LocalState.load().continue_watching) || []; } catch (_) {}
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it.completed && it.progress_seconds > 0 && it.duration_seconds > 0) return it;
    }
    return null;
  };

  /* Totais contando ("1.248 canais · 3.402 filmes"). */
  WelcomeView.prototype.countUp = function (text) {
    var el = this.countsEl, parts = text.split(/(\d[\d.]*)/), started = new Date().getTime(), MS = 1100;
    function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
    function frame() {
      var k = Math.min(1, (new Date().getTime() - started) / MS), out = '';
      for (var i = 0; i < parts.length; i++) out += i % 2 ? fmt(Math.round(Number(parts[i].replace(/\./g, '')) * k)) : parts[i];
      el.textContent = k >= 1 ? text : out;
      if (k < 1) setTimeout(frame, 50);
    }
    frame();
  };

  /* Íris: a Início aparece num círculo que cresce a partir do anel. */
  WelcomeView.prototype.setIris = function (radius) {
    var s = this.root.style, mask = radius < 0 ? 'none' : 'radial-gradient(circle at 960px 336px, transparent ' + radius + 'px, #000 ' + (radius + 1) + 'px)';
    s.webkitMaskImage = mask; s.maskImage = mask;
  };

  WelcomeView.prototype.iris = function (done) {
    var self = this, started = new Date().getTime(), MS = 520, MAX = 2300;
    var t = setInterval(function () {
      var k = Math.min(1, (new Date().getTime() - started) / MS), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      self.setIris(Math.round(MAX * e));
      if (k >= 1) { clearInterval(t); done(); }
    }, 30);
  };

  /* Catálogo pronto: totais, "Continuar de onde parou", íris (done ao abrir a Início). */
  WelcomeView.prototype.finish = function (counts, done) {
    var self = this;
    if (!this.active) { if (done) done(); return; }
    this.setStep(3);
    clearInterval(this.tipTimer);
    this.tips.style.display = 'none';
    this.stageEl.style.display = 'none';
    this.comet.style.display = 'none';
    if (counts) { this.countsEl.style.display = ''; this.countUp(String(counts)); }
    var item = this.resumeItem();
    if (item) {
      this.cardTitle.textContent = (item.series_title || item.title || '') + ' · ' + Math.max(1, Math.round((item.duration_seconds - item.progress_seconds) / 60)) + ' min';
      this.cardFill.style.width = Math.round(150 * Math.min(1, item.progress_seconds / item.duration_seconds)) + 'px';
      this.cardThumb.style.backgroundImage = item.logo ? 'url(' + item.logo + ')' : '';
      this.card.style.display = '-webkit-flex'; this.card.style.display = 'flex';
      setTimeout(function () { self.card.style.opacity = '1'; self.card.style.webkitTransform = 'none'; self.card.style.transform = 'none'; }, 30);
    }
    setTimeout(function () {
      if (done) done();
      self.iris(function () { self.hide(); });
    }, item ? 1600 : 1100);
  };

  WelcomeView.prototype.hide = function () {
    this.active = false;
    clearInterval(this.tipTimer);
    clearInterval(this.ticker);
    clearInterval(this.spinTimer);
    clearTimeout(this.guard);
    this.setIris(-1);
    S.show(this.root, false);
  };

  WelcomeView.prototype.isVisible = function () { return this.active && S.isVisible(this.root); };
  WelcomeView.greeting = greeting;
  EP.WelcomeView = WelcomeView;
}(window.EP));
