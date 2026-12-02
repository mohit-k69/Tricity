export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NAME_LENGTH = 60;

/** Trimmed, lower-cased email so "  Asha@Mail.com " and "asha@mail.com" are one account. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Deliberately simple: one @, something before it, a dot in the domain, no spaces. */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

/** Null when fine, otherwise a message to show under the field. */
export function validatePassword(password: string): string | null {
  if (password.length === 0) return 'Enter a password.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/** Collapses spaces; null when the name is empty or too long. */
export function normalizeName(name: string): string | null {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  return cleaned.length === 0 || cleaned.length > MAX_NAME_LENGTH ? null : cleaned;
}

/** "Asha Verma" -> "AV", "asha" -> "A", "" -> "" */
export function initialsFor(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || '';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}
