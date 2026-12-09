import type { ArcadeMount } from "../../types";
import { forage } from "./controller";

const mount: ArcadeMount = (root, host) => forage(root, host);

export default mount;
