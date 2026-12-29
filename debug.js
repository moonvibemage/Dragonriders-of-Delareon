// Debug tools (Player 1 only): card catalogue, card placement and the open / next / pov buttons.
(() => {
  const region = d => Object.keys(EGG_REGION).find(c => EGG_REGION[c] === d.region);
  // type -> [filter names, list]. Every entry has a unique key, a name and a card.
  const e = (key, name, card, f = {}) => ({ key, name, card, f });
  const TYPES = {
    'Battle card': [['color', 'class', 'power'], () => CARDS.map(c => e(c.id, `${c.name} (${c.cls})`, c, { color: c.color, class: c.cls, power: c.power }))],
    'Mana card': [['color', 'power'], () => MANA_CARDS.map(c => e(c.id, c.id, c, { color: c.color, power: c.power }))],
    Dragon: [['type'], () => DRAGON_CARDS.map(c => e(c.name, c.name, c, { type: c.type }))],
    Hero: [['class', 'race'], () => HEROES.map(c => e(c.name, c.name, c, { class: c.cls, race: Object.keys(RACE_RESIST).find(r => RACE_RESIST[r] === c.resist) }))],
    'Magic item': [['tier'], () => MAGIC_ITEMS.map(c => e(c.id, c.name, c, { tier: c.tier }))],
    Ability: [['owner'], () => ABILITIES.map(c => e(c.id, c.name, c, { owner: c.dragon ? `dragon: ${c.dragonType || 'any'}` : c.heroCls || 'any hero' }))],
    Structure: [['kind'], () => STRUCTURES.map(c => e(c.id, c.name, c, { kind: c.kind }))],
    Egg: [['color'], () => COLORS.flatMap(color => [e(`${color}:`, `${color} unhatchable egg`, { color, dragon: null, img: IMAGES.eggs[color] }, { color }),
      ...DRAGON_CARDS.filter(d => region(d) === color).map(d => e(`${color}:${d.name}`, d.name, { color, dragon: d.name, img: d.img }, { color }))])],
    Mountain: [['region'], () => Object.entries(MOUNTAINS).flatMap(([r, m]) => m.variants.map((img, i) => e(`${r}:${i}`, `${m.name} ${i + 1}`, { region: r, level: 1, img }, { region: r })))],
    Empire: [[], () => EMPIRES.map(c => e(c.name, c.name, c))],
  };

  // Replaces the first card matching `same` (else `any`) across the piles, or adds to `home`.
  function place(piles, home, card, replace, same, held) {
    for (const test of replace ? [same, () => true] : []) {
      for (const pile of piles) {
        const i = pile.findIndex(x => x.id !== held && !x.mana === !card.mana && test(x));
        if (i >= 0) { pile[i] = card; return; }
      }
    }
    home.unshift(card); // top of a deck, so it is drawn next
  }
  const must = (ok, msg) => { if (!ok) throw new Error(msg); };

  function add(s, seat, { type, key, replace }) {
    must(s.stage === 'play', 'Cards can be added after the draft');
    must(Object.hasOwn(TYPES, type), 'Unknown card type');
    const found = TYPES[type][1]().find(x => x.key === key);
    must(found, 'Unknown card');
    const g = s.game, p = g.players[seat], c = { ...found.card }, fighting = !!(s.combat || s.raid);
    const uid = `${c.id}_dbg${s.rev}`;
    if (type === 'Battle card') {
      const card = { ...c, id: uid };
      const same = x => !x.mana && x.cls === c.cls;
      const piles = [p.hand.filter(x => !x.mana).length ? p.hand : [], p.deck], home = fighting ? p.hand : p.deck;
      place(piles, home, card, replace, same, s.hold);
    } else if (type === 'Mana card') {
      const card = { ...c, id: uid };
      place([p.hand, p.kingdomHand, p.manaDeck], fighting ? p.hand : p.kingdomHand, card, replace, x => x.mana && x.color === c.color, s.hold);
    } else if (type === 'Dragon') {
      const old = replace && (p.dragons.find(d => d.type === c.type) || p.dragons[0]);
      if (old) {
        if (old.type !== c.type) old.abilities = [];
        Object.assign(old, c, { copied: null });
      } else {
        must(p.dragons.length < 3, '3 dragons already deployed. Use replace.');
        p.dragons.push({ ...c, size: 'medium', health: 6, maxHealth: 6, stamina: 4, maxStamina: 4, reflexes: 2, ride: 4, resist: {}, experience: 0 });
        if (s.orders) s.orders[seat] = null;
      }
    } else if (type === 'Hero') {
      const d = replace ? p.dragons.find(x => x.hero && x.hero.cls === c.cls) || p.dragons.find(x => x.hero) || p.dragons[0] : p.dragons.find(x => !x.hero);
      must(d, replace ? 'No dragon deployed' : 'Every dragon has a rider. Use replace.');
      if (d.hero) p.kingdomHand.push(...d.hero.items);
      d.hero = newHero({ ...c, kind: 'hero' });
    } else if (type === 'Magic item') {
      const heroes = p.dragons.map(d => d.hero).filter(Boolean);
      let hero = replace && heroes.find(h => h.items.some(x => x.slot === c.slot));
      hero = hero || (replace ? heroes.find(h => h.items.length) : null) || heroes.find(h => h.items.length < 2);
      must(hero, 'No hero has a free item slot');
      if (replace && hero.items.length) {
        const i = Math.max(0, hero.items.findIndex(x => x.slot === c.slot));
        applyItem(hero, hero.items.splice(i, 1)[0], -1);
      }
      must(hero.items.length < 2, 'No hero has a free item slot. Use replace.');
      hero.items.push({ ...c, id: uid }); applyItem(hero, c, 1);
    } else if (type === 'Ability') {
      const units = p.dragons.flatMap(d => (c.dragon ? (!c.dragonType || c.dragonType === d.type ? [d] : [])
        : [d.hero && (!c.heroCls || c.heroCls === d.hero.cls) && d.hero, d.type === 'arcane' && c.heroCls === 'mage' && d].filter(Boolean)));
      const who = units.find(u => !(u.abilities || []).some(x => x.id === c.id));
      must(who, 'No unit can learn this ability');
      who.abilities = who.abilities || [];
      const learned = { id: c.id, level: 1 };
      const drop = replace && who.abilities.length ? who.abilities.splice(0, 1, learned)[0] : (who.abilities.push(learned), null);
      const melee = (id, n) => { if (id === 'dragonability_diamondscales') who.resist.melee = (who.resist.melee || 0) + n; };
      if (drop) melee(drop.id, -drop.level);
      melee(c.id, 1);
    } else if (type === 'Structure') {
      const ballista = c.kind === 'ballista', list = ballista ? p.ballistas : p.structures;
      const card = ballista ? { id: c.id, element: c.element, level: 1, ammo: 2 } : { id: c.id, level: 1 };
      if (replace && list.length) list[Math.max(0, list.findIndex(x => x.id === c.id))] = card;
      else { must(!ballista || list.length < 3, '3 ballistas already. Use replace.'); list.push(card); }
    } else if (type === 'Egg') {
      const eggs = p.clutch[c.color];
      if (replace && eggs.length) eggs[0] = c.dragon;
      else { eggs.push(c.dragon); p.eggs[c.color] += 1; }
    } else if (type === 'Mountain') {
      if (replace && p.mountains.length) p.mountains[Math.max(0, p.mountains.findIndex(m => m.region === c.region))] = c;
      else p.mountains.push(c);
    } else p.empire = c;
    s.journal = [...(s.journal || []), `Debug: ${found.name} given to Player ${seat + 1}.`].slice(-100);
  }
  window.Debug = { add };

  // ---- Buttons and menu ----
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const box = el('aside', { id: 'debugBox', hidden: true });
  document.body.append(box);
  let open = false, replace = false, type = 'Battle card', filters = {}, seat = 0;
  function render() {
    const button = (textContent, onclick, pressed) => { const b = el('button', { type: 'button', textContent, onclick }); if (pressed !== undefined) b.setAttribute('aria-pressed', pressed); return b; };
    const select = (label, value, options, onchange) => el('label', {}, `${label} `, el('select', { onchange: ev => { onchange(ev.target.value); render(); } },
      ...options.map(o => el('option', { value: o, textContent: o, selected: String(o) === String(value) }))));
    let menu = null;
    if (open) {
      const [names, list] = TYPES[type], all = list();
      const shown = all.filter(x => names.every(n => !filters[n] || filters[n] === 'all' || String(x.f[n]) === filters[n]));
      menu = el('div', { className: 'menu' },
        button(replace ? 'Mode: replace' : 'Mode: add', () => { replace = !replace; render(); }),
        select('Card type', type, Object.keys(TYPES), v => { type = v; filters = {}; }),
        ...names.map(n => select(n, filters[n] || 'all', ['all', ...new Set(all.map(x => x.f[n]))], v => { filters[n] = v; })),
        el('div', { className: 'list' }, ...shown.map(x => {
          const b = button('', () => Session.act('debugAdd', { type, key: x.key, replace }));
          b.append(el('img', { src: x.card.img, alt: '', loading: 'lazy' }), x.name);
          return b;
        })));
    }
    const scroll = box.querySelector('.list'), top = scroll ? scroll.scrollTop : 0;
    box.replaceChildren(...[menu, el('div', { className: 'keys' }, el('span', { textContent: `Player ${seat + 1}` }),
      button('Open', () => { open = !open; render(); }, open),
      button('Next', () => Session.act('debugNext', {})),
      button('POV', () => Session.switchPov()))].filter(Boolean));
    if (top && box.querySelector('.list')) box.querySelector('.list').scrollTop = top;
  }
  addEventListener('view', ({ detail }) => { box.hidden = !detail.debug; seat = detail.seat; if (detail.debug) render(); });
  addEventListener('net', ({ detail }) => { if (detail.role !== 'host') box.hidden = true; });
})();
