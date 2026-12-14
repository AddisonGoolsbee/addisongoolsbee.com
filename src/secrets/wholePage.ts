import { createSignal } from "solid-js";

export const WHOLE_PAGE = "the-whole-page";

const stored = () => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []).includes(WHOLE_PAGE);

export const [wholePage, setWholePage] = createSignal<boolean>(stored());
