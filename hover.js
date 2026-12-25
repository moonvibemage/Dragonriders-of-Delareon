// Card zoom. Purely local: nothing here touches the game or the network.
// The zoom ignores the pointer, so a click always lands on the card being hovered.
(() => {
  const zoom = document.getElementById('zoom');
  let current = null, blocked = null, timer;
  function hide() {
    clearTimeout(timer); current = null;
    zoom.classList.remove('show'); zoom.hidden = true;
  }
  function show(card) {
    const img = card.querySelector('img');
    if (!img || !card.isConnected || !img.complete || !img.naturalWidth) return;
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    const k = Math.min(1, (innerWidth - 16) / w0, (innerHeight - 16) / h0);
    const w = w0 * k, h = h0 * k, r = card.getBoundingClientRect();
    const clamp = (v, max) => Math.max(8, Math.min(v, max - 8));
    zoom.src = img.currentSrc || img.src;
    Object.assign(zoom.style, { width: `${w}px`, height: `${h}px`,
      left: `${clamp(r.left + (r.width - w) / 2, innerWidth - w)}px`,
      top: `${clamp(r.top + (r.height - h) / 2, innerHeight - h)}px` });
    zoom.hidden = false;
    zoom.offsetWidth; // restart the fade
    zoom.classList.add('show');
  }
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const card = e.target.closest('.card');
    if (card === current) return;
    hide();
    if (card !== blocked) blocked = null;
    if (!card || card === blocked) return;
    current = card;
    timer = setTimeout(show, 120, card);
  });
  document.documentElement.addEventListener('pointerleave', () => { hide(); blocked = null; });
  // After a click the card stays normal size until the pointer leaves it, so targets are clear.
  document.addEventListener('click', e => { const c = e.target.closest('.card'); hide(); blocked = c; }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);
  window.CardZoom = { hide }; // call when the board is redrawn
})();
