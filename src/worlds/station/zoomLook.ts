import { Look } from "../../engine/look";

export class ZoomLook extends Look {
  zoom = 1;

  move(dx: number, dy: number, kind: "mouse" | "touch") {
    super.move(dx * this.zoom, dy * this.zoom, kind);
  }

  update(dt: number) {
    super.update(dt * this.zoom);
  }
}
