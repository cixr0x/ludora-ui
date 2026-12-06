const operations = new Set(["front-page", "events", "items", "contact"]);
const requestIdPattern = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const staticEndpoints = new Set([
  "/api/contact",
  "/api/events/banner",
  "/api/front-page",
  "/api/items",
  "/api/items/discovery",
  "/api/items/discovery/guide",
  "/api/items/discovery/popular",
  "/api/items/filter-options",
  "/api/items/ludoscopio",
  "/api/items/search-results",
  "/api/items/semantic-search",
  "/api/items/summary",
]);
const parameterizedEndpoints = [
  [/^\/api\/events\/[^/]+\/stats\/[^/]+$/, "/api/events/:id/stats/:action"],
  [/^\/api\/items\/[^/]+\/expansions$/, "/api/items/:id/expansions"],
  [/^\/api\/items\/[^/]+\/related$/, "/api/items/:id/related"],
  [/^\/api\/items\/[^/]+$/, "/api/items/:id"],
];

function getEndpoint(path) {
  const pathname = path.split(/[?#]/, 1)[0];
  if (staticEndpoints.has(pathname)) return pathname;
  return parameterizedEndpoints.find(([pattern]) => pattern.test(pathname))?.[1];
}

export function createApiFetch(baseUrl, fetchImpl = (...args) => globalThis.fetch(...args)) {
  const responseStartTimes = new WeakMap();

  function report(path, init, startedAt, failure) {
    const [, area] = /^\/api\/([^/?]+)/.exec(path) ?? [];
    const operation = operations.has(area) ? area : "other";
    const method = (init?.method ?? "GET").toUpperCase();
    const endpoint = getEndpoint(path);
    const durationMs = Math.round(performance.now() - startedAt);
    const body = JSON.stringify({ operation, method, ...failure, endpoint, durationMs });
    void Promise.resolve().then(() => fetchImpl(`${baseUrl}/api/client-errors`, {
      body,
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      method: "POST",
    })).catch(() => undefined);
  }

  function reportError(path, init, startedAt, error, response) {
    const name = init?.signal?.reason?.name ?? error?.name;
    if (name === "TimeoutError") report(path, init, startedAt, { kind: "timeout", requestId: getRequestId(response) });
    else if (name !== "AbortError" && !init?.signal?.aborted) {
      const kind = name === "SyntaxError" ? "invalid_response" : "network";
      report(path, init, startedAt, { kind, requestId: getRequestId(response) });
    }
  }

  async function apiFetch(path, init) {
    const startedAt = performance.now();
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, init);
    } catch (error) {
      reportError(path, init, startedAt, error);
      throw error;
    }

    responseStartTimes.set(response, startedAt);
    if (response.status >= 400 && response.status <= 599) {
      report(path, init, startedAt, { kind: "http", status: response.status, requestId: getRequestId(response) });
    }
    return response;
  }

  apiFetch.read = async function read(path, response, readBody, init) {
    const startedAt = responseStartTimes.get(response) ?? performance.now();
    try {
      return await readBody();
    } catch (error) {
      if (response.ok) reportError(path, init, startedAt, error, response);
      throw error;
    }
  };
  return apiFetch;
}

function getRequestId(response) {
  const requestId = response?.headers?.get("X-Request-Id");
  return requestIdPattern.test(requestId ?? "") ? requestId : undefined;
}
