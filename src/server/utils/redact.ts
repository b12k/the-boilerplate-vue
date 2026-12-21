import { env, PRIVATE_SETTING_PATTERN } from '@server/env';

import { parseJson } from './parse-json';

const REDACTED = '[Redacted]';
const SENSITIVE_FIELD_PATTERN =
  /authorization|cookie|passwd|credentials?|apikey|privatekey|envoverrides|sessionid|^auth$|^pwd$/iu;

function checkIsSensitiveField(fieldName: string) {
  const name = fieldName.replaceAll(/[^a-z0-9]/giu, '');
  return (
    PRIVATE_SETTING_PATTERN.test(name) || SENSITIVE_FIELD_PATTERN.test(name)
  );
}

function decodeUrlComponent(component: string) {
  try {
    return decodeURIComponent(component);
  } catch {
    return component;
  }
}

function getUrlSecrets(urlString: string) {
  const url = new URL(urlString);
  return [
    decodeUrlComponent(url.password),
    ...[...url.searchParams]
      .filter(([parameterName]) => checkIsSensitiveField(parameterName))
      .map(([, parameterContent]) => parameterContent),
  ];
}

const secrets = [
  ...Object.entries(env).flatMap(([name, setting]) =>
    PRIVATE_SETTING_PATTERN.test(name) && typeof setting === 'string'
      ? [setting]
      : [],
  ),
  ...getUrlSecrets(env.CLIENT_API_URL),
];
const secretPatterns = [
  ...new Set(
    secrets
      .filter(Boolean)
      .flatMap((secret) => [secret, encodeURIComponent(secret)]),
  ),
]
  .toSorted((first, second) => second.length - first.length)
  .map((secret) => new RegExp(RegExp.escape(secret), 'giu'));

function redactText(text: string) {
  let redactedText = text;
  for (const secretPattern of secretPatterns) {
    redactedText = redactedText.replaceAll(secretPattern, REDACTED);
  }
  return redactedText
    .replaceAll(
      /(?<scheme>[a-z][a-z\d+.-]*:\/\/)[^/\s?#]*@/giu,
      `$<scheme>${REDACTED}@`,
    )
    .replaceAll(
      /(?<separator>[?&])(?<parameterName>[^=&#\s]+)=[^&#\s]*/gu,
      (queryParameter: string, separator: string, parameterName: string) =>
        checkIsSensitiveField(decodeUrlComponent(parameterName))
          ? `${separator}${parameterName}=${REDACTED}`
          : queryParameter,
    )
    .replaceAll(
      /\b(?<authScheme>Bearer|Basic)\s+[\w+/=.-]+/giu,
      `$<authScheme> ${REDACTED}`,
    );
}

function redactPayload(payload: unknown): unknown {
  if (typeof payload === 'string') return redactText(payload);
  if (Array.isArray(payload)) {
    return payload.map((entry: unknown) => redactPayload(entry));
  }
  if (typeof payload === 'object' && payload !== null) {
    return Object.fromEntries(
      Object.entries(payload).map(([fieldName, fieldContent]) => [
        redactText(fieldName),
        checkIsSensitiveField(fieldName)
          ? REDACTED
          : redactPayload(fieldContent),
      ]),
    );
  }
  return payload;
}

function formatDebugJson(payload: Record<string, unknown>) {
  return JSON.stringify(redactPayload(payload), undefined, '  ');
}

function getDebugEnv(settings: Record<string, unknown>) {
  const visible: Record<string, unknown> = {};
  let hiddenCount = 0;
  for (const [name, setting] of Object.entries(settings)) {
    if (PRIVATE_SETTING_PATTERN.test(name)) hiddenCount += 1;
    else visible[name] = redactPayload(setting);
  }
  return { hiddenCount, visible };
}

function redactLog(logLine: string) {
  try {
    return `${JSON.stringify(redactPayload(parseJson<unknown>(logLine)))}\n`;
  } catch {
    return `${JSON.stringify({ level: 50, msg: 'Log redaction failed; contents omitted' })}\n`;
  }
}

export {
  decodeUrlComponent,
  formatDebugJson,
  getDebugEnv,
  redactLog,
  redactText,
};
