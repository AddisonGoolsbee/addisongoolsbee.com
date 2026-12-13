import { IcosahedronGeometry, Mesh } from "three";
import { faceted, paint, withOutline } from "../../engine/style";
import { block, footprint, lamp, painted, room, stub, world, type Build } from "./kit";
import { TORUS, TORUS_HOLES } from "./layout";

export function buildTorus(b: Build) {
  const shell = room(b, TORUS);
  const at = (h: keyof typeof TORUS_HOLES) => shell.frames.get(TORUS_HOLES[h])!;
  for (const h of Object.keys(TORUS_HOLES) as (keyof typeof TORUS_HOLES)[]) stub(b, at(h), TORUS_HOLES[h].size, "gold-deep");
  const [cx, , cz] = TORUS.center;
  const { x1, y1 } = shell.inner;
  block(b, [0.7, 0.9, 0.7], [cx - 1.2, 0.45, cz + 1.2], "moonlit", { outline: true });
  const orb = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.34, 0)), "plum", 0.06), painted()));
  orb.position.copy(world(b, [cx - 1.2, 1.25, cz + 1.2]));
  b.group.add(orb);
  lamp(b, [0.8, 0.05, 0.8], [cx, y1 - 0.03, cz], "paper");
  for (let i = 0; i < 4; i++) footprint(b, [x1 - 0.5 - i * 0.55, 0.008, cz + (i % 2 ? 0.17 : -0.17)], Math.PI / 2);
  return { n: at("n"), s: at("s"), e: at("e"), w: at("w"), entry: at("entry"), orb };
}
