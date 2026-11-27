// Cricket Legends (M22) - the Special gauge and Signature Shots / Signature Balls.
// Numbers: data/signature.js. No randomness here (the moves only change what goes INTO the
// normal contact / delivery / fielding rules, so timing and the stat matchup still decide the ball).
//
//   Sig        match-time state: the two gauges, the armed move, the hooks the live scenes call.
//              Saved in the mid-match checkpoint. Carries between innings, never between matches.
//   CareerSig  which moves a career owns, has equipped, and how far each has levelled up.
//   SigUI      the SPECIAL button (its ring is the gauge).
//   SigFx      the portrait cut-in, the rival's warning, the trail and sparks.
//
// Who has a move (Sig.moveOf): the career player (their equipped pair), a rival (their own),
// any player carrying p.sig (My XI Legacy Players, the secret squads), or the whole team in a
// Quick Match with signature moves switched on (team.sig).

const Sig = {
  st: null,

  // ---- start / save / restore ----
  // mode: 'match' | 'sixsmash' | 'wicketrush'. o: { on, loadout {bat, bowl} (challenge modes) } or a saved state.
  begin(mode, o) {
    const s = o && o.g ? JSON.parse(JSON.stringify(o)) : null;
    this.st = s || { mode, on: !(o && o.on === false), g: { player: 0, ai: 0 }, armed: null, rivalUses: 0, rivalInit: false,
      uses: {}, fired: { player: 0, ai: 0 }, counters: 0, loadout: (o && o.loadout) || null };
    this.st.armed = null;
    this._sparkT = 0;
    SigFx.reset();
  },
  end() { this.st = null; SigFx.reset(); },
  snapshot() { return this.st ? JSON.parse(JSON.stringify(Object.assign({}, this.st, { armed: null }))) : null; },
  enabled() { return !!(this.st && this.st.on); },
  D() { return SIGNATURE_DATA; },
  move(id) { return SIGNATURE_DATA.moves[id] || null; },

  // Lifetime counters for the achievements (every mode).
  _life(k) {
    if (typeof Achievements === 'undefined' || typeof Save === 'undefined' || !Save.data) return;
    const L = Achievements.life(Save.data);
    L[k] = (L[k] || 0) + 1;
  },

  // ---- who has what ----
  _side(p) {
    if (typeof Match === 'undefined' || !Match.teams || !p) return 'player';
    return Match.teams.ai && Match.teams.ai.players.includes(p) ? 'ai' : 'player';
  },
  _team(side) { return typeof Match !== 'undefined' && Match.teams ? Match.teams[side] : null; },
  // The move this player would fire. kind: 'bat' | 'bowl'.
  moveOf(kind, p, side) {
    if (!this.enabled() || !p) return null;
    const ok = (id) => { const m = this.move(id); return m && m.kind === kind && (!m.modes || m.modes.includes(this.st.mode)) && this.fits(m, p) ? id : null; };
    if (this.st.mode !== 'match') return this.st.loadout ? ok(this.st.loadout[kind]) : null;
    if (p.sig && p.sig[kind]) return ok(p.sig[kind]);
    if (p.isRival) return ok(SIGNATURE_DATA.rivalMoves[p.isRival]);
    const sd = side || this._side(p);
    if (sd === 'player' && typeof CareerMatch !== 'undefined' && CareerMatch.on && CareerMatch.career && p.id === CareerMatch.pid) return ok(CareerSig.equipped(CareerMatch.career)[kind]);
    const tm = this._team(sd);
    if (tm && tm.sig && tm.sig[kind]) return ok(tm.sig[kind]);
    return null;
  },
  // A ball made for pace (or spin) needs that kind of bowler.
  fits(m, p) {
    if (!m || m.kind !== 'bowl' || !m.for || !p || !p.family || typeof Bowling === 'undefined') return true;
    return Bowling.family(p.family).kind === m.for;
  },
  // The pair used in Six Smash / Wicket Rush: the career or Legacy Player you picked brings theirs;
  // otherwise the first shot and the first ball that suits the bowler.
  challengeLoadout(chal) {
    const st = SIGNATURE_DATA.starter, pl = chal && chal.player, pc = chal && chal.pc;
    const spin = pl && pl.family && typeof Bowling !== 'undefined' && Bowling.family(pl.family).kind === 'spin';
    const out = { bat: st.bat, bowl: spin ? st.bowlSpin : st.bowl };
    const own = pc && pc.player && typeof CareerSig !== 'undefined' ? CareerSig.equipped(pc) : pl && pl.sig ? pl.sig : null;
    if (own) { if (own.bat) out.bat = own.bat; if (own.bowl && this.fits(this.move(own.bowl), pl)) out.bowl = own.bowl; }
    return out;
  },
  levelOf(p, id) {
    if (p && p.sigLv && p.sigLv[id]) return p.sigLv[id];
    if (typeof CareerMatch !== 'undefined' && CareerMatch.on && CareerMatch.career && p && p.id === CareerMatch.pid) return CareerSig.level(CareerMatch.career, id);
    return 'learned';
  },

  // ---- the gauge ----
  gauge(side) { return this.st ? this.st.g[side] : 0; },
  full(side) { return this.enabled() && this.st.g[side] >= SIGNATURE_DATA.gauge.max; },
  add(side, n, rateOf) {
    if (!this.enabled() || !(n > 0)) return 0;
    const G = SIGNATURE_DATA.gauge;
    let k = side === 'ai' ? G.aiRate : 1;
    if (rateOf) k *= G.levelRate[rateOf] || 1;
    const before = this.st.g[side];
    this.st.g[side] = Math.min(G.max, before + n * k);
    if (side === 'player' && before < G.max && this.st.g[side] >= G.max && this.st.shown) SigFx.gaugeFull();
    return this.st.g[side] - before;
  },
  // After every live ball (both innings scenes call this from the shared result code).
  //   scene: the live scene; key: the outcome key; res: Innings.apply's result (or { runs, wicket } in a
  //   challenge); wicket: how out; mine: the player was batting.
  afterBall(scene, key, res, wicket, mine) {
    if (!this.enabled()) return;
    const G = SIGNATURE_DATA.gauge, mode = this.st.mode;
    const batSide = mine ? 'player' : 'ai', fieldSide = mine ? 'ai' : 'player';
    const batP = scene.batterP, bowlP = scene.bowlerP || scene.bowler;
    const lvl = (kind, p, side) => { const id = this.moveOf(kind, p, side); return id ? this.levelOf(p, id) : null; };
    if (mode !== 'wicketrush') {
      const B = mode === 'sixsmash' ? G.sixsmash : G.bat;
      const sh = scene.shot, hit = scene.hit;
      let n = 0;
      if (hit && sh && hit.c && hit.c.kind === 'hit' && !wicket) n += sh.grade === 'perfect' ? B.perfect : sh.grade === 'good' ? B.good : 0;
      if (key === 'six') n += B.six; else if (key === 'four') n += B.four;
      if (mode !== 'sixsmash' || mine) this.add(batSide, n, lvl('bat', batP, batSide));
    }
    if (mode !== 'sixsmash') {
      const F = mode === 'wicketrush' ? G.wicketrush : G.field;
      const legal = !res || res.legal !== false;
      let n = 0;
      const realWkt = !!(res ? res.wicket : wicket);
      if (realWkt) n += F.wicket + (wicket === 'caught' ? F.catch : wicket === 'runout' ? F.runout : 0);
      else if (legal && key !== 'wide' && !(res && res.runs > 0)) n += F.dot;
      if (!mine && scene.release && scene.release.grade === 'perfect' && !scene.release.noBall) n += F.perfectRelease;
      if (mode !== 'wicketrush' || !mine) this.add(fieldSide, n, lvl('bowl', bowlP, fieldSide));
    }
    this._ballEnd(scene, key, res, wicket, mine);
  },

  // ---- firing ----
  armed(kind, side) { const a = this.st && this.st.armed; return a && (!kind || a.kind === kind) && (!side || a.side === side) ? a : null; },
  // Can this side fire now? Returns the move id or null.
  canFire(kind, p, side) {
    if (!this.enabled() || this.st.armed || !this.full(side)) return null;
    return this.moveOf(kind, p, side);
  },
  // The player taps SPECIAL (or the computer decides to). Returns the armed record or null.
  fire(scene, kind, p, side) {
    const id = this.canFire(kind, p, side);
    if (!id) return null;
    const m = this.move(id), lv = this.levelOf(p, id);
    this.st.g[side] = 0;
    this.st.fired[side]++;
    if (side === 'player') { this.st.uses[id] = (this.st.uses[id] || 0) + 1; this._life('sigFired'); }
    const a = this.st.armed = { id, kind, side, lv, k: SIGNATURE_DATA.levelEffect[lv] || 1, pid: p.id, rival: p.isRival || null, countered: false, f: null, ball: false };
    SigFx.cutIn(scene, a, p, m);
    Log.add('sig', side + ' fires ' + id + ' (' + lv + ')');
    return a;
  },
  // The computer's turn to think about it (called as the ball is set up). kind: what ITS player does.
  aiTry(scene, kind, p) {
    if (!this.enabled() || this.st.mode !== 'match' || !p) return null;
    const R = SIGNATURE_DATA.rival;
    if (!this.st.rivalInit) {
      this.st.rivalInit = true;
      const tm = this._team('ai');
      if (tm && tm.players.some((x) => x.isRival && SIGNATURE_DATA.rivalMoves[x.isRival])) this.st.g.ai = Math.max(this.st.g.ai, R.startGauge);
    }
    if (p.isRival && this.st.rivalUses >= R.maxUses) return null;
    const id = this.canFire(kind, p, 'ai');
    if (!id) return null;
    const m = this.move(id);
    if (kind === 'bowl' && m.for && typeof Bowling !== 'undefined' && Bowling.family(p.family).kind !== m.for) return null;
    if (typeof MissionMatch !== 'undefined' && MissionMatch.on) return null;
    const a = this.fire(scene, kind, p, 'ai');
    if (a && p.isRival) this.st.rivalUses++;
    return a;
  },

  // How much of the move this ball gets: timing (grade) x level, less if it was read (countered).
  _f(a, grade) {
    const g = SIGNATURE_DATA.grade[grade];
    let f = (g === undefined ? SIGNATURE_DATA.grade.good : g) * a.k;
    if (a.countered) f *= SIGNATURE_DATA.rival.counter.cancel;
    return f;
  },
  _mul(v, f) { return v === undefined ? 1 : 1 + (v - 1) * Math.min(1.2, f); },

  // ================================================================ batting moves
  // The perfect window for this ball (x). Also the squeeze when a signature BALL is coming at you.
  batWindow(scene, side) {
    const a = this.armed();
    if (!a) return { perfect: 1, all: 1 };
    const m = this.move(a.id);
    if (a.kind === 'bat' && a.side === side) return { perfect: m.window || 1, all: m.window ? 1 + (m.window - 1) * 0.5 : 1 };
    if (a.kind === 'bowl' && a.side !== side) return { perfect: 1, all: m.window || 1 };
    return { perfect: 1, all: 1 };
  },
  // Contact modifiers (power, edges, jitter) for the armed shot; and a signature ball's heavier hit.
  contactMods(m0, sh, scene) {
    const a = this.armed();
    if (!a || !sh || sh.id === 'leave') return m0;
    const m = this.move(a.id), out = Object.assign({}, m0);
    if (a.kind === 'bat') {
      const f = a.f = this._f(a, sh.grade);
      if (sh.id === 'defend' && !m.single) return m0;
      out.power = (out.power || 1) * this._mul(m.power, f);
      // the shape of the hit: all the way when perfect, part-way when good, not at all when mistimed
      const bl = Math.max(0, Math.min(1, (f - 0.3) / 0.6));
      if (m.loft && bl > 0) out.sigLoft = { r: m.loft, k: bl };
      if (m.carry && out.six) out.six = Object.assign({}, out.six, { sig: { speed: this._mul(m.carry.speed, f), cap: this._mul(m.carry.cap, f), flat: bl } });
      else if (m.carry && bl > 0) out.power *= this._mul(m.carry.plain, f);      // (Six Smash has no six rules of its own to lean on)
      if (m.jitter !== undefined) out.jitter = (out.jitter || 1) * this._mul(m.jitter, f);
      if (m.edge !== undefined) out.edge = (out.edge || 1) * this._mul(m.edge, f);
    } else if (a.f !== null) {
      if (m.hitPower !== undefined) out.power = (out.power || 1) * this._mul(m.hitPower, a.f);
      if (m.edgeUp !== undefined) out.edge = (out.edge || 1) * this._mul(m.edgeUp, a.f);       // more edges off a signature ball
    }
    return out;
  },
  // After the bat meets the ball: bring the hit inside the move's loft and direction (well-timed
  // shots only), the safe single, and the cap on a ball that can't be hit for more than 1.
  afterContact(c, sh, scene) {
    const a = this.armed();
    if (!a || !c) return;
    const m = this.move(a.id), clamp = (v, r) => Math.max(r[0], Math.min(r[1], v));
    if (a.kind === 'bat') {
      a.ball = true;
      if (c.kind === 'edge' || a.f === null || a.f < 0.5) return;
      if (sh.id === 'defend' && !m.single) return;
      let dir = c.dirDeg, loft = c.loftDeg, speed = c.speed;
      // how far the hit is brought into the move's shape: all the way when perfect, part-way when good
      const bl = Math.max(0, Math.min(1, (a.f - 0.3) / 0.6)), mix = (v, r) => v + (clamp(v, r) - v) * bl;
      if (m.dir) dir = mix(dir, m.dir);                    // (worked out in the batter's own frame, so a left-hander mirrors by itself)
      if (m.single) { speed = SIGNATURE_DATA.singleSpeed; if (typeof Fielding !== 'undefined') dir = Fielding.gapAssist(clamp(dir, [-60, 60])); }
      Object.assign(c, Contact._pack('hit', dir, loft, speed));
      Effects.slowMo(SIGNATURE_DATA.cutIn.slowMo.time, SIGNATURE_DATA.cutIn.slowMo.scale);
    } else if (m.maxRuns !== undefined && a.f !== null && a.f >= 0.5 && c.kind !== 'edge') {
      Object.assign(c, Contact._pack(c.kind, c.dirDeg, Math.min(c.loftDeg, 3), Math.min(c.speed, SIGNATURE_DATA.wallSpeed)));
    }
  },
  // Fielders reach less of a signature shot (Thunder Drive, Ghost Glide...). Returns a function that
  // puts things back; call it straight after Fielding.resolve.
  fieldScope(scene) {
    const a = this.armed('bat'), m = a && this.move(a.id);
    if (!a || !m || m.field === undefined || a.f === null || a.f < 0.5 || typeof Fielding === 'undefined') return () => {};
    const F = BATTING_DATA.field, k = this._mul(m.field, a.f), mods0 = Fielding.mods, reach0 = F.reach;
    Fielding.mods = Object.assign({ catchBonus: 0, stopBonus: 0, speedMult: 1 }, mods0 || {});
    Fielding.mods.speedMult *= k;
    F.reach = reach0 * k;
    return () => { Fielding.mods = mods0; F.reach = reach0; };
  },
  // A timed signature defence can't be bowled or LBW.
  noBeat(grade) {
    const a = this.armed('bat'), m = a && this.move(a.id);
    return !!(m && m.noBeat && grade !== 'miss' && this._f(a, grade) >= 0.5);
  },
  single() { const a = this.armed('bat'), m = a && this.move(a.id); return !!(m && m.single && a.f !== null && a.f >= 0.5); },
  maxRuns() { const a = this.armed('bowl'), m = a && this.move(a.id); return m && m.maxRuns !== undefined && a.f !== null && a.f >= 0.5 ? m.maxRuns : null; },

  // ================================================================ bowling moves
  // Called with the release grade as the ball is let go. Sets how much of the move it gets.
  onRelease(grade) { const a = this.armed('bowl'); if (a) { a.f = this._f(a, grade); a.ball = true; } return a; },
  // Where it pitches (a copy of the target, moved for 'length' / 'line' moves).
  target(t) {
    const a = this.armed('bowl'), m = a && this.move(a.id);
    if (!m || a.f === null || a.f < 0.5) return t;
    const out = { x: t.x, z: t.z }, L = SIGNATURE_DATA.rival.lengths;
    if (m.length && L[m.length] !== undefined) out.z = L[m.length];
    if (m.line === 'stumps') out.x = 0;
    return out;
  },
  // Into Bowling.release's boost (with whatever the techniques already asked for).
  boost(b0) {
    const a = this.armed('bowl'), m = a && this.move(a.id);
    if (!m || a.f === null) return b0 || null;
    const b = Object.assign({}, b0 || {}), f = a.f;
    for (const k of ['speed', 'move', 'turn', 'threat']) if (m[k] !== undefined) b[k] = (b[k] || 1) * this._mul(m[k], f);
    if (m.scatter !== undefined) b.scatter = (b.scatter || 1) * this._mul(m.scatter, f);
    return b;
  },
  // The finished delivery: the timing pull and the vanishing act.
  dress(del) {
    const a = this.armed('bowl'), m = a && this.move(a.id);
    if (!m || !del || a.f === null) return del;
    if (m.bias) del.timingBias = (del.timingBias || 0) + m.bias * Math.min(1, a.f);
    if (m.hide && a.f >= 0.5) del.sigHide = m.hide.slice();
    del.sig = a.id;
    return del;
  },
  // The computer batter facing your signature ball: its timing spread (x).
  aiSigma() { const a = this.armed('bowl', 'player'), m = a && this.move(a.id); return m && a.f !== null ? this._mul(m.sigma, a.f) : 1; },

  // ================================================================ the counter (Job 3)
  // The computer has fired at you. You read it with a perfect-timed shot (its ball) or a perfect
  // release (its shot). grade: your timing. Returns true the first time it is read.
  read(scene, grade) {
    const a = this.armed(null, 'ai');
    if (!a || a.countered || grade !== 'perfect') return false;
    a.countered = true;
    this.st.counters++;
    const C = SIGNATURE_DATA.rival.counter;
    this.add('player', C.gauge);
    this._life('sigCounters');
    SigFx.counter(a);
    Log.add('sig', 'countered ' + a.id);
    return true;
  },

  // ---- end of the ball ----
  _ballEnd(scene, key, res, wicket, mine) {
    const a = this.st.armed;
    if (!a) return;
    this.st.last = { id: a.id, side: a.side, kind: a.kind, key, countered: a.countered, rival: a.rival, wicket: !!(res ? res.wicket : wicket) };
    if (a.side === 'player' && a.kind === 'bat' && key === 'six') this._life('sigSixes');
    if (a.side === 'player' && a.kind === 'bowl' && (res ? res.wicket : wicket)) this._life('sigWickets');
    this.st.armed = null;
  },
  // The commentary line for how the signature move turned out (the scenes call this once the ball's own
  // lines are queued). Uses st.last, set by afterBall.
  commentResult(scene) {
    const l = this.st && this.st.last;
    if (!l || l.said || typeof Commentary === 'undefined' || !Commentary.lead) return;
    l.said = true;
    const p = l.kind === 'bat' ? scene.batterP : (scene.bowlerP || scene.bowler);
    const vars = { who: l.rival ? T('rival.' + l.rival) : (p && (p.short || p.name)) || '', move: T('sig.' + l.id) };
    const good = l.kind === 'bat' ? (l.key === 'six' ? 'sigSix' : l.key === 'four' ? 'sigFour' : null) : (l.wicket ? 'sigWicket' : null);
    const bad = l.kind === 'bat' ? ['caught', 'bowled', 'lbw', 'miss', 'dot', 'stumped', 'hitwicket'].includes(l.key) : ['six', 'four'].includes(l.key);
    if (good) Commentary.lead(good, vars); else if (bad && !l.countered) Commentary.lead('sigWasted', vars);
  },
  // The colour ('r,g,b') of the trail while a signature move is in the air; null otherwise.
  trail(scene, del) {
    const a = this.st && this.st.armed;
    if (!a || !a.ball) return null;
    if (del ? a.kind !== 'bowl' : a.kind !== 'bat') return null;
    if (!del && (a.f === null || a.f < 0.5)) return null;
    return this.move(a.id).trail;
  },
  // Is the ball out of sight right now (Shadow Ball)? t: seconds into the delivery.
  hidden(scene) {
    const d = scene.del;
    if (!d || !d.sigHide || scene.state !== 'delivery' || scene.hit) return false;
    const k = scene.dT / Math.max(0.01, d.sim.contactIdx * CONFIG.PHYSICS_STEP);
    return k >= d.sigHide[0] && k <= d.sigHide[1];
  },
};

