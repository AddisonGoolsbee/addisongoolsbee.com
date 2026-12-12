# Credits: The Last Spartan

The Last Spartan, a js13kGames 2020 entry by Michael Ferron (@ferronsays), copied as it is.

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/the-last-spartan/index.html | https://github.com/ferronsays/js13k-TheLastSpartan (commit 2fd8dc38a6c0869e895b995b4090d5a9d117fbfe), dist/index.html | MIT, see public/arcade-games/the-last-spartan/LICENSE | Michael Ferron | see below |
| public/arcade-games/cabinet-kit/cabinet.js | original, shared by this batch | | | posts exit on Escape; on `touch=1` adds an on-screen stick and buttons that send key events; optional fit-to-screen zoom and touch-as-mouse aim |

The build bundles NoiseJs (Joseph Gentle, after Stefan Gustavson, public domain) and ZzFX Micro (Frank Force, MIT), both credited in the author's README.

Changed lines (the build is one line; four insertions in it):

- game over `ot()`: after `var t=this.Jt.ys.Fi,s=this.Jt.Ut;` added `parent.postMessage({arcade:"score",score:t},location.origin);` (t is the run's kills).
- the record's storage key `"mjf_tls"` is now `"arcade:the-last-spartan:record"`.
- after the first `</style>` added `<style>body{padding-top:0;overflow:hidden}#i{display:none}</style>` (no page offset, no scrolling, the key list under the board hidden).
- before `</body>` added `<script src="../cabinet-kit/cabinet.js" data-fit="#w" data-pad="KeyW KeyA KeyS KeyD" data-buttons="KeyJ KeyK Space Enter"></script>`.

Everything else in this folder is original.
