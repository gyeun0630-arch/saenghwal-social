import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dispatch, jobAt} from '../trigger/worker.js';

const at = (iso: string) => Date.parse(iso);

test('each KST slot maps to its workflow and slot input', () => {
  assert.deepEqual(jobAt(at('2026-11-23T23:00:00Z')), ['post.yml', 'morning']);
  assert.deepEqual(jobAt(at('2026-11-23T03:30:00Z')), ['reels.yml', 'midday']);
  assert.deepEqual(jobAt(at('2026-11-23T11:00:00Z')), ['reels.yml', 'evening']);
  assert.deepEqual(jobAt(at('2026-11-23T12:30:00Z')), ['post.yml', 'night']);
  assert.equal(jobAt(at('2026-11-23T12:00:00Z')), undefined);
});

test('without a token nothing is called', async () => {
  let called = false;
  const msg = await dispatch(at('2026-11-23T03:00:00Z'), {}, (async () => { called = true; return new Response(null, {status: 204}); }) as typeof fetch);
  assert.equal(called, false);
  assert.match(msg, /not set/);
});

test('dispatches slot input, retries once, then throws', async () => {
  const calls: {url: string; body: string}[] = [];
  const ok = await dispatch(at('2026-11-23T10:00:00Z'), {GH_DISPATCH_TOKEN: 't'}, (async (url: string, init: RequestInit) => {
    calls.push({url, body: String(init.body)});
    return new Response(null, {status: calls.length === 1 ? 500 : 204});
  }) as typeof fetch);
  assert.equal(ok, 'dispatched post.yml evening');
  assert.match(calls[0].url, /workflows\/post\.yml\/dispatches$/);
  assert.deepEqual(JSON.parse(calls[1].body), {ref: 'main', inputs: {slot: 'evening'}});
  await assert.rejects(dispatch(at('2026-11-23T10:00:00Z'), {GH_DISPATCH_TOKEN: 't'}, (async () => new Response('no', {status: 403})) as typeof fetch), /403/);
});
