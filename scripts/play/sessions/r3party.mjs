import { sessions as party } from "./r2party.mjs";
export const sessions = [{ ...party.find((s) => s.name === "party-exits"), name: "b009-host4" }];
