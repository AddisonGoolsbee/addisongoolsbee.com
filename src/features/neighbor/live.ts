import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { LETTERS, MITTENS, POSTCARD } from "./ids";
import { createStory, type Talk } from "./story";

export const story = createStory(localStorage, pocket);

const [version, setVersion] = createSignal(0);
window.addEventListener("storage", () => setVersion((v) => v + 1));

export const stage = () => (snapshot(), version(), story.stage());
export const doorOpen = () => (snapshot(), version(), story.facts().open);
export const waiting = () => (snapshot(), version(), story.waiting());
export const moved = () => pocket.found(POSTCARD);
export const mittensOn = () => snapshot().held === MITTENS;

export function finish(talk: Talk) {
  story.finish(talk);
  setVersion((v) => v + 1);
}

export function welcome() {
  story.welcome();
  setVersion((v) => v + 1);
}

export const houseNear = () => pocket.found(LETTERS.cease);
