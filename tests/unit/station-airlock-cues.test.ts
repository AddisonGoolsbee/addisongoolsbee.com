// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { BAND, createAirlock, refusals, stepAirlock, TURNS, VENT_TO, type AirlockNote } from "../../src/worlds/station/airlock";
import { createAirlockView } from "../../src/worlds/station/airlockView";
import type { Cue } from "../../src/worlds/station/sound";

beforeAll(() => {
  const ctx: unknown = new Proxy(function () {}, { get: () => ctx, apply: () => ctx, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as RenderingContext);
});

function room({ calm = false, open = false, aim = "", near = false } = {}) {
  const scene = new THREE.Scene();
  const notes: AirlockNote[] = [];
  const played: Cue[] = [];
  const view = createAirlockView(scene, open, {
    play: (c) => played.push(c),
    aimed: (id) => aim === id,
    near: () => near,
    hiss: () => {},
    note: (n) => notes.push(n),
    calm,
    opened: () => {},
    relieved: () => {},
  });
  const target = (id: string) => view.targets.find((t) => t.id === id)!;
  const tapLever = () => {
    const grip = target("airlock-lever").grip!;
    grip.start!(new THREE.Vector3());
    grip.end!(true);
  };
  const set = (pressure: number, wheel: number, popping = false) => {
    view.model.pressure = pressure;
    view.model.wheel = wheel;
    view.model.relief = popping ? 1 : 0;
  };
  return { scene, view, notes, played, target, tapLever, set };
}

const cueParts = (scene: THREE.Scene) => {
  const glow: number[] = [];
  let needle = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    const type = m.geometry?.type;
    if (type === "RingGeometry" || type === "TorusGeometry") glow.push((m.material as THREE.Material).opacity, m.scale.x);
    if (type === "BoxGeometry" && (m.geometry as THREE.BoxGeometry).parameters.width === 0.02) needle = m.rotation.z;
    if ((o as THREE.Sprite).isSprite && o.position.z === -0.05) glow.push((o as THREE.Sprite).material.opacity);
    if (type === "BufferGeometry" && m.material instanceof THREE.MeshLambertMaterial) glow.push(m.material.emissive.r);
  });
  return { needle, glow };
};

describe("airlock refusal reasons", () => {
  it("names what is wrong", () => {
    const a = createAirlock();
    const at = (p: number, w: number, relief = 0) => {
      a.pressure = p;
      a.wheel = w;
      a.relief = relief;
      return refusals(a);
    };
    expect(at(1.14, 0)).toEqual(["over"]);
    expect(at(1.12, 0)).toEqual([]);
    expect(at(1.1104, 0)).toEqual([]);
    expect(at(0.9351, 0)).toEqual([]);
    expect(at(0.93, 0)).toEqual(["under"]);
    expect(at(1.08, 0, 0.5)).toEqual(["over"]);
    expect(at(1.08, TURNS, 0.5)).toEqual(["over", "open"]);
    expect(at(1.14, TURNS)).toEqual(["over", "open"]);
    expect(at(1.0, TURNS)).toEqual(["open"]);
    expect(at(0.5, 0)).toEqual(["under"]);
    expect(at(0.5, TURNS)).toEqual(["under", "open"]);
    expect(at(1.0, 0)).toEqual([]);
  });

  it("holds the band once the valve is nudged one click off shut", () => {
    const a = createAirlock();
    a.pressure = 1.0;
    a.wheel = 1 / 8;
    for (let t = 0; t < 120; t += 1 / 60) stepAirlock(a, { torque: 0, lever: null }, 1 / 60);
    expect(a.pressure).toBe(1.0);
    expect(a.state).toBe("equal");
  });
});

