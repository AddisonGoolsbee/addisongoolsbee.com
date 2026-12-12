# Credits: Micro Racer

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/littlejs-arcade/dist/littlejs.min.js | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad), dist/ | MIT, see LICENSE-littlejs-arcade | Frank Force | none |
| public/arcade-games/littlejs-arcade/dist/box2d.wasm.js, box2d.wasm.wasm | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad), dist/ (Box2D 2.3.1 built by box2d.js) | zlib, see LICENSE-box2d | Erin Catto; Alon Zakai (box2d.js) | none |
| public/arcade-games/littlejs-arcade/templates/gameFx.js, menus.js, textureGenerator.js | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad), templates/ | MIT, see LICENSE-littlejs-arcade | Frank Force | none |
| public/arcade-games/littlejs-arcade/templates/engineLoader.js | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad), templates/ | MIT, see LICENSE-littlejs-arcade | Frank Force | line 23 `BUILD` is `'min'` instead of `'release'`; line 66 writes `../littlejs-arcade/dist/` instead of `../dist/`; one line added after line 91 setting `soundVolume = .25` (the arcade's volume cap) |
| public/arcade-games/littlejs-arcade/LICENSE, COPYRIGHT.txt | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad); COPYRIGHT.txt from https://github.com/KilledByAPixel/LittleJS (commit 39251f42) | MIT and zlib notices | Frank Force | none |
| public/arcade-games/micro-racer/index.html | https://github.com/KilledByAPixel/LittleJSArcade (commit d9d874ad), games/microRacer.html | MIT | Frank Force | lines 5-8 `../templates/` and `../dist/` now point into `../littlejs-arcade/`; one line added before them loading `../copy-kit/bridge.js`; one line added after line 553 posting your race time with `arcadeScore(raceTime)`; line 755 the title menu's HELP button deleted; lines 977-978 and 981-986 the restart and controls hints deleted |

Original to this site: meta.ts, public/arcade-games/copy-kit/bridge.js. Everything else listed above is copied.
