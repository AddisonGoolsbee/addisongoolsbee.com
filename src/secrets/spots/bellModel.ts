import { Group, Mesh, MeshStandardMaterial } from "three";
import { assemble, lathe, part, rgb, rod } from "../../engine/style/shapes";

// A desk service bell, 1 unit = 7 cm: 9 cm base, 7.6 cm dome, 5.6 cm tall to the plunger cap.
export const BASE_Y = -0.5;
export const TOP_Y = 0.32;

export interface BellMesh {
  root: Group;
  plunger: Mesh;
}

export function serviceBell(): BellMesh {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, metalness: 0.3, roughness: 0.42 });
  const base = part(
    lathe(
      [
        [0, BASE_Y],
        [0.58, BASE_Y],
        [0.64, BASE_Y + 0.04],
        [0.64, BASE_Y + 0.1],
        [0.58, BASE_Y + 0.15],
        [0, BASE_Y + 0.15],
      ],
      14,
    ),
    rgb("dusk"),
    { jitter: 0.05, seed: 1 },
  );
  const foot = part(
    lathe(
      [
        [0, BASE_Y + 0.14],
        [0.5, BASE_Y + 0.14],
        [0.5, BASE_Y + 0.17],
        [0, BASE_Y + 0.17],
      ],
      14,
    ),
    rgb("ink"),
    { jitter: 0.03, seed: 2 },
  );
  const dome = part(
    lathe(
      [
        [0.55, BASE_Y + 0.15],
        [0.56, BASE_Y + 0.2],
        [0.52, BASE_Y + 0.3],
        [0.45, BASE_Y + 0.44],
        [0.34, BASE_Y + 0.55],
        [0.19, BASE_Y + 0.62],
        [0, BASE_Y + 0.64],
      ],
      12,
    ),
    rgb("gold"),
    { jitter: 0.07, seed: 3 },
  );
  const collar = part(rod(0.075, 0.05, 8), rgb("gold-deep"), { at: [0, BASE_Y + 0.655, 0], jitter: 0.04, seed: 4 });
  const body = new Mesh(assemble([base, foot, dome, collar]), material);
  const plunger = new Mesh(
    assemble([
      part(rod(0.03, 0.14, 6), rgb("dusk"), { at: [0, BASE_Y + 0.72, 0], jitter: 0.03, seed: 5 }),
      part(
        lathe(
          [
            [0, TOP_Y - 0.07],
            [0.09, TOP_Y - 0.065],
            [0.1, TOP_Y - 0.035],
            [0.06, TOP_Y - 0.005],
            [0, TOP_Y],
          ],
          8,
        ),
        rgb("ink"),
        { jitter: 0.04, seed: 6 },
      ),
    ]),
    material,
  );
  const root = new Group();
  root.add(body, plunger);
  return { root, plunger };
}
