import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TextureLoader,
  Vector3,
  type Material,
  type Scene,
  type Texture,
} from "three";
import { box, sphere, type Body, type World } from "../../engine/physics3d";
import { rock, toon } from "../../engine/style";
import { palette } from "../../palette";
import type { NameStyleId } from "../../secrets/look";
import type { PartyTime } from "./slots";

export interface PropContext {
  scene: Scene;
  world: World;
  reduced: boolean;
  mobile: boolean;
  ink: Material;
  dims(): { halfW: number; halfH: number; front: number; back: number };
  time(): PartyTime;
  pulse(): number;
  tint(i: number): Color;
}

const hash = (n: number) => (((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1) + 1) % 1;

const never = (x: never): never => {
  throw new Error(`unhandled ${String(x)}`);
};

export function createBanner(ctx: PropContext) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 192;
  const g = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, side: DoubleSide, depthWrite: false });
  const mesh = new Mesh(new PlaneGeometry(1, 192 / 1024), material);
  mesh.visible = false;
  ctx.scene.add(mesh);
  let text = "";
  let styles: NameStyleId[] = [];
  let ceiling = false;
  let tick = 0;
  let rainbow = false;

  const paint = (hue: number) => {
    let echo = false;
    let upside = false;
    let segments = false;
    rainbow = false;
    for (const s of styles) {
      switch (s) {
        case "rainbow":
          rainbow = true;
          break;
        case "echo":
          echo = true;
          break;
        case "upside":
          upside = true;
          break;
        case "segments":
          segments = true;
          break;
        default:
          never(s);
      }
    }
    const { width: w, height: h } = canvas;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (upside) g.setTransform(-1, 0, 0, -1, w, h);
    g.fillStyle = "rgba(26,33,56,0.78)";
    g.beginPath();
    g.moveTo(0, 18);
    g.lineTo(w, 18);
    g.lineTo(w - 40, h / 2);
    g.lineTo(w, h - 18);
    g.lineTo(0, h - 18);
    g.lineTo(40, h / 2);
    g.closePath();
    g.fill();
    const family = segments ? "ui-monospace, Menlo, monospace" : getComputedStyle(document.body).fontFamily;
    let size = 110;
    g.font = `700 ${size}px ${family}`;
    const measured = g.measureText(text).width;
    if (measured > w - 160) size = Math.floor((size * (w - 160)) / measured);
    g.font = `700 ${size}px ${family}`;
    g.textBaseline = "middle";
    const total = g.measureText(text).width;
    let x = (w - total) / 2;
    const chars = [...text];
    if (echo)
      for (let k = 3; k >= 1; k--) {
        g.fillStyle = `rgba(162,107,255,${0.18 * (4 - k)})`;
        g.fillText(text, x + k * 7, h / 2 + k * 5);
      }
    chars.forEach((c, i) => {
      g.fillStyle = rainbow ? `hsl(${(i * 360) / Math.max(1, chars.length) + hue}, 85%, 62%)` : palette.cream;
      g.fillText(c, x, h / 2);
      x += g.measureText(c).width;
    });
    if (segments) {
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      for (let y = h / 2 - size * 0.42; y < h / 2 + size * 0.45; y += size * 0.22) g.fillRect(0, y, w, Math.max(2, size * 0.035));
      g.globalCompositeOperation = "source-over";
    }
    texture.needsUpdate = true;
  };

  return {
    set(next: string, nextStyles: NameStyleId[], onCeiling: boolean) {
      const changed = next !== text || nextStyles.join() !== styles.join();
      text = next;
      styles = nextStyles;
      ceiling = onCeiling;
      if (changed) paint(0);
    },
    update(show: boolean) {
      mesh.visible = show && !!text;
      if (!mesh.visible) return;
      const t = ctx.time();
      const { halfW, halfH } = ctx.dims();
      const calm = ctx.reduced;
      if (ceiling) {
        const width = Math.min(halfW * 1.7, ctx.mobile ? 4.6 : 10);
        mesh.scale.set(width, width, 1);
        mesh.position.set(0, halfH - 0.08, -2.8);
        mesh.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2).premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.t * (calm ? 0.1 : 0.8)));
      } else {
        const width = ctx.mobile ? Math.min(halfW * 1.6, 4) : Math.min(halfW * 0.72, 5.4);
        const hop = calm ? 0 : 0.12 * ctx.pulse();
        mesh.scale.set(width, width, 1);
        if (ctx.mobile) mesh.position.set(0, halfH * 0.42 - hop, -2);
        else mesh.position.set(-halfW * 0.6, 0.9 - hop, -2);
        mesh.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), (ctx.mobile ? 0 : 0.07) + (calm ? 0 : Math.sin(t.t * 1.1) * 0.035));
      }
      if (rainbow && !calm && tick++ % 4 === 0) paint((t.t * 90) % 360);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
      mesh.removeFromParent();
    },
  };
}

