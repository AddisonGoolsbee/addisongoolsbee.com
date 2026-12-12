# Playtest stage7

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| ewer | fable | 3/3 | 20 | 2 | 28 |
| ewer | astra | 3/3 | 15 | 2 | 17 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ewer | astra | 1 | yes | 6 | 0 | none | 1 | 1 | 0.4 | 7 | 51 | astra | SUCCESS: Lit Ewer in 6 moves with no deaths. The hardest part was finding the lamp while the planet’s curve hid it. |
| ewer | astra | 2 | yes | 17 | 2 | ewer:sea 1, space 1 | 3 | 2 | 0.2 | 18 | 87 | astra | SUCCESS: I lit Ewer. The hardest part was timing the ground pound to land on the checkpoint without hitting the sea. |
| ewer | astra | 3 | yes | 15 | 2 | ewer:sea 2 | 3 | 1 | 0.2 | 17 | 85 | astra | SUCCESS: I lit Ewer. The hardest part was timing the ground pound after the long jump so I landed on the lamp without hitting the sea. |
| ewer | fable | 1 | yes | 20 | 2 | ewer:sea 2 | 3 | 8 | 1.4 | 28 | 216 | claude-fable-5-2 | SUCCESS: hardest was locating the lamp, since it never reported as seen and the tide's sweep had to be inferred from the numbers. ​​ |
| ewer | fable | 2 | yes | 13 | 1 | ewer:sea 1 | 2 | 4 | 0.1 | 17 | 161 | claude-fable-5-2 | - **The run itself:** once I knew the timing it was easy. I waited for the lamp's side to go dry, walked off the rim toward it, and reached it in about 2 s of a roughly 5 s window. SUCCESS: hardest part was working out that the sea circles  |
| ewer | fable | 3 | yes | 42 | 2 | ewer:sea 2 | 3 | 24 | 0.5 | 38 | 507 | claude-fable-5-2 | SUCCESS: hardest part was locating the dark lamp on the far side of the body and realising the tide there runs opposite to the handle side. ​​ |
