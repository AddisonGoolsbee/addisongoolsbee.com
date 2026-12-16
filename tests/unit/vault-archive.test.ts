// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Scene, Vector3 } from "three";
import { CharacterController, World, zone } from "../../src/engine/physics3d";
import { createJug } from "../../src/engine/props/jug";
import { addRooms } from "../../src/worlds/vault/colliders";
import { ARCHIVE, aroundArchive, deg, FACE_Z, JUGS, PEDESTAL_R, VERSION_ANGLES } from "../../src/worlds/vault/layout";
import { OPENING } from "../../src/worlds/vault/versionDoors";
import { archiveVersions } from "../../src/worlds/vault/versions";

const root = resolve(__dirname, "../..");
const changelog = readFileSync(resolve(root, "src/components/Changelog.tsx"), "utf8");
const folders = readdirSync(resolve(root, "src/previousVersions"), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

describe("vault archive", () => {
  it("has one door per past version, oldest first", () => {
    expect(archiveVersions.map((v) => v.version)).toEqual(folders);
    expect(archiveVersions.map((v) => v.route)).toEqual(folders.map((f) => `/v${f.replace(".", "_")}`));
    expect(VERSION_ANGLES).toHaveLength(archiveVersions.length);
  });

  it("labels every door exactly as the changelog does", () => {
    for (const v of archiveVersions) {
      const card = changelog.slice(changelog.indexOf(`version="${v.version}"`));
      expect(card.indexOf(`date="${v.date}"`)).toBeGreaterThan(0);
      expect(card.indexOf(`date="${v.date}"`)).toBeLessThan(120);
      expect(card.indexOf(`description="${v.description}"`)).toBeLessThan(200);
      expect(card).toContain(`url="${v.route.slice(1)}"`);
    }
  });

  it("gives each door its own style and a color beyond it", () => {
    expect(new Set(archiveVersions.map((v) => v.style)).size).toBe(archiveVersions.length);
    for (const v of archiveVersions) expect(v.beyond).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("vault rooms", () => {
  const walk = (from: { x: number; z: number }, yaw: number, seconds: number) => {
    const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
    addRooms(world);
    const c = new CharacterController(world, { position: new Vector3(from.x, 0, from.z), eye: 1.6, speed: 3.2 });
    c.yaw = yaw;
    c.input = { x: 0, z: 1, run: false, jump: false };
    for (let i = 0; i < seconds * 60; i++) world.step(1 / 60);
    return c.feet;
  };
  const radius = (p: Vector3) => Math.hypot(p.x - ARCHIVE.x, p.z - ARCHIVE.z);

  it("walks from the antechamber down the tunnel and stops at the pedestal", () => {
    const f = walk({ x: 0, z: -2 }, 0, 6);
    expect(Math.abs(f.x)).toBeLessThan(0.1);
    expect(f.z).toBeCloseTo(ARCHIVE.z + PEDESTAL_R + 0.3, 0);
  });

  it("never lets the player through the archive wall", () => {
    for (const angle of [27, -27, 81, -81, 160]) {
      const f = walk(aroundArchive(angle, 2), -deg(angle), 5);
      expect(radius(f)).toBeLessThan(ARCHIVE.r - 0.2);
      expect(radius(f)).toBeGreaterThan(ARCHIVE.r - 0.7);
    }
  });

  it("keeps the antechamber face solid beside the vault door", () => {
    const f = walk({ x: 3, z: -2 }, 0, 4);
    expect(f.z).toBeGreaterThan(FACE_Z + 0.2);
  });

  it("lets the player into an open doorway as far as its back wall", () => {
    const f = walk(aroundArchive(VERSION_ANGLES[2], 6), -deg(VERSION_ANGLES[2]), 5);
    expect(radius(f)).toBeGreaterThan(ARCHIVE.r + 0.3);
    expect(radius(f)).toBeLessThan(ARCHIVE.r + OPENING.depth);
  });

  it("stands every jug upright where it was put, the open one on the crate included", () => {
    const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
    addRooms(world);
    const jugs = JUGS.map((spot) => ({ spot, jug: createJug(world, new Scene(), { position: new Vector3(...spot.at), fill: spot.fill, capped: spot.capped }) }));
    for (let i = 0; i < 180; i++) world.step(1 / 60);
    for (const { spot, jug } of jugs) {
      expect(Math.hypot(jug.body.position.x - spot.at[0], jug.body.position.z - spot.at[2])).toBeLessThan(0.05);
      expect(jug.tipped).toBe(false);
      expect(jug.fill).toBeCloseTo(spot.fill, 3);
    }
    jugs.forEach(({ jug }) => jug.dispose());
  });
});
