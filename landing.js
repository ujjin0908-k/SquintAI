// Landing page: a live still life you relight with the pointer, the same still life broken down as you scroll,
// the demo video, and the feedback form.
import { render, lampFrom } from './stilllife.js';
import { boxBlur, valueLevels, snap } from './squint.js';

const $ = id => document.getElementById(id);
const hero = $('hero'), study = $('study');
const COLOURS = [[255, 243, 176], [255, 138, 76], [91, 42, 134], [79, 139, 255], [20, 18, 26]];   // the five parts, as in Light Lab
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let pointer = [0.2, 0.28], scene = null, cache = {}, mode = 'squint', touched = false;

// Pictures for each breakdown step, made from the last render.
function picture(r, m) {
  if (m === 'photo') return r.rgba;
  if (cache[m]) return cache[m];
  const n = r.w * r.h, out = new Uint8ClampedArray(n * 4), rad = Math.max(2, Math.round(r.w / 70));
  if (m === 'squint') {
    const ch = [0, 1, 2].map(c => boxBlur(Float32Array.from({ length: n }, (_, i) => r.rgba[i * 4 + c]), r.w, r.h, rad));
    for (let i = 0; i < n; i++) out.set([ch[0][i], ch[1][i], ch[2][i], 255], i * 4);
  } else if (m === 'parts') {
    for (let i = 0; i < n; i++) {
      const g = r.gray[i], k = r.parts[i];
      out.set(k ? [...COLOURS[k - 1].map(c => g * 0.35 + c * 0.65), 255] : [g, g, g, 255], i * 4);
    }
  } else {
    const soft = cache.soft ??= boxBlur(r.gray, r.w, r.h, rad), lv = valueLevels(soft, m === 'v2' ? 2 : 3);
    const tones = m === 'v2' ? [58, 222] : [52, 138, 226];   // shown as clearly separate pencil tones, so the lesson reads at a glance
    for (let i = 0; i < n; i++) { const v = tones[lv.indexOf(snap(soft[i], lv))]; out.set([v, v, v, 255], i * 4); }
  }
  return (cache[m] = out);
}

function paint(canvas, r, m) {
  if (canvas.width !== r.w) { canvas.width = r.w; canvas.height = r.h; }
  canvas.getContext('2d').putImageData(new ImageData(picture(r, m), r.w, r.h), 0, 0);
}

// Render small while the lamp moves, sharp once it rests (a sharp frame takes ~0.1 s).
let frame = 0, sharpTimer = 0;
function relight(sharp) {
  scene = sharp ? render(640, 400, lampFrom(...pointer)) : render(320, 200, lampFrom(...pointer));
  cache = {};
  paint(hero, scene, 'photo'); paint(study, scene, mode);
}
function moveLamp(mx, my) {
  pointer = [Math.min(1, Math.max(0, mx)), Math.min(1, Math.max(0, my))];
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; relight(false); });
  clearTimeout(sharpTimer); sharpTimer = setTimeout(() => relight(true), 180);
}

// The pointer anywhere on the page is the lamp; on touch, drag either picture.
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  touched = true; moveLamp(e.clientX / innerWidth, e.clientY / innerHeight);
});
for (const c of [hero, study]) c.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch') return;
  const r = c.getBoundingClientRect(); touched = true; moveLamp((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
});

// Until someone moves it, the lamp drifts slowly round the table (only while a picture is on screen).
let visible = new Set();
const seen = new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target))));
seen.observe(hero); seen.observe(study);
if (!still) setInterval(() => {
  if (touched || !visible.size || document.hidden) return;
  const t = performance.now() / 1000;
  pointer = [0.5 + 0.4 * Math.cos(t / 2.6), 0.32 + 0.14 * Math.sin(t / 1.9)];
  relight(false);
}, 140);

// Scrolling through the steps changes how the pinned still life is shown.
const steps = [...$('steps').children];
const stepWatch = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  steps.forEach(s => s.classList.toggle('on', s === e.target));
  mode = e.target.dataset.mode; $('study-cap').textContent = e.target.dataset.cap;
  if (scene) paint(study, scene, mode);
}), { rootMargin: '-45% 0px -45% 0px' });
steps.forEach(s => stepWatch.observe(s));

// The tape ticker loops seamlessly when its text is doubled.
$('ticker').textContent = $('ticker').textContent.repeat(4);

relight(true);
steps[0].classList.add('on');

// Show the demo video only if it's there.
const video = $('video'), reveal = () => { $('demo').hidden = false; };
if (video.readyState >= 1) reveal(); else video.addEventListener('loadedmetadata', reveal);   // it may load before this script runs

// Feedback goes to the Squint server; on a local copy there is none.
$('fb').addEventListener('submit', async e => {
  e.preventDefault();
  const status = $('fb-status'), body = { text: $('fb-text').value, page: $('fb-page').value, rating: +$('fb-rating').value };
  status.textContent = 'Sending…';
  try {
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.status === 404 || res.status === 501) { status.textContent = 'Feedback only works on the online version of Squint.'; return; }
    const data = await res.json().catch(() => ({}));
    if (data.ok) { status.textContent = 'Thank you! Your feedback was sent.'; $('fb').reset(); }
    else status.textContent = data.error || 'Could not send. Try again.';
  } catch { status.textContent = 'Could not send. Check your internet connection.'; }
});
