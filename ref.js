// One reference for all of Squint: the last picture you open yourself (on any tool page) is remembered in this
// browser and opens on the other pages too. Stored as a resized JPEG in localStorage.
const KEY = 'squint-reference', MAX = 1600;

// Remember a picture the user chose. Only real files (they have a name), so a recalled picture isn't re-saved.
export async function remember(file) {
  if (!file?.name) return;
  try {
    const bmp = await createImageBitmap(file), s = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    localStorage.setItem(KEY, JSON.stringify({ name: file.name, url: c.toDataURL('image/jpeg', 0.9) }));
  } catch { /* storage full or blocked: each page just starts empty */ }
}

// The remembered picture as { blob, name }, or null.
export async function recall() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    return r ? { blob: await (await fetch(r.url)).blob(), name: r.name } : null;
  } catch { return null; }
}
