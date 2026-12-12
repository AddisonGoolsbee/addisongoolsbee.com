import { createSignal } from "solid-js";

export type NameStep = { kind: "hidden" | "tab" | "font" | "wait"; text: string; font?: string };
export const [nameStep, setNameStep] = createSignal<NameStep | null>(null);
