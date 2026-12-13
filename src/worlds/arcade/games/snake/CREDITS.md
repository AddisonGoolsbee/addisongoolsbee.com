# Credits: Snake

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/wavde-games/shared.css, soft.css, manpage.css, manpage.js, net.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | none |
| public/arcade-games/wavde-games/gamekit.js | https://github.com/wavde/games (commit 4a544320) | MIT, see LICENSE-wavde-games | Tejas Wavde | deleted the 9 line `registerOffline` block (service worker registration) |
| public/arcade-games/wavde-games/fonts/*.woff2, fonts/OFL.txt | https://github.com/wavde/games (commit 4a544320), fonts/ | SIL OFL 1.1, see LICENSE-fira-mono | Fira Mono, The Mozilla Foundation and Telefonica S.A. | none |
| public/arcade-games/wavde-games/LICENSE | https://github.com/wavde/games (commit 4a544320) | MIT | Tejas Wavde | none |
| public/arcade-games/snake/index.html | https://github.com/wavde/games (commit 4a544320), snake/index.html | MIT | Tejas Wavde | line 20 `<link rel="manifest">` deleted; lines 21-24 `../fonts/`, `../shared.css`, `../manpage.css`, `../soft.css` now point into `../wavde-games/`; one line added after soft.css loading `../wavde-games/arcade.css`; `../gamekit.js`, `../manpage.js` now point into `../wavde-games/`; one line added before gamekit.js loading `../copy-kit/bridge.js`; line 58 the status line's starting text (a controls hint) emptied |
| public/arcade-games/snake/game.js | https://github.com/wavde/games (commit 4a544320), snake/game.js | MIT | Tejas Wavde | line 80 the status hint emptied; line 97 the rules hint shown at start emptied; one line added after line 128 posting the score with `arcadeScore(g.score)`; line 205 `Manpage.autoOpen("snake")` removed from the load handler |

Original to this site: meta.ts, public/arcade-games/wavde-games/arcade.css (the 4:3 layout), public/arcade-games/copy-kit/bridge.js. Everything else listed above is copied.
