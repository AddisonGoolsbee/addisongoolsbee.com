import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";
import { RESET_EVENT } from "../resetEvent";

export const UNTYPE_MS = 14;

const [undone, setUndone] = createSignal(0);
const [bold, setBold] = createSignal(false);
const [italic, setItalic] = createSignal(false);
export { undone, bold, italic };

export const SHORTCUT_FINDS = [
  { id: "undo", name: "Take It Back", blurb: "Every word, gone." },
  { id: "redo", name: "Say It Again", blurb: "Every word, back." },
  { id: "save", name: "Saved", blurb: "Nothing to save. Saved anyway." },
  { id: "bold", name: "Bold Move", blurb: "Bold of you." },
  { id: "italic", name: "Leaning In", blurb: "A little slanted." },
  { id: "bookmark", name: "Bookmarked", blurb: "Kept for later." },
].map((f) => ({ ...f, id: `shortcut-${f.id}`, model: { shape: "disc" as const, color: "#303f6f", accent: "#ffcf3f" } }));

pocket.register({ unlocks: SHORTCUT_FINDS });

const editable = (el: Element | null) => !!el?.closest('input, textarea, [contenteditable="true"]');
const found = (id: string) => pocket.unlock(`shortcut-${id}`);

let timer: ReturnType<typeof setInterval> | undefined;
function untype(total: number, back: boolean) {
  clearInterval(timer);
  timer = setInterval(() => {
    const next = undone() + (back ? -1 : 1);
    if (next < 0 || next > total) return clearInterval(timer);
    setUndone(next);
  }, UNTYPE_MS);
}

export function shortcuts(length: () => number) {
  const key = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || editable(document.activeElement)) return;
    const k = e.key.toLowerCase();
    const redo = (k === "z" && e.shiftKey) || k === "y";
    if (k === "z" && !e.shiftKey) {
      e.preventDefault();
      untype(length(), false);
      found("undo");
    } else if (redo) {
      if (!undone()) return;
      e.preventDefault();
      untype(length(), true);
      found("redo");
    } else if (k === "s" && !e.shiftKey) {
      e.preventDefault();
      showSecretMessage("Saved. Not that there was anything to save.", 3000, ["shortcut-save"]);
      found("save");
    } else if (k === "b" && !e.shiftKey) {
      e.preventDefault();
      setBold((b) => !b);
      found("bold");
    } else if (k === "i" && !e.shiftKey) {
      e.preventDefault();
      setItalic((b) => !b);
      found("italic");
    } else if (k === "d" && !e.shiftKey) {
      showSecretMessage("I'll remember you too.");
      found("bookmark");
    }
  };
  const back = () => {
    clearInterval(timer);
    setUndone(0);
    setBold(false);
    setItalic(false);
  };
  window.addEventListener("keydown", key);
  addEventListener(RESET_EVENT, back);
  return () => {
    clearInterval(timer);
    window.removeEventListener("keydown", key);
    removeEventListener(RESET_EVENT, back);
  };
}
