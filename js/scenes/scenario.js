// Cricket Legends (M22 Job 4) - the scenario match's two small screens: the offer ("Chase 14 off
// the last over": PLAY / NOT NOW) and the result (won or lost, what it paid). Rules: game/scenario.js.

const CareerScenarioScene = {
  buttons: new ButtonList(),
  phase: 'intro',            // 'intro' | 'result'
  career: null, slot: 1, id: null, out: null,
  _t: 0,

  enter(params) {
    CareerAssets.ensure();
    this._t = 0;
    if (params && params.phase === 'after') {
      this.out = Scenario.finish(Save.data, params.out) || { won: false, xp: 0, coins: 0, selection: 0, career: this.career, slot: this.slot, id: this.id };
      this.career = this.out.career; this.slot = this.out.slot; this.id = this.out.id;
      this.phase = 'result';
      if (this.career) CareerSave.save(this.career, this.slot);
      Sound.play(this.out.won ? 'fanfare' : 'crowdGroan');
      this.line = Commentary.text(this.out.won ? 'scnWon' : 'scnLost');
      if (this.out.won) Tips.show('scenario');
    } else {
      this.career = params.career; this.slot = params.slot; this.id = params.id || CAREER_DATA.scenarios.list[0].id;
      this.phase = 'intro';
      Tips.show('scenario');
    }
    this._layout();
  },
  _home() { Scenes.go('careerhome', { slot: this.slot, career: this.career, stay: true }); },
  _layout() {
    const b = this.buttons, cx = CONFIG.LOGICAL_W / 2;
    b.clear();
    if (this.phase === 'intro') {
      b.add('scn.play', cx + 20, 800, 520, 130, () => Scenes.go(Scenario.start(this.career, this.slot, this.id)), { size: 54, color: '#9cff6a' });
      b.add('scn.later', cx - 540, 800, 520, 130, () => this._home(), { size: 40, color: '#e9eef5' });
    } else {
      b.add('scn.continue', cx - 260, 820, 520, 130, () => this._home(), { size: 50, color: '#9cff6a' });
    }
  },
  update(dt) { this._t += dt; },
  pointerDown(id, x, y) { if (Dev.pointerDown(id, x, y)) return; Sound.unlock(); this.buttons.down(id, x, y); },
  pointerMove(id, x, y) { if (!Dev.pointerMove(id, x, y)) this.buttons.move(id, x, y); },
  pointerUp(id) { if (!Dev.pointerUp(id)) this.buttons.up(id); },
  keyDown(code) {
    if (code === 'Escape') this._home();
    if (code === 'Enter' || code === 'Space') { if (this.phase === 'intro') Scenes.go(Scenario.start(this.career, this.slot, this.id)); else this._home(); }
  },

  render(ctx) {
    const cx = CONFIG.LOGICAL_W / 2, c = this.career;
    CareerUI.bg(ctx, 'bg_locker_room', 0.6);
    R.panel(cx - 720, 150, 1440, 820, 'rgba(10,22,40,0.94)', '#ffd23f');
    R.text(T('scn.title'), cx, 230, 60, '#ffd23f', 'center', true, 1300);
    R.text(T('scn.' + this.id), cx, 340, 64, '#ffffff', 'center', true, 1340);
    if (this.phase === 'intro') {
      R.text(T('scn.' + this.id + '.desc'), cx, 440, 32, '#d8e4f0', 'center', false, 1340);
      const w = Scenario.reward(c, this.id, true);
      R.text(T('scn.rewardWin', { xp: w.xp, coins: w.coins, sel: w.selection }), cx, 560, 34, '#9cff6a', 'center', false, 1340);
      R.text(T('scn.oneBall'), cx, 640, 26, '#9be7ff', 'center', false, 1340);
    } else {
      const o = this.out;
      R.text(T(o.won ? 'scn.won' : 'scn.lost'), cx, 470, 96, o.won ? '#9cff6a' : '#ff9d7a', 'center', true, 1340);
      if (o.score) R.text(o.score, cx, 570, 36, '#ffffff', 'center', false, 1340);
      R.text(T('scn.reward', { xp: o.xp, coins: o.coins, sel: o.selection }), cx, 660, 36, '#ffd23f', 'center', false, 1340);
      if (o.level) R.text(T('scn.levelUp', { n: o.level }), cx, 730, 34, '#9be7ff', 'center', false, 1340);
      if (this.line) R.text('“' + this.line + '”', cx, 400, 28, '#d8e4f0', 'center', false, 1340);
    }
    this.buttons.draw();
  },
};