describe("a refused lever shows why", () => {
  const cases: [string, number, number, boolean, AirlockNote[]][] = [
    ["a relief pop", 1.12, 0, true, ["airlock:over"]],
    ["the valve open", 1.0, TURNS, false, ["airlock:open"]],
    ["under the band", 0.4, 0, false, ["airlock:under"]],
    ["a relief pop with the valve open", 1.12, TURNS, true, ["airlock:over", "airlock:open"]],
    ["under the band with the valve open", 0.4, TURNS, false, ["airlock:under", "airlock:open"]],
  ];
  for (const [name, pressure, wheel, popping, want] of cases) {
    it(`a click on the lever during ${name} cues ${want.join(" and ")}`, () => {
      const r = room();
      r.set(pressure, wheel, popping);
      r.tapLever();
      expect(r.played).toContain("deny");
      expect(r.notes).toEqual(want);
      const cue = r.view.cue;
      for (const k of ["over", "under", "open"] as const) expect(cue[k] > 0).toBe(want.includes(`airlock:${k}`));
    });
  }

  it("a full pull that jams cues the reason once", () => {
    const r = room();
    r.set(1.0, TURNS);
    const grip = r.target("airlock-lever").grip!;
    grip.start!(new THREE.Vector3());
    grip.move(1);
    r.view.update(1 / 60, 0);
    grip.end!(false);
    expect(r.view.model.jammed).toBe(true);
    expect(r.notes).toEqual(["airlock:open"]);
    expect(r.view.cue.open).toBeGreaterThan(0);
  });

  it("a click with the pressure steady refuses nothing", () => {
    const r = room();
    r.set(1.0, 0);
    r.tapLever();
    expect(r.notes).toEqual([]);
    expect(r.played).not.toContain("deny");
  });

  it("the cue lights the gauge and wheel, then clears", () => {
    const r = room();
    const idle = cueParts(r.scene);
    r.set(1.12, TURNS);
    r.tapLever();
    r.view.update(1 / 60, 0.1);
    expect(cueParts(r.scene)).not.toEqual(idle);
    for (let t = 0; t < 4; t += 1 / 60) r.view.update(1 / 60, 0.2 + t);
    expect(r.view.cue).toEqual({ over: 0, under: 0, open: 0 });
  });

  for (const [name, pressure, wheel, popping, part] of [
    ["needle shakes", VENT_TO, 0, true, "needle"],
    ["gauge band flashes", VENT_TO, 0, true, "glow"],
    ["gauge under stretch pulses", 0.4, 0, false, "glow"],
    ["valve wheel pulses", 1.0, TURNS, false, "glow"],
  ] as const) {
    it(`the ${name} only without reduced motion, and holds a steady colour with it`, () => {
      for (const calm of [false, true]) {
        const r = room({ calm });
        r.set(pressure, wheel);
        for (let t = 0; t < 2; t += 1 / 60) r.view.update(1 / 60, t);
        const idle = cueParts(r.scene)[part];
        r.set(pressure, wheel, popping);
        r.tapLever();
        r.view.update(1 / 60, 2.11);
        const a = cueParts(r.scene)[part];
        r.view.update(1 / 60, 2.17);
        const b = cueParts(r.scene)[part];
        if (calm) expect(b).toEqual(a);
        else expect(b).not.toEqual(a);
        if (part === "glow") expect(a).not.toEqual(idle);
      }
    });
  }

  it("an overfill venting by itself with the valve open shows over and open, without a note", () => {
    const r = room();
    r.set(BAND[1] + 0.019, TURNS);
    for (let i = 0; i < 120 && r.view.model.relief <= 0; i++) r.view.update(1 / 60, i / 60);
    expect(r.view.model.relief).toBeGreaterThan(0);
    expect(r.view.cue.over).toBeGreaterThan(0);
    expect(r.view.cue.open).toBeGreaterThan(0);
    expect(r.notes).toEqual([]);
  });
});

const rim = (scene: THREE.Scene) => {
  let red = 0;
  let ring = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.material instanceof THREE.MeshLambertMaterial && m.parent?.children.some((c) => (c as THREE.Mesh).geometry?.type === "RingGeometry" && ((c as THREE.Mesh).geometry as THREE.RingGeometry).parameters.innerRadius === 0.285)) red = m.material.emissive.r;
    if (m.geometry?.type === "RingGeometry" && (m.geometry as THREE.RingGeometry).parameters.innerRadius === 0.285) ring = (m.material as THREE.MeshBasicMaterial).opacity;
  });
  return Math.min(red / 0.8, ring);
};

