# The pocket and its secrets

Spoilers. This is the whole chain.

The pocket is a small low-poly pouch in the corner of every live page (bottom left on `/`, top right in the worlds, hidden on the frozen past versions). Tap it to open a springy inventory of rotating 3D items. Drag one item onto another, or tap one and then another, to combine them. Tap an item and press Hold it (or drag it out of the panel) to carry it in your hand. A held item floats next to the pouch, and some things happen only when you hold the right item in the right world, at the right place, or with the right other item in your pocket.

The story, never told outright: the pouch is bigger on the inside. Someone left a gap in the sky where a star should be. If you fold up enough space, light and time, you can unfold them in that gap and find out what the pocket was all along.

## Items and where they are found

Eight base items come from the worlds. Every one can be found again after it is used up, so no mistake ever locks the chain.

| Item | Name | Where | How |
|---|---|---|---|
| `lint` | Pocket Lint | Any page, the pouch itself | Grab the closed pouch and shake it hard (five quick reversals), or focus it and press Left and Right back and forth |
| `moon-dust` | Moon Dust | `/moon` | Scoop it from a small crater on the far side of the moon |
| `hammer` | Rock Hammer | `/vault`, archive | Lying on the floor between the first two version doors |
| `chart-left` | Star Chart, Left Half | `/vault`, archive | Taped to the side of the odometer pedestal |
| `token` | Holey Token | `/arcade` | Press the high score board after setting a best in any game |
| `feather` | Lab Feather | `/lab` | Catch the feather that keeps drifting down in the drop test |
| `watch` | Stopped Watch | `/station` | Take it from the dead wall clock |
| `chart-right` | Star Chart, Right Half | `/station` | Pull it out of the navigation console |

Made items:

| Item | Name | Made by |
|---|---|---|
| `ice` | Vending Machine Ice | Holding the Holey Token at the station vending machine |
| `comet` | Pocket Comet | Moon Dust + Vending Machine Ice |
| `drop-kit` | Feather and Hammer | Lab Feather + Rock Hammer |
| `chart` | Star Chart | Both halves of the star chart |
| `proof` | Proof of Gravity | Holding Feather and Hammer anywhere on the moon |
| `comet-tail` | Comet Tail | Holding the Pocket Comet in the projects sky |
| `running-watch` | Backwards Watch | Holding the Stopped Watch at any version door in the vault archive |
| `bent-light` | Bent Light | Comet Tail + Proof of Gravity |
| `spacetime` | Folded Spacetime | Bent Light + Backwards Watch |
| `duster` | Star Duster | Pocket Lint + Lab Feather |

Unlocks (secrets that are not items):

| Unlock | Name | How |
|---|---|---|
| `polished-sky` | Polished Sky | Hold the Star Duster in the projects sky |
| `pocket-universe` | A Pocket Universe | Hold Folded Spacetime at the missing star in the projects sky, with the Star Chart in your pocket. The payoff |
| `all-the-way-down` | Pockets All the Way Down | Inside the pocket universe, click the little pouch orbiting the new star and fall into it |

That is 18 items and 3 unlocks: 21 discoveries. The pocket counts them as "07 found of ??", and the total is never shown.

## Recipes

Combining consumes both inputs.

| A | B | Result |
|---|---|---|
| `moon-dust` | `ice` | `comet` |
| `feather` | `hammer` | `drop-kit` |
| `chart-left` | `chart-right` | `chart` |
| `comet-tail` | `proof` | `bent-light` |
| `bent-light` | `running-watch` | `spacetime` |
| `lint` | `feather` | `duster` |

Hint recipes keep both inputs and say one line:

| A | B | Says |
|---|---|---|
| `lint` | `ice` | Wrong dust. This dust came out of a pocket. |
| `lint` | `moon-dust` | Two kinds of dust. Neither is impressed. |
| `lint` | `token` | The lint fits through the hole. Nothing happens. Satisfying, though. |
| `hammer` | `watch` | It is already broken, in a more interesting way. |
| `hammer` | `ice` | Smaller ice. Not the point. |
| `spacetime` | `chart` | It needs room to unfold. Out there, not in here. |

Any other pair wobbles and says "Nothing happens."

## Uses (held items)

Uses fire on their own a moment after the conditions are met, so the world can play an animation first.

| Held | Where | With | Result | Delay |
|---|---|---|---|---|
| `token` | place `station:vending` | | `ice`, token used | 900 ms |
| `drop-kit` | world `moon` | | `proof`, kit used | 2200 ms |
| `comet` | world `projects` | | `comet-tail`, comet used | 2600 ms |
| `watch` | place `vault:version-door` | | `running-watch`, watch used | 1200 ms |
| `duster` | world `projects` | | unlock `polished-sky`, duster used | 2000 ms |
| `spacetime` | place `projects:missing-star` | `chart` | unlock `pocket-universe`, spacetime used | 1500 ms |

Hint uses (nothing is used up):

| Held | Where | Says |
|---|---|---|
| `drop-kit` | world `lab` | The hammer wins. Air again. |
| `feather` | world `moon` | It drifts down, and nothing races it. |
| `ice` | world `moon` | It sublimates a little. Nervous. |
| `comet` | world `vault` | Too much ceiling. |
| `spacetime` | world `projects` | It shivers. Whatever is missing is up here somewhere. |

