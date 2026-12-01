import test from 'node:test';
import assert from 'node:assert/strict';
import { policies, scenarios, simulate } from '../sim.mjs';

test('a lost acknowledgment triggers another write with no deduplication', () => {
  const result = simulate(scenarios.lost, 'repeat');
  assert.deepEqual([result.sends, result.effects, result.duplicates, result.callerTime], [2, 2, 1, 480]);
  assert.equal(result.outcome, 'Confirmed');
});

test('a committed key returns the stored result after a lost acknowledgment', () => {
  const result = simulate(scenarios.lost, 'atomic');
  assert.deepEqual([result.sends, result.effects, result.duplicates, result.callerTime], [2, 1, 0, 300]);
  assert.equal(result.outcome, 'Confirmed');
});

test('overlap exposes the check-then-write race even after the caller gets an acknowledgment', () => {
  const result = simulate(scenarios.overlap, 'check');
  assert.deepEqual([result.effects, result.duplicates, result.callerTime], [2, 1, 420]);
  assert.ok(result.events.some(e => e.kind === 'duplicate' && e.time === 540));
});

test('atomic policy deduplicates even when the first attempt finishes second', () => {
  const result = simulate(scenarios.overlap, 'atomic');
  assert.equal(result.effects, 1);
  assert.equal(result.events.find(e => e.kind === 'write').id, 2);
  assert.equal(result.callerTime, 420);
});

test('no response after three attempts leaves the caller uncertain', () => {
  const a = simulate(scenarios.blackout, 'repeat');
  const b = simulate(scenarios.blackout, 'atomic');
  assert.deepEqual([a.effects, b.effects], [3, 1]);
  for (const run of [a, b]) {
    assert.deepEqual([run.outcome, run.sends, run.callerTime], ['Unknown', 3, 900]);
  }
});

test('acknowledgment at the timeout threshold prevents the next retry', () => {
  const result = simulate({ work: [300, 120], attempts: 2, lost: [], timeout: 300 }, 'repeat');
  assert.deepEqual([result.sends, result.callerTime, result.outcome], [1, 300, 'Confirmed']);
});

test('a late acknowledgment does not revise an already exhausted caller outcome', () => {
  const result = simulate({ ...scenarios.overlap, attempts: 1 }, 'atomic');
  assert.equal(result.callerTime, 300);
  assert.equal(result.outcome, 'Unknown');
  assert.ok(result.events.some(e => e.kind === 'late' && e.time === 540));
});

test('all supported settings respect write, retry, and timestamp invariants', () => {
  for (const scenario of Object.values(scenarios)) {
    for (const policy of Object.keys(policies)) {
      for (let timeout = 50; timeout <= 1500; timeout++) {
        for (let attempts = 1; attempts <= 3; attempts++) {
          const result = simulate({ ...scenario, timeout, attempts }, policy);
          assert.ok(result.sends >= 1 && result.sends <= attempts);
          assert.ok(result.effects >= 1 && result.effects <= result.sends);
          assert.equal(result.duplicates, result.effects - 1);
          assert.ok(result.events.every((e, i) => !i || e.time >= result.events[i - 1].time));
          if (policy === 'atomic') assert.equal(result.effects, 1);
          if (result.outcome === 'Unknown') assert.equal(result.callerTime, timeout * attempts);
        }
      }
    }
  }
});
