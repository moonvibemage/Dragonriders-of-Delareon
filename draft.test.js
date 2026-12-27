// Console test for the draft: 6 pools, 12 picks. Run next to engine.js: node draft.test.js
const assert = require('assert');
const { DraftManager } = require('./engine.js');

let seed = 7; // fixed seed, so every run is the same
const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let completed = 0;
const draft = new DraftManager({ rng, onDraftComplete: () => { completed += 1; } });
const name = p => `Player ${p + 1}`;
const show = c => `${c.name} (${c.cls}, power ${c.power})`;

assert.throws(() => draft.pickCard(0, 0), /not active/);
draft.start();

let picks = 0;
while (draft.draftPhaseActive) {
  const pool = draft.poolNumber, first = draft.activePlayer;
  assert.strictEqual(first, (pool - 1) % 2); // P1, P2, P1, P2, P1, P2
  assert.strictEqual(draft.currentPool.length, 3);
  assert(draft.currentPool.every(c => (pool === 1) === (c.cls === 'dragon') && c.power === (pool < 5 ? 1 : 2)));
  console.log(`\nPool ${pool}: ${draft.currentPool.map(show).join(' | ')}`);

  assert.throws(() => draft.pickCard(1 - first, 0), /Not your turn/);
  assert.throws(() => draft.pickCard(first, 'no_such_card'), /not in the pool/);
  assert.throws(() => draft.pickCard(first, 3), /not in the pool/);

  const a = draft.pickCard(first, draft.currentPool[0].id); picks += 1;
  console.log(`  ${name(first)} takes ${show(a)}`);
  assert.strictEqual(draft.currentPool.length, 2);
  assert.throws(() => draft.pickCard(1 - first, a.id), /not in the pool/); // already taken

  const b = draft.pickCard(1 - first, 0); picks += 1;
  console.log(`  ${name(1 - first)} takes ${show(b)}`);
  console.log(`  Discarded: ${draft.log[pool - 1].leftover[0]}`);
}

assert.strictEqual(picks, 12);
assert.strictEqual(draft.player1.hand.length, 6);
assert.strictEqual(draft.player2.hand.length, 6);
assert.strictEqual(draft.currentPool.length, 0);
assert.strictEqual(draft.discardPile.length, 6);
assert.strictEqual(completed, 1);
assert.throws(() => draft.pickCard(0, 0), /not active/);

// Hard cap on its own: force the draft open again with a full hand.
draft.draftPhaseActive = true;
draft.activePlayer = 0;
assert.throws(() => draft.pickCard(0, 0), /Hand is full/);

console.log('\nAll draft checks passed.');
