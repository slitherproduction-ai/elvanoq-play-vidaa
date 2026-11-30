/* Voltar fica na navegação do app, inclusive quando a TV usa history.back(). */
(function (EP) {
  'use strict';
  EP.installBackNavigation = function (scene, exit) {
    var active = true, held = false, lastKey = 0, lastAction = 0;
    var history = window.history, token = 'ep-' + new Date().getTime();
    function editing(event) {
      var el = document.activeElement;
      return event && (event.keyCode || event.which) === 8 && el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    }
    function stop(event) {
      if (!event) return;
      event.preventDefault();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      else if (event.stopPropagation) event.stopPropagation();
    }
    function leave() { active = false; exit(); }
    function back(event) {
      lastAction = new Date().getTime();
      if (!scene.handleKey('back', event)) leave();
    }
    function state(kind) {
      var value = {}, old = history.state;
      if (old && typeof old === 'object') for (var key in old) if (Object.prototype.hasOwnProperty.call(old, key)) value[key] = old[key];
      value.epBack = token; value.epBackKind = kind;
      return value;
    }
    function arm() { history.pushState(state('guard'), '', window.location.href); }
    // Duas entradas do mesmo documento: voltar não descarrega o player/app.
    // Ao consumir Voltar, pushState substitui o ramo à frente, sem acumular entradas.
    try {
      if (history && history.pushState && history.replaceState) {
        history.replaceState(state('base'), '', window.location.href);
        arm();
        window.addEventListener('popstate', function (event) {
          if (!active || !event.state || event.state.epBack !== token || event.state.epBackKind !== 'base') return;
          arm();
          // Alguns controles enviam keydown e navegação nativa no mesmo toque.
          if (new Date().getTime() - lastAction < 300) return;
          back(event);
        });
      }
    } catch (_) {}
    document.addEventListener('keyup', function (event) {
      if (EP.keyName(event) !== 'back' || editing(event)) return;
      held = false;
      stop(event);
    }, true);
    window.addEventListener('blur', function () { held = false; });
    return {
      handleKey: function (event) {
        if (!active || editing(event)) return false;
        stop(event);
        var now = new Date().getTime(), repeated = event.repeat || (held && now - lastKey < 800);
        held = true; lastKey = now;
        if (!repeated) back(event);
        return true;
      }
    };
  };
}(window.EP));
