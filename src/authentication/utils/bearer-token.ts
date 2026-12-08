const BEARER_PREFIX = /^Bearer\s+/i;

// Extracts the raw token from an Authorization header ("Bearer <token>").
// Returns undefined when the header is missing, empty or not a Bearer token.
export function extractBearerToken(
  header: string | string[] | undefined,
): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value || !BEARER_PREFIX.test(value)) {
    return undefined;
  }
  const token = value.replace(BEARER_PREFIX, '').trim();
  return token || undefined;
}
