export function parse(board) {
  const rows = board.split("/");
  return { w: rows[0].length, h: rows.length, cells: rows.join("").split("") };
}

const around = (i, w, h) => {
  const x = i % w;
  const y = (i - x) / w;
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
  return out;
};

const marked = (c) => c === "F" || c === "*";

function constraints({ w, h, cells }) {
  const out = [];
  cells.forEach((c, i) => {
    if (c < "1" || c > "8") return;
    const n = around(i, w, h);
    const hidden = n.filter((j) => cells[j] === "#");
    if (!hidden.length) return;
    out.push({ at: i, hidden, need: Number(c) - n.filter((j) => marked(cells[j])).length });
  });
  return out;
}

export function deduce(view, deep) {
  const safe = new Set();
  const mines = new Set();
  const cs = constraints(view);
  for (const c of cs) {
    if (c.need === 0) c.hidden.forEach((j) => safe.add(j));
    else if (c.need === c.hidden.length) c.hidden.forEach((j) => mines.add(j));
  }
  if (deep && !safe.size && !mines.size) {
    for (const a of cs)
      for (const b of cs) {
        if (a === b || a.hidden.length >= b.hidden.length) continue;
        if (!a.hidden.every((j) => b.hidden.includes(j))) continue;
        const rest = b.hidden.filter((j) => !a.hidden.includes(j));
        const left = b.need - a.need;
        if (left === 0) rest.forEach((j) => safe.add(j));
        else if (left === rest.length) rest.forEach((j) => mines.add(j));
      }
  }
  return { safe: [...safe], mines: [...mines], chords: cs.filter((c) => c.need === 0).map((c) => c.at) };
}

export function guess(view, minesLeft, rnd, smart) {
  const hidden = [];
  view.cells.forEach((c, i) => c === "#" && hidden.push(i));
  if (!hidden.length) return -1;
  if (!smart) return hidden[Math.floor(rnd() * hidden.length)];
  const risk = new Map();
  for (const c of constraints(view)) for (const j of c.hidden) risk.set(j, Math.max(risk.get(j) ?? 0, c.need / c.hidden.length));
  const free = hidden.filter((j) => !risk.has(j));
  const density = minesLeft / Math.max(1, hidden.length);
  let best = -1;
  let low = Infinity;
  for (const j of hidden) {
    const r = risk.get(j) ?? density;
    const corner = free.includes(j) && around(j, view.w, view.h).length < 8 ? -0.01 : 0;
    if (r + corner < low - 1e-9 || (Math.abs(r + corner - low) < 1e-9 && rnd() < 0.3)) {
      low = r + corner;
      best = j;
    }
  }
  return best;
}
