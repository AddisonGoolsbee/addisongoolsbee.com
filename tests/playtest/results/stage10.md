# Playtest stage10

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| yonder | fable | 3/3 | 35 | 1 | 35 |
| yonder | astra | 2/3 | 77 | 5 | 149 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| yonder | astra | 1 | yes | 87 | 5 | space 5 | 6 | 10 | 3.1 | 163 | 536 | astra | SUCCESS: The hardest part was recognizing the gold post on Hoop as a cannon. Aiming it 55° up toward Yonder and jumping from its base got me there. |
| yonder | astra | 2 | no | 25 | 3 | space 3 | 4 | 5 | 44.3 | 64 | 188 | astra | GAVE UP. I jumped on Wick’s card flower and landed on the website’s home page. The CLI stopped accepting moves, so I couldn’t get back to Yonder. |
| yonder | astra | 3 | yes | 77 | 6 | space 6 | 7 | 12 | 0.6 | 149 | 409 | astra | SUCCESS: I lit Yonder’s lamp. The hardest part was aiming the cannon on Hoop’s rim: 53° sent me low, 57° sent me high, and 55° got me there. |
| yonder | fable | 1 | yes | 35 | 0 | none | 1 | 18 | 1.4 | 35 | 411 | claude-fable-5-2 | - **The seat is easy to miss.** It is a 0.5 m step that the ground probes mostly miss, and it took me four hops to get back onto it. SUCCESS: hardest part was working out that the seat cannon aims with the camera, so you must pitch up at Yo |
| yonder | fable | 2 | yes | 30 | 1 | space 1 | 2 | 10 | 0.6 | 28 | 262 | claude-fable-5-2 | - **Jumping onto the seat does not arm it:** my first jump from the seat, after jumping onto it to grab the glint, did not fire. It tossed me 2.5 m back and turned me 90° with only `jump` and `land` events. Walking onto the seat and then ju |
| yonder | fable | 3 | yes | 35 | 2 | space 2 | 3 | 9 | 1.1 | 40 | 325 | claude-fable-5-2 | - **Missing costs a lot.** Each miss is around 8 seconds of drifting before the respawn. SUCCESS: hardest part was discovering that the cannon fires along the camera direction and aiming it steeply enough at a small planet I couldn't see fr |
