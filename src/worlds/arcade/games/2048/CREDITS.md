# Credits: 2048

2048 by Gabriele Cirulli, the original, copied as it is.

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/2048/index.html, js/*.js, style/main.css | https://github.com/gabrielecirulli/2048 (commit 478b6ec346e3787f589e4af751378d06ded4cbbc) | MIT, see public/arcade-games/2048/LICENSE.txt | Gabriele Cirulli | see below |
| public/arcade-games/2048/style/fonts/* | same repo; Clear Sans webfonts | Apache 2.0 (stated in the fonts' own name table), see public/arcade-games/2048/style/fonts/LICENSE-ClearSans.txt | Intel Corporation | none |
| public/arcade-games/cabinet-kit/cabinet.js | original, shared by this batch | | | posts exit on Escape; on `touch=1` adds an on-screen stick and buttons that send key events; optional fit-to-screen zoom and touch-as-mouse aim |

Changed lines:

- index.html: removed the favicon link and the three apple-touch icon and startup image links (meta/ and favicon.ico are not shipped).
- index.html: added `<style>html,body{margin:0;overflow:hidden;touch-action:none}.game-intro,.game-explanation,.container>hr,.container>p{display:none}</style>` so the page fits the cabinet screen without scrolling, shows no how-to-play text and has no links that open new windows.
- index.html: added `<script src="../cabinet-kit/cabinet.js" data-fit=".container"></script>`.
- js/local_storage_manager.js: storage keys `bestScore` and `gameState` are now `arcade:2048:bestScore` and `arcade:2048:gameState`.
- js/game_manager.js: added `if (this.isGameTerminated()) parent.postMessage({ arcade: "score", score: this.score }, location.origin);` in `actuate` (game over or the 2048 tile).

Not shipped: meta/, favicon.ico, style/*.scss, Rakefile, README.md, CONTRIBUTING.md. LICENSE-ClearSans.txt is the full Apache License 2.0 text. Everything else in this folder is original.
