export const STIFFNESS = 38;
export const DAMPING = 2 * 0.62 * Math.sqrt(STIFFNESS);
const STEP = 1 / 240;
const THROW = 0.25;
const DRAG_SPAN = 0.75;

export type Turn = { angle: number; velocity: number; target: number };

export function stepTurn(turn: Turn, dt: number) {
  let left = Math.min(Math.max(dt, 0), 0.25);
  while (left > 1e-9) {
    const h = Math.min(STEP, left);
    const accel = -STIFFNESS * (turn.angle - turn.target) - DAMPING * turn.velocity;
    turn.velocity += accel * h;
    turn.angle += turn.velocity * h;
    left -= h;
  }
}

export const isSettled = (turn: Turn) => Math.abs(turn.angle - turn.target) < 0.002 && Math.abs(turn.velocity) < 0.02;

export const releaseTarget = (angle: number, velocity: number) => Math.round((angle + velocity * THROW) / Math.PI) * Math.PI;

export const facesBack = (angle: number) => Math.abs(Math.round(angle / Math.PI)) % 2 === 1;

export const restAngle = (angle: number) => (facesBack(angle) ? Math.PI : 0);

export const dragAngle = (startAngle: number, startX: number, x: number, width: number) =>
  startAngle + ((startX - x) / (width * DRAG_SPAN)) * Math.PI;

export class VelocityTracker {
  private samples: { t: number; angle: number }[] = [];

  add(t: number, angle: number) {
    this.samples.push({ t, angle });
    while (this.samples.length > 2 && t - this.samples[0].t > 90) this.samples.shift();
  }

  velocity() {
    if (this.samples.length < 2) return 0;
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    return dt > 0 ? (last.angle - first.angle) / dt : 0;
  }

  reset() {
    this.samples = [];
  }
}

export type Metrics = { width: number; height: number; depth: number; perspective: number };

export function stageMetrics(width: number, height: number): Metrics {
  return {
    width,
    height,
    depth: Math.round(Math.min(700, Math.max(220, width * 0.5))),
    perspective: Math.round(Math.max(1000, width * 1.1, height * 1.05)),
  };
}

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

export type Pose = { separation: number; push: number; pivot: number; tilt: number; open: number };

export function pose(angle: number, metrics: Metrics): Pose {
  const away = (1 - Math.cos(angle)) / 2;
  const side = Math.abs(Math.sin(angle));
  const separation = smoothstep(0, 0.22, away);
  return {
    separation,
    push: metrics.depth * separation + side * metrics.width * 0.42,
    pivot: (metrics.depth * separation) / 2,
    tilt: side * 16 + away * 5,
    open: smoothstep(0.72, 0.985, away),
  };
}

export function skyTransform(angle: number, p: Pose, metrics: Metrics) {
  return `perspective(${metrics.perspective}px) translateZ(${(-p.push).toFixed(2)}px) rotateX(${p.tilt.toFixed(3)}deg) translateZ(${p.pivot.toFixed(2)}px) rotateY(${(-angle).toFixed(5)}rad) translateZ(${(-p.pivot).toFixed(2)}px)`;
}
