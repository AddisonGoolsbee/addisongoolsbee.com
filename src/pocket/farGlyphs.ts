export const GLYPHS = ["moon", "star", "ring", "jug", "comet", "eye"] as const;
export type Glyph = (typeof GLYPHS)[number];

export const LOOP_CODE: Glyph[] = ["comet", "jug", "moon"];

export function drawGlyph(g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, s: number, ink: string) {
  g.save();
  g.translate(x, y);
  g.scale(s / 100, s / 100);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.lineWidth = 9;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  switch (glyph) {
    case "moon":
      g.arc(0, 0, 38, 0.35 * Math.PI, 1.65 * Math.PI, false);
      g.arc(16, 0, 30, 1.6 * Math.PI, 0.4 * Math.PI, true);
      g.fill();
      break;
    case "star":
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 17 : 42;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      break;
    case "ring":
      g.lineWidth = 12;
      g.arc(0, 0, 32, 0, Math.PI * 2);
      g.stroke();
      break;
    case "jug":
      g.moveTo(-8, -42);
      g.lineTo(8, -42);
      g.lineTo(8, -30);
      g.quadraticCurveTo(30, -22, 30, -4);
      g.lineTo(30, 38);
      g.lineTo(-30, 38);
      g.lineTo(-30, -4);
      g.quadraticCurveTo(-30, -22, -8, -30);
      g.closePath();
      g.fill();
      break;
    case "comet":
      g.arc(18, -14, 18, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(4, 0);
      g.lineTo(-40, 34);
      g.moveTo(14, 6);
      g.lineTo(-24, 42);
      g.moveTo(-2, -10);
      g.lineTo(-44, 14);
      g.stroke();
      break;
    case "eye":
      g.moveTo(-42, 0);
      g.quadraticCurveTo(0, -36, 42, 0);
      g.quadraticCurveTo(0, 36, -42, 0);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 11, 0, Math.PI * 2);
      g.fill();
      break;
  }
  g.restore();
}
