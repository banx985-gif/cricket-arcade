// Cricket Legends (M22) - the Signature Moves screen (from the Technique Loadout).
// Two lists: SIGNATURE SHOTS and SIGNATURE BALLS. Tap one you own to equip it (one of each).
// Moves you haven't learned show as a silhouette with a clue. Rules: game/signature.js.

const CareerSigScene = {
  career: null, slot: 1,
  buttons: new ButtonList(),
  cards: [],               // { id, kind, x, y, w, h, owned }
  msg: null,

  enter(params) {
    CareerAssets.ensure();
    this.slot = params.slot || this.slot;
    this.career = params.career || this.career;
    this.ret = params.ret || this.ret || {};       // the loadout's own way back
    this.msg = null;
    CareerSig.sync(this.career, Save.data);
    const g = CareerSig.ensure(this.career);
    this.fresh = (g.fresh || []).filter((id) => SIGNATURE_DATA.moves[id]);          // learned since you last looked
    g.fresh = [];
    if (this.fresh.length) { this.msg = T('sig.learned', { name: this.fresh.map((id) => T('sig.' + id)).join(', ') }); CareerSave.save(this.career, this.slot); }
    this._layout();
  },

  // Every move worth showing: the 16, plus a secret one once it has been found.
  _list(kind) {
    const c = this.career;
    return Object.keys(SIGNATURE_DATA.moves).filter((id) => SIGNATURE_DATA.moves[id].kind === kind && (!SIGNATURE_DATA.moves[id].secret || CareerSig.owns(c, id)));
  },
  _layout() {
    const b = this.buttons, s = Display.safe, cx = CONFIG.LOGICAL_W / 2;
    b.clear();
    b.add('loadout.done', s.right - 330, s.bottom - 130, 300, 100, () => this._done(), { size: 44, color: '#9cff6a' });
    this.cards = [];
    for (const [kind, x0] of [['bat', cx - 930], ['bowl', cx + 10]]) {
      const ids = this._list(kind), top = 216, room = CONFIG.LOGICAL_H - 150 - top, h = Math.min(98, Math.floor(room / ids.length));
      ids.forEach((id, i) => this.cards.push({ id, kind, x: x0, y: top + i * h, w: 920, h: h - 8, owned: CareerSig.owns(this.career, id) }));
    }
  },
  _done() {
    CareerSave.save(this.career, this.slot);
    Scenes.go('careerloadout', Object.assign({ slot: this.slot, career: this.career }, this.ret));
  },
  _tapCard(x, y) {
    const k = this.cards.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
    if (!k) return false;
    if (!k.owned) { Sound.play('ui_error'); this.msg = this._clue(k.id); return true; }
    if (!CareerSig.suits(this.career, k.id)) { Sound.play('ui_error'); this.msg = T('sig.only.' + SIGNATURE_DATA.moves[k.id].for); return true; }
    CareerSig.equip(this.career, k.id);
    Sound.play('ui_confirm');
    this.msg = T('sig.equipped', { name: T('sig.' + k.id) });
    return true;
  },
  // Where a locked move comes from.
  _clue(id) {
    const s = CareerSig.source(id);
    if (s.src === 'tree') return T('sig.how.tree', { name: T('tech.' + s.from) });
    if (s.src === 'rival') { const r = Rivals.rival(s.from); return T(r && r.secret ? 'sig.how.secret' : 'sig.how.rival', { name: T('rival.' + s.from) }); }
    if (s.src === 'set') return T('sig.how.set', { name: T('gear.setName.' + s.from) });
    return T('sig.how.secret');
  },

  pointerDown(id, x, y) { if (Dev.pointerDown(id, x, y)) return; Sound.unlock(); if (!this.buttons.down(id, x, y)) this._downAt = { id, x, y }; },
  pointerMove(id, x, y) { if (!Dev.pointerMove(id, x, y)) this.buttons.move(id, x, y); },
  pointerUp(id) {
    if (Dev.pointerUp(id)) return;
    if (this.buttons.up(id)) return;
    if (this._downAt && this._downAt.id === id) this._tapCard(this._downAt.x, this._downAt.y);
    this._downAt = null;
  },
  keyDown(code) { if (code === 'Escape' || code === 'Enter') this._done(); },
  update() {},

  render(ctx) {
    const c = this.career, cx = CONFIG.LOGICAL_W / 2, s = Display.safe;
    TreeArt.background(ctx, Display.viewRect());
    R.text(T('sig.title'), cx, s.top + 56, 54, '#ffffff', 'center', true, 1500);
    R.text(this.msg || T('sig.tapHint'), cx, 122, 26, this.msg ? '#ffd23f' : '#b8c6d6', 'center', false, 1700);
    const eq = CareerSig.equipped(c);
    for (const [kind, x0] of [['bat', cx - 930], ['bowl', cx + 10]]) R.text(T('sig.kind.' + kind), x0 + 460, 182, 30, kind === 'bat' ? '#ffd23f' : '#9be7ff', 'center', true, 880);
    for (const k of this.cards) {
      const m = SIGNATURE_DATA.moves[k.id], on = eq[k.kind] === k.id, mid = k.y + k.h / 2;
      const wrongRole = k.kind === 'bowl' && !Career.bowls(c);
      R.panel(k.x, k.y, k.w, k.h, on ? 'rgba(30,60,30,0.96)' : 'rgba(10,22,40,0.92)', on ? '#9cff6a' : k.owned ? m.colour : 'rgba(255,255,255,0.2)');
      SigFx.icon(ctx, m, k.x + 52, mid, Math.min(30, k.h * 0.36), k.owned);
      if (k.owned) {
        R.text(T('sig.' + k.id), k.x + 104, mid - k.h * 0.2, 26, '#ffffff', 'left', true, 520);
        R.text(wrongRole ? T('loadout.notYourRole') : !CareerSig.suits(c, k.id) ? T('sig.only.' + m.for) : T('sig.' + k.id + '.desc'), k.x + 104, mid + k.h * 0.2, 17, wrongRole ? '#ff9d7a' : '#b8c6d6', 'left', false, 790);
        R.text(T('sig.level.' + CareerSig.level(c, k.id)), k.x + k.w - 24, mid - k.h * 0.2, 18, '#ffe28a', 'right', false, 240);
        if (on) R.circle(k.x + k.w - 34, mid + k.h * 0.2, 13, '#9cff6a', CONFIG.COLOR.ink, 3);
      } else {
        R.text(T('sig.locked'), k.x + 104, mid - k.h * 0.2, 26, '#6f8196', 'left', true, 520);
        R.text(this._clue(k.id), k.x + 104, mid + k.h * 0.2, 17, '#8a96a3', 'left', false, 790);
      }
    }
    this.buttons.draw();
  },
};
