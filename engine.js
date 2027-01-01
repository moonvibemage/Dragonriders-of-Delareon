// Dragonriders rules engine (prototype). Runs in Node and the browser.
// Every value marked PLACEHOLDER is a guess to replace with your real card data.

const ATTACKS = ['melee', 'magic', 'breath'];
const TIE_ORDER = {
  melee: ['dragon', 'knight', 'zealot', 'mage'],
  magic: ['dragon', 'mage', 'zealot', 'knight'],
  breath: ['dragon', 'zealot', 'mage', 'knight'],
};
// Dragon type -> element used for breath resistance.
const ELEMENT = { flame: 'fire', frost: 'ice', divine: 'divine', storm: 'electricity', arcane: 'arcane', phantom: 'enervation' };
const MAX_ATTACKS = 3;
// Largest altitude difference for melee and breath. Magic is spells only, with each card's own range.
const ATTACK_RANGE = { melee: 0, breath: 0 };

// ---- Card data: blue and green combat cards from your card images ----
// Each card is ONE class (knight, zealot, mage or dragon) with its own damage numbers.
// FX: [name, power, effect text, color, clash bonus {kind, as}]
const FX = {
  dodge: ['Epic Dodge', 3, 'The next defence card you play gains +2', 'blue', null],
  maneuver: ['Maneuver', 2, 'Gain +1 to next melee attack or melee defence card', 'blue', null],
  evade: ['Evade', 2, 'Bonus if this wins: the next defence card you play gains +1', 'blue', null],
  raid: ['Swift Raid', 1, 'Gain +1 if played as raid', 'blue', { kind: 'raid' }],
  ride: ['Deft Ride', 1, 'Gain +1 as ride clash', 'blue', { kind: 'ride' }],
  soar: ['Soar', 2, 'Play at the beginning of your command: change the altitude of this unit by 1', 'blue', null],
  blow: ['Crushing Blow', 1, 'Gain +1 if played as melee attack', 'red', { kind: 'melee', as: 'attack' }],
  block: ['Mighty Block', 1, 'Gain +1 if played as melee defence', 'red', { kind: 'melee', as: 'defence' }],
  breath: ['Expand Breath', 2, 'Bonus if this wins: +1 breath damage', 'red', null],
  incant: ['Incantation', 2, 'Put a mana card from your mana reserve into your hand', 'green', null],
  empower: ['Empower Melee', 2, 'Bonus if this wins: +1 melee damage', 'red', null],
  overwhelm: ['Overwhelming Power', 3, 'The next melee attack card you play gains +2', 'red', null],
  enhance: ['Enhance Magic', 2, 'Bonus if this wins: +1 magic damage', 'red', null],
  insight: ['Insight', 2, 'Bonus if this wins: draw a card', 'green', null],
  prepare: ['Prepare', 2, 'Play as attacker or defender: draw two cards', 'green', null],
  arcana: ['Raw Arcana', 1, 'Gain +1 if played as magic attack', 'green', { kind: 'magic', as: 'attack' }],
  counter: ['Counterspell', 1, 'Gain +1 if played as magic defence', 'green', { kind: 'magic', as: 'defence' }],
  enigma: ['Enigmatic Incantation', 3, 'Draw two cards and put a mana card from your mana reserve into your hand', 'green', null],
};
// [effect, class, melee, magic, breath, max-resistance type]
const ROWS = [
  ['dodge', 'mage', 2, 2, 1, 'magic'], ['dodge', 'dragon', 2, 2, 2, 'melee'],
  ['dodge', 'knight', 2, 1, 2, 'melee'], ['dodge', 'zealot', 1, 2, 2, 'breath'],
  ['maneuver', 'mage', 1, 2, 1, 'magic'], ['maneuver', 'zealot', 1, 1, 2, 'melee'],
  ['maneuver', 'knight', 2, 1, 1, 'melee'], ['maneuver', 'dragon', 2, 2, 1, 'magic'],
  ['evade', 'mage', 2, 1, 1, 'breath'], ['evade', 'knight', 1, 1, 2, 'magic'],
  ['evade', 'zealot', 1, 2, 1, 'breath'], ['evade', 'dragon', 1, 2, 2, 'melee'],
  ['raid', 'dragon', 1, 1, 2, 'breath'], ['raid', 'mage', 1, 1, 1, 'breath'],
  ['raid', 'knight', 1, 1, 1, 'magic'], ['raid', 'zealot', 1, 1, 1, 'breath'],
  ['ride', 'dragon', 1, 2, 1, 'magic'], ['ride', 'mage', 1, 1, 1, 'magic'],
  ['ride', 'knight', 1, 1, 1, 'melee'], ['ride', 'zealot', 1, 1, 1, 'breath'],
  ['soar', 'knight', 1, 2, 1, 'melee'], ['soar', 'dragon', 2, 1, 2, 'breath'],
  ['soar', 'zealot', 2, 1, 1, 'breath'], ['soar', 'mage', 1, 1, 2, 'magic'],
  ['arcana', 'knight', 1, 1, 1, 'breath'], ['arcana', 'zealot', 1, 1, 1, 'melee'],
  ['arcana', 'dragon', 1, 1, 2, 'breath'], ['arcana', 'mage', 1, 1, 1, 'magic'],
  ['counter', 'mage', 1, 1, 1, 'magic'], ['counter', 'knight', 1, 1, 1, 'melee'],
  ['counter', 'zealot', 1, 1, 1, 'breath'], ['counter', 'dragon', 2, 1, 1, 'melee'],
  ['enigma', 'mage', 1, 2, 2, 'breath'], ['enigma', 'knight', 2, 2, 1, 'magic'],
  ['enigma', 'zealot', 2, 1, 2, 'melee'], ['enigma', 'dragon', 2, 2, 2, 'magic'],
  ['insight', 'knight', 1, 1, 2, 'breath'], ['insight', 'mage', 1, 2, 1, 'magic'],
  ['prepare', 'mage', 2, 1, 1, 'melee'], ['prepare', 'knight', 2, 1, 1, 'magic'],
  ['prepare', 'zealot', 1, 1, 2, 'breath'], ['prepare', 'dragon', 2, 1, 1, 'melee'],
  ['incant', 'dragon', 1, 1, 2, 'breath'],
  ['blow', 'dragon', 2, 1, 1, 'melee'], ['blow', 'knight', 1, 1, 1, 'melee'],
  ['blow', 'mage', 1, 1, 1, 'melee'], ['blow', 'zealot', 1, 1, 1, 'magic'],
  ['block', 'mage', 1, 1, 1, 'magic'], ['block', 'knight', 1, 1, 1, 'melee'],
  ['block', 'zealot', 1, 1, 1, 'breath'], ['block', 'dragon', 1, 2, 1, 'magic'],
  ['breath', 'dragon', 2, 1, 2, 'melee'], ['breath', 'mage', 1, 2, 1, 'magic'],
  ['breath', 'knight', 1, 1, 2, 'breath'],
  ['empower', 'zealot', 1, 2, 1, 'magic'], ['empower', 'mage', 1, 1, 2, 'melee'],
  ['overwhelm', 'knight', 1, 2, 2, 'breath'], ['overwhelm', 'mage', 2, 1, 2, 'melee'],
  ['overwhelm', 'dragon', 2, 2, 2, 'breath'], ['overwhelm', 'zealot', 2, 2, 1, 'magic'],
  ['enhance', 'knight', 1, 2, 1, 'melee'], ['enhance', 'mage', 2, 1, 1, 'magic'],
  ['enhance', 'zealot', 1, 1, 2, 'breath'],
  ['insight', 'zealot', 1, 2, 1, 'magic'], ['insight', 'dragon', 2, 2, 1, 'magic'],
  ['incant', 'mage', 1, 1, 2, 'breath'], ['incant', 'knight', 1, 2, 1, 'melee'], ['incant', 'zealot', 1, 1, 2, 'breath'],
  ['enhance', 'dragon', 1, 2, 2, 'breath'], ['empower', 'knight', 2, 1, 1, 'melee'], ['breath', 'zealot', 2, 1, 1, 'breath'],
  ['empower', 'dragon', 2, 2, 1, 'magic'],
];
// Image file names: ./<color>_<slug>_<class>.png, stored next to the single-file HTML (relative paths for the GitHub page)
const IMG_SLUG = { dodge: 'epicdodge', maneuver: 'combatmaneuver', evade: 'evade', raid: 'raid', ride: 'ride', soar: 'soar',
  arcana: 'arcana', counter: 'counterspell', enigma: 'enigmaticincantation', insight: 'insight', prepare: 'prepare', incant: 'incantation',
  blow: 'blow', block: 'block', breath: 'breath', empower: 'melee', enhance: 'magic', overwhelm: 'overwhelmingpower' };
const CARDS = ROWS.map(([fx, cls, melee, magic, breath, max]) => ({
  id: `${FX[fx][3]}_${fx}_${cls}`, name: FX[fx][0], color: FX[fx][3], cls, power: FX[fx][1], effect: FX[fx][2],
  bonus: FX[fx][4], dmg: { melee, magic, breath }, white: [max],
  img: `./${FX[fx][3]}_${IMG_SLUG[fx]}_${cls}.png`,
}));

// ---- Dragon cards (the mount cards): type, talent kind and talent text ----
// Talents are resolved by name in the combat functions (see has()).
const DRAGON_REGION = { flame: 'volcanic', divine: 'volcanic', frost: 'dome', storm: 'dome', phantom: 'ultra', arcane: 'ultra' };
const EGG_REGION = { red: 'volcanic', blue: 'dome', green: 'ultra' }; // eggs are burned to gain mana cards
// [name, type, talent kind, talent text]
const DRAGON_NO = { Ignifis: 1, Felereon: 2, Zabimarus: 3, Ardeana: 4, "Glynn'gim": 1, Deusek: 2, Gelaynn: 3, Wyllemion: 4,
  Gelumion: 1, Glacidus: 2, Tokiram: 3, Wrylixes: 4, Quinnwar: 1, Helshingel: 2, Juxtanus: 3, "Kel'zarak": 4,
  Dllaxim: 1, Fauxas: 2, Maleoron: 3, Sphixas: 4, Tsukinaw: 1, Kazefal: 2, Ginsilvin: 3, Konofear: 4 };
const DRAGON_CARDS = [
  ['Ignifis', 'flame', 'passive', 'Your red damage cards deal extra 1 fire damage'],
  ['Zabimarus', 'flame', 'active', 'Discard a card: this turn each damage instance deals extra 1 fire damage'],
  ['Ardeana', 'flame', 'bonus', 'Your last melee attack gains +1'],
  ['Deusek', 'divine', 'passive', 'For each divine damage instance this unit deals, Deusek heals 1'],
  ['Wyllemion', 'divine', 'passive', 'Return a card to the top of your deck: gain +1 to the next defence'],
  ['Tokiram', 'frost', 'passive', 'Your blue damage cards deal extra 1 ice damage'],
  ['Glacidus', 'frost', 'passive', 'Dragon cards played for Glacidus gain +1 as breath attack'],
  ['Wrylixes', 'frost', 'passive', 'For each ice damage instance Wrylixes deals, your opponent must discard a card if able'],
  ['Gelumion', 'frost', 'bonus', 'Your last magic defence gains +1'],
  ['Quinnwar', 'storm', 'bonus', 'Spend 1 stamina: draw a card'],
  ['Helshingel', 'storm', 'active', 'Spend 1 health and 1 stamina: put a card from your discard pile into your hand'],
  ['Juxtanus', 'storm', 'passive', 'May play a 4th melee attack, then the defender may play a defence'],
  ["Kel'zarak", 'storm', 'passive', 'Return a card to the bottom of your deck: gain +1 this turn (icon unclear)'],
  ['Maleoron', 'phantom', 'active', 'Spend 1 stamina: swap one of your melee attacks with one from your hand'],
  ['Fauxas', 'phantom', 'passive', 'May gain a dragon talent from any dragon in this combat, for this combat'],
  ['Dllaxim', 'phantom', 'bonus', 'Your last melee defence gains +1'],
  ['Sphixas', 'phantom', 'passive', 'May play your first melee attack of the turn face down; flip it before damage'],
  ['Tsukinaw', 'arcane', 'bonus', 'Your last magic attack gains +1'],
  ['Kazefal', 'arcane', 'active', 'Spend a mana card: search your deck for a card of that color, show it, put it in hand, shuffle'],
  ['Konofear', 'arcane', 'passive', 'Your green damage cards deal extra 1 arcane damage'],
  ['Felereon', 'flame', 'passive', 'The first time you charge breath for Felereon in a combat, gain extra charge'],
  ['Gelaynn', 'divine', 'passive', 'Spend 1 stamina: swap one of your defences with one from your hand'],
  ["Glynn'gim", 'divine', 'bonus', 'You may look at the top 2 cards of your combat deck, put each on top or bottom'],
  ['Ginsilvin', 'arcane', 'passive', 'At the beginning of your first melee attack the defender must show a card from their hand'],
].map(([name, type, kind, text]) => ({ name, type, kind, text, region: DRAGON_REGION[type], img: `./dragon_${type}_${DRAGON_NO[name]}.png` }));

// ---- Hero cards: race, class, burn ability, race resistance element ----
// A hero ability is used by burning a card of the hero's class. Health, command, ride and raid are not on the cards yet.
const RACE_RESIST = { elf: 'divine', dryad: 'electricity', toad: 'enervation', gnome: 'fire', dwarf: 'ice' };
// [name, race, class, ability text]
const HEROES = [
  ['Adanela Elthien', 'elf', 'mage', 'Draw the top mana card from the buy deck'],
  ['Elian Nibelem', 'elf', 'knight', '+2 melee resistance this turn'],
  ['Lilieen Galadyn', 'elf', 'zealot', 'Take a card from your burned cards and put it in your hand'],
  ['Faen Eldoar', 'dryad', 'mage', 'Wield the top card from the magic item deck; burn one if you wield 3'],
  ['Eghae Greenheart', 'dryad', 'knight', 'Green cards played for this unit gain +1 until end of this turn'],
  ['Eldei Embergaze', 'dryad', 'zealot', 'Draw a card after each time you play a red card this turn'],
  ['Shlagom the Manyhanded', 'toad', 'mage', 'Draw 2 cards'],
  ['Robin The Bannerless', 'toad', 'knight', '+2 to the next raid card you play this turn'],
  ['Zsam the Saint', 'toad', 'zealot', '+2 divine, enervation, fire, ice and electricity resistance this turn'],
  ['Filime Craftsong', 'gnome', 'mage', '+1 to the next magic attack for each magic item Filime wields'],
  ['Shyvie Delebele', 'gnome', 'knight', 'Gain +2 ride until end of this round'],
  ['Spirin Wheelghast', 'gnome', 'zealot', '+1 to the next melee attack for each blue card you have played this turn'],
  ['Mogna Starhammer', 'dwarf', 'mage', '+2 arcane damage this turn'],
  ['Feben Platinumbeard', 'dwarf', 'knight', 'Knight cards played for this unit gain +1 until end of this turn'],
  ['Hadir Dawnfist', 'dwarf', 'zealot', '+2 breath damage this turn'],
].map(([name, race, cls, text]) => ({ name, race, cls, text, resist: RACE_RESIST[race],
  img: race === 'dwarf' && cls === 'mage' ? './hero_dwarf_mage.png' : `./hero_${race}_dragonrider_${cls}.png` }));

// ---- Starting stats and the start-of-game draft ----
// Stamina is NOT given yet (PLACEHOLDER 4). Resistance values are not given either.
const START = { hero: { health: 4, command: 2, ride: 2, raid: 2 }, dragon: { health: 6, reflexes: 2, stamina: 4 } };
// One entry per pool, in order. The list length (6) is also the hand cap: each player takes one card per pool.
const DRAFT_STEPS = [
  { power: 1, classes: ['dragon'] },
  ...Array(3).fill({ power: 1, classes: ['knight', 'mage', 'zealot'] }),
  ...Array(2).fill({ power: 2, classes: ['knight', 'mage', 'zealot'] }),
];
const HAND_CAP = DRAFT_STEPS.length;
const POOL_SIZE = 3;

// Draft state machine: deal 3 -> first pick -> second pick -> discard 1 -> deal again.
// Players are 0 (player1) and 1 (player2), as in the rest of the engine.
// firstPlayer picks first in pools 1, 3, 5; the other player in pools 2, 4, 6.
class DraftManager {
  constructor({ deck = CARDS, rng = Math.random, firstPlayer = 0, onDraftComplete = () => {} } = {}) {
    this.deck = deck.slice(); // cards not yet dealt
    this.rng = rng;
    this.firstPlayer = firstPlayer;
    this.onDraftComplete = onDraftComplete;
    this.player1 = { hand: [] };
    this.player2 = { hand: [] };
    this.players = [this.player1, this.player2];
    this.currentPool = [];
    this.discardPile = []; // unpicked cards; they never return to the draft
    this.poolNumber = 0;
    this.activePlayer = null;
    this.draftPhaseActive = false;
    this.log = [];
  }

  start() {
    need(!this.draftPhaseActive && this.poolNumber === 0, 'Draft already started');
    this.draftPhaseActive = true;
    this.dealPool();
  }

  // Step 1: discard leftovers, deal 3 new options and set who picks first.
  dealPool() {
    this.discardPile.push(...this.currentPool.splice(0));
    const step = DRAFT_STEPS[this.poolNumber];
    const eligible = this.deck.filter(c => c.power === step.power && step.classes.includes(c.cls));
    need(eligible.length >= POOL_SIZE, `Not enough cards for pool ${this.poolNumber + 1}`);
    this.currentPool = shuffle(eligible, this.rng).slice(0, POOL_SIZE);
    this.deck = this.deck.filter(c => !this.currentPool.includes(c));
    this.activePlayer = (this.firstPlayer + this.poolNumber) % 2;
    this.poolNumber += 1;
    this.log.push({ step: this.poolNumber, power: step.power, classes: step.classes,
      offered: this.currentPool.map(cardLabel), took: [], leftover: [] });
  }

  // Steps 2 and 3. choice = card id, or index into currentPool.
  // Throws on an illegal pick and leaves the state unchanged. Returns the picked card.
  pickCard(player, choice) {
    need(this.draftPhaseActive, 'The draft is not active');
    need(player === 0 || player === 1, 'Unknown player');
    const hand = this.players[player].hand;
    need(hand.length < HAND_CAP, `Hand is full (${HAND_CAP} cards)`);
    need(player === this.activePlayer, 'Not your turn');
    // accepts a card id, a card object (e.g. after network transfer), or an index (number or digit string)
    if (choice && typeof choice === 'object') choice = choice.id;
    if (typeof choice === 'string' && /^\d+$/.test(choice)) choice = Number(choice);
    const i = typeof choice === 'number' ? choice : this.currentPool.findIndex(c => c.id === choice);
    need(Number.isInteger(i) && i >= 0 && i < this.currentPool.length, 'That card is not in the pool');

    const [card] = this.currentPool.splice(i, 1);
    hand.push(card);
    const entry = this.log[this.log.length - 1];
    entry.took.push([player, cardLabel(card)]);

    if (this.players.every(p => p.hand.length === HAND_CAP)) this.finish();
    else if (this.currentPool.length === POOL_SIZE - 1) this.activePlayer = 1 - player; // second pick
    else { // both have picked: the third card is discarded
      entry.leftover = this.currentPool.map(cardLabel);
      this.dealPool();
    }
    return card;
  }

  // Clean termination.
  finish() {
    this.log[this.log.length - 1].leftover = this.currentPool.map(cardLabel);
    this.discardPile.push(...this.currentPool.splice(0));
    this.draftPhaseActive = false;
    this.activePlayer = null;
    this.onDraftComplete({ player1: this.player1, player2: this.player2, first: this.firstPlayer, log: this.log });
  }
}
const cardLabel = c => `${c.name} (${c.cls})`;

