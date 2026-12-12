import { decryptWithPassword, GLOBAL_SALT } from "../utils/cryptography";
import { palette } from "../palette";
import { pocket } from "../pocket";
import { SEALED } from "./sealed";
import { look } from "./look";

export const unseal = (place: string) => decryptWithPassword(SEALED[place], `${GLOBAL_SALT}place:${place}`);

const FINDS = [
  { id: "easter-egg", name: "Easter Egg", blurb: "It fell out of a sentence. Speckled, warm, and slightly smug.", model: { shape: "orb", color: "#fff1c9", accent: "#ff4d6d" } },
  { id: "place:standalone", name: "Standalone", blurb: "Opened from your home screen, like an app.", model: { shape: "box", color: "#2fc6b3", accent: "#fff5dc" } },
] as const;
pocket.register({ items: [FINDS[0]], unlocks: [FINDS[1]] });

const isIOS = () => /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

async function paint(w: number, h: number, draw: (g: OffscreenCanvasRenderingContext2D) => void) {
  const c = new OffscreenCanvas(w, h);
  draw(c.getContext("2d")!);
  const blob = await c.convertToBlob({ type: "image/png" });
  return new Promise<string>((done) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.readAsDataURL(blob);
  });
}

function link(rel: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    document.head.appendChild(el);
  }
  return el;
}

async function touchIcon() {
  const word = await unseal("icon");
  link("apple-touch-icon").href = await paint(180, 180, (g) => {
    g.fillStyle = palette.space;
    g.fillRect(0, 0, 180, 180);
    g.fillStyle = palette.moon;
    g.beginPath();
    g.arc(90, 72, 40, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = palette.gold;
    g.font = "600 28px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(word, 90, 152, 164);
  });
}

async function favicon() {
  const bytes = new TextEncoder().encode(await unseal("favicon"));
  const icon = new Image();
  icon.src = "/favicon.ico";
  await icon.decode().catch(() => {});
  link("icon").href = await paint(32, 32, (g) => {
    if (icon.naturalWidth) g.drawImage(icon, 0, 0, 32, 32);
    const row = g.getImageData(0, 31, 32, 1);
    for (let px = 0; px < 32; px++) {
      for (let c = 0; c < 3; c++) row.data[px * 4 + c] = bytes[px * 3 + c] ?? 0;
      row.data[px * 4 + 3] = 255;
    }
    g.putImageData(row, 0, 31);
  });
}

async function consoleCard() {
  const word = await unseal("console");
  const url = await paint(360, 90, (g) => {
    g.fillStyle = palette.paper;
    g.fillRect(0, 0, 360, 90);
    g.fillStyle = palette.ink;
    g.font = "italic 600 40px Georgia, serif";
    g.textAlign = "center";
    g.fillText(word, 180, 60, 340);
  });
  console.log("%c ", `font-size:1px;padding:45px 180px;background:url(${url}) no-repeat center/contain`);
}

const TITLE_IDLE_MS = 60_000;
const TITLE_STEP_MS = 8_000;

function drifting() {
  let word: string | null = null;
  let wait = 0;
  let step = 0;
  const stop = () => {
    clearTimeout(wait);
    clearInterval(step);
    wait = step = 0;
  };
  const onVisibility = () => {
    stop();
    if (!document.hidden) return void (document.title = look().persona.title);
    wait = window.setTimeout(async () => {
      word ??= await unseal("title");
      const from = [...document.title];
      const to = [...word];
      let i = 0;
      step = window.setInterval(() => {
        if (i >= Math.max(from.length, to.length)) return clearInterval(step);
        from[i] = to[i] ?? "";
        i++;
        document.title = from.join("") || "​";
      }, TITLE_STEP_MS);
    }, TITLE_IDLE_MS);
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

const EGG_CLICKS = 3;
const EGG_WINDOW_MS = 1200;

function eggs() {
  let clicks: number[] = [];
  const onClick = (e: MouseEvent) => {
    if (!(e.target as Element | null)?.closest?.("[data-testid=easter-eggs]")) return;
    const now = performance.now();
    clicks = [...clicks.filter((t) => now - t < EGG_WINDOW_MS), now];
    if (clicks.length >= EGG_CLICKS) {
      clicks = [];
      pocket.give("easter-egg");
    }
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}

let printText: { plain: string; printer: string } | null = null;
export const printBack = () => printText;

export function hidePlaces(): () => void {
  const offs = [drifting(), eggs()];
  if ((navigator as Navigator & { standalone?: boolean }).standalone) pocket.unlock("place:standalone");
  const idle = window.setTimeout(() => {
    if (isIOS()) void touchIcon();
    void favicon();
    void consoleCard();
    void Promise.all([unseal("print"), unseal("print-printer")]).then(([plain, printer]) => (printText = { plain, printer }));
  }, 3000);
  return () => {
    clearTimeout(idle);
    offs.forEach((off) => off());
  };
}
