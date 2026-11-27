// Cricket Legends (M22 Job 5) - the secret fun squads. Each is found by a hidden achievement
// (SECRET_DATA.squads[..].ach, in the Collection Book's SECRETS tab as ??? until then). Once found:
//   - it can be picked in Quick Match (its own SECRET group), in its own colours, with its own names
//   - one of its players joins your My XI club's library
//   - its funny signature move can be learned by your careers
// They are made from the existing player models with recolours and new names. Data: SECRET_DATA.

const SECRET_DATA = {
  squads: [
    { id: 'robots', ach: 'secret_robots', rating: 84, colours: ['#8a94a0', '#22d9ff'], move: 'laser_beam', sig: { bat: 'laser_beam', bowl: 'comet_yorker' }, recruit: 'robot_slogger',
      stats: { composure: 99, timing: 8, running: -10 },
      names: ['Bolt', 'Sprocket', 'Dynamo', 'Cog Nine', 'Rivet', 'Servo', 'Gizmo', 'Piston', 'Widget', 'Diode', 'Torque'] },
    { id: 'keepers', ach: 'secret_keepers', rating: 78, colours: ['#1f8a4c', '#ffb400'], move: 'glove_slap', sig: { bat: 'glove_slap', bowl: 'mirage_slower' }, recruit: 'keeper_captain',
      stats: { fielding: 99, contact: 6, delivery: -8 },
      names: ['Stumpy Glover', 'Paddy Mittens', 'Gloria Catchwell', 'Byron Byes', 'Pouch Malone', 'Webb Fingers', 'Dot Standup', 'Leggy Gauntlet', 'Sticky Palmer', 'Crouch Diver', 'Bails McGee'] },
    { id: 'oldies', ach: 'secret_oldies', rating: 74, colours: ['#d9c7a3', '#7a4b2a'], move: 'walking_stick', sig: { bat: 'last_light', bowl: 'walking_stick' }, recruit: 'oldie_spinner',
      stats: { composure: 95, accuracy: 10, running: -30, fitness: -25 },
      names: ['Grandpa Wilf', 'Nana Dot', 'Old Tom Creak', 'Uncle Mort', 'Aunt Edna', 'Cardigan Ken', 'Slippers Stan', 'Teatime Vera', 'Dozy Alf', 'Biscuit Bert', 'Gran Turismo'] },
  ],
};

const Secrets = {
  squad(id) { return SECRET_DATA.squads.find((s) => s.id === id) || null; },
  found(save, id) {
    const s = this.squad(id);
    return !!(s && save && ((save.achievements && save.achievements[s.ach]) || (save.unlocks && save.unlocks.allModes)));
  },
  list(save) { return SECRET_DATA.squads.filter((s) => this.found(save, s.id)); },
  // Hand over what a found squad brings (safe to call any time). Returns the names of new My XI recruits.
  sync(save) {
    const got = [];
    if (!save) return got;
    for (const s of this.list(save)) {
      save.sigSecrets = save.sigSecrets || {};
      if (!save.sigSecrets[s.move]) save.sigSecrets[s.move] = 1;
      if (typeof MyXI !== 'undefined' && MyXI.club(save) && MyXI.grantRecruit(save, s.recruit)) got.push(MYXI_DATA.rewardRecruits[s.recruit].name);
    }
    return got;
  },
  // Quick Match: the team card.
  team(s) { return { cat: 'secret', id: 'secret_' + s.id, squad: s.id, name: T('secret.' + s.id), crest: null, rating: s.rating, colours: s.colours.slice(), sigOwn: Object.assign({}, s.sig) }; },
  // Turn a generated XI into the squad: its names and its quirks.
  dress(team, id) {
    const s = this.squad(id);
    if (!s || !team) return team;
    team.players.forEach((p, i) => {
      const n = s.names[i % s.names.length];
      p.name = n; p.short = n.length > 12 && n.includes(' ') ? n.split(' ')[0][0] + '. ' + n.split(' ').slice(1).join(' ') : n;
      for (const [k, v] of Object.entries(s.stats || {})) if (p.stats[k] !== undefined) p.stats[k] = Math.max(5, Math.min(99, v >= 90 ? v : p.stats[k] + v));
      p.overall = Teams.overall(p);
    });
    team.secret = id;
    return team;
  },
};