// Runs a whole draft with chooser functions. A random player picks first (rule R02).
// choose = [fnPlayer0, fnPlayer1]; each fn(options, picksSoFar) returns an index into options.
function runDraft(rng, choose) {
  const draft = new DraftManager({ rng, firstPlayer: rng() < 0.5 ? 0 : 1 });
  draft.start();
  while (draft.draftPhaseActive) {
    const p = draft.activePlayer;
    draft.pickCard(p, choose[p](draft.currentPool.slice(), draft.players[p].hand.slice()));
  }
  return { picks: draft.players.map(x => x.hand), log: draft.log, first: draft.firstPlayer };
}

// ---- Other images (relative paths) ----
const IMAGES = { heroBack: './hero_back.png', manaBack: './mana_back.png', exploreBack: './explore_back.png', empireBorder: './empire_border.png',
  eggs: { red: './egg_red.png', blue: './egg_blue.png', green: './egg_green.png' } }; // eggs: red volcanic, blue dome, green ultra
const EMPIRES = [['Qelikar Realm', 'ice', './empire_ice.png'], ['The Republic of Gildam', 'lightning', './empire_lightning.png'],
  ['Dessian Kingdom', 'arcane', './empire_arcane.png'], ['The Domain of Zshalar', 'enervation', './empire_enervation.png'],
  ['The Holy City of Vanor', 'radiance', './empire_radiance.png'], ['Ghan Sultanate', 'fire', './empire_Gleain.png']] // file name as sent
  .map(([name, element, img]) => ({ name, element, img }));
// Explore and seek location cards. Explore rewards are listed by raid result.
const LOCATIONS = {
  explore: [{ id: 'mechanarium', name: 'The Cogspire Mechanarium', img: './explore_mechanarium.png',
    rewards: { 3: { essence: 1 }, 4: { essence: 2 }, 5: { essence: 3, symbol: 'tower', either: true }, 6: { essence: 3, symbol: 'tower' } } },
    { id: 'treasure', name: 'Southern Treasure Islands', img: './explore_treasure.png',
      rewards: { 3: { gold: 1 }, 4: { gold: 2 }, 5: { gold: 3 }, 6: { gold: 4 } } },
    { id: 'pyramids', name: 'The Pyramids of Dul', img: './explore_pyramids.png',
      rewards: { 4: { picks: 1, lanes: ['magic'] }, 5: { picks: 1, lanes: ['buymana', 'magic'] }, 6: { picks: 2, lanes: ['buymana', 'magic'] } } },
    { id: 'academia', name: 'The Caelum Academia', img: './explore_academia.png', rewards: null, symbol: 'academia' }],
  seek: [
    { id: 'harmony', name: 'The Harmony of Ilith', img: './seek_harmony.png', reward: { xp: 1, stamina: 3 } },
    { id: 'vaults', name: 'The Vaults of Flimos', img: './seek_vaults.png', reward: { gold: 3 } },
    { id: 'nexus', name: 'Wyrmheart Nexus', img: './seek_nexus.png', reward: { dominance: 1, reorder: 2 } },
    { id: 'library', name: 'The Library of Nigil', img: './seek_library.png', reward: { xp: 2 } },
  ] };
// Shown left of each dragon, and in place of the word "Dominance".
const SIZE_ICONS = Object.fromEntries(['medium', 'large', 'huge', 'gigantic'].map(size => [size, `./size_icon_${size}.svg`]));
const DOMINANCE_ICON = './dominance.png';
const variants = n => ['', '_2', '_3'].map(x => `./${n}${x}.png`);
const MOUNTAINS = { volcanic: { name: 'Vulcanic Mountain', location: './location_vulcanomountains.png', variants: variants('vulcanicmountains') },
  ultra: { name: 'Ultra Mountain', location: './location_ultramountains.png', variants: variants('ultramountains') }, dome: { name: 'Dome Mountain', location: './location_domemountains.png', variants: ['./domemountains.png', './domemountains_2.png', './domemountains_3.png'] } };

// ---- Structure cards. Resolved by resolveStructures() and fireBallistas(). ----
// Levels 1-3: non-ballistas target up to <level> cards; ballistas deal <level> elemental damage after melee damage.
// bonus: 'both' = shield with dragon and sword, 'shield' = plain shield, 'sword' = dragon and sword.
const STRUCTURES = [
  ['emberdivision', 'Ember Division', 'both', 'Only red cards played this turn'],
  ['shockdivision', 'Shock Division', 'both', 'Only blue cards played this turn'],
  ['mysticdivision', 'Mystic Division', 'both', 'Only green cards played this turn'],
  ['trinitydivision', 'Trinity Division', 'both', 'A card of each color played this turn'],
  ['orderofthethrone', 'Order of the Throne', 'both', 'Only knight cards played this turn'],
  ['dragonologyacademyxcf', 'Dragonology Academy', 'both', 'Only dragon cards played this turn'],
  ['templeofconverge', 'Temple of Convergence', 'both', 'Mage, knight and zealot cards all played this turn'],
  ['tacticsquild', 'Tactics Quild', 'both', 'Each card played this turn had a different base power'],
  ['templeofvigilance', 'Temple of Vigilance', 'shield', 'Only zealot cards played this turn'],
  ['templeofvengence', 'Temple of Vengence', 'sword', 'Only zealot cards played this turn'],
].map(([slug, name, bonus, condition]) => ({ id: slug, name, kind: 'bonus', bonus, amount: 1, condition, maxLevel: 3, img: `./structure_${slug}.png` }))
  .concat([['fire', 'Fire', 'fire'], ['ice', 'Ice', 'ice'], ['lightning', 'Lightning', 'electricity'], ['enervate', 'Enervate', 'enervation'], ['radiance', 'Radiance', 'divine']]
    .map(([slug, label, element]) => ({ id: `${slug}ballista`, name: `${label} imbued Ballista`, kind: 'ballista', element, maxLevel: 3, img: `./structure_${slug}ballista.png` })))
  .concat([{ id: 'ballista', name: 'Ballista', kind: 'ballista', element: null, maxLevel: 3, img: './ballista.png' }]);
const STRUCTURE_BACK = './structure_back.png';

function allImagePaths() {
  return [].concat(CARDS.map(c => c.img), DRAGON_CARDS.map(d => d.img), HEROES.map(h => h.img), [IMAGES.heroBack, IMAGES.manaBack, IMAGES.exploreBack, IMAGES.empireBorder],
    Object.values(IMAGES.eggs), EMPIRES.map(e => e.img), Object.values(MOUNTAINS).flatMap(m => [...m.variants, m.location]), Object.values(LOCATIONS).flat().map(l => l.img), STRUCTURES.map(s => s.img), [STRUCTURE_BACK], MANA_CARDS.map(m => m.img), MAGIC_ITEMS.map(m => m.img), Object.values(ICON_FILES), ABILITIES.map(a => a.img), [ABILITY_BACK, MAGIC_ITEM_BACK], Object.values(SIZE_ICONS), [DOMINANCE_ICON]);
}

// ---- Buyable ability cards ----
// xp = purple gems (not used: upgrades cost 1 experience, passive unlocks 2). potion = mana color; rank n needs n mana.
// Dive Assault shows no gems: 1 is assumed. Dragon abilities are added below.
const ab = (slug, name, heroCls, xp, extra = {}) => ({ id: `ability_${slug}`, name, kind: 'ability', heroCls, xp, ...extra, img: `./ability_${slug}.png` });
const spell = (potion, element, range, spread) => ({ type: 'spell', potion, element, range, spread: [0, 1, 2].map(i => spread[i] || 0) });
const ABILITIES = [
  ab('pyrohelix', 'Pyrohelix', 'mage', 1, spell('red', 'fire', 1, [1, 2, 3])),
  ab('arclightning', 'Arc Lightning', 'mage', 1, spell('blue', 'electricity', 2, [1, 1, 1])),
  ab('arcanebomb', 'Arcane Bomb', 'mage', 1, spell('green', 'arcane', 2, [1, 1, 1])),
  ab('windwall', 'Wind Wall', 'mage', 1, { type: 'windwall', potion: 'blue', range: 1, spread: [2, 2, 2] }),
  ab('fatesight', 'Fatesight', 'mage', 1, { type: 'fatesight', potion: 'green' }),
  ab('healburst', 'Burst Heal', 'zealot', 1, { type: 'heal', potion: 'red', range: 0, heal: [2, 3, 4], spread: [1, 2, 3] }),
  ab('divinewrath', 'Divine Wrath', 'zealot', 1, spell('blue', 'ice', 1, [1, 2, 3])),
  ab('radiantbeam', 'Radiant Beam', 'zealot', 1, spell('red', 'divine', 2, [])),
  ab('hex', 'Hex', 'zealot', 1, spell('green', 'enervation', 2, [])),
  ab('dive', 'Dive Assault', 'knight', 1, { type: 'dive' }),
  ab('charge', 'Spirited Charge', 'knight', 1, { type: 'charge' }),
  ab('lancing', 'Lancing', 'knight', 1, { type: 'lancing' }),
  ab('joustchamp', 'Joust Champion', null, 2, { type: 'joust', passive: true }),
  ab('foresight', 'Foresight', null, 2, { type: 'foresight', passive: true }),
];

// ---- Dragon abilities (values as printed on the cards). xp = purple gems. dragonType null = any dragon. ----
// passive: true = single rank, unlocked at level up. The others start at rank 1.
const dab = (slug, name, dragonType, xp, extra = {}) => ({ id: `dragonability_${slug}`, name, kind: 'ability', dragon: true, heroCls: null, dragonType, xp, ...extra,
  img: `./dragonability_${slug}.png` });
ABILITIES.push(
  dab('providence', 'Providence', 'divine', 2, { passive: true }),
  dab('healinglight', 'Healing light', 'divine', 1, { potion: 'red', cost: [1, 2, 3], range: 1, heal: [1, 2, 3] }),
  dab('searingpresence', 'Searing presence', 'flame', 1, { damage: [1, 2, 3], range: 0 }),
  dab('bloodboil', 'Blood boil', 'flame', 1, { damage: [1, 2, 3] }),
  dab('mistform', 'Mistform', 'phantom', 2, { single: true }),
  dab('drainenergy', 'Drain energy', 'phantom', 1, { potion: 'green', cost: [1, 2, 3], range: 0, drain: [1, 2, 3] }),
  dab('reflectivescales', 'Reflective scales', 'frost', 1, { passive: true }),
  dab('frostshock', 'Freezing shock wave', 'frost', 1, { potion: 'blue', cost: [1, 2, 3], range: 0, damage: [2, 3, 4], targets: [1, 2, 3] }),
  dab('lordofwinds', 'Lord of winds', 'storm', 2, { passive: true }),
  dab('haste', 'Haste', 'storm', 2, { potion: 'blue', cost: [2, 3, 3], reflexes: [1, 2, 3] }),
  dab('diamondscales', 'Diamond scales', null, 1),
  dab('emanatingscales', 'Emanating scales', null, 1, { damage: [1, 2, 3] }),
);
const dragonRank = (u, slug) => { const a = (u.abilities || []).find(x => x.id === `dragonability_${slug}`); return a ? a.level : 0; };
const ABILITY_BACK = './ability_back.png';

// ---- Mana cards (from the card images) ----
// power = mana on the card. dmg = the bottom numbers (melee / magic / breath); "max" is printed on magic.
// coins = coin icons on the card. top = the top box: x2 marker, mana gained, dragon types that can be hatched.
const HATCH = { red: ['divine', 'flame'], blue: ['storm', 'frost'], green: ['phantom', 'arcane'] };
function makeMana(id, colors, power, coins) {
  const dual = colors.length > 1, color = colors.join('-');
  return { id, name: `${color} mana card`, color, colors, power, coins, mana: true,
    dmg: power === 1 ? { melee: 1, magic: 2, breath: 1 } : { melee: 2, magic: 3, breath: 2 }, white: ['magic'],
    top: { x2: power === 1 || dual, gain: power === 1 ? { color, power: 2 } : null, hatch: colors.flatMap(c => HATCH[c]) },
    img: `./${id}.png` };
}
const MANA_CARDS = ['red', 'blue', 'green'].flatMap(c => [
  makeMana(`mana_${c}_base1`, [c], 1, 0), makeMana(`mana_${c}_buy1`, [c], 1, 2),
  makeMana(`mana_${c}_base2`, [c], 2, 0), makeMana(`mana_${c}_buy2`, [c], 2, 3),
]).concat(makeMana('mana_bluered_buy', ['blue', 'red'], 2, 3), makeMana('mana_bluegreen_buy', ['blue', 'green'], 2, 3),
  makeMana('mana_greenred_buy', ['green', 'red'], 2, 3));
// A fresh copy of a base mana card (power 1 or 2); n keeps the id unique.
function manaCard(color, power, n) {
  const c = MANA_CARDS.find(x => x.id === `mana_${color}_base${power}`);
  if (!c) throw new Error(`No mana card for ${color} ${power}`);
  return { ...c, id: `${c.id}_${n}` };
}

// ---- Setup ----
function shuffle(a, rng = Math.random) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function makePlayer({ hero, dragons, deck, manaDeck }) {
  return { hero, dragons, deck, manaDeck, discard: [], burn: [], hand: [], attacksLeft: MAX_ATTACKS, structures: [], played: [],
    gold: 5, ore: 1, essence: { red: 1, blue: 1, green: 1 }, eggs: { red: 0, blue: 0, green: 0 }, clutch: { red: [], blue: [], green: [] }, spentEggs: [],
    kingdomHand: [], ballistas: [], mountains: [], trainer: [] };
}
// hero: {health, command, ride, raid, resist}; dragon: {type, health, stamina, reflexes, resist}

// ---- Drawing ----
// from: 'deck' or 'mana'. When the battle deck is empty, the discard pile becomes the new deck,
// and every dragon of that player loses one stamina (never below 0) as the first card is drawn.
// tired = dragons that lose stamina on a reshuffle (none during a flee).
const tire = d => { d.stamina = Math.max(0, d.stamina - 1); };
function draw(p, from = 'deck', rng = Math.random, tired = p.dragons) {
  if (from === 'mana') return p.manaDeck.shift() || null;
  if (!p.deck.length) {
    if (!p.discard.length) return null;
    p.deck = shuffle(p.discard, rng);
    p.discard = [];
    tired.forEach(tire);
  }
  return p.deck.shift();
}
const pileFor = () => 'deck'; // damage cards come from the battle deck
function reveal(p, from, rng) { const c = draw(p, from, rng); if (c) p.discard.push(c); return c; }

// ---- Clash ----
// side = {player, card, role}, or null if that player declines to reveal (and loses).
function clashScore(side, kind, isAtt) {
  const h = side.player.hero;
  const stat = kind === 'ride' ? h.ride : kind === 'raid' ? h.raid : 0;
  const b = side.card.bonus; // Deft Ride, Swift Raid, Raw Arcana, Counterspell
  const bonus = b && b.kind === kind && (!b.as || b.as === (isAtt ? 'attack' : 'defence')) ? 1 : 0;
  return side.card.power + stat + bonus + (side.boost || 0);
}
function resolveClash(att, def, kind) {
  if (!att) return { winner: 'defender', reason: 'attacker declined' };
  if (!def) return { winner: 'attacker', reason: 'defender declined' };
  const a = clashScore(att, kind, true), d = clashScore(def, kind, false);
  if (a !== d) return { winner: a > d ? 'attacker' : 'defender', reason: `power ${a} vs ${d}` };
  const order = TIE_ORDER[kind];
  if (order) {
    const ra = order.indexOf(att.role), rd = order.indexOf(def.role);
    if (ra !== rd) return { winner: ra < rd ? 'attacker' : 'defender', reason: 'type tie-break' };
  }
  return { winner: att.card.color !== def.card.color ? 'attacker' : 'defender', reason: 'color tie-break' };
}
// Adds a named bonus to one side. late = added after the cards were revealed.
function addBoost(side, n, label, tag, late) {
  side.boost = (side.boost || 0) + n;
  side.parts = [...(side.parts || []), [n, label, tag]]; // new array: copies of a side must not share it
  if (late) side.late = true;
}
// Every bonus in a side's total, as [amount, source].
function clashParts(side, kind, isAtt) {
  const h = side.player.hero, stat = kind === 'ride' ? h.ride : kind === 'raid' ? h.raid : 0, b = side.card.bonus;
  const own = b && b.kind === kind && (!b.as || b.as === (isAtt ? 'attack' : 'defence'));
  return [...(stat ? [[stat, `hero ${kind}`]] : []), ...(own ? [[1, side.card.name]] : []), ...(side.parts || [])];
}
const bonusText = parts => (parts.length ? ` (bonus: ${parts.map(([n, label]) => `${n > 0 ? '+' : ''}${n} from ${label}`).join(', ')})` : '');
const powerText = (name, total, parts) => `${name} power ${total}${bonusText(parts)}`;
function clashLine(att, def, kind) {
  const text = (s, isAtt) => (s ? powerText(s.card.name, clashScore(s, kind, isAtt), clashParts(s, kind, isAtt)) : 'no card');
  const r = resolveClash(att, def, kind);
  const tie = r.reason === 'type tie-break' ? ' Tie broken by class.' : r.reason === 'color tie-break' ? ' Tie broken by color.' : '';
  return `attack ${text(att, true)} against defence ${text(def, false)}. ${r.winner === 'attacker' ? 'The attack succeeds.' : 'The defence holds.'}${tie}`;
}

// ---- Structures ----
// A player's structures: [{ id, level }] plus ammo for ballistas. p.played = every battle card they played this turn.
const all = (cards, test) => cards.length > 0 && cards.every(test);
const CONDITIONS = {
  emberdivision: c => all(c, x => x.color === 'red'),
  shockdivision: c => all(c, x => x.color === 'blue'),
  mysticdivision: c => all(c, x => x.color === 'green'),
  trinitydivision: c => ['red', 'blue', 'green'].every(k => c.some(x => x.color === k)),
  orderofthethrone: c => all(c, x => x.cls === 'knight'),
  dragonologyacademyxcf: c => all(c, x => x.cls === 'dragon'),
  templeofconverge: c => ['mage', 'knight', 'zealot'].every(k => c.some(x => x.cls === k)),
  tacticsquild: c => all(c, x => c.filter(y => y.power === x.power).length === 1),
  templeofvigilance: c => all(c, x => x.cls === 'zealot'),
  templeofvengence: c => all(c, x => x.cls === 'zealot'),
};
const structureReady = (s, played) => !s.used && !!CONDITIONS[s.id] && CONDITIONS[s.id](played.filter(c => !c.mana));

// Call once, after the attacker has ended the attack and before damage.
// clashes: [{ att, def }] as passed to resolveClash (def is null if the defender skipped).
// choose(structure, eligibleClashIndexes, clashes) returns the indexes to target (up to the structure's level).
// The attacker targets first, then the defender. Targeted cards get +1 power and their clash is re-scored.
function resolveStructures({ clashes, kind, attacker, defender, chooseAttacker, chooseDefender }) {
  const out = clashes.map(c => ({ att: c.att && { ...c.att }, def: c.def && { ...c.def } }));
  for (const [player, key, choose] of [[attacker, 'att', chooseAttacker], [defender, 'def', chooseDefender]]) {
    for (const s of player.structures) {
      const def = STRUCTURES.find(x => x.id === s.id);
      if (!def || def.kind !== 'bonus' || !structureReady(s, player.played)) continue;
      if ((def.bonus === 'sword' && key !== 'att') || (def.bonus === 'shield' && key !== 'def')) continue;
      const eligible = out.map((c, i) => (c[key] ? i : -1)).filter(i => i >= 0);
      if (!eligible.length) continue;
      const picks = [...new Set(choose(s, eligible, out) || [])];
      if (picks.length > s.level || picks.some(i => !eligible.includes(i))) throw new Error(`Bad targets for ${def.name}`);
      picks.forEach(i => addBoost(out[i][key], def.amount, def.name, '', true));
      if (picks.length) s.used = true;
    }
  }
  out.forEach(c => { c.result = resolveClash(c.att, c.def, kind); });
  return { clashes: out, successes: out.filter(c => c.result.winner === 'attacker').length };
}

