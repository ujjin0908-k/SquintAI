// Squint Phase 1: the light test page. Depth model → surface directions → light direction, plus a scorecard.
import { toChannels, luma, boxBlur } from './squint.js';
import { normals, fitLight, DIRECTIONS, angleGap, CORRECT_WITHIN, verdict } from './light.js';

const TF = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODEL = 'onnx-community/depth-anything-v2-small';   // small model; downloaded once, then cached by the browser
const KEY = 'squint-light-test';
const $ = id => document.getElementById(id);
const cv = $('view'), ctx = cv.getContext('2d');
let pipe = null, current = null, show = 'photo';

const say = t => { $('status').textContent = t; };
const nameOf = a => DIRECTIONS.filter(Boolean).reduce((best, d) => (angleGap(d[1], a) < angleGap(best[1], a) ? d : best))[0];
const EXPLAIN = {
  photo: 'The orange dot shows where Squint thinks the light comes from.',
  normals: 'Which way each surface faces: red = right, green = down, blue = toward you. Flat purple-blue = facing you.',
  shade: 'How the picture would look if Squint\'s guess were right. Compare it with the photo.',
};

async function getPipe() {
  if (pipe) return pipe;
  say('Loading the depth model (first time only, about 25–100 MB)…');
  const { pipeline } = await import(TF);
  const progress_callback = p => { if (p.status === 'progress' && p.total) say(`Downloading the depth model: ${Math.round(p.loaded / 1e6)} of ${Math.round(p.total / 1e6)} MB`); };
  // Some browsers offer WebGPU but have no usable graphics chip, so ask for one before choosing it.
  const gpu = await navigator.gpu?.requestAdapter().catch(() => null);
  pipe = await pipeline('depth-estimation', MODEL, { device: gpu ? 'webgpu' : 'wasm', progress_callback });
  return pipe;
}

async function analyse(blob, name) {
  try {
    const depthPipe = await getPipe();
    say('Reading the 3D shape…');
    const url = URL.createObjectURL(blob);
    const out = await depthPipe(url);
    URL.revokeObjectURL(url);
    const t = out.predicted_depth, [h, w] = t.dims.slice(-2);
    // The model's depth has a fine ripple that swamps the real shape; blur it like squinting.
    const depth = boxBlur(Float32Array.from(t.data), w, h, Math.max(2, Math.round(w / 80)));
    cv.width = w; cv.height = h;
    ctx.drawImage(await createImageBitmap(blob), 0, 0, w, h);
    const photo = ctx.getImageData(0, 0, w, h);
    const gray = boxBlur(luma(toChannels(photo.data)), w, h, Math.max(1, Math.round(w / 200)));   // a little squint calms skin and paper texture
    let lo = Infinity, hi = -Infinity;
    for (const d of depth) { if (d < lo) lo = d; if (d > hi) hi = d; }
    // shortcut: the model only knows relative depth, so we assume the scene's relief is about half the picture's width.
    // The left/right/up/down answer barely depends on this guess (see light.test.js); the light's height does.
    const nrm = normals(depth, w, h, 0.5 * w / Math.max(1e-6, hi - lo));
    const fit = fitLight(gray, nrm, w, h);
    if (!fit) { say('Could not find the light in this picture. Try one with a clear light and shadow side.'); return; }
    current = { name, w, h, photo, nrm, fit };
    $('out').hidden = false; cv.hidden = false; $('empty').hidden = true;
    $('result').innerHTML = '';
    const b = document.createElement('b'); b.textContent = `Light from the ${nameOf(fit.angle)} (${Math.round(fit.angle)}°)`;
    // Fit = how much of the shading the simple light rule explains (0–1). The scorecard keeps it, so the
    // 20 test photos can show what a trustworthy fit looks like before we turn it into a confidence label.
    $('result').append(b, `${name} · fit ${fit.fit.toFixed(2)} · ${fit.side > 0.5 ? 'side light' : 'mostly front light, so the direction is less certain'}`);
    say('');
    draw();
  } catch (e) {
    console.error(e);
    say('Something went wrong reading this photo: ' + e.message);
  }
}

