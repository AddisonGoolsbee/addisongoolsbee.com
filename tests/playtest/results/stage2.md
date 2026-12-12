# Playtest stage2

Base http://127.0.0.1:4470, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| pebbles | fable | 3/3 | 15 | 1 | 13 |
| pebbles | astra | 3/3 | 8 | 0 | 7 |
| orrery | fable | 3/3 | 12 | 1 | 9 |
| orrery | astra | 3/3 | 12 | 0 | 8 |
| cube | fable | 3/3 | 10 | 0 | 8 |
| cube | astra | 3/3 | 5 | 0 | 7 |
| hoop | fable | 3/3 | 4 | 0 | 7 |
| hoop | astra | 3/3 | 4 | 0 | 6 |
| rusk | fable | 3/3 | 47 | 4 | 29 |
| rusk | astra | 3/3 | 5 | 0 | 6 |
| gust | fable | 3/3 | 32 | 0 | 24 |
| gust | astra | 3/3 | 14 | 0 | 11 |
| inkwell | fable | 3/3 | 4 | 0 | 6 |
| inkwell | astra | 3/3 | 4 | 1 | 6 |
| lodestone | fable | 3/3 | 29 | 0 | 20 |
| lodestone | astra | 3/3 | 8 | 0 | 7 |
| tick | fable | 3/3 | 60 | 0 | 53 |
| tick | astra | 3/3 | 17 | 0 | 17 |
| locket | fable | 3/3 | 4 | 0 | 5 |
| locket | astra | 3/3 | 3 | 0 | 4 |
| ewer | fable | 3/3 | 7 | 0 | 7 |
| ewer | astra | 3/3 | 4 | 0 | 6 |
| tide | fable | 3/3 | 9 | 0 | 9 |
| tide | astra | 3/3 | 7 | 0 | 8 |
| hush | fable | 0/3 | - | 1 | - |
| hush | astra | 0/3 | - | 9 | - |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pebbles | astra | 1 | yes | 4 | 0 | none | 1 | 0 | 0.6 | 5 | 35 | astra | SUCCESS: The hardest part was lining up the ground pound while drifting above the lamp. |
| pebbles | astra | 2 | yes | 8 | 0 | none | 1 | 0 | 0.4 | 7 | 46 | astra | SUCCESS. Lining up the landing was the hardest part. I pulled back in midair, then ground pounded onto the lamp. |
| pebbles | astra | 3 | yes | 8 | 0 | none | 1 | 0 | 0.5 | 7 | 42 | astra | SUCCESS: I lit The Pebbles in 8 moves without dying. The hardest part was correcting an overshoot in midair and lining up the ground pound onto the lamp. |
| pebbles | fable | 1 | yes | 15 | 1 | space 1 | 2 | 5 | 0.2 | 15 | 140 | claude-fable-5-2 | SUCCESS: the hardest part was judging jump hold length, since a slightly long hold off a tiny pebble sends you irrecoverably into space. ​​ |
| pebbles | fable | 2 | yes | 22 | 1 | space 1 | 2 | 6 | 0.4 | 13 | 205 | claude-fable-5-2 | - **Glints:** the trail runs within about a metre of the thistles, so following it exactly felt riskier than keeping to one side of it. SUCCESS: hardest part was judging jump strength on the tiny pebbles (a full jump flings you into space)  |
| pebbles | fable | 3 | yes | 12 | 1 | pebbles:thistle 1 | 2 | 6 | 0.5 | 11 | 116 | claude-fable-5-2 | - **Minor:** the death state lingers for a moment before the respawn; one observation showed me still standing on the thistle with `deaths: 1`. SUCCESS: hardest was working out that the thorny pebble must be skipped with a long jump rather  |
| orrery | astra | 1 | yes | 12 | 0 | none | 1 | 1 | 0.6 | 8 | 56 | astra | SUCCESS: I lit The Orrery without dying. The hardest part was timing the ground pound to land beside the lamp after the final long jump. |
| orrery | astra | 2 | yes | 11 | 0 | none | 1 | 0 | 1.2 | 8 | 47 | astra | SUCCESS: I lit The Orrery without dying. The hardest part was timing the ground pound after the long jump so I could reach the lamp. |
| orrery | astra | 3 | yes | 12 | 0 | none | 1 | 1 | 0.3 | 8 | 54 | astra | SUCCESS: Lit The Orrery with no deaths. The hardest part was timing the ground pound after the long jump so I landed beside the lamp. |
| orrery | fable | 1 | yes | 12 | 1 | space 1 | 2 | 5 | 0.3 | 9 | 109 | claude-fable-5-2 | SUCCESS: the hardest part was calibrating the jump across the gap to the gold planetoid, where a full hold overshoots into space and the late respawn cost me a landing I had already made. ​​ |
| orrery | fable | 2 | yes | 18 | 0 | none | 1 | 7 | 0.2 | 9 | 149 | claude-fable-5-2 | SUCCESS: hardest was judging jump strength between the small orbiting balls; a full jump overshoots into space and the ground pound recovery can't be steered. ​​ |
| orrery | fable | 3 | yes | 12 | 1 | space 1 | 2 | 3 | 0.9 | 9 | 97 | claude-fable-5-2 | - **Other notes:** the balls move, so bearings go stale between jumps. The flower pad to Wick sits on the gold ball's near side, right on the approach line to the lamp, so it is easy to hit by accident. SUCCESS: hardest was the no-gravity g |
| cube | astra | 1 | yes | 6 | 0 | none | 1 | 0 | 0.3 | 7 | 40 | astra | SUCCESS: I lit The Cube in 6 actions with no deaths. The hardest part was finding my heading again after gravity shifted at the edge. |
| cube | astra | 2 | yes | 5 | 0 | none | 1 | 0 | 0.7 | 7 | 36 | astra | SUCCESS: The hardest part was staying lined up with the lamp as gravity shifted around the cube’s second edge. A ground pound landed me beside it and lit it. |
| cube | astra | 3 | yes | 5 | 0 | none | 1 | 0 | 0.4 | 7 | 35 | astra | SUCCESS. The hardest part was keeping my bearings as gravity shifted around the cube’s edges. |
| cube | fable | 1 | yes | 11 | 1 | space 1 | 2 | 2 | 0.5 | 12 | 109 | claude-fable-5-2 | SUCCESS: the edge transitions were the hardest part, since normal walking speed over an edge throws you into space. ​​ |
| cube | fable | 2 | yes | 10 | 0 | none | 1 | 2 | 0.9 | 7 | 95 | claude-fable-5-2 | - **Readability:** the lamp sits on the face opposite the start, so the `goal` readout just says "6.5 m below". Nothing tells a player that walking over an edge is the way down, or that doing it at speed launches you. SUCCESS: hardest was t |
| cube | fable | 3 | yes | 6 | 0 | none | 1 | 1 | 0.5 | 8 | 53 | claude-fable-5-2 | The lamp sits on the face opposite the start, so the route was two edge crossings. The hardest part was the first edge: walking off it flipped gravity mid-stride and left me airborne about 5 m to the side of the next face. I had to steer ba |
| hoop | astra | 1 | yes | 4 | 0 | none | 1 | 1 | 0.2 | 6 | 39 | astra | SUCCESS: I lit Hoop without falling. The hardest part was judging how sharply to turn while running around the ring. |
| hoop | astra | 2 | yes | 4 | 0 | none | 1 | 0 | 0.1 | 6 | 33 | astra | SUCCESS: I lit Hoop in 4 act calls without dying. The hardest part was staying on the curved rim while the lamp was straight across the gap. |
| hoop | astra | 3 | yes | 4 | 0 | none | 1 | 0 | 0.1 | 6 | 34 | astra | SUCCESS: I lit Hoop in four moves without falling. The hardest part was judging how far to turn left to stay on the curved rim. |
| hoop | fable | 1 | yes | 3 | 0 | none | 1 | 1 | 1.5 | 8 | 53 | claude-fable-5-2 | - The lamp lit as I brushed past it, a bit off my line (it ended 1.5 m behind me), so the touch radius is forgiving. SUCCESS: hardest part was keeping to the narrow ring's curve without walking off the outer edge; nothing else resisted.​​ |
| hoop | fable | 2 | yes | 5 | 0 | none | 1 | 2 | 0.6 | 7 | 78 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was keeping to the narrow ring while turning blind between commands. ​​ |
| hoop | fable | 3 | yes | 4 | 0 | none | 1 | 1 | 0.7 | 7 | 54 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was staying on the narrow ring while curving around it. ​​ |
| rusk | astra | 1 | yes | 6 | 0 | none | 1 | 2 | 0.6 | 6 | 46 | astra | SUCCESS: The hardest part was judging when to ground pound after the wall kick. I landed beside the lamp and lit Rusk without dying. |
| rusk | astra | 2 | yes | 5 | 0 | none | 1 | 0 | 0.5 | 6 | 35 | astra | SUCCESS: Lining up the landing after the wall kick was the hardest part. A ground pound beside the lamp lit Rusk in 5 act calls with no deaths. |
| rusk | astra | 3 | yes | 5 | 0 | none | 1 | 1 | 0.2 | 6 | 41 | astra | SUCCESS: The hardest part was lining up the ground pound after the wall kick. I landed on Rusk and lit the lamp in 5 calls with no deaths. |
| rusk | fable | 1 | yes | 47 | 5 | rusk:honey 5 | 6 | 34 | 0.6 | 31 | 568 | claude-fable-5-2 | SUCCESS: hardest part was finding the route, since the goal marker and the nearby biscuit row both pull you toward a dead end, away from the bridge path. ​​ |
| rusk | fable | 2 | yes | 38 | 3 | rusk:honey 3 | 4 | 37 | 0.3 | 19 | 549 | claude-fable-5-2 | SUCCESS: hardest was working out where the stair stones were and that the honey gap needs a long jump, not a normal jump. ​​ |
| rusk | fable | 3 | yes | 60 | 4 | rusk:honey 4 | 5 | 47 | 0.5 | 29 | 1078 | claude-fable-5-2 | SUCCESS — hardest part was finding the route: the stairs are visible from the start in the goal's direction, but only reachable by going the long way round past the lantern. ​​ |
| gust | astra | 1 | yes | 11 | 0 | none | 1 | 2 | 0.1 | 11 | 57 | astra | SUCCESS: I lit Gust in 11 act calls with no deaths. The hardest part was figuring out that a ground pound on the purple pad would bounce me up to the lamp. |
| gust | astra | 2 | yes | 16 | 0 | none | 1 | 2 | 0 | 15 | 85 | astra | SUCCESS: Gust lit. The hardest part was landing a ground pound in the center of the purple pad to bounce up to the lamp. |
| gust | astra | 3 | yes | 14 | 0 | none | 1 | 3 | 0.1 | 11 | 71 | astra | SUCCESS. The hardest part was figuring out that a ground pound on the purple pad would launch me high enough to touch Gust. |
| gust | fable | 1 | yes | 21 | 0 | none | 1 | 8 | 1.6 | 21 | 218 | claude-fable-5-2 | - **Crate gaps hide in the readout:** crates are about 2 m wide with 1 m gaps, so the 1.5 m ground probe reads "no ground" in every direction while standing on one. My first jump from c0 overshot into a gap and only a mid air spin saved it. |
| gust | fable | 2 | yes | 32 | 1 | space 1 | 2 | 9 | 1 | 24 | 307 | claude-fable-5-2 | - **State readout:** `ground` has no probe straight down, so over a 1.5 m block every direction reads null and it looks like you are over empty space. SUCCESS: lit Gust via a shortcut across to the bounce pad platform; the unpredictable sid |
| gust | fable | 3 | yes | 66 | 0 | none | 1 | 18 | 0.8 | 45 | 631 | claude-fable-5-2 | SUCCESS — hardest was the updraft to c2 (timing the gust, then needing a spin plus wall kick to clear the slab edge) and discovering that the purple pad needs a ground pound. ​​ |
| inkwell | astra | 1 | yes | 4 | 1 | inkwell:thistle 1 | 2 | 0 | 0.7 | 6 | 36 | astra | SUCCESS: Landing beside the lamp was the hardest part. My ground pound lit Inkwell just before I hit a thistle. |
| inkwell | astra | 2 | yes | 4 | 1 | inkwell:thistle 1 | 2 | 0 | 0.3 | 5 | 39 | astra | SUCCESS: I lit Inkwell in four moves. The hardest part was the final approach: I touched the lamp just before a thistle caught me. |
| inkwell | astra | 3 | yes | 5 | 1 | inkwell:thistle 1 | 2 | 0 | 0.3 | 6 | 39 | astra | SUCCESS: I lit Inkwell. The hardest part was the final sidestep: I touched the lamp just before a thistle got me. |
| inkwell | fable | 1 | yes | 4 | 0 | none | 1 | 1 | 0.5 | 7 | 95 | claude-fable-5-2 | SUCCESS: hardest part was threading the gap between the two thistles flanking the lamp, which I could only plan from the state numbers. ​​ |
| inkwell | fable | 2 | yes | 4 | 0 | none | 1 | 1 | 0.6 | 6 | 83 | claude-fable-5-2 | The lamp sits on the far side of the tiny planet from the start, with thistles on either side of it. I walked around the planet and came in through the gap between two of them. SUCCESS: hardest part was picking an approach line to the lamp, |
| inkwell | fable | 3 | yes | 6 | 0 | none | 1 | 2 | 0.8 | 6 | 92 | claude-fable-5-2 | SUCCESS: hardest part was the final approach, since the lamp sits in a narrow gap between two thistles and the only way to find a safe line was reading the hazard coordinates, not the camera view. ​​ |
| lodestone | astra | 1 | yes | 17 | 0 | none | 1 | 1 | 0.3 | 16 | 86 | astra | SUCCESS: I lit Lodestone in 17 act calls with no deaths. The hardest part was steering back toward the lamp after the wall kick. |
| lodestone | astra | 2 | yes | 6 | 0 | none | 1 | 1 | 0.9 | 6 | 56 | astra | SUCCESS: Timing the wall kick after the long jump was the hardest part. I landed beside Lodestone and lit it without dying. |
| lodestone | astra | 3 | yes | 8 | 0 | none | 1 | 1 | 2.2 | 7 | 55 | astra | SUCCESS: The hardest part was judging the backflip height. I overshot Lodestone, then lit it with a ground pound. |
| lodestone | fable | 1 | yes | 29 | 0 | none | 1 | 10 | 0.5 | 17 | 239 | claude-fable-5-2 | - **Unclear props:** I couldn't tell what the red hexagons on the rocks or the yellow hexagon on the ground do; walking near the yellow one did nothing. A back flip input (C, then C+Space) right after a turn came out as a long jump instead. |
| lodestone | fable | 2 | yes | 37 | 0 | none | 1 | 14 | 0.4 | 26 | 268 | claude-fable-5-2 | SUCCESS. Hardest part was working out that the yellow hexagon plate has to be ground pounded to switch on the moon's pull: nothing signals it, plain jumps top out at 3 m against an 11.6 m gap, and the glint trail straight up suggests a jump |
| lodestone | fable | 3 | yes | 24 | 0 | none | 1 | 8 | 1.3 | 20 | 200 | claude-fable-5-2 | - **The finish was a fluke:** a jump plus spin overshot the top moon, and a wall kick off its side launched me upward at 8 m/s with no gravity pulling me back. I was 5 m past the lamp and drifting into space when a ground pound dropped me s |
| tick | astra | 1 | yes | 21 | 0 | none | 1 | 6 | 0.4 | 17 | 130 | astra | SUCCESS: Lit Tick in 21 act calls with no deaths. The hardest part was aiming the backflip from the pillar to the first floating platform. |
| tick | astra | 2 | yes | 16 | 0 | none | 1 | 5 | 1.7 | 14 | 98 | astra | SUCCESS: I lit Tick in 16 act calls with no deaths. The hardest part was judging where to land after a high backflip on the tiny, curved planet. |
| tick | astra | 3 | yes | 17 | 0 | none | 1 | 4 | 1.1 | 17 | 103 | astra | SUCCESS. I lit Tick without dying. The hardest part was judging when to spin so I could land on the small platform below the lamp. |
| tick | fable | 1 | yes | 60 | 0 | none | 1 | 29 | 1.2 | 53 | 923 | claude-fable-5-2 | SUCCESS — hardest was working out the route past the fourth teal block: the brown ghost blocks look like the path but never activate, and the real way up is two unhinted backflips, the second with almost no margin. ​​ |
| tick | fable | 2 | yes | 39 | 0 | none | 1 | 22 | 1.5 | 25 | 405 | claude-fable-5-2 | SUCCESS: hardest was working out the layout and that the first slabs are timed; the camera hides most of the climb from the surface. ​​ |
| tick | fable | 3 | yes | 79 | 0 | none | 1 | 55 | 0.3 | 65 | 1358 | claude-fable-5-2 | SUCCESS: hardest was working out that the cyan hexagon needs a ground pound and that the last two climbs need the standing back flip; the 7-second stair timer was the tightest execution. ​​ |
| locket | astra | 1 | yes | 3 | 0 | none | 1 | 0 | 0.3 | 4 | 29 | astra | SUCCESS. The hardest part was spotting the opening on the left. One ground pound through it and a short walk lit Locket in 3 actions with no deaths. |
| locket | astra | 2 | yes | 3 | 0 | none | 1 | 0 | 0.5 | 4 | 32 | astra | SUCCESS: The hardest part was spotting the opening on the left. I dropped through it and walked forward to light Locket. |
| locket | astra | 3 | yes | 3 | 0 | none | 1 | 0 | 0.7 | 4 | 29 | astra | SUCCESS. The hardest part was spotting the opening on the left. I dropped through it, then walked forward to light Locket. |
| locket | fable | 1 | yes | 4 | 0 | none | 1 | 2 | 0.4 | 5 | 52 | claude-fable-5-2 | - **It was very short.** The whole thing took about 1.7 seconds of game time with no jumping. SUCCESS: nothing blocked me; the hardest part was realising the lamp is inside the planet, on the far side of the core from where you land.​​ |
| locket | fable | 2 | yes | 4 | 0 | none | 1 | 1 | 0.2 | 5 | 43 | claude-fable-5-2 | - **Pad under the landing spot:** you land on the `locket-out` pad. A player who jumps on arrival would be launched to Wick before seeing the lamp. SUCCESS: nothing was hard; the only non-obvious part was realising the lamp is inside the pl |
| locket | fable | 3 | yes | 4 | 0 | none | 1 | 2 | 0.3 | 5 | 57 | claude-fable-5-2 | SUCCESS, hardest part was working out that the lamp sits on a tiny core inside the hollow planet and that the hole to the left was the way in. ​​ |
| ewer | astra | 1 | yes | 3 | 0 | none | 1 | 0 | 0.1 | 5 | 32 | astra | SUCCESS: The hardest part was realizing the lamp almost directly beneath my feet was on the far side of the planet. I ran around to it in 3 actions with no deaths. |
| ewer | astra | 2 | yes | 4 | 0 | none | 1 | 1 | 0.3 | 6 | 38 | astra | SUCCESS: I lit Ewer in 4 moves without dying. The hardest part was realizing the lamp directly beneath me was on the far side of the planet. |
| ewer | astra | 3 | yes | 4 | 0 | none | 1 | 1 | 0.8 | 6 | 40 | astra | SUCCESS. I lit Ewer in 4 moves with no deaths. The hardest part was realizing the lamp was on the far side of the planet, then timing the drop onto it. |
| ewer | fable | 1 | yes | 15 | 2 | ewer:sea 2 | 3 | 7 | 0.9 | 14 | 129 | claude-fable-5-2 | SUCCESS: hardest was telling that teal is lethal sea and that the handle is the only safe way off the rim. ​​ |
| ewer | fable | 2 | yes | 7 | 0 | none | 1 | 5 | 0.1 | 7 | 77 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was trusting that walking off the lid would not drop me into space. ​​ |
| ewer | fable | 3 | yes | 5 | 0 | none | 1 | 2 | 0.7 | 7 | 49 | claude-fable-5-2 | SUCCESS: nothing blocked me; the only friction was the misleading `null` ground readings at the rim. ​​ |
| tide | astra | 1 | yes | 9 | 0 | none | 1 | 1 | 0.1 | 8 | 57 | astra | SUCCESS: I lit Tide in 9 moves with no deaths. The hardest part was finding the lamp on the far side of the second globe after landing. |
| tide | astra | 2 | yes | 7 | 0 | none | 1 | 1 | 0.1 | 7 | 48 | astra | SUCCESS. I lit Tide without dying. The hardest part was steering toward the landing spot as gravity shifted midjump. |
| tide | astra | 3 | yes | 7 | 0 | none | 1 | 1 | 0.2 | 9 | 51 | astra | SUCCESS: I lit Tide without dying. The hardest part was steering the long jump as gravity turned me sideways. |
| tide | fable | 1 | yes | 13 | 1 | space 1 | 2 | 3 | 0.2 | 20 | 116 | claude-fable-5-2 | SUCCESS: hardest part was working out that the lamp is on an orbiting moon and that only a back flip from directly beneath it reaches it. ​​ |
| tide | fable | 2 | yes | 9 | 0 | none | 1 | 5 | 0.1 | 9 | 72 | claude-fable-5-2 | SUCCESS: hardest part was realizing the lamp sits on a separate moon reached by jumping off the starting planet, since the state labels both bodies as `tide`. ​​ |
| tide | fable | 3 | yes | 6 | 0 | none | 1 | 5 | 0.5 | 7 | 69 | claude-fable-5-2 | SUCCESS: hardest part was working out that the lamp was on the moon rather than the planet I started on; the jump itself was easy. ​​ |
| hush | astra | 1 | no | 100 | 17 | hush:moth 17 | 18 | 26 | 0 | 949 | 1025 | astra | GAVE UP: I finished 0.1 m from The Hush, but the lamp stayed dark. I couldn’t work out how the moth and the four flowers opened its purple shell. |
| hush | astra | 2 | no | 100 | 9 | space 1, hush:moth 8 | 10 | 33 | 0.1 | 415 | 1077 | astra | GAVE UP: I finished 0.1 m from The Hush, but the lamp stayed dark. I couldn’t tell what to do when the moth stopped to drink at a flower. |
| hush | astra | 3 | no | 100 | 7 | hush:moth 7 | 8 | 44 | 0 | 194 | 1166 | astra | GAVE UP. I stood directly on The Hush at 0.0 m, but it stayed unlit. I couldn’t figure out what the moth and flowers wanted me to do. |
| hush | fable | 1 | no | 79 | 1 | ewer:sea 1 | 2 | 28 | 0 | 140 | 736 | claude-fable-5-2 | I did not find or test a lamp on any other planet, so I can't say whether lamps are broken in general or the Hush lamp is gated behind something elsewhere. GAVE UP: stuck at the lamp itself, standing exactly on "The Hush" at distance 0 neve |
| hush | fable | 2 | no | 92 | 3 | hush:moth 3 | 4 | 43 | 0.1 | 214 | 1138 | claude-fable-5-2 | - **Camera:** the character sits dead centre and hides whatever is straight ahead, and the camera clips inside the crystal when you stand near it. GAVE UP: stuck at the lamp itself. Touching The Hush in every way I could think of never lit  |
| hush | fable | 3 | no | 85 | 0 | none | 1 | 37 | 0.1 | 165 | 952 | claude-fable-5-2 | - **Walking speed is about 4.6 m/s** even though the state reports 4, so I overshot targets several times. GAVE UP: stuck at the Hush lamp itself, which ignores touch while sealed in its crystal and gives no hint of what unlocks it; the har |
