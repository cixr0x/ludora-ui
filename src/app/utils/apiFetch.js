const operations = new Set(["front-page", "events", "items", "contact"]);
const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function createApiFetch(baseUrl, fetchImpl = (...args) => globalThis.fetch(...args)) {
  function report(path, init, failure) {
    const [, area] = /^\/api\/([^/?]+)/.exec(path) ?? [];
    const operation = operations.has(area) ? area : "other";
    const method = (init?.method ?? "GET").toUpperCase();
    const body = JSON.stringify({ operation, method, ...failure });
    void Promise.resolve().then(() => fetchImpl(`${baseUrl}/api/client-errors`, {
      body,
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      method: "POST",
    })).catch(() => undefined);
  }

  function reportError(path, init, error, response) {
    const name = init?.signal?.reason?.name ?? error?.name;
    if (name === "TimeoutError") report(path, init, { kind: "timeout", requestId: getRequestId(response) });
    else if (name !== "AbortError" && !init?.signal?.aborted) {
      const kind = name === "SyntaxError" ? "invalid_response" : "network";
      report(path, init, { kind, requestId: getRequestId(response) });
    }
  }

  async function apiFetch(path, init) {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, init);
    } catch (error) {
      reportError(path, init, error);
      throw error;
    }

    if (response.status >= 400 && response.status <= 599) {
      report(path, init, { kind: "http", status: response.status, requestId: getRequestId(response) });
    }
    return response;
  }

  apiFetch.read = async function read(path, response, readBody, init) {
    try {
      return await readBody();
    } catch (error) {
      if (response.ok) reportError(path, init, error, response);
      throw error;
    }
  };
  return apiFetch;
}

function getRequestId(response) {
  const requestId = response?.headers?.get("X-Request-Id");
  return requestIdPattern.test(requestId ?? "") ? requestId : undefined;
}
