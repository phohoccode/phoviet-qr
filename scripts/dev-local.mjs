import { execFile, spawn } from "node:child_process";
import { resolve } from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), true);
const node = process.execPath;
const args = process.argv.slice(2);
const portIndex = args.findIndex(arg => arg === "--port" || arg === "-p");
const inlinePort = args.find(arg => arg.startsWith("--port="))?.slice(7);
const port = inlinePort || (portIndex >= 0 ? args[portIndex + 1] : process.env.PORT || "3000");
if (!/^\d+$/.test(port || "") || Number(port) < 1 || Number(port) > 65535) throw Error("Invalid local dev port");
const origin = `http://localhost:${port}`;
const next = spawn(node, [resolve("node_modules/next/dist/bin/next"), "dev", ...(portIndex < 0 && !inlinePort ? ["--port", port] : []), ...args], {
  env: process.env, stdio: "inherit", windowsHide: true,
});
let worker, stopping = false;
const shutdown = new AbortController();
function terminateOwnedChild(child, signal) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    // Next dev forks its server. Terminate only this launcher's child tree so
    // that Windows does not leave that server bound to the development port.
    execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {});
  } else child.kill(signal);
}
function stop(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  shutdown.abort();
  terminateOwnedChild(worker, signal);
  terminateOwnedChild(next, signal);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  process.exitCode = signal === "SIGINT" ? 130 : 143;
  stop(signal);
});
next.once("error", () => {
  process.stderr.write('{"event":"next.dev_start_failed"}\n');
  process.exitCode = 1; stop();
});
next.once("exit", (code, signal) => {
  if (stopping) return;
  stop();
  process.exitCode = typeof code === "number" ? code : 1;
  if (signal) process.stderr.write(JSON.stringify({ event: "next.dev_exit", signal }) + "\n");
});

if (process.env.WEB_PUSH_ENABLED === "true") {
  // A manually started local worker may already be serving this workspace.
  // Leave that process alone, and only stop the worker owned by this launcher.
  let existingWorker = false;
  try {
    const response = await fetch("http://127.0.0.1:3001", { signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(1000)]) });
    const body = await response.json();
    existingWorker = typeof body?.healthy === "boolean";
  } catch { /* No existing local worker. */ }
  if (!existingWorker) {
    const deadline = Date.now() + 120000;
    let ready = false;
    while (!stopping && Date.now() < deadline) {
      try { ready = (await fetch(new URL("/api/health", origin), { signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(1000)]) })).ok; }
      catch { /* Next is still starting. */ }
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    if (!stopping && ready) {
      worker = spawn(node, [resolve("scripts/push-dispatch-worker-local.mjs")], {
        env: { ...process.env, WEB_PUSH_WORKER_ORIGIN: origin }, stdio: "inherit", windowsHide: true,
      });
      worker.once("error", () => process.stderr.write('{"event":"push.local_worker_start_failed"}\n'));
      worker.once("exit", (code, signal) => {
        if (!stopping && code !== 0) process.stderr.write(JSON.stringify({ event: "push.local_worker_exit", code, signal }) + "\n");
      });
    } else if (!stopping) process.stderr.write('{"event":"push.local_worker_wait_timeout"}\n');
  }
}