// ---------------------------------------------------------------- a career's moves
const CareerSig = {
  ensure(c) {
    const S = SIGNATURE_DATA.starter;
    if (!c.sig) c.sig = { owned: {}, bat: null, bowl: null, uses: {} };
    const g = c.sig;
    g.owned = g.owned || {}; g.uses = g.uses || {};
    // the first ball suits the bowler: a spinner starts with the spin one
    const spin = c.player && c.player.family && typeof Bowling !== 'undefined' && Bowling.family(c.player.family).kind === 'spin';
    const firstBowl = spin ? S.bowlSpin : S.bowl;
    if (!g.owned[S.bat]) g.owned[S.bat] = 'start';
    if (!g.owned[firstBowl]) g.owned[firstBowl] = 'start';
    if (!g.bat || !g.owned[g.bat]) g.bat = S.bat;
    if (!g.bowl || !g.owned[g.bowl]) g.bowl = firstBowl;
    return g;
  },
  equipped(c) { const g = this.ensure(c); return { bat: g.bat, bowl: g.bowl }; },
  owns(c, id) { return !!this.ensure(c).owned[id]; },
  owned(c, kind) { const g = this.ensure(c); return Object.keys(SIGNATURE_DATA.moves).filter((id) => g.owned[id] && (!kind || SIGNATURE_DATA.moves[id].kind === kind)); },
  equip(c, id) {
    const m = SIGNATURE_DATA.moves[id];
    if (!m || !this.owns(c, id) || !this.suits(c, id)) return false;
    this.ensure(c)[m.kind] = id;
    return true;
  },
  // Can this career's bowler bowl it (pace-only / spin-only balls)?
  suits(c, id) { const m = SIGNATURE_DATA.moves[id]; return !!m && Sig.fits(m, { family: c.player && c.player.family }); },
  uses(c, id) { return this.ensure(c).uses[id] || 0; },
  level(c, id) {
    const u = this.uses(c, id), M = SKILL_TREE_DATA.mastery;
    return u >= M.mastered ? 'mastered' : u >= M.skilled ? 'skilled' : 'learned';
  },
  addUses(c, uses) { const g = this.ensure(c); for (const [id, n] of Object.entries(uses || {})) if (SIGNATURE_DATA.moves[id]) g.uses[id] = (g.uses[id] || 0) + n; },
  // Where a move comes from: { src: 'start' | 'tree' | 'rival' | 'set' | 'secret', from: id }.
  source(id) {
    const U = SIGNATURE_DATA.unlocks, S = SIGNATURE_DATA.starter, m = SIGNATURE_DATA.moves[id];
    if (S.bat === id || S.bowl === id) return { src: 'start', from: null };
    for (const [t, mv] of Object.entries(U.tree)) if (mv === id) return { src: 'tree', from: t };
    for (const [s, mv] of Object.entries(U.sets)) if (mv === id) return { src: 'set', from: s };
    if (m && m.secret) return { src: 'secret', from: m.secret };
    for (const [r, mv] of Object.entries(SIGNATURE_DATA.rivalMoves)) if (mv === id) return { src: 'rival', from: r };
    return { src: 'secret', from: null };
  },
  // Learn everything this career has now earned. Returns the newly learned ids. Also notes them on
  // the account (save.sigMoves) for the Collection Book.
  sync(c, save) {
    const g = this.ensure(c), U = SIGNATURE_DATA.unlocks, fresh = [];
    const learn = (id, why) => { if (SIGNATURE_DATA.moves[id] && !g.owned[id]) { g.owned[id] = why; fresh.push(id); } };
    const techs = typeof SkillTree !== 'undefined' ? SkillTree.unlockedTechs(c) : [];
    for (const [t, id] of Object.entries(U.tree)) if (techs.includes(t)) learn(id, 'tree');
    const rv = (c.hooks && c.hooks.rivals) || {};
    for (const [r, id] of Object.entries(SIGNATURE_DATA.rivalMoves)) if (rv[r] && rv[r].beaten) learn(id, 'rival');
    if (typeof Gear !== 'undefined') {
      const counts = Gear.setCounts(Gear.equipped(c));
      for (const [s, id] of Object.entries(U.sets)) if ((counts[s] || 0) >= Gear.setSize(s)) learn(id, 'set');
    }
    if (fresh.length) g.fresh = (g.fresh || []).concat(fresh);        // waiting to be announced (the loadout button says NEW)
    if (save) {
      if (typeof Secrets !== 'undefined') Secrets.sync(save);
      const n0 = fresh.length;
      for (const id of Object.keys((save.sigSecrets) || {})) learn(id, 'secret');
      if (fresh.length > n0) g.fresh = (g.fresh || []).concat(fresh.slice(n0));
      // the account remembers every move learned and the best level it has reached (1 learned, 2 skilled, 3 mastered)
      save.sigMoves = save.sigMoves || {};
      const rank = { learned: 1, skilled: 2, mastered: 3 };
      for (const id of Object.keys(g.owned)) save.sigMoves[id] = Math.max(save.sigMoves[id] || 0, rank[this.level(c, id)] || 1);
    }
    return fresh;
  },
  discovered(save, id) { return !!(save && save.sigMoves && save.sigMoves[id]); },
  bestLevel(save, id) { return ['', 'learned', 'skilled', 'mastered'][(save && save.sigMoves && save.sigMoves[id]) || 0] || null; },
  // For the achievements (AccountFacts).
  facts(save) {
    const m = (save && save.sigMoves) || {}, ids = Object.keys(m).filter((id) => SIGNATURE_DATA.moves[id]);
    return { sigKnown: ids.filter((id) => !SIGNATURE_DATA.moves[id].secret).length, sigMastered: ids.filter((id) => m[id] >= 3).length,
      secretSquads: typeof Secrets !== 'undefined' ? SECRET_DATA.squads.filter((s) => save.achievements && save.achievements[s.ach]).length : 0 };
  },
  // Kept with a retired player (My XI): their pair and levels.
  snapshot(c) {
    const g = this.ensure(c), lv = {};
    for (const id of [g.bat, g.bowl]) lv[id] = this.level(c, id);
    return { bat: g.bat, bowl: g.bowl, lv };
  },
};

