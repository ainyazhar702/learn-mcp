import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-03",
    compatibilityDate: "2026-12-01",
    entrypoint,
    env: {
      NOTES: bindings.kv({
        id: "2b74e6ed5f1d4b4191b7dc80c71fe752",
      }),
    },
  },
});

