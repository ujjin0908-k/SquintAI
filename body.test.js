import test from 'node:test';
import assert from 'node:assert/strict';
import { BP, limb, block, torso, gesture } from './body.js';

test('a limb is lit on the side facing the light', () => {
  const top = limb([0, 0], [100, 0], 20, 10, [0, -1]);             // light from above (y is down)
  assert.ok(top.lit.every(([, y]) => y <= 0) && top.lit.some(([, y]) => y < 0));
  assert.ok(top.shade.some(([, y]) => y > 0));
  assert.equal(top.strength, 1);
  assert.ok(limb([0, 0], [100, 0], 20, 10, [1, 0]).strength < 1e-9);   // light along the arm: no clear split
});

test('a block is lit on the light side', () => {
  const b = block([0, 0], [10, 0], [10, 10], [0, 10], [1, 0]);       // light from the right
  assert.ok(b.lit.some(([x]) => x === 10) && !b.lit.some(([x]) => x === 0));
});

test('torso boxes come from shoulders and hips', () => {
  const p = []; p[BP.lSh] = [60, 0]; p[BP.rSh] = [0, 0]; p[BP.lHip] = [50, 100]; p[BP.rHip] = [10, 100];
  const [rib, pelvis] = torso(p);
  assert.deepEqual(rib[0], [0, 0]);                                  // ordered as seen: left-top first
  assert.ok(rib[2][1] > 40 && rib[2][1] < 70);                       // ribcage ends a little past halfway down
  assert.ok(pelvis[2][1] > 100);                                     // pelvis reaches just below the hip points
  assert.equal(torso([]), null);
});

test('the gesture line runs down the standing leg', () => {
  const p = []; p[BP.nose] = [50, 0]; p[BP.lSh] = [70, 30]; p[BP.rSh] = [30, 30]; p[BP.lHip] = [65, 100]; p[BP.rHip] = [35, 100];
  p[BP.lKn] = [70, 150]; p[BP.lAn] = [72, 200];                     // planted foot (lower)
  p[BP.rKn] = [25, 140]; p[BP.rAn] = [20, 170];                     // lifted foot
  const g = gesture(p);
  assert.deepEqual(g.at(-1), [72, 200]);
  assert.equal(g.length, 5);
});
