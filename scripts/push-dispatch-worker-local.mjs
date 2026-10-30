// Local-only launcher: Next's dev server does not automatically load .env.local
// for a standalone Node worker. Production Docker already injects env_file values
// and should continue to run scripts/push-dispatch-worker.mjs directly.
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), true);
await import("./push-dispatch-worker.mjs");
