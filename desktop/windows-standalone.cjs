const { cpus, totalmem } = require('node:os');
const { existsSync } = require('node:fs');
const { mkdir, readFile, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { createServer } = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const { expandGuest } = require('./standalone.cjs');
const HOST = '127.0.0.1';
const MiB = 1024 * 1024;

async function availablePort() {
  const server = createServer();
  server.listen(0, HOST);
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  return port;
}

function vmArgs({ bundled, disk, port, consoleLog, memory, cores, accel }) {
  return [
    '-machine', 'q35', '-accel', accel === 'whpx' ? 'whpx' : 'tcg,thread=multi',
    '-cpu', accel === 'whpx' ? 'host' : 'max', '-smp', String(cores), '-m', String(memory),
    '-L', join(bundled, 'qemu', 'share'),
    '-kernel', join(bundled, 'kernel'), '-initrd', join(bundled, 'initrd'),
    '-append', 'console=ttyS0 root=/dev/vda rw rootwait init=/opt/wellassa/guest-init net.ifnames=0',
    '-drive', 'file=' + disk.replaceAll(',', ',,') + ',if=virtio,format=raw,cache=writeback',
    '-netdev', 'user,id=offline,restrict=on,ipv6=off,hostfwd=tcp:127.0.0.1:' + port + '-10.0.2.15:80',
    '-device', 'virtio-net-pci,netdev=offline',
    '-display', 'none', '-monitor', 'none', '-serial', 'file:' + consoleLog,
    '-serial', 'stdio', '-no-reboot'
  ];
}

async function boot({ bundled, disk, runtime, accel, memory, cores }) {
  const port = await availablePort();
  const origin = 'http://' + HOST + ':' + port;
  const consoleLog = join(runtime, 'console.log');
  await rm(consoleLog, { force: true });
  const exe = join(bundled, 'qemu', 'qemu-system-x86_64.exe');
  let log = '', exited, stopping;
  const vm = spawn(exe, vmArgs({ bundled, disk, port, consoleLog, memory, cores, accel }), {
    cwd: join(bundled, 'qemu'), env: { ...process.env, QEMU_MODULE_DIR: join(bundled, 'qemu', 'modules') }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
  });
  const closed = new Promise((resolve) => {
    vm.once('error', (error) => { exited = error.message; });
    vm.once('close', (code, signal) => { exited ||= 'Guest exited (' + (signal ?? code) + ')'; resolve(); });
  });
  vm.stderr.on('data', (chunk) => { log = (log + chunk).slice(-6000); });
  vm.stdout.on('data', (chunk) => { log = (log + chunk).slice(-6000); });
  vm.stdin.on('error', () => {});
  async function stop() {
    if (stopping) return stopping;
    stopping = (async () => {
      if (vm.exitCode !== null || vm.signalCode !== null || exited) return closed;
      vm.stdin.write('shutdown\n');
      await Promise.race([closed, sleep(25000, undefined, {ref:false})]);
      if (vm.exitCode === null && vm.signalCode === null && !exited) vm.kill();
      await closed;
    })();
    return stopping;
  }
  try {
    const deadline = Date.now() + (accel === 'whpx' ? 120000 : 360000);
    while (Date.now() < deadline) {
      if (exited) throw new Error(exited);
      try {
        const response = await fetch(origin + '/health', { signal: AbortSignal.timeout(1500) });
        if (response.ok && (await response.json()).status === 'healthy') return { origin, stop, accel };
      } catch {}
      await sleep(700);
    }
    throw new Error('The standalone guest did not become ready.');
  } catch (error) {
    await stop();
    const consoleTail = await readFile(consoleLog, 'utf8').then((s) => s.slice(-6000)).catch(() => '');
    throw new Error(accel + ': ' + error.message + '\n' + log + '\n' + consoleTail);
  }
}

async function startWindowsStandalone({ resources, dataDir, acceleration = ['whpx', 'tcg'] }) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('This edition requires 64-bit Windows on an Intel or AMD processor.');
  const bundled = join(resources, 'standalone');
  const manifest = JSON.parse(await readFile(join(bundled, 'manifest.json'), 'utf8'));
  if (manifest.version !== 1 || manifest.arch !== 'amd64') throw new Error('The Windows runtime bundle is not compatible.');
  for (const file of ['kernel', 'initrd', 'guest.img.gz', 'qemu/qemu-system-x86_64.exe']) {
    if (!existsSync(join(bundled, file))) throw new Error('Missing bundled runtime file: ' + file);
  }
  const runtime = join(dataDir, 'standalone-windows-v1');
  await mkdir(runtime, { recursive: true });
  const disk = join(runtime, 'guest.img');
  await expandGuest(join(bundled, 'guest.img.gz'), disk);
  const memory = Math.min(4096, Math.floor(totalmem() / MiB / 2));
  if (memory < 2048) throw new Error('At least 4 GB of installed RAM is required; 8 GB or more is recommended.');
  const cores = Math.max(2, Math.min(4, cpus().length));
  const errors = [];
  for (const accel of acceleration) {
    try { return await boot({ bundled, disk, runtime, accel, memory, cores }); }
    catch (error) { errors.push(error.message); }
  }
  throw new Error('Could not start the bundled Windows VM.\n' + errors.join('\n\n'));
}
module.exports = { startWindowsStandalone, vmArgs };
