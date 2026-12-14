# High five counter

The global counts behind the high five button: `highfive` for high fives and `juggle` for juggles (the button's alt mode). Node standard library only, no dependencies, Node 20 or newer.

- `GET /get/highfive` answers `{"value":N}`. Same for `/get/juggle`.
- `POST /hit/highfive` adds one and answers the new value. `POST /hit/highfive?n=8` adds a batch of 1 to 50 at once. Same for `/hit/juggle`. It needs `Origin: https://addisongoolsbee.com`, otherwise 403. Too many hits answer 429 with `Retry-After`.
- `GET /health` answers `{"ok":true}`.

Rate limits are per client address, shared across both counters (a whole IPv6 /64 counts as one client): a burst of 60 requests, then 20 a second, and 20,000 high fives up front, then 20,000 an hour. Across everyone it is 100,000 an hour. A batch costs one request and its size in high fives.

The site shows each press at once and sends what it owes as one batch every two seconds, so a hand at the button's fastest pace (one press per 50 ms, 20 a second) sends about 40 per batch and never meets the request limits. A 429 keeps the batch on the page and sends it again after `Retry-After`; any other failure drops it from the shown count.

The count is `seed + hits` in a JSON data file, written to disk before each hit is answered. The server holds a lock on the file while it runs, so `seed.js` refuses to run against a live server.

## Development

`pnpm dev` in the repo root serves this counter from the Vite dev server under `/__counter`, on the same port as the site. It uses `counter/data/dev.json` (gitignored), starts every counter at 1000, and accepts hits only from the dev server's own origin. To reset it, stop the dev server and delete that file.

`pnpm test:counter` runs the tests in `counter/test`.

## Running the server

From this directory:

```sh
node seed.js highfive 1000
node seed.js juggle 0
node server.js
```

The server refuses to start until every counter is seeded.

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `8000` | Port to listen on |
| `DATA_FILE` | `data/counters.json` | Data file, relative to this directory (gitignored) |
| `COUNTERS` | `highfive,juggle` | Comma separated counter names |
| `CLIENT_IP_HEADER` | unset | Header holding the visitor address when behind a proxy |

With `CLIENT_IP_HEADER` unset, the client is the socket address. With `x-real-ip`, the whole header value is the client. With `x-forwarded-for`, the last entry is the client, because that is the one the proxy appended; earlier entries come from the visitor and are ignored. When the header is configured but missing or empty, the hit is refused with 400 and logged, instead of putting every such request into one shared bucket.

## Production

Production runs in the CS Room workspace container at `https://highfives.app.csroom.org`. To restart it, stop the running server and start it again from `counter/` in a checkout of this repo:

```sh
CLIENT_IP_HEADER=x-real-ip PORT=8000 node server.js
```

## Seeding

Stop the server first. Then, from this directory:

- `node seed.js highfive` sets the seed to the current abacus value (it only reads abacus, never hits it).
- `node seed.js highfive 49233` sets the seed to a given number.
- Add `--reset-hits` to zero the hits counted so far. Without it, hits are kept and the count becomes the new seed plus those hits, so when you seed with a current total, also pass `--reset-hits`.

Use the same `DATA_FILE` as the server.
