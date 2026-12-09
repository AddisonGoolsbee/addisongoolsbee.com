import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ARCHIVE, DOOR_FRONT, PEDESTAL_R, PLAYER_R, VERSION_ANGLES } from "../../src/worlds/vault/layout";
import { archiveVersions } from "../../src/worlds/vault/versions";
import { slide, vaultWalkMap, walkable, type VaultWalkState, type WalkMap } from "../../src/worlds/vault/walk";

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

describe("vault walking", () => {
  const map: WalkMap = {
    regions: [
      { kind: "circle", x: 0, z: 0, r: 5 },
      { kind: "rect", x0: -1, x1: 1, z0: -9, z1: -4 },
    ],
    blocks: [{ kind: "circle", x: 2, z: 0, r: 0.5 }],
  };

  it("keeps the player inside the rooms and out of obstacles", () => {
    expect(walkable(map, 0, 0)).toBe(true);
    expect(walkable(map, 4.9, 0)).toBe(false);
    expect(walkable(map, 2, 0.6)).toBe(false);
    expect(walkable(map, 0, -8.5)).toBe(true);
    expect(walkable(map, 0.9, -8.5)).toBe(false);
  });

  it("slides along a curved wall instead of sticking", () => {
    const [x, z] = slide(map, 0, 4.6, 0.05, 0.2);
    expect(walkable(map, x, z)).toBe(true);
    expect(x).toBeGreaterThan(0.01);
  });

  it("never lets the player through the archive wall", () => {
    const archive: WalkMap = { regions: [{ kind: "circle", x: ARCHIVE.x, z: ARCHIVE.z, r: ARCHIVE.walk }], blocks: [] };
    let x = ARCHIVE.x;
    let z = ARCHIVE.z;
    for (let i = 0; i < 400; i++) [x, z] = slide(archive, x, z, 0.1, 0.03);
    expect(Math.hypot(x - ARCHIVE.x, z - ARCHIVE.z)).toBeLessThanOrEqual(ARCHIVE.walk);
  });

  const closed: VaultWalkState = { lockOpen: false, doorOpen: false, versionsOpen: [false, false, false, false, false], cabinetOpen: false };
  const opened: VaultWalkState = { ...closed, lockOpen: true, doorOpen: true };
  const holdForward = (map: WalkMap, from: [number, number], dir: [number, number], seconds: number) => {
    let [x, z] = from;
    const dt = 1 / 60;
    for (let i = 0; i < seconds * 60; i++) [x, z] = slide(map, x, z, dir[0] * 3.1 * dt, dir[1] * 3.1 * dt);
    return [x, z];
  };

  it("walks straight from the open vault door to the pedestal", () => {
    const [x, z] = holdForward(vaultWalkMap(opened), [0, -2], [0, -1], 6);
    expect(Math.abs(x)).toBeLessThan(0.05);
    expect(z).toBeCloseTo(ARCHIVE.z + PEDESTAL_R + 0.15 + PLAYER_R, 1);
  });

  it("walks in from where the opening cutscene leaves the visitor", () => {
    const map = vaultWalkMap(opened);
    const [x0, z0] = holdForward(map, [2.3, -1.0], [-2.3 / Math.hypot(2.3, 3), -3 / Math.hypot(2.3, 3)], 1.2);
    const [, z] = holdForward(map, [x0, z0], [0, -1], 4);
    expect(z).toBeLessThan(ARCHIVE.z + 2);
  });

  it("keeps a locked door at arm's length so the dial stays in view", () => {
    const [, z] = holdForward(vaultWalkMap(closed), [0, 0], [0, -1], 4);
    expect(z - DOOR_FRONT).toBeGreaterThan(1.7);
    expect(z - DOOR_FRONT).toBeLessThan(2.0);
  });
});

