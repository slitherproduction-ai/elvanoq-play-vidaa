/* Porta de components/MainScene.xml + MainScene.brs: tela de ativação
 * (mesmo layout do Roku) e ciclo de vida da licença.
 *
 * Diferenças da versão web (LG/Samsung/MSX), preservadas da versão 0.4.0:
 *  - VIDAA usa o SHA-256 do ID do aparelho (ou uma identidade local);
 *  - o Portal recebe só o SHA-256 da identidade e uma chave numérica local;
 *  - a tela mostra código e chave, exigidos em elvanoqplay.app.
 */
(function (EP) {
  'use strict';
  var S = EP.Stage, Portal = EP.Portal;
  var PENDING_POLL = 30, ACTIVE_POLL = 300; // segundos (Portal: 60 consultas / 15 min)

  function MainScene(stage) {
    var self = this;
    this.stage = stage;
    // Redesign (canvas "Proposta visual Login e Ativação", tela 3): coluna
    // à esquerda com passos, código e botão; QR num cartão à direita.
    var root = this.activation = S.group(stage, { className: 'layer' });
    S.rect(root, { x: 0, y: 0, w: 1920, h: 1080, color: '0x080B11FF' });
    S.poster(root, { x: 0, y: 0, w: 1920, h: 1080, uri: 'images/elvanoq-login-tv-backdrop.jpg' });
    S.el(root, { x: 0, y: 0, w: 1920, h: 1080, css: 'background:linear-gradient(90deg,rgba(8,11,17,0.96) 0%,rgba(8,11,17,0.88) 38%,rgba(8,11,17,0.35) 70%,rgba(8,11,17,0) 100%)' });
    S.poster(root, { x: 96, y: 64, w: 400, h: 80, uri: 'images/elvanoq-logo-tagline.png?v=ep-20261202', mode: 'fit' }).style.backgroundPosition = 'left center';
    // Topo à direita (canvas "Idioma do aplicativo", tela 9): botão de idioma
    // e, a 36 px dele, o relógio. ↑ leva ao botão de idioma; ↓ volta.
    var top = S.el(root, { x: 960, y: 64, w: 864, h: 86, css: 'display:-webkit-flex;display:flex;-webkit-justify-content:flex-end;justify-content:flex-end;-webkit-align-items:center;align-items:center' });
    this.languageButton = document.createElement('div');
    this.languageButton.className = 'lang-pill';
    this.languageButton.appendChild(EP.icon('language'));
    var languageLabel = document.createElement('span');
    var languagePref = EP.I18n.preference();
    languageLabel.textContent = languagePref === 'en' ? 'English' : languagePref === 'pt' ? 'Português (Brasil)' : 'Automático';
    this.languageButton.appendChild(languageLabel);
    this.languageButton.appendChild(EP.icon('chevronDown'));
    top.appendChild(this.languageButton);
    var clock = document.createElement('div');
    clock.style.cssText = 'margin-left:36px;text-align:right';
    this.clockTime = document.createElement('div');
    this.clockTime.style.cssText = 'font-size:44px;line-height:54px;font-weight:600;color:#eef2f8';
    this.clockDate = document.createElement('div');
    this.clockDate.style.cssText = 'font-size:20px;line-height:28px;color:#8c97a8';
    clock.appendChild(this.clockTime); clock.appendChild(this.clockDate);
    top.appendChild(clock);
    S.label(root, { x: 96, y: 246, w: 900, h: 26, text: 'ACESSO SEGURO', size: 18, weight: 700, color: '0x7FB2FFFF', css: 'letter-spacing:0.11em' });
    this.headline = S.label(root, { x: 96, y: 282, w: 1000, h: 84, text: 'Ative sua TV', size: 72, weight: 700, css: 'letter-spacing:-0.021em' });
    this.description = S.label(root, { x: 96, y: 374, w: 1000, h: 36, size: 24, color: '0xB8C1CEFF', text: 'Vincule este aparelho ao Portal ELVANOQ Play em três passos.' });
    var steps = ['Aponte a câmera para o QR ou acesse elvanoqplay.app', 'Informe o código e a chave desta TV', 'A TV ativa sozinha em alguns segundos'];
    for (var i = 0; i < 3; i++) {
      S.el(root, { x: 96, y: 446 + i * 66, w: 44, h: 44, text: String(i + 1), css: 'border-radius:22px;background:#1a1f29;color:#7fb2ff;font-size:20px;font-weight:700;display:flex;align-items:center;justify-content:center' });
      S.label(root, { x: 160, y: 446 + i * 66, w: 900, h: 44, text: steps[i], size: 24, valign: 'center', color: '0xEEF2F8FF' });
    }
    S.el(root, { x: 96, y: 672, w: 760, h: 114, css: 'box-sizing:border-box;border-radius:20px;background:rgba(16,21,31,0.92)' });
    S.label(root, { x: 126, y: 690, w: 700, h: 24, text: 'CÓDIGO E CHAVE DESTE APARELHO', size: 16, weight: 700, color: '0x8C97A8FF', css: 'letter-spacing:0.125em' });
    // Código e chave numa linha só (redesign).
    this.deviceCode = S.label(root, { x: 126, y: 720, w: 700, h: 48, size: 32, weight: 700, css: 'white-space:nowrap;letter-spacing:0.02em' });
    this.qrGroup = S.group(root, { className: 'layer', visible: false });
    S.el(this.qrGroup, { x: 1300, y: 330, w: 460, h: 480, css: 'border-radius:28px;background:#10151f' });
    S.el(this.qrGroup, { x: 1380, y: 370, w: 300, h: 300, css: 'background:#fff;border-radius:18px' });
    this.qrHolder = S.el(this.qrGroup, { x: 1398, y: 388, w: 264, h: 264, css: 'display:flex;align-items:center;justify-content:center' });
    S.label(this.qrGroup, { x: 1300, y: 690, w: 460, h: 30, text: 'Aponte a câmera do celular', size: 20, align: 'center', color: '0xB8C1CEFF' });
    S.label(this.qrGroup, { x: 1300, y: 736, w: 460, h: 36, text: 'elvanoqplay.app', size: 26, weight: 700, align: 'center', color: '0x7FB2FFFF' });
    // Ações iguais às da LG webOS: botão principal e dois atalhos menores
    // (foco por ↑/↓/←/→; ↑ no botão principal leva ao idioma).
    this.button = S.el(root, { x: 96, y: 808, w: 760, h: 76, className: 'act-primary' });
    this.buttonText = this.button;
    this.shortcuts = [
      S.el(root, { x: 96, y: 900, w: 372, h: 60, className: 'act-short' }),
      S.el(root, { x: 484, y: 900, w: 372, h: 60, className: 'act-short' })
    ];
    S.setButton(this.shortcuts[0], 'refresh', 'Verificar ativação');
    S.setButton(this.shortcuts[1], 'info', 'Como ativar');
    this.actions = [this.button, this.shortcuts[0], this.shortcuts[1], this.languageButton];
    this.actionIndex = 0;
    for (var k = 0; k < this.actions.length; k++) {
      (function (index) { self.actions[index].addEventListener('click', function () { self.actionIndex = index; self.updateActionFocus(); self.runAction(); }); }(k));
    }
    this.statusDot = S.el(root, { x: 96, y: 1006, w: 12, h: 12, className: 'status-dot pulse' });
    this.status = S.label(root, { x: 120, y: 992, w: 1000, h: 40, text: 'Preparando ativação…', size: 20, valign: 'center', color: '0xB8C1CEFF' });
    S.label(root, { x: 1460, y: 994, w: 364, h: 36, text: 'v' + EP.VERSION, size: 18, align: 'right', valign: 'center', color: '0x7F8BA3FF' });
    // Aviso de teste encerrado (Roku 1.0.1): sem pagamento nem link externo.
    var ov = this.expiredOverlay = S.group(root, { className: 'layer', visible: false });
    S.rect(ov, { x: 0, y: 0, w: 1920, h: 1080, color: '0x05070BEB' });
    S.el(ov, { x: 300, y: 150, w: 1320, h: 780, css: 'border-radius:28px;background:#0b121e;border:1px solid rgba(190,220,255,0.2)' });
    S.poster(ov, { x: 810, y: 196, w: 300, h: 100, uri: 'images/elvanoq-wordmark-white.png?v=ep-20261202', mode: 'fit' });
    S.label(ov, { x: 300, y: 330, w: 1320, h: 60, text: 'Seu teste gratuito terminou', size: 44, weight: 700, align: 'center' });
    S.label(ov, { x: 420, y: 400, w: 1080, h: 72, size: 24, lineHeight: 34, lines: 2, align: 'center', color: '0xB8C1CEFF', text: 'Este aparelho ainda não possui uma licença ativa. Assim que a licença for ativada, a TV libera o acesso automaticamente.' });
    S.label(ov, { x: 300, y: 506, w: 1320, h: 26, text: 'CÓDIGO DESTE APARELHO', size: 18, weight: 700, align: 'center', color: '0x8C97A8FF', css: 'letter-spacing:0.12em' });
    S.el(ov, { x: 560, y: 544, w: 800, h: 104, css: 'box-sizing:border-box;border-radius:18px;background:#10151f' });
    this.expiredCode = S.label(ov, { x: 563, y: 547, w: 794, h: 98, size: 34, weight: 700, align: 'center', valign: 'center', css: 'white-space:nowrap' });
    this.expiredInfo = S.label(ov, { x: 300, y: 672, w: 1320, h: 30, size: 20, align: 'center', color: '0x8C97A8FF' });
    S.el(ov, { x: 740, y: 738, w: 440, h: 72, text: 'OK   •   Verificar agora', css: 'border-radius:28px;background:#eef2f8;color:#080b11;font-size:24px;font-weight:600;display:flex;align-items:center;justify-content:center;white-space:pre' });
    S.label(ov, { x: 300, y: 852, w: 1320, h: 28, text: 'Voltar   •   Sair do aplicativo', size: 18, align: 'center', color: '0x8C97A8FF', css: 'white-space:pre' });

    this.updateClock();
    this.clockTimer = new EP.Timer(20, true, function () { self.updateClock(); });
    this.clockTimer.start();

    this.shell = new EP.AppShell(stage, this);
    this.loading = S.el(stage, { x: 1300, y: 990, w: 560, h: 56, visible: false, css: 'display:flex;align-items:center;justify-content:center;padding:0 24px;border-radius:28px;background:rgba(20,26,38,0.92);border:1px solid rgba(238,242,248,0.16);font-size:20px;color:#b8c1ce;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:40' });

    // Bem-vindo de volta (welcomeView.js): TV licenciada com lista salva abre
    // nesta tela enquanto confere licença, servidor e catálogo.
    this.welcomeView = new EP.WelcomeView(stage);
    this.welcomeView.onTimeout = function () { self.welcomeView.hide(); };

    this.dialog = null;
    this.requestInFlight = false;
    this.playlistSynced = false;
    this.licenseTimer = new EP.Timer(PENDING_POLL, true, function () { if (self.licenseState !== 'active' && !self.shell.authenticated && !self.codeLoginActive) self.checkLicense(); });
    var wasHidden = !!document.hidden;
    document.addEventListener('visibilitychange', function () {
      var hidden = !!document.hidden;
      if (!hidden && wasHidden && Portal.identity && !self.codeLoginActive) self.checkLicense();
      wasHidden = hidden;
    });
  }

  MainScene.prototype.start = function () {
    EP.Parental.clearSession();
    Portal.readIdentity();
    this.updateIdentity();
    if (!Portal.hasConsent()) { this.giveConsent(); return; }
    if (EP.Registry.read('login_removed') === 'true') {
      this.status.textContent = 'Login excluído. Entre novamente para continuar.';
      return;
    }
    this.startWelcome();
    this.resumeCodeLogin();
    this.connect();
  };

  /* Acesso por código salvo nesta TV: confere o código no Portal e entra na
   * lista sem pedir nada (o "Bem-vindo de volta" fica na tela enquanto isso). */
  MainScene.prototype.resumeCodeLogin = function () {
    var saved = Portal.savedCodeLogin(), self = this;
    if (!saved) return;
    this.manualSession = true;
    Portal.serverCodeResolve(saved.code).then(function (r) {
      if (self.codeLoginActive || !self.manualSession) return; // começou outro login
      var temporary = !r.ok && (r.status === 0 || r.status === 429 || r.status >= 500);
      var host = r.ok ? r.host : (temporary ? EP.text(saved.host) : '');
      if (!host) {
        Portal.forgetCodeLogin();
        Portal.manual = null;
        self.manualSession = false;
        self.endWelcome();
        self.setActivationVisible(true);
        self.setTone('error');
        self.status.textContent = r.ok ? 'O Portal não retornou um servidor compatível. Entre novamente com o código do servidor.' : (r.message || 'O acesso por código não vale mais. Entre novamente com o código do servidor.');
        self.checkLicense();
        return;
      }
      var playlist = Portal.useManualPlaylist({ name: 'Acesso por código', sourceType: 'xtream', credentials: { host: host, username: saved.username, password: saved.password } });
      Portal.pendingCodeLogin = { code: saved.code, host: host, username: saved.username, password: saved.password };
      self.shell.applyPlaylist({ display_name: 'Acesso por código', server_code: saved.code, playlist: playlist });
    });
  };

  MainScene.prototype.updateIdentity = function () {
    var ready = !!Portal.identity;
    if (!ready) {
      this.deviceCode.textContent = 'Pressione OK para gerar o código';
      S.setButton(this.button, 'key', 'Continuar e gerar identificação');
      S.show(this.qrGroup, false);
    } else {
      this.description.textContent = 'Vincule este aparelho ao Portal ELVANOQ Play em três passos.';
      this.deviceCode.textContent = Portal.deviceCode() + '   ·   Chave ' + Portal.identity.key;
      S.setButton(this.button, 'key', 'Entrar com código do servidor');
      this.renderQr();
    }
    // Sem identificação ainda, "Verificar ativação" não faz sentido.
    S.show(this.shortcuts[0], ready);
    S.move(this.shortcuts[1], ready ? 484 : 96, 900, ready ? 372 : 760);
    if (!ready && this.actionIndex === 1) this.actionIndex = 0;
    this.updateActionFocus();
  };

  MainScene.prototype.updateActionFocus = function () {
    for (var i = 0; i < this.actions.length; i++) S.toggle(this.actions[i], 'focused', i === this.actionIndex);
  };

  MainScene.prototype.moveAction = function (key) {
    var ready = !!Portal.identity, i = this.actionIndex;
    if (i === 3) { if (key === 'down') i = 0; }
    else if (key === 'up' && i === 0) i = 3;
    else if (key === 'down' && i === 0) i = ready ? 1 : 2;
    else if (key === 'up' && i > 0) i = 0;
    else if (key === 'left' && i === 2 && ready) i = 1;
    else if (key === 'right' && i === 1) i = 2;
    this.actionIndex = i;
    this.updateActionFocus();
  };

  MainScene.prototype.runAction = function () {
    if (this.actionIndex === 3) { this.openLanguage(); return; }
    if (this.actionIndex !== 2) EP.Registry.remove('login_removed');
    if (this.actionIndex === 0) {
      if (!Portal.identity) this.giveConsent(); else this.openServerCodeKeyboard();
    } else if (this.actionIndex === 1) {
      if (!Portal.identity) return;
      if (!this.manualSession && !Portal.manual) this.playlistSynced = false;
      this.status.textContent = 'Verificando a ativação…';
      this.setTone('connecting');
      this.checkLicense();
    } else this.openHelp();
  };

  MainScene.prototype.openHelp = function () {
    var self = this, id = Portal.identity;
    this.openList({
      title: 'Como ativar esta TV', subtitle: id ? 'Código: ' + Portal.deviceCode() + '   ·   Chave: ' + id.key : 'Primeiro gere o código desta TV',
      items: [
        { label: '1. No celular ou computador, abra elvanoqplay.app' },
        { label: '2. Ou aponte a câmera do celular para o QR code da tela' },
        { label: '3. Informe o código e a chave desta TV e cadastre a sua lista' },
        { label: '4. A TV ativa sozinha em alguns segundos' },
        { label: 'Tem o código do seu servidor? Use "Entrar com código do servidor"' }
      ],
      onSelect: function () { self.dialog.close(); }
    });
  };

  /* QR com o código desta TV (mesma URL do Roku). Sem matriz, some o QR. */
  MainScene.prototype.renderQr = function () {
    var svg = EP.QrCode.qrSvg('https://elvanoqplay.app/adicionar-lista/?codigo=' + Portal.deviceCode(), 8, '#080b11');
    this.qrHolder.innerHTML = svg;
    S.show(this.qrGroup, !!svg);
  };

  MainScene.prototype.updateClock = function () {
    var now = new Date();
    this.clockTime.textContent = EP.clockText(now).time;
    this.clockDate.textContent = EP.I18n.clockDate(now);
  };

  // Cores do ponto de status como no setStatusTone do Roku.
  MainScene.prototype.setTone = function (tone) {
    var colors = { error: '#ff5a5f', waiting: '#ffb547', active: '#2ee59d', connecting: '#7fb2ff' };
    this.statusDot.style.background = colors[tone] || colors.connecting;
    S.toggle(this.statusDot, 'pulse', tone !== 'error');
    this.status.style.color = tone === 'error' ? '#ffb3be' : '#eef2f8';
  };

  MainScene.prototype.settingsInfo = function () {
    var id = Portal.identity, state = this.licenseState || 'pending';
    var labels = { active: ['Ativa', 'success'], expired: ['Expirada', 'warning'], blocked: ['Bloqueada', 'warning'], offline: ['Sem conexão', 'warning'], error: ['Indisponível', 'warning'], pending: ['Pendente', 'warning'] };
    var license = this.manualSession && state !== 'active' ? ['Acesso por código', 'success'] : (labels[state] || labels.pending);
    return {
      name: this.shell.playlistName || EP.Config.deviceName,
      code: id ? Portal.deviceCode() : '', key: id ? id.key : '',
      licenseLabel: license[0], licenseTone: license[1],
      listLabel: this.shell.playlistName ? (this.shell.playlistOrigin === 'manual-code' ? 'Código do servidor' : 'Portal') : 'Nenhuma'
    };
  };

  MainScene.prototype.setLoading = function (message) {
    var self = this;
    this.loading.textContent = message || '';
    S.show(this.loading, !!message);
    clearTimeout(this.loadingTimer);
    // Mensagens finais somem sozinhas; "Carregando…" fica até concluir.
    if (message && !/…$/.test(message)) this.loadingTimer = setTimeout(function () { S.show(self.loading, false); }, 6000);
  };

  /* ---------- fluxo do Portal (registro -> licença -> lista) ---------- */
  MainScene.prototype.openAccount = function () {
    var self = this;
    this.openList({ title: 'Conta', subtitle: 'Excluir o login salvo nesta TV?',
      items: [{ label: 'Cancelar' }, { label: 'Excluir login' }],
      onSelect: function (index) {
        self.dialog.close();
        if (index !== 1) return;
        self.licenseTimer.stop();
        self.shell.stopPlayback();
        Portal.manual = null;
        Portal.forgetCodeLogin();
        EP.Parental.clearSession();
        EP.Registry.remove('playlist_metadata');
        EP.Registry.write('login_removed', 'true');
        try { window.localStorage.removeItem('elvanoq-vidaa-playlists-v1'); } catch (_) {}
        window.location.reload();
      }
    });
  };

  MainScene.prototype.connect = function () {
    var self = this;
    this.status.textContent = 'Conectando ao Portal para ativação…';
    this.setTone('connecting');
    Portal.register().then(function (r) {
      if (!r.ok && r.status !== 0 && r.status !== 429) { self.showActivationState('error', r.message); return; }
      self.checkLicense();
    });
    this.licenseTimer.start();
  };

  MainScene.prototype.checkLicense = function () {
    var self = this;
    if (this.requestInFlight || !Portal.identity) return;
    this.requestInFlight = true;
    Portal.licenseStatus().then(function (r) {
      self.requestInFlight = false;
      self.showActivationState(r.state, r.message);
      if (r.state === 'active' && !self.playlistSynced && !self.manualSession && !Portal.manual) self.requestPlaylistSync(false);
    });
  };

  MainScene.prototype.requestPlaylistSync = function (manual) {
    var self = this;
    if (this.syncInFlight || this.manualSession || Portal.manual || this.codeLoginActive) return;
    this.syncInFlight = true;
    if (manual) this.setLoading('Buscando a lista salva no Portal…');
    Portal.playlistSync().then(function (r) {
      self.syncInFlight = false;
      // Respostas atrasadas do Portal nunca substituem o login por código.
      if (self.manualSession || Portal.manual || self.codeLoginActive) return;
      if (r.ok && r.playlist) {
        self.playlistSynced = true;
        self.shell.applyPlaylist({ display_name: r.displayName, server_code: r.body.server_code, playlist: r.playlist });
        return;
      }
      if (r.ok && r.empty) {
        self.endWelcome();
        self.playlistSynced = true;
        self.setLoading('');
        if (!self.shell.playlistName) {
          self.shell.show(false);
          self.setActivationVisible(true);
          self.setTone('waiting');
          self.status.textContent = 'Nenhuma lista no Portal. Adicione pelo QR code ou entre com o código do servidor.';
        }
        return;
      }
      // Falha de rede/limite: usa a última lista sincronizada, sem apagar dados locais.
      var cached = Portal.portalPlaylist();
      if (cached && (r.status === 0 || r.status === 429 || r.status >= 500) && !self.playlistSynced) {
        self.playlistSynced = true;
        self.shell.applyPlaylist({ display_name: cached.name, playlist: cached });
        return;
      }
      self.endWelcome();
      self.setLoading(r.message || 'Falha temporária ao sincronizar. Seus dados locais foram preservados.');
    });
  };

  /* Abertura de uma TV já licenciada e com lista salva: "Bem-vindo de volta". */
  MainScene.prototype.startWelcome = function () {
    var meta = EP.Registry.readJson('playlist_metadata', null);
    if (!meta) return;
    this.welcomeView.start(meta.display_name || '');
  };

  MainScene.prototype.endWelcome = function () { if (this.welcomeView && this.welcomeView.active) this.welcomeView.hide(); };

  MainScene.prototype.showActivationState = function (state, message) {
    this.licenseState = state === 'offline' && this.licenseState === 'active' ? 'active' : state;
    // Acesso por código salvo: a licença do Portal não encerra o Bem-vindo enquanto a lista abre.
    if (this.welcomeView && this.welcomeView.active) { if (state === 'active') this.welcomeView.setStep(1); else if (!this.shell.isVisible() && !this.manualSession) this.endWelcome(); }
    if (state === 'active') {
      S.show(this.expiredOverlay, false);
      this.licenseTimer.stop(); // No license polling during an authorized session.
      if (this.shell.authenticated !== true) {
        this.setActivationVisible(true);
        this.setTone('active');
        this.status.textContent = this.manualSession || Portal.manual ? 'Validando o acesso à sua lista…' : 'Licença ativa. Buscando sua lista no Portal…';
        return;
      }
      this.setActivationVisible(false);
      this.shell.show(true);
      return;
    }
    if (state === 'offline' && this.shell.isVisible()) return; // mantém o app em uso sem rede
    if (state !== 'offline') S.show(this.expiredOverlay, state === 'expired');
    if (state === 'expired') {
      this.expiredCode.textContent = Portal.identity ? Portal.deviceCode() : '';
      this.expiredInfo.textContent = 'Use Verificar ativação ou reabra o aplicativo após renovar.';
    }
    this.licenseTimer.seconds = PENDING_POLL;
    if (!this.shell.authenticated && state !== 'blocked' && state !== 'expired') this.licenseTimer.start(); else this.licenseTimer.stop();
    if (state === 'expired' || state === 'blocked') {
      this.shell.authenticated = false;
      this.shell.catalogToken = {};
    }
    if ((state === 'expired' || state === 'blocked') && this.shell.isVisible()) {
      this.shell.stopPlayback();
      this.shell.show(false);
    }
    if (state === 'pending' && this.shell.isVisible() && this.manualSession) return;
    this.setActivationVisible(true);
    this.setTone(state === 'pending' ? 'waiting' : state === 'offline' ? 'connecting' : 'error');
    if (state === 'expired') this.status.textContent = 'Teste gratuito encerrado. Este aparelho não possui licença ativa.';
    else if (state === 'blocked') this.status.textContent = 'Dispositivo bloqueado. Consulte o suporte no Portal.';
    else if (state === 'offline') this.status.textContent = message || 'Sem conexão. A ativação será verificada novamente.';
    else if (state === 'error') this.status.textContent = message || 'Falha ao consultar o Portal. Vamos tentar novamente.';
    else this.status.textContent = 'Aguardando ativação. Vincule esta TV em elvanoqplay.app.';
  };

  // Deep link: guardado até o catálogo carregar.
  MainScene.prototype.setDeepLink = function (link) { this.shell.setDeepLink(link); };

  MainScene.prototype.setActivationVisible = function (visible) { S.show(this.activation, visible); };

  /* ---------- teclas ---------- */
  MainScene.prototype.handleKey = function (key, event) {
    if (this.dialog && !this.dialog.closed) return this.dialog.handleKey(key, event);
    // Bem-vindo de volta: espera sozinho; Voltar sai do app.
    if (this.welcomeView && this.welcomeView.isVisible()) return key !== 'back';
    if (this.shell.isVisible() && !S.isVisible(this.activation)) return this.shell.handleKey(key);
    // Teste encerrado: OK verifica de novo; Voltar sai do app.
    if (S.isVisible(this.expiredOverlay)) {
      if (key === 'back') return false;
      if (key === 'OK') { this.expiredInfo.textContent = 'Verificando a ativação…'; this.checkLicense(); }
      return true;
    }
    if (key === 'OK') { this.runAction(); return true; }
    if (key === 'up' || key === 'down' || key === 'left' || key === 'right') { this.moveAction(key); return true; }
    return key !== 'back';
  };

  MainScene.prototype.openLanguage = function () {
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    this.dialog = new EP.LanguageDialog(this.stage);
    return this.dialog;
  };

  MainScene.prototype.giveConsent = function () {
    var self = this;
    this.status.textContent = 'Gerando identificação protegida…';
    Portal.ensureIdentity().then(function () { self.updateIdentity(); self.connect(); }, function () {
      self.status.textContent = 'Não foi possível preparar a ativação desta TV. Reinicie o aplicativo.';
    });
  };

  MainScene.prototype.openLanguage = function () {
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    this.dialog = new EP.LanguageDialog(this.stage);
    return this.dialog;
  };

  MainScene.prototype.openList = function (opts) {
    this.endWelcome();
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    this.dialog = new EP.ListDialog(this.stage, opts);
    return this.dialog;
  };

  /* "A lista não abriu" com o motivo e o que fazer (canvas, tela 4). */
  MainScene.prototype.openProblem = function (opts) {
    this.endWelcome();
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    this.setLoading('');
    this.dialog = new EP.ProblemDialog(this.stage, opts);
    return this.dialog;
  };

  MainScene.prototype.openKeyboard = function (opts) {
    this.endWelcome();
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    this.dialog = opts.fields && EP.FormDialog ? new EP.FormDialog(this.stage, opts) : new EP.KeyboardDialog(this.stage, opts);
    return this.dialog;
  };

  /* Login por código do servidor: código -> usuário -> senha (salvo na TV depois que a lista abre). */
  MainScene.prototype.cancelServerCodeLogin = function () {
    this.codeLoginActive = false;
    if (this.dialog && !this.dialog.closed) this.dialog.close();
    if (this.manualSession && Portal.manual) {
      this.shell.applyPlaylist({ display_name: Portal.manual.name, playlist: Portal.manual });
      return;
    }
    this.playlistSynced = false;
    this.status.textContent = 'Retomando a lista vinculada no Portal…';
    this.requestPlaylistSync(true);
  };

  MainScene.prototype.openServerCodeKeyboard = function () {
    var self = this;
    this.codeLoginActive = true;
    this.playlistSynced = false;
    this.shell.authenticated = false;
    this.shell.catalogToken = {};
    this.shell.stopPlayback();
    this.shell.show(false);
    this.setActivationVisible(true);
    this.status.textContent = 'Informe o código do servidor para continuar.';
    // Redesign autoral: um formulário com código, usuário e senha (mesma
    // validação e o mesmo caminho de antes) e as etapas da conexão.
    this.openKeyboard({
      title: 'Entrar com código', message: 'Use o código recebido no Portal e o acesso da sua lista.',
      fields: [{ label: 'Código do servidor' }, { label: 'Usuário' }, { label: 'Senha', secure: true }],
      steps: ['Código', 'Servidor', 'Lista'],
      buttons: ['Conectar', 'Cancelar'],
      onButton: function (index, values, form) {
        if (index !== 0) { self.cancelServerCodeLogin(); return; }
        values = values || [];
        var code = String(values[0] || '').replace(/\s/g, '').toLowerCase();
        var username = EP.text(values[1]), password = values[2] || '';
        var say = function (step, text, error) { self.status.textContent = text; if (form && form.setProgress) form.setProgress(step, text, error); };
        if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(code)) { say(0, 'Código inválido. Confira o código e tente novamente.', true); if (form) form.focus(0); return; }
        if (!username) { say(0, 'Informe o usuário do seu acesso.', true); if (form) form.focus(1); return; }
        if (!password) { say(0, 'Informe a senha do seu acesso.', true); if (form) form.focus(2); return; }
        say(1, 'Validando o código do servidor…');
        Portal.serverCodeResolve(code).then(function (r) {
          if (form && form.closed) return;
          if (!r.ok) { say(1, r.message || 'Não foi possível validar este código. Tente novamente.', true); return; }
          if (!r.host) { say(1, 'O Portal não retornou um servidor compatível.', true); return; }
          say(2, 'Abrindo a sua lista…');
          if (form) form.close();
          self.finishCodeLogin(code, r.host, username, password);
        });
      }
    });
  };

  MainScene.prototype.askCredentials = function (code, host) {
    var self = this;
    this.openKeyboard({
      title: 'Usuário da lista', message: 'Informe o usuário do seu acesso.', buttons: ['Continuar', 'Cancelar'],
      onButton: function (index, username) {
        username = EP.text(username);
        if (index !== 0 || !username) { self.cancelServerCodeLogin(); return; }
        self.openKeyboard({
          title: 'Senha da lista', message: 'Informe a senha do seu acesso.', buttons: ['Conectar', 'Cancelar'], secure: true,
          onButton: function (i, password) {
            if (i !== 0 || !password) { self.cancelServerCodeLogin(); return; }
            self.finishCodeLogin(code, host, username, password);
          }
        });
      }
    });
  };

  /* Fim do acesso por código: mesmo caminho do formulário e do fluxo antigo. */
  MainScene.prototype.finishCodeLogin = function (code, host, username, password) {
    var playlist = Portal.useManualPlaylist({ name: 'Acesso por código', sourceType: 'xtream', credentials: { host: host, username: username, password: password } });
    Portal.pendingCodeLogin = { code: code, host: host, username: username, password: password };
    EP.Registry.remove('login_removed');
    this.codeLoginActive = false;
    this.manualSession = true;
    this.shell.applyPlaylist({ display_name: 'Acesso por código', server_code: code, playlist: playlist });
  };

  EP.MainScene = MainScene;
}(window.EP));


