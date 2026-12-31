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
    stage.style.setProperty('--h', Math.round((turned ? wrap.clientWidth : wrap.clientHeight) * .34) + 'px');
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
    // long press enlarges a card; a normal tap still selects it
    let timer, held = false;
    const cancel = () => clearTimeout(timer);
    stage.addEventListener('pointerdown', e => {
      held = false;
      const img = touch() && e.target.closest('.card') && e.target.closest('.card').querySelector('img');
      if (img) timer = setTimeout(() => {
        held = true;
        const big = document.createElement('div'), copy = img.cloneNode();
        big.id = 'press'; big.append(copy); big.onclick = () => big.remove();
        stage.append(big);
      }, 450);
    });
    ['pointerup', 'pointercancel', 'pointermove'].forEach(t => stage.addEventListener(t, e => { if (t !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 4) cancel(); }));
    stage.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
    apply();
  }
  return { init, set, checkbox, point, isRotated: () => turned };
})();
