import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApiFetch } from './apiFetch.js';

test('reports an HTTP failure without sending a query or changing the response', async () => {
  const requestId = 'd6fabc55-5425-4caa-8ef7-df765d46c99f';
  const response = new Response('', { status: 502, headers: { 'X-Request-Id': requestId } });
  const sent = [];
  const fetchApi = createApiFetch('https://example.test', (url, init) => {
    sent.push({ url, init });
    return Promise.resolve(response);
  });

  assert.equal(await fetchApi('/api/items/semantic-search?q=secret'), response);
  assert.equal(sent[1].url, 'https://example.test/api/client-errors');
  assert.deepEqual(JSON.parse(sent[1].init.body), {
    operation: 'items', method: 'GET', kind: 'http', status: 502, requestId,
  });
});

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
  assert.deepEqual(sent, [{ operation: 'contact', method: 'POST', kind: 'timeout' }]);
});

test('reports a successful response whose body transfer fails', async () => {
  const response = new Response(new ReadableStream({
    start(controller) { controller.error(new TypeError('private transport detail')); },
  }));
  const sent = [];
  const fetchApi = createApiFetch('', (url, init) => {
    if (url === '/api/client-errors') sent.push(JSON.parse(init.body));
    return Promise.resolve(response);
  });

  const rawResponse = await fetchApi('/api/items?private=secret');
  await assert.rejects(fetchApi.read('/api/items?private=secret', rawResponse, () => rawResponse.json()), TypeError);
  assert.deepEqual(sent, [{ operation: 'items', method: 'GET', kind: 'network' }]);
});
