// Cricket Arcade — Boot scene: open storage, load the save (with backup
// recovery), look for an unfinished match, run the content check (debug
// builds), then go to the Title / Home screen.

const BootScene = {
  _t: 0,
  _ready: false,
  pendingResume: null,       // an unfinished match found at start-up

  enter() {
    this._t = 0;
    this._ready = false;
    this._artIn = false;
    // M14: only the home screen's art at start-up. Once it's in, the match art follows in
    // the background (every other screen's art loads when that screen first opens).
    const home = Sprites.loadGroup('home');
    home.then(() => { this._artIn = true; Sprites.loadGroup('match-common').then(() => Sprites.loadGroup('match-anims', { max: ASSET_MANIFEST.backgroundMax || 6 })).then(() => { if (typeof PortraitCard !== 'undefined') PortraitCard.load(); }); });   // (M22: then the portrait cards)
    setTimeout(() => { this._artIn = true; }, 6000);     // slow connection: don't hold the home screen back
    Grounds.init();                                      // M21: which grounds have their art
    Store.open()
      .then(() => Save.load())
      .catch((e) => { Log.add('error', 'save load failed: ' + e); Save.data = Save.defaults(); })
      .then(() => Platform.initFullGame({ grandfather: Save.existedContent !== null && Save.existedContent < 8 }))
      .catch((e) => { Log.add('error', 'entitlement: ' + e); })
      .then(() => Save.loadResume())
      .then((r) => { this.pendingResume = r; })
      .catch(() => { this.pendingResume = null; })
      .then(() => {
        if (CONFIG.DEBUG_BUILD && typeof Validate !== 'undefined') Validate.run();
        this._ready = true;
      });
  },

  update(dt) {
    this._t += dt;
    if (this._ready && this._artIn && this._t > 0.25) Scenes.go('title');
  },

  render(ctx) {
    R.clear('#0d2a1a');
    R.text(T('boot.loading'), CONFIG.LOGICAL_W / 2, CONFIG.LOGICAL_H / 2, 48, '#ffffff');
    // plan 5.1: the version number, small, bottom right (pinned to the screen edge and safe area)
    const sf = Display.safe;
    R.text(T('boot.version', { v: CONFIG.BUILD_VERSION + (CONFIG.BUILD_STAMP ? ' · ' + CONFIG.BUILD_STAMP : '') }), sf.right - 24, sf.bottom - 28, 24, 'rgba(255,255,255,0.55)', 'right');
  },
};
