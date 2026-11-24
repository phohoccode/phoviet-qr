await import("./bootstrap-startup.mjs");
if (process.exitCode) process.exit(process.exitCode);
await import("../server.js");

