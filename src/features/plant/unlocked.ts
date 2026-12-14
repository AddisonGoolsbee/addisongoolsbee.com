import { myHighFives } from "../../secrets/spots/highfives";
import { PLANT_AT } from "./model";

export const plantUnlocked = () => myHighFives() >= PLANT_AT;
