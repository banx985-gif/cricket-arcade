// Cricket Legends (M22 Job 4) - scenario matches in a career: one tense situation, played live.
// "Chase 14 off the last over", "Defend 10 with 2 wickets left". 1-2 are offered each stage on Career
// Home, with their own rewards; turning one down keeps it waiting. They run on the mission engine
// (MissionMatch.startDef, like the tutorial's first match) with YOUR career player in the middle,
// signature moves and techniques included. Numbers: CAREER_DATA.scenarios.

const Scenario = {
  cur: null,                 // { c, slot, id } while one is being played
  D() { return CAREER_DATA.scenarios; },
  def(id) { return this.D().list.find((s) => s.id === id) || null; },
  _st(c) { c.scen = c.scen || { stage: null, offers: [], played: 0, won: 0 }; return c.scen; },
  // A small hash, so a career's scenarios are always the same ones (without touching its own dice).
  _h(c, salt) { let h = (c.seed >>> 0) ^ 0x9e3779b9; for (const ch of c.stage + ':' + salt) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; },

  // Which scenarios suit this career's role.
  pool(c) {
    const role = c.player.role;
    return this.D().list.filter((s) => (s.side === 'bat' ? role !== 'bowler' : Career.bowls(c)));
  },
  // This stage's offers (worked out once per stage): [{ id, after, done }].
  plan(c) {
    const st = this._st(c), D = this.D();
    if (st.stage === c.stage) return st;
    st.stage = c.stage;
    st.offers = [];
    const pool = this.pool(c);
    if (!pool.length) return st;
    const n = D.perStage[0] + this._h(c, 'n') % (D.perStage[1] - D.perStage[0] + 1);
    let k = this._h(c, 'pick') % pool.length;
    for (let i = 0; i < n; i++) st.offers.push({ id: pool[(k + i * D.step) % pool.length].id, after: D.afterMatches[Math.min(i, D.afterMatches.length - 1)], done: false });
    return st;
  },
  // The scenario waiting on Career Home right now (its def), or null.
  pending(c) {
    if (!c || c.phase !== 'season' || !c.fixtures) return null;
    const S = Career.stage(c);
    if (S.comingSoon || S.n < this.D().fromStage) return null;
    const played = c.fixtures.filter((f) => f.played).length;
    const o = this.plan(c).offers.find((x) => !x.done && played >= x.after);
    return o ? this.def(o.id) : null;
  },
  reward(c, id, won) {
    const D = this.D(), R = won ? D.reward.win : D.reward.loss, k = 1 + D.reward.perStage * (Career.stage(c).n - 1);
    return { xp: Math.round(R.xp * k), coins: Math.round(R.coins * k), selection: R.selection };
  },
  // The mission-shaped match for this scenario, with your player in it.
  build(c, id) {
    const s = this.def(id), S = Career.stage(c), D = this.D();
    const rating = Math.round((S.opponentRating[0] + S.opponentRating[1]) / 2);
    const def = { id: 'scn_' + id, scenario: id, cat: 'scenario', diff: Difficulty.forCareer(c), stars: [], side: s.side, fmt: s.fmt || D.fmt,
      at: Object.assign({}, s.at), balls: s.balls, target: s.target, goal: Object.assign({}, s.goal),
      opp: { rating, bowl: rating, attack: s.attack ? s.attack.slice() : ['fast', 'swing'] } };
    if (s.wkts) def.wkts = s.wkts;
    const b = Challenge.build({ kind: 'career', c }), e = b.player;
    e.sig = CareerSig.equipped(c);
    e.sigLv = { [e.sig.bat]: CareerSig.level(c, e.sig.bat), [e.sig.bowl]: CareerSig.level(c, e.sig.bowl) };
    const hero = { e, pc: b.pc };
    if (s.side === 'bat') def.hero = hero; else def.bowlers = [hero, 'medium'];
    return def;
  },
  // Start it. Returns the scene to go to.
  start(c, slot, id) {
    this.cur = { c, slot, id };
    const scene = MissionMatch.startDef(this.build(c, id));
    Log.add('career', 'scenario ' + id);
    return scene;
  },
  // It's over (out: MissionMatch.finish's result). Pays the reward; returns what the result screen shows.
  finish(save, out) {
    const cur = this.cur;
    this.cur = null;
    if (!cur) return null;
    const c = cur.c, won = !!(out && out.cleared), st = this.plan(c), o = st.offers.find((x) => x.id === cur.id && !x.done);
    if (o) o.done = true;
    st.played++; if (won) st.won++;
    const R = this.reward(c, cur.id, won), lvl0 = c.player.level;
    const ups = Career.addXp(c, R.xp);
    c.selection = (c.selection || 0) + R.selection;
    save.currencies.coins = (save.currencies.coins || 0) + R.coins;
    if (typeof Sig !== 'undefined' && Sig.st) { CareerSig.addUses(c, Sig.st.uses); Sig.end(); }
    const L = typeof Achievements !== 'undefined' && Achievements.life ? Achievements.life(save) : null;
    if (L && won) L.scenarioWins = (L.scenarioWins || 0) + 1;
    return { id: cur.id, slot: cur.slot, career: c, won, xp: R.xp, coins: R.coins, selection: R.selection, level: ups ? c.player.level : 0, lvl0, score: out && out.score };
  },
  // "Not now": it stays on Career Home. "Skip it": gone for this stage.
  skip(c, id) { const o = this.plan(c).offers.find((x) => x.id === id && !x.done); if (o) o.done = true; },
};
