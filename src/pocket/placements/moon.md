# Pocket placements: /moon

One find, no places. Two uses happen on the moon, and the pocket already handles both of them: Feather and Hammer becomes Proof of Gravity, and the Lab Feather and the ice give hints. The moon only adds the find, plus one optional flourish.

```ts
import { pocket } from "../../pocket";
```

## 1. Moon Dust (required)

- **Item:** `moon-dust`.
- **Where:** a new small crater on the far side, at `DUST = normalize([-0.62, -0.68, -0.39])`. That is about 133 degrees from `SPAWN` and 96 degrees from `HENGE`, clear of every site.
  - In `terrain.ts`, add `export const DUST: V3 = normalize([-0.62, -0.68, -0.39]);` next to the other sites.
  - Push `crater(DUST, 0.07, 0.22)` onto the list in `scatterCraters()`.
  - Add `{ dir: DUST, radius: 0.12 }` to `keepClear`, so no rock or boulder lands in it.
  - At the crater's centre, plant a pale mound: one `IcosahedronGeometry(0.35, 0)` squashed to `scale(1, 0.35, 1)` in the regolith colour, lightened 15%, with `plant(mesh, DUST, fwd, -0.05)`. Add six or so tiny grey sparkles that twinkle slowly over it, so a sharp-eyed walker notices something is there.
- **Trigger:** a new aimable target, using the aim-based `offer` in `findTarget()` (`engine.ts:301`):
  - Add `"dust"` to `type Kind` (`engine.ts:77`).
  - In `findTarget()`, next to the rocks:
    ```ts
    offer("dust", 0, point(dustBase, 0.7, 12), 3.0, "Scoop some dust", "A pale mound", "Walk up to it");
    ```
    `dustBase` is the mound's world position.
- **Act:** add a case in `act()` (`engine.ts:410`):
  ```ts
  case "dust":
    sound.plant();
    if (!pocket.give("moon-dust")) hud.toast("Your pocket already has some.", "dust");
    return;
  ```
  - `give` lifts the find into the hand and names it briefly, so do not toast on success.
  - The mound can dip by 20% for a moment as feedback.
- **Do not add it to the moon log (`GOALS`).** The pocket keeps its own count, and the moon log's "n of N" should not change.

## 2. The feather and hammer drop (optional flourish)

The pocket already draws a 2D overlay of the two falling together. If you want them in the world too:

```ts
const offUse = pocket.onUse("drop-kit", ({ rule }) => dropPair(rule.delay ?? 2200));
```

- `dropPair(ms)`: spawn a small feather and hammer 1.6 m in front of the eye, about 0.5 m apart. Let both fall under the moon's gravity, landing together at `ms`, then kick a little dust puff.
- Call `offUse()` in `engine.dispose()`.

## 3. After the payoff (optional)

If `pocket.found("pocket-universe")`, add one extra warm gold star in the sky at about `CARD_DIR` rotated 20 degrees east. It is a quiet nod for people who finished.

## Rules

- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones), 14 px from the right.
- The moon's top bar sits above it, so nothing needs to move.
- Do not use the moonlet, the henge, the flag, the jug notes, the moon log or the compass for pocket secrets.

## Test

In `moon.spec.ts`, resume at `DUST` through the saved position (`Arrival` `resume`), press E, then check:

```ts
await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /moon-dust/);
```
