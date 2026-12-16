const { cpus, totalmem } = require('node:os');
const { existsSync, createReadStream } = require('node:fs');
const { mkdtemp, mkdir, open, rename, rm, symlink } = require('node:fs/promises');
const { join } = require('node:path');
const { createServer, createConnection } = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createGunzip } = require('node:zlib');
const { setTimeout: sleep } = require('node:timers/promises');

const HOST = '127.0.0.1';
const PORT = 3081;
const ORIGIN = 'http://' + HOST + ':' + PORT;
const MiB = 1024 * 1024;

async function expandGuest(source, destination) {
  if (existsSync(destination)) return;
  const partial = destination + '.partial';
  const output = await open(partial, 'w', 0o600);
  try {
    const empty = Buffer.alloc(MiB);
    let offset = 0;
    const gzip = createGunzip({ chunkSize: MiB });
    const input = createReadStream(source).on('error', (error) => gzip.destroy(error));
    try {
      for await (const block of input.pipe(gzip)) {
        if (block.length > empty.length || !block.equals(empty.subarray(0, block.length))) {
          let written = 0;
          while (written < block.length) {
            const result = await output.write(block, written, block.length - written, offset + written);
            if (!result.bytesWritten) throw new Error('Could not write the standalone runtime disk.');
            written += result.bytesWritten;
          }
        }
        offset += block.length;
      }
    } finally {
      input.destroy();
      gzip.destroy();
    }
    await output.truncate(offset);
    await output.sync();
  } catch (error) {
    await output.close();
    await rm(partial, { force: true });
    throw error;
  }
  await output.close();
  await rename(partial, destination);
}

function makeProxy(socketPath) {
  return createServer((client) => {
    const guest = createConnection(socketPath);
    const close = () => { client.destroy(); guest.destroy(); };
    client.on('error', close);
    guest.on('error', close);
    client.on('close', close);
    guest.on('close', close);
    client.pipe(guest).pipe(client);
  });
}

async function startStandalone({ resources, dataDir }) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') {
    throw new Error('This standalone edition requires an Apple Silicon Mac.');
  }
  const bundled = join(resources, 'standalone');
  const runtime = join(dataDir, 'standalone-v1');
  await mkdir(runtime, { recursive: true, mode: 0o700 });
  const guestDisk = join(runtime, 'guest.img');
  await expandGuest(join(bundled, 'guest.img.gz'), guestDisk);

  // A short private path fits the Unix socket and avoids commas in vfkit options.
  const temporary = await mkdtemp('/tmp/wellassa-');
  const local = (name) => join(temporary, name);
  const proxy = makeProxy(local('service.sock'));
  const connections = new Set();
  proxy.on('connection', (client) => {
    connections.add(client);
    client.on('close', () => connections.delete(client));
  });
  let vm;
  let exited;
  let log = '';
  let stopped;
  function stop() {
    if (stopped) return stopped;
    stopped = (async () => {
      for (const client of connections) client.destroy();
      if (proxy.listening) await new Promise((resolve) => proxy.close(resolve));
      if (vm && vm.exitCode === null && vm.signalCode === null) {
        vm.kill('SIGTERM');
        await Promise.race([once(vm, 'close').catch(() => {}), sleep(12000, undefined, { ref: false })]);
        if (vm.exitCode === null && vm.signalCode === null) {
          vm.kill('SIGKILL');
          await once(vm, 'close').catch(() => {});
        }
      }
      await rm(temporary, { recursive: true, force: true });
    })();
    return stopped;
  }

  try {
    await Promise.all([
      symlink(join(bundled, 'kernel'), local('kernel')),
      symlink(join(bundled, 'initrd'), local('initrd')),
      symlink(guestDisk, local('disk')),
    ]);
    proxy.listen(PORT, HOST);
    await once(proxy, 'listening');
    const memory = Math.min(4096, Math.floor(totalmem() / MiB / 2));
    vm = spawn(join(bundled, 'vfkit'), [
      '--cpus', String(Math.max(2, Math.min(4, cpus().length))),
      '--memory', String(memory),
      '--bootloader', 'linux,kernel=' + local('kernel') + ',initrd=' + local('initrd') +
        ',cmdline=console=hvc0 root=/dev/vda rw rootwait init=/opt/wellassa/guest-init',
      '--device', 'virtio-blk,path=' + local('disk'),
      '--device', 'virtio-serial,logFilePath=' + local('console.log'),
      '--device', 'virtio-rng',
      '--device', 'virtio-vsock,port=3081,socketURL=' + local('service.sock') + ',connect',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    vm.on('error', (error) => { exited = error.message; });
    vm.on('exit', (code, signal) => { exited ||= 'Guest exited (' + (signal ?? code) + ').'; });
    vm.stderr.on('data', (chunk) => { log = (log + chunk.toString()).slice(-5000); });

    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (exited) throw new Error(exited + '\n' + log);
      try {
        const response = await fetch(ORIGIN + '/health', { signal: AbortSignal.timeout(1200) });
        if (response.ok && (await response.json()).status === 'healthy') return { origin: ORIGIN, stop };
      } catch {
        // Wait for the VM, the guest proxy and FastAPI to come up.
      }
      await sleep(500);
    }
    throw new Error('The standalone guest did not become ready.\n' + log);
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = { expandGuest, makeProxy, startStandalone };