const reliefRing = (scene: THREE.Scene) => {
  let ring: THREE.Mesh | null = null;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry?.type === "TorusGeometry" && (m.geometry as THREE.TorusGeometry).parameters.radius === 0.15) ring = m;
  });
  return ring!;
};

describe("an over refusal points at the relief valve", () => {
  for (const calm of [false, true]) {
    it(`tints the gauge rim red and lights the relief valve only for over${calm ? ", with reduced motion" : ""}`, () => {
      for (const [pressure, wheel, over] of [
        [1.12, 0, true],
        [1.12, TURNS, true],
        [0.4, 0, false],
        [1.0, TURNS, false],
      ] as const) {
        const r = room({ calm });
        r.set(pressure, wheel, over);
        r.view.update(1 / 60, 0);
        const quiet = rim(r.scene);
        r.tapLever();
        r.view.update(1 / 60, 0.05);
        expect(quiet).toBe(0);
        if (over) {
          expect(rim(r.scene)).toBe(1);
          r.view.update(1 / 60, 0.09);
          expect(rim(r.scene)).toBe(1);
          expect(r.view.relief).toBe(1);
          expect(reliefRing(r.scene).visible).toBe(true);
        } else {
          expect(rim(r.scene)).toBe(0);
          expect(r.view.relief).toBe(0);
          expect(reliefRing(r.scene).visible).toBe(false);
        }
      }
    });
  }

  it("a shut room at the top of the gauge never sits over the band: the relief pops, vents to the floor and the lamp goes green, with the relief valve dark again", () => {
    const r = room();
    r.set(1.12, 0);
    r.view.update(1 / 60, 0);
    expect(r.view.model.state).toBe("equal");
    expect(r.view.relief).toBe(0);
    r.set(1.14, 0);
    const events: number[] = [];
    for (let t = 0; t < 4; t += 1 / 60) {
      r.view.update(1 / 60, t);
      events.push(r.view.model.relief);
    }
    expect(Math.max(...events)).toBeGreaterThan(0);
    expect(r.played).toContain("relief");
    expect(r.view.model.pressure).toBeCloseTo(VENT_TO, 6);
    expect(r.view.model.state).toBe("equal");
    expect(r.view.relief).toBe(0);
    expect(reliefRing(r.scene).visible).toBe(false);
  });

  for (const [name, tap] of [["after an over refusal", true]] as const) {
    it(`the relief valve ${name} pulses only without reduced motion`, () => {
      for (const calm of [false, true]) {
        const r = room({ calm });
        r.set(1.12, 0, true);
        if (tap) r.tapLever();
        r.view.update(1 / 60, 0.11);
        const ring = reliefRing(r.scene);
        const a = [(ring.material as THREE.Material).opacity, ring.scale.x];
        r.view.update(1 / 60, 0.33);
        const b = [(ring.material as THREE.Material).opacity, ring.scale.x];
        expect(a[0]).toBeGreaterThan(0);
        if (calm) expect(b).toEqual(a);
        else expect(b).not.toEqual(a);
      }
    });
  }
});

describe("a click on the lever in the ready state", () => {
  for (const [how, pull] of [
    ["click", (r: ReturnType<typeof room>) => r.tapLever()],
    ["E", (r: ReturnType<typeof room>) => r.target("airlock-lever").press!()],
  ] as const) {
    it(`pulls it down and opens the inner door on ${how}, the way a drag does`, () => {
      const r = room();
      r.set(1.0, 0);
      r.view.update(1 / 60, 0);
      expect(r.view.model.state).toBe("equal");
      pull(r);
      r.view.update(1 / 60, 1 / 60);
      expect(r.view.model.lever).toBeGreaterThan(0);
      expect(r.view.model.lever).toBeLessThan(1);
      for (let t = 0; t < 4 && r.view.model.state !== "open"; t += 1 / 60) r.view.update(1 / 60, t);
      expect(r.view.model.state).toBe("open");
      expect(r.played.filter((c) => c === "clunk" || c === "bolt" || c === "rumble")).toEqual(["clunk", "bolt", "bolt", "bolt", "bolt", "rumble"]);
      expect(r.played).not.toContain("deny");
      expect(r.notes).toEqual([]);
    });
  }
});

