# Playtest stage3

Base http://127.0.0.1:4470, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| hoop | fable | 3/3 | 6 | 0 | 5 |
| hoop | astra | 3/3 | 5 | 0 | 6 |
| rusk | fable | 3/3 | 21 | 1 | 18 |
| rusk | astra | 3/3 | 12 | 0 | 11 |
| gust | fable | 3/3 | 42 | 0 | 29 |
| gust | astra | 3/3 | 15 | 0 | 12 |
| inkwell | fable | 3/3 | 6 | 0 | 6 |
| inkwell | astra | 3/3 | 4 | 0 | 6 |
| tick | fable | 3/3 | 50 | 0 | 33 |
| tick | astra | 3/3 | 24 | 0 | 20 |
| hush | fable | 1/3 | 83 | 1 | 88 |
| hush | astra | 0/3 | - | 1 | - |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| hoop | astra | 1 | yes | 5 | 0 | none | 1 | 0 | 0.1 | 6 | 35 | astra | SUCCESS: The hardest part was keeping my heading when the lamp disappeared from view. Walking around to the underside lit it. |
| hoop | astra | 2 | yes | 4 | 0 | none | 1 | 0 | 0.5 | 6 | 34 | astra | SUCCESS: The hardest part was keeping my heading after the lamp slipped out of sight. I kept walking around to the underside and touched it. |
| hoop | astra | 3 | yes | 5 | 0 | none | 1 | 0 | 0.2 | 6 | 38 | astra | SUCCESS: The hardest part was trusting gravity to hold me as I walked around the core to touch the lamp on its underside. |
| hoop | fable | 1 | yes | 6 | 0 | none | 1 | 3 | 0.4 | 5 | 70 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was realizing the lamp was under the ball in the hole and that stepping off the inner edge was safe. ​​ |
| hoop | fable | 2 | yes | 5 | 0 | none | 1 | 4 | 0.2 | 5 | 81 | claude-fable-5-2 | - **Lamp not visible:** it sits on the underside of the ball and I never saw it in a screenshot. I found it from the goal numbers alone, even though `seen` was never false. SUCCESS: nothing blocked me; the hardest part was working out that  |
| hoop | fable | 3 | yes | 6 | 0 | none | 1 | 4 | 0.4 | 4 | 76 | claude-fable-5-2 | - **The flower pad is right next to the landing spot.** The `hoop-home` pad was 0.4 m from where I came down. A slightly different approach could plausibly launch a player to the Cube by accident. SUCCESS: never stuck; the hardest part was  |
| rusk | astra | 1 | yes | 9 | 0 | none | 1 | 0 | 0.3 | 9 | 44 | astra | SUCCESS: Lining up the landing after the wall kick was the hardest part. A ground pound straight down lit Rusk’s lamp. |
| rusk | astra | 2 | yes | 14 | 1 | rusk:honey 1 | 2 | 1 | 0.4 | 13 | 64 | astra | SUCCESS: The hardest part was lining up the landing on Rusk’s raised platform. A ground pound from directly above lit the lamp. |
| rusk | astra | 3 | yes | 12 | 0 | none | 1 | 1 | 1.2 | 11 | 60 | astra | SUCCESS. I lit Rusk’s lamp without dying. The hardest part was steering the final jump when the ledge hid the lamp. |
| rusk | fable | 1 | yes | 21 | 2 | rusk:honey 2 | 3 | 18 | 0.4 | 18 | 180 | claude-fable-5-2 | SUCCESS: hardest part was learning that honey kills and finding the route off the start platform with the lamp hidden. ​​ |
| rusk | fable | 2 | yes | 12 | 0 | none | 1 | 4 | 0.7 | 11 | 89 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was not knowing where the lamp was until the tower top. ​​ |
| rusk | fable | 3 | yes | 23 | 1 | rusk:honey 1 | 2 | 10 | 0.4 | 23 | 185 | claude-fable-5-2 | SUCCESS: hardest was locating the lamp, hidden on the floating platform with a staircase that doesn't read as stairs; the only death was honey killing after about a second. ​​ |
| gust | astra | 1 | yes | 12 | 0 | none | 1 | 2 | 1.5 | 11 | 68 | astra | SUCCESS: I lit Gust without dying. The hardest part was steering the midair spin onto the small checkpoint platform. |
| gust | astra | 2 | yes | 24 | 2 | space 2 | 3 | 3 | 0.3 | 26 | 116 | astra | SUCCESS: I lit Gust. The hardest part was timing the midair spin to clear the final gap. |
| gust | astra | 3 | yes | 15 | 0 | none | 1 | 2 | 0.9 | 12 | 71 | astra | SUCCESS: The hardest part was figuring out that a ground pound on the purple pad would bounce me high enough to touch the Gust lamp. |
| gust | fable | 1 | yes | 42 | 0 | none | 1 | 17 | 1.4 | 29 | 385 | claude-fable-5-2 | - **Long jump speed is hard to judge.** It moves at about 10.5 m/s against a 4 m/s walk, and I overshot the lamp and needed a ground pound to stop on the platform. SUCCESS: the hardest part was the crumbling stone blocks between c0 and c1,  |
| gust | fable | 2 | yes | 54 | 1 | space 1 | 2 | 19 | 1 | 45 | 431 | claude-fable-5-2 | SUCCESS: hardest was working out that the fan's updraft only works during a gust, signalled only by the flags and blade pose. ​​ |
| gust | fable | 3 | yes | 29 | 0 | none | 1 | 10 | 1.1 | 27 | 264 | claude-fable-5-2 | SUCCESS: the hardest part was working out how to get up from c1 to c2, since the vane ring doesn't signal that a back flip is the way up. ​​ |
| inkwell | astra | 1 | yes | 4 | 0 | none | 1 | 0 | 1 | 6 | 34 | astra | SUCCESS. The hardest part was spotting Inkwell beyond the curve of the planet. I jumped over the thistles and touched the lamp on the way down. |
| inkwell | astra | 2 | yes | 4 | 0 | none | 1 | 0 | 1.2 | 6 | 34 | astra | SUCCESS: I lit Inkwell in 4 act calls without dying. The hardest part was judging when to jump, since the thistles came into view before the lamp did. |
| inkwell | astra | 3 | yes | 5 | 1 | inkwell:thistle 1 | 2 | 0 | 1 | 6 | 35 | astra | SUCCESS: The hardest part was landing among the thistles. I lit Inkwell on the same landing that cost me a life. |
| inkwell | fable | 1 | yes | 6 | 0 | none | 1 | 2 | 1.1 | 6 | 63 | claude-fable-5-2 | SUCCESS: hardest part was threading the gap between two thistles flanking the lamp while they only appear at close range. ​​ |
| inkwell | fable | 2 | yes | 6 | 0 | none | 1 | 2 | 0.8 | 6 | 64 | claude-fable-5-2 | - **Visibility:** in the one screenshot near the lamp, the character's body hid the thistle directly ahead, so the state readout was more useful than the screen. SUCCESS: nothing blocked me; the hardest part was threading the last metre bet |
| inkwell | fable | 3 | yes | 7 | 0 | none | 1 | 2 | 0.7 | 6 | 65 | claude-fable-5-2 | - **Screenshot vs. state:** the red spikes around the lamp were visible in the screenshot from further away than the `hazards` list reported them. SUCCESS: hardest part was threading the thistle ring around the lamp, with each thistle only  |
| tick | astra | 1 | yes | 12 | 0 | none | 1 | 2 | 0.2 | 10 | 65 | astra | SUCCESS: I lit Tick without dying. The hardest part was lining up the high jump between platforms while the lamp was still out of sight. |
| tick | astra | 2 | yes | 24 | 0 | none | 1 | 2 | 0.3 | 20 | 98 | astra | SUCCESS: The hardest part was judging when to wall kick. Once I was directly above Tick, a ground pound landed me on the lamp and lit it. |
| tick | astra | 3 | yes | 31 | 0 | none | 1 | 7 | 0.1 | 25 | 166 | astra | SUCCESS: Lit Tick without dying. The hardest part was lining up the backflip and wall kick to reach the lamp’s ledge. |
| tick | fable | 1 | yes | 47 | 0 | none | 1 | 24 | 0.5 | 33 | 407 | claude-fable-5-2 | SUCCESS: hardest part was the vertical gap from the last teal platform to the pillars, with the lamp hidden from view until the very top. ​​ |
| tick | fable | 2 | yes | 50 | 0 | none | 1 | 38 | 1.9 | 31 | 553 | claude-fable-5-2 | - **Lamp visibility:** the lamp only became "seen" mid-air during the second back flip, which overshot it. I touched it by steering backward with a mid-air spin rather than by landing next to it. ​​ |
| tick | fable | 3 | yes | 60 | 0 | none | 1 | 47 | 0.4 | 52 | 907 | claude-fable-5-2 | SUCCESS: hardest part was discovering that the plates are timed switches and then reaching the big teal slab, since the lower staircase slabs never became solid and the jump from the pillar only works with a spin or wall kick. ​​ |
| hush | astra | 1 | no | 100 | 1 | hush:moth 1 | 2 | 23 | - | 263 | 548 | astra | GAVE UP: I found the checkpoint and four glints, but never spotted the lamp in 100 moves. The gold-ringed flowers looked like the goal until I touched them. |
| hush | astra | 2 | no | 100 | 0 | none | 1 | 10 | - | 205 | 293 | astra | GAVE UP: I found the checkpoint and four glints, but never spotted The Hush lamp in 100 moves. |
| hush | astra | 3 | no | 100 | 3 | hush:moth 3 | 4 | 16 | - | 924 | 446 | astra | GAVE UP: I found the checkpoint and four glints, but I never spotted the lamp or figured out which landmark led to it in 100 calls. |
| hush | fable | 1 | no | 100 | 5 | hush:moth 5 | 6 | 55 | - | 158 | 1146 | claude-fable-5-2 | GAVE UP — stuck on damaging the moth: pounds beside it while it drank on the flower gave no feedback, and the cocoon never opened; hardest part was working out that the red dashes are a charge telegraph and that the moth, not the cocoon, is |
| hush | fable | 2 | no | 95 | 1 | hush:moth 1 | 2 | 55 | - | 130 | 1178 | claude-fable-5-2 | - **Nothing explains the goal:** there is no hint that the moth, the flowers and the crystal are connected. I spent about 60 acts working that out and waiting in the wrong places. GAVE UP: stuck on landing a ground pound on the moth during  |
| hush | fable | 3 | yes | 83 | 1 | hush:moth 1 | 2 | 51 | 0.3 | 88 | 773 | claude-fable-5-2 | SUCCESS — hardest was telling that pounds on the perched moth were landing at all, and that it had left and unlocked the cocoon. ​​ |
