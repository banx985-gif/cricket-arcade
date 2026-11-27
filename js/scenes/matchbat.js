// Cricket Arcade — Quick Match: YOU BAT (M03, M04b).
// Built from the Six Smash scene (same controls, timing, contact, fielding),
// with match rules on top: a computer bowling attack (each bowler with their
// own family, stats and over limit, changed every over), wides and no-balls,
// running between wickets against the computer's throws, free hits, strike,
// overs, a chase target, and the innings ending on overs / all out / target.
// Your batter's stats against the bowler's shape every ball (game/duel.js).

const MatchBatScene = Object.assign({}, SixSmashScene, {
  showNonStriker: true,
  inn: null,
  extraKind: null,

  enter() {
    this._initPitch();
    this.inn = Match.current();
    this.rules = this.inn;                   // shared code reads .ball from here
    this.seed = Match.seed;
    this._bowlRng = RNG.stream('aiBowl:' + this.inn.index);
    this.team = Match.team('ai');            // the computer's attack
    Stadium.setConditions(Match.cond);
    Effects.init();
    MatchupCard.hide();
    BatControls.init((k) => this.onShot(k));
    BatControls.reset();
    BatControls.enabled = false;
    RunControls.init({ run: () => this.onRun(), cancel: () => this.onCancel() });
    RunControls.reset();
    this._layout();
    this._startBall();
  },

  exit() { BatControls.reset(); RunControls.reset(); Fielding.clear(); SigUI.clear(); },

  _layout() {
    this._layoutPause('toss');               // RESTART = a fresh match
    BatControls.layout();
    RunControls.layout();
  },

  setPaused(p) {
    this.paused = p;
    if (p) { BatControls.reset(); RunControls.run.id = null; RunControls.cancel.id = null; }
  },

  // ---- the computer's bowling ----
  _startBall() {
    if (CareerMatch.route('matchbat')) return;   // career: only your balls are played live
    Match.overStart();                       // resume checkpoint at the start of each over
    const inn = this.inn;
    const prevBatter = this.batterP;
    this.batterP = Match.batter(inn);
    // Sixes are earned (M15 3b): the bowler and captain remember boundaries this innings.
    if (!this._sixMem || this._sixMemInn !== inn.index) { this._sixMem = SixRules.newMemory(); this._sixMemInn = inn.index; }
    if (this._sixPending) SixRules.afterBall(this._sixMem, { result: 'dot' });     // last ball: no contact
    this._sixPending = true;
    if (Match.needsBowler(inn)) {
      Fielding.moved = null; SixRules.newOver(this._sixMem);
      const rng = RNG.stream('aiPick:' + inn.index);
      const bw = (MissionMatch.on && MissionMatch.aiBowler(inn)) || BowlerRules.aiPick(inn, this.team, Match.fatigue, rng);   // (a mission names its attack)
      const ph = BowlerRules.phase(inn);
      const fam = Bowling.family(bw.family);
      Match.setBowler(inn, bw.id, Fielding.aiChoose({ phase: ph, kind: fam.kind, family: fam.id, wicketsFell: inn.wickets > (this._wktsAtOver || 0) }, rng));
      this._wktsAtOver = inn.wickets;
      this.bowlerP = Match.bowlerOf(inn);
      MatchupCard.show(this.batterP, this.bowlerP, 'bat');
    } else {
      this.bowlerP = Match.bowlerOf(inn);
      if (prevBatter && prevBatter !== this.batterP) MatchupCard.show(this.batterP, this.bowlerP, 'bat');
    }
    Fielding.setPreset(inn.field, BowlerRules.phase(inn) === 'powerplay');
    Fielding.mods = Duel.fieldMods(this.team, Fielding.preset);
    // Career: your techniques' stat boosts for this ball (game/techniques.js).
    this.batP = Tech.batStats(this.batterP, inn);
    this._duelPlayers = { bat: this.batP, bowl: this.bowlerP };

    const A = MATCH_DATA.aiBowler, rng = this._bowlRng, bowl = this.bowlerP;
    const fatigue = Match.fatigue[bowl.id] || 0;
    const mirrorArm = Bowling.armMismatch(bowl, this.batterP);
    const ch = Bowling.aiChoose(bowl, { phase: BowlerRules.phase(inn), fatigue, memory: this._sixMem, mirrorArm }, rng);
    // M22: the computer's bowler may fire a signature ball at you (a rival: once or twice a match)
    const sg = Sig.aiTry(this, 'bowl', bowl);
    if (sg) { Sig.onRelease(ch.grade); ch.target = Sig.target(ch.target); }
    this._typeIdx = ch.typeIdx;
    const accK = 1 - PLAYER_DATA.duel.aiExtras.accuracy * Teams.n(bowl.stats.accuracy);
    const roll = rng.next();
    this.extraKind = roll < A.wideChance * accK ? 'wide' : roll < (A.wideChance + A.noBallChance) * accK ? 'noball' : null;
    if (this.extraKind === 'wide') ch.target.x += (rng.chance(0.75) ? 1 : -1) * A.wideOffset;
    this.del = Bowling.release({ bowler: bowl, family: bowl.family, typeIdx: ch.typeIdx, target: ch.target, mirrorArm,
      grade: ch.grade, power: ch.power, fatigue, cond: Match.cond, index: inn.legal, boost: Sig.boost(null) }, rng);
    Sig.dress(this.del);
    if (sg && this.extraKind === 'wide') this.extraKind = null;
    if (!this.extraKind && BallPlay.isWide(this.del)) this.extraKind = 'wide';
    // Reading the variation: a deceptive bowler shows it later, or not at all.
    const Rd = PLAYER_DATA.duel.read, dec = Teams.u(bowl.stats.deception);
    this.readAt = this.del.variation && rng.chance(Rd.hideChance * dec) ? null : Rd.showAt[0] + (Rd.showAt[1] - Rd.showAt[0]) * dec;
    // Difficulty (plan 20): wider or tighter timing, and how much a tense chase squeezes it.
    this._baseWindow = Duel.windowScale(this.batP, bowl, { pressure: Duel.pressure(inn) * Difficulty.k('pressure'), fatigue, kind: this.del.kind, chase: !!inn.target }) * Difficulty.k('window');
    this._techBall();

    this._setState('ready');
    this._resetBall();
    RunControls.visible = false;
    this.banner = { text: this._ballLabel(), color: '#ffffff', t: 0 };
    if (inn.freeHit) { this.banner.sub = T('bowl.freeHit'); this.banner.subColor = '#ff9d2e'; }
  },

  // Techniques that size the timing windows for this ball; re-run when you
  // fire one (TECHNIQUE / LEGEND buttons, before the ball is bowled).
  _techBall() {
    const tw = Tech.batWindows(this);
    const sw = Sig.batWindow(this, 'player');                 // M22: your signature shot / their signature ball
    this.windowScale = this._baseWindow * tw.k * sw.all;
    // The perfect window in a match: the matchup (my batting v this bowler) and difficulty (M15 3b).
    this.techExtra = Object.assign({ perfect: 1 }, tw.extra || {});
    this.techExtra.perfect *= SixRules.perfectK(this.batP, this.bowlerP) * sw.perfect;
    SigUI.layout('bat', this.batterP, () => this.state === 'ready' || this.state === 'runup');
    TechUI.layout('bat', this.inn, () => this.state === 'ready' || this.state === 'runup');
    if (MyXIMatch.on) TacticBar.layout('bat'); else TacticBar.btns = [];     // My XI: between-over calls (M10)
  },
  _techMods(m, sh, aim) { return Tech.contactMods(m, sh, aim, this); },
  // Real-match six rules (M15 3b): Six Smash doesn't have this, so it keeps its own.
  _sixCtx(aim) { return { del: this.del, aim, releaseGrade: this.del.releaseGrade || 'ai', memory: this._sixMem }; },
  _techContact(c, sh) { Tech.afterContact(c, sh, this); },

  _ballLabel() {
    const inn = this.inn;
    const txt = T('match.overBall', { over: Math.floor(inn.legal / 6) + 1, ball: (inn.legal % 6) + 1 });
    return inn.isSuper ? T('match.superOver') + ' · ' + txt : txt;
  },

  // ---- batting: the shot, with the duel's timing window ----
  onShot(shotId) {
    if (this.paused) return;
    if (this.state === 'outcome' && this.stateT > 0.35) { this.stateT = this.outcome.hold; return; }
    if (this.state !== 'delivery' || this.shot) return;
    const tIdeal = this.del.sim.contactIdx * CONFIG.PHYSICS_STEP;
    const err = this.dT - tIdeal;
    let grade = Contact.grade(shotId, err, this.windowScale, this.techExtra);
    const ballAtContact = this.del.sim.path.at(tIdeal, {});
    const shot = { id: shotId, pressT: this.dT, err, grade, swingStart: this.dT, contactT: null, done: false };
    this.shot = shot;
    BatControls.enabled = false;
    if (grade !== 'miss' && !Contact.inReach(ballAtContact)) { grade = shot.grade = 'miss'; shot.missReason = 'outOfReach'; }
    else if (grade === 'miss') shot.missReason = err < 0 ? 'tooEarly' : 'tooLate';

    let f = BallPlay.fate({ del: this.del, shotId, grade, bat: this.batP, bowl: this.bowlerP, releaseGrade: this.del.releaseGrade, punish: Difficulty.k('punish'), match: true, freeHit: this.inn.freeHit || this.extraKind === 'noball' }, RNG.stream('duel'));
    if (f.kind === 'beaten' && Sig.noBeat(grade)) f = { kind: 'contact', result: null };      // M22: Last Light
    Sig.read(this, grade);                                                                     // M22: a perfect shot reads their signature ball
    this.fate = f;
    if (f.kind === 'contact') {
      // Early presses wait for the ball; late ones connect straight away.
      shot.contactT = Math.max(this.dT, tIdeal);
      shot.swingStart = Math.max(this.dT, shot.contactT - this._swingTime(shotId) * 0.5);
    } else {
      Sound.play('swish');
      if (f.kind === 'hitwicket') f.at = this.dT + this._swingTime(shotId) * 0.6;
      if (f.kind === 'beaten') this._showTiming('beaten', grade === 'good' ? null : grade === 'early' ? 'tooEarly' : 'tooLate');
      else this._showTiming('miss', shot.missReason);
    }
  },

  // ---- running ----
  onRun() {
    const h = this.hit;
    if (this.paused || !h || !h.running || this.state !== 'inplay') return;
    if (h.running.run(h.t)) Sound.play('uiTap');
  },
  onCancel() {
    const h = this.hit;
    if (this.paused || !h || !h.running) return;
    if (h.running.cancel(h.t)) Sound.play('swish');
  },

  // The computer fields: its throw is rolled from its Fielding (same three
  // outcomes as yours). The RUN colours judge a direct hit / a keeper throw.
  _connect(aim, battingRng, fieldingRng) {
    const h = PitchScene._connect.call(this, aim, battingRng, fieldingRng);
    const plan = h.plan;
    if (plan.result === 'fielded') {
      const n = plan.path.n - 1;
      const from = { x: plan.path.x[n], y: 1.2, z: plan.path.z[n] };
      const t0 = Math.max(plan.endT, plan.fieldT || 0) + MATCH_DATA.running.pickupTime;
      const grade = Throw.aiGrade(Duel.fieldMods(this.team).fielding, fieldingRng);
      h.throw = Throw.make(from, t0, grade);
      const ok = Throw.make(from, t0, 'okay'), pf = Throw.make(from, t0, 'perfect');
      h.running = new Running(Infinity, { safe: pf.returnT, tight: ok.returnT }, Duel.runTimeMult(this.batP || this.batterP) * BatFatigue.runMult(this.inn));
      if (Sig.single()) h.running.run(0);                      // M22: Last Light takes its single by itself
    }
    return h;
  },

  _inPlayEnd(h) {
    if (h.throw) {
      const r = h.running;
      if (r && !r.done && (r.cur || r.queued)) return Math.max(h.throw.t1, h.throw.returnT) + 0.3;
      return h.throw.t1 + 0.15;
    }
    return PitchScene._inPlayEnd.call(this, h);
  },

  pointerDown(id, x, y) {
    if (Dev.pointerDown(id, x, y)) return;
    Sound.unlock();
    Fullscreen.request();
    if (this._pauseDown(id, x, y)) return;
    if (RunControls.down(id, x, y)) return;
    if (SigFx.blocking()) { SigFx.skip(); return; }
    if (SigUI.down(x, y, this, () => this._techBall())) return;
    if (TechUI.down(id, x, y, () => this._techBall())) return;
    if (MyXIMatch.on && TacticBar.down(x, y)) return;
    BatControls.down(id, x, y);
  },
  pointerUp(id) {
    if (Dev.pointerUp(id)) return;
    if (this._pauseUp(id)) return;
    if (RunControls.up(id)) return;
    BatControls.up(id);
  },
  keyDown(code) {
    if (code === 'Escape' || code === 'KeyP') { this.setPaused(!this.paused); return; }
    if (this.paused) return;
    if (code === 'KeyR') { this.onRun(); return; }
    if (code === 'KeyX' || code === 'KeyC') { this.onCancel(); return; }
    if (code === 'KeyS' || code === 'KeyF') { SigUI.key(this, () => this._techBall()); return; }
    BatControls.keyShot(code);
  },

  // ---- update ----
  update(dt, realDt) {
    BatControls.update(realDt);
    RunControls.update(realDt);
    MatchupCard.update(realDt);
    if (this.paused || Dev.open || Display.isPortrait) return;
    Effects.update(dt);
    if (SigFx.update(realDt)) return;                          // M22: the cut-in holds the game
    Commentary.update(dt);
    Stadium.update(dt);
    Tech.update(realDt);
    this.stateT += dt;
    if (this.banner) this.banner.t += dt;
    if (this.timingLabel) this.timingLabel.t += dt;
    if (this.flashMarker) this.flashMarker.t += dt;
    Moments.update(this, dt);

    const D = BATTING_DATA.delivery;
    switch (this.state) {
      case 'ready':
        if (this.stateT >= D.betweenBalls) this._setState('runup');
        break;
      case 'runup':
        if (this.stateT >= D.runUpTime) {
          this._setState('delivery');
          BatControls.enabled = true;
          Sound.play('release');
          Sound.play(this.del.kind === 'spin' ? 'sfx_delivery_spin' : 'sfx_delivery_fast');
          if (this.extraKind === 'noball') {
            Effects.text(T('outcome.noball'), CONFIG.LOGICAL_W / 2, 300, '#ffb36b', 64, { life: 1.4 });
            Sound.play('crowdCheer', { gain: 0.4 });
          }
        }
        break;
      case 'delivery':
        this.dT += dt;
        this._updateDelivery();
        break;
      case 'inplay': {
        const h = this.hit;
        h.t += dt;
        if (h.running) {
          const th = h.throw;
          if (th && h.t >= th.t1 && h.running.returnT === Infinity) {
            h.running.setReturn(th.returnT, th.grade === 'bad');
            if (th.grade === 'bad') this._overthrow();
          }
          h.running.update(h.t);
          RunControls.visible = !h.running.done && !h.running.runOut;
          RunControls.risk = h.running.risk(h.t);
          RunControls.canCancel = h.running.canCancel();
          RunControls.queued = h.running.queued;
          if (h.running.runOut && !this.stumpsBroken) { this.stumpsBroken = true; this.stumpsBrokenAt = Stadium._time; Sound.play('sfx_runout'); Sound.play('sfx_bails'); }
        }
        const key = this._stepInPlay();
        if (key) this._endBall(key);
        break;
      }
      case 'outcome':
        if (this.hit) this.hit.t += dt;
        else this.dT += dt;
        if (this.stateT >= this.outcome.hold) {
          if (this.inn.ended) Scenes.go('matchbreak', Match.afterInnings());
          else this._startBall();
        }
        break;
    }
    this._updateTrail();
    this._updateCamera(dt);
  },

  _overthrow() {
    Effects.text(T('outcome.overthrow'), CONFIG.LOGICAL_W / 2, 330, '#ffb36b', 70, { life: 1.4 });
    this.flashMarker = { id: 'marker_overthrow', t: 0 };
    Sound.play('crowdCheer', { gain: 0.6 });
  },

  _updateDelivery() {
    const sim = this.del.sim, step = CONFIG.PHYSICS_STEP;
    const tIdeal = sim.contactIdx * step;
    const sh = this.shot;

    if (sh && sh.contactT !== null && !sh.done && this.dT >= sh.contactT) {
      sh.done = true;
      const hit = this._connect(BatControls.aim(), RNG.stream('batting'), RNG.stream('fielding'));
      this._showTiming(sh.grade);
      Log.add('ball', `inn${this.inn.index + 1} ${this.inn.overs} ${this.del.family}/${this.del.type} ${sh.id} ${sh.grade} -> ${hit.plan.result}`);
      this._sixPending = false;
      SixRules.afterBall(this._sixMem, { result: hit.plan.result, c: hit.c, typeIdx: this._typeIdx });
      return;
    }
    // No shot, and the late window has closed: the ball goes on (it may hit
    // the pad or the stumps).
    const late = tIdeal + Contact.lateLimit('power', this.windowScale, this.techExtra) + 0.02;
    if (!sh && this.dT > late) {
      BatControls.enabled = false;
      if (!this.fate) {
        this.fate = this.extraKind === 'wide' ? { kind: 'miss', result: null }
          : BallPlay.fate({ del: this.del, left: true, bat: this.batP, bowl: this.bowlerP, match: true }, RNG.stream('duel'));
        if (this.fate.result) this._showTiming('miss', 'noShot');
      }
    }
    if (this._stepFate()) return;
    if (this.dT >= sim.path.duration()) {
      if (!sh && this.extraKind !== 'wide' && !(this.fate && this.fate.result)) this._showTiming('miss', 'noShot');
      this._endBall(this.extraKind === 'wide' ? 'wide' : 'miss');
    }
  },

  // Turn the finished ball into a scoreboard entry.
  _endBall(key) {
    const inn = this.inn;
    const run = this.hit && this.hit.running;
    const kind = key === 'wide' ? 'wide' : this.extraKind === 'noball' ? 'noball' : 'legal';
    const boundary = key === 'six' ? 6 : key === 'four' ? 4 : 0;
    const batRuns = run ? run.completed : 0;
    let wicket = null;
    if (key === 'caught' || key === 'bowled' || key === 'lbw' || key === 'hitwicket' || key === 'stumped') wicket = key;
    else if (run && run.runOut) wicket = 'runout';
    const fx = !this.hit && this.fate ? this.fate : null;          // M19: byes / leg byes (the ball got past)
    // M19: overthrow runs (Overthrow Thief) and how far a six went (Monster Hit, the record book)
    const ot = run && run.overthrow ? 1 : 0;
    const res = inn.apply({ kind, batRuns, boundary, wicket, contact: this.shot ? this.shot.grade : null, ot, power: !!(this.shot && this.shot.id === 'power'), byes: fx && fx.byes, legByes: fx && fx.legByes, dist: boundary === 6 && this._hitDist ? this._hitDist() : null });
    if (MissionMatch.on) MissionMatch.afterBall(inn);          // a mission can be decided before the innings ends
    if (res.overDone || inn.ended) Match.overDone(inn);
    if (Tech.mine(this.batterP)) Tech.batBallEnd(key, kind === 'legal', res.wicket ? wicket : null);
    if (MissionMatch.on && MissionMatch.m.tutorial) TutorialCoach.ballEnd({ shot: this.shot && this.shot.id, grade: this.shot && this.shot.grade, key, runs: batRuns, boundary });
    TechUI.btns = [];
    Sig.afterBall(this, key, res, wicket, true);
    this._showBallResult(key, res, batRuns, wicket, true);
  },

  // Did this ball take the batter who faced it past 50 or 100 (any multiple of 50)?
  _milestone(key, batRuns) {
    const got = key === 'six' ? 6 : key === 'four' ? 4 : batRuns;
    const st = got > 0 && this.batterP && this.inn && this.inn.bat ? this.inn.bat(this.batterP.no) : null;
    return !!st && Math.floor(st.runs / 50) > Math.floor((st.runs - got) / 50);
  },

  // Shared by both innings scenes: popup + sounds for a finished ball.
  // mine = the player is batting.
  _showBallResult(key, res, batRuns, wicket, mine) {
    const F = MATCH_DATA.feel;
    let lookKey = key;
    if (wicket === 'runout') lookKey = 'runout';
    else if (res.notOut) lookKey = 'notout';
    else if (key === 'padLeg') lookKey = 'padLeg';
    else if (!wicket && key !== 'six' && key !== 'four' && key !== 'wide') lookKey = batRuns > 0 ? 'runs' : (key === 'edge' ? 'edge' : key);
    const look = this._outcomeLook(lookKey, batRuns);
    if (res.notOut) look.text = T(this.extraKind === 'noball' || (this.release && this.release.noBall) ? 'outcome.notOutNoBall' : 'outcome.notOut');
    this.outcome = Object.assign(look, {
      key: lookKey, res, t: 0,
      hold: F.outcomeHold + (res.wicket ? 0.4 : 0) + (res.overDone ? F.overBreak : 0) + (this.inn.ended ? 0.6 : 0),
      showText: !!wicket || res.notOut || lookKey === 'padLeg',   // six/four/wide markers already say it
      umpire: res.wicket && (wicket === 'caught' || wicket === 'lbw'),
      fingerUp: res.wicket && wicket === 'lbw',
      mile: MatchBatScene._milestone.call(this, key, batRuns),   // M18: the batter raises the bat for a 50 / 100
    });
    // M19: a big moment holds for the highlight camera
    if (this._isBig(this.outcome.key)) { this.outcome._big = true; this.outcome.bigHold = this._bigHold(); this.outcome.hold = Math.max(this.outcome.hold, this.outcome.bigHold + 0.2); this._markBigSeen(); } else this.outcome._big = false;
    this._setState('outcome');
    Commentary.live(this, key, res, batRuns, wicket);         // M17: the caption line
    Sig.commentResult(this);                                  // M22: how the signature move turned out
    RunControls.visible = false;
    BatControls.enabled = false;

    const cx = CONFIG.LOGICAL_W / 2;
    if (res.runs > 0 && !res.wicket) Effects.text(T('match.plusRuns', { n: res.runs }), cx, 650, '#9cff6a', 64, { life: 1.2 });
    if (res.freeHitNext) Effects.text(T('bowl.freeHitNext'), cx, 860, '#ff9d2e', 44, { life: 1.6 });
    if (res.overDone && !this.inn.ended) Effects.text(T('match.endOfOver'), cx, 760, '#ffffff', 54, { life: 1.9 });
    if (this.inn.ended) Effects.text(T('match.inningsEnd.' + this.inn.endReason), cx, 250, '#ffd23f', 60, { life: 2 });

    this._outcomeFeel(res.wicket ? (wicket === 'runout' ? 'caught' : wicket) : (res.notOut ? 'none' : key));
    if (res.wicket) {
      if (mine) { Sound.play('crowdGroan'); Effects.flash(0.3, '#ff3b3b'); }
      else {
        Sound.play('fanfare'); Stadium.cheer(1); Effects.flash(0.4, '#fff4c2');
        const sp = View3D.project(0, 0.5, 0);
        if (sp) { Effects.sparks(sp.x, sp.y, 28, '#ffd23f', 900); Effects.ring(sp.x, sp.y, 220, '#ffd23f', 0.5, 14); }
      }
    } else if (!mine && (key === 'four' || key === 'six')) {
      Effects.flash(0.18, '#ff3b3b');
    }
    Log.add('score', `inn${this.inn.index + 1} ${this.inn.overs}: ${lookKey} ${res.symbol} => ${this.inn.runs}/${this.inn.wickets}`);
  },

  // A small marker pop (e.g. OVERTHROW) that isn't the ball's result.
  _drawFlashMarker(ctx) {
    const f = this.flashMarker;
    if (!f || f.t > 1.4) return;
    const a = Math.min(1, f.t / 0.1) * Math.min(1, (1.4 - f.t) / 0.25);
    const s = 0.6 + Math.min(1, f.t / 0.14) * 0.4;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    Sprites.ui(f.id, CONFIG.LOGICAL_W / 2, 470, 260 * s, 240 * s);
    ctx.restore();
  },

  // ---- render ----
  render(ctx) {
    SixSmashScene.render.call(this, ctx);
    if (this.paused) return;
    Moments.draw(ctx, this);
    RunControls.draw(ctx);
    MatchupCard.draw(ctx, this.state === 'ready' || this.state === 'runup');
    if (this.state === 'runup' || (this.state === 'ready' && this.stateT > 0.2)) {
      const runT = this.state === 'runup' ? this.stateT / BATTING_DATA.delivery.runUpTime : 0.01;
      if (!MatchupCard.card) ReadChip.draw(ctx, this.del, runT, this.readAt);
    }
    this._drawFlashMarker(ctx);
    TechUI.draw(ctx);
    SigUI.draw(ctx);
    if (MyXIMatch.on) TacticBar.draw(ctx);
    if (MissionMatch.on) { if (MissionMatch.m.tutorial) TutorialCoach.draw(ctx, this); else MissionHud.draw(ctx, this); }
    SigFx.draw(ctx);
  },

  _drawTimingRing(ctx) {
    if (!BATTING_DATA.feel.showTimingRing || this.state !== 'delivery' || this.shot) return;
    const sim = this.del.sim;
    const tIdeal = sim.contactIdx * CONFIG.PHYSICS_STEP;
    const left = tIdeal - this.dT;
    if (left < -0.1 || left > 0.75) return;
    const i = sim.contactIdx;
    const p = View3D.project(sim.path.x[i], sim.path.y[i], sim.path.z[i]);
    if (!p) return;
    const w = Contact.windows('power', this.windowScale || 1, this.techExtra);
    const r = 26 + Math.max(0, left) * 260;
    const perfect = Math.abs(left) <= w.perfect;
    const good = Math.abs(left) <= w.good;
    const A = Access.ring(perfect, good), col = A.col;           // colour-safe / high-contrast targeting (Settings)
    const a = Math.min(1, (0.75 - left) / 0.25);
    ctx.globalAlpha = Math.max(0, a);
    R.circle(p.x, p.y, r, null, CONFIG.COLOR.ink, A.outline);
    R.circle(p.x, p.y, r, null, col, A.w);
    if (A.label) R.text(T(perfect ? 'timing.perfect' : 'timing.good'), p.x, p.y - r - 26, 24, col);
    R.circle(p.x, p.y, 22, null, 'rgba(255,255,255,0.5)', 3);
    ctx.globalAlpha = 1;
  },

  _drawHud(ctx) {
    MatchScoreHud.draw(ctx, this, true);
    this._drawPauseButton();
    this._drawBanner(ctx, this.state === 'ready' || this.state === 'runup');
    this._drawTimingLabel(ctx);
  },
});