// Empire raid: defender's ballistas fire. targets[i] is the dragon picked for the i-th ballista.
// ammoDeck is the buy area battle deck; revealed cards are shuffled back afterwards.
function fireBallistas({ defender, raider, ballistas, targets, duration, ammoDeck, rng = Math.random }) {
  const revealed = [];
  const hit = (target, amount, type, key) => {
    const stat = target.resist[key] || 0, res = stat ? peek(raider, 1, rng)[0] : null; // no resist at 0; the card stays on top
    const reduction = res && res.white.includes(type) ? stat : Math.floor(stat / 2);
    const dealt = Math.max(0, amount - reduction);
    target.health -= dealt;
    return dealt;
  };
  const shots = ballistas.map((b, i) => {
    const info = STRUCTURES.find(x => x.id === b.id), target = targets[i];
    const count = Math.min(duration, b.ammo);
    if (!count || !ammoDeck.length) return { id: b.id, melee: 0, elemental: 0 };
    const card = ammoDeck.shift(); revealed.push(card);
    const melee = hit(target, count * card.dmg.melee + (info.element ? 0 : b.level - 1), 'melee', 'melee'); // plain: +1 per level above 1
    const elemental = melee > 0 && info.element ? hit(target, b.level, 'breath', info.element) : 0;
    b.ammo = Math.max(0, b.ammo - duration);
    return { id: b.id, ammoCard: card.name, melee, elemental };
  });
  const back = shuffle(ammoDeck.concat(revealed), rng);
  ammoDeck.length = 0; ammoDeck.push(...back);
  return shots;
}

// ---- Damage ----
function resistKey(type, attacker) {
  return type === 'melee' ? 'melee' : type === 'magic' ? 'arcane' : ELEMENT[attacker.dragons[0].type];
}
// One damage instance: attacker reveals a card for the amount, defender reveals a card to resist.
// target is a hero or dragon: {health, resist}. Max resistance = stat, minimum = floor(stat / 2).
function damageInstance(att, def, target, type, rng) {
  const src = reveal(att, pileFor(type), rng);
  const res = reveal(def, pileFor(type), rng);
  const base = src ? src.dmg[type] : 0;
  const key = resistKey(type, att);
  const stat = key ? (target.resist[key] || 0) : 0;
  const reduction = res && res.white.includes(type) ? stat : Math.floor(stat / 2);
  const dealt = Math.max(0, base - reduction);
  target.health -= dealt;
  return { type, base, reduction, dealt, srcCard: src && src.name, resCard: res && res.name };
}
// An attack action: up to three per turn, each with one or more damage instances.
function attack(att, def, target, type, instances = 1, rng) {
  if (att.attacksLeft <= 0) throw new Error('No attacks left this turn');
  att.attacksLeft -= 1;
  return Array.from({ length: instances }, () => damageInstance(att, def, target, type, rng));
}
// Pass the opponent too, so both players' "this turn" cards and structure uses reset.
function startTurn(p, opponent) {
  p.attacksLeft = MAX_ATTACKS;
  [p, opponent].filter(Boolean).forEach(x => { x.played = []; x.structures.forEach(s => { s.used = false; }); });
}

// ---- Icons (simple vector art) ----
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;
const essenceSVG = (fill, dark) => svg(`<circle cx="32" cy="38" r="21" fill="${fill}" stroke="#8a6d2f" stroke-width="4"/><path d="M25 8h14v12H25z" fill="${dark}" stroke="#8a6d2f" stroke-width="3"/><circle cx="24" cy="31" r="5" fill="#fff" opacity=".6"/>`);
const ICONS = {
  gold: svg('<circle cx="32" cy="32" r="30" fill="#c8963c" stroke="#6b4a16" stroke-width="3"/><circle cx="32" cy="32" r="23" fill="#e7bd62" stroke="#8a6420" stroke-width="2"/><path d="M19 19h26v14q-2 11-13 16-11-5-13-16z" fill="#b07f2c" stroke="#5c3f12" stroke-width="2.5"/><path d="M45 19L22 41q4 5 10 8 11-5 13-16z" fill="#f3d58c"/>'),
  ore: svg('<path d="M4 38l22-20 10 12-6 22z" fill="#eef3f8" stroke="#5a3210" stroke-width="2"/><path d="M36 20l22-6 2 18-18 16z" fill="#c9d6e4" stroke="#5a3210" stroke-width="2"/><path d="M16 24l16 8 14-18 6 24-18 22z" fill="#a8601c" stroke="#5a3210" stroke-width="2"/><path d="M32 32l14-18-10 42z" fill="#e09a3e"/>'),
  red: essenceSVG('#e2471f', '#7d1d0c'), blue: essenceSVG('#2196e8', '#0c3f7d'), green: essenceSVG('#2fae55', '#0f5a2a'),
};
const ICON_FILES = { gold: './icon_delareon_crown.svg', ore: './icon_ore.svg', red: './icon_essence_red.svg', blue: './icon_essence_blue.svg', green: './icon_essence_green.svg' };
const COIN_NAME = 'Delareon Crown';
const COLORS = ['red', 'blue', 'green'];

// ---- Costs ----
// cost = { gold, ore, essence: { color: n } }
const mkCost = (gold, ore = 0, essence = {}) => ({ gold, ore, essence });
const ELEMENT_COLOR = { fire: 'red', divine: 'red', ice: 'blue', electricity: 'blue', enervation: 'green' };
const ACTION_COSTS = {
  upgradeStructure: mkCost(2, 2), upgradeMountain: mkCost(2, 2), ammo: mkCost(1), // ammo: +2 for 1 gold
  trainer: mkCost(2), ballista: mkCost(2), // plain ballista bought directly
  upgradeBallista: b => mkCost(2, 0, b.element ? { [ELEMENT_COLOR[b.element]]: 1 } : {}),
};
function costOf(item) {
  if (item.mana) return mkCost(item.coins);
  if (item.kind === 'ballista') return mkCost(2, 0, item.element ? { [ELEMENT_COLOR[item.element]]: 1 } : {});
  if (item.kind === 'bonus') return mkCost(3, 3);
  if (item.kind === 'magic') return mkCost(item.tier === 'legendary' ? 3 : 2);
  if (item.kind === 'ability' || item.kind === 'hero' || item.race) return mkCost(2);
  return mkCost(item.power + 1, 0, item.cls === 'dragon' ? { [item.color]: item.power } : {});
}
// Cost strip to overlay on a card: one icon and number per resource.
// discount: draw a green -1 on the upper left of the coin, clear of the number at the lower right.
function costSVG(cost, discount = false) {
  const parts = [['gold', cost.gold], ['ore', cost.ore], ...Object.entries(cost.essence)].filter(([k, n]) => n || (discount && k === 'gold'));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${64 * parts.length || 64} 64">` + parts.map(([k, n], i) =>
    `<g transform="translate(${64 * i})">${ICONS[k].replace('<svg ', '<svg width="64" height="64" ')}<text x="48" y="60" font-size="42" font-weight="bold" fill="#fff" stroke="#000" stroke-width="5" paint-order="stroke" text-anchor="middle">${n}</text>${discount && k === 'gold' ? '<text x="24" y="36" font-size="48" font-weight="bold" fill="#3ddc5a" stroke="#000" stroke-width="5" paint-order="stroke" text-anchor="middle">-1</text>' : ''}</g>`).join('') + '</svg>';
}

// Mana a card gives in one color: its power, or 1 for each color of a dual card.
const manaIn = (card, color) => (!card.colors.includes(color) ? 0 : card.colors.length > 1 ? 1 : card.power);

// ---- Payment ----
// pay = { mana: [ids from kingdom hand or mana reserve], eggs: { color: n }, dragons: [dragon egg names] }. 1 mana (from a card) or 1 egg covers 3 essence, so a 2-mana card covers 6.
function takeMana(p, ids) {
  const pool = p.kingdomHand.concat(p.manaDeck);
  return [...new Set(ids)].map(id => { const c = pool.find(x => x.id === id && x.mana); if (!c) throw new Error(`No mana card ${id}`); return c; });
}
function removeCards(p, cards) {
  p.kingdomHand = p.kingdomHand.filter(c => !cards.includes(c));
  p.manaDeck = p.manaDeck.filter(c => !cards.includes(c));
}
// p.clutch[color] holds each egg's content: a dragon name, or null if unhatchable. Unhatchable eggs are spent first.
function spendEggs(p, color, n) {
  for (let k = 0; k < n; k++) {
    const i = p.clutch[color].indexOf(null);
    p.spentEggs.push([color, p.clutch[color].splice(i < 0 ? p.clutch[color].length - 1 : i, 1)[0]]);
  }
  p.eggs[color] -= n;
}
// Spends the chosen dragon eggs of one color.
function spendNamed(p, color, names) {
  names.forEach(name => {
    const i = p.clutch[color].indexOf(name);
    need(i >= 0, `No dragon egg ${name}`);
    p.spentEggs.push([color, p.clutch[color].splice(i, 1)[0]]);
    p.eggs[color] -= 1;
  });
}
function payCost(p, cost, pay = {}) {
  if (p.gold < cost.gold || p.ore < cost.ore) throw new Error('Not enough gold or ore');
  const cards = takeMana(p, pay.mana || []), free = cards.slice(), use = {}, dragons = [...new Set(pay.dragons || [])];
  if (!dragons.every(n => n && COLORS.some(c => p.clutch[c].includes(n)))) throw new Error('No such dragon egg');
  for (const color of COLORS) {
    let short = cost.essence[color] || 0;
    const eggs = (pay.eggs && pay.eggs[color]) || 0, named = dragons.filter(n => p.clutch[color].includes(n));
    if (eggs + named.length > p.eggs[color]) throw new Error('Not enough eggs');
    short -= 3 * (eggs + named.length);
    for (let i = free.length - 1; i >= 0 && short > 0; i--) if (manaIn(free[i], color)) { short -= 3 * manaIn(free[i], color); free.splice(i, 1); }
    use[color] = { eggs, named, essence: Math.max(0, short) };
    if (use[color].essence > p.essence[color]) throw new Error(`Not enough ${color} essence`);
  }
  if (free.length) throw new Error('Unneeded mana card offered');
  p.gold -= cost.gold; p.ore -= cost.ore;
  COLORS.forEach(c => { spendNamed(p, c, use[c].named); spendEggs(p, c, use[c].eggs); p.essence[c] -= use[c].essence; });
  removeCards(p, cards);
}

// ---- Hatching ----
// The egg cards a player holds (every card drawn from a mountain). They are part of the kingdom hand.
// clutch[color] stores them: a dragon name, or null for an unhatchable egg.
function eggCards(p) {
  return COLORS.flatMap(color => p.clutch[color].map((dragon, i) => {
    const card = dragon && DRAGON_CARDS.find(d => d.name === dragon);
    return { id: `egg_${color}_${dragon || i}`, egg: true, color, dragon, name: dragon || `${color} egg`, img: card ? card.img : IMAGES.eggs[color] };
  }));
}
// Needs 2 mana of the egg's color: a mana card gives its mana of that color, another egg 1, 3 essence 1.
// name = the dragon egg to hatch. eggs = unhatchable eggs spent, dragons = dragon eggs spent. to: 'deploy' | 'trainer'.
function hatch(p, color, { mana = [], eggs = 0, dragons = [], to = 'deploy', type, name } = {}) {
  const chosen = p.clutch[color].find(n => n && (name ? n === name : !dragons.includes(n) && (!type || DRAGON_CARDS.find(d => d.name === n).type === type)));
  if (!chosen) throw new Error('No hatchable egg');
  if (dragons.includes(chosen) || new Set(dragons).size !== dragons.length || !dragons.every(n => n && p.clutch[color].includes(n))) throw new Error('Bad egg payment');
  if (p.eggs[color] < 1 + eggs + dragons.length) throw new Error('Not enough eggs');
  const cards = takeMana(p, mana);
  if (cards.some(c => !c.colors.includes(color))) throw new Error('Wrong mana color');
  const points = cards.reduce((s, c) => s + 3 * manaIn(c, color), 0) + 3 * (eggs + dragons.length);
  const essence = Math.max(0, 6 - points);
  if (essence > p.essence[color]) throw new Error('Not enough mana or essence to hatch');
  if (to === 'deploy' && p.dragons.length >= 3) throw new Error('3 dragons already deployed');
  if (to === 'trainer' && p.gold < ACTION_COSTS.trainer.gold) throw new Error('Trainer costs 2 gold');
  const card = DRAGON_CARDS.find(d => d.name === chosen);
  const dragon = { ...card, size: 'medium', health: 6, maxHealth: 6, stamina: 4, reflexes: 2, ride: 4, resist: {}, experience: 0 };
  p.clutch[color].splice(p.clutch[color].indexOf(chosen), 1); p.eggs[color] -= 1;
  spendNamed(p, color, dragons); spendEggs(p, color, eggs); p.essence[color] -= essence;
  removeCards(p, cards);
  if (to === 'trainer') { p.gold -= ACTION_COSTS.trainer.gold; p.trainer.push(dragon); } else p.dragons.push(dragon);
  return dragon;
}

// ---- Magic items (market cards, worn by a hero; max 2) ----
// stats / resist are applied on equip and removed on unequip. The other keys are resolved where they happen.
const item = (tier, slug, name, slot, text, fx = {}) => ({ id: `magic_${slug}`, slug, name, kind: 'magic', tier, slot, text, ...fx,
  img: `./magic_item_${tier === 'legendary' ? 'Lege_' : ''}${slug}.png` });
const common = (...a) => item('common', ...a), legendary = (...a) => item('legendary', ...a);
const MAGIC_ITEMS = [
  common('AmuletofPower', 'Amulet of power', 'amulet', 'Burn a mana card: +2 damage of one type when dealing damage', { amulet: 2 }),
  common('Enchantedhelm', 'Enchanted helm', 'helm', '+2 melee resistance', { resist: { melee: 2 } }),
  common('Enchantedbreastplate', 'Enchanted breastplate', 'breastplate', '+2 melee resistance', { resist: { melee: 2 } }),
  common('Divineamulet', 'Divine amulet', 'amulet', '+1 melee and +2 divine resistance', { resist: { melee: 1, divine: 2 } }),
  common('Cloakofelemnts', 'Cloak of Elements', 'cloak', '+1 divine, enervation, fire, ice and electricity resistance',
    { resist: { divine: 1, enervation: 1, fire: 1, ice: 1, electricity: 1 } }),
  common('Flamering', 'Flame ring', 'ring', '+1 health and +2 fire resistance', { stats: { health: 1 }, resist: { fire: 2 } }),
  common('Frostring', 'Frost ring', 'ring', '+1 health and +2 ice resistance', { stats: { health: 1 }, resist: { ice: 2 } }),
  common('Arcaneboots', 'Arcane boots', 'boots', '+2 arcane resistance', { resist: { arcane: 2 } }),
  common('RingofFortune', 'Ring of fortune', 'ring', 'Turn 2 cards when resisting damage and choose one', { fortune: true }),
  common('Phantomcloak', 'Phantom cloak', 'cloak', '+1 raid and +2 enervation resistance', { stats: { raid: 1 }, resist: { enervation: 2 } }),
  common('Locketoflife', 'Locket of Life', 'amulet', '+2 health', { stats: { health: 2 } }),
  common('Stormboots', 'Storm boots', 'boots', '+1 ride and +2 electricity resistance', { stats: { ride: 1 }, resist: { electricity: 2 } }),
  legendary('Breastplateofligher', 'Cloak of Ligher', 'cloak', '+3 ice and +3 electricity resistance', { resist: { ice: 3, electricity: 3 } }),
  legendary('Cloakofashul', 'Cloak of Ashul', 'cloak', '+3 fire and +3 divine resistance', { resist: { fire: 3, divine: 3 } }),
  legendary('Blackmooncloak', 'Blackmoon cloak', 'cloak', '+1 command', { stats: { command: 1 } }),
  legendary('Cauldronxcf', 'Cauldron of Fei', null, 'Discard a mana card to draw 1 card', { cauldron: true }),
  legendary('Emeraldring', 'Emerald ring of Maz', 'ring', 'Green cards played for this unit gain +1', { colorBoost: 'green' }),
  legendary('Rubyring', 'Ruby ring of Flimos', 'ring', 'Red cards played for this unit gain +1', { colorBoost: 'red' }),
  legendary('Sapphirering', 'Sapphire ring of Will', 'ring', 'Blue cards played for this unit gain +1', { colorBoost: 'blue' }),
  legendary('Helmofthemedusa', 'Medusa helm', 'headgear', 'After this unit deals melee damage, the opponent must discard a card if able', { medusa: true }),
  legendary('HatofHelor', 'Hat of Helor', 'headgear', '+3 arcane resistance', { resist: { arcane: 3 } }),
  legendary('Helmofniiel', "Helm of Ni'iel", 'headgear', '+3 enervation and +2 arcane resistance', { resist: { enervation: 3, arcane: 2 } }),
  legendary('HatofNigil', 'Hat of Nigil', 'headgear', 'Burn a mage, knight or zealot card to use your hero ability', { anyClass: true }),
];
const MAGIC_ITEM_BACK = './magic_item_back.png';
const gear = (u, key) => ((u.hero && u.hero.items) || []).find(x => x[key]);
// Power bonus from magic rings and from Eghae (green) or Feben (knight), as [amount, source].
const colorParts = (u, card) => [
  ...((u.hero && u.hero.items) || []).filter(x => x.colorBoost === card.color).map(x => [1, x.name]),
  ...(u.fx && u.fx.green && card.color === 'green' ? [[1, 'Eghae Greenheart']] : []),
  ...(u.fx && u.fx.knight && card.cls === 'knight' ? [[1, 'Feben Platinumbeard']] : [])];
const colorBonus = (u, card) => colorParts(u, card).length;
const itemStat = (hero, stat) => (hero.items || []).reduce((n, x) => n + ((x.stats && x.stats[stat]) || 0), 0);
// sign: 1 = put on, -1 = take off
function applyItem(hero, it, sign) {
  Object.entries(it.stats || {}).forEach(([k, n]) => {
    if (k !== 'health') { hero[k] += sign * n; return; }
    hero.maxHealth += sign * n;
    hero.health = sign > 0 ? hero.health + n : Math.min(hero.health, hero.maxHealth);
  });
  Object.entries(it.resist || {}).forEach(([k, n]) => { hero.resist[k] = (hero.resist[k] || 0) + sign * n; });
}
// Hat of Nigil: which card classes may be burned for the hero ability (used by useHeroTalent).
const heroBurnClasses = hero => ((hero.items || []).some(x => x.anyClass) ? ['mage', 'knight', 'zealot'] : [hero.cls]);

