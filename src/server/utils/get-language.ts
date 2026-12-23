import type { Request } from 'express';

import { env } from '@server/env';

const acceptedLanguages = [
  env.DEFAULT_LANGUAGE,
  ...env.ACCEPTED_LANGUAGES.filter((lang) => lang !== env.DEFAULT_LANGUAGE),
];

function getLanguage(request: Request) {
  const { cookies, params } = request;
  const { lang } = params;
  const cookieLang: unknown = cookies['lang'];
  if (typeof lang === 'string' && acceptedLanguages.includes(lang)) return lang;
  if (
    typeof cookieLang === 'string' &&
    acceptedLanguages.includes(cookieLang)
  ) {
    return cookieLang;
  }
  return request.acceptsLanguages(acceptedLanguages) || env.DEFAULT_LANGUAGE;
}

export { acceptedLanguages, getLanguage };
