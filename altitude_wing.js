// Shows the one wing that matches the dragon's current altitude (0-3).
// Put this inside the card's wrapper, and call it again on every combat re-render.
// inCombat is false outside a fight, including explore and empire raids.
function altitudeWing(wrapper, dragon, inCombat) {
  let img = wrapper.querySelector('.alt-wing');
  if (!inCombat || !Number.isInteger(dragon.altitude)) { if (img) img.remove(); return; }
  if (!img) {
    img = document.createElement('img');
    img.className = 'alt-wing';
    wrapper.appendChild(img);
  }
  img.src = `./wing_alt_${dragon.altitude}.svg`;
  img.alt = `Altitude ${dragon.altitude}`;
}
/* CSS
.dragon-wrap { position: relative; display: inline-block; margin-right: 34px; }
.dragon-wrap > .alt-wing { position: absolute; left: 100%; top: 0; height: 100%; width: auto; margin-left: 2px; }
*/
