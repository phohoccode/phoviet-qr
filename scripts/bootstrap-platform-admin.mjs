import nextEnv from "@next/env";
import {
  bootstrapPlatformAdmin,
  PlatformAdminBootstrapError,
} from "./lib/platform-admin-bootstrap.mjs";

nextEnv.loadEnvConfig(
  process.cwd(),
  process.env.npm_lifecycle_event !== "prestart" &&
    process.env.NODE_ENV !== "production",
);

try {
  const result = await bootstrapPlatformAdmin(process.env);
  console.log(
    JSON.stringify({ event: "platform_admin.bootstrap", status: result.status }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      event: "platform_admin.bootstrap_failed",
      code:
        error instanceof PlatformAdminBootstrapError
          ? error.code
          : "service_unavailable",
      message:
        error instanceof PlatformAdminBootstrapError
          ? error.message
          : "Bootstrap platform admin không hoàn tất.",
    }),
  );
  process.exitCode = 1;
}
