export function press(target: HTMLElement, at: { x: number; y: number }, e: PointerEvent) {
  const r = target.getBoundingClientRect();
  const styled = target.hasAttribute("style");
  const translate = target.style.translate;
  target.style.translate = `${at.x - (r.left + r.width / 2)}px ${at.y - (r.top + r.height / 2)}px`;
  const init = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: e.clientX,
    clientY: e.clientY,
    pointerId: e.pointerId,
    pointerType: e.pointerType,
    isPrimary: e.isPrimary,
  };
  target.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
  target.dispatchEvent(new PointerEvent("pointerup", init));
  target.dispatchEvent(new MouseEvent("click", { ...init, detail: 1 }));
  target.style.translate = translate;
  if (!styled && !target.getAttribute("style")) target.removeAttribute("style");
}
