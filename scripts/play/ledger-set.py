import sys, re
path = sys.argv[1]
rows = {}
for spec in sys.argv[2:]:
    rid, state, note = spec.split("|", 2)
    rows[rid] = (state, note)
lines = open(path).read().split("\n")
hit = set()
for i, l in enumerate(lines):
    m = re.match(r"\| (L\d+) \|", l)
    if not m or m.group(1) not in rows:
        continue
    state, note = rows[m.group(1)]
    cells = l.split(" | ")
    if state:
        cells[5] = state
    cells[-1] = cells[-1][:-2] + " " + note + " |"
    lines[i] = " | ".join(cells)
    hit.add(m.group(1))
open(path, "w").write("\n".join(lines))
print("updated", sorted(hit), "missing", sorted(set(rows) - hit))
