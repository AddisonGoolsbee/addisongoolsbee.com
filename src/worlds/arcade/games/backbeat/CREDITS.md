# Credits: Backbeat

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| ../../../../vendor/pulsegrid/audio.ts (the synth every sound here plays through) | https://github.com/ctbot000/rhythm-game (PULSEGRID, commit 1a42d2e) | MIT, see src/vendor/pulsegrid/LICENSE | CTBot000 | ported to TypeScript, master gain capped at 0.25, suspend and close and a one-shot blip added, sfx voices can target the sfx bus |
| ../../../../vendor/pulsegrid/songs.ts (Cherry Byte, Glass Rain, Neon Drive, Midnight Protocol and the tracker parser) | https://github.com/ctbot000/rhythm-game (PULSEGRID, commit 1a42d2e), js/songs.js | MIT, see LICENSE-pulsegrid | CTBot000 | ported to TypeScript, blurbs and difficulty labels dropped |
| ../../../../vendor/pulsegrid/chart.ts (charts built from the music, judgement windows, combo scoring, grades) | same, js/chart.js | MIT, see LICENSE-pulsegrid | CTBot000 | ported to TypeScript, hold notes dropped, difficulty passed in |
| run.ts (press, resolve, miss, life and score of a run) | same, js/game.js | MIT, see LICENSE-pulsegrid | CTBot000 | ported to TypeScript as a pure class without audio or drawing |
| sync.ts (latency calibration from taps on a metronome) | same, js/main.js | MIT, see LICENSE-pulsegrid | CTBot000 | ported to TypeScript as a pure class |

Everything else in this folder is original: the highway, menu, look and sound effects choices.
