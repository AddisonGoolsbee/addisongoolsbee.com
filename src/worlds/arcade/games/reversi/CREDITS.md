# Credits: Reversi

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/wavde-games/shared.css, soft.css, manpage.css, manpage.js, net.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | none |
| public/arcade-games/wavde-games/gamekit.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | deleted the 9 line `registerOffline` block (service worker registration) |
| public/arcade-games/wavde-games/fonts/*.woff2, fonts/OFL.txt | https://github.com/wavde/games (commit 4a544320), fonts/ | SIL OFL 1.1, see LICENSE-fira-mono | Fira Mono, The Mozilla Foundation and Telefonica S.A. | none |
| public/arcade-games/wavde-games/LICENSE | https://github.com/wavde/games (commit 4a544320) | MIT | Tejas Wavde | none |
| public/arcade-games/reversi/index.html | https://github.com/wavde/games (commit 4a544320), reversi/index.html | MIT | Tejas Wavde | line 20 `<link rel="manifest">` deleted; lines 21-24 `../fonts/`, `../shared.css`, `../manpage.css`, `../soft.css` now point into `../wavde-games/`; one line added after soft.css loading `../wavde-games/arcade.css`; `../gamekit.js`, `../manpage.js`, `../net.js` now point into `../wavde-games/`; one line added before gamekit.js loading `../copy-kit/bridge.js`; line 104 the `Online with a friend` option deleted (it opened WebRTC to Google STUN servers) |
| public/arcade-games/reversi/game.js | https://github.com/wavde/games (commit 4a544320), reversi/game.js | MIT | Tejas Wavde | one line added after line 161 posting your disc count with `arcadeScore(count(board, h))`; line 315 (`Manpage.autoOpen`) deleted |

Original to this site: meta.ts, public/arcade-games/wavde-games/arcade.css (the 4:3 layout), public/arcade-games/copy-kit/bridge.js. Everything else listed above is copied.
