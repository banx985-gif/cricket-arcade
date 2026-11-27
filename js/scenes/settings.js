// Cricket Arcade — Settings (plan 34): five tabs.
//   CONTROLS       left-handed layout, control size, aim assist, batting direction and
//                  bowling target sensitivity, the bowling vertical flip (M04b)
//   AUDIO          master / music / SFX / crowd volume, sound on/off, vibration
//   VIDEO          30/60 FPS, effects Low/Normal/High, screen shake, reduce flashing
//   ACCESSIBILITY  text size, high-contrast ball and targeting, reduced motion,
//                  reduced flashing, colour-safe target indicators
//   OTHER          restore defaults, credits, privacy/legal, replay the tutorial,
//                  reset a career, full reset (each reset asks first)
// Everything saves at once and applies straight away. Defaults: SETTINGS_DATA.

const SettingsScene = {
  buttons: new ButtonList(),
  confirmBtns: new ButtonList(),
  tab: 'controls',
  confirming: null,         // { kind: 'full' | 'career' | 'defaults', slot }
  legal: false,
  _msg: null, _msgT: 0,
  _t: 0,

  TABS: ['controls', 'audio', 'video', 'access', 'alerts', 'other'],
  OVERLAY_TABS: ['controls', 'audio', 'video', 'access'],     // over a match: no resets / alerts
  overlay: false,
  _close() { if (this.overlay) Scenes.closeOverlay(); else Scenes.go('title'); },
  ROWS: {
    controls: [['leftHanded', 'bool'], ['controlSize', ['small', 'normal', 'large']], ['aimAssist', ['low', 'normal', 'high']],
      ['batSensitivity', ['low', 'normal', 'high']], ['aimSensitivity', ['low', 'normal', 'high']], ['aimInvert', 'bool']],
    audio: [['master', 'slider'], ['music', 'slider'], ['sfx', 'slider'], ['crowd', 'slider'], ['muted', 'boolNot'], ['haptics', 'bool']],
    video: [['fps', [30, 60]], ['vfx', ['low', 'normal', 'high']], ['shake', 'bool'], ['reduceFlash', 'bool'], ['commentary', 'bool']],
    access: [['textSize', ['normal', 'large']], ['contrastBall', 'bool'], ['contrastTarget', 'bool'], ['reducedMotion', 'bool'], ['reduceFlash', 'bool'], ['colourSafe', 'bool']],
    // Notifications (Rule B): one main switch + one per kind. Off cancels anything waiting.
    alerts: [['notifyOn', 'bool'], ['notifyReward', 'bool'], ['notifyMissions', 'bool'], ['notifyRival', 'bool'], ['notifyCareer', 'bool']],
  },

  enter(params) {
    this.confirming = null;
    this.legal = false; this.tipsPage = false;
    this._msg = null;
    this._t = 0;
    this.overlay = !!(params && params.overlay);      // M19: opened over a paused match (pause menu)
    if (params && params.tab) this.tab = params.tab;
    if (this.overlay && !this.OVERLAY_TABS.includes(this.tab)) this.tab = 'controls';
    GameSettings.ensure(Save.data);
    this._layout();
  },

  _set(key, v) {
    if (key === 'muted') Save.setMuted(v); else Save.setSetting(key, v);
    if (key === 'haptics' && v) Platform.haptic('strong');
    if (/^notify/.test(key)) Notify.switched(Save.data, key, v);
    if (['sfx', 'master', 'crowd'].includes(key)) Sound.play('ui_press');
    this._layout();
  },
  _value(key, kind) {
    const v = GameSettings.get(key);
    if (kind === 'bool') return T(v ? 'settings.on' : 'settings.off');
    if (kind === 'boolNot') return T(v ? 'settings.off' : 'settings.on');
    if (key === 'aimInvert') return T(v ? 'settings.aimInverted' : 'settings.aimNormal');
    if (key === 'fps') return T('settings.fpsN', { n: v });
    return T('settings.opt.' + v);
  },

  _layout() {
    const b = this.buttons, s = Display.safe, cx = CONFIG.LOGICAL_W / 2;
    b.clear();
    b.add('settings.back', s.left + 24, s.top + 24, 240, 96, () => this._close(), { size: 40, color: '#e9eef5' });
    (this.overlay ? this.OVERLAY_TABS : this.TABS).forEach((t, i) => b.add('settings.tab.' + t, cx - 810 + i * 272, 150, 262, 90, () => { this.tab = t; this._layout(); },
      { size: 26, color: this.tab === t ? '#ffd23f' : '#5b6570', textColor: this.tab === t ? CONFIG.COLOR.ink : '#ffffff' }));
    const rows = this.ROWS[this.tab];
    if (rows) {
      rows.forEach(([key, kind], i) => {
        const y = 290 + i * 108;
        if (kind === 'slider') {
          b.add(() => '−', cx + 60, y, 110, 90, () => this._set(key, Math.max(0, GameSettings.get(key) - 10)), { size: 50, color: '#e9eef5' });
          b.add(() => '+', cx + 650, y, 110, 90, () => this._set(key, Math.min(100, GameSettings.get(key) + 10)), { size: 50, color: '#e9eef5' });
        } else {
          const cycle = () => {
            const v = GameSettings.get(key);
            if (kind === 'bool') this._set(key, !v);
            else if (kind === 'boolNot') this._set(key, !v);
            else this._set(key, kind[(kind.indexOf(v) + 1) % kind.length]);
          };
          b.add(() => this._value(key, kind), cx + 60, y, 700, 90, cycle, { size: 32, color: '#e9eef5' });
        }
      });
    } else {
      // OTHER
      const add = (label, i, fn, color) => b.add(label, cx - 700 + (i % 2) * 720, 290 + Math.floor(i / 2) * 130, 680, 110, fn, { size: 34, color: color || '#e9eef5' });
      add('settings.defaults', 0, () => { this.confirming = { kind: 'defaults' }; this._layoutConfirm(); });
      add('settings.credits', 1, () => Scenes.go('credits', { back: 'settings' }), '#ffd23f');
      add('settings.legal', 2, () => { this.legal = true; });
      add('settings.replayTutorial', 3, () => Scenes.go('tutorial', { phase: 'batIntro', replay: true, career: null }), '#9cff6a');
      add('settings.resetCareer', 4, () => { this.confirming = { kind: 'pickCareer' }; this._layoutConfirm(); }, '#ffc2a0');
      add('settings.reset', 5, () => { this.confirming = { kind: 'full' }; this._layoutConfirm(); }, '#ff9b9b');
      add('settings.tips', 6, () => { this.tipsPage = true; Save.data.tipsOff = false; Save.write(); }, '#9be7ff');
      add('settings.report', 7, () => this._report(), '#9be7ff');
      add('settings.exportSave', 8, () => this._export(), '#9cff6a');
      add('settings.importSave', 9, () => this._import(), '#ffd23f');
    }
  },

  // ---- M21: the save as a file, and "Report a problem" ----
  _say(key, secs) { this._msg = T(key); this._msgT = secs || 4; },
  _export() {
    if (this._busy) return;
    this._busy = true;
    Save.exportText()
      .then((text) => Platform.shareFile(Save.exportName(), text, T('settings.export.title')))
      .then((how) => { if (how === 'shared' || how === 'saved') this._say('settings.export.' + how); else if (how === 'failed') this._say('settings.export.failed'); })
      .catch((e) => { Log.add('error', 'export: ' + e); this._say('settings.export.failed'); })
      .then(() => { this._busy = false; });
  },
  _import() {
    if (this._busy) return;
    this._busy = true;
    Platform.pickTextFile().then((text) => {
      this._busy = false;
      if (text === null || text === undefined) return;            // backed out
      const chk = Save.checkImport(text);
      if (!chk.ok) { Log.add('save', 'import refused: ' + chk.problems.join('; ')); this._say('settings.import.bad'); return; }
      const g = chk.bundle.data.global;
      this.confirming = { kind: 'import', bundle: chk.bundle,
        info: T('settings.import.from', { date: String(chk.bundle.exportedAt || '').slice(0, 10), n: (g.careerSlots || []).filter(Boolean).length, lvl: (g.globalLevel && g.globalLevel.level) || 1 }) };
      this._layoutConfirm();
    }).catch((e) => { this._busy = false; Log.add('error', 'import: ' + e); this._say('settings.import.bad'); });
  },
  _report() {
    const v = Display.viewRect ? Display.viewRect() : null;
    const lines = Log.lines(200);
    const body = T('report.body', {
      version: CONFIG.BUILD_VERSION + (CONFIG.BUILD_STAMP ? ' (' + CONFIG.BUILD_STAMP + ')' : '') + (Platform.native() ? ' app' : ' web'),
      phone: Platform.deviceLabel(),
      screen: window.innerWidth + 'x' + window.innerHeight + (v ? ' (' + Math.round(v.w) + 'x' + Math.round(v.h) + ' game units)' : ''),
      n: lines.length, log: lines.length ? lines.join('\n') : T('report.noLog') });
    Platform.email(CONFIG.SUPPORT_EMAIL, T('report.subject'), body);
    this._say('settings.report.opened', 5);
  },

  _layoutConfirm() {
    const c = this.confirmBtns, cx = CONFIG.LOGICAL_W / 2, k = this.confirming;
    c.clear();
    if (k.kind === 'import') {
      c.add('settings.import.yes', cx - 460, 690, 440, 120, () => this._confirm(), { size: 38, color: '#ffd23f' });
      c.add('settings.resetNo', cx + 20, 690, 440, 120, () => { this.confirming = null; }, { size: 44, color: '#e9eef5' });
      return;
    }
    if (k.kind === 'pickCareer') {
      Save.data.careerSlots.forEach((sum, i) => {
        if (!sum) return;
        c.add(() => T('settings.careerSlot', { n: i + 1, name: sum.name }), cx - 420, 380 + i * 130, 840, 110, () => { this.confirming = { kind: 'career', slot: i + 1, name: sum.name }; this._layoutConfirm(); }, { size: 32, color: '#ffc2a0' });
      });
      c.add('settings.resetNo', cx - 220, 800, 440, 110, () => { this.confirming = null; }, { size: 40, color: '#e9eef5' });
      return;
    }
    c.add('settings.resetYes', cx - 460, 690, 440, 120, () => this._confirm(), { size: 40, color: '#ff6b6b' });
    c.add('settings.resetNo', cx + 20, 690, 440, 120, () => { this.confirming = null; }, { size: 44, color: '#e9eef5' });
  },

  _confirm() {
    const k = this.confirming;
    this.confirming = null;
    if (k.kind === 'full') {
      BootScene.pendingResume = null;
      Save.wipe().then(() => { this._msg = T('settings.resetDone'); this._msgT = 2.5; this._layout(); });
    } else if (k.kind === 'career') {
      CareerSave.remove(k.slot).then(() => { this._msg = T('settings.careerRemoved', { name: k.name }); this._msgT = 2.5; });
    } else if (k.kind === 'import') {
      this._busy = true;
      BootScene.pendingResume = null;
      Save.importBundle(k.bundle).then((r) => {
        this._busy = false;
        if (!r.ok) Log.add('error', 'import failed: ' + r.reason);
        this._say(r.ok ? 'settings.import.done' : 'settings.import.failed', 5);
        this._layout();
      });
    } else if (k.kind === 'defaults') {
      const keep = { muted: Save.data.settings.muted };
      Save.data.settings = Object.assign({}, SETTINGS_DATA.defaults, keep);
      Save.setSetting('muted', keep.muted);
      this._msg = T('settings.defaultsDone'); this._msgT = 2.5;
      this._layout();
    }
  },

  update(dt) {
    this._t += dt;
    Stadium.update(dt);
    if (this._msgT > 0) this._msgT -= dt;
  },

  _list() { return this.confirming ? this.confirmBtns : this.buttons; },
  pointerDown(id, x, y) {
    if (Dev.pointerDown(id, x, y)) return;
    Sound.unlock();
    if (this.legal) { this.legal = false; return; }
    if (this.tipsPage) { this.tipsPage = false; return; }
    this._list().down(id, x, y);
  },
  pointerMove(id, x, y) { if (!Dev.pointerMove(id, x, y)) this._list().move(id, x, y); },
  pointerUp(id) { if (!Dev.pointerUp(id)) this._list().up(id); },
  keyDown(code) {
    if (code === 'Escape') { if (this.tipsPage) this.tipsPage = false; else if (this.legal) this.legal = false; else if (this.confirming) this.confirming = null; else this._close(); }
  },

  render(ctx) {
    drawMatchBackdrop(ctx, this._t, 0.72);
    const cx = CONFIG.LOGICAL_W / 2;
    Sprites.ui('icon_settings', cx - 330, 80, 90, 90);
    R.text(T('settings.title'), cx + 40, 80, 70, '#ffffff');
    const rows = this.ROWS[this.tab];
    if (rows) {
      R.panel(cx - 820, 265, 1640, rows.length * 108 + 40, 'rgba(10,22,40,0.85)');
      rows.forEach(([key, kind], i) => {
        const y = 290 + i * 108 + 45;
        R.text(T('settings.row.' + key), cx - 780, y - 12, 30, '#ffffff', 'left');
        R.text(T('settings.row.' + key + '.sub'), cx - 780, y + 22, 18, '#b8c6d6', 'left', false);
        if (kind === 'slider') {
          const v = GameSettings.get(key);
          CareerUI.meter(cx + 190, y - 18, 440, 36, v, 100, '#9cff6a');
          R.text(String(v), cx + 410, y + 40, 18, '#d8e4f0', 'center', false);
        }
      });
    }
    if (this.tab === 'alerts') {
      const st = Notify.status(Save.data);
      if (st !== 'on') R.text(T('settings.notify.' + st), cx, 265 + rows.length * 108 + 80, 26, '#ffd23f', 'center', false, 1600);
    }
    this.buttons.draw();
    const m = Save.data.meta;
    R.text(T('settings.info', { v: m.build, n: m.writes, store: Store.backend }), cx, 1040, 20, 'rgba(255,255,255,0.45)', 'center', false);
    if (this._msgT > 0) R.text(this._msg, cx, 990, 36, '#9cff6a', 'center', true, 1800);

    if (this.confirming) {
      const v = Display.viewRect(), k = this.confirming;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(v.x, v.y, v.w, v.h);
      R.panel(cx - 560, 220, 1120, 700, 'rgba(40,14,14,0.97)', '#ff6b6b');
      const title = { import: 'settings.import.confirm', full: 'settings.resetConfirm', career: 'settings.careerConfirm', defaults: 'settings.defaultsConfirm', pickCareer: 'settings.pickCareer' }[k.kind];
      R.text(T(title, { name: k.name || '' }), cx, 300, 50, '#ffffff');
      if (k.kind === 'full') { R.text(T('settings.resetWarn1'), cx, 500, 32, '#ffd0d0', 'center', false); R.text(T('settings.resetWarn2'), cx, 550, 32, '#ffd0d0', 'center', false); }
      if (k.kind === 'import') { R.text(k.info, cx, 420, 30, '#ffd23f', 'center', false, 1040); R.text(T('settings.import.warn1'), cx, 510, 30, '#ffd0d0', 'center', false, 1040); R.text(T('settings.import.warn2'), cx, 560, 30, '#ffd0d0', 'center', false, 1040); }
      if (k.kind === 'career') R.text(T('settings.careerWarn'), cx, 520, 32, '#ffd0d0', 'center', false);
      if (k.kind === 'pickCareer' && !Save.data.careerSlots.some(Boolean)) R.text(T('settings.noCareers'), cx, 520, 32, '#ffd0d0', 'center', false);
      this.confirmBtns.draw();
    }
    if (this.tipsPage) {          // M20: every tip, again
      const v = Display.viewRect();
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(v.x, v.y, v.w, v.h);
      R.panel(cx - 860, 120, 1720, 860, 'rgba(12,26,44,0.97)', '#9be7ff');
      R.text(T('settings.tipsTitle'), cx, 190, 50, '#ffffff');
      const rowH = Math.min(110, 680 / TIPS_DATA.list.length);       // (M21: more tips now, so one line each)
      TIPS_DATA.list.forEach((id, i) => {
        if (rowH < 80) { R.text(T('tip.name.' + id), cx - 820, 262 + i * rowH, 20, '#9be7ff', 'left', true, 290); R.text(T('tip.' + id), cx - 510, 262 + i * rowH, 20, '#d8e4f0', 'left', false, 1330); return; }
        R.text(T('tip.name.' + id), cx - 820, 290 + i * 110, 28, '#9be7ff', 'left');
        R.text(T('tip.' + id), cx - 820, 330 + i * 110, 22, '#d8e4f0', 'left', false, 1640);
      });
      R.text(T('settings.tapClose'), cx, 950, 24, '#ffd23f', 'center', false);
    }
    if (this.legal) {
      const v = Display.viewRect();
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(v.x, v.y, v.w, v.h);
      R.panel(cx - 760, 140, 1520, 800, 'rgba(12,26,44,0.97)', '#ffd23f');
      R.text(T('settings.legalTitle'), cx, 210, 50, '#ffffff');
      T('settings.legalText').split('|').forEach((ln, i) => R.text(ln, cx, 300 + i * 52, 28, '#d8e4f0', 'center', false));
      R.text(T('settings.tapClose'), cx, 900, 24, '#ffd23f', 'center', false);
    }
  },
};
