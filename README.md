# addisongoolsbee.com

My personal website. Access at [addisongoolsbee.com](https://addisongoolsbee.com)

## Usage

Install dependencies with: `pnpm i`

To run in development mode: `pnpm run dev`. The dev server also serves a local high five counter under `/__counter`, stored in `counter/data/dev.json` (gitignored) and starting at 1000, so development never touches the real count. Delete that file to reset it. See `counter/README.md` for the production counter.

To test as a static site: `pnpm run build && pnpm run serve`

## Deployment

Build and deploy the website with: `pnpm run deploy`

## Testing

Install a browser once with `pnpm exec playwright install chromium`, or set `PLAYWRIGHT_CHROME_PATH` to a Chrome or Chrome headless shell binary to use that instead (it is launched with `--no-sandbox` and SwiftShader WebGL). Playwright starts its own Vite server on 127.0.0.1:4391.

- `pnpm test`: counter, unit, behavior and visual tests (not secrets)
- `pnpm test:counter`: Node tests for the high five counter in `counter/test`, also run in CI
- `pnpm test:unit`: Vitest tests in `tests/unit`
- `pnpm test:e2e`: Playwright behavior tests in `tests/e2e`, also run in CI
- `pnpm test:visual`: screenshot tests in `tests/visual`
- `pnpm test:visual:update-live`: regenerate the live site baselines only
- `pnpm test:secrets`: password secret tests, local only

### Password secrets

`pnpm test:secrets` generates one test per hash in `src/utils/secrets.ts`. Copy `tests/passwords.example.json` to `tests/passwords.local.json` (gitignored) and fill in each password as you would type it. A missing file or an empty entry fails that test on purpose. When you add a secret, add its hash to the example file too; a unit test checks they match.

### When a visual test fails

Open the report with `pnpm exec playwright show-report` and compare the expected, actual and diff images.

- `tests/visual/baselines/live`: the current site. If the change is intended, run `pnpm test:visual:update-live` and commit the new images.
- `tests/visual/baselines/past-versions`: the frozen versions. These must never change, and the tests refuse to run with `--update-snapshots`. A diff here means live code or CSS (`src/index.css`, `tailwind.config.ts`, `Changelog`, `FakeChangelog`, shared state) leaked into a past version; fix that change instead. A newly frozen version gets its baselines written on its first run.

The committed baselines were rendered on Linux with Chrome headless shell 158. Font rendering differs across machines, so run the visual tests on that same machine and browser, which is also why CI skips them.

### Some Inspirations

- personalsit.es
- erikboesen.com
- bradfrost.com
- yoonicode.com