describe("the valve wheel shows it turns", () => {
  const tapWheel = (r: ReturnType<typeof room>) => {
    const grip = r.target("airlock-wheel").grip!;
    grip.start!(new THREE.Vector3());
    grip.end!(true);
  };
  for (const [how, nudge] of [
    ["click", tapWheel],
    ["E", (r: ReturnType<typeof room>) => r.target("airlock-wheel").press!()],
  ] as const) {
    it(`a ${how} nudges it toward open and springs back, leaving the valve as it was`, () => {
      const r = room();
      r.view.update(1 / 60, 0);
      nudge(r);
      expect(r.played).toEqual(["click"]);
      let peak = 0;
      for (let t = 0; t < 2; t += 1 / 60) {
        r.view.update(1 / 60, t);
        peak = Math.max(peak, r.view.nudge);
      }
      expect(peak).toBeGreaterThan(0.15);
      expect(Math.abs(r.view.nudge)).toBeLessThan(0.01);
      expect(r.view.model.wheel).toBe(0);
      expect(r.view.model.state).toBe("vacuum");
    });
  }

  it("shows the turn arrows only while it is aimed at, and briefly after a nudge", () => {
    const aimed = room({ aim: "airlock-wheel" });
    const away = room();
    for (let t = 0; t < 1; t += 1 / 60) [aimed, away].forEach((r) => r.view.update(1 / 60, t));
    expect(aimed.view.arrows).toBeGreaterThan(0.3);
    expect(away.view.arrows).toBe(0);
    away.target("airlock-wheel").press!();
    away.view.update(1 / 60, 1);
    away.view.update(1 / 60, 1.1);
    expect(away.view.arrows).toBeGreaterThan(0);
  });

  it("rocks while you are in the room until it is first turned", () => {
    const r = room({ near: true });
    const mesh = r.target("airlock-wheel").meshes[0];
    let rocked = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      r.view.update(1 / 60, t);
      rocked = Math.max(rocked, mesh.rotation.x - r.view.model.wheel * Math.PI * 2);
    }
    expect(rocked).toBeGreaterThan(0.2);
    const grip = r.target("airlock-wheel").grip!;
    grip.start!(new THREE.Vector3());
    grip.move(Math.PI);
    grip.end!(false);
    rocked = 0;
    for (let t = 3; t < 6; t += 1 / 60) {
      r.view.update(1 / 60, t);
      rocked = Math.max(rocked, Math.abs(mesh.rotation.x - r.view.model.wheel * Math.PI * 2));
    }
    expect(rocked).toBeLessThan(0.01);
  });
});

describe("the inner door", () => {
  it("is named while it is shut and not once it is open", () => {
    const r = room();
    const door = r.target("airlock-door");
    expect(door.label()).toBe("Inner door");
    expect(door.enabled!()).toBe(true);
    expect(room({ open: true }).target("airlock-door").enabled!()).toBe(false);
  });
});

const wheelRing = (scene: THREE.Scene) => {
  let ring: THREE.Mesh | null = null;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry?.type === "TorusGeometry" && (m.geometry as THREE.TorusGeometry).parameters.radius === 0.42) ring = m;
  });
  return ring!;
};

const onScreen = (from: THREE.Vector3, at: THREE.Vector3) => {
  const cam = new THREE.PerspectiveCamera(70, 1280 / 800, 0.05, 100);
  cam.position.copy(from);
  cam.lookAt(at);
  cam.updateMatrixWorld();
  return (p: THREE.Vector3) => {
    const v = p.clone().project(cam);
    return new THREE.Vector2((v.x * 0.5 + 0.5) * 1280, (0.5 - v.y * 0.5) * 800);
  };
};

