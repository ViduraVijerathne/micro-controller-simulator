const assert = require('node:assert/strict');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { gzipSync } = require('node:zlib');
const { test } = require('node:test');
const { expandGuest, makeProxy } = require('./standalone.cjs');

test('first launch expands the guest and later launches preserve the existing disk', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wellassa-test-'));
  try {
    const source = join(dir, 'guest.gz');
    const disk = join(dir, 'guest.img');
    const image = Buffer.concat([Buffer.from('boot'), Buffer.alloc(2 * 1024 * 1024), Buffer.from('end')]);
    await writeFile(source, gzipSync(image));
    await expandGuest(source, disk);
    assert.deepEqual(await readFile(disk), image);
    await writeFile(disk, 'existing projects');
    await expandGuest(source, disk);
    assert.equal(await readFile(disk, 'utf8'), 'existing projects');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('proxy connects only the requested local guest socket', async (context) => {
  const dir = await mkdtemp('/tmp/wellassa-test-');
  const socket = join(dir, 'service.sock');
  const vm = createServer((_req, res) => res.end('guest ready'));
  const proxy = makeProxy(socket);
  try {
    vm.listen(socket);
    try {
      await once(vm, 'listening');
    } catch (error) {
      if (process.platform !== 'darwin' && error.code === 'EPERM') {
        context.skip('This Linux workspace does not permit listening on Unix sockets.');
        return;
      }
      throw error;
    }
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const response = await fetch('http://127.0.0.1:' + proxy.address().port + '/health', {
      headers: { connection: 'close' },
    });
    assert.equal(await response.text(), 'guest ready');
  } finally {
    await new Promise((resolve) => proxy.close(resolve));
    await new Promise((resolve) => vm.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
