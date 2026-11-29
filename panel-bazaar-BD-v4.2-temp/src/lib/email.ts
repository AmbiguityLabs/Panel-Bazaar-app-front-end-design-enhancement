/**
 * Google-style email normalization helper.
 * If the user enters only the local username (no '@'), automatically appends '@gmail.com'.
 * If the user enters an explicit domain (contains '@'), preserves it (trimmed & lowercased).
 */
export function normalizeGmailInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  return `${trimmed.toLowerCase()}@gmail.com`;
}

export function isValidNormalizedEmail(email: string): boolean {
  if (!email || /\s/.test(email)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
