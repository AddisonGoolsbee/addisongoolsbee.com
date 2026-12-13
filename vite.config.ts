import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { counterDevServer } from "./counter/dev.js";
// import devtools from 'solid-devtools/vite';

const arcadeGames = fileURLToPath(new URL("./public/arcade-games/", import.meta.url));
const arcadeBuilds = readdirSync(arcadeGames).filter((id) => existsSync(`${arcadeGames}${id}/index.html`));
const arcadeAttract = readdirSync(fileURLToPath(new URL("./public/arcade-attract/", import.meta.url))).map((f) => f.replace(/\.webp$/, ""));

export default defineConfig({
  define: { __ARCADE_BUILDS__: JSON.stringify(arcadeBuilds), __ARCADE_ATTRACT__: JSON.stringify(arcadeAttract) },
  plugins: [
    /* 
    Uncomment the following line to enable solid-devtools.
    For more info see https://github.com/thetarnav/solid-devtools/tree/main/packages/extension#readme
    */
    // devtools(),
    solidPlugin(),
    counterDevServer(),
    viteStaticCopy({
      targets: [
        {
          src: "sitemap.xml",
          dest: "",
        },
        {
          src: "CNAME",
          dest: "",
        },
      ],
    }),
  ],
  server: {
    port: 3000,
    host: "0.0.0.0",
    https: false,
  },
  build: {
    target: "esnext",
  },
});
