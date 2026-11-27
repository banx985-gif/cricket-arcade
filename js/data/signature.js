// Cricket Legends (M22) - the Special gauge and the Signature Shots / Signature Balls.
// Rules: game/signature.js. Text: sig.* in the strings table. Every number that tunes them is here.
//
// A gauge fills from good play. When it is full, tap SPECIAL before the ball to fire the signature
// move the batter / bowler has equipped: a portrait cut-in, a slow-motion beat, the move's own trail,
// sparks and sound, and a commentary line. It raises the odds a lot, but timing and the stat matchup
// still decide the ball: how much of the move you get depends on your timing (grade, below).

const SIGNATURE_DATA = {
  // ---- Job 1: the gauge ----
  gauge: {
    max: 100,
    // while your side bats (per ball; the best contact gain plus the result gain)
    bat: { perfect: 14, good: 4, four: 10, six: 16 },
    // while your side bowls and fields
    field: { dot: 8, wicket: 30, catch: 12, runout: 18, perfectRelease: 5 },
    aiRate: 0.5,                 // the computer's gauge fills at this share of yours
    // a levelled-up move fills the gauge faster (the batter's / bowler's own move)
    levelRate: { learned: 1, skilled: 1.1, mastered: 1.2 },
    // the challenge modes have their own, quicker rules (short games)
    sixsmash:   { perfect: 22, good: 7, four: 8, six: 14 },
    wicketrush: { dot: 12, wicket: 38, catch: 0, runout: 0, perfectRelease: 8 },
  },
  // How much of a move's effect each timing gets (your shot timing / your release).
  grade: { perfect: 1, good: 0.7, early: 0.3, late: 0.3, loose: 0.3, miss: 0, ai: 0.7 },
  // Levelling up with use (the technique mastery rules: SKILL_TREE_DATA.mastery counts the uses).
  levelEffect: { learned: 1, skilled: 1.08, mastered: 1.16 },

  // ---- firing it: the cut-in ----
  cutIn: {
    time: 1.35,                  // seconds the game holds while the portrait is up
    calmTime: 1.0,               // ... with "reduce flashing" on (no flash, no shake, a plain card)
    slideIn: 0.18, slideOut: 0.2,
    slowMo: { scale: 0.45, time: 0.5 },      // the slow-motion beat as the ball is played
    sparksEvery: 0.035,          // seconds between trail sparks (x the effects setting; none with reduce flashing)
    trailLen: 26, trailWidth: 18, trailAlpha: 0.95,
  },

  singleSpeed: 12,               // Last Light: the ball is dropped into a gap at this speed (m/s) for a safe single
  wallSpeed: 9,                  // Iron Wall: the hardest the ball can come off the bat (m/s)

  // ---- Job 2: the moves ----
  // Batting: power (x speed), carry { speed (x how far a loft carries), cap (x how far a good, not perfect,
// loft may go: over 1.1 it can clear the rope), plain (x speed where there are no six rules: Six Smash) },
// loft [min, max] degrees (the hit is brought inside this), dir [min, max]
  // degrees (+ = off side), jitter / edge (x), window (x the perfect timing window), field (x how far
  // fielders reach this ball), single (a safe single is run by itself), noBeat (a timed shot can't be bowled / LBW).
  // Bowling: speed / move / turn / scatter / threat (x, into the delivery), sigma (x the computer batter's
  // timing spread), bias (seconds the batter is drawn early), length (aim snaps to this length's zone),
  // line 'stumps' (aim snaps to the stumps), hide [from, to] (share of the flight the ball can't be seen),
  // maxRuns (the most the ball can go for), hitPower (x the batter's hit), edgeUp (x the chance of an edge), window (x YOUR timing window when
  // the computer bowls it at you).
  moves: {
    meteor_six:    { kind: 'bat', fx: 'fire',      colour: '#ff7a1a', trail: '255,122,26',  sound: 'sig_fire',      power: 1, loft: [28, 36], window: 1.3, edge: 0.6, carry: { speed: 1.1, cap: 1.18, plain: 1.25 } },
    thunder_drive: { kind: 'bat', fx: 'lightning', colour: '#ffe14d', trail: '255,225,77',  sound: 'sig_thunder',   power: 1.14,  loft: [0, 2],   window: 1.25, jitter: 0.4, field: 0.7, edge: 0.5 },
    ghost_glide:   { kind: 'bat', fx: 'ghost',     colour: '#b9c8ff', trail: '185,200,255', sound: 'sig_ghost',     power: 1.02, loft: [0, 4],   window: 1.35, jitter: 0.3, field: 0.4, edge: 0.3 },
    skyscraper:    { kind: 'bat', fx: 'tower',     colour: '#6fe0ff', trail: '111,224,255', sound: 'sig_tower',     power: 1,  loft: [42, 50], window: 1.2, edge: 0.7, carry: { speed: 1.08, cap: 1.24, plain: 1.2 } },
    ice_cutter:    { kind: 'bat', fx: 'ice',       colour: '#9be7ff', trail: '155,231,255', sound: 'sig_ice',       power: 1.22, loft: [1, 4],   dir: [62, 82], window: 1.25, jitter: 0.25, field: 0.5, edge: 0.6 },
    crown_sweep:   { kind: 'bat', fx: 'crown',     colour: '#ffd23f', trail: '255,210,63',  sound: 'sig_crown',     power: 1.2, loft: [3, 6], dir: [-88, -62], window: 1.3, jitter: 0.3, field: 0.3, edge: 0.5 },
    rocket_pull:   { kind: 'bat', fx: 'rocket',    colour: '#ff3b6b', trail: '255,59,107',  sound: 'sig_rocket',    power: 1,  loft: [28, 35], dir: [-70, -42], window: 1.25, jitter: 0.4, edge: 0.6, carry: { speed: 1.12, cap: 1.14, plain: 1.25 } },
    last_light:    { kind: 'bat', fx: 'light',     colour: '#fff6df', trail: '255,246,223', sound: 'sig_light',     power: 0.62, loft: [0, 2],   window: 1.8, jitter: 0.2, edge: 0, single: true, noBeat: true, modes: ['match'] },

    comet_yorker:    { kind: 'bowl', fx: 'fire',      colour: '#ff7a1a', trail: '255,122,26',  sound: 'sig_fire',    speed: 1.1,  scatter: 0.3, threat: 1.3, sigma: 1.15, length: 'yorker', window: 0.8, for: 'pace' },
    shadow_ball:     { kind: 'bowl', fx: 'ghost',     colour: '#7a6bd6', trail: '122,107,214', sound: 'sig_ghost',   speed: 1.04, scatter: 0.6, threat: 1.2, sigma: 1.25, hide: [0.3, 0.72], window: 0.9 },
    cyclone_spin:    { kind: 'bowl', fx: 'cyclone',   colour: '#3ddc5a', trail: '61,220,90',   sound: 'sig_cyclone', turn: 1.55, move: 1.2, scatter: 0.6, threat: 1.8, sigma: 1.7, window: 0.85, for: 'spin', edgeUp: 3 },
    thunder_bouncer: { kind: 'bowl', fx: 'lightning', colour: '#ffe14d', trail: '255,225,77',  sound: 'sig_thunder', speed: 1.12, scatter: 0.5, threat: 1.2, sigma: 2, length: 'short', hitPower: 0.7, window: 0.8, for: 'pace', edgeUp: 6 },
    mirage_slower:   { kind: 'bowl', fx: 'mirage',    colour: '#ff9de1', trail: '255,157,225', sound: 'sig_mirage',  speed: 0.76, scatter: 0.6, threat: 1.3, sigma: 1.3, bias: -0.085, hitPower: 0.85, window: 0.9 },
    serpent_swing:   { kind: 'bowl', fx: 'serpent',   colour: '#9cff6a', trail: '156,255,106', sound: 'sig_serpent', move: 1.9, turn: 1.3, scatter: 0.6, threat: 1.35, sigma: 1.45, snake: 0.22, window: 0.85 },
    iron_wall:       { kind: 'bowl', fx: 'iron',      colour: '#c9d0d6', trail: '201,208,214', sound: 'sig_iron',    scatter: 0.4, threat: 1.1, sigma: 1.25, maxRuns: 1, hitPower: 0.45, window: 1 },
    crown_breaker:   { kind: 'bowl', fx: 'crown',     colour: '#ffd23f', trail: '255,210,63',  sound: 'sig_crown',   speed: 1.05, scatter: 0.2, threat: 2.6, sigma: 1.5, line: 'stumps', window: 0.85 },

    // ---- Job 5: the secret squads' funny moves (found with the squads; see MYXI / QUICKMATCH data) ----
    laser_beam:      { kind: 'bat',  fx: 'laser',  colour: '#ff2e2e', trail: '255,46,46',   sound: 'sig_laser',  power: 1.3, loft: [5, 8],  window: 1.2, jitter: 0.1, field: 0.5, edge: 0.4, secret: 'robots' },
    glove_slap:      { kind: 'bat',  fx: 'gloves', colour: '#ffb400', trail: '255,180,0',   sound: 'sig_slap',   power: 1.25, loft: [14, 20], dir: [-150, -110], window: 1.4, jitter: 0.5, field: 0.5, edge: 0.2, secret: 'keepers' },
    walking_stick:   { kind: 'bowl', fx: 'oldies', colour: '#d9c7a3', trail: '217,199,163', sound: 'sig_oldies', speed: 0.6, turn: 2.0, scatter: 0.5, threat: 1.5, sigma: 1.5, bias: -0.11, hitPower: 0.8, window: 0.9, secret: 'oldies' },
  },

  // The first move of each kind (given with the tutorial / a new career).
  starter: { bat: 'meteor_six', bowl: 'comet_yorker', bowlSpin: 'cyclone_spin' },     // (a spinner's first ball is the spin one)
  // Where the others come from. A move learned once stays on the account for the Collection Book.
  unlocks: {
    // a Wicket Tree technique, once unlocked, teaches the move
    tree: { power_surge: 'skyscraper', cover_drive_mastery: 'thunder_drive', late_cut_mastery: 'ice_cutter', sweep_specialist: 'crown_sweep',
      pull_specialist: 'rocket_pull', last_stand: 'last_light', heat_ball: 'thunder_bouncer', spin_burst: 'cyclone_spin', late_swing: 'serpent_swing',
      deadeye_yorker: 'comet_yorker' },     // (a spinner's career starts with Cyclone Spin; a pace bowler's with Comet Yorker)
    // beating a rival teaches theirs (see rivalMoves)
    rival: true,
    // wearing a whole gear set (4 pieces) teaches the move
    sets: { nightglass: 'shadow_ball', iron_root: 'iron_wall', crown_edge: 'crown_breaker', skybreaker: 'ghost_glide', tempest: 'mirage_slower' },
  },

  // ---- Job 3: every rival has their own ----
  rivalMoves: {
    prodigy: 'meteor_six', wall: 'last_light', finisher: 'rocket_pull', cannon: 'thunder_bouncer', technician: 'thunder_drive', magician: 'cyclone_spin',
    veteran: 'ghost_glide', giant: 'skyscraper', trickster: 'mirage_slower', captain: 'crown_sweep', phantom: 'shadow_ball', champion: 'crown_breaker',
  },
  rival: {
    bowlFamily: 'fast',          // a rival whose move is a ball always bowls (this family if they had none)
    lengths: { yorker: 1.3, short: 9 },   // where a 'length' move pitches (metres from the batter's stumps)
    maxUses: 2,                  // times a rival fires theirs in a match
    startGauge: 60,              // a rival's side starts with this much (so it comes at least once)
    warnTime: 1.5,               // the warning cut-in ("THE PHANTOM: SHADOW BALL!")
    // The counter: a perfect-timed shot (their ball) or a perfect release (their shot) reads it.
    counter: { gauge: 50, coins: 25, cancel: 0.25 },     // gauge + Coins (career) for the read; cancel: only this share of their shot is left
  },

  // Quick Match with signature moves on: each team has a batting and a bowling move (picked by the
  // team's place in its list, so it is always the same team's move).
  quick: { bat: ['meteor_six', 'thunder_drive', 'skyscraper', 'rocket_pull', 'ice_cutter', 'crown_sweep', 'ghost_glide'],
    bowl: ['comet_yorker', 'thunder_bouncer', 'cyclone_spin', 'serpent_swing', 'mirage_slower', 'shadow_ball', 'crown_breaker'] },

  // The SPECIAL button and gauge on the match screen (logical px from the corner controls).
  hud: { r: 78, barW: 250, barH: 26, fromEdge: 330, up: 560 },
};
