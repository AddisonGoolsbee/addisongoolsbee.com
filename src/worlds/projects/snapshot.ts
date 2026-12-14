import { followers, spot } from "./zoom";

const XHTML = "http://www.w3.org/1999/xhtml";
const META = new Set(["offset", "easing", "composite", "computedOffset"]);

const inlined = new Map<string, Promise<string>>();

function inline(url: string) {
  let got = inlined.get(url);
  if (!got) {
    got = fetch(url, { cache: "force-cache" })
      .then((r) => {
        if (!r.ok) throw new Error(`snapshot: ${r.status} for ${url}`);
        return r.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((done, fail) => {
            const reader = new FileReader();
            reader.onload = () => done(reader.result as string);
            reader.onerror = () => fail(reader.error);
            reader.readAsDataURL(blob);
          }),
      );
    inlined.set(url, got);
    got.catch(() => inlined.delete(url));
  }
  return got;
}

const kebab = (p: string) => (p.startsWith("--") ? p : p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

const ROOTS = /(^|[\s>+~,(])(html|body)(?=$|[\s>+~,.#[:)])/g;

function rules(list: CSSRuleList, out: string[]) {
  for (const rule of Array.from(list)) {
    if (rule instanceof CSSStyleRule) {
      const body = rule.cssText.slice(rule.selectorText.length);
      out.push(rule.selectorText.replace(ROOTS, "$1.fo-$2") + body);
    } else if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
      const inner: string[] = [];
      rules(rule.cssRules, inner);
      out.push(`@${rule instanceof CSSMediaRule ? "media" : "supports"} ${rule.conditionText} {${inner.join("\n")}}`);
    } else if (typeof CSSLayerBlockRule !== "undefined" && rule instanceof CSSLayerBlockRule) {
      const inner: string[] = [];
      rules(rule.cssRules, inner);
      out.push(`@layer ${rule.name} {${inner.join("\n")}}`);
    } else out.push(rule.cssText);
  }
}

async function styles() {
  const parts: string[] = [];
  const urls: Promise<[string, string]>[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    if ((sheet.ownerNode as Element | null)?.hasAttribute?.("data-snapshot-skip")) continue;
    const list = sheet.cssRules;
    const out: string[] = [];
    rules(list, out);
    const base = sheet.href ?? location.href;
    const text = out.join("\n").replace(/url\((['"]?)([^'")]+)\1\)/g, (all, _q, raw: string) => {
      if (raw.startsWith("data:") || raw.startsWith("#")) return all;
      const abs = new URL(raw, base).href;
      urls.push(inline(abs).then((d) => [abs, d]));
      return `url("${abs}")`;
    });
    parts.push(text);
  }
  const found = new Map(await Promise.all(urls));
  return parts.join("\n").replace(/url\("([^"]+)"\)/g, (all, abs: string) => (found.has(abs) ? `url("${found.get(abs)}")` : all));
}

function frozen(root: Element) {
  const props = new Map<Element, Set<string>>();
  for (const anim of root.getAnimations({ subtree: true })) {
    const effect = anim.effect as KeyframeEffect | null;
    const target = effect?.target;
    if (!effect || !target || effect.pseudoElement) continue;
    const set = props.get(target) ?? new Set<string>();
    if (typeof CSSTransition !== "undefined" && anim instanceof CSSTransition) set.add(kebab(anim.transitionProperty));
    else for (const k of effect.getKeyframes()) for (const p of Object.keys(k)) if (!META.has(p)) set.add(kebab(p));
    props.set(target, set);
  }
  return props;
}

export interface Capture {
  width: number;
  height: number;
  canvases: Map<HTMLCanvasElement, string>;
  over: { image: HTMLCanvasElement; x: number; y: number; w: number; h: number }[];
}

// Call inside requestAnimationFrame, after the page's own loops have drawn: a WebGL canvas without preserveDrawingBuffer reads back blank later.
export function grab(root: HTMLElement, scale: number): Capture {
  const canvases = new Map<HTMLCanvasElement, string>();
  const scratch = document.createElement("canvas");
  for (const c of Array.from(root.querySelectorAll("canvas"))) {
    const w = Math.round(c.offsetWidth * scale);
    const h = Math.round(c.offsetHeight * scale);
    if (!w || !h || !c.width || !c.height) continue;
    scratch.width = w;
    scratch.height = h;
    const g = scratch.getContext("2d")!;
    g.clearRect(0, 0, w, h);
    g.drawImage(c, 0, 0, w, h);
    canvases.set(c, scratch.toDataURL("image/png"));
  }
  const over: Capture["over"] = [];
  for (const c of followers().flatMap((el) => Array.from(el.querySelectorAll("canvas")))) {
    if (!c.offsetWidth || !c.offsetHeight || !c.width || !c.height) continue;
    const image = document.createElement("canvas");
    image.width = Math.round(c.offsetWidth * scale);
    image.height = Math.round(c.offsetHeight * scale);
    image.getContext("2d")!.drawImage(c, 0, 0, image.width, image.height);
    const [x, y] = spot(c);
    over.push({ image, x, y, w: c.offsetWidth, h: c.offsetHeight });
  }
  return { width: innerWidth, height: innerHeight, canvases, over };
}

function copy(src: Element, dst: Element, freeze: Map<Element, Set<string>>, images: Promise<unknown>[], shot: Capture) {
  const style = (dst as HTMLElement).style;
  const keep = freeze.get(src);
  if (keep && style) {
    const now = getComputedStyle(src);
    for (const p of keep) style.setProperty(p, now.getPropertyValue(p), "important");
  }
  if (src instanceof HTMLImageElement && dst instanceof HTMLImageElement) {
    dst.removeAttribute("srcset");
    dst.removeAttribute("loading");
    if (src.complete && src.naturalWidth && src.currentSrc && !src.currentSrc.startsWith("data:")) images.push(inline(src.currentSrc).then((d) => (dst.src = d)));
  }
  if (src instanceof HTMLInputElement || src instanceof HTMLTextAreaElement) dst.setAttribute("value", src.value);
  if (style && src instanceof HTMLElement && (src.scrollHeight > src.clientHeight || src.scrollWidth > src.clientWidth)) {
    const edge = getComputedStyle(src);
    const gutter = src.offsetWidth - src.clientWidth - parseFloat(edge.borderLeftWidth) - parseFloat(edge.borderRightWidth);
    if (gutter < 0.5) style.setProperty("scrollbar-width", "none", "important");
  }
  if ((src.scrollTop || src.scrollLeft) && style) {
    for (let i = 0; i < dst.children.length; i++) {
      const t = getComputedStyle(src.children[i]).transform;
      (dst.children[i] as HTMLElement).style.setProperty("transform", `translate(${-src.scrollLeft}px, ${-src.scrollTop}px) ${t === "none" ? "" : t}`, "important");
    }
  }
  if (src instanceof HTMLCanvasElement) {
    const data = shot.canvases.get(src);
    const img = document.createElement("img");
    for (const a of Array.from(src.attributes)) if (a.name !== "width" && a.name !== "height") img.setAttribute(a.name, a.value);
    img.style.setProperty("width", `${src.offsetWidth}px`);
    img.style.setProperty("height", `${src.offsetHeight}px`);
    if (keep) for (const p of keep) img.style.setProperty(p, (dst as HTMLElement).style.getPropertyValue(p), "important");
    if (data) img.src = data;
    else img.style.setProperty("visibility", "hidden");
    dst.replaceWith(img);
  }
}

function pairs(src: Element, dst: Element, freeze: Map<Element, Set<string>>, images: Promise<unknown>[], shot: Capture) {
  const a = [src, ...Array.from(src.querySelectorAll("*"))];
  const b = [dst, ...Array.from(dst.querySelectorAll("*"))];
  if (a.length !== b.length) throw new Error("snapshot: clone does not match the page");
  for (let i = a.length - 1; i >= 0; i--) copy(a[i], b[i], freeze, images, shot);
}

export async function render(root: HTMLElement, shot: Capture, into: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const freeze = frozen(root);
  const images: Promise<unknown>[] = [];
  const page = root.cloneNode(true) as HTMLElement;
  pairs(root, page, freeze, images, shot);
  const html = document.createElementNS(XHTML, "div");
  for (const a of Array.from(document.documentElement.attributes)) html.setAttribute(a.name, a.value);
  html.setAttribute("class", `fo-html ${document.documentElement.className}`.trim());
  const body = document.createElementNS(XHTML, "div");
  for (const a of Array.from(document.body.attributes)) body.setAttribute(a.name, a.value);
  body.setAttribute("class", `fo-body ${document.body.className}`.trim());
  const sheet = document.createElementNS(XHTML, "style");
  const [css] = await Promise.all([styles(), ...images]);
  const rem = getComputedStyle(document.documentElement).fontSize;
  sheet.textContent = `:root{font-size:${rem}}\n${css}\n*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}\n.fo-html,.fo-body{width:${shot.width}px;height:${shot.height}px;margin:0;overflow:hidden;position:relative}`;
  html.append(sheet, body);
  body.append(page);
  const markup = new XMLSerializer().serializeToString(html);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${shot.width}" height="${shot.height}" viewBox="0 0 ${shot.width} ${shot.height}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  into.drawImage(img, x, y, w, h);
  const sx = w / shot.width;
  const sy = h / shot.height;
  for (const o of shot.over) into.drawImage(o.image, x + o.x * sx, y + o.y * sy, o.w * sx, o.h * sy);
}
