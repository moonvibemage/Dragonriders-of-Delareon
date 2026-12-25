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
  const reset = s => Object.assign(s, { ready: [false, false], orders: [null, null], defend: [false, false] });
  const advance = s => { nextPhase(s.game, rng); reset(s); };
  const attacked = (g, seat) => g.players[1 - seat].dragons.some(d => d.location === 'attack');
  const settle = s => { // drop defence prompts that no longer apply, then move on
    s.defend = s.defend.map((x, i) => x && attacked(s.game, i));
    if (!s.defend.some(Boolean)) advance(s);
  };
  const FLOW = {
    done(s, seat) {
      need(s.stage === 'play'); phase(s.game, 'kingdom');
      s.ready[seat] = true;
      if (s.ready.every(Boolean)) advance(s);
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
      s.defend = [0, 1].map(i => attacked(s.game, i));
      settle(s);
    },
    defend(s, seat, a) {
      need(s.stage === 'play' && s.defend[seat], 'Nothing to defend');
      need(Array.isArray(a.units) && a.units.length <= 3, 'Bad list');
      defendEmpire(s.game, seat, a.units.map(i => dragon(s.game, seat, i)));
      s.defend[seat] = false;
      settle(s);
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
  const view = (state, seat) => {
    const head = { rev: state.rev, seat, stage: state.stage };
    if (state.stage === 'setup') return structuredClone({ ...head, phase: 'setup', chosen: state.choices.map(Boolean), offer: state.choices[seat] ? null : state.offers[seat] });
    if (state.stage === 'draft') {
      const now = replay(state.seed, state.picks);
      return structuredClone({ ...head, phase: 'setup', pick: state.picks.length, turn: now.seat, options: now.options, taken: state.taken });
    }
    const g = state.game;
    return structuredClone({
      ready: state.ready || [false, false], submitted: (state.orders || [null, null]).map(Boolean), defend: state.defend || [false, false],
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
        if (next.stage === 'play' && !next.ready) reset(next);
        if (Object.hasOwn(FLOW, name)) FLOW[name](next, seat, a);
        else {
          need(next.stage === 'play', 'Setup is not finished');
          need(!(next.game.phase === 'kingdom' && next.ready[seat]), 'You already finished this phase');
          ACTIONS[name](next.game, seat, a);
          if (next.game.phase === 'buy' && next.game.buy.done) advance(next);
        }
        next.rev += 1; next.last[seat] = n; state = next;
      } catch (e) { return e.constructor === Error ? e.message : 'Move not allowed'; }
      await save();
      return null;
    },
  };
})();
