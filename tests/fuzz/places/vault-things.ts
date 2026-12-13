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

export const VAULT_THINGS: Thing[] = [
  { id: "chart", how: "use", changes: "the pocket gains the left half of the star chart", done: () => pocket.has("chart-left") },
  { id: "hammer", how: "use", changes: "the pocket gains the rock hammer", done: () => pocket.has("hammer") },
  { id: "stone", how: "use", after: "hammer", changes: "the stone breaks", done: () => vault().stone },
  { id: "capsule", how: "use", changes: "the capsule is in your hands", done: () => vault().held !== "", then: drop },
  { id: "lever", how: "grip", changes: "the tube sends", ...moved(() => Number(!vault().tube)) },
  { id: /^switch-\d+$/, how: "grip", changes: "the switch throws", ...moved((id) => vault().switches[Number(id.slice(7))].v) },
  { id: /^\/v\d/, how: "grip", changes: "the version door opens", ...moved(() => vault().versions.reduce((a, b) => a + b, 0)) },
  { id: "/arcade", how: "grip", changes: "the arcade cabinet screen breaks through to the freight lift", done: (p) => !!p.done?.() },
  { id: /^crate/, how: "use", changes: "the crate is in your hands", done: () => vault().held !== "", then: drop },
  { id: /^jug/, how: "use", changes: "the jug is in your hands", done: () => vault().held !== "", then: drop },
  { id: "lantern", how: "use", gated: "only after the switchboard puzzle", changes: "the pocket gains lamplight", done: () => pocket.has("lamplight") },
  { id: "hand", how: "use", gated: "only in the lit archive", changes: "the hand slaps", done: () => false },
  { id: "capsule-in", how: "use", gated: "only with a capsule loaded in the tube", changes: "the loaded capsule comes back to your hands", done: () => vault().held !== "" },
];
