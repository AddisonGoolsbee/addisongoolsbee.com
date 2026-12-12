# Credits: Hew

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| rules.ts (the trunk queue: shift the bottom block, grow one on top, check the woodcutter's side) | https://github.com/zuramai/lumberjack-html5 (commit 4a0791c), js/Tree.js and js/Lumberjack.js | MIT, see LICENSE-lumberjack-html5 | Ahmad Saugi | ported to TypeScript, no art, sound or names taken |
| rules.ts (never two branches in a row, the time bar: +4 a chop, capped at 100, out at 0) | https://github.com/2kuba1/Timberman-Clone (commit edec37a), src/utils/tree.ts and src/components/game.tsx | MIT, see LICENSE-2kuba1 | Jakub Wojtyna | mechanics only, rewritten in TypeScript; none of its name, art, logo or music is used |
| ../../../../vendor/pulsegrid/audio.ts (the synth every sound here plays through) | https://github.com/ctbot000/rhythm-game (PULSEGRID, commit 1a42d2e) | MIT, see src/vendor/pulsegrid/LICENSE | CTBot000 | ported to TypeScript, master gain capped at 0.25, suspend and close and a one-shot blip added, sfx voices can target the sfx bus |

Everything else in this folder is original, including kit/ (the cabinet harness and drawing helpers the other reaction cabinets share), the drain curve, levels, art and sound.
