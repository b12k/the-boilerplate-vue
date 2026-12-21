import type { Request } from 'express';

import { checkIsSensitiveField, REDACTED, redactText } from './redact';

const HEADER_PAIR_LENGTH = 2;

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

// Outgoing HTTP requests attached to errors can contain serialized headers.
function redactHeaderBlock(block: string) {
  return block
    .split('\r\n')
    .map((line) => {
      const separator = line.indexOf(':');
      const name = line.slice(0, separator);
      return separator > 0 && checkIsSensitiveField(name)
        ? `${name}: ${REDACTED}`
        : redactText(line);
    })
    .join('\r\n');
}

// A request is a graph: req.res.req points back to req, and sockets share state.
function formatDebugJson(root: object, computed?: Record<string, unknown>) {
  const paths = new WeakMap<object, string>();

  function visit(entry: unknown, path: string, field = ''): unknown {
    if (typeof entry === 'string') {
      return field === '_header' || field === '_trailer'
        ? redactHeaderBlock(entry)
        : redactText(entry);
    }
    if (typeof entry === 'bigint') return `${entry}n`;
    if (typeof entry === 'function') return `[Function: ${entry.name}]`;
    if (entry === undefined) return '[undefined]';
    if (typeof entry !== 'object' || entry === null) return entry;
    if (entry instanceof Date) return entry.toJSON();
    const reference = paths.get(entry);
    if (reference) return `[Reference: ${reference}]`;
    paths.set(entry, path);
    if (Array.isArray(entry)) {
      // Node keeps a second, alternating name/value copy of each HTTP header.
      const isRaw = field === 'rawHeaders' || field === 'rawTrailers';
      return entry.map((item: unknown, index) =>
        isRaw &&
        index % HEADER_PAIR_LENGTH === 1 &&
        checkIsSensitiveField(String(entry[index - 1]))
          ? REDACTED
          : visit(item, `${path}[${index}]`),
      );
    }
    const fields = getDebugFields(entry, entry === root ? computed : undefined);
    return Object.fromEntries(
      [...fields].map(([key, value]) => {
        const name = redactText(key);
        return [
          name,
          checkIsSensitiveField(key)
            ? REDACTED
            : visit(value, `${path}.${name}`, key),
        ];
      }),
    );
  }

  return JSON.stringify(visit(root, '$'), undefined, '  ');
}

function formatDebugRequest(request: Request) {
  // Include the computed Express and HTTP properties alongside all own fields.
  return formatDebugJson(request, {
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

export { formatDebugJson, formatDebugRequest };