// ---- Buy state ----
const LANES = ['dragon', 'class', 'hero', 'structure', 'ability', 'magic', 'buymana'];
// slots[0..2] hold one card or null; pile is the fourth slot (top = last).
function advanceLane(market, name) {
  const l = market[name];
  if (l.slots[2]) l.pile.push(l.slots[2]);
  l.slots = [l.deck.shift() || null, l.slots[0], l.slots[1]];
}
// Pass decks to override. Two copies of each mana card, ability, common magic item and non-ballista structure.
const twice = (list, test = () => true) => list.flatMap(x => (test(x) ? [x, { ...x }] : [x]));
function newMarket(rng = Math.random, decks = {}) {
  const all = {
    dragon: CARDS.filter(c => c.cls === 'dragon'), class: CARDS.filter(c => c.cls !== 'dragon'), hero: HEROES.map(h => ({ ...h, kind: 'hero' })), structure: twice(STRUCTURES, s => s.kind !== 'ballista'), ability: twice(ABILITIES), magic: twice(MAGIC_ITEMS, m => m.tier === 'common'),
    buymana: MANA_CARDS.filter(m => m.coins).flatMap(m => [1, 2].map(n => ({ ...m, id: `${m.id}_${n}` }))), ...decks };
  const market = {};
  LANES.forEach(n => { market[n] = { deck: shuffle(all[n], rng), slots: [null, null, null], pile: [] }; advanceLane(market, n); });
  return market;
}
const laneItem = (l, slot) => (slot === 3 ? l.pile[l.pile.length - 1] : l.slots[slot]) || null;
function priceOf(market, lane, slot) {
  const item = laneItem(market[lane], slot);
  if (!item) return null;
  const c = costOf(item);
  return slot === 3 ? { ...c, gold: Math.max(0, c.gold - 1) } : c;
}
// Everything on sale, ready to draw: card image plus cost strip.
function marketView(market) {
  return LANES.flatMap(lane => [0, 1, 2, 3].map(slot => {
    const item = laneItem(market[lane], slot);
    if (!item) return null;
    const cost = priceOf(market, lane, slot);
    return { lane, slot, item, cost, costSVG: costSVG(cost, slot === 3), discount: slot === 3 };
  }).filter(Boolean));
}
// first = index of the first player. The second player advances first, then the first, then turns start with the first.
// Dragon lane auto-advances on even rounds (from 2), class lane on odd rounds (from 3).
const autoLane = round => (round < 2 ? null : round % 2 ? 'class' : 'dragon');
const nextLaneText = round => `Next round (${round + 1}) the ${autoLane(round + 1) === 'dragon' ? 'dragon' : 'other class'} card lane advances automatically.`;
function startBuyPhase(market, players, first = 0, round = 1) {
  if (autoLane(round)) advanceLane(market, autoLane(round));
  return { note: nextLaneText(round), market, players, first, turn: 1 - first, step: 'advance', advances: 0, skips: 0, done: false };
}
function buyAdvance(ph, player, lane) {
  if (ph.done || ph.step !== 'advance' || player !== ph.turn) throw new Error('Not your lane advance');
  if (!LANES.includes(lane)) throw new Error('Unknown lane');
  advanceLane(ph.market, lane);
  ph.advances += 1;
  if (ph.advances === 2) ph.step = 'buy';
  ph.turn = ph.first; // after the second player, the first advances and then buys first
}
// action: {type:'buy', lane, slot, pay, replace} | {type:'upgradeStructure'|'upgradeBallista', index, pay}
//         {type:'upgradeMountain', index} | {type:'ammo', index} | {type:'buyBallista', replace} | {type:'skip'}
// Put a gained market card where it belongs.
function acquire(p, item, replace) {
  if (item.kind === 'ballista') {
    const b = { id: item.id, element: item.element, level: 1, ammo: 2 };
    if (p.ballistas.length < 3) p.ballistas.push(b);
    else if (p.ballistas[replace]) p.ballistas[replace] = b;
    else throw new Error('Choose a ballista to replace');
  } else if (item.kind === 'bonus') p.structures.push({ id: item.id, level: 1 });
  else if (item.cls && !item.race) p.deck.push(item); // battle cards join the battle deck
  else p.kingdomHand.push(item);
}
function buyAction(ph, player, a) {
  if (ph.done || ph.step !== 'buy' || player !== ph.turn) throw new Error('Not your buy turn');
  const p = ph.players[player];
  if (a.type === 'buy') {
    const l = ph.market[a.lane], item = l && laneItem(l, a.slot);
    if (!item) throw new Error('Nothing in that slot');
    const full = item.kind === 'ballista' && p.ballistas.length >= 3;
    if (full && !p.ballistas[a.replace]) throw new Error('Choose a ballista to replace');
    payCost(p, priceOf(ph.market, a.lane, a.slot), a.pay);
    if (a.slot === 3) l.pile.pop(); else l.slots[a.slot] = null;
    acquire(p, item, a.replace);
  } else if (a.type === 'upgradeStructure' || a.type === 'upgradeBallista' || a.type === 'upgradeMountain') {
    const list = { upgradeStructure: p.structures, upgradeBallista: p.ballistas, upgradeMountain: p.mountains }[a.type];
    const t = list[a.index], max = a.type === 'upgradeMountain' ? 2 : 3;
    if (!t || t.level >= max) throw new Error('Cannot upgrade that');
    payCost(p, a.type === 'upgradeBallista' ? ACTION_COSTS.upgradeBallista(t) : ACTION_COSTS[a.type], a.pay);
    t.level += 1;
  } else if (a.type === 'ammo') {
    const b = p.ballistas[a.index];
    if (!b) throw new Error('No such ballista');
    payCost(p, ACTION_COSTS.ammo);
    b.ammo += 2;
  } else if (a.type === 'buyBallista') {
    if (p.ballistas.length >= 3 && !p.ballistas[a.replace]) throw new Error('Choose a ballista to replace');
    payCost(p, ACTION_COSTS.ballista);
    acquire(p, STRUCTURES.find(x => x.id === 'ballista'), a.replace);
  } else if (a.type !== 'skip') throw new Error('Unknown action');
  ph.skips = a.type === 'skip' ? ph.skips + 1 : 0;
  if (ph.skips >= 2) ph.done = true; else ph.turn = 1 - ph.turn;
}

// ---- Game states: start, kingdom, fly, combat, level up ----
const PHASES = ['kingdom', 'buy', 'fly', 'combat', 'levelup'];
const EMPIRE_RESIST = { ice: 'ice', lightning: 'electricity', arcane: 'arcane', enervation: 'enervation', radiance: 'divine', fire: 'fire' };
const MOUNTAIN_GAINS = {
  volcanic: [{ ore: 1, gold: 2, red: 0 }, { ore: 2, gold: 3, red: 1 }],
  ultra: [{ ore: 1, gold: 1, green: 2 }, { ore: 2, gold: 2, green: 3 }],
  dome: [{ ore: 2, gold: 1, blue: 1 }, { ore: 3, gold: 2, blue: 2 }] };
const SIZES = { large: { xp: 2, essence: 1, health: 8, stamina: 5, ride: 3, bonus: 1, from: 'medium' },
  huge: { xp: 2, essence: 2, health: 10, stamina: 6, ride: 2, bonus: 2, from: 'large' },
  gigantic: { xp: 3, essence: 3, health: 12, stamina: 7, ride: 1, bonus: 3, from: 'huge' } };
const pick = (a, rng) => a[Math.floor(rng() * a.length)];

// Start: offer 2 empires, 2 heroes, 3 mountains; then setupPlayer with the choices and the drafted deck.
// taken = the other player's offer, so both are offered different empires (and so dragon types and dragons) and heroes.
function startOptions(rng = Math.random, taken = { empires: [], heroes: [] }) {
  const free = (list, used) => shuffle(list.filter(x => !used.some(u => u.name === x.name)), rng).slice(0, 2);
  return { empires: free(EMPIRES, taken.empires), heroes: free(HEROES, taken.heroes),
    mountains: [0, 1, 2].map(() => {
      const region = pick(Object.keys(MOUNTAINS), rng);
      return { region, level: 1, img: pick(MOUNTAINS[region].variants, rng) };
    }) };
}
function newHero(card) {
  return { ...card, health: 4, maxHealth: 4, command: 2, ride: 2, raid: 2, resist: {}, experience: 0, bondTokens: 0, bondEarned: 0, items: [] };
}
function setupPlayer({ empire, hero, mountains, deck }, rng = Math.random) {
  const p = makePlayer({ hero: null, dragons: [], deck: shuffle(deck, rng), manaDeck: [] });
  p.empire = empire; p.mountains = mountains.map(m => ({ ...m }));
  const type = Object.keys(ELEMENT).find(t => ELEMENT[t] === EMPIRE_RESIST[empire.element]);
  const card = pick(DRAGON_CARDS.filter(d => d.type === type), rng);
  p.dragons.push({ ...card, size: 'medium', health: 6, maxHealth: 6, stamina: 4, maxStamina: 4, reflexes: 2, ride: 4,
    resist: { [EMPIRE_RESIST[empire.element]]: 1 }, experience: 0, hero: newHero(hero) });
  p.hero = p.dragons[0].hero;
  return p;
}
const UNHATCHABLE_EGGS = 3;
function newEggSupply(players, rng = Math.random) {
  const owned = players.flatMap(p => p.dragons.concat(p.trainer)).map(d => d.name);
  return Object.fromEntries(COLORS.map(c => [c, shuffle(DRAGON_CARDS.filter(d => d.region === EGG_REGION[c] && !owned.includes(d.name))
    .map(d => d.name).concat(Array(UNHATCHABLE_EGGS).fill(null)), rng)]));
}
function gainEgg(game, player, color) {
  const supply = game.eggSupply[color], p = game.players[player];
  if (!supply.length) return false;
  p.clutch[color].push(supply.shift()); p.eggs[color] += 1;
  return true;
}
function returnEggs(game, rng = Math.random) {
  game.players.forEach(p => p.spentEggs.splice(0).forEach(([color, egg]) => { game.eggSupply[color] = shuffle(game.eggSupply[color].concat([egg]), rng); }));
}
function newGame(players, rng = Math.random, first = 0) {
  const drafted = new Set(players.flatMap(p => p.deck.map(c => c.id))); // drafted cards are not for sale
  players.forEach(collectResources); // round 1 mountain gains
  return { eggSupply: newEggSupply(players, rng), locations: null, claimed: {}, players, market: newMarket(rng, { // the starting heroes are not for sale
    dragon: CARDS.filter(c => c.cls === 'dragon' && !drafted.has(c.id)), class: CARDS.filter(c => c.cls !== 'dragon' && !drafted.has(c.id)),
    hero: HEROES.filter(h => !players.some(p => p.dragons.some(d => d.hero && d.hero.name === h.name))).map(h => ({ ...h, kind: 'hero' })) }), round: 1, phase: 'kingdom', first, dominance: 0, gigantic: [], winner: null };
}

// Kingdom
function collectResources(p) {
  p.mountains.forEach(m => {
    const g = MOUNTAIN_GAINS[m.region][m.level - 1];
    p.gold += g.gold; p.ore += g.ore; COLORS.forEach(c => { p.essence[c] += g[c] || 0; });
  });
}
// 2 mana of one color (3 essence = 1) becomes a 2-mana card in the kingdom hand.
// Any mix adding up to 2: mana cards, essence in 3s, named dragon cards and/or other eggs.
function burnForMana(p, color, { mana = [], essence = 0, eggs = 0, dragons = [], size = 2 } = {}) {
  const left = p.clutch[color].slice(), at = dragons.map(n => { const i = n ? left.indexOf(n) : -1; if (i < 0) throw new Error(`No dragon card ${n}`); left[i] = undefined; return i; });
  if (!Number.isInteger(eggs) || eggs < 0 || eggs + dragons.length > p.eggs[color]) throw new Error('Not enough eggs');
  const cards = takeMana(p, mana);
  if (cards.some(c => !c.colors.includes(color))) throw new Error('Wrong mana color');
  if (essence % 3 || essence > p.essence[color]) throw new Error('Essence is spent in available sets of 3');
  const total = cards.reduce((n, c) => n + manaIn(c, color), 0) + essence / 3 + eggs + dragons.length;
  if (![1, 2].includes(size) || total !== size) throw new Error(`Exactly ${size} mana is required`);
  p.essence[color] -= essence;
  at.sort((a, b) => b - a).forEach(i => { p.spentEggs.push([color, p.clutch[color].splice(i, 1)[0]]); p.eggs[color] -= 1; });
  spendEggs(p, color, eggs); removeCards(p, cards);
  p.burned = (p.burned || 0) + 1;
  p.kingdomHand.push(manaCard(color, size, `b${p.burned}`));
}
// Once per kingdom phase each player may advance their empire's lane.
const EMPIRE_LANE = { arcane: 'magic', enervation: 'buymana', lightning: 'ability', radiance: 'structure', fire: 'hero', ice: 'hero' };
function advanceEmpireLane(game, player) {
  const p = game.players[player];
  if (game.phase !== 'kingdom' || p.laneRound === game.round) throw new Error('Cannot advance a lane now');
  advanceLane(game.market, EMPIRE_LANE[p.empire.element]);
  p.laneRound = game.round;
}
function manaToReserve(p, id) {
  const c = p.kingdomHand.find(x => x.id === id && x.mana);
  if (!c) throw new Error('No such mana card');
  p.kingdomHand.splice(p.kingdomHand.indexOf(c), 1); p.manaDeck.push(c);
}
function assignHero(p, i, dragon) {
  const card = p.kingdomHand[i];
  if (!card || !card.race) throw new Error('Not a hero card');
  if (dragon.hero) p.kingdomHand.push(...dragon.hero.items, dragon.hero.card || HEROES.find(h => h.name === dragon.hero.name)); // items return to hand
  p.kingdomHand.splice(i, 1);
  dragon.hero = newHero(card);
}
function equipItem(p, i, hero, replace) {
  const item = p.kingdomHand[i];
  if (!item || item.kind !== 'magic') throw new Error('Not a magic item');
  if (hero.items.length >= 2 && !hero.items[replace]) throw new Error('Choose an item to replace');
  p.kingdomHand.splice(i, 1);
  if (hero.items.length >= 2) {
    const [old] = hero.items.splice(replace, 1);
    applyItem(hero, old, -1);
    p.kingdomHand.push(old);
  }
  hero.items.push(item);
  applyItem(hero, item, 1);
}
function deployFromTrainer(p, i) {
  if (p.dragons.length >= 3 || !p.trainer[i]) throw new Error('Cannot deploy');
  p.dragons.push(...p.trainer.splice(i, 1));
}

// Fly. orders: [{ dragon, to: 'mountain'|'explore'|'seek'|'rest'|'attack' }]
const FLY_COST = { mountain: 1, explore: 1, seek: 2, rest: 0, attack: 2 };
function revealLocations(rng = Math.random) {
  const region = pick(Object.keys(MOUNTAINS), rng);
  return { mountain: { region, img: MOUNTAINS[region].location },
    explore: pick(LOCATIONS.explore, rng), seek: pick(LOCATIONS.seek, rng) };
}
function fly(orders) {
  if (orders.some(o => !o.dragon.hero && o.to !== 'rest')) throw new Error('A riderless dragon cannot fly to locations');
  if (orders.some(o => !(o.to in FLY_COST) || o.dragon.stamina < FLY_COST[o.to] || (o.to !== 'rest' && o.dragon.stamina <= 0))) throw new Error('Not enough stamina');
  orders.forEach(o => {
    o.dragon.location = o.to;
    o.dragon.stamina = o.to === 'rest' ? o.dragon.maxStamina || 4 : o.dragon.stamina - FLY_COST[o.to];
  });
}
// Defender's answer to an empire attack: 1 stamina per returning unit, free for a resting one.
function defendEmpire(game, player, units) {
  const p = game.players[player];
  if (game.phase !== 'fly' || !game.players[1 - player].dragons.some(d => d.location === 'attack' && d.health > 0)) throw new Error('Your empire is not under attack');
  if (new Set(units).size !== units.length || !units.every(u => p.dragons.includes(u) && u.health > 0 && u.location !== 'defend' && (u.location === 'rest' || u.stamina > 0))) throw new Error('Unit cannot return');
  units.forEach(u => { if (u.location !== 'rest') u.stamina -= 1; u.location = 'defend'; });
}
// Entrants for the fight before the raid, or null if nobody defends.
function empireCombat(game, raider) {
  const sides = [[], []];
  sides[raider] = game.players[raider].dragons.filter(d => d.location === 'attack' && d.health > 0);
  sides[1 - raider] = game.players[1 - raider].dragons.filter(d => d.location === 'defend' && d.health > 0);
  return sides[0].length && sides[1].length ? sides : null;
}
// Each player picks one unit at a location to gain its rewards, once per location per round.
function claimant(game, player, unit, location) {
  if (!game.players[player].dragons.includes(unit) || unit.location !== location || unit.health <= 0) throw new Error(`Unit is not at the ${location} location`);
  if (game.claimed[`${player}:${location}`]) throw new Error('Reward already claimed here');
}
const markClaimed = (game, player, location) => { game.claimed[`${player}:${location}`] = true; };
function mountainReward(game, player, unit) {
  claimant(game, player, unit, 'mountain');
  markClaimed(game, player, 'mountain');
  const color = Object.keys(EGG_REGION).find(c => EGG_REGION[c] === game.locations.mountain.region);
  return gainEgg(game, player, color);
}
// Cards on top of a buy lane deck (Wyrmheart Nexus).
const peekLane = (game, lane, n = 2) => game.market[lane].deck.slice(0, n);
// The one chosen unit at the seek location. o (Nexus only): { lane, order: [indexes of the peeked cards, new top first] }
function seekReward(game, player, unit, o = {}) {
  const p = game.players[player], r = game.locations.seek.reward;
  claimant(game, player, unit, 'seek');
  if (r.reorder && o.lane) {
    const top = peekLane(game, o.lane, r.reorder), order = o.order || top.map((_, i) => i);
    if (order.length !== top.length || new Set(order).size !== order.length || !order.every(i => top[i])) throw new Error('Bad card order');
    game.market[o.lane].deck.splice(0, top.length, ...order.map(i => top[i]));
  }
  if (r.gold) p.gold += r.gold;
  if (r.xp) { unit.experience += r.xp; if (unit.hero && unit.hero.health > 0) unit.hero.experience += r.xp; }
  if (r.stamina) unit.stamina = Math.min(unit.maxStamina || 4, unit.stamina + r.stamina);
  if (r.dominance) addDominance(game, player, r.dominance);
  markClaimed(game, player, 'seek');
}

// Clash tie break: class order, then favored color, then deeper cards of each deck.
const RIDE_ORDER = ['dragon', 'knight', 'mage', 'zealot'], RAID_ORDER = ['dragon', 'mage', 'zealot', 'knight'];
function compareSides(a, b, order, color) {
  const at = x => { const i = order.indexOf(x.cls); return i < 0 ? order.length : i; }; // mana cards have no class: last
  const value = x => (x.mana ? 0 : x.power); // mana cards are +0 in command, ride and raid
  const by = (x, y) => (x && y ? at(y) - at(x) || (x.color === color) - (y.color === color) : 0);
  let r = a.score - b.score || by(a.card, b.card);
  for (let i = 0; !r && a.deck[i] && b.deck[i]; i++) r = value(a.deck[i]) - value(b.deck[i]) || by(a.deck[i], b.deck[i]);
  return r;
}

// Why one side beat the other, for the log.
function clashReason(a, b, order, color) {
  if (a.score !== b.score) return 'higher total';
  const at = x => { const i = x ? order.indexOf(x.cls) : -1; return i < 0 ? order.length : i; };
  if (at(a.card) !== at(b.card)) return 'tie broken by card class';
  if (!!a.card && !!b.card && (a.card.color === color) !== (b.card.color === color)) return `tie broken by ${color} card`;
  return compareSides(a, b, order, color) ? 'tie broken by the next cards in the deck' : 'full tie';
}

