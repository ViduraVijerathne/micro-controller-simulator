const { existsSync } = require('node:fs');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: sleep } = require('node:timers/promises');

const IMAGE = 'wellassarobotic-ide-offline:local';
const ORIGIN = 'http://127.0.0.1:3081';
const docker = promisify(execFile);

function allowsRequest(value, origin) {
  try {
    const url = new URL(value);
    if (url.protocol === 'data:') return true;
    if (url.protocol === 'ws:') {
      return 'http://' + url.host === origin;
    }
    return url.origin === origin;
  } catch {
    return false;
  }
}

function dockerCommand() {
  if (process.platform === 'darwin') {
    const paths = [
      '/usr/local/bin/docker',
      join(homedir(), '.docker', 'bin', 'docker'),
      '/Applications/Docker.app/Contents/Resources/bin/docker',
    ];
    const installed = paths.find(existsSync);
    if (installed) return installed;
  }
  return 'docker';
}

async function runDocker(args, timeout = 30000) {
  const result = await docker(dockerCommand(), args, { windowsHide: true, timeout });
  return result.stdout.trim();
}

async function startRuntime() {
  await runDocker(['info', '--format', '{{.ServerVersion}}']).catch(() => {
    throw new Error('Start Docker Desktop or Docker Engine and reopen WellassaRobotic IDE.');
  });
  await runDocker(['image', 'inspect', IMAGE]).catch(() => {
    throw new Error('Load or build the offline runtime image ' + IMAGE + ' before starting the IDE.');
  });

  const name = 'wellassarobotic-ide-' + randomUUID();
  const stop = () => runDocker(['stop', '--time', '5', name], 12000).catch(() => {});
  try {
    await runDocker([
      'run', '--rm', '--detach', '--pull=never', '--platform', 'linux/amd64', '--name', name,
      '--publish', '127.0.0.1:3081:80',
      '--volume', 'wellassa-offline-data:/app/data',
      '--volume', 'wellassa-offline-libs:/root/Arduino',
      '--volume', 'wellassa-offline-build:/var/lib/velxio-build',
      IMAGE,
    ], 60000);
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(ORIGIN + '/health', { signal: AbortSignal.timeout(1500) });
        if (response.ok) return { origin: ORIGIN, stop };
      } catch {
        // Nginx and FastAPI are still starting.
      }
      await sleep(500);
    }
    const logs = await runDocker(['logs', '--tail', '12', name], 5000).catch(() => '');
    throw new Error('The offline runtime did not become ready.' + (logs ? '\n\n' + logs : ''));
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = { allowsRequest, startRuntime };
