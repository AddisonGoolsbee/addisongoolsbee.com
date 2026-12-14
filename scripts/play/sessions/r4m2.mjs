import { machineOnly } from "./r4secrets.mjs";
import { sessions as misc } from "./r4misc.mjs";

export const sessions = [...machineOnly, ...misc];