// Raid. result 3: essence, 4: +gold, 5: +1 dominance, 6: +2 dominance, 7: also an egg.
const raidValue = ({ unit, card, bonus = 0 }) => (card.mana ? 0 : card.power + colorBonus(unit, card)) + (unit.hero ? unit.hero.raid : 0) + (card.bonus && card.bonus.kind === 'raid' ? 1 : 0) + (unit.raidBonus || 0) + bonus - (unit.stamina <= 0 ? 1 : 0);
function addDominance(game, player, n) {
  game.dominance += player ? -n : n;
  if (Math.abs(game.dominance) >= 3) game.winner = game.dominance > 0 ? 0 : 1;
}
function raidReward(game, player, value, { essence, egg } = {}) {
  const p = game.players[player];
  if (value >= 3 && essence) p.essence[essence] += 1;
  if (value >= 4) p.gold += 1;
  if (value >= 5) addDominance(game, player, value >= 6 ? 2 : 1);
  if (value >= 7 && egg) gainEgg(game, player, egg);
}
// Reward printed on an explore card. colors: for "any color" essence. pick: 'resource' | 'symbol' when a row offers either.
// lanes: one of 'buymana' | 'magic' per free card pick. replace: ballista index if a free structure card is a 4th ballista.
function exploreReward(game, player, value, { colors = [], pick: choice = 'resource', lanes = [], replace } = {}) {
  const table = game.locations.explore.rewards, p = game.players[player];
  const row = table[Math.min(value, Math.max(...Object.keys(table).map(Number)))];
  if (!row) return;
  const tower = row.symbol === 'tower' && (!row.either || choice === 'symbol');
  const takeResource = !row.either || choice !== 'symbol';
  const essence = takeResource ? row.essence || 0 : 0;
  if (colors.length !== essence || !colors.every(c => COLORS.includes(c))) throw new Error(`Choose ${essence} essence colors`);
  const picks = !row.picks ? [] : row.lanes.length === 1 ? Array(row.picks).fill(row.lanes[0]) : lanes;
  if (picks.length !== (row.picks || 0) || !picks.every(l => row.lanes.includes(l))) throw new Error(`Choose ${row.picks} card picks`);
  // free cards come from the top of the lane deck; an empty deck gives nothing
  const takeTop = lane => { const deck = game.market[lane].deck; if (deck.length) { acquire(p, deck[0], replace); deck.shift(); } };
  if (tower) takeTop('structure');
  picks.forEach(takeTop);
  colors.forEach(c => { p.essence[c] += 1; });
  if (takeResource) p.gold += row.gold || 0;
}
// Caelum Academia: no raid, free top ability card. entries: [{ player, unit }], one per player with a unit there; all are rewarded.
function resolveAcademia(game, entries) {
  if (game.locations.explore.id !== 'academia') throw new Error('Not the Academia');
  if (new Set(entries.map(e => e.player)).size !== entries.length) throw new Error('One unit per player');
  entries.forEach(e => {
    claimant(game, e.player, e.unit, 'explore');
  });
  [...entries].sort((a, b) => (a.player === game.first ? -1 : b.player === game.first ? 1 : 0)).forEach(e => {
    const p = game.players[e.player];
    const deck = game.market.ability.deck; // free top card; player 0 draws first if both are there
    if (deck.length) acquire(p, deck.shift());
    markClaimed(game, e.player, 'explore');
  });
}
// Explore raid, step 1: the rider draws cards equal to command. Then use playEffect / useHeroTalent on the result.
function startRaid(game, player, unit, from = 'deck', rng = Math.random) {
  claimant(game, player, unit, 'explore');
  if (!unit.hero || unit.hero.health <= 0) throw new Error('This unit cannot raid');
  const c = raidContext(game, player, unit, rng);
  drawCards(c, game.players[player], unit.hero.command, from);
  return c;
}
// Step 2. entries: [{ player, unit, card: id of the raid card in hand, bonus, colors, pick, lanes, replace }], at most one rider per player.
// With both players present only one wins the raid, and only the winner is rewarded.
function resolveExploreRaid(game, entries, rng = Math.random) {
  if (!game.locations.explore.rewards) throw new Error('No raid at this location');
  if (new Set(entries.map(e => e.player)).size !== entries.length) throw new Error('One unit per player');
  entries.forEach(e => {
    claimant(game, e.player, e.unit, 'explore');
    if (!e.unit.hero || e.unit.hero.health <= 0) throw new Error('A raid needs a rider');
  });
  if (!entries.every(e => game.players[e.player].hand.some(x => x.id === e.card))) throw new Error('Play a raid card from hand');
  entries = entries.map(e => {
    const p = game.players[e.player], card = fromHand(p, e.card);
    p.discard.push(card);
    return { ...e, card };
  });
  const side = e => ({ score: raidValue(e), card: e.card, deck: game.players[e.player].deck });
  const best = entries.reduce((a, b) => (compareSides(side(b), side(a), RAID_ORDER, 'green') > 0 ? b : a));
  const contested = entries.length > 1;
  if (contested && entries.every(e => e === best || !compareSides(side(best), side(e), RAID_ORDER, 'green'))) { entries.forEach(e => recoverCards(game.players[e.player], rng)); return null; } // full tie
  exploreReward(game, best.player, raidValue(best), best);
  entries.forEach(e => { markClaimed(game, e.player, 'explore'); recoverCards(game.players[e.player], rng); });
  return contested ? best.player : null;
}
// Empire raid: ballistas fire, then a surviving rider draws `duration` cards. Finish with finishEmpireRaid(result.raid, ...).
function empireRaid(game, player, unit, duration, targets, { from = 'deck', rng = Math.random } = {}) {
  const att = game.players[player], def = game.players[1 - player];
  if (!att.dragons.includes(unit) || unit.health <= 0 || unit.location !== 'attack' || unit.raided === game.round) throw new Error('This unit cannot raid');
  if (def.dragons.some(d => d.location === 'defend' && d.health > 0)) throw new Error('Fight the defenders first');
  if (!unit.hero || duration < 1 || duration > Math.min(4, unit.hero.command)) throw new Error('Bad duration');
  if (!def.ballistas.every((b, i) => att.dragons.includes(targets[i]))) throw new Error('Each ballista needs a target');
  const shots = fireBallistas({ defender: def, raider: att, ballistas: def.ballistas, targets, duration, ammoDeck: game.market.class.deck, rng });
  unit.raided = game.round;
  bury(game, rng);
  if (unit.health <= 0) return { shots, raid: null };
  const c = raidContext(game, player, unit, rng);
  drawCards(c, att, duration, from);
  return { shots, raid: c };
}
// o: { card: id in hand, bonus, essence: color, egg: color }
function finishEmpireRaid(c, o) {
  const p = c.game.players[c.active];
  need(p.hand.some(x => x.id === o.card), 'Play a raid card from hand');
  const card = fromHand(p, o.card);
  p.discard.push(card);
  const value = raidValue({ unit: c.unit, card, bonus: o.bonus });
  raidReward(c.game, c.active, value, o);
  recoverCards(p, c.rng);
  return value;
}

// Flee: two ride clash wins in a row escape or catch; two skips in a row start combat.
function fleeStep(state, winner) { // winner: 'flee' | 'pursue' | null (skip)
  state.streak = winner && winner === state.last ? state.streak + 1 : winner ? 1 : 0;
  state.skips = winner ? 0 : (state.skips || 0) + 1;
  state.last = winner;
  if (state.streak >= 2) return winner === 'flee' ? 'escaped' : 'combat';
  return state.skips >= 2 ? 'combat' : null;
}

// Explore is the only location with no combat.
const NO_COMBAT = ['explore'];
const contestedLocations = game => ['mountain', 'explore', 'seek'].filter(l => !NO_COMBAT.includes(l)
  && game.players.every(p => p.dragons.some(d => d.location === l && d.health > 0)));
// Combat. entrants: one list of dragons per player. Returns the first player.
function startCombat(game, entrants, rng = Math.random) {
  if (entrants.flat().some(d => NO_COMBAT.includes(d.location))) throw new Error('No combat at explore');
  const sides = entrants.map((units, i) => {
    units.forEach(d => { d.altitude = 2; d.startHealth = d.health; });
    peek(game.players[i], 1, rng); // reshuffles only if the deck is empty
    const deck = game.players[i].deck, command = Math.max(...units.map(d => (d.hero ? d.hero.command : 1)));
    return { score: command + (deck[0] && !deck[0].mana ? deck[0].power : 0), card: deck[0], deck: deck.slice(1) };
  });
  startTurn(game.players[0], game.players[1]);
  const first = compareSides(sides[0], sides[1], TIE_ORDER.melee, 'red') >= 0 ? 0 : 1; // game.first is the round starter, not this
  game.commandClash = { winner: first, text: `Command clash: Player 1 has ${sides[0].score}, Player 2 has ${sides[1].score}. Player ${first + 1} wins (${clashReason(sides[0], sides[1], TIE_ORDER.melee, 'red')}) and starts.` };
  return first;
}
// A dead dragon or hero: abilities return to the ability deck; wielded items leave the game with the hero.
function returnAbilities(game, who, rng) {
  const cards = (who.abilities || []).map(a => ABILITIES.find(x => x.id === a.id)).filter(Boolean);
  if (cards.length) game.market.ability.deck = shuffle(game.market.ability.deck.concat(cards), rng);
  who.abilities = [];
}
function bury(game, rng = Math.random) {
  game.players.forEach(p => {
    p.dragons = p.dragons.filter(d => {
      if (d.hero && (d.health <= 0 || d.hero.health <= 0)) { returnAbilities(game, d.hero, rng); d.hero = null; }
      if (d.health > 0) return true;
      returnAbilities(game, d, rng);
      return false;
    });
  });
}
// After a combat or raid: battle and mana cards go back to their own decks. extra = charged breath cards.
function recoverCards(p, rng = Math.random, extra = []) {
  const burnedItems = p.burn.filter(c => c.kind === 'magic'); // burned items stay in the burn pile
  const cards = p.deck.concat(p.hand, p.discard, p.burn.filter(c => c.kind !== 'magic'), p.manaDeck, extra, p.vanguard || []);
  p.vanguard = null;
  p.kingdomHand.push(...cards.filter(c => c.kind === 'magic'));
  p.deck = shuffle(cards.filter(c => !c.mana && c.kind !== 'magic'), rng); p.manaDeck = shuffle(cards.filter(c => c.mana), rng);
  p.hand = []; p.discard = []; p.burn = burnedItems;
}
// 1 experience per combat (assumed base) plus the dominance track bonus. killed[i] = enemy dragons player i killed.
function endCombat(game, entrants, killed = [0, 0], rng = Math.random) {
  entrants.forEach((units, i) => {
    const p = game.players[i], lead = i ? -game.dominance : game.dominance, xp = 1 + (lead === 1 || lead === 2 ? lead : 0);
    units.forEach(d => {
      d.experience += xp;
      if (d.hero) {
        d.hero.experience += xp;
        const hurt = d.health < d.startHealth || d.hero.health < d.hero.maxHealth;
        d.hero.bondEarned = Math.min(2, d.hero.bondEarned ? d.hero.bondEarned + (hurt ? 1 : 0) : 1);
        d.hero.bondTokens = d.hero.bondEarned; // spent tokens refill
      }
    });
    recoverCards(p, rng, units.flatMap(d => d.breath || []));
    units.forEach(d => { d.breath = []; if (d.location === 'defend') d.location = 'home'; });
  });
  killed.forEach((n, i) => { if (n) addDominance(game, i, n); });
  bury(game, rng);
}

// Level up. who: a dragon or hero; stat: 'command'|'ride'|'raid'|'reflexes' (2 experience, to 3).
function raiseStat(who, stat) {
  if (who.experience < 2 || !(who[stat] - itemStat(who, stat) < 3)) throw new Error('Cannot raise that');
  who.experience -= 2; who[stat] += 1;
}
function upgradeAbility(who, ability) {
  const info = ABILITIES.find(a => a.id === ability.id) || {}, cost = info.passive ? 2 : 1, level = ability.level ?? 1;
  if (who.experience < cost) throw new Error('Not enough experience');
  if (level >= (info.passive || info.single ? 1 : 3)) throw new Error('Already at max rank');
  who.experience -= cost; ability.level = level + 1;
  if (ability.id === 'dragonability_diamondscales') who.resist.melee = (who.resist.melee || 0) + 1;
}
// Give a bought ability to a hero. Ranked cards start at rank 1; passives start at 0 and are unlocked at level up.
function learnAbility(p, i, hero) {
  const a = p.kingdomHand[i];
  if (!a || a.kind !== 'ability') throw new Error('Not an ability card');
  // for a dragon ability, the third argument is the dragon
  if (a.dragon && (!hero.type || (a.dragonType && a.dragonType !== hero.type))) throw new Error('Wrong dragon');
  // arcane dragons count as the correct class for mage abilities
  if (a.heroCls && a.heroCls !== hero.cls && !(hero.type === 'arcane' && a.heroCls === 'mage')) throw new Error('Wrong hero class');
  hero.abilities = hero.abilities || [];
  if (hero.abilities.some(x => x.id === a.id)) throw new Error('Already learned');
  if (!(hero.experience >= 1)) throw new Error('Learning needs 1 experience');
  hero.experience -= 1;
  p.kingdomHand.splice(i, 1);
  hero.abilities.push({ id: a.id, level: a.passive ? 0 : 1 });
  if (a.id === 'dragonability_diamondscales') hero.resist.melee = (hero.resist.melee || 0) + 1;
}
function grow(game, player, dragon, size, pay) {
  const g = SIZES[size], color = Object.keys(HATCH).find(c => HATCH[c].includes(dragon.type));
  if (!g || dragon.size !== g.from || dragon.experience < g.xp) throw new Error('Cannot grow');
  payCost(game.players[player], mkCost(0, 0, { [color]: g.essence }), pay);
  dragon.experience -= g.xp;
  const element = ELEMENT[dragon.type];
  Object.assign(dragon, { size, maxHealth: g.health, maxStamina: g.stamina, ride: g.ride, damageBonus: g.bonus });
  dragon.resist[element] = (dragon.resist[element] || 0) + 1;
  if (size === 'gigantic' && !game.gigantic.done) game.gigantic.push(player);
}

// Units still here when the combat phase ends gain 1 extra experience.
const XP_PLACES = ['mountain', 'explore', 'seek', 'attack'];
function locationXp(game) {
  game.players.forEach(p => p.dragons.forEach(d => {
    if (!XP_PLACES.includes(d.location)) return;
    d.experience += 1; if (d.hero) d.hero.experience += 1;
  }));
}
// A player with no dragon anywhere draws an egg from one of their mountains.
const needsDragon = p => !p.dragons.length && !p.trainer.length && !COLORS.some(c => p.clutch[c].some(Boolean));
const mountainColor = m => Object.keys(EGG_REGION).find(c => EGG_REGION[c] === m.region);
const eggPending = (game, player) => game.phase === 'kingdom' && !!(game.eggChoice && game.eggChoice[player])
  && game.players[player].mountains.some(m => game.eggSupply[mountainColor(m)].length > 0);
function chooseEggMountain(game, player, i) {
  const m = game.players[player].mountains[i];
  need(eggPending(game, player) && m, 'No egg to draw');
  need(gainEgg(game, player, mountainColor(m)), 'No eggs of that color are left');
  game.eggChoice[player] = false;
}
// Moves to the next state and runs its automatic steps.
function nextPhase(game, rng = Math.random) {
  if (game.winner !== null) return game;
  if (game.phase === 'buy' && !game.buy.done) throw new Error('Buy phase not finished');
  game.players.forEach(p => p.dragons.forEach(d => { d.fx = {}; d.raidBonus = 0; }));
  if (game.phase === 'combat') { game.players.forEach(p => p.trainer.forEach(d => { d.experience += 2; })); locationXp(game); }
  if (game.phase === 'levelup') {
    if (game.gigantic.length && !game.gigantic.done) {
      const who = [...new Set(game.gigantic)];
      if (who.length === 1) addDominance(game, who[0], 1);
      game.gigantic.done = true;
    }
    game.players.forEach(p => p.dragons.forEach(d => { d.health = d.maxHealth; if (d.hero) d.hero.health = d.hero.maxHealth; }));
    if (game.round >= 10 && game.winner === null) game.winner = game.dominance > 0 ? 0 : game.dominance < 0 ? 1 : 'draw';
    if (game.winner !== null) return game;
    game.round += 1;
    game.first = 1 - game.first; // the other player acts first next round
    game.players.forEach(p => p.dragons.forEach(d => { d.talentRide = 0; })); // Shyvie lasts one round
  }
  game.phase = PHASES[(PHASES.indexOf(game.phase) + 1) % PHASES.length];
  if (game.phase === 'kingdom') { returnEggs(game, rng); game.players.forEach(collectResources); game.eggChoice = game.players.map(needsDragon); }
  if (game.phase === 'fly') { game.prep = [false, false]; game.locations = revealLocations(rng); game.claimed = {}; game.players.forEach(p => p.dragons.forEach(d => { d.location = null; })); }
  if (game.phase === 'buy') game.buy = startBuyPhase(game.market, game.players, game.first, game.round);
  return game;
}