export function createGuests(ctx: PropContext) {
  const loader = new TextureLoader();
  const guests = new Map<string, { sprite: Sprite; texture: Texture; aspect: number }>();
  return {
    set(srcs: string[]) {
      for (const [src, g] of guests)
        if (!srcs.includes(src)) {
          g.sprite.removeFromParent();
          g.sprite.material.dispose();
          g.texture.dispose();
          guests.delete(src);
        }
      for (const src of srcs) {
        if (guests.has(src)) continue;
        const material = new SpriteMaterial({ transparent: true, depthWrite: false });
        const sprite = new Sprite(material);
        sprite.visible = false;
        const entry = { sprite, texture: null as unknown as Texture, aspect: 1 };
        entry.texture = loader.load(src, (tex) => {
          tex.colorSpace = SRGBColorSpace;
          const img = tex.image as HTMLImageElement;
          entry.aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
          material.map = tex;
          material.needsUpdate = true;
          sprite.visible = true;
        });
        guests.set(src, entry);
        ctx.scene.add(sprite);
      }
    },
    update() {
      const t = ctx.time();
      const { halfW, halfH } = ctx.dims();
      const n = guests.size;
      let i = 0;
      const h = ctx.mobile ? 1.5 : 2.4;
      for (const g of guests.values()) {
        const k = n > 1 ? i / (n - 1) : 0.5;
        const hop = ctx.reduced ? 0 : Math.abs(Math.sin((t.beat + i * 0.5) * Math.PI)) * 0.3;
        g.sprite.scale.set(h * g.aspect * (1 + 0.04 * hop), h * (1 - 0.05 * hop), 1);
        g.sprite.position.set((k * 2 - 1) * halfW * 0.72, -halfH + h / 2 + hop, -4.6);
        g.sprite.material.rotation = ctx.reduced ? 0 : Math.sin((t.beat + i) * (Math.PI / 2)) * 0.12;
        i++;
      }
    },
    dispose() {
      this.set([]);
    },
  };
}

