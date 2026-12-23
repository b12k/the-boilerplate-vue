import type { Request } from 'express';

export function createRequestPropertyExtractor(
  { cookies, headers }: Request,
  query: Request['query'],
) {
  return (property: string) => {
    const cookie: unknown = cookies[property];
    const candidates: Array<unknown> = [
      cookie,
      headers[property.toLowerCase()],
      query[property],
    ];
    return (
      candidates.find(
        (candidate): candidate is string =>
          typeof candidate === 'string' && candidate.length > 0,
      ) ?? ''
    );
  };
}
