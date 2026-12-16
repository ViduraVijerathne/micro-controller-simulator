const assert = require('node:assert/strict');
const { startWindowsStandalone } = require('./windows-standalone.cjs');
const { setTimeout: sleep } = require('node:timers/promises');
(async () => {
  const [resources, dataDir] = process.argv.slice(2);
  const instance = await startWindowsStandalone({ resources, dataDir });
  try {
    console.log('Windows guest started using ' + instance.accel);
    const editor = await fetch(instance.origin + '/editor/');
    assert.equal(editor.status, 200);
    assert.match(await editor.text(), /<html/i);
    const job = await fetch(instance.origin + '/api/compile/start', {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({board_fqbn:'arduino:avr:uno', code:'void setup(){pinMode(LED_BUILTIN,OUTPUT);} void loop(){digitalWrite(LED_BUILTIN,HIGH); delay(200); digitalWrite(LED_BUILTIN,LOW); delay(200);}'})
    });
    assert.ok(job.ok);
    const {job_id} = await job.json();
    assert.ok(job_id);
    const deadline = Date.now() + 600000;
    while (Date.now() < deadline) {
      const status = await fetch(instance.origin + '/api/compile/status/' + job_id).then((r) => r.json());
      if (status.state === 'error') throw new Error(JSON.stringify(status));
      if (status.state === 'done') {
        assert.ok(status.result?.success && status.result.hex_content, JSON.stringify(status));
        console.log('Windows guest offline AVR compile passed');
        return;
      }
      await sleep(2000);
    }
    throw new Error('Windows guest compile timed out');
  } finally { await instance.stop(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