The pocket draws the world-level effects itself, so they work without any world code: the comet streaks across the screen in `/projects`, the feather and hammer fall side by side and land together on `/moon`, the duster sweeps sparkles across `/projects`, and the spacetime unfolds into a white-gold flash.

## The full chain

```
shake pouch ─────────────── lint ─┬─ + feather ── duster ── held in /projects ── Polished Sky
                                   └─ (hints: wrong dust)
/arcade best + board ── token ── held at /station vending ── ice ─┐
/moon far crater ─────────────────────────────── moon-dust ───────┴─ comet ── held in /projects ── comet-tail ─┐
/lab drop test ── feather ─┐                                                                                   │
/vault archive floor ── hammer ─┴─ drop-kit ── held on /moon ── proof ─────────────────────────────────────────┴─ bent-light ─┐
/station clock ── watch ── held at a /vault version door ── running-watch ─────────────────────────────────────────────────────┴─ spacetime ─┐
/vault pedestal ── chart-left ─┐                                                                                                              │
/station console ── chart-right ┴─ chart (kept in the pocket) ─────────────────────────────────────────────────────────────────────────────────┤
                                                                                                         held at the missing star in /projects ┘
                                                                                                                  │
                                                                                                         A Pocket Universe ── click the little pouch ── Pockets All the Way Down
```

In order, a player who finds everything walks it like this:

1. Shake the pouch on any page; Pocket Lint pops out. This teaches that the pouch is a thing you can play with.
2. In the arcade, set a best in any game, then press the high score board. It coughs up a Holey Token.
3. On the moon, scoop Moon Dust from the far side crater.
4. In the vault, once the door is open, pick up the Rock Hammer and the left half of a star chart in the archive.
5. In the lab, catch the Lab Feather.
6. On the station, take the Stopped Watch and the right half of the star chart.
7. Hold the token at the station vending machine: it only takes coins with holes, and it is out of everything but ice.
8. Combine Moon Dust and Ice: a comet is a dirty snowball. Lint and Ice only gets "wrong dust", which is the nudge.
9. Combine Feather and Hammer, then hold them anywhere on the moon. With no air they fall together, and you get Proof of Gravity. Holding them in the lab only proves that air cheats.
10. Hold the Pocket Comet in the projects sky ("it wants a big dark sky"). It streaks through the commits and leaves a Comet Tail.
11. Hold the Stopped Watch at a version door in the vault: those doors lead back in time, and the watch starts again, backwards.
12. Combine Comet Tail and Proof of Gravity: gravity bends light. Combine Bent Light and the Backwards Watch: space, light and time fold into Folded Spacetime.
13. Combine both chart halves. The whole chart shows one spot circled twice, with nothing in it.
14. Go back to the projects sky with the chart in your pocket, find the gap the chart shows, and hold Folded Spacetime while you look at it.
15. Payoff: the gap flashes, the page falls into the pouch, and you are inside A Pocket Universe. A new star ignites and every item you found orbits it as a little planet. You can spin the view, grab a planet and throw it (it springs back into orbit), and click one to read its name. The pouch is in orbit too; click it and you fall in again, into a smaller universe with a new star colour ("Pockets All the Way Down"), as many levels as you like. Afterwards the pouch on every page is stitched in gold with a tiny star orbiting it, and the pocket has a button to go back inside.

Cross-world thinking: dust from the moon only becomes a comet with ice from the station; a feather from the lab and a hammer from the vault only tie on the moon; the watch from the station only starts at the vault's doors to the past; the chart halves come from the vault and the station and only mean something in the projects sky; the token from the arcade only works in the station's vending machine.

## API for worlds

```ts
import { pocket } from "../../pocket";

pocket.give("moon-dust");            // true if it went into the pocket, false if already there
pocket.has("token");
pocket.take("token");
pocket.held();                       // id of the item in the player's hand, or null
pocket.found("pocket-universe");     // has this ever been discovered
pocket.at("station:vending", true);  // the player is at a place; call with false on leaving
const off = pocket.onUse("token", (ctx) => playCoinAnimation(ctx.rule.delay));
const off2 = pocket.on("discover", ({ id }) => {});
pocket.emit("station:power", { on: true });
pocket.register({ items, places, recipes, uses });
```

- The pocket sets the current world from the route (`/moon` is world `moon`), and clears every place when the route changes. A registered place only counts in its own world. Calling `pocket.at` every frame is fine; it only acts on changes.
- `onUse` fires the moment a use matches, before its delay; the result (and the reveal) arrives after the delay. Use the delay for the world's animation.
- Unsubscribe every `on` and `onUse` in the world's dispose.
- Items registered by a world need a model: a key from `src/pocket/ui/models.ts` or `{ shape: "gem" | "orb" | "box" | "shard" | "ring" | "disc", color, accent? }`.
- Worlds built on `src/engine/physics3d` can tag a collectible body with `item: "<id>"`; when the `Grabber` grabs it, call `pocket.give(body.item)` and remove the body on success.
- Keep the pouch's square clear: 64 px at top right, 80 px from the top (68 px on phones), 14 px from the right edge.
- Tests can read the pocket's state from the `pocket` test id (shadow root host): `data-items`, `data-held`, `data-count`, `data-world`.
