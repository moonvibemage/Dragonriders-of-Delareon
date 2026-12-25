// The authority. Only Player 1's browser uses it. Every move is parsed, checked and applied to a copy.
(() => {
  const need = (ok, msg = 'Move not allowed') => { if (!ok) throw new Error(msg); };
  const int = (v, max = 99) => { need(Number.isInteger(v) && v >= 0 && v <= max, 'Bad number'); return v; };
  const str = v => { need(typeof v === 'string' && v.length <= 80, 'Bad value'); return v; };
  const one = (v, list) => { need(list.includes(v), 'Bad choice'); return v; };
  const list = v => { if (v === undefined) return []; need(Array.isArray(v) && v.length <= 40, 'Bad list'); return v.map(str); };
  const pay = (v = {}) => ({ mana: list(v.mana), eggs: Object.fromEntries(COLORS.map(c => [c, int((v.eggs || {})[c] ?? 0)])) });
  const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  const phase = (g, p) => need(g.phase === p && g.winner === null, `Only in the ${p} phase`);
  const dragon = (g, s, i) => { const d = g.players[s].dragons[int(i, 2)]; need(d, 'No such dragon'); return d; };
  const body = (g, s, a) => { const d = dragon(g, s, a.dragon), b = one(a.who, ['hero', 'dragon']) === 'hero' ? d.hero : d; need(b, 'No hero there'); return b; };
  const kingdom = fn => (g, s, a) => { phase(g, 'kingdom'); fn(g, s, a, g.players[s]); };

  const ACTIONS = {
    advanceLane: kingdom((g, s) => advanceEmpireLane(g, s)),
    toReserve: kingdom((g, s, a, p) => manaToReserve(p, str(a.id))),
    assignHero: kingdom((g, s, a, p) => assignHero(p, int(a.card), dragon(g, s, a.dragon))),
    equip: kingdom((g, s, a, p) => { const h = dragon(g, s, a.dragon).hero; need(h, 'No hero there'); equipItem(p, int(a.card), h, a.replace === undefined ? undefined : int(a.replace, 1)); }),
    learn: kingdom((g, s, a, p) => learnAbility(p, int(a.card), body(g, s, a))),
    deploy: kingdom((g, s, a, p) => deployFromTrainer(p, int(a.index))),
    hatch: kingdom((g, s, a, p) => hatch(p, one(a.color, COLORS), { mana: list(a.mana), eggs: int(a.eggs ?? 0), to: one(a.to, ['deploy', 'trainer']), type: a.type === undefined ? undefined : str(a.type) })),
    burnMana: kingdom((g, s, a, p) => burnForMana(p, one(a.color, COLORS), { mana: list(a.mana), essence: int(a.essence ?? 0), eggs: int(a.eggs ?? 0), dragons: list(a.dragons) })),
    buyAdvance: (g, s, a) => { phase(g, 'buy'); buyAdvance(g.buy, s, one(a.lane, LANES)); },
    buy: (g, s, a) => {
      phase(g, 'buy');
      const type = one(a.type, ['buy', 'upgradeStructure', 'upgradeBallista', 'upgradeMountain', 'ammo', 'skip']), m = { type };
      if (type === 'buy') Object.assign(m, { lane: one(a.lane, LANES), slot: int(a.slot, 3) });
      else if (type !== 'skip') m.index = int(a.index);
      if (a.replace !== undefined) m.replace = int(a.replace, 2);
      m.pay = pay(a.pay);
      buyAction(g.buy, s, m);
    },
    raiseStat: (g, s, a) => { phase(g, 'levelup'); raiseStat(body(g, s, a), one(a.stat, a.who === 'hero' ? ['command', 'ride', 'raid'] : ['reflexes'])); },
    upgrade: (g, s, a) => { phase(g, 'levelup'); const b = body(g, s, a), x = (b.abilities || []).find(y => y.id === str(a.ability)); need(x, 'Ability not learned'); upgradeAbility(b, x); },
    grow: (g, s, a) => { phase(g, 'levelup'); grow(g, s, dragon(g, s, a.dragon), one(a.size, Object.keys(SIZES)), pay(a.pay)); },
  };

  // ---- Setup and draft ----
  const seeded = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // runDraft cannot pause, so replay it from the same seed and stop at the first pick not made yet.
  function replay(seed, ids) {
    let k = 0;
    const chooser = seat => options => {
      if (k >= ids.length) throw { pending: { seat, options: [...options] } };
      return options.findIndex(c => c.id === ids[k++]);
    };
    try { return { done: runDraft(seeded(seed), [chooser(0), chooser(1)]).picks }; }
    catch (e) { if (e.pending) return e.pending; throw e; }
  }
  const fresh = () => {
    const a = startOptions(rng), b = startOptions(rng, a);
    return { stage: 'setup', rev: 1, last: [0, 0], offers: [a, b], choices: [null, null] };
  };
  const buildGame = (choices, decks) => newGame(choices.map((c, i) => setupPlayer({ ...c, deck: decks[i] }, rng)), rng);
  const reset = s => Object.assign(s, { ready: [false, false], orders: [null, null], defend: [false, false], raids: [null, null], raidCard: [null, null], combat: null, fights: [], hold: null, chase: [undefined, undefined] });
  const advance = s => { nextPhase(s.game, rng); reset(s); if (s.game.phase === 'combat') begin(s); };
  const at = (g, seat, loc) => g.players[seat].dragons.filter(d => d.location === loc && d.health > 0);
  function begin(s) {
    s.log = [];
    s.fights = [...contestedLocations(s.game), ...[0, 1].filter(i => empireCombat(s.game, i)).map(i => `raid on Player ${2 - i}`)];
    nextFight(s);
  }
  function nextFight(s) {
    s.combat = null; s.hold = null; s.chase = [undefined, undefined];
    while (s.fights.length && s.game.winner === null) {
      const where = s.fights.shift(), m = where.match(/Player (\d)/);
      const sides = m ? empireCombat(s.game, 2 - Number(m[1])) : [at(s.game, 0, where), at(s.game, 1, where)];
      if (sides && sides.every(l => l.length)) { s.combat = createCombat(s.game, sides, {}, rng); s.where = where; return; }
    }
    // location rewards that need no choice
    const g = s.game, loc = g.locations;
    [0, 1].forEach(i => { const u = at(g, i, 'mountain')[0]; if (u && !g.claimed[`${i}:mountain`]) mountainReward(g, i, u); });
    if (loc.explore.id === 'academia') resolveAcademia(g, [0, 1].map(i => ({ player: i, unit: at(g, i, 'explore')[0] })).filter(e => e.unit));
  }
  // close a combat when it was fled or one side is gone
  function check(s) {
    const c = s.combat;
    if (!c.done && c.entrants.every(l => l.some(u => u.health > 0))) return;
    if (!c.done) finishCombat(c);
    nextFight(s);
  }
  const fighting = fn => (s, seat, a) => { need(s.combat && s.game.winner === null, 'There is no fight now'); fn(s.combat, seat, a, s); check(s); };
  const turn = fn => fighting((c, seat, a, s) => { need(c.active === seat && !c.flee, 'It is not your turn'); fn(c, seat, a, s); });
  const inHand = (s, seat, id) => { const x = s.game.players[seat].hand.find(y => y.id === str(id)); need(x && !x.mana, 'Choose a battle card from your hand'); return x.id; };
  function explore(s) { // both riders' raid cards are revealed together
    const here = [0, 1].filter(i => s.raids[i] && s.game.locations.explore.id !== 'academia' && s.raids[i].unit.location === 'explore');
    if (!here.length) return;
    const waiting = [0, 1].some(i => !here.includes(i) && !s.ready[i] && at(s.game, i, 'explore').some(u => u.hero));
    if (waiting || !here.every(i => s.raidCard[i])) return;
    resolveExploreRaid(s.game, here.map(i => {
      const { card, color } = s.raidCard[i], unit = s.raids[i].unit, held = s.game.players[i].hand.find(x => x.id === card);
      const table = s.game.locations.explore.rewards, v = raidValue({ unit, card: held });
      const row = table[Math.min(v, Math.max(...Object.keys(table).map(Number)))] || {};
      return { player: i, unit, card, colors: Array(row.essence || 0).fill(color), lanes: Array(row.picks || 0).fill(row.lanes && row.lanes[row.lanes.length - 1]) };
    }), rng);
    here.forEach(i => { s.raids[i] = null; s.raidCard[i] = null; });
  }
  const nextDefender = s => {
    s.defend = [false, false];
    while (s.queue.length) {
      const i = s.queue.shift();
      if (attacked(s.game, i) && s.game.players[i].dragons.some(d => d.location !== 'defend' && (d.location === 'rest' || d.stamina > 0))) { s.defend[i] = true; return; }
    }
    advance(s);
  };
  const attacked = (g, seat) => g.players[1 - seat].dragons.some(d => d.location === 'attack');
  const FLOW = {
    done(s, seat) {
      need(s.stage === 'play' && ['kingdom', 'combat', 'levelup'].includes(s.game.phase) && s.game.winner === null, 'Not now');
      need(!s.combat && !s.raids[seat], 'Finish your fight or raid first');
      s.ready[seat] = true;
      if (s.game.phase === 'combat') explore(s);
      if (s.ready.every(Boolean)) advance(s);
    },
    draw: turn((c, seat, a) => beginTurn(c, dragon(c.game, seat, a.dragon), one(a.from, ['deck', 'mana']))),
    altitude: turn((c, seat, a) => changeAltitude(c, one(a.delta, [1, -1]))),
    charge: turn((c, seat, a) => charge(c, list(a.cards))),
    effect: fighting((c, seat, a) => playEffect(c, seat, str(a.card), { delta: a.delta === -1 ? -1 : 1 })),
    attack: turn((c, seat, a, s) => {
      declareAttack(c, { type: one(a.type, ['melee', 'magic', 'breath']), target: { unit: dragon(c.game, 1 - seat, a.dragon), who: one(a.who, ['hero', 'dragon']) },
        mana: a.type === 'magic' ? list(a.mana) : [], dragonCard: a.dragonCard === undefined ? undefined : str(a.dragonCard) });
      need(c.entrants[1 - seat].includes(c.attack.target.unit), 'That unit is not in this fight');
      s.log = [];
    }),
    card: fighting((c, seat, a, s) => { // attacker commits face down, defender answers or skips
      need(c.attack, 'No attack is running');
      if (seat === c.active) { need(!s.hold, 'Your card is already down'); need(c.attack.clashes.length < maxSuccess(c) && c.attack.successes < maxSuccess(c), 'No more attack cards'); s.hold = inHand(s, seat, a.card); return; }
      need(s.hold, 'Wait for the attacker');
      const r = clash(c, s.hold, a.card === null ? null : inHand(s, seat, a.card));
      s.log.push(`${r.winner === 'attacker' ? 'Attacker' : 'Defender'} won the clash (${r.reason}).`); s.hold = null;
    }),
    endAttack: turn((c, seat, a, s) => {
      need(c.attack && !s.hold, 'No attack to end');
      endAttack(c);
      if (c.pending) resolveDamage(c, {}).damage.forEach(d => s.log.push(`${d.dealt} ${d.element} damage to ${d.target.who === 'hero' ? d.target.unit.hero.name : d.target.unit.name}.`));
    }),
    endTurn: turn(c => { need(c.unit, 'Draw first'); endTurn(c); }),
    flee: turn(c => declareFlee(c)),
    pursue: fighting((c, seat, a) => { need(seat !== c.active && Array.isArray(a.units), 'Not your choice'); choosePursuers(c, a.units.map(i => dragon(c.game, seat, i))); }),
    chase: fighting((c, seat, a, s) => {
      need(c.flee && c.flee.pursuers && s.chase[seat] === undefined, 'Not now');
      s.chase[seat] = a.dragon === null ? null : int(a.dragon, 2);
      if (s.chase.includes(undefined)) return;
      const side = i => (s.chase[i] === null ? null : { unit: dragon(c.game, i, s.chase[i]) });
      const out = fleeClash(c, side(c.active), side(1 - c.active));
      s.log = [out ? `The chase ends: ${out}.` : 'Ride clash resolved.']; s.chase = [undefined, undefined];
    }),
    seek(s, seat, a) { phase(s.game, 'combat'); need(!s.combat, 'Finish the fights first'); seekReward(s.game, seat, dragon(s.game, seat, a.dragon)); },
    raid(s, seat, a) {
      phase(s.game, 'combat'); need(!s.combat && !s.raids[seat] && !s.ready[seat], 'You cannot raid now');
      const g = s.game, unit = dragon(g, seat, a.dragon);
      if (unit.location === 'attack') {
        const out = empireRaid(g, seat, unit, int(a.duration, 4), g.players[1 - seat].ballistas.map(() => unit), { rng });
        out.shots.forEach(x => s.log.push(`Ballista hit for ${x.melee + (x.elemental || 0)}.`));
        s.raids[seat] = out.raid;
      } else { need(g.locations.explore.rewards, 'No raid here'); s.raids[seat] = startRaid(g, seat, unit, 'deck', rng); }
    },
    raidCard(s, seat, a) {
      phase(s.game, 'combat'); const c = s.raids[seat]; need(c, 'You are not raiding');
      const card = inHand(s, seat, a.card), color = one(a.color, COLORS);
      if (c.unit.location === 'attack') { s.log.push(`Raid result ${finishEmpireRaid(c, { card, essence: color, egg: color })}.`); s.raids[seat] = null; }
      else { s.raidCard[seat] = { card, color }; explore(s); }
    },
    restart(s, seat) {
      need(s.stage === 'play', 'No game to restart');
      s.again = s.again || [false, false]; s.again[seat] = true;
      if (s.again.every(Boolean)) { const rev = s.rev; Object.keys(s).filter(k => k !== 'last').forEach(k => delete s[k]); Object.assign(s, fresh(), { last: s.last, rev }); }
    },
    fly(s, seat, a) {
      need(s.stage === 'play'); phase(s.game, 'fly');
      const units = s.game.players[seat].dragons, to = list(a.orders);
      need(!s.orders[seat] && !s.defend.some(Boolean), 'Your orders are already in');
      need(to.length === units.length, 'Give every dragon an order');
      fly(units.map((d, i) => ({ dragon: { ...d }, to: one(to[i], Object.keys(FLY_COST)) }))); // check on copies
      s.orders[seat] = to;
      if (!s.orders.every(Boolean)) return;
      fly(s.game.players.flatMap((p, i) => p.dragons.map((dragon, k) => ({ dragon, to: s.orders[i][k] }))));
      s.orders = [null, null];
      s.queue = [s.game.first, 1 - s.game.first]; // first buyer decides first
      nextDefender(s);
    },
    defend(s, seat, a) {
      need(s.stage === 'play' && s.defend[seat], 'Nothing to defend');
      need(Array.isArray(a.units) && a.units.length <= 3, 'Bad list');
      defendEmpire(s.game, seat, a.units.map(i => dragon(s.game, seat, i)));
      nextDefender(s);
    },
    setup(s, seat, a) {
      need(s.stage === 'setup' && !s.choices[seat], 'Your choices are already made');
      const offer = s.offers[seat], by = (l, name) => { const x = l.find(y => y.name === str(name)); need(x, 'Not one of your cards'); return x; };
      need(Array.isArray(a.mountains) && a.mountains.length === 2 && a.mountains[0] !== a.mountains[1], 'Choose two mountains');
      s.choices[seat] = { empire: by(offer.empires, a.empire), hero: by(offer.heroes, a.hero), mountains: a.mountains.map(i => offer.mountains[int(i, 2)]) };
      if (s.choices.every(Boolean)) Object.assign(s, { stage: 'draft', seed: crypto.getRandomValues(new Uint32Array(1))[0], picks: [], taken: [[], []] });
    },
    draft(s, seat, a) {
      need(s.stage === 'draft', 'The draft is not running');
      const now = replay(s.seed, s.picks);
      need(now.seat === seat, 'It is not your pick');
      const card = now.options.find(c => c.id === str(a.card));
      need(card, 'That card is not on offer');
      s.picks.push(card.id); s.taken[seat].push(card);
      const next = replay(s.seed, s.picks);
      if (next.done) reset(Object.assign(s, { stage: 'play', game: buildGame(s.choices, next.done) }));
    },
  };

  // ---- What one seat may see: built field by field, so new engine data stays hidden by default ----
  const take = (o, keys) => o && Object.fromEntries(keys.split(' ').filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const sorted = cards => [...cards].sort((a, b) => a.id.localeCompare(b.id));
  const unit = (d, own) => ({
    ...take(d, 'name type kind text img size health maxHealth stamina maxStamina reflexes ride resist altitude location experience abilities damageBonus windWall'),
    hero: take(d.hero, 'name race cls text img health maxHealth command ride raid resist experience bondTokens items abilities'),
    chargeCount: (d.breath || []).length, ...(own && { breath: d.breath || [] }),
  });
  const player = (p, own) => ({
    ...take(p, 'gold ore essence eggs mountains structures ballistas discard burn empire'),
    dragons: p.dragons.map(d => unit(d, own)),
    deckCount: p.deck.length, reserveCount: p.manaDeck.length, handCount: p.hand.length, kingdomCount: p.kingdomHand.length, trainerCount: p.trainer.length,
    ...(own && { hand: p.hand, kingdomHand: p.kingdomHand, clutch: p.clutch, trainer: p.trainer.map(d => unit(d, true)), reserve: sorted(p.manaDeck) }),
  });
  const fight = ({ combat: c, game, hold, where, chase }, seat) => {
    if (!c) return null;
    const idx = (u, i) => game.players[i].dragons.indexOf(u), at = c.attack;
    return { where, active: c.active, unit: c.unit ? idx(c.unit, c.active) : null, units: c.entrants.map((l, i) => l.map(u => idx(u, i)).filter(k => k >= 0)),
      attack: at && { type: at.type, who: at.target.who, target: idx(at.target.unit, 1 - c.active), committed: !!hold,
        clashes: at.clashes.map(k => ({ att: k.att.card, def: k.def && k.def.card })) },
      flee: c.flee && { chosen: !!c.flee.pursuers, sent: chase[seat] !== undefined } };
  };
  const view = (state, seat) => {
    const head = { rev: state.rev, seat, stage: state.stage, again: state.again || [false, false] };
    if (state.stage === 'setup') return structuredClone({ ...head, phase: 'setup', chosen: state.choices.map(Boolean), offer: state.choices[seat] ? null : state.offers[seat] });
    if (state.stage === 'draft') {
      const now = replay(state.seed, state.picks);
      return structuredClone({ ...head, phase: 'setup', pick: state.picks.length, turn: now.seat, options: now.options, taken: state.taken });
    }
    const g = state.game;
    return structuredClone({
      ready: state.ready || [false, false], submitted: (state.orders || [null, null]).map(Boolean), defend: state.defend || [false, false],
      log: state.log || [], raiding: !!(state.raids && state.raids[seat]), sentRaid: !!(state.raidCard && state.raidCard[seat]), fight: fight(state, seat),
      ...head, ...take(g, 'phase round first dominance winner locations claimed'),
      buy: take(g.buy, 'turn first step done note'),
      market: Object.fromEntries(LANES.map(n => [n, { slots: g.market[n].slots, pileTop: laneItem(g.market[n], 3), pileCount: g.market[n].pile.length, deckCount: g.market[n].deck.length }])),
      players: g.players.map((p, i) => player(p, i === seat)),
    });
  };

  // ---- Saving (IndexedDB keeps shared object references intact) ----
  const db = (mode, fn) => new Promise(done => {
    const open = indexedDB.open('dod', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('games');
    open.onerror = () => done();
    open.onsuccess = () => {
      const tx = open.result.transaction('games', mode), req = fn(tx.objectStore('games'));
      tx.oncomplete = () => { open.result.close(); done(req.result); };
      tx.onabort = () => { open.result.close(); done(); };
    };
  });
  let state = null, room = null, ready = Promise.resolve();
  const save = () => { const id = room, data = state; return id && db('readwrite', s => s.put(data, id)); };

  window.Host = {
    open(id) { if (id === room) return ready; room = id; state = null; return (ready = db('readonly', s => s.get(id)).then(v => { state = v || null; })); },
    clear() { const id = room; if (id) db('readwrite', s => s.delete(id)); room = state = null; },
    async ensure() { await ready; if (!state || !state.stage) { state = fresh(); await save(); } },
    buildGame,
    async view(seat) { await ready; return state && view(state, seat); },
    async act(seat, n, name, args) {
      await ready;
      if (!state || !state.stage) return 'The game has not started yet';
      if (!Number.isSafeInteger(n) || n <= state.last[seat]) return 'That move was already received';
      try {
        need(typeof name === 'string' && (Object.hasOwn(ACTIONS, name) || Object.hasOwn(FLOW, name)), 'Unknown move');
        const next = structuredClone(state);
        const a = args && typeof args === 'object' ? args : {};
        const live = () => [next.combat, ...(next.raids || [])].filter(Boolean);
        live().forEach(c => { c.rng = rng; });
        if (next.stage === 'play' && !next.ready) reset(next);
        if (Object.hasOwn(FLOW, name)) FLOW[name](next, seat, a);
        else {
          need(next.stage === 'play', 'Setup is not finished');
          need(!(next.game.phase === 'kingdom' && next.ready[seat]), 'You already finished this phase');
          ACTIONS[name](next.game, seat, a);
          if (next.game.phase === 'buy' && next.game.buy.done) advance(next);
        }
        [next.combat, ...(next.raids || [])].filter(Boolean).forEach(c => { delete c.rng; });
        next.rev += 1; next.last[seat] = n; state = next;
      } catch (e) { return e.constructor === Error ? e.message : 'Move not allowed'; }
      await save();
      return null;
    },
  };
})();
