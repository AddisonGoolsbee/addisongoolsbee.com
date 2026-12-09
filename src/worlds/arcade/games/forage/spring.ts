export class Spring {
  v = 0;

  constructor(
    public x: number,
    public target = x,
    private k = 170,
    private damping = 11,
  ) {}

  static make(x: number, reduced: boolean, k = 170, damping = 11) {
    return new Spring(x, x, k, reduced ? 2 * Math.sqrt(k) : damping);
  }

  step(dt: number) {
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += (this.k * (this.target - this.x) - this.damping * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  get settled() {
    return Math.abs(this.target - this.x) < 1e-3 && Math.abs(this.v) < 1e-3;
  }
}
