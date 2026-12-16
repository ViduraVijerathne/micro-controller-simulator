const assert = require('node:assert/strict');
const { test } = require('node:test');
const { allowsRequest } = require('./runtime.cjs');

test('the desktop window can reach its own compiler and simulation WebSocket', () => {
  const origin = 'http://127.0.0.1:3081';
  assert.equal(allowsRequest(origin + '/api/compile/', origin), true);
  assert.equal(allowsRequest('ws://127.0.0.1:3081/api/simulation/ws/client', origin), true);
  assert.equal(allowsRequest('blob:' + origin + '/id', origin), true);
  assert.equal(allowsRequest('https://velxio.dev/', origin), false);
  assert.equal(allowsRequest('http://127.0.0.1:8001/', origin), false);
  assert.equal(allowsRequest('http://127.0.0.1:3081.evil.test/', origin), false);
  assert.equal(allowsRequest('file:///tmp/index.html', origin), false);
});
