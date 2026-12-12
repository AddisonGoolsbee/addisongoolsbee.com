const SPACES = new Set(Object.keys(import.meta.glob("../../worlds/*/index.tsx")).map((p) => p.split("/")[3]));

export const isSpace = (path: string) => SPACES.has(path.split("/")[1] ?? "");

let host: HTMLElement | null = null;

export function carrier() {
  if (!host?.isConnected) {
    host = document.createElement("div");
    host.dataset.testid = "lock-carrier";
    host.setAttribute("aria-hidden", "true");
    Object.assign(host.style, { position: "fixed", left: "0", top: "0", width: "0", height: "0" });
    document.body.append(host);
  }
  return host;
}

export const carried = () => !!host && document.pointerLockElement === host;

// Chrome moves a held lock between elements of one document without asking for a gesture, so a crossing parks it here until the next space claims it.
export function carryLock(route: string) {
  if (!isSpace(route) || carried()) return;
  if (!document.pointerLockElement && !navigator.userActivation?.isActive) return;
  carrier()
    .requestPointerLock()
    .catch(() => undefined);
}

// The router commits the next route, and removes this canvas, before it writes the new URL, so park first and decide once the URL has settled.
export function passLock(from: string) {
  carrier()
    .requestPointerLock()
    .catch(() => undefined);
  setTimeout(() => {
    if (carried() && (location.pathname === from || !isSpace(location.pathname))) document.exitPointerLock();
  });
}
