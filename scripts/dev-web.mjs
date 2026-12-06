import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const node = process.execPath;

// The repository server already mounts Vite middleware in development. Use
// one origin for the API and frontend so local development has no fragile
// localhost:3001 proxy hop or backend/frontend startup race.
const server = spawn(node, ["--import", "tsx", "server.ts"], {
  cwd: repoRoot,
  env: {
    ...process.env,
    PORT: "3000",
    HOST: "0.0.0.0",
    DISABLE_HMR: process.env.DISABLE_HMR ?? "false",
  },
  stdio: "inherit",
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  server.kill("SIGTERM");
  setTimeout(() => process.exit(code), 100);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
server.on("error", (error) => {
  console.error(`Unable to start the integrated development server: ${error.message}`);
  shutdown(1);
});
server.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
