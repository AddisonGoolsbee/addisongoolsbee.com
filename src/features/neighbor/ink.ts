import { createSignal } from "solid-js";

const [ready, setReady] = createSignal(false);
let started = false;

export function inked() {
  if (started) return ready;
  started = true;
  const faces = [
    new FontFace("Caveat", "url(/fonts/caveat-latin-wght-normal.woff2) format('woff2')", { weight: "400 700" }),
    new FontFace("Special Elite", "url(/fonts/special-elite-latin-400-normal.woff2) format('woff2')"),
  ];
  faces.forEach((f) => document.fonts.add(f));
  void Promise.allSettled(faces.map((f) => f.load())).then(() => setReady(true));
  return ready;
}