// The top-of-screen match HUD, shared by both innings scenes.
const MatchScoreHud = {
  draw(ctx, scene, playerBatting) {
    const s = Display.safe, inn = scene.inn;
    Commentary.draw(ctx);                                      // M17: one caption line, bottom centre
    const h = MatchHud.scoreboard(ctx, s.left + 16, s.top + 12, 470, inn, CareerMatch.teamShort(inn.battingSide));
    MatchHud.thisOver(ctx, s.left + 34, s.top + 12 + h + 30, inn);
    const b = inn.bat(inn.striker), bp = Match.batter(inn);
    R.text(T('match.batterLine', { name: bp ? bp.short : b.no, r: b.runs, b: b.balls }), s.left + 34, s.top + 12 + h + 78, 24, '#ffffff', 'left');
    const bw = Match.bowlerOf(inn);
    if (bw) {
      const f = inn.bowlerFigs[bw.id] || { balls: 0, runs: 0, wkts: 0 };
      const fam = Bowling.family(bw.family);
      Sprites.ui(fam.icon, s.left + 52, s.top + 12 + h + 118, 40, 34);
      R.text(T('match.bowlerLine', { name: bw.short, w: f.wkts, r: f.runs, o: Math.floor(f.balls / 6) + '.' + (f.balls % 6) }),
        s.left + 80, s.top + 12 + h + 118, 22, '#b8f5c0', 'left');
    }
    if (inn.target) {
      const w = 270;
      const x = s.right - 116 - 40 - w;
      const th = MatchHud.target(ctx, x, s.top + 10, w, inn);
      MatchHud.paceChip(ctx, x + 20, s.top + 16 + th, w - 40, inn, playerBatting);
    }
    this.extras(ctx, scene, inn);
  },
  // M19 (plan 27): the objective (career / mission) while nothing is in the air, the boss bar in a
  // rival match, and your energy in a career match. Kept to the top edge, clear of the ball's flight.
  extras(ctx, scene, inn) {
    const s = Display.safe, cx = CONFIG.LOGICAL_W / 2, H = MATCH_HUD_DATA;
    const calm = !['inplay', 'delivery', 'outcome'].includes(scene.state);
    let goal = null;
    if (typeof CareerMatch !== 'undefined' && CareerMatch.on && CareerMatch.fixture && CareerMatch.fixture.objective) goal = CareerText.objective(CareerMatch.fixture.objective);
    else if (typeof MissionMatch !== 'undefined' && MissionMatch.on && MissionMatch.m && typeof MissionText !== 'undefined') goal = MissionText.goal(MissionMatch.m);
    let y = s.top + 22;
    if (goal && calm) {
      R.roundRect(cx - H.goalW / 2, y, H.goalW, 46, 22, 'rgba(10,22,40,0.78)', 'rgba(156,255,106,0.7)', 2);
      R.text(T('hud.goal', { g: goal }), cx, y + 23, 22, '#9cff6a', 'center', false, H.goalW - 30);
      y += 56;
    }
    // the boss bar: the rival's runs or wickets so far
    const rv = Match.teams && Match.teams.ai && Match.teams.ai.players.find((p) => p.isRival);
    if (rv && calm) {
      const no = Match.teams.ai.players.indexOf(rv) + 1;
      let line;
      if (inn.battingSide === 'ai') { const b = inn.bat(no); line = b.balls || b.out ? T('hud.bossBat', { r: b.runs, b: b.balls, out: b.out ? T('hud.out') : '' }) : T('hud.bossWaiting'); }
      else { const f = inn.bowlerFigs[rv.id]; line = f ? T('hud.bossBowl', { w: f.wkts, r: f.runs }) : T('hud.bossWaiting'); }
      R.roundRect(cx - H.bossW / 2, y, H.bossW, 46, 22, 'rgba(90,10,20,0.85)', '#ffd23f', 2);
      R.text(T('rival.' + rv.isRival) + ' · ' + line, cx, y + 23, 22, '#ffffff', 'center', false, H.bossW - 30);
    }
    // career energy, under the pause button
    if (typeof CareerMatch !== 'undefined' && CareerMatch.on && CareerMatch.career) {
      R.roundRect(s.right - 156, s.top + 140, 136, 46, 22, 'rgba(10,22,40,0.8)', 'rgba(255,255,255,0.4)', 2);
      R.text(T('hud.energy', { n: Math.round(CareerMatch.career.energy) }), s.right - 88, s.top + 163, 22, '#9be7ff', 'center', false);
    }
    if (scene._drawRivalFlare) scene._drawRivalFlare(ctx);     // M20
  },
};
