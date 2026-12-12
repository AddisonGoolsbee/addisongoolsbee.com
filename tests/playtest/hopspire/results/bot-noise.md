# Hopspire bot noise curve

The sturdy search plan (107 jumps, every jump keeps its landing surface for at least 6 of the 9 neighbouring aim and hold cells). Each planned jump is replayed 300 times with gaussian noise on aim, hold and air lean. Steady is 1.5 degrees and 20 ms, shaky is 3 degrees and 40 ms. A try counts when it lands no more than 0.5 m below the planned landing.

| section | jumps | steady: chance to clear first try | steady: expected tries per jump | shaky: chance to clear first try | shaky: expected tries per jump | misses that fall > 4 m (steady) | median fall on a miss m (steady) | longest fall on a miss m |
|---|---|---|---|---|---|---|---|---|
| knee | 5 | 96% | 1.01 | 49% | 1.16 | 9% | 5 | 9 |
| shelves | 16 | 76% | 1.02 | 8% | 1.18 | 97% | 13 | 37 |
| flue | 10 | 87% | 1.01 | 29% | 1.14 | 18% | 4 | 29 |
| brow | 11 | 43% | 1.09 | 14% | 1.22 | 55% | 6 | 80 |
| glass | 6 | 59% | 1.10 | 30% | 1.26 | 0% | - | - |
| drums | 14 | 21% | 1.14 | 7% | 1.24 | 39% | 8 | 15 |
| needles | 18 | 14% | 1.13 | 1% | 1.30 | 40% | 101 | 138 |
| moons | 13 | 82% | 1.02 | 30% | 1.11 | 96% | 74 | 134 |
| spire | 14 | 26% | 1.12 | 7% | 1.24 | 0% | - | - |

Hardest jumps (steady, under 60%):
- drums from -2.5,120.2: 55%
- needles from -26.7,138.0: 59%
- spire from 6.0,188.9: 56%
