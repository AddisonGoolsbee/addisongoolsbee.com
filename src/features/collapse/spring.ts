export interface Spring {
  value: number;
  velocity: number;
}

export function springStep(s: Spring, target: number, omega: number, zeta: number, dt: number) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.velocity += (-omega * omega * (s.value - target) - 2 * zeta * omega * s.velocity) * h;
    s.value += s.velocity * h;
  }
}

export const settled = (s: Spring, target: number, eps: number, vEps: number) =>
  Math.abs(s.value - target) < eps && Math.abs(s.velocity) < vEps;
