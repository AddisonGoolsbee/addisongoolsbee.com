import { mergeConfig } from "vite";
import baseConfig from "../../vite.config";

export default mergeConfig(baseConfig, {
  cacheDir: "node_modules/.vite-play",
  optimizeDeps: { entries: ["index.html", "src/**/*.tsx"] },
});
