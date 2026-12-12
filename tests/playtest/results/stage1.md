# Playtest stage1

Base http://127.0.0.1:4470, 3 runs per model per challenge, 80 act calls, 15 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| sprig | fable | 3/3 | 8 | 0 | 10 |
| sprig | astra | 3/3 | 5 | 0 | 7 |
| pebbles | fable | 3/3 | 11 | 0 | 11 |
| pebbles | astra | 3/3 | 6 | 0 | 6 |
| puffball | fable | 3/3 | 26 | 2 | 17 |
| puffball | astra | 3/3 | 11 | 1 | 10 |
| orrery | fable | 3/3 | 9 | 0 | 8 |
| orrery | astra | 3/3 | 11 | 0 | 8 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sprig | astra | 1 | yes | 12 | 0 | none | 1 | 1 | 0 | 19 | 60 | astra | SUCCESS: The hardest part was getting onto Sprig’s cage without jumping from the nearby flower pad. A ground pound through the cage lit the lamp. |
| sprig | astra | 2 | yes | 4 | 0 | none | 1 | 1 | 0.1 | 6 | 38 | astra | SUCCESS: The hardest part was figuring out that a ground pound from the top of the wooden cage would break it and light Sprig. |
| sprig | astra | 3 | yes | 5 | 0 | none | 1 | 2 | 0.3 | 7 | 46 | astra | SUCCESS: The hardest part was figuring out the wooden cage. I jumped onto it, then ground pounded through it to light Sprig. |
| sprig | fable | 1 | yes | 8 | 0 | none | 1 | 1 | 0.1 | 10 | 63 | claude-fable-5-2 | SUCCESS: hardest part was working out that the lamp is caged in a crate that has to be ground pounded from above. ​​ |
| sprig | fable | 2 | yes | 10 | 0 | none | 1 | 2 | 0.8 | 15 | 81 | claude-fable-5-2 | - **The return trip was easy.** The return pad on The Pebbles is 1.6 m from where you land and drops you right beside the lamp. SUCCESS: hardest part was working out that the crate around the lamp needs a ground pound from above, with the l |
| sprig | fable | 3 | yes | 6 | 0 | none | 1 | 1 | 0.4 | 9 | 53 | claude-fable-5-2 | The lamp sits inside a wooden crate, which the state JSON never mentions. It only showed a wall 0.5 m ahead with the lamp 0.8 m away, so walking into it did nothing and I needed the screenshot to see why. A ground pound from the crate's top |
| pebbles | astra | 1 | yes | 6 | 0 | none | 1 | 1 | 0.9 | 6 | 50 | astra | SUCCESS: Lit The Pebbles without dying. The hardest part was timing the ground pound so I landed on the lamp. |
| pebbles | astra | 2 | yes | 6 | 0 | none | 1 | 0 | 0.9 | 6 | 39 | astra | SUCCESS: I lit The Pebbles in 6 moves with no deaths. The hardest part was timing the ground pound before I sailed past the lamp. |
| pebbles | astra | 3 | yes | 6 | 0 | none | 1 | 0 | 0.9 | 6 | 40 | astra | SUCCESS: I lit The Pebbles without dying. The hardest part was braking in midair after I overshot the lamp. |
| pebbles | fable | 1 | yes | 8 | 0 | none | 1 | 3 | 0.8 | 9 | 70 | claude-fable-5-2 | - **Frame rotation mid-flight:** "up" swings as you pass between pebbles, so the goal's `above` flipped from +1.7 to −2.1 in one step. The nearest planet also switched to Puffball just before landing, which was briefly confusing. SUCCESS: h |
| pebbles | fable | 2 | yes | 11 | 0 | none | 1 | 4 | 0.2 | 11 | 95 | claude-fable-5-2 | SUCCESS: hardest part was re-orienting after each pebble's gravity flipped my frame; nothing blocked me. ​​ |
| pebbles | fable | 3 | yes | 14 | 0 | none | 1 | 5 | 0.2 | 11 | 129 | claude-fable-5-2 | - **Glints:** I collected 1 and missed the rest; the floaty jump overshoots the ones sitting in the gaps. SUCCESS: hardest was working out that the thistle pebble has to be cleared in one high running jump, then steering in mid air onto the |
| puffball | astra | 1 | yes | 11 | 1 | puffball:thistle 1 | 2 | 1 | 0.5 | 10 | 61 | astra | SUCCESS: I lit Puffball. The hardest part was timing the midair spin to land beside the lamp without drifting past it. |
| puffball | astra | 2 | yes | 9 | 0 | none | 1 | 3 | 0.4 | 9 | 60 | astra | SUCCESS: I lit Puffball without dying. The hardest part was steering sideways off the mushroom bounce to land beside the lamp. |
| puffball | astra | 3 | yes | 16 | 2 | puffball:thistle 2 | 3 | 2 | 0.6 | 14 | 70 | astra | SUCCESS: Getting above Puffball’s lamp was the hardest part. A high backflip and a midair spin gave me enough height to ground pound onto its platform and light it. |
| puffball | fable | 1 | yes | 26 | 4 | puffball:thistle 3, space 1 | 5 | 11 | 0.2 | 25 | 428 | claude-fable-5-2 | SUCCESS: hardest part was working out that the platform is only reachable by bouncing off the lantern mushroom, air-running above it and ground pounding down, since bounces otherwise carry you off into space. ​​ |
| puffball | fable | 2 | yes | 21 | 1 | puffball:thistle 1 | 2 | 9 | 0.9 | 13 | 221 | claude-fable-5-2 | - **Camera:** the character blocks the view of whatever is directly ahead, which made the mushrooms and thistles hard to read up close. SUCCESS: hardest part was controlling the boost, which flings you far past the lamp in near-zero gravity |
| puffball | fable | 3 | yes | 34 | 2 | space 1, puffball:thistle 1 | 3 | 9 | 0.3 | 17 | 425 | claude-fable-5-2 | SUCCESS: hardest part was the mushroom bounce, which exceeds what the planet's gravity can pull back, so any bounce not ended with a ground pound sends you into space, and judging where you are over a tiny planet from high up is unreliable. |
| orrery | astra | 1 | yes | 7 | 0 | none | 1 | 1 | 1.2 | 6 | 45 | astra | SUCCESS: I lit The Orrery with no deaths. The hardest part was steering the long jump from the checkpoint to the lamp. |
| orrery | astra | 2 | yes | 11 | 0 | none | 1 | 1 | 0.4 | 8 | 55 | astra | SUCCESS: I lit The Orrery without dying. The hardest part was lining up the ground pound from 9 metres above the lamp. |
| orrery | astra | 3 | yes | 14 | 0 | none | 1 | 1 | 1.4 | 13 | 61 | astra | SUCCESS: I lit The Orrery without dying. The hardest part was judging the final jump as the platform moved beneath me. |
| orrery | fable | 1 | yes | 9 | 0 | none | 1 | 3 | 0.4 | 8 | 77 | claude-fable-5-2 | SUCCESS: the hardest part was the slow, drifting descent onto the lamp sphere, where air control felt unresponsive until I faced the lamp directly. ​​ |
| orrery | fable | 2 | yes | 7 | 0 | none | 1 | 3 | 0.3 | 7 | 71 | claude-fable-5-2 | - **Glints were off the natural path.** I collected 0 while taking the direct route. SUCCESS: hardest was the last hop onto the gold moon, where a normal jump overshoots and the exit flower pad sits right under the approach.​​ |
| orrery | fable | 3 | yes | 24 | 0 | none | 1 | 7 | 0.6 | 17 | 190 | claude-fable-5-2 | - **Lantern c1 lit unexpectedly.** It triggered mid-pound as I fell past it, and I never worked out which body it was on. SUCCESS: hardest was the final jump from the cream moon to the lamp moon, which needed a jump plus spin and air steeri |
