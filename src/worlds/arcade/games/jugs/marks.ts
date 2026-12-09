import { JUG, PLINTH } from "./geometry";
import type { Overhang } from "./structure";

const GOLD = "#b98a00";
const TEAL = "#115e59";

export function drawEdges(ctx: CanvasRenderingContext2D, lit: { left: boolean; right: boolean }) {
  for (const [x, on] of [
    [PLINTH.left, lit.left],
    [PLINTH.right, lit.right],
  ] as const) {
    ctx.fillStyle = on ? "#ffcf3f" : "rgba(185,138,0,0.45)";
    ctx.strokeStyle = on ? GOLD : "rgba(185,138,0,0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, PLINTH.top - 1);
    ctx.lineTo(x - 5, PLINTH.top - 9);
    ctx.lineTo(x + 5, PLINTH.top - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export function drawOverhang(ctx: CanvasRenderingContext2D, o: Overhang, preview: boolean) {
  const color = preview ? TEAL : GOLD;
  const dir = Math.sign(o.x - o.edge);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = preview ? 0.7 : 0.9;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(o.edge, PLINTH.top - 9);
  ctx.lineTo(o.edge, o.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(o.edge, o.y);
  ctx.lineTo(o.x, o.y);
  ctx.moveTo(o.edge, o.y - 5);
  ctx.lineTo(o.edge, o.y + 5);
  ctx.moveTo(o.x - dir * 5, o.y - 4);
  ctx.lineTo(o.x, o.y);
  ctx.lineTo(o.x - dir * 5, o.y + 4);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(o.x, o.y, 2.4, 0, Math.PI * 2);
  ctx.fill();
  const label = preview ? `${o.cm} cm out` : `${o.cm} cm`;
  ctx.font = "600 11px Fredoka, sans-serif";
  const w = ctx.measureText(label).width + 12;
  const cx = preview ? o.x + dir * (JUG.halfWidth + 6 + w / 2) : (o.edge + o.x) / 2;
  const cy = preview ? o.y : o.y - 14;
  ctx.globalAlpha = 1;
  ctx.fillStyle = preview ? "rgba(243,242,238,0.92)" : "#ffcf3f";
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 8, w, 16, 8);
  ctx.fill();
  if (preview) {
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = preview ? TEAL : "#1a2138";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, cy);
  ctx.restore();
}
