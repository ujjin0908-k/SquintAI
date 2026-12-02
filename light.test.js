import test from 'node:test';
import assert from 'node:assert/strict';
import { normals, fitLight, angleGap, verdict } from './light.js';

// A ball on a flat background, lit from a known direction, with a little fill light.
function scene(L, { w = 120, h = 100, R = 40, noise = 0 } = {}) {
  const len = Math.hypot(...L), l = L.map(c => c / len), height = new Float32Array(w * h), gray = new Float32Array(w * h);
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - w / 2, dy = y - h / 2, r2 = dx * dx + dy * dy, i = y * w + x;
    let n = [0, 0, 1];
    if (r2 < R * R) { const z = Math.sqrt(R * R - r2); height[i] = z; n = [dx / R, dy / R, z / R]; }
    gray[i] = 25 + 200 * Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]) + noise * rand();
  }
  return { w, h, height, gray };
}

const guess = (s, scale = 1, warp = d => d) => fitLight(s.gray, normals(s.height.map(warp), s.w, s.h, scale), s.w, s.h);

test('finds light from the upper left', () => {
  const r = guess(scene([-1, -1, 1]));                     // y is down, so -y = up
  assert.ok(angleGap(r.angle, 135) < 5, r.angle);
  assert.ok(r.fit > 0.9);
});

test('finds light from the right and from below', () => {
  assert.ok(angleGap(guess(scene([1, 0, 0.5])).angle, 0) < 5);
  assert.ok(angleGap(guess(scene([0, 1, 0.8])).angle, 270) < 5);
});

test('still right when the depth is squashed and shifted (depth models only know relative depth)', () => {
  const r = guess(scene([-1, -0.3, 0.7]), 1, d => d * 0.3 + 5);
  assert.ok(angleGap(r.angle, 163) < 10, r.angle);
});

test('still right with noisy brightness (skin texture, paper grain)', () => {
  assert.ok(angleGap(guess(scene([1, -1, 1], { noise: 40 })).angle, 45) < 10);
});

test('angle gap wraps round the circle', () => {
  assert.equal(angleGap(350, 10), 20);
  assert.equal(angleGap(90, 270), 180);
});

test('verdict needs 16 of 20', () => {
  const runs = k => Array.from({ length: 20 }, (_, i) => ({ correct: i < k }));
  assert.equal(verdict(runs(16)).go, true);
  assert.equal(verdict(runs(15)).go, false);
  assert.equal(verdict(runs(5).slice(0, 5)).go, undefined);
});
