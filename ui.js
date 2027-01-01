// Draws the host's view for this seat. Setup and draft are playable; later phases follow in stages 5 and 6.
(() => {
  const PHASE_LIST = ['setup', ...PHASES];
  const LABELS = { setup: 'Setup', kingdom: 'Kingdom', buy: 'Buy', fly: 'Fly', combat: 'Combat', levelup: 'Level up' };
  const nav = document.getElementById('phases'), board = document.getElementById('board');
  const WIDE = /\/(dragon_|egg_|empire_|explore_|seek_|domemountains|vulcanicmountains|ultramountains|location_)/;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  let view = null, context = '', picked = {}, seen = [], fresh = [];
  const drawn = (c, id) => { const n = fresh.indexOf(id); if (n >= 0) { c.classList.add('drawn'); c.style.animationDelay = `${n * 0.5}s`; } return c; };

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

  const lead = text => el('p', { className: 'turn lead', textContent: text }); // moved up to the round line
  const sized = (d, node) => { const w = el('div', { className: 'sized' }); w.append(el('img', { className: 'size-icon', src: SIZE_ICONS[d.size], alt: d.size }), node); return w; };
  let showDeck = false, showPurse = false;
  const myEggs = () => view.players[view.seat].eggCards || [];
  const chosenEggs = () => myEggs().filter(e => (picked.egg || []).includes(e.id));
  const plain = (color, list) => list.filter(e => e.color === color && !e.dragon).length;
  const named = (color, list) => list.filter(e => e.color === color && e.dragon).map(e => e.dragon);
  function costly(label, cost, name, args, enabled = true) {
    const b = act(label, name, args, enabled);
    const words = [['gold', cost.gold], ['ore', cost.ore], ...Object.entries(cost.essence)].filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ');
    b.insertAdjacentHTML('beforeend', ` <span class="cost">${costSVG(cost)}</span>`);
    b.setAttribute('aria-label', `${label}, cost ${words}`);
    return b;
  }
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
    const offer = v.options.map(c => card(`${c.name} (${c.cls})`, c.img, mine ? () => { picked.card = picked.card === c.id ? null : c.id; render(); } : null, picked.card === c.id));
    const taken = seat => v.taken[seat].map(c => card(`${c.name} (${c.cls})`, c.img));
    return [say(`Draft pick ${v.pick + 1} of 12. ${mine ? 'Your turn.' : "Opponent's turn."}`), ...section('On offer', offer),
      action('Take card', mine && !!picked.card && v.taken[v.seat].length < 6, () => Session.act('draft', { card: picked.card })),
      ...section(`Your deck (${v.taken[v.seat].length}/6)`, taken(v.seat)), ...section(`Opponent's picks (${v.taken[1 - v.seat].length}/6)`, taken(1 - v.seat))];
  }
  const LOC = { mountain: 'Mountain', explore: 'Explore', seek: 'Seek', rest: 'Rest', attack: 'Attack empire', defend: 'Defending' };
  let error = '';
  const send = (name, args) => { error = ''; Session.act(name, args); };
  const act = (label, name, args, enabled = true) => action(label, enabled, () => send(name, args));
  const flip = (list, x) => (list.includes(x) ? list.splice(list.indexOf(x), 1) : list.push(x), render());
  const bar = (...items) => { const d = el('div', { className: 'bar' }); d.append(...items.filter(Boolean)); return d; };
  const art = x => (STRUCTURES.find(y => y.id === x.id) || ABILITIES.find(y => y.id === x.id));
  const tile = (c, html) => { const d = el('div', { className: 'tile' }); d.append(c, el('span', { innerHTML: html })); return d; };
  const icon = k => `<span class="ico" title="${k}">${ICONS[k]}</span>`;
  const num = t => String(t).replace(/-?\d+/g, '<b class="num">$&</b>');
  const stats = (p, lead = '', tail = '') => el('p', { className: 'turn', innerHTML: `${lead} ${['gold', 'ore', ...COLORS].map(k => `${num(k === 'gold' || k === 'ore' ? p[k] : p.essence[k])}${icon(k)}`).join(' ')} ${num(`Eggs: ${COLORS.map(c => `${p.eggs[c]} ${c}`).join(', ')}. ${tail}`)}` });
  const iconAction = (key, label, onclick, pressed) => { const b = el('button', { type: 'button', className: 'action', innerHTML: label + icon(key), onclick }); b.setAttribute('aria-label', `${label}${key}`); b.setAttribute('aria-pressed', pressed); return b; };
  const bonds = h => (h.bondTokens ? ` <span class="bonds" title="Bond tokens">${'<b class="bond">B</b>'.repeat(h.bondTokens)}</span>` : '');
  const units = p => p.dragons.flatMap(d => [
    tile(sized(d, card(d.name, d.img)), `${d.health} health, ${d.stamina} stamina${d.location ? `, ${LOC[d.location]}` : ''}`),
    ...(d.hero ? [tile(card(d.hero.name, d.hero.img), `${d.hero.health} health${bonds(d.hero)}`), ...d.hero.items.map(i => card(i.name, i.img))] : []),
    ...[...(d.abilities || []), ...((d.hero && d.hero.abilities) || [])].map(x => card(art(x).name, art(x).img))]);
  const holdings = (p, empire, bolts = true) => [...(empire ? [card(p.empire.name, p.empire.img)] : []), ...p.mountains.map(m => tile(card(`${m.region} mountain`, m.img), `Level ${m.level}`)),
    ...p.structures.map(x => tile(card(art(x).name, art(x).img), `Level ${x.level}`)),
    ...(bolts ? p.ballistas : []).map(x => tile(card(art(x).name, art(x).img), `Level ${x.level}, ammo ${x.ammo}`))];
  // mana cards and eggs ticked here are what the next payment uses
  const payment = () => { const e = chosenEggs(); return { mana: picked.mana || [], eggs: Object.fromEntries(COLORS.map(c => [c, plain(c, e)])), dragons: e.filter(x => x.dragon).map(x => x.dragon) }; };
  function purse(me) {
    const hand = picked.hand || (picked.hand = []), mana = picked.mana || (picked.mana = []), egg = picked.egg || (picked.egg = []);
    const cards = me.kingdomHand.map((c, i) => card(c.name, c.img, () => {
      if (c.mana) flip(mana, c.id); flip(hand, i);
    }, hand.includes(i)));
    const eggCards = myEggs().map(e => card(e.name, e.img, () => flip(egg, e.id), egg.includes(e.id)));
    return [...section('Your kingdom hand', [...cards, ...eggCards]),
      ...section('Your mana reserve', me.reserve.map(c => card(c.name, c.img, () => flip(mana, c.id), mana.includes(c.id))))];
  }
  function cardMoves(me) {
    if ((picked.hand || []).length !== 1) return [];
    const i = picked.hand[0], c = me.kingdomHand[i];
    if (c.mana) return [act('Move to mana reserve', 'toReserve', { id: c.id })];
    return me.dragons.flatMap((d, k) => {
      if (c.race) return [act(`Give to ${d.name}`, 'assignHero', { card: i, dragon: k })];
      if (c.kind === 'magic' && d.hero) return d.hero.items.length < 2 ? [act(`Equip ${d.hero.name}`, 'equip', { card: i, dragon: k })]
        : d.hero.items.map((x, r) => act(`Equip ${d.hero.name}, replacing ${x.name}`, 'equip', { card: i, dragon: k, replace: r }));
      return [];
    });
  }
  const mobile = () => document.body.classList.contains('m');
  const laneName = l => (l === 'buymana' ? 'mana' : l);
  let laneTab = 0;
  const TABS = [['Battle, heroes, abilities', ['dragon', 'class', 'hero', 'ability']], ['Build, items, mana', ['magic', 'buymana', 'structure']]];
  const ORDER = [...LANES.filter(l => l !== 'structure'), 'structure'];
  function market(v, onPick, side = []) {
    const grid = el('div', { className: 'market' });
    grid.append(...(mobile() ? TABS[laneTab][1] : ORDER).map(lane => {
      const m = v.market[lane];
      const row = [...m.slots, m.pileTop].flatMap((x, slot) => {
        if (!x) return [];
        const cost = costOf(x); if (slot === 3) cost.gold = Math.max(0, cost.gold - 1);
        const key = `${lane}:${slot}`;
        const c = card(x.name, x.img, onPick && (() => { picked.buy = key; render(); }), picked.buy === key);
        return [tile(c, costSVG(cost, slot === 3) + (slot === 3 ? ` (${num(m.pileCount)} in pile)` : ''))];
      });
      const box = el('div', { className: 'lane' });
      box.append(el('strong', { textContent: `${lane === 'buymana' ? 'Mana' : lane} lane` }), ...row);
      return box;
    }));
    if (side.length && (!mobile() || TABS[laneTab][1].includes('structure'))) { const s = el('div', { className: 'side' }); s.append(...side); grid.append(s); }
    return [...(mobile() ? [bar(...TABS.map(([name], i) => { const b = action(name, true, () => { laneTab = i; render(); }); b.classList.add('tab'); b.setAttribute('aria-pressed', laneTab === i); return b; }))] : []), grid];
  }
  const deckView = me => [bar(action(showDeck ? 'Hide combat cards' : 'Show combat cards', true, () => { showDeck = !showDeck; render(); })),
    ...(showDeck ? section(`Your combat deck (${(me.deck || []).length})`, (me.deck || []).map(x => card(x.name, x.img))) : [])];
  function kingdom(v, me) {
    const picks = chosenEggs();
    // each selected dragon egg can be hatched; the other selected eggs help pay
    const hatching = picks.filter(e => e.dragon).flatMap(e => {
      const args = to => ({ color: e.color, name: e.dragon, to, mana: payment().mana, eggs: plain(e.color, picks), dragons: named(e.color, picks).filter(n => n !== e.dragon) });
      return [act(`Hatch and deploy ${e.dragon}`, 'hatch', args('deploy')), act(`Hatch ${e.dragon} to trainer (2 gold)`, 'hatch', args('trainer'))];
    });
    const burning = COLORS.map(c => {
      const { mana } = payment(), eggs = plain(c, picks), dragons = named(c, picks);
      const have = me.kingdomHand.concat(me.reserve).filter(x => mana.includes(x.id)).reduce((n, x) => n + manaIn(x, c), 0) + eggs + dragons.length;
      return act(`Burn for 2 ${c} mana`, 'burnMana', { color: c, mana, eggs, dragons, essence: 3 * Math.max(0, 2 - have) });
    });
    burning.push(...COLORS.map(c => act(`Burn 3 essence for 1 ${c} mana`, 'burnMana', { color: c, size: 1, essence: 3 }, me.essence[c] >= 3)));
    const deck = deckView(me);
    if (v.ready[v.seat]) return [lead('Waiting for your opponent to finish.'), ...deck];
    if (v.needEgg) return [lead('You have no dragon. Choose a mountain to draw an egg from.'),
      bar(...me.mountains.map((m, i) => act(`Draw egg: ${m.region} mountain`, 'chooseEgg', { index: i }))), ...section('Your mountains', me.mountains.map(m => card(`${m.region} mountain`, m.img))), ...deck];
    return [...deck, bar(action(showPurse ? 'Hide kingdom hand and mana reserve' : 'Show kingdom hand and mana reserve', true, () => { showPurse = !showPurse; render(); })), ...(showPurse ? [...purse(me), bar(...cardMoves(me))] : []), bar(act(`Advance ${laneName(EMPIRE_LANE[me.empire.element])} lane`, 'advanceLane', {}), ...burning, ...hatching,
      ...me.trainer.map((d, i) => act(`Deploy ${d.name}`, 'deploy', { index: i }))), act('Finish kingdom phase', 'done', {})];
  }
  function buy(v, me) {
    const mine = v.buy.turn === v.seat, advancing = v.buy.step === 'advance';
    const head = [lead(`${mine ? 'Your turn' : "Opponent's turn"}: ${advancing ? 'advance a lane' : 'buy, upgrade or skip'}. ${v.buy.note}`)];
    if (advancing) return [...head, bar(el('strong', { textContent: 'Advance:' }), ...LANES.map(lane => act(`${laneName(lane)} lane`, 'buyAdvance', { lane }, mine))), ...market(v)];
    const [lane, slot] = picked.buy ? picked.buy.split(':') : [];
    const chosen = lane && (slot === '3' ? v.market[lane].pileTop : v.market[lane].slots[slot]);
    const purchase = extra => ({ type: 'buy', lane, slot: Number(slot), pay: payment(), ...extra });
    const buttons = chosen && chosen.kind === 'ballista' && me.ballistas.length >= 3
      ? me.ballistas.map((b, r) => act(`Buy, replacing ${art(b).name}`, 'buy', purchase({ replace: r }), mine))
      : [act('Buy', 'buy', purchase(), mine && !!chosen)];
    const up = (type, list, label) => list.map((x, index) => costly(`Upgrade ${label(x)}`, type === 'upgradeBallista' ? ACTION_COSTS.upgradeBallista(x) : ACTION_COSTS[type], 'buy', { type, index, pay: payment() }, mine));
    const ballista = me.ballistas.length >= 3
      ? me.ballistas.map((x, r) => costly(`Buy ballista, replacing ${art(x).name}`, ACTION_COSTS.ballista, 'buy', { type: 'buyBallista', replace: r }, mine))
      : [costly('Buy ballista', ACTION_COSTS.ballista, 'buy', { type: 'buyBallista' }, mine)];
    const side = [...ballista, ...up('upgradeStructure', me.structures, x => art(x).name), ...up('upgradeBallista', me.ballistas, x => art(x).name), ...up('upgradeMountain', me.mountains, x => `${x.region} mountain`),
        ...me.ballistas.map((x, index) => costly(`Ammo for ${art(x).name}`, ACTION_COSTS.ammo, 'buy', { type: 'ammo', index }, mine))];
    return [...head, bar(...buttons, act('Skip', 'buy', { type: 'skip' }, mine)), ...market(v, mine, side), bar(action(picked.pay ? 'Hide mana and eggs' : 'Pay with mana cards or eggs', true, () => { picked.pay = !picked.pay; render(); })), ...(picked.pay ? purse(me) : [])];
  }
  const hatches = () => { const picks = chosenEggs(); return picks.filter(e => e.dragon).flatMap(e => {
    const args = to => ({ color: e.color, name: e.dragon, to, mana: payment().mana, eggs: plain(e.color, picks), dragons: named(e.color, picks).filter(n => n !== e.dragon) });
    return [act(`Hatch and deploy ${e.dragon}`, 'hatch', args('deploy'))];
  }); };
  function flying(v, me) {
    if (v.prep && !v.prep.every(Boolean)) {
      if (v.prep[v.seat]) return [lead('Waiting for your opponent to finish preparing.')];
      return [lead('Prepare units.'), ...purse(me), bar(...cardMoves(me), ...me.reserve.filter(c => (picked.mana || []).includes(c.id)).map(c => act(`Move ${c.name} to kingdom hand`, 'fromReserve', { id: c.id })),
        ...hatches(), ...me.trainer.map((d, i) => act(`Deploy ${d.name}`, 'deploy', { index: i }))), act('Finished preparing', 'prepared', {})];
    }
    const places = v.locations, seen = [card('Mountain', places.mountain.img), card(places.explore.name, places.explore.img), card(places.seek.name, places.seek.img)];
    const top = section('This round', seen);
    if (v.defend.some(Boolean)) {
      if (!v.defend[v.seat]) return [lead('Waiting for your opponent to decide on defence.'), ...top];
      const back = picked.back || (picked.back = []);
      return [lead('Your empire is under attack. Keep your plans, or pick who returns (1 stamina, free if resting).'), ...top,
        bar(...me.dragons.map((d, i) => { const b = action(`${d.name}: ${LOC[d.location]}`, d.location === 'rest' || d.stamina > 0, () => flip(back, i)); b.setAttribute('aria-pressed', back.includes(i)); return b; })),
        act(back.length ? 'Return to defend' : me.dragons.some(d => d.location === 'attack') ? 'Keep raiding' : 'Do not return', 'defend', { units: back })];
    }
    if (v.submitted[v.seat]) return [lead('Orders sent. Waiting for your opponent.'), ...top];
    const orders = picked.orders || (picked.orders = []);
    const choices = me.dragons.map((d, i) => bar(el('strong', { textContent: `${d.name}: ${d.stamina}/${d.maxStamina || 4} stamina available` }), ...Object.entries(FLY_COST).filter(([to]) => d.hero || to === 'rest').map(([to, cost]) => {
      const b = action(to === 'rest' ? (d.hero ? 'Rest: restores stamina to full' : 'No rider: stay home and rest') : `${LOC[to]} (${cost})`, to === 'rest' || (d.stamina >= cost && d.stamina > 0), () => { orders[i] = to; render(); });
      b.setAttribute('aria-pressed', orders[i] === to); return b;
    })));
    return [lead('Send each dragon. Your opponent sees this only after both have sent.'), ...top, ...choices,
      act('Send orders', 'fly', { orders }, me.dragons.every((d, i) => orders[i]))];
  }
  const TALENTS = ['Zabimarus', 'Helshingel', "Kel'zarak", 'Kazefal', 'Maleoron', 'Gelaynn', 'Quinnwar', 'Wyllemion', "Glynn'gim"];
  const battleLog = (v, lines = v.journal) => { const d = el('div', { className: 'log', role: 'log', tabIndex: 0 }); d.append(...lines.map(t => el('div', { textContent: t }))); return d; };
  // enemy on top, played cards in the middle, you at the bottom
  const winged = (d, inCombat) => { const w = el('div', { className: inCombat ? 'dragon-wrap' : '' }); w.append(card(d.name, d.img)); altitudeWing(w, d, inCombat); return sized(d, w); };
  // Abilities and magic items sit beside their owner; cards of one type overlap.
  const stack = list => { if (!list.length) return []; const d = el('div', { className: 'stack' }); d.append(...list.map(x => card(x.name, x.img))); return [d]; };
  const owner = (body, caption, items = [], inCombat = true) => { const g = el('div', { className: 'owner' }); g.append(tile(body === 'dragon' ? winged(caption.d, inCombat) : card(caption.d.name, caption.d.img), caption.text), ...stack((caption.d.abilities || []).map(art)), ...stack(items)); return g; };
  // one side of the combat screen: units, then deck, discard and last revealed; structures outside the deck
  function zone(v, i, indexes, defends, inCombat = true, { top = null, bottom = null, hand = null, bolts = false, focus } = {}) {
    const van = v.players[i].vanguard;
    const p = v.players[i], own = i === v.seat;
    const r = el('div', { className: 'units' });
    const at = n => (n === top ? -1 : n === bottom ? 1 : 0);
    r.append(...[...indexes].sort((x, y) => at(x) - at(y)).filter(n => p.dragons[n]).map((n, k) => {
      const d = p.dragons[n], row = el('div', { className: 'row mid' });
      const duo = el('div', { className: 'duo' });
      duo.append(...(d.hero ? [owner('hero', { d: d.hero, text: num(`${d.hero.health} health`) + (defends ? ' <b>+1 defence</b>' : '') + bonds(d.hero) }, d.hero.items)] : []),
        owner('dragon', { d, text: num(`${d.health} health, stamina ${d.stamina}, charge ${d.chargeCount}`) }, [], inCombat));
      row.append(duo);
      if (focus !== undefined && n !== focus) row.classList.add('min');
      return row;
    }));
    const slot = (label, x) => { const s = el('div', { className: 'slot' }); s.append(el('span', { innerHTML: num(label) }), ...(x ? [card(x.name, x.img)] : [])); return s; };
    const built = [...p.structures, ...(bolts ? p.ballistas : [])].map(art);
    const deck = el('div', { className: 'deck' }), slots = el('div', { className: 'slots' }), z = el('div', { className: 'zone' });
    deck.append(...(own ? [slot(`Deck: ${p.deckCount}`), ...stack(built)] : [...stack(built), slot(`Deck: ${p.deckCount}`)]));
    const vs = slot('Vanguard', van);
    if (own && van) { const c = vs.querySelector('.card'); c.setAttribute('aria-pressed', (picked.cards || []).includes(van.id)); c.onclick = () => flip(picked.cards || (picked.cards = []), van.id); }
    if (hand) slots.classList.add('withhand');
    slots.append(...(hand ? [hand] : []), vs, deck, slot(`Discard: ${p.discard.length}`, p.discard[p.discard.length - 1]), slot('Last revealed', v.revealed[i]));
    z.append(r, slots); return z;
  }
  function raidScreen(v, me) {
    const R = v.raid, mine = R.riders.find(x => x.player === v.seat), sel = picked.cards || (picked.cards = []), one = sel[0];
    const side = i => { const x = R.riders.find(y => y.player === i); return zone(v, i, x ? [x.unit] : [], false, false); };
    const color = picked.color || 'red', row = R.reward || {}, b = [];
    let title = 'Raid';
    if (R.phase === 'play') {
      if (mine && !mine.placed) {
        const d = me.dragons[mine.unit], has = !!one;
        b.push(act('Play as raid card', 'riderCard', { card: one }, has), act('Play card effect', 'raidEffect', { card: one }, has));
        if (!R.hand.length) b.push(act('Continue without a raid card', 'riderCard', { card: null }));
        if (d.hero && d.hero.name === 'Lilieen Galadyn') me.burn.forEach(c => b.push(act(`${d.hero.name}: take back ${c.name}`, 'raidTalent', { card: one, take: c.id }, has)));
        else if (d.hero && d.hero.name === 'Faen Eldoar' && d.hero.items.length >= 2) [...d.hero.items.map(x => x.name), 'the new item'].forEach((n, k) => b.push(act(`${d.hero.name}: burn ${n}`, 'raidTalent', { card: one, burnItem: k }, has)));
        else if (d.hero) b.push(act(`Hero talent: ${d.hero.name} (burns selected card)`, 'raidTalent', { card: one }, has));
      } else b.push(say('Waiting for your opponent’s raid card.'));
    } else {
      title = R.winner === null ? 'Nobody wins the raid' : R.winner === v.seat ? `You win the raid with ${R.value}` : `Your opponent wins the raid with ${R.value}`;
      if (R.phase === 'claim') {
        if (R.winner !== v.seat) b.push(say('Waiting for the winner to claim the reward.'));
        else {
          const choose = (key, value) => () => { picked[key] = value; render(); };
          if (row.either) ['resource', 'symbol'].forEach(p => { const x = action(p === 'symbol' ? 'Tower card' : 'Essence', true, choose('reward', p)); x.setAttribute('aria-pressed', (picked.reward || 'resource') === p); b.push(x); });
          if (row.essence) b.push(...COLORS.map(c => iconAction(c, '', choose('color', c), c === color)));
          if (row.lanes && row.lanes.length > 1) row.lanes.forEach(l => { const x = action(l === 'magic' ? 'Magic item' : 'Mana card', true, choose('lane', l)); x.setAttribute('aria-pressed', (picked.lane || row.lanes[0]) === l); b.push(x); });
          if (row.picks > 1) row.lanes.forEach(l => { const x = action(`Second card: ${l === 'magic' ? 'magic item' : 'mana'}`, true, choose('lane2', l)); x.setAttribute('aria-pressed', (picked.lane2 || row.lanes[0]) === l); b.push(x); });
          if (row.symbol === 'tower' && me.ballistas.length >= 3) me.ballistas.forEach((t, k) => { const x = action(`If a ballista: replace ${art(t).name}`, true, choose('replace', k)); x.setAttribute('aria-pressed', (picked.replace || 0) === k); b.push(x); });
          b.push(act('Claim raid reward', 'claimRaid', { color, pick: picked.reward, lane: picked.lane, lane2: picked.lane2, replace: picked.replace }));
        }
      } else {
        b.push(say(R.gained && R.gained.length ? `Reward: ${R.gained.join(', ')}.` : 'No reward.'));
        if (mine && (R.winner === null || R.winner === v.seat)) b.push(act('Finish raid', 'finishRaid', {}));
        else b.push(say('Waiting for the raid to be finished.'));
      }
    }
    return [lead(`${v.locations.explore.name}. ${title}.`), ...section('Raid location', [card(v.locations.explore.name, v.locations.explore.img)]), side(1 - v.seat), battleLog(v, R.log), side(v.seat), bar(...b),
      ...section('Your hand (click to select)', R.hand.map(c => drawn(card(c.name, c.img, () => { picked.cards = sel.includes(c.id) ? [] : [c.id]; render(); }, sel.includes(c.id)), c.id)))];
  }
  function fight(v, me) {
    const f = v.fight, mine = f.active === v.seat, foe = v.players[1 - v.seat];
    if (f.held && picked.cards) picked.cards = picked.cards.filter(id => id !== f.held);
    const sel = picked.cards || (picked.cards = []), one = sel[0], held = me.hand.filter(c => sel.includes(c.id));
    const at = f.attack;
    const arena = () => {
      const top = mine ? 'def' : 'att', low = mine ? 'att' : 'def';
      const gap = text => el('span', { className: 'gap', textContent: text });
      const back = () => card('Face-down card', './combat_back.png');
      const column = (x, y) => { const c = el('div', { className: 'pair' }); c.append(x, y); return c; };
      const face = (k, key) => (k[key] ? card(k[key].name, k[key].img) : key === 'att' && k.hidden ? back() : gap('no card'));
      const pairs = el('div', { className: 'pairs' }), r = el('div', { className: 'arena' });
      pairs.append(column(el('strong', { textContent: 'Opponent' }), el('strong', { textContent: 'You' })), ...f.table.map(k => column(face(k, top), face(k, low))),
        ...(at && at.committed ? [column(mine ? gap('') : back(), mine ? back() : gap(''))] : []));
      r.append(pairs, battleLog(v));
      return r;
    };
    const b = [], mana = held.filter(c => c.mana).map(c => c.id), dragonCard = held.find(c => c.cls === 'dragon');
    const st = v.step, card1 = (held.find(c => !c.mana) || {}).id;
    if (v.owed) {
      if (mine) b.push(say('Your opponent is choosing a discard.'));
      else b.push(say(`Wrylixes: select a card to discard (${v.owed}).`), act('Discard selected card', 'discard', { card: one }, !!one));
    } else if (v.pause.length) {
      b.push(v.pause.includes(v.seat) ? act('Continue (done with abilities)', 'proceed', {}) : say('Your opponent may still use an ability.'));
    } else if (v.structs) {
      const q = v.structs, on = picked.st || (picked.st = []);
      if (q.seat !== v.seat) b.push(say('Waiting for your opponent’s structure targets.'));
      else b.push(say(`${q.name}: pick up to ${q.level} of your played cards.`), ...q.eligible.map(n => action(`${on.includes(n) ? '✓ ' : ''}Card ${n + 1}: ${at.clashes[n][q.key].name}`, true, () => flip(on, n))),
        act('Confirm structure', 'structure', { picks: on }));
    } else if (st) {
      if (st.at === 'spread' && mine) {
        const to = picked.to || (picked.to = []);
        b.push(say(`Extra targets (up to ${st.limit}):`), ...st.options.map((n, i) => action(`${to.includes(i) ? '✓ ' : ''}${n}`, true, () => flip(to, i))),
          act('Confirm targets', 'spread', { picks: to }), ...(dragonCard ? [act('Confirm with Blood boil', 'spread', { picks: to, boil: dragonCard.id })] : []));
      } else if (st.at === 'resist' && !mine) b.push(act('Resist', 'resist', {}), ...(st.bond ? [act('Resist with bond token', 'resist', { bond: true })] : []), act('Do not resist', 'resist', { resist: false }));
      else b.push(say('Waiting for your opponent’s damage choice.'));
    } else if (v.left && mine) {
      b.push(act(`Draw from deck (${v.left} left)`, 'drawOne', { from: 'deck' }), ...(me.reserve.length ? [act('Draw from mana reserve', 'drawOne', { from: 'mana' })] : []), act('Finish drawing', 'finishDraw', {}));
    } else if (v.reflex && !(mine && at)) {
      if (v.reflex.seat === v.seat) b.push(act(`Draw from deck (${v.reflex.left} left)`, 'reflexDraw', { from: 'deck' }), ...(me.reserve.length ? [act('Draw from mana reserve', 'reflexDraw', { from: 'mana' })] : []), act('Finish drawing', 'finishDraw', {}));
      else b.push(say('Your opponent is drawing reflex cards.'));
    } else if (picked.ab) {
      const { i, x } = picked.ab, info = art(x), slug = x.id.split('_')[1], use = (label, extra) => act(label, 'ability', { dragon: i, slug: x.id, card: card1, mana, ...extra }, reachable(extra));
      function reachable(t) {
        if (t.target === undefined) return true;
        const gap = (t.own ? me : foe).dragons[t.target].altitude - me.dragons[i].altitude;
        return info.type === 'dive' ? gap === -1 : info.range === undefined || Math.abs(gap) <= info.range;
      }
      b.push(say(`${info.name}: select the class card and mana, then choose.`));
      if (['mistform', 'lordofwinds'].includes(slug)) b.push(use('Up', { delta: 1 }), use('Down', { delta: -1 }));
      else if (['haste', 'providence', 'charge'].includes(slug)) b.push(use('Use', {}));
      else {
        const own = ['healinglight', 'healburst'].includes(x.id.split('_')[1]) || info.type === 'heal';
        f.units[own ? v.seat : 1 - v.seat].forEach(n => { const d = (own ? me : foe).dragons[n]; ['dragon', 'hero'].filter(w => w === 'dragon' || d.hero).forEach(who => b.push(use(who === 'hero' ? d.hero.name : d.name, { target: n, own, who }))); });
      }
      b.push(action('Cancel', true, () => { picked.ab = null; render(); }));
    } else if (f.flee) {
      if (!f.flee.chosen) b.push(...(mine ? [] : [...f.units[v.seat].map(i => action(`Pursue with ${me.dragons[i].name}`, true, () => flip(picked.who || (picked.who = []), i))), act(`Confirm ${(picked.who || []).length} pursuers`, 'pursue', { units: picked.who || [] })]));
      else if (!f.flee.sent) b.push(...f.units[v.seat].flatMap(i => { const two = f.flee.joust[i] || [], n = me.dragons[i].name;
        return two.length > 1 ? two.map((c, k) => act(`Ride with ${n}: ${c.name} (${k ? 'extra card' : 'top card'})`, 'chase', { dragon: i, extra: k === 1 })) : [act(`Ride with ${n}`, 'chase', { dragon: i })]; }),
        act('Skip', 'chase', { dragon: null }));
    } else if (f.mustShow && !mine) {
      b.push(say('Ginsilvin: select a card from your hand to show.'), act('Show selected card', 'showCard', { card: one }, !!one));
    } else if (at) {
      const lead1 = me.dragons[f.unit], veil = mine && lead1 && (lead1.copied || lead1.name) === 'Sphixas' && at.type === 'melee' && !f.table.length;
      if (mine) b.push(act('Play attack card', 'card', { card: one }, !!one && !at.committed && !f.mustShow),
        ...(veil ? [act('Play it face down until damage', 'card', { card: one, hidden: true }, !!one && !at.committed && !f.mustShow)] : []),
        act('End attack', 'endAttack', {}, !at.committed && !v.reflex && !f.mustShow), ...(f.mustShow ? [say('Your opponent must show a card.')] : v.reflex ? [say('Your opponent is drawing reflex cards.')] : []));
      else b.push(act('Play defence card', 'card', { card: one }, !!one && at.committed), act('Skip defence', 'card', { card: null }, at.committed));
    } else if (mine && f.unit === null) {
      b.push(...f.units[v.seat].flatMap(i => act(`Start turn: ${me.dragons[i].name}`, 'draw', { dragon: i })));
    } else if (mine && picked.type) {
      const type = picked.type, ready = type === 'melee' || (!!dragonCard && me.dragons[f.unit].chargeCount > 0);
      if (!ready) b.push(say('Breath needs a charge and a selected dragon card.'));
      else b.push(say('Choose a target:'), ...f.units[1 - v.seat].flatMap(i => { const d = foe.dragons[i]; return ['dragon', ...(d.hero ? ['hero'] : [])].map(w => act(w === 'hero' ? d.hero.name : d.name, 'attack', { type, who: w, dragon: i, dragonCard: type === 'breath' ? dragonCard.id : undefined }, d.altitude === me.dragons[f.unit].altitude)); }));
      b.push(action('Cancel', true, () => { picked.type = null; render(); }));
    } else if (mine) {
      b.push(...['melee', 'breath'].map(t => action(`${t} attack`, true, () => { picked.type = t; render(); })), act('Fly higher', 'altitude', { delta: 1 }), act('Fly lower', 'altitude', { delta: -1 }),
        act('Charge breath', 'charge', { cards: sel }, !!sel.length), act('Flee', 'flee', {}), act('End turn', 'endTurn', {}));
    }
    if (one) b.push(act('Play card effect', 'effect', { card: one }));
    if (one && !me.vanguard && me.hand.some(c => c.id === one && !c.mana)) b.push(act('Play as vanguard', 'setVanguard', { card: one }));
    if (me.vanguard && mine && at) b.push(act('End attack, vanguard as damage card', 'endAttack', { vanguard: true }, !at.committed && !v.reflex && !f.mustShow));
    if (me.vanguard && st && st.at === 'resist' && !mine) b.push(act('Resist with vanguard', 'resist', { vanguard: true }), ...(st.bond ? [act('Resist with vanguard and bond token', 'resist', { vanguard: true, bond: true })] : []));
    if (me.vanguard && f.flee && f.flee.chosen && !f.flee.sent) f.units[v.seat].forEach(i => b.push(act(`Ride ${me.dragons[i].name} with vanguard`, 'chase', { dragon: i, vanguard: true })));
    if (!picked.ab && !st) f.units[v.seat].forEach(i => { const d = me.dragons[i]; [...(d.abilities || []), ...((d.hero && d.hero.abilities) || [])].filter(x => x.level > 0 && !art(x).passive && !['fatesight', 'bloodboil', 'diamondscales', 'emanatingscales', 'searingpresence'].includes(x.id.split('_')[1])).forEach(x => b.push(action(`Ability: ${art(x).name}`, true, () => { picked.ab = { i, x }; render(); })));
      (d.abilities || []).concat((d.hero && d.hero.abilities) || []).filter(x => ['dragonability_providence', 'dragonability_lordofwinds'].includes(x.id) && x.level > 0 && d.hero && d.hero.bondTokens > 0).forEach(x => b.push(action(`Ability: ${art(x).name}`, true, () => { picked.ab = { i, x }; render(); }))); });
    f.units[v.seat].forEach(i => {
      const d = me.dragons[i];
      if (d.hero && d.hero.name === 'Lilieen Galadyn') me.burn.forEach(c => b.push(act(`${d.hero.name}: take back ${c.name}`, 'heroTalent', { dragon: i, card: one, take: c.id }, !!one)));
      else if (d.hero && d.hero.name === 'Faen Eldoar' && d.hero.items.length >= 2) [...d.hero.items.map(x => x.name), 'the new item'].forEach((n, k) => b.push(act(`${d.hero.name}: burn ${n}`, 'heroTalent', { dragon: i, card: one, burnItem: k }, !!one)));
      else if (d.hero) b.push(act(`Hero talent: ${d.hero.name} (burns selected card)`, 'heroTalent', { dragon: i, card: one }, !!one));
      const talent = d.copied || d.name, who = d.copied ? `${d.name} as ${talent}` : talent;
      if (talent === 'Helshingel') me.discard.forEach(c => b.push(act(`${who}: retrieve ${c.name}`, 'dragonTalent', { dragon: i, card: c.id })));
      else if (talent === 'Maleoron' || talent === 'Gelaynn') {
        const key = talent === 'Maleoron' ? 'att' : 'def';
        if (at && mine === (key === 'att') && i === (mine ? f.unit : at.target)) f.table.forEach((k, n) => { if (k[key]) b.push(act(`${who}: swap ${k[key].name} (card ${n + 1})`, 'dragonTalent', { dragon: i, card: one, clash: n }, !!one)); });
      } else if (TALENTS.includes(talent)) b.push(act(`Dragon talent: ${who}`, 'dragonTalent', { dragon: i, card: one }));
    });
    const hand = el('div', { className: 'hand' });
    hand.append(el('strong', { textContent: 'Your hand (click to select)' }), ...me.hand.map(c => { const b = drawn(card(c.name, c.img, c.id === f.held ? null : () => flip(sel, c.id), sel.includes(c.id)), c.id); if (c.id === f.held) { b.classList.add('locked'); b.disabled = true; } return b; }));
    const picks = [];
    if (f.search) picks.push(...section('Deck search: click the card to take', f.search.map(c => card(`${c.name} (${c.cls || 'mana'})`, c.img, () => send('searchTake', { card: c.id })))));
    if (f.look && f.look.length) {
      const [x, y] = f.look, place = (label, top, bottom) => act(label, 'arrange', { top, bottom });
      picks.push(...section('Top of your deck (first card is on top)', f.look.map(c => card(c.name, c.img))), bar(...(y
        ? [place('Keep order', [0, 1], []), place('Swap them', [1, 0], []), place(`${x.name} to bottom`, [1], [0]), place(`${y.name} to bottom`, [0], [1]), place('Both to bottom', [], [0, 1]), place('Both to bottom, swapped', [], [1, 0])]
        : [place('Keep on top', [0], []), place('Put on bottom', [], [0])])));
    }
    const target = at ? at.target : null, bolts = f.where.startsWith('raid on');
    return [lead(`Fight at: ${f.where}. ${mine ? 'Your turn.' : "Opponent's turn."}`), zone(v, 1 - v.seat, f.units[1 - v.seat], f.active !== 1 - v.seat, true, { bottom: mine ? target : null, bolts, focus: mine ? target : undefined }),
      arena(), zone(v, v.seat, f.units[v.seat], f.active !== v.seat, true, { top: mine ? f.unit : target, hand, bolts }), ...picks, bar(...b)];
  }
  function combat(v, me) {
    if (v.fight) return fight(v, me);
    if (v.clashAsk) return [lead(`Fight at: ${v.clashAsk.where}. Command clash.`), ...section('Your vanguard', me.vanguard ? [card(me.vanguard.name, me.vanguard.img)] : []),
      v.clashAsk.chosen ? say('Waiting for your opponent.') : bar(act('Use vanguard', 'vanguardClash', { use: true }, !!me.vanguard), act('Reveal top card', 'vanguardClash', { use: false }))];
    if (v.copy) return [battleLog(v), lead(`Fight at: ${v.copy.where}.`), ...(v.copy.seat !== v.seat ? [say('Your opponent is choosing a talent for Fauxas.')]
      : [say('Fauxas: choose a dragon talent for this combat.'), bar(...v.copy.options.map(name => act(name, 'copy', { name })), act('No talent', 'copy', { name: null }))])];
    const colors = picked.color || 'red', loc = d => d.location;
    const b = me.dragons.flatMap((d, i) => [
      ...(loc(d) === 'seek' ? [act(`Seek reward: ${d.name}`, 'seek', { dragon: i })] : []),
      ...(loc(d) === 'explore' && d.hero && v.locations.explore.rewards ? [act(`Raid with ${d.name}`, 'raid', { dragon: i }, !v.riderSent && !v.ready[v.seat] && !v.claimed[`${v.seat}:explore`])] : []),
      ...(loc(d) === 'attack' && d.hero ? [1, 2, 3, 4].slice(0, d.hero.command).map(n => act(`${d.name}: raid ${n} (more ballista shots)`, 'raid', { dragon: i, duration: n })) : [])]);
    const raid = v.raiding ? [bar(...COLORS.map(c => iconAction(c, '', () => { picked.color = c; render(); }, c === colors))),
      ...section('Play your raid card', me.hand.filter(c => !c.mana).map(c => card(c.name, c.img, () => send('raidCard', { card: c.id, color: colors }))))] : [];
    if (v.riderSent) raid.unshift(say('Rider chosen. Waiting for your opponent.'));
    if (v.aim && v.aim.seat !== v.seat) {
      const foe = v.players[1 - v.seat], aim = picked.aim || (picked.aim = []), n = me.ballistas.length;
      raid.push(say(`Aim your ballistas: ${aim.length} of ${n}.`), bar(...foe.dragons.map((d, i) => d.location === 'attack' && action(d.name, aim.length < n, () => { aim.push(i); render(); })), act('Fire', 'aim', { targets: aim }, aim.length === n), action('Clear', true, () => { picked.aim = []; render(); })));
    }
    if (v.raiding || v.aim) {
      const i = v.aim && v.aim.seat !== v.seat ? v.seat : 1 - v.seat, p = v.players[i];
      raid.unshift(...section('Empire under raid', [card(p.empire.name, p.empire.img), ...p.ballistas.map(x => tile(card(art(x).name, art(x).img), `Level ${x.level}, ammo ${x.ammo}`))]));
    }
    const seeker = me.dragons.findIndex(d => d.location === 'seek');
    if (v.peek) raid.push(...section('Top of the deck', v.peek.map(c => card(c.name, c.img))), bar(act('Keep this order', 'seek', { dragon: seeker, order: [0, 1] }), act('Swap them', 'seek', { dragon: seeker, order: [1, 0] }, v.peek.length > 1)));
    else if (seeker >= 0 && v.locations.seek.reward.reorder) raid.push(bar(...LANES.map(lane => act(`Look at ${lane} deck`, 'peek', { lane }))));
    return [battleLog(v), lead(v.ready[v.seat] ? 'Waiting for your opponent.' : 'Claim rewards and raid, then finish.'), bar(...b), ...raid, ...(v.rewards.length ? [el('h2', { textContent: 'Rewards claimed' }), ...v.rewards.map(say)] : [say('No rewards claimed yet.')]), act('Finish claiming', 'done', {}, !v.ready[v.seat])];
  }
  function levelup(v, me) {
    const b = me.dragons.flatMap((d, i) => [
      act(`${d.name}: reflexes (2 XP, has ${d.experience})`, 'raiseStat', { dragon: i, who: 'dragon', stat: 'reflexes' }),
      ...['large', 'huge', 'gigantic'].map(size => { const color = Object.keys(HATCH).find(k => HATCH[k].includes(d.type));
        return costly(`Grow ${d.name} ${size} (${SIZES[size].xp} XP)`, mkCost(0, 0, { [color]: SIZES[size].essence }), 'grow', { dragon: i, size, pay: payment() }); }),
      ...(d.hero ? ['command', 'ride', 'raid'].map(stat => act(`${d.hero.name}: ${stat} (2 XP, has ${d.hero.experience})`, 'raiseStat', { dragon: i, who: 'hero', stat })) : []),
      ...['hero', 'dragon'].flatMap(who => (((who === 'hero' ? d.hero : d) || {}).abilities || []).map(x => act(`Upgrade ${art(x).name} (${art(x).passive ? 2 : 1} XP)`, 'upgrade', { dragon: i, who, ability: x.id })))]);
    const learning = me.kingdomHand.flatMap((c, card) => (c.kind !== 'ability' ? [] : me.dragons.flatMap((d, i) => ['hero', 'dragon'].flatMap(who => {
      const u = who === 'hero' ? d.hero : d;
      const fits = u && (c.dragon ? who === 'dragon' && (!c.dragonType || c.dragonType === d.type)
        : who === 'hero' ? !c.heroCls || c.heroCls === u.cls : d.type === 'arcane' && c.heroCls === 'mage');
      return fits && !(u.abilities || []).some(x => x.id === c.id) ? [act(`${u.name}: learn ${c.name} (1 XP, has ${u.experience})`, 'learn', { card, dragon: i, who }, u.experience >= 1)] : [];
    }))));
    const sizes = Object.entries(SIZES).map(([size, g]) => sized({ size }, say(`${size}: ${g.xp} XP + ${g.essence} essence. Health ${g.health}, stamina ${g.stamina}, ride ${g.ride} (no rider), melee and breath +${g.bonus}, type resistance +1.`)));
    const other = lead(v.ready[1 - v.seat] ? 'Your opponent has finished levelling up.' : 'Your opponent is levelling up at the same time.');
    if (v.ready[v.seat]) return [lead('You have finished. Waiting for your opponent.'), other];
    return [other, ...sizes, bar(...b, ...learning), act('Finish level up', 'done', {}), ...purse(me)];
  }
  const restart = v => bar(act(v.again[v.seat] ? 'Restart requested' : v.again[1 - v.seat] ? 'Accept restart' : 'Restart game', 'restart', {}, !v.again[v.seat]));
  function play(v) {
    if (v.winner !== null) return [say(v.winner === 'draw' ? 'The game is a draw.' : v.winner === v.seat ? 'You win.' : 'Your opponent wins.'), restart(v)];
    const me = v.players[v.seat], foe = v.players[1 - v.seat];
    const steps = { kingdom, buy, fly: flying, combat, levelup };
    const head = el('p', { className: 'turn round' });
    const lead1 = v.dominance * (v.seat ? -1 : 1);
    const track = el('aside', { className: 'track' }), steps7 = el('div', {});
    steps7.append(...[-3, -2, -1, 0, 1, 2, 3].map(n => el('i', { className: n === Math.max(-3, Math.min(3, lead1)) ? 'now' : '', textContent: n === -3 ? 'L' : n === 3 ? 'W' : '' })));
    steps7.setAttribute('aria-label', `Dominance ${lead1}`);
    const key = el('div', {});
    key.append(el('img', { src: DOMINANCE_ICON, alt: 'Dominance' }), el('b', { textContent: `R${v.round}` }));
    track.append(key, steps7);
    const lift = body => { // the screen's explanation joins the round line
      const isLead = n => n.classList.contains('lead') && !(n.textContent.startsWith('Fight at') && (where.textContent = n.textContent));
      body.filter(n => n.textContent.startsWith('Fight at')).forEach(n => { where.textContent = n.textContent; n.remove(); });
      body = body.filter(n => !(n.classList.contains('lead') && n.textContent.startsWith('Fight at')));
      head.append(...body.filter(isLead).map(n => el('span', { textContent: n.textContent })));
      return [head, ...body.filter(n => !isLead(n)), restart(v), track];
    };
    if (v.raid) return lift(raidScreen(v, me));
    if (v.fight) return lift(fight(v, me));
    const rich = ['kingdom', 'buy', 'levelup'].includes(v.phase), home = v.phase === 'kingdom';
    if (mobile()) { // one group at a time, so nothing has to scroll
      const groups = {
        Actions: [...(rich ? [stats(me)] : []), ...(v.phase === 'combat' ? v.log.slice(-3).map(say) : []), ...steps[v.phase](v, me)],
        Yours: [...deckView(me), ...section('Your empire', holdings(me, true, v.phase !== 'combat')), ...(v.phase === 'buy' ? [] : section('Your units', units(me)))],
        Opponent: [stats(foe, 'Opponent:', `Kingdom hand ${foe.kingdomCount}, trainer ${foe.trainerCount}.`), ...section("Opponent's empire", holdings(foe, v.phase !== 'buy', v.phase !== 'combat')), ...(v.phase === 'buy' ? [] : section("Opponent's units", units(foe)))],
      };
      const open = groups[group] ? group : 'Actions';
      return lift([bar(...Object.keys(groups).map(n => { const b = action(n, true, () => { group = n; render(); }); b.setAttribute('aria-pressed', n === open); return b; })), ...groups[open]]);
    }
    return lift([...(rich ? [stats(me)] : []), ...(v.phase === 'combat' && !v.fight ? v.log.map(say) : []), ...(home ? [] : deckView(me)), ...(v.phase === 'buy' ? [] : section('Your empire', holdings(me, true, v.phase !== 'combat'))), ...steps[v.phase](v, me),
      // the buy screen has no empire card, dragons or heroes
      ...(v.phase === 'buy' ? [...section('Your buildings', holdings(me, false)), ...section("Opponent's buildings", holdings(foe, false))]
        : [...section('Your units', units(me)),
          ...(rich ? [stats(foe, 'Opponent:', `Kingdom hand ${foe.kingdomCount}, trainer ${foe.trainerCount}.`)] : []),
          ...section("Opponent's empire", holdings(foe, true, v.phase !== 'combat')), ...section("Opponent's units", units(foe))])]);
  }

  let browse = null, phaseSeen = '', group = 'Actions';
  // phones: shrink the screen until it fits, so there is no scrolling
  function fit() {
    const box = board.querySelector(':scope > .fit');
    if (!box) return;
    let z = 1;
    const apply = () => Object.assign(box.style, { width: `${100 / z}%`, transform: `scale(${z})` });
    apply();
    while (z > 0.4 && box.offsetHeight * z > board.clientHeight - 4) { z -= 0.05; apply(); }
    board.style.overflow = box.offsetHeight * z > board.clientHeight ? 'auto' : 'hidden';
  }
  addEventListener('fit', () => requestAnimationFrame(fit));
  // read-only look at another game state
  function status(v, p) {
    const me = v.players[v.seat], foe = v.players[1 - v.seat];
    const back = action('Back to the current state', true, () => { browse = null; render(); });
    const places = v.locations;
    const info = p === 'buy' ? market(v)
      : p === 'fly' ? (places ? section('Latest locations', [card('Mountain', places.mountain.img), card(places.explore.name, places.explore.img), card(places.seek.name, places.seek.img)]) : [say('No locations revealed yet.')])
      : p === 'levelup' ? me.dragons.map(d => say(`${d.name}: ${d.size}, ${d.experience} XP, reflexes ${d.reflexes}${d.hero ? `. ${d.hero.name}: ${d.hero.experience} XP, command ${d.hero.command}, ride ${d.hero.ride}, raid ${d.hero.raid}` : ''}`))
      : [...section('Your kingdom hand', me.kingdomHand.map(c => card(c.name, c.img))), ...section('Your mana reserve', me.reserve.map(c => card(c.name, c.img)))];
    return [say(`${LABELS[p]} status (view only)`), back, stats(me), ...(p === 'kingdom' ? deckView(me) : []), ...info, ...(p === 'buy' ? [] : [...section('Your units', units(me)), ...section('Your empire', holdings(me, true)),
      stats(foe, 'Opponent:'), ...section("Opponent's units", units(foe)), ...section("Opponent's empire", holdings(foe, true))])];
  }

  function render() {
    CardZoom.hide();
    where.textContent = '';
    document.body.classList.toggle('ingame', !!view);
    document.body.classList.toggle('inplay', !!view && view.stage === 'play');
    board.dataset.phase = view && !browse ? view.phase : '';
    const phase = view ? view.phase : 'setup';
    [...nav.children].forEach(b => {
      const p = b.dataset.phase;
      p === phase ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current');
      b.disabled = !(view && view.stage === 'play' && (p === phase || ['kingdom', 'buy', 'fly', 'levelup'].includes(p)));
      b.setAttribute('aria-pressed', p === browse);
      b.toggleAttribute('data-prep', p === 'fly' && !!view && !!view.prep && phase === 'fly' && !view.prep.every(Boolean));
      b.hidden = p === 'setup' && !!view && view.stage === 'play';
    });
    const scroll = () => board.querySelectorAll('.log').forEach(d => { d.scrollTop = d.scrollHeight; });
    queueMicrotask(scroll);
    board.replaceChildren(...(error ? [el('p', { className: 'error', role: 'alert', textContent: error })] : []), ...(view ? (browse ? status(view, browse) : { setup, draft, play }[view.stage](view)) : [say('Create or join a game to begin.')]));
    if (mobile()) {
      const box = el('div', { className: 'fit' });
      box.append(...[...board.children].filter(n => !n.classList.contains('track')));
      board.prepend(box); fit(); requestAnimationFrame(fit);
    }
  }
  const where = el('strong', {});
  PHASE_LIST.forEach(p => {
    const s = el('button', { type: 'button', textContent: LABELS[p], onclick: () => { browse = view && p !== view.phase ? p : null; render(); } });
    s.dataset.phase = p; nav.append(s);
  });
  nav.append(where);
  addEventListener('view', ({ detail }) => {
    view = detail;
    if (view.phase !== phaseSeen || view.stage !== 'play') { browse = null; phaseSeen = view.phase; }
    const hand = ((view.players && view.players[view.seat].hand) || []).map(c => c.id);
    fresh = hand.filter(id => !seen.includes(id)); seen = hand;
    const me = view.players && view.players[view.seat];
    const now = [view.seat, view.stage, view.pick, view.round, view.phase, view.buy && view.buy.step, me && me.kingdomCount, me && me.reserveCount, me && me.handCount, view.fight && view.fight.active, view.fight && !!view.fight.attack, view.left, view.step && view.step.at, view.aim && view.aim.seat, view.structs && view.structs.name, view.raid && view.raid.phase].join(':'); // selections reset when the choice in front of you changes
    if (now !== context) { context = now; picked = {}; }
    render();
  });
  addEventListener('net', ({ detail }) => {
    if (!detail.role) { browse = null; view = null; context = ''; picked = {}; render(); }
    else if (!view) board.replaceChildren(say(!window.Session || !window.Host ? 'A game file is missing or out of date. Upload all files again.'
      : detail.state === 'connected' ? 'Connected. Loading setup…' : 'Waiting for the connection…'));
  });
  addEventListener('refused', e => { error = e.detail; render(); });
  render();
})();
