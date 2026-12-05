const ALLOWED_URL_PROTOCOLS = new Set(['https:', 'http:']);

/**
 * Prevents stored XSS via `javascript:`, `data:`, or `vbscript:` links in user-submitted URLs.
 */
export function sanitizeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Neutralizes CSV formula injection (OWASP) for Excel/Google Sheets exports by prefixing
 * leading formula triggers (`=`, `+`, `-`, `@`, tab, CR) with a single quote before RFC 4180 escaping.
 */
export function sanitizeCsvCell(value: string | number): string {
  let str = String(value);
  if (/^[\t\r]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
