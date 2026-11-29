/* Equivalente ao StandardKeyboardDialog / KeyboardDialog do Roku.
 * O campo de texto abre o teclado virtual nativo da TV (Tizen/webOS) ao receber foco.
 * Foco: campo -> (baixo) botões; ←/→ entre botões; OK confirma; Voltar cancela.
 */
(function (EP) {
  'use strict';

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

  KeyboardDialog.prototype.choose = function (index) {
    var value = this.input.value;
    this.close();
    if (this.opts.onButton) this.opts.onButton(index, value);
  };

  KeyboardDialog.prototype.close = function () {
    try { this.input.blur(); } catch (_) {}
    if (this.backdrop.parentNode) this.backdrop.parentNode.removeChild(this.backdrop);
    this.closed = true;
  };

  /* Retorna true quando consumiu a tecla. */
  KeyboardDialog.prototype.handleKey = function (key, event) {
    var cancelIndex = this.buttons.length - 1;
    if (key === 'back') {
      // Backspace dentro do campo apaga texto; só Voltar do controle (461) fecha.
      if (this.focusIndex === -1 && event && event.keyCode === 8) return false;
      this.choose(cancelIndex);
      return true;
    }
    if (this.focusIndex === -1) {
      if (key === 'OK') { this.choose(0); return true; }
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
    for (var i = 0; i < this.inputs.length; i++) { try { this.inputs[i].blur(); } catch (_) {} }
    if (this.backdrop.parentNode) this.backdrop.parentNode.removeChild(this.backdrop);
    this.closed = true;
  };

  FormDialog.prototype.handleKey = function (key, event) {
    var n = this.inputs.length, last = n + this.buttons.length - 1;
    if (key === 'back') {
      if (this.focusIndex < n && event && event.keyCode === 8) return false;
      this.choose(this.buttons.length - 1);
      return true;
    }
    if (this.focusIndex < n) {
      if (key === 'OK') { this.focus(this.focusIndex + 1); return true; }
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

  EP.KeyboardDialog = KeyboardDialog;
  EP.FormDialog = FormDialog;
}(window.EP));
