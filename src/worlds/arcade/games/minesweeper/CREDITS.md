# Credits: Minesweeper

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/wavde-games/shared.css, soft.css, manpage.css, manpage.js, net.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | none |
| public/arcade-games/wavde-games/gamekit.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | deleted the 9 line `registerOffline` block (service worker registration) |
| public/arcade-games/wavde-games/fonts/*.woff2, fonts/OFL.txt | https://github.com/wavde/games (commit 4a544320), fonts/ | SIL OFL 1.1, see LICENSE-fira-mono | Fira Mono, The Mozilla Foundation and Telefonica S.A. | none |
| public/arcade-games/wavde-games/LICENSE | https://github.com/wavde/games (commit 4a544320) | MIT | Tejas Wavde | none |
| public/arcade-games/minesweeper/index.html | https://github.com/wavde/games (commit 4a544320), minesweeper/index.html | MIT | Tejas Wavde | line 20 `<link rel="manifest">` deleted; lines 21-24 `../fonts/`, `../shared.css`, `../manpage.css`, `../soft.css` now point into `../wavde-games/`; one line added after soft.css loading `../wavde-games/arcade.css`; `../gamekit.js`, `../manpage.js` now point into `../wavde-games/`; one line added before gamekit.js loading `../copy-kit/bridge.js`; line 129 the status line's starting text (a controls hint) emptied; line 179 (`Manpage.autoOpen`) deleted |
| public/arcade-games/minesweeper/game.js | https://github.com/wavde/games (commit 4a544320), minesweeper/game.js | MIT | Tejas Wavde | line 50 the status hint emptied; line 104 cells also fit `innerHeight * 0.93 - 4`; line 107 smallest cell 20 px instead of 24; one line added after line 152 posting the winning time with `arcadeScore(elapsed)` |

Original to this site: meta.ts, public/arcade-games/wavde-games/arcade.css (the 4:3 layout), public/arcade-games/copy-kit/bridge.js. Everything else listed above is copied.
