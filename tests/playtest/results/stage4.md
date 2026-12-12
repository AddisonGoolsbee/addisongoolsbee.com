# Playtest stage4

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| inkwell | fable | 3/3 | 7 | 0 | 7 |
| inkwell | astra | 3/3 | 4 | 0 | 6 |
| hush | fable | 0/3 | - | 1 | - |
| hush | astra | 0/3 | - | 1 | - |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| inkwell | astra | 1 | yes | 4 | 0 | none | 1 | 0 | 0.3 | 6 | 34 | astra | SUCCESS: I lit Inkwell in 4 moves with no deaths. The hardest part was spotting the thistle on the direct path and walking around it. |
| inkwell | astra | 2 | yes | 6 | 0 | none | 1 | 0 | 0.3 | 9 | 38 | astra | SUCCESS: Lit Inkwell in 6 moves without dying. The hardest part was steering back after my jump over the thistles carried me into Lodestone’s gravity. |
| inkwell | astra | 3 | yes | 4 | 0 | none | 1 | 0 | 1 | 6 | 32 | astra | SUCCESS: I lit Inkwell in 4 moves without dying. The hardest part was timing the ground pound to land by the lamp after jumping over the thistle. |
| inkwell | fable | 1 | yes | 7 | 0 | none | 1 | 3 | 0.8 | 7 | 80 | claude-fable-5-2 | SUCCESS: hardest part was locating the lamp with no direction cue while thistles only appear a couple of metres ahead. ​​ |
| inkwell | fable | 2 | yes | 5 | 0 | none | 1 | 2 | 1 | 6 | 47 | claude-fable-5-2 | SUCCESS: the hardest part was picking a direction with the lamp hidden behind the planet and thistles only visible up close. ​​ |
| inkwell | fable | 3 | yes | 11 | 0 | none | 1 | 3 | 0.3 | 8 | 84 | claude-fable-5-2 | SUCCESS: hardest part was locating the lamp with no direction hint while it was hidden behind the planet. ​​ |
| hush | astra | 1 | no | 100 | 1 | hush:moth 1 | 2 | 19 | 1.2 | 179 | 763 | astra | GAVE UP: The purple crystal stopped me 1.2 m from The Hush. I could stand on top, but spins and ground pounds never lit the lamp. |
| hush | astra | 2 | no | 100 | 1 | hush:moth 1 | 2 | 8 | 1.2 | 130 | 465 | astra | GAVE UP: The purple crystal blocked me 1.2 m from the lamp on every side. Standing on top put me 2.2 m above it, and a ground pound didn’t light it. |
| hush | astra | 3 | no | 100 | 2 | hush:moth 2 | 3 | 19 | 1.2 | 162 | 712 | astra | GAVE UP: The purple crystal stopped me 1.2 m from the lamp. I could land on top, but neither spinning nor ground pounding lit it. |
| hush | fable | 1 | no | 99 | 2 | hush:moth 2 | 3 | 36 | 1.2 | 90 | 1010 | claude-fable-5-2 | - The stalk flowers have no collision and don't react to a spin or pound when the moth isn't on them, so they read as decoration until you happen to see the moth land. GAVE UP: stuck at the crystal around the lamp, which holds you 1.2 m awa |
| hush | fable | 2 | no | 100 | 0 | none | 1 | 16 | 1.2 | 167 | 1135 | claude-fable-5-2 | - **Floatiness:** the long jump and wall kick send you 3–5 m up on a planet of 7 m radius, which makes them hard to aim. GAVE UP: stuck at the lamp itself; its crystal blocks you 1.2 m out on every side and 2.2 m above, and touching it neve |
| hush | fable | 3 | no | 93 | 1 | hush:moth 1 | 2 | 30 | 1.2 | 163 | 1325 | claude-fable-5-2 |   - The moth flips between active and inactive with no pattern I could read. GAVE UP: stuck at the lamp itself, which sits inside a solid crystal that keeps me 1.2 m away on the ground and 2.1 m away on top, and nothing I did to the crystal |
