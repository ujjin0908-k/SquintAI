# Squint AI

*Learn to see light.* Upload a reference; Squint breaks down its values and colour so you can paint a study from it.

This is **Phase 0**: plain image maths in the browser. No AI, no server, nothing uploaded.

## Run it

It's a static page, but browsers only load its JavaScript modules from a web address, not by double-clicking the file:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 and choose an image, drop one in, paste one, or press **Try a sample**.

## Test it

```bash
node --test
```

## What's in it

| View | What it shows | How |
|---|---|---|
| Squint slider | Blurs the picture so small details disappear | Box blur 3 times ≈ soft blur (`boxBlur`) |
| Values 2 / 3 / 5 / Full | Light and dark only, in a few steps | Value of each pixel, then k-means finds the best k values for *this* picture (`valueLevels`) |
| Blocky planes | Flat blocks, each one value | Superpixels: patches of similar colour (`superpixels`), each filled with one value |
| Colour + palette | Main colours with their share, warm vs cool | k-means on colours (`palette`), hue rule for warm/cool (`temperature`) |
| Warm / cool | Where the picture leans warmer or cooler than overall | Red minus blue, compared with the picture's median (`warmth`) |
| Flat colour blocks | Numbered patches to paint over | Superpixels snapped to the palette, numbers placed per area (`regions`) |
| Saturation | Strong colour vs nearly grey | Brightest channel minus darkest channel |
| Export | Hex codes and a PNG swatch sheet; download any view | Canvas → PNG |

Files: `squint.js` = all the maths (no page code, so it can be tested), `app.js` = buttons and drawing, `index.html` = layout.

The plan lives in the Obsidian vault (`Projects/Paused projects/Squint AI`). Next is Phase 1: the light-direction test.
