# addisongoolsbee.com

My personal website. Access at [addisongoolsbee.com](https://addisongoolsbee.com)

## Usage

Install dependencies with: `pnpm i`

To run in development mode: `pnpm run dev`. The dev server also serves a local high five counter under `/__counter`, stored in `counter/data/dev.json` (gitignored) and starting at 1000, so development never touches the real count. Delete that file to reset it. See `counter/README.md` for the production counter.

To test as a static site: `pnpm run build && pnpm run serve`

## Deployment

Build and deploy the website with: `pnpm run deploy`

## Past versions

Every earlier version lives frozen in `src/previousVersions/<version>/` and is served at `/v<major>_<minor>` (for example `/v1_2`). `src/App.tsx` makes a route for every folder that has an `App.tsx` and a `style.css`.

Each version is styled only by its own `style.css`: the live `index.html` style and `src/index.css` compiled with the Tailwind config of that time, for that folder's classes only. It is loaded raw, so no live stylesheet, Tailwind config or PostCSS change reaches it. The app keeps exactly one of these stylesheets in the document: the live one on `/`, the version's own on its route. The `index.css` and `index.tsx` inside 1.0 to 1.2 are the original files and are never loaded.

The changelog shown over a past version is the live one. Past versions import it through `src/previousVersions/LiveChangelog.tsx`, which renders it in a shadow root with the live stylesheet, so the two never mix. Inside that shadow root `:root` matches nothing and `@font-face` is ignored, so declare live variables on `:root, :host` and keep live font faces in `index.html`. Past versions also share the changelog state (`src/utils/state.ts`), `src/utils/canonical.ts`, `public/` and the npm dependencies with the live site.

To freeze the current version (1.3 here) before starting the next one:

1. Copy `src/components`, `src/pages`, `src/utils` (and any other folders the live page uses) into `src/previousVersions/1.3/`, plus an `App.tsx` like `1.2/App.tsx`.
2. In the copy, import the changelog from `../../LiveChangelog` and the changelog state from the live `src/utils/state.ts`, like 1.2 does.
3. Run `pnpm run freeze-css 1.3` to write `src/previousVersions/1.3/style.css`. Never edit it afterwards.
4. Point the 1.3 changelog card at `v1_3`, add a card for the new version, and add a 1.3 signature to `tests/e2e/past-versions.spec.ts`.
5. Run `pnpm test` twice: the first run writes the new past baselines, the second must pass.

## Worlds

Every folder `src/worlds/<name>/` with an `index.tsx` (default export: a Solid component) is served lazily at `/<name>` with the live stylesheet, so a world's code and its heavy dependencies (three.js, matter-js) never load on the home page. A world owns its folder and nothing else.

The arcade (`/arcade`) finds its games the same way: `src/worlds/arcade/games/<id>/meta.ts` default-exports an `ArcadeMeta` (loaded up front for the menu) and `src/worlds/arcade/games/<id>/game.ts` default-exports an `ArcadeMount` (loaded when the game starts). Both types are in `src/worlds/arcade/types.ts`. `/arcade?game=<id>` opens a game directly; tests rely on that and on the `arcade`, `arcade-stage`, `arcade-best` and `arcade-exit` test ids.

Shared 3D physics, the 2D home page stage, look, interaction labels and the low-poly style kit live in `src/engine/`; its README has the API and a porting guide per world, and `/lab` is the room where every piece can be tried together.

## Testing

Install a browser once with `pnpm exec playwright install chromium`, or set `PLAYWRIGHT_CHROME_PATH` to a Chrome or Chrome headless shell binary to use that instead (it is launched with `--no-sandbox` and SwiftShader WebGL). Playwright starts its own Vite servers on 127.0.0.1:4391 and 4392; set `PLAYWRIGHT_PORT` to move them (the second takes the next port), so two checkouts can test at once.

- `pnpm check`: lint, types and the fast unit tests, the one to run before a commit
- `pnpm lint`: ESLint (`eslint.config.mjs`); `pnpm lint --fix` fixes what it can
- `pnpm typecheck`: TypeScript over the site and its tests
- `pnpm test`: counter, unit, behavior and visual tests (not secrets)
- `pnpm test:counter`: Node tests for the high five counter in `counter/test`, also run in CI
- `pnpm test:unit`: Vitest tests in `tests/unit`
- `pnpm test:e2e`: Playwright behavior tests in `tests/e2e`, also run in CI
- `pnpm test:visual`: screenshot tests in `tests/visual`, including `isolation.spec.ts`, which runs on a second Vite server (`vite.isolation.config.ts`, port 4392) whose live stylesheet and Tailwind theme are deliberately broken and checks that every past version still matches its baseline, before and after navigating to and from `/`
- `pnpm test:visual:update-live`: regenerate the live site baselines only
- `pnpm test:secrets`: password secret tests, local only

### CI

`.github/workflows/test.yml` runs lint, types, build and unit tests in one job, and the full browser suite split over 10 machines with one worker each. Two workers on one machine starve each other's physics and fail tests that are fine.

### Debug hooks

In dev the site hangs hooks on `window` (`window.__pocket`, `window.__station`) for tests and the console. Declare each one's type in `declare global { interface Window { __name?: ... } }` next to the code that sets it. Specs then use `window.__name!` with full types and never cast `window`.

### Password secrets

`pnpm test:secrets` generates one test per hash in `src/utils/secrets.ts`. Copy `tests/passwords.example.json` to `tests/passwords.local.json` (gitignored) and fill in each password as you would type it. A missing file or an empty entry fails that test on purpose. When you add a secret, add its hash to the example file too; a unit test checks they match.

### When a visual test fails

Open the report with `pnpm exec playwright show-report` and compare the expected, actual and diff images.

- `tests/visual/baselines/live`: the current site. If the change is intended, run `pnpm test:visual:update-live` and commit the new images.
- `tests/visual/baselines/past-versions`: the frozen versions. These must never change, and the tests refuse to run with `--update-snapshots`. A diff here means something live leaked into a past version (see Past versions for what they still share); fix that change instead. A newly frozen version gets its baselines written on its first run.

The committed baselines were rendered on Linux with Chrome headless shell 158. Font rendering differs across machines, so run the visual tests on that same machine and browser, which is also why CI skips them.

### Some Inspirations

- personalsit.es
- erikboesen.com
- bradfrost.com
- yoonicode.com