// Explore raid, one step at a time, for the combat screen. Phases: play -> claim -> finish -> done.
// riders: [{ player, unit }], one per player. Log lines with `only` are private to that player.
class RaidSession {
  constructor(game, riders, { rng = Math.random } = {}) {
    need(game.locations.explore.rewards, 'No raid at this location');
    need(riders.length && new Set(riders.map(r => r.player)).size === riders.length, 'One rider per player');
    Object.assign(this, { game, rng, log: [], phase: 'play', winner: null, value: null, reward: null, gained: null });
    this.riders = riders.map(r => ({ ...r, card: null, ctx: startRaid(game, r.player, r.unit, 'deck', rng) }));
    this.riders.forEach(r => this.drawn(r, this.hand(r.player)));
  }
  say(text, only) { this.log.push({ text, only }); }
  name(player) { return `Player ${player + 1}`; }
  hand(player) { return this.game.players[player].hand; }
  rider(player) { const r = this.riders.find(x => x.player === player); need(r, 'You are not raiding'); return r; }
  drawn(r, cards) {
    if (!cards.length) return;
    this.say(`${this.name(r.player)} draws ${cards.length} card(s).`);
    this.say(`You drew: ${cards.map(x => x.name).join(', ')}.`, r.player);
  }
  // Shared by card effects and the hero talent: run it, then log it and any new cards.
  act(player, text, run) {
    const r = this.rider(player);
    need(this.phase === 'play' && !r.card, 'Your raid card is already played');
    const before = new Set(this.hand(player));
    run(r);
    this.say(`${this.name(player)} ${text}.`);
    this.drawn(r, this.hand(player).filter(x => !before.has(x)));
  }
  playEffect(player, id, opts) {
    const card = this.hand(player).find(x => x.id === id);
    need(card, 'Card is not in hand');
    this.act(player, `plays ${card.name} for its effect (${card.effect})`, r => playEffect(r.ctx, player, id, opts || {}));
  }
  heroTalent(player, o) {
    const hero = this.rider(player).unit.hero;
    this.act(player, `uses ${hero.name}: ${hero.text}`, r => useHeroTalent(r.ctx, player, r.unit, o));
  }
  // id = null only if the hand is empty. Cards stay hidden until every rider has chosen.
  playRaidCard(player, id) {
    const r = this.rider(player);
    need(this.phase === 'play' && !r.card, 'Your raid card is already played');
    need(id || !this.hand(player).length, 'Play a raid card from hand');
    r.card = id ? fromHand(this.game.players[player], id) : { name: 'no card', mana: true, colors: [] };
    this.say(`${this.name(player)} places a raid card.`);
    if (this.riders.every(x => x.card)) this.resolve();
  }
  resolve() {
    const sides = this.riders.map(r => {
      const { unit, card } = r, score = raidValue({ unit, card });
      const parts = [...(card.mana ? [] : colorParts(unit, card)), [unit.hero.raid, 'hero raid'],
        [card.bonus && card.bonus.kind === 'raid' ? 1 : 0, card.name], [unit.raidBonus || 0, 'Robin The Bannerless'],
        [unit.stamina <= 0 ? -1 : 0, 'stamina']].filter(([n]) => n);
      this.say(`${this.name(r.player)}: ${powerText(card.name, score, parts)}.`);
      if (card.id) this.game.players[r.player].discard.push(card);
      return { r, score, card: card.id ? card : null, deck: this.game.players[r.player].deck };
    });
    let [best, other] = sides;
    if (other && compareSides(other, best, RAID_ORDER, 'green') > 0) [best, other] = [other, best];
    const tie = other && !compareSides(best, other, RAID_ORDER, 'green');
    if (!tie) {
      this.winner = best.r.player; this.value = best.score;
      const why = other ? clashReason(best, other, RAID_ORDER, 'green') : 'only raider';
      this.say(`${this.name(this.winner)} wins the raid with ${this.value} (${why}).`);
      const table = this.game.locations.explore.rewards;
      this.reward = table[Math.min(this.value, Math.max(...Object.keys(table).map(Number)))] || null;
    } else this.say('Full tie: nobody wins the raid.');
    if (!this.reward) this.say(`No reward at ${this.game.locations.explore.name}.`);
    this.phase = this.reward ? 'claim' : 'finish';
  }
  // choice: { colors, pick, lanes, replace } as for exploreReward.
  claim(player, choice = {}) {
    need(this.phase === 'claim' && player === this.winner, 'No reward to claim');
    const p = this.game.players[player];
    const cards = () => [...p.kingdomHand, ...p.structures, ...p.ballistas, ...p.deck];
    const before = new Set(cards()), gold = p.gold, essence = { ...p.essence };
    exploreReward(this.game, player, this.value, choice);
    const got = [];
    if (p.gold > gold) got.push(`${p.gold - gold} gold`);
    COLORS.forEach(c => { if (p.essence[c] > essence[c]) got.push(`${p.essence[c] - essence[c]} ${c} essence`); });
    cards().filter(x => !before.has(x)).forEach(x => got.push(x.name || (STRUCTURES.find(d => d.id === x.id) || x).name || x.id));
    this.gained = got;
    this.say(`${this.name(player)} claims: ${got.join(', ') || 'nothing'}.`);
    this.phase = 'finish';
  }
  // The receiver moves on. With no winner, either raider may.
  finish(player) {
    this.rider(player);
    need(this.phase === 'finish' && (this.winner === null || player === this.winner), 'Cannot finish the raid yet');
    this.riders.forEach(r => { markClaimed(this.game, r.player, 'explore'); recoverCards(this.game.players[r.player], this.rng); });
    this.phase = 'done';
  }
  // What one player may see. Safe to send over the network.
  view(player) {
    const { phase, winner, value, reward, gained } = this;
    return { phase, winner, value, reward, gained, hand: this.riders.some(r => r.player === player) ? this.hand(player).slice() : [],
      log: this.log.filter(l => l.only === undefined || l.only === player).map(l => l.text) };
  }
}
// ---- Combat turn flow and dragon talents ----
const has = (u, name) => u.name === name || u.copied === name;
const need = (ok, msg) => { if (!ok) throw new Error(msg); };
const unitPlayer = (c, u) => c.entrants.findIndex(list => list.includes(u));
// Look at the top n cards; they stay on the deck in order.
function peek(p, n, rng = Math.random, tired = p.dragons) {
  if (p.deck.length < n && p.discard.length) {
    p.deck = p.deck.concat(shuffle(p.discard, rng)); p.discard = [];
    tired.forEach(tire);
  }
  return p.deck.slice(0, n);
}
const drawCards = (c, p, n, from = 'deck') => { for (let i = 0; i < n; i++) { const card = draw(p, Array.isArray(from) ? from[i] || 'deck' : from, c.rng); if (card) p.hand.push(card); } };
function fromHand(p, id) {
  const i = p.hand.findIndex(x => x.id === id);
  need(i >= 0, `Card ${id} is not in hand`);
  return p.hand.splice(i, 1)[0];
}
// Next-card bonuses for one player, each a list of [amount, source].
const noBonus = () => ({ attack: [], meleeAttack: [], defence: [], melee: [] });
// Vanguard: one face-up card left of the deck, set before the command clash. A used slot stays empty.
const placeVanguards = (game, rng = Math.random) => game.players.forEach(p => { if (!p.vanguard) p.vanguard = draw(p, 'deck', rng); });
// Used instead of a top-card reveal: it goes on top of the deck and is revealed from there.
function revealVanguard(p) { if (p.vanguard) { p.deck.unshift(p.vanguard); p.vanguard = null; } }
// Top n cards with the vanguard counting as the first; it stays in its slot.
const peekV = (p, n, rng, v) => (v && p.vanguard && n ? [p.vanguard, ...peek(p, n - 1, rng)] : peek(p, n, rng));
function setVanguard(c, player, id) {
  const p = c.game.players[player];
  need(!p.vanguard, 'Your vanguard slot is full');
  need(p.hand.some(x => x.id === id && !x.mana), 'Choose a battle card from your hand');
  p.vanguard = fromHand(p, id);
}
// Fauxas: pass copies = { player0: talentName, player1: talentName } so it applies before the command clash.
function createCombat(game, entrants, copies = {}, rng = Math.random, use = []) {
  entrants.forEach((list, i) => list.forEach(u => {
    u.copied = null; u.breath = []; u.extraCharge = 0; u.rideBonus = 0; u.charged = false; u.bonded = false;
    if (u.name === 'Fauxas' && copies[i]) u.copied = copies[i];
  }));
  placeVanguards(game, rng);
  use.forEach((u, i) => { if (u) revealVanguard(game.players[i]); });
  const first = startCombat(game, entrants, rng);
  use.forEach((u, i) => { const p = game.players[i]; if (u && !p.vanguard) p.vanguard = p.deck.shift(); });
  return { game, entrants, participants: entrants.map(l => l.slice()), rng, log: [game.commandClash.text], active: first, unit: null, attack: null, turn: {}, killed: [0, 0] };
}
// The active player picks a unit, then draws cards equal to its command.
function beginTurn(c, unit, from = 'deck') {
  need(!c.over && !c.flee && unitPlayer(c, unit) === c.active && unit.health > 0, 'Not your unit');
  const [a, b] = c.game.players;
  startTurn(a, b);
  c.unit = unit; c.attack = null;
  c.turn = { names: [], bonus: [noBonus(), noBonus()], talent: {}, drew: [] };
  unit.rideBonus = 0; unit.extraFire = 0;
  c.entrants.flat().forEach(u => { u.fx = {}; });
  c.entrants.flat().forEach(u => { if (u.windWall && u.windWall.by === c.active) u.windWall = null; });
  const hand = c.game.players[c.active].hand, before = hand.length;
  const count = unit.hero ? unit.hero.command : 1;
  if (from === 'manual') { c.turn.left = count; c.turn.command = []; return; } // drawn one at a time
  drawCards(c, c.game.players[c.active], count, from);
  c.turn.command = hand.slice(before).map(x => x.id);
}
function changeAltitude(c, delta) {
  need(!c.turn.dragon && Math.abs(delta) === 1, 'Dragon action already used');
  const a = c.unit.altitude + delta;
  need(a >= 0 && a <= 3, 'Altitude is 0 to 3');
  c.unit.altitude = a; c.turn.dragon = true; c.turn.acted = true;
}
function charge(c, ids) {
  const p = c.game.players[c.active];
  need(!c.turn.dragon, 'Dragon action already used');
  need(ids.length && new Set(ids).size === ids.length && ids.every(id => p.hand.some(x => x.id === id)), 'Charge with cards from your hand');
  const cards = ids.map(id => fromHand(p, id));
  c.turn.dragon = true; c.turn.acted = true;
  c.unit.breath.push(...cards);
  if (has(c.unit, 'Felereon') && !c.unit.charged) c.unit.extraCharge = 1; // "extra charge" amount assumed 1
  c.unit.charged = true;
}
// Play a card for its effect (not two of the same name in a turn).
function playEffect(c, player, id, opts = {}) {
  const p = c.game.players[player], b = c.turn.bonus[player];
  const card = p.hand.find(x => x.id === id);
  need(card && !card.mana && !c.turn.names.includes(`${player}:${card.name}`), 'Cannot play that effect');
  const n = card.name;
  need(['Prepare', 'Incantation', 'Enigmatic Incantation', 'Soar', 'Maneuver', 'Epic Dodge', 'Overwhelming Power'].includes(n), 'No playable effect');
  if (n === 'Soar') { need(player === c.active && !c.turn.acted, 'Only as the first thing after drawing'); const a = c.unit.altitude + (opts.delta || 1); need(a >= 0 && a <= 3, 'Altitude is 0 to 3'); c.unit.altitude = a; }
  if (player === c.active) c.turn.acted = true;
  fromHand(p, id); p.discard.push(card); p.played.push(card); c.turn.names.push(`${player}:${n}`);
  redDraw(c, player, card, opts.from);
  if (n === 'Prepare' || n === 'Enigmatic Incantation') drawCards(c, p, 2, opts.from);
  if (n === 'Incantation' || n === 'Enigmatic Incantation') drawCards(c, p, 1, 'mana');
  if (n === 'Maneuver') b.melee.push([1, n]);
  if (n === 'Epic Dodge') b.defence.push([2, n]);
  if (n === 'Overwhelming Power') b.meleeAttack.push([2, n]);
}
// o: { type: 'melee'|'magic'|'breath', target: { unit, who: 'dragon'|'hero' }, mana: [ids], dragonCard: id,
//      spell: { classCard: id, rank, damage, element, spread } }
function declareAttack(c, o) {
  const p = c.game.players[c.active], foe = 1 - c.active, def = c.game.players[foe], u = c.unit;
  need(u && !c.attack && !c.pending && o.target && !Array.isArray(o.target) && unitPlayer(c, o.target.unit) === foe, 'Choose one primary target');
  need(o.target.who === 'dragon' || (o.target.who === 'hero' && o.target.unit.hero), 'No such target');
  need(o.type !== 'magic' || o.spell, 'Magic needs a spell ability');
  need(o.spell || distance(u, o.target.unit) <= ATTACK_RANGE[o.type], 'Target is at the wrong altitude');
  const slot = o.spell && !o.spell.byDragon ? 'hero' : 'dragon';
  need(!c.turn[slot], `The ${slot} action is already used`);
  need((o.target.who === 'hero' ? o.target.unit.hero : o.target.unit).health > 0, 'Target is dead');
  need(o.type !== 'breath' || !(o.mana || []).length, 'Mana can only be charged, not added when firing');
  let mana = (o.mana || []).map(id => p.hand.find(x => x.id === id));
  need(mana.every(x => x && x.mana), 'Mana must come from your hand');
  const total = list => list.reduce((s, x) => s + x.power, 0);
  if (o.spell) {
    const cls = p.hand.find(x => x.id === o.spell.classCard);
    need(o.type === 'magic' && cls && (o.spell.byDragon ? u.type === 'arcane' && cls.cls === 'dragon' : u.hero && cls.cls === u.hero.cls) && total(mana) >= o.spell.rank, 'Spell needs your class card and enough mana');
  }
  if (o.type === 'magic') need(mana.length, 'Magic needs mana');
  if (o.type === 'breath') {
    need(u.breath.length && p.hand.some(x => x.id === o.dragonCard && x.cls === 'dragon'), 'Breath needs a charge and a dragon card');
  }
  const manaTotal = total(mana) + (o.type === 'breath' ? total(u.breath.filter(x => x.mana)) + (u.extraCharge || 0) : 0);
  const classId = o.spell ? o.spell.classCard : o.type === 'breath' ? o.dragonCard : null;
  if (classId) p.discard.push(fromHand(p, classId));
  mana = mana.map(x => fromHand(p, x.id));
  if (o.type === 'breath') { p.burn.push(...u.breath); u.breath = []; u.extraCharge = 0; } else p.discard.push(...mana);
  if (!c.turn.drew.includes(o.target.unit)) {
    const n = Math.max(0, o.target.unit.reflexes - (c.turn.haste || 0));
    if (o.defenderDraw === 'manual') c.turn.reflex = { seat: foe, left: n }; else drawCards(c, def, n, o.defenderDraw);
    c.turn.drew.push(o.target.unit);
  }
  c.turn[slot] = true; c.turn.acted = true;
  c.attack = { ...o, manaTotal, clashes: [], successes: 0 };
  if (has(u, 'Ginsilvin') && o.type === 'melee' && !c.turn.shown) { c.turn.shown = true; c.turn.mustShow = true; } // the defender picks the card: showCard()
  return null;
}
// Attack and defence cards stay on the table until damage is resolved.
function clearTable(c) {
  (c.table || []).forEach((cards, i) => c.game.players[i].discard.push(...cards.splice(0)));
}
const maxSuccess = c => (c.attack.type === 'melee' && has(c.unit, 'Juxtanus') ? 4 : 3);
// One face-down pair. defId null = defender skips. opts.faceDown: Sphixas' first melee card.
function clash(c, attId, defId, opts = {}) {
  const at = c.attack, foe = 1 - c.active, p = c.game.players[c.active], def = c.game.players[foe];
  need(at && at.clashes.length < maxSuccess(c) && at.successes < maxSuccess(c), 'No more attack cards');
  const target = at.target.unit;
  const side = (player, unit, card, attacking) => {
    const b = c.turn.bonus[player], out = { player: { hero: unit.hero || {} }, card, role: card.cls, boost: 0, parts: [] };
    const add = (n, label, tag) => addBoost(out, n, label, tag);
    const use = key => { b[key].forEach(([n, label]) => add(n, label)); b[key] = []; };
    if (unit.stamina <= 0) add(-1, 'stamina');
    if (unit.altitude === 0) add(-1, 'altitude');
    colorParts(unit, card).forEach(([n, label]) => add(n, label, 'color'));
    if (attacking) {
      use('attack');
      if (at.type === 'melee') { use('meleeAttack'); use('melee'); }
      if (at.type === 'breath' && card.cls === 'dragon' && has(unit, 'Glacidus')) add(1, 'Glacidus');
      const f = unit.fx || {};
      if (at.type === 'magic' && f.magicNext) { add(f.magicNext, 'Filime Craftsong'); f.magicNext = 0; }
      if (at.type === 'melee' && f.spirin) {
        const blue = p.played.filter(x => x !== card && x.color === 'blue').length;
        if (blue) add(blue, 'Spirin Wheelghast');
        f.spirin = false;
      }
    } else {
      use('defence');
      if (at.target.who === 'hero') add(1, 'hero');
      if (at.type === 'melee') use('melee');
    }
    return out;
  };
  const aCard = fromHand(p, attId), dCard = defId ? fromHand(def, defId) : null;
  c.table = c.table || [[], []];
  c.table[c.active].push(aCard); p.played.push(aCard);
  if (dCard) { c.table[foe].push(dCard); def.played.push(dCard); }
  const att = side(c.active, c.unit, aCard, true), d = dCard && side(foe, target, dCard, false);
  const result = resolveClash(att, d, at.type);
  at.clashes.push({ att, def: d, faceDown: !!opts.faceDown && has(c.unit, 'Sphixas') && at.type === 'melee' && !at.clashes.length });
  if (result.winner === 'attacker') at.successes += 1;
  redDraw(c, c.active, aCard, opts.from);
  if (dCard) redDraw(c, foe, dCard, opts.defenderFrom);
  return result;
}
// Final card resolution (bonus talents, then structures), winner effects, then damage.
// opts: { chooseAttacker, chooseDefender }. Reveals the damage cards; finish with resolveDamage.
function endAttack(c, opts = {}) {
  const at = c.attack, foe = 1 - c.active, p = c.game.players[c.active], def = c.game.players[foe], u = c.unit, target = at.target.unit;
  const lastDragon = (key, player, unit, name, type) => {
    if (player.hand.length || at.type !== type || !has(unit, name)) return;
    const x = [...at.clashes].reverse().find(k => k[key] && k[key].card.cls === 'dragon');
    if (x) addBoost(x[key], 1, name, '', true);
  };
  lastDragon('att', p, u, 'Ardeana', 'melee'); lastDragon('att', p, u, 'Tsukinaw', 'magic');
  lastDragon('def', def, target, 'Gelumion', 'magic'); lastDragon('def', def, target, 'Dllaxim', 'melee');
  const res = resolveStructures({ clashes: at.clashes, kind: at.type, attacker: p, defender: def,
    chooseAttacker: opts.chooseAttacker || (() => []), chooseDefender: opts.chooseDefender || (() => []) });
  const plus = { melee: 0, magic: 0, breath: 0 };
  res.clashes.forEach(k => {
    const win = k.result.winner === 'attacker', card = win ? k.att && k.att.card : k.def && k.def.card;
    if (!card) return;
    const player = win ? c.active : foe;
    if (card.name === 'Insight') drawCards(c, c.game.players[player], 1, opts.from && opts.from[player]);
    if (card.name === 'Evade') c.turn.bonus[player].defence.push([1, card.name]);
    if (!win) return;
    if (card.name === 'Empower Melee') plus.melee += 1;
    if (card.name === 'Enhance Magic') plus.magic += 1;
    if (card.name === 'Expand Breath') plus.breath += 1;
  });
  c.attack = null;
  // log again every clash that gained a bonus after its cards were revealed
  const lines = res.clashes.map((k, i) => (k.att.late || (k.def && k.def.late) ? `Card ${i + 1} after bonuses: ${clashLine(k.att, k.def, at.type)}` : null)).filter(Boolean);
  const n = res.successes;
  if (!n) clearTable(c);
  if (!n) return { clashes: res.clashes, revealed: [], spreadLimit: 0, spreadOptions: [], lines };
  const element = at.spell ? at.spell.element : at.type === 'melee' ? 'melee' : at.type === 'magic' ? 'arcane' : ELEMENT[u.type];
  let flat = plus[at.type] + (at.type !== 'magic' ? u.damageBonus || 0 : 0) + (at.type === 'breath' ? at.manaTotal : 0) + (at.spell ? n * at.spell.damage : 0);
  if (at.type === 'breath') flat += (u.fx && u.fx.breath) || 0; // Hadir: once per attack
  const instances = [];
  const revealed = peekV(p, n, c.rng, opts.vanguard);
  revealed.forEach(card => {
    instances.push({ amount: (card.dmg ? card.dmg[at.type] : 0) + flat, element });
    flat = 0;
    if (card.color === 'red' && has(u, 'Ignifis')) instances.push({ amount: 1, element: 'fire' });
    if (card.color === 'blue' && has(u, 'Tokiram')) instances.push({ amount: 1, element: 'ice' });
    if (card.color === 'green' && has(u, 'Konofear')) instances.push({ amount: 1, element: 'arcane' });
    if (u.extraFire) instances.push({ amount: 1, element: 'fire' });
  });
  const scales = at.type === 'melee' ? dragonRank(u, 'emanatingscales') : 0;
  if (scales) instances.push({ amount: scales, element: ELEMENT[u.type] });
  if (u.fx && u.fx.arcane) instances.push({ amount: u.fx.arcane, element: 'arcane' }); // Mogna: once per attack
  const spreadLimit = at.spell ? at.spell.spread || 0 : at.type === 'breath' ? 2 : 0;
  // Spread: the primary target's partner (hero or dragon) is always first; further targets are dragons at its altitude.
  const spreadOptions = !spreadLimit ? [] : c.entrants[foe].flatMap(x => {
    if (x.altitude !== target.altitude) return [];
    const list = x === target ? [{ unit: x, who: at.target.who === 'hero' ? 'dragon' : 'hero' }] : [{ unit: x, who: 'dragon' }];
    return list.filter(t => (t.who === 'hero' ? t.unit.hero : t.unit).health > 0);
  });
  c.pending = { at, instances, spreadLimit, spreadOptions };
  return { clashes: res.clashes, revealed, spreadLimit, spreadOptions, lines };
}
// After the damage cards are seen: choose spread targets, then defend and apply.
// opts: { spread: [entries from spreadOptions], resist, bond, discard: [ids], amulet: { card: manaId, element } }
function resolveDamage(c, opts = {}) {
  need(c.pending, 'No damage to resolve');
  const { at, instances, spreadLimit, spreadOptions } = c.pending;
  const foe = 1 - c.active, def = c.game.players[foe], u = c.unit, target = at.target.unit, log = [];
  const chosen = (opts.spread || []).map(t => spreadOptions.find(o => o.unit === t.unit && o.who === t.who));
  const partner = spreadOptions.find(o => o.unit === target); // already filtered to the other half of the unit
  const spread = partner && spreadLimit ? [partner, ...chosen.filter(x => x !== partner)] : chosen;
  need(spread.length <= spreadLimit && spread.every(Boolean) && new Set(spread).size === spread.length, 'Illegal spread targets');
  let boil = 0;
  if (opts.bloodBoil) { // value = id of the dragon card played for it
    boil = dragonRank(u, 'bloodboil');
    need(boil && u.stamina > 0 && instances.length && c.game.players[c.active].hand.some(x => x.id === opts.bloodBoil && x.cls === 'dragon'), 'Cannot use Blood boil');
  }
  if (opts.amulet) {
    const worn = gear(u, 'amulet'), hand = c.game.players[c.active].hand;
    const inst = instances.find(x => x.element === opts.amulet.element);
    need(worn && inst && hand.some(x => x.id === opts.amulet.card && x.mana), 'Cannot use Amulet of power');
    c.game.players[c.active].burn.push(fromHand(c.game.players[c.active], opts.amulet.card));
    inst.amount += worn.amulet;
  }
  if (boil) {
    const p = c.game.players[c.active];
    p.discard.push(fromHand(p, opts.bloodBoil));
    u.stamina -= 1; instances[0].amount += boil;
  }
  c.pending = null;
  let meleeDealt = false;
  const seared = new Set();
  if (opts.bond && target.hero && !target.bonded && target.hero.bondTokens > 0) combineResist(c, foe, target);
  const bodyOf = t => (t.who === 'hero' ? t.unit.hero : t.unit);
  const statOf = (t, key) => resistOf(t.unit, t.who, key);
  // Ring of fortune: a second card per instance for the primary hero; the max-resist one is chosen.
  const fortune = at.target.who === 'hero' && !!gear(target, 'fortune');
  const needy = instances.filter(inst => opts.resist !== false && [at.target, ...spread].some(t => statOf(t, inst.element) > 0));
  const seen = needy.length ? peekV(def, needy.length * (fortune ? 2 : 1), c.rng, opts.vanguard).slice() : [];
  instances.forEach(inst => {
    const targets = [at.target, ...spread];
    const half = spread.length ? Math.ceil(inst.amount / 2) : inst.amount, rest = inst.amount - half;
    const each = spread.length ? Math.floor(rest / spread.length) : 0;
    const good = x => !!(x && x.white && x.white.includes(at.type));
    const j = needy.indexOf(inst);
    const isMax = j >= 0 && (good(seen[j]) || (fortune && good(seen[needy.length + j])));
    targets.forEach((t, k) => {
      // with two extra targets an odd remainder goes to the first of them
      const amount = k === 0 ? half : k === 1 ? rest - each * (spread.length - 1) : each;
      const stat = opts.resist === false ? 0 : statOf(t, inst.element);
      const dealt = Math.max(0, amount - (isMax ? stat : Math.floor(stat / 2)));
      const body = bodyOf(t), alive = body.health > 0;
      body.health -= dealt;
      if (alive && body.health <= 0 && t.who === 'dragon') c.killed[c.active] += 1;
      log.push({ target: t, element: inst.element, amount, dealt, max: isMax });
      if (dealt && at.type === 'melee' && inst.element === 'melee') {
        meleeDealt = true;
        if (dragonRank(t.unit, 'searingpresence') && distance(u, t.unit) === 0) seared.add(t.unit);
      }
      // Reflective scales: the resisted arcane damage goes back to the caster (hero for a spell).
      if (inst.element === 'arcane' && t.who === 'dragon' && amount > dealt && dragonRank(t.unit, 'reflectivescales')) {
        const caster = at.spell && !at.spell.byDragon && u.hero ? u.hero : u, was = caster.health > 0;
        caster.health -= amount - dealt;
        if (caster === u && was && u.health <= 0) c.killed[foe] += 1;
      }
      if (dealt && inst.element === 'divine' && has(u, 'Deusek')) u.health = Math.min(u.maxHealth, u.health + 1);
      if (dealt && k === 0 && inst.element === 'ice' && has(u, 'Wrylixes') && def.hand.length) {
        c.owed = Math.min((c.owed || 0) + 1, def.hand.length);
      }
    });
  });
  seared.forEach(x => strike(c, u, 'dragon', dragonRank(x, 'searingpresence'), 'fire', foe));
  // Medusa helm: once per attack (assumption); the opponent picks the card through opts.discard.
  if (meleeDealt && gear(u, 'medusa') && def.hand.length) {
    const id = (opts.discard || []).find(x => def.hand.some(h => h.id === x)) || def.hand[0].id;
    def.discard.push(fromHand(def, id));
  }
  clearTable(c);
  bury(c.game, c.rng);
  return { damage: log, guard: seen };
}
// Offer resisting only if a target has a stat above 0 against the pending damage.
function canResist(c, spread = []) {
  const { at, instances } = c.pending, t = at.target;
  const bond = t.unit.hero && !t.unit.bonded && t.unit.hero.bondTokens > 0;
  return [t, ...spread].some((x, k) => instances.some(i => resistOf(x.unit, x.who, i.element) > 0
    || (!k && bond && (t.unit.resist[i.element] || 0) + (t.unit.hero.resist[i.element] || 0) > 0)));
}
// Ability damage to one hero or dragon; the revealed top card only decides max resistance.
function strike(c, unit, who, amount, element, by) {
  const body = who === 'hero' ? unit.hero : unit, alive = body.health > 0;
  const stat = resistOf(unit, who, element);
  const guard = stat > 0 ? peek(c.game.players[unitPlayer(c, unit)], 1, c.rng)[0] : null;
  const type = element === 'melee' ? 'melee' : element === 'arcane' ? 'magic' : 'breath';
  if (guard) c.game.players[unitPlayer(c, unit)].shownCard = guard;
  const dealt = Math.max(0, amount - (guard && guard.white && guard.white.includes(type) ? stat : Math.floor(stat / 2)));
  body.health -= dealt;
  if (alive && body.health <= 0 && who === 'dragon') c.killed[by] += 1;
  return dealt;
}
// Dragon abilities that are used in combat. o: { dragonCard, mana: [ids] } plus
//   healinglight: { targets: [{ unit, who, amount }] } | frostshock: { targets: [{ unit, who }] }
//   drainenergy: { target: unit } | mistform: { delta } (own turn) | providence: { card } | lordofwinds: { delta }
function useDragonAbility(c, player, unit, slug, o = {}) {
  const info = ABILITIES.find(a => a.id === `dragonability_${slug}`), level = dragonRank(unit, slug);
  need(info && level && unitPlayer(c, unit) === player && !c.pending, 'Ability not available');
  const p = c.game.players[player], mine = player === c.active && unit === c.unit;
  if (slug === 'providence') { // costs a bond token, no dragon card
    need(mine && unit.hero && unit.hero.bondTokens > 0, 'Needs your turn and a bond token');
    p.discard.push(fromHand(p, o.card)); unit.hero.bondTokens -= 1; c.turn.acted = true; drawCards(c, p, 1, o.from); return;
  }
  if (slug === 'lordofwinds') {
    const a = unit.altitude + o.delta;
    need(mine && unit.hero && unit.hero.bondTokens > 0 && !c.turn.winds && !c.turn.drew.length && Math.abs(o.delta) === 1 && a >= 0 && a <= 3, 'Cannot use Lord of winds');
    unit.hero.bondTokens -= 1; unit.altitude = a; c.turn.winds = true; c.turn.acted = true; return;
  }
  need(['healinglight', 'frostshock', 'drainenergy', 'haste', 'mistform'].includes(slug), 'That ability is not used this way');
  need(p.hand.some(x => x.id === o.dragonCard && x.cls === 'dragon'), 'Play a dragon class card first');
  const ids = [...new Set(o.mana || [])], mana = ids.map(id => p.hand.find(x => x.id === id));
  need(mana.every(x => x && x.mana), 'Mana must come from your hand');
  if (info.potion) need(mana.reduce((n, x) => n + manaIn(x, info.potion), 0) >= info.cost[level - 1], 'Not enough mana of that color');
  const reach = list => list.every(x => distance(unit, x) <= info.range);
  need(!mine || !c.turn.dragon, 'Dragon action already used');
  const pay = () => { spend(p, [o.dragonCard, ...ids]); if (mine) { c.turn.dragon = true; c.turn.acted = true; } };
  if (slug === 'mistform') {
    if (mine) {
      const a = unit.altitude + o.delta;
      need(Math.abs(o.delta) === 1 && a >= 0 && a <= 3, 'Altitude is 0 to 3');
      pay(); unit.altitude = a;
    } else {
      need(c.attack && c.attack.type === 'melee' && c.attack.target.unit === unit, 'Only when defending a melee attack');
      pay(); c.turn.bonus[player].melee.push([1, 'Mistform']);
    }
    return;
  }
  need(mine, 'Only on your turn');
  const enemy = x => unitPlayer(c, x) !== player;
  if (slug === 'haste') { pay(); c.turn.haste = info.reflexes[level - 1]; }
  else if (slug === 'drainenergy') {
    need(o.target && enemy(o.target) && reach([o.target]), 'Illegal target');
    pay();
    o.target.stamina = Math.max(0, o.target.stamina - info.drain[level - 1]);
    unit.stamina = Math.min(unit.maxStamina || 4, unit.stamina + 1);
  } else if (slug === 'healinglight') {
    const t = o.targets || [];
    need(t.length && reach(t.map(x => x.unit)) && t.every(x => x.amount > 0 && (x.who === 'hero' ? x.unit.hero : x.unit).health > 0)
      && t.reduce((n, x) => n + x.amount, 0) <= info.heal[level - 1], 'Illegal heal');
    pay();
    t.forEach(x => { const b = x.who === 'hero' ? x.unit.hero : x.unit; b.health = Math.min(b.maxHealth, b.health + x.amount); });
  } else {
    const t = o.targets || [];
    need(t.length && t.length <= info.targets[level - 1] && reach(t.map(x => x.unit)) && t.every(x => enemy(x.unit) && (x.who !== 'hero' || x.unit.hero))
      && t.every((x, i) => t.findIndex(y => y.unit === x.unit && y.who === x.who) === i), 'Illegal targets');
    // Spread order: second target is the primary's hero or dragon, any further ones are dragons
    const first = t[0], other = first.who === 'hero' ? 'dragon' : 'hero';
    const mate = (other === 'hero' ? first.unit.hero : first.unit);
    const hasMate = !!mate && mate.health > 0;
    need(t.every((x, i) => i === 0 || (i === 1 && hasMate ? x.unit === first.unit && x.who === other : x.who === 'dragon')), 'Illegal spread order');
    pay();
    const dealt = t.map(x => strike(c, x.unit, x.who, info.damage[level - 1], 'ice', player));
    bury(c.game, c.rng);
    return dealt;
  }
}
// Cauldron of Fei: discard a mana card from hand to draw 1 card.
function useCauldron(c, player, unit, id, from = 'deck') {
  const p = c.game.players[player];
  need(unitPlayer(c, unit) === player && gear(unit, 'cauldron') && p.hand.some(x => x.id === id && x.mana), 'Cannot use Cauldron of Fei');
  p.discard.push(fromHand(p, id));
  if (player === c.active) c.turn.acted = true;
  drawCards(c, p, 1, from);
}
// Non-passive (and spend-to-use) talents. o: { card: id, clash: index, toBottom: [indexes], order: {top:[], bottom:[]} }
function useTalent(c, player, unit, o = {}) {
  const p = c.game.players[player], mine = () => need(player === c.active && unit === c.unit, 'Only on your turn');
  need(c.turn.talent && unitPlayer(c, unit) === player && !c.turn.talent[unit.name], 'Talent not available now');
  if (has(unit, 'Zabimarus')) { mine(); p.discard.push(fromHand(p, o.card)); unit.extraFire = 1; }
  else if (has(unit, 'Helshingel')) {
    mine(); const i = p.discard.findIndex(x => x.id === o.card);
    need(i >= 0 && unit.health > 1 && unit.stamina > 0, 'Cannot use Helshingel');
    unit.health -= 1; unit.stamina -= 1; p.hand.push(...p.discard.splice(i, 1));
  } else if (has(unit, "Kel'zarak")) { mine(); p.deck.push(fromHand(p, o.card)); unit.rideBonus = (unit.rideBonus || 0) + 1; }
  else if (has(unit, 'Kazefal')) {
    mine(); const m = fromHand(p, o.card); need(m.mana, 'Spend a mana card'); p.discard.push(m);
    c.turn.search = { seat: player, colors: m.colors }; // the player then picks with searchTake()
    if (!searchCards(c).length) { c.turn.search = null; p.deck = shuffle(p.deck, c.rng); }
  } else if (['Maleoron', 'Gelaynn'].some(n => has(unit, n))) {
    const key = has(unit, 'Maleoron') ? 'att' : 'def';
    const k = c.attack && c.attack.clashes[o.clash], side = k && k[key];
    need(side && unit.stamina > 0 && (key === 'att' ? unit === c.unit && c.attack.type === 'melee' : unit === c.attack.target.unit), 'Nothing to swap');
    const next = fromHand(p, o.card), pile = c.table[player];
    need(!next.mana, 'Swap in a battle card');
    pile.splice(pile.indexOf(side.card), 1, next);
    p.hand.push(side.card); p.played[p.played.indexOf(side.card)] = next;
    const old = side.parts || [], color = colorParts(unit, next).map(([n, label]) => [n, label, 'color']);
    side.boost = (side.boost || 0) - old.filter(x => x[2] === 'color').length + color.length;
    side.parts = [...old.filter(x => x[2] !== 'color'), ...color];
    side.late = true;
    side.card = next; side.role = next.cls; unit.stamina -= 1;
    c.attack.successes = c.attack.clashes.filter(x => resolveClash(x.att, x.def, c.attack.type).winner === 'attacker').length;
    (c.log || []).push(k.faceDown ? `Player ${player + 1} swaps a card in clash ${o.clash + 1}.` : `Card ${o.clash + 1} after a swap: ${clashLine(k.att, k.def, c.attack.type)}`);
  } else if (has(unit, 'Quinnwar')) { need(!p.hand.length && unit.stamina > 0, 'Only after your last card'); unit.stamina -= 1; drawCards(c, p, 1, o.from); if (player === c.active) c.turn.acted = true; return; }
  else if (has(unit, 'Wyllemion')) { p.deck.unshift(fromHand(p, o.card)); c.turn.bonus[player].defence.push([1, 'Wyllemion']); }
  else if (has(unit, "Glynn'gim")) {
    const top = peek(p, 2, c.rng);
    need(top.length, 'No cards to look at');
    c.turn.look = { seat: player, ids: top.map(x => x.id) }; // the player then places them with arrangeTop()
  } else throw new Error('No usable talent');
  c.turn.talent[unit.name] = true;
  // Kel'zarak only helps a ride clash, so it must not block fleeing
  if (player === c.active && !has(unit, "Kel'zarak")) c.turn.acted = true;
}
// Kazefal: the cards that can be taken, and taking one.
const searchCards = c => (c.turn.search ? c.game.players[c.turn.search.seat].deck.filter(x => c.turn.search.colors.includes(x.color)) : []);
function searchTake(c, player, id) {
  need(c.turn.search && c.turn.search.seat === player, 'No search to finish');
  const p = c.game.players[player], found = searchCards(c).find(x => x.id === id);
  need(found || !searchCards(c).length, 'Choose a card of that color');
  if (found) {
    p.hand.push(...p.deck.splice(p.deck.indexOf(found), 1));
    (c.log || []).push(`Player ${player + 1} shows ${found.name} from the deck search.`);
  }
  p.deck = shuffle(p.deck, c.rng);
  c.turn.search = null;
}
// Glynn'gim: the looked-at cards (empty once the top of the deck has changed), and placing them.
function lookCards(c) {
  const l = c.turn.look;
  if (!l) return [];
  const top = c.game.players[l.seat].deck.slice(0, l.ids.length);
  return top.length === l.ids.length && top.every((x, i) => x.id === l.ids[i]) ? top : [];
}
function arrangeTop(c, player, order) {
  need(c.turn.look && c.turn.look.seat === player, 'Nothing to place');
  const p = c.game.players[player], top = lookCards(c), all = [...order.top, ...order.bottom];
  need(top.length && all.length === top.length && new Set(all).size === all.length && all.every(i => top[i]), 'Bad card order');
  p.deck = order.top.map(i => top[i]).concat(p.deck.slice(top.length), order.bottom.map(i => top[i]));
  c.turn.look = null;
}
// Ginsilvin: the attack waits until the defender has shown a card (skipped if they can have none).
const showPending = c => !!(c.turn.mustShow && c.attack && (c.game.players[1 - c.active].hand.length || (c.turn.reflex && c.turn.reflex.left)));
function showCard(c, player, id) {
  need(showPending(c) && player !== c.active, 'No card to show');
  need(!(c.turn.reflex && c.turn.reflex.left), 'Finish drawing first');
  const card = c.game.players[player].hand.find(x => x.id === id);
  need(card, 'Choose a card from your hand');
  c.turn.mustShow = false;
  (c.log || []).push(`Player ${player + 1} shows ${card.name}.`);
  return card;
}
// Ride clash while fleeing. side: { unit } reveals the top combat card, null skips.
// Joust Champion may pass { unit, extra: true } to ride with the second card of the deck. Returns 'flee' | 'pursue' | null.
function rideClash(c, flee, pursue) {
  const entries = [[flee, c.active], [pursue, 1 - c.active]];
  entries.forEach(([s]) => need(!s || !s.extra || rank(s.unit, 'joustchamp'), 'Only a Joust Champion may reveal an extra card'));
  const [f, g] = entries.map(([s, i]) => {
    if (!s) return null;
    const p = c.game.players[i];
    // a chase costs no stamina
    const van = s.vanguard && p.vanguard;
    const card = van ? p.vanguard : s.extra && peek(p, 2, c.rng, []).length > 1 ? p.deck.splice(1, 1)[0] : draw(p, 'deck', c.rng, []);
    return card ? { unit: s.unit, card, player: i } : null;
  });
  const parts = ({ unit, card }) => {
    const size = { medium: 4, large: 3, huge: 2, gigantic: 1 }[unit.size] || 4;
    return [...(card.mana ? [] : colorParts(unit, card)),
      [unit.hero ? unit.hero.ride : size, unit.hero ? 'hero ride' : 'dragon size'], [unit.rideBonus || 0, "Kel'zarak"],
      [unit.talentRide || 0, 'Shyvie Delebele'], [unit.windWall ? -unit.windWall.level : 0, 'Wind Wall'],
      [card.bonus && card.bonus.kind === 'ride' ? 1 : 0, card.name], [unit.stamina <= 0 ? -1 : 0, 'stamina'],
      [unit.altitude === 0 ? -1 : 0, 'altitude']].filter(([n]) => n);
  };
  const score = s => (s.card.mana ? 0 : s.card.power) + parts(s).reduce((sum, [n]) => sum + n, 0);
  const side = s => ({ score: score(s), card: s.card, deck: c.game.players[s.player].deck });
  const r = f && g ? compareSides(side(f), side(g), RIDE_ORDER, 'blue') : f ? 1 : g ? -1 : 0;
  // text for the log, built before the cards move
  const tell = (s, i) => (s ? `Player ${i + 1} ${powerText(s.card.name, score(s), parts(s))}` : `Player ${i + 1} skipped`);
  let verdict = f && g ? 'Full tie: nobody wins.' : 'Nobody wins.';
  if (r) {
    const [win, lose] = r > 0 ? [f, g] : [g, f];
    verdict = `Player ${(r > 0 ? c.active : 1 - c.active) + 1} wins${lose ? ` (${clashReason(side(win), side(lose), RIDE_ORDER, 'blue')})` : ''}.`;
  }
  c.rideText = `Fleeing: ${tell(f, c.active)}. Pursuing: ${tell(g, 1 - c.active)}. ${verdict}`;
  // ride cards are held aside until the chase ends
  if (c.flee) c.flee.shown = c.flee.shown || [[], []];
  [f, g].forEach(s => { if (s && s.card !== c.game.players[s.player].vanguard) (c.flee ? c.flee.shown[s.player] : c.game.players[s.player].discard).push(s.card); });
  if (f && g && r) {
    const [win, lose] = r > 0 ? [f, g] : [g, f];
    lance(c, win.unit, lose.unit, []);
  }
  bury(c.game, c.rng);
  return r > 0 ? 'flee' : r < 0 ? 'pursue' : null;
}
// Flee: declareFlee, then the opponent calls choosePursuers, then fleeClash until it returns a result.
function declareFlee(c) {
  need(c.unit && !c.over && !c.flee && !c.attack && !c.pending && !c.turn.acted, 'You can only flee before acting');
  c.game.players.forEach(p => { p.deck = shuffle(p.deck.concat(p.hand, p.discard), c.rng); p.hand = []; p.discard = []; }); // no stamina cost
  c.flee = { fleers: c.entrants[c.active].filter(u => u.health > 0), pursuers: null, state: {}, shown: [[], []] };
  c.turn.acted = c.turn.dragon = c.turn.hero = true;
}
function choosePursuers(c, units) {
  need(c.flee && !c.flee.pursuers, 'No pursuers to choose');
  need(new Set(units).size === units.length && units.every(u => c.entrants[1 - c.active].includes(u) && u.health > 0), 'Illegal pursuers');
  c.flee.pursuers = units;
  return units.length ? null : settleFlee(c, 'escaped');
}
// flee / pursue: { unit, extra } or null to skip. Returns null, 'escaped', 'combat' or 'over'.
function fleeClash(c, flee, pursue) {
  const f = c.flee;
  need(f && f.pursuers, 'Choose pursuers first');
  need((!flee || (f.fleers.includes(flee.unit) && flee.unit.health > 0)) && (!pursue || (f.pursuers.includes(pursue.unit) && pursue.unit.health > 0)), 'Unit is not in this chase');
  const winner = rideClash(c, flee, pursue);
  if (!f.fleers.some(u => u.health > 0)) { returnShown(c); c.flee = null; finishCombat(c); return 'over'; }
  if (!f.pursuers.some(u => u.health > 0)) return settleFlee(c, 'escaped');
  const result = !flee && !pursue ? 'combat' : fleeStep(f.state, winner);
  return result ? settleFlee(c, result) : null;
}
// Ride cards go back on top of their decks, the first one shown on top.
function returnShown(c) { (c.flee.shown || []).forEach((cards, i) => c.game.players[i].deck.unshift(...cards.splice(0))); }
function settleFlee(c, result) {
  const alive = list => list.filter(u => u.health > 0);
  const fleers = alive(c.flee.fleers), pursuers = alive(c.flee.pursuers);
  returnShown(c);
  c.flee = null;
  if (result === 'escaped') {
    [...fleers, ...pursuers].forEach(u => { u.location = 'home'; });
    finishCombat(c);
    return result;
  }
  // New combat, counted as the same one: rewards and costs apply once, to everyone who took part.
  const sides = [[], []];
  sides[c.active] = fleers; sides[1 - c.active] = pursuers;
  const health = sides.flat().map(u => u.startHealth);
  sides.flat().forEach(u => { u.rideBonus = 0; });
  const first = startCombat(c.game, sides, c.rng);
  sides.flat().forEach((u, i) => { u.startHealth = health[i]; });
  c.log.push(c.game.commandClash.text);
  Object.assign(c, { entrants: sides, active: first, unit: null, attack: null, turn: {} });
  return result;
}
function endTurn(c) { need(!c.flee && !c.attack && !c.pending, 'Finish the attack or flee first'); need(!c.turn.search, 'Finish your deck search first'); if (c.unit) c.unit.rideBonus = 0; c.active = 1 - c.active; c.unit = null; }
function finishCombat(c) {
  need(!c.done, 'Combat already finished');
  c.done = true;
  clearTable(c);
  (c.participants || c.entrants).flat().forEach(u => { u.fx = {}; u.raidBonus = 0; u.bonded = false; u.copied = null; });
  c.over = true;
  return endCombat(c.game, c.participants || c.entrants, c.killed, c.rng);
}
// ---- Hero talents ----
const talentResist = (u, key) => (u.fx && u.fx.resist && u.fx.resist[key]) || 0;
// Resistance of one half of a unit; a combined bond adds both halves until the combat ends.
function resistOf(u, who, key) {
  const own = body => (body && body.resist[key]) || 0;
  return (u.bonded && u.hero ? own(u) + own(u.hero) : own(who === 'hero' ? u.hero : u)) + talentResist(u, key);
}
function combineResist(c, player, unit) {
  need(unitPlayer(c, unit) === player && unit.hero && !unit.bonded && unit.hero.bondTokens > 0, 'Cannot combine resistances');
  unit.hero.bondTokens -= 1; unit.bonded = true;
}
// Eldei: draw after each red card you play.
function redDraw(c, player, card, from) {
  if (card.color === 'red' && c.entrants[player].some(u => u.fx && u.fx.redDraw)) drawCards(c, c.game.players[player], 1, from);
}
// Lets a rider use a talent during a raid (outside combat). Pass the result to useHeroTalent and playEffect.
function raidContext(game, player, unit, rng = Math.random) {
  need(game.players[player].dragons.includes(unit) && unit.hero, 'Not your rider');
  startTurn(game.players[player]);
  unit.fx = {}; unit.raidBonus = 0;
  const entrants = [[], []]; entrants[player] = [unit];
  const bonus = [noBonus(), noBonus()];
  return { game, entrants, rng, active: player, unit, attack: null, turn: { names: [], bonus }, killed: [0, 0] };
}
// Once per turn: burn a card of the hero's class.
// o: { card: id to burn, from: draw piles (Shlagom), take: burned card id (Lilieen), burnItem: 0-2 (Faen; 2 = the new item) }
function useHeroTalent(c, player, unit, o = {}) {
  const p = c.game.players[player], hero = unit.hero;
  need(c.unit && hero && unitPlayer(c, unit) === player && unit.health > 0 && hero.health > 0, 'Talent not available');
  const fx = unit.fx || (unit.fx = {});
  need(!fx.used, 'Talent already used this turn');
  need(p.hand.some(x => x.id === o.card && !x.mana && heroBurnClasses(hero).includes(x.cls)), 'Burn a card of your hero class');
  const name = hero.name;
  const supply = name === 'Adanela Elthien' ? c.game.market.buymana.deck : name === 'Faen Eldoar' ? c.game.market.magic.deck : null;
  if (supply) need(supply.length, 'That deck is empty');
  if (name === 'Faen Eldoar' && hero.items.length >= 2) need([0, 1, 2].includes(o.burnItem), 'Choose an item to burn');
  const taken = name === 'Lilieen Galadyn' ? p.burn.find(x => x.id === o.take) : null;
  if (name === 'Lilieen Galadyn') need(taken, 'Choose a burned card');
  p.burn.push(fromHand(p, o.card));
  fx.used = true;
  if (player === c.active) c.turn.acted = true;
  if (name === 'Adanela Elthien') p.hand.push(supply.shift());
  else if (name === 'Elian Nibelem') fx.resist = { melee: 2 };
  else if (name === 'Lilieen Galadyn') p.hand.push(...p.burn.splice(p.burn.indexOf(taken), 1));
  else if (name === 'Faen Eldoar') {
    const found = supply.shift();
    hero.items.push(found); applyItem(hero, found, 1);
    if (hero.items.length > 2) {
      const [old] = hero.items.splice(o.burnItem, 1);
      applyItem(hero, old, -1); p.burn.push(old);
    }
  }
  else if (name === 'Eghae Greenheart') fx.green = true;
  else if (name === 'Eldei Embergaze') fx.redDraw = true;
  else if (name === 'Shlagom the Manyhanded') drawCards(c, p, 2, o.from);
  else if (name === 'Robin The Bannerless') unit.raidBonus = 2;
  else if (name === 'Zsam the Saint') fx.resist = { divine: 2, enervation: 2, fire: 2, ice: 2, electricity: 2 };
  else if (name === 'Filime Craftsong') fx.magicNext = hero.items.length;
  else if (name === 'Shyvie Delebele') unit.talentRide = (unit.talentRide || 0) + 2;
  else if (name === 'Spirin Wheelghast') fx.spirin = true;
  else if (name === 'Mogna Starhammer') fx.arcane = 2;
  else if (name === 'Feben Platinumbeard') fx.knight = true;
  else if (name === 'Hadir Dawnfist') fx.breath = 2;
}

