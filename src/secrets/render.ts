import type { FilterId, NameStyleId } from "./look";

export function portraitCss(filters: readonly FilterId[]): Record<string, string> {
  const css: Record<string, string> = {};
  const fx: string[] = [];
  const size = filters.includes("big") ? 1.35 : filters.includes("small") ? 0.45 : 1;
  const flipX = filters.includes("mirror") ? -1 : 1;
  if (size !== 1 || flipX !== 1) css.scale = `${flipX * size} ${size}`;
  if (size !== 1) css["transform-origin"] = "50% 100%";
  if (filters.includes("squircle")) {
    css.background = "radial-gradient(circle at 30% 20%, #2fc6b3, #115e59 70%)";
    css["border-radius"] = "22%";
  }
  if (filters.includes("facets")) fx.push("url(#look-facets)");
  if (filters.includes("sketch")) fx.push("url(#look-sketch)");
  if (filters.includes("blur")) fx.push("blur(8px)");
  if (filters.includes("invert")) fx.push("invert(1)");
  if (filters.includes("prism")) fx.push("saturate(1.8) hue-rotate(var(--look-hue))");
  css.filter = fx.length ? fx.join(" ") : "none";
  return css;
}

export function nameCss(styles: readonly NameStyleId[]): Record<string, string> {
  const css: Record<string, string> = {};
  if (styles.includes("echo")) css["text-shadow"] = "0.08em 0.08em 0 rgba(17,94,89,.35), 0.16em 0.16em 0 rgba(17,94,89,.18)";
  if (styles.includes("upside")) css.rotate = "180deg";
  if (styles.includes("segments")) {
    css["font-family"] = "ui-monospace, 'SFMono-Regular', Menlo, monospace";
    css["letter-spacing"] = "0.06em";
    css["font-style"] = "italic";
  }
  return css;
}
