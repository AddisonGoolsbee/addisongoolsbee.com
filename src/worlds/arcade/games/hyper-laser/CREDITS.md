# Credits: Hyper Laser

Hyper Laser is a one-button game by ABA Games (Kenta Cho), copied as it is.

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/hyper-laser/main.js | https://github.com/abagames/crisp-game-lib-games (commit cfb39d2f988feb5918eb83697145b5a35adabf58), docs/hyperlaser/main.js | MIT, see public/arcade-games/hyper-laser/LICENSE.txt | ABA Games | none |
| public/arcade-games/hyper-laser/index.html | crisp-game-lib 1.0.2 docs/index.html (npm, as loaded by crisp-game-lib-games) | MIT, see public/arcade-games/crisp-base/LICENSE-crisp-game-lib.txt | ABA Games | the unpkg script tags now load the local copies in ../crisp-base/; pixi.js, pixi-filters, gif-capture-canvas, terser and lodash.clonedeep are dropped (unused by this game: simple or dark theme, no capture, no rewind); `addGameScript()` (which reads the game name from the query string) is replaced by a plain `<script src="main.js">`; one script tag added for ../cabinet-kit/cabinet.js |
| public/arcade-games/crisp-base/bundle.js | crisp-game-lib 1.0.2 (npm tarball, sha1 468fae8b), docs/bundle.js | MIT, see public/arcade-games/crisp-base/LICENSE-crisp-game-lib.txt | ABA Games | one line added in `initGameOver`, inside `if (!exports.isReplaying)`: `parent.postMessage({ arcade: "score", score: Math.floor(exports.score) }, location.origin);` |
| public/arcade-games/crisp-base/sounds-some-sounds.js | sounds-some-sounds 2.0.0 (npm tarball, sha1 bb1ce303), build/index.js | MIT, see public/arcade-games/crisp-base/LICENSE-sounds-some-sounds.txt | ABA Games | none |
| public/arcade-games/cabinet-kit/cabinet.js | original, shared by this batch | | | posts exit on Escape; on `touch=1` adds an on-screen stick and buttons that send key events; optional fit-to-screen zoom and touch-as-mouse aim |

crisp-base/ is shared by all six crisp-game-lib cabinets (Pin Climb, Thunder, Survivor, Hyper Laser, Swingby, Ball Tour). Everything else in this folder is original.
