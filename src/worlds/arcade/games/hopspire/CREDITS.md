# Credits: Hopspire

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| rig.ts (`launch`, `PARTS`, the foot-only plant) | https://github.com/SamuelBerman/pogo (commit 0068184), js/player.js, js/game.js, js/listeners.js | MIT, see LICENSE-pogo | Samuel Berman | The two part rig (rider body and stick that never collide with each other), the spring as the stick sliding between a compressed and an extended length, the launch along the stick axis (`-sin(angle) * force, cos(angle) * force`), ground contact taken from the stick alone, and turning at a fixed rate. Rewritten in TypeScript as one rigid rig with a fixed 120 Hz step instead of matter.js constraints, y up, with a charge timer, planting and slipping added. |
| rig.ts (`charge`, wall bounce 0.45) | https://github.com/jakubtomsu/raylib-jump-prince (commit 8ed2c3e), source/main.cpp | zlib, see LICENSE-raylib-jump-prince | Jakub Tomšů | Altered: the charge curve `Clamp(jumpHoldTime * 2.6, 1.1, 2.0) / 2` now starts at 0.3 instead of 1.1 so short taps make small hops; `BOUNCE_FACTOR_X` 0.45 is the bounce off steep walls. Ported from C++. |
| terrain.ts (`cross`) | https://github.com/ckswjd99/JumpManJS (commit 8b9c94a), src/jumpman/scripts/physics.js `Shape.linesCollide` | MIT, see LICENSE-JumpManJS | ckswjd99 | The non-parallel branch of the segment intersection, returning the sweep fraction. Ported to TypeScript. The charge gauge and the idea of losing a whole screen of progress when you fall also come from its `Player.update` and screen stack. |

The mountain, its sections, the rider, the art, the sound and everything else in this folder are original.
