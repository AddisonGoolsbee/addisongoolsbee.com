# Playtest stage9

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| yonder | fable | 0/3 | - | 4 | - |
| yonder | astra | 0/3 | - | 7 | - |
| blink | fable | 3/3 | 40 | 0 | 34 |
| blink | astra | 3/3 | 5 | 0 | 6 |
| spoke | fable | 3/3 | 49 | 0 | 61 |
| spoke | astra | 3/3 | 21 | 0 | 26 |
| dial | fable | 3/3 | 27 | 4 | 29 |
| dial | astra | 3/3 | 23 | 6 | 21 |
| warp | fable | 3/3 | 5 | 0 | 7 |
| warp | astra | 3/3 | 3 | 0 | 5 |
| warp-deep | fable | 3/3 | 7 | 0 | 9 |
| warp-deep | astra | 3/3 | 13 | 1 | 14 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| yonder | astra | 1 | no | 100 | 12 | space 10, rusk:honey 2 | 13 | 22 | 45.1 | 170 | 812 | astra | GAVE UP: I could see Yonder from Hoop, but I never found the flower that would launch me there. |
| yonder | astra | 2 | no | 100 | 7 | space 6, rusk:honey 1 | 8 | 27 | 51.6 | 149 | 825 | astra | GAVE UP: I lit Hoop’s lamp, but I couldn’t work out how to reach Yonder from the gold telescope before my 100 calls ran out. |
| yonder | astra | 3 | no | 100 | 6 | space 6 | 7 | 27 | 42.8 | 144 | 902 | astra | GAVE UP: I lit Hoop’s lamp, but after 100 acts I still couldn’t find a launch to Yonder. My direct jumps fell short. |
| yonder | fable | 1 | no | 98 | 8 | space 8 | 9 | 55 | - | 109 | 2000 | claude-fable-5-2 | - The camera clips under the ring or into the gold object at low pitch. GAVE UP: stuck on Hoop with no way to cross the 37 m to Yonder; the hardest part was working out what the block, gold pillar and yellow ball are for, since none of them |
| yonder | fable | 2 | no | 89 | 4 | space 4 | 5 | 50 | 104.1 | 97 | 1685 | claude-fable-5-2 | - **Friction along the way:** walking over a Cube edge at normal speed flung me into space, so I had to cross edges in short steps. The goal never showed as seen from anywhere, so there was no hint of direction beyond the planet list. GAVE  |
| yonder | fable | 3 | no | 96 | 4 | space 4 | 5 | 51 | - | 145 | 1957 | claude-fable-5-2 | - **Unexplained:** a small rubble pile near the first glint later vanished. A yellow orb flew into the ring's hole and a `thaw:melt` event fired. Nothing told me what either meant. GAVE UP: stuck at the Hoop cannon. The barrel aims with the |
| blink | astra | 1 | yes | 4 | 0 | none | 1 | 0 | 1.9 | 6 | 36 | astra | SUCCESS: I lit Blink’s lamp in 4 moves. The hardest part was lining up the long jump from Sprig while the lamp was still out of sight. |
| blink | astra | 2 | yes | 5 | 0 | none | 1 | 1 | 1.9 | 5 | 40 | astra | SUCCESS: I reached Blink’s lamp without dying. The hardest part was judging when to long jump from Sprig toward such a small planet. |
| blink | astra | 3 | yes | 6 | 0 | none | 1 | 0 | 0.2 | 6 | 38 | astra | SUCCESS: Lining up the long jump from Sprig to Blink was the hardest part. I landed on the first try and circled Blink until I reached the lamp. |
| blink | fable | 1 | yes | 40 | 0 | none | 1 | 6 | 0.1 | 34 | 251 | claude-fable-5-2 | - **A ringed teal orb in the background looks like the target.** It is more eye-catching than the plain cream Blink, and I mistook it for Blink at first. SUCCESS: hardest part was working out when Blink hops, and the first landing not light |
| blink | fable | 2 | yes | 44 | 0 | none | 1 | 3 | 1.1 | 58 | 282 | claude-fable-5-2 | SUCCESS: hardest part was working out why and when Blink hops; the landing itself came from a hop I did not predict, so I could not say how to repeat it on purpose. ​​ |
| blink | fable | 3 | yes | 16 | 0 | none | 1 | 3 | 0.5 | 19 | 102 | claude-fable-5-2 | SUCCESS: hardest was working out that Blink is an orbiting moon you back flip onto, since the goal never showed as seen from Sprig and its hopping is unexplained. ​​ |
| spoke | astra | 1 | yes | 16 | 0 | none | 1 | 5 | 0.4 | 27 | 86 | astra | SUCCESS. The hardest part was timing the jump from the moving train. A midair spin carried me onto the gold platform and lit Spoke’s lamp. |
| spoke | astra | 2 | yes | 21 | 0 | none | 1 | 5 | 0.6 | 25 | 100 | astra | SUCCESS: The hardest part was reaching the lamp above Spoke. I kicked off the platform’s edge, steered back over it, and ground pounded onto the lamp. |
| spoke | astra | 3 | yes | 24 | 0 | none | 1 | 2 | 0.2 | 26 | 105 | astra | SUCCESS: Finding Spoke’s lamp was the hardest part. Once I saw it, I kicked off the wall and ground pounded onto its tiny platform. |
| spoke | fable | 1 | yes | 82 | 0 | none | 1 | 37 | 0.3 | 95 | 847 | claude-fable-5-2 | SUCCESS: hardest part was working out that only a back flip from the tall rear car reaches the ledge, and timing it at the tram's closest pass. ​​ |
| spoke | fable | 2 | yes | 38 | 0 | none | 1 | 16 | 0.2 | 61 | 421 | claude-fable-5-2 | SUCCESS: hardest was timing the back flip off the moving tram roof onto the small ledge, because the lamp is hidden from the roof until you are already airborne. ​​ |
| spoke | fable | 3 | yes | 49 | 0 | none | 1 | 11 | 0.3 | 44 | 302 | claude-fable-5-2 | - **Momentum:** the back flip drops the tram's momentum, so you have to flip just before the ledge. My first test flip left me behind on the track and I had to chase the train down. SUCCESS: hardest part was timing the back flip off the mov |
| dial | astra | 1 | yes | 27 | 7 | dial:void 7 | 8 | 11 | 0.3 | 25 | 173 | astra | SUCCESS: I lit Dial’s lamp. The hardest part was realizing I had to wait for the blue bridges to turn solid before crossing the black trenches. |
| dial | astra | 2 | yes | 23 | 6 | dial:void 6 | 7 | 13 | 0.2 | 21 | 180 | astra | SUCCESS: I lit Dial’s lamp. The hardest part was spotting the bright blue bridges and lining up to cross the black trenches. |
| dial | astra | 3 | yes | 21 | 5 | dial:void 5 | 6 | 8 | 0 | 21 | 167 | astra | SUCCESS: I lit Dial’s lamp. The hardest part was spotting the second cyan bridge and lining up with it between the black trenches. |
| dial | fable | 1 | yes | 22 | 3 | dial:void 3 | 4 | 14 | 0.3 | 25 | 215 | claude-fable-5-2 | SUCCESS: hardest part was recognising the translucent cyan slabs as the only safe crossings over the trench rings. ​​ |
| dial | fable | 2 | yes | 27 | 4 | dial:void 4 | 5 | 19 | 0 | 29 | 319 | claude-fable-5-2 | SUCCESS — hardest part was working out that the translucent slabs over the trenches are walkable planks, since jumping the trench and walking under a plank both kill you. ​​ |
| dial | fable | 3 | yes | 42 | 5 | dial:void 5 | 6 | 36 | 0.1 | 59 | 449 | claude-fable-5-2 | SUCCESS — hardest part was discovering that the pale strips are bridges that only turn solid in shadow; the state gives no hint, so it cost 5 deaths and most of the screenshots. ​​ |
| warp | astra | 1 | yes | 6 | 0 | none | 1 | 1 | 1 | 7 | 43 | astra | SUCCESS: The hardest part was lining up the jump through the gold ring on Sprig. |
| warp | astra | 2 | yes | 3 | 0 | none | 1 | 0 | 1.7 | 5 | 32 | astra | SUCCESS: The hardest part was spotting the lamp around Sprig’s curve. Once it came into view, I turned left and jumped into it. |
| warp | astra | 3 | yes | 3 | 0 | none | 1 | 0 | 2.9 | 5 | 32 | astra | SUCCESS: The hardest part was spotting the Ring road lamp around Sprig’s curve. I turned left and reached it in 3 moves. |
| warp | fable | 1 | yes | 6 | 0 | none | 1 | 4 | 3 | 7 | 64 | claude-fable-5-2 | - **Noise:** `blink:hop` events fired repeatedly while I was on Sprig, with no visible link to this goal. SUCCESS: hardest was locating the hoop, since the glint trail points away from it and the goal stays hidden behind the planet.​​ |
| warp | fable | 2 | yes | 5 | 0 | none | 1 | 3 | 3.2 | 7 | 56 | claude-fable-5-2 | SUCCESS: nothing blocked me; the only friction was that nothing at the spawn points at the ring. ​​ |
| warp | fable | 3 | yes | 3 | 0 | none | 1 | 2 | 1.6 | 7 | 41 | claude-fable-5-2 | SUCCESS. Nothing got stuck; the only unclear part was that the goal is hidden (`"seen": false`) at spawn, so you have to walk the glint trail a few metres before the ring shows up. ​​ |
| warp-deep | astra | 1 | yes | 13 | 1 | space 1 | 2 | 3 | 0.4 | 14 | 71 | astra | SUCCESS. The hardest part was lining up the jump from Gust’s curved surface into the Deep ring. It warped me to Locket. |
| warp-deep | astra | 2 | yes | 10 | 0 | none | 1 | 3 | 1 | 10 | 66 | astra | SUCCESS: I jumped through Deep ring on Gust and warped to Locket. The hardest part was spotting the ring from the floating bridge. |
| warp-deep | astra | 3 | yes | 19 | 1 | space 1 | 2 | 4 | 0.8 | 28 | 92 | astra | SUCCESS. Lining up the jump through Deep ring was the hardest part. It warped me from Gust to Locket. |
| warp-deep | fable | 1 | yes | 7 | 0 | none | 1 | 4 | 3.2 | 13 | 66 | claude-fable-5-2 | SUCCESS: hardest part was locating the ring, since it starts hidden on the opposite side of Gust with no cue pointing to it. ​​ |
| warp-deep | fable | 2 | yes | 7 | 0 | none | 1 | 3 | 3 | 9 | 51 | claude-fable-5-2 | SUCCESS: the hardest part was locating the ring, since the goal is hidden behind the planet from the start. ​​ |
| warp-deep | fable | 3 | yes | 4 | 0 | none | 1 | 3 | 1.6 | 7 | 50 | claude-fable-5-2 | SUCCESS: nothing was hard; the only unknown was finding the ring hidden behind the planet's curve. ​​ |
