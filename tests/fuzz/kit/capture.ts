import { World, type Body } from "../../../src/engine/physics3d";

export interface Player {
  world: World;
  body: Body;
  legs: Body | null;
  owner: string;
}

let owner = "";
const players: Player[] = [];
const worlds = new Set<World>();

const add = World.prototype.add;
World.prototype.add = function (this: World, b) {
  const body = add.call(this, b);
  worlds.add(this);
  if (body.name === "character") players.push({ world: this, body, legs: null, owner });
  if (body.name === "legs") {
    const p = players.findLast((x) => x.world === this && !x.legs);
    if (p) p.legs = body;
  }
  return body;
};

export const building = (id: string) => {
  owner = id;
};

export const playersOf = (id: string) => players.filter((p) => p.owner === id && p.world.bodies.includes(p.body));

export const forget = () => {
  players.length = 0;
  worlds.clear();
};

export const storageLog: string[] = [];
const removeItem = Storage.prototype.removeItem;
const clear = Storage.prototype.clear;
const setItem = Storage.prototype.setItem;
let watching = false;
export const watchStorage = (on: boolean) => {
  watching = on;
  storageLog.length = 0;
};
Storage.prototype.removeItem = function (this: Storage, key: string) {
  if (watching && key === "pocket") storageLog.push(`removeItem pocket`);
  return removeItem.call(this, key);
};
Storage.prototype.clear = function (this: Storage) {
  if (watching && this === localStorage) storageLog.push("localStorage.clear");
  return clear.call(this);
};
Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
  if (watching && key === "pocket" && this === localStorage) {
    const before = found(localStorage.getItem("pocket"));
    const after = new Set(found(value));
    const lost = before.filter((x) => !after.has(x));
    if (lost.length) storageLog.push(`pocket write dropped ${lost.length} finds`);
  }
  return setItem.call(this, key, value);
};
const found = (raw: string | null): string[] => {
  try {
    const v = JSON.parse(raw ?? "null");
    return Array.isArray(v?.found) ? v.found : [];
  } catch {
    return [];
  }
};
