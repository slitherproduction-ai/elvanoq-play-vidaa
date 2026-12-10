/* Equivalente ao StandardKeyboardDialog / KeyboardDialog do Roku.
 * O campo de texto abre o teclado virtual nativo da TV (Tizen/webOS) ao receber foco.
 * Foco: campo -> (baixo) botões; ←/→ entre botões; OK confirma; Voltar cancela.
 */
(function (EP) {
  'use strict';

  /* Teclado nativo da TV (Tizen): Concluído = 65376 e Cancelar = 65385 chegam
   * como OK/Voltar. Concluído leva ao próximo campo (ou aos botões) em vez de
   * abrir o nosso teclado por cima; Cancelar só fecha o teclado, não o diálogo. */
  var IME_DONE = 65376, IME_CANCEL = 65385;
  function imeKey(event) { return event ? event.keyCode : 0; }

  function KeyboardDialog(stage, opts) {
    var self = this;
    this.opts = opts;
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'kb-backdrop';
    var card = document.createElement('div');
    card.className = 'kb-card';
    card.innerHTML = '<div class="kb-title"></div><div class="kb-message"></div><input class="kb-input" autocomplete="off" spellcheck="false"><div class="kb-buttons"></div>';
    card.querySelector('.kb-title').textContent = opts.title || '';
    card.querySelector('.kb-message').textContent = opts.message || '';
    this.input = card.querySelector('.kb-input');
    this.input.type = opts.secure ? 'password' : 'text';
    this.input.value = opts.text || '';
    if (opts.placeholder) this.input.placeholder = opts.placeholder;
    this.buttons = [];
    var row = card.querySelector('.kb-buttons');
    for (var i = 0; i < opts.buttons.length; i++) {
      var b = document.createElement('div');
      b.className = 'kb-button';
      b.textContent = opts.buttons[i];
      (function (index) { b.addEventListener('click', function () { self.choose(index); }); }(i));
      row.appendChild(b);
      this.buttons.push(b);
    }
    this.input.addEventListener('click', function () { self.focus(-1); });
    this.backdrop.appendChild(card);
    stage.appendChild(this.backdrop);
    this.focusIndex = -1;
    this.focus(-1);
  }

  KeyboardDialog.prototype.focus = function (index) {
    this.focusIndex = index;
    this.input.className = 'kb-input' + (index === -1 ? ' focused' : '');
    for (var i = 0; i < this.buttons.length; i++) this.buttons[i].className = 'kb-button' + (i === index ? ' focused' : '');
    var input = this.input;
    if (index === -1) setTimeout(function () { try { input.focus(); } catch (_) {} }, 0);
    else { try { input.blur(); } catch (_) {} }
  };

  KeyboardDialog.prototype.openTvKeyboard = function () {
    var self = this;
    if (this.virtualKeyboard) return;
    this.virtualKeyboard = new TvKeyboard(this.backdrop.parentNode, this.input, function (done) {
      self.virtualKeyboard = null;
      self.focus(done ? 0 : -1);
    });
  };

  KeyboardDialog.prototype.choose = function (index) {
    var value = this.input.value;
    this.close();
    if (this.opts.onButton) this.opts.onButton(index, value);
  };

  KeyboardDialog.prototype.close = function () {
    if (this.virtualKeyboard) { var kb = this.virtualKeyboard; this.virtualKeyboard = null; kb.onDone = null; kb.close(false); }
    try { this.input.blur(); } catch (_) {}
    if (this.backdrop.parentNode) this.backdrop.parentNode.removeChild(this.backdrop);
    this.closed = true;
  };

  /* Retorna true quando consumiu a tecla. */
  KeyboardDialog.prototype.handleKey = function (key, event) {
    if (this.virtualKeyboard) return this.virtualKeyboard.handleKey(key, event);
    var cancelIndex = this.buttons.length - 1;
    if (this.focusIndex === -1 && imeKey(event) === IME_DONE) { this.focus(0); return true; }
    if (this.focusIndex === -1 && imeKey(event) === IME_CANCEL) { try { this.input.blur(); } catch (_) {} return true; }
    if (key === 'back') {
      // Backspace dentro do campo apaga texto; só Voltar do controle (461) fecha.
      if (this.focusIndex === -1 && event && event.keyCode === 8) return false;
      this.choose(cancelIndex);
      return true;
    }
    if (this.focusIndex === -1) {
      if (key === 'OK') { this.openTvKeyboard(); return true; }
      if (key === 'down') { this.focus(0); return true; }
      return false; // deixa o campo receber letras, setas internas etc.
    }
    if (key === 'up') { this.focus(-1); return true; }
    if (key === 'left' && this.focusIndex > 0) { this.focus(this.focusIndex - 1); return true; }
    if (key === 'right' && this.focusIndex < this.buttons.length - 1) { this.focus(this.focusIndex + 1); return true; }
    if (key === 'OK') { this.choose(this.focusIndex); return true; }
    return true;
  };

  /* Formulário "Entrar com código" (redesign autoral): três campos curtos,
   * etapas da conexão e o teclado da própria TV abaixo. Mesmo contrato do
   * KeyboardDialog: onButton(índice, valores, formulário). Em "Conectar" o
   * formulário continua aberto para mostrar as etapas e os erros; Cancelar e
   * Voltar fecham. */
  function FormDialog(stage, opts) {
    var self = this;
    this.opts = opts;
    this.form = true;
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'kb-backdrop';
    var card = document.createElement('div');
    card.className = 'kb-card kb-form';
    card.innerHTML = '<div class="kb-title"></div><div class="kb-message"></div><div class="kb-steps"></div><div class="kb-fields"></div><div class="kb-status"></div><div class="kb-buttons"></div>';
    card.querySelector('.kb-title').textContent = opts.title || '';
    card.querySelector('.kb-message').textContent = opts.message || '';
    this.status = card.querySelector('.kb-status');
    this.steps = [];
    var stepsRow = card.querySelector('.kb-steps');
    var stepNames = opts.steps || [];
    for (var s = 0; s < stepNames.length; s++) {
      var step = document.createElement('div');
      step.className = 'kb-step';
      step.innerHTML = '<span class="kb-step-bar"></span><span class="kb-step-name"></span>';
      step.querySelector('.kb-step-name').textContent = stepNames[s];
      stepsRow.appendChild(step);
      this.steps.push(step);
    }
    this.inputs = [];
    var fieldsBox = card.querySelector('.kb-fields');
    for (var f = 0; f < opts.fields.length; f++) {
      var def = opts.fields[f];
      var wrap = document.createElement('label');
      wrap.className = 'kb-field';
      wrap.innerHTML = '<span class="kb-label"></span><input class="kb-input" autocomplete="off" spellcheck="false">';
      wrap.querySelector('.kb-label').textContent = def.label || '';
      var input = wrap.querySelector('.kb-input');
      input.type = def.secure ? 'password' : 'text';
      input.value = def.value || '';
      if (def.placeholder) input.placeholder = def.placeholder;
      (function (index) { input.addEventListener('click', function () { self.focus(index); }); }(f));
      fieldsBox.appendChild(wrap);
      this.inputs.push(input);
    }
    this.buttons = [];
    var row = card.querySelector('.kb-buttons');
    for (var i = 0; i < opts.buttons.length; i++) {
      var b = document.createElement('div');
      b.className = 'kb-button';
      b.textContent = opts.buttons[i];
      (function (index) { b.addEventListener('click', function () { self.choose(index); }); }(i));
      row.appendChild(b);
      this.buttons.push(b);
    }
    this.backdrop.appendChild(card);
    stage.appendChild(this.backdrop);
    this.setProgress(0, '');
    this.focus(0);
  }

  /* Foco: 0..n-1 campos; n.. botões. */
  FormDialog.prototype.focus = function (index) {
    var n = this.inputs.length;
    this.focusIndex = index;
    for (var i = 0; i < n; i++) {
      this.inputs[i].className = 'kb-input' + (i === index ? ' focused' : '');
      if (i !== index) { try { this.inputs[i].blur(); } catch (_) {} }
    }
    for (var j = 0; j < this.buttons.length; j++) this.buttons[j].className = 'kb-button' + (n + j === index ? ' focused' : '');
    var input = index < n ? this.inputs[index] : null;
    if (input) setTimeout(function () { try { input.focus(); } catch (_) {} }, 0);
  };

  FormDialog.prototype.openTvKeyboard = function () {
    var self = this;
    if (this.virtualKeyboard || this.focusIndex >= this.inputs.length) return;
    this.virtualKeyboard = new TvKeyboard(this.backdrop.parentNode, this.inputs[this.focusIndex], function (done) {
      self.virtualKeyboard = null;
      // Concluir vai para o próximo campo (depois do último, para Conectar).
      self.focus(done ? self.focusIndex + 1 : self.focusIndex);
    });
  };

  FormDialog.prototype.values = function () {
    var out = [];
    for (var i = 0; i < this.inputs.length; i++) out.push(this.inputs[i].value);
    return out;
  };

  /* Etapa atual (0 = preenchendo) e a frase de estado; erro pinta de vermelho. */
  FormDialog.prototype.setProgress = function (step, message, isError) {
    for (var i = 0; i < this.steps.length; i++) {
      this.steps[i].className = 'kb-step' + (i < step ? ' done' : i === step ? ' now' : '');
    }
    this.status.textContent = message || '';
    this.status.className = 'kb-status' + (isError ? ' error' : '');
    this.busy = step > 0 && !isError;
  };

  FormDialog.prototype.choose = function (index) {
    var cancelIndex = this.buttons.length - 1;
    if (index === cancelIndex) { this.close(); if (this.opts.onButton) this.opts.onButton(index, this.values(), this); return; }
    if (this.busy) return;
    if (this.opts.onButton) this.opts.onButton(index, this.values(), this);
  };

  FormDialog.prototype.close = function () {
    if (this.virtualKeyboard) { var kb = this.virtualKeyboard; this.virtualKeyboard = null; kb.onDone = null; kb.close(false); }
    for (var i = 0; i < this.inputs.length; i++) { try { this.inputs[i].blur(); } catch (_) {} }
    if (this.backdrop.parentNode) this.backdrop.parentNode.removeChild(this.backdrop);
    this.closed = true;
  };

  FormDialog.prototype.handleKey = function (key, event) {
    if (this.virtualKeyboard) return this.virtualKeyboard.handleKey(key, event);
    var n = this.inputs.length, last = n + this.buttons.length - 1;
    if (this.focusIndex < n && imeKey(event) === IME_DONE) { this.focus(this.focusIndex + 1); return true; }
    if (this.focusIndex < n && imeKey(event) === IME_CANCEL) { try { this.inputs[this.focusIndex].blur(); } catch (_) {} return true; }
    if (key === 'back') {
      if (this.focusIndex < n && event && event.keyCode === 8) return false;
      this.choose(this.buttons.length - 1);
      return true;
    }
    if (this.focusIndex < n) {
      if (key === 'OK') { this.openTvKeyboard(); return true; }
      if (key === 'down') { this.focus(this.focusIndex + 1); return true; }
      if (key === 'up' && this.focusIndex > 0) { this.focus(this.focusIndex - 1); return true; }
      return key === 'up'; // demais teclas ficam com o campo (letras, setas internas)
    }
    if (key === 'up') { this.focus(n - 1); return true; }
    if (key === 'left' && this.focusIndex > n) { this.focus(this.focusIndex - 1); return true; }
    if (key === 'right' && this.focusIndex < last) { this.focus(this.focusIndex + 1); return true; }
    if (key === 'OK') { this.choose(this.focusIndex - n); return true; }
    return true;
  };


  /* Teclado controlado pelo D-pad: o simulador MSX/Tizen e algumas TVs não
   * abrem o IME nativo via input.focus(). Não depende de APIs de plataforma. */
  function TvKeyboard(stage, input, onDone) {
    var self = this;
    this.stage = stage;
    this.input = input;
    this.onDone = onDone;
    this.mode = 'upper';
    this.index = 0;
    this.keys = [];
    this.root = document.createElement('div');
    this.root.className = 'tv-kb';
    this.root.style.cssText = 'position:absolute;left:480px;top:305px;width:960px;padding:28px 32px 32px;box-sizing:border-box;background:#101827;border:2px solid #4f6988;border-radius:24px;box-shadow:0 30px 100px rgba(0,0,0,.85);z-index:85;font-family:Inter,Arial,sans-serif;color:#f4f8ff';
    var title = document.createElement('div');
    title.textContent = 'Digite usando o controle remoto';
    title.style.cssText = 'font-size:26px;font-weight:700;margin-bottom:12px';
    this.preview = document.createElement('div');
    this.preview.style.cssText = 'height:60px;line-height:56px;padding:0 18px;box-sizing:border-box;border:2px solid #00d7ff;border-radius:12px;background:#090f1a;font-size:27px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:16px';
    this.grid = document.createElement('div');
    this.grid.style.cssText = 'display:grid;grid-template-columns:repeat(10,1fr);gap:8px';
    var hint = document.createElement('div');
    hint.textContent = 'Setas: mover    OK: escrever    Voltar: fechar';
    hint.style.cssText = 'font-size:18px;color:#aab8cc;margin-top:15px;text-align:center';
    this.root.appendChild(title); this.root.appendChild(this.preview);
    this.root.appendChild(this.grid); this.root.appendChild(hint);
    stage.appendChild(this.root);
    try { input.blur(); } catch (_) {}
    this.render();
  }

  TvKeyboard.prototype.layout = function () {
    var text = this.mode === 'symbols' ? '1234567890@#$_-+*/=!?.,:;()[]%&' :
      this.mode === 'lower' ? '1234567890qwertyuiopasdfghjklzxcvbnm' :
      '1234567890QWERTYUIOPASDFGHJKLZXCVBNM';
    var out = text.split('');
    while (out.length < 40) out.push('');
    out = out.slice(0, 40);
    out.push('Aa', '#+=', 'Espaço', 'Apagar', 'Limpar', 'Concluir', 'Cancelar');
    return out;
  };
  TvKeyboard.prototype.render = function () {
    var self = this, labels = this.layout();
    this.keys = labels;
    this.grid.innerHTML = '';
    this.preview.textContent = this.input.type === 'password' ?
      Array(this.input.value.length + 1).join('•') : (this.input.value || ' ');
    for (var i = 0; i < labels.length; i++) {
      var label = labels[i];
      var key = document.createElement('div');
      key.textContent = label || ' ';
      key.style.cssText = 'height:56px;line-height:52px;box-sizing:border-box;border-radius:9px;border:2px solid rgba(190,222,255,.15);background:#1a273b;color:#f4f8ff;font-size:23px;font-weight:600;text-align:center;white-space:nowrap';
      if (i >= 40) { key.style.fontSize = '18px'; }
      if (i === this.index) { key.style.background = '#f4f8ff'; key.style.color = '#070b14'; key.style.borderColor = '#00d7ff'; }
      (function (index) { key.addEventListener('click', function () { self.index = index; self.activate(); }); }(i));
      this.grid.appendChild(key);
    }
  };
  TvKeyboard.prototype.activate = function () {
    var key = this.keys[this.index];
    if (!key) return;
    if (key === 'Concluir' || key === 'Cancelar') { this.close(key === 'Concluir'); return; }
    if (key === 'Aa') { this.mode = this.mode === 'upper' ? 'lower' : 'upper'; }
    else if (key === '#+=') { this.mode = this.mode === 'symbols' ? 'upper' : 'symbols'; }
    else if (key === 'Espaço') this.input.value += ' ';
    else if (key === 'Apagar') this.input.value = this.input.value.slice(0, -1);
    else if (key === 'Limpar') this.input.value = '';
    else this.input.value += key;
    this.render();
  };
  TvKeyboard.prototype.handleKey = function (key, event) {
    if (key === 'back') { this.close(false); return true; }
    if (key === 'OK') { this.activate(); return true; }
    var col = this.index % 10, row = Math.floor(this.index / 10), target = this.index;
    if (key === 'left') target = Math.max(0, this.index - 1);
    else if (key === 'right') target = Math.min(this.keys.length - 1, this.index + 1);
    else if (key === 'up') target = Math.max(0, (row - 1) * 10 + col);
    else if (key === 'down') target = Math.min(this.keys.length - 1, (row + 1) * 10 + col);
    else if (/^[0-9]$/.test(key)) { this.input.value += key; this.render(); return true; }
    else return true;
    this.index = target;
    this.render();
    return true;
  };
  TvKeyboard.prototype.close = function (done) {
    if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (this.onDone) this.onDone(!!done);
    this.onDone = null;
  };

  EP.KeyboardDialog = KeyboardDialog;
  EP.FormDialog = FormDialog;
}(window.EP));
