import { CanvasTexture, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, Scene, WebGLRenderer } from "three";
import { buildBase, buildMushroom } from "./mushroom";
import type { Traits } from "./traits";

export class Thumbs {
  private renderer = new WebGLRenderer({ antialias: true, alpha: true });
  private scene = new Scene();
  private camera = new PerspectiveCamera(28, 1, 0.05, 50);
  private pivot = new Group();
  private material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  private shadow: Mesh;
  private shadowTexture: CanvasTexture;

  constructor() {
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(this.pivot, new HemisphereLight("#fff6e6", "#5c4a3a", 1.25));
    const key = new DirectionalLight("#ffe6c2", 2.5);
    key.position.set(-2.5, 3.5, 3);
    const rim = new DirectionalLight("#a9c8ff", 1.4);
    rim.position.set(2.5, 1.2, -3);
    const fill = new DirectionalLight("#ffd9a8", 0.5);
    fill.position.set(2, -1.5, 2);
    this.scene.add(key, rim, fill);
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(40,30,20,0.42)");
    g.addColorStop(1, "rgba(40,30,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.shadowTexture = new CanvasTexture(c);
    this.shadowTexture.colorSpace = SRGBColorSpace;
    this.shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
  }

  render(traits: Traits, variant: number, px: number) {
    const model = buildMushroom(traits, variant, 1, "inspect", false);
    const centre = model.height * 0.48;
    const mesh = new Mesh(model.geometry, this.material);
    const base = new Mesh(buildBase(traits, variant, 1), this.material);
    mesh.position.y = base.position.y = -centre;
    this.pivot.add(mesh, base);
    this.pivot.rotation.set(0.38, -0.55, 0);
    const reach = Math.max(model.height * 0.62, model.radius * 1.75);
    const d = reach / Math.sin((this.camera.fov * Math.PI) / 360);
    this.camera.position.set(0, d * 0.2, d);
    this.camera.lookAt(0, 0, 0);
    this.shadow.position.y = -centre - 0.02;
    this.shadow.scale.setScalar(model.radius * 5);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(px, px, false);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL("image/png");
    this.pivot.remove(mesh, base);
    model.geometry.dispose();
    base.geometry.dispose();
    return url;
  }

  dispose() {
    this.material.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as MeshBasicMaterial).dispose();
    this.shadowTexture.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
