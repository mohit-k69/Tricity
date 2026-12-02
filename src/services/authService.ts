import {AuthError, type AuthResult, type AuthUser} from '../types/auth.ts';
import {
  isValidEmail,
  normalizeEmail,
  normalizeName,
  validatePassword,
} from '../utils/authValidation.ts';

/**
 * Everything the UI needs from authentication. The app only talks to this
 * interface, so connecting the real backend later means writing one new
 * implementation (e.g. Supabase Auth) and swapping `authService` below.
 */
export interface AuthService {
  getCurrentUser(): Promise<AuthUser | null>;
  /**
   * One step for both sign-up and sign-in: signs in when the email has an
   * account (password must match), creates the account when it doesn't.
   */
  continueWithEmail(email: string, password: string): Promise<AuthResult>;
  continueWithGoogle(): Promise<AuthResult>;
  updateName(name: string): Promise<AuthUser>;
  signOut(): Promise<void>;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface StoredAccount extends AuthUser {
  /** Absent for Google accounts. */
  passwordHash?: string;
  salt?: string;
}

const ACCOUNTS_KEY = 'tricity-auth-accounts-v1';
const SESSION_KEY = 'tricity-auth-session-v1';

/** Placeholder identity for the local Google stand-in. */
const LOCAL_GOOGLE_ACCOUNT = {
  name: 'Google User',
  email: 'google.user@example.com',
} as const;

function randomId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const toUser = ({id, name, email, provider}: StoredAccount): AuthUser => ({
  id,
  name,
  email,
  provider,
});

/**
 * DEVELOPMENT STAND-IN, not real security: accounts live in this browser's
 * localStorage. It behaves like the real flow (create-or-sign-in, wrong
 * password, Google accounts) so the UI can be built and tested now.
 */
export function createLocalAuthService({
  storage,
  delayMs = 500,
}: {
  storage: StorageLike | null;
  delayMs?: number;
}): AuthService {
  const memory = new Map<string, string>();
  const store: StorageLike = storage ?? {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => void memory.set(key, value),
    removeItem: (key) => void memory.delete(key),
  };

  const wait = () =>
    delayMs > 0 ? new Promise((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();

  const readAccounts = (): Record<string, StoredAccount> => {
    try {
      const parsed: unknown = JSON.parse(store.getItem(ACCOUNTS_KEY) ?? '{}');
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredAccount>) : {};
    } catch {
      return {};
    }
  };

  const writeAccounts = (accounts: Record<string, StoredAccount>) => {
    try {
      store.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch {
      throw new AuthError('unavailable', "Couldn't save your account on this device.");
    }
  };

  const startSession = (account: StoredAccount) => {
    try {
      store.setItem(SESSION_KEY, account.email);
    } catch {
      // Session just won't survive a reload.
    }
  };

  return {
    async getCurrentUser() {
      const email = store.getItem(SESSION_KEY);
      const account = email ? readAccounts()[email] : undefined;
      return account ? toUser(account) : null;
    },

    async continueWithEmail(rawEmail, password) {
      await wait();
      if (!isValidEmail(rawEmail)) {
        throw new AuthError('invalid-email', 'Enter a valid email address.');
      }
      const passwordProblem = validatePassword(password);
      if (passwordProblem) {
        throw new AuthError('weak-password', passwordProblem);
      }

      const email = normalizeEmail(rawEmail);
      const accounts = readAccounts();
      const existing = accounts[email];

      if (existing) {
        if (!existing.passwordHash || !existing.salt) {
          throw new AuthError(
            'use-google',
            'This email signs in with Google. Use "Continue with Google" instead.',
          );
        }
        if ((await hashPassword(password, existing.salt)) !== existing.passwordHash) {
          throw new AuthError('wrong-password', "That password doesn't match this email.");
        }
        startSession(existing);
        return {user: toUser(existing), isNewAccount: false};
      }

      const salt = randomId();
      const account: StoredAccount = {
        id: randomId(),
        name: '',
        email,
        provider: 'email',
        salt,
        passwordHash: await hashPassword(password, salt),
      };
      writeAccounts({...accounts, [email]: account});
      startSession(account);
      return {user: toUser(account), isNewAccount: true};
    },

    async continueWithGoogle() {
      await wait();
      const accounts = readAccounts();
      const email = LOCAL_GOOGLE_ACCOUNT.email;
      const existing = accounts[email];
      if (existing) {
        startSession(existing);
        return {user: toUser(existing), isNewAccount: false};
      }
      const account: StoredAccount = {
        id: randomId(),
        name: LOCAL_GOOGLE_ACCOUNT.name,
        email,
        provider: 'google',
      };
      writeAccounts({...accounts, [email]: account});
      startSession(account);
      return {user: toUser(account), isNewAccount: true};
    },

    async updateName(rawName) {
      await wait();
      const name = normalizeName(rawName);
      if (!name) {
        throw new AuthError('invalid-name', 'Enter your name (up to 60 characters).');
      }
      const email = store.getItem(SESSION_KEY);
      const accounts = readAccounts();
      const account = email ? accounts[email] : undefined;
      if (!account) {
        throw new AuthError('not-signed-in', 'Please sign in again.');
      }
      const updated = {...account, name};
      writeAccounts({...accounts, [account.email]: updated});
      return toUser(updated);
    },

    async signOut() {
      await wait();
      store.removeItem(SESSION_KEY);
    },
  };
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The app's auth. Replace with the backend implementation when it's ready. */
export const authService: AuthService = createLocalAuthService({storage: browserStorage()});