// ---------------------------------------------------------------- the SPECIAL button
// Its ring is the gauge. It glows when full; a tap before the ball fires the move.
const SigUI = {
  btn: null,           // { x, y, r, kind, p }
  open: () => false,

  // kind: what YOUR player is doing ('bat' | 'bowl'); p: that player.
  layout(kind, p, open) {
    this.btn = null;
    this.open = open || (() => false);
    if (!Sig.enabled() || !p || !Sig.moveOf(kind, p, 'player')) return;
    const s = Display.safe, H = SIGNATURE_DATA.hud, k = typeof ControlPrefs !== 'undefined' ? ControlPrefs.k() : 1;
    this.btn = { x: ControlPrefs.fromLeft(s, H.fromEdge * k), y: s.bottom - H.up * k, r: H.r * k, kind, p };
    Sig.st.shown = true;                         // (your side has a move in this match: the gauge is worth announcing)
  },
  clear() { this.btn = null; },
  hit(x, y) { const b = this.btn; return !!b && Math.hypot(x - b.x, y - b.y) <= Math.max(b.r * 1.15, CONFIG.MIN_TOUCH / 2); },
  // Returns true if the touch was on the button (whether or not it fired).
  down(x, y, scene, fired) {
    const b = this.btn;
    if (!this.hit(x, y) || !this.open()) return false;
    if (Sig.armed()) return true;
    if (!Sig.full('player')) { Sound.play('ui_error'); return true; }
    const a = Sig.fire(scene, b.kind, b.p, 'player');
    if (a && fired) fired(a);
    return true;
  },
  key(scene, fired) {
    const b = this.btn;
    if (!b || !this.open() || Sig.armed() || !Sig.full('player')) return false;
    const a = Sig.fire(scene, b.kind, b.p, 'player');
    if (a && fired) fired(a);
    return !!a;
  },
  draw(ctx) {
    const b = this.btn;
    if (!b || !Sig.enabled()) return;
    const a = Sig.armed(b.kind, 'player');
    const open = this.open();
    if (!a && !open && !(Sig.gauge('player') > 0)) return;
    const id = a ? a.id : Sig.moveOf(b.kind, b.p, 'player');
    if (!id) return;
    const m = Sig.move(id), G = SIGNATURE_DATA.gauge, k = a ? 1 : Math.min(1, Sig.gauge('player') / G.max), full = k >= 1;
    const calm = typeof GameSettings !== 'undefined' && GameSettings.get('reduceFlash');
    const pulse = full && open && !a && !calm ? 1 + Math.sin(performance.now() / 160) * 0.06 : 1;
    const r = b.r * pulse;
    ctx.save();
    ctx.globalAlpha = open || a ? 1 : 0.55;
    R.circle(b.x + 4, b.y + 6, r, 'rgba(0,0,0,0.4)');
    R.circle(b.x, b.y, r, full ? '#2a1640' : '#101a2c', 'rgba(255,255,255,0.25)', 6);
    // the gauge: an arc round the button
    ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.strokeStyle = full ? m.colour : '#9be7ff';
    ctx.beginPath(); ctx.arc(b.x, b.y, r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, k)); ctx.stroke();
    if (full && !calm && !a) { ctx.globalAlpha *= 0.35 + 0.25 * Math.sin(performance.now() / 160); R.circle(b.x, b.y, r + 12, null, m.colour, 8); ctx.globalAlpha = open ? 1 : 0.55; }
    SigFx.icon(ctx, m, b.x, b.y - 8, r * 0.62, full || !!a);
    R.text(T(a ? 'sig.armed' : full ? 'sig.special' : 'sig.percent', { n: Math.floor(k * 100) }), b.x, b.y + r * 0.52, 20, full || a ? '#ffffff' : '#9be7ff', 'center', true, r * 1.7);
    if (full || a) R.text(T('sig.' + id), b.x, b.y - r - 22, 20, m.colour, 'center', true, 300);      // (above the button: the aim pad's label is below)
    ctx.restore();
  },
};

