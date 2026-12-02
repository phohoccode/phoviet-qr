import nextEnv from "@next/env";
import { bootstrapOwner, OwnerBootstrapError } from "./lib/owner-bootstrap.mjs";
import { bootstrapKds, KdsBootstrapError } from "./lib/kds-bootstrap.mjs";
import {
  bootstrapPlatformAdmin,
  PlatformAdminBootstrapError,
} from "./lib/platform-admin-bootstrap.mjs";

nextEnv.loadEnvConfig(
  process.cwd(),
  process.env.npm_lifecycle_event !== "prestart" &&
    process.env.NODE_ENV !== "production",
);

function errorCode(error) {
  return error instanceof OwnerBootstrapError ||
    error instanceof KdsBootstrapError ||
    error instanceof PlatformAdminBootstrapError
    ? error.code
    : "service_unavailable";
}

function errorMessage(error) {
  return error instanceof OwnerBootstrapError ||
    error instanceof KdsBootstrapError ||
    error instanceof PlatformAdminBootstrapError
    ? error.message
    : "Bootstrap không hoàn tất. Kiểm tra kết nối Supabase và cấu hình server.";
}

console.log(JSON.stringify({ event: "admin.bootstrap_started" }));
let owner;
try {
  owner = { status: "fulfilled", value: await bootstrapOwner(process.env) };
} catch (reason) {
  owner = { status: "rejected", reason };
}

if (owner.status === "fulfilled") {
  console.log(
    JSON.stringify({
      event:
        owner.value.status === "disabled"
          ? "admin.bootstrap_disabled"
          : owner.value.status === "created"
          ? "admin.bootstrap_completed"
          : "admin.account_already_exists",
      status: owner.value.status,
    }),
  );
} else {
  console.error(
    JSON.stringify({
      event: "admin.bootstrap_failed",
      code: errorCode(owner.reason),
      message: errorMessage(owner.reason),
    }),
  );
}

console.log(JSON.stringify({ event: "kds.bootstrap_started" }));
let kds;
try {
  kds = { status: "fulfilled", value: await bootstrapKds(process.env) };
} catch (reason) {
  kds = { status: "rejected", reason };
}

if (kds.status === "fulfilled") {
  const event =
    kds.value.status === "disabled"
      ? "kds.bootstrap_disabled"
      : kds.value.status === "created"
      ? "kds.account_created"
      : "kds.account_already_exists";
  console.log(JSON.stringify({ event, status: kds.value.status }));
  console.log(
    JSON.stringify({
      event: "kds.provisioning_verified",
      status: kds.value.status,
    }),
  );
} else {
  console.error(
    JSON.stringify({
      event: "kds.bootstrap_failed",
      code: errorCode(kds.reason),
      message: errorMessage(kds.reason),
    }),
  );
}

console.log(JSON.stringify({ event: "platform_admin.bootstrap_started" }));
let platformAdmin;
try {
  platformAdmin = {
    status: "fulfilled",
    value: await bootstrapPlatformAdmin(process.env),
  };
} catch (reason) {
  platformAdmin = { status: "rejected", reason };
}

if (platformAdmin.status === "fulfilled") {
  console.log(
    JSON.stringify({
      event:
        platformAdmin.value.status === "disabled"
          ? "platform_admin.bootstrap_disabled"
          : "platform_admin.bootstrap_completed",
      status: platformAdmin.value.status,
    }),
  );
} else {
  console.error(
    JSON.stringify({
      event: "platform_admin.bootstrap_failed",
      code: errorCode(platformAdmin.reason),
      message: errorMessage(platformAdmin.reason),
    }),
  );
}

if (
  owner.status === "rejected" ||
  kds.status === "rejected" ||
  platformAdmin.status === "rejected"
)
  process.exitCode = 1;
