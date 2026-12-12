# Credits: ROYGBIV

ROYGBIV, a js13kGames 2026 entry by LazyLuigi, copied as it is.

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/roygbiv/index.html | https://github.com/LazyLuigi/roygbiv-js13k (commit 6ff3548c2ea6e7605238de61ab32bdb860e88d1b), src/index-80.html | MIT, see public/arcade-games/roygbiv/LICENSE (Copyright (c) 2026 ROYGBIV) | LazyLuigi | see below |
| public/arcade-games/cabinet-kit/cabinet.js | original, shared by this batch | | | posts exit on Escape; on `touch=1` adds an on-screen stick and buttons that send key events; optional fit-to-screen zoom and touch-as-mouse aim |

Changed lines:

- added `  parent.postMessage({ arcade: 'score', score: kills }, location.origin);` as the first line of `wdEnd` (end of every run, won or lost).
- the last line `</script></body></html>` now has `<script src="../cabinet-kit/cabinet.js"></script>` before `</body>`.

The README says the game has no external assets; the Wavedash block is inert without the Wavedash SDK and fetches nothing. Everything else in this folder is original.