function draw() {
  if (!current) return;
  const { w, h, photo, nrm, fit } = current;
  if (show === 'photo') ctx.putImageData(photo, 0, 0);
  else {
    const img = ctx.createImageData(w, h), d = img.data, [lx, ly, lz] = fit.dir;
    for (let i = 0; i < w * h; i++) {
      const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      if (show === 'normals') { d[i * 4] = (nx + 1) * 127.5; d[i * 4 + 1] = (ny + 1) * 127.5; d[i * 4 + 2] = (nz + 1) * 127.5; }
      else { const v = nz ? 30 + 215 * Math.max(0, nx * lx + ny * ly + nz * lz) : 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  // Arrow from the middle toward the light, and the "sun" at the edge.
  const a = fit.angle * Math.PI / 180, cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.42, s = Math.max(3, w / 160);
  const sx = cx + Math.cos(a) * r, sy = cy - Math.sin(a) * r;
  ctx.lineWidth = s; ctx.strokeStyle = '#fff'; ctx.setLineDash([s * 3, s * 2]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(sx, sy, s * 5, 0, 7); ctx.fillStyle = '#ff8a4c'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke();
  for (const b of $('shows').children) b.setAttribute('aria-pressed', b.dataset.s === show);
  $('explain').textContent = EXPLAIN[show];
}

// Scorecard: kept in this browser only. Copy it into the vault to keep it.
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: list lives until reload */ } }
let results = load();

function score(truthName, truthAngle) {
  if (!current) return;
  const gap = angleGap(current.fit.angle, truthAngle);
  results = results.filter(r => r.name !== current.name);   // re-scoring a photo replaces its row
  results.push({ name: current.name, truth: truthName, guess: Math.round(current.fit.angle), gap: Math.round(gap), fit: +current.fit.fit.toFixed(2), correct: gap <= CORRECT_WITHIN });
  save(results); table();
}

function table() {
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  $('rows').innerHTML = results.map((r, i) => `<tr><td>${esc(r.name)}</td><td>${esc(r.truth)}</td><td>${r.guess}° (${nameOf(r.guess)})</td><td>${r.gap}°</td><td>${r.fit}</td><td class="${r.correct ? 'ok' : 'no'}">${r.correct ? 'right' : 'wrong'}</td><td><button data-del="${i}" aria-label="Delete ${esc(r.name)}">×</button></td></tr>`).join('')
    || '<tr><td colspan="7">No photos scored yet.</td></tr>';
  $('tally').textContent = verdict(results).text;
}

$('pad').innerHTML = DIRECTIONS.map(d => (d ? `<button data-a="${d[1]}">${d[0]}</button>` : '<span>subject</span>')).join('');
$('pad').addEventListener('click', e => { const b = e.target.closest('button'); if (b) score(b.textContent, +b.dataset.a); });
$('rows').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) { results.splice(+b.dataset.del, 1); save(results); table(); } });
$('shows').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { show = b.dataset.s; draw(); } });
$('copy').addEventListener('click', async () => {
  const md = ['| Photo | Lamp | Guess | Off by | Fit | Result |', '|---|---|---|---|---|---|',
    ...results.map(r => `| ${r.name} | ${r.truth} | ${r.guess}° | ${r.gap}° | ${r.fit} | ${r.correct ? 'right' : 'wrong'} |`), '', verdict(results).text].join('\n');
  try { await navigator.clipboard.writeText(md); say('Scorecard copied. Paste it into the Squint AI note.'); }
  catch { say('Copy was blocked by the browser.'); }
});
let armed = false;
$('clear').addEventListener('click', e => {
  if (!armed) { armed = true; e.target.textContent = 'Click again to clear all'; setTimeout(() => { armed = false; e.target.textContent = 'Clear scorecard'; }, 3000); return; }
  results = []; save(results); table(); armed = false; e.target.textContent = 'Clear scorecard';
});

const file = f => { if (f && f.type.startsWith('image/')) analyse(f, f.name); else say('That file is not an image.'); };
$('file').addEventListener('change', e => file(e.target.files[0]));
const stage = $('stage');
stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('over'); });
stage.addEventListener('dragleave', () => stage.classList.remove('over'));
stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('over'); file(e.dataTransfer.files[0]); });
window.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) file(f); });

// Sample: a ball lit from the upper left (the same one as on the basics page), so the right answer is "upper left".
$('sample').addEventListener('click', () => {
  const W = 640, H = 480, R = 140, cx = 300, cy = 220, data = new Uint8ClampedArray(W * H * 4), L = [-0.55, -0.6, 0.58];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - cx) / R, dy = (y - cy) / R, r2 = dx * dx + dy * dy, i = (y * W + x) * 4;
    const v = r2 < 1 ? 35 + 210 * Math.max(0, dx * L[0] + dy * L[1] + Math.sqrt(1 - r2) * L[2]) : y > 340 ? 150 : 90;
    data.set([v * 1.05, v * 0.85, v * 0.7, 255], i);
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);
  c.toBlob(b => analyse(b, 'sample ball (upper left)'));
});

table();
