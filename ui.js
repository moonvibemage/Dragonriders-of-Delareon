// Stage 1: layout preview. Later stages replace the sample cards with the live game view.
(() => {
  const PHASE_LIST = ['setup', ...PHASES];
  const LABELS = { setup: 'Setup', kingdom: 'Kingdom', buy: 'Buy', fly: 'Fly', combat: 'Combat', levelup: 'Level up' };
  const nav = document.getElementById('phases'), board = document.getElementById('board');
  const WIDE = /\/(dragon_|egg_|empire_|explore_|seek_|domemountains|vulcanicmountains|ultramountains)/;
  const some = (list, n = 6) => list.slice(0, n).map(x => [x.name, x.img]);
  const mountains = Object.values(MOUNTAINS).map(m => [m.name, m.variants[0]]);
  const SAMPLES = {
    setup: { Empires: some(EMPIRES), Heroes: some(HEROES), Mountains: mountains },
    kingdom: { 'Mana cards': some(MANA_CARDS), 'Magic items': some(MAGIC_ITEMS), Eggs: Object.entries(IMAGES.eggs).map(([k, v]) => [`${k} egg`, v]) },
    buy: { 'Battle cards': some(CARDS), Structures: some(STRUCTURES), Abilities: some(ABILITIES) },
    fly: { Mountains: mountains, Explore: some(LOCATIONS.explore), Seek: some(LOCATIONS.seek) },
    combat: { Dragons: some(DRAGON_CARDS), 'Battle cards': some(CARDS.filter(c => c.color === 'red')) },
    levelup: { Dragons: some(DRAGON_CARDS.slice(6)), Heroes: some(HEROES.slice(6)) },
  };
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  function card([name, src]) {
    const b = el('button', { type: 'button', className: WIDE.test(src) ? 'card wide' : 'card' });
    b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', 'false');
    const img = el('img', { src, alt: '', draggable: false });
    img.onerror = () => { b.textContent = `${name} (missing ${src})`; };
    b.append(img);
    b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    return b;
  }
  function render(phase) {
    CardZoom.hide();
    [...nav.children].forEach(b => (b.dataset.phase === phase ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    board.replaceChildren(...Object.entries(SAMPLES[phase]).flatMap(([title, list]) => {
      const row = el('div', { className: 'row' });
      row.append(...list.map(card));
      return [el('h2', { textContent: title }), row];
    }));
    // fetch the next state's images ahead of time
    const next = PHASE_LIST[(PHASE_LIST.indexOf(phase) + 1) % PHASE_LIST.length];
    Object.values(SAMPLES[next]).flat().forEach(([, src]) => { new Image().src = src; });
  }
  PHASE_LIST.forEach(p => {
    const b = el('button', { type: 'button', textContent: LABELS[p], onclick: () => render(p) });
    b.dataset.phase = p; nav.append(b);
  });
  render('setup');
})();
