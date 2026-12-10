import { Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, type WebGLRenderer } from "three";
import { createInteract, type Interact } from "../../../../engine/interact";
import { Controls, Look, bindLook, createTouchControls, type LookBinding, type TouchControls } from "../../../../engine/look";
import { CharacterController, Grabber, TriMesh, World, box, capsule, convexObject, sphere, uniform, type Body, type Shape } from "../../../../engine/physics3d";
import { disposeTree, moonlight, toon } from "../../../../engine/style";
import { Atmosphere } from "./atmosphere";
import { Bruises } from "./bruise";
import { buildFloor, heightAt, type Floor } from "./floor";
import { PLAY_RADIUS, type Spawn } from "./forest";
import { Basket, Lantern } from "./gear";
import { Jug } from "./jug";
import { buildMushroom, type MushroomModel } from "./mushroom";
import { lanternLit, lightRadius, sunlight } from "./ramp";
import type { Run } from "./run";
import { Spring } from "./spring";

const FIELD = { speed: 3.2, snap: 1.25, underside: 0.75, hold: 0.8, press: 0.03 };

type State = "hidden" | "rooted" | "held" | "loose" | "basket";

export interface Shroom {
  spawn: Spawn;
  mesh: Mesh;
  model: MushroomModel;
  grow: Spring;
  squash: Spring;
  bend: Spring;
  axis: Vector3;
  away: Vector3;
  state: State;
  delay: number;
  brushed: boolean;
  gripped: boolean;
  bruises: Bruises;
  body: Body | null;
  group: Group | null;
  off: (() => void) | null;
}

export interface FieldEvents {
  emerge(spawn: Spawn): void;
  press(): void;
  snap(): void;
  toss(): void;
  basket(spawn: Spawn): void;
}

const DAY_FOG = new Color("#5d6a45");
const DUSK_FOG = new Color("#3a2c4a");
const NIGHT_FOG = new Color("#05070f");
const SKY_DAY = new Color("#ffe9c4");
const SKY_NIGHT = new Color("#26335e");
const GROUND_DAY = new Color("#4a3a22");
const GROUND_NIGHT = new Color("#080a14");
const SUN_HIGH = new Color("#fff0d0");
const SUN_LOW = new Color("#ff7a3a");
const UP = new Vector3(0, 1, 0);
const START = new Vector3(0, 0, 1.2);

