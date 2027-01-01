// The authority. Only Player 1's browser uses it. Every move is parsed, checked and applied to a copy.
(() => {
  const need = (ok, msg = 'Move not allowed') => { if (!ok) throw new Error(msg); };
  const int = (v, max = 99) => { need(Number.isInteger(v) && v >= 0 && v <= max, 'Bad number'); return v; };
  const str = v => { need(typeof v === 'string' && v.length <= 80, 'Bad value'); return v; };
  const one = (v, list) => { need(list.includes(v), 'Bad choice'); return v; };
  const list = v => { if (v == null) return []; need(Array.isArray(v) && v.length <= 40, 'Bad list'); return v.map(str); };
  const pay = v => (v = v || {}, { mana: list(v.mana), eggs: Object.fromEntries(COLORS.map(c => [c, int((v.eggs || {})[c] ?? 0)])), dragons: list(v.dragons) });
  const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  const phase = (g, p) => need(g.phase === p && g.winner === null, `Only in the ${p} phase`);
  const dragon = (g, s, i) => { const d = g.players[s].dragons[int(i, 2)]; need(d, 'No such dragon'); return d; };
  const body = (g, s, a) => { const d = dragon(g, s, a.dragon), b = one(a.who, ['hero', 'dragon']) === 'hero' ? d.hero : d; need(b, 'No hero there'); return b; };
  const kingdom = fn => (g, s, a) => { phase(g, 'kingdom'); fn(g, s, a, g.players[s]); };

  const prep = fn => (g, s, a) => { if (!(g.phase === 'fly' && g.prep && !g.prep[s] && g.winner === null)) phase(g, 'kingdom'); fn(g, s, a, g.players[s]); };
  const ACTIONS = {
    fromReserve: prep((g, s, a, p) => { const i = p.manaDeck.findIndex(x => x.id === str(a.id)); need(i >= 0, 'No such mana card'); p.kingdomHand.push(...p.manaDeck.splice(i, 1)); }),
    prepared: (g, s) => { phase(g, 'fly'); need(g.prep, 'Not preparing'); g.prep[s] = true; },
    chooseEgg: kingdom((g, s, a) => chooseEggMountain(g, s, int(a.index, 9))),
    advanceLane: kingdom((g, s) => advanceEmpireLane(g, s)),
    toReserve: prep((g, s, a, p) => manaToReserve(p, str(a.id))),
    assignHero: prep((g, s, a, p) => assignHero(p, int(a.card), dragon(g, s, a.dragon))),
    equip: prep((g, s, a, p) => { const h = dragon(g, s, a.dragon).hero; need(h, 'No hero there'); equipItem(p, int(a.card), h, a.replace == null ? undefined : int(a.replace, 1)); }),
    learn: (g, s, a) => { phase(g, 'levelup'); learnAbility(g.players[s], int(a.card), body(g, s, a)); },
    deploy: prep((g, s, a, p) => deployFromTrainer(p, int(a.index))),
    hatch: prep((g, s, a, p) => hatch(p, one(a.color, COLORS), { mana: list(a.mana), eggs: int(a.eggs ?? 0), dragons: list(a.dragons), to: one(a.to, ['deploy', 'trainer']), type: a.type == null ? undefined : str(a.type), name: a.name == null ? undefined : str(a.name) })),
    burnMana: kingdom((g, s, a, p) => burnForMana(p, one(a.color, COLORS), { mana: list(a.mana), essence: int(a.essence ?? 0), size: int(a.size ?? 2), eggs: int(a.eggs ?? 0), dragons: list(a.dragons) })),
    buyAdvance: (g, s, a) => { phase(g, 'buy'); buyAdvance(g.buy, s, one(a.lane, LANES)); },
    buy: (g, s, a) => {
      phase(g, 'buy');
      const type = one(a.type, ['buy', 'upgradeStructure', 'upgradeBallista', 'upgradeMountain', 'ammo', 'buyBallista', 'skip']), m = { type };
      if (type === 'buy') Object.assign(m, { lane: one(a.lane, LANES), slot: int(a.slot, 3) });
      else if (type !== 'skip' && type !== 'buyBallista') m.index = int(a.index);
      if (a.replace != null) m.replace = int(a.replace, 2);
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
      const id = ids[k++]; // read once: advancing inside findIndex broke options 2 and 3
      return options.findIndex(c => c.id === id);
    };
    try { const r = runDraft(seeded(seed), [chooser(0), chooser(1)]); return { done: r.picks, first: r.first }; }
    catch (e) { if (e.pending) return e.pending; throw e; }
  }
  const fresh = () => {
    const a = startOptions(rng), b = startOptions(rng, a);
    return { stage: 'setup', rev: 1, last: [0, 0], offers: [a, b], choices: [null, null] };
  };
  const buildGame = (choices, decks, first) => newGame(choices.map((c, i) => setupPlayer({ ...c, deck: decks[i] }, rng)), rng, first);
  const reset = s => Object.assign(s, { clashAsk: null, copy: null, veil: false, ready: [false, false], orders: [null, null], defend: [false, false], raids: [null, null], raid: null, riders: [null, null], combat: null, structs: null, step: null, aim: null, peek: [null, null], rewards: [], fights: [], hold: null, chase: [undefined, undefined] });
  const advance = s => { nextPhase(s.game, rng); reset(s); if (s.game.phase === 'combat') begin(s); };
  const at = (g, seat, loc) => g.players[seat].dragons.filter(d => d.location === loc && d.health > 0);
  function begin(s) {
    s.log = [];
    s.fights = [...contestedLocations(s.game), ...[0, 1].filter(i => empireCombat(s.game, i)).map(i => `raid on Player ${2 - i}`)];
    nextFight(s);
  }
  const sidesAt = (s, where) => { const m = where.match(/Player (\d)/); return m ? empireCombat(s.game, 2 - Number(m[1])) : [at(s.game, 0, where), at(s.game, 1, where)]; };
  // Both players first choose whether the vanguard or the top card goes into the command clash.
  function startFight(s, where, sides, copies) {
    placeVanguards(s.game, rng);
    s.clashAsk = { where, copies, use: [null, null] };
  }
  function openFight(s, where, sides, copies, use) {
    s.combat = createCombat(s.game, sides, copies, rng, use); s.where = where;
    s.game.players.forEach((p, i) => show(s, i, p.deck[0]));
  }
  function nextFight(s) {
    s.clashAsk = null; s.pause = null; s.combat = null; s.step = null; s.hold = null; s.veil = false; s.chase = [undefined, undefined];
    while (s.fights.length && s.game.winner === null) {
      const where = s.fights.shift(), sides = sidesAt(s, where);
      if (!(sides && sides.every(l => l.length))) continue;
      // Fauxas picks its talent before the command clash
      const seat = sides.findIndex(l => l.some(d => d.name === 'Fauxas'));
      if (seat >= 0) s.copy = { seat, where, options: sides.flat().filter(d => d.name !== 'Fauxas').map(d => d.name) };
      else startFight(s, where, sides, {});
      return;
    }
    // location rewards that need no choice
    const g = s.game, loc = g.locations;
    [g.first, 1 - g.first].forEach(i => { const u = at(g, i, 'mountain')[0]; if (u && !g.claimed[`${i}:mountain`]) mountainReward(g, i, u); });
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
  const turn = fn => fighting((c, seat, a, s) => { need(c.active === seat && !c.flee, 'It is not your turn'); need(!(c.unit && c.turn.left), 'Draw your cards first'); need(!c.owed, 'Your opponent is choosing a discard'); fn(c, seat, a, s); });
  const inHand = (s, seat, id) => { const x = s.game.players[seat].hand.find(y => y.id === str(id)); need(x && !x.mana, 'Choose a battle card from your hand'); return x.id; };
  const battle = (s, seat, id) => { const v = s.game.players[seat].vanguard; return v && !v.mana && v.id === id ? id : inHand(s, seat, id); };
  // the vanguard passes through the hand only at the moment it is played
  const pull = (c, seat, id) => { const p = c.game.players[seat]; if (p.vanguard && p.vanguard.id === id) { p.hand.push(p.vanguard); p.vanguard = null; } return id; };
  // Explore raid: each player picks a rider, then one shared RaidSession runs on the combat screen.
  const riderUnits = (g, i) => (g.claimed[`${i}:explore`] ? [] : at(g, i, 'explore').filter(u => u.hero && u.hero.health > 0));
  function startSession(s) {
    const g = s.game;
    if (s.raid || !s.riders || !g.locations.explore.rewards) return;
    if ([0, 1].some(i => s.riders[i] === null && !s.ready[i] && riderUnits(g, i).length)) return;
    const riders = [0, 1].filter(i => s.riders[i] !== null).map(i => ({ player: i, unit: dragon(g, i, s.riders[i]) }));
    if (!riders.length) return;
    s.raid = new RaidSession(g, riders, { rng });
    s.riders = [null, null];
  }
  const raiding = fn => (s, seat, a) => { phase(s.game, 'combat'); need(s.raid, 'There is no raid now'); fn(s.raid, seat, a, s); };
  const nextDefender = s => {
    s.defend = [false, false];
    while (s.queue.length) {
      const i = s.queue.shift();
      if (attacked(s.game, i) && s.game.players[i].dragons.some(d => d.location !== 'defend' && (d.location === 'rest' || d.stamina > 0))) { s.defend[i] = true; return; }
    }
    advance(s);
  };
  const attacked = (g, seat) => g.players[1 - seat].dragons.some(d => d.location === 'attack');
  // ---- Battle log: written from what actually changed, using public information only ----
  const who = i => `Player ${i + 1}`;
  const WORDS = { chooseEgg: 'drew a mountain egg', ability: 'used an ability', copy: 'chose a talent for Fauxas', showCard: 'showed a card', searchTake: 'searched their deck', arrange: 'looked at the top of their deck', drawOne: 'drew a card', draw: 'started a turn', charge: 'charged the breath', flee: 'declared flee', endTurn: 'ended the turn', reflexDraw: 'drew a reflex card', finishDraw: 'finished drawing', endAttack: 'ended the attack', heroTalent: 'used a hero talent', dragonTalent: 'used a dragon talent' };
  function journal(was, s, seat, name, a) {
    const out = [], c = s.combat || was.combat, g = s.game;
    if (WORDS[name]) out.push(`${who(seat)} ${WORDS[name]}.`);
    if (name === 'effect') out.push(`${who(seat)} played ${[...was.game.players[seat].hand, was.game.players[seat].vanguard].find(x => x && x.id === a.card).name} as an effect.`);
    if (name === 'attack') out.push(`${who(seat)}: ${c.unit.name} makes a ${a.type} attack on ${a.who === 'hero' ? c.attack.target.unit.hero.name : c.attack.target.unit.name}.`);
    if (name === 'card' && s.hold) out.push(`${who(seat)} played an attack card face down.`);
    const k = s.combat && s.combat.attack && s.combat.attack.clashes, before = was.combat && was.combat.attack ? was.combat.attack.clashes.length : 0;
    if (k && k.length > before) {
      const x = k[k.length - 1];
      out.push(x.faceDown ? `Revealed: a face-down attack against defence ${x.def ? x.def.card.name : 'no card'}.` : `Revealed: ${clashLine(x.att, x.def, s.combat.attack.type)}`);
    }
    if (s.log !== was.log && JSON.stringify(s.log) !== JSON.stringify(was.log)) out.push(...(s.log || []).filter(l => !l.includes(' won the ')));
    g.players.forEach((p, i) => {
      const old = was.game.players[i], left = old.discard.map(x => x.id);
      const gone = p.discard.filter(x => { const n = left.indexOf(x.id); if (n < 0) return true; left.splice(n, 1); return false; });
      if (p.deck.length > old.deck.length && p.discard.length < old.discard.length) out.push(`${who(i)}’s deck was reshuffled.`);
      if (gone.length) out.push(`${who(i)} discarded: ${gone.map(x => x.name).join(', ')}.`);
      old.dragons.forEach((d, n) => {
        const now = p.dragons.find(x => x.name === d.name);
        if (!now) return out.push(`${d.name} died.`);
        if (now.health < d.health) out.push(`${d.name} lost ${d.health - now.health} health (${who(seat)}: ${name}).`);
        if (now.stamina < d.stamina) out.push(`${d.name} lost ${d.stamina - now.stamina} stamina (${p.deck.length > old.deck.length && p.discard.length < old.discard.length ? 'deck reshuffled' : name}).`);
        if (d.hero && (!now.hero || now.hero.health < d.hero.health)) out.push(`${d.hero.name} ${now.hero ? `lost ${d.hero.health - now.hero.health} health` : 'died'} (${who(seat)}: ${name}).`);
      });
    });
    if (s.combat) out.unshift(...(s.combat.log || []).slice(was.combat && was.where === s.where ? (was.combat.log || []).length : 0));
    if (s.raid) out.push(...s.raid.log.slice(was.raid ? was.raid.log.length : 0).filter(l => l.only === undefined).map(l => l.text));
    s.journal = [...(s.journal || []), ...out].slice(-100);
  }

  // what a location just gave: the difference made by this action
  function gains(was, s, name) {
    const g = s.game, old = was.game;
    if (g.phase !== 'combat') return;
    const keys = Object.keys(g.claimed).filter(k => g.claimed[k] && !(old.phase === 'combat' && old.claimed[k])).map(k => k.split(':'));
    if (name === 'claimRaid' && s.raid) keys.push([String(s.raid.winner), 'explore']);
    keys.forEach(([i, loc]) => {
      const p = g.players[i], q = old.players[i];
      if (name === 'finishRaid') return;
      const got = [];
      const more = (n, label) => { if (n > 0) got.push(`${n} ${label}`); };
      more(p.gold - q.gold, 'gold');
      COLORS.forEach(c => { more(p.essence[c] - q.essence[c], `${c} essence`); more(p.eggs[c] - q.eggs[c], `${c} egg`); });
      if (loc === 'seek') p.dragons.forEach(d => { const o = q.dragons.find(x => x.name === d.name); if (o) { more(d.experience - o.experience, `XP for ${d.name}`); more(d.stamina - o.stamina, `stamina for ${d.name}`); } });
      more((g.dominance - old.dominance) * (+i ? -1 : 1), 'dominance');
      const all = x => [...x.kingdomHand, ...x.structures, ...x.ballistas, ...x.deck];
      if (loc === 'explore') more(all(p).length - all(q).length, 'new card(s)');
      if (got.length) s.rewards = [...(s.rewards || []), `Player ${+i + 1}, ${loc}: ${got.join(', ')}.`];
    });
  }
  // the last card each player turned over from the top of their deck
  const show = (s, i, card) => { if (card) { s.revealed = s.revealed || [null, null]; s.revealed[i] = { name: card.name, img: card.img }; } };
  function applyDamage(c, s, a, before = []) {
      const seat = 1 - c.active, out = resolveDamage(c, { spread: s.picks.map(i => c.pending.spreadOptions[i]), bloodBoil: s.boil, vanguard: a.vanguard === true, resist: a.resist !== false, bond: !!a.bond });
      const hits = out.damage, guard = out.guard.map(x => x.name);
      show(s, seat, out.guard[out.guard.length - 1]);
      s.step = null;
      s.log = [...before, a.auto ? 'No resistance applies.' : a.resist === false ? 'The defender did not resist.' : !guard.length ? 'No resist card was needed.' : `Revealed to resist: ${guard.join(', ')}.`, ...(a.bond ? ['A bond token combined the resistances.'] : []),
        ...hits.map(d => `${d.target.who === 'hero' && d.target.unit.hero ? d.target.unit.hero.name : d.target.unit.name} takes ${d.dealt} ${d.element} damage (${d.amount} dealt, ${d.amount - d.dealt} resisted${a.resist === false ? '' : d.max ? ', max resistance' : ', min resistance'}).`)];
  }
  function toResist(c, s) {
    s.step = 'resist';
    const p = c.pending, partner = p.spreadLimit ? p.spreadOptions.find(o => o.unit === p.at.target.unit) : null;
    const spread = [...new Set([partner, ...s.picks.map(i => p.spreadOptions[i])].filter(Boolean))];
    if (!canResist(c, spread)) applyDamage(c, s, { resist: false, auto: true }, s.log);
  }
  function finishAttack(c, s) {
    const { att, def, vanguard } = s.structs; s.structs = null;
    const type = c.attack.type, veiled = !!(c.attack.clashes[0] && c.attack.clashes[0].faceDown);
    const r = endAttack(c, { vanguard, chooseAttacker: () => att.shift() || [], chooseDefender: () => def.shift() || [] });
    const flipped = veiled ? [`Face-down card flipped: ${clashLine(r.clashes[0].att, r.clashes[0].def, type)}`] : [];
    s.log = [...flipped, ...r.lines, ...(r.revealed.length ? [`Revealed as damage: ${r.revealed.map(x => x.dmg ? `${x.name} (melee: ${x.dmg.melee}, magic: ${x.dmg.magic}, breath: ${x.dmg.breath})` : x.name).join(', ')}.`] : [])];
    if (r.revealed.length) show(s, c.active, r.revealed[r.revealed.length - 1]);
    if (c.pending) { s.picks = []; s.boil = undefined; if ((r.spreadLimit && r.spreadOptions.length) || dragonRank(c.unit, 'bloodboil')) s.step = 'spread'; else toResist(c, s); }
  }
  const canRespond = (c, i) => {
    const at = c.attack, mine = i === c.active, u = mine ? c.unit : at.target.unit;
    if (!at.clashes.length || !c.entrants[i].includes(u)) return false;
    const swap = has(u, mine ? 'Maleoron' : 'Gelaynn') && u.stamina > 0 && !(c.turn.talent || {})[u.name] && (!mine || at.type === 'melee')
      && at.clashes.some(k => k[mine ? 'att' : 'def']) && c.game.players[i].hand.some(x => !x.mana);
    return swap || (mine && at.type === 'melee' && !!rank(u, 'charge') && !c.turn.hero);
  };
  function resolveAttack(c, s, vanguard) {
      const queue = [['att', c.active], ['def', 1 - c.active]].flatMap(([key, i]) => c.game.players[i].structures.flatMap(st => {
        const d = STRUCTURES.find(x => x.id === st.id), eligible = c.attack.clashes.map((k, n) => (k[key] ? n : -1)).filter(n => n >= 0);
        return d && d.kind === 'bonus' && structureReady(st, c.game.players[i].played) && d.bonus !== (key === 'att' ? 'shield' : 'sword') && eligible.length
          ? [{ seat: i, key, name: d.name, level: st.level, eligible }] : [];
      }));
      s.structs = { queue, att: [], def: [], vanguard };
      if (!queue.length) finishAttack(c, s);
  }
  const drawEngine = draw; // FLOW.draw shadows the engine's name
  // Joust Champions get two cards to look at; this reshuffles first if the deck is short.
  const jousts = c => { if (c.flee && c.flee.pursuers) [...c.flee.fleers, ...c.flee.pursuers].forEach(u => joustReveal(c, u)); };
  const FLOW = {
    discard: fighting((c, seat, a) => {
      need(c.owed && seat !== c.active, 'Nothing to discard');
      const p = c.game.players[seat], i = p.hand.findIndex(x => x.id === str(a.card));
      need(i >= 0, 'Choose a card from your hand');
      p.discard.push(...p.hand.splice(i, 1)); c.owed = Math.min(c.owed - 1, p.hand.length);
    }),
    // pause before an attack resolves, only when someone can still respond
    proceed: fighting((c, seat, a, s) => {
      need(s.pause && s.pause.seats.includes(seat), 'Nothing to confirm');
      s.pause.seats = s.pause.seats.filter(x => x !== seat);
      if (!s.pause.seats.length) { const v = s.pause.vanguard; s.pause = null; resolveAttack(c, s, v); }
    }),
    heroTalent: fighting((c, seat, a) => useHeroTalent(c, seat, dragon(c.game, seat, a.dragon), { card: str(a.card), take: a.take, burnItem: a.burnItem })),
    dragonTalent: fighting((c, seat, a, s) => need(!s.structs, 'The attack has already ended') || useTalent(c, seat, dragon(c.game, seat, a.dragon), { card: a.card == null ? undefined : str(a.card), clash: a.clash != null ? int(a.clash, 3) : c.attack ? c.attack.clashes.length - 1 : 0 })),
    searchTake: fighting((c, seat, a) => searchTake(c, seat, str(a.card))),
    arrange: fighting((c, seat, a) => arrangeTop(c, seat, { top: (Array.isArray(a.top) ? a.top : []).map(i => int(i, 1)), bottom: (Array.isArray(a.bottom) ? a.bottom : []).map(i => int(i, 1)) })),
    showCard: fighting((c, seat, a, s) => show(s, seat, showCard(c, seat, str(a.card)))),
    vanguardClash(s, seat, a) {
      const q = s.clashAsk; need(q && q.use[seat] === null, 'Nothing to choose');
      q.use[seat] = a.use === true;
      if (q.use.includes(null)) return;
      s.clashAsk = null;
      openFight(s, q.where, sidesAt(s, q.where), q.copies, q.use);
    },
    setVanguard: fighting((c, seat, a) => setVanguard(c, seat, str(a.card))),
    copy(s, seat, a) {
      need(s.copy && s.copy.seat === seat && s.game.winner === null, 'No talent to choose');
      const name = a.name == null ? null : one(a.name, s.copy.options), where = s.copy.where;
      s.copy = null;
      startFight(s, where, sidesAt(s, where), { [seat]: name });
    },
    done(s, seat) {
      need(s.stage === 'play' && ['kingdom', 'combat', 'levelup'].includes(s.game.phase) && s.game.winner === null, 'Not now');
      need(!eggPending(s.game, seat), 'Choose a mountain for your egg first');
      need(!s.combat && !s.clashAsk && !s.copy && !s.raids[seat] && !s.aim && !(s.riders && s.riders[seat] !== null) && !(s.raid && s.raid.riders.some(r => r.player === seat)), 'Finish your fight or raid first');
      s.ready[seat] = true;
      if (s.game.phase === 'combat') startSession(s);
      if (s.ready.every(Boolean)) advance(s);
    },
    draw: turn((c, seat, a) => { need(!c.unit, 'Turn already started'); beginTurn(c, dragon(c.game, seat, a.dragon), 'manual'); }),
    drawOne: fighting((c, seat, a) => {
      need(c.active === seat && c.unit && c.turn.left, 'Nothing to draw');
      const p = c.game.players[seat], card = drawEngine(p, one(a.from, ['deck', 'mana']), rng);
      if (card) { p.hand.push(card); c.turn.command.push(card.id); }
      c.turn.left = card ? c.turn.left - 1 : 0;
    }),
    finishDraw: fighting((c, seat) => {
      if (c.turn.reflex && c.turn.reflex.left && c.turn.reflex.seat === seat) c.turn.reflex.left = 0;
      else { need(c.active === seat && c.unit && c.turn.left, 'Nothing to finish'); c.turn.left = 0; }
    }),
    reflexDraw: fighting((c, seat, a) => {
      const r = c.turn.reflex;
      need(r && r.left && r.seat === seat, 'Nothing to draw');
      const p = c.game.players[seat], card = drawEngine(p, one(a.from, ['deck', 'mana']), rng);
      if (card) p.hand.push(card);
      r.left = card ? r.left - 1 : 0;
    }),
    ability: fighting((c, seat, a) => {
      const u = dragon(c.game, seat, a.dragon), id = str(a.slug), info = ABILITIES.find(x => x.id === id);
      const own = [...(u.abilities || []), ...((u.hero && u.hero.abilities) || [])].find(x => x.id === id);
      need(info && own, 'Not learned');
      const t = a.target === undefined ? null : dragon(c.game, a.own ? seat : 1 - seat, a.target);
      const who = a.who === 'hero' ? 'hero' : 'dragon', card = a.card == null ? undefined : str(a.card), mana = list(a.mana);
      const hit = t ? [{ unit: t, who, amount: info.heal && info.heal[own.level - 1] }] : [], delta = a.delta === -1 ? -1 : 1;
      if (info.dragon) return useDragonAbility(c, seat, u, id.slice(14), { dragonCard: card, card, mana, delta, target: t, targets: hit });
      need(c.active === seat && c.unit === u, 'Only on your turn');
      castAbility(c, id.slice(8), { defenderDraw: 'manual', classCard: card, mana, target: t && { unit: t, who }, targets: info.type === 'windwall' ? [t] : hit,
        clashes: c.attack ? c.attack.clashes.map((_, i) => i).slice(0, own.level) : [] });
    }),
    spread: turn((c, seat, a, s) => {
      need(s.step === 'spread' && c.pending, 'No targets to choose');
      s.picks = (Array.isArray(a.picks) ? a.picks : []).map(i => int(i, 9));
      need(s.picks.length <= c.pending.spreadLimit && s.picks.every(i => c.pending.spreadOptions[i]), 'Illegal targets');
      s.boil = a.boil == null ? undefined : str(a.boil); toResist(c, s);
    }),
    resist: fighting((c, seat, a, s) => {
      need(s.step === 'resist' && c.pending && seat !== c.active, 'Not your choice');
      applyDamage(c, s, a);
    }),
    aim(s, seat, a) {
      const m = s.aim; need(m && seat !== m.seat && Array.isArray(a.targets), 'Nothing to aim');
      const g = s.game, targets = a.targets.map(i => dragon(g, m.seat, i));
      need(targets.every(t => t.location === 'attack'), 'Aim at a raiding dragon');
      const out = empireRaid(g, m.seat, dragon(g, m.seat, m.unit), m.duration, targets, { rng });
      s.log = out.shots.map(x => `Ballista reveals ${x.ammoCard || 'nothing'}: ${x.melee + (x.elemental || 0)} damage.`);
      s.raids[m.seat] = out.raid; s.aim = null;
    },
    peek(s, seat, a) { phase(s.game, 'combat'); need(!s.combat && !s.copy && at(s.game, seat, 'seek').length && !s.game.claimed[`${seat}:seek`] && s.game.locations.seek.reward.reorder, 'Nothing to look at'); s.peek = s.peek || [null, null]; s.peek[seat] = s.peek[seat] || one(a.lane, LANES); },
    altitude: turn((c, seat, a) => changeAltitude(c, one(a.delta, [1, -1]))),
    charge: turn((c, seat, a) => charge(c, list(a.cards))),
    effect: fighting((c, seat, a) => playEffect(c, seat, pull(c, seat, str(a.card)), { delta: a.delta === -1 ? -1 : 1 })),
    attack: turn((c, seat, a, s) => {
      declareAttack(c, { type: one(a.type, ['melee', 'breath']), target: { unit: dragon(c.game, 1 - seat, a.dragon), who: one(a.who, ['hero', 'dragon']) },
        defenderDraw: 'manual', dragonCard: a.dragonCard == null ? undefined : str(a.dragonCard) });
      need(c.entrants[1 - seat].includes(c.attack.target.unit), 'That unit is not in this fight');
      s.log = [];
    }),
    card: fighting((c, seat, a, s) => { // attacker commits face down, defender answers or skips
      need(c.attack && !s.structs && !s.pause, 'No attack is running');
      if (seat === c.active) { need(!s.hold, 'Your card is already down'); need(c.attack.clashes.length < maxSuccess(c) && c.attack.successes < maxSuccess(c), 'No more attack cards'); need(!showPending(c), 'Your opponent must show a card first'); s.hold = battle(s, seat, a.card); s.veil = a.hidden === true && has(c.unit, 'Sphixas') && c.attack.type === 'melee' && !c.attack.clashes.length; return; }
      need(!(c.turn.reflex && c.turn.reflex.left), 'Finish drawing first');
      need(s.hold, 'Wait for the attacker');
      const r = clash(c, pull(c, c.active, s.hold), a.card === null ? null : pull(c, seat, battle(s, seat, a.card)), { faceDown: s.veil });
      if (!s.veil) s.log.push(`${r.winner === 'attacker' ? 'Attacker' : 'Defender'} won the clash (${r.reason}).`);
      s.hold = null; s.veil = false;
    }),
    endAttack: turn((c, seat, a, s) => {
      need(c.attack && !s.hold && !s.structs && !s.pause, 'No attack to end');
      need(!showPending(c), 'Your opponent must show a card first');
      need(!(c.turn.reflex && c.turn.reflex.left), 'The defender is still drawing');
      const seats = [0, 1].filter(i => canRespond(c, i)), vanguard = a.vanguard === true;
      if (seats.length) s.pause = { seats, vanguard }; else resolveAttack(c, s, vanguard);
    }),
    structure: fighting((c, seat, a, s) => {
      const q = s.structs && s.structs.queue[0];
      need(q && q.seat === seat && Array.isArray(a.picks), 'Not your structure');
      const picks = [...new Set(a.picks)];
      need(picks.length <= q.level && picks.every(n => q.eligible.includes(n)), 'Illegal targets');
      s.structs[q.key].push(picks); s.structs.queue.shift();
      s.log = [`Player ${seat + 1} uses ${q.name} on ${picks.length} card(s).`];
      if (!s.structs.queue.length) finishAttack(c, s);
    }),
    endTurn: turn(c => { need(c.unit, 'Draw first'); endTurn(c); }),
    flee: turn(c => declareFlee(c)),
    pursue: fighting((c, seat, a) => { need(seat !== c.active && Array.isArray(a.units), 'Not your choice'); choosePursuers(c, a.units.map(i => dragon(c.game, seat, i))); jousts(c); }),
    chase: fighting((c, seat, a, s) => {
      need(c.flee && c.flee.pursuers && s.chase[seat] === undefined, 'Not now');
      s.chase[seat] = a.dragon === null ? null : { n: int(a.dragon, 2), extra: a.extra === true, vanguard: a.vanguard === true };
      if (s.chase.includes(undefined)) return;
      const side = i => (s.chase[i] === null ? null : { unit: dragon(c.game, i, s.chase[i].n), extra: s.chase[i].extra, vanguard: s.chase[i].vanguard });
      [0, 1].forEach(i => { if (s.chase[i] !== null) show(s, i, (s.chase[i].vanguard && c.game.players[i].vanguard) || c.game.players[i].deck[s.chase[i].extra ? 1 : 0]); });
      const out = fleeClash(c, side(c.active), side(1 - c.active));
      s.log = [out ? `The chase ends: ${out}.` : 'Ride clash resolved.', c.rideText]; s.chase = [undefined, undefined]; jousts(c);
    }),
    seek(s, seat, a) { phase(s.game, 'combat'); need(!s.combat && !s.copy, 'Finish the fights first'); const lane = s.peek && s.peek[seat]; seekReward(s.game, seat, dragon(s.game, seat, a.dragon), lane ? { lane, order: a.order } : {}); },
    raid(s, seat, a) {
      phase(s.game, 'combat'); need(!s.combat && !s.copy && !s.raids[seat] && !s.ready[seat], 'You cannot raid now');
      const g = s.game, unit = dragon(g, seat, a.dragon);
      need(!s.aim, 'Ballistas are being aimed');
      if (unit.location === 'attack' && g.players[1 - seat].ballistas.length) {
        need(unit.raided !== g.round, 'Already raided');
        s.aim = { seat, unit: int(a.dragon, 2), duration: int(a.duration, 4) };
      } else if (unit.location === 'attack') {
        const out = empireRaid(g, seat, unit, int(a.duration, 4), g.players[1 - seat].ballistas.map(() => unit), { rng });
        out.shots.forEach(x => s.log.push(`Ballista hit for ${x.melee + (x.elemental || 0)}.`));
        s.raids[seat] = out.raid;
      } else {
        need(g.locations.explore.rewards, 'No raid here');
        need(!s.raid && riderUnits(g, seat).includes(unit), 'This unit cannot raid now');
        s.riders = s.riders || [null, null];
        s.riders[seat] = int(a.dragon, 2);
        startSession(s);
      }
    },
    raidCard(s, seat, a) {
      phase(s.game, 'combat'); const c = s.raids[seat]; need(c, 'You are not raiding');
      const card = inHand(s, seat, a.card), color = one(a.color, COLORS);
      s.log.push(`Raid result ${finishEmpireRaid(c, { card, essence: color, egg: color })}.`); s.raids[seat] = null;
    },
    raidEffect: raiding((r, seat, a) => r.playEffect(seat, str(a.card))),
    raidTalent: raiding((r, seat, a) => r.heroTalent(seat, { card: str(a.card), take: a.take, burnItem: a.burnItem })),
    riderCard: raiding((r, seat, a, s) => {
      r.playRaidCard(seat, a.card === null ? null : str(a.card));
      r.riders.forEach(x => { if (x.card && x.card.id) show(s, x.player, x.card); });
    }),
    claimRaid: raiding((r, seat, a) => {
      const row = r.reward || {}, color = one(a.color, COLORS), pick = a.pick === 'symbol' ? 'symbol' : 'resource';
      r.claim(seat, { pick, replace: a.replace == null ? 0 : int(a.replace, 2),
        colors: Array(row.either && pick === 'symbol' ? 0 : row.essence || 0).fill(color),
        lanes: [a.lane, a.lane2].slice(0, row.picks || 0).map(l => (row.lanes.includes(l) ? l : row.lanes[0])) });
    }),
    finishRaid: raiding((r, seat, a, s) => { r.finish(seat); s.raid = null; startSession(s); }),
    restart(s, seat) {
      need(s.stage === 'play', 'No game to restart');
      s.again = s.again || [false, false]; s.again[seat] = true;
      if (s.again.every(Boolean)) { const rev = s.rev; Object.keys(s).filter(k => k !== 'last' && k !== 'debug').forEach(k => delete s[k]); Object.assign(s, fresh(), { last: s.last, rev }); }
    },
    fly(s, seat, a) {
      need(s.stage === 'play'); phase(s.game, 'fly');
      const units = s.game.players[seat].dragons, to = list(a.orders);
      need(!s.game.prep || s.game.prep.every(Boolean), 'Finish preparing units first');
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
      need(s.taken[seat].length < 6, 'You already have 6 battle cards');
      const now = replay(s.seed, s.picks);
      need(now.seat === seat, 'It is not your pick');
      const card = now.options.find(c => c.id === str(a.card));
      need(card, 'That card is not on offer');
      s.picks.push(card.id); s.taken[seat].push(card);
      const next = replay(s.seed, s.picks);
      if (next.done) reset(Object.assign(s, { stage: 'play', game: buildGame(s.choices, s.taken, next.first) }));
    },
  };

  // ---- Debug moves (host screen only) ----
  const anyOf = a => pick(a, rng);
  function forceNext(s) {
    if (s.stage === 'setup') return [0, 1].filter(i => !s.choices[i]).forEach(i => FLOW.setup(s, i, {
      empire: anyOf(s.offers[i].empires).name, hero: anyOf(s.offers[i].heroes).name, mountains: shuffle([0, 1, 2], rng).slice(0, 2) }));
    if (s.stage === 'draft') { while (s.stage === 'draft') { const now = replay(s.seed, s.picks); FLOW.draft(s, now.seat, { card: anyOf(now.options).id }); } return; }
    const g = s.game;
    need(g.winner === null, 'The game is over');
    if (g.phase === 'kingdom') [0, 1].forEach(i => { if (eggPending(g, i)) {
      const usable = g.players[i].mountains.map((m, k) => (g.eggSupply[mountainColor(m)].length ? k : -1)).filter(k => k >= 0);
      chooseEggMountain(g, i, anyOf(usable)); } });
    if (g.phase === 'buy') { while (g.buy.step === 'advance') buyAdvance(g.buy, g.buy.turn, anyOf(LANES)); g.buy.done = true; }
    if (g.phase === 'fly') { g.prep = [true, true]; // random legal orders and defenders; this moves on to combat by itself
      if (!s.defend.some(Boolean)) [0, 1].filter(i => !s.orders[i]).forEach(i => FLOW.fly(s, i, { orders: g.players[i].dragons.map(d =>
        anyOf(Object.keys(FLY_COST).filter(to => to === 'rest' || (d.hero && d.stamina > 0 && d.stamina >= FLY_COST[to])))) }));
      while (s.defend.some(Boolean)) {
        const i = s.defend.indexOf(true);
        FLOW.defend(s, i, { units: g.players[i].dragons.map((d, k) => (d.location !== 'defend' && (d.location === 'rest' || d.stamina > 0) && rng() < 0.5 ? k : -1)).filter(k => k >= 0) });
      }
      return;
    }
    if (g.phase === 'combat') { // fights and raids are skipped, not played out
      const c = s.combat, unrewarded = c || s.clashAsk || s.copy || s.fights.length;
      if (c) {
        if (c.flee) { (c.flee.shown || []).forEach((cards, i) => g.players[i].deck.unshift(...cards.splice(0))); c.flee = null; }
        finishCombat(c);
      }
      s.combat = null; s.clashAsk = null; s.copy = null; s.fights = [];
      if (unrewarded) nextFight(s);
      g.players.forEach((p, i) => {
        recoverCards(p, rng);
        const here = at(g, i, 'seek');
        if (g.winner === null && here.length && !g.claimed[`${i}:seek`]) seekReward(g, i, anyOf(here), {});
      });
    }
    if (g.winner === null) advance(s);
  }
  const DEBUG = { debugNext: forceNext, debugAdd: (s, seat, a) => Debug.add(s, seat, a) };

  // ---- What one seat may see: built field by field, so new engine data stays hidden by default ----
  const take = (o, keys) => o && Object.fromEntries(keys.split(' ').filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const sorted = cards => [...cards].sort((a, b) => a.id.localeCompare(b.id));
  const unit = (d, own) => ({
    ...take(d, 'name type kind text img size health maxHealth stamina maxStamina reflexes ride resist altitude location experience abilities damageBonus windWall copied'),
    hero: take(d.hero, 'name race cls text img health maxHealth command ride raid resist experience bondTokens items abilities'),
    chargeCount: (d.breath || []).length, ...(own && { breath: d.breath || [] }),
  });
  const player = (p, own, phase) => ({
    ...take(p, 'gold ore essence eggs mountains structures ballistas discard burn empire vanguard'),
    dragons: p.dragons.map(d => unit(d, own)),
    deckCount: p.deck.length, reserveCount: p.manaDeck.length, handCount: p.hand.length, kingdomCount: p.kingdomHand.length + COLORS.reduce((n, c) => n + p.eggs[c], 0), trainerCount: p.trainer.length,
    ...(own && { hand: p.hand, kingdomHand: p.kingdomHand, clutch: p.clutch, trainer: p.trainer.map(d => unit(d, true)), reserve: sorted(p.manaDeck), eggCards: eggCards(p) }),
    ...(own && { deck: sorted(p.deck) }), // sorted: the draw order stays hidden
  });
  const fight = ({ combat: c, game, hold, where, chase }, seat) => {
    if (!c) return null;
    const idx = (u, i) => game.players[i].dragons.indexOf(u), at = c.attack;
    // Sphixas: the defender does not see a face-down attack until the attack ends
    const pair = k => { const hidden = !!(at && k.faceDown && seat !== c.active); return { att: hidden ? null : k.att.card, def: k.def && k.def.card, ...(hidden && { hidden }) }; };
    const shown = at || (c.pending && c.pending.at);
    return { where, active: c.active, held: seat === c.active ? hold || null : null, table: shown ? shown.clashes.map(pair) : [], unit: c.unit ? idx(c.unit, c.active) : null, units: c.entrants.map((l, i) => l.map(u => idx(u, i)).filter(k => k >= 0)),
      attack: at && { type: at.type, who: at.target.who, target: idx(at.target.unit, 1 - c.active), committed: !!hold,
        clashes: at.clashes.map(pair) },
      mustShow: showPending(c),
      search: c.turn.search && c.turn.search.seat === seat ? sorted(searchCards(c)) : null,
      look: c.turn.look && c.turn.look.seat === seat ? lookCards(c) : null,
      flee: c.flee && { chosen: !!c.flee.pursuers, sent: chase[seat] !== undefined,
        joust: Object.fromEntries(c.entrants[seat].filter(u => rank(u, 'joustchamp')).map(u => [idx(u, seat), game.players[seat].deck.slice(0, 2)])) } };
  };
  const view = (state, seat) => {
    const head = { debug: !!state.debug, rev: state.rev, seat, stage: state.stage, again: state.again || [false, false] };
    if (state.stage === 'setup') return structuredClone({ ...head, phase: 'setup', chosen: state.choices.map(Boolean), offer: state.choices[seat] ? null : state.offers[seat] });
    if (state.stage === 'draft') {
      const now = replay(state.seed, state.picks);
      return structuredClone({ ...head, phase: 'setup', pick: state.picks.length, turn: now.seat, options: now.options, taken: state.taken });
    }
    const g = state.game;
    return structuredClone({
      ready: state.ready || [false, false], submitted: (state.orders || [null, null]).map(Boolean), defend: state.defend || [false, false],
      raid: state.raid ? { ...Object.setPrototypeOf(state.raid, RaidSession.prototype).view(seat),
        riders: state.raid.riders.map(r => ({ player: r.player, unit: g.players[r.player].dragons.indexOf(r.unit), placed: !!r.card })) } : null,
      copy: state.copy || null,
      clashAsk: state.clashAsk ? { where: state.clashAsk.where, chosen: state.clashAsk.use[seat] !== null } : null,
      riderSent: !!(state.riders && state.riders[seat] !== null),
      rewards: state.rewards || [], log: state.log || [], journal: state.journal || [], raiding: !!(state.raids && state.raids[seat]), fight: fight(state, seat),
      step: state.combat && state.combat.pending ? { at: state.step, bond: (({ unit: u }) => !!(u.hero && !u.bonded && u.hero.bondTokens > 0))(state.combat.pending.at.target), limit: state.combat.pending.spreadLimit, options: state.combat.pending.spreadOptions.map(o => (o.who === 'hero' ? o.unit.hero.name : o.unit.name)) } : null,
      pause: (state.pause && state.pause.seats) || [],
      owed: (state.combat && state.combat.owed) || 0,
      structs: (state.structs && state.structs.queue[0]) || null,
      left: (state.combat && state.combat.unit && state.combat.turn.left) || 0,
      reflex: (state.combat && state.combat.turn.reflex && state.combat.turn.reflex.left && state.combat.turn.reflex) || null,
      revealed: state.revealed || [null, null],
      aim: state.aim ? { seat: state.aim.seat } : null,
      peek: state.peek && state.peek[seat] && !g.claimed[`${seat}:seek`] ? peekLane(g, state.peek[seat]) : null,
      needEgg: eggPending(g, seat),
      ...head, ...take(g, 'prep phase round first dominance winner locations claimed'),
      buy: take(g.buy, 'turn first step done note'),
      market: Object.fromEntries(LANES.map(n => [n, { slots: g.market[n].slots, pileTop: laneItem(g.market[n], 3), pileCount: g.market[n].pile.length, deckCount: g.market[n].deck.length }])),
      players: g.players.map((p, i) => player(p, i === seat, g.phase)),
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
    async setDebug(on) {
      await ready;
      if (!on && !(state && state.debug)) return;
      if (!state || !state.stage) state = fresh();
      state.debug = on; await save();
    },
    async view(seat) { await ready; return state && view(state, seat); },
    async act(seat, n, name, args, local) { // local: from the host's own screen, never from the network
      await ready;
      if (!state || !state.stage) return 'The game has not started yet';
      if (!local && (!Number.isSafeInteger(n) || n <= state.last[seat])) return 'That move was already received';
      try {
        const debug = !!(local && state.debug && Object.hasOwn(DEBUG, name));
        need(debug || (typeof name === 'string' && (Object.hasOwn(ACTIONS, name) || Object.hasOwn(FLOW, name))), 'Unknown move');
        const next = structuredClone(state);
        const a = args && typeof args === 'object' ? args : {};
        const live = () => [next.combat, ...(next.raids || [])].filter(Boolean);
        // cloning drops the class and functions cannot be cloned, so both are restored here
        const sessions = () => (next.raid ? [next.raid, ...next.raid.riders.map(r => r.ctx)] : []);
        if (next.raid) Object.setPrototypeOf(next.raid, RaidSession.prototype);
        [...live(), ...sessions()].forEach(c => { c.rng = rng; });
        if (next.stage === 'play' && !next.ready) reset(next);
        // a committed attack card cannot be used for anything else
        const uses = [a.card, a.dragonCard, a.boil, ...(Array.isArray(a.cards) ? a.cards : []), ...(Array.isArray(a.mana) ? a.mana : [])];
        need(!(next.hold && next.combat && seat === next.combat.active && uses.includes(next.hold)), 'That card is already down as your attack');
        if (debug) DEBUG[name](next, seat, a);
        else if (Object.hasOwn(FLOW, name)) FLOW[name](next, seat, a);
        else {
          need(next.stage === 'play', 'Setup is not finished');
          need(!(['kingdom', 'levelup'].includes(next.game.phase) && next.ready[seat]), 'You already finished this phase');
          ACTIONS[name](next.game, seat, a);
          if (next.game.phase === 'buy' && next.game.buy.done) advance(next);
        }
        if (next.game) next.game.players.forEach((p, i) => { if (p.shownCard) { show(next, i, p.shownCard); delete p.shownCard; } });
        [...live(), ...sessions()].forEach(c => { delete c.rng; });
        if (!debug && next.stage === 'play' && state.stage === 'play') { journal(state, next, seat, name, a); gains(state, next, name); }
        next.rev += 1; if (!local) next.last[seat] = n; state = next;
      } catch (e) { return e.constructor === Error ? e.message : 'Move not allowed'; }
      await save();
      return null;
    },
  };
})();
