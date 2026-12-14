# Pocket placements: /projects

The projects sky is where the chain ends. Three uses happen here:

- The Pocket Comet becomes a Comet Tail.
- The Star Duster gives Polished Sky.
- Folded Spacetime opens the pocket universe.

The first two are world-level, and the pocket already draws them. Only the last one needs a place in the world: the missing star.

```ts
import { pocket } from "../../pocket";
```

## The missing star (required)

- **Place:** `projects:missing-star`.
- **Where:** a spot on the sphere just east of the dashed gold seam and high up.
  - Longitude: seam + 0.35 rad.
  - Latitude: +0.85 rad, reachable with `MAX_PITCH` 1.1.
  - Compute it with the same longitude and latitude helpers `layout.ts` uses for commits (`SEAM`, `lonOf`). The point is `GAP` on the shell radius.
- **Look:** a small dark gap that matches the Star Chart's circled spot.
  - Place four faint fixed stars around it in a lopsided diamond, colour `#e8edff`, the size of a small commit star, at about 0.04 rad from `GAP`.
  - Draw a very faint ring at 0.025 rad.
  - Leave nothing at the centre. It should be findable by someone holding the chart, but easy to miss otherwise. Add it through a new `scene.addMark(points)` (the `Scene` interface does not expose the three.js scene today), and dispose it with the scene.
- **Trigger:** in the frame loop, after `stepRig(rig, drive(), dt)` (`world.ts:674`):
  ```ts
  scene.project(GAP[0], GAP[1], GAP[2], gapView);
  const facing = gapView.front && Math.hypot(gapView.x / width - 0.5, gapView.y / height - 0.5) < 0.12;
  pocket.at("projects:missing-star", facing && !intro);
  ```
  `gapView` is a `View` reused across frames, like `view` in `holdAnchor`.
- **What happens:** if the player holds Folded Spacetime with the Star Chart in the pocket, the pocket starts the payoff after 1.5 s. It draws a white-gold unfold flash itself and then opens the pocket universe over the page.
- **Optional flourish:**
  ```ts
  pocket.onUse("spacetime", () => igniteGap());
  ```
  `igniteGap` grows a gold star in the gap over 1.5 s. After the payoff, while `pocket.found("pocket-universe")`, keep a small gold star there permanently, and skip the faint ring.

## Comet and duster (no code needed)

The pocket draws a comet streaking across the screen and a duster sweeping sparkles. If you want them in the 3D sky as well:

- `pocket.onUse("comet", ({ rule }) => streak(rule.delay))`: a bright point flying along a great circle with a seafoam tail, for `rule.delay` ms.
- When `pocket.found("polished-sky")`, a shine sweeps across the panels in view every 9 s (frames go cream, pictures brighten), starting 0.3 s after the duster is used. Done in `world.ts` and `scene.shine`; skipped under reduced motion.

## Cleanup

In `dispose()`, call `pocket.at("projects:missing-star", false)` and every `off()`.

## Rules

- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones), 14 px from the right. On desktop that is just under the Key button; on phones just under the List and ? buttons.
- Do not change the intro, the seam, the scrubber, the stories or the pictures for pocket purposes.

## Test

Seed `localStorage.pocket` with `{"v":1,"items":["spacetime","chart"],"found":["spacetime","chart"],"held":"spacetime"}`. Then open `/projects`, skip the intro, and point the camera at `GAP` (use the rig's `flyTo` through a test hook). Expect `pocket-universe` to become visible.
