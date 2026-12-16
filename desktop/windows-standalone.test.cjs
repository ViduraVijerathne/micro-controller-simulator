const assert = require('node:assert/strict');
const { test } = require('node:test');
const { vmArgs } = require('./windows-standalone.cjs');
test('Windows VM exposes only loopback and has restricted guest networking', () => {
  const args = vmArgs({ bundled: 'C:/Program Files/Wellassa', disk: 'C:/user, name/guest.img', port: 54321, consoleLog: 'C:/user name/console.log', memory: 4096, cores: 4, accel: 'tcg' });
  assert.ok(args.includes('user,id=offline,restrict=on,ipv6=off,hostfwd=tcp:127.0.0.1:54321-10.0.2.15:80'));
  assert.ok(args.includes('file=C:/user,, name/guest.img,if=virtio,format=raw,cache=writeback'));
  assert.ok(args.includes('tcg,thread=multi'));
  assert.ok(args.includes('max'));
});
test('optional WHPX acceleration', () => {
  const args = vmArgs({ bundled: 'bundle', disk: 'guest.img', port: 3081, consoleLog: 'console.log', memory: 2048, cores: 2, accel: 'whpx' });
  assert.ok(args.includes('whpx'));
  assert.ok(args.includes('host'));
});
