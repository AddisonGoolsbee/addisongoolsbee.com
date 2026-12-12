import { CylinderGeometry, Mesh, Vector3 } from "three";
import { frame } from "../../engine/portal";
import { faceted, paint, withOutline } from "../../engine/style";
import { block, collider, lamp, painted, room, stub, world, type Build } from "./kit";
import { OVERLOOK, OVERLOOK_HOLES } from "./layout";

const Y = new Vector3(0, 1, 0);

export function buildOverlook(b: Build) {
  const shell = room(b, OVERLOOK);
  const at = (h: keyof typeof OVERLOOK_HOLES) => shell.frames.get(OVERLOOK_HOLES[h])!;
  stub(b, at("entry"), OVERLOOK_HOLES.entry.size, "gold-deep");
  stub(b, at("picture"), OVERLOOK_HOLES.picture.size, "gold-deep");
  const [cx, , cz] = OVERLOOK.center;
  const { x0, x1, z0, z1, y1 } = shell.inner;
  const sill = OVERLOOK_HOLES.window.sill;
  block(b, [0.5, 0.08, 2.9], [x1 - 0.25, sill - 0.04, cz], "gold", { solid: false, outline: true });
  const hide = OVERLOOK_HOLES.picture.at + cx;
  block(b, [hide + 1 - (x0 + 1.1), 2.6, 0.12], [(x0 + 1.1 + hide + 1) / 2, 1.3, z1 - 1.4], "plum-deep", { outline: true });
  block(b, [0.12, 2.6, 0.9], [hide + 1, 1.3, z1 - 0.95], "plum-deep", { outline: true });
  block(b, [hide + 1 - (x0 + 1.1) + 0.04, 0.08, 0.16], [(x0 + 1.1 + hide + 1) / 2, 2.64, z1 - 1.4], "gold", { solid: false });
  const plinth = withOutline(new Mesh(paint(faceted(new CylinderGeometry(0.9, 1.1, 0.7, 8)), "moonlit", 0.05), painted()));
  plinth.position.copy(world(b, [cx + 0.6, 0.35, cz - 0.4]));
  b.group.add(plinth);
  collider(b, [1.8, 0.7, 1.8], [cx + 0.6, 0.35, cz - 0.4]);
  block(b, [0.5, 0.5, 0.5], [cx + 0.6, 0.95, cz - 0.4], "gold", { outline: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    block(b, [0.5, 0.02, 0.5], [cx + 0.6 + Math.cos(a) * 2.2, 0.01, cz - 0.4 + Math.sin(a) * 2.2], i % 3 ? "turquoise" : "gold", { solid: false });
  }
  lamp(b, [1.2, 0.05, 1.2], [cx, y1 - 0.03, cz], "paper");
  lamp(b, [0.3, 0.05, 0.3], [x0 + 0.8, y1 - 0.03, z1 - 0.8], "gold");
  const d = new Vector3(-0.55, -0.62, 0.56).normalize();
  const up = Y.clone().addScaledVector(d, -Y.dot(d)).normalize();
  const above = frame(world(b, [x1 - 1.1, y1 - 2.7, z0 + 1.1]), d.clone().negate(), up, 1.5);
  return { entry: at("entry"), picture: at("picture"), window: at("window"), above };
}
