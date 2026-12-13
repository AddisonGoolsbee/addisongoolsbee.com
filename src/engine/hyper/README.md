# engine/hyper

Curved plane × height, for places built on a regular tiling: hyperbolic (H²×R) or spherical (S²×R).

- `lorentz.ts`: hyperboloid model, metric diag(1, 1, -1), origin (0, 0, 1). Lorentz 3×3s as Float64Array, row major: boosts, rotations, exp/log, distance, `split` into a move and a turn, renormalise.
- `zphi.ts`, `tiling.ts`: the {4,5} tiling (five squares at every corner). Each tile is named exactly by its centre in Z[φ] (BigInt), so the same tile always has the same key however you walk to it. `step`, `walk`, `locate` (which tile a pose is in), `prune`.
- `sphere.ts`, `curve.ts`, `cube.ts`: the spherical side. `sphere.ts` is the same API as `lorentz.ts` on the unit sphere (rotations as "boosts", gnomonic points). `curve.ts` wraps both as a `Curve`, and `Tiles` in `tiling.ts` lets `space.ts` and `view.ts` run on either. `cube.ts` is the cube tiling {4,3}: six squares, three at every corner.
- `view.ts`: gather the tiles within a radius.
- `warp.ts`, `parts.ts`: instanced toon surfaces and ink outlines authored in "Klein metres" (x, z in a tile's Klein disc × radius, y is height), bent on the GPU: tile → camera tile → log map → Euclid chart round the player. Fog, the door clip and the sky live here. On the sphere every part is drawn twice: the short way round (log map, distance d) and the long way round (opposite direction, 2π − d), so things past the quarter mark look bigger and you see your own back across the world. A part whose centre is near the far pole picks one side per instance; triangles that tear across the viewer are dropped (`clipTorn`), and the long-way image is mirrored, so faces are culled by hand (`outward`).
- `space.ts`: the moving chart. The shared CharacterController walks in Euclid; each step its move becomes a boost, the pose is re-tiled, and the player and loose bodies are re-charted (position, previous, velocity, quaternion, look turn), so holonomy turns you for real. Walls near the player and awake bodies become pooled static boxes. A door in the host's Euclid world joins the two: near it the chart is pinned so the door lines up; deeper in, the chart sits 60 m past the door.
- `mask.ts`: a depth-only plane with a door-shaped hole, so the host scene shows only through the door while inside.

Per-frame work is bounded by the gather radius (about 550 tiles, about 1600 instances drawn after cone culling and far LOD) however far you walk.
