// Cricket Legends (M22) - the portrait card of a player (the signature-move cut-in).
//
// A rendered head-and-shoulders bust (data/portraits.js, made by tools/portraits_sync.js) in two poses
// ('bat', 'bowl'). Like the action frames (game/kitlook.js) the kit and skin are light grey with a colour
// mask (main | trim | skin), tinted to the team's kit and the player's skin tone; then the player's own
// head pieces go on top (head, facial hair, hair, covering, or a rival's own head), rendered from the
// same side. The finished card is kept (per player look / kit / pose), so drawing it each frame is cheap.
//
// The pictures are the art group 'portraits': it loads in the background after the match art
// (scenes/boot.js). Until a card's pictures are all in, PortraitCard.draw returns false and draws nothing
// (the caller shows its own stand-in).

const PortraitCard = {
  _cards: new Map(),      // key -> { c (canvas), ox, oy } (the last few made)
  _keep: 6,
  _asked: false,
  _allIn: false,

  // Every portrait picture loaded?
  ready() {
    if (this._allIn) return true;
    if (typeof PORTRAIT_DATA === 'undefined' || !PORTRAIT_DATA || typeof Sprites === 'undefined') return false;
    const D = PORTRAIT_DATA;
    for (const pose of Object.keys(D.bodies)) if (!Sprites.has('portrait_body_' + pose) || !Sprites.has('portrait_mask_' + pose)) return false;
    for (const id of Object.keys(D.heads.parts)) if (!Sprites.has('portrait_head_' + id)) return false;
    return (this._allIn = true);
  },
  // Start loading the pictures (once), if nothing has yet.
  load() {
    if (this._asked || typeof Sprites === 'undefined' || typeof ASSET_MANIFEST === 'undefined' || !ASSET_MANIFEST.groups.portraits) return;
    this._asked = true;
    Sprites.loadGroup('portraits', { max: ASSET_MANIFEST.backgroundMax || 6 });
  },

  // Who this is: the same look and kit the player has on the pitch.
  _who(o) {
    const p = o.p || { id: 'portrait', name: 'portrait' };
    const T = KitLook._inMatch && typeof Match !== 'undefined' && Match.teams ? Match.teams : null;
    const has = (t) => t && t.players && t.players.includes(p);
    const team = T ? (has(T.player) ? T.player : has(T.ai) ? T.ai : T[o.side]) : null;
    const look = o.rival && !p.isRival ? KitLook.of({ isRival: o.rival, name: p.name || o.rival, id: p.id }, team) : KitLook.of(p, team);
    const kits = KitLook.kits();
    return { look, kit: kits[o.side === 'ai' ? 'ai' : 'player'] };
  },
  // The head pieces of a look, bottom first: [id, tint]
  _pieces(look) {
    if (look.rival) return [[look.rival, null]];
    return [[look.head, { color: look.skin, op: 'multiply' }], [look.facial, KitLook.facialTint(look)], [look.hair, look.hairColour], [look.cover, null]].filter((x) => x[0]);
  },

  // The finished card (bust in kit colours + head) on its own canvas, or null if a picture is missing.
  _card(pose, look, kit) {
    const D = PORTRAIT_DATA, B = D.bodies[pose];
    if (!B) return null;
    const pieces = this._pieces(look);
    if (!pieces.length) return null;
    const hc = look.hairColour;
    const key = [pose, kit.main, kit.trim, look.skin, hc ? hc.color + hc.op + hc.a : '', pieces.map((x) => x[0]).join('+')].join('|');
    let card = this._cards.get(key);
    if (card) return card;
    const body = Sprites.images['portrait_body_' + pose], mask = Sprites.images['portrait_mask_' + pose];
    if (!body || !mask) return null;
    const imgs = [];
    for (const [id] of pieces) { const im = Sprites.images['portrait_head_' + id]; if (!im) return null; imgs.push(im.img); }
    // room round the bust for the head picture (it reaches above and past the shoulders' picture)
    const s = D.heads.ortho * B.ppm, bw = body.img.width, bh = body.img.height;
    const ox = Math.ceil(Math.max(0, s / 2 - B.headX)), oy = Math.ceil(Math.max(0, s / 2 - B.headY));
    const c = document.createElement('canvas');
    c.width = Math.ceil(Math.max(ox + bw, ox + B.headX + s / 2)); c.height = oy + bh;
    const g = c.getContext('2d');
    g.drawImage(body.img, ox, oy);
    const mw = mask.img.width / 3, mh = mask.img.height, cols = [kit.main, kit.trim, look.skin];
    for (let k = 0; k < 3; k++) KitLook._tint(g, mask.img, k * mw, 0, mw, mh, ox, oy, mw * 2, mh * 2, cols[k]);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(body.img, ox, oy);     // (the half-size mask must not colour outside the bust)
    g.globalCompositeOperation = 'source-over';
    const hx = ox + B.headX - s / 2, hy = oy + B.headY - s / 2;
    const S = Math.ceil(s);
    pieces.forEach(([id, tint], i) => {
      const im = imgs[i];
      const kind = D.heads.parts[id].kind, NF = kind === 'head' ? D.heads.neckFade : kind === 'rival' ? D.heads.rivalFade : null;
      if (!NF) {
        g.drawImage(im, hx, hy, s, s);
        if (tint) KitLook._tint(g, im, 0, 0, im.width, im.height, hx, hy, s, s, tint.color, tint.op, tint.a);
        return;
      }
      // a head: tinted on its own, then its neck faded out into the bust's neck (no hard edge at the collar)
      const t = this._tmp || (this._tmp = document.createElement('canvas'));
      if (t.width !== S || t.height !== S) { t.width = S; t.height = S; }
      const tg = t.getContext('2d');
      tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, S, S);
      tg.drawImage(im, 0, 0, s, s);
      if (tint) KitLook._tint(tg, im, 0, 0, im.width, im.height, 0, 0, s, s, tint.color, tint.op, tint.a);
      tg.globalCompositeOperation = 'destination-in'; tg.drawImage(im, 0, 0, s, s);
      const y0 = s / 2 + NF[0] * B.ppm, y1 = s / 2 + NF[1] * B.ppm, gr = tg.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
      tg.globalCompositeOperation = 'destination-out'; tg.fillStyle = gr; tg.fillRect(0, y0, S, S - y0);
      tg.globalCompositeOperation = 'source-over';
      g.drawImage(t, hx, hy);
    });
    card = { c, ox, oy };
    this._cards.set(key, card);
    if (this._cards.size > this._keep) this._cards.delete(this._cards.keys().next().value);
    return card;
  },

  // Draw the bust of player o.p ({ p, side: 'player' | 'ai', kind: 'bat' | 'bowl', rival, flip }) centred on cx,
  // its bottom edge at bottomY, `height` tall. true = drawn; false = not ready (nothing drawn).
  draw(ctx, o, cx, bottomY, height) {
    try {
      if (typeof PORTRAIT_DATA === 'undefined' || !PORTRAIT_DATA || typeof KitLook === 'undefined' || typeof Sprites === 'undefined' || !o) return false;
      const pose = o.kind === 'bowl' ? 'bowl' : 'bat', B = PORTRAIT_DATA.bodies[pose];
      if (!B) return false;
      if (!Sprites.has('portrait_body_' + pose)) { this.load(); return false; }
      const who = this._who(o);
      if (!who.look || !who.kit) return false;
      const card = this._card(pose, who.look, who.kit);
      if (!card) { this.load(); return false; }
      const k = height / (B.h - B.top);            // screen px per picture px
      ctx.save();
      try {
      ctx.translate(cx, bottomY);
      if (o.flip) ctx.scale(-1, 1);
      ctx.scale(k, k);
      ctx.translate(-B.midX, -B.h);                // (now in the bust picture's own pixels)
      ctx.drawImage(card.c, -card.ox, -card.oy);
      const kit = who.kit;
      if (kit.crest && B.crest && typeof Crest !== 'undefined' && typeof LOOKS_DATA !== 'undefined' && B.crest[2] >= LOOKS_DATA.crest.minFacing) {
        ctx.translate(B.crest[0], B.crest[1]); ctx.scale(B.crest[2] * (o.flip ? -1 : 1), 1);     // (a crest never reads backwards)
        Crest.draw(ctx, kit.crest, 0, 0, PORTRAIT_DATA.crestM * B.ppm);
      }
      } finally { ctx.restore(); }
      return true;
    } catch (e) {
      if (!this._failed) { this._failed = true; if (typeof Log !== 'undefined') Log.add('error', 'portrait: ' + e); }
      return false;
    }
  },
};
