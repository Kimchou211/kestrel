import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const wranglerBin = fileURLToPath(
  new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url)
);
const frontendArgs = process.argv.slice(2);
const children = [];
let shuttingDown = false;

try {
  const devVars = readFileSync('.dev.vars', 'utf8');
  const token = devVars.match(/^MT5_BRIDGE_TOKEN=(.*)$/m)?.[1]?.trim();
  if (token) process.env.MT5_BRIDGE_TOKEN = token;
} catch {
  // Wrangler will report missing local secrets.
}

function start(name, entry, args) {
  const child = spawn(process.execPath, [entry, ...args], {
    stdio: 'inherit',
    env: process.env,
  });
  children.push(child);

  child.on('error', (error) => {
    console.error(`${name} failed to start: ${error.message}`);
    shutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    const reason = signal ? `signal ${signal}` : `exit code ${code ?? 1}`;
    console.error(`${name} stopped (${reason}).`);
    shutdown(code ?? 1);
  });

  return child;
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(exitCode), 250);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function waitForWorker() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:8787/api/health', {
        signal: AbortSignal.timeout(750),
      });
      if (response.ok) return;
    } catch {
      // The Worker is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Wrangler did not become ready within 30 seconds.');
}

async function main() {
  start('Worker', wranglerBin, ['dev', '--env-file', '.dev.vars', '--port', '8787']);
  await waitForWorker();
  start('Frontend', viteBin, frontendArgs);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Development servers failed.');
  shutdown(1);
});
