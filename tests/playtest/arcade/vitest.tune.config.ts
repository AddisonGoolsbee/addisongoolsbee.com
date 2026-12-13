import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["tests/playtest/arcade/*-tune.test.ts"], environment: "node" } });