// ---------------------------------------------------------------- cut-in, warning, trail, sparks
const SigFx = {
  cut: null,           // { t, time, a, name, move, m, look, warn }
  note: null,          // { text, colour, t } small pop (COUNTER!, SPECIAL READY)
  reset() { this.cut = null; this.note = null; },
  calm() { return typeof GameSettings !== 'undefined' && !!GameSettings.get('reduceFlash'); },

  // The portrait cut-in (yours) or the warning (theirs). The game holds while it is up.
  cutIn(scene, a, p, m) {
    const C = SIGNATURE_DATA.cutIn, calm = this.calm(), warn = a.side === 'ai';
    this.cut = { t: 0, time: warn ? Math.max(C.calmTime, SIGNATURE_DATA.rival.warnTime) : calm ? C.calmTime : C.time, a, m, p, warn, calm,
      who: a.rival ? T('rival.' + a.rival) : (p.short || p.name || ''), move: T('sig.' + a.id), scene };
    Sound.play(m.sound || 'sig_fire');
    Sound.play('combo');
    if (!calm) { Effects.flash(0.35, m.colour); Effects.shake(7, 0.3); }
    if (typeof Stadium !== 'undefined') Stadium.cheer(warn ? 0.5 : 1);
    if (!warn) Sound.play('crowdRoar', { gain: 0.6 });
    if (warn && typeof Tips !== 'undefined') Tips.show('rivalMove');
    if (!warn && typeof TutorialCoach !== 'undefined') TutorialCoach.event('special');       // (the tutorial's last batting step)
    Platform.haptic(warn ? 'light' : 'strong');
    if (typeof Commentary !== 'undefined' && Commentary.say) { if (warn) Commentary.say('sigRival', { who: this.cut.who, move: this.cut.move }); else Commentary.sayMove(a.id, { who: this.cut.who, move: this.cut.move }); }
  },
  counter(a) {
    this.note = { text: T('sig.counter'), colour: '#9cff6a', t: 0 };
    if (typeof Commentary !== 'undefined' && Commentary.say) Commentary.say('sigCounter', { who: a.rival ? T('rival.' + a.rival) : '', move: T('sig.' + a.id) });
    Sound.play('fanfare');
    if (!this.calm()) Effects.flash(0.3, '#9cff6a');
    Platform.haptic('strong');
  },
  gaugeFull() {
    this.note = { text: T('sig.ready'), colour: '#ffd23f', t: 0 };
    Sound.play('ui_unlock');
    if (typeof Tips !== 'undefined' && !(typeof MissionMatch !== 'undefined' && MissionMatch.on && MissionMatch.m && MissionMatch.m.tutorial)) Tips.show('sigGauge');
  },
  // Real time. Returns true while the game should hold (the cut-in is up).
  update(realDt) {
    if (this.note) { this.note.t += realDt; if (this.note.t > 1.6) this.note = null; }
    const c = this.cut;
    if (!c) return false;
    c.t += realDt;
    if (c.t >= c.time) { this.cut = null; return false; }
    return true;
  },
  blocking() { return !!this.cut; },
  skip() { if (this.cut && this.cut.t > 0.35) this.cut.t = Math.max(this.cut.t, this.cut.time - SIGNATURE_DATA.cutIn.slideOut); },

  // Trail sparks while the signature ball is in the air (none with reduce flashing).
  sparkle(scene, pos, dt) {
    if (this.calm() || !pos) return;
    const a = Sig.armed();
    if (!a || !a.ball) return;
    const tint = Sig.trail(scene, scene.state === 'delivery' && !scene.hit);
    if (!tint) return;
    Sig._sparkT = (Sig._sparkT || 0) + dt;
    const every = SIGNATURE_DATA.cutIn.sparksEvery / Math.max(0.3, typeof GameSettings !== 'undefined' && GameSettings.factor ? GameSettings.factor('vfx') : 1);
    if (Sig._sparkT < every) return;
    Sig._sparkT = 0;
    const sp = View3D.project(pos.x, pos.y, pos.z);
    if (sp) Effects.sparks(sp.x, sp.y, 2, Sig.move(a.id).colour, 260);
  },

  // A small code-drawn emblem for each move's effect family (never art).
  icon(ctx, m, x, y, r, lit) {
    const col = lit ? m.colour : '#6f8196';
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, r * 0.16); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const P = (pts, close) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * r, p[1] * r) : ctx.moveTo(p[0] * r, p[1] * r))); if (close) { ctx.closePath(); ctx.fill(); } else ctx.stroke(); };
    switch (m.fx) {
      case 'lightning': P([[0.2, -1], [-0.45, 0.1], [0.05, 0.1], [-0.2, 1], [0.5, -0.2], [0, -0.2]], true); break;
      case 'fire': case 'rocket': case 'laser':
        P([[0, -1], [0.6, 0], [0.35, 0.8], [0, 1], [-0.35, 0.8], [-0.6, 0]], true);
        ctx.fillStyle = '#fff6df'; P([[0, -0.2], [0.25, 0.4], [0, 0.75], [-0.25, 0.4]], true); break;
      case 'crown': P([[-0.8, 0.6], [-0.8, -0.5], [-0.4, 0], [0, -0.8], [0.4, 0], [0.8, -0.5], [0.8, 0.6]], true); break;
      case 'ice': P([[0, -1], [0, 1]]); P([[-0.87, -0.5], [0.87, 0.5]]); P([[-0.87, 0.5], [0.87, -0.5]]); break;
      case 'tower': P([[0, -1], [0.55, -0.2], [0.25, -0.2], [0.25, 1], [-0.25, 1], [-0.25, -0.2], [-0.55, -0.2]], true); break;
      case 'ghost': case 'mirage':
        ctx.beginPath(); ctx.arc(0, -0.15 * r, 0.7 * r, Math.PI, 0); ctx.lineTo(0.7 * r, 0.9 * r); ctx.lineTo(0.35 * r, 0.6 * r); ctx.lineTo(0, 0.9 * r); ctx.lineTo(-0.35 * r, 0.6 * r); ctx.lineTo(-0.7 * r, 0.9 * r); ctx.closePath(); ctx.fill(); break;
      case 'cyclone': case 'serpent':
        ctx.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 3.2, q = (0.15 + 0.85 * i / 40) * r; if (i) ctx.lineTo(Math.cos(t) * q, Math.sin(t) * q); else ctx.moveTo(Math.cos(t) * q, Math.sin(t) * q); } ctx.stroke(); break;
      case 'iron': P([[-0.8, -0.8], [0.8, -0.8], [0.8, 0.1], [0, 1], [-0.8, 0.1]], true); break;
      case 'light': ctx.beginPath(); ctx.arc(0, 0, 0.5 * r, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; P([[Math.cos(t) * 0.7, Math.sin(t) * 0.7], [Math.cos(t), Math.sin(t)]]); } break;
      default: ctx.beginPath(); for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 0.45 : 1) * r; if (i) ctx.lineTo(Math.cos(t) * q, Math.sin(t) * q); else ctx.moveTo(Math.cos(t) * q, Math.sin(t) * q); } ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  },

  // Drawn over the match by the live scenes (after their HUD).
  draw(ctx) {
    const n = this.note;
    if (n) {
      const a = Math.min(1, n.t / 0.12) * Math.min(1, (1.6 - n.t) / 0.3);
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      R.text(n.text, CONFIG.LOGICAL_W / 2, 430, 72, n.colour, 'center', true, 1500);
      ctx.restore();
    }
    const c = this.cut;
    if (!c) return;
    const C = SIGNATURE_DATA.cutIn, v = Display.viewRect(), cx = CONFIG.LOGICAL_W / 2;
    const kin = Math.min(1, c.t / C.slideIn), kout = Math.min(1, (c.time - c.t) / C.slideOut), k = Math.max(0, Math.min(kin, kout));
    const ease = 1 - (1 - k) * (1 - k);
    const m = c.m, bandH = 430, y0 = CONFIG.LOGICAL_H / 2 - bandH / 2;
    ctx.save();
    ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#000'; ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.globalAlpha = k;
    // the band: slides in from the firing side (yours from the left, theirs from the right)
    const dir = c.warn ? 1 : -1, off = (1 - ease) * v.w * 0.5 * dir;
    ctx.save();
    ctx.translate(off, 0);
    ctx.beginPath(); ctx.moveTo(v.x - 40, y0 + 40); ctx.lineTo(v.x + v.w + 40, y0 - 40); ctx.lineTo(v.x + v.w + 40, y0 + bandH - 40); ctx.lineTo(v.x - 40, y0 + bandH + 40); ctx.closePath();
    ctx.fillStyle = c.warn ? '#3a0a14' : '#0d1a33'; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = m.colour; ctx.stroke();
    if (!c.calm) {       // speed lines
      ctx.save(); ctx.clip(); ctx.globalAlpha = 0.22 * k; ctx.strokeStyle = m.colour; ctx.lineWidth = 6;
      for (let i = 0; i < 14; i++) { const yy = y0 + ((i * 53 + c.t * 900) % bandH); ctx.beginPath(); ctx.moveTo(v.x, yy + 30); ctx.lineTo(v.x + v.w, yy - 30); ctx.stroke(); }
      ctx.restore();
    }
    // the portrait card
    const px = c.warn ? cx + 520 : cx - 520, ph = bandH + 90;
    const drawn = typeof PortraitCard !== 'undefined' && PortraitCard.draw(ctx, { p: c.p, side: c.a.side, kind: c.a.kind, rival: c.a.rival, flip: c.warn }, px, y0 + bandH + 30, ph);
    if (!drawn) this._fallbackPortrait(ctx, c, px, y0 + bandH + 30, ph);
    // the words
    const tx = c.warn ? cx - 260 : cx + 260;
    R.text(c.warn ? T('sig.warn', { who: c.who.toUpperCase() }) : c.who.toUpperCase(), tx, y0 + 120, 46, '#ffffff', 'center', true, 980);
    const pop = c.calm ? 1 : 1 + Math.max(0, 0.25 - c.t) * 1.6;
    ctx.save(); ctx.translate(tx, y0 + 230); ctx.scale(pop, pop);
    R.text(c.move.toUpperCase() + '!', 0, 0, 104, m.colour, 'center', true, 1000);
    ctx.restore();
    this.icon(ctx, m, tx, y0 + 345, 44, true);
    ctx.restore();
    ctx.restore();
  },
  // Until the rendered portrait is in: the team-colour head and shoulders, drawn in code.
  _fallbackPortrait(ctx, c, x, bottom, h) {
    const kits = typeof KitLook !== 'undefined' && KitLook.kits ? KitLook.kits() : null;
    const kit = kits && kits[c.a.side] ? kits[c.a.side] : { main: c.warn ? '#b0122a' : '#1f6fd6', trim: '#ffd23f' };
    const w = h * 0.7;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x - w / 2, bottom); ctx.quadraticCurveTo(x - w / 2, bottom - h * 0.42, x - w * 0.16, bottom - h * 0.46);
    ctx.lineTo(x + w * 0.16, bottom - h * 0.46); ctx.quadraticCurveTo(x + w / 2, bottom - h * 0.42, x + w / 2, bottom); ctx.closePath();
    ctx.fillStyle = kit.main; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = CONFIG.COLOR.ink; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - w * 0.16, bottom - h * 0.46); ctx.lineTo(x, bottom - h * 0.34); ctx.lineTo(x + w * 0.16, bottom - h * 0.46); ctx.lineWidth = 14; ctx.strokeStyle = kit.trim; ctx.stroke();
    R.circle(x, bottom - h * 0.66, h * 0.19, '#e8b98f', CONFIG.COLOR.ink, 8);
    ctx.restore();
  },
};
