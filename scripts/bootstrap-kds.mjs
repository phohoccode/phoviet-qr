import nextEnv from "@next/env";
import { bootstrapKds, KdsBootstrapError } from "./lib/kds-bootstrap.mjs";

nextEnv.loadEnvConfig(process.cwd(), process.env.npm_lifecycle_event !== "prestart" && process.env.NODE_ENV !== "production");

try {
  const result = await bootstrapKds(process.env);
  console.log(JSON.stringify({ event: "kds.bootstrap", status: result.status }));
} catch (error) {
  console.error(JSON.stringify({
    event: "kds.bootstrap_failed",
    code: error instanceof KdsBootstrapError ? error.code : "service_unavailable",
    message: error instanceof KdsBootstrapError ? error.message : "KDS bootstrap did not complete.",
  }));
  process.exitCode = 1;
}
