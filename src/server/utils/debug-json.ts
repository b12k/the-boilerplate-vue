import type { Request } from 'express';

function getDebugFields(entry: object, computed?: Record<string, unknown>) {
  const fields = new Map<string, unknown>(Object.entries(computed ?? {}));
  if (entry instanceof Error) {
    fields.set('name', entry.name);
    fields.set('message', entry.message);
    fields.set('stack', entry.stack);
    if ('cause' in entry) fields.set('cause', entry.cause);
  }
  for (const key of Object.keys(entry)) {
    const descriptor = Object.getOwnPropertyDescriptor(entry, key);
    fields.set(key, descriptor?.get ? '[Getter]' : descriptor?.value);
  }
  return fields;
}

// A request is a graph: req.res.req points back to req, and sockets share state.
function getDebugValue(root: object, computed?: Record<string, unknown>) {
  const paths = new WeakMap<object, string>();

  function visit(entry: unknown, path: string): unknown {
    if (typeof entry === 'bigint') return `${entry}n`;
    if (typeof entry === 'function') return `[Function: ${entry.name}]`;
    if (typeof entry !== 'object' || entry === null) return entry;
    const reference = paths.get(entry);
    if (reference) return `[Reference: ${reference}]`;
    paths.set(entry, path);
    if (Array.isArray(entry)) {
      return entry.map((item: unknown, index: number) =>
        visit(item, `${path}[${index}]`),
      );
    }
    const fields = getDebugFields(entry, entry === root ? computed : undefined);
    return Object.fromEntries(
      [...fields].map(([key, value]) => [key, visit(value, `${path}.${key}`)]),
    );
  }

  return visit(root, '$');
}

function getDebugRequestValue(request: Request) {
  // Include the computed Express and HTTP properties alongside all own fields.
  return getDebugValue(request, {
    fresh: request.fresh,
    headers: request.headers,
    headersDistinct: request.headersDistinct,
    host: request.host,
    hostname: request.hostname,
    httpVersion: request.httpVersion,
    ip: request.ip,
    ips: request.ips,
    method: request.method,
    originalUrl: request.originalUrl,
    params: request.params,
    path: request.path,
    protocol: request.protocol,
    query: request.query,
    secure: request.secure,
    stale: request.stale,
    subdomains: request.subdomains,
    trailers: request.trailers,
    trailersDistinct: request.trailersDistinct,
    xhr: request.xhr,
  });
}

export { getDebugRequestValue, getDebugValue };
