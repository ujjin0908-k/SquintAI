// Squint Phase 1: guess where the light comes from, using the picture's 3D shape.
// Coordinates: x to the right, y DOWN (like the picture), z out of the screen toward you.

// Surface directions ("normals") from a height map where bigger = closer to you.
// Each normal is a little arrow sticking straight out of the surface.
// Returns 3 numbers per pixel; [0,0,0] marks pixels we can't trust (depth jumps at object edges).
export function normals(height, w, h, scale = 1) {
  const n = new Float32Array(w * h * 3);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (height[i + 1] - height[i - 1]) / 2 * scale, gy = (height[i + w] - height[i - w]) / 2 * scale;
    const len = Math.hypot(gx, gy, 1);
    if (len > 5) continue;   // steeper than ~80°: usually an edge between objects, not a real surface
    n[i * 3] = -gx / len; n[i * 3 + 1] = -gy / len; n[i * 3 + 2] = 1 / len;
  }
  return n;
}

// Solve a small square system A·x = b (Gaussian elimination). A is a list of rows.
function solve(A, b) {
  const k = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < k; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map((r, i) => r[k] / r[i]);
}

// Find the light: assume brightness ≈ (how much the surface faces the light) + a constant (fill light).
// That's a straight-line fit, so least squares finds the light arrow v and the fill b in one go.
// Pixels facing away from the light are in shadow and don't follow the rule, so we refit without them.
export function fitLight(gray, nrm, w, h) {
  let use = new Uint8Array(w * h);
  // Only surfaces that tilt (more than ~15°) say anything about direction; flat walls and tables just add noise.
  for (let i = 0; i < w * h; i++) use[i] = nrm[i * 3 + 2] > 0 && nrm[i * 3 + 2] < 0.97 && gray[i] > 8 && gray[i] < 250 ? 1 : 0;
  let v = null, b = 0, r2 = 0, count = 0;
  for (let round = 0; round < 4; round++) {
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], y = [0, 0, 0, 0];
    let sum = 0, sum2 = 0; count = 0;
    for (let i = 0; i < w * h; i++) {
      if (!use[i]) continue;
      const f = [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], 1], g = gray[i];
      for (let r = 0; r < 4; r++) { y[r] += f[r] * g; for (let c = 0; c < 4; c++) A[r][c] += f[r] * f[c]; }
      sum += g; sum2 += g * g; count++;
    }
    if (count < 50) return null;
    for (let r = 0; r < 4; r++) A[r][r] += 1e-3 * count;   // tiny nudge so flat backgrounds can't break the maths
    const s = solve(A, y);
    if (!s) return null;
    v = s.slice(0, 3); b = s[3];
    let err = 0;
    for (let i = 0; i < w * h; i++) if (use[i]) err += (nrm[i * 3] * v[0] + nrm[i * 3 + 1] * v[1] + nrm[i * 3 + 2] * v[2] + b - gray[i]) ** 2;
    r2 = 1 - err / Math.max(1e-9, sum2 - sum * sum / count);
    if (round < 3) for (let i = 0; i < w * h; i++)
      if (use[i] && nrm[i * 3] * v[0] + nrm[i * 3 + 1] * v[1] + nrm[i * 3 + 2] * v[2] <= 0) use[i] = 0;
  }
  const len = Math.hypot(...v) || 1, dir = v.map(c => c / len);
  return {
    dir,                                                          // unit arrow pointing toward the light
    angle: (Math.atan2(-dir[1], dir[0]) * 180 / Math.PI + 360) % 360,  // in the picture: 0 = right, 90 = top, 180 = left
    side: Math.hypot(dir[0], dir[1]),                             // 0 = light straight from the front, 1 = fully from the side
    fit: r2,                                                      // 0–1: how well the simple light rule explains the picture
    pixels: count,
  };
}

// Where the lamp really was, as you'd say it. Angles as in fitLight.
export const DIRECTIONS = [
  ['upper left', 135], ['top', 90], ['upper right', 45],
  ['left', 180], null, ['right', 0],
  ['lower left', 225], ['bottom', 270], ['lower right', 315],
];

export const angleGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
export const CORRECT_WITHIN = 45;   // degrees: the guess must point to the same or a neighbouring half-way direction

// Go / no-go for Phase 1: at least 16 of 20 (80%) correct.
export function verdict(results) {
  const right = results.filter(r => r.correct).length, n = results.length;
  if (n < 20) return { right, n, text: `${right} of ${n} correct so far. Need 16 of 20.` };
  return right >= 0.8 * n
    ? { right, n, go: true, text: `${right} of ${n} correct: GO. Build Light Lab on the automatic light guess.` }
    : { right, n, go: false, text: `${right} of ${n} correct: NO-GO. Use the drag-the-light fallback.` };
}
