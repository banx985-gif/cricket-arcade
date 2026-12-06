// Cricket Legends (M18) - what each player on the pitch looks like, and drawing them.
//
// The rendered action frames (data/anims.js) show the kit and skin as light grey; each frame has a
// mask (main | trim | skin side by side). Drawing a frame: the picture, then each mask part filled
// with its colour and laid over with 'multiply' (keeps the light and shade). Frames without a helmet
// get the player's own head on top: head (skin tinted), facial hair, hair (hair colour), covering, or a
// rival's own head; the head pieces come in 12 turns, picked from the frame's head turn.
//
// Looks: your career player from the creator; computer players from their origin (LOOKS_DATA),
// picked by a hash of their name (no RNG: the same player always looks the same).

const KitLook = {
  _scratch: null,
  _looks: new Map(),
  _kits: null, _kitsFor: null,
  _headsOk: false,

  // ---- colours
  rgb(hex) { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
  dist(a, b) { const x = this.rgb(a), y = this.rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); },
  hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; },
  pick(list, h, salt) { return list[(this.hash(h + '|' + salt)) % list.length]; },
  chance(p, h, salt) { return (this.hash(h + '|' + salt) % 10000) / 10000 < p; },

  // A team's kit: { main, trim, crest }. Colours from the team (career, Quick Match, My XI), or
  // from its origin's colour pool, or the defaults.
  _teamKit(t, side) {
    const L = LOOKS_DATA;
    let colours = t && t.kit && t.kit.colours, crest = t && t.kit ? t.kit.crest : null;
    if (!colours && t && t.origin && typeof ORIGIN_PACKS !== 'undefined' && ORIGIN_PACKS.origins[t.origin]) {
      const pool = ORIGIN_PACKS.origins[t.origin].colourPool, C = CAREER_DATA.clubs.colours;
      const combo = pool[this.hash(t.origin + (t.name || side)) % pool.length].split('_');
      colours = [C[combo[0]] || L.defaultKit[side][0], C[combo[1]] || L.defaultKit[side][1]];
    }
    colours = colours || L.defaultKit[side];
    return { main: colours[0], trim: colours[1], crest: crest || null };
  },
  // Both sides' kits for this match, with the clash rule (the away side changes).
  kits() {
    const T = typeof Match !== 'undefined' && Match.teams && this._inMatch ? Match.teams : null;
    if (this._kits && this._kitsFor === (T || 'none')) return this._kits;
    const k = { player: this._teamKit(T && T.player, 'player'), ai: this._teamKit(T && T.ai, 'ai') };
    const C = LOOKS_DATA.clash;
    if (this.dist(k.player.main, k.ai.main) < C.minDistance) {
      const away = k.ai;
      if (this.dist(k.player.main, away.trim) >= C.minDistance) k.ai = { main: away.trim, trim: away.main, crest: away.crest, changed: true };
      else k.ai = { main: C.away, trim: away.main, crest: away.crest, changed: true };
    }
    this._kits = k; this._kitsFor = T || 'none';
    return k;
  },
  umpireKit() { const u = LOOKS_DATA.umpire.kit; return { main: u[0], trim: u[1], crest: null }; },

  // ---- looks: { head, hair, facial, cover, rival, skin (colour), hairColour ({color, op, a} | null) }
  of(p, team) {
    if (!p) return this.umpire();
    const key = (p.isCareer ? 'career' : '') + (p.isRival || '') + '|' + (p.name || p.id) + '|' + (team && team.origin || '');
    let L = this._looks.get(key);
    if (!L) { L = this._make(p, team); this._looks.set(key, L); }
    return L;
  },
  umpire() {
    if (!this._ump) { const u = LOOKS_DATA.umpire.look; this._ump = this._finish({ head: u.head, hair: u.hair, facial: u.facial, cover: null }, u.skin, u.hairColour); }
    return this._ump;
  },
  _finish(o, skin, hc) {
    o.skin = LOOKS_DATA.skin[skin] || LOOKS_DATA.skin.tan;
    o.hairColour = hc ? LOOKS_DATA.hairColour[hc] || null : null;
    if (o.cover && LOOKS_DATA.coverHidesHair.includes(o.cover)) o.hair = null;
    return o;
  },
  _make(p, team) {
    const L = LOOKS_DATA, parts = typeof ANIM_HEADS !== 'undefined' && ANIM_HEADS ? ANIM_HEADS.parts : {};
    const ok = (id) => (id && parts[id] ? id : null);
    if (p.isRival) {
      const id = ok(L.rivals[p.isRival]) || ok('rival_the_' + p.isRival) || ok(L.rivals.captain);
      return this._finish({ rival: id }, L.rivalSkin[p.isRival] || 'tan', null);
    }
    if (p.look) {   // your own player (the creator's choices)
      const g = p.look.presentation === 'feminine' ? 'feminine' : 'masculine';
      return this._finish({ head: L.head[g], hair: ok(L.hairFromLook[p.look.look]) || L.hair[g][0], facial: ok(L.facialFromLook[p.look.facial]), cover: null },
        p.look.skin, p.look.hairColour);
    }
    const O = L.origins[team && team.origin] || L.origins._any, g = team && team.gender === 'feminine' ? 'f' : 'm', h = String(p.name || p.id);
    const hairs = (O.hair && O.hair[g]) || L.hair[g === 'f' ? 'feminine' : 'masculine'];
    const cov = O.cover && O.cover[g];
    return this._finish({
      head: ok(this.pick(O[g], h, 'head')) || L.head[g === 'f' ? 'feminine' : 'masculine'],
      hair: ok(this.pick(hairs, h, 'hair')),
      facial: g === 'm' && this.chance(O.facialChance !== undefined ? O.facialChance : L.facialChance, h, 'facial') ? ok(this.pick(L.facial, h, 'fh')) : null,
      cover: cov && this.chance(cov[1], h, 'cover') ? ok(cov[0]) : null,
    }, this.pick(O.skins, h, 'skin'), this.pick(O.hairColours || L.hairColours, h, 'hc'));
  },

  // Every head piece loaded? (frames that need a head wait for them, so nobody shows up headless)
  headsReady() {
    if (this._headsOk) return true;
    if (typeof ANIM_HEADS === 'undefined' || !ANIM_HEADS) return false;
    for (const [id, p] of Object.entries(ANIM_HEADS.parts)) for (let i = 0; i < p.files.length; i++) if (!Sprites.has('head_' + id + ':' + i)) return false;
    return (this._headsOk = true);
  },

  // The tint for a look's facial hair: its hair colour, except painted stubble (dark shading, untinted).
  facialTint(look) {
    const P = typeof LOOKS_DATA !== 'undefined' && LOOKS_DATA.paintedFacial;
    return P && P.includes(look.facial) ? null : look.hairColour;
  },

  // ---- drawing
  _scr(w, h) {
    if (!this._scratch) { this._scratch = document.createElement('canvas'); this._scratch.width = 4; this._scratch.height = 4; }
    const c = this._scratch;
    if (c.width < w) c.width = Math.ceil(w); if (c.height < h) c.height = Math.ceil(h);
    return c;
  },
  // Lay `color` over the area where src (part sx..sx+sw of img) has alpha, using operation op.
  _tint(ctx, img, sx, sy, sw, sh, dx, dy, w, h, color, op, a) {
    const r = this._res || 1, W = Math.ceil(w * r), H = Math.ceil(h * r);   // (M24: _res = pixels per unit while building a cached player)
    if (W < 1 || H < 1) return;
    const c = this._scr(W, H), g = c.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    const was = ctx.globalAlpha;
    ctx.globalCompositeOperation = op || 'multiply'; if (a !== undefined) ctx.globalAlpha = was * a;
    ctx.drawImage(c, 0, 0, W, H, dx, dy, w, h);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = was;
  },
  // A rendered frame in kit colours with its own head. o: { scale, flip, alpha }. false = not loaded.
  draw(act, frame, x, y, ppm, o, look, kit) {
    const art = Sprites.images['anim_' + act + ':' + frame], A = ANIM_DATA[act];
    if (!art || !A) return false;
    const ctx = R.ctx, h = art.heightM * ppm * (o.scale || 1), w = h * (art.img.width / art.img.height);
    if (o.shadow !== false) R.ellipse(x, y, 0.5 * ppm, 0.13 * ppm, 'rgba(0,0,0,0.28)');
    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    ctx.translate(x, y);
    if (o.flip) ctx.scale(-1, 1);
    const dx = -w * A.anchorX, dy = -h * A.anchorY;
    // (only a finished picture is kept: its colour mask and head pieces are in)
    const whole = (!A.masks || Sprites.has('animm_' + act + ':' + frame)) && (!(A.ownHead && look) || this.headsReady());
    const hit = this.cache.on && whole && typeof document !== 'undefined' && this._cached(ctx, act, frame, art, A, dx, dy, w, h, o, look, kit);
    if (!hit) this._compose(ctx, act, frame, art, A, dx, dy, w, h, o, look, kit);
    ctx.restore();
    return true;
  },
  // M24 (phone speed): a player's finished picture (frame + kit and skin colours + crest + head) is made once
  // per size tier and kept (most recently used first, within a pixel budget), so each frame costs one copy
  // instead of the picture, three colour layers and up to six head layers. The Galaxy ran a bowling view at
  // 6 FPS without it.
  // After L.buildsPerFrame new pictures in one frame (a dozen at once, when the camera swings, was a hitch), a
  // player that already has its picture at another size borrows that one for the frame. (Drawing the old way
  // instead was far slower on the Galaxy.)
  cache: { on: true, map: new Map(), alt: new Map(), px: 0, hits: 0, misses: 0, built: 0, fid: null },
  _lookKey(look) { return look ? [look.rival, look.head, look.facial, look.hair, look.cover, look.skin, look.hairColour].join(',') : '-'; },
  _cached(ctx, act, frame, art, A, dx, dy, w, h, o, look, kit) {
    const C = this.cache, L = LOOKS_DATA.cache || { tiers: [128, 256, 512], budgetPx: 12e6 };
    const t = ctx.getTransform(), devH = h * Math.hypot(t.c, t.d);
    if (!(devH > 0)) return false;
    const tier = L.tiers.find((x) => x >= devH) || Math.max(L.tiers[L.tiers.length - 1], art.img.height);   // (bigger than the top tier: the frame's own size)
    const base = act + ':' + frame + ':' + (o.flip ? 1 : 0) + ':' + (kit ? kit.main + kit.trim + (kit.crest ? JSON.stringify(kit.crest) : '') : '-') + ':' + this._lookKey(look), key = tier + '@' + base;
    const fid = typeof Main !== 'undefined' ? Main._lastT : null;
    if (fid !== C.fid) { C.fid = fid; C.built = 0; }
    let e = C.map.get(key);
    if (e) { C.map.delete(key); C.map.set(key, e); C.hits++; }
    else if (C.built >= (L.buildsPerFrame || 2) && (e = C.map.get(C.alt.get(base)))) {
      // (the same picture at another size, for this frame)
    } else {
      C.built++;
      // the box: the frame, plus the head (it can stick out over the top), in units of h
      const hd = A.ownHead && A.head && A.head[frame] && look ? A.head[frame] : null;
      let x0 = dx, y0 = dy, x1 = dx + w, y1 = dy + h;
      if (hd && typeof ANIM_HEADS !== 'undefined' && ANIM_HEADS) { const r = ANIM_HEADS.ortho * (h / A.heightM) * 0.75, hx = dx + hd[0] * w, hy = dy + hd[1] * h; x0 = Math.min(x0, hx - r); y0 = Math.min(y0, hy - r); x1 = Math.max(x1, hx + r); y1 = Math.max(y1, hy + r); }
      const res = tier / h, cw = Math.max(1, Math.ceil((x1 - x0) * res)), ch = Math.max(1, Math.ceil((y1 - y0) * res));
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const g = c.getContext('2d');
      g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
      const was = this._res, rc = R.ctx; this._res = res; R.ctx = g;
      try { this._compose(g, act, frame, art, A, dx, dy, w, h, o, look, kit); } finally { this._res = was; R.ctx = rc; }
      e = { c, x0: x0 / h, y0: y0 / h, w: (x1 - x0) / h, h: (y1 - y0) / h, px: cw * ch };
      C.map.set(key, e); C.alt.set(base, key); C.px += e.px; C.misses++;
      for (const [k2, e2] of C.map) { if (C.px <= L.budgetPx || C.map.size <= 1) break; C.map.delete(k2); C.px -= e2.px; }
    }
    ctx.drawImage(e.c, e.x0 * h, e.y0 * h, e.w * h, e.h * h);
    return true;
  },
  clearCache() { this.cache.map.clear(); this.cache.alt.clear(); this.cache.px = 0; },
  // The frame, its colours, crest and head, drawn at dx, dy (w x h) on ctx (the screen or a cache canvas).
  _compose(ctx, act, frame, art, A, dx, dy, w, h, o, look, kit) {
    ctx.drawImage(art.img, dx, dy, w, h);
    const m = Sprites.images['animm_' + act + ':' + frame];
    if (m && kit && look) {
      const mw = m.img.width / 3, mh = m.img.height, cols = [kit.main, kit.trim, look.skin];
      for (let k = 0; k < 3; k++) this._tint(ctx, m.img, k * mw, 0, mw, mh, dx, dy, w, h, cols[k]);
    }
    const pxm = h / A.heightM;           // pixels per metre in this frame
    if (kit && kit.crest && A.crest && A.crest[frame] && typeof Crest !== 'undefined') {
      const [cx, cy, facing] = A.crest[frame], C = LOOKS_DATA.crest;
      if (facing >= C.minFacing) {
        const s = C.sizeM * pxm;
        ctx.save(); ctx.translate(dx + cx * w, dy + cy * h); ctx.scale(facing * (o.flip ? -1 : 1), 1);   // (a crest never reads backwards)
        Crest.draw(ctx, kit.crest, 0, 0, s);
        ctx.restore();
      }
    }
    if (A.ownHead && A.head && A.head[frame] && look) this._head(ctx, look, A.head[frame], dx, dy, w, h, pxm);
  },
  _head(ctx, look, hd, dx, dy, w, h, pxm) {
    const H = ANIM_HEADS;
    if (!H) return;
    const [hx, hy, roll, yaw] = hd, n = H.yaws;
    const turn = ((Math.round(yaw / (360 / n)) % n) + n) % n, s = H.ortho * pxm;
    ctx.save();
    ctx.translate(dx + hx * w, dy + hy * h);
    if (roll) ctx.rotate(roll * Math.PI / 180);
    const piece = (id, tint) => {
      const im = id && Sprites.images['head_' + id + ':' + turn];
      if (!im) return;
      ctx.drawImage(im.img, -s / 2, -s / 2, s, s);
      if (tint) this._tint(ctx, im.img, 0, 0, im.img.width, im.img.height, -s / 2, -s / 2, s, s, tint.color, tint.op, tint.a);
    };
    if (look.rival) piece(look.rival);
    else {
      piece(look.head, { color: look.skin, op: 'multiply' });
      piece(look.facial, this.facialTint(look));
      piece(look.hair, look.hairColour);
      piece(look.cover);
    }
    ctx.restore();
  },
};