describe("an under refusal points at the valve wheel", () => {
  it("a room shut under the band lights the wheel softly and slowly, and a refused pull lights it fully and fast with the under arc and the deny sound", () => {
    const r = room();
    r.set(0.85, TURNS);
    r.view.update(1 / 60, 0);
    expect(r.view.model.state).toBe("filling");
    expect(r.view.wheelLit).toBe(0);
    r.set(0.85, 0);
    const soft: number[] = [];
    for (let t = 0; t < 1.6; t += 1 / 60) {
      r.view.update(1 / 60, t);
      soft.push((wheelRing(r.scene).material as THREE.MeshBasicMaterial).opacity);
    }
    expect(r.view.model.state).toBe("stuck");
    expect(r.view.wheelLit).toBeCloseTo(0.4, 6);
    expect(wheelRing(r.scene).visible).toBe(true);
    expect(Math.max(...soft) - Math.min(...soft)).toBeGreaterThan(0.1);
    expect(Math.max(...soft)).toBeLessThan(0.4);
    r.tapLever();
    expect(r.played).toContain("deny");
    expect(r.notes).toEqual(["airlock:under"]);
    const full: number[] = [];
    for (let t = 0; t < 1; t += 1 / 60) {
      r.view.update(1 / 60, 1.6 + t);
      full.push((wheelRing(r.scene).material as THREE.MeshBasicMaterial).opacity);
    }
    expect(r.view.wheelLit).toBe(1);
    expect(r.view.cue.under).toBeGreaterThan(0);
    expect(Math.max(...full)).toBeGreaterThan(0.7);
    for (let t = 0; t < 3; t += 1 / 60) r.view.update(1 / 60, 2.6 + t);
    expect(r.view.wheelLit).toBeCloseTo(0.4, 6);
    r.set(1.0, 0);
    r.view.update(1 / 60, 6);
    expect(r.view.model.state).toBe("equal");
    expect(r.view.wheelLit).toBe(0);
    expect(wheelRing(r.scene).visible).toBe(false);
  });

  it("with reduced motion the wheel holds a steady soft glow under the band", () => {
    const r = room({ calm: true });
    r.set(0.85, 0);
    const seen = new Set<number>();
    for (let t = 0; t < 1; t += 1 / 60) {
      r.view.update(1 / 60, t);
      seen.add((wheelRing(r.scene).material as THREE.MeshBasicMaterial).opacity);
    }
    expect([...seen]).toEqual([0.4 * 0.7]);
  });

  for (const d of [1.1, 3]) {
    it(`a refused pull jolts the lever clearly on a desktop screen from ${d} m`, () => {
      const r = room();
      r.set(0.85, 0);
      for (let t = 0; t < 1; t += 1 / 60) r.view.update(1 / 60, t);
      const handle = r.target("airlock-lever").meshes[0];
      const tip = () => {
        r.scene.updateMatrixWorld(true);
        return handle.localToWorld(new THREE.Vector3(0, 0.53, 0));
      };
      const rest = tip();
      const screen = onScreen(new THREE.Vector3(rest.x - d, 1.6, rest.z), rest);
      const home = screen(rest);
      r.tapLever();
      let moved = 0;
      for (let t = 0; t < 1.5; t += 1 / 60) {
        r.view.update(1 / 60, 1 + t);
        if (screen(tip()).distanceTo(home) > 20) moved++;
      }
      expect(moved).toBeGreaterThanOrEqual(12);
      expect(Math.abs(r.view.jolt)).toBeLessThan(0.01);
    });
  }
});

const dialOf = (scene: THREE.Scene) => {
  let dial: THREE.Object3D | null = null;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry?.type === "BoxGeometry" && (m.geometry as THREE.BoxGeometry).parameters.width === 0.035) dial = m.parent;
  });
  return dial!;
};

const ringsOf = (o: THREE.Object3D) => o.children.filter((c) => (c as THREE.Mesh).geometry?.type === "RingGeometry") as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];

const STANCE = { eye: new THREE.Vector3(0.3, 1.62, 0.45), at: new THREE.Vector3(1.36, 1.84, 0.63) };

