import { env, PRIVATE_SETTING_PATTERN } from '@server/env';

import { parseJson } from './parse-json';

const REDACTED = '[Redacted]';
const HEADER_PAIR_LENGTH = 2;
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
      /(?<separator>^|[?&])(?<parameterName>[^?=&#\s]+)=[^&#\s]*/gu,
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

// Serialized requests keep headers as "Name: value" lines.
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

function redactPayload(
  payload: unknown,
  fieldName = '',
  isRequestBody = false,
): unknown {
  if (typeof payload === 'string') {
    // Axios stores the outgoing JSON body as a string in error.config.data.
    const text = payload.trimStart();
    if (
      text.startsWith('{') ||
      /^\[\s*(?:["[{\d-]|true|false|null)/u.test(text)
    ) {
      try {
        return JSON.stringify(redactPayload(parseJson<unknown>(payload)));
      } catch {
        return REDACTED;
      }
    }
    return isRequestBody ? REDACTED : redactHeaderBlock(payload);
  }
  if (Array.isArray(payload)) {
    // Node keeps a second, alternating name/value copy of each HTTP header.
    if (fieldName !== 'rawHeaders' && fieldName !== 'rawTrailers') {
      return payload.map((entry: unknown) => redactPayload(entry, fieldName));
    }
    return payload.map((value: unknown, index: number) =>
      index % HEADER_PAIR_LENGTH === 1 &&
      checkIsSensitiveField(String(payload[index - 1]))
        ? REDACTED
        : redactPayload(value),
    );
  }
  if (typeof payload === 'object' && payload !== null) {
    return Object.fromEntries(
      Object.entries(payload).map(([name, content]) => {
        const isBody =
          name === 'body' || (fieldName === 'config' && name === 'data');
        return [
          redactText(name),
          checkIsSensitiveField(name)
            ? REDACTED
            : redactPayload(content, name, isBody),
        ];
      }),
    );
  }
  return payload;
}

function redactLog(logLine: string) {
  try {
    return `${JSON.stringify(redactPayload(parseJson<unknown>(logLine)))}\n`;
  } catch {
    return `${JSON.stringify({ level: 50, msg: 'Log redaction failed; contents omitted' })}\n`;
  }
}

export { decodeUrlComponent, redactLog };