// ---- Ability actions ----
const rank = (u, slug) => { const a = u.hero && (u.hero.abilities || []).find(x => x.id === `ability_${slug}`); return a ? a.level : 0; };
const distance = (a, b) => Math.abs(a.altitude - b.altitude);
// Joust Champion: the top card and the extra one, seen before choosing a ride card.
function joustReveal(c, unit) {
  if (!rank(unit, 'joustchamp')) return [];
  const i = unitPlayer(c, unit), tired = c.flee ? [] : undefined;
  return peek(c.game.players[i], 2, c.rng, tired);
}
// Lancing: applied automatically on a won ride clash, against the opposing dragon, max resist from the revealed card.
function lance(c, winner, loser, tired) {
  const amount = rank(winner, 'lancing');
  if (!amount || loser.health <= 0) return;
  const stat = resistOf(loser, 'dragon', 'melee'), guard = stat > 0 ? peek(c.game.players[unitPlayer(c, loser)], 1, c.rng, tired)[0] : null;
  if (guard) c.game.players[unitPlayer(c, loser)].shownCard = guard;
  loser.health -= Math.max(0, amount - (guard && guard.white.includes('melee') ? stat : Math.floor(stat / 2)));
  if (loser.health <= 0) c.killed[unitPlayer(c, winner)] += 1;
}
// Checks the hero knows the ability and holds its class card and mana. Nothing is spent yet.
function readyAbility(c, slug, o) {
  const info = ABILITIES.find(a => a.id === `ability_${slug}`);
  // an arcane dragon casts its own mage abilities with a dragon class card, a hero with a card of its class
  const card = c.game.players[c.active].hand.find(x => x.id === o.classCard);
  const own = c.unit && c.unit.type === 'arcane' && info && info.heroCls === 'mage' && (c.unit.abilities || []).find(x => x.id === info.id);
  const byDragon = !!(own && card && card.cls === 'dragon');
  const learned = byDragon ? own.level : c.unit ? rank(c.unit, slug) : 0;
  need(info && learned && !c.pending, 'Ability not available');
  // spells and other ranked mana abilities may be cast below the learned rank (o.rank)
  const level = info.potion && o.rank !== undefined ? o.rank : learned;
  const slot = byDragon ? 'dragon' : 'hero';
  need(!c.turn[slot], `The ${slot} action is already used`);
  need(Number.isInteger(level) && level >= 1 && level <= learned, 'Rank not learned');
  const p = c.game.players[c.active];
  need(card && !card.mana && (byDragon || (c.unit.hero && card.cls === c.unit.hero.cls)), 'Play a card of the casting class first');
  const mana = (o.mana || []).map(id => p.hand.find(x => x.id === id));
  need(mana.every(x => x && x.mana), 'Mana must come from your hand');
  if (info.potion) need(mana.reduce((n, x) => n + manaIn(x, info.potion), 0) >= level, 'Not enough mana of that color');
  if (slug === 'charge') need(mana.length === 1, 'Charge costs 1 mana of any color');
  return { info, level, p, byDragon };
}
const spend = (p, ids) => ids.forEach(id => p.discard.push(fromHand(p, id)));
const inRange = (c, info, targets) => targets.every(t => distance(c.unit, t.unit) <= info.range);
// o: { classCard, mana: [ids], ... }
//   spell: { target, rank } | windwall: { targets: [units] } | fatesight: { picks: [deck card ids] }
//   heal: { targets: [{ unit, who, amount }] } | dive: { target, defenderDraw } | charge: { clashes: [indexes] }
function castAbility(c, slug, o) {
  const { info, level, p, byDragon } = readyAbility(c, slug, o);
  const slot = byDragon ? 'dragon' : 'hero';
  const cost = () => { spend(p, [o.classCard, ...(o.mana || [])]); c.turn[slot] = true; c.turn.acted = true; };
  if (info.type === 'spell') {
    need(inRange(c, info, [o.target]), 'Out of range');
    return declareAttack(c, { ...o, type: 'magic', spell: { byDragon, classCard: o.classCard, rank: level, damage: level, element: info.element, spread: info.spread[level - 1] } });
  }
  if (info.type === 'windwall') {
    const list = [...new Set(o.targets)];
    need(list.length && list.length <= 1 + info.spread[level - 1] && inRange(c, info, list.map(unit => ({ unit }))) && list.every(u => unitPlayer(c, u) !== c.active), 'Illegal targets');
    cost();
    list.forEach(u => { u.windWall = { level, by: c.active }; });
  } else if (info.type === 'fatesight') {
    need(o.picks.length <= level && new Set(o.picks).size === o.picks.length && o.picks.every(id => p.deck.some(x => x.id === id)), 'Illegal picks');
    cost();
    o.picks.forEach(id => p.hand.push(...p.deck.splice(p.deck.findIndex(x => x.id === id), 1)));
    p.deck = shuffle(p.deck, c.rng);
  } else if (info.type === 'heal') {
    const t = o.targets;
    need(t.length && t.length <= 1 + info.spread[level - 1] && inRange(c, info, t) && t.every(x => x.amount > 0 && (x.who === 'hero' ? x.unit.hero : x.unit).health > 0)
      && t.reduce((n, x) => n + x.amount, 0) <= info.heal[level - 1], 'Illegal heal');
    cost();
    t.forEach(x => { const b = x.who === 'hero' ? x.unit.hero : x.unit; b.health = Math.min(b.maxHealth, b.health + x.amount); });
  } else if (info.type === 'dive') {
    need(!c.attack && !c.turn.dragon && c.unit.altitude > 0 && o.target && unitPlayer(c, o.target.unit) !== c.active, 'Cannot dive');
    need(o.target.unit.altitude === c.unit.altitude - 1, 'Dive must end at the target altitude');
    cost();
    c.unit.altitude -= 1;
    if (level > 1) c.turn.bonus[c.active].meleeAttack.push([level - 1, info.name]);
    return declareAttack(c, { type: 'melee', target: o.target, defenderDraw: o.defenderDraw });
  } else if (info.type === 'charge') {
    const at = c.attack, picks = [...new Set(o.clashes)];
    need(at && at.type === 'melee' && picks.length <= level && picks.every(i => at.clashes[i]), 'Nothing to charge');
    cost();
    picks.forEach(i => addBoost(at.clashes[i].att, 1, info.name, '', true));
    at.successes = at.clashes.filter(x => resolveClash(x.att, x.def, at.type).winner === 'attacker').length;
  } else need(false, 'That ability is not cast');
  return null;
}
// Foresight: once per turn, shuffle command-draw cards back (mana to the reserve) and draw that many.
function foresight(c, ids, from = 'deck') {
  const p = c.game.players[c.active], list = [...new Set(ids)];
  need(c.unit && rank(c.unit, 'foresight') && !c.turn.foresight && list.every(id => c.turn.command.includes(id) && p.hand.some(x => x.id === id)), 'Cannot use Foresight');
  const cards = list.map(id => fromHand(p, id)), mana = cards.filter(x => x.mana);
  p.deck = shuffle(p.deck.concat(cards.filter(x => !x.mana)), c.rng);
  if (mana.length) p.manaDeck = shuffle(p.manaDeck.concat(mana), c.rng);
  c.turn.foresight = true;
  drawCards(c, p, cards.length, from);
}

