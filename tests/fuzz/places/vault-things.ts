import { lockOpen } from "../../../src/pocket/locks";
import { holdKey } from "../kit/keys";
import { Quaternion, Vector3 } from "three";
import type { Target } from "../../../src/engine/interact";
import { pocket } from "../../../src/pocket";
import type { Thing } from "./things";

type VaultState = { tube: boolean; switches: { v: number }[]; versions: number[]; stone: boolean; capsule: string; held: string };
const vault = () => (window as unknown as { __vault: { state(): VaultState } }).__vault.state();

const drop = (p: Parameters<NonNullable<Thing["then"]>>[0], w: Parameters<NonNullable<Thing["then"]>>[1]) => {
  p.key("KeyE", true);
  w.tick();
  p.key("KeyE", false);
  w.wait(0.3);
};

const before = new Map<string, number>();
const moved = (now: (id: string) => number): Pick<Thing, "start" | "done"> => ({
  start: (_p, _w, id) => void before.set(id, now(id)),
  done: (_p, _w, id) => Math.abs(now(id) - before.get(id)!) > 0.05,
});

const status = (p: Parameters<Thing["done"]>[0]) => p.status!();
const watched = new Map<string, string>();
const shifts = (read: (p: Parameters<Thing["done"]>[0], id: string) => string): Pick<Thing, "start" | "done"> => ({
  start: (p, _w, id) => void watched.set(id, read(p, id)),
  done: (p, _w, id) => read(p, id) !== watched.get(id),
});

const turned = new Map<string, string>();
const pose = (p: Parameters<Thing["done"]>[0], id: string) => {
  const o = p.targets!().find((t) => t.id === id)!.object;
  return [...o.getWorldQuaternion(new Quaternion()).toArray(), ...o.getWorldPosition(new Vector3()).toArray()].map((n) => n.toFixed(2)).join(" ");
};
const moves: Pick<Thing, "start" | "done"> = {
  start: (p, _w, id) => void turned.set(id, pose(p, id) + JSON.stringify([vault().tube, vault().switches])),
  done: (p, _w, id) => pose(p, id) + JSON.stringify([vault().tube, vault().switches]) !== turned.get(id),
};

export const VAULT_THINGS: Thing[] = [
  { id: "dial", how: "grip", changes: "the combination dial turns", ...shifts((p) => status(p).dial) },
  { id: "wheel", how: "grip", changes: "the door wheel turns or rattles against the lock", ...shifts(() => JSON.stringify(vault())) },
  { id: "plaque", how: "walk", changes: "aiming at the plaque shows its label", done: (p) => p.hovered!()?.id === "plaque" },
  { id: "door", how: "grip", gated: "only once the combination is entered", changes: "the vault door swings", done: () => false },
  { id: "chart", how: "use", changes: "the pocket gains the left half of the star chart", done: () => pocket.has("chart-left") },
  { id: "hammer", how: "use", changes: "the pocket gains the rock hammer", done: () => pocket.has("hammer") },
  { id: /^clap-ring-/, how: "use", changes: "the pocket gains the clap ring", done: (_p, _w, id) => pocket.has(id) },
  { id: "stone", how: "use", after: "hammer", changes: "with the hammer in hand the stone breaks", start: () => pocket.hold("hammer"), done: () => vault().stone },
  { id: "capsule", how: "use", after: "stone", changes: "the capsule is in your hands", done: () => vault().held !== "", then: drop },
  { id: "lever", how: "grip", changes: "the tube lever swings", ...moves },
  { id: /^switch-\d+$/, how: "grip", changes: "the switch arm moves", ...moves },
  { id: /^\/v\d/, how: "grip", changes: "the version door opens", ...moved(() => vault().versions.reduce((a, b) => a + b, 0)) },
  { id: "lock:vault-freight", how: "use", changes: "with the Freight Key in hand the padlock opens and drops off the cabinet", start: () => void holdKey("vault-freight"), done: () => lockOpen("vault-freight"), then: () => pocket.hold(null) },
  { id: "/arcade", how: "grip", after: "lock:vault-freight", changes: "the arcade cabinet screen breaks through to the freight lift", done: (p) => !!p.done?.() },
  { id: /^crate/, how: "use", changes: "the crate is in your hands", done: (_p, _w, id) => vault().held === id, then: drop },
  { id: /^jug/, how: "use", changes: "the jug is in your hands", done: (_p, _w, id) => vault().held === id, then: drop },
  { id: "lantern", how: "use", gated: "only after the switchboard puzzle", changes: "the pocket gains lamplight", done: () => pocket.has("lamplight") },
  { id: "hand", how: "use", gated: "only in the lit archive", changes: "the hand slaps", done: () => false },
  { id: "capsule-in", how: "use", gated: "only with a capsule loaded in the tube", changes: "the loaded capsule comes back to your hands", done: () => vault().held !== "" },
];

export const nearVault = (p: { state(): { feet: Vector3 } | null }) => (t: Target | Vector3) => {
  const at = t instanceof Vector3 ? t : t.object.getWorldPosition(new Vector3());
  const feet = p.state()!.feet;
  const flat = new Vector3(feet.x - at.x, 0, feet.z - at.z);
  if (flat.length() < 3) return;
  flat.setLength(1.6);
  (window as unknown as { __vault: { teleport(x: number, z: number, yaw: number): void } }).__vault.teleport(at.x + flat.x, at.z + flat.z, Math.atan2(flat.x, flat.z));
};