export class Field {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 140);
  readonly world = new World({ gravity: [uniform(new Vector3(0, -9.81, 0))] });
  readonly look = new Look({ pitch: -0.25 });
  readonly controls = new Controls();
  readonly character: CharacterController;
  readonly grabber: Grabber;
  readonly basket = new Basket();
  readonly shrooms = new Map<number, Shroom>();
  readonly height: (x: number, z: number) => number;
  readonly jug: Jug;
  fov = 70;
  pressed = -1;
  private floor: Floor;
  private atmosphere: Atmosphere;
  private lantern: Lantern;
  private sun: DirectionalLight;
  private sky: HemisphereLight;
  private fog = new Fog("#000000", 20, 60);
  private material = toon("#ffffff", { vertexColors: true });
  private interact: Interact;
  private binding: LookBinding;
  private touch: TouchControls;
  private heading = new Vector3();
  private side = new Vector3();
  private dir = new Vector3();
  private turnQ = new Quaternion();
  private yawQ = new Quaternion();
  private grabAt = new Vector3();
  private moved = 0;
  private lever = 1;

  constructor(
    private run: Run,
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    private reduced: boolean,
    private events: FieldEvents,
  ) {
    const forest = run.forest;
    this.height = heightAt(forest.seed);
    this.floor = buildFloor(forest);
    this.atmosphere = new Atmosphere(forest, reduced);
    this.jug = new Jug(forest, this.height(forest.jug.x, forest.jug.z), reduced);
    const lights = moonlight(this.scene);
    this.sun = lights.children[0] as DirectionalLight;
    this.sky = lights.children[1] as HemisphereLight;
    this.scene.add(this.sun.target, this.floor.group, this.atmosphere.group, this.jug.group, this.basket.group, this.camera);
    this.scene.fog = this.fog;
    this.scene.background = new Color();
    this.lantern = new Lantern(this.camera);
    this.material.side = DoubleSide;

    this.world.addMesh(TriMesh.heightfield(this.height, { size: PLAY_RADIUS * 2 + 8, segments: 80 }));
    const fixed = (shape: Shape, x: number, y: number, z: number, q?: Quaternion) =>
      this.world.add({ shape, kind: "static", position: new Vector3(x, y, z), quaternion: q });
    for (const t of forest.trees) fixed(capsule(t.r, t.height), t.x, this.height(t.x, t.z) + t.height / 2, t.z);
    for (const r of forest.rocks) fixed(box(r.r * 1.8, r.r * 0.8, r.r * 1.8), r.x, this.height(r.x, r.z) + r.r * 0.25, r.z);
    for (const s of forest.stumps) fixed(box(s.r * 2, s.h, s.r * 2), s.x, this.height(s.x, s.z) + s.h / 2, s.z);
    for (const l of forest.logs) {
      const along = new Vector3(Math.cos(l.angle), 0, Math.sin(l.angle));
      fixed(capsule(l.r, l.length + l.r * 2), l.x, this.height(l.x, l.z) + l.r, l.z, new Quaternion().setFromUnitVectors(UP, along));
    }
    fixed(capsule(0.35, 0.93), forest.jug.x, this.height(forest.jug.x, forest.jug.z) + 0.47, forest.jug.z);

    this.character = new CharacterController(this.world, { position: START.clone().setY(this.height(START.x, START.z)), speed: FIELD.speed });
    this.grabber = new Grabber(this.world, this.character.body);
    this.touch = createTouchControls(root, this.controls);
    this.binding = bindLook(canvas, this.look, { controls: this.controls, claim: this.touch.claim });
    this.interact = createInteract({
      root,
      surface: canvas,
      camera: this.camera,
      look: this.look,
      intercept: () => this.release(),
    });
    this.interact.register({ id: "jug", label: "Water jug", object: this.jug.group });

    for (const spawn of forest.spawns) {
      const model = buildMushroom(spawn.traits, spawn.variant, spawn.size, "field", spawn.traits.substrate !== "wood");
      const mesh = new Mesh(model.geometry, this.material);
      mesh.position.set(spawn.x, this.height(spawn.x, spawn.z) + spawn.y, spawn.z);
      mesh.rotation.y = spawn.yaw;
      mesh.visible = false;
      mesh.scale.setScalar(0.001);
      this.scene.add(mesh);
      const near = Math.hypot(spawn.x - START.x, spawn.z - START.z);
      this.shrooms.set(spawn.id, {
        spawn,
        mesh,
        model,
        grow: Spring.make(0, reduced, 120, 9),
        squash: Spring.make(1, reduced, 260, 9),
        bend: Spring.make(0, reduced, 90, 7),
        axis: new Vector3(1, 0, 0),
        away: new Vector3(0, 0, -1),
        state: "hidden",
        delay: spawn.emerge === 0 && !reduced ? 0.35 + 0.08 * near : 0,
        brushed: false,
        gripped: false,
        bruises: new Bruises(model, spawn.traits.bruise),
        body: null,
        group: null,
        off: null,
      });
    }
    this.update(0, 0, false);
  }

  private emerge(s: Shroom) {
    s.state = "rooted";
    s.mesh.visible = true;
    s.grow.target = 1;
    s.body = this.world.add({ shape: sphere(Math.max(0.08, s.model.radius * 0.6)), kind: "static", position: s.mesh.position.clone().addScaledVector(UP, s.model.height * 0.55) });
    s.off = this.interact.register({
      id: `shroom:${s.spawn.id}`,
      object: s.mesh,
      enabled: () => s.state === "rooted" && !this.grabber.held,
      grip: {
        motion: { kind: "slide", axis: s.away },
        start: (point) => {
          s.gripped = true;
          this.moved = 0;
          this.grabAt.copy(point);
          s.away.copy(s.mesh.position).sub(this.character.feet).setY(0).normalize();
          s.axis.crossVectors(UP, s.away);
          this.lever = Math.max(0.03, point.y - s.mesh.position.y);
        },
        move: (push) => {
          const next = Math.max(-0.25, Math.min(FIELD.snap, s.bend.x + push / this.lever));
          const applied = next - s.bend.x;
          s.bend.x = next;
          s.bend.v = 0;
          this.moved += Math.abs(applied);
          if (next >= FIELD.snap) this.snap(s);
          return applied * this.lever;
        },
        end: () => {
          s.gripped = false;
          if (s.state !== "rooted") return;
          s.bend.target = 0;
          if (this.moved < FIELD.press) this.press(s);
        },
      },
    });
  }

  private press(s: Shroom) {
    s.mesh.updateMatrixWorld();
    s.bruises.press(s.mesh.worldToLocal(this.grabAt.clone()));
    s.squash.v -= this.reduced ? 0 : 3;
    this.pressed = s.spawn.id;
    this.events.press();
  }

  private snap(s: Shroom) {
    this.interact.release();
    s.off?.();
    s.off = null;
    if (s.body) this.world.remove(s.body);
    s.gripped = false;
    s.grow.x = s.grow.target = 1;
    s.squash.x = s.squash.target = 1;
    s.mesh.scale.setScalar(1);
    const group = new Group();
    group.position.copy(s.mesh.position);
    group.quaternion.copy(s.mesh.quaternion);
    s.mesh.position.set(0, 0, 0);
    s.mesh.quaternion.identity();
    group.add(s.mesh);
    this.scene.add(group);
    const hull = convexObject(group, 40);
    const body = this.world.add({ shape: hull.shape, position: group.position.clone().add(hull.center.clone().applyQuaternion(group.quaternion)), quaternion: group.quaternion, mass: 0.15, friction: 0.8, restitution: 0.1 });
    this.world.bind(body, group);
    s.body = body;
    s.group = group;
    s.state = "held";
    this.grabber.grab(body, body.position.clone(), this.camera.position);
    this.grabber.distance = FIELD.hold;
    s.off = this.interact.register({
      id: `loose:${s.spawn.id}`,
      object: group,
      enabled: () => s.state === "loose",
      act: () => {
        s.state = "held";
        this.grabber.grab(body, body.position, this.camera.position);
        this.grabber.distance = FIELD.hold;
        this.events.snap();
      },
    });
    this.events.snap();
  }

  get held() {
    for (const s of this.shrooms.values()) if (s.state === "held") return s;
    return null;
  }

  get overBasket() {
    const body = this.grabber.held;
    if (!body) return false;
    const b = this.basket.group.position;
    return Math.hypot(body.position.x - b.x, body.position.z - b.z) < 0.28 && body.position.y > b.y - 0.08 && body.position.y < b.y + 0.5;
  }

  private release() {
    const s = this.held;
    if (!s || !s.body) return false;
    if (this.overBasket) {
      this.grabber.release();
      this.world.remove(s.body);
      this.world.unbind(s.group!);
      this.scene.remove(s.group!);
      s.model.geometry.dispose();
      s.off?.();
      s.off = null;
      s.state = "basket";
      this.basket.add(s.spawn.traits);
      this.events.basket(s.spawn);
      return true;
    }
    this.grabber.throw(this.camera.getWorldDirection(this.dir), UP);
    s.state = "loose";
    this.events.toss();
    return true;
  }

  get hovered() {
    const id = this.interact.hovered?.id ?? "";
    return id.startsWith("shroom:") ? Number(id.slice(7)) : -1;
  }

  get underside() {
    for (const s of this.shrooms.values()) if (s.gripped && s.bend.x > FIELD.underside) return true;
    return false;
  }

  get speed() {
    return this.character.body.velocity.clone().setY(0).length();
  }

  get player() {
    return this.character.feet;
  }

  get locked() {
    return this.binding.locked;
  }

  suspend(on: boolean) {
    this.binding.suspend(on);
    if (on) {
      this.interact.release();
      this.controls.clear();
    }
  }

  available(s: Shroom) {
    return s.state === "rooted" && this.run.available(s.spawn);
  }

  stand(x: number, z: number) {
    this.character.teleport(new Vector3(x, this.height(x, z), z));
  }

  face(target: Vector3) {
    const d = target.clone().sub(this.character.eye(1));
    this.look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
  }

  lookAtBasket() {
    const d = this.basket.group.position.clone().sub(this.character.eye(1));
    this.look.set(this.look.yaw, Math.atan2(d.y, Math.hypot(d.x, d.z)));
  }

  capOf(id: number) {
    const s = this.shrooms.get(id)!;
    return s.mesh.position.clone().addScaledVector(UP, s.model.height * 0.75);
  }

  private bound() {
    const p = this.character.body.position;
    const r = Math.hypot(p.x, p.z);
    if (r <= PLAY_RADIUS) return;
    p.x *= PLAY_RADIUS / r;
    p.z *= PLAY_RADIUS / r;
    const v = this.character.body.velocity;
    const out = (v.x * p.x + v.z * p.z) / PLAY_RADIUS;
    if (out > 0) {
      v.x -= (out * p.x) / PLAY_RADIUS;
      v.z -= (out * p.z) / PLAY_RADIUS;
    }
  }

  private brush() {
    const feet = this.character.feet;
    const speed = this.speed;
    for (const s of this.shrooms.values()) {
      if (s.state !== "rooted") continue;
      const near = Math.hypot(s.spawn.x - feet.x, s.spawn.z - feet.z) < 0.45 + s.model.radius;
      if (near && !s.brushed && speed > 1) s.squash.v += this.reduced ? 0 : 5;
      s.brushed = near;
    }
    const jug = this.run.forest.jug;
    if (Math.hypot(feet.x - jug.x, feet.z - jug.z) < 0.75 && speed > 0.5) this.jug.bump(this.reduced ? 0 : 2.5);
  }

  update(dt: number, time: number, playing: boolean) {
    const t = this.run.t;
    const sun = sunlight(t);
    const lit = lanternLit(t);
    const radius = lightRadius(t);

    if (playing) this.controls.read(this.character.input);
    else Object.assign(this.character.input, { x: 0, z: 0, run: false, jump: false, crouch: false });
    this.character.yaw = this.look.yaw;
    this.character.pitch = this.look.pitch;
    this.grabber.aim(this.character.eye(1), this.camera.getWorldDirection(this.dir));
    if (dt > 0) this.world.step(dt);
    this.bound();
    this.world.sync();
    this.brush();
    this.character.place(this.camera, this.look.pitch, this.world.alpha, dt, { fov: this.fov, reduced: this.reduced });

    this.character.heading(this.heading);
    this.side.crossVectors(this.heading, UP);
    const feet = this.character.feet;
    this.basket.group.position.copy(feet).addScaledVector(UP, 0.75).addScaledVector(this.heading, 0.25).addScaledVector(this.side, 0.24);
    this.basket.group.rotation.y = this.look.yaw;

    for (const s of this.shrooms.values()) {
      if (s.state === "hidden") {
        if (s.spawn.emerge > t) continue;
        s.delay -= dt;
        if (s.delay > 0) continue;
        this.emerge(s);
        if (s.spawn.emerge > 0) this.events.emerge(s.spawn);
        else if (this.reduced) s.grow.x = 1;
      }
      if (s.state === "basket") continue;
      s.bruises.update(dt);
      if (s.state !== "rooted") continue;
      const g = Math.max(0.001, s.grow.step(dt));
      const q = s.squash.step(dt);
      if (!s.gripped) s.bend.step(dt);
      this.yawQ.setFromAxisAngle(UP, s.spawn.yaw);
      s.mesh.quaternion.copy(this.turnQ.setFromAxisAngle(s.axis, s.bend.x)).multiply(this.yawQ);
      s.mesh.scale.set(g * (2 - q) ** 0.5, g * q, g * (2 - q) ** 0.5);
    }

    const flicker = this.reduced ? 1 : 0.92 + 0.08 * Math.sin(time * 13) * Math.sin(time * 7.3);
    this.lantern.set(lit, (lit ? 30 : 0) * flicker, radius * 1.7, this.reduced ? 0 : Math.sin(time * 1.7) * 0.05 * Math.min(1, this.speed / 3));

    this.sky.color.copy(SKY_NIGHT).lerp(SKY_DAY, sun);
    this.sky.groundColor.copy(GROUND_NIGHT).lerp(GROUND_DAY, sun);
    this.sky.intensity = 0.42 + 1.15 * sun;
    this.sun.color.copy(SUN_LOW).lerp(SUN_HIGH, Math.pow(sun, 0.6));
    this.sun.intensity = 2.3 * Math.pow(sun, 1.3);
    this.sun.position.set(feet.x - 8, 3 + 9 * sun, feet.z - 4);
    this.sun.target.position.copy(feet);
    const fogColor = sun > 0.5 ? DUSK_FOG.clone().lerp(DAY_FOG, (sun - 0.5) * 2) : NIGHT_FOG.clone().lerp(DUSK_FOG, sun * 2);
    this.fog.color.copy(fogColor);
    (this.scene.background as Color).copy(fogColor);
    this.fog.near = lit ? radius * 0.3 : 18 + 10 * sun;
    this.fog.far = lit ? radius * 1.7 : 46 + 20 * sun;

    this.atmosphere.update(time, sun, feet.x, feet.z, this.camera);
    this.jug.update(dt);
    this.interact.update();
  }

  render(renderer: WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.interact.dispose();
    this.binding.dispose();
    this.touch.dispose();
    this.grabber.release();
    this.character.dispose();
    this.world.clear();
    for (const s of this.shrooms.values()) if (s.state !== "basket") s.model.geometry.dispose();
    this.material.dispose();
    this.floor.dispose();
    this.atmosphere.dispose();
    this.jug.dispose();
    disposeTree(this.basket.group);
    disposeTree(this.lantern.group);
    this.lantern.light.dispose();
    this.sun.dispose();
    this.sky.dispose();
  }
}