export function createFlakes(ctx: PropContext) {
  const cap = ctx.reduced ? 40 : ctx.mobile ? 70 : 140;
  const geometry = new BoxGeometry(0.24, 0.025, 0.15);
  const mesh = new InstancedMesh(geometry, toon("#ffffff"), cap);
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  mesh.count = 0;
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);
  const bodies: Body[] = [];
  let on = false;
  let next = 0;
  const m = new Matrix4();
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3(1, 1, 1);
  const spawnAt = () => {
    const { halfW, halfH, back } = ctx.dims();
    return new Vector3((hash(next * 1.7) * 2 - 1) * (halfW - 0.2), halfH - 0.15, back * 0.85 * hash(next * 2.3));
  };
  const remove = () => {
    for (const b of bodies) ctx.world.remove(b);
    bodies.length = 0;
  };
  return {
    bodies,
    set(v: boolean) {
      on = v;
      if (!v) remove();
    },
    step(h: number) {
      if (!ctx.reduced) return;
      for (const b of bodies) {
        b.velocity.y -= 1.2 * h;
        b.wake();
      }
    },
    update(alpha: number) {
      if (on && bodies.length < cap && next % 2 === 0) {
        const body = ctx.world.add({
          shape: sphere(0.07),
          position: spawnAt(),
          velocity: new Vector3((hash(next) - 0.5) * 1.5, -1, 0),
          angular: new Vector3(hash(next + 1) * 8 - 4, hash(next + 2) * 8 - 4, hash(next + 3) * 8 - 4),
          linearDamping: 2.4,
          angularDamping: 0.3,
          restitution: 0.05,
          friction: 0.9,
          name: "party-flake",
        });
        bodies.push(body);
      }
      next++;
      const { halfH } = ctx.dims();
      mesh.count = 0;
      bodies.forEach((b, i) => {
        if (b.position.y < -halfH - 4 || Math.abs(b.position.z) > 30) b.teleport(spawnAt());
        b.interpolate(alpha, p, q);
        mesh.setMatrixAt(mesh.count, m.compose(p, q, s));
        mesh.setColorAt(mesh.count++, ctx.tint(i));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      remove();
      geometry.dispose();
      (mesh.material as Material).dispose();
      mesh.dispose();
      mesh.removeFromParent();
    },
  };
}

export function createSatellite(ctx: PropContext) {
  const r = ctx.mobile ? 0.24 : 0.32;
  const geometry = rock(1, 11, 1, 0.3, 0.95);
  const mesh = new Mesh(geometry, toon("moon"));
  mesh.add(new Mesh(geometry, ctx.ink));
  mesh.scale.setScalar(r);
  mesh.visible = false;
  ctx.scene.add(mesh);
  let body: Body | null = null;
  const target = new Vector3();
  let seen = false;
  const z = 0.9;
  return {
    get body() {
      return body;
    },
    z,
    set(on: boolean) {
      if (on && !body) body = ctx.world.add({ shape: sphere(r), kind: "kinematic", position: target.clone(), restitution: 0.8 });
      if (!on && body) {
        ctx.world.remove(body);
        body = null;
      }
      mesh.visible = !!body && seen;
    },
    aim(x: number, y: number) {
      target.set(x, y, z);
      if (body && !seen) body.teleport(target);
      seen = true;
      mesh.visible = !!body;
    },
    step(h: number) {
      if (!body) return;
      const p = body.position;
      const next = p.clone().lerp(target, Math.min(1, h * 14));
      body.drive(next, body.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0).normalize(), h * 1.5)), h);
    },
    update(alpha: number) {
      if (!body) return;
      body.interpolate(alpha, mesh.position, mesh.quaternion);
    },
    dispose() {
      this.set(false);
      geometry.dispose();
      (mesh.material as Material).dispose();
      mesh.removeFromParent();
    },
  };
}

export function createLogo(ctx: PropContext) {
  const size = ctx.mobile ? 0.7 : 1;
  const geometry = new BoxGeometry(size, size, 0.12);
  const texture = new TextureLoader().load("/images/whiteLogo.svg", (t) => (t.colorSpace = SRGBColorSpace));
  const face = new MeshBasicMaterial({ map: texture, transparent: true, color: new Color(palette.cream) });
  const side = new MeshBasicMaterial({ color: new Color(palette.ink) });
  const back = new MeshBasicMaterial({ color: new Color(palette.dusk) });
  const mesh = new Mesh(geometry, [side, side, side, side, face, back]);
  mesh.visible = false;
  ctx.scene.add(mesh);
  let body: Body | null = null;
  const throwIn = () => {
    const { halfW, halfH } = ctx.dims();
    body?.teleport(new Vector3(-halfW + size, halfH - size, 0.5));
    body?.velocity.set(4 + 2 * hash(Date.now()), 2, 0);
    body?.angular.set(1, 3, 6);
  };
  return {
    get body() {
      return body;
    },
    set(on: boolean) {
      if (on && !body) {
        body = ctx.world.add({ shape: box(size, size, 0.12), mass: 0.6, restitution: 0.55, friction: 0.4, angularDamping: 0.05, name: "party-logo" });
        throwIn();
      }
      if (!on && body) {
        ctx.world.remove(body);
        body = null;
      }
      mesh.visible = !!body;
    },
    update(alpha: number) {
      if (!body) return;
      const { halfH } = ctx.dims();
      if (body.position.y < -halfH - 5 || Math.abs(body.position.z) > 30) throwIn();
      body.interpolate(alpha, mesh.position, mesh.quaternion);
    },
    dispose() {
      this.set(false);
      geometry.dispose();
      for (const m of [face, side, back]) m.dispose();
      texture.dispose();
      mesh.removeFromParent();
    },
  };
}

