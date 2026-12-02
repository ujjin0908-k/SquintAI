// The homepage still life: a plaster ball, cube and cylinder on a table, lit by one lamp you can move.
// A tiny ray tracer. Because it knows the true shapes, it can also name every part of the light exactly.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / Math.hypot(...a));

// Scene (y up, z toward the viewer). Objects: 1 sphere, 2 cylinder, 3 cube; 4 table; 5 wall.
const SPHERE = { c: [-1.15, 0.72, 0.25], r: 0.72 };
const CYL = { x: 1.3, z: -0.35, r: 0.48, h: 1.7 };
const CUBE = { c: [0.15, 0.45, -0.95], h: 0.45, a: 0.6 };
const WALL_Z = -2.6;
const EYE = [0, 1.9, 6.2], FWD = unit(sub([0, 0.55, -0.4], EYE)), RIGHT = unit(cross(FWD, [0, 1, 0])), UP = cross(RIGHT, FWD);

function hitSphere(o, d) {
  const oc = sub(o, SPHERE.c), b = dot(oc, d), disc = b * b - (dot(oc, oc) - SPHERE.r ** 2);
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 1e-4 ? { t, n: mul(sub(add(o, mul(d, t)), SPHERE.c), 1 / SPHERE.r), obj: 1 } : null;
}

function hitCyl(o, d) {
  const ox = o[0] - CYL.x, oz = o[2] - CYL.z, a = d[0] * d[0] + d[2] * d[2];
  let best = null;
  if (a > 1e-9) {
    const b = ox * d[0] + oz * d[2], disc = b * b - a * (ox * ox + oz * oz - CYL.r ** 2);
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / a, y = o[1] + t * d[1];
      if (t > 1e-4 && y >= 0 && y <= CYL.h) best = { t, n: [(ox + t * d[0]) / CYL.r, 0, (oz + t * d[2]) / CYL.r], obj: 2 };
    }
  }
  if (Math.abs(d[1]) > 1e-9) {                                   // the flat top
    const t = (CYL.h - o[1]) / d[1], x = ox + t * d[0], z = oz + t * d[2];
    if (t > 1e-4 && (!best || t < best.t) && x * x + z * z <= CYL.r ** 2) best = { t, n: [0, 1, 0], obj: 2 };
  }
  return best;
}

function hitCube(o, d) {                                         // a cube turned about the vertical axis
  const ca = Math.cos(CUBE.a), sa = Math.sin(CUBE.a);
  const toLocal = v => [v[0] * ca - v[2] * sa, v[1], v[0] * sa + v[2] * ca];
  const lo = toLocal(sub(o, CUBE.c)), ld = toLocal(d);
  let tmin = -Infinity, tmax = Infinity, axis = 0, sign = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > CUBE.h) return null; continue; }
    let t1 = (-CUBE.h - lo[i]) / ld[i], t2 = (CUBE.h - lo[i]) / ld[i], s = -1;
    if (t1 > t2) { [t1, t2] = [t2, t1]; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
    tmax = Math.min(tmax, t2);
  }
  if (tmin > tmax || tmin < 1e-4) return null;
  const nl = [0, 0, 0]; nl[axis] = sign;
  return { t: tmin, n: [nl[0] * ca + nl[2] * sa, nl[1], -nl[0] * sa + nl[2] * ca], obj: 3 };
}

const nearer = (a, b) => (!a || (b && b.t < a.t) ? b : a);
const objects = (o, d) => nearer(nearer(hitSphere(o, d), hitCyl(o, d)), hitCube(o, d));

function trace(o, d) {
  let hit = objects(o, d);
  if (d[1] < 0) { const t = -o[1] / d[1]; if (!hit || t < hit.t) hit = { t, n: [0, 1, 0], obj: 4 }; }
  if (d[2] < 0) { const t = (WALL_Z - o[2]) / d[2]; if (!hit || t < hit.t) hit = { t, n: [0, 0, 1], obj: 5 }; }
  return hit;
}

// The lamp from a pointer position (0–1 across, 0–1 down the picture): left/right and high/low, in front of the table.
export const lampFrom = (mx, my) => [-4.4 + 8.8 * mx, 1.0 + 3.8 * (1 - my), 1.3];

const ALBEDO = { 1: [0.9, 0.87, 0.82], 2: [0.9, 0.87, 0.82], 3: [0.9, 0.87, 0.82], 4: [0.5, 0.4, 0.31], 5: [0.27, 0.28, 0.32] };
const LAMP = [1, 0.88, 0.72], SKY = [0.6, 0.66, 0.82], BOUNCE = [0.86, 0.6, 0.42];

// Renders the scene. Returns RGBA pixels, each pixel's value (0–255), and its part of the light:
// 0 none, 1 highlight, 2 light, 3 core shadow, 4 reflected light, 5 cast shadow.
export function render(w, h, lamp) {
  const rgba = new Uint8ClampedArray(w * h * 4), gray = new Float32Array(w * h), parts = new Uint8Array(w * h);
  const tanF = Math.tan(15 * Math.PI / 180), aspect = w / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = (2 * (x + 0.5) / w - 1) * aspect * tanF, v = (1 - 2 * (y + 0.5) / h) * tanF;
    const d = unit(add(FWD, add(mul(RIGHT, u), mul(UP, v)))), hit = trace(EYE, d);
    let col = [0.3, 0.3, 0.33], part = 0;
    if (hit) {
      const p = add(EYE, mul(d, hit.t)), n = hit.n, toL = sub(lamp, p), dist = Math.hypot(...toL), l = mul(toL, 1 / dist), nl = dot(n, l);
      const blocked = nl > 0 && (() => { const s = objects(add(p, mul(n, 1e-3)), l); return s && s.t < dist; })();
      const fall = Math.min(1.5, (3.6 / dist) ** 2);                          // light weakens with distance: the far wall falls dark
      const diffuse = blocked ? 0 : Math.max(0, nl) * fall, isObj = hit.obj <= 3;
      const bounce = isObj ? 0.38 * Math.max(0, -n[1]) + 0.12 : 0;           // light bouncing up from the table
      const sky = 0.1 + 0.05 * Math.max(0, n[1]);
      const spec = isObj && !blocked && nl > 0 ? Math.max(0, dot(n, unit(sub(l, d)))) ** 48 * (hit.obj === 1 ? 0.5 : 0.18) : 0;
      const a = ALBEDO[hit.obj];
      col = [0, 1, 2].map(c => a[c] * (LAMP[c] * diffuse * 1.15 + SKY[c] * sky + BOUNCE[c] * bounce) + spec * LAMP[c]);
      if (isObj) part = spec > 0.2 ? 1 : nl > 0.05 ? (blocked ? 5 : 2) : nl > -0.35 ? 3 : 4;
      else part = blocked ? 5 : 0;
    }
    const s = col.map(c => 255 * Math.min(1, Math.max(0, c)) ** (1 / 2.2));
    rgba[i * 4] = s[0]; rgba[i * 4 + 1] = s[1]; rgba[i * 4 + 2] = s[2]; rgba[i * 4 + 3] = 255;
    gray[i] = 0.299 * s[0] + 0.587 * s[1] + 0.114 * s[2];
    parts[i] = part;
  }
  return { w, h, rgba, gray, parts };
}
