// Cricket Arcade — Title / Home: pick Six Smash, Quick Match or Wicket Rush.
// Offers to resume an unfinished match (M04). The stadium drifts behind.

const TitleScene = {
  _t: 0,
  cards: [],
  topBtns: new ButtonList(),      // top-right SETTINGS button
  resumeBtns: new ButtonList(),
  resume: null,                   // unfinished match checkpoint, if any

  lockMsg: null,
  enter() {
    this._t = 0;
    this.resume = BootScene.pendingResume;
    // First launch (plan 39): basic settings, then the tutorial career (or skip it).
    this.welcome = !this.resume && Tutorial.state(Save.data).step === 'welcome' && !Save.data.careerSlots.some(Boolean);
    if (this.welcome) WelcomePanel.layout(() => { this.welcome = false; this._layout(); });
    Effects.init();
    this._layout();
    if (!this.welcome && !this.resume) FirstSteps.announce(Save.data);     // M21: the tip for a mode that has just opened
  },

  _layout() {
    const cx = CONFIG.LOGICAL_W / 2;
    const w = 436, h = 610, gap = 22, y = 320;
    const x0 = cx - (w * 4 + gap * 3) / 2;
    const card = (i, o) => Object.assign({ x: x0 + i * (w + gap), y, w, h, id: null, pressed: false }, o);
    this.cards = [
      card(0, { mode: 'careerselect', title: 'title.modeCareer', sub: 'title.careerSub', career: true,
        icon: 'stage_local', heroes: ['hero_allrounder'], color: '#9b5cff',
        strip: ['grade_s', 'career_form_hot', 'train_timing_cage', 'badge_india'] }),
      card(1, { mode: 'challenges', params: { game: 'six' }, game: 'six', lock: 'sixsmash', title: 'title.mode', sub: 'title.sixSub',
        icon: 'icon_six_smash', heroes: ['batter'], color: '#ff5a1f',
        strip: ['kit_bat', 'kit_helmet', 'kit_gloves', 'kit_pads'] }),
      card(2, { mode: 'quickmatch', lock: 'quickmatch', saveId: MATCH_DATA.defaultFormat, title: 'title.modeMatch', sub: 'title.matchSub',
        icon: 'icon_quick_match', heroes: ['batter', 'bowler'], color: '#ffb400', match: true,
        strip: ['icon_run', 'marker_six', 'marker_four', 'marker_wicket'] }),
      card(3, { mode: 'challenges', params: { game: 'rush' }, game: 'rush', lock: 'wicketrush', title: 'title.modeWicket', sub: 'title.wicketSub',
        icon: 'icon_wicket_rush', heroes: ['bowler'], color: '#1f8a4c',
        strip: BOWLING_DATA.deliveries.map(d => d.icon) }),
    ];
    const s = Display.safe;
    this.topBtns.clear();
    this.topBtns.add('settings.title', s.right - 400, s.top + 24, 370, 88, () => Scenes.go('settings'),
      { size: 34, color: '#e9eef5' });
    // Locked modes are greyed; a tap says what opens them (plan 21.6).
    const locked = (id) => () => !Modes.unlocked(Save.data, id);
    const why = (id) => () => { this.lockMsg = { text: T('mode.locked', { m: T('mode.name.' + id), how: Modes.hintText(Save.data, id) }), t: 0 }; };
    this.topBtns.add('title.collection', s.left + 24, s.top + 24, 330, 96, () => Scenes.go('collection', { back: 'title' }),
      { size: 28, color: '#9be7ff', icon: 'icon_collection', disabled: locked('collection'), onLocked: why('collection') });
    this.topBtns.add('title.records', s.left + 24, s.top + 132, 330, 90, () => Scenes.go('records', { back: 'title' }), { size: 28, color: '#e9eef5', icon: 'meta_records', disabled: locked('records'), onLocked: why('records') });
    this.topBtns.add('title.hof', s.left + 24, s.top + 232, 160, 80, () => Scenes.go('halloffame', { back: 'title' }), { size: 20, color: '#ffd23f', disabled: locked('records'), onLocked: why('records') });
    this.topBtns.add('title.trophies', s.left + 194, s.top + 232, 160, 80, () => Scenes.go('trophyroom'), { size: 20, color: '#ffb13b', disabled: locked('records'), onLocked: why('records') });
    // My XI (M10): unlocked by the first retirement.
    // Missions (M11): 48 handcrafted scenarios.
    this.topBtns.add('title.missions', s.right - 400, s.top + 228, 370, 88, () => Scenes.go('missions'), { size: 30, color: '#ffb13b', icon: 'icon_missions',
      disabled: locked('missions'), onLocked: why('missions'),
      sub: () => (Modes.unlocked(Save.data, 'missions') ? T('title.missionStars', { n: Missions.totalStars(Save.data), t: MISSION_DATA.list.length * 3 }) : T('title.lockedShort')) });
    this.topBtns.add('title.myxi', s.right - 400, s.top + 122, 370, 96, () => { if (!FullGame.guard('myxi', null)) Scenes.go(MyXI.club(Save.data) ? 'myxihome' : 'myxicreate'); }, { size: 36, color: '#9cff6a', icon: 'myxi_badge',
      disabled: () => !MyXI.unlocked(Save.data), sub: () => (MyXI.unlocked(Save.data) ? (MyXI.club(Save.data) ? MyXI.club(Save.data).name : T('myxi.createClub')) : T('myxi.locked')) });
    // M19 (plan 5.3): the Home hub extras: CONTINUE your latest career, Credits.
    const last = HomeHub.lastCareer(Save.data);
    if (last) {
      const c0 = this.cards[0];
      this.topBtns.add(() => T('home.continue'), c0.x + 18, c0.y + c0.h - 104, c0.w - 36, 88, () => HomeHub.continueCareer(last.slot),
        { size: 30, color: '#9cff6a', sub: () => T('home.continueSub', { name: last.s.name, ovr: last.s.overall }) }).tag = 'continue';
    }
    this.topBtns.add('home.credits', s.left + 150, s.bottom - 110, 190, 88, () => Scenes.go('settings', { tab: 'other' }), { size: 24, color: '#e9eef5' }).tag = 'credits';
    this.resumeBtns.clear();
    this.resumeBtns.add('resume.resume', cx - 430, 640, 420, 120, () => this._resume(), { size: 38 });
    this.resumeBtns.add('resume.abandon', cx + 10, 640, 420, 120, () => this._abandon(), { size: 40, color: '#e9eef5' });
  },

  _resume() {
    const cp = this.resume.checkpoint;
    this.resume = BootScene.pendingResume = null;
    if (cp.myxi) {
      // A My XI match.
      try { const [scene, params] = MyXIMatch.resumeFrom(cp); Scenes.go(scene, params); } catch (e) { Log.add('error', 'My XI resume failed: ' + e.message); Save.clearResume(); }
      return;
    }
    if (cp.career) {
      // A career match: reload the career, then pick up the match.
      CareerMatch.resumeFrom(cp).then(([scene, params]) => Scenes.go(scene, params)).catch((e) => {
        Log.add('error', 'career resume failed: ' + e.message);
        Save.clearResume();
      });
      return;
    }
    try {
      CareerMatch.on = false;
      const [scene, params] = Match.restore(cp);
      Scenes.go(scene, params);
    } catch (e) {
      Log.add('error', 'resume failed: ' + e.message);
      Save.clearResume();
    }
  },

  _abandon() {
    this.resume = BootScene.pendingResume = null;
    Save.clearResume();
  },

  update(dt) {
    this._t += dt;
    Stadium.update(dt);
    Effects.update(dt);
    if (this.lockMsg) { this.lockMsg.t += dt; if (this.lockMsg.t > 3) this.lockMsg = null; }
  },

  _cardAt(x, y) {
    return this.cards.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) || null;
  },

  pointerDown(id, x, y) {
    if (Dev.pointerDown(id, x, y)) return;
    Sound.unlock();
    Fullscreen.request();
    if (this.resume) { this.resumeBtns.down(id, x, y); return; }
    if (this.welcome) { WelcomePanel.buttons.down(id, x, y); return; }
    if (this.topBtns.down(id, x, y)) return;
    const c = this._cardAt(x, y);
    if (c && c.id === null) { c.id = id; c.pressed = true; }
  },
  pointerMove(id, x, y) {
    if (Dev.pointerMove(id, x, y)) return;
    if (this.resume) { this.resumeBtns.move(id, x, y); return; }
    if (this.welcome) { WelcomePanel.buttons.move(id, x, y); return; }
    this.topBtns.move(id, x, y);
    for (const c of this.cards) if (c.id === id) c.pressed = this._cardAt(x, y) === c;
  },
  pointerUp(id) {
    if (Dev.pointerUp(id)) return;
    if (this.resume) { this.resumeBtns.up(id); return; }
    if (this.welcome) { WelcomePanel.buttons.up(id); return; }
    if (this.topBtns.up(id)) return;
    for (const c of this.cards) {
      if (c.id !== id) continue;
      const go = c.pressed;
      c.id = null; c.pressed = false;
      if (!go) continue;
      if (c.lock && !Modes.unlocked(Save.data, c.lock)) { Sound.play('ui_error'); this.lockMsg = { text: T('mode.locked', { m: T('mode.name.' + c.lock), how: Modes.hintText(Save.data, c.lock) }), t: 0 }; continue; }
      Sound.play('uiTap'); Scenes.go(c.mode, c.params);
    }
  },
  keyDown(code) {
    if (this.resume) {
      if (code === 'Enter' || code === 'KeyR') this._resume();
      if (code === 'Escape') this._abandon();
      return;
    }
    if (code === 'Digit1' || code === 'Enter') { Sound.unlock(); Scenes.go('careerselect'); }
    if (this.welcome) return;
    const open = (id) => Modes.unlocked(Save.data, id);
    if (code === 'Digit2' && open('sixsmash')) { Sound.unlock(); Scenes.go('challenges', { game: 'six' }); }
    if (code === 'Digit3' && open('quickmatch')) { Sound.unlock(); Scenes.go('quickmatch'); }
    if (code === 'Digit4' && open('wicketrush')) { Sound.unlock(); Scenes.go('challenges', { game: 'rush' }); }
    if (code === 'KeyM' && open('missions')) { Sound.unlock(); Scenes.go('missions'); }
    if (code === 'KeyO') Scenes.go('settings');
    if (code === 'KeyC') Scenes.go('collection', { back: 'title' });
  },

  render(ctx) {
    // Slowly drifting stadium shot behind the menu.
    const a = this._t * 0.06;
    View3D.set({ x: Math.sin(a) * 30, y: 16, z: 10 + Math.cos(a) * 50 }, { x: 0, y: 0, z: 10 }, 1300);
    Stadium.drawBackground(ctx);
    Stadium.drawField(ctx);
    for (const z of [0, BATTING_DATA.pitch.length]) {
      const p = View3D.project(0, 0, z);
      if (p) Sprites.draw('stumps', p.x, p.y, p.s, {});
    }
    const v = Display.viewRect();
    ctx.fillStyle = 'rgba(5,15,10,0.5)';
    ctx.fillRect(v.x, v.y, v.w, v.h);

    const cx = CONFIG.LOGICAL_W / 2;
    const bob = Math.sin(this._t * 2) * 5;
    // The game's name fits between the button columns whatever it is (M14: it's one setting).
    const s = Display.safe, room = 2 * Math.min(cx - (s.left + 354), (s.right - 400) - cx) - 40;
    ctx.font = `900 120px ${CONFIG.FONT}`;
    const titleSize = Math.max(56, Math.min(120, Math.floor(120 * room / (ctx.measureText(T('title.game')).width + 24))));
    R.text(T('title.game'), cx, 150 + bob, titleSize, '#ffffff');
    const goal = HomeHub.nextGoal(Save.data);          // M19: the next thing to aim for
    R.text(goal || T('title.pick'), cx, 265, goal ? 30 : 40, '#ffd23f', 'center', !!goal, 1100);

    for (const c of this.cards) this._drawCard(ctx, c);

    this.topBtns.draw();
    Sprites.ui('icon_settings', Display.safe.right - 356, Display.safe.top + 68, 60, 60);
    // The studio logo, small in the bottom-left corner (the art is about 180 x 220: never above ~2x).
    Sprites.ui('logo_banx_gamex', Display.safe.left + 74, Display.safe.bottom - 92, 110, 132, { alpha: 0.95 });
    R.text(T('title.pcHint2'), cx, 1040, 20, '#b8c6d6', 'center', false);
    this._drawProfile(ctx);
    HomeHub.drawRecent(ctx);
    if (this.lockMsg) {
      const a = Math.min(1, (3 - this.lockMsg.t) / 0.3);
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      R.roundRect(cx - 560, 880, 1120, 76, 26, 'rgba(40,14,14,0.95)', '#ff9d7a', 3);
      R.text(this.lockMsg.text, cx, 918, 26, '#ffffff', 'center', false);
      ctx.restore();
    }
    if (this.resume) this._drawResume(ctx);
    if (this.welcome) WelcomePanel.draw(ctx);
  },

  // The Global Profile Level (plan 21.1), bottom centre.
  _drawProfile(ctx) {
    const cx = CONFIG.LOGICAL_W / 2, g = Profile.state(Save.data), y = 985;
    Sprites.ui('econ_profile_level', cx - 250, y, 64, 64);
    R.text(T('profile.level', { n: g.level }), cx - 210, y - 12, 28, '#ffffff', 'left');
    R.text(g.title ? T('profile.title.' + g.title) : T('profile.title.rookie'), cx + 250, y - 12, 20, '#ffd23f', 'right', false);
    const need = Profile.xpFor(g.level);
    CareerUI.meter(cx - 210, y + 12, 460, 16, g.level >= PROFILE_DATA.maxLevel ? 1 : g.xp, g.level >= PROFILE_DATA.maxLevel ? 1 : need, '#9cff6a');
  },

  // "You have a match in progress" box.
  _drawResume(ctx) {
    const v = Display.viewRect();
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    const cx = CONFIG.LOGICAL_W / 2;
    R.panel(cx - 560, 250, 1120, 560, 'rgba(12,28,48,0.97)', '#ffb400');
    Sprites.ui('icon_quick_match', cx, 340, 220, 150);
    R.text(T('resume.title'), cx, 450, 60, '#ffffff');
    const s = this.resume.checkpoint.summary;
    const team = this.resume.checkpoint.career ? this.resume.checkpoint.teams[s.battingSide].name || T(MATCH_DATA.teams[s.battingSide].nameKey) : T(MATCH_DATA.teams[s.battingSide].nameKey);
    let line = T('resume.score', { team, runs: s.runs, wkts: s.wickets, overs: s.overs });
    if (s.target) line += '  ·  ' + T('match.targetN', { n: s.target });
    if (s.isSuper) line = T('match.superOver') + '  ·  ' + line;
    R.text(line, cx, 530, 38, '#ffd23f', 'center', false);
    R.text(T(this.resume.checkpoint.phase === 'break' ? 'resume.fromBreak' : 'resume.fromOver'),
      cx, 585, 28, '#d8e4f0', 'center', false);
    this.resumeBtns.draw();
  },

  _drawCard(ctx, c) {
    const off = c.pressed ? 6 : 0;
    const x = c.x, y = c.y + off, w = c.w, h = c.h;
    R.roundRect(x + 8, c.y + 12, w, h, 34, 'rgba(0,0,0,0.45)');
    R.roundRect(x, y, w, h, 34, 'rgba(10,22,40,0.92)', c.color, 8);
    ctx.save();
    R.roundRectPath(x + 8, y + 8, w - 16, h - 16, 28);
    ctx.clip();
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, c.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    // hero art on the left (two smaller figures on the match card)
    c.heroes.forEach((hero, i) => {
      const two = c.heroes.length > 1;
      const hx = two ? x + 80 + i * 110 : x + 120, hy = two ? y + 255 + i * 12 : y + 250;
      if (!Sprites.ui(hero, hx, hy, two ? 170 : 230, two ? 300 : 380)) Sprites.draw(hero, hx, y + 420, 150, {});
    });
    ctx.restore();
    Sprites.ui(c.icon, x + w - 115, y + 125, 190, 160);
    // 2x2 strip: starting kit / delivery balls / match markers
    c.strip.forEach((k, i) => {
      const kx = x + w - 160 + (i % 2) * 86, ky = y + 280 + Math.floor(i / 2) * 82;
      R.roundRect(kx - 37, ky - 37, 74, 74, 14, 'rgba(255,255,255,0.12)');
      Sprites.ui(k, kx, ky, 64, 58);
    });
    R.text(T(c.title), x + w / 2, y + 470, 46, '#ffffff');
    R.text(T(c.sub), x + w / 2, y + 520, 22, '#d8e4f0', 'center', false);
    const best = c.saveId && Save.data && Save.best(c.saveId);
    let line;
    if (c.lock && !Modes.unlocked(Save.data, c.lock)) {
      // a locked mode: dimmed, with a padlock and what opens it
      ctx.save(); ctx.globalAlpha = 0.72; R.roundRect(x, y, w, h, 34, 'rgba(8,12,18,0.9)'); ctx.restore();
      R.roundRect(x + 10, y + 430, w - 20, h - 440, 26, 'rgba(8,12,18,0.97)');
      Sprites.ui('mode_locked', x + w / 2, y + 250, 150, 150);
      R.text(T(c.title), x + w / 2, y + 480, 46, '#b8c6d6');
      R.text(T('title.lockedShort'), x + w / 2, y + 532, 22, '#8a96a3', 'center', false);
      R.text(Modes.cardText(Save.data, c.lock), x + w / 2, y + 568, 22, '#ffd23f', 'center', false);
      return;
    }
    if (c.career) {
      const n = Save.data ? Save.data.careerSlots.filter(Boolean).length : 0;
      line = n ? T('title.careersActive', { n }) : T('title.noCareer');
    } else if (c.match) line = best ? T('title.matchRecord', { won: best.won || 0, played: best.played || 0 }) : T('title.noMatches');
    else if (c.game && Save.data) {
      // Six Smash / Wicket Rush: medals across the 5 rulesets.
      const n = Challenge.rulesets(c.game).filter((r) => (Challenge.record(Save.data, r.id) || {}).medal).length;
      line = n ? T('title.medals', { n, t: Challenge.rulesets(c.game).length }) : T('title.fiveRulesets');
    }
    else line = best ? T('title.best', { score: formatNumber(best.score) }) : T('title.noBest');
    R.text(line, x + w / 2, y + 566, 30, '#ffd23f');
  },
};

