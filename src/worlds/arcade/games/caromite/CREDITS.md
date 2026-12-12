# Credits: Caromite

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| world.ts (`circleHitsWall`, `tryMove`, `shoot`, `dropMine`, `boom`, `killTank`, `drive`, `stepShells`, `stepMines`, `stampTread`) | https://github.com/bruce-gill/tank-slop (commit 2d9045f) `index.html` | MIT, see LICENSE-tank-slop | Bruce Gill | ported to TypeScript, globals moved onto a world object, seeded randomness, events instead of direct drawing and sound, rift tiles that stop tanks but not shells, crystal that breaks in one hit, cloak reveal, fixed a shell clash removing the wrong shell |
| ai.ts (`losClear`, `pathHits`, `findBounceShot`, `dangerDodge`, `updateAI`) | same | MIT | Bruce Gill | ported to TypeScript; bank shots refuse paths that come back into the shooter or a friend; dodging tells your own bounced shells apart; new hunt movement over a flow field, target leading and per kind mine timing |
| arenas.ts (`generate`, `reachable`) | same (`buildMaze`, `reachable`) | MIT | Bruce Gill | resized to a 20 by 15 arena, adds rifts, seeded per level, new enemy mix |
| rng.ts | same (`mulberry32`, `clamp`, `angNorm`, `angDiff`, `lerpAngle`) | MIT | Bruce Gill | TypeScript |
| kinds.ts | same (`TYPES` stat layout and the player's numbers) | MIT | Bruce Gill | new kinds, names, colours and behaviour flags |
| sound.ts (`tone`, `hiss`) | same (`tone`, `noise`) | MIT | Bruce Gill | rewritten envelopes; every sound effect and the arena chime is new |

Everything else in this folder is original: the twenty arenas and their names, the enemy kinds, the low poly look in the site palette, the HUD, the touch controls, the sounds and the playtest bot (bot.ts). No art, names, levels or music come from tank-slop or from the commercial game it pays tribute to.
