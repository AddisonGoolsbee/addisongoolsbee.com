# Pocket placements: /vault

Two finds in the archive, one place at the version doors. Everything happens after the door is cracked, so the finds are earned.

```ts
import { pocket } from "../../pocket";
```

## 1. Rock Hammer (required)

- **Item:** `hammer`.
- **Where:** on the archive floor between the first two version doors, at `aroundArchive(-81, 7.0)`, lying on its side. Build it from low-poly primitives:
  - a 0.75 m wooden handle (`#b07a45`);
  - a steel head (`#9aa3b5`) with a pick on one side.
  - Tilt it slightly against the wall rock so it reads as dropped, not placed.
- **Trigger:** a new entry in `interactables` (`engine.ts:464`).
  ```ts
  {
    id: "hammer",
    label: "Pick up the hammer",
    at: hammerPos,
    reach: 1.8,
    look: true,
    pick: hammerMesh,
    enabled: () => phase === "walk" && archiveLevel > 0.5 && !pocket.has("hammer"),
    act: () => {
      pocket.give("hammer");
      hammerMesh.visible = false;
    },
  }
  ```
- **Each frame:** set `hammerMesh.visible = !pocket.has("hammer")`. The hammer is used up when it ties onto the feather, and it reappears so it can be found again.

## 2. Star Chart, Left Half (required)

- **Item:** `chart-left`.
- **Where:** taped to the side of the odometer pedestal, facing the tunnel.
  - Use a 0.32 by 0.42 m navy sheet (`#3b4f8f`) with a torn right edge, five gold dots and a gold line joining them.
  - Add two strips of cream tape at the corners.
- **Trigger:**
  ```ts
  {
    id: "chart",
    label: "Peel off the chart",
    at: chartPos,
    reach: 2.0,
    look: true,
    pick: chartMesh,
    enabled: () => phase === "walk" && archiveLevel > 0.5 && !pocket.has("chart-left") && !pocket.has("chart"),
    act: () => void pocket.give("chart-left"),
  }
  ```
- **Each frame:** `chartMesh.visible = !pocket.has("chart-left") && !pocket.has("chart")`.

## 3. Version doors place (required)

- **Place:** `vault:version-door`.
- **Trigger:** in `updateDoors()` (`engine.ts:745`), you already compute `near` for each door. After the loop, add:
  ```ts
  pocket.at("vault:version-door", versionDoors.some((v) => nearOf(v)));
  ```
  `nearOf(v)` is the same condition as `near`: within 3.2 m and the archive lit. Calling it every frame is fine; the pocket only acts on changes.
- **What happens:** if the player is holding the Stopped Watch, the pocket turns it into the Backwards Watch after 1.2 s.
- **Optional flourish:** with `pocket.onUse("watch", ...)`, run the nearest door's glow backwards for 1.2 s, and play its open sound reversed or pitched down.

## 4. Hints already handled

Holding the Pocket Comet in the vault says "Too much ceiling." No code is needed.

## Cleanup

Call `pocket.at("vault:version-door", false)` and every `off()` in `destroy()`. The pocket also clears places on route change.

## Rules

- Do not touch the dial, the plaque, the mural, the footprints or the odometer puzzle for pocket secrets.
- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones). The dial-phase "Step back" button sits above it at `top-4 right-4`, which is fine.

## Test

Open the vault with `vault:solved` set, walk to the hammer, press E, and check that the `pocket` element's `data-items` contains `hammer`.
