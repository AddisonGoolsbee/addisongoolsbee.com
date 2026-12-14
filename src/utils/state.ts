import { createSignal } from "solid-js";

export const HOME_PORTRAIT = "/images/profile.webp";
export const [profileSrc, setProfileSrc] = createSignal(HOME_PORTRAIT);
export const [myName, _setMyName] = createSignal("Addison Goolsbee");
export const [blurbStart, _setBlurbStart] = createSignal<string>(null);
export const [changelogVisible, setChangelogVisible] = createSignal(false);
export const [partyModeActive, setPartyModeActive] = createSignal(false);
export const [currentDecoderSecret, setCurrentDecoderSecret] = createSignal<string | null>(null);
import type { ParticleMode } from "../secrets/look";
export type { ParticleMode };

export const [particleMode, setParticleMode] = createSignal<ParticleMode>({
  kind: "circle",
});

export const particleEmoji = () => {
  const mode = particleMode();
  return mode.kind === "emoji" ? mode.emoji : "";
};
export const setParticleEmoji = (emoji: string) => {
  const next = emoji.trim();
  setParticleMode(next ? { kind: "emoji", emoji: next } : { kind: "circle" });
};

export const particleImageSrc = () => {
  const mode = particleMode();
  return mode.kind === "image" ? mode.src : "";
};
export const setParticleImageSrc = (src: string) => {
  const next = src.trim();
  setParticleMode(next ? { kind: "image", src: next } : { kind: "circle" });
};
export const MAX_RECURSION = 100;
const RECURSION_STORE = "recursion";
const clampLevel = (n: number) => Math.min(Math.max(Math.floor(n) || 0, 0), MAX_RECURSION);
const [recursionSignal, setRecursionSignal] = createSignal(clampLevel(Number(sessionStorage.getItem(RECURSION_STORE))));
export const recursionLevel = recursionSignal;
export const setRecursionLevel = (n: number) => {
  const level = clampLevel(n);
  if (level) sessionStorage.setItem(RECURSION_STORE, String(level));
  else sessionStorage.removeItem(RECURSION_STORE);
  setRecursionSignal(level);
};
export const [blurbType, setBlurbType] = createSignal<"default" | "secrets">("default");
export const [secretMessage, setSecretMessage] = createSignal<string>("hello");
export const [secretMessageVisible, setSecretMessageVisible] = createSignal(false);

export const setBlurbStart = (next: string) => {
  if (next === blurbStart()) return;
  setBlurbType("default");
  _setBlurbStart(next);
};

export const setMyName = (next: string) => {
  if (next === myName()) return;
  setBlurbType("default");
  _setMyName(next);
};

export const toggleChangelog = () => {
  setChangelogVisible(!changelogVisible());
};

export const togglePartyMode = () => {
  setPartyModeActive(!partyModeActive());
};
