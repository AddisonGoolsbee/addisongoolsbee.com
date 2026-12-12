# Playtest stage8

Base http://127.0.0.1:4473, 3 runs per model per challenge, 100 act calls, 20 min cap.

## Summary

| challenge | model | lit | median acts to light | median deaths | median sim s |
|---|---|---|---|---|---|
| divot | fable | 0/3 | - | 0 | - |
| divot | astra | 3/3 | 42 | 0 | 85 |
| yonder | fable | 0/3 | - | 3 | - |
| yonder | astra | 0/3 | - | 5 | - |
| warp | fable | 3/3 | 2 | 0 | 5 |
| warp | astra | 3/3 | 2 | 0 | 4 |
| warp-deep | fable | 3/3 | 6 | 0 | 6 |
| warp-deep | astra | 3/3 | 4 | 0 | 5 |
| crumble | fable | 3/3 | 18 | 0 | 23 |
| crumble | astra | 3/3 | 15 | 0 | 18 |
| blink | fable | 3/3 | 19 | 0 | 23 |
| blink | astra | 3/3 | 4 | 0 | 5 |
| thaw | fable | 3/3 | 15 | 0 | 61 |
| thaw | astra | 3/3 | 8 | 0 | 63 |
| spoke | fable | 3/3 | 43 | 0 | 57 |
| spoke | astra | 3/3 | 26 | 0 | 25 |
| dial | fable | 3/3 | 29 | 5 | 29 |
| dial | astra | 3/3 | 19 | 5 | 18 |
| squall | fable | 3/3 | 29 | 1 | 33 |
| squall | astra | 3/3 | 19 | 3 | 26 |
| orrery | fable | 3/3 | 23 | 0 | 26 |
| orrery | astra | 3/3 | 23 | 1 | 27 |
| tide | fable | 3/3 | 27 | 0 | 21 |
| tide | astra | 3/3 | 14 | 1 | 13 |
| ewer | fable | 3/3 | 21 | 1 | 18 |
| ewer | astra | 3/3 | 15 | 2 | 17 |

## Runs

| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| divot | astra | 1 | yes | 53 | 0 | none | 1 | 35 | 0.1 | 121 | 715 | astra | SUCCESS: I sank the ball in all three cups and lit Divot. The hardest part was lining up the last putt while the cup was over the horizon. |
| divot | astra | 2 | yes | 42 | 0 | none | 1 | 30 | 0.2 | 85 | 581 | astra | SUCCESS. I sank the ball in all three cups and lit Divot’s lamp. The hardest part was lining up each putt when the flag was over the horizon. |
| divot | astra | 3 | yes | 37 | 0 | none | 1 | 23 | 0.1 | 75 | 523 | astra | SUCCESS. I rolled the ball into all three cups and earned `piece:divot`. The hardest part was lining up the last putt around the planet’s curve. Crouching gave me enough control. |
| divot | fable | 1 | no | 80 | 0 | none | 1 | 55 | 0.1 | 117 | 1235 | claude-fable-5-2 | GAVE UP: stuck on the third cup, because finding and lining up the ball depends entirely on screenshots and they ran out after a missed putt. ​​ |
| divot | fable | 2 | no | 100 | 0 | none | 1 | 55 | 0 | 268 | 1289 | claude-fable-5-2 | GAVE UP: stuck on the last cup (the goal cup, opposite the tee behind the flower pad); the hardest part was aiming short putts when the ball's position is only visible in screenshots and a slightly off-centre touch sends it wide. ​​ |
| divot | fable | 3 | no | 63 | 0 | none | 1 | 55 | 0.2 | 112 | 1304 | claude-fable-5-2 | - **Distances near the horizon are hard to read.** With the camera pitched down (it clamps at -69), the ball sitting on the limb looked about 1 m away when it was 2.5 m or more. GAVE UP: stuck on the second cup. Hardest part was aiming and  |
| yonder | astra | 1 | no | 29 | 3 | rusk:honey 1, space 2 | 4 | 3 | 54.7 | 50 | 177 | astra | GAVE UP: I saw Yonder’s lamp from Lull, but Wick’s ring flower took me to the Projects screen. The game stopped accepting movement commands there. |
| yonder | astra | 2 | no | 100 | 5 | space 5 | 6 | 31 | 50.3 | 3228 | 1187 | astra | GAVE UP: I could see Yonder’s flower through the telescope on Hoop, but I couldn’t figure out how to reach it. |
| yonder | astra | 3 | no | 100 | 10 | space 7, rusk:honey 1, dial:void 2 | 11 | 25 | 44.1 | 165 | 786 | astra | GAVE UP. I could see Yonder from Lull, but my long jump fell short. I never found a flower that launched me there and ran out of acts on Dial. |
| yonder | fable | 1 | no | 96 | 3 | space 3 | 4 | 53 | - | 80 | 2357 | claude-fable-5-2 | - **Where I ended up:** running off Hoop's edge dropped me onto Dial. Its only pad, dial-home, flew me to Wick rather than back to Hoop. Wick has no Yonder pad either. Its wick-lull pad sits 6.4 m up the lighthouse and I ran out before clim |
| yonder | fable | 2 | no | 49 | 3 | space 3 | 4 | 19 | 86.8 | 43 | 782 | claude-fable-5-2 | GAVE UP: stuck on Hoop with no visible route to Yonder (no bloom, drift kills at about 14 m), then lost the session to the `wick-card` bloom; the hardest part was that nothing on Hoop points at how Yonder is reached. ​​ |
| yonder | fable | 3 | no | 92 | 6 | space 6 | 7 | 53 | - | 91 | 2463 | claude-fable-5-2 | - **The event feed is misleading.** `blink:hop` fires about four times a second and `thaw:melt` fired once on Hoop; `blink` and `thaw` are also the names of other planets, so the events appear to come from those. I spent many acts treating  |
| warp | astra | 1 | yes | 2 | 0 | none | 1 | 0 | 1.4 | 4 | 30 | astra | SUCCESS: The tricky part was spotting that the ring was overhead. I followed the glints, jumped through it, and warped to Lodestone. |
| warp | astra | 2 | yes | 2 | 0 | none | 1 | 0 | 1.7 | 4 | 32 | astra | SUCCESS: The hardest part was spotting that the ring floated just above Sprig. I jumped through it and landed the warp to Lodestone. |
| warp | astra | 3 | yes | 10 | 0 | none | 1 | 2 | 0.9 | 8 | 58 | astra | SUCCESS: Lining up with the ring on Sprig was the hardest part. I backed through it and warped to Lodestone, completing Ring road. |
| warp | fable | 1 | yes | 2 | 0 | none | 1 | 1 | 3.6 | 4 | 33 | claude-fable-5-2 | One oddity: after the warp the state reads `"planet": "lodestone"` but `"standingOn": "sprig"`. SUCCESS: nothing was hard; the ring was visible from the start and the glints led straight into it.​​ |
| warp | fable | 2 | yes | 2 | 0 | none | 1 | 2 | 2.8 | 5 | 41 | claude-fable-5-2 | The glint trail from the spawn points straight at the hoop, so the objective was obvious once I walked a few steps. One thing a player might trip on: the name "Ring road" and the big teal ring around the neighbouring planet in the first vie |
| warp | fable | 3 | yes | 3 | 0 | none | 1 | 1 | 1.6 | 5 | 38 | claude-fable-5-2 | Finished "Ring road" in 3 acts: followed the glint trail about 5 m from spawn to the ring on Sprig, then jumped up into it, which warped me to Lodestone and reported `"done": true`. SUCCESS: nothing was hard; the only non-obvious bit was th |
| warp-deep | astra | 1 | yes | 5 | 0 | none | 1 | 1 | 1.3 | 5 | 43 | astra | SUCCESS: The hardest part was lining up the jump through the Deep ring on Gust. It warped me to Locket with no deaths. |
| warp-deep | astra | 2 | yes | 2 | 0 | none | 1 | 0 | 2.1 | 4 | 28 | astra | SUCCESS: The hardest part was spotting Deep ring behind me and to the right. I ran into it and warped from Gust to Locket in two moves. |
| warp-deep | astra | 3 | yes | 4 | 0 | none | 1 | 1 | 0.9 | 5 | 36 | astra | SUCCESS: The hardest part was lining up with the ring behind me on Gust. Walking through it warped me to Locket and completed Deep ring in 4 moves with no deaths. |
| warp-deep | fable | 1 | yes | 3 | 0 | none | 1 | 1 | 1.7 | 5 | 31 | claude-fable-5-2 | Nothing was hard. The only friction is that the ring starts behind you and off-screen, so it took one screenshot to see what the goal was. SUCCESS: no sticking point; the hardest part was just spotting that the goal was a ring behind the st |
| warp-deep | fable | 2 | yes | 6 | 0 | none | 1 | 2 | 1.7 | 6 | 49 | claude-fable-5-2 | - Repeated `blink:hop` events fired the whole time with nothing visible to explain them. SUCCESS: hardest part was judging jump height in Gust's low gravity, where a normal jump overshoots the ring.​​ |
| warp-deep | fable | 3 | yes | 17 | 1 | space 1 | 2 | 5 | 0.1 | 16 | 164 | claude-fable-5-2 | SUCCESS. The hardest part was that the ring is one-way and nothing says so: it floats 1.6 m up, I crossed it the other way through the centre with no effect, and only the opposite direction fired. Also, a held running jump on tiny Gust carr |
| crumble | astra | 1 | yes | 15 | 0 | none | 1 | 1 | 0.4 | 20 | 62 | astra | SUCCESS: The hardest part was spotting the lamp beneath the surface. I stood above it and let the ground crumble, dropping me onto it. |
| crumble | astra | 2 | yes | 10 | 0 | none | 1 | 2 | 0.4 | 12 | 61 | astra | SUCCESS: The hardest part was realizing I had to stand still and let the ground crumble. Once I dropped through, I could see the lamp and reach it. |
| crumble | astra | 3 | yes | 15 | 0 | none | 1 | 1 | 0.4 | 18 | 62 | astra | SUCCESS: The hardest part was finding the lamp under the crust. Once I stood above it and let the ground crumble, I dropped beside it and lit it. |
| crumble | fable | 1 | yes | 14 | 0 | none | 1 | 8 | 0.3 | 20 | 171 | claude-fable-5-2 | - **`blink:hop` fires constantly.** It appeared in almost every event list, but no creature showed in the state or the shots. SUCCESS: hardest part was working out that the lamp is inside the shell, since nothing shows it until a tile falls |
| crumble | fable | 2 | yes | 22 | 2 | crumble:magma 2 | 3 | 18 | 0.5 | 30 | 281 | claude-fable-5-2 | SUCCESS: hardest part was discovering the lamp is hidden inside the shell near the core, since nothing on the surface hints at it. ​​ |
| crumble | fable | 3 | yes | 18 | 0 | none | 1 | 10 | 0.2 | 23 | 152 | claude-fable-5-2 | SUCCESS: hardest part was working out that the lamp is hidden under the crust and only shows from inside a pit near it. ​​ |
| blink | astra | 1 | yes | 9 | 0 | none | 1 | 1 | 0.2 | 7 | 51 | astra | SUCCESS: The hardest part was landing on tiny Blink. A midair spin after the long jump from Sprig got me onto the surface, a few steps from the lamp. |
| blink | astra | 2 | yes | 4 | 0 | none | 1 | 0 | 0.2 | 5 | 34 | astra | SUCCESS: The hardest part was spotting tiny Blink behind me on Sprig. One running jump got me there, and I walked up to the lamp to light it. |
| blink | astra | 3 | yes | 4 | 0 | none | 1 | 0 | 0.1 | 5 | 37 | astra | SUCCESS: I lit Blink’s lamp in 4 act calls with no deaths. The hardest part was judging when to slow down so I could land on the tiny planet. |
| blink | fable | 1 | yes | 16 | 0 | none | 1 | 5 | 2.2 | 15 | 101 | claude-fable-5-2 | - **The lamp is hidden on arrival.** It showed as `seen` for one frame mid-jump, then went behind the moon, so I had to walk round blind; it lit as I came round, with the lamp still 2.2 m away. SUCCESS: the hardest part was realising Blink  |
| blink | fable | 2 | yes | 19 | 0 | none | 1 | 3 | 1.7 | 23 | 184 | claude-fable-5-2 | SUCCESS. Hardest part was working out that Blink moves on a predictable drift between hop bursts and that only the back flip gets high enough to catch it. ​​ |
| blink | fable | 3 | yes | 55 | 0 | none | 1 | 9 | 1.2 | 55 | 464 | claude-fable-5-2 | SUCCESS: hardest was landing on Blink grounded rather than stuck to its side, while it kept hopping away for reasons the game never explains. ​​ |
| thaw | astra | 1 | yes | 9 | 0 | none | 1 | 2 | 0.1 | 63 | 57 | astra | SUCCESS: The hardest part was realizing I had to ride Thaw until the ice melted. Then I walked back to the exposed lamp and lit it. |
| thaw | astra | 2 | yes | 8 | 0 | none | 1 | 2 | 0.9 | 60 | 59 | astra | SUCCESS: The tricky part was realizing I could ride Thaw and wait. When the ice melted, the lamp lit. |
| thaw | astra | 3 | yes | 8 | 0 | none | 1 | 2 | 0.5 | 66 | 58 | astra | SUCCESS: The hardest part was realizing I had to ride Thaw until the ice melted. Then I walked around the exposed core and lit the lamp. |
| thaw | fable | 1 | yes | 22 | 0 | none | 1 | 10 | 0.5 | 91 | 224 | claude-fable-5-2 | The lamp sits 0.9 m under the ice where you start, and nothing I did reached it: two ground pounds, standing over it, walking the whole surface. Thaw turned out to be a comet. After about 55 seconds of riding it, it swung past Wick, a `thaw |
| thaw | fable | 2 | yes | 15 | 0 | none | 1 | 7 | 0.3 | 61 | 139 | claude-fable-5-2 | - **Goal readout is confusing while frozen.** It reported the lamp 0.9 m below my feet with no sign it was unreachable, then flipped to `"seen": false` mid-ride while I stood still. SUCCESS: hardest part was working out that nothing I did m |
| thaw | fable | 3 | yes | 15 | 1 | space 1 | 2 | 9 | 0.5 | 60 | 156 | claude-fable-5-2 | - **`blink:hop` events spam the log** from the first jump until about t=42. They turned out to belong to another planet called Blink, not a hint for this one. SUCCESS: the hardest part was realising the answer is to do nothing and wait abou |
| spoke | astra | 1 | yes | 44 | 0 | none | 1 | 6 | 0.4 | 63 | 189 | astra | SUCCESS: The hardest part was spotting the lamp atop the narrow pillar. I kicked off its side, steered back over the top, and landed a ground pound to light it. |
| spoke | astra | 2 | yes | 26 | 0 | none | 1 | 9 | 0.3 | 25 | 174 | astra | SUCCESS: I lit Spoke’s lamp. The hardest part was steering back over the tiny gold platform after a wall kick and landing with a ground pound. |
| spoke | astra | 3 | yes | 17 | 0 | none | 1 | 5 | 0.8 | 18 | 91 | astra | SUCCESS: I lit Spoke’s lamp. The hardest part was kicking off the pillar, steering back over its small top, and landing with a ground pound. |
| spoke | fable | 1 | yes | 41 | 0 | none | 1 | 37 | 0.8 | 57 | 426 | claude-fable-5-2 | - **Tight final jump:** from the car roof a full jump peaked about 0.1 m below the platform surface, and I only made it by adding a mid-air spin. - **Unexplained `blink:hop` events:** they fire constantly and I never worked out what they me |
| spoke | fable | 2 | yes | 54 | 0 | none | 1 | 28 | 0.2 | 110 | 682 | claude-fable-5-2 | SUCCESS. Hardest part was discovering the lamp was up the post at all, then timing a back flip off the moving train roof with mid-air steering to cover the last 1.5 m sideways. ​​ |
| spoke | fable | 3 | yes | 43 | 0 | none | 1 | 28 | 0.5 | 53 | 514 | claude-fable-5-2 | SUCCESS: hardest part was finding where the lamp was and getting the last 0.9 m of height, which only the wall kick off the platform edge solved. ​​ |
| dial | astra | 1 | yes | 17 | 5 | dial:void 5 | 6 | 5 | 0.9 | 18 | 99 | astra | SUCCESS: The hardest part was clearing Dial’s first black trench. A high backflip followed by forward movement got me across to the checkpoint, and the same jump carried me to the lamp. |
| dial | astra | 2 | yes | 19 | 4 | dial:void 4 | 5 | 4 | 0 | 15 | 93 | astra | SUCCESS: I lit Dial’s lamp. The hardest part was clearing the black trenches; a high backflip and a midair spin carried me across. |
| dial | astra | 3 | yes | 24 | 7 | dial:void 7 | 8 | 8 | 0.1 | 21 | 145 | astra | SUCCESS: I lit the Dial lamp. The hardest part was clearing the first black trench: I used a standing backflip, spun forward, then ground pounded beside the checkpoint. |
| dial | fable | 1 | yes | 29 | 5 | dial:void 5 | 6 | 21 | 0.1 | 29 | 431 | claude-fable-5-2 | - **`blink:hop` is noise.** It fires about four times a second the whole time and I never found what it refers to. SUCCESS: hardest part was discovering that the trenches can only be crossed on the light bridges, since the state never locat |
| dial | fable | 2 | yes | 39 | 5 | dial:void 5 | 6 | 28 | 0.3 | 71 | 598 | claude-fable-5-2 | SUCCESS: lit the Dial lamp with 39 of 100 acts used and 5 deaths. The hardest part was working out that the trenches kill even mid-jump and can only be crossed on the slab bridges, which take turns being solid (cyan) and ghost (violet). Not |
| dial | fable | 3 | yes | 27 | 5 | dial:void 5 | 6 | 23 | 0.3 | 26 | 264 | claude-fable-5-2 | The slabs are hard to read from the near side: they are translucent and look like decoration from a low camera angle. Only a steep downward pitch (about -65) made them read as walkable. SUCCESS: hardest part was realising the trenches can't |
| squall | astra | 1 | yes | 28 | 5 | squall:sink 4, space 1 | 6 | 8 | 1 | 26 | 169 | astra | SUCCESS: I lit Squall’s lamp. The hardest part was timing the midair spin to land on the far platform instead of passing underneath it. |
| squall | astra | 2 | yes | 19 | 2 | squall:sink 2 | 3 | 14 | 2 | 19 | 135 | astra | SUCCESS. The hardest part was judging when to ground pound onto the small platforms above Squall’s cloud sea. |
| squall | astra | 3 | yes | 18 | 3 | squall:sink 3 | 4 | 6 | 2.2 | 33 | 102 | astra | SUCCESS: The hardest part was landing on the moving platform. Once aboard, I stayed put and it carried me to Squall’s lamp. |
| squall | fable | 1 | yes | 36 | 2 | squall:sink 2 | 3 | 27 | 2.2 | 33 | 508 | claude-fable-5-2 | SUCCESS — hardest part was realising the teal slabs orbit and that one can be boarded straight from the start platform; before that, the rock-looking surface being lethal cost two deaths. ​​ |
| squall | fable | 2 | yes | 29 | 1 | squall:sink 1 | 2 | 20 | 1.8 | 33 | 326 | claude-fable-5-2 | - The gravity flip drops you right over the home pad; a player not reading coordinates would likely get launched off before reaching the lamp. SUCCESS — hardest part was working out that the ground is the hazard and that the slabs are a rid |
| squall | fable | 3 | yes | 22 | 1 | squall:sink 1 | 2 | 14 | 2.3 | 33 | 199 | claude-fable-5-2 | - **Controls:** a `pitch` set in the same act as a jump did not apply once I was airborne. ​​ |
| orrery | astra | 1 | yes | 25 | 1 | space 1 | 2 | 1 | 0.4 | 27 | 86 | astra | SUCCESS: I lit The Orrery. The hardest part was timing the final jump as the lamp’s orbit brought it close to the second checkpoint. |
| orrery | astra | 2 | yes | 23 | 1 | space 1 | 2 | 1 | 0.2 | 27 | 86 | astra | SUCCESS: I lit The Orrery. The hardest part was timing the last jump as the lamp swung past the second checkpoint. |
| orrery | astra | 3 | yes | 11 | 0 | none | 1 | 2 | 0.2 | 7 | 61 | astra | SUCCESS. The hardest part was steering the long jump from the checkpoint and timing the ground pound to land beside the lamp. |
| orrery | fable | 1 | yes | 25 | 0 | none | 1 | 5 | 0.1 | 26 | 146 | claude-fable-5-2 | SUCCESS: hardest part was timing the jump from the cyan ball onto the fast-passing goal ball, and needing a ground pound to land because jumps drift upward. ​​ |
| orrery | fable | 2 | yes | 23 | 0 | none | 1 | 9 | 0.4 | 27 | 262 | claude-fable-5-2 | - **Blink never mattered.** `blink:hop` events fired constantly but I never saw or met the creature. SUCCESS: hardest part was working out that the lamp sits on a fast orbiting moon and timing the jump from the cyan ball as it passed; the f |
| orrery | fable | 3 | yes | 22 | 0 | none | 1 | 7 | 0.3 | 21 | 146 | claude-fable-5-2 | - **Blink never mattered:** `blink:hop` fired constantly but I never saw the creature or had to deal with it on this route. SUCCESS: hardest was the jump from the beige moon to the gold moon, where the gravity flip mid-air was disorienting  |
| tide | astra | 1 | yes | 9 | 0 | none | 1 | 2 | 0.9 | 12 | 57 | astra | SUCCESS. I lit Tide without dying. The hardest part was judging when to ground pound through the ring of thistles and land beside the lamp. |
| tide | astra | 2 | yes | 14 | 1 | tide:thistle 1 | 2 | 2 | 0.1 | 13 | 76 | astra | SUCCESS: I lit Tide on my second try. The hardest part was spotting the gap in the thistle ring around the lamp. |
| tide | astra | 3 | yes | 14 | 1 | tide:thistle 1 | 2 | 2 | 0.4 | 13 | 86 | astra | SUCCESS: I lit Tide. The hardest part was spotting the gap in the thistle ring and walking through it. |
| tide | fable | 1 | yes | 17 | 0 | none | 1 | 5 | 0.4 | 11 | 147 | claude-fable-5-2 | - **The state never names the moon.** It is missing from `planets`, and `standingOn` kept saying `tide` while I stood on it. SUCCESS: hardest was working out that the lamp is on the moon's far pole behind a thistle ring, then judging the lo |
| tide | fable | 2 | yes | 37 | 0 | none | 1 | 20 | 0.3 | 29 | 458 | claude-fable-5-2 | SUCCESS: hardest part was discovering the lamp is on the moon's far side, since nothing on Tide points to the stream or the moon. ​​ |
| tide | fable | 3 | yes | 27 | 0 | none | 1 | 16 | 0.3 | 21 | 248 | claude-fable-5-2 | SUCCESS: the hardest part was working out that the lamp is on the hopping moon Blink and getting through the confusing gravity handoff between Tide and the moon. ​​ |
| ewer | astra | 1 | yes | 15 | 2 | ewer:sea 2 | 3 | 2 | 1.2 | 17 | 75 | astra | SUCCESS: The hardest part was timing the ground pound to touch Ewer’s lamp before falling into the sea. |
| ewer | astra | 2 | yes | 6 | 1 | ewer:sea 1 | 2 | 1 | 0.7 | 7 | 46 | astra | SUCCESS: The hardest part was clearing the sea. I sprinted off the ledge and used a ground pound to land on Ewer’s lamp. |
| ewer | astra | 3 | yes | 18 | 2 | ewer:sea 2 | 3 | 2 | 0.4 | 20 | 87 | astra | SUCCESS: I lit Ewer. The hardest part was lining up the ground pound so I landed on the lamp instead of in the sea. |
| ewer | fable | 1 | yes | 21 | 2 | ewer:sea 2 | 3 | 10 | 0.4 | 18 | 276 | claude-fable-5-2 | SUCCESS: hardest was the unsignposted moving tide (two deaths) and locating the lamp, which is hidden from both the start and the checkpoint. ​​ |
| ewer | fable | 2 | yes | 13 | 1 | ewer:sea 1 | 2 | 5 | 0.5 | 8 | 158 | claude-fable-5-2 | SUCCESS: hardest part was working out that the teal body is a lethal sea and that the lamp is hidden under the rim, so the only route is a blind drop off the edge. ​​ |
| ewer | fable | 3 | yes | 23 | 1 | ewer:sea 1 | 2 | 9 | 0.3 | 18 | 201 | claude-fable-5-2 | - **Camera:** the third-person view was often blocked by the planet's own geometry (shots 2 and 5), so screenshots helped little on such a small planet. SUCCESS: hardest part was finding the way off the top, since the handle is the only saf |
