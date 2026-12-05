import {isValidEmail, normalizeEmail} from './authValidation.ts';

/**
 * The email of the last account that signed in on this device, so Rizz's
 * in-chat sign-in can show it and ask only for the password. Non-secret
 * account information only: never a password, token or anything else.
 */
export const ACCOUNT_EMAIL_KEY = 'tricity-account-email-v1';

/** The part of Web Storage this needs (also what tests fake). */
export type EmailStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** localStorage when the browser allows it (private modes can refuse). */
export function browserStorage(): EmailStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The remembered email, or null when there is none (never a guess). */
export function recallAccountEmail(storage: EmailStorage | null): string | null {
  try {
    const value = storage?.getItem(ACCOUNT_EMAIL_KEY) ?? null;
    return value && isValidEmail(value) ? normalizeEmail(value) : null;
  } catch {
    return null;
  }
}

/** Remembers a signed-in account's email; anything that isn't an email is ignored. */
export function rememberAccountEmail(storage: EmailStorage | null, email: string): void {
  if (!isValidEmail(email)) return;
  try {
    storage?.setItem(ACCOUNT_EMAIL_KEY, normalizeEmail(email));
  } catch {
    // Storage full or blocked: the customer types their email instead.
  }
}

/** Forgets it (after the account is deleted). */
export function forgetAccountEmail(storage: EmailStorage | null): void {
  try {
    storage?.removeItem(ACCOUNT_EMAIL_KEY);
  } catch {
    // Nothing to do.
  }
}
