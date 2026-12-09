import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
const dir = `src/previousVersions/${version}`;
if (!/^\d+\.\d+$/.test(version ?? "") || !existsSync(dir)) {
  throw new Error("Usage: pnpm run freeze-css <version>, for a folder in src/previousVersions");
}

const pageStyles = [...readFileSync("index.html", "utf8").matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
const compiled = execFileSync(
  "tailwindcss",
  ["--postcss", "-c", "tailwind.config.ts", "-i", "src/index.css", "--content", `${dir}/**/*.{js,ts,jsx,tsx}`],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

writeFileSync(
  `${dir}/style.css`,
  `/* Frozen by scripts/freeze-css.mjs from index.html and src/index.css. Never edit. */\n${pageStyles.join("\n")}\n${compiled}`,
);
