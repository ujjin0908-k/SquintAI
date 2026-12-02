import test from 'node:test';
import assert from 'node:assert/strict';
import { render, lampFrom } from './stilllife.js';

const W = 160, H = 100;
const at = (r, fx, fy) => Math.floor(fy * r.h) * r.w + Math.floor(fx * r.w);

test('the side of the ball facing the lamp is lighter', () => {
  const left = render(W, H, lampFrom(0, 0.2)), right = render(W, H, lampFrom(1, 0.2));
  // sample the ball's left and right edges (the ball sits left of centre)
  const L = at(left, 0.16, 0.55), R = at(left, 0.33, 0.55);
  assert.ok(left.gray[L] > left.gray[R] + 30, `${left.gray[L]} vs ${left.gray[R]}`);
  assert.ok(right.gray[R] > right.gray[L] + 30, `${right.gray[R]} vs ${right.gray[L]}`);
});

test('all five parts of the light appear, and moving the lamp moves the cast shadows', () => {
  const a = render(W, H, lampFrom(0.15, 0.3)), b = render(W, H, lampFrom(0.85, 0.3));
  for (const k of [1, 2, 3, 4, 5]) assert.ok(a.parts.includes(k), `part ${k} missing`);
  let moved = 0;
  for (let i = 0; i < a.parts.length; i++) if ((a.parts[i] === 5) !== (b.parts[i] === 5)) moved++;
  assert.ok(moved > W * H * 0.03, `only ${moved} pixels changed`);
});
