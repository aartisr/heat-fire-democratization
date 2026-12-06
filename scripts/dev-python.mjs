import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const venvPython = path.join(repoRoot, ".venv", "bin", "uvicorn");
const viteBinary = path.join(repoRoot, "web", "node_modules", ".bin", "vite");

if (!fs.existsSync(venvPython)) {
  console.error("Missing .venv/bin/uvicorn. Create the project virtual environment before starting the canonical local API.");
  process.exit(1);
}
if (!fs.existsSync(viteBinary)) {
  console.error("Missing web dependencies. Run npm install before starting the local workspace.");
  process.exit(1);
}

execFileSync(process.execPath, [path.join(repoRoot, "web", "scripts", "prepare-pwa.mjs")], {
  cwd: repoRoot,
  env: process.env,
  stdio: "inherit",
});

const env = { ...process.env, UHD_RUNTIME_MODE: "local" };

function canBind(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

function checkApi(port, path) {
  return new Promise((resolve) => {
    const request = http.get({ hostname: "127.0.0.1", port, path, timeout: 1200 }, (response) => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.once("error", () => resolve(false));
    request.once("timeout", () => {
      request.destroy();
      resolve(false);
    });
  });
}

function isHealthyApi(port) {
  return checkApi(port, "/api/health");
}

function servesCityMap(port) {
  return checkApi(port, "/api/v1/cities/houston/map");
}

async function waitForApi(port, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isHealthyApi(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

let api;
let ownsApi = false;
let externalApi = false;
let apiPort = 8000;
for (; apiPort < 8010; apiPort += 1) {
  if (await canBind(apiPort)) {
    api = spawn(venvPython, ["api.main:app", "--host", "127.0.0.1", "--port", String(apiPort)], {
      cwd: repoRoot,
      env,
      stdio: "inherit",
    });
    ownsApi = true;
    break;
  }
  if (await isHealthyApi(apiPort) && await servesCityMap(apiPort)) {
    externalApi = true;
    break;
  }
}

if (!api && !externalApi) {
  console.error("Unable to find an available local API port (8000-8009).");
  process.exit(1);
}

if (!(await waitForApi(apiPort))) {
  if (ownsApi) api.kill("SIGTERM");
  console.error(`The canonical API did not become healthy on port ${apiPort} within 15 seconds.`);
  process.exit(1);
}

const web = spawn(viteBinary, ["--host", "0.0.0.0", "--port", "3000", "--strictPort"], {
  cwd: path.join(repoRoot, "web"),
  env: { ...env, VITE_API_PROXY_TARGET: `http://127.0.0.1:${apiPort}` },
  stdio: "inherit",
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (ownsApi) api.kill("SIGTERM");
  web.kill("SIGTERM");
  setTimeout(() => process.exit(code), 150);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
if (ownsApi) api.on("error", (error) => {
  console.error(`Unable to start the canonical Python API: ${error.message}`);
  shutdown(1);
});
web.on("error", (error) => {
  console.error(`Unable to start the Vite workspace: ${error.message}`);
  shutdown(1);
});
if (ownsApi) api.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
web.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
