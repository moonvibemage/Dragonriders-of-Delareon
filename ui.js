// Draws the host's view for this seat. Setup and draft are playable; later phases follow in stages 5 and 6.
(() => {
  const PHASE_LIST = ['setup', ...PHASES];
  const LABELS = { setup: 'Setup', kingdom: 'Kingdom', buy: 'Buy', fly: 'Fly', combat: 'Combat', levelup: 'Level up' };
  const nav = document.getElementById('phases'), board = document.getElementById('board');
  const WIDE = /\/(dragon_|egg_|empire_|explore_|seek_|domemountains|vulcanicmountains|ultramountains)/;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  let view = null, context = '', picked = {};

  function card(name, src, onclick, pressed) {
    const b = el('button', { type: 'button', className: WIDE.test(src) ? 'card wide' : 'card', onclick: onclick || null });
    b.setAttribute('aria-label', name);
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed);
    const img = el('img', { src, alt: '', draggable: false });
    img.onerror = () => { b.textContent = `${name} (missing ${src})`; };
    b.append(img);
    return b;
  }
  const section = (title, cards) => {
    const row = el('div', { className: 'row' });
    row.append(...cards);
    return [el('h2', { textContent: title }), row];
  };
  const say = text => el('p', { className: 'turn', textContent: text });
  const action = (label, enabled, onclick) => el('button', { type: 'button', className: 'action', textContent: label, disabled: !enabled, onclick });

  function setup(v) {
    if (!v.offer) return [say('Waiting for your opponent to choose.')];
    const group = (title, key, list, max) => {
      const chosen = picked[key] || (picked[key] = []);
      return section(title, list.map((x, i) => card(x.name || `${x.region} mountain`, x.img, () => {
        if (chosen.includes(i)) chosen.splice(chosen.indexOf(i), 1);
        else { chosen.push(i); if (chosen.length > max) chosen.shift(); }
        render();
      }, chosen.includes(i))));
    };
    const o = v.offer;
    const out = [say(v.chosen[1 - v.seat] ? 'Your opponent is ready. Make your choices.' : 'Make your choices.'),
      ...group('Choose 1 empire', 'empire', o.empires, 1), ...group('Choose 1 hero', 'hero', o.heroes, 1), ...group('Choose 2 mountains', 'mountains', o.mountains, 2)];
    const ready = picked.empire.length === 1 && picked.hero.length === 1 && picked.mountains.length === 2;
    const missing = [picked.empire.length ? '' : '1 empire', picked.hero.length ? '' : '1 hero', picked.mountains.length < 2 ? `${2 - picked.mountains.length} mountain(s)` : ''].filter(Boolean);
    return [...out, ...(ready ? [] : [say(`Still to choose: ${missing.join(', ')}.`)]), action('Confirm choices', ready, () => Session.act('setup', { empire: o.empires[picked.empire[0]].name, hero: o.heroes[picked.hero[0]].name, mountains: picked.mountains }))];
  }
  function draft(v) {
    const mine = v.turn === v.seat;
    const offer = v.options.map(c => card(`${c.name} (${c.cls})`, c.img, mine ? () => { picked.card = c.id; render(); } : null, picked.card === c.id));
    const taken = seat => v.taken[seat].map(c => card(`${c.name} (${c.cls})`, c.img));
    return [say(`Draft pick ${v.pick + 1} of 18. ${mine ? 'Your turn.' : "Opponent's turn."}`), ...section('On offer', offer),
      action('Take card', mine && !!picked.card, () => Session.act('draft', { card: picked.card })),
      ...section('Your deck', taken(v.seat)), ...section("Opponent's picks", taken(1 - v.seat))];
  }
  const LOC = { mountain: 'Mountain', explore: 'Explore', seek: 'Seek', rest: 'Rest', attack: 'Attack empire', defend: 'Defending' };
  let error = '';
  const send = (name, args) => { error = ''; Session.act(name, args); };
  const act = (label, name, args, enabled = true) => action(label, enabled, () => send(name, args));
  const flip = (list, x) => (list.includes(x) ? list.splice(list.indexOf(x), 1) : list.push(x), render());
  const bar = (...items) => { const d = el('div', { className: 'bar' }); d.append(...items.filter(Boolean)); return d; };
  const art = x => (STRUCTURES.find(y => y.id === x.id) || ABILITIES.find(y => y.id === x.id));
  const tile = (c, html) => { const d = el('div', { className: 'tile' }); d.append(c, el('span', { innerHTML: html })); return d; };
  const stats = p => `${p.gold} gold, ${p.ore} ore. Essence: ${COLORS.map(c => `${p.essence[c]} ${c}`).join(', ')}. Eggs: ${COLORS.map(c => `${p.eggs[c]} ${c}`).join(', ')}.`;
  const units = p => p.dragons.flatMap(d => [
    tile(card(d.name, d.img), `${d.health} health, ${d.stamina} stamina${d.location ? `, ${LOC[d.location]}` : ''}`),
    ...(d.hero ? [tile(card(d.hero.name, d.hero.img), `${d.hero.health} health`), ...d.hero.items.map(i => card(i.name, i.img))] : []),
    ...[...(d.abilities || []), ...((d.hero && d.hero.abilities) || [])].map(x => card(art(x).name, art(x).img))]);
  const holdings = p => [...p.mountains.map(m => tile(card(`${m.region} mountain`, m.img), `Level ${m.level}`)), card(p.empire.name, p.empire.img),
    ...p.structures.map(x => tile(card(art(x).name, art(x).img), `Level ${x.level}`)),
    ...p.ballistas.map(x => tile(card(art(x).name, art(x).img), `Level ${x.level}, ammo ${x.ammo}`))];
  // mana cards and eggs ticked here are what the next payment uses
  const payment = () => ({ mana: picked.mana || [], eggs: Object.fromEntries(COLORS.map(c => [c, (picked.eggs || {})[c] || 0])) });
  function purse(me) {
    const hand = picked.hand || (picked.hand = []), mana = picked.mana || (picked.mana = []), eggs = picked.eggs || (picked.eggs = {});
    const cards = me.kingdomHand.map((c, i) => card(c.name, c.img, () => {
      if (c.mana) flip(mana, c.id); flip(hand, i);
    }, hand.includes(i)));
    return [...section('Your kingdom hand', cards),
      ...section('Your mana reserve', me.reserve.map(c => card(c.name, c.img, () => flip(mana, c.id), mana.includes(c.id)))),
      bar(...COLORS.filter(c => me.eggs[c]).map(c => action(`Pay with ${eggs[c] || 0} ${c} eggs`, true, () => { eggs[c] = ((eggs[c] || 0) + 1) % (me.eggs[c] + 1); render(); })))];
  }
  function cardMoves(me) {
    if ((picked.hand || []).length !== 1) return [];
    const i = picked.hand[0], c = me.kingdomHand[i];
    if (c.mana) return [act('Move to mana reserve', 'toReserve', { id: c.id })];
    return me.dragons.flatMap((d, k) => {
      if (c.race) return [act(`Give to ${d.name}`, 'assignHero', { card: i, dragon: k })];
      if (c.kind === 'magic' && d.hero) return d.hero.items.length < 2 ? [act(`Equip ${d.hero.name}`, 'equip', { card: i, dragon: k })]
        : d.hero.items.map((x, r) => act(`Equip ${d.hero.name}, replacing ${x.name}`, 'equip', { card: i, dragon: k, replace: r }));
      if (c.kind === 'ability') return ['hero', 'dragon'].filter(w => (w === 'dragon') === !!c.dragon && (w === 'dragon' || d.hero))
        .map(who => act(`Teach ${who === 'hero' ? d.hero.name : d.name}`, 'learn', { card: i, dragon: k, who }));
      return [];
    });
  }
  function market(v, onPick) {
    return LANES.flatMap(lane => {
      const m = v.market[lane];
      const row = [...m.slots, m.pileTop].flatMap((x, slot) => {
        if (!x) return [];
        const cost = costOf(x); if (slot === 3) cost.gold = Math.max(0, cost.gold - 1);
        const key = `${lane}:${slot}`;
        const c = card(x.name, x.img, onPick && (() => { picked.buy = key; render(); }), picked.buy === key);
        return [tile(c, costSVG(cost) + (slot === 3 ? `<b class="off">-1</b> (${m.pileCount} in pile)` : ''))];
      });
      return section(`${lane === 'buymana' ? 'Mana' : lane} lane`, row);
    });
  }
  function kingdom(v, me) {
    const waiting = v.ready[v.seat], color = c => DRAGON_CARDS.find(d => d.name === c);
    const hatching = COLORS.flatMap(c => {
      const byType = {};
      me.clutch[c].filter(Boolean).forEach(n => { byType[color(n).type] = byType[color(n).type] || n; });
      return Object.entries(byType).flatMap(([type, n]) => ['deploy', 'trainer'].map(to =>
        act(`Hatch ${n} (${to})`, 'hatch', { color: c, type, to, mana: payment().mana, eggs: payment().eggs[c] })));
    });
    const burning = COLORS.map(c => {
      const { mana, eggs } = payment();
      const have = me.kingdomHand.concat(me.reserve).filter(x => mana.includes(x.id)).reduce((n, x) => n + manaIn(x, c), 0) + eggs[c];
      return act(`Burn for 2 ${c} mana`, 'burnMana', { color: c, mana, eggs: eggs[c], essence: 3 * Math.max(0, 2 - have) });
    });
    if (waiting) return [say('Waiting for your opponent to finish.')];
    return [...purse(me), bar(...cardMoves(me)), bar(act('Advance empire lane', 'advanceLane', {}), ...burning, ...hatching,
      ...me.trainer.map((d, i) => act(`Deploy ${d.name}`, 'deploy', { index: i }))), act('Finish kingdom phase', 'done', {}), ...market(v)];
  }
  function buy(v, me) {
    const mine = v.buy.turn === v.seat, advancing = v.buy.step === 'advance';
    const head = [say(`${mine ? 'Your turn' : "Opponent's turn"}: ${advancing ? 'advance a lane' : 'buy, upgrade or skip'}. ${v.buy.note}`)];
    if (advancing) return [...head, bar(...LANES.map(lane => act(`Advance ${lane}`, 'buyAdvance', { lane }, mine))), ...market(v)];
    const [lane, slot] = picked.buy ? picked.buy.split(':') : [];
    const chosen = lane && (slot === '3' ? v.market[lane].pileTop : v.market[lane].slots[slot]);
    const purchase = extra => ({ type: 'buy', lane, slot: Number(slot), pay: payment(), ...extra });
    const buttons = chosen && chosen.kind === 'ballista' && me.ballistas.length >= 3
      ? me.ballistas.map((b, r) => act(`Buy, replacing ${art(b).name}`, 'buy', purchase({ replace: r }), mine))
      : [act('Buy', 'buy', purchase(), mine && !!chosen)];
    const up = (type, list, label) => list.map((x, index) => act(`Upgrade ${label(x)}`, 'buy', { type, index, pay: payment() }, mine));
    return [...head, bar(...buttons, act('Skip', 'buy', { type: 'skip' }, mine)),
      bar(...up('upgradeStructure', me.structures, x => art(x).name), ...up('upgradeBallista', me.ballistas, x => art(x).name), ...up('upgradeMountain', me.mountains, x => `${x.region} mountain`),
        ...me.ballistas.map((x, index) => act(`Ammo for ${art(x).name}`, 'buy', { type: 'ammo', index }, mine))),
      ...market(v, mine), ...purse(me)];
  }
  function flying(v, me) {
    const places = v.locations, seen = [card('Mountain', places.mountain.img), card(places.explore.name, places.explore.img), card(places.seek.name, places.seek.img)];
    const top = section('This round', seen);
    if (v.defend.some(Boolean)) {
      if (!v.defend[v.seat]) return [say('Waiting for your opponent to decide on defence.'), ...top];
      const back = picked.back || (picked.back = []);
      return [say('Your empire is under attack. Keep your plans, or pick who returns (1 stamina, free if resting).'), ...top,
        bar(...me.dragons.map((d, i) => { const b = action(`${d.name}: ${LOC[d.location]}`, d.location === 'rest' || d.stamina > 0, () => flip(back, i)); b.setAttribute('aria-pressed', back.includes(i)); return b; })),
        act(back.length ? 'Return to defend' : me.dragons.some(d => d.location === 'attack') ? 'Keep raiding' : 'Do not return', 'defend', { units: back })];
    }
    if (v.submitted[v.seat]) return [say('Orders sent. Waiting for your opponent.'), ...top];
    const orders = picked.orders || (picked.orders = []);
    const choices = me.dragons.map((d, i) => bar(el('strong', { textContent: `${d.name} (${d.stamina} stamina)` }), ...Object.entries(FLY_COST).map(([to, cost]) => {
      const b = action(`${LOC[to]} (${cost})`, to === 'rest' || (d.stamina >= cost && d.stamina > 0), () => { orders[i] = to; render(); });
      b.setAttribute('aria-pressed', orders[i] === to); return b;
    })));
    return [say('Send each dragon. Your opponent sees this only after both have sent.'), ...top, ...choices,
      act('Send orders', 'fly', { orders }, me.dragons.every((d, i) => orders[i]))];
  }
  function fight(v, me) {
    const f = v.fight, mine = f.active === v.seat, foe = v.players[1 - v.seat];
    const sel = picked.cards || (picked.cards = []), one = sel[0], mana = me.hand.filter(c => sel.includes(c.id) && c.mana).map(c => c.id);
    const hand = section('Your hand (click to select)', me.hand.map(c => card(c.name, c.img, () => flip(sel, c.id), sel.includes(c.id))));
    const out = [say(`Fight at: ${f.where}. ${mine ? 'Your turn.' : "Opponent's turn."}`)], b = [];
    const names = (p, l) => l.map(i => [i, p.dragons[i]]);
    if (f.flee) {
      if (!f.flee.chosen) b.push(...(mine ? [] : [...names(me, f.units[v.seat]).map(([i, d]) => action(`Pursue with ${d.name}`, true, () => flip(picked.who || (picked.who = []), i))),
        act(`Confirm ${(picked.who || []).length} pursuers`, 'pursue', { units: picked.who || [] })]));
      else if (!f.flee.sent) b.push(...names(me, f.units[v.seat]).map(([i, d]) => act(`Ride with ${d.name}`, 'chase', { dragon: i })), act('Skip', 'chase', { dragon: null }));
    } else if (f.attack) {
      const at = f.attack, target = (mine ? foe : me).dragons[at.target];
      out.push(say(`${at.type} attack on ${target ? (at.who === 'hero' ? target.hero.name : target.name) : 'a fallen unit'}.`),
        ...section('Clashes (attacker, then defender)', at.clashes.flatMap(k => [k.att, k.def].filter(Boolean).map(c => card(c.name, c.img)))));
      if (mine) b.push(act('Play attack card', 'card', { card: one }, !!one && !at.committed), act('End attack', 'endAttack', {}, !at.committed));
      else b.push(act('Play defence card', 'card', { card: one }, !!one && at.committed), act('Skip defence', 'card', { card: null }, at.committed));
    } else if (mine && f.unit === null) {
      b.push(...names(me, f.units[v.seat]).flatMap(([i, d]) => ['deck', 'mana'].map(from => act(`${d.name}: draw from ${from}`, 'draw', { dragon: i, from }))));
    } else if (mine) {
      const dragonCard = me.hand.find(c => sel.includes(c.id) && c.cls === 'dragon');
      b.push(act('Fly higher', 'altitude', { delta: 1 }), act('Fly lower', 'altitude', { delta: -1 }), act('Charge breath', 'charge', { cards: sel }, !!sel.length),
        ...names(foe, f.units[1 - v.seat]).flatMap(([i, d]) => ['dragon', ...(d.hero ? ['hero'] : [])].flatMap(who => ['melee', 'magic', 'breath'].map(type =>
          act(`${type} ${who === 'hero' ? d.hero.name : d.name}`, 'attack', { type, who, dragon: i, mana, dragonCard: type === 'breath' && dragonCard ? dragonCard.id : undefined })))),
        act('Flee', 'flee', {}), act('End turn', 'endTurn', {}));
    }
    b.push(act('Play card effect', 'effect', { card: one }, !!one));
    const heights = [0, 1].flatMap(i => names(v.players[i], f.units[i]).map(([, d]) => `${d.name}: altitude ${d.altitude}, charge ${d.chargeCount}`));
    return [...out, say(heights.join('. ')), bar(...b), ...hand];
  }
  function combat(v, me) {
    if (v.fight) return fight(v, me);
    const colors = picked.color || 'red', loc = d => d.location;
    const b = me.dragons.flatMap((d, i) => [
      ...(loc(d) === 'seek' ? [act(`Seek reward: ${d.name}`, 'seek', { dragon: i })] : []),
      ...(loc(d) === 'explore' && d.hero && v.locations.explore.rewards ? [act(`Raid with ${d.name}`, 'raid', { dragon: i })] : []),
      ...(loc(d) === 'attack' && d.hero ? [1, 2, 3, 4].slice(0, d.hero.command).map(n => act(`${d.name}: raid ${n} (more ballista shots)`, 'raid', { dragon: i, duration: n })) : [])]);
    const raid = v.raiding && !v.sentRaid ? [bar(...COLORS.map(c => action(`Essence: ${c}`, c !== colors, () => { picked.color = c; render(); }))),
      ...section('Play your raid card', me.hand.filter(c => !c.mana).map(c => card(c.name, c.img, () => send('raidCard', { card: c.id, color: colors }))))] : [];
    return [say(v.ready[v.seat] ? 'Waiting for your opponent.' : 'Claim rewards and raid, then finish.'), bar(...b), ...raid, act('Finish combat phase', 'done', {}, !v.ready[v.seat])];
  }
  function levelup(v, me) {
    const b = me.dragons.flatMap((d, i) => [
      act(`${d.name}: reflexes (2 XP, has ${d.experience})`, 'raiseStat', { dragon: i, who: 'dragon', stat: 'reflexes' }),
      ...['large', 'huge', 'gigantic'].map(size => act(`Grow ${d.name} ${size}`, 'grow', { dragon: i, size, pay: payment() })),
      ...(d.hero ? ['command', 'ride', 'raid'].map(stat => act(`${d.hero.name}: ${stat} (2 XP, has ${d.hero.experience})`, 'raiseStat', { dragon: i, who: 'hero', stat })) : []),
      ...['hero', 'dragon'].flatMap(who => (((who === 'hero' ? d.hero : d) || {}).abilities || []).map(x => act(`Upgrade ${art(x).name}`, 'upgrade', { dragon: i, who, ability: x.id })))]);
    return [bar(...b), act('Finish level up', 'done', {}, !v.ready[v.seat]), ...purse(me)];
  }
  const restart = v => bar(act(v.again[v.seat] ? 'Restart requested' : v.again[1 - v.seat] ? 'Accept restart' : 'Restart game', 'restart', {}, !v.again[v.seat]));
  function play(v) {
    if (v.winner !== null) return [say(v.winner === 'draw' ? 'The game is a draw.' : v.winner === v.seat ? 'You win.' : 'Your opponent wins.'), restart(v)];
    const me = v.players[v.seat], foe = v.players[1 - v.seat];
    const steps = { kingdom, buy, fly: flying, combat, levelup };
    return [say(`Round ${v.round}. Dominance: ${v.dominance * (v.seat ? -1 : 1)}.`), say(stats(me)),
      ...v.log.map(say), ...steps[v.phase](v, me),
      ...section('Your units', units(me)), ...section('Your empire', holdings(me)),
      say(`Opponent: ${stats(foe)} Kingdom hand ${foe.kingdomCount}, trainer ${foe.trainerCount}.`),
      ...section("Opponent's units", units(foe)), ...section("Opponent's empire", holdings(foe)), restart(v)];
  }

  function render() {
    CardZoom.hide();
    const phase = view ? view.phase : 'setup';
    [...nav.children].forEach(b => (b.dataset.phase === phase ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    board.replaceChildren(...(error ? [el('p', { className: 'error', role: 'alert', textContent: error })] : []), ...(view ? { setup, draft, play }[view.stage](view) : [say('Create or join a game to begin.')]));
  }
  PHASE_LIST.forEach(p => {
    const s = el('span', { textContent: LABELS[p] });
    s.dataset.phase = p; nav.append(s);
  });
  addEventListener('view', ({ detail }) => {
    view = detail;
    const me = view.players && view.players[view.seat];
    const now = [view.stage, view.pick, view.round, view.phase, view.buy && view.buy.step, me && me.kingdomCount, me && me.reserveCount, me && me.handCount, view.fight && view.fight.active].join(':'); // selections reset when the choice in front of you changes
    if (now !== context) { context = now; picked = {}; }
    render();
  });
  addEventListener('net', ({ detail }) => {
    if (!detail.role) { view = null; context = ''; picked = {}; render(); }
    else if (!view) board.replaceChildren(say(!window.Session || !window.Host ? 'A game file is missing or out of date. Upload all files again.'
      : detail.state === 'connected' ? 'Connected. Loading setup…' : 'Waiting for the connection…'));
  });
  addEventListener('refused', e => { error = e.detail; render(); });
  render();
})();
