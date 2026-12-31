import test from 'node:test';
import assert from 'node:assert/strict';
import * as ph from '../docs/js/physics.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const p = ph.flipProbability(0.999);
const random = (n) => ph.stochasticError(n, p);
const fixed = (n) => ph.coherentError(n, p);

test('F = 0.999 gives p = 0.0015', () => near(p, 0.0015, 1e-15));

test('both error channels have average fidelity 0.999', () => {
  // Average fidelity of a qubit channel from its six axis states.
  const theta = ph.overrotation(p);
  const flips = [1, 1, 1 - p, 1 - p, 1 - p, 1 - p]; // X eigenstates do not see an extra X
  const c = Math.cos(theta / 2) ** 2;
  const turns = [1, 1, c, c, c, c];
  for (const f of [flips, turns]) near(f.reduce((a, b) => a + b) / 6, 0.999, 1e-12);
});

test('values at 40 gates', () => {
  near(random(40), 0.0566, 5e-5);
  near(fixed(40), 0.9995, 1e-4);
  assert.equal((fixed(40) * 100).toFixed(2), '99.95');
  assert.equal((random(40) * 100).toFixed(2), '5.66');
});

test('first crossing of 10% is at 9 and 75 gates', () => {
  assert.equal(ph.firstCrossing(fixed, 0.1), 9);
  assert.equal(ph.firstCrossing(random, 0.1), 75);
  assert.ok(fixed(8) < 0.1 && random(74) < 0.1);
  assert.equal(ph.firstCrossing(random, 0.6), null, 'random flips never pass 50%');
});

test('zero gates and one gate', () => {
  assert.equal(random(0), 0);
  assert.equal(fixed(0), 0);
  near(random(1), p, 1e-15);
  near(fixed(1), p, 1e-15); // identical after one gate: one gate cannot tell them apart
});

test('the fixed error nearly cancels at 81 gates', () => assert.ok(fixed(81) < 1e-4 && random(81) > 0.1));

test('formulas agree with gate-by-gate simulation for even and odd n', () => {
  for (const F of [0.99, 0.999, 0.9999]) {
    const q = ph.flipProbability(F);
    for (let n = 0; n <= 200; n++) {
      near(ph.simulateCoherent(n, q), ph.coherentError(n, q), 1e-10);
      near(ph.simulateStochastic(n, q), ph.stochasticError(n, q), 1e-10);
    }
  }
});

test('perfect gates never fail', () => {
  assert.equal(ph.stochasticError(120, 0), 0);
  assert.equal(ph.coherentError(120, 0), 0);
});
