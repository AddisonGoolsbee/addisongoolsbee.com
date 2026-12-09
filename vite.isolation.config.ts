import { mergeConfig, type Plugin } from "vite";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import type { Config } from "tailwindcss";
import testConfig from "./vite.test.config";
import liveTailwind from "./tailwind.config";
import { palette } from "./src/palette";

const ALTERED_LIVE_CSS = `
:root { --isolation-probe: altered; }
html, body { background: rgb(0, 255, 0) !important; font-family: "Courier New", monospace !important; letter-spacing: 3px !important; overflow: auto !important; }
* { color: rgb(0, 255, 255) !important; outline: 3px dashed rgb(255, 0, 0) !important; border-radius: 0 !important; box-shadow: none !important; }
img { filter: invert(1) !important; }
p, button { font-size: 30px !important; line-height: 1 !important; }
@keyframes slideDown { from { transform: translateY(300%); } to { transform: translateY(300%); } }
@keyframes slideIn { from { transform: none; } to { transform: none; } }
.scrollbar-custom::-webkit-scrollbar, .scrollbar-custom2::-webkit-scrollbar { width: 40px; }
`;

const magenta = Object.fromEntries(
  ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"].map((shade) => [shade, "#ff00ff"]),
);

const alteredTailwind: Config = {
  ...liveTailwind,
  theme: {
    ...liveTailwind.theme,
    fontFamily: { sans: ["serif"], serif: ["monospace"], mono: ["serif"] },
    extend: {
      ...liveTailwind.theme?.extend,
      colors: {
        ...Object.fromEntries(Object.keys(palette).map((name) => [name, "#ff00ff"])),
        white: "#ff00ff",
        black: "#ff00ff",
        gray: magenta,
        teal: magenta,
        cyan: magenta,
      },
      spacing: { "1": "3rem", "2": "3rem", "4": "3rem", "22p": "60%" },
      keyframes: {},
      animation: { "slide-down": "none", "slide-up": "none", logo: "none", "pop-in": "none" },
    },
  },
};

const alterLiveCss: Plugin = {
  name: "alter-live-css",
  enforce: "pre",
  transform(code, id) {
    if (id.split("?")[0].endsWith("/src/index.css")) return `${code}\n${ALTERED_LIVE_CSS}`;
  },
};

export default mergeConfig(testConfig, {
  cacheDir: "node_modules/.vite-isolation",
  plugins: [alterLiveCss],
  css: { postcss: { plugins: [tailwindcss(alteredTailwind), autoprefixer()] } },
});
