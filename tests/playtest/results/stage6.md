# Playtest stage6

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| locket | fable | 3/3 | 5 | 0 | 6 |
| locket | astra | 3/3 | 4 | 0 | 5 |
| ewer | fable | 3/3 | 5 | 0 | 6 |
| ewer | astra | 3/3 | 4 | 0 | 5 |
| tide | fable | 3/3 | 14 | 0 | 9 |
| tide | astra | 3/3 | 11 | 1 | 12 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| locket | astra | 1 | yes | 4 | 0 | none | 1 | 1 | 0.2 | 5 | 38 | astra | SUCCESS: Finding the opening in the shell was the hardest part. I dropped through it and walked around the inner sphere to light Locket. |
| locket | astra | 2 | yes | 3 | 0 | none | 1 | 1 | 0.7 | 5 | 36 | astra | SUCCESS: The trickiest part was spotting the opening on the left. I dropped through and walked left again to light Locket. |
| locket | astra | 3 | yes | 4 | 0 | none | 1 | 1 | 0.3 | 5 | 38 | astra | SUCCESS: The hardest part was spotting the opening to my left and realizing I could drop through it to reach the lamp. |
| locket | fable | 1 | yes | 5 | 0 | none | 1 | 3 | 0.8 | 6 | 57 | claude-fable-5-2 | - The camera clips into the shell wall inside the hollow, so the look-down screenshot was hard to read. SUCCESS: nothing blocked me; the hardest part was working out that the lamp sits on a small core inside the hollow planet and is reached |
| locket | fable | 2 | yes | 4 | 0 | none | 1 | 3 | 0.1 | 7 | 56 | claude-fable-5-2 | SUCCESS: nothing blocked me; the hardest part was trusting that the hole, which reads as open space, was the way in. ​​ |
| locket | fable | 3 | yes | 7 | 0 | none | 1 | 2 | 0.3 | 5 | 69 | claude-fable-5-2 | SUCCESS: nothing blocked me; the only real puzzle was spotting that the lamp is inside the hollow planet, reached through the gap in the shell. ​​ |
| ewer | astra | 1 | yes | 4 | 0 | none | 1 | 1 | 0.2 | 5 | 39 | astra | SUCCESS. I lit Ewer in four actions without dying. The hardest part was timing the ground pound to land beside the lamp before I drifted into space. |
| ewer | astra | 2 | yes | 4 | 0 | none | 1 | 1 | 0.7 | 5 | 41 | astra | SUCCESS: The hardest part was timing the ground pound to land on Ewer’s lamp as my jump carried me into space. |
| ewer | astra | 3 | yes | 4 | 0 | none | 1 | 1 | 0.3 | 5 | 42 | astra | SUCCESS: I lit Ewer in 4 moves with no deaths. The hardest part was timing the ground pound to land near the lamp as I drifted into space. |
| ewer | fable | 1 | yes | 5 | 0 | none | 1 | 2 | 1.1 | 5 | 54 | claude-fable-5-2 | - The route sits right next to the `ewer-home` flower pad, so a careless jump at the start could launch you off the planet. SUCCESS: nothing blocked me; the hardest part was working out where the lamp was, since it is hidden at the start.​​ |
| ewer | fable | 2 | yes | 5 | 0 | none | 1 | 5 | 2.9 | 6 | 72 | claude-fable-5-2 | - **Short.** The lamp is about 5 m from arrival and needs one jump over a 1.8 m ledge; no hazard came into play. SUCCESS: hardest part was finding the lamp, since it is hidden behind the handle from the start and from the rim next to it.​​ |
| ewer | fable | 3 | yes | 6 | 0 | none | 1 | 6 | 1 | 6 | 96 | claude-fable-5-2 | - **The jump is floaty.** A roughly 650 ms Space hold left me still 2.7 m up after 1.35 s, and that hang time let me steer onto the handle in mid air. SUCCESS: hardest part was spotting the lamp from the start, since it is hidden behind the |
| tide | astra | 1 | yes | 11 | 0 | none | 1 | 2 | 0.1 | 11 | 62 | astra | SUCCESS: I lit Tide without dying. The hardest part was lining up the ground pound so I landed inside the ring of thistles. |
| tide | astra | 2 | yes | 11 | 1 | tide:thistle 1 | 2 | 2 | 0.2 | 12 | 68 | astra | SUCCESS. The hardest part was spotting the gap in the thistle ring. I followed the glint through it and touched Tide’s lamp. |
| tide | astra | 3 | yes | 32 | 3 | tide:thistle 3 | 4 | 2 | 0.6 | 31 | 125 | astra | SUCCESS: The hardest part was clearing the ring of thistles and timing the ground pound to land on Tide’s lamp. |
| tide | fable | 1 | yes | 18 | 0 | none | 1 | 8 | 0.2 | 11 | 168 | claude-fable-5-2 | - **The thistle ring was fair once I was on the moon.** The one lane is about 2.6 m wide, a glint sits in it, and the hazard list made the gap easy to find. The lamp only became visible once I was already inside the gap. SUCCESS. Hardest pa |
| tide | fable | 2 | yes | 14 | 0 | none | 1 | 6 | 0.2 | 9 | 232 | claude-fable-5-2 | SUCCESS: hardest was working out that the lamp is on the far pole of the separate moonlet, behind the thistle ring, and locating the single gap while the goal was still unseen. ​​ |
| tide | fable | 3 | yes | 10 | 0 | none | 1 | 5 | 0.8 | 8 | 101 | claude-fable-5-2 | SUCCESS: hardest part was realising the lamp sits on the unlisted moon rather than the starting ball. ​​ |
