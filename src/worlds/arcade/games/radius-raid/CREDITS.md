# Credits: Radius Raid

Radius Raid, a js13kGames 2013 entry by Jack Rugile, copied as it is (unminified source build).

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/radius-raid/index.html, js/*.js | https://github.com/jackrugile/radius-raid-js13k (commit 361ab5166570cfc8a29a4fc15c9afba566117b66) | MIT, see public/arcade-games/radius-raid/LICENSE.md | Jack Rugile | see below |
| public/arcade-games/cabinet-kit/cabinet.js | original, shared by this batch | | | posts exit on Escape; on `touch=1` adds an on-screen stick and buttons that send key events; optional fit-to-screen zoom and touch-as-mouse aim |

Changed lines:

- index.html: added `<script src="../cabinet-kit/cabinet.js" data-fit="#wrap" data-pad="KeyW KeyA KeyS KeyD" data-aim></script>` (fits the 800x600 board to the screen; on touch, a stick for WASD and touch-to-aim).
- js/storage.js: the three `'radiusraid'` storage keys are now `'arcade:radius-raid:save'`.
- js/game.js `$.resizecb`: `top: rect.top` became `top: rect.top,` plus a new line `k: rect.width / $.cw` (the board's on-screen scale).
- js/game.js `$.mousescreen`: the two lines now divide by that scale: `$.mouse.sx = ( $.mouse.ax - $.cOffset.left ) / $.cOffset.k;` and the same for `sy`.
- js/game.js credits screen: removed `location.href = 'http://js13kgames.com';` from the JS13KGAMES button so the page never navigates away.
- js/game.js game over: added `parent.postMessage( { arcade: 'score', score: $.score }, location.origin );`.

js/jsfxr.js is a minified copy of jsfxr (https://github.com/mneubrand/jsfxr, Markus Neubrand, port of as3sfxr by Thomas Vian), Apache 2.0; the licence text is in public/arcade-games/radius-raid/LICENSE-jsfxr.txt (upstream LICENSE.txt, fetched 2026-12-12), unchanged. Not shipped: min.html, min.zip, README.md. Everything else in this folder is original.
