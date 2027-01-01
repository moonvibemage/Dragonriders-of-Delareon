// Mobile view: "Start rotated" support.
// MobileView.init(wrapper, stage, render): wrapper fills the screen, stage holds the game.
// Size the game from the stage, not from the window or vw/vh units.
const MobileView = (() => {
  let wrap, stage, onChange, prompt, turned = false;
  const KEY = 'delareon.startRotated';
  const get = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
  let rotated = get();
  const touch = () => matchMedia('(pointer: coarse)').matches;

  function apply() {
    if (!touch()) return;
    document.body.classList.add('m');
    const upright = innerHeight > innerWidth;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    turned = upright && rotated;
    Object.assign(stage.style, {
      position: 'absolute', left: '0', top: '0', transformOrigin: '0 0',
      width: (turned ? h : w) + 'px', height: (turned ? w : h) + 'px',
      transform: turned ? `translateX(${w}px) rotate(90deg)` : 'none'
    });
    stage.style.setProperty('--h', Math.round((turned ? wrap.clientWidth : wrap.clientHeight) * .275) + 'px');
    prompt.style.display = upright && !rotated ? 'flex' : 'none';
    onChange && onChange();
  }
  function set(value) {
    rotated = !!value;
    try { localStorage.setItem(KEY, rotated ? '1' : '0'); } catch {}
    document.querySelectorAll('input[data-start-rotated]').forEach(i => i.checked = rotated);
    apply();
  }
  // Put this in the create game, join game and menu screens.
  function checkbox() {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.startRotated = '';
    input.checked = rotated;
    input.onchange = () => set(input.checked);
    label.append(input, ' Start rotated (auto-rotate off)');
    return label;
  }
  // Pointer position in stage coordinates, for swipes.
  function point(e) {
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return turned ? { x: y, y: r.width - x } : { x, y };
  }
  function init(wrapper, gameStage, render) {
    wrap = wrapper; stage = gameStage; onChange = render;
    prompt = document.createElement('div');
    prompt.style.cssText = 'position:fixed;inset:0;z-index:999;display:none;flex-direction:column;gap:16px;align-items:center;justify-content:center;background:#17263a;color:#fff';
    prompt.append('Please rotate your phone', checkbox());
    document.body.append(prompt);
    addEventListener('resize', apply);
    // a tap enlarges the card; its buttons drive the normal card and action buttons underneath
    let replay = false;
    const board = () => document.getElementById('board');
    const press = el => { replay = true; el.click(); replay = false; };
    const usable = () => [...board().querySelectorAll('button.action:not(:disabled)')];
    stage.addEventListener('click', e => {
      const card = e.target.closest('#board .card'), img = card && card.querySelector('img');
      if (replay || !touch() || !img) return;
      e.stopPropagation(); e.preventDefault();
      const index = [...board().querySelectorAll('.card')].indexOf(card);
      const find = () => board().querySelectorAll('.card')[index];
      const pressed = () => find() && find().getAttribute('aria-pressed') === 'true';
      const selectable = card.hasAttribute('aria-pressed') && !!card.onclick, was = pressed();
      const select = on => { if (find() && pressed() !== on) press(find()); };
      // actions that only become available once this card is selected (not probed in setup, where it would drop picks)
      let extra = [];
      const fighting = board().dataset.phase === 'combat';
      if (selectable && !fighting && board().dataset.phase !== 'setup') {
        select(false);
        const base = usable().map(x => x.textContent);
        select(true);
        extra = usable().map(x => x.textContent).filter(t => !base.includes(t));
        select(was);
      } else if (selectable && !fighting && usable().concat([...board().querySelectorAll('button.action')]).some(x => x.textContent === 'Take card')) extra = ['Take card'];
      const big = document.createElement('div'), frame = document.createElement('div'), keys = document.createElement('div');
      big.id = 'press'; frame.className = 'frame'; keys.className = 'keys';
      const button = (text, run, to = keys, cls = 'action') => { const x = document.createElement('button'); x.type = 'button'; x.className = cls; x.textContent = text; x.onclick = () => { big.remove(); run && run(); }; to.append(x); return x; };
      const close = () => { if (selectable) select(false); };
      extra.forEach(text => button(text, () => { if (selectable) select(true); const x = usable().find(y => y.textContent === text); x && x.click(); }));
      frame.append(img.cloneNode(), keys); big.append(frame);
      if (selectable) button('Select', () => select(true), frame, 'pick');
      else if (card.onclick) button('Select', () => find() && press(find()), frame, 'pick');
      button('✕', close, frame, 'shut').setAttribute('aria-label', 'Close');
      big.onclick = ev => { if (ev.target === big) { big.remove(); close(); } };
      stage.append(big);
    }, true);
    apply();
  }
  return { init, set, checkbox, point, isRotated: () => turned };
})();
