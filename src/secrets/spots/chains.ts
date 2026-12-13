import { decryptWithPassword } from "../../utils/cryptography";
import { currentDecoderSecret } from "../../utils/state";
import { showSecretMessage } from "../../utils/handlers";
import { pocket } from "../../pocket";
import { showMoves } from "../look";
import { unseal } from "../places";
import { SEALED_BY_WORD } from "../sealed";
import { setNameStep } from "./nameStep";

const link = (id: string) => decryptWithPassword(SEALED_BY_WORD[id], currentDecoderSecret()!);

pocket.register({
  items: [{ id: "cookie-jar", name: "Cookie Jar", blurb: "Five cookies, five hiding places, eaten in order.", model: { shape: "box", color: "#c98a4b", accent: "#fff1c9" } }],
  unlocks: [{ id: "my-name-is", name: "My Name Is", blurb: "Who? Took a while to say.", model: { shape: "gem", color: "#ffcf3f", accent: "#1b1836" } }],
});

const STORED = "Another cookie has been stored. Not in the same place.";
const toHex = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
const rot13 = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
const toBinary = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(2).padStart(8, "0")).join(" ");

function idb(value: string) {
  const open = indexedDB.open("cookie jar", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("jar");
  open.onsuccess = () => {
    const tx = open.result.transaction("jar", "readwrite");
    tx.objectStore("jar").put(value, "cookie");
    tx.oncomplete = () => open.result.close();
  };
}

export async function startCookies() {
  if (document.cookie.includes("cookie=")) return;
  document.cookie = `cookie=${encodeURIComponent(await unseal("cookie-1"))}; path=/; max-age=31536000; samesite=lax`;
  showSecretMessage("A cookie has been stored in the page.", 4000);
}

export async function cookie(step: number) {
  if (step === 5) {
    pocket.give("cookie-jar");
    showMoves([{ channel: "particles", id: "cookies", data: { kind: "emoji", emoji: "🍪" } }]);
    return;
  }
  const next = await link(`cookie-${step + 1}`);
  if (step === 1) localStorage.setItem("cookie", btoa(next));
  if (step === 2) sessionStorage.setItem("cookie", toHex(next));
  if (step === 3) idb(rot13(next));
  if (step === 4) await (await caches.open("cookie jar")).put("/cookie", new Response(toBinary(next)));
  showSecretMessage(STORED, 4000);
}

export const WAIT_MS = 20_000;

let waiting: ReturnType<typeof setTimeout> | undefined;

const NAME_BLURB =
  "Howdy! Took you long enough. Hidden text, a tab title, a font, a long wait, and now you finally know my real name. Don't spread it around. Same face, same guy, I just like hearing it said right.";

export async function name(step: number) {
  clearTimeout(waiting);
  const next = await link(`name-${step + 1}`);
  if (step === 0) setNameStep({ kind: "hidden", text: next });
  if (step === 1) {
    setNameStep({ kind: "tab", text: "" });
    document.title = next.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (step === 2) setNameStep({ kind: "font", text: "", font: next });
  if (step === 3) {
    setNameStep({ kind: "wait", text: "" });
    waiting = setTimeout(() => setNameStep({ kind: "wait", text: next }), WAIT_MS);
  }
  if (step === 4) {
    const shown = next.replace(/\b\w/g, (c) => c.toUpperCase());
    setNameStep(null);
    pocket.unlock("my-name-is");
    pocket.unlock("jukebox");
    showMoves([{ channel: "persona", id: "my-name-is", data: { name: shown, blurb: NAME_BLURB } }]);
  }
}
