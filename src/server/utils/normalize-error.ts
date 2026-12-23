function getErrorField(error: object, key: string): unknown {
  try {
    return Reflect.get(error, key);
  } catch {
    return undefined;
  }
}

function normalizeError(cause: unknown): Error {
  if (Error.isError(cause)) return cause;
  if (
    cause === null ||
    (typeof cause !== 'object' && typeof cause !== 'function')
  ) {
    return new Error(String(cause), { cause });
  }
  const message = getErrorField(cause, 'message');
  return Object.assign(
    new Error(typeof message === 'string' ? message : 'Unknown error', {
      cause,
    }),
    {
      status: getErrorField(cause, 'status'),
      statusCode: getErrorField(cause, 'statusCode'),
    },
  );
}

export { getErrorField, normalizeError };