// M19 (plan 5.3): the Home hub's extra panels.
const HomeHub = {
  // The career saved most recently that's still going: { slot, s (its summary) } or null.
  lastCareer(save) {
    let best = null;
    (save.careerSlots || []).forEach((sm, i) => {
      if (sm && sm.phase !== 'complete' && (!best || (sm.savedAt || '') > (best.s.savedAt || ''))) best = { slot: i + 1, s: sm };
    });
    return best;
  },
  continueCareer(slot) {
    if (this._busy) return;
    this._busy = true;
    CareerSave.load(slot).then((c) => { this._busy = false; if (c) Scenes.go('careerhome', { slot, career: c }); else Scenes.go('careerselect'); })
      .catch(() => { this._busy = false; Scenes.go('careerselect'); });
  },
  // One line: the next thing worth doing.
  nextGoal(save) {
    const last = this.lastCareer(save);
    if (last) {
      const S = CAREER_DATA.stages.find((x) => x.id === last.s.stage);
      if (last.s.rival) return T('home.goal.rival', { name: last.s.name, rival: T('rival.' + last.s.rival) });
      if (S && last.s.phase === 'season') return T('home.goal.career', { name: last.s.name, stage: T(S.nameKey), n: last.s.fixture || 1, t: last.s.fixtures });
      if (S) return T('home.goal.promoted', { name: last.s.name });
    }
    const locked = HOME_DATA.goalModes.find((id) => !Modes.unlocked(save, id));
    if (locked) return T('home.goal.unlock', { m: T('mode.name.' + locked), how: Modes.hintText(save, locked) });
    if (typeof MyXI !== 'undefined' && MyXI.unlocked(save) && !MyXI.club(save)) return T('home.goal.myxi');
    return null;
  },
  // The newest things in your Locker (the order they arrived in), bottom right.
  recent(save) { return Object.keys(save.locker || {}).filter((id) => Gear.item(id) && !Gear.item(id).src.includes('starter')).slice(-HOME_DATA.recentCount).reverse(); },
  drawRecent(ctx) {
    const ids = this.recent(Save.data);
    if (!ids.length || typeof GearUI === 'undefined') return;
    const s = Display.safe, size = 78, x1 = s.right - 30;
    R.text(T('home.recent'), x1 - ids.length * (size + 8) - 10, s.bottom - 64, 20, '#ffd23f', 'right', false);
    ids.forEach((id, i) => {
      const x = x1 - (i + 1) * (size + 8), y = s.bottom - 110;
      R.roundRect(x, y, size, size, 14, 'rgba(10,22,40,0.85)', Gear.rarity(Gear.item(id)).colour, 3);
      GearUI.framed(Gear.item(id), x + size / 2, y + size / 2, size - 8, size - 8);
    });
  },
};
