# Timer

A minimal interval timer you can install on your phone. Set a few timers and they run one after another, looping forever. The defaults are 0:45 and 2:00.

**Live:** https://pjolayres.github.io/timer/

## How it works

- Tap the big number (or the round button) to start or pause.
- At 0:00 the screen turns red-orange and chimes (and vibrates on Android) until you tap **Stop**.
- Stopping moves to the next timer and starts it right away. After the last timer it goes back to the first.
- The pencil opens the timer list: add, remove or change timers, or turn off "Start the next timer automatically" so each one waits for a tap.
- Tap a timer at the top to jump to it. ↺ restarts the current timer, ⏭ skips to the next one.
- The screen stays awake while a timer runs. Timers and settings are saved on the device.

Keep the app open while timing. Phones pause web apps when the screen locks or you switch apps, so the chime can't play then. The countdown keeps the right time either way and rings as soon as you come back.

## Install on your phone

Open the live address, then:

- **iPhone (Safari):** Share → Add to Home Screen
- **Android (Chrome):** ⋮ menu → Install app

After the first visit it works offline.

## Hosting on GitHub Pages

There's no build step. The files are served as they are.

1. Push this repository to GitHub.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*, then pick `main` and `/ (root)`. Save.
4. After a minute the app is live at `https://<user>.github.io/timer/`.

## Running locally

Service workers need `https` or `localhost`, so use a local server rather than opening the file directly:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page markup |
| `style.css` | All styling, light and dark |
| `app.js` | Timer logic, sound, edit sheet, saved settings |
| `sw.js` | Service worker for offline use and install |
| `manifest.webmanifest` | App name, colours and icons for installing |
| `icons/` | App icons (`icon.svg` is the source) |
| `.nojekyll` | Tells GitHub Pages to serve the files without Jekyll |

## Making changes

- **Default timers:** `DEFAULT_TIMERS` at the top of `app.js`, in seconds. They only apply until you edit the list in the app.
- **Sound:** `chime()` in `app.js`. The alarm repeats every `RING_INTERVAL_MS` until stopped, up to `MAX_RINGS` times.
- **Colours:** the variables at the top of `style.css`. `--acc` is the progress and alarm colour.
- **Updates:** installed copies show a new deploy the next time they're opened. If you add or rename a file, add it to `FILES` in `sw.js` and bump `CACHE` (for example `timer-v2`).
