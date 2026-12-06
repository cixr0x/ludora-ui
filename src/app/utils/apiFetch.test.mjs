import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApiFetch } from './apiFetch.js';

for (const [endpoint, query] of [
  ['/api/items/semantic-search', 'q=secret'],
  ['/api/items/discovery', 'mode=mix&ids=21,42'],
  ['/api/items/discovery/guide', 'players=4&minutes=45'],
  ['/api/items/discovery/popular', 'limit=10'],
]) {
  test(`reports failures for ${endpoint} without sending the query or changing the response`, async () => {
    const requestId = 'a123456789abcdef0123456789abcdef';
    const response = new Response('', { status: 502, headers: { 'X-Request-Id': requestId } });
    const sent = [];
    const fetchApi = createApiFetch('https://example.test', (url, init) => {
      sent.push({ url, init });
      return Promise.resolve(response);
    });

    assert.equal(await fetchApi(`${endpoint}?${query}`), response);
    assert.equal(sent[1].url, 'https://example.test/api/client-errors');
    const { durationMs, ...failure } = JSON.parse(sent[1].init.body);
    assert.ok(Number.isInteger(durationMs) && durationMs >= 0);
    assert.deepEqual(failure, {
      operation: 'items', endpoint, method: 'GET', kind: 'http', status: 502, requestId,
    });
  });
}

test('reports timeouts and preserves the error while skipping intentional cancellation', async () => {
  const sent = [];
  const timeout = new DOMException('private timeout detail', 'TimeoutError');
  const fetchApi = createApiFetch('', (url, init) => {
    if (url === '/api/client-errors') {
      sent.push(JSON.parse(init.body));
      return Promise.reject(new Error('reporting endpoint is unavailable'));
    }
    return Promise.reject(url.endsWith('/events/banner') ? new DOMException('cancelled', 'AbortError') : timeout);
  });

  await assert.rejects(fetchApi('/api/events/banner'), { name: 'AbortError' });
  await assert.rejects(fetchApi('/api/contact', { method: 'POST' }), (error) => error === timeout);
  assert.equal(sent.length, 1);
  const { durationMs, ...failure } = sent[0];
  assert.ok(Number.isInteger(durationMs) && durationMs >= 0);
  assert.deepEqual(failure, { operation: 'contact', endpoint: '/api/contact', method: 'POST', kind: 'timeout' });
});

test('reports a body failure from the original request start using a stable endpoint', async (t) => {
  let now = 10;
  t.mock.method(performance, 'now', () => now);
  const response = new Response(new ReadableStream({
    start(controller) { controller.error(new TypeError('private transport detail')); },
  }));
  const sent = [];
  const fetchApi = createApiFetch('', (url, init) => {
    if (url === '/api/client-errors') sent.push(JSON.parse(init.body));
    return Promise.resolve(response);
  });

  const path = '/api/items/456/expansions?private=secret';
  const rawResponse = await fetchApi(path);
  now = 37;
  await assert.rejects(fetchApi.read(path, rawResponse, () => rawResponse.json()), TypeError);
  assert.deepEqual(sent, [{ operation: 'items', endpoint: '/api/items/:id/expansions', method: 'GET', kind: 'network', durationMs: 27 }]);
});
