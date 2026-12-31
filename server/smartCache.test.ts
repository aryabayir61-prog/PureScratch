import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml, isValidAuthCode, SmartCache } from './smartCache';

test('SmartCache serves fresh and stale values correctly', () => {
  const cache = new SmartCache({ maxEntries: 10 });
  cache.set('k1', { title: 'Paper Minecraft' }, 500, 5000);
  assert.deepEqual(cache.getFresh('k1'), { title: 'Paper Minecraft' });
  assert.deepEqual(cache.getStale('k1'), { title: 'Paper Minecraft' });

  cache.set('k2', { old: true }, -10, 5000);
  assert.equal(cache.getFresh('k2'), undefined);
  assert.deepEqual(cache.getStale('k2'), { old: true });
});

test('SmartCache coalesces concurrent identical requests into one execution', async () => {
  const cache = new SmartCache();
  let calls = 0;
  const run = () =>
    cache.coalesce('same-key', async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return 'ok';
    });

  const results = await Promise.all([run(), run(), run(), run()]);
  assert.deepEqual(results, ['ok', 'ok', 'ok', 'ok']);
  assert.equal(calls, 1);
});

test('SmartCache circuit breaker trips and expires cleanly', () => {
  const cache = new SmartCache();
  assert.equal(cache.isCoolingDown('api.scratch.mit.edu'), false);
  cache.tripCooldown('api.scratch.mit.edu', 2000);
  assert.equal(cache.isCoolingDown('api.scratch.mit.edu'), true);
  assert.ok(cache.cooldownRemainingSec('api.scratch.mit.edu') >= 1);
  cache.clearCooldown('api.scratch.mit.edu');
  assert.equal(cache.isCoolingDown('api.scratch.mit.edu'), false);
});

test('escapeHtml and isValidAuthCode sanitize callback data safely', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
  );
  assert.equal(isValidAuthCode('abcDEF_12345-xyz'), true);
  assert.equal(isValidAuthCode('bad code;drop'), false);
  assert.equal(isValidAuthCode('short'), false);
});
