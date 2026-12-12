# Credits: Same Game

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/same-game/samegame.js, samegame.wasm | https://www.chiark.greenend.org.uk/~sgtatham/puzzles/js/ (prebuilt release 20261129.8291b01, source https://git.tartarus.org/?p=simon/puzzles.git at 8291b01) | MIT, see LICENSE-puzzles | Simon Tatham and contributors | none |
| public/arcade-games/same-game/LICENCE | https://www.chiark.greenend.org.uk/~sgtatham/puzzles/js/ (prebuilt release 20261129.8291b01, source https://git.tartarus.org/?p=simon/puzzles.git at 8291b01), LICENCE | MIT | Simon Tatham and contributors | none |
| public/arcade-games/same-game/index.html | https://www.chiark.greenend.org.uk/~sgtatham/puzzles/js/ (prebuilt release 20261129.8291b01, source https://git.tartarus.org/?p=simon/puzzles.git at 8291b01) | MIT | Simon Tatham and contributors | built from the release page `samegame.html`: deleted the title, subtitle and rule above the puzzle, the instructions, links and footer below it, the resize handle and the permalink paragraph; `<main id="puzzle">` no longer starts hidden; the `#resizable` div became Tatham's own fit-to-page `#puzzlecanvascontain` div (the layout his KaiOS page uses, `kaios/apppage.pl`) with the canvas at `width="1px" height="1px"` and the status bar after it; 8 CSS lines appended to its `<style>` (full height flex page, `.verbiage` and `#apology` hidden); 2 script lines added before `</body>` (`../copy-kit/bridge.js`, `../copy-kit/tatham.js` with this puzzle's end and score patterns) |

Original to this site: meta.ts, public/arcade-games/copy-kit/bridge.js, public/arcade-games/copy-kit/tatham.js. Everything else listed above is copied.