describe("the lever dial mirrors the airlock gauge", () => {
  it("draws the band from 0.94 to 1.13 in teal, the same sweep as the gauge's band", () => {
    const r = room();
    const dial = dialOf(r.scene);
    const teal = ringsOf(dial).filter((m) => m.material.color.getHexString() === "2fc6b3" && m.material.opacity === 1);
    expect(teal).toHaveLength(1);
    const gauge = ringsOf(r.scene.getObjectByProperty("type", "Group")!.children.find((c) => ringsOf(c).some((m) => m.geometry.parameters.innerRadius === 0.285))!);
    const band = gauge.find((m) => m.material.color.getHexString() === "3dffe0")!;
    expect(BAND).toEqual([0.94, 1.13]);
    expect(teal[0].geometry.parameters.thetaStart).toBeCloseTo(band.geometry.parameters.thetaStart, 9);
    expect(teal[0].geometry.parameters.thetaLength).toBeCloseTo(band.geometry.parameters.thetaLength, 9);
  });

  it("a refused pull on a room stuck under the band flashes the dial blue with its needle below the band, then clears", () => {
    const r = room();
    r.set(0.85, 0);
    for (let t = 0; t < 3; t += 1 / 60) r.view.update(1 / 60, t);
    expect(r.view.model.state).toBe("stuck");
    expect(r.view.dial.flash).toBe(0);
    expect(r.view.dial.reads).toBeCloseTo(0.85, 2);
    expect(r.view.dial.reads).toBeLessThan(BAND[0]);
    r.tapLever();
    let flashed = 0;
    let below = 0;
    for (let f = 0; f < 120; f++) {
      r.view.update(1 / 60, 3 + f / 60);
      if (r.view.dial.flash > 0.5) flashed++;
      if (r.view.dial.reads < BAND[0]) below++;
    }
    expect(flashed).toBeGreaterThan(60);
    expect(below).toBe(120);
    const halo = dialOf(r.scene).children.find((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite;
    expect(halo.material.color.getHexString()).toBe("4da3ff");
    for (let t = 0; t < 2; t += 1 / 60) r.view.update(1 / 60, 5 + t);
    expect(r.view.dial.flash).toBe(0);
  });

  it("reads in the band once the room is equal", () => {
    const r = room();
    r.set(1.0, 0);
    for (let t = 0; t < 2; t += 1 / 60) r.view.update(1 / 60, t);
    expect(r.view.dial.reads).toBeGreaterThan(BAND[0]);
    expect(r.view.dial.reads).toBeLessThan(BAND[1]);
  });

  for (const [w, h] of [
    [360, 800],
    [390, 844],
    [1280, 800],
    [1920, 1080],
  ] as const) {
    it(`sits in frame and in clear view of the lever from the pull stance at ${w}x${h}, at rest and through the refusal jolt`, () => {
      const r = room();
      r.set(0.85, 0);
      for (let t = 0; t < 1; t += 1 / 60) r.view.update(1 / 60, t);
      const cam = new THREE.PerspectiveCamera(w / h < 0.8 ? 80 : 70, w / h, 0.05, 100);
      cam.position.copy(STANCE.eye);
      cam.lookAt(STANCE.at);
      cam.updateMatrixWorld();
      const dial = dialOf(r.scene);
      const lever = r.target("airlock-lever").meshes;
      const ray = new THREE.Raycaster();
      const check = () => {
        r.scene.updateMatrixWorld(true);
        for (const [x, y] of [
          [0, 0],
          [0.3, 0],
          [-0.3, 0],
          [0, 0.3],
          [0, -0.3],
        ]) {
          const p = dial.localToWorld(new THREE.Vector3(x, y, 0.02));
          const ndc = p.clone().project(cam);
          expect(Math.abs(ndc.x), `${x},${y} across`).toBeLessThan(0.9);
          expect(Math.abs(ndc.y), `${x},${y} up`).toBeLessThan(0.9);
          ray.set(cam.position, p.clone().sub(cam.position).normalize());
          expect(ray.intersectObjects(lever, true), `${x},${y} behind the lever`).toHaveLength(0);
        }
      };
      check();
      r.tapLever();
      for (let t = 0; t < 1.5; t += 1 / 60) {
        r.view.update(1 / 60, 1 + t);
        check();
      }
    });
  }
});
