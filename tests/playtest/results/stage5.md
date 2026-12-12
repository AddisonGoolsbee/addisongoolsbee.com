# Playtest stage5

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| hush | fable | 1/3 | 58 | 0 | 60 |
| hush | astra | 3/3 | 66 | 3 | 115 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| hush | astra | 1 | yes | 94 | 2 | hush:moth 2 | 3 | 9 | 0.2 | 115 | 442 | astra | SUCCESS. The hardest part was realizing I had to ground pound the moth three times while it was perched on flowers before I could touch and light The Hush. |
| hush | astra | 2 | yes | 64 | 5 | hush:moth 5 | 6 | 4 | 0.2 | 125 | 306 | astra | SUCCESS: I lit The Hush. The hardest part was timing three ground pounds on the perched moth before it took off. |
| hush | astra | 3 | yes | 66 | 3 | hush:moth 3 | 4 | 8 | 0.4 | 75 | 298 | astra | SUCCESS. I lit The Hush. The hardest part was realizing I had to ground pound the moth three times while it fed on flowers to free the lamp. |
| hush | fable | 1 | no | 100 | 0 | none | 1 | 22 | 1.2 | 130 | 955 | claude-fable-5-2 | GAVE UP: stuck on cracking the cocoon around the Hush lamp; the hardest part was working out where to stand so the moth's swoop crosses the cocoon, with no feedback on what counts as a hit. ​​ |
| hush | fable | 2 | no | 100 | 0 | none | 1 | 31 | 1.2 | 126 | 995 | claude-fable-5-2 | GAVE UP: stuck at the cocoon around the lamp; the hardest part was that nothing I did to it, or steered into it, showed any sign of counting as a hit. ​​ |
| hush | fable | 3 | yes | 58 | 1 | hush:moth 1 | 2 | 9 | 1.2 | 60 | 304 | claude-fable-5-2 | - **The "looks" text carried the fight.** "Hovering, shedding a line of dust" and "perched on a lamp flower, drinking its glow" made the cycle readable once I had seen it, and the perch window was long enough to turn around and pound. SUCCE |
