// Squint: the body as a mannequin of simple forms (the "plane sketch"), from MediaPipe's 33 pose points.
// Points are [x, y] in picture pixels, y down. `light` is the picture-plane direction toward the light, [x, y].

// MediaPipe pose numbers. "l"/"r" are the person's own left and right.
export const BP = { nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };

// Limbs as [from, to, width at start, width at end]; widths are shares of the shoulder width (rough adult proportions).
export const LIMBS = [
  [11, 13, 0.26, 0.2], [13, 15, 0.2, 0.14], [12, 14, 0.26, 0.2], [14, 16, 0.2, 0.14],     // arms
  [23, 25, 0.36, 0.26], [25, 27, 0.26, 0.17], [24, 26, 0.36, 0.26], [26, 28, 0.26, 0.17], // legs
];

const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

// A limb is a tapered cylinder. Split it down its length: the half whose side faces the light is lit, the other
// half is in shadow. `strength` (0–1) says how clear the split is: 0 when the light runs along the limb.
export function limb(a, b, wa, wb, light) {
  const d = unit([b[0] - a[0], b[1] - a[1]]), n = [-d[1], d[0]], dot = n[0] * light[0] + n[1] * light[1], s = dot >= 0 ? 1 : -1;
  const off = (p, w, k) => [p[0] + n[0] * w / 2 * k, p[1] + n[1] * w / 2 * k];
  return { lit: [off(a, wa, s), off(b, wb, s), b, a], shade: [a, b, off(b, wb, -s), off(a, wa, -s)], strength: Math.abs(dot) };
}

// A box seen from the front (ribcage or pelvis), corners in order left-top, right-top, right-bottom, left-bottom as seen
// in the picture. Split down the middle: the half on the light's side is lit.
export function block(lt, rt, rb, lb, light) {
  const mt = mid(lt, rt), mb = mid(lb, rb), across = unit([rt[0] - lt[0], rt[1] - lt[1]]);
  const dot = across[0] * light[0] + across[1] * light[1], right = [mt, rt, rb, mb], left = [lt, mt, mb, lb];
  return { lit: dot >= 0 ? right : left, shade: dot >= 0 ? left : right, strength: Math.abs(dot) };
}

// Ribcage and pelvis boxes from shoulders and hips. Returns [ribcage, pelvis] corner lists, or null without hips.
export function torso(p) {
  const ls = p[BP.lSh], rs = p[BP.rSh], lh = p[BP.lHip], rh = p[BP.rHip];
  if (!ls || !rs || !lh || !rh) return null;
  const [sl, sr] = ls[0] < rs[0] ? [ls, rs] : [rs, ls], [hl, hr] = lh[0] < rh[0] ? [lh, rh] : [rh, lh];   // as seen
  const ribL = mid(sl, hl, 0.58), ribR = mid(sr, hr, 0.58), waistL = mid(sl, hl, 0.72), waistR = mid(sr, hr, 0.72);
  const shrink = (a, b, k) => [mid(a, b, (1 - k) / 2), mid(b, a, (1 - k) / 2)];
  const [rl, rr] = shrink(ribL, ribR, 0.86);                                  // the ribcage narrows toward its base
  const hipDown = [(hl[1] - sl[1]) * 0.12, (hr[1] - sr[1]) * 0.12];
  const [wl, wr] = shrink(waistL, waistR, 1.05);
  return [[sl, sr, rr, rl], [wl, wr, [hr[0], hr[1] + hipDown[1]], [hl[0], hl[1] + hipDown[0]]]];
}

// The gesture line: head → between the shoulders → between the hips → knee → foot of the standing leg
// (the lower foot in the picture carries the weight).
export function gesture(p) {
  const need = [BP.nose, BP.lSh, BP.rSh, BP.lHip, BP.rHip];
  if (need.some(k => !p[k])) return null;
  const line = [p[BP.nose], mid(p[BP.lSh], p[BP.rSh]), mid(p[BP.lHip], p[BP.rHip])];
  const legs = [[BP.lKn, BP.lAn], [BP.rKn, BP.rAn]].filter(([k, a]) => p[k] && p[a]);
  if (legs.length) {
    const [k, a] = legs.reduce((x, y) => (p[y[1]][1] > p[x[1]][1] ? y : x));
    line.push(p[k], p[a]);
  }
  return line;
}
