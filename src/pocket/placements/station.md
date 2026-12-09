# Pocket placements: /station

The derelict station holds the most pieces:

- two finds: the Stopped Watch and the right half of the star chart;
- one place: the vending machine, which turns the arcade token into ice.

```ts
import { pocket } from "../../pocket";
```

## 1. Stopped Watch (required)

- **Item:** `watch`.
- **Where:** a dead wall clock in the crew area. Its face is a pocket watch hung on a hook: gold case, cream face.
  - Every hand is frozen at the moment the station went dark: hour hand near 8, minute hand near 12.
  - It is the only clock on the station.
- **Trigger:** your interact action, prompt "Take the watch".
  ```ts
  if (pocket.give("watch")) clockWatch.visible = false;
  ```
- **Each frame:** keep `clockWatch.visible = !pocket.has("watch") && !pocket.has("running-watch") && !pocket.has("spacetime")`. Once it starts running it belongs to the player for good.

## 2. Star Chart, Right Half (required)

- **Item:** `chart-right`.
- **Where:** sticking out of a slot in the navigation console, as a torn navy sheet (`#3b4f8f`). It has four gold dots and one spot circled twice in red (`#ff4d6d`), with nothing in the circle.
- **Trigger:** "Pull the chart":
  ```ts
  pocket.give("chart-right");
  ```
- **Each frame:** `navChart.visible = !pocket.has("chart-right") && !pocket.has("chart")`.

## 3. Vending machine place (required)

- **Place:** `station:vending`.
- **Where:** a vending machine in a corridor. All its spiral slots are empty except one row of ice cubes.
  - A coin slot with a small sticker shows a ring with a hole, the only hint that it takes holed tokens.
  - Its screen flickers "EXACT CHANGE".
- **Trigger:** each frame,
  ```ts
  pocket.at("station:vending", distanceToMachine < 1.8 && facingMachine);
  ```
- **What happens:** if the player holds the Holey Token, the pocket takes it after 0.9 s and gives Vending Machine Ice.
- **Flourish:** with `pocket.onUse("token", ...)`, show the token dropping into the slot, the spiral turning, and an ice cube thunking into the tray, all within 900 ms. Wire this, because it makes the moment.
- Without a token, the machine does nothing. Never hint at the arcade.

## Item bodies

If the station uses `physics3d` bodies, give a loose collectible `item: "<id>"` and use the same pickup rule as the lab: when the `Grabber` grabs a body with an `item`, `if (pocket.give(body.item)) world.remove(body)`. The watch and the chart can be such bodies instead of fixed props, as long as each still appears where this spec says.

## Mechanisms (optional, extra secrets)

The station is full of mechanisms. If you add more pocket secrets, register them through `pocket.register`:

- new items need a model, either a key from `src/pocket/ui/models.ts` or `{ shape, color, accent }`;
- list every one in your report.

Keep them separate from the main chain: never require them for the payoff.

## Cleanup

In dispose, call `pocket.at("station:vending", false)` and every `off()`.

## Rules

- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones), 14 px from the right.
- Merge `feature/pocket` for the API: `src/pocket/index.ts`. Do not edit `src/pocket/**`. If you need a change there, ask.

## Test

- Seed `localStorage.pocket` with `{"v":1,"items":["token"],"found":["token"],"held":"token"}`.
- Walk to the machine and wait 1.5 s.
- Expect the `pocket` element's `data-items` to contain `ice` and not `token`.
