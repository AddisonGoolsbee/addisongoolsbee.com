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