const api = { placeVanguards, revealVanguard, setVanguard, EMPIRE_LANE, searchCards, searchTake, lookCards, arrangeTop, showPending, showCard, eggCards, clashLine, SIZE_ICONS, DOMINANCE_ICON, eggPending, chooseEggMountain, locationXp, RaidSession, clashReason, canResist, combineResist, resistOf, bury, recoverCards, advanceEmpireLane, defendEmpire, empireCombat, startRaid, finishEmpireRaid, declareFlee, choosePursuers, fleeClash, resolveAcademia, acquire, contestedLocations, NO_COMBAT, LOCATIONS, UNHATCHABLE_EGGS, newEggSupply, gainEgg, returnEggs, exploreReward, seekReward, peekLane, spendEggs, useHeroTalent, raidContext, useDragonAbility, MAGIC_ITEM_BACK, heroBurnClasses, useCauldron, ABILITIES, ABILITY_BACK, learnAbility, castAbility, foresight, joustReveal, resolveDamage, createCombat, beginTurn, changeAltitude, charge, playEffect, declareAttack, clash, endAttack, useTalent, rideClash, endTurn, finishCombat, peek, PHASES, compareSides, RIDE_ORDER, RAID_ORDER, startOptions, setupPlayer, newGame, nextPhase, collectResources, burnForMana, manaToReserve, assignHero, equipItem, deployFromTrainer, revealLocations, fly, mountainReward, raidValue, raidReward, resolveExploreRaid, empireRaid, fleeStep, startCombat, endCombat, raiseStat, upgradeAbility, grow, autoLane, nextLaneText, ICONS, ICON_FILES, COIN_NAME, ACTION_COSTS, costOf, costSVG, payCost, hatch, MAGIC_ITEMS, LANES, newMarket, advanceLane, priceOf, marketView, startBuyPhase, buyAdvance, buyAction, MANA_CARDS, structureReady, resolveStructures, fireBallistas, STRUCTURES, STRUCTURE_BACK, IMAGES, EMPIRES, MOUNTAINS, allImagePaths, ELEMENT, TIE_ORDER, ATTACKS, CARDS, START, DRAFT_STEPS, DraftManager, runDraft, HEROES, RACE_RESIST, DRAGON_CARDS, DRAGON_REGION, EGG_REGION, manaCard, shuffle, makePlayer, draw, reveal, resolveClash, damageInstance, attack, startTurn };
if (typeof module !== 'undefined') module.exports = api;

// ---- Self-test: node engine.js ----
if (typeof require !== 'undefined' && require.main === module) {
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mk = (name, type) => makePlayer({
    hero: { name, health: 20, command: 3, ride: 2, raid: 1, resist: {} },
    dragons: [{ type, health: 12, stamina: 4, reflexes: 2,
      resist: { melee: 2, arcane: 1, fire: 3, ice: 0, divine: 0, electricity: 0 } }],
    deck: shuffle(CARDS.concat(CARDS), rng),
    manaDeck: shuffle([1, 2, 1, 2, 1, 2].map((p, i) => manaCard(['red', 'green', 'blue'][i % 3], p, i)), rng),
  });
  const A = mk('Sylvara', 'storm'), B = mk('Brokk', 'flame');
  const aCard = draw(A), bCard = draw(B);
  console.log('Clash:', aCard.name, 'vs', bCard.name, resolveClash(
    { player: A, card: aCard, role: 'knight' }, { player: B, card: bCard, role: 'dragon' }, 'melee'));
  const target = B.dragons[0];
  console.log('Melee instance:', attack(A, B, target, 'melee', 1, rng)[0], 'dragon hp', target.health);
  console.log('Breath instance:', attack(A, B, target, 'breath', 1, rng)[0], 'dragon hp', target.health);
  console.log('Attacks left:', A.attacksLeft);
  let i = 0; while (B.deck.length) { B.deck.pop(); } B.discard.push(CARDS[0]);
  draw(B, 'deck', rng); console.log('After reshuffle, Brokk stamina:', B.dragons[0].stamina);
}
